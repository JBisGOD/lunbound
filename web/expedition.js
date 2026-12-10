const roomKinds = {
  normal: ['일반방','일반 전투 · 유물 파편 1개'],
  elite: ['엘리트방','강한 적 · 유물 파편 2개와 추가 골드'],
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

function generateExpedition(offset = 0, random = Math.random, unlockedRooms = []) {
  const choose=options=>options[Math.floor(random()*options.length)];
  const rests=unlockedRooms.includes('camp')?['event','shop','camp']:['event','shop'];
  const discoveries=unlockedRooms.filter(kind=>kind!=='camp');
  return {offset,floors:floorSizes.map((size,index)=>
    Array.from({length:size},(_,area)=>{
      if(area===size-1)return {boss:index+1};
      let special='elite';
      if(area===size-2)special=choose(rests);
      else if(discoveries.length&&(area===size-3||index>0&&area===1))special=choose(discoveries);
      return {special,specialFirst:random()<.5,eventIndex:Math.floor(random()*3)};
    }))};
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
  return S?.openStart ? 8 : 1 + Math.min(7,Math.max(meta.unlockedRooms||0,S?.completed||0));
}
function firstBattleTutorial() {
  return S.battleWins===0&&!S.openStart;
}
function roundLabel(stage = S.stage) {
  const step=expeditionRound(S,stage);
  return step ? step.floor+'층 · '+step.area+'구역' : floorLabel(stage);
}
function checkLines(result) {
  return paylines.filter(line=>result[line[0]] && line.every(cell=>result[cell]===result[line[0]]))
    .map(line=>({line,symbol:result[line[0]]}));
}
function rollExpeditionGrid(pool, random = Math.random, {preferred, secondary, featuredWeight=.38}={}) {
  const featured=preferred||pool[Math.floor(random()*pool.length)];
  const other=pool.filter(symbol=>symbol!==featured&&symbol!==secondary);
  const featuredLimit=.049+featuredWeight;
  return Array.from({length:9},()=>{
    const roll=random();
    if(roll<.021)return POOP;
    if(roll<.049)return GOLD;
    if(roll<featuredLimit)return featured;
    if(secondary&&roll<featuredLimit+featuredWeight)return secondary;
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
  if(!S)return;
  initializeDiscoveries();
  initializeRelicRun();
  if(S.over)return;
  if(!S.expedition){
    if(S.completed>(meta.unlockedRooms||0)){
      meta.unlockedRooms=Math.min(7,S.completed);
      store(METAKEY,meta);
    }
    const rooms=S.discoveries.filter(id=>Object.hasOwn(discoveryRooms,id));
    S.expedition=generateExpedition(S.stage-1,Math.random,rooms);
    S.ascension=selectedAscension();
    // Keep an in-progress battle on its original route across the migration.
    if(combat)expeditionRound(S).room.chosen=combat.route===1?'elite':'normal';
  }
  if(S.openStart!==undefined)return;
  S.openStart=Number(meta.runs)>0||ascensionActive(1);
  if(!S.openStart)return;
  S.lastUnlock=0;
  if(!S.completed&&!S.draws&&!combat&&!expeditionRound(S)?.room.chosen){
    S.summonCredits=(S.summonCredits||0)+1;
  }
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
  const kinds=firstBattleTutorial()?['normal']:room.specialFirst?[room.special,'normal']:['normal',room.special];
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
  if(firstBattleTutorial()&&!room.chosen&&!room.boss&&kind!=='normal')return;
  if(kind!=='event'&&kind!=='shop'&&!party().length){
    showNotice('출전할 동료가 필요해요','<p>원정대에서 출전할 동료를 고르세요.</p><button id="noticeOK">확인</button>');
    return;
  }
  room.chosen=kind;
  if(kind==='event')return openExpeditionEvent(room);
  if(kind==='shop')return openExpeditionShop(room);
  if(Object.hasOwn(discoveryRooms,kind))return openDiscoveryRoom(kind,room);
  preserveBossOpening(step);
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
  if(!S.metaPaid){
    const known=new Set(discoveryIds());
    const rounds=Math.max(0,S.completed-(S.expedition?.offset||0));
    const level=S.ascension||0;
    const points=1+Math.floor(rounds/3)+(cleared?4+(level>0?2+level:0):0);
    if(cleared&&S.expedition.floors){
      meta.ascensionCleared=Math.max(meta.ascensionCleared||0,level);
      if(level===unlockedAscension()&&level<20){
        meta.ascensionUnlocked=level+1;
        S.newAscension=level+1;
      }
    }
    meta.points+=points;
    meta.runs=(Number(meta.runs)||0)+1;
    meta.bestDepth=Math.max(meta.bestDepth||0,rounds);
    S.newDiscoveries=discoveryIds().filter(id=>!known.has(id));
    archiveRelicFinds();
    S.earnedPoints=points;
    S.metaPaid=true;
    store(METAKEY,meta);
  }
  const floors=S.expedition.floors||S.expedition.chapters;
  const unlock=S.newAscension?'<p class="unlock">승천 '+S.newAscension+' 해금 · '+ascentRules[S.newAscension-1][0]+'</p>':'';
  modal(cleared?'원정 완료':'원정 종료','<p>'+floors.length+'층 · 완료한 구역 '+Math.max(0,S.completed-S.expedition.offset)+'개</p>'+
    '<div class="rewardgold">특성 포인트 +'+(S.earnedPoints||0)+' P</div>'+
    unlock+discoverySummary(S.newDiscoveries)+relicLegacySummary()+'<div class="row">'+(S.newAscension?'<button class="primary" id="retryAscent">승천 '+S.newAscension+' 시작</button>':'')+
    '<button class="good" id="retry">새 원정</button><button id="endDiscoveries">개척 기록</button>'+
    '<button id="viewTalents">특성 트리</button><button id="review">닫기</button></div>','end');
  if($('retryAscent'))$('retryAscent').onclick=()=>{selectAscension(S.newAscension);fresh()};
  $('retry').onclick=fresh;
  $('endDiscoveries').onclick=openDiscoveries;
  $('viewTalents').onclick=openTalentTree;
  $('review').onclick=closeModal;
  saveRun();
}
function completeRoom(gold,loot, battleWon = false) {
  const step=expeditionRound(S);
  if(!step||S.over||step.room.completed)return;
  step.room.completed=true;
  S.completed=S.stage;
  const learned=S.openStart?7:Math.min(7,meta.unlockedRooms||0);
  const nextUnlock=Math.min(7,learned+1);
  S.lastUnlock=nextUnlock>learned?nextUnlock:0;
  if(S.lastUnlock){
    meta.unlockedRooms=nextUnlock;
    store(METAKEY,meta);
  }
  S.lastBattleReward=battleWon;
  S.lastJoined=0;
  S.lastBattleShards=0;
  if(battleWon){
    S.lastBattleShards=step.room.boss?3:step.room.chosen==='elite'?2:1;
    gainShards(S.lastBattleShards);
    S.battleWins++;
    S.summonCredits=(S.summonCredits||0)+1;
    S.lastJoined=syncExpeditionParty();
  }else if(Object.hasOwn(discoveryRooms,step.room.chosen)&&hasRelic('needle')&&!S.needleFloors?.includes(step.floor)){
    const wounded=woundedHeroes().sort((a,b)=>woundCount(b)-woundCount(a))[0];
    if(wounded){
      S.needleFloors??=[];
      S.needleFloors.push(step.floor);
      S.wounds[wounded.id]--;
      note('야영 바늘 · '+labelHero(wounded)+' 부상 치료');
    }
  }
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
  const slotShortcut=hasCareerSlot()&&(S.lastBattleReward||!S.clearedExpedition);
  const management=S.lastUnlock===3?'장비':S.lastUnlock===4?'스킬':'';
  const loadoutShortcut=management&&!S.clearedExpedition;
  const actions='<div class="rewardbuttons row">'+
    (slotShortcut?'<button id="rewardOpenSlot" class="'+(S.lastUnlock===1?'primary':'good')+'">'+
      (S.clearedExpedition?'슬롯 체험':'직업 슬롯 열기')+'</button>':'')+
    (loadoutShortcut?'<button class="good" id="rewardOpenLoadout">'+management+' 관리 열기</button>':'')+
    '<button id="rewardNext" class="'+(S.lastUnlock===1?'good':'primary')+'">'+(S.clearedExpedition?'원정 결과':'계속')+'</button></div>';
  modal(roundLabel(stage)+' 완료','<div class="reward-illustration" aria-hidden="true">'+illustratedIcon('chest')+'</div><div class="rewardgold">+'+gold+' G</div>'+
    (S.lastBattleShards?'<p>유물 파편 +'+S.lastBattleShards+' · 보유 '+S.relicShards+'개</p>':'')+
    (S.lastBattleReward?'<p>직업 슬롯 이용권 +1 · 보유 '+S.summonCredits+'장</p>':'')+
    (S.lastJoined?'<div class="unlock"><b>새 인간 동료 합류</b><p>원정대 '+S.heroes.length+'명 · 직업 카드를 부여할 수 있어요.</p></div>':'')+
    (unlock?'<div class="unlock"><b>'+unlock[0]+' 해금</b><p>'+unlock[1]+'</p></div>':'')+
    list+actions,'reward');
  $('rewardNext').onclick=()=>{
    if(S.clearedExpedition)return endExpedition(true);
    closeModal();
  };
  if(slotShortcut)$('rewardOpenSlot').onclick=()=>{
    closeModal();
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
  const elite=battle.route===1;
  const step=expeditionRound(S);
  const boss=step.room.boss;
  if(!win){
    S.lastDefeatBoss=boss||null;
    return boss&&canRescueBoss()?showBossRescue():endExpedition(false);
  }
  recordBattleWounds(battle,elite);
  for(const unit of battle.heroes)unit.h.battles++;
  const loot=boss&&Math.random()<.60?[unlockStage()>=5&&Math.random()<.4?skillItem():item(S.stage)]:
    boss?[]:battleLoot(elite,unlockStage());
  if(unlockStage()>=5&&augFlag('card')&&!loot.length&&Math.random()<.14)loot.push(skillItem());
  if(battle.tactics?.pact){
    S.summonCredits=(S.summonCredits||0)+1;
    loot.push(battle.tactics.pact==='ward'?item(S.stage):skillItem());
  }
  const depthBonus=Math.min(2,step.floor-1);
  const gold=(boss?12+step.floor:elite?10:6)+depthBonus+(augFlag('gold')?2:0)-(ascensionActive(6)?1:0);
  completeRoom(gold,loot,true);
};

const restoreExpedition = restoreData;
restoreData = function(data) {
  if(data?.S&&data.pending?.kind==='spin'&&data.pending.mode==='race'){
    data.S.summonCredits=(data.S.summonCredits||0)+1;
    data.pending=null;
  }
  if(data?.S&&(data.pending?.kind==='augment'||data.S.augmentAfterSlot)){
    data.S.legacyRelicCredit=true;
    delete data.S.augmentAfterSlot;
    if(data.pending?.kind==='augment')data.pending=null;
  }
  const ok=restoreExpedition(data);
  if(!ok)return false;
  const step=expeditionRound(S);
  if(step&&!step.room.completed){
    if(data.pending?.kind==='bossRescue'&&step.room.boss&&canRescueBoss())showBossRescue();
    else if(data.pending?.kind==='expeditionEvent')openExpeditionEvent(step.room);
    else if(data.pending?.kind==='expeditionShop')openExpeditionShop(step.room);
    else if(data.pending?.kind==='expeditionDiscovery'&&Object.hasOwn(discoveryRooms,step.room.chosen)){
      openDiscoveryRoom(step.room.chosen,step.room);
    }
  }
  if(S.slotOutcome?.penalties>0&&!combat&&!modalType)openSlotScreen();
  else if(data.pending?.kind==='relicShop'&&!combat&&!modalType)openRelicShop();
  return true;
};

const slotScreen=document.createElement('section');
slotScreen.id='slotScreen';
slotScreen.hidden=true;
slotScreen.setAttribute('role','dialog');
slotScreen.setAttribute('aria-modal','true');
slotScreen.setAttribute('aria-labelledby','slotScreenTitle');
slotScreen.innerHTML='<div class="slot-cabinet"><div class="slot-top"><h1 id="slotScreenTitle">직업 슬롯</h1>'+
  '<span id="slotBalance" aria-label="보유 골드"></span><button id="dismissSlot" type="button">닫기 ×</button></div></div>';
document.body.append(slotScreen);
slotScreen.querySelector('.slot-cabinet').append($('slotPanel'));
const slotAwards=document.createElement('div');
slotAwards.id='slotAwards';
slotAwards.setAttribute('aria-live','polite');
$('slotPanel').append(slotAwards);
slotAwards.insertAdjacentHTML('afterend','<button id="slotCareerCards" type="button"></button>'+careerPlaybook());
$('slotCareerCards').onclick=()=>{
  closeSlotScreen();
  openLoadout('careers',undefined,true);
};
const spinHelp=document.createElement('small');
spinHelp.id='spinHelp';
$('spin').setAttribute('aria-describedby',spinHelp.id);
$('spin').parentElement.after(spinHelp);
const openSlot=document.createElement('button');
openSlot.id='openSlotMachine';
openSlot.type='button';
openSlot.textContent='슬롯 열기';
openSlot.setAttribute('aria-describedby','slotEntryHint');
openSlot.onclick=()=>{if(!busy()&&hasCareerSlot())openSlotScreen()};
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
    const card=addCareerCard({job:rnd(jobPool),race:null,star:1});
    return '금괴 · '+careerRewardLabel(card);
  }
  if(reward===2){
    const [title,slot,desc,mods]=rnd(secretGear);
    inventoryAdd({id:uid++,type:'장비',slot,name:title,desc,mods,rare:true});
    return '금괴 · '+title;
  }
  gainShards(3);
  return '금괴 · 유물 파편 +3';
}

function paySlotLines(result,mode) {
  S.reels=result.slice();
  S.spinMode=mode;
  const matches=mode==='job'?careerMatches(result):checkLines(result);
  const reports=[];
  let penalties=0;
  for(const {symbol} of matches){
    if(symbol===GOLD){reports.push(applyGoldLine());continue}
    if(symbol===POOP){penalties++;continue}
    if(mode==='skill'&&EV10[symbol]){
      inventoryAdd(skillItem(symbol));
      reports.push(symbol+' 카드 ×1');
    }
  }
  if(mode==='job')for(const card of careerPayouts(matches)){
    addCareerCard(card);
    reports.push(careerRewardLabel(card)+' ×1');
  }
  if(mode==='job'&&!matches.length&&hasRelic('lens')&&!S.lensSpent){
    S.lensSpent=true;
    S.summonCredits=(S.summonCredits||0)+1;
    reports.push('깨진 관측경 · 직업 슬롯 이용권 +1');
  }
  S.win=[...new Set(matches.flatMap(hit=>hit.line))];
  S.slotOutcome={lines:matches.map(hit=>hit.line),reports,penalties};
  S.gacha=matches.length?matches.length+'줄 당첨!':'꽝 · 일치한 줄이 없어요.';
  pending=null;
  note(S.gacha+(reports.length?' · '+reports.join(', '):''));
  openSlotScreen();
  saveRun();
}
resolveSpin=function(result){paySlotLines(result,'job')};
showSkillResult=function(result){paySlotLines(result,'skill')};

function handlePenalty(choice) {
  const outcome=S.slotOutcome;
  if(!outcome?.penalties)return;
  if(choice==='gold'){
    if(S.gold<50)return;
    S.gold-=50;
    outcome.reports.push('벌칙 · 50 G 차감');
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
    ['gold','50 G 차감',S.gold<50],['hp','다음 전투 HP 절반',false]
  ]){
    const button=document.createElement('button');
    button.type='button';
    button.textContent=label;
    button.disabled=disabled;
    button.onclick=()=>handlePenalty(kind);
    actions.append(button);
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
  if(busy()||S.slotOutcome?.penalties||!hasCareerSlot()||slotScreen.hidden)return;
  if(mode==='skill'&&unlockStage()<5)return;
  const cost=mode==='skill'?ascentSlotCost(12):careerSlotCost();
  if(S.gold<cost)return;
  const result=mode==='job'?rollCareerGrid():rollExpeditionGrid(Object.keys(EV10),Math.random,{preferred:rollCard10()});
  audioReady();
  S.gold-=cost;
  if(mode==='job'){
    if(cost===0){
      if(S.summonCredits>0)S.summonCredits--;
      else S.scoutUsed=true;
    }
  }
  S.draws++;
  S.slotOutcome=null;
  animateSpin11(mode,result);
}
spin=function(){beginSlot('job')};
spinSkill=function(){beginSlot('skill')};
$('spin').onclick=spin;
$('skilldraw').onclick=spinSkill;

const expeditionStyles=document.createElement('style');
expeditionStyles.textContent=/* EXPEDITION_CSS */ '';
document.head.append(expeditionStyles);

const renderExpeditionBase=render;
render=function(){
  ensureExpedition();
  if(S)syncExpeditionParty();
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
  $('slotMode').hidden=true;
  $('slotMode').value='job';
  $('skilldraw').hidden=tier<5;
  $('skilldraw').textContent='스킬 카드 · '+ascentSlotCost(12)+' G';
  $('slotPanel').querySelector('.slotnote').textContent='맞은 줄에서 직업 카드를 얻고, 부여할 영웅을 고르세요.';
  $('slotPanel').querySelector('h2').hidden=true;
  $('slotPanel').querySelector('.slotlegend').hidden=true;
  const cost=careerSlotCost();
  $('spin').textContent='직업 뽑기 · '+(cost?cost+' G':S.summonCredits>0?'이용권 1장':'무료');
  $('slotBalance').textContent=S.gold+' G'+(S.summonCredits>0?' · 이용권 '+S.summonCredits+'장':'');
  spinHelp.textContent=S.gold<cost?'필요한 골드가 '+(cost-S.gold)+' G 부족해요.':'';
  spinHelp.hidden=!spinHelp.textContent;
  $('spin').disabled=busy()||S.gold<cost||!!S.slotOutcome?.penalties;
  $('skilldraw').disabled=busy()||S.gold<ascentSlotCost(12)||!!S.slotOutcome?.penalties;
  $('dismissSlot').disabled=spinning||!!S.slotOutcome?.penalties;
  const cards=$('slotCareerCards');
  cards.hidden=!S.careerCards.length;
  cards.disabled=spinning||!!S.slotOutcome?.penalties;
  cards.textContent='직업 카드 부여 · '+S.careerCards.length+'장';
  openSlot.textContent=hasCareerSlot()?'직업 슬롯 열기':'직업 슬롯';
  openSlot.disabled=!hasCareerSlot()||busy();
  slotEntryHint.textContent=!hasCareerSlot()?'첫 승리 후 해금':S.over?'새 원정에서 사용':'';
  slotEntryHint.hidden=!slotEntryHint.textContent;
  openRosterPanel.textContent='원정대 '+Math.min(S.heroes.length,3)+'/3';
  openRosterPanel.disabled=busy();
  updateRelicShopButton();
  updateDiscoveryControls(step);
  updateTacticsHud();
  if(firstBattleTutorial()&&!combat&&!S.over)$('guideText').textContent='인간 동료 한 명과 첫 전투를 시작하세요.';
  else if(step&&!combat&&!S.over&&!modalType)$('guideText').textContent=step.room.boss?'이 층의 보스에 도전하세요.':'이번 구역에 갈 방 하나를 고르세요.';
  showSlotAwards();
  updateLoadout();
  updateAscensionButton();
};

$('help').onclick=()=>{
  if(busy())return;
  modal('원정 안내','<p>1층 5구역, 2층 6구역, 3층 7구역을 내려갑니다. 각 층 마지막 구역은 보스방입니다.</p>'+
    '<p>일반 구역에서는 일반방과 엘리트방 중 하나를 고릅니다. 상점방과 ?방은 보스 바로 전 구역에만 등장합니다.</p>'+
    '<p>첫 승리 후 직업 슬롯이 열리고, 두 번째·세 번째 승리에서 인간 동료가 한 명씩 합류합니다. 전투마다 직업 슬롯 이용권 한 장을 얻습니다.</p>'+
    '<p>원정을 한 번 마치고 다시 시작하거나 승천 1 이상을 적용하면, 원정대 세 명과 직업 슬롯 이용권 한 장으로 출발합니다. 장비·스킬 관리와 진형 편집을 바로 사용할 수 있습니다.</p>'+
    '<p>전투에서 얻은 파편으로 유물 상점에서 유물을 살 수 있습니다. 진열품은 3라운드마다 바뀝니다.</p>'+
    '<p>세 보스를 모두 처치하면 승천 모드가 열립니다.</p>'+
    '<p>주황색 위험 칸은 표시된 아군 행동 수 뒤에 공격받습니다. 케르베로스와 마용의 장막은 위험 칸을 피하거나 이동·방어로 대응하면 공격이 끝날 때 깨집니다. 지하의 엘리트는 전투가 길어지면 증원을 부릅니다.</p>'+
    '<p>쓰러지거나 체력이 낮은 채 전투를 마치면 부상이 남습니다. 야영지와 의무낭으로 치료하세요. 원정이 끝날 때 새로 열린 콘텐츠는 개척 기록에서 볼 수 있습니다.</p>'+
    careerPlaybook()+
    '<button id="closeRouteHelp">닫기</button>','info');
  $('closeRouteHelp').onclick=closeModal;
};
