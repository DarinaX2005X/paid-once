//! A receive-only light client for a short, disposable Zcash testnet pilot.
//! No generic chain, endpoint, transfer, key export, or transaction building API.
use anyhow::{Context, Result, anyhow, bail, ensure};
use orchard::{
    keys::{FullViewingKey, IncomingViewingKey, Scope, SpendingKey},
    note_encryption::{CompactAction, IronwoodDomain, OrchardDomain},
};
use rand::{RngCore, rngs::OsRng};
use serde_json::{Value, json};
use std::{
    env, fs,
    io::Write,
    os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt},
    path::Path,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tonic::transport::{Channel, ClientTlsConfig, Endpoint};
use zcash_client_backend::proto::service::{
    BlockId, BlockRange, Empty, TxFilter, compact_tx_streamer_client::CompactTxStreamerClient,
};
use zcash_keys::address::UnifiedAddress;
use zcash_note_encryption::try_compact_note_decryption;
use zcash_primitives::transaction::Transaction;
use zcash_protocol::consensus::{BranchId, TEST_NETWORK};
use zeroize::Zeroizing;
use zip32::AccountId;

type Client = CompactTxStreamerClient<Channel>;

fn secure_dir(dir: &Path) -> Result<()> {
    ensure!(
        dir.is_absolute(),
        "Absolute private data directory required"
    );
    fs::DirBuilder::new()
        .mode(0o700)
        .recursive(true)
        .create(dir)?;
    let m = fs::symlink_metadata(dir)?;
    ensure!(
        m.is_dir() && m.permissions().mode() & 0o077 == 0,
        "Require private directory mode 0700"
    );
    Ok(())
}

fn write_private(path: &Path, bytes: &[u8]) -> Result<()> {
    let mut file = fs::OpenOptions::new()
        .mode(0o600)
        .create_new(true)
        .write(true)
        .open(path)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    Ok(())
}

fn receiver(dir: &Path) -> Result<IncomingViewingKey> {
    secure_dir(dir)?;
    let file = dir.join("testnet.ivk");
    let m = fs::symlink_metadata(&file).context("Run init for this merchant first")?;
    ensure!(
        m.is_file() && m.len() == 64 && m.permissions().mode() & 0o077 == 0,
        "Invalid viewing store"
    );
    let key = Zeroizing::new(fs::read(&file)?);
    Option::from(IncomingViewingKey::from_bytes(key.as_slice().try_into()?))
        .context("Invalid viewing key")
}

fn address(a: orchard::Address) -> Result<String> {
    let ua = UnifiedAddress::from_receivers(Some(a), None, None, None, None)
        .context("Invalid receiver")?;
    Ok(ua.encode(&TEST_NETWORK))
}

async fn connection() -> Result<(Client, u64)> {
    let channel = Endpoint::from_static("https://testnet.zec.rocks:443")
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(40))
        .tls_config(ClientTlsConfig::new().with_webpki_roots())?
        .connect()
        .await?;
    let mut client = CompactTxStreamerClient::new(channel);
    let info = client.get_lightd_info(Empty {}).await?.into_inner();
    ensure!(info.chain_name == "test", "Refusing non-testnet chain");
    ensure!(
        info.block_height > 100 && info.estimated_height.abs_diff(info.block_height) <= 3,
        "Unsynced lightwalletd"
    );
    Ok((client, info.block_height))
}

fn block_id(height: u64) -> Option<BlockId> {
    Some(BlockId {
        height,
        hash: vec![],
    })
}

fn display_hash(bytes: &[u8]) -> Result<String> {
    ensure!(bytes.len() == 32, "Bad hash length");
    Ok(hex::encode(bytes.iter().rev().copied().collect::<Vec<_>>()))
}

async fn scan(dir: &Path, requested: u64) -> Result<Value> {
    let ivk = receiver(dir)?;
    let prepared = ivk.prepare();
    let birthday: u64 = fs::read_to_string(dir.join("birthday"))?.parse()?;
    let (mut client, tip) = connection().await?;
    let start = requested.max(birthday);
    ensure!(
        start <= tip && tip - start <= 10_000,
        "Range outside the pilot window"
    );
    let mut stream = client
        .get_block_range(BlockRange {
            start: block_id(start),
            end: block_id(tip),
            pool_types: vec![],
        })
        .await?
        .into_inner();
    let mut blocks = vec![];
    let mut notes = vec![];
    let mut previous = None;
    let mut last_time = 0;
    while let Some(block) = stream.message().await? {
        ensure!(
            block.height == start + blocks.len() as u64 && block.height <= tip,
            "Wrong block sequence"
        );
        if let Some(ref hash) = previous {
            ensure!(*hash == block.prev_hash, "Disconnected chain");
        }
        let hash = display_hash(&block.hash)?;
        blocks.push(
            json!({"height":block.height,"hash":hash,"prev":display_hash(&block.prev_hash)?}),
        );
        previous = Some(block.hash);
        last_time = u64::from(block.time);
        for compact in block.vtx {
            let mut tx: Option<Transaction> = None;
            for (pool, actions) in [
                ("orchard", &compact.actions),
                ("ironwood", &compact.ironwood_actions),
            ] {
                for (idx, a) in actions.iter().enumerate() {
                    let action = CompactAction::try_from(a)
                        .map_err(|_| anyhow!("Invalid compact action"))?;
                    let result = if pool == "orchard" {
                        try_compact_note_decryption(
                            &OrchardDomain::for_compact_action(&action),
                            &prepared,
                            &action,
                        )
                    } else {
                        try_compact_note_decryption(
                            &IronwoodDomain::for_compact_action(&action),
                            &prepared,
                            &action,
                        )
                    };
                    let Some((note, recipient)) = result else {
                        continue;
                    };
                    // Recheck the exact action in the full transaction, including the
                    // authenticated ciphertext. Never propagate the memo to the SDK.
                    if tx.is_none() {
                        let raw = client
                            .get_transaction(TxFilter {
                                hash: compact.txid.clone(),
                                ..Default::default()
                            })
                            .await?
                            .into_inner();
                        ensure!(raw.height == block.height, "Stale transaction height");
                        let height = u32::try_from(block.height)?;
                        let branch = BranchId::for_height(&TEST_NETWORK, height.into());
                        let mut cursor = &raw.data[..];
                        let full = Transaction::read(&mut cursor, branch)?;
                        ensure!(
                            cursor.is_empty()
                                && full.txid().to_string() == display_hash(&compact.txid)?,
                            "Wrong transaction returned"
                        );
                        tx = Some(full);
                    }
                    let full = tx.as_ref().context("Missing transaction")?;
                    let bundle = if pool == "orchard" {
                        full.orchard_bundle()
                    } else {
                        full.ironwood_bundle()
                    };
                    let (verified, to, _) = bundle
                        .and_then(|b| b.decrypt_output_with_key(idx, &ivk))
                        .context("Failed full-note validation")?;
                    ensure!(
                        to == recipient && note == verified,
                        "Compact/full note disagreement"
                    );
                    notes.push(json!({"receiver":address(to)?,"txid":full.txid().to_string(),"pool":pool,
                        "outputIndex":idx,"blockHeight":block.height,"blockHash":hash,"amountZat":verified.value().inner().to_string()}));
                }
            }
        }
    }
    ensure!(
        blocks.len() as u64 == tip - start + 1,
        "Incomplete compact block stream"
    );
    let now = SystemTime::now().duration_since(UNIX_EPOCH)?.as_secs();
    ensure!(now.abs_diff(last_time) <= 1800, "Stale tip time");
    let end = client.get_lightd_info(Empty {}).await?.into_inner();
    ensure!(
        end.chain_name == "test"
            && end.block_height == tip
            && end.estimated_height.abs_diff(tip) <= 3,
        "Chain moved, retry scan"
    );
    let head = client
        .get_block(BlockId {
            height: tip,
            hash: vec![],
        })
        .await?
        .into_inner();
    ensure!(Some(head.hash) == previous, "Tip changed, retry scan");
    Ok(
        json!({"network":"testnet","tipHeight":tip,"birthday":birthday,"blocks":blocks,"notes":notes}),
    )
}

async fn run() -> Result<Value> {
    let args: Vec<_> = env::args().collect();
    let arg = |i| args.get(i).map(String::as_str).context("Missing argument");
    let dir = Path::new(arg(2)?);
    match arg(1)? {
        "init" => {
            secure_dir(dir)?;
            if dir.join("testnet.ivk").exists() {
                receiver(dir)?;
                let birthday: u64 = fs::read_to_string(dir.join("birthday"))?.parse()?;
                return Ok(json!({"network":"testnet","birthday":birthday,"created":false}));
            }
            let (_, tip) = connection().await?;
            let birthday = tip - 10;
            let mut seed = Zeroizing::new([0u8; 32]);
            OsRng.fill_bytes(seed.as_mut());
            let sk = SpendingKey::from_zip32_seed(seed.as_ref(), 1, AccountId::ZERO)
                .map_err(|_| anyhow!("Testnet derivation failed"))?;
            let ivk = FullViewingKey::from(&sk).to_ivk(Scope::External);
            write_private(&dir.join("birthday"), birthday.to_string().as_bytes())?;
            write_private(&dir.join("testnet.ivk"), &ivk.to_bytes())?;
            Ok(json!({"network":"testnet","birthday":birthday,"created":true}))
        }
        "reserve" => {
            let ivk = receiver(dir)?;
            let index: [u8; 11] = hex::decode(arg(3)?)?
                .try_into()
                .map_err(|_| anyhow!("Invalid diversifier index"))?;
            Ok(json!({"receiver":address(ivk.address_at(index))?}))
        }
        "scan" => scan(dir, arg(3)?.parse()?).await,
        _ => bail!("Expected init, reserve or scan"),
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<()> {
    let report = tokio::time::timeout(Duration::from_secs(100), run()).await??;
    println!("{}", report);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use orchard::{
        Note,
        note::{ExtractedNoteCommitment, NoteVersion, Nullifier, RandomSeed, Rho},
        note_encryption::{IronwoodNoteEncryption, OrchardNoteEncryption},
        value::NoteValue,
    };
    use zcash_note_encryption::Domain;

    fn disposable_key() -> IncomingViewingKey {
        let mut bytes = Zeroizing::new([0u8; 32]);
        OsRng.fill_bytes(bytes.as_mut());
        let sk = SpendingKey::from_zip32_seed(bytes.as_ref(), 1, AccountId::ZERO).unwrap();
        FullViewingKey::from(&sk).to_ivk(Scope::External)
    }

    #[test]
    fn unique_addresses_are_readable_only_by_the_right_observer() {
        let ivk = disposable_key();
        let other = disposable_key().prepare();
        let recipient = ivk.address_at(19u32);
        let assigned = address(recipient).unwrap();
        assert!(assigned.starts_with("utest1"));
        assert_ne!(assigned, address(ivk.address_at(20u32)).unwrap());
        for version in [NoteVersion::V2, NoteVersion::V3] {
            let nf = Nullifier::from_bytes(&[3u8; 32]).unwrap();
            let rho = Rho::from_bytes(&nf.to_bytes()).unwrap();
            let rseed = RandomSeed::from_bytes([42u8; 32], &rho).unwrap();
            let note =
                Note::from_parts(recipient, NoteValue::from_raw(125000), rho, rseed, version)
                    .unwrap();
            let (epk, enc) = if version == NoteVersion::V2 {
                let encryptor = OrchardNoteEncryption::new(None, note, [0; 512]);
                (
                    OrchardDomain::epk_bytes(encryptor.epk()),
                    encryptor.encrypt_note_plaintext(),
                )
            } else {
                let encryptor = IronwoodNoteEncryption::new(None, note, [0; 512]);
                (
                    IronwoodDomain::epk_bytes(encryptor.epk()),
                    encryptor.encrypt_note_plaintext(),
                )
            };
            let action = CompactAction::from_parts(
                nf,
                ExtractedNoteCommitment::from(note.commitment()),
                epk,
                enc.as_ref()[..52].try_into().unwrap(),
            );
            let orchard = OrchardDomain::for_compact_action(&action);
            let ironwood = IronwoodDomain::for_compact_action(&action);
            let decrypt = |key| {
                if version == NoteVersion::V2 {
                    try_compact_note_decryption(&orchard, key, &action)
                } else {
                    try_compact_note_decryption(&ironwood, key, &action)
                }
            };
            assert!(decrypt(&other).is_none());
            let (received, to) = decrypt(&ivk.prepare()).unwrap();
            assert_eq!(received.value().inner(), 125000);
            assert_eq!(address(to).unwrap(), assigned);
        }
    }

    #[test]
    fn display_hash_checks_length_and_byte_order() {
        let mut bytes = [0u8; 32];
        bytes[0] = 15;
        assert_eq!(display_hash(&bytes).unwrap(), format!("{:064x}", 15));
        assert!(display_hash(&bytes[..31]).is_err());
    }
}
