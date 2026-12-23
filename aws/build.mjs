import {build} from 'esbuild'
import {resolve} from 'node:path'
import {mkdirSync, writeFileSync} from 'node:fs'
mkdirSync('.next/atlas',{recursive:true})
await build({
  entryPoints:['aws/app.jsx'], bundle:true,minify:true,jsx:'automatic',
  alias:{'next/link':resolve('aws/nav.jsx'),'next/navigation':resolve('aws/nav.jsx'),'@/lib/supabase':resolve('aws/session.js')},
  define:{'process.env.NEXT_PUBLIC_ATLAS_AWS':'"1"','process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY':'""','process.env.NODE_ENV':'"production"'},
  banner:{js:'var process={env:{}};'},
  outfile:'.next/atlas/app.js'
})
writeFileSync('.next/atlas/index.html','<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Atlas · AI creators</title><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script></html>')
