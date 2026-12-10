const bossProfiles = {
  1:{kind:'slimeKing',name:'왕슬라임',cells:[3,4,9,10],hp:510,dmg:40,range:108,attackCd:1.32},
  2:{kind:'cerberus',name:'케르베로스',cells:[3,9,15],hp:865,dmg:69,range:108,attackCd:1.21},
  3:{kind:'maYong',name:'마용',cells:[3,4,9,10,15,16],hp:1300,dmg:101,range:162,attackCd:1.10}
};
const ascentRules = [
  ['단단한 적','일반 적의 최대 체력 +8%'],
  ['날카로운 발톱','일반 적의 피해 +8%'],
  ['비싼 소환','골드로 돌리는 슬롯 가격 +1 G'],
  ['강인한 보스','보스 최대 체력 +10%'],
  ['거친 엘리트','엘리트 피해 +12%'],
  ['줄어든 전리금','전투 기본 골드 −1 G'],
  ['상인의 할증','상점 가격 +2 G'],
  ['거친 진입','아군이 전투 시작 시 최대 체력의 95% 이하'],
  ['보스의 분노','보스 피해 +8%'],
  ['느린 재사용','아군 스킬 재사용 대기 +10%'],
  ['질긴 엘리트','엘리트 최대 체력 +12%'],
  ['비싼 기계','골드로 돌리는 슬롯 가격 추가 +1 G'],
  ['보스의 방어막','보스가 방어 상태로 전투 시작'],
  ['빠른 적','일반 적 행동 간격 −8%'],
  ['희소한 전리품','일반·엘리트 전투 드롭 확률 ×0.85'],
  ['엘리트의 방패','엘리트가 방어 상태로 전투 시작'],
  ['보스의 속공','보스 행동 간격 −10%'],
  ['가혹한 물가','상점 가격 추가 +2 G'],
  ['소모된 원정대','아군의 전투 시작 체력 상한이 90%로 변경'],
  ['마지막 시험','보스 최대 체력 추가 +15%']
];
function unlockedAscension(){
  return clamp(Number(meta.ascensionUnlocked)||0,0,20);
}
function selectedAscension(){
  return clamp(Number(meta.ascensionSelected)||0,0,unlockedAscension());
}
function selectAscension(level){
  meta.ascensionSelected=clamp(level,0,unlockedAscension());
  store(METAKEY,meta);
  saveRun();
}
function ascensionActive(level){
  return (S?.ascension||0)>=level;
}
function ascentSlotCost(cost){
  if(cost===0)return 0;
  return cost+(ascensionActive(3)?1:0)+(ascensionActive(12)?1:0);
}
const ascentButton=document.createElement('button');
ascentButton.type='button';
ascentButton.id='ascensionMenu';
ascentButton.onclick=openAscensionMenu;
expeditionActions.append(ascentButton);
function updateAscensionButton(){
  const level=S.ascension||0;
  ascentButton.textContent=level?'승천 '+level:unlockedAscension()?'승천 선택':'승천';
  ascentButton.disabled=!!combat||spinning||!!modalType;
}

function openAscensionMenu(){
  if(combat||spinning||modalType)return;
  const unlocked=unlockedAscension();
  const step=expeditionRound(S);
  const beforeFirstRoom=step?.floor===1&&step.area===1&&!step.room.chosen&&!S.draws&&!S.aug.length;
  const options=Array.from({length:unlocked+1},(_,level)=>
    '<option value="'+level+'" '+(level===selectedAscension()?'selected':'')+'>'+
    (level?'승천 '+level:'일반 원정')+'</option>').join('');
  modal('승천','<p>세 층의 보스를 모두 처치하면 승천 1이 열립니다. 승천을 클리어할 때마다 다음 단계가 열립니다.</p>'+
    '<p>해금한 최고 단계 '+unlocked+' / 20 · 클리어한 최고 단계 '+(meta.ascensionCleared||0)+'</p>'+
    '<label>다음 원정 <select id="ascentLevel">'+options+'</select></label>'+
    '<div id="ascentDetails"></div><div class="row">'+
    (S.over||beforeFirstRoom?'<button id="startChosenAscent" class="primary">이 단계로 새 원정</button>':'')+
    '<button id="closeAscent">닫기</button></div>','info');
  function describe(){
    const level=Number($('ascentLevel').value);
    if($('startChosenAscent'))$('startChosenAscent').disabled=!S.over&&level===(S.ascension||0);
    $('ascentDetails').innerHTML=level?
      '<p>완주 특성 포인트 추가 +'+(2+level)+' P</p><ol class="ascent-rules">'+
      ascentRules.slice(0,level).map(([name,detail])=>'<li><b>'+name+'</b> · '+detail+'</li>').join('')+'</ol>':
      '<p>일반 원정으로 시작합니다.</p>';
  }
  $('ascentLevel').onchange=()=>{selectAscension(Number($('ascentLevel').value));describe()};
  if($('startChosenAscent'))$('startChosenAscent').onclick=fresh;
  $('closeAscent').onclick=closeModal;
  describe();
}

function stageBoss(stage){
  return bossProfiles[expeditionRound(S,stage)?.room.boss];
}
function unitCells(unit){
  return unit.tiles||[unit.pos];
}
function actorBoardPoint(unit){
  if(!unit.tiles)return battleXY(unit.pos);
  const locations=unit.tiles.map(battleXY);
  return {
    x:locations.reduce((sum,point)=>sum+point.x,0)/locations.length,
    y:locations.reduce((sum,point)=>sum+point.y,0)/locations.length
  };
}
function spawnExpeditionEnemy(stage,route,index){
  const stats=enemyStats9(stage,route,index);
  const unit={...stats,id:10000+index,max:stats.hp,pos:stats.tiles?.[0]??home9(enemySlots[index],true),flash:0};
  return Object.assign(unit,actorBoardPoint(unit));
}
const countBeforeBoss=enemyCount9;
enemyCount9=function(stage,route){
  return stageBoss(stage)?1:countBeforeBoss(stage,route);
};
const enemyBeforeAscent=enemyStats9;
enemyStats9=function(stage,route,index){
  const profile=index===0&&stageBoss(stage);
  if(profile){
    return {
      boss:true,bossKind:profile.kind,bossName:profile.name,tiles:profile.cells.slice(),
      hp:Math.round(profile.hp*(ascensionActive(4)?1.1:1)*(ascensionActive(20)?1.15:1)),
      dmg:Math.round(profile.dmg*(ascensionActive(9)?1.08:1)),
      range:profile.range,next:.52,attackCd:profile.attackCd*(ascensionActive(17) ? .9 : 1),
      guarding:ascensionActive(13)
    };
  }
  const stats=enemyBeforeAscent(stage,route,index);
  if(stats.elite){
    if(ascensionActive(5))stats.dmg=Math.round(stats.dmg*1.12);
    if(ascensionActive(11))stats.hp=Math.round(stats.hp*1.12);
    if(ascensionActive(16))stats.guarding=true;
  }else{
    if(ascensionActive(1))stats.hp=Math.round(stats.hp*1.08);
    if(ascensionActive(2))stats.dmg=Math.round(stats.dmg*1.08);
    if(ascensionActive(14))stats.attackCd*=.92;
  }
  return stats;
};
const battleBeforeAscent=startBattle;
startBattle=function(){
  const previous=combat;
  battleBeforeAscent();
  if(!combat||combat===previous)return;
  if(ascensionActive(8)){
    const limit=ascensionActive(19) ? .90 : .95;
    for(const unit of combat.heroes)unit.hp=Math.max(1,Math.min(unit.hp,Math.floor(unit.max*limit)));
  }
  saveRun();
};
const allyStatsBeforeAscent=stat;
stat=function(hero,mods){
  const stats=allyStatsBeforeAscent(hero,mods);
  if(ascensionActive(10))stats.cd*=1.1;
  return stats;
};

const distanceBeforeBoss=gridDist;
gridDist=function(from,to){
  if(!from.tiles&&!to.tiles)return distanceBeforeBoss(from,to);
  return Math.min(...unitCells(from).flatMap(a=>unitCells(to).map(b=>distanceBeforeBoss({pos:a},{pos:b}))));
};

const protectionBeforeBoss=protect9;
protect9=function(attacker,target){
  if(attacker.hazard)return target;
  const opponentsInFight=opponents(attacker);
  if(!attacker.tiles&&!target.tiles&&!opponentsInFight.some(enemy=>enemy.tiles)){
    return protectionBeforeBoss(attacker,target);
  }
  let firstBlocker=null;
  for(const origin of unitCells(attacker)){
    const a=xy9(origin);
    for(const destination of unitCells(target)){
      const t=xy9(destination);
      const dir=Math.sign(t.c-a.c);
      const blocker=opponentsInFight.find(enemy=>enemy!==target&&unitCells(enemy).some(cell=>{
        const p=xy9(cell);
        return t.r===p.r&&(p.c-a.c)*dir>0&&(t.c-p.c)*dir>0;
      }));
      if(!blocker)return target;
      firstBlocker??=blocker;
    }
  }
  return firstBlocker||target;
};

const reachBeforeBoss=reach9;
reach9=function(from,to){
  if(!from.tiles&&!to.tiles)return reachBeforeBoss(from,to);
  if(protect9(from,to)!==to)return false;
  const range=rangeOf(from);
  if(gridDist(from,to)<=range+1e-9)return true;
  return range===1&&unitCells(from).some(a=>unitCells(to).some(b=>Math.abs(xy9(a).c-xy9(b).c)===1));
};
const movesBeforeBoss=openMoves;
openMoves=function(unit){
  return unit.tiles?[]:movesBeforeBoss(unit);
};
const pathBeforeBoss=moveChoice;
moveChoice=function(unit){
  return unit.tiles?null:pathBeforeBoss(unit);
};

function drawBossFootprints(c,battle){
  if(!battle)return;
  for(const boss of battle.enemies){
    if(!boss.tiles||boss.hp<=0)continue;
    c.save();
    c.fillStyle='#b66b6142';
    c.strokeStyle='#efaa81b0';
    c.lineWidth=2;
    for(const cell of boss.tiles){
      const p=battleXY(cell);
      c.beginPath();
      c.roundRect(p.x-44,p.y-20,88,42,6);
      c.fill();
      c.stroke();
    }
    c.restore();
  }
}
function pixelArt(c, rows, palette, x, y, scale){
  rows.forEach((row,dy)=>{
    [...row].forEach((color,dx)=>{
      if(palette[color])rect(c,x+dx*scale,y+dy*scale,scale,scale,palette[color]);
    });
  });
}
const slimePixels=[
  '........y..y..y........',
  '........yytytyy........',
  '.........yyyyy.........',
  '......gggGGGGGggg......',
  '....ggGGGGGGGGGGGgg....',
  '...gGGGGGGGGGGGGGGGg...',
  '..gGGGgGGGGGGGgGGGGGg..',
  '.gGGGGkGGGGGGGkGGGGGGg.',
  '.gGGGGGGkkkGGGGGGGGGGg.',
  'gGGGGGGGGGGGGGGGGGGGGGg',
  'gGGGGggGGGGGGGggGGGGGGg',
  '.ggggggggggggggggggggg.'
];
const houndPixels=[
  '..r....r..',
  '..rrrrrr..',
  '.rrrrrrrr.',
  '.rYrrYrrr.',
  '.rrKKrrrr.',
  '..rrrrrr..',
  '...krrk...'
];
const dragonPixels=[
  '..V...................V..',
  '.VVV.................VVV.',
  'VVVVVV.............VVVVVV',
  'VVVVVVV...m...m...VVVVVVV',
  '.VVVVVVV..mmmmm..VVVVVVV.',
  '..VVVVVVmmmMMMmmmVVVVVV..',
  '....VVVmmmMmMmMmmmVVV....',
  '.....VmmMYMMMYMmmV.....',
  '......mmMMMMMMMmm......',
  '.......mmmkkkmmm.......',
  '.......mmMMMMMmm.......',
  '......mmMMMMMMMmm......',
  '.....mmmMMmmmMMmmm.....',
  '....mmmmm.....mmmmm....'
];
function drawExpeditionBoss(c,x,y,boss,motion,phase){
  c.save();
  const hurt=motion==='hurt', attack=motion.includes('attack')||motion==='skill1';
  const progress=clamp(phase,0,1);
  const bob=attack?Math.sin(progress*Math.PI)*3:0;
  if(motion==='death')c.globalAlpha=Math.max(.1,1-progress);
  c.translate(x-bob,y+(hurt?2:0));
  if(boss.bossKind==='slimeKing'){
    pixelArt(c,slimePixels,{g:'#416342',G:hurt?'#d2e492':'#93c25f',y:'#edb861',t:'#ff7575',k:'#262536'},-69,-40,6);
  }else if(boss.bossKind==='cerberus'){
    c.fillStyle='#381d27';
    c.fillRect(-27,-54,49,104);
    const palette={r:hurt?'#c88570':'#b65d52',k:'#502739',K:'#2b1825',Y:'#ffd18b'};
    for(let head=0;head<3;head++)pixelArt(c,houndPixels,palette,-37+(head===1?-7:4),-62+head*39,6);
  }else{
    const palette={V:'#583873',m:'#674278',M:hurt?'#c2a6d5':'#9a67b0',Y:'#ffc78e',k:'#222039'};
    pixelArt(c,dragonPixels,palette,-87,-58,7);
  }
  c.restore();
}
