'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const DATA = require(path.join(__dirname, '..', 'src', 'web', 'js', 'west', 'data.js'));
const { Game } = require(path.join(__dirname, '..', 'src', 'web', 'js', 'west', 'engine.js'));

function freshBattle(seed = 1) {
  const g = new Game({ playerNation: 'germany', aiNation: 'ussr', seed, firstPlayer: 0 });
  g.state.phase = 'playing';
  g.state.active = 0;
  g.state.turn = 1;
  g.state.players.forEach((p) => {
    p.hand = [];
    p.support = [null, null, null, null];
    p.hqHp = 20;
    p.baseKreditCap = 10;
    p.bonusKredits = 0;
    p.maxKredits = 10;
    p.kredits = 10;
    p.mulliganDone = true;
    p.turnsStarted = 1;
  });
  g.state.front = [null, null, null, null, null];
  g.state.frontlineOwner = null;
  g.state.log = [];
  return g;
}

function spawn(g, owner, cardId, zone = 'support', slot = 0, ready = true) {
  const unit = g._makeUnit(cardId, owner, zone, slot);
  unit.ready = ready;
  if (zone === 'support') g.state.players[owner].support[slot] = unit;
  else g.state.front[slot] = unit;
  g._updateFrontlineOwner();
  return unit;
}

function give(g, owner, cardId) {
  const uid = 'testcard_' + Math.random().toString(36).slice(2);
  g.state.players[owner].hand.push({ uid, defId: cardId });
  return uid;
}

function attackTarget(unit, target) {
  return { kind: 'unit', uid: target.uid };
}

test('卡牌数据：五国各 39 张可抽牌 + HQ，关键词与数值完整', () => {
  const errors = DATA.validate();
  assert.deepEqual(errors, []);
  for (const n of DATA.NATION_ORDER) {
    assert.equal(DATA.DECK_LISTS[n].length, 39);
  }
  assert.equal(Object.keys(DATA.CARDS).length, 80);
});

test('开局：先手 4 张、后手 5 张，先手首回合不抽牌，后手首回合补抽', () => {
  const g = new Game({ playerNation: 'germany', aiNation: 'usa', seed: 123, firstPlayer: 0 });
  assert.equal(g.state.players[0].hand.length, 4);
  assert.equal(g.state.players[1].hand.length, 5);
  assert.equal(g.mulligan(0, []).ok, true);
  assert.equal(g.mulligan(1, []).ok, true);
  assert.equal(g.beginBattle().ok, true);
  assert.equal(g.state.active, 0);
  assert.equal(g.state.players[0].hand.length, 4);
  assert.equal(g.state.players[0].kredits, 1);
  assert.equal(g.endTurn().ok, true);
  assert.equal(g.state.active, 1);
  assert.equal(g.state.players[1].hand.length, 6);
  assert.equal(g.state.players[1].kredits, 1);
  assert.equal(g.endTurn().ok, true);
  assert.equal(g.state.active, 0);
  assert.equal(g.state.players[0].hand.length, 5);
  assert.equal(g.state.players[0].kredits, 2);
});

test('调度：换牌数量守恒，换掉的牌洗回牌库', () => {
  const g = new Game({ playerNation: 'germany', aiNation: 'usa', seed: 5, firstPlayer: 1 });
  const first = g.state.players[0].hand[0];
  const beforeDeck = g.state.players[0].deck.length;
  const result = g.mulligan(0, [first.uid]);
  assert.equal(result.ok, true);
  assert.equal(g.state.players[0].hand.length, 5);
  assert.equal(g.state.players[0].deck.length, beforeDeck);
  assert.ok(!g.state.players[0].hand.some((c) => c.uid === first.uid));
  assert.equal(g.mulligan(0, []).ok, false);
});

test('部署与召唤失调：普通单位部署回合不能行动，闪击单位可以', () => {
  const g = freshBattle();
  g.state.players[0].kredits = 5;
  g.state.players[0].hand.push({ uid: 'h1', defId: 'ger_rifle' }, { uid: 'h2', defId: 'ger_panzer2' });
  assert.equal(g.playCard('h1', { slot: 0 }).ok, true);
  const rifle = g.state.players[0].support[0];
  assert.equal(rifle.ready, false);
  assert.equal(g.getUnitActionInfo(rifle.uid).canMove, false);
  assert.equal(g.playCard('h2', { slot: 1 }).ok, true);
  const pz = g.state.players[0].support[1];
  assert.equal(pz.ready, true);
  assert.equal(g.getMoveTargets(pz.uid).length, 5);
});

test('前线：单位必须移动到前线；地面支援单位只能打前线，前线地面单位能打支援和 HQ', () => {
  const g = freshBattle();
  const enemyFront = spawn(g, 1, 'ger_rifle', 'front', 0);
  const ownSupport = spawn(g, 0, 's_t34', 'support', 0);
  let targets = g.getAttackTargets(ownSupport.uid);
  assert.ok(targets.some((t) => t.kind === 'unit' && t.uid === enemyFront.uid));
  assert.ok(!targets.some((t) => t.kind === 'hq'));

  const ownFront = spawn(g, 0, 's_t34', 'front', 1);
  targets = g.getAttackTargets(ownFront.uid);
  assert.ok(targets.some((t) => t.kind === 'hq'));
});

test('移动：非坦克移动后不能攻击；坦克可以移动并攻击', () => {
  const g = freshBattle();
  const rifle = spawn(g, 0, 'ger_rifle', 'support', 0);
  const enemy = spawn(g, 1, 'ger_rifle', 'support', 0);
  g.state.players[0].kredits = 10;
  let result = g.moveUnit(rifle.uid, { zone: 'front', slot: 0 });
  assert.equal(result.ok, true);
  assert.equal(g.getAttackTargets(rifle.uid).length, 0);

  const tank = spawn(g, 0, 'ger_panzer3', 'support', 1);
  result = g.moveUnit(tank.uid, { zone: 'front', slot: 1 });
  assert.equal(result.ok, true);
  const targets = g.getAttackTargets(tank.uid);
  assert.ok(targets.some((t) => t.kind === 'unit' && t.uid === enemy.uid));
  const before = g.state.players[0].kredits;
  assert.equal(g.attack(tank.uid, attackTarget(tank, enemy)).ok, true);
  assert.equal(g.state.players[0].kredits, before - 2);
});

test('前线控制：有敌方单位时不能进入前线，清空后可进入', () => {
  const g = freshBattle();
  const enemyFront = spawn(g, 1, 'ger_rifle', 'front', 0);
  const own = spawn(g, 0, 'ger_panzer2', 'support', 0);
  assert.equal(g.getMoveTargets(own.uid).length, 0);
  g.state.players[0].kredits = 10;
  g.state.phase = 'playing';
  // 直接击毁敌方前线单位
  g._damageUnit(enemyFront, 10, { sourcePlayer: 0, reason: 'test' }, []);
  g._cleanupDeaths([]);
  assert.equal(g.state.frontlineOwner, null);
  assert.ok(g.getMoveTargets(own.uid).length > 0);
});

test('战斗结算：互相造成伤害，重甲只减战斗伤害', () => {
  const g = freshBattle();
  const matilda = spawn(g, 1, 'uk_matilda', 'support', 0); // 2/6 armor 1
  const attacker = spawn(g, 0, 'ger_panzer4', 'front', 0); // 4/4
  g.state.players[0].kredits = 10;
  const result = g.attack(attacker.uid, attackTarget(attacker, matilda));
  assert.equal(result.ok, true);
  // 4 点攻击被重甲吸收 1 => 3 点伤害；2 点反击
  assert.equal(matilda.damage, 3);
  assert.equal(attacker.damage, 2);

  g.state.players[1].hand.push({ uid: 'order1', defId: 'ger_tactical' });
  g.state.active = 0;
  // 换人来测试指令无视重甲：由德国玩家打自己的战术打击目标需要敌方单位
  g.state.players[0].hand.push({ uid: 'order2', defId: 'ger_tactical' });
  g.state.players[0].kredits = 10;
  const before = matilda.damage;
  assert.equal(g.playCard('order2', { targetUid: matilda.uid }).ok, true);
  assert.equal(matilda.damage, before + 3);
});

test('空军与炮兵：炮兵无视守护且不受反击，轰炸机不受普通反击但害怕战斗机', () => {
  const g = freshBattle();
  const flak = spawn(g, 0, 'ger_flak88', 'support', 0);
  const target = spawn(g, 1, 'uk_brigade', 'support', 0);
  g.state.players[0].kredits = 10;
  let result = g.attack(flak.uid, attackTarget(flak, target));
  assert.equal(result.ok, true);
  assert.equal(flak.damage, 0);
  assert.equal(target.damage, 3);

  const bomber = spawn(g, 0, 'us_b17', 'support', 1);
  const ground = spawn(g, 1, 'ger_rifle', 'support', 1);
  result = g.attack(bomber.uid, attackTarget(bomber, ground));
  assert.equal(result.ok, true);
  assert.equal(bomber.damage, 0);
  assert.equal(ground.alive, false);

  // 战斗机拦截：敌方支援线有战斗机时，轰炸机不能打其他目标或 HQ
  const fighter = spawn(g, 1, 'us_wildcat', 'support', 2);
  const another = spawn(g, 1, 'ger_rifle', 'support', 3);
  const bomber2 = spawn(g, 0, 'ger_stuka', 'support', 2);
  const targets = g.getAttackTargets(bomber2.uid);
  assert.ok(targets.some((t) => t.kind === 'unit' && t.uid === fighter.uid));
  assert.ok(!targets.some((t) => t.kind === 'unit' && t.uid === another.uid));
  assert.ok(!targets.some((t) => t.kind === 'hq'));
});

test('轰炸机攻击战斗机时会受到反击；攻击轰炸机时轰炸机不反击', () => {
  const g = freshBattle();
  const b17 = spawn(g, 0, 'us_b17', 'support', 0);
  const fighter = spawn(g, 1, 'us_wildcat', 'support', 0);
  g.state.players[0].kredits = 10;
  let result = g.attack(b17.uid, attackTarget(b17, fighter));
  assert.equal(result.ok, true);
  assert.equal(fighter.alive, false);
  assert.equal(b17.damage, 3);

  const enemyBomber = spawn(g, 1, 'ger_stuka', 'support', 1);
  const ownFighter = spawn(g, 0, 'us_wildcat', 'support', 1);
  result = g.attack(ownFighter.uid, attackTarget(ownFighter, enemyBomber));
  assert.equal(result.ok, true);
  assert.equal(enemyBomber.alive, false);
  assert.equal(ownFighter.damage, 0);
});

test('守护：只保护相邻非守护单位与总部，炮兵和轰炸机无视', () => {
  const g = freshBattle();
  const guard = spawn(g, 1, 'uk_homeguard', 'support', 0); // 保护 HQ 和 1 号位
  const protectedUnit = spawn(g, 1, 'ger_rifle', 'support', 1);
  const farUnit = spawn(g, 1, 'ger_rifle', 'support', 3);
  const fighter = spawn(g, 0, 'us_wildcat', 'support', 0);
  g.state.players[0].kredits = 10;
  let targets = g.getAttackTargets(fighter.uid);
  assert.ok(!targets.some((t) => t.kind === 'unit' && t.uid === protectedUnit.uid));
  assert.ok(targets.some((t) => t.kind === 'unit' && t.uid === guard.uid));
  assert.ok(targets.some((t) => t.kind === 'unit' && t.uid === farUnit.uid));
  assert.ok(!targets.some((t) => t.kind === 'hq'));

  const artillery = spawn(g, 0, 'ger_flak88', 'support', 1);
  targets = g.getAttackTargets(artillery.uid);
  assert.ok(targets.some((t) => t.kind === 'unit' && t.uid === protectedUnit.uid));
  assert.ok(targets.some((t) => t.kind === 'hq'));

  const front = spawn(g, 0, 'ger_panzer4', 'front', 0);
  const targets2 = g.getAttackTargets(front.uid);
  assert.ok(!targets2.some((t) => t.kind === 'hq'));
});

test('伏击：每回合第一次被攻击先手反击，若击杀攻击者则攻击无效', () => {
  const g = freshBattle();
  const ambusher = spawn(g, 1, 's_su85', 'front', 0);
  const attacker = spawn(g, 0, 'ger_panzer4', 'support', 0);
  g.state.players[0].kredits = 10;
  const result = g.attack(attacker.uid, attackTarget(attacker, ambusher));
  assert.equal(result.ok, true);
  assert.equal(attacker.alive, false);
  assert.equal(ambusher.damage, 0);
  assert.equal(ambusher.ambushUsed, true);
});

test('奋战：可以攻击两次，行动费也付两次', () => {
  const g = freshBattle();
  const unit = spawn(g, 0, 'ger_panzer3', 'front', 0);
  unit.keywords.push('fury');
  g.state.players[0].kredits = 20;
  let result = g.attack(unit.uid, { kind: 'hq', owner: 1 });
  assert.equal(result.ok, true);
  result = g.attack(unit.uid, { kind: 'hq', owner: 1 });
  assert.equal(result.ok, true);
  assert.equal(g.state.players[1].hqHp, 14);
  assert.equal(unit.attacks, 2);
  result = g.attack(unit.uid, { kind: 'hq', owner: 1 });
  assert.equal(result.ok, false);
});

test('重型防空：攻击坦克/飞机双倍伤害；前线猎手：攻击前线双倍', () => {
  const g = freshBattle();
  const flak = spawn(g, 0, 'ger_flak88', 'support', 0);
  const tank = spawn(g, 1, 'ger_panzer2', 'support', 0);
  g.state.players[0].kredits = 10;
  assert.equal(g.attack(flak.uid, attackTarget(flak, tank)).ok, true);
  assert.equal(tank.alive, false);
  assert.equal(flak.damage, 0); // 炮兵进攻不受反击

  const marine = spawn(g, 0, 'us_marines', 'support', 1);
  const frontEnemy = spawn(g, 1, 'ger_panzer3', 'front', 0); // 3/3
  const targets = g.getAttackTargets(marine.uid);
  const t = targets.find((x) => x.kind === 'unit' && x.uid === frontEnemy.uid);
  assert.ok(t);
  assert.equal(t.preview.attackDamage, 4);
});

test('指令：目标、费用、AOE、回复、跳费、补兵、牺牲', () => {
  const g = freshBattle();
  const own = spawn(g, 0, 'ger_rifle', 'support', 0);
  const enemy = spawn(g, 1, 'ger_rifle', 'support', 0);
  g.state.players[0].kredits = 30;

  const iron = give(g, 0, 'ger_iron_cross');
  assert.equal(g.playCard(iron).ok, false);
  assert.equal(g.playCard(iron, { targetUid: own.uid }).ok, true);
  assert.equal(g.getAttack(own), 3);
  assert.equal(g.getDefense(own), 4);

  const tactical = give(g, 0, 'ger_tactical');
  assert.equal(g.playCard(tactical, { targetUid: enemy.uid }).ok, true);
  assert.equal(enemy.alive, false);

  g.state.players[0].hand = [];
  const tora = give(g, 0, 'jp_tora');
  const enemy2 = spawn(g, 1, 'jp_val', 'support', 1);
  assert.equal(g.playCard(tora).ok, true);
  assert.equal(enemy2.alive, false);

  g.state.players[0].hqHp = 10;
  const fort = give(g, 0, 'uk_fortification');
  assert.equal(g.playCard(fort).ok, true);
  assert.equal(g.state.players[0].hqHp, 16);

  const beforeMax = g.state.players[0].maxKredits;
  const machine = give(g, 0, 'us_warmachine');
  assert.equal(g.playCard(machine).ok, true);
  assert.equal(g.state.players[0].maxKredits, beforeMax + 1);

  // 补兵：支援线已有 2 个单位（slot0 + 新补的），空位填满
  g.state.players[0].support = [own, null, null, null];
  g.state.players[0].hand = [];
  const surrender = give(g, 0, 's_surrender');
  g.state.players[0].kredits = 10;
  assert.equal(g.playCard(surrender).ok, true);
  const supportUnits = g.allUnits(0).filter((u) => u.zone === 'support');
  assert.equal(supportUnits.length, 4);
  assert.ok(supportUnits.every((u) => DATA.getCard(u.cardId).attack === 1 || u.cardId === 'ger_rifle'));

  const hqBefore = g.state.players[1].hqHp;
  const suicide = give(g, 0, 'jp_kamikaze');
  g.state.players[0].support = [spawn(g, 0, 'ger_panzer4', 'support', 0), null, null, null];
  g.state.players[0].hand = [];
  const kam = give(g, 0, 'jp_kamikaze');
  const sacrifice = g.state.players[0].support[0];
  assert.equal(g.playCard(kam, { targetUid: sacrifice.uid }).ok, true);
  assert.equal(sacrifice.alive, false);
  assert.equal(g.state.players[1].hqHp, hqBefore - 4);
});

test('死亡触发：秋田破灭伤害、玉碎对总部伤害', () => {
  const g = freshBattle();
  const akita = spawn(g, 1, 'jp_akita', 'support', 0);
  const target = spawn(g, 0, 'ger_panzer4', 'support', 0);
  g._destroyUnit(akita, 'test', []);
  assert.equal(target.damage, 2);

  const unit = spawn(g, 0, 'ger_rifle', 'support', 0);
  unit.keywords.push('death_blow');
  g.state.players[1].hqHp = 20;
  g._destroyUnit(unit, 'test', []);
  assert.equal(g.state.players[1].hqHp, 18);
});

test('光环与动员：九七式强化步兵，动员成长且受伤后停止', () => {
  const g = freshBattle();
  const chi = spawn(g, 0, 'jp_type97', 'support', 0);
  const infantry = spawn(g, 0, 'ger_rifle', 'support', 1);
  assert.equal(g.getAttack(infantry), 2);
  g._destroyUnit(chi, 'test', []);
  assert.equal(g.getAttack(infantry), 1);

  const rifles = spawn(g, 0, 's_rifles', 'support', 2);
  g.state.active = 0;
  g._startTurn(0, []);
  assert.equal(g.getAttack(rifles), 1);
  assert.equal(g.getDefense(rifles), 3);
  const dummy = spawn(g, 1, 'ger_rifle', 'front', 0);
  g._damageUnit(rifles, 1, { sourcePlayer: 1, reason: 'test' }, []);
  assert.equal(g.hasKeyword(rifles, 'mobilize'), false);
  g._startTurn(0, []);
  assert.equal(g.getAttack(rifles), 1);
});

test('手牌上限与疲劳伤害', () => {
  const g = freshBattle();
  const p = g.state.players[0];
  p.hand = [];
  for (let i = 0; i < 9; i++) {
    p.hand.push({ uid: 'burn' + i, defId: 'ger_rifle' });
  }
  p.deck = [{ uid: 'lastcard', defId: 'ger_rifle' }];
  const events = [];
  g._draw(p, { reason: 'test' }, events);
  assert.equal(p.hand.length, 9);
  assert.equal(p.discard.length, 1);
  const drawEvent = events.find((e) => e.type === 'draw');
  assert.equal(drawEvent.burned, true);

  p.deck = [];
  g._draw(p, { reason: 'test' }, events);
  assert.equal(p.fatigue, 1);
  assert.equal(p.hqHp, 19);
  g._draw(p, { reason: 'test' }, events);
  assert.equal(p.fatigue, 2);
  assert.equal(p.hqHp, 17);
});

test('胜负：HQ 归零判负，自杀式平局，投降', () => {
  const g = freshBattle();
  g.state.players[1].hqHp = 1;
  const unit = spawn(g, 0, 'ger_panzer3', 'front', 0);
  g.state.players[0].kredits = 10;
  assert.equal(g.attack(unit.uid, { kind: 'hq', owner: 1 }).ok, true);
  assert.equal(g.state.phase, 'gameover');
  assert.equal(g.state.winner, 0);

  const g2 = freshBattle();
  g2.state.players[0].hqHp = 0;
  g2.state.players[1].hqHp = 0;
  g2._checkGameOver([]);
  assert.equal(g2.state.winner, null);
  assert.equal(g2.state.phase, 'gameover');

  const g3 = freshBattle();
  const surrender = g3.surrender(0);
  assert.equal(surrender.ok, true);
  assert.equal(g3.state.winner, 1);
});

test('部署上限与支援阵线满时不可再部署单位', () => {
  const g = freshBattle();
  for (let i = 0; i < 4; i++) spawn(g, 0, 'ger_rifle', 'support', i);
  const uid = give(g, 0, 'ger_rifle');
  const check = g.getCardPlayability(0, uid);
  assert.equal(check.ok, false);
  assert.equal(check.code, 'supportFull');
  g.state.players[0].hand = [];
});

test('前线清空后敌方可以进入，控制权日志正常', () => {
  const g = freshBattle();
  const own = spawn(g, 0, 'ger_panzer2', 'support', 0);
  g.state.players[0].kredits = 10;
  assert.equal(g.moveUnit(own.uid, { zone: 'front', slot: 0 }).ok, true);
  assert.equal(g.state.frontlineOwner, 0);
  assert.ok(g.state.log.some((l) => l.text.includes('控制了前线')));
  const enemy = spawn(g, 1, 'ger_panzer2', 'support', 0);
  g.state.active = 1;
  g.state.players[1].kredits = 10;
  assert.equal(g.getMoveTargets(enemy.uid).length, 0);
  g.state.active = 0;
  g.state.players[0].kredits = 10;
  g._damageUnit(own, 99, { sourcePlayer: 1, reason: 'test' }, []);
  g._cleanupDeaths([]);
  assert.equal(g.state.frontlineOwner, null);
  assert.ok(g.state.log.some((l) => l.text.includes('无人控制')));
  g.state.active = 1;
  g.state.players[1].kredits = 10;
  assert.ok(g.getMoveTargets(enemy.uid).length > 0);
});
