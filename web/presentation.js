const presentationArt = /* PRESENTATION_ART */ {};
const artwork = new Map();
for (const [name, source] of Object.entries(presentationArt)) {
  if (name.startsWith('unit-') || name.startsWith('scene-') || name.startsWith('fx-')) {
    const asset = new Image();
    asset.src = source;
    artwork.set(name, asset);
  }
  document.documentElement.style.setProperty('--art-' + name, 'url("' + source + '")');
}

const iconFallback = {
  swords:'⚔', shield:'🛡', skull:'☠', crown:'♛', coin:'●', rune:'◆', heart:'♥', fire:'♨',
  map:'▧', chest:'▣', question:'?', star:'★', leaf:'♧', bow:'➶', potion:'✚', cog:'⚙'
};
function illustratedIcon(icon, extra = '') {
  return '<span class="art-icon '+extra+'" data-icon="'+icon+'" aria-hidden="true">'+
    (presentationArt['icon-'+icon]?'':iconFallback[icon])+'</span>';
}
const slotIcons = {
  인간:'shield', 엘프:'leaf', 오크:'swords', 드워프:'cog', 언데드:'skull', 악마:'fire',
  정령:'rune', 전사:'shield', 궁수:'bow', 도적:'swords', 마법사:'rune', 사제:'potion',
  기술자:'cog', 화염술사:'fire', 금괴:'coin'
};
cell11 = function (symbol) {
  const icon = slotIcons[symbol] || (SKILLS[symbol] && actionIcon(symbol));
  return '<span class="rb11icon">'+(icon?illustratedIcon(icon):icon11(symbol))+'</span><small>'+symbol+'</small>';
};
function actionIcon(skill) {
  if (skill === 'GUARD') return 'shield';
  const root = base10(skill);
  const def = SKILLS[skill];
  if (def?.type === 'heal') return 'potion';
  if (isFire10(root) || isFire(root)) return 'fire';
  if (def?.type === 'shot') return 'bow';
  if (def?.type === 'magic' || def?.type === 'chain' || def?.type === 'aoe') return 'rune';
  return 'swords';
}
function gearIcon(slot) {
  return slot === '무기' ? 'swords' : slot === '방어구' ? 'shield' : 'rune';
}
const illustratedJobs = {
  전사:'knight', 궁수:'archer', 도적:'rogue', 마법사:'mage', 사제:'priest', 격투가:'monk',
  소환사:'summoner', 기술자:'engineer', 화염술사:'pyro'
};
const illustratedHidden = {
  힘법사:'might-mage', '마탄의 사수':'spellshot', '드래곤 라이더':'dragon-rider',
  '시간 암살자':'time-assassin', '사이보그 무투가':'cyborg', 핵마법사:'atom-mage',
  타락천사:'fallen-angel', 근육천사:'muscle-angel', '죽음의 기사':'death-knight',
  도박왕:'gambler', 역병의사:'plague-doctor', 혈귀:'blood-knight'
};
const illustratedRaces = {
  인간:'human', 엘프:'elf', 드워프:'dwarf', 오크:'orc', 언데드:'undead', 악마:'demon', 수인:'beast', 정령:'spirit'
};
function actorArt(hero) {
  return illustratedHidden[hero.hidden] || illustratedJobs[hero.job] || 'scout-'+(illustratedRaces[hero.race]||'human');
}
function heroPortrait(hero, className) {
  const key=actorArt(hero);
  return '<span class="art-portrait '+className+'" aria-hidden="true" data-art-key="'+key+'" style="--portrait:var(--art-unit-'+key+')"></span>';
}
spriteHTML = hero => heroPortrait(hero,'sprite');
function imageReady(asset) {
  return asset?.complete && asset.naturalWidth > 0;
}
const drawHeroBeforePortrait = drawHero;
drawHero = function (context,x,y,hero,scale,phase,flip) {
  const asset=hero&&artwork.get('unit-'+actorArt(hero));
  if(!imageReady(asset))return drawHeroBeforePortrait(context,x,y,hero,scale,phase,flip);
  const fit=Math.min(context.canvas.width*.92/asset.naturalWidth,context.canvas.height*.96/asset.naturalHeight);
  const width=asset.naturalWidth*fit, height=asset.naturalHeight*fit;
  context.save();
  context.translate(x,y);
  if(flip)context.scale(-1,1);
  context.drawImage(asset,-width/2,-height,width,height);
  context.restore();
};
function drawIllustratedUnit(c, x, y, unit, motion, phase, flip) {
  const key = unit.h ? actorArt(unit.h) : unit.bossKind || (unit.slime ? 'slime' : unit.range>84 ? 'cultist' : 'guard');
  const asset = artwork.get('unit-'+key);
  if (!imageReady(asset)) return false;
  const isBoss = Boolean(unit.bossKind);
  const size = {slimeKing:[171,99], cerberus:[111,121], maYong:[181,147]};
  const [maxWidth, maxHeight] = isBoss ? size[key] : unit.slime ? [54,45] : [71,73];
  const scale = Math.min(maxWidth / asset.naturalWidth, maxHeight / asset.naturalHeight);
  const w = asset.naturalWidth * scale;
  const h = asset.naturalHeight * scale;
  const bounce = motion === 'walk' ? Math.abs(Math.sin(phase * 19)) * 4 :
    motion === 'idle' ? Math.sin(phase * 4) * 1.1 : 0;
  const base = isBoss ? (key === 'slimeKing' ? 15 : 31) : 10;
  c.save();
  c.imageSmoothingEnabled = true;
  c.translate(x, y + base - bounce);
  if (isBoss ? !flip : flip) c.scale(-1,1);
  if (motion === 'hurt') c.filter = 'brightness(1.35)';
  if (motion === 'death') c.globalAlpha = 1 - clamp(phase,0,1);
  c.drawImage(asset,-w/2,-h,w,h);
  c.restore();
  return true;
}
function drawIllustratedEffect(c,effect,progress) {
  if (reducedEffects.matches) return;
  const healing = effect.kind === 'text' && /^\+\d+$/.test(effect.txt);
  const asset = artwork.get('fx-'+(healing?'heal':effect.kind));
  if (!imageReady(asset)) return;
  const base = effect.kind === 'fire' ? 112 : effect.kind === 'chain' ? 84 : 60;
  const size = base * (.75 + progress * .55);
  const height = size * asset.naturalHeight / asset.naturalWidth;
  const x = effect.kind === 'chain' ? effect.tx : effect.x;
  const y = effect.kind === 'chain' ? effect.ty : effect.y;
  c.save();
  c.imageSmoothingEnabled = false;
  c.globalAlpha = Math.max(0,1-progress) * .9;
  c.drawImage(asset,x-size/2,y-height*.7,size,height);
  c.restore();
}

const battleBackdrop = background;
const tallBattlefield = matchMedia('(max-width:760px)');
background = function (palette) {
  const floor = expeditionRound(S)?.floor || 1;
  const asset = artwork.get('scene-'+floor);
  if (!imageReady(asset)) return battleBackdrop(palette);
  const width = 600, height = 280;
  if (tallBattlefield.matches) {
    ctx.save();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,width,height);
    ctx.restore();
    return;
  }
  const crop = Math.min(asset.naturalHeight, asset.naturalWidth * height / width);
  const top = (asset.naturalHeight - crop) * .54;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(asset,0,top,asset.naturalWidth,crop,0,0,width,height);
  const shadow = ctx.createLinearGradient(0,0,0,height);
  shadow.addColorStop(0,'#15191fcc');
  shadow.addColorStop(.36,'#1d15152b');
  shadow.addColorStop(1,'#1015197a');
  ctx.fillStyle = shadow;
  ctx.fillRect(0,0,width,height);
  ctx.restore();
};

const expeditionBanner = document.createElement('section');
expeditionBanner.id = 'expeditionBanner';
expeditionBanner.className = 'illustrated-panel';
expeditionBanner.innerHTML = '<div class="title-lockup">'+illustratedIcon('rune')+
  '<h1>RUNEBOUND</h1><span>룬바운드</span></div>'+
  '<button id="artAccount" type="button">'+illustratedIcon('shield')+'<span>계정 · 로그인</span></button>';
center.querySelector('section').before(expeditionBanner);
$('artAccount').onclick = () => $('accountMenu').click();

const floorNames = ['햇살 드는 폐허','잊힌 수로','잿불의 심연'];
const floorChart = document.createElement('section');
floorChart.id = 'floorChart';
floorChart.className = 'illustrated-panel';
floorChart.setAttribute('aria-label','원정 지도');
floorChart.innerHTML = '<h2>원정 지도</h2><div id="floorRows"></div>';
center.append(floorChart);

function paintFloorChart(step) {
  if (!step) return;
  const floors = S.expedition.floors || S.expedition.chapters;
  $('floorRows').innerHTML = floors.map((areas,index) => {
    const floor = index+1;
    const current = step.floor === floor;
    const markers = areas.map((area,i) => {
      const active = current && i+1 === step.area && !area.completed;
      return '<span class="floor-marker'+(area.completed?' complete':'')+(active?' current':'')+
        (area.boss?' gate':'')+'" '+(active?'aria-current="step" ':'')+'aria-label="'+
        (area.boss?(bossProfiles[area.boss]?.name||'보스'):(i+1)+'구역')+'">'+
        (area.boss?illustratedIcon('crown'):i+1)+'</span>';
    }).join('');
    return '<article class="floor-row'+(current?' current':'')+'" data-floor="'+floor+'">'+
      '<div class="floor-caption"><b>'+floor+'층 · '+floorNames[index]+'</b><small>'+
      (current?step.area+'/'+areas.length+'구역':index<step.floor?'완료':areas.length+'구역')+
      '</small></div><div class="floor-track">'+markers+'</div></article>';
  }).join('');
}

const illustratedDock = document.createElement('nav');
illustratedDock.id = 'artDock';
illustratedDock.setAttribute('aria-label','게임 메뉴');
illustratedDock.innerHTML = [
  ['artMap','map','지도'],['artParty','shield','원정대'],['artBag','chest','장비'],
  ['artTalent','star','특성'],['artMenu','cog','메뉴']
].map(([id,icon,label])=>'<button type="button" id="'+id+'">'+illustratedIcon(icon)+'<span>'+label+'</span></button>').join('');
document.body.append(illustratedDock);
$('artMap').onclick = () => floorChart.scrollIntoView({block:'nearest'});
$('artParty').onclick = () => openLoadout();
$('artBag').onclick = () => openLoadout('gear');
$('artTalent').onclick = openTalentTree;
$('artMenu').onclick = () => $('mobileMenu').click();

const goldAmount = $('gold');
const goldReadout = goldAmount.parentNode;
goldReadout.replaceChildren(goldAmount);
goldReadout.classList.add('wallet');
goldReadout.setAttribute('aria-label','골드');
goldReadout.insertAdjacentHTML('afterbegin',illustratedIcon('coin'));

const bossHud = document.createElement('div');
bossHud.id = 'bossHud';
bossHud.hidden = true;
bossHud.innerHTML = '<div id="bossPortrait" aria-hidden="true"></div><div class="boss-hud-label">'+
  '<b id="bossHudName"></b><span id="bossHpText"></span><progress id="bossHpBar" aria-label="보스 체력"></progress></div>';
document.querySelector('.battlewrap').before(bossHud);

const partyHud = document.createElement('section');
partyHud.id = 'partyHud';
partyHud.hidden = true;
partyHud.setAttribute('aria-label','전투 중인 동료 체력');
$('manualActions').before(partyHud);
const partyHealth = new Map();
let displayedBattle;
function buildPartyHud() {
  displayedBattle = combat;
  partyHealth.clear();
  partyHud.replaceChildren();
  partyHud.hidden = !combat;
  if (!combat) return;
  for (const unit of combat.heroes) {
    const card = document.createElement('article');
    card.innerHTML = heroPortrait(unit.h,'combat-portrait')+'<div><b>'+labelHero(unit.h)+'</b><progress max="'+unit.max+'" value="'+unit.hp+
      '" aria-label="체력"></progress><small></small></div>';
    partyHud.append(card);
    partyHealth.set(unit,{card, health:card.querySelector('progress'), label:card.querySelector('small')});
  }
}
function updatePartyHud() {
  const active = combat?.waiting?.a || combat?.action?.actor;
  for (const [unit,{card,health,label}] of partyHealth) {
    const hp = Math.ceil(unit.hp);
    card.classList.toggle('acting', unit===active);
    if (health.value === hp && label.textContent) continue;
    health.value = hp;
    label.textContent = hp+' / '+unit.max+' HP';
  }
}

function updateBossHud() {
  const target = combat?.enemies.find(unit=>unit.bossKind);
  bossHud.hidden = !target;
  if (!target) return;
  if (bossHud.dataset.boss !== target.bossKind) {
    bossHud.dataset.boss = target.bossKind;
    $('bossHudName').textContent = target.bossName;
  }
  const hp = Math.ceil(target.hp);
  const bar = $('bossHpBar');
  if (bar.value !== hp || bar.max !== target.max) {
    bar.max = target.max;
    bar.value = hp;
    $('bossHpText').textContent = 'HP '+hp+' / '+target.max;
  }
}
const displayBeforeIllustration = drawBattle;
drawBattle = function () {
  displayBeforeIllustration();
  if (combat?.enemies.some(unit=>unit.bossKind)) updateBossHud();
  if (combat) updatePartyHud();
};

const actionsBeforeIllustration = showActions;
showActions = function (actor) {
  actionsBeforeIllustration(actor);
  for (const button of document.querySelectorAll('#manualActions button[data-act]')) {
    button.insertAdjacentHTML('afterbegin',illustratedIcon(actionIcon(button.dataset.act)));
  }
};

const combatMode = $('mode');
const toggleCombatMode = combatMode.onclick;
function reflectCombatMode() {
  combatMode.setAttribute('aria-pressed',String(autoMode));
}
combatMode.onclick = event => {
  toggleCombatMode.call(combatMode,event);
  reflectCombatMode();
};

const presentationBaseRender = render;
render = function () {
  presentationBaseRender();
  if (!S) return;
  const stage = expeditionRound(S);
  const playing = Boolean(combat);
  document.body.classList.toggle('fighting',playing);
  document.body.dataset.floor = stage?.floor || 1;
  document.body.dataset.modal = modalType || '';
  $('artAccount').querySelector('span:last-child').textContent = accountId ? '클라우드 저장' : '계정 · 로그인';
  $('artParty').disabled = busy();
  $('artBag').disabled = unlockStage()<4 || busy();
  $('artTalent').disabled = playing || spinning || Boolean(modalType);
  illustratedDock.inert = Boolean(modalType);
  $('artMap').setAttribute('aria-current','page');
  expeditionBanner.hidden = playing;
  floorChart.hidden = playing;
  if (!playing) paintFloorChart(stage);
  updateBossHud();
  if (combat !== displayedBattle) buildPartyHud();
  reflectCombatMode();
  const current = roomMap.querySelector('.room-option');
  if (current && stage) roomMap.setAttribute('aria-label',roundLabel()+' 경로 선택');
  for (const node of roomMap.querySelectorAll('.room-option')) {
    const kind = node.dataset.room;
    node.insertAdjacentHTML('afterbegin',illustratedIcon(roomKinds[kind][2]||
      ({normal:'swords',elite:'skull',event:'question',shop:'chest',boss:'crown'})[kind]));
  }
  for (const [id,icon] of [['openSlotMachine','rune'],['openRosterPanel','shield'],['ascensionMenu','skull']]) {
    const button = $(id);
    if (!button.querySelector('.art-icon')) button.insertAdjacentHTML('afterbegin',illustratedIcon(icon));
  }
};
