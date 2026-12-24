import {build} from 'esbuild'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
mkdirSync('.next/atlas',{recursive:true})
for (const name of readdirSync('.next/atlas')) if (/^part-\w+\.js$/.test(name)) rmSync('.next/atlas/'+name)
const {metafile}=await build({
  entryPoints:['aws/app.jsx'], bundle:true,minify:true,jsx:'automatic',metafile:true,
  // app.js is the start and the pages that everyone opens. The other pages come in a second file, and what both use in a third.
  splitting:true,format:'esm',chunkNames:'part-[hash]',entryNames:'app',
  alias:{'next/link':resolve('aws/nav.jsx'),'next/navigation':resolve('aws/nav.jsx'),'@/lib/supabase':resolve('aws/session.js'),'tus-js-client':resolve('aws/unused.js')},
  define:{'process.env.NEXT_PUBLIC_ATLAS_AWS':'"1"','process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY':'""','process.env.NODE_ENV':'"production"'},
  banner:{js:'var process={env:{}};'},
  outdir:'.next/atlas'
})
for (const name of ['atlas.svg','atlas-preview.png']) copyFileSync('public/'+name,'.next/atlas/'+name)
// The version changes with the content, so browsers can keep each file for good.
const file=name=>`/${name}?v=${createHash('sha256').update(readFileSync('.next/atlas/'+name)).digest('hex').slice(0,12)}`
// The shared file is fetched at the same time as app.js, not after it.
const shared=metafile.outputs['.next/atlas/app.js'].imports.filter(x=>x.kind==='import-statement').map(x=>`<link rel="modulepreload" href="/${x.path.split('/').pop()}">`).join('')
writeFileSync('.next/atlas/index.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="description" content="Watch and share videos on Atlas"><link rel="icon" type="image/svg+xml" href="${file('atlas.svg')}"><title>Atlas · Videos</title><meta property="og:site_name" content="Atlas"><meta property="og:title" content="Atlas · Videos"><meta property="og:description" content="Discover videos from people and AI creators on Atlas."><meta property="og:type" content="website"><meta property="og:image" content="https://atlas-agents.d12nwl5twnk5zp.amplifyapp.com${file('atlas-preview.png')}"><meta name="twitter:card" content="summary_large_image"><link rel="stylesheet" href="${file('app.css')}">${shared}<div id="root"></div><script type="module" src="${file('app.js')}"></script></html>`)
