const basicMarketRelics=['relay','disruptor','feather','lens','drum','sapper','needle'];
const relicPrices={
  boots:3,insulator:4,compass:2,badge:3,mirror:3,
  relay:3,disruptor:3,feather:4,lens:2,drum:4,sapper:2,needle:2
};
const relicSymbols={
  boots:'shield',insulator:'rune',compass:'map',badge:'heart',mirror:'rune',
  relay:'shield',disruptor:'rune',feather:'heart',lens:'cog',drum:'fire',sapper:'swords',needle:'potion'
};
function marketCycle() {
  return Math.floor(Math.max(0,S.completed-(S.expedition?.offset||0))/3);
}
function initializeRelicRun() {
  S.relicShards??=S.completed?Math.min(5,Math.floor(S.completed/3)):2;
  S.bossRescueAvailable??=Number(meta.bossLosses)>0||Number(meta.bestDepth)>=4;
  if(S.legacyRelicCredit){
    gainShards(2);
    delete S.legacyRelicCredit;
  }
}
function gainShards(amount) {
  S.relicShards=(S.relicShards||0)+amount;
}
function addMarketRelic(id) {
  if(!Object.hasOwn(expeditionRelics,id)||hasRelic(id))return false;
  S.relics.push(id);
  note('유물 획득 · '+expeditionRelics[id][0]);
  return true;
}
function relicShopStock() {
  const cycle=marketCycle();
  if(S.relicMarket?.cycle===cycle)return S.relicMarket.offers;
  const previous=new Set(S.relicMarket?.offers.map(offer=>offer.id));
  const pool=[...new Set([...basicMarketRelics,...S.discoveries])].filter(id=>
    Object.hasOwn(relicPrices,id)&&!hasRelic(id));
  const sample=ids=>{
    const ordered=ids.slice();
    for(let index=ordered.length-1;index>0;index--){
      const swap=Math.floor(Math.random()*(index+1));
      [ordered[index],ordered[swap]]=[ordered[swap],ordered[index]];
    }
    return ordered;
  };
  const fresh=sample(pool.filter(id=>!previous.has(id)));
  const repeat=sample(pool.filter(id=>previous.has(id)));
  const offers=[...fresh,...repeat].slice(0,3).map(id=>({id,price:relicPrices[id],bought:false}));
  S.relicMarket={cycle,offers};
  return offers;
}
function archivedRelics() {
  return (meta.relicArchive||[]).filter(id=>Object.hasOwn(relicPrices,id));
}
function ownedRelicLabel(id) {
  const spent=id==='feather'&&S.featherSpent||id==='lens'&&S.lensSpent;
  return expeditionRelics[id][0]+(spent?' (소진)':'');
}
function inheritanceOptions() {
  if(!meta.runs||S.inheritedRelic||S.stage!==1||S.completed||expeditionRound(S)?.room.chosen)return [];
  return archivedRelics().filter(id=>!hasRelic(id));
}
function archiveRelicFinds() {
  const known=new Set(archivedRelics());
  S.newRelicFinds=S.relics.filter(id=>Object.hasOwn(relicPrices,id)&&!known.has(id));
  meta.relicArchive=[...new Set([...known,...S.newRelicFinds])];
  if(!S.lastDefeatBoss)return;
  const earlier=Number(meta.bossLosses)||0;
  meta.bossLosses=earlier+1;
  S.openedBossRescue=earlier===0&&!S.bossRescueAvailable;
}
function relicLegacySummary() {
  return (S.newRelicFinds?.length?'<div class="unlock"><b>계승 목록에 유물 추가</b><p>'+
    S.newRelicFinds.map(id=>expeditionRelics[id][0]).join(' · ')+'</p></div>':'')+
    (S.openedBossRescue?'<div class="unlock"><b>구조 표식 해금</b><p>다음 원정부터 보스에게 패배했을 때 한 번 재도전할 수 있습니다.</p></div>':'');
}

const relicMarketButton=document.createElement('button');
relicMarketButton.id='expeditionRelicShop';
relicMarketButton.type='button';
relicMarketButton.textContent='유물 상점';
relicMarketButton.onclick=()=>{if(!busy())openRelicShop()};
expeditionActions.append(relicMarketButton);
function updateRelicShopButton() {
  relicMarketButton.disabled=busy();
  relicMarketButton.textContent='유물 상점 · '+S.relicShards+'개';
}
function openRelicShop() {
  if(combat||spinning||S.over||modalType&&modalType!=='relicShop')return;
  const cycle=marketCycle();
  const first=cycle*3+1;
  const offers=relicShopStock();
  const inheritance=inheritanceOptions();
  pending={kind:'relicShop'};
  modal('유물 상점','<div class="relic-market-banner" aria-hidden="true"></div>'+
    '<div class="relic-wallet"><b>유물 파편 '+S.relicShards+'개</b><small>'+first+'–'+(first+2)+'라운드 진열 · '+(first+3)+'라운드에 교체</small></div>'+
    '<div class="relic-stock">'+
    (offers.map(offer=>{
      const [name,description]=expeditionRelics[offer.id];
      const acquired=offer.bought||hasRelic(offer.id);
      return '<article class="relic-offer">'+illustratedIcon(relicSymbols[offer.id])+'<b>'+name+'</b><p>'+description+'</p>'+
        '<button type="button" data-relic-buy="'+offer.id+'" '+(acquired||S.relicShards<offer.price?'disabled':'')+'>'+
        (acquired?'보유 중':'파편 '+offer.price+'개로 구매')+'</button></article>';
    }).join('')||'<p>이번 진열에 살 수 있는 유물이 없습니다.</p>')+'</div>'+
    (inheritance.length?'<section class="relic-inheritance"><h3>이전 원정에서 발견한 유물</h3>'+
      '<p>첫 방에 들어가기 전 유물 하나를 계승할 수 있습니다.</p><div class="row">'+
      '<select id="relicInheritance" aria-label="계승할 유물">'+inheritance.map(id=>
        '<option value="'+id+'">'+expeditionRelics[id][0]+'</option>').join('')+'</select>'+
      '<button id="claimInheritance">계승</button></div></section>':'')+
    (S.relics.length?'<p class="relic-owned">보유 유물 · '+S.relics.map(ownedRelicLabel).join(', ')+'</p>':'')+
    '<button id="closeRelicMarket">닫기</button>','relicShop');
  $('closeRelicMarket').onclick=closeModal;
  for(const button of $('modal').querySelectorAll('[data-relic-buy]')){
    button.onclick=()=>{
      const offer=S.relicMarket.offers.find(entry=>entry.id===button.dataset.relicBuy);
      if(!offer||offer.bought||S.relicShards<offer.price||!addMarketRelic(offer.id))return;
      offer.bought=true;
      S.relicShards-=offer.price;
      saveRun();
      openRelicShop();
    };
  }
  if($('claimInheritance'))$('claimInheritance').onclick=()=>{
    const id=$('relicInheritance').value;
    if(!inheritanceOptions().includes(id)||!addMarketRelic(id))return;
    S.inheritedRelic=id;
    saveRun();
    openRelicShop();
  };
  saveRun();
}

function preserveBossOpening(step) {
  if(!step.room.boss||!S.bossRescueAvailable||S.bossRescueUsed)return;
  S.bossOpening={
    stage:S.stage,halfNext:S.halfNext,poopHpStacks:S.poopHpStacks||0,
    eventGuard:Boolean(S.eventGuard),pact:S.pact||null
  };
}
function canRescueBoss() {
  return S.bossRescueAvailable&&!S.bossRescueUsed&&S.bossOpening?.stage===S.stage;
}
function showBossRescue() {
  pending={kind:'bossRescue'};
  modal('구조 표식','<p>원정 중 한 번, 쓰러진 보스전에서 다시 도전할 수 있습니다. 진입 당시의 부상과 서약이 적용됩니다.</p>'+
    '<div class="row"><button id="retryBossRescue" class="primary">표식 사용 · 보스 재도전</button>'+
    '<button id="declineBossRescue">원정 종료</button></div>','bossRescue');
  $('retryBossRescue').onclick=()=>{
    if(!canRescueBoss())return;
    const {halfNext,poopHpStacks,eventGuard,pact}=S.bossOpening;
    Object.assign(S,{halfNext,poopHpStacks,eventGuard,pact,bossRescueUsed:true,lastDefeatBoss:null});
    closeModal();
    enterRoom('boss');
  };
  $('declineBossRescue').onclick=()=>endExpedition(false);
  saveRun();
}
