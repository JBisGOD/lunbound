const discoveryRooms={
  camp:['야영지','원정대의 부상 치료 또는 방어 준비','fire'],
  archive:['봉인 도서관','공개된 스킬 카드 중 하나 선택','map'],
  forge:['폐철 대장간','보관함 장비를 선택한 직업 카드로 교환','swords'],
  reliquary:['파편 전당','유물 파편을 얻거나 위험을 감수하고 더 챙기기','crown'],
  bazaar:['밀수 교환소','보유 직업 카드를 슬롯 이용권으로 교환','coin'],
  shrine:['서약 제단','다음 전투에 제약을 걸고 보상 추가','rune'],
  training:['폐허의 훈련장','원정대가 쓰는 기본 스킬이나 직업의 카드를 받기','shield'],
  repair:['유물 정비소','사용한 유물 복구 또는 장비를 파편으로 교환','cog']
};
Object.assign(roomKinds,discoveryRooms);

const expeditionRelics={
  boots:['방패 장화','전투마다 동료별 첫 이동 직후 방어 상태가 됩니다.'],
  insulator:['피뢰 호신부','전투마다 첫 위험 칸 폭발의 피해를 막습니다.'],
  compass:['갈림길 나침반','층마다 한 번, 현재 구역의 특별 경로를 엘리트방으로 바꾸거나 다른 방으로 정찰합니다.'],
  badge:['구조대 배지','엘리트방을 이기면 가장 부상이 심한 동료 한 명의 부상을 한 단계 치료합니다.'],
  mirror:['되울림 거울','전투마다 처음 방어 명령을 사용한 동료의 스킬이 즉시 준비됩니다.'],
  relay:['쌍생 방패','전투의 첫 방어 명령을 체력이 가장 낮은 다른 동료에게도 전달합니다.'],
  disruptor:['멈춘 모래시계','전투 중 처음 위험 칸 밖으로 이동하면 예고 공격이 한 행동 늦춰집니다.'],
  feather:['대피 깃털','쓰러질 동료 한 명을 체력 1로 구조하고 빈 안전 칸으로 옮깁니다. 한 번 쓰면 소진됩니다.'],
  lens:['깨진 관측경','첫 직업 슬롯 꽝에서 이용권 한 장을 돌려받습니다. 한 번 쓰면 소진됩니다.'],
  drum:['장막 파쇄북','보스 장막을 처음 깨면 위험 칸 밖의 동료가 방어 상태가 됩니다.'],
  sapper:['가짜 봉화','엘리트 전투마다 첫 증원 신호를 교란합니다.'],
  needle:['야영 바늘','층마다 처음 특별방을 마칠 때 부상자 한 명을 치료합니다.']
};
const expeditionKits={
  fieldKit:['야전 의무낭','원정 중 한 번 쓸 수 있는 전원 치료 도구를 받습니다.'],
  vanguardKit:['전열 계약서','전사 카드와 사제 카드 중 한 장을 골라 시작합니다.'],
  scholarKit:['시작의 두루마리','영웅에게 등록하거나 강화할 수 있는 검격과 치유 카드를 받습니다.'],
  cartographerKit:['선발대 나침반','갈림길 나침반을 지닌 채 출발합니다.']
};
const discoveryMilestones=[
  {runs:1,depth:3,ids:['camp','fieldKit']},
  {runs:2,depth:5,ids:['archive','vanguardKit']},
  {runs:3,depth:7,ids:['forge','boots','training']},
  {runs:4,depth:10,ids:['reliquary','insulator','compass']},
  {runs:5,depth:12,ids:['bazaar','badge','scholarKit','repair']},
  {runs:6,depth:16,ids:['shrine','mirror','cartographerKit']}
];
function discoveryIds() {
  return discoveryMilestones.flatMap(({runs,depth,ids})=>
    (Number(meta.runs)||0)>=runs||(Number(meta.bestDepth)||0)>=depth?ids:[]);
}
function discoveryEntry(id) {
  return discoveryRooms[id]||expeditionRelics[id]||expeditionKits[id];
}
function hasRelic(id) {
  return S.relics?.includes(id);
}
function woundCount(member) {
  return S.wounds?.[member.id]||0;
}
function woundedHeroes() {
  return S.heroes.filter(member=>woundCount(member)>0);
}
function initializeDiscoveries() {
  S.discoveries??=discoveryIds();
  S.relics??=[];
  S.wounds??={};
}
function discoveryTitle(id) {
  return discoveryEntry(id)[0];
}
function discoverySummary(ids) {
  if(!ids?.length)return '';
  return '<div class="unlock"><b>새 콘텐츠 해금</b><p>'+ids.map(discoveryTitle).join(' · ')+'</p></div>';
}

const discoveryButton=document.createElement('button');
discoveryButton.id='expeditionDiscoveries';
discoveryButton.type='button';
discoveryButton.textContent='개척 기록';
discoveryButton.onclick=openDiscoveries;
expeditionActions.append(discoveryButton);

function openDiscoveries() {
  if(combat||spinning||modalType&&modalType!=='end')return;
  const fromEnd=modalType==='end';
  const known=new Set(discoveryIds());
  const groups=[['방',discoveryRooms],['준비물',expeditionKits],['유물',expeditionRelics]];
  modal('개척 기록','<p>원정을 마치거나 더 깊은 구역까지 도달하면 다음 원정에 방, 준비물, 유물이 열립니다.</p>'+
    groups.map(([name,entries])=>'<section class="discovery-catalog"><h3>'+name+'</h3>'+Object.entries(entries).map(([id,[title,detail]])=>{
      const milestone=discoveryMilestones.find(step=>step.ids.includes(id));
      const status=milestone?(known.has(id)?'해금됨':milestone.runs+'회 원정 종료 또는 '+milestone.depth+'구역 완료'):'유물 상점 진열';
      return '<article><b>'+title+'</b><small>'+detail+'</small>'+
        '<small class="discovery-status">'+status+'</small></article>';
    }).join('')+'</section>').join('')+'<button id="closeDiscoveries">닫기</button>','info');
  $('closeDiscoveries').onclick=()=>fromEnd?endExpedition(S.clearedExpedition):closeModal();
}

const preparationButton=document.createElement('button');
preparationButton.id='expeditionPrep';
preparationButton.type='button';
preparationButton.textContent='출발 준비';
preparationButton.onclick=openExpeditionPrep;
expeditionActions.append(preparationButton);

function canPrepare() {
  return !S.preparation&&S.stage===1&&!S.completed&&!S.over&&!expeditionRound(S)?.room.chosen&&
    S.discoveries.some(id=>Object.hasOwn(expeditionKits,id));
}
function openExpeditionPrep() {
  if(busy()||!canPrepare())return;
  const options=S.discoveries.filter(id=>Object.hasOwn(expeditionKits,id)).flatMap(id=>
    id==='vanguardKit'?[{id,job:'전사'},{id,job:'사제'}]:[{id}]);
  modal('출발 준비','<p>이번 원정에서 사용할 준비물 하나를 고르세요.</p><div class="choices">'+
    options.map(({id,job},index)=>{
      const [title,description]=expeditionKits[id];
      return '<button class="choice" data-kit="'+index+'"><b>'+title+(job?' · '+job:'')+'</b><small>'+description+'</small></button>';
    }).join('')+'</div><button id="closePrep">닫기</button>','info');
  $('closePrep').onclick=closeModal;
  for(const button of $('modal').querySelectorAll('[data-kit]')){
    button.onclick=()=>{
      if(S.preparation)return;
      const {id,job}=options[Number(button.dataset.kit)];
      S.preparation=id;
      if(id==='fieldKit')S.medicalKit=true;
      else if(id==='vanguardKit')addCareerCard({job,star:1});
      else if(id==='scholarKit'){
        inventoryAdd(skillItem('검격'));
        inventoryAdd(skillItem('치유'));
      }else if(!hasRelic('compass'))S.relics.push('compass');
      note('출발 준비 · '+expeditionKits[id][0]);
      closeModal();
    };
  }
}

function discoveryOption(title,detail,choose) {
  return {title,detail,choose};
}
function supplies(kind,room) {
  switch(kind){
    case 'camp':
      return [
        discoveryOption('전원 치료','모든 동료의 부상을 치료합니다.',()=>{S.wounds={};completeRoom(0,[])}),
        discoveryOption('경계 교대','다음 전투를 전원 방어 상태로 시작합니다.',()=>{S.eventGuard=true;completeRoom(0,[])})
      ];
    case 'archive': {
      if(!room.discoverStock){
        const {owned,more}=pool10();
        const options=[...new Set([...owned,...more])].sort(()=>Math.random()-.5).slice(0,3);
        room.discoverStock=options.map(skill=>skillItem(skill));
      }
      return room.discoverStock.map(card=>discoveryOption(card.name,card.desc,()=>completeRoom(0,[card])));
    }
    case 'forge': {
      const member=chosen()||party()[0];
      const job=member?.job!=='미전직'?member?.job:null;
      return S.inv.filter(gear=>gear.type==='장비').map(gear=>discoveryOption(
        gear.name+' 분해',(job||'무작위 직업')+' 카드 1장',
        ()=>{
          if(!S.inv.includes(gear))return;
          S.inv=S.inv.filter(item=>item!==gear);
          addCareerCard({job:job||rnd(jobPool),star:1});
          completeRoom(0,[]);
        }));
    }
    case 'reliquary':
      return [
        discoveryOption('흩어진 파편 모으기','유물 파편 2개',()=>{gainShards(2);completeRoom(0,[])}),
        ...(!S.pact?[discoveryOption('봉인된 금고 열기','유물 파편 4개 · 다음 전투에 낙뢰 서약',()=>{
          gainShards(4);S.pact='storm';completeRoom(0,[]);
        })]:[])
      ];
    case 'bazaar':
      return S.careerCards.filter(validCareerCard).map(card=>discoveryOption(
        careerRewardLabel(card)+' 교환','직업 슬롯 이용권 2장',
        ()=>{
          if(!S.careerCards.includes(card))return;
          S.careerCards=S.careerCards.filter(entry=>entry!==card);
          S.summonCredits=(S.summonCredits||0)+2;
          completeRoom(0,[]);
        }));
    case 'shrine':
      if(S.pact)return [];
      return [
        discoveryOption('철벽 서약','다음 적 전원이 방어 상태로 시작합니다. 승리하면 장비와 직업 슬롯 이용권을 받습니다.',()=>{
          S.pact='ward';completeRoom(0,[]);
        }),
        discoveryOption('폭풍 서약','다음 전투에 위험 칸이 추가됩니다. 승리하면 스킬 카드와 직업 슬롯 이용권을 받습니다.',()=>{
          S.pact='storm';completeRoom(0,[]);
        })
      ];
    case 'training': {
      const jobs=[...new Set(S.heroes.map(hero=>hero.job))].filter(job=>job!=='미전직');
      return [discoveryOption('기본 스킬 연습','출전 동료가 사용하는 기본 스킬 카드를 한 장 얻습니다.',()=>{
        const lead=party()[0];
        const skill=lead?.skills[0]&&base10(lead.skills[0]);
        completeRoom(0,[skillItem(EV10[skill]?skill:'검격')]);
      }),...jobs.map(job=>discoveryOption(job+' 수련','1성 '+job+' 카드 한 장',()=>{
        addCareerCard({job,star:1});
        completeRoom(0,[]);
      }))];
    }
    case 'repair':
      return [
        ...(hasRelic('feather')&&S.featherSpent?[discoveryOption('대피 깃털 복구','대피 깃털을 다시 사용할 수 있습니다.',()=>{
          S.featherSpent=false;completeRoom(0,[]);
        })]:[]),
        ...(hasRelic('lens')&&S.lensSpent?[discoveryOption('깨진 관측경 복구','다음 직업 슬롯 꽝에 관측경이 한 번 더 작동합니다.',()=>{
          S.lensSpent=false;completeRoom(0,[]);
        })]:[]),
        ...S.inv.filter(item=>item.type==='장비').map(gear=>discoveryOption(gear.name+' 분해','유물 파편 2개',()=>{
          if(!S.inv.includes(gear))return;
          S.inv=S.inv.filter(item=>item!==gear);
          gainShards(2);
          completeRoom(0,[]);
        }))
      ];
  }
}
function openDiscoveryRoom(kind,room) {
  const [title,detail]=discoveryRooms[kind];
  const options=supplies(kind,room);
  pending={kind:'expeditionDiscovery'};
  modal(title,'<p>'+detail+'</p><div class="choices">'+options.map(({title:label,detail:summary},index)=>
    '<button class="choice" data-discovery-choice="'+index+'"><b>'+label+'</b><small>'+summary+'</small></button>').join('')+
    '</div>'+(options.length?'':'<p>지금 교환하거나 받을 수 있는 물품이 없습니다.</p>')+
    '<button id="leaveDiscoveryRoom">지나가기</button>','event');
  $('leaveDiscoveryRoom').onclick=()=>completeRoom(0,[]);
  for(const button of $('modal').querySelectorAll('[data-discovery-choice]')){
    button.onclick=()=>options[Number(button.dataset.discoveryChoice)].choose();
  }
}

const bandageButton=document.createElement('button');
bandageButton.id='expeditionBandage';
bandageButton.type='button';
bandageButton.textContent='의무낭 사용';
bandageButton.onclick=()=>{
  if(busy()||!S.medicalKit||!woundedHeroes().length)return;
  S.medicalKit=false;
  S.wounds={};
  note('야전 의무낭으로 원정대의 부상을 치료했습니다.');
  render();
  saveRun();
};
expeditionActions.append(bandageButton);

const scoutButton=document.createElement('button');
scoutButton.id='expeditionScout';
scoutButton.type='button';
scoutButton.textContent='갈림길 다시 정찰';
scoutButton.onclick=()=>{
  const step=expeditionRound(S);
  if(busy()||!canRescout(step))return;
  const candidates=['elite',...S.discoveries.filter(id=>Object.hasOwn(discoveryRooms,id))]
    .filter(kind=>kind!==step.room.special);
  step.room.special=rnd(candidates);
  S.scoutedFloors??=[];
  S.scoutedFloors.push(step.floor);
  note('정찰 · '+roomKinds[step.room.special][0]+' 발견');
  render();
  saveRun();
};
expeditionActions.append(scoutButton);

function canRescout(step) {
  return Boolean(step&&!step.room.boss&&!step.room.chosen&&step.area<step.areas.length-1&&
    hasRelic('compass')&&!S.scoutedFloors?.includes(step.floor)&&
    (step.room.special!=='elite'||S.discoveries.some(id=>Object.hasOwn(discoveryRooms,id))));
}
const expeditionCondition=document.createElement('p');
expeditionCondition.id='expeditionCondition';
expeditionActions.after(expeditionCondition);
function updateDiscoveryControls(step) {
  discoveryButton.disabled=!!combat||spinning||!!modalType;
  preparationButton.hidden=!canPrepare();
  preparationButton.disabled=busy();
  bandageButton.hidden=!S.medicalKit||!woundedHeroes().length;
  bandageButton.disabled=busy();
  scoutButton.hidden=!canRescout(step);
  scoutButton.disabled=busy();
  const wounds=woundedHeroes().map(member=>labelHero(member)+' '+woundCount(member)+'단계');
  const entries=[];
  if(wounds.length)entries.push('부상 · '+wounds.join(', '));
  if(S.pact)entries.push('다음 전투 · '+(S.pact==='ward'?'철벽 서약':'폭풍 서약'));
  if(S.relics.length)entries.push('유물 · '+S.relics.map(ownedRelicLabel).join(', '));
  expeditionCondition.textContent=entries.join('　');
  expeditionCondition.hidden=!entries.length||!!combat||S.over;
}
