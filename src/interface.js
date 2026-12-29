import {chapters,fragments,clamp,labels,years,LAST} from './chronicle.js'
import {Archive} from './archive.js'
import {views} from './camera.js'
export const $=id=>document.getElementById(id)
export const glyph=k=>'<svg aria-hidden="true"><use href="#ic-'+k+'"/></svg>'
export const changeIcon=(id,k)=>$(id).querySelector('use')?.setAttribute('href','#ic-'+k)
const forceText=(id,v)=>{if($(id).textContent!==v)$(id).textContent=v}
const ui=(id,cb)=>$(id).addEventListener('click',cb)
const stops=[0,1,2,3.4,6.25,11]
export const flash=(id,power=1,ms=216)=>$(id).animate([{opacity:power},{opacity:0}],{duration:ms,easing:'ease-out'})
export const say=(text,duration=2450)=>{
 let msg=$('notice')
 msg.textContent=text;msg.classList.add('show')
 clearTimeout(say.timer)
 say.timer=setTimeout(()=>msg.classList.remove('show'),duration)
}
export function syncAudio(audio){
 changeIcon('audio',audio.sound?'audio':'off')
 $('audio').setAttribute('aria-label',audio.sound?'Выключить звук':'Включить звук')
}
export class Interface{
 constructor(app){
  this.app=app
  this.clock=app.clock
  this.rig=app.rig
  this.db=new Archive()
  this.db.load.then(()=>this.count())
  this.pane=$('dialog');this.page=$('contents')
  this.items=[]
  this.buildRuler()
  document.fonts?.ready.then(()=>{this.lastW=-1;this.updateLabels(this.clock.t)})
  this.addMenus()
  this.loopRate=1
  this.refresh(this.clock.sample())
 }
 addMenus(){
  const {clock,rig,app}=this
  $('cameraList').innerHTML=views.map((v,i)=>'<button data-i="'+i+'">'+glyph('check')+v.name+'<kbd>'+(i+1)+'</kbd></button>').join('')
  this.viewChanged(0)
  $('cameraList').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{this.popup(false);rig.goto(i)})
  ui('location',()=>this.popup($('cameras').hidden))
  ui('home',()=>{rig.goto(0);this.popup(false)})
  ui('album',()=>this.gallery())
  ui('shoot',event=>this.capture(!!event?.shiftKey))
  ui('settings',()=>this.configure())
  ui('story',()=>this.describe())
  ui('close',()=>this.close())
  ui('audio',()=>{app.audio.toggle();syncAudio(app.audio);app.persist()})
  syncAudio(app.audio)
  ui('play',()=>this.toggle())
  ui('rate',()=>{
   const choices=[1,1.5,2,.5]
   clock.speed=choices[(choices.indexOf(clock.speed)+1)%choices.length]
   this.updateSpeed()
   app.persist()
  })
  ui('full',async()=>{
   try{
    let doc=document.documentElement
    if(document.fullscreenElement)await document.exitFullscreen()
    else if(document.webkitFullscreenElement)document.webkitExitFullscreen()
    else if(doc.requestFullscreen)await doc.requestFullscreen()
    else if(doc.webkitRequestFullscreen)doc.webkitRequestFullscreen()
    else say('Браузер не поддерживает полный экран')
   }catch{say('Не удалось открыть полный экран')}
  })
  const onFull=()=>{
   const full=document.fullscreenElement||document.webkitFullscreenElement
   changeIcon('full',full?'shrink':'full')
   $('full').setAttribute('aria-label',full?'Выйти из полноэкранного режима':'На весь экран')
  }
  document.addEventListener('fullscreenchange',onFull)
  document.addEventListener('webkitfullscreenchange',onFull)
  document.addEventListener('pointerdown',e=>{
   if(!e.target.closest('.anchor'))this.popup(false)
  })
  this.pane.addEventListener('click',e=>{
   if(e.target===this.pane){
    const r=this.pane.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)this.close()
   }
  })
  this.pane.addEventListener('close',()=>{this.clock.paused=false;this.rig.reset();$('viewport').focus({preventScroll:true})})
  this.updateSpeed()
 }
 updateSpeed(){$('rate').textContent=String(this.clock.speed).replace('.',',')+'×'}
 toggle(){
  const c=this.clock
  c.play()
  if(c.playing&&c.t<.06)this.rig.onTime(c.sample())
  this.refresh(c.sample())
 }
 popup(show){
  $('cameras').hidden=!show
  $('location').setAttribute('aria-expanded',String(show))
  if(show)this.rig.reset()
 }
 viewChanged(i){
  forceText('viewName',views[i].name)
  $('cameraList').querySelectorAll('button').forEach((b,j)=>b.classList.toggle('active',i===j))
 }
 updateLabels(t){
  let index=Math.round(t)
  if(index===this.lastIndex&&this.lastW===innerWidth)return
  this.lastIndex=index;this.lastW=innerWidth
  this.items.forEach(([mark,label],j)=>{
   mark.classList.toggle('hot',j===index);label.classList.toggle('hot',j===index)
  })
  // Keep the selected date and either endpoint when possible, then fit the other labels.
  // Read actual glyph widths once on a mark change or resize, including fallback fonts.
  const ranges=this.items.map(([_,label])=>label.getBoundingClientRect())
  const filled=[],shown=new Set()
  for(const i of [index,0,11,2,6,8,4,10,1,3,5,7,9]){
   const box=ranges[i]
   if(!box.width||shown.has(i)||filled.some(b=>box.left<b.right+5&&box.right>b.left-5))continue
   filled.push(box);shown.add(i)
  }
  this.items.forEach(([_,label],i)=>{label.style.visibility=shown.has(i)?'visible':'hidden'})
 }
 refresh(s){
  const {clock}=this
  this.updateLabels(s.t)
  forceText('date',s.title);forceText('digital',s.t<2.8?s.clock:'')
  forceText('legend',s.legend)
  if(this.last!==s.t){
   $('ruler').style.setProperty('--dot',100*s.t/LAST+'%')
   $('ruler').setAttribute('aria-valuenow',s.t.toFixed(3))
   $('ruler').setAttribute('aria-valuetext',s.title+' '+(s.t<2.8?s.clock:''))
   this.last=s.t
  }
  const icon=clock.playing?'pause':s.t>=LAST?'replay':'play'
  if(this.prevIcon!==icon){
   changeIcon('play',icon)
   let name=clock.playing?'Пауза':icon==='replay'?'Сначала':'Запустить хронологию'
   $('play').setAttribute('aria-label',name)
   $('play').title=name+' · Пробел'
   this.prevIcon=icon
  }
 }
 buildRuler(){
  const {clock}=this
  const ruler=$('ruler'),ticks=$('ticks')
  for(let i=0;i<=LAST;i++){
   let mark=document.createElement('b'),label=document.createElement('span')
   label.textContent=labels[i];label.style.left=mark.style.left=i/LAST*100+'%'
   if([1,3,5,7,9,10].includes(i))label.classList.add('drop')
   if(![0,2,6,11].includes(i))label.classList.add('small-hide')
   this.items.push([mark,label])
   ticks.append(mark,label)
   if(i===LAST)break
   let count=i===3?8:10
   for(let j=1;j<count;j++){
    let tick=document.createElement('i')
    tick.style.left=(i+j/count)/LAST*100+'%'
    tick.className=j===count/2?'med':j%2?'fifth':'mini'
    ticks.appendChild(tick)
   }
  }
  const pos=e=>{
   const rect=ruler.getBoundingClientRect()
   return clamp((e.clientX-rect.left)/rect.width)*LAST
  }
  const showHint=(x,mouse)=>{
   ruler.style.setProperty('--hint',clamp(x/LAST,.037,.963)*100+'%')
   const i=Math.floor(x),year=years[i]+(years[Math.min(i+1,LAST)]-years[i])*(x-i)
   $('hint').textContent=x<2.71?['25 апреля','26 апреля','27 апреля'][Math.min(2,Math.round(x))]:String(Math.round(year))
   ruler.classList.toggle('hover',mouse)
  }
  const snap=x=>{
   if(x<2.77)return Math.round(x)
   let i=Math.floor(x)
   let diff=years[i+1]-years[i]
   return diff?i+Math.round((x-i)*diff)/diff:Math.round(x)
  }
  let grab=null
  ruler.addEventListener('pointerdown',e=>{
   if(e.button!==0||grab)return
   e.preventDefault()
   $('viewport').focus({preventScroll:true})
   ruler.setPointerCapture(e.pointerId)
   clock.play(false)
   grab={x:e.clientX,drag:false}
   showHint(pos(e),true)
  })
  ruler.addEventListener('pointermove',e=>{
   let t=pos(e)
   showHint(t,e.pointerType!=='touch'||!!grab)
   if(!grab)return
   if(Math.abs(grab.x-e.clientX)>3)grab.drag=true
   if(grab.drag)clock.seek(t,false)
  })
  ruler.addEventListener('pointerup',e=>{
   if(!grab)return
   const t=pos(e)
   const goal=grab.drag&&t<2.7&&Math.abs(t-Math.round(t))>.125?t:snap(t)
   clock.seek(goal,!grab.drag||Math.abs(t-goal)>.001||goal===1)
   grab=null
   ruler.classList.remove('hover')
  })
  ruler.addEventListener('pointerleave',()=>{if(!grab)ruler.classList.remove('hover')})
  ruler.addEventListener('pointercancel',()=>{grab=null;ruler.classList.remove('hover')})
  ruler.addEventListener('keydown',e=>{
   let t=clock.motion?.goal??clock.t
   if(e.code==='ArrowLeft')t=t>3?Math.max(3,Math.round((t-.211)*20)/20):Math.ceil(t)-1
   else if(e.code==='ArrowRight')t=t>=3?t+.211:Math.floor(t)+1
   else if(e.code==='Home')t=0
   else if(e.code==='End')t=LAST
   else return
   e.preventDefault();e.stopPropagation();clock.seek(snap(clamp(t,0,LAST)))
  })
 }
 open(title,body,back=null,cls=''){
  document.exitPointerLock?.()
  this.popup(false)
  this.clock.paused=true;this.rig.reset()
  this.pane.className=cls
  $('panelTitle').textContent=title
  $('back').hidden=!back
  $('back').onclick=back
  this.page.innerHTML=body
  if(!this.pane.open)this.pane.showModal()
  this.page.scrollTop=0
  $('close').focus({preventScroll:true})
 }
 close(){if(this.pane.open)this.pane.close()}
 describe(){
  let s=this.clock.sample()
  this.open(s.title,'<div class="group guide"><p><b>'+s.legend+'</b></p><p>'+fragments[s.chapter]+'</p><div class="actions"><button class="action" id="about">О реконструкции</button><button class="action primary" id="next">Продолжить прогулку</button></div></div>')
  ui('next',()=>this.close())
  ui('about',()=>this.open('О реконструкции',$('credits').innerHTML,()=>this.describe()))
 }
 configure(){
  const {app,rig}=this,eng=app.engine
  this.open('Настройки',$('preferences').innerHTML)
  const mode=[...$('modes').querySelectorAll('button')]
  const select=()=>mode.forEach((b,i)=>{b.classList.toggle('active',eng.q===i);b.setAttribute('aria-pressed',String(eng.q===i))})
  select()
  mode.forEach((b,i)=>b.onclick=()=>{app.quality(i);select();app.persist()})
  const bind=(id,val,f,bool=false)=>{
   let el=$(id)
   if(bool)el.checked=val
   else el.value=Math.round(val*100)
   el.oninput=()=>{f(bool?el.checked:Number(el.value)/100);app.persist()}
  }
  bind('exposure',eng.bright,v=>{eng.bright=v;app.needsRedraw=true})
  bind('volume',app.audio.master,v=>{app.audio.master=v;app.audio.toggle(v>0);syncAudio(app.audio)})
  bind('sens',rig.sensitivity,v=>rig.sensitivity=v)
  bind('cuts',rig.auto,v=>{rig.auto=v;if(v)rig.onTime(this.clock.sample(),true);else rig.base=null},true)
  bind('quiet',rig.reduced,v=>rig.reduced=v,true)
  ui('how',()=>this.open('Управление',$('instructions').innerHTML,()=>this.configure()))
  ui('about',()=>this.open('О реконструкции',$('credits').innerHTML,()=>this.configure()))
 }
 count(){forceText('score',this.db.count+'/6')}
 async capture(ultra=false){
  if(this.pending||this.pane.open)return
  this.pending=true
  try{
   const app=this.app,s=this.clock.sample()
   const before=this.db.count
   const frame=app.capture(s,ultra)
   if(!this.rig.reduced)flash('shutter',.5,247)
   await this.db.insert({...frame,chapter:s.chapter,location:this.rig.index,pose:{...this.rig.pos},t:s.t,title:s.title+(s.t<2.8?' · '+s.clock:'')})
   this.count()
   say((ultra?'4K   ·   ':'')+(this.db.count===6&&before===5?'Все шесть глав собраны':this.db.persistent?'Снимок в альбоме':'Снимок сохранён до закрытия игры')+'  ·  '+this.db.count+'/6')
  }catch(e){say('Не удалось сохранить снимок');console.warn(e)}
  finally{this.pending=false}
 }
 gallery(){
  const arc=this.db
  const body=chapters.map((title,n)=>{
   const pics=arc.forChapter(n)
   return '<button class="negative '+(pics.length?'filled':'')+'" data-chapter="'+n+'">'+(pics.length?'<img alt="" src="'+pics[0].image+'">':glyph('camera'))+'<small>0'+(n+1)+(pics.length>1?' · '+pics.length+' кадр.':'')+'</small><span>'+title+'</span></button>'
  }).join('')
  const lead=arc.count===6?'Вы собрали все шесть глав. Откройте снимок, чтобы сравнить его с другим годом.':'Сделайте по снимку в каждом периоде. Выберите пустой кадр, чтобы перейти к нему.'
  this.open('Фотоальбом','<div class="group"><div class="album-intro"><span>'+lead+'</span><b>'+arc.count+'/6</b></div><div class="album-grid">'+body+'</div>'+(arc.persistent?'':'<p>Браузер ограничил локальное хранилище. Скачайте важные кадры, прежде чем закрыть игру.</p>')+'</div>',null,'wide')
  this.page.querySelectorAll('[data-chapter]').forEach((b,n)=>b.onclick=()=>{
   const e=arc.forChapter(n)[0]
   if(e)this.photo(e)
   else{this.close();this.clock.seek(stops[n]);say('Нажмите F или кнопку «Снимок»')}
  })
 }
 photo(e){
  const group=this.db.forChapter(e.chapter)
  const strip=group.length<=1?'':'<div class="preview-strip">'+group.map(f=>'<button class="'+(e.id===f.id?'active':'')+'"><img src="'+f.image+'" alt="'+f.title+'"></button>').join('')+'</div>'
  const tools='<div class="actions"><a class="action primary" href="'+e.image+'" download="Припять · '+e.title.replaceAll(':','-')+'.jpg">'+glyph('save')+'Скачать</a><button id="return" class="action">Встать здесь</button>'+(this.db.entries.length>1?'<button id="compare" class="action">'+glyph('diptych')+'Сравнить</button>':'')+'<div class="spacer"></div><button class="action" id="erase">Удалить</button></div>'
  this.open(e.title,'<div class="group"><div class="viewer"><img src="'+e.image+'" alt="'+e.title+'"></div>'+tools+strip+'</div>',()=>this.gallery(),'screen')
  ui('return',()=>{
   this.close()
   this.clock.seek(e.t,false)
   this.rig.onTime(this.clock.sample())
   this.rig.setPosition(e.pose,e.location);this.rig.base=null
  })
  ui('erase',()=>{
   if($('erase').dataset.yes){
    this.db.remove(e.id).then(()=>{this.gallery();this.count()}).catch(()=>say('Не удалось удалить снимок'))
   }else{$('erase').textContent='Подтвердить удаление';$('erase').dataset.yes='true'}
  })
  if($('compare'))ui('compare',()=>this.compare(e))
  this.page.querySelectorAll('.preview-strip button').forEach((b,j)=>b.onclick=()=>this.photo(group[j]))
 }
 compare(first){
  const others=this.db.entries.filter(e=>e.id!==first.id).sort((a,b)=>Number(b.location===first.location)-Number(a.location===first.location)||Math.abs(b.t-first.t)-Math.abs(a.t-first.t))
  const opts=others.map((e,j)=>'<option value="'+j+'">'+e.title+' · '+views[e.location].name+'</option>').join('')
  this.open('Сравнение','<div class="group"><div class="viewer" id="match" style="--x:50%"><img alt="" id="after" src="'+others[0].image+'"><img class="before" alt="" src="'+first.image+'"><em></em><input id="curtain" aria-label="Граница кадров" type="range" max="100" min="0" value="50"></div><div class="caption-pair"><span>'+first.title+'</span><span id="otherTitle">'+others[0].title+'</span></div><select aria-label="Второй кадр" id="second">'+opts+'</select></div>',()=>this.photo(first),'screen')
  $('curtain').oninput=()=>{$('match').style.setProperty('--x',$('curtain').value+'%')}
  $('second').onchange=()=>{
   const other=others[Number($('second').value)]
   $('after').src=other.image;$('otherTitle').textContent=other.title
  }
 }
}
