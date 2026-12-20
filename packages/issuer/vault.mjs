import Database from 'better-sqlite3-multiple-ciphers'
import { randomBytes, hkdfSync } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, existsSync, lstatSync, readFileSync, writeFileSync, openSync, readSync, closeSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve, join, dirname } from 'node:path'

const cache = new Map()

// Keep key material off the PowerShell command line and out of application logs.
function dpapi(bytes, operation) {
  const program = [
    '$ErrorActionPreference = "Stop"',
    'Add-Type -AssemblyName System.Security',
    '$data = [Convert]::FromBase64String([Console]::In.ReadToEnd())',
    '$out = [Security.Cryptography.ProtectedData]::'+operation+'($data,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Console]::Out.Write([Convert]::ToBase64String($out))'
  ].join('; ')
  try {
    const exe = join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe')
    const result = execFileSync(exe,['-NoProfile','-NonInteractive','-Command',program],{
      input: bytes.toString('base64'), stdio:['pipe','pipe','ignore'], windowsHide:true, timeout:30000
    })
    if(!result.length) throw Error()
    return Buffer.from(result.toString(),'base64')
  } catch {
    throw Error('Could not open the local Windows key store')
  }
}

function master() {
  const windows = process.platform==='win32'
  const folder=resolve(process.env.PAID_ONCE_KEY_DIR || join(homedir(),'.paid-once-keys'))
  if(cache.has(folder)) return cache.get(folder)
  mkdirSync(folder,{recursive:true,mode:0o700})
  const directory=lstatSync(folder)
  if (!directory.isDirectory() || (!windows && ((directory.mode & 0o077) || directory.uid!==process.getuid())))
    throw Error('Require a private operator-owned key directory')
  const path=join(folder,windows?'operator.dpapi':'operator.key')
  if(!existsSync(path)){
    const raw=randomBytes(32)
    try {
      writeFileSync(path,windows?dpapi(raw,'Protect'):raw,{flag:'wx',mode:0o600,flush:true})
    } catch(e) {
      if(e.code!=='EEXIST')throw e
    } finally {raw.fill(0)}
  }
  const file=lstatSync(path)
  if(!file.isFile()||file.size>4096 || (!windows && ((file.mode & 0o077) || file.uid!==process.getuid())))
    throw Error('Operator key permissions or format invalid')
  const blob=readFileSync(path)
  const secret=windows?dpapi(blob,'Unprotect'):blob
  if(secret.length!==32) throw Error('Operator key unavailable')
  cache.set(folder,secret)
  return secret
}

export function localKey(path, purpose){
  if(path===':memory:') return randomBytes(32)
  const scope=process.platform==='win32'?resolve(path).toLowerCase():resolve(path)
  return Buffer.from(hkdfSync('sha256',master(),'paid-once/v1',purpose+'\0'+scope,32))
}

export function isPlain(path) {
  if(!existsSync(path)) return false
  const fd=openSync(path,'r')
  try {
    const head=Buffer.alloc(16)
    return readSync(fd,head,0,16,0)===16 && head.toString()==='SQLite format 3\0'
  } finally {closeSync(fd)}
}

export function openVault(path,{readOnly=false,dbKey}={}){
  const memory=path===':memory:'
  if(!memory && isPlain(path))
    throw Error('Plaintext ledger detected. Use the offline migration guide before opening it.')
  if(dbKey!==undefined && (!Buffer.isBuffer(dbKey)||dbKey.length!==32))
    throw TypeError('Provide a 32-byte database key')
  const key=memory?null:dbKey===undefined?localKey(path,'database'):Buffer.from(dbKey)
  const db=new Database(path,{readonly:readOnly,fileMustExist:readOnly,timeout:5000})
  try {
    if(!memory){
      if(db.pragma('cipher',{simple:true})!=='chacha20')throw Error('Cipher unavailable')
      db.key(key)
    }
    db.pragma('temp_store = MEMORY')
    db.pragma('trusted_schema = OFF')
    db.pragma('user_version')
    return db
  } catch {
    db.close()
    throw Error('Could not unlock the merchant database. Verify the operator key and original path.')
  } finally {key?.fill(0)}
}
