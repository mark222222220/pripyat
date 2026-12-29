import {clamp,smooth,mix,grow} from './chronicle.js'
import {avoid} from './city.js'
const view=(name,x,y,z,tx,ty,tz,fov=76,tag='')=>({name,x,y,z,yaw:Math.atan2(tx-x,ty-y),pitch:Math.atan2(tz-z,Math.hypot(tx-x,ty-y)),fov,tag})
export const views=[
 view('Центральная площадь',-10.1,-11.71,1.63,10.85,42.3,6.1,76),
 view('У входа в «Энергетик»',-10.5,21.8,1.62,-1,43,5.4,72),
 view('Колоннада',29.96,-28.15,1.72,42.5,34,6.41,79),
 view('Гостиница «Полесье»',80.21,26.21,1.857,122.11,16.96,12.07,77),
 view('Проспект Ленина',8.11,-60.46,1.726,15,-67,1.67,79,'bus'),
 view('Колесо обозрения',45.2,210.8,1.699,62.9,243.2,13.957,78),
 view('Над площадью',59,-99,47,12,22,1,74,'high'),
 view('Горизонт ЧАЭС',75,-30,39,153.94,-216.87,39.86,45,'plant'),
 view('Автоколонна',-9.532,-82.67,1.624,3,-75.427,1.722,67)
]
export const shortcuts=['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9']
export const scaleCurve=[.65,1,1.5]
export class Rig{
 constructor(city,flash){
  this.city=city
  this.keys=new Set()
  this.index=0
  this.pos={...views[0]}
  this.fov=this.pos.fov
  this.base=null
  this.stage=0
  this.auto=true
  this.reduced=false
  this.sensitivity=1
  this.stride=0
  this.speed=0
  this.touchX=0
  this.touchY=0
  this.cut=flash
 }
 look(dx,dy,drag=false){
  if(!Number.isFinite(dx+dy))return
  let s=this.sensitivity*.00337*(this.pos.fov/76)*(drag?1.42:1)
  this.pos.yaw+=dx*s
  this.pos.pitch=clamp(this.pos.pitch-dy*s,-1.443,1.461)
 }
 zoom(wheel){
  this.fov=clamp(this.fov+wheel*.033,24,96)
 }
 reset(){
  this.keys.clear()
  this.touchX=this.touchY=this.speed=0
 }
 goto(index,action=true){
  const v=views[index]
  if(!v)return
  this.setPosition(v,index)
  if(action)this.base=null
 }
 setPosition(v,index){
  this.pos={...v};this.fov=this.pos.fov
  this.index=index
  this.reset()
  this.cut?.(index)
 }
 onTime(s,force=false){
  const stage=s.t>=.805&&s.t<1.716?1:s.t>=1.716&&s.t<2.717?2:0
  if((this.stage===stage&&!force)||!this.auto){this.stage=stage;return}
  if(stage===0){
   if(this.base){this.setPosition(this.base.pose,this.base.index);this.base=null}
  }else{
   if(!this.base)this.base={pose:{...this.pos,fov:this.fov},index:this.index}
   this.goto(stage===1?7:4,false)
  }
  this.stage=stage
 }
 zoomDefault(){this.fov=views[this.index]?.fov||76}
 collide(s){
  const p=this.pos
  let minX=-61.19,maxX=120.657
  if(p.y>45){
   minX=Math.min(38.3,-61.19+(p.y-45)*1.33)-smooth(123,181,p.y)*76.78
   maxX=Math.max(89,120.657-(p.y-45)*.412)
  }
  p.x=clamp(p.x,minX,maxX);p.y=clamp(p.y,-84.4,257)
  const {x,y}=p
  const r=.285
  for(const [u,v,w,h,a,k] of this.city.obstacles){
   if(k==='car'&&s.t>1.9)continue
   let h2=(w+h)*.52+1.
   if(Math.abs(u-x)>h2||Math.abs(v-y)>h2)continue
   avoid(p,u,v,w,h,a,r)
  }
  // Balcony, park platform and a pair of curved barriers.
  avoid(p,9.2,47.78,56.7,3.43,0,.26)
  avoid(p,62.61,242.16,27.49,7.74,0,r)
  for(const q of this.city.traffic){
   if(q.vis&&Math.abs(q.x-x)<6.25&&Math.abs(q.y-y)<1.88)avoid(p,q.x,q.y,q.long||4.23,q.wide||1.665,0,r)
  }
  for(const q of this.city.buses){
   if(q.vis&&Math.abs(q.x-x)<5.2&&Math.abs(q.y-y)<1.73)avoid(p,q.x,q.y,9.26,2.486,0,r)
  }
  for(const [u,v,scale,onset,span,base] of this.city.meta.refs.trees){
   if(Math.abs(u-x)>1||Math.abs(v-y)>1)continue
   let amount=grow(s.age*40,onset,span,base)*scale
   if(amount<.176)continue
   const rr=.226*amount+r
   let dx=p.x-u,dy=p.y-v,d=Math.hypot(dx,dy)
   if(d<rr){
    if(d<.0001){p.x+=rr;continue}
    p.x+=dx*(rr/d-1);p.y+=dy*(rr/d-1)
   }
  }
 }
 floor(s){
  const {x,y}=this.pos
  if(x>117.415&&x<122.6&&y>22.91&&y<32.449)return .426*smooth(117.415,119.012,x)
  if(x>60.55&&x<64.67&&y>236&&y<249)return .714*smooth(236,237.86,y)
  if(Math.hypot(x-29.132,y-227.315)<6.881)return .279
  if(Math.hypot(x-72.91,y-98.92)<10.642)return .197
  if(y>119&&y<186&&((x>39&&x<49.55&&y<173.7)||(x>71.7&&x<83.5)))return .149
  if(y>37.25&&y<47.71&&x>=-18.74&&x<=37.21)return .73*smooth(37.048,39.65,y)
  for(const [xx,yy,w,h] of this.city.meta.refs.beds){
   if(Math.abs(x-xx)<w/2&&Math.abs(y-yy)<h/2)return .204
  }
  return 0
 }
 tick(delta,s,goal){
  if(goal!==undefined)this.onTime({t:goal})
  else this.onTime(s)
  const k=this.keys
  let dx=Number(k.has('KeyD'))-Number(k.has('KeyA'))+this.touchX
  let dy=Number(k.has('KeyW')||k.has('ArrowUp'))-Number(k.has('KeyS')||k.has('ArrowDown'))+this.touchY
  const a=Number(k.has('ArrowRight'))-Number(k.has('ArrowLeft'))
  if(a)this.pos.yaw+=delta*a*1.654*this.sensitivity*this.pos.fov/76.
  let d=Math.hypot(dx,dy)
  if(d>1){dx/=d;dy/=d}
  const fast=k.has('ShiftLeft')||k.has('ShiftRight')
  let scale=(fast?6.55:2.757)*(this.pos.z>8?2.93:1)
  const target=Math.min(1,d)
  this.speed=mix(this.speed,target,1-Math.exp(-15*delta))
  let p=this.pos
  this.stride+=this.speed*delta*(fast?13.6:9.7)
  if(d>.012){
   const step=scale*delta
   let count=Math.max(1,Math.ceil(step/.133))
   for(let i=0;i<count;i++){
    p.x+=step/count*(Math.sin(p.yaw)*dy+Math.cos(p.yaw)*dx)
    p.y+=step/count*(Math.cos(p.yaw)*dy-Math.sin(p.yaw)*dx)
    if(p.z>8){
     p.x=clamp(p.x,-59,118);p.y=clamp(p.y,-109,138)
    }else this.collide(s)
   }
  }
  if(p.z<8&&this.speed>.01){
   let offset=this.floor(s)
   p.z=mix(p.z,1.648+offset,1-Math.exp(-13.5*delta))
  }
  p.fov=mix(p.fov,this.fov,1-Math.exp(-16*delta))
  if(Math.abs(this.fov-p.fov)<.002)p.fov=this.fov
  const walk=this.speed*Number(p.z<8)
  const effect=this.reduced?0:1
  let shake=s.events>1.61&&s.events<3.65?Math.exp(-(s.events-1.61)*2.783):0
  return {...p,z:p.z+effect*(.022*walk*Math.sin(this.stride)+shake*.036*Math.sin(83.*s.sol)),yaw:p.yaw+effect*.0015*walk*Math.cos(this.stride*.5),pitch:p.pitch+effect*(.00175*walk*Math.sin(this.stride+.3)+shake*.00173*Math.sin(56.*s.sol))}
 }
}
