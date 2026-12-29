import * as THREE from 'three'
import {Engine} from './renderer.js'
import {assets} from './loader.js'
import {Chronicle,clamp} from './chronicle.js'
import {Rig,shortcuts} from './camera.js'
import {LocationAudio} from './audio.js'
import {Interface,$,flash,say,syncAudio} from './interface.js'

const canvas=$('viewport')
const prefKey='Pripyat.player.v2'
const readPrefs=()=>{try{return JSON.parse(localStorage.getItem(prefKey))||{}}catch{return {}}}
const next=()=>new Promise(requestAnimationFrame)
function failure(e){
 console.error(e)
 document.body.classList.add('loading','fatal')
 $('loader').hidden=false
 const msg=e.message||String(e)
 $('phase').textContent=location.protocol==='file:'?'Для локального запуска откройте «Припять.html» из архива игры.':msg.startsWith('Не удалось загрузить')?msg+' Проверьте подключение и повторите попытку.':'Не удалось открыть сцену. Включите аппаратное ускорение в браузере или откройте галерею. '+msg
 if(location.protocol==='file:')$('retry').href='https://mark222222220.github.io/pripyat/'
 if(__TEST__)window.failure=e.message||String(e)
}
function loadProgress(n,description){
 if(document.body.classList.contains('fatal'))return
 $('phase').textContent=description
 $('progress').style.width=Math.round(n)+'%'
 $('percent').textContent=Math.round(n)+'%'
}
class Pripyat{
 async start(){
  const prefs=readPrefs()
  const low=matchMedia('(pointer:coarse)').matches&&Math.max(innerWidth,innerHeight)<1300
  let q=prefs.quality??(low?0:1)
  loadProgress(4,'Центральная площадь')
  await next()
  const gl=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:false})
  gl.debug.checkShaderErrors=true
  let shaderError=false
  gl.debug.onShaderError=(gl,program,v,f)=>{
   shaderError=true;console.error('GLSL',gl.getProgramInfoLog(program),gl.getShaderInfoLog(v),gl.getShaderInfoLog(f))
  }
  canvas.addEventListener('webglcontextlost',ev=>{ev.preventDefault();failure(new Error('Потеряно соединение с графическим процессором.'))})
  canvas.addEventListener('webglcontextrestored',()=>location.reload())
  this.audio=new LocationAudio()
  this.audio.sound=prefs.sound??true
  this.audio.master=prefs.master??.617
  this.audio.prepare()
  const data=await assets(gl,x=>loadProgress(5+79*x,x<.4?'Дома и улицы':x<.83?'Деревья и жители':'Свет и отражения'),low&&q===0)
  loadProgress(88,'Свет и отражения')
  await next()
  this.engine=new Engine(gl,data)
  this.engine.bright=prefs.bright??1
  this.clock=new Chronicle()
  this.clock.speed=prefs.speed??1
  this.clock.onshock=()=>this.audio.strike()
  this.rig=new Rig(this.engine.city,i=>{
   if(!this.rig.reduced)flash('cut',.91,296)
   this.ui?.viewChanged(i);this.engine.steady=0
  })
  this.rig.auto=prefs.events??true
  this.rig.sensitivity=prefs.sensitivity??1
  this.rig.reduced=prefs.reduced??matchMedia('(prefers-reduced-motion:reduce)').matches
  this.ui=new Interface(this)
  this.quality(q)
  this.input()
  let s=this.clock.sample()
  loadProgress(92,'25 апреля 1986')
  await next()
  this.engine.render(this.rig.pos,s)
  if(shaderError)throw new Error('Ошибка в программе освещения.')
  loadProgress(99,'25 апреля 1986')
  for(let i=0;i<3;i++){await next();this.engine.render(this.rig.pos,s)}
  this.then=performance.now()
  this.lastFrame=this.then
  this.fps=60;this.frames=[]
  this.frozen=false
  this.hidden=false
  this.screenshot=false
  this.ready=true
  this.animate=this.animate.bind(this)
  requestAnimationFrame(this.animate)
  loadProgress(100,'25 апреля 1986')
  document.body.classList.remove('loading')
  setTimeout(()=>{$('loader').hidden=true},711)
  if(__TEST__)window.app=this
 }
 persist(){
  try{
   localStorage.setItem(prefKey,JSON.stringify({sound:this.audio.sound,master:this.audio.master,quality:this.engine.q,bright:this.engine.bright,events:this.rig.auto,reduced:this.rig.reduced,sensitivity:this.rig.sensitivity,speed:this.clock.speed}))
  }catch{}
 }
 quality(level){
  this.engine.quality(clamp(level,0,2))
  this.dynamic=1
  this.resize()
 }
 resize(){
  this.needsRedraw=true
  const q=this.engine.q
  const max=[1310720,2580480,5332992][q]
  const dpr=Math.min(Math.max(devicePixelRatio,q===2?1.653:1.),[Math.min(innerWidth,innerHeight)<521?1.5:1,1.613,2.144][q])
  const x=Math.max(1,innerWidth),y=Math.max(1,innerHeight)
  const k=Math.min(dpr,Math.sqrt(max/(x*y)))*this.dynamic
  let w=Math.round(x*k),h=Math.round(y*k)
  if(w!==this.engine.width||h!==this.engine.height)this.engine.resize(w,h)
 }
 switchUI(force){
  const active=document.body.classList.toggle('cinema',force??!document.body.classList.contains('cinema'))
  $('hud').inert=active
  if(active)canvas.focus({preventScroll:true})
 }
 input(){
  const {rig,ui,clock,audio}=this
  let pointers=new Map(),grip=undefined,touchStart=undefined,pinch=0
  const interact=()=>{if(this.ready)audio.engage()}
  document.addEventListener('pointerdown',interact,{capture:true})
  canvas.addEventListener('pointerdown',e=>{
   if(!this.ready||ui.pane.open||e.button!==0||document.pointerLockElement||!$('cameras').hidden)return
   canvas.focus({preventScroll:true})
   canvas.setPointerCapture(e.pointerId)
   const control=e.pointerType==='touch'&&e.clientX<innerWidth*.39
   pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,control})
   if(control){
    touchStart={x:e.clientX,y:e.clientY}
    Object.assign($('thumb').style,{display:'block',left:e.clientX-44+'px',top:e.clientY-44+'px'})
   }else grip=e.pointerId
   if(pointers.size===2&&![...pointers.values()].some(p=>p.control)){
    let [a,b]=pointers.values()
    pinch=Math.hypot(a.x-b.x,a.y-b.y)
   }
  })
  document.addEventListener('pointermove',e=>{
   if(document.pointerLockElement||ui.pane.open)return
   const point=pointers.get(e.pointerId)
   if(!point)return
   const dx=e.clientX-point.x,dy=e.clientY-point.y
   point.x=e.clientX;point.y=e.clientY
   if(pinch&&pointers.size===2){
    let [a,b]=pointers.values()
    const d=Math.hypot(a.x-b.x,a.y-b.y)
    rig.zoom((pinch-d)*7.8);pinch=d
   }else if(point.control&&touchStart){
    const u=point.x-touchStart.x,v=point.y-touchStart.y
    let q=Math.max(35,Math.hypot(u,v))
    rig.touchX=u/q;rig.touchY=-v/q
    $('thumb').firstElementChild.style.transform='translate('+u/q*28+'px,'+v/q*28+'px)'
   }else if(grip===e.pointerId)rig.look(dx,dy,true)
  })
  const clearPointer=e=>{
   if(e&&pointers.has(e.pointerId)){
    if(pointers.get(e.pointerId).control){$('thumb').style.display='';rig.touchX=rig.touchY=0;touchStart=undefined}
    pointers.delete(e.pointerId)
   }else if(!e){
    pointers.clear();rig.touchX=rig.touchY=0;$('thumb').style.display='';grip=undefined;touchStart=undefined
   }
   if(pointers.size<2)pinch=0
  }
  document.addEventListener('pointerup',clearPointer)
  document.addEventListener('pointercancel',clearPointer)
  canvas.addEventListener('lostpointercapture',clearPointer)
  canvas.addEventListener('dblclick',async e=>{
   if(e.pointerType==='touch'||ui.pane.open)return
   if(document.pointerLockElement){document.exitPointerLock();return}
   try{
    if(!canvas.requestPointerLock)throw new Error()
    await canvas.requestPointerLock()
   }catch{say('Удерживайте левую кнопку мыши для обзора')}
  })
  document.addEventListener('pointerlockerror',()=>say('Для обзора тяните мышью по экрану'))
  document.addEventListener('pointerlockchange',()=>{
   clearPointer()
   const on=document.pointerLockElement===canvas
   document.body.classList.toggle('locked',on)
   if(on){canvas.focus();say('Esc освобождает мышь',1760)}
  })
  document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas)rig.look(e.movementX,e.movementY)})
  canvas.addEventListener('wheel',e=>{e.preventDefault();rig.zoom(e.deltaY*(e.deltaMode===1?24:1))},{passive:false})
  const release=()=>{rig.reset();clearPointer()}
  window.addEventListener('blur',release)
  document.addEventListener('visibilitychange',()=>{release();this.then=performance.now();if(document.hidden&&audio.all)audio.all.gain.setTargetAtTime(0,audio.ctx.currentTime,.074)})
  window.addEventListener('keyup',e=>rig.keys.delete(e.code))
  window.addEventListener('keydown',e=>{
   if(!this.ready||e.ctrlKey||e.metaKey||e.altKey||ui.pane.open)return
   const key=e.code
   if(['ShiftLeft','ShiftRight','KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(key)){
    e.preventDefault();ui.popup(false)
    if(!e.repeat)interact()
    if(e.target===$('ruler'))canvas.focus({preventScroll:true})
    rig.keys.add(key)
    return
   }
   if(e.repeat)return
   interact()
   switch(key){
    case 'Escape':ui.popup(false);this.switchUI(false);rig.reset();break
    case 'Space':ui.toggle();break
    case 'KeyM':audio.toggle();syncAudio(audio);this.persist();break
    case 'KeyH':ui.popup(false);this.switchUI();break
    case 'KeyG':ui.gallery();break
    case 'KeyF':ui.capture(e.shiftKey);break
    case 'KeyR':rig.goto(0);break
    case 'Equal':rig.zoom(-188);break
    case 'Minus':rig.zoom(188);break
    case 'Digit0':rig.zoomDefault();break
    case 'Slash':ui.open('Управление',$('instructions').innerHTML);break
    case 'BracketRight':clock.seek(Math.floor((clock.motion?.goal??clock.t)+.00001)+1);break
    case 'BracketLeft':clock.seek(Math.ceil((clock.motion?.goal??clock.t)-.00001)-1);break
    default:
     if(shortcuts.includes(key)){rig.goto(shortcuts.indexOf(key));ui.popup(false)}
     else return
   }
   e.preventDefault()
  })
  window.addEventListener('resize',()=>{clearTimeout(this.resizing);this.resizing=setTimeout(()=>this.resize(),80)})
 }
 render(s,dt){
  let pose=this.rig.tick(dt,s,this.clock.motion?.goal)
  if(this.rig.reduced)s.flash*=.125
  this.ui.refresh(s)
  this.audio.update(s,this.rig,this.ui.pane.open||document.hidden)
  this.engine.render(pose,s)
 }
 capture(s,ultra=false){
  const engine=this.engine
  const [w,h]=[engine.width,engine.height]
  const k=clamp(Math.sqrt(3870720/(w*h)),1,2.186)
  let image
  try{
   if(ultra)engine.resize(3840,2160)
   else if(k>1.06)engine.resize(Math.round(w*k),Math.round(h*k))
   engine.steady=0
   for(let i=0;i<(ultra?12:engine.q===0?1:6);i++)engine.render(this.rig.pos,s)
   image=canvas.toDataURL('image/jpeg',ultra?.977:.965)
  }finally{
   if(engine.width!==w||engine.height!==h)engine.resize(w,h)
   engine.render(this.rig.pos,s)
   this.then=performance.now()
  }
  return {image}
 }
 animate(now){
  let dt=clamp((now-this.then)/1000,0,.105)
  this.then=now
  if(this.frozen||document.hidden||this.ui.pane.open){
   if(this.needsRedraw&&this.ui.pane.open&&!document.hidden){
    const s=this.clock.sample()
    if(this.rig.reduced)s.flash*=.125
    this.engine.render(this.rig.pos,s);this.needsRedraw=false
   }
   this.audio.update(this.clock.sample(),this.rig,true)
  }else{
   this.needsRedraw=false
   this.clock.advance(dt)
   this.render(this.clock.sample(),dt)
   if(dt>.002){
    this.fps=mixFPS(this.fps,dt)
    this.frames.push(dt*1000);if(this.frames.length>240)this.frames.shift()
   }
  }
  requestAnimationFrame(this.animate)
 }
}
const mixFPS=(fps,dt)=>fps*.95+.05/dt
new Pripyat().start().catch(failure)
