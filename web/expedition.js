const roomKinds = {
  normal: ['일반방','일반 전투 · 골드 보상'],
  elite: ['엘리트방','강한 적 · 추가 골드와 높은 드롭 확률'],
  event: ['?방','무슨 일이 생길지 모르는 방'],
  shop: ['상점방','골드로 전리품 구매'],
  boss: ['보스방','이 층의 보스를 처치하면 다음 층이 열립니다']
};
const floorSizes=[5,6,7];
const paylines = [
  [0,1,2], [3,4,5], [6,7,8],
  [0,3,6], [1,4,7], [2,5,8],
  [0,4,8], [2,4,6]
];

function weighted(values, weights, random = Math.random) {
  let ticket = random();
  for (let i=0; i<values.length-1; i++) {
    ticket-=weights[i];
    if(ticket<0)return values[i];
  }
  return values[values.length-1];
}
function generateExpedition(offset = 0, random = Math.random) {
  return {offset, floors:floorSizes.map((size,index)=>
    Array.from({length:size},(_,area)=>area===size-1?{boss:index+1}:({
      special:area===size-2?weighted(['event','shop'],[.5,.5],random):'elite',
      specialFirst:random()<.5, eventIndex:Math.floor(random()*3)
    }))
  )};
}
function expeditionRound(state, stage = state.stage) {
  const map=state.expedition;
  if(!map)return null;
  let remaining=stage-map.offset-1;
  if(remaining<0)return null;
  for(const [index,areas] of (map.floors||map.chapters).entries()){
    if(remaining<areas.length)return {floor:index+1, area:remaining+1, areas, room:areas[remaining]};
    remaining-=areas.length;
  }
  return null;
}
function unlockStage() {
  return 1 + Math.min(7,Math.max(meta.unlockedRooms||0,S?.completed||0));
}
function roundLabel(stage = S.stage) {
  const step=expeditionRound(S,stage);
  return step ? step.floor+'층 · '+step.area+'구역' : floorLabel(stage);
}
function checkLines(result) {
  return paylines.filter(line=>result[line[0]] && line.every(cell=>result[cell]===result[line[0]]))
    .map(line=>({line,symbol:result[line[0]]}));
}
function rollExpeditionGrid(pool, random = Math.random, preferred) {
  const featured=preferred||pool[Math.floor(random()*pool.length)];
  const other=pool.filter(symbol=>symbol!==featured);
  return Array.from({length:9},()=>{
    const roll=random();
    if(roll<.021)return POOP;
    if(roll<.049)return GOLD;
    if(roll<.429)return featured;
    return other[Math.floor(random()*other.length)] || featured;
  });
}

// Expedition controls
const previousPreparation = fresh;
fresh = function () {
  closeSlotScreen();
  closeLoadout();
  previousPreparation();
};

function ensureExpedition() {
  if(!S||S.expedition)return;
  if(S.completed>(meta.unlockedRooms||0)){
    meta.unlockedRooms=Math.min(7,S.completed);
    store(METAKEY,meta);
  }
  if(S.over)return;
  S.expedition=generateExpedition(S.stage-1);
  S.ascension=selectedAscension();
  // Keep an in-progress battle on its original route across the migration.
  if(combat)expeditionRound(S).room.chosen=combat.route===1?'elite':'normal';
}
const roomMap=document.createElement('section');
roomMap.id='roomMap';
roomMap.setAttribute('aria-label','다음 방 선택');
$('path').after(roomMap);

const eventRooms = [
  ['이끼 낀 제단','제단 아래 은화가 놓여 있습니다.','은화 챙기기 · 3 G','제단에 손 올리기 · 다음 전투 방어'],
  ['길 잃은 상인','갈림길에 작은 짐수레가 정차해 있습니다.','길 알려주기 · 3 G','짐 나르기 · 장비 1개'],
  ['낡은 궤짝','뚜껑 사이로 희미한 빛이 새어 나옵니다.','주변 살펴보기 · 2 G','궤짝 열기 · 7 G, 다음 전투 HP 절반']
];

function describeRoom(kind) {
  const [label,description]=roomKinds[kind];
  return '<b>'+label+'</b><small>'+description+'</small>';
}
function showRoomMap() {
  const step=expeditionRound(S);
  roomMap.hidden=!step||!!combat||S.over||S.clearedExpedition;
  if(roomMap.hidden)return;
  const room=step.room;
  if(room.chosen){
    roomMap.innerHTML='<button class="primary" id="reopenRoom">'+roomKinds[room.chosen][0]+' 이어하기</button>';
    $('reopenRoom').disabled=!!modalType||spinning;
    $('reopenRoom').onclick=()=>enterRoom(room.chosen);
    return;
  }
  if(room.boss){
    const boss=bossProfiles[room.boss];
    roomMap.innerHTML='<h2>'+step.floor+'층 보스</h2><button class="room-option boss-option" data-room="boss"><b>'+boss.name+
      '</b><small>전장 '+boss.cells.length+'칸 점유 · 처치하면 '+(step.floor===3?'원정 완료':'다음 층으로 이동')+'</small></button>';
    const button=roomMap.querySelector('[data-room]');
    button.disabled=!!modalType||spinning;
    button.onclick=()=>enterRoom('boss');
    return;
  }
  const kinds=room.specialFirst?[room.special,'normal']:['normal',room.special];
  roomMap.innerHTML='<h2>어느 방으로 갈까요?</h2><div class="room-options">'+kinds.map(kind=>
    '<button class="room-option" data-room="'+kind+'">'+describeRoom(kind)+'</button>').join('')+'</div>';
  for(const button of roomMap.querySelectorAll('[data-room]')){
    button.disabled=!!modalType||spinning;
    button.onclick=()=>enterRoom(button.dataset.room);
  }
}
function enterRoom(kind) {
  const step=expeditionRound(S);
  if(!step||busy())return;
  const room=step.room;
  if(room.chosen ? room.chosen!==kind : room.boss ? kind!=='boss' : kind!=='normal'&&kind!==room.special)return;
  if(kind!=='event'&&kind!=='shop'&&!party().length){
    showNotice('출전할 동료가 필요해요','<p>원정대에서 출전할 동료를 고르세요.</p><button id="noticeOK">확인</button>');
    return;
  }
  room.chosen=kind;
  if(kind==='event')return openExpeditionEvent(room);
  if(kind==='shop')return openExpeditionShop(room);
  S.route=kind==='elite'?1:0;
  S.chapterAugChosen=true;
  const extraPenalty=S.poopHpStacks||0;
  startBattle();
  if(combat){
    if(S.eventGuard)for(const unit of combat.heroes)unit.guarding=true;
    if(extraPenalty>0)for(const unit of combat.heroes)unit.hp=Math.max(1,Math.ceil(unit.hp*Math.pow(.5,extraPenalty)));
    S.eventGuard=false;
    S.poopHpStacks=0;
    saveRun();
  }
}

function openExpeditionEvent(room) {
  const [title,description,safe,risk]=eventRooms[room.eventIndex];
  pending={kind:'expeditionEvent'};
  modal(title,'<div class="room-illustration event" aria-hidden="true"></div><p>'+description+'</p><div class="choices">'+
    '<button class="choice" id="eventSafe">'+safe+'</button><button class="choice" id="eventOther">'+risk+'</button></div>','event');
  $('eventSafe').onclick=()=>completeRoom([3,3,2][room.eventIndex],[]);
  $('eventOther').onclick=()=>{
    if(room.eventIndex===0){S.eventGuard=true;completeRoom(0,[])}
    else if(room.eventIndex===1)completeRoom(0,[item(S.stage)]);
    else {S.halfNext=true;completeRoom(7,[])}
  };
}
function openExpeditionShop(room) {
  room.stock??=[
    {loot:item(S.stage),price:15+(ascensionActive(7)?2:0)+(ascensionActive(18)?2:0)},
    {loot:skillItem(),price:12+(ascensionActive(7)?2:0)+(ascensionActive(18)?2:0)}
  ];
  pending={kind:'expeditionShop'};
  modal('상점방','<div class="room-illustration shop" aria-hidden="true"></div><p>보유 골드 '+S.gold+' G</p><div class="choices">'+room.stock.map(({loot,price,bought},i)=>
    '<button class="choice" data-shop="'+i+'" '+(bought||S.gold<price?'disabled':'')+'><b>'+loot.name+'</b><small>'+
      (bought?'구매 완료':price+' G · '+loot.desc)+'</small></button>').join('')+
    '</div><button class="primary" id="leaveShop">상점 나가기</button>','event');
  $('leaveShop').onclick=()=>completeRoom(0,[]);
  for(const button of $('modal').querySelectorAll('[data-shop]')){
    button.onclick=()=>{
      const entry=room.stock[Number(button.dataset.shop)];
      if(!entry||entry.bought||S.gold<entry.price)return;
      S.gold-=entry.price;
      entry.bought=true;
      inventoryAdd(entry.loot);
      openExpeditionShop(room);
    };
  }
}

function endExpedition(cleared) {
  S.over=true;
  S.clearedExpedition=cleared;
  let points=0;
  if(!S.metaPaid){
    const rounds=Math.max(0,S.completed-(S.expedition?.offset||0));
    const level=S.ascension||0;
    points=1+Math.floor(rounds/3)+(cleared?4+(level>0?2+level:0):0);
    if(cleared&&S.expedition.floors){
      meta.ascensionCleared=Math.max(meta.ascensionCleared||0,level);
      if(level===unlockedAscension()&&level<20){
        meta.ascensionUnlocked=level+1;
        S.newAscension=level+1;
      }
    }
    meta.points+=points;
    meta.runs++;
    meta.bestDepth=Math.max(meta.bestDepth||0,rounds);
    S.metaPaid=true;
    store(METAKEY,meta);
  }
  const floors=S.expedition.floors||S.expedition.chapters;
  const unlock=S.newAscension?'<p class="unlock">승천 '+S.newAscension+' 해금 · '+ascentRules[S.newAscension-1][0]+'</p>':'';
  modal(cleared?'원정 완료':'원정 종료','<p>'+floors.length+'층 · 완료한 구역 '+Math.max(0,S.completed-S.expedition.offset)+'개</p>'+
    '<div class="rewardgold">특성 포인트 +'+points+' P</div>'+
    unlock+'<div class="row">'+(S.newAscension?'<button class="primary" id="retryAscent">승천 '+S.newAscension+' 시작</button>':'')+
    '<button class="good" id="retry">새 원정</button><button id="viewTalents">특성 트리</button><button id="review">닫기</button></div>','end');
  if($('retryAscent'))$('retryAscent').onclick=()=>{selectAscension(S.newAscension);fresh()};
  $('retry').onclick=fresh;
  $('viewTalents').onclick=openTalentTree;
  $('review').onclick=closeModal;
  saveRun();
}
function completeRoom(gold,loot, battleWon = false) {
  const step=expeditionRound(S);
  if(!step||S.over||step.room.completed)return;
  step.room.completed=true;
  S.completed=S.stage;
  const learned=Math.min(7,meta.unlockedRooms||0);
  const nextUnlock=Math.min(7,learned+1);
  S.lastUnlock=nextUnlock>learned?nextUnlock:0;
  if(S.lastUnlock){
    meta.unlockedRooms=nextUnlock;
    store(METAKEY,meta);
  }
  S.lastBattleReward=battleWon;
  if(battleWon)S.summonCredits=(S.summonCredits||0)+1;
  if(S.lastUnlock===3&&!loot.some(drop=>drop.type==='장비'&&allowed(chosen()||party()[0],drop))){
    const starter={id:uid++,type:'장비',slot:'장신구',name:'여행자의 부적',desc:'최대 체력 +12%',mods:{hp:1.12}};
    const index=loot.findIndex(drop=>drop.type==='장비');
    if(index<0)loot.push(starter);
    else loot[index]=starter;
  }
  if(S.lastUnlock===4&&!loot.some(drop=>drop.type==='스킬')){
    const lead=chosen()||party()[0];
    const skill=lead&&base10(lead.skills[0]);
    loot.push(EV10[skill]?skillItem(skill):skillItem());
  }
  S.gold+=gold;
  for(const drop of loot)inventoryAdd(drop);
  note(roundLabel()+' 완료 · +'+gold+' G');
  const finished=!expeditionRound(S,S.stage+1);
  if(finished){
    S.clearedExpedition=true;
    roomReward(S.stage,gold,loot);
  }else{
    S.stage++;
    S.route=0;
    roomReward(S.completed,gold,loot);
  }
}
function roomReward(stage,gold,loot) {
  pending={kind:'reward',n:stage,gold,drops:loot};
  const unlock=tutorials[S.lastUnlock];
  const list=loot.length?'<ul class="descent-loot">'+loot.map(drop=>'<li><b>'+drop.name+'</b> · '+drop.desc+'</li>').join('')+'</ul>':'';
  const slotShortcut=unlockStage()>=2&&(S.lastBattleReward||S.lastUnlock!==7&&!S.clearedExpedition);
  const management=S.lastUnlock===3?'장비':S.lastUnlock===4?'스킬':'';
  const loadoutShortcut=management&&!S.clearedExpedition;
  const actions='<div class="rewardbuttons row">'+
    (slotShortcut?'<button id="rewardOpenSlot" class="'+(S.lastUnlock===1?'primary':'good')+'">'+
      (S.clearedExpedition?'슬롯 체험':'소환 슬롯 열기')+'</button>':'')+
    (loadoutShortcut?'<button class="good" id="rewardOpenLoadout">'+management+' 관리 열기</button>':'')+
    '<button id="rewardNext" class="'+(S.lastUnlock===1?'good':'primary')+'">'+(S.clearedExpedition?'원정 결과':'계속')+'</button></div>';
  modal(roundLabel(stage)+' 완료','<div class="reward-illustration" aria-hidden="true">'+illustratedIcon('chest')+'</div><div class="rewardgold">+'+gold+' G</div>'+
    (S.lastBattleReward?'<p>동료 소환권 +1 · 보유 '+S.summonCredits+'장</p>':'')+
    (unlock?'<div class="unlock"><b>'+unlock[0]+' 해금</b><p>'+unlock[1]+'</p></div>':'')+
    list+actions,'reward');
  $('rewardNext').onclick=()=>{
    if(S.clearedExpedition)return endExpedition(true);
    closeModal();
    if(S.lastUnlock===7)augment();
  };
  if(slotShortcut)$('rewardOpenSlot').onclick=()=>{
    if(S.lastUnlock===7&&!S.clearedExpedition)S.augmentAfterSlot=true;
    closeModal();
    if(S.lastBattleReward||S.lastUnlock===1)$('slotMode').value='race';
    openSlotScreen();
  };
  if(loadoutShortcut)$('rewardOpenLoadout').onclick=()=>{
    closeModal();
    openLoadout(management==='장비'?'gear':'skills',loot.find(drop=>drop.type==='장비')?.slot);
  };
}
const previousRoomReward=rewardModal;
rewardModal=function(stage,gold,loot,boss){
  if(S.expedition&&expeditionRound(S,stage)?.room?.completed)return roomReward(stage,gold,loot);
  previousRoomReward(stage,gold,loot,boss);
};
const previousFinish=finish;
function battleLoot(elite, tier) {
  const loot=[];
  if(tier>=4&&Math.random()<(elite ? .30 : .08)*(ascensionActive(15) ? .85 : 1)){
    loot.push(tier>=5&&Math.random()<(elite ? .5 : .34)?skillItem():item(S.stage));
  }
  if(elite&&talentActive('cache'))loot.push(item(S.stage));
  return loot;
}
finish = function(win) {
  if(!combat)return;
  if(!expeditionRound(S))return previousFinish(win);
  const battle=combat;
  combat=null;
  paused=false;
  for(const id of ['timer','turnBanner','turnOrder'])$(id).textContent='';
  $('manualActions').hidden=true;
  if(!win)return endExpedition(false);
  const elite=battle.route===1;
  const step=expeditionRound(S);
  const boss=step.room.boss;
  for(const unit of battle.heroes)unit.h.battles++;
  const loot=boss&&Math.random()<.60?[unlockStage()>=5&&Math.random()<.4?skillItem():item(S.stage)]:
    boss?[]:battleLoot(elite,unlockStage());
  if(unlockStage()>=5&&augFlag('card')&&!loot.length&&Math.random()<.14)loot.push(skillItem());
  const depthBonus=Math.min(2,step.floor-1);
  const gold=(boss?12+step.floor:elite?10:6)+depthBonus+(augFlag('gold')?2:0)-(ascensionActive(6)?1:0);
  completeRoom(gold,loot,true);
};

const restoreExpedition = restoreData;
restoreData = function(data) {
  const ok=restoreExpedition(data);
  if(!ok)return false;
  const step=expeditionRound(S);
  if(step&&!step.room.completed){
    if(data.pending?.kind==='expeditionEvent')openExpeditionEvent(step.room);
    else if(data.pending?.kind==='expeditionShop')openExpeditionShop(step.room);
  }
  if((S.slotOutcome?.penalties>0||S.augmentAfterSlot)&&!combat&&!modalType)openSlotScreen();
  return true;
};

const slotScreen=document.createElement('section');
slotScreen.id='slotScreen';
slotScreen.hidden=true;
slotScreen.setAttribute('role','dialog');
slotScreen.setAttribute('aria-modal','true');
slotScreen.setAttribute('aria-labelledby','slotScreenTitle');
slotScreen.innerHTML='<div class="slot-cabinet"><div class="slot-top"><h1 id="slotScreenTitle">소환 슬롯</h1>'+
  '<span id="slotBalance" aria-label="보유 골드"></span><button id="dismissSlot" type="button">닫기 ×</button></div></div>';
document.body.append(slotScreen);
slotScreen.querySelector('.slot-cabinet').append($('slotPanel'));
const slotAwards=document.createElement('div');
slotAwards.id='slotAwards';
slotAwards.setAttribute('aria-live','polite');
$('slotPanel').append(slotAwards);
const spinHelp=document.createElement('small');
spinHelp.id='spinHelp';
$('spin').setAttribute('aria-describedby',spinHelp.id);
$('spin').parentElement.after(spinHelp);
const openSlot=document.createElement('button');
openSlot.id='openSlotMachine';
openSlot.type='button';
openSlot.textContent='슬롯 열기';
openSlot.setAttribute('aria-describedby','slotEntryHint');
openSlot.onclick=()=>{if(!busy()&&unlockStage()>=2)openSlotScreen()};
const expeditionActions=document.createElement('div');
expeditionActions.id='expeditionActions';
const entry=document.createElement('div');
entry.className='slot-entry';
const slotEntryHint=document.createElement('small');
slotEntryHint.id='slotEntryHint';
entry.append(openSlot,slotEntryHint);
expeditionActions.append(entry);
$('path').before(expeditionActions);
const openRosterPanel=document.createElement('button');
openRosterPanel.id='openRosterPanel';
openRosterPanel.type='button';
openRosterPanel.textContent='원정대';
openRosterPanel.onclick=()=>openLoadout();
expeditionActions.append(openRosterPanel);

function openSlotScreen() {
  slotScreen.hidden=false;
  document.body.classList.add('slot-open');
  document.querySelector('main').inert=true;
  document.querySelector('header').inert=true;
  dock9.inert=true;
  render();
  (spinning?$('dismissSlot'):$('spin')).focus({preventScroll:true});
}
function closeSlotScreen() {
  if(slotScreen.hidden)return;
  slotScreen.hidden=true;
  document.body.classList.remove('slot-open');
  document.querySelector('main').inert=false;
  document.querySelector('header').inert=false;
  dock9.inert=false;
  openSlot.focus({preventScroll:true});
}
$('dismissSlot').onclick=()=>{
  if(spinning||S.slotOutcome?.penalties)return;
  closeSlotScreen();
  if(S.clearedExpedition&&!S.over)endExpedition(true);
  else if(S.augmentAfterSlot){
    S.augmentAfterSlot=false;
    augment();
  }
};
slotScreen.addEventListener('keydown',event=>{
  if(event.key==='Escape'){$('dismissSlot').click();return}
  if(event.key!=='Tab')return;
  const options=[...slotScreen.querySelectorAll('button:not(:disabled),select:not(:disabled)')].filter(control=>!control.hidden&&control.getClientRects().length);
  if(!options.length){event.preventDefault();return}
  if(event.shiftKey&&document.activeElement===options[0]){event.preventDefault();options.at(-1).focus()}
  else if(!event.shiftKey&&document.activeElement===options.at(-1)){event.preventDefault();options[0].focus()}
});

function applyGoldLine() {
  const reward=Math.floor(Math.random()*4);
  if(reward===0){S.gold+=100;return '금괴 · 100 G'}
  if(reward===1){
    const hidden=rnd(HIDDEN);
    const job=jobPool.find(key=>JOBS[key].branches.includes(hidden[0]));
    const unit=hire(job);
    unit.star=3;
    unit.hidden=hidden[2];
    unit.skills=[hidden[5]];
    saveBook(unit.hidden);
    return '금괴 · '+unit.hidden;
  }
  if(reward===2){
    const [title,slot,desc,mods]=rnd(secretGear);
    inventoryAdd({id:uid++,type:'장비',slot,name:title,desc,mods,rare:true});
    return '금괴 · '+title;
  }
  const unused=secretAugs.filter(aug=>!S.aug.some(current=>current[0]===aug[0]));
  const aug=rnd(unused.length?unused:secretAugs);
  S.aug.push(aug);
  return '금괴 · '+aug[0];
}

function paySlotLines(result,mode,targetId) {
  S.reels=result.slice();
  S.spinMode=mode;
  const matches=checkLines(result);
  const target=S.heroes.find(hero=>hero.job==='미전직'&&hero.id===targetId);
  const reports=[];
  let penalties=0;
  let promoted=false;
  for(const {symbol} of matches){
    if(symbol===GOLD){reports.push(applyGoldLine());continue}
    if(symbol===POOP){penalties++;continue}
    if(mode==='skill'){
      if(!EV10[symbol])continue;
      inventoryAdd(skillItem(symbol));
      reports.push(symbol+' 카드 ×1');
    }else if(mode==='job'){
      if(!jobPool.includes(symbol))continue;
      const unit=!promoted&&target?target:hire(symbol,target?.race||'인간');
      if(unit===target){
        promoted=true;
        unit.job=symbol;
        unit.skills=[JOBS[symbol].skill];
      }
      selected=unit.id;
      reports.push(unit.race+' '+symbol+' '+('★'.repeat(unit.star)));
    }else if(raceNames.includes(symbol)){
      const unit=hire('미전직',symbol);
      selected=unit.id;
      reports.push(symbol+' 동료 ★');
    }
  }
  S.win=[...new Set(matches.flatMap(hit=>hit.line))];
  S.slotOutcome={lines:matches.map(hit=>hit.line),reports,penalties};
  S.gacha=matches.length?matches.length+'줄 당첨!':'꽝 · 일치한 줄이 없어요.';
  pending=null;
  note(S.gacha+(reports.length?' · '+reports.join(', '):''));
  openSlotScreen();
  saveRun();
}
resolveSpin=function(result,targetId){paySlotLines(result,S.spinMode||$('slotMode').value,targetId)};
showSkillResult=function(result){paySlotLines(result,'skill')};

function handlePenalty(choice) {
  const outcome=S.slotOutcome;
  if(!outcome?.penalties)return;
  if(choice==='gold'){
    if(S.gold<50)return;
    S.gold-=50;
    outcome.reports.push('벌칙 · 50 G 차감');
  }else if(choice==='hero'){
    if(S.heroes.length<=1)return;
    const victim=S.heroes.find(hero=>hero.id===Number($('sacrificeSlot').value));
    if(!victim)return;
    returnGear(victim);
    S.heroes=S.heroes.filter(hero=>hero!==victim);
    if(!party().length)S.heroes[0].active=true;
    if(selected===victim.id)selected=S.heroes[0].id;
    outcome.reports.push('벌칙 · '+labelHero(victim)+' 떠남');
  }else{
    S.poopHpStacks=(S.poopHpStacks||0)+1;
    outcome.reports.push('벌칙 · 다음 전투 시작 체력 절반');
  }
  outcome.penalties--;
  render();
  saveRun();
}

function showSlotAwards() {
  const result=S.slotOutcome;
  slotAwards.hidden=spinning||!result;
  if(slotAwards.hidden)return;
  slotAwards.replaceChildren();
  for(const title of result.reports){
    const row=document.createElement('p');
    row.textContent=title;
    slotAwards.append(row);
  }
  if(!result.penalties)return;
  const penalty=document.createElement('p');
  penalty.textContent='💩 벌칙을 선택하세요 · '+result.penalties+'회 남음';
  slotAwards.append(penalty);
  const actions=document.createElement('div');
  actions.className='slot-penalty-actions';
  for(const [kind,label,disabled] of [
    ['gold','50 G 차감',S.gold<50],['hp','다음 전투 HP 절반',false],['hero','동료 떠나보내기',S.heroes.length<=1]
  ]){
    const button=document.createElement('button');
    button.type='button';
    button.textContent=label;
    button.disabled=disabled;
    button.onclick=()=>handlePenalty(kind);
    actions.append(button);
  }
  if(S.heroes.length>1){
    const picker=document.createElement('select');
    picker.id='sacrificeSlot';
    picker.setAttribute('aria-label','떠나보낼 동료');
    picker.replaceChildren(...S.heroes.map(hero=>new Option(labelHero(hero),hero.id)));
    actions.prepend(picker);
  }
  slotAwards.append(actions);
}

paintFinal11=function(){
  const reel=$('reels');
  reel.classList.remove('rb11anticipate','rb11jack');
  reel.innerHTML=S.reels.map((symbol,index)=>
    '<div class="reel '+(S.win.includes(index)?'win':'')+'">'+cell11(symbol)+'</div>').join('');
  for(const line of S.slotOutcome?.lines||[]){
    const row=document.createElement('i');
    const [start,,end]=line;
    const x=100*((start%3)+.5)/3,y=100*(Math.floor(start/3)+.5)/3;
    const dx=100*((end%3)-(start%3))/3,dy=100*(Math.floor(end/3)-Math.floor(start/3))/3;
    row.className='slot-payline';
    row.style.cssText='left:'+x+'%;top:'+y+'%;width:'+Math.hypot(dx,dy)+'%;transform:rotate('+Math.atan2(dy,dx)+'rad)';
    reel.append(row);
  }
};
function beginSlot(mode) {
  if(busy()||S.slotOutcome?.penalties||unlockStage()<2||slotScreen.hidden)return;
  if(mode==='job'&&unlockStage()<3||mode==='skill'&&unlockStage()<5)return;
  const target=jobTarget();
  const cost=mode==='skill'?ascentSlotCost(12):spinCost();
  if(S.gold<cost||mode==='job'&&!target)return;
  const pool=mode==='race'?raceNames:mode==='job'?jobPool:Object.keys(EV10);
  const result=rollExpeditionGrid(pool,Math.random,mode==='skill'?rollCard10():undefined);
  audioReady();
  S.gold-=cost;
  if(mode==='job'&&cost===0)S.freeJobUsed=true;
  if(mode==='race'&&cost===0){
    if(S.summonCredits>0)S.summonCredits--;
    else S.scoutUsed=true;
  }
  S.draws++;
  S.slotOutcome=null;
  animateSpin11(mode,result,target?.id);
}
spin=function(){beginSlot($('slotMode').value)};
spinSkill=function(){beginSlot('skill')};
$('spin').onclick=spin;
$('skilldraw').onclick=spinSkill;

const expeditionStyles=document.createElement('style');
expeditionStyles.textContent=/* EXPEDITION_CSS */ '';
document.head.append(expeditionStyles);

const renderExpeditionBase=render;
render=function(){
  ensureExpedition();
  renderExpeditionBase();
  if(!S)return;
  const step=expeditionRound(S);
  const tier=unlockStage();
  if(step){
    $('chapter').textContent=step.floor+'/'+(S.expedition.floors||S.expedition.chapters).length;
    $('stage').textContent=step.area+'/'+step.areas.length;
    $('guideStep').textContent=roundLabel();
    $('battlelabel').textContent=roundLabel()+' · '+(step.room.boss?bossProfiles[step.room.boss].name:regionFor(S.stage)[0]);
    $('path').hidden=tier===1;
    $('path').style.gridTemplateColumns='repeat('+step.areas.length+',minmax(0,1fr))';
    $('path').innerHTML=step.areas.map((room,index)=>
      '<div class="node '+(room.completed?'done':index+1===step.area?'now':'')+'">'+(room.boss?'보스':(index+1)+'구역')+
      (room.completed&&room.chosen?'<small>'+roomKinds[room.chosen][0]+'</small>':'')+'</div>').join('');
  }
  showRoomMap();
  $('route').hidden=true;
  $('routeTitle').hidden=true;
  $('routeToggle10').hidden=true;
  const awaitingResult=S.clearedExpedition&&!S.over;
  $('fight').hidden=!!step&&!S.over&&!awaitingResult;
  if(awaitingResult)$('fight').textContent='원정 결과';
  $('fight').onclick=()=>awaitingResult?endExpedition(true):S.over?fresh():startBattle();
  $('slotPanel').hidden=false;
  $('slotMode').hidden=tier<3;
  $('slotMode').options[1].disabled=tier<3;
  if(tier<3)$('slotMode').value='race';
  $('skilldraw').hidden=tier<5;
  $('skilldraw').textContent='스킬 카드 · '+ascentSlotCost(12)+' G';
  $('slotPanel').querySelector('.slotnote').textContent='가로·세로·대각선에서 같은 심볼 3개를 맞추세요.';
  $('slotPanel').querySelector('h2').hidden=true;
  const legend=$('slotPanel').querySelector('.slotlegend');
  if(legend)legend.textContent='맞은 줄마다 보상 · 금괴와 똥은 희귀 심볼';
  const cost=spinCost();
  $('spin').textContent='릴 돌리기 · '+(cost?cost+' G':S.summonCredits>0&&$('slotMode').value==='race'?'소환권 1장':'무료');
  $('slotBalance').textContent=S.gold+' G'+(S.summonCredits>0?' · 소환권 '+S.summonCredits+'장':'');
  spinHelp.textContent=$('slotMode').value==='job'&&!jobTarget()?'직업을 줄 미전직 동료가 필요해요.':
    S.gold<cost?'소환에 필요한 골드가 '+(cost-S.gold)+' G 부족해요.':'';
  spinHelp.hidden=!spinHelp.textContent;
  $('spin').disabled=busy()||S.gold<cost||$('slotMode').value==='job'&&!jobTarget()||!!S.slotOutcome?.penalties;
  $('skilldraw').disabled=busy()||S.gold<ascentSlotCost(12)||!!S.slotOutcome?.penalties;
  $('dismissSlot').disabled=spinning||!!S.slotOutcome?.penalties;
  openSlot.textContent=tier<2?'소환 슬롯':'소환 슬롯 열기';
  openSlot.disabled=tier<2||busy();
  slotEntryHint.textContent=tier<2?'첫 방 완료 후 해금':S.over?'새 원정에서 사용':'';
  slotEntryHint.hidden=!slotEntryHint.textContent;
  openRosterPanel.hidden=tier<4;
  openRosterPanel.disabled=!!combat||!!modalType||spinning;
  if(tier===1&&!combat&&!S.over)$('guideText').textContent='동료 한 명과 첫 방을 선택하세요.';
  else if(step&&!combat&&!S.over&&!modalType)$('guideText').textContent=step.room.boss?'이 층의 보스에 도전하세요.':'이번 구역에 갈 방 하나를 고르세요.';
  showSlotAwards();
  updateLoadout();
  updateAscensionButton();
};

$('help').onclick=()=>{
  if(busy())return;
  modal('원정 안내','<p>1층 5구역, 2층 6구역, 3층 7구역을 내려갑니다. 각 층 마지막 구역은 보스방입니다.</p>'+
    '<p>일반 구역에서는 일반방과 엘리트방 중 하나를 고릅니다. 상점방과 ?방은 보스 바로 전 구역에만 등장합니다.</p>'+
    '<p>전투에서 승리할 때마다 동료 슬롯에서 쓸 소환권을 한 장 얻습니다.</p>'+
    '<p>세 보스를 모두 처치하면 승천 모드가 열립니다.</p>'+
    '<p>소환 슬롯은 3×3입니다. 가로·세로·대각선에서 같은 심볼 3개를 맞춘 줄마다 보상을 받습니다.</p>'+
    '<button id="closeRouteHelp">닫기</button>','info');
  $('closeRouteHelp').onclick=closeModal;
};
