const loadoutScreen=document.createElement('section');
loadoutScreen.id='loadoutScreen';
loadoutScreen.hidden=true;
loadoutScreen.setAttribute('role','dialog');
loadoutScreen.setAttribute('aria-modal','true');
loadoutScreen.setAttribute('aria-labelledby','loadoutTitle');
loadoutScreen.innerHTML='<div class="loadout-card">'+
  '<div class="loadout-top"><h1 id="loadoutTitle">원정대</h1><button type="button" id="closeLoadout">닫기 ×</button></div>'+
  '<div id="loadoutHeroes" class="loadout-heroes" aria-label="동료 선택"></div>'+
  '<div class="loadout-tabs" aria-label="관리 메뉴"><button data-loadout-tab="roster">동료</button>'+
  '<button data-loadout-tab="careers">직업 카드</button><button data-loadout-tab="gear">장비</button>'+
  '<button data-loadout-tab="skills">스킬</button></div>'+
  '<p id="careerStatus" role="status"></p>'+
  '<div id="loadoutContent"></div></div>';
document.body.append(loadoutScreen);

let loadoutTab='roster';
let loadoutSlot='무기';
let loadoutReturn;
let loadoutFromSlot=false;

function selectLoadoutTab(tab, preferredSlot){
  loadoutTab=tab;
  if(tab!=='gear')return;
  const hero=chosen()||S.heroes[0];
  const usable=S.inv.filter(item=>item.type==='장비'&&allowed(hero,item));
  if(preferredSlot)loadoutSlot=preferredSlot;
  else if(!usable.some(item=>item.slot===loadoutSlot)&&usable.length)loadoutSlot=usable[0].slot;
}
function openLoadout(tab='roster', preferredSlot, fromSlot=false) {
  if(busy()||!slotScreen.hidden||tab==='gear'&&unlockStage()<4)return;
  loadoutReturn=document.activeElement;
  loadoutFromSlot=fromSlot;
  $('careerStatus').textContent='';
  selectLoadoutTab(tab,preferredSlot);
  loadoutScreen.hidden=false;
  document.body.classList.add('loadout-open');
  document.querySelector('main').inert=true;
  document.querySelector('header').inert=true;
  updateLoadout();
  $('closeLoadout').focus({preventScroll:true});
}
function closeLoadout(){
  if(loadoutScreen.hidden)return;
  loadoutScreen.hidden=true;
  document.body.classList.remove('loadout-open');
  document.querySelector('main').inert=false;
  document.querySelector('header').inert=false;
  if(loadoutReturn?.isConnected)loadoutReturn.focus({preventScroll:true});
}
$('closeLoadout').onclick=()=>{
  closeLoadout();
  if(loadoutFromSlot){loadoutFromSlot=false;openSlotScreen()}
};
loadoutScreen.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!modalType){$('closeLoadout').click();return}
  if(event.key!=='Tab'||modalType)return;
  const controls=[...loadoutScreen.querySelectorAll('button:not(:disabled)')].filter(button=>button.getClientRects().length);
  const first=controls[0],last=controls.at(-1);
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
  if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
});

function manageItem(id){
  if(busy())return;
  selItem=id;
  equip();
}
function gearMarkup(hero){
  const gear=hero.gear[loadoutSlot];
  const inventory=S.inv.filter(item=>item.type==='장비'&&item.slot===loadoutSlot);
  const listing=inventory.map(item=>{
    const compatible=allowed(hero,item);
    const required=restrictions(item);
    const conditions=compatible?'':item.name==='뼈 방패'&&(!required.length||required.some(job=>classes(hero).has(job)))?
      '인간·드워프·오크·언데드 사용 가능':required.join('·')+' 계열 사용 가능';
    return '<div class="loadout-row">'+illustratedIcon(gearIcon(item.slot))+'<div><b>'+item.name+'</b><small>'+item.desc+'</small>'+
      (conditions?'<small class="loadout-limit">'+conditions+'</small>':'')+
      '</div><button data-use-item="'+item.id+'" '+(!compatible||busy()?'disabled':'')+'>'+
      (compatible?(gear?'교체':'장착'):'장착 불가')+'</button></div>';
  }).join('');
  return '<div class="loadout-gear-slots">'+Object.entries(hero.gear).map(([slot,item])=>
    '<button data-loadout-slot="'+slot+'" aria-pressed="'+(loadoutSlot===slot)+'">'+illustratedIcon(gearIcon(slot))+'<small>'+slot+'</small><b>'+
      (item?item.name:'빈 슬롯')+'</b></button>').join('')+'</div>'+
    '<section class="loadout-section"><h2>현재 '+loadoutSlot+'</h2>'+
    (gear?'<div class="loadout-row">'+illustratedIcon(gearIcon(gear.slot))+'<div><b>'+gear.name+'</b><small>'+gear.desc+'</small></div>'+
      '<button id="loadoutUnequip" '+(busy()?'disabled':'')+'>해제</button></div>':'<p>장착한 장비가 없어요.</p>')+
    '</section><section class="loadout-section"><h2>보관함의 '+loadoutSlot+'</h2>'+
    (listing||'<p>이 부위에 장착할 장비가 없어요.</p>')+'</section>';
}
function skillMarkup(hero){
  if(unlockStage()<5)return '<p class="loadout-hint">네 번째 방을 완료하면 스킬 등록과 강화가 열려요.</p>';
  const known=hero.skills.map(skill=>
    '<div class="loadout-row">'+illustratedIcon(actionIcon(skill))+'<div><b>'+skill+'</b><small>'+SKILLS[skill].desc+
    '</small></div><span class="loadout-rank">'+('★'.repeat(level10(hero,skill)))+'</span></div>').join('');
  const stacks=new Map();
  for(const item of S.inv){
    if(item.type!=='스킬')continue;
    const stack=stacks.get(item.name);
    if(stack)stack.count++;
    else stacks.set(item.name,{item,count:1});
  }
  const cards=[...stacks.values()].map(({item,count})=>{
    const root=base10(item.name);
    const active=hero.skills.find(skill=>base10(skill)===root);
    const valid=eligible10(hero,item);
    const reason=valid?'':active?'이미 최고 등급이에요.':
      !skillAllowed10(hero,root)?'이 영웅의 직업에서 사용할 수 없어요.':'빈 스킬 슬롯이 필요해요.';
    return '<div class="loadout-row">'+illustratedIcon(actionIcon(root))+'<div><b>'+item.name+' <small>×'+count+'</small></b><small>'+
      item.desc+'</small>'+(reason?'<small class="loadout-limit">'+reason+'</small>':'')+
      '</div><button data-use-item="'+item.id+'" '+(!valid||busy()?'disabled':'')+'>'+
      (active?'강화':'등록')+'</button></div>';
  }).join('');
  return '<section class="loadout-section"><h2>등록한 스킬 '+hero.skills.length+'/'+skillCap(hero)+'</h2>'+known+
    '</section><section class="loadout-section"><h2>보유 스킬 카드</h2>'+
    (cards||'<p>보관함에 스킬 카드가 없어요.</p>')+'</section>';
}
function rosterMarkup(hero){
  const stats=stat(hero);
  return '<section class="loadout-section"><h2>'+labelHero(hero)+'</h2><p>체력 '+stats.hp+' · 피해 '+stats.dmg+
    ' · '+hero.star+'성</p>'+
    (woundCount(hero)?'<p class="wound-note">부상 '+woundCount(hero)+'단계 · 다음 전투 시작 체력이 낮아집니다.</p>':'')+
    (hero.star===3&&!hero.hidden&&!hero.branch&&JOBS[hero.job].branches.length?
      '<button id="advanceCareer" type="button">상위 전직 선택</button>':'')+'</section>';
}
function careerMarkup(hero){
  const cards=S.careerCards.filter(validCareerCard);
  const copies=new Map();
  for(const card of cards){
    const key=JSON.stringify([card.job,card.hidden,card.branch,card.race||null,card.star||1]);
    const stack=copies.get(key);
    if(stack)stack.count++;
    else copies.set(key,{card,count:1});
  }
  const materials=[];
  const others=[];
  for(const {card,count} of copies.values()){
    const progress=nextCareer(hero,card);
    const enabled=canAssignCareer(hero,card);
    const upgrade=progress.sameCareer&&progress.star>hero.star;
    const row='<div class="loadout-row career-card'+(card.hidden?' hidden-career':'')+'">'+
      illustratedIcon(card.hidden?'crown':'rune')+'<div><b>'+careerRewardLabel(card)+(count>1?' ×'+count:'')+'</b>'+
      '<small>'+(upgrade?hero.star+'성 → '+progress.star+'성 · 카드 1장 소모':'적용 후 '+progress.star+'성')+
      (hero.race!==progress.race?' · '+hero.race+' → '+progress.race:'')+'</small>'+
      (card.hidden?'<small>3성 효과 · '+HIDDEN.find(entry=>entry[2]===card.hidden)[3]+'</small>':'')+
      '</div><button type="button" data-use-career="'+card.id+'" '+(upgrade?'class="primary" ':'')+(!enabled?'disabled':'')+'>'+
      (!enabled?'변화 없음':upgrade?'합성':progress.sameCareer?'적용':hero.job==='미전직'?'부여':'교체')+'</button></div>';
    (upgrade?materials:others).push(row);
  }
  const required=hero.hidden?[hero.hidden,...classes(hero)].join(' · '):hero.job;
  const advance=hero.star===3&&!hero.hidden&&!hero.branch&&JOBS[hero.job].branches.length;
  const hint=hero.job==='미전직'?'직업 카드를 먼저 부여하세요.':
    hero.star<3?'필요한 카드 · '+required:advance?'상위 직업으로 전직할 수 있어요.':'최대 등급입니다.';
  return '<section class="loadout-section career-synthesis"><h2>직업 카드 합성</h2>'+
    '<div class="career-target"><b>'+labelHero(hero)+'</b><span>'+hero.star+'성'+
    (hero.job!=='미전직'&&hero.star<3?' → '+(hero.star+1)+'성':'')+'</span></div>'+
    (materials.join('')||'<p>'+hint+'</p>')+
    (advance?'<button id="advanceCareer" type="button" class="primary">상위 전직 선택</button>':'')+
    '</section>'+
    (others.length||!materials.length?'<section class="loadout-section"><h2>'+
      (materials.length?'다른 직업 카드':'보유 직업 카드 '+cards.length+'장')+'</h2>'+
      (others.join('')||'<p>'+(hasCareerSlot()?'직업 슬롯에서 카드를 얻을 수 있어요.':'첫 전투에서 이기면 직업 슬롯이 열려요.')+'</p>')+
      '</section>':'');
}

const careerEvolution = document.createElement('dialog');
careerEvolution.id='careerEvolution';
careerEvolution.setAttribute('aria-labelledby','evolutionTitle');
careerEvolution.setAttribute('aria-describedby','evolutionSummary');
careerEvolution.innerHTML=
  '<div class="evolution-scene">'+
    '<div class="evolution-rays" aria-hidden="true"></div>'+
    '<div class="evolution-flare" aria-hidden="true"></div>'+
    '<div class="evolution-content">'+
      '<h2 id="evolutionTitle"></h2>'+
      '<div class="evolution-portrait" id="evolutionPortrait" aria-hidden="true"></div>'+
      '<h3 id="evolutionHero"></h3>'+
      '<p class="evolution-stars" id="evolutionStars" aria-hidden="true"></p>'+
      '<p id="evolutionSummary"></p>'+
    '</div>'+
    '<button type="button" id="evolutionDismiss" class="primary">확인</button>'+
  '</div>';
document.body.append(careerEvolution);
$('evolutionDismiss').onclick=()=>careerEvolution.close();

function careerEvolutionState(hero) {
  return {name:labelHero(hero),star:hero.star};
}
function showCareerEvolution(hero,before,title) {
  if(careerEvolution.open)return;
  const after=careerEvolutionState(hero);
  $('evolutionTitle').textContent=title;
  $('evolutionHero').textContent=after.name;
  $('evolutionStars').textContent='★'.repeat(after.star);
  $('evolutionSummary').textContent=before.name===after.name?
    before.star+'성 → '+after.star+'성':before.name+' → '+after.name;
  const portrait=$('evolutionPortrait');
  const source=presentationArt['unit-'+actorArt(hero)];
  if(source){
    const image=new Image();
    image.alt='';
    image.src=source;
    portrait.replaceChildren(image);
  }else{
    const canvas=document.createElement('canvas');
    canvas.width=48;
    canvas.height=50;
    portrait.replaceChildren(canvas);
    drawHero(canvas.getContext('2d'),24,49,hero,1.5);
  }
  careerEvolution.showModal();
}
function updateLoadout(){
  for(const button of document.querySelectorAll('#party .hero,#bench .hero')){
    button.onclick=()=>{
      if(busy())return;
      selected=Number(button.dataset.id);
      render();
      openLoadout();
    };
  }
  $('manageParty').onclick=()=>openLoadout();
  $('openHero10').onclick=()=>openLoadout();
  $('openBag10').onclick=()=>openLoadout('gear');
  for(const id of ['deploy','sell','merge','fuse'])if($(id))$(id).hidden=true;
  if(loadoutScreen.hidden)return;
  const hero=chosen()||S.heroes[0];
  if(!hero){closeLoadout();return}
  selected=hero.id;
  $('loadoutHeroes').innerHTML=S.heroes.map(unit=>
    '<button data-loadout-hero="'+unit.id+'" aria-pressed="'+(unit===hero)+'">'+
      (actorArt(unit)?'<span class="loadout-portrait" aria-hidden="true" style="--portrait:var(--art-unit-'+actorArt(unit)+')"></span>':spriteHTML(unit))+
      labelHero(unit)+' <small>'+('★'.repeat(unit.star))+'</small></button>').join('')+
      Array.from({length:Math.max(0,3-S.heroes.length)},(_,i)=>{
        const slot=S.heroes.length+i+1;
        return '<div class="loadout-locked">'+illustratedIcon('shield')+'<b>'+slot+'번째 동료</b><small>'+slot+'승 후 합류</small></div>';
      }).join('');
  for(const portrait of $('loadoutHeroes').querySelectorAll('canvas[data-hero]')){
    const unit=S.heroes.find(hero=>hero.id===Number(portrait.dataset.hero));
    drawHero(portrait.getContext('2d'),24,49,unit);
  }
  for(const button of loadoutScreen.querySelectorAll('[data-loadout-tab]')){
    button.setAttribute('aria-pressed',String(button.dataset.loadoutTab===loadoutTab));
    button.disabled=button.dataset.loadoutTab==='gear'&&unlockStage()<4||button.dataset.loadoutTab==='skills'&&unlockStage()<5;
    button.onclick=()=>{$('careerStatus').textContent='';selectLoadoutTab(button.dataset.loadoutTab);updateLoadout();button.focus()};
  }
  const content=$('loadoutContent');
  content.innerHTML=({gear:gearMarkup,skills:skillMarkup,careers:careerMarkup,roster:rosterMarkup})[loadoutTab](hero);
  for(const button of loadoutScreen.querySelectorAll('[data-loadout-hero]')){
    button.onclick=()=>{selected=Number(button.dataset.loadoutHero);selItem=null;$('careerStatus').textContent='';render()};
  }
  for(const button of content.querySelectorAll('[data-loadout-slot]')){
    button.onclick=()=>{loadoutSlot=button.dataset.loadoutSlot;updateLoadout()};
  }
  for(const button of content.querySelectorAll('[data-use-item]')){
    button.onclick=()=>manageItem(Number(button.dataset.useItem));
  }
  for(const button of content.querySelectorAll('[data-use-career]')){
    button.onclick=()=>{
      const id=Number(button.dataset.useCareer);
      const card=S.careerCards.find(item=>item.id===id);
      if(!card)return;
      const before=careerEvolutionState(hero);
      const progress=nextCareer(hero,card);
      const message=assignCareer(id,hero.id);
      if(!message)return;
      $('careerStatus').textContent=message;
      render();
      loadoutScreen.querySelector('[data-loadout-tab=careers]').focus({preventScroll:true});
      if(progress.sameCareer&&hero.star>before.star)showCareerEvolution(hero,before,'합성 성공');
    };
  }
  if($('advanceCareer'))$('advanceCareer').onclick=()=>branchDialog(hero);
  if($('loadoutUnequip'))$('loadoutUnequip').onclick=()=>{
    const gear=hero.gear[loadoutSlot];
    if(busy()||!gear)return;
    inventoryAdd(gear);
    hero.gear[loadoutSlot]=null;
    note(labelHero(hero)+' · '+gear.name+' 해제');
    render();
    saveRun();
  };
}
