import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { client, newHolder, ok } from './http-client.mjs'

const entry = fileURLToPath(new URL('../lab/merchant.mjs',import.meta.url))
const sku = 'editor-seat'
const profile = { origin:'https://editor.example', offer:{
  title:'Editor license',sku,amountZat:'5000',durationDays:19
}}

test('One exported offer restores exact licenses after an abrupt merchant restart', {timeout:45000}, async t=>{
 const dir=await mkdtemp(join(tmpdir(),'paid-merchant-'))
 const config=join(dir,'offer.json')
 await writeFile(config,JSON.stringify(profile))
 let child,port='0',walletPort='0'
 async function stop(){
  if(child && child.exitCode===null && child.signalCode===null){
   const ended=once(child,'exit')
   child.kill('SIGKILL')
   await ended
  }
 }
 t.after(async()=>{await stop();await rm(dir,{recursive:true,force:true,maxRetries:3})})
 async function launch(){
  child=spawn(process.execPath,[entry,config,'--data-dir',dir,'--port',port,'--wallet-port',walletPort],{
   windowsHide:true,stdio:['ignore','pipe','ignore']
  })
  let out=''
  for await(const chunk of child.stdout){
   out+=chunk
   const origins=out.match(/http:\/\/127\.0\.0\.[45]:\d+/g)
   if(origins?.length===2){
    port=new URL(origins[0]).port
    walletPort=new URL(origins[1]).port
    return origins[0]
   }
  }
  throw Error('Local checkout failed to start')
 }
 const origin=await launch(), wallet=client(origin,{wallet:true})
 async function order(){
   const site=client(origin), key=newHolder()
   const c=ok(await site.post('checkout',{sku})).challenge
   const proof=key.prove(c,{publicKey:key.publicKey})
   ok(await wallet.post('enroll',{proof}))
   ok(await site.post('simulate',{requestId:c.requestId}))
   assert.equal((await site.send('/license')).status,403)
   return {orderId:c.orderId,key}
 }
 async function approve({key,orderId}){
   const site=client(origin)
   const c=ok(await site.post('requests',{sku})).challenge
   const {finishCode}=ok(await wallet.post('approve',{proof:key.prove(c,{orderId})}))
   return {site,requestId:c.requestId,finishCode}
 }
 async function collect({site,requestId,finishCode}){
   assert.equal(ok(await site.post('exchange',{requestId})).status,'finishRequired')
   assert.equal((await site.send('/license')).status,403)
   const {session}=ok(await site.post('finish',{requestId,finishCode}))
   assert.ok(!Object.hasOwn(session,'orderId'))
   const r=await site.send('/license')
   assert.equal(r.status,200)
   const data=JSON.parse(r.bytes)
   assert.deepEqual(Object.keys(data).sort(),['license','ok'])
   assert.ok(data.license)
   return {license:data.license,ends:session.entitlementEndsAt}
 }
 const a=await order()
 const b=await order()
 const originalA=await collect(await approve(a))
 const originalB=await collect(await approve(b))
 assert.notEqual(originalA.license,originalB.license)
 const pending=await approve(b)
 await stop()
 assert.equal(await launch(),origin)
 assert.deepEqual(await collect(pending),originalB)
 assert.deepEqual(await collect(await approve(a)),originalA)
 assert.equal((await client(origin).send('/license')).status,403)
})
