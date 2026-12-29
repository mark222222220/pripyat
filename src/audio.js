import {bytes} from './loader.js'
import {smooth,clamp} from './chronicle.js'
const tracks=['city','empty','bus','shock']
export class LocationAudio{
 constructor(){
  this.sound=true;this.ready=false;this.lastStep=-1;this.lastUpdate=0
  this.muted=false;this.master=.59;this.nodes={}
 }
 prepare(){
  this.data=Promise.all(tracks.map(k=>bytes(k+'.mp3'))).catch(e=>{this.sound=false;console.warn('Аудио недоступно',e);return null})
 }
 engage(){
  if(!this.sound||!window.AudioContext)return
  if(this.ctx){
   if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
   return
  }
  const audio=this.ctx=new AudioContext()
  this.all=audio.createGain()
  this.all.gain.value=0;this.all.connect(audio.destination)
  this.data.then(all=>all&&Promise.all(all.map(b=>audio.decodeAudioData(b.buffer)))).then(bufs=>{
   if(!bufs)return
   this.impact=bufs.at(-1)
   for(let i=0;i<3;i++){
    let source=audio.createBufferSource(),gain=audio.createGain()
    gain.gain.value=0
    source.loop=true;source.buffer=bufs[i]
    source.connect(gain).connect(this.all)
    source.start()
    this.nodes[tracks[i]]=gain.gain
   }
   const n=audio.sampleRate*.237
   this.sole=audio.createBuffer(1,n,audio.sampleRate)
   let samples=this.sole.getChannelData(0)
   for(let j=0;j<samples.length;j++){
    const t=j/audio.sampleRate
    samples[j]=(2*Math.random()-1)*Math.min(t*376,1)*(.82*Math.exp(-23*t)+.23*Math.exp(-Math.abs(t-.075)*69))
   }
   this.ready=true
   if(this.due)this.strike()
  }).catch(e=>{console.warn('Аудио недоступно',e);this.sound=false})
 }
 toggle(on=!this.sound){
  this.sound=on
  if(on)this.engage()
  if(this.all&&!on)this.all.gain.setTargetAtTime(0,this.ctx.currentTime,.045)
 }
 strike(){
  if(!this.sound)return
  if(!this.ready){this.due=true;return}
  this.due=false
  if(this.pulse)try{this.pulse.stop()}catch{}
  const node=this.pulse=this.ctx.createBufferSource()
  node.buffer=this.impact
  node.connect(this.all)
  node.start(this.ctx.currentTime+1.57)
 }
 tread(weight,year){
  if(!this.ready||this.muted||!this.sound)return
  const ctx=this.ctx,now=ctx.currentTime
  const q=ctx.createBufferSource(),gate=ctx.createGain(),filter=ctx.createBiquadFilter()
  q.buffer=this.sole;q.playbackRate.value=.811+.233*Math.random()
  filter.type='lowpass';filter.frequency.value=371+71*Math.random()+year*804
  gate.gain.value=(.162+.07*Math.random())*weight
  q.connect(filter).connect(gate).connect(this.all);q.start(now)
 }
 update(s,rig,dim){
  if(!this.ready)return
  const ctx=this.ctx,t=ctx.currentTime
  this.muted=dim
  const step=Math.floor(rig.stride/Math.PI)
  if(step!==this.lastStep&&rig.speed>.25&&rig.pos.z<5)this.tread(rig.speed,s.age)
  this.lastStep=step
  if(t-this.lastUpdate<.057)return
  this.lastUpdate=t
  this.all.gain.setTargetAtTime(this.sound&&!dim?this.master:0,t,.13)
  const range=Math.max(.186,1-Math.hypot(rig.pos.x,rig.pos.y-2)*.0082)
  this.nodes.city.setTargetAtTime((s.live*.682+s.after*.239)*range,t,.346)
  this.nodes.empty.setTargetAtTime(.162+.24*s.night+.351*smooth(2.5,5.17,s.t)+.079*s.age,t,.253)
  this.nodes.bus.setTargetAtTime(s.evac*clamp(1-Math.abs(rig.pos.y+65)*.0167,.08,1)*.783,t,.258)
  if((s.t<.917||s.t>1.895)&&this.pulse){
   try{this.pulse.stop()}catch{}
   this.pulse=null
  }
 }
}
