/* Build the static entry page. Serve this folder at any path or subpath. */
'use strict'
const fs=require('node:fs'),crypto=require('node:crypto'),build=require('esbuild')
process.chdir(__dirname)
const list=fs.readdirSync('assets').filter(x=>/\.(?:jpg|webp|bin|mp3|woff2)$/.test(x)).sort()
const catalog={}
for(const name of list){
 const bytes=fs.readFileSync('assets/'+name)
 catalog[name]={size:bytes.length,id:crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16)}
}
const parts=list.filter(x=>x.endsWith('.bin'))
if(!parts.length||parts.some((x,i)=>x!=='square-'+String(i).padStart(2,'0')+'.bin'))throw Error('Missing part of the 3D scene')
const scene=Buffer.concat(parts.map(n=>fs.readFileSync('assets/'+n)))
const unpack=require('node:zlib').gunzipSync(scene)
const meta=JSON.parse(unpack.subarray(4,4+unpack.readUInt32LE(0)).toString())
if(!meta.materials)throw Error('Invalid 3D scene')
const bundle=build.buildSync({
 entryPoints:['src/game.js'],bundle:true,minify:true,format:'iife',platform:'browser',charset:'utf8',
 target:['chrome113','safari16.4','firefox115'],legalComments:'inline',write:false,
 define:{__TEST__:'false',__CATALOG__:JSON.stringify(catalog)},
 loader:{'.frag':'text','.vert':'text','.glsl':'text'}
})
let css=fs.readFileSync('src/player.css','utf8')
for(const lang of ['cyrillic','latin']){
 const name='golos-text-'+lang+'-wght-normal.woff2'
 css=css.replaceAll('@'+lang+'@','./assets/'+name+'?v='+catalog[name].id)
}
const licenses=['three','golos'].map(n=>'<script type="text/plain" id="license-'+n+'">'+fs.readFileSync('licenses/'+n+'.txt','utf8')+'</script>').join('\n')
const page=fs.readFileSync('src/index.html','utf8').replace('/*STYLE*/',()=>css)
 .replace('/*CORE*/',()=>bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
 .replace('<!--BINARY-->',()=>licenses)
fs.writeFileSync('index.html',page)
console.log('index.html',Buffer.byteLength(page),'bytes,',list.length,'resources,',scene.length,'scene bytes')
