const battlefieldCells=Array.from({length:18},(_,i)=>i);
const bossWarningLabels={
  slimeKing:'산성 파도',
  cerberus:'삼두 화염',
  maYong:'심연의 숨결'
};

function warningFor(battle) {
  const state=battle.tactics;
  const boss=battle.enemies.find(unit=>unit.bossKind&&unit.hp>0);
  const allies=battle.heroes.filter(unit=>unit.hp>0);
  if(!allies.length)return null;
  const focus=allies[state.pattern%allies.length];
  const {c,r}=xy9(focus.pos);
  const windup=Math.max(2,allies.length);
  const marked=(label,cells,damage,remaining=windup)=>({label,cells,damage,remaining});
  if(state.pactStorm){
    state.pactStorm=false;
    return marked('서약의 낙뢰',battlefieldCells.filter(cell=>{
      const tile=xy9(cell);
      return tile.c===c||tile.r===r;
    }),Math.max(18,Math.ceil(focus.max*.30)));
  }
  if(boss?.bossKind==='slimeKing'){
    return marked(bossWarningLabels.slimeKing,battlefieldCells.filter(cell=>xy9(cell).r===r),boss.dmg*1.25,windup+1);
  }
  if(boss?.bossKind==='cerberus'){
    const neighboringColumn=c===0?1:c-1;
    return marked(bossWarningLabels.cerberus,battlefieldCells.filter(cell=>{
      const column=xy9(cell).c;
      return column===c||column===neighboringColumn;
    }),boss.dmg*1.34);
  }
  if(boss?.bossKind==='maYong'){
    const parity=(c+r)%2;
    const enraged=boss.hp<=boss.max/2;
    return marked(enraged?'마용의 격노':bossWarningLabels.maYong,battlefieldCells.filter(cell=>{
      const tile=xy9(cell);
      return (tile.c+tile.r)%2===parity;
    }),boss.dmg*(enraged?1.55:1.32),enraged?Math.max(2,windup-1):windup);
  }
  if(state.floor===3){
    return marked('용암 균열',battlefieldCells.filter(cell=>xy9(cell).c===c),Math.ceil(focus.max*.30));
  }
  return null;
}

const startBeforeTactics=startBattle;
startBattle=function(){
  const previous=combat;
  startBeforeTactics();
  const battle=combat;
  const step=expeditionRound(S);
  if(!battle||battle===previous||!step)return;
  const pact=S.pact||null;
  S.pact=null;
  battle.tactics={
    floor:step.floor,pact,pactStorm:pact==='storm',pattern:0,gap:0,
    reserve:step.floor>=2&&battle.route===1?5:0,
    seals:step.room.boss===3?[.64,.29]:step.room.boss===2?[.54]:[],
    bootUsers:[],insulated:false,mirrorUsed:false,relayUsed:false,delayUsed:false,drumUsed:false
  };
  for(const unit of battle.heroes){
    const wounds=woundCount(unit.h);
    if(wounds)unit.hp=Math.max(1,Math.min(unit.hp,Math.ceil(unit.max*(1-.2*wounds))));
  }
  if(pact==='ward')for(const unit of battle.enemies)unit.guarding=true;
  battle.tactics.warning=warningFor(battle);
  updateTacticsHud();
  saveRun();
};

function callReinforcement(battle) {
  const occupied=new Set([...battle.heroes,...battle.enemies].filter(unit=>unit.hp>0).flatMap(unitCells));
  const pos=battlefieldCells.find(cell=>xy9(cell).c>=3&&!occupied.has(cell));
  if(pos===undefined)return false;
  const stats=enemyStats9(S.stage,0,2);
  const id=Math.max(...battle.enemies.map(unit=>unit.id))+1;
  battle.enemies.push({...stats,id,pos,max:stats.hp,...battleXY(pos),next:battle.clock+.75,flash:0});
  note('엘리트의 증원이 도착했습니다.');
  return true;
}

function resolveWarning(battle,warning) {
  const exposed=battle.heroes.filter(unit=>unit.hp>0&&warning.cells.includes(unit.pos));
  if(!exposed.length)return;
  if(hasRelic('insulator')&&!battle.tactics.insulated){
    battle.tactics.insulated=true;
    for(const unit of exposed)fx({kind:'text',x:unit.x,y:unit.y-40,txt:'호신부 방어',c:'#b4eeff',life:.65});
    return;
  }
  const hazard={hazard:true};
  for(const unit of exposed){
    fx({kind:'ring',x:unit.x,y:unit.y-5,rad:29,c:'#ff754d',life:.55});
    damage(hazard,unit,warning.damage);
  }
}

const damageBeforeSeals=damage;
damage=function(actor,target,amount,critical=false){
  const battle=combat;
  const state=battle?.tactics;
  if(!state||!target?.bossKind||!actor.h){
    const threatened=battle&&!actor.h&&target&&hasRelic('feather')&&!S.featherSpent&&protect9(actor,target);
    const alive=threatened?.h&&threatened.hp>0;
    damageBeforeSeals(actor,target,amount,critical);
    if(alive&&threatened.hp<=0){
      S.featherSpent=true;
      threatened.hp=1;
      delete threatened.deadAt;
      const occupied=new Set([...battle.heroes,...battle.enemies].filter(unit=>unit.hp>0).flatMap(unitCells));
      const safe=fieldRescueCell(threatened,occupied,state?.warning?.cells||[]);
      if(safe!==undefined){
        threatened.pos=safe;
        Object.assign(threatened,battleXY(safe));
      }
      fx({kind:'text',x:threatened.x,y:threatened.y-40,txt:'대피 깃털',c:'#fff0a1',life:.75});
    }
    return;
  }
  if(state.sealed)return;
  const threshold=state.seals?.[0];
  if(!threshold)return damageBeforeSeals(actor,target,amount,critical);
  const barrier=Math.ceil(target.max*threshold);
  const remaining=Math.max(0,target.hp-barrier);
  if(remaining)damageBeforeSeals(actor,target,Math.min(amount,remaining),critical);
  if(target.hp>barrier)return;
  state.seals.shift();
  state.sealed=true;
  state.sealResponse=false;
  state.warning=warningFor(battle);
  state.gap=0;
  note('보스 장막 · 위험 칸을 피하거나 이동·방어로 장막에 대응하세요.');
  updateTacticsHud();
};

function fieldRescueCell(unit,occupied,danger) {
  return battlefieldCells.filter(cell=>xy9(cell).c<3&&!occupied.has(cell)&&!danger.includes(cell))
    .sort((a,b)=>gridDist(unit,{pos:a})-gridDist(unit,{pos:b}))[0];
}
const commitBeforeWarnings=commitAction;
commitAction=function(actor,skill,target,move=null){
  const warning=combat?.tactics?.warning;
  if(autoMode&&actor?.h&&move===null&&warning?.remaining===1&&warning.cells.includes(actor.pos)){
    return commitBeforeWarnings(actor,'GUARD',null);
  }
  return commitBeforeWarnings(actor,skill,target,move);
};

function settleTactics(battle,action) {
  const state=battle.tactics;
  if(!state||!action.actor.h||battle.ending)return;
  const ally=action.actor;
  let changed=Boolean(state.warning||state.gap||state.reserve);
  if(state.sealed&&(action.guard||action.moveTo!=null))state.sealResponse=true;
  if(action.moveTo!=null&&state.warning&&hasRelic('disruptor')&&!state.delayUsed&&
    state.warning.cells.includes(action.from)&&!state.warning.cells.includes(ally.pos)){
    state.delayUsed=true;
    state.warning.remaining++;
    fx({kind:'text',x:ally.x,y:ally.y-45,txt:'예고 지연',c:'#b4eeff',life:.65});
  }
  if(action.moveTo!=null&&ally.hp>0&&hasRelic('boots')&&!state.bootUsers.includes(ally.id)){
    state.bootUsers.push(ally.id);
    ally.guarding=true;
    changed=true;
  }
  if(action.guard&&ally.hp>0&&hasRelic('mirror')&&!state.mirrorUsed){
    state.mirrorUsed=true;
    for(const skill of ally.skills)skill.ready=battle.clock;
    fx({kind:'text',x:ally.x,y:ally.y-45,txt:'스킬 준비',c:'#b4eeff',life:.65});
    changed=true;
  }
  if(action.guard&&ally.hp>0&&hasRelic('relay')&&!state.relayUsed){
    const recipient=battle.heroes.filter(unit=>unit!==ally&&unit.hp>0).sort((a,b)=>a.hp/a.max-b.hp/b.max)[0];
    if(recipient){
      state.relayUsed=true;
      recipient.guarding=true;
      fx({kind:'text',x:recipient.x,y:recipient.y-45,txt:'쌍생 방패',c:'#b4eeff',life:.65});
      changed=true;
    }
  }
  if(state.reserve&&--state.reserve===0){
    if(hasRelic('sapper'))note('가짜 봉화가 엘리트 증원을 교란했습니다.');
    else if(!callReinforcement(battle))state.reserve=1;
  }
  if(state.warning){
    if(--state.warning.remaining===0){
      const exposed=battle.heroes.some(unit=>unit.hp>0&&state.warning.cells.includes(unit.pos));
      if(state.sealed&&(state.sealResponse||!exposed)){
        state.sealed=false;
        note('보스의 장막이 깨졌습니다.');
        if(hasRelic('drum')&&!state.drumUsed){
          state.drumUsed=true;
          for(const unit of battle.heroes){
            if(unit.hp>0&&!state.warning.cells.includes(unit.pos))unit.guarding=true;
          }
        }
      }
      resolveWarning(battle,state.warning);
      state.pattern++;
      state.warning=state.sealed?warningFor(battle):null;
      state.gap=state.sealed?0:1;
    }
  }else if(state.gap&&--state.gap===0){
    state.warning=warningFor(battle);
  }
  if(!changed)return;
  if(!battle.heroes.some(unit=>unit.hp>0))battle.ending={win:false,age:0};
  updateTacticsHud();
  saveRun();
}

const updateBeforeTactics=update;
update=function(dt){
  const battle=combat;
  const action=battle?.action;
  updateBeforeTactics(dt);
  if(battle&&combat===battle&&action&&!battle.action)settleTactics(battle,action);
};

function recordBattleWounds(battle,elite) {
  if(S.stage>=3){
    for(const unit of battle.heroes){
      if(unit.hp>unit.max*.23)continue;
      const level=woundCount(unit.h);
      S.wounds[unit.id]=Math.min(2,level+1);
      if(level===0)note(labelHero(unit.h)+' · 부상');
    }
  }
  if(elite&&hasRelic('badge')){
    const wounded=woundedHeroes().sort((a,b)=>woundCount(b)-woundCount(a))[0];
    if(wounded)S.wounds[wounded.id]--;
  }
}

function drawTacticalMarks(c,battle) {
  const warning=battle?.tactics?.warning;
  if(!warning)return;
  c.save();
  c.fillStyle=warning.remaining===1?'#ff64337a':'#ff79453f';
  c.strokeStyle='#ffc279';
  c.lineWidth=2;
  c.setLineDash([6,4]);
  for(const cell of warning.cells){
    const point=battleXY(cell);
    c.fillRect(point.x-43,point.y-20,86,42);
    c.strokeRect(point.x-43,point.y-20,86,42);
  }
  c.restore();
}

const tacticsHud=document.createElement('aside');
tacticsHud.id='tacticsHud';
tacticsHud.hidden=true;
tacticsHud.setAttribute('role','status');
document.querySelector('.battlewrap').before(tacticsHud);
function updateTacticsHud() {
  const state=combat?.tactics;
  const warnings=[];
  if(state?.sealed)warnings.push('보스 장막 · 이동·방어 또는 위험 칸 회피로 해제');
  if(state?.warning)warnings.push(state.warning.label+' · 아군 '+state.warning.remaining+'행동 뒤 위험 칸 공격');
  if(state?.reserve)warnings.push('엘리트 증원 · 아군 '+state.reserve+'행동 뒤');
  const label=warnings.join('\n');
  tacticsHud.hidden=!label;
  if(tacticsHud.textContent!==label)tacticsHud.textContent=label;
}
