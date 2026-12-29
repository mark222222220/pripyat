import * as THREE from 'three'
const catalog=__CATALOG__
const FILES=Object.keys(catalog)
const sceneParts=FILES.filter(name=>name.startsWith('square-')&&name.endsWith('.bin')).sort()
const measured=FILES.filter(name=>/\.(bin|jpg|webp)$/.test(name))
const total=measured.reduce((sum,key)=>sum+catalog[key].size,0)
const received=new Map()
let announce
function count(name,n){
 if(!announce||!measured.includes(name))return
 received.set(name,Math.max(received.get(name)||0,n))
 announce()
}
async function request(name,attempt){
 const expected=catalog[name], signal=new AbortController()
 let timer
 const refresh=()=>{
  clearTimeout(timer)
  timer=setTimeout(()=>signal.abort(),60000)
 }
 try{
  refresh()
  const r=await fetch('./assets/'+name+'?v='+expected.id,{cache:attempt?'reload':'default',signal:signal.signal})
  if(!r.ok)throw Error('HTTP '+r.status)
  let data
  if(r.body?.getReader){
   const reader=r.body.getReader()
   data=new Uint8Array(expected.size)
   let offset=0
   for(;;){
    const chunk=await reader.read()
    if(chunk.done)break
    refresh()
    data.set(chunk.value,offset)
    offset+=chunk.value.byteLength
    count(name,offset)
   }
   if(offset!==expected.size)throw Error('Неполная загрузка')
  }else{
   data=new Uint8Array(await r.arrayBuffer())
   if(data.length!==expected.size)throw Error('Неполная загрузка')
  }
  if(globalThis.crypto?.subtle){
   const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
   const id=Array.from(digest.subarray(0,8),n=>n.toString(16).padStart(2,'0')).join('')
   if(id!==expected.id)throw Error('Повреждён файл')
  }
  count(name,data.byteLength)
  return data
 }finally{clearTimeout(timer)}
}
export async function bytes(name){
 for(let attempt=0;;attempt++){
  try{return await request(name,attempt)}
  catch(e){
   if(attempt>=2||location.protocol==='file:')throw Error('Не удалось загрузить '+name+'. '+e.message)
   await new Promise(resolve=>setTimeout(resolve,attempt===0?550:1650))
  }
 }
}
async function readSquare(){
 let i=0
 const parts=[]
 async function readNext(){
  while(i<sceneParts.length){
   const n=i++
   parts[n]=await bytes(sceneParts[n])
  }
 }
 await Promise.all([readNext(),readNext(),readNext()])
 const stream=new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))
 parts.length=0
 const buffer=await new Response(stream).arrayBuffer()
 const size=new DataView(buffer).getUint32(0,true)
 const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,size)))
 const half=new Float32Array(65536)
 for(let i=0;i<65536;i++)half[i]=THREE.DataUtils.fromHalfFloat(i)
 for(const m of meta.meshes){
  const n=m.vertex,sk=m.skinned,d=4+size+m.offset,stride=sk?40:20
  const b=new Uint8Array(buffer,d,n*stride)
  const s=new Uint16Array(buffer,d,n*stride/2)
  const a=new Int8Array(buffer,d,n*stride)
  const pos=new Float32Array(n*3),norm=new Int8Array(n*3),rgb=new Uint8Array(n*3),aux=new Uint8Array(n*3),uv=new Float32Array(n*2)
  const joint=sk?new Uint8Array(n*4):null,weights=sk?new Uint8Array(n*4):null
  const morph=sk?[0,1,2,3].map(()=>new Int8Array(n*3)):null
  for(let i=0;i<n;i++){
   const q=stride*i,r=q/2
   for(let j=0;j<3;j++){
    pos[3*i+j]=m.lo[j]+m.size[j]*s[r+j]/65535
    norm[3*i+j]=a[q+6+j]
    rgb[3*i+j]=b[q+9+j]
    aux[3*i+j]=b[q+16+j]
   }
   uv[2*i]=half[s[r+6]];uv[2*i+1]=half[s[r+7]]
   if(sk)for(let h=0;h<4;h++)for(let j=0;j<3;j++)morph[h][3*i+j]=a[q+28+h*3+j]
   if(sk)for(let j=0;j<4;j++){
    joint[4*i+j]=b[q+20+j];weights[4*i+j]=b[q+24+j]
   }
  }
  const geo=new THREE.InstancedBufferGeometry()
  const attr=(key,list,stride,normal=false)=>geo.setAttribute(key,new THREE.BufferAttribute(list,stride,normal))
  attr('position',pos,3);attr('normal',norm,3,true);attr('tint',rgb,3,true);attr('param',aux,3,true);attr('uv',uv,2)
  if(sk){
   attr('joint',joint,4);attr('weights',weights,4,true)
   for(let i=0;i<4;i++)attr('morph'+i,morph[i],3,true)
  }
  const Typed=n>65535?Uint32Array:Uint16Array
  geo.setIndex(new THREE.BufferAttribute(new Typed(buffer,d+n*stride,m.count).slice(),1))
  geo.computeBoundingSphere()
  m.geo=geo
 }
 return meta
}
const texName=name=>name.replace(/\.(jpg|webp)$/,'')
const imageNames=FILES.filter(f=>/\.(webp|jpg)$/.test(f))
async function getMap(name,gl,eco){
 const b=await bytes(name)
 const blob=new Blob([b],{type:name.endsWith('webp')?'image/webp':'image/jpeg'})
 // Decode in the compositor pool, using physical OpenGL UV orientation.
 let pic
 try{
  pic=await createImageBitmap(blob,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'})
 }catch{
  pic=new Image()
  pic.src=URL.createObjectURL(blob)
  await pic.decode()
  URL.revokeObjectURL(pic.src)
 }
 const id=texName(name)
 const allowLarge=['day','flora','attire','posters','numbers','skin'].includes(id)
 if(eco&&!allowLarge&&Math.max(pic.width,pic.height)>1024){
  const reduced=await createImageBitmap(pic,{resizeWidth:Math.round(pic.width*.5),resizeHeight:Math.round(pic.height*.5),resizeQuality:'high'})
  pic.close?.()
  pic=reduced
 }
 const tex=new THREE.Texture(pic)
 tex.name=id
 tex.wrapS=THREE.RepeatWrapping
 tex.wrapT=(id==='day'||id==='grey')?THREE.ClampToEdgeWrapping:THREE.RepeatWrapping
 tex.flipY=!(pic instanceof ImageBitmap)
 tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter
 tex.anisotropy=Math.min(gl.capabilities.getMaxAnisotropy(),eco?3:['paving','pavingN','plate','worn','numbers','posters','stone','attire'].includes(id)?8:4)
 tex.needsUpdate=true
 gl.initTexture(tex)
 // Upload is complete. Release the decoded CPU bitmap immediately on unified-memory machines.
 // The app reloads the scene from its packed data if the browser restores the context.
 pic.close?.()
 return tex
}
export async function assets(gl,progress,eco=false){
 let done=0,i=0
 const images={}
 const items=imageNames.length
 announce=()=>{
  let loaded=0
  for(const size of received.values())loaded+=size
  progress(.84*loaded/total+.16*done/(items+12))
 }
 const square=readSquare().then(meta=>{done+=12;announce();return meta})
 async function next(){
  while(i<items){
   const name=imageNames[i++]
   images[texName(name)]=await getMap(name,gl,eco)
   done++;announce()
  }
 }
 const [meta]=await Promise.all([square,next(),next(),next(),next()])
 announce=null
 for(const [key,mat] of Object.entries(meta.materials)){
  if(mat.tex){
   mat.tex=texName(mat.tex)
   if(!images[mat.tex])throw new Error('Не найдено покрытие · '+key+' '+mat.tex)
  }
 }
 return {meta,images}
}
