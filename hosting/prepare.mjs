// Stage only the public site, public SDK kit, sample text and an isolated example handler.
import { build } from 'esbuild'
import { mkdir, readFile, copyFile, writeFile, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, dirname, resolve } from 'node:path'
import '../tools/archive.mjs'
const repo = fileURLToPath(new URL('../',import.meta.url))
const dest = resolve(process.argv[2] || join(repo,'dist/vercel'))
if ((await readdir(dest).catch(()=>[])).some(n=>!['.vercel','.gitignore'].includes(n))) throw Error('Use an empty staging directory')
const manifest = JSON.parse(await readFile(join(repo,'tools/web-files.json'),'utf8'))
async function add(source, path) {
  const target = join(dest, 'public', path)
  await mkdir(dirname(target), {recursive:true})
  await copyFile(join(repo,source),target)
}
for (const name of manifest) {
  if (name.startsWith('site/')) await add(name,name.slice(5))
  else if (name.startsWith('docs/')) await add(name==='docs/android.md'?'android/README-paid-once.md':name,name)
}
for (const fixture of ['run','folio','fieldwork','compare','fixture']) await add('lab/'+fixture+'.mjs','lab/'+fixture+'.mjs')
await add('dist/paid-once.zip','paid-once.zip')
await build({entryPoints:[join(repo,'hosting/lab.mjs')], outfile:join(dest,'api/lab.mjs'),
   plugins:[{name:'temporary-lab',setup(b){
     b.onResolve({filter:/^\.\/vault\.mjs$/},()=>({path:join(repo,'hosting/memory.mjs')}))
   }}],
   platform:'node', target:'node22', bundle:true, format:'esm',legalComments:'inline'})
await writeFile(join(dest,'package.json'),JSON.stringify({name:'paid-once-review',private:true,type:'module',engines:{node:'22.x'}}))
const secure=[
  {key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'"},
  {key:'Referrer-Policy',value:'no-referrer'},
  {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'},
  {key:'X-Content-Type-Options',value:'nosniff'}
]
await writeFile(join(dest,'vercel.json'),JSON.stringify({
  framework:null,outputDirectory:'public',installCommand:'',buildCommand:'',
  rewrites:[{source:'/lab/run',destination:'/api/lab?task=run'},{source:'/lab/verify',destination:'/api/lab?task=verify'},{source:'/lab/compare',destination:'/api/lab?task=compare'}],
  headers:[{source:'/(.*)',headers:secure},{source:'/(.*)\\.mjs',headers:[{key:'Content-Type',value:'text/javascript; charset=utf-8'}]},
    {source:'/paid-once.zip',headers:[{key:'Content-Disposition',value:'attachment; filename="paid-once.zip"'}]}]
},null,2))
console.log('Review site staged at',dest)
