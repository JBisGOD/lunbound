const LAST_FLOOR = 120;
const regions = [
  ['초록빛 길목', 0, 0, null],
  ['이끼 낀 지하 통로', 2, 0, '#345b4670'],
  ['무너진 지하 감옥', 5, 1, '#24254440'],
  ['잿불 동굴', 9, 2, '#5c260d66'],
  ['칠흑의 심연', 13, 1, '#130b2b9c'],
  ['심연의 왕좌', 17, 2, '#270619a0']
];
function floorLabel(stage) {
  return stage === 1 ? '1층' : '−' + (stage - 1) + '층';
}
function regionFor(stage) {
  const step=S?.expedition?.floors&&expeditionRound(S,stage);
  if(step){
    if(step.floor===1)return regions[step.area<3?0:1];
    if(step.floor===2)return regions[2];
    return regions[step.area<4?3:step.area<7?4:5];
  }
  return [...regions].reverse().find(entry => stage >= entry[1]);
}
function isGatekeeper(stage) {
  return !S?.expedition && stage % 10 === 0;
}
function descentWon() {
  return S.clearedExpedition || S.completed === 100 || S.over && !S.descentVersion && S.completed === 15;
}
function hiddenCareerModifiers(hero,mods) {
  if(!mods||hero.star>=3)return mods;
  const growth=hero.star===2 ? .65 : .30;
  return Object.fromEntries(Object.entries(mods).map(([key,value])=>{
    if(['hp','dmg','speed','cd','heal'].includes(key))return [key,1+(value-1)*growth];
    if(key==='range')return [key,JOBS[hero.job].range+(value-JOBS[hero.job].range)*growth];
    if(['proj','pierce','chain'].includes(key))return [key,Math.floor(value*growth)];
    return [key,value*growth];
  }));
}
// Gameplay rules
const tutorials = {
  1: ['직업 슬롯', '전투에서 얻은 이용권으로 직업 카드를 뽑고 부여할 영웅을 고르세요.'],
  2: ['진형 배치', '전장에 내보낼 동료들의 자리를 원하는 대로 바꿀 수 있어요.'],
  3: ['장비', '원정대의 장비 탭에서 부위를 고르고 받은 장비를 장착하세요.'],
  4: ['스킬 강화', '원정대의 스킬 탭에서 같은 스킬 카드로 강화할 수 있어요.'],
  5: ['직업 성장', '같은 직업 카드를 한 번 더 부여하면 별이 올라갑니다. 3성부터 상위 직업을 선택할 수 있어요.'],
  6: ['시너지 살펴보기', '같은 종족이나 어울리는 직업을 함께 배치하면 파티가 강해져요.'],
  7: ['증강', '이번 원정 동안 유지되는 능력 하나를 선택하세요.']
};

const talentBranches = [
  {name:'탐험', nodes:[
    ['scout','정찰 계약',1,'이용권을 모두 쓰면 직업 슬롯을 한 번 더 무료로 돌릴 수 있습니다.'],
    ['cache','보급 지도',3,'엘리트 적을 처치하면 장비를 하나 더 받습니다.']
  ]},
  {name:'수호', nodes:[
    ['ward','방패 대형',1,'모든 전투에서 아군 전원이 방어 상태로 시작합니다.'],
    ['rescue','최후의 구조',4,'원정 중 한 번, 전투불능이 될 동료가 체력 1로 살아남습니다.']
  ]},
  {name:'기술', nodes:[
    ['echo','메아리',2,'전투의 첫 공격 스킬이 가까운 다른 적에게 충격파를 보냅니다.'],
    ['surge','전장의 박동',4,'전투의 첫 처치에 성공한 동료의 스킬 재사용 대기를 초기화합니다.']
  ]}
];

function talentActive(id) {
  return S.talents?.includes(id);
}
function migrateTalents(record) {
  if (!record || record.talentVersion === 1) return;
  const refunded = ['hp','dmg','gold'].reduce((total, key) => total + 3 * (Number(record[key]) || 0), 0);
  record.points = (record.points || 0) + refunded;
  record.talents = [];
  record.talentVersion = 1;
  record.bestDepth = 0;
  record.hp = record.dmg = record.gold = 0;
}

const restoreDescent = restoreData;
restoreData = function (data) {
  migrateTalents(data?.meta);
  return restoreDescent(data);
};
migrateTalents(meta);
store(METAKEY, meta);

const freshDescent = fresh;
fresh = function () {
  autoMode = false;
  freshDescent();
};
// The original starter is on the board immediately. The account menu remains available.
chooseFounder = function () {
  const first = S.heroes[0];
  if (!first) return;
  S.descentVersion = 1;
  S.talents = [...(meta.talents || [])];
  S.gacha = '직업 카드를 뽑아 보세요.';
  S.chapterAugChosen = true;
  first.founder = true;
  first.pos = 3;
  pending = null;
  closeModal();
};
const equipBeforeDescent = equip;
equip = function () {
  const gear = S.inv.find(entry => entry.id === selItem);
  if (unlockStage() < 4 || gear?.type === '스킬' && unlockStage() < 5) return;
  equipBeforeDescent();
};

const statsBeforeDescent = stat;
stat = function (hero, synergyMods) {
  const attributes = statsBeforeDescent(hero, synergyMods);
  const floor=expeditionRound(S)?.floor||1;
  const damageScale=floor===3?1.76:floor===2?1.94:S.battleWins===0?2.55:S.battleWins===1?2.30:2.10;
  attributes.dmg = Math.round(attributes.dmg * damageScale);
  return attributes;
};
enemyCount9 = function (stage,route) {
  if (stage <= 2) return 1;
  const count=stage<16?2:stage<41?3:stage<76?4:5;
  return route===1&&expeditionRound(S,stage)?.floor>=2 ? Math.min(5,count+1) : count;
};
enemyStats9 = function (stage, route, index) {
  const boss = isGatekeeper(stage) && index === 0;
  const elite = route === 1 && index === 0 && !boss;
  const curve = 1 + 0.045 * (stage - 1) + 0.00013 * (stage - 1) ** 2;
  const strength = ROUTES[route][2];
  const floor = expeditionRound(S,stage)?.floor || 1;
  const hpScale = stage===1 ? 1 : stage===2 ? 1.14 : (elite?1.43:1.30)+(floor-1)*.10;
  const damageScale = stage===1 ? 1 : stage===2 ? 1.07 : (elite?1.25:1.17)+(floor-1)*.07;
  const attackCd = stage<=2 ? 1.35 : (elite?1.20:1.28)-(floor-1)*.05;
  return {
    boss, elite, slime: stage <= 5 && !boss && !elite,
    hp: Math.round((boss ? 248 : elite ? 116 : stage === 1 ? 58 : 67) * curve * strength * hpScale),
    dmg: Math.round((boss ? 49 : elite ? 34 : stage === 1 ? 18 : 25) * curve * strength * damageScale),
    range: !boss && index > 0 && index % 3 === 2 ? 115 : 24,
    next: .45 + index * .18, attackCd: boss ? 1.48 : attackCd
  };
};

const battleBeforeDescent = startBattle;
startBattle = function () {
  if (!busy() && S.stage < 8) S.chapterAugChosen = true;
  battleBeforeDescent();
  if (combat && combat.turn === 0 && talentActive('ward')) {
    for (const unit of combat.heroes) unit.guarding = true;
    saveRun();
  }
};
$('fight').onclick = () => S.over && !modalType ? fresh() : startBattle();

const actionsBeforeDescent = showActions;
showActions = function (actor) {
  if (!firstBattleTutorial() || !S.descentVersion) return actionsBeforeDescent(actor);
  const target = targetList(actor)[0];
  const step = target ? null : moveChoice(actor);
  $('manualActions').hidden = false;
  $('manualActions').innerHTML = '<p>첫 전투 · 버튼을 눌러 몬스터를 공격하세요.</p>' +
    '<button class="primary" id="tutorialAttack">' + (target ? '공격' : '몬스터에게 접근') + '</button>';
  $('tutorialAttack').onclick = () => {
    if (target) commitAction(actor, null, target);
    else if (step !== null) commitAction(actor, null, null, step);
  };
  $('turnBanner').textContent = '동료의 차례';
  saveRun();
};

const oldScene = background;
background = function () {
  const [, threshold, palette, tint] = regionFor(S.stage);
  if (threshold === 0) {
    surfaceBackground(0);
    return;
  }
  oldScene(palette);
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, 600, 280);
  const darkness = ctx.createRadialGradient(300, 155, 60, 300, 155, 350);
  darkness.addColorStop(0, '#0000');
  darkness.addColorStop(1, threshold >= 71 ? '#080412e8' : '#0a09107a');
  ctx.fillStyle = darkness;
  ctx.fillRect(0, 0, 600, 280);
};

const reducedEffects = matchMedia('(prefers-reduced-motion: reduce)');
const baseImpactFx = fx;
fx = function (effect) {
  if (!combat) return;
  const value = effect.kind === 'text' && /^(\d+)(!)?$/.exec(effect.txt);
  if (value) {
    const last = combat.fx.find(p => p.damage && p.x === effect.x && p.y === effect.y && p.age < .11);
    const critical = !!value[2] || !!last?.critical;
    const amount = Number(value[1]) + (last?.amount || 0);
    const display = {damage:true, amount, critical, txt:'−'+amount+(critical?'!':''), big:critical, life:.8};
    if (last) Object.assign(last, display);
    else baseImpactFx({...effect,...display});
  } else {
    const bigger = effect.kind === 'fire' || effect.kind === 'ring';
    baseImpactFx(bigger ? {...effect,rad:effect.rad * 1.4} : effect);
  }
};
function burst(target, color, strength) {
  if (reducedEffects.matches || !combat) return;
  const impacts = combat.impacts ??= [];
  if (impacts.length >= 20) impacts.shift();
  impacts.push({x:target.x,y:target.y-28,at:combat.t,color,strength});
}
const damageBeforeDescent = damage;
damage = function (actor, target, amount, critical = false) {
  if (!target || target.hp <= 0) return;
  const hit = protect9(actor, target);
  const before = hit.hp;
  damageBeforeDescent(actor, target, amount, critical);
  if (hit.hp >= before) return;
  if (hit.hp === 0 && hit.h && talentActive('rescue') && !S.rescueUsed) {
    hit.hp = 1;
    delete hit.deadAt;
    S.rescueUsed = true;
    fx({kind:'text',x:hit.x,y:hit.y-62,txt:'구조!',c:'#f7d883',big:true,life:1});
  }
  if (hit.hp === 0 && actor.h && talentActive('surge') && !combat.surgeUsed) {
    combat.surgeUsed = true;
    for (const spell of actor.skills) spell.ready = combat.clock;
  }
  burst(hit, hit.h ? '#ff9c81' : '#ffe19f', critical ? 1.2 : .85);
  combat.hold = Math.max(combat.hold, critical ? .065 : .045);
};
const castBeforeDescent = cast;
cast = function (actor, target, skill, repeat = false) {
  castBeforeDescent(actor, target, skill, repeat);
  const spell = SKILLS[skill];
  if (!target || !spell) return;
  burst(target, isFire(skill) || isFire10(skill) ? '#ff7043' : spell.c, 2);
  if (actor.h && spell.type !== 'heal' && talentActive('echo') && !combat.echoUsed) {
    const neighbor = opponents(actor).find(other => other !== target && gridDist(target, other) <= 2);
    if (neighbor) {
      combat.echoUsed = true;
      burst(neighbor, '#a8bcff', 1.65);
      damage(actor, neighbor, actor.st.dmg * .6);
    }
  }
};
const drawBeforeDescent = drawBattle;
drawBattle = function () {
  drawBeforeDescent();
  if (!combat?.impacts?.length) return;
  combat.impacts = combat.impacts.filter(p => combat.t - p.at < .55);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const p of combat.impacts) {
    const k = (combat.t - p.at) / .55;
    const radius = (14 + 42 * k) * p.strength;
    ctx.globalAlpha = (1 - k) * .82;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3.5 * (1 - k) + .8;
    ctx.beginPath();
    ctx.ellipse(p.x,p.y + 7,radius,radius*.48,-.30,0,Math.PI*2);
    ctx.stroke();
    for (let i=0; i < (p.strength >= 2 ? 24 : 11); i++) {
      const angle = i * 2.39996;
      const reach = radius * (.30 + (i % 6) * .17);
      const x = p.x + Math.cos(angle) * reach;
      const y = p.y + Math.sin(angle) * reach * .67;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(x + Math.cos(angle)*(5+p.strength*7)*(1-k),y + Math.sin(angle)*8*(1-k));
      ctx.stroke();
    }
  }
  ctx.restore();
};

function openTalentTree() {
  if (combat || spinning || modalType && modalType !== 'end' && modalType !== 'meta') return;
  modal('영구 특성 트리 · '+meta.points+' P',
    '<p class="muted">원정에서 얻은 포인트를 사용하세요. 배운 특성은 다음 새 원정부터 적용됩니다.</p>' +
    '<div class="talent-tree">'+talentBranches.map((branch,index)=>{
      const nodes = branch.nodes.map(([id,label,cost,description],level)=>{
        const owned = meta.talents.includes(id);
        const parent = branch.nodes[level-1];
        const locked = parent && !meta.talents.includes(parent[0]);
        const summary = owned ? '습득 완료' : locked ? parent[1]+' 필요' : cost+' P';
        return '<button class="talent-node" data-talent="'+id+'" '+(owned||locked||meta.points<cost?'disabled':'')+
          '>'+illustratedIcon(['map','shield','rune'][index])+'<b>'+label+'</b><span>'+description+'</span><small>'+summary+'</small></button>';
      });
      return '<section><h3>'+branch.name+'</h3>'+nodes.join('')+'</section>';
    }).join('')+'</div><button id="closeTalent">닫기</button>','meta');
  $('closeTalent').onclick = closeModal;
  $('modal').querySelectorAll('[data-talent]').forEach(button => button.onclick = () => {
    const branch = talentBranches.find(b=>b.nodes.some(n=>n[0]===button.dataset.talent));
    const index = branch.nodes.findIndex(n=>n[0]===button.dataset.talent);
    const [id,,cost] = branch.nodes[index];
    if (meta.points < cost || meta.talents.includes(id) ||
        index && !meta.talents.includes(branch.nodes[index-1][0])) return;
    meta.points -= cost;
    meta.talents.push(id);
    store(METAKEY,meta);
    openTalentTree();
  });
}
$('metaMenu').onclick = openTalentTree;
$('metaMenu').textContent = '특성 트리';

const chooseAugmentBeforeDescent = augment;
augment = function (restored) {
  if (!restored && !AUGS.some(candidate => !S.aug.some(old => old[0] === candidate[0]))) {
    S.chapterAugChosen = true;
    render();
    return;
  }
  chooseAugmentBeforeDescent(restored);
  $('modal').querySelector('h1').textContent = roundLabel()+' · 증강 선택';
};

function rewardTitle(stage) {
  return floorLabel(stage) + ' 돌파';
}
rewardModal = function (stage,gold,drops,boss) {
  pending={kind:'reward',n:stage,gold,drops,boss};
  const unlock=tutorials[stage];
  const loot=drops.length ? '<ul class="descent-loot">'+drops.map(drop=>'<li><b>'+drop.name+'</b> · '+drop.desc+'</li>').join('')+'</ul>' : '';
  modal(rewardTitle(stage),'<div class="rewardgold">+'+gold+' G</div>'+
    (unlock?'<div class="unlock"><b>'+unlock[0]+' 해금</b><p>'+unlock[1]+'</p></div>':'')+
    loot+'<button class="primary" id="rewardNext">'+(stage===2?'직업 슬롯 열기':'계속')+'</button>','reward');
  $('rewardNext').onclick=()=>{
    const upgrade = stage === 7 || boss && stage % 20 === 0;
    if (upgrade) S.chapterAugChosen=false;
    if(stage===2)$('slotMode').value='job';
    closeModal();
    if(upgrade)augment();
    else if([12,37,67].includes(stage))specialEvent(stage);
  };
};

finish = function (win) {
  if (!combat) return;
  const battle = combat;
  combat = null;
  paused = false;
  for (const id of ['timer','turnBanner','turnOrder']) $(id).textContent='';
  $('manualActions').hidden = true;
  const stage = S.stage;
  const boss = isGatekeeper(stage);
  if (win) {
    const gold=stage===1?15:Math.min(36,9+Math.floor(stage*.55))+
      (battle.route===1?4:0)+(boss?12:0)+(augFlag('gold')?4:0);
    S.gold+=gold;
    S.completed=stage;
    for (const unit of battle.heroes) unit.h.battles++;
    const drops=[];
    if (stage===3 || stage>=4 && (boss || battle.route===1 || Math.random()<.35)) drops.push(item(stage));
    if (boss && talentActive('cache')) drops.push(item(stage));
    if (stage===4 || stage>=5 && (boss || battle.route===2 || augFlag('card') || Math.random()<.42)) {
      const lead=chosen() || party()[0];
      const trainingCard=lead && base10(lead.skills[0]);
      drops.push(stage===4 && EV10[trainingCard] ? skillItem(trainingCard) : skillItem());
    }
    for (const drop of drops) inventoryAdd(drop);
    note(rewardTitle(stage)+' · +'+gold+' G');
    if (stage<LAST_FLOOR) {
      S.stage++;
      S.route=0;
      rewardModal(stage,gold,drops,boss);
      return;
    }
  }
  S.over=true;
  let earned=0;
  if (!S.metaPaid) {
    earned=1+Math.floor(S.completed/5)+(win?10:0);
    meta.points+=earned;
    meta.runs++;
    meta.bestDepth=Math.max(meta.bestDepth||0,Math.max(0,S.completed-1));
    S.metaPaid=true;
    store(METAKEY,meta);
  }
  modal(win?'−99층 돌파':'원정 종료','<p>돌파한 층 '+S.completed+' / '+LAST_FLOOR+'</p>'+
    '<div class="rewardgold">특성 포인트 +'+earned+' P</div>'+
    '<div class="row"><button class="primary" id="retry">새 원정</button><button id="viewTalents">특성 트리</button><button id="review">닫기</button></div>','end');
  $('retry').onclick=fresh;
  $('viewTalents').onclick=openTalentTree;
  $('review').onclick=closeModal;
  saveRun();
};

const descentStyles = document.createElement('style');
descentStyles.textContent=/* DESCENT_CSS */ '';
document.head.append(descentStyles);
const earlyAccount = document.createElement('button');
earlyAccount.id='earlyAccount';
earlyAccount.textContent='계정 · 로그인';
earlyAccount.onclick=()=>$('accountMenu').click();
center.querySelector('.controls').append(earlyAccount);

const renderBeforeDescent = render;
render = function () {
  renderBeforeDescent();
  if (!S) return;
  const stage=S.stage;
  const tier=unlockStage();
  const intro=firstBattleTutorial() && S.descentVersion && !S.over;
  const region=regionFor(stage);
  document.body.dataset.descent=intro?'intro':'descent';
  $('stage').textContent=floorLabel(stage);
  $('chapter').textContent=regions.indexOf(region)+1;
  $('chaptername').textContent=region[0];
  $('battlelabel').textContent=floorLabel(stage)+' · '+region[0];
  $('guideStep').textContent=floorLabel(stage);
  $('guideText').textContent=intro?'동료 한 명으로 첫 전투를 시작하세요.':combat?
    '전투 중 · 아군 차례에 행동을 선택하세요.':S.over?'특성 포인트를 사용하거나 새 원정을 시작하세요.':
    tutorials[stage-1]?.[1]||'다음 층을 준비하세요.';
  $('path').innerHTML=Array.from({length:5},(_,i)=>{
    const step=Math.floor((stage-1)/5)*5+i+1;
    return '<div class="node '+(step<=S.completed?'done':step===stage?'now':'')+'">'+
      (isGatekeeper(step)?'◆ ':'')+floorLabel(step)+'</div>';
  }).join('');
  const combatLabel=isGatekeeper(stage)?'수문장':'전투';
  $('battleStatus').textContent=S.over?(descentWon()?'원정 완료':'원정 종료'):
    combat?'전투 중':combatLabel+' 준비';
  $('fight').textContent=S.over?'새 원정 시작':intro?'첫 전투 시작':combat?'전투 중':
    !S.chapterAugChosen?'증강 선택':isGatekeeper(stage)?'수문장 도전':'다음 층 전투';
  $('fight').disabled=!!combat||!!modalType||spinning||!S.over&&!party().length;
  $('slotPanel').hidden=intro;
  $('slotMode').hidden=tier<3;
  $('slotMode').options[1].disabled=tier<3;
  if(tier<3)$('slotMode').value='race';
  $('skilldraw').hidden=tier<5;
  $('formToggle10').hidden=S.heroes.length<2;
  $('routeToggle10').hidden=tier<7;
  $('routeToggle10').disabled=isGatekeeper(stage)||!!combat||S.over;
  $('route').hidden=tier<7;
  $('routeTitle').hidden=tier<7;
  $('synergyPanel').hidden=tier<6;
  $('augPanel').hidden=tier<8||!S.aug.length;
  $('speed').hidden=intro;
  $('pause').hidden=intro;
  $('mode').hidden=intro;
  earlyAccount.hidden=!intro||!!combat;
  earlyAccount.textContent=accountId?'계정 · 클라우드 저장':'계정 · 로그인';
  $('manageParty').hidden=tier<4;
  $('openHero10').hidden=tier<4;
  $('openBag10').hidden=tier<4;
  for (const panel of dossier10.querySelectorAll('.d10gear,.d10inv')) panel.hidden=tier<4;
  for (const panel of dossier10.querySelectorAll('.d10skills')) panel.hidden=tier<5;
  $('inventoryPanel').hidden=tier<4||$('inventoryPanel').hidden;
  dock9.querySelector('[data-v9=bag]').hidden=tier<4;
  dock9.querySelector('[data-v9=hero]').hidden=tier<4;
  dock9.querySelector('[data-v9=party]').hidden=tier<6;
  dock9.querySelector('[data-v9=log]').hidden=tier<7;
  if(tier<4){
    document.querySelectorAll('#party .hero,#bench .hero').forEach(hero=>{hero.onclick=null});
  }
  if(tier<6)$('formation').classList.remove('show10');
  $('slotPanel').querySelector('h2 small').textContent=tier<3?'동료 소환':tier<5?'동료 · 직업':'동료 · 직업 · 스킬';
  if(tier>=4 && tier<5)$('filters').querySelector('[data-filter="스킬"]')?.setAttribute('hidden','');
};

$('help').onclick = () => {
  if (busy()) return;
  modal('원정 안내','<p>1층에서 동료 한 명으로 출발해 −99층까지 내려갑니다.</p>'+
    '<p>처음 일곱 번의 승리로 소환, 직업, 장비, 스킬, 진형, 경로, 증강 순서로 기능이 열립니다.</p>'+
    '<p>원정을 끝내면 특성 포인트를 얻습니다. 새 원정에서는 배운 특성이 적용됩니다.</p>'+
    '<button id="closeDescentHelp">닫기</button>','info');
  $('closeDescentHelp').onclick=closeModal;
};
