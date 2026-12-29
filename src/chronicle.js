// The time ruler deliberately expands the first two days.
export const years=[1986,1986,1986,1987,1991,1996,2001,2006,2011,2016,2021,2026]
export const labels=['25 апр','26 апр','27 апр',...years.slice(3).map(String)]
export const LAST=years.length-1
export const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
export const mix=(a,b,t)=>a+(b-a)*t
export const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
export const ramp=(v,points)=>{
  if(v<=points[0][0])return points[0][1]
  for(let i=1;i<points.length;i++){
    const [end,to]=points[i]
    if(v<=end){
      let [start,from]=points[i-1]
      return mix(from,to,(v-start)/(end-start))
    }
  }
  return points.at(-1)[1]
}
export const grow=(age,onset,span,initial)=>initial+(1-initial)*(1-Math.pow(1-clamp((age-onset)/span),1.43))
const stops=[[0,0],[9,.141],[14,.48],[18,.77],[21.4,.965],[23,1],[29,1.122],[34,1.411],[40,1.9],[43,2],[55,2.538],[60,2.845],[63,3],[68,4],[73.5,5],[79,6],[84.5,7],[90,8],[95.5,9],[101,10],[108,11]]
const seekTable=stops.map(([a,b])=>[b,a])
const clockTable=[[0,17*3600+35*60],[.46,19*3600+38*60],[.65,20*3600+57*60],[.79,23*3600],[.945,86400+5010],[1,86400+5020],[1.173,86400+5030],[1.4,86400+4*3600],[1.67,86400+15*3600],[1.81,86400+23*3600],[1.91,172800+12*3600],[2,172800+14*3600],[2.631,172800+16.7*3600],[2.8,172800+18.4*3600]]
export function transportClock(t){
 const delta=t-2
 return delta<0 ? 31*delta-1185*Math.max(0,-delta-.07)**2 : 23*delta+93*Math.max(0,delta-.394)**2
}
function transportDate(offset){
 let lo=1.72,hi=2.94
 for(let k=0;k<25;k++){
  const m=(lo+hi)*.5
  if(transportClock(m)<offset)lo=m
  else hi=m
 }
 return (lo+hi)*.5
}
const pad=i=>String(i).padStart(2,'0')
export const chapterOf=t=> t<.78?0:t<1.78?1:t<2.75?2:t<5.5?3:t<8.5?4:5
export const chapters=['До аварии','Ночь на 26 апреля','Эвакуация','Первые годы','Сквозь асфальт','Лес в городе']
export const fragments=[
 'Горожане гуляют у дворца культуры. У входа вывешены афиши, на фасаде уже висит поздравление к Первому мая.',
 'В ночь на 26 апреля 1986 года на четвёртом энергоблоке Чернобыльской АЭС произошла авария. Вдали над станцией видно зарево.',
 '27 апреля около двух часов дня началась эвакуация жителей Припяти. К автобусам выходят с небольшими сумками и чемоданами.',
 'За пустыми окнами темнеют залы. Ветер заносит семена в швы у ступеней, на клумбах появляется первая поросль.',
 'По трещинам можно проследить, как трава постепенно пересекает площадь. Молодые деревья тянутся к окнам второго этажа.',
 'Между кронами ещё можно разглядеть вывеску «Энергетик». Найдите точку, с которой вы смотрели на неё в начале прогулки.'
]
export class Chronicle{
 constructor(){
  this.t=0;this.motion=null;this.reel=0;this.playing=false
  this.speed=1;this.shock=-50;this.sol=0;this.camp=0;this.paused=false

 }
 play(on=!this.playing){
  this.motion=null
  if(on&&this.t>=LAST-.001)this.assign(0,false)
  if(on&&!this.playing&&Math.abs(this.t-2)<.00001&&this.camp>.005){
   this.assign(transportDate((this.camp+32)%77-32),false)
   this.camp=0
  }
  this.reel=ramp(this.t,seekTable)
  this.playing=on
 }
 seek(goal,animate=true){
  this.play(false)
  goal=clamp(goal,0,LAST)
  const dist=Math.abs(this.t-goal)
  if(!animate||dist<.00001){
   if(animate&&Math.abs(goal-1)<.002){this.fire();this.onchapter?.(goal)}
   if(animate&&Math.abs(goal-2)<.002){this.camp=0;this.onchapter?.(goal)}
   this.motion=null
   this.assign(goal,false)
   return
  }
  this.motion={start:this.t,goal,elapsed:0,length:clamp(.62+Math.sqrt(dist)*.5,.42,2.39)}
  if(Math.abs(goal-2)<.003)this.camp=0
  this.onchapter?.(goal)
 }
 fire(){this.shock=0;this.onshock?.()}
 assign(t,cross=true){
  const old=this.t
  if(cross&&old<1&&t>=1&&t<1.51)this.fire()
  if((old<1.775||old>2.84)&&t>=1.775&&t<=2.84)this.camp=0
  this.t=t
 }
 advance(dt){
  if(this.paused)return
  this.sol+=dt
  if(this.shock>=0)this.shock+=dt
  if(this.motion){
   let m=this.motion
   m.elapsed+=dt
   let p=clamp(m.elapsed/m.length)
   let t=mix(m.start,m.goal,p*p*(3-2*p))
   if(p===1)t=m.goal
   this.assign(t,m.goal>.86&&m.goal<1.72)
   if(p===1){
    if(m.start>=1&&m.goal===1)this.fire()
    this.motion=null
   }
  }else if(this.playing){
   this.reel+=dt*this.speed
   this.assign(ramp(this.reel,stops))
   if(this.t>=LAST)this.play(false)
  }
  if(this.t<.925)this.shock=-1
  if(!this.playing&&!this.motion&&Math.abs(this.t-2)<.00001)this.camp+=dt
 }
 sample(){
  const t=this.t
  const i=Math.floor(t)
  const yr=mix(years[i],years[Math.min(i+1,LAST)],t-i),age=(yr-1986)/40
  let seconds=Math.round(ramp(t,clockTable))
  let day=Math.min(27,25+Math.floor(seconds/86400))
  const events=this.shock>=0&&t>=.999&&t<1.53?this.shock:9999
  if(t===1&&events<9999)seconds+=Math.min(18,Math.floor(events))
  const clock=pad(Math.floor(seconds/3600)%24)+':'+pad(Math.floor(seconds/60)%60)+(t>.89&&t<1.24?':'+pad(seconds%60):'')
  let twilight=smooth(.25,.601,t)*(1-smooth(.63,.88,t))+.673*smooth(1.267,1.43,t)*(1-smooth(1.43,1.659,t))
  const night=smooth(.503,.841,t)*(1-smooth(1.381,1.527,t))+smooth(1.725,1.803,t)*(1-smooth(1.843,1.885,t))
  twilight+=.805*smooth(1.675,1.747,t)*(1-smooth(1.756,1.805,t))+.786*smooth(1.827,1.864,t)*(1-smooth(1.868,1.912,t))
  const after=smooth(1.443,1.535,t)*(1-smooth(1.708,1.781,t))
  const flash=(Math.exp(-events*3.81)+(events>.59?.74*Math.exp(-(events-.59)*4.52):0))*smooth(1.35,1.13,t)
  const burn=(t>=1?1:0)*(1-smooth(1.27,1.803,t))
  const smoke=(t>=1?1:0)*smooth(-.14,4.88,events)*(1-smooth(2.36,2.97,t))
  const shuttle=Math.abs(t-2)<.00001&&!this.playing&&!this.motion?(this.camp+32)%77-32:transportClock(t)
  let title=t<2.819?day+' апреля 1986':String(Math.round(yr))
  let legend=t<.594?'Жизнь на площади':t<.944?'Вечер в Припяти':t<1?'Ночь над городом':t<1.33?'Авария на ЧАЭС':t<1.908?'После аварии':t<2.522?'Эвакуация':t<2.95?'Город опустел':chapters[chapterOf(t)]
  return {t,age,yr,clock,title,legend,events,night,twilight,flash,burn,smoke,shuttle,sol:this.sol,after,live:1-smooth(.393,.741,t),evac:smooth(1.798,1.97,t)*(1-smooth(2.51,2.761,t)),dusk:smooth(.35,.64,t)*(1-smooth(1.399,1.53,t))+smooth(1.714,1.779,t)*(1-smooth(1.851,1.894,t)),chapter:chapterOf(t)}
 }
}
