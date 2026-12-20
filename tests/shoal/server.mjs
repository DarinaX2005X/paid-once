import {createServer} from 'node:http'
import {readFileSync, mkdirSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {openVault, localKey} from '../../packages/issuer/vault.mjs'
import {randomBytes} from 'node:crypto'
import {createInterface} from 'node:readline'
import {createIssuer} from '../../packages/issuer/index.mjs'
import {headers, qrBundle} from '../../tools/static.mjs'

const src = path => new URL(path, import.meta.url)
const sandbox = process.argv[2] ?? 'manual'
if (!/^[a-z0-9-]+$/.test(sandbox)) throw Error('Supply a simple sandbox name')
if (!process.env.SHOAL_TRIAL_DIR) throw Error('Run the disposable trial using trial.py')
const data = pathToFileURL(join(process.env.SHOAL_TRIAL_DIR,sandbox)+'/')
mkdirSync(data,{recursive:true})
const shop = new URL('http://127.0.0.4:17461')
const wallet = new URL('http://127.0.0.5:17462')
const sku = 'north-inlet-25k'
// Dedicated disposable operator store, never served or shared with other trials.
process.env.PAID_ONCE_KEY_DIR = join(process.env.SHOAL_TRIAL_DIR,'operators',sandbox)
const rights = openVault(fileURLToPath(new URL('rights.db',data)))
rights.exec('CREATE TABLE IF NOT EXISTS plates (oid TEXT PRIMARY KEY, receiver TEXT UNIQUE, license TEXT UNIQUE, artifact BLOB) STRICT')
const qr = await qrBundle()
let offset = 0
const dbPath = fileURLToPath(new URL('issuer.db',data))
const issuer = createIssuer({
  dbPath, finishKey:localKey(dbPath,'finish'),
  network:'sandbox', origin:shop.origin, walletOrigin:wallet.origin, now:()=>Date.now()+offset,
  offers:[{sku,title:'North Inlet · Sheet 07',durationDays:14, amountZat:'220000'}],
  reserveReceiver({orderId}) {
    // Stage an individual engraving on enrollment. No access until issuer approval.
    const receiver = 'sim_'+randomBytes(16).toString('hex')
    const license = 'NI-'+randomBytes(6).toString('hex').toUpperCase()
    const artifact = readFileSync(src('sheet.svg'),'utf8').replace('__LICENSE__',license)
    rights.prepare('INSERT INTO plates VALUES (?,?,?,?)').run(orderId,receiver,license,Buffer.from(artifact))
    return receiver
  }
})
function end(res,status,body='',type='text/plain'){
  res.writeHead(status,{'Content-Type':type+'; charset=utf-8'})
  res.end(body)
}
const files = new Map([
  ['/','shop.html'],['/shop.js','shop.js'],['/sdk/index.js','../../packages/browser/index.js'],
  ['/sdk/styles.css','../../packages/browser/styles.css']
])
const walletFiles = new Map(['/','/index.js','/storage.js','/styles.css'].map(p=>[p,'../../packages/test-wallet'+(p==='/'?'/index.html':p)]))
async function serve(site,req,res){
  const test = site===wallet
  headers(res,test?[shop.origin]:[])
  if (req.headers.host!==site.host) return end(res,403)
  if (!test && await issuer.handle(req,res)) return
  if (!['GET','HEAD'].includes(req.method)) return end(res,405)
  if (test && req.url==='/trusted-origins.json') return end(res,200,JSON.stringify({origins:[shop.origin]}),'application/json')
  if (!test && req.url==='/vendor/qr.js') return end(res,200,qr,'text/javascript')
  if (!test && req.url==='/sheet.svg'){
    const purchase = issuer.resolvePurchase(req,sku)
    if (!purchase) return end(res,403,'This browser needs an active map pass.')
    const plate = rights.prepare('SELECT artifact FROM plates WHERE oid=?').get(purchase.orderId)
    if (!plate) return end(res,404)
    return end(res,200,plate.artifact,'image/svg+xml')
  }
  const path = (test?walletFiles:files).get(req.url)
  if (!path) return end(res,404)
  const type = {js:'text/javascript',css:'text/css',html:'text/html'}[path.split('.').pop()]
  end(res,200,readFileSync(src(path)),type)
}
const servers = []
for (const site of [shop,wallet]) {
  const server = createServer((req,res)=>serve(site,req,res).catch(e=>{
    console.error(e.name)
    if (!res.headersSent) end(res,500)
    else res.destroy()
  }))
  await new Promise(resolve=>server.listen(+site.port,site.hostname,resolve))
  servers.push(server)
}
console.log('Ready',shop.origin,wallet.origin)
const input = createInterface({input:process.stdin})
input.on('line',line=>{
  const [verb,value] = line.trim().split(' ')
  if (verb==='quit') {
    for (const server of servers) {server.close(); server.closeAllConnections()}
    issuer.close()
    rights.close()
    input.close()
    process.stdin.unref()
    return
  }
  if (verb==='cancel') {
    const row = rights.prepare('SELECT oid FROM plates WHERE license=?').get(value)
    console.log(row && issuer.setStatus(row.oid,'revoked').ok ? 'Cancelled':'Unknown license')
  } else if (verb==='advance' && /^\d{1,2}$/.test(value)){
    offset+=Number(value)*86400000
    console.log('Advanced')
  } else console.log('Use cancel NI-… or advance DAYS or quit')
})
