import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { openVault, isPlain } from '../packages/issuer/vault.mjs'
import { upgrade } from '../tools/upgrade-ledgers.mjs'

function temporary(t){
 const dir=mkdtempSync(join(tmpdir(),'po-vault-test-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:4}))
 return dir
}
test('Encrypted files and committed WAL omit the clear marker and reopen only with the right key', t=>{
 const dir=temporary(t), file=join(dir,'data.sqlite')
 const dbKey=randomBytes(32)
 const marker='unique-fixture-'+randomBytes(16).toString('hex')
 const db=openVault(file,{dbKey})
 db.exec('PRAGMA journal_mode=WAL; CREATE TABLE data (marker TEXT)')
 db.prepare('INSERT INTO data VALUES (?)').run(marker)
 assert.ok(readdirSync(dir).some(f=>f.endsWith('-wal')))
 for(const f of readdirSync(dir))assert.equal(readFileSync(join(dir,f)).includes(marker),false)
 db.close()
 assert.equal(isPlain(file),false)
 assert.equal(readFileSync(file).includes(marker),false)
 assert.throws(()=>openVault(file,{dbKey:randomBytes(32)}),/unlock/)
 assert.throws(()=>openVault(file,{dbKey:Buffer.alloc(3)}),/32-byte/)
 const recovered=openVault(file,{dbKey})
 assert.equal(recovered.prepare('SELECT marker FROM data').get().marker,marker)
 recovered.close()
})
test('Offline migration copies a sample license and refuses plaintext or an existing destination',async t=>{
 const dir=temporary(t),dst=join(dir,'new')
 process.env.PAID_ONCE_KEY_DIR=join(dir,'keys')
 const old=join(dir,'licenses.sqlite'),next=join(dst,'licenses.sqlite')
 const db=new DatabaseSync(old)
 db.exec("CREATE TABLE licenses(orderId TEXT PRIMARY KEY, license TEXT);INSERT INTO licenses VALUES('test','CANARY-license-28732')")
 db.close()
 const before=readFileSync(old)
 assert.equal(before.includes('CANARY-license-28732'),true)
 assert.throws(()=>openVault(old),/Plaintext/)
 await upgrade(dir,dst,'demo','licenses')
 assert.ok(before.equals(readFileSync(old)))
 assert.equal(readFileSync(next).includes('CANARY-license-28732'),false)
 const copy=openVault(next,{readOnly:true})
 assert.equal(copy.prepare('SELECT count(*) n FROM licenses').get().n,1)
 copy.close()
 await assert.rejects(upgrade(dir,dst,'demo','licenses'),/overwrite/)
})
