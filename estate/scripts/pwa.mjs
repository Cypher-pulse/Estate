import {createHash} from 'node:crypto'
import {readdir,readFile,writeFile} from 'node:fs/promises'

const pages=process.argv.includes('--pages')
const dist=new URL(pages?'../dist-pages/':'../dist/',import.meta.url)
const assetFiles=(await readdir(new URL('assets/',dist))).filter(path=>/\.(?:js|css)$/.test(path))
const icons=(await readdir(new URL('icons/',dist))).filter(path=>path.endsWith('.png'))
const shell=['./','manifest.webmanifest',...assetFiles.map(path=>'assets/'+path),...icons.map(path=>'icons/'+path)]
const worker=await readFile(new URL('sw-template.js',import.meta.url),'utf8')
const hash=createHash('sha256').update(worker)
for(const path of shell) hash.update(await readFile(new URL(path==='./'?'index.html':path,dist)))
const cacheKey='estate-shell-'+hash.digest('hex').slice(0,16)
await writeFile(new URL('sw.js',dist),
  'const CACHE = '+JSON.stringify(cacheKey)+';\nconst shell = '+JSON.stringify(shell)+';\n'+worker)

if(pages) await writeFile(new URL('.nojekyll',dist),'')
