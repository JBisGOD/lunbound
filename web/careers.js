const careerLineRules = [
  ['윗줄','엘프'],['가운데 가로줄',null],['아랫줄','드워프'],
  ['왼쪽 세로줄','오크'],['가운데 세로줄','수인'],['오른쪽 세로줄','언데드'],
  ['왼쪽 위 ↘ 오른쪽 아래','정령'],['오른쪽 위 ↙ 왼쪽 아래','악마']
];
const careerRecipes = [
  ['전사','마법사','힘법사'],
  ['궁수','마법사','마탄의 사수'],
  ['전사','소환사','드래곤 라이더'],
  ['도적','사제','시간 암살자'],
  ['격투가','기술자','사이보그 무투가'],
  ['마법사','기술자','핵마법사'],
  ['사제','소환사','타락천사'],
  ['격투가','사제','근육천사'],
  ['전사','사제','죽음의 기사'],
  ['도적','기술자','도박왕'],
  ['기술자','소환사','역병의사'],
  ['전사','도적','혈귀']
];
function careerRecipe(a,b) {
  return careerRecipes.find(([left,right])=>(a===left&&b===right)||(a===right&&b===left));
}
function hiddenCareerCard(recipe,race) {
  const [job,other,hidden]=recipe;
  return {job,hidden,race,star:1,jobs:[job,other]};
}
function rollCareerGrid(random=Math.random) {
  if(random()>=.20){
    return rollExpeditionGrid(jobPool,random,{featuredWeight:.27});
  }
  const [first,second]=careerRecipes[Math.floor(random()*careerRecipes.length)];
  return rollExpeditionGrid(jobPool,random,{preferred:first,secondary:second,featuredWeight:.28});
}
function careerMatches(reels) {
  return checkLines(reels).map(match=>{
    if(!jobPool.includes(match.symbol))return match;
    const [,race]=careerLineRules[paylines.indexOf(match.line)];
    return {line:match.line,card:{job:match.symbol,race,star:1}};
  });
}
function careerPayouts(matches) {
  const available=matches.flatMap(match=>match.card?[match.card]:[]);
  const cards=[];
  while(available.length){
    const first=available.shift();
    const pair=available.findIndex(card=>careerRecipe(first.job,card.job));
    if(pair===-1){cards.push(first);continue}
    const [second]=available.splice(pair,1);
    cards.push(hiddenCareerCard(careerRecipe(first.job,second.job),first.race||second.race));
  }
  return cards;
}
function validCareerCard(card) {
  return card&&jobPool.includes(card.job)&&(!card.race||Object.hasOwn(RACES,card.race))&&
    (!card.hidden||HIDDEN.some(entry=>entry[2]===card.hidden))&&
    (!card.branch||JOBS[card.job].branches.includes(card.branch));
}
function addCareerCard(card) {
  const record={...card,id:uid++};
  S.careerCards.push(record);
  if(record.hidden)saveBook(record.hidden);
  return record;
}
function careerName(card) {
  return card.hidden||card.branch||card.job;
}
function careerRewardLabel(card) {
  return (card.race?card.race+' ':'')+careerName(card)+' 카드';
}
function careerSlotCost() {
  return S.summonCredits>0||talentActive('scout')&&!S.scoutUsed?0:ascentSlotCost(10-(augFlag('cheap')?3:0));
}
spinCost=careerSlotCost;

function partyLimit(wins=S.battleWins) {
  return S.openStart||wins>=3?3:wins>=2?2:1;
}
maxParty=()=>partyLimit();
function hasCareerSlot() {
  return S.openStart||S.battleWins>0;
}
function careerRecipeList() {
  return '<dl>'+careerRecipes.map(([left,right,result])=>
    '<div><dt>'+left+' + '+right+'</dt><dd>'+result+'</dd></div>').join('')+'</dl>';
}
function careerPlaybook() {
  return '<details class="career-playbook"><summary>배열 규칙 보기</summary>'+
    '<p>같은 직업 3개가 맞으면 카드 1장을 얻습니다. 가운데 가로줄은 현재 종족을 유지합니다.</p>'+
    '<p>한 번의 회전에서 전사 3개 줄과 마법사 3개 줄이 함께 맞으면 1성 힘법사 카드를 얻습니다. 다른 히든 직업도 조합에 맞는 두 줄이 필요합니다.</p>'+
    '<p>3×3에서 두 직업 줄은 같은 칸을 공유할 수 없으므로, 히든 조합은 가로 두 줄 또는 세로 두 줄에서 나옵니다. 대각선도 기본 카드 당첨에 포함됩니다.</p>'+
    '<p>원정대의 직업 카드 탭에서 동료를 선택하면 사용할 수 있는 합성 재료를 확인할 수 있습니다. 히든 직업은 조합에 쓰인 기본 직업 카드도 재료가 됩니다.</p>'+
    '<details><summary>히든 직업 조합 '+careerRecipes.length+'종</summary>'+careerRecipeList()+'</details>'+
    '<dl>'+careerLineRules.map(([line,race])=>'<div><dt>'+line+'</dt><dd>'+(race||'종족 유지')+'</dd></div>').join('')+'</dl></details>';
}
const openOriginalBook=$('book').onclick;
$('book').onclick=()=>{
  openOriginalBook();
  const recipes=$('hiddenCareerBook');
  if(recipes)recipes.innerHTML=careerRecipeList();
};
const careerClassesBase=classes;
classes=function(hero){
  return hero.cardJobs?.length?new Set(hero.cardJobs):careerClassesBase(hero);
};

function currentRecruitAugments(augments) {
  return augments.map(augment=>{
    const name=({twin:'쌍둥이 영혼',party:'굳건한 원정대'})[augment[3]];
    return name?AUGS.find(updated=>updated[0]===name)||augment:augment;
  });
}
function ensureCareerRun() {
  if(!S)return;
  if(!Number.isInteger(S.battleWins)){
    const floors=S.expedition?.floors||S.expedition?.chapters||[];
    const wins=floors.flat().filter(room=>room.completed&&['normal','elite','boss'].includes(room.chosen)).length;
    S.battleWins=Math.max(wins,...S.heroes.map(unit=>unit.battles||0));
    S.aug=currentRecruitAugments(S.aug);
    if(S.spinMode!=='skill'){
      S.spinMode='job';
      S.reels=S.reels.map(symbol=>jobPool.includes(symbol)||symbol===GOLD||symbol===POOP?symbol:rnd(jobPool));
      S.win=[];
      if(S.slotOutcome?.penalties)S.slotOutcome={lines:[],reports:[],penalties:S.slotOutcome.penalties};
      else S.slotOutcome=null;
      S.gacha='직업 카드를 뽑아 보세요.';
    }
  }
  S.careerCards??=[];
}
function syncExpeditionParty() {
  ensureCareerRun();
  if(combat)return 0;
  const limit=partyLimit();
  if(S.heroes.length>limit){
    const ordered=[...S.heroes].sort((a,b)=>Number(b.active)-Number(a.active)||
      Number(b.founder)-Number(a.founder)||Number(b.id===selected)-Number(a.id===selected)||b.star-a.star);
    S.heroes=ordered.slice(0,limit);
    for(const extra of ordered.slice(limit)){
      if(extra.job!=='미전직')addCareerCard({
        job:extra.job,hidden:extra.hidden,branch:extra.branch,race:extra.race,star:extra.star,jobs:extra.cardJobs
      });
      returnGear(extra);
    }
    if(!S.heroes.some(unit=>unit.id===selected))selected=S.heroes[0].id;
    if(pending?.kind==='branch'&&!S.heroes.some(unit=>unit.id===pending.id))pending=null;
    note('이전 원정의 초과 동료는 직업 카드로, 장비와 스킬은 보관함으로 옮겼습니다.');
  }
  let joined=0;
  while(S.heroes.length<limit){
    const member=hero('미전직','인간');
    member.active=true;
    S.heroes.push(member);
    joined++;
  }
  for(const member of S.heroes)member.active=true;
  return joined;
}
function nextCareer(hero,card) {
  const sameHidden=Boolean(hero.hidden&&hero.hidden===card.hidden);
  const hiddenComponent=Boolean(hero.hidden&&hero.star<3&&!card.hidden&&!card.branch&&classes(hero).has(card.job));
  const sameBase=hero.job===card.job&&!hero.hidden&&!card.hidden&&!card.branch;
  const promotes=sameHidden||hiddenComponent||sameBase;
  const sameCareer=promotes||hero.job===card.job&&hero.hidden===(card.hidden||null)&&hero.branch===(card.branch||null);
  const race=card.race||hero.race;
  const cardStar=card.hidden?1:card.branch?3:card.star||1;
  const star=promotes?Math.min(3,Math.max(hero.star+1,sameBase?cardStar:1)):cardStar;
  return {race,star,sameCareer};
}
function canAssignCareer(hero,card) {
  if(!validCareerCard(card))return false;
  const progress=nextCareer(hero,card);
  return !progress.sameCareer||hero.race!==progress.race||hero.star!==progress.star;
}
function refundClassSkills(hero) {
  const innate=hiddenDef(hero)?.[5]||BRANCH[hero.branch]?.[3]||JOBS[hero.job].skill;
  for(const skill of hero.skills){
    const root=base10(skill);
    const paid=level10(hero,skill)-Number(root===base10(innate));
    for(let rank=0;rank<paid;rank++)inventoryAdd(skillItem(root));
  }
}
function assignCareer(cardId,heroId) {
  if(busy())return '';
  const card=S.careerCards.find(item=>item.id===cardId);
  const target=S.heroes.find(unit=>unit.id===heroId);
  if(!target||!card||!canAssignCareer(target,card))return '';
  const changed=nextCareer(target,card);
  if(!changed.sameCareer){
    refundClassSkills(target);
    target.hidden=card.hidden||null;
    target.branch=card.branch||null;
    target.job=card.job;
    target.cardJobs=card.jobs;
    target.skills=[hiddenDef(target)?.[5]||BRANCH[target.branch]?.[3]||JOBS[target.job].skill];
    target.skillRanks={};
  }
  const upgraded=changed.sameCareer&&changed.star>target.star;
  target.star=changed.star;
  target.race=changed.race;
  target.nick=target.race+' '+name(target);
  const returned=[];
  for(const [slot,gear] of Object.entries(target.gear)){
    if(!gear||allowed(target,gear))continue;
    inventoryAdd(gear);
    target.gear[slot]=null;
    returned.push(gear.name);
  }
  S.careerCards=S.careerCards.filter(item=>item!==card);
  if(target.branch)saveBook(target.branch);
  const message=labelHero(target)+' '+target.star+'성 · '+(upgraded?'직업 합성 완료':'직업 부여 완료')+
    (returned.length?' · 장비 반환 '+returned.join(', '):'');
  note(message);
  saveRun();
  return message;
}
