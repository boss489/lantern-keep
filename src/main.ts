import { HARBOR, formation, lit, turnBeam } from './expedition'
import { expeditionBrief, expeditionChoice, expeditionResult } from './expedition-ui'
import { sound, type Clip, type Priority } from './sound'
import './style.css'
import { initOffline, renderOffline, manageOffline, inspectOffline } from './offline'
import { trackSelection } from './selection'
import { Board } from './board'
import { world } from './landscape'
import * as engine from './engine'
import { ARENAS, nextLeg, stageFor, takesGift } from './relay'
import { trialOf, trialFor } from './trials'
import * as db from './profile'
import * as ui from './ui'
import * as panels from './panels'
import type { Game, Mode, Skin, TowerKind, Training } from './model'

const node=(id:string)=>document.getElementById(id)!
const app=node('app'), overlay=node('overlay'), toast=node('toast')
const store=new db.ProfileStore()
let p=store.load(), game:Game|null=null, board:Board|null=null
let stage=db.campaignGoal(p).stage, pad=-1, kind:TowerKind|null=null, speed=1, selling=false
let modal='', sku='', fileText='', lastCommand='', toastTimer=0, stale=false
const fired = new WeakMap<Game['towers'][number], number>()
let nextShot = 0
let frameTime=0,anim=0,checkpoint=0
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
const prefs=()=>document.body.classList.toggle('still',reducedMotion.matches||!p.settings.motion)
reducedMotion.addEventListener('change',prefs)
let offlineBack='close', challengeBack='challenge'
let opener:HTMLElement|null=null

const selection=trackSelection(app,()=>({pad,kind}),pick=>{
  if(!game||modal)return
  const next=game.towers.some(t=>t.pad===pick.pad)?null:pick.kind
  if(pad===pick.pad&&kind===next&&!selling)return
  pad=pick.pad;kind=next;selling=false
  refresh(game);paint(game)
})

function interruptSelection(){
  selection.cancel()
  if(selling&&game){
    selling=false
    refresh(game)
  }
}

function cue(key: Clip, volume: number, rate = 1, haptic = 0, priority?: Priority) {
  if(haptic&&p.settings.vibration)navigator.vibrate?.(haptic)
  sound.play(key, volume, rate, priority)
}

const shots = { star: 1.2, frost: .86, bloom: .72, volt: 1.55, bell: 1, prism: 1.36 } as const
function battleAudio(g: Game, now: number, firstNewId: number) {
  if (g.enemies.some(e => e.id >= firstNewId && engine.ENEMIES[e.kind].boss))
    sound.play('boss', .42, 1, 'boss')
  for (const t of g.towers) {
    if (t.shots === fired.get(t)) continue
    fired.set(t, t.shots)
    if (!t.shots || now < nextShot) continue
    nextShot = now + 115
    sound.play(t.kind === 'bell' || t.kind === 'frost' ? 'bell' : 'bolt', .12, shots[t.kind], 'detail')
  }
}
function notify(msg:string) {
  clearTimeout(toastTimer);toast.textContent=msg;toast.classList.add('shown')
  toastTimer=window.setTimeout(()=>toast.classList.remove('shown'),2350)
}
// Short confirmations occupy the existing hint line, never a road or control.
function battleNote(message:string) {
  const details=node('details')
  const note=document.createElement('strong')
  note.setAttribute('role','status')
  note.textContent=message
  details.append(note)
  window.setTimeout(()=>note.remove(),2000)
}
function dialog(id:string,html:string,keepScroll=false) {
  interruptSelection()
  const y=keepScroll?overlay.firstElementChild?.scrollTop||0:0
  if(id==='pause'||id==='intel'||id==='stale')sound.pause(true)
  if(!modal)opener=document.activeElement as HTMLElement
  modal=id
  app.inert=true
  overlay.innerHTML=`<section class="sheet" role="dialog" aria-modal="true" tabindex="-1">${html}</section>`
  ui.illustrate(overlay)
  const sheet=overlay.firstElementChild as HTMLElement
  const title=sheet.querySelector('h1,h2')
  if(title){title.id='sheet-title';sheet.setAttribute('aria-labelledby',title.id)}
  sheet.focus({preventScroll:true});sheet.scrollTop=y
}
function dismiss() {
  sound.pause(false)
  challengeBack='challenge'
  modal='';overlay.replaceChildren();app.inert=false;frameTime=0
  opener?.focus({preventScroll:true});opener=null
}
function conflict(){
  stale=true
  dialog('stale','<h2>다른 탭에서 저장했어요</h2><p>기록이 덮어써지지 않도록 멈췄어요. 최신 기록을 불러오세요.</p>'+ui.btn('reload','다시 불러오기','primary wide'))
}
function save() {
  if(stale)return false
  if(store.save(p))return true
  if(store.status==='stale')conflict()
  else notify('기기에 저장할 수 없어요. 설정에서 파일로 백업하세요.')
  return false
}
function map(n=stage) {
  if(stale)return
  stage=Math.max(1,Math.min(n,12))
  game=null;board=null;dismiss()
  app.innerHTML=ui.home(p,stage)
  ui.illustrate(app)
  renderOffline()
  world(node('world') as HTMLCanvasElement,Math.ceil(stage/4),p.skin)
}
window.addEventListener('resize',()=>{
  interruptSelection()
  if(!game&&node('world'))world(node('world') as HTMLCanvasElement,Math.ceil(stage/4),p.skin)
})
function resetPick() {selection.cancel();pad=-1;kind=null;selling=false}
function trainingHint(g:Game) {
  return !p.tutorial&&g.mode==='campaign'&&g.stage===1&&g.wave===0&&!g.towers.length
}
function paint(g:Game){
  const roar=engine.roarForecast(g)
  const warning=node('roar')
  const text=!roar?'':pad!==-1||kind?
    '포효 '+roar.seconds.toFixed(1)+'초'+(pad===-1?'':roar.pads[pad]?' · 범위 안':' · 범위 밖'):
    roar.towers.length?'포효 위험 · 탑 '+roar.towers.length+'기':'포효 범위에 탑 없음'
  if(warning.textContent!==text)warning.textContent=text
  // Use the very enemy that received the ring, even at a crowded crossing.
  const next=board?.paint(g,p.skin,p.settings.motion&&!reducedMotion.matches?anim:0,pad,kind,trainingHint(g),roar)
  const target=node('target')
  if(target){
    const label='다음 표적 · '+(next?engine.ENEMIES[next.kind].name:'사거리 내 없음')
    if(target.textContent!==label)target.textContent=label
  }
}
function refresh(g:Game) {
  const selected=g.towers.find(t=>t.pad===pad)
  const stage=stageFor(g), current=engine.waveIndex(g)+1
  const boss=g.enemies.find(e=>engine.ENEMIES[e.kind].boss)
  if(g.beacon){
    const beam=app.querySelector<HTMLButtonElement>('.beam')!
    const b=g.beacon, left=Math.ceil(b.cooldown/5)
    if(beam.dataset.lower!==String(b.lower)){
      beam.dataset.lower=String(b.lower)
      beam.innerHTML=ui.beaconControl(g)
      beam.setAttribute('aria-label','등대 방향 전환 · '+(b.lower?'아랫길':'윗길')+' 공격력 50% 증가')
    }
    const elapsed=g.time.toFixed(1)+'초'
    if(node('watch-time').textContent!==elapsed)node('watch-time').textContent=elapsed
    if(beam.disabled!==(left>0))beam.disabled=left>0
    const label=left?(left/10).toFixed(1)+'초':'방향 전환'
    if(node('turn').textContent!==label)node('turn').textContent=label
  }
  const fog=engine.fogClock(g)
  // Kills update the balance immediately. Only crossing the selected price
  // changes the command buttons or the projected medal.
  const gold=node('gold')
  if(gold.textContent!==String(g.gold)){
    gold.textContent=String(g.gold)
    for(const k of ui.towerList(g)){
      const button=app.querySelector('[data-do="tower:'+k+'"]')!
      button.classList.toggle('expensive',engine.TOWERS[k].cost>g.gold)
    }
  }
  const price=ui.selectionPrice(g,selected,kind)
  const key=[fog?.active,g.beacon?.lower,g.phase,g.wave,g.gold>=price,g.life,pad,kind,selling,selected?.level,selected?.focus,boss?.id,
    g.light&&!!g.enemies.length,g.light?.used,!!g.light?.left].join('/')
  if (key!==lastCommand){
    lastCommand=key
    node('life').textContent=g.life+'/'+g.maxLife
    node('wave').textContent='웨이브 '+current+'/'+stage.waves.length
    const controls=ui.command(g,pad,kind,trainingHint(g),selling)
    // Preserve the two-second upgrade/sale status across unrelated HUD updates.
    const details=node('details')
    if(details.dataset.last!==controls.detail){
      details.innerHTML=controls.detail
      details.dataset.last=controls.detail
    }
    const focus=selected?.kind||kind
    if(g.beacon){
      const watch=formation(g,current-1)
      node('stage-name').textContent=(g.beacon.storms.includes(current)?'폭풍 · ':'')+watch.name
    }
    node('tactic').textContent=focus?engine.TOWERS[focus].description:boss?engine.ENEMIES[boss.kind].description:stage.tip
    if(node('command').dataset.last!==controls.buttons){
      node('command').innerHTML=controls.buttons
      node('command').dataset.last=controls.buttons
      ui.illustrate(node('command'))
    }
    const trial=trialOf(g)
    if(trial)node('trial-meter').innerHTML=ui.trialMeter(g,selected,price,selling)
    for(const k of ui.towerList(g)) {
      const button=app.querySelector<HTMLElement>('[data-do="tower:'+k+'"]')!
      button.classList.toggle('chosen',kind===k)
      button.classList.toggle('inspected',selected?.kind===k)
      button.setAttribute('aria-pressed',String(kind===k))
    }
    stage.pads.forEach((_,i)=>{
      const t=g.towers.find(t=>t.pad===i)
      const charged=lit(g,i)?' 등대 조명':trial?.charged?.[current-1].includes(i)?' 번개 표식':''
      const focus=t?.focus==='sage'?' 술사 우선':''
      const cover=fog&&t?.kind!=='bell'?(engine.sheltered(g,i)?' 종루 보호':' 안개에 노출'):''
      const button=app.querySelector('[data-do="pad:'+i+'"]')!
      button.setAttribute('aria-pressed',String(pad===i))
      button.setAttribute('aria-label',(i+1)+'번 자리 '+(t?engine.TOWERS[t.kind].name+' '+t.level+'단계':'비어 있음')+charged+cover+focus)
    })
  }
  if(fog){
    const clock=node('fog-clock'),text=ui.weather(fog)
    if(clock.textContent!==text)clock.textContent=text
  }
  if(boss&&node('boss'))node('boss').textContent=engine.ENEMIES[boss.kind].name+'  '+boss.hp+' / '+boss.maxHp+(boss.barrier?' · 방패 '+boss.barrier:'')
  if(boss&&node('countdown')){
    const left=(Math.ceil(boss.ability*10)/10).toFixed(1)
    node('countdown').textContent=ARENAS.find(a=>a.boss===boss.kind)!.skill+' '+left+'초'
  }
  node('bar').style.width=(g.phase==='ready'?0:100*g.spawned/stage.waves[current-1].length)+'%'
}
function finish(g:Game) {
  const previousBest=p.stars[g.stage-1]
  const prize=db.finish(p,g)
  if(!prize){conflict();return}
  save()
  if(stale)return
  cue(g.stars?'bell':'wave',.36,g.stars?1.18:.68,45,'signal')
  dialog('result',g.beacon?expeditionResult(g,p,prize):
    g.mode==='trial'?panels.trialResult(g,p,prize):
    g.mode==='relay'?panels.relayResult(g,p,prize.coins):ui.result(g,prize,p,previousBest))
}
function launch(g:Game,resume=false){
  if(stale)return
  dismiss();game=g
  if(g.beacon)p.voyage={game:g,docked:false}
  else p.game=g
  if(g.mode==='campaign')stage=g.stage
  nextShot = 0
  for (const t of g.towers) fired.set(t, t.shots)
  speed=1;resetPick();lastCommand='';checkpoint=g.time
  app.innerHTML=ui.battle(g,p)
  ui.illustrate(app)
  board=new Board(node('board') as HTMLCanvasElement,g)
  refresh(g);paint(g)
  if(g.phase==='won'||g.phase==='lost'){finish(g);return}
  if(!resume)save()
  if(stale)return
  if(g.phase==='choice')dialog('perks',g.beacon?expeditionChoice(g):ui.perks(g))
  else if(resume)dialog('pause',panels.pauseView(g))
  else if(trainingHint(g))dialog('intro',panels.intro(p.skin))
}
function start(n:number,mode:Mode='campaign',gift?:string) {
  if(mode==='campaign'&&n>db.unlocked(p))return
  const day=db.today()
  // IDs are local settlement keys. Mobile LAN previews may lack randomUUID.
  const id=crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
  const fresh=engine.createGame(n,mode,p.training,id,day,ui.seedFor(mode,day,n),gift)
  if(!fresh.beacon&&mode!=='trial'&&p.stars[3])fresh.light={used:false,left:0}
  launch(fresh)
}
function react(g:Game) {
  if(g.phase==='wave'||g.phase==='ready')return
  resetPick();paint(g)
  if(g.phase==='choice'){
    cue('bell',.28,1.2,12,'signal')
    const gems=g.beacon?db.checkpointExpedition(p,g):0
    save()
    if(!stale)dialog('perks',g.beacon?expeditionChoice(g,gems):ui.perks(g))
  }else finish(g)
}
function frame(now:number) {
  requestAnimationFrame(frame)
  const dt=frameTime?Math.max(0,Math.min(.12,(now-frameTime)/1000)):0
  frameTime=now
  if(!game||modal||document.hidden)return
  anim+=dt
  const g=game
  if(g.phase==='wave'){
    const hp=g.life,kills=g.kills,firstNewId=g.nextId
    engine.step(g,dt*speed)
    battleAudio(g,now,firstNewId)
    if(g.phase==='wave'){
      if(hp>g.life)cue('wave',.29,.75,28)
      else if(g.kills>kills)sound.play('build',.09,1.38,'detail')
    }
    refresh(g)
    if(g.phase!=='wave'){react(g);return}
    if(g.time-checkpoint>=1){checkpoint=g.time;save()}
  }
  paint(g)
}
function pause() {
  if(!game||stale||game!==db.activeGame(p))return
  save()
  if(!stale)dialog('pause',panels.pauseView(game))
}
function persistHidden(){
  if(!game||game!==db.activeGame(p)||stale)return
  if(!modal)pause()
  // Other sheets already checkpointed the game. Don't stale another tab
  // simply because a restored pause screen was closed or put to sleep.
  else if(modal==='intel'||store.status==='unavailable')save()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)persistHidden()})
document.addEventListener('freeze',persistHidden)
window.addEventListener('pagehide',persistHidden)
window.addEventListener('storage',e=>{if(e.key===db.SAVE_KEY&&!stale)conflict()})

function download(){
  const url=URL.createObjectURL(new Blob([store.export(p)],{type:'application/json'}))
  const a=document.createElement('a')
  a.download='lantern-keep-'+db.today()+'.json';a.href=url;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
overlay.addEventListener('change',async ev=>{
  const el=ev.target as HTMLInputElement,file=el.files?.[0]
  if(!file||el.id!=='file'||stale)return
  el.value=''
  if(file.size>2_000_000){notify('백업 파일이 너무 커요.');return}
  try { fileText=await file.text() }catch{notify('파일을 읽을 수 없어요.');return}
  if(!stale)dialog('import',panels.confirmBox('기록을 복원할까요?','현재 전투와 보유 재화, 업적을 포함한 모든 기록이 백업 파일의 내용으로 바뀌어요.','import-ok','settings'))
})
function openShop(keep=false) { map();dialog('shop',panels.shop(p),keep) }
function awards(){dialog('missions',panels.awards(p),modal==='missions')}
function acted(ok:boolean,message:string) {
  if(!ok){notify('지금은 진행할 수 없어요.');return}
  save()
  if(stale)return
  notify(message);cue('bell',.23,1.3,12)
}
function handle(action:string,arg:string) {
  if(action==='reload'){location.reload();return}
  if(stale)return
  const g=game, n=Number(arg)
  let note=''
  switch(action){
    case 'close': if(modal==='paused-intel')pause();else dismiss();return
    case 'chapter': {
      const ch=Math.ceil(stage/4)+n,first=ch*4-3
      map(Math.max(first,Math.min(db.unlocked(p),ch*4)));return
    }
    case 'stage':map(n);return
    case 'frontier':map(db.campaignGoal(p).stage);return
    case 'quick':challengeBack='close';handle(arg,'');return
    case 'practice':case 'free':start(n,'free');return
    case 'play': start(stage);return
    case 'daily': start(ui.dailyMap(db.today()),'daily');return
    case 'expedition':dialog('expedition',expeditionBrief(p,challengeBack));return
    case 'expedition-start':
      if(p.voyage){
        p.voyage.docked=false
        save()
        launch(p.voyage.game,true)
      }else start(HARBOR.id,'expedition')
      return
    case 'trials':
      if(modal==='book')challengeBack=trialFor(n)!.escort?'enemies:guard':'book:'+trialFor(n)!.towers[0]
      if(g)map()
      dialog('trials',panels.trials(p,arg?n:undefined,challengeBack));return
    case 'trial-start':start(n,'trial');return
    case 'relay':
      if(g)map() // Leave a settled result before returning to the challenge list.
      dialog('relay',panels.relay(p,arg?n:nextLeg(p.relay),challengeBack));return
    case 'relay-start':start(ARENAS[nextLeg(p.relay)].id,'relay',arg||undefined);return
    case 'relay-reset':
      dialog('relay-confirm',panels.confirmBox('첫 전투부터 시작할까요?','이번 연전의 승리 기록만 지워요. 받은 코인과 완주 기록은 그대로 남아요.','relay-reset-ok','relay'))
      return
    case 'relay-reset-ok':
      if(p.relay){p.relay.legs=[];save()}
      if(!stale)dialog('relay',panels.relay(p,undefined,challengeBack))
      return
    case 'challenge':dialog('challenge',panels.challenges(p));return
    case 'train':dialog('train',panels.training(p));return
    case 'level':
      acted(db.train(p,arg as keyof Training),'왕국이 한 단계 성장했어요.')
      if(!stale){map();dialog('train',panels.training(p))}return
    case 'missions':awards();return
    case 'campaign-awards':map(db.campaignGoal(p).stage);awards();return
    case 'claim':
      acted(db.claim(p,arg),'업적 보상을 받았어요.')
      if(!stale){
        const y=overlay.firstElementChild?.scrollTop
        map();awards();overlay.firstElementChild!.scrollTop=y||0
      }
      return
    case 'book':case 'enemies':dialog('book',panels.book(p,action==='enemies',arg));return
    case 'shop':dialog('shop',panels.shop(p));return
    case 'equip':acted(db.equip(p,arg as Skin),'외형을 바꿨어요.');if(!stale)openShop();return
    case 'billing':case 'ads':case 'exchange':
      sku=arg;dialog('payment',panels.payment(sku,action==='exchange'));return
    case 'buy':acted(db.buy(p,arg),'외형을 얻었어요. 공방에서 적용하세요.');if(!stale)openShop();return
    case 'outcome':{
      const outcome=arg as db.Outcome
      const ok=sku?db.mockPurchase(p,sku,outcome):db.mockAd(p,outcome)
      if(ok)acted(ok,sku?'모의 구매 완료 · 외형을 얻었어요.':'코인 15개를 받았어요.')
      else notify(outcome==='cancel'?'취소했어요. 지급된 보상은 없어요.':'처리하지 못했어요. 재화는 그대로예요.')
      if(!stale)openShop()
      return
    }
    case 'restore':{
      const added=db.restore(p)
      acted(true,added?'외형 '+added+'개를 복원했어요.':'현재 저장된 구매 내역과 일치해요.')
      if(!stale)openShop()
      return
    }
    case 'offline':
      if(modal!=='pack-confirm')offlineBack=modal==='settings'?'settings':'close'
      dialog('offline',panels.offline(offlineBack));renderOffline();void inspectOffline();return
    case 'pack-remove':
      dialog('pack-confirm',panels.confirmBox('오프라인 파일을 지울까요?','다음에 열 때 인터넷 연결이 필요해요. 전투와 보상 기록은 그대로 남아요.','pack-delete','offline'));return
    case 'pack-save':case 'pack-install':case 'pack-apply':case 'pack-delete':
      if(action==='pack-delete')handle('offline','')
      if(action==='pack-apply'&&store.status==='unavailable'){
        notify('자동 저장이 막혀 있어요. 먼저 설정에서 기록을 백업하세요.');return
      }
      void manageOffline(action,()=>!stale&&!game&&modal==='offline');return
    case 'settings':dialog('settings',panels.options(p,!!g));return
    case 'toggle':{
      const key=arg as keyof typeof p.settings
      p.settings[key]=!(p.settings[key]??true);prefs();save()
      if(key==='sound'||key==='music')sound.configure(p.settings)
      if(!stale)dialog('settings',panels.options(p,!!g),true)
      return
    }
    case 'guide':dialog('guide',panels.intro(p.skin));return
    case 'guide-ok':if(modal==='guide')dialog('settings',panels.options(p,!!g));else dismiss();return
    case 'export':download();return
    case 'import':node('file').click();return
    case 'import-ok':{
      const loaded=store.import(p,fileText);fileText=''
      if(loaded){p=loaded;init();notify('백업을 복원했어요.')}
      else if(store.status==='stale')conflict()
      else {dialog('settings',panels.options(p,!!g));notify('복원할 수 없어요. 백업 파일과 저장 공간을 확인하세요.')}
      return
    }
  }
  if(!g)return
  const built=g.towers.find(t=>t.pad===pad)
  switch(action){
    case 'dock':
      if(p.voyage?.game===g){
        p.voyage.docked=true
        if(save())map()
        else p.voyage.docked=false
      }
      return
    case 'beam':
      if(turnBeam(g)){cue('bell',.25,g.beacon!.lower ? .86 : 1.18,10);save()}
      break
    case 'pause':pause();return
    case 'intel':dialog(modal==='pause'?'paused-intel':'intel',panels.intel(g,p,built?.kind||kind));return
    case 'next':start(db.campaignGoal(p).stage);return
    case 'restart':case 'leave':
      dialog('confirm',panels.confirmBox(action==='restart'?'다시 도전할까요?':'지도로 나갈까요?',g.beacon?
        '첫 웨이브부터 다시 시작해요. 달성한 기록과 받은 보석은 남아요.':g.mode==='relay'?
        '이번 전투의 탑과 불씨는 초기화돼요. 앞서 이긴 전투의 기록은 남아요.':'진행 중인 전투가 끝나고 이번 전투의 불씨와 축복은 사라져요.',action==='restart'?'retry':'home','pause'))
      return
    case 'retry':
      start(g.mode==='daily'?ui.dailyMap(db.today()):g.stage,g.mode,takesGift(g.mode,g.stage)?g.perks[0]:undefined)
      return
    case 'home':
      if(p.game){p.game=null;save()}
      map(g.mode==='campaign'&&g.phase==='won'?db.campaignGoal(p).stage:stage);return
    case 'speed':speed=speed%3+1;app.querySelector('.speed')!.textContent=speed+'×';return
    case 'light':
      if(engine.ignite(g)){cue('bell',.31,.79,18);save()}
      break
    case 'pad':
      selling=false
      if(pad===n)resetPick()
      else {pad=n;if(g.towers.some(t=>t.pad===n))kind=null}
      break
    case 'tower':
      if(arg==='bell'&&!db.canUseBell(p,g)){battleNote('캠페인 1-1에서 승리하면 종루가 열려요.');return}
      if(built)resetPick()
      kind=kind===arg?null:arg as TowerKind;break
    case 'deselect':resetPick();break
    case 'ask-sell':selling=true;break
    case 'cancel-sell':selling=false;break
    case 'sell':if(selling&&built&&engine.sell(g,pad)){
      resetPick();save();note='판매 완료 · 불씨 +'+engine.refund(built)
    }break
    case 'build':if(kind&&(kind!=='bell'||db.canUseBell(p,g))&&engine.build(g,pad,kind)){
      if(g.mode==='campaign'&&g.stage===1)p.tutorial=true
      cue('build',.4,1,12);resetPick();save()
    }break
    case 'focus':if(engine.toggleFocus(g,pad))save();break
    case 'upgrade':if(engine.upgrade(g,pad)){
      cue('bell',.23,1.15,12);resetPick();save();note='강화 완료 · '+built!.level+'단계'
    }break
    case 'wave':
      if(engine.startWave(g)){toast.classList.remove('shown');cue('wave',.4,1,16,'signal');resetPick();save()}
      break
    case 'perk':if(engine.choose(g,arg)){
      resetPick();dismiss();save();cue('bell',.22,1.4)
    }break
  }
  refresh(g);paint(g)
  if(note)battleNote(note)
}
document.addEventListener('click',ev=>{
  const hit=(ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-do]')
  if(!hit||hit.disabled||hit.closest('[inert]'))return
  const id=selection.action(ev,hit)
  if(!id)return
  toast.classList.remove('shown')
  app.querySelector('#details strong')?.remove()
  const [action,arg='']=id.split(':')
  if (!['build','wave','upgrade','toggle','pause','intel','light','beam','perk'].includes(action))
    sound.play('build', .08, 1.6, 'detail')
  handle(action,arg)
  sound.unlock()
})
document.addEventListener('keydown',ev=>{
  if(ev.key!=='Escape')return
  if(!modal)pause()
  else if(modal==='offline')handle(offlineBack,'')
  else if(modal==='pack-confirm')handle('offline','')
  else if(modal==='trials'||modal==='relay'||modal==='expedition')overlay.querySelector<HTMLButtonElement>('.heading button')?.click()
  else if(modal==='relay-confirm')dialog('relay',panels.relay(p,undefined,challengeBack))
  else if(modal==='guide'||modal==='import')handle('settings','')
  else if(game&&(modal==='settings'||modal==='confirm'))pause()
  else if(!['perks','result','stale'].includes(modal))handle('close','')
  sound.unlock()
})
function init(){
  sound.configure(p.settings)
  prefs()
  const current=db.activeGame(p)
  if(current)launch(current,true)
  else map(db.campaignGoal(p).stage)
  if(store.status==='recovered')notify('백업에서 저장 기록을 복구했어요.')
  if(store.status==='corrupt')notify('저장 기록을 읽을 수 없어요. 설정에서 백업 파일을 복원하세요.')
  if(store.status==='unavailable')notify('자동 저장이 막혀 있어요. 설정에서 파일로 백업하세요.')
}
initOffline()
init()
requestAnimationFrame(frame)
