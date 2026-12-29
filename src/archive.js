const store='photos'
const iso=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7)
export class Archive {
 constructor(){this.entries=[];this.persistent=true;this.load=this.open()}
 async open(){
  try{
   this.db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('Pripyat.gallery.v2',1)
    req.onupgradeneeded=()=>req.result.createObjectStore(store,{keyPath:'id'})
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
    req.onblocked=()=>reject()
   })
   this.entries=(await this.access('getAll')).sort((a,b)=>b.time-a.time)
  }catch{this.persistent=false}
 }
 async access(method,value){
  return new Promise((resolve,reject)=>{
   const tx=this.db.transaction(store,method==='getAll'?'readonly':'readwrite')
   const req=tx.objectStore(store)[method](value)
   tx.oncomplete=()=>resolve(req.result)
   tx.onerror=()=>reject(tx.error)
   tx.onabort=()=>reject(tx.error)
  })
 }
 get count(){return new Set(this.entries.map(e=>e.chapter)).size}
 forChapter(n){return this.entries.filter(e=>e.chapter===n)}
 async insert(item){
  await this.load
  const e={id:iso(),time:Date.now(),...item}
  this.entries.unshift(e)
  if(this.db)try{await this.access('put',e)}catch{this.persistent=false}
  return e
 }
 async remove(id){
  if(this.db)await this.access('delete',id)
  this.entries=this.entries.filter(e=>e.id!==id)
 }
}
