// Offline copy only. Never replace a working database, execute a stored schema,
// or carry over browser grants, flow cookies, or unclaimed approvals.
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openStore } from '../packages/issuer/database.mjs'
import { openVault, isPlain } from '../packages/issuer/vault.mjs'

function copyTables(source, target, tables) {
  source.exec('PRAGMA trusted_schema=OFF; BEGIN')
  target.exec('PRAGMA temp_store=MEMORY; BEGIN IMMEDIATE')
  try {
    for(const name of tables) {
      const fields=target.prepare('PRAGMA table_info('+name+')').all().map(row=>row.name)
      if(!fields.length || !fields.every(f=>/^[a-zA-Z]+$/.test(f)))throw Error('Unexpected target table')
      const insert=target.prepare('INSERT INTO '+name+' VALUES ('+fields.map(()=>'?').join(',')+')')
      const sql='SELECT '+fields.join(',')+' FROM '+name
      let n=0
      for (const row of source.prepare(sql).iterate()) {
        insert.run(...fields.map(f=>row[f]))
        n++
      }
      if (target.prepare('SELECT count(*) n FROM '+name).get().n!==n)throw Error('Row count mismatch')
    }
    if (target.pragma('integrity_check',{simple:true})!=='ok')throw Error('Database verification failed')
    target.exec('COMMIT')
  }catch(e){
    target.exec('ROLLBACK')
    throw e
  }finally{source.exec('ROLLBACK')}
}

export async function upgrade(sourceDir,targetDir,merchant,kind) {
 const file=kind+'.sqlite',sourcePath=join(sourceDir,file),targetPath=join(targetDir,file)
 if(!['issuer','observer','licenses'].includes(kind) || !isPlain(sourcePath))
   throw Error('Expected a known legacy SQLite store')
 if(existsSync(targetPath))throw Error('Refusing to overwrite a target database')
 mkdirSync(targetDir,{recursive:true,mode:0o700})
 const source=new DatabaseSync(sourcePath,{readOnly:true})
 let target
 try{
   if(kind==='issuer'){
     const owner=source.prepare('SELECT origin,network FROM owner').get()
     if(!owner || !['sandbox','testnet'].includes(owner.network))throw Error('Unknown issuer')
     openStore(targetPath,owner.origin,owner.network).close()
     target=openVault(targetPath)
     copyTables(source,target,['orders','receipts'])
   }else if(kind==='observer'){
     if(source.prepare('SELECT merchant FROM account').get()?.merchant!==merchant)throw Error('Merchant mismatch')
     const {createLedger}=await import('../observer/ledger.mjs')
     createLedger(openVault(targetPath),merchant,{}).close()
     target=openVault(targetPath)
     copyTables(source,target,['assignments','blocks','payments','outbox'])
   }else{
     target=openVault(targetPath)
     target.exec('CREATE TABLE licenses(orderId TEXT PRIMARY KEY, license TEXT UNIQUE NOT NULL) STRICT')
     copyTables(source,target,['licenses'])
   }
 }finally{
   source.close()
   target?.close()
 }
 const verified=openVault(targetPath,{readOnly:true})
 try{if(verified.pragma('integrity_check',{simple:true})!=='ok') throw Error('Cannot verify copy')}
 finally{verified.close()}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv[2]!=='--copy-testnet'||process.argv.length!==3)throw Error('See docs/storage.md for offline upgrade')
 const base=join(homedir(),'.paid-once')
 for(const m of ['fieldwork','folio']) for(const kind of ['issuer','observer']){
   if(!isPlain(join(base,m,kind+'.sqlite')) || existsSync(join(base,'vault',m,kind+'.sqlite')))
     throw Error('Expected both legacy merchants and an empty destination')
 }
 for(const m of ['fieldwork','folio']) for(const kind of ['issuer','observer']){
   await upgrade(join(base,m),join(base,'vault',m),m,kind)
   console.log('Encrypted and checked',m,kind)
 }
}
