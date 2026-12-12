'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const DATA = require(path.join(__dirname, '..', 'src', 'web', 'js', 'china', 'data.js'));
const { Game } = require(path.join(__dirname, '..', 'src', 'web', 'js', 'china', 'engine.js'));

function freshBattle(opts) {
  opts = opts || {};
  const g = new Game({
    playerFaction: opts.playerFaction || 'ccp',
    playerAlly: opts.playerAlly || 'kmt',
    playerCommander: opts.playerCommander || 'ccp_cmd_1',
    aiFaction: opts.aiFaction || 'japan',
    aiAlly: opts.aiAlly || 'manchukuo',
    aiCommander: opts.aiCommander || 'japan_cmd_1',
    seed: opts.seed || 7,
    firstPlayer: 0
  });
  g.state.phase = 'playing';
  g.state.active = 0;
  g.state.turn = 1;
  g.state.players.forEach((p, i) => {
    p.hand = [];
    p.support = [null, null, null, null];
    p.kredits = 10;
    p.maxKredits = 10;
    p.hqHp = p.hqMax;
  });
  g.state.lanes.forEach((l) => { l.units = [null, null]; });
  g.state.log = [];
  return g;
}

function spawn(g, owner, cardId, zone, slotOrLane, ready) {
  const u = g._makeUnit(cardId, owner, zone, zone === 'front' ? slotOrLane : null, zone === 'support' ? slotOrLane : null);
  u.ready = ready !== false;
  if (zone === 'support') g.state.players[owner].support[slotOrLane] = u;
  else g.state.lanes[slotOrLane].units[owner] = u;
  return u;
}

function give(g, owner, cardId) {
  const uid = 'c_' + Math.random().toString(36).slice(2);
  g.state.players[owner].hand.push({ uid, defId: cardId });
  return uid;
}

function setTerrain(g, index, terrain) {
  g.state.lanes[index].terrain = terrain;
}

test('中国战场数据：三主国、六盟国、将领与 40 张卡组', () => {
  assert.deepEqual(DATA.validate(), []);
  assert.equal(Object.keys(DATA.CARDS).length, 48);
  for (const f of DATA.FACTION_ORDER) {
    assert.equal(DATA.cardsForFaction(f).length, 10);
    for (const ally of DATA.FACTIONS[f].allies) {
      assert.equal(DATA.cardsForAlly(ally).length, 3);
      const deck = DATA.buildDeck(f, ally);
      assert.equal(deck.length, 39);
    }
    assert.equal(DATA.FACTIONS[f].commanders.length, 2);
  }
});

test('开局：HQ 防御 12 + 将领加值，先手 4/后手 5 张', () => {
  const g = new Game({
    playerFaction: 'kmt', playerAlly: 'ccp', playerCommander: 'kmt_cmd_1',
    aiFaction: 'japan', aiAlly: 'germany', aiCommander: 'japan_cmd_2',
    seed: 9, firstPlayer: 0
  });
  assert.equal(g.state.players[0].hqMax, 14);
  assert.equal(g.state.players[1].hqMax, 14);
  assert.equal(g.state.players[0].hand.length, 4);
  assert.equal(g.state.players[1].hand.length, 5);
  assert.equal(g.state.players[0].deck.length, 35);
  assert.equal(g.state.lanes.length, 5);
  assert.equal(g.beginBattle().ok, true);
  assert.equal(g.state.active, 0);
  assert.equal(g.state.turn, 1);
  assert.equal(g.state.players[0].kredits, 1);
});

test('部署：普通单位进入预备阵地后未就绪；冲锋单位可以直接上前线', () => {
  const g = freshBattle();
  g.state.players[0].kredits = 10;
  const regular = give(g, 0, 'ccp_eighth');
  let result = g.playCard(regular, { zone: 'support', slot: 0 });
  assert.equal(result.ok, true);
  const u = g.state.players[0].support[0];
  assert.equal(u.ready, false);
  assert.equal(u.zone, 'support');

  const charge = give(g, 0, 'ccp_cavalry');
  assert.ok(g.getDeployTargets(charge).some((t) => t.zone === 'front'));
  result = g.playCard(charge, { zone: 'front', lane: 1 });
  assert.equal(result.ok, true);
  const c = g.state.lanes[1].units[0];
  assert.equal(c.ready, true);
  assert.equal(c.zone, 'front');
});

test('推进：普通单位推进消耗行动；铁路单位进入铁路后仍可攻击', () => {
  const g = freshBattle();
  setTerrain(g, 2, 'railway');
  const regular = spawn(g, 0, 'ccp_militia', 'support', 1);
  assert.equal(g.pushUnit(regular.uid, 0).ok, true);
  assert.equal(regular.zone, 'front');
  assert.equal(regular.ready, false);

  const rail = spawn(g, 0, 'jp_rail', 'support', 2);
  assert.equal(g.pushUnit(rail.uid, 2).ok, true);
  assert.equal(rail.zone, 'front');
  assert.equal(rail.ready, true);
  const enemy = spawn(g, 1, 'ccp_militia', 'front', 2);
  enemy.ready = false;
  assert.ok(g.getAttackTargets(rail.uid).some((t) => t.kind === 'front' && t.unit.uid === enemy.uid));
});

test('总部与警戒区：警戒区有人时 HQ 不可直接攻击；攻击警戒单位会扣 1 HQ', () => {
  const g = freshBattle();
  const guard = spawn(g, 1, 'kmt_tax', 'support', 0);
  guard.baseDefense = 8;
  const attacker = spawn(g, 0, 'kmt_cavalry', 'front', 0);
  const targets = g.getAttackTargets(attacker.uid);
  assert.ok(targets.some((t) => t.kind === 'guard' && t.unit.uid === guard.uid));
  assert.ok(!targets.some((t) => t.kind === 'hq'));
  const before = g.state.players[1].hqHp;
  const result = g.attack(attacker.uid, { kind: 'guard', uid: guard.uid });
  assert.equal(result.ok, true);
  assert.equal(g.state.players[1].hqHp, before - 1);
  assert.equal(g.getAttackTargets(spawn(g, 0, 'ccp_eighth', 'front', 1)).some((t) => t.kind === 'hq'), false);
});

test('总部暴露：警戒区为空时可以直接攻击 HQ', () => {
  const g = freshBattle();
  const attacker = spawn(g, 0, 'kmt_death', 'front', 0);
  const targets = g.getAttackTargets(attacker.uid);
  assert.ok(targets.some((t) => t.kind === 'hq'));
  const before = g.state.players[1].hqHp;
  assert.equal(g.attack(attacker.uid, { kind: 'hq' }).ok, true);
  assert.equal(g.state.players[1].hqHp, before - 2);
});

test('攻击只能打前线或警戒区，预备阵地的单位不能被单位攻击', () => {
  const g = freshBattle();
  const hidden = spawn(g, 1, 'ccp_militia', 'support', 2);
  const attacker = spawn(g, 0, 'kmt_death', 'front', 0);
  const targets = g.getAttackTargets(attacker.uid);
  assert.ok(!targets.some((t) => t.unit && t.unit.uid === hidden.uid));
  const order = give(g, 0, 'jp_air');
  assert.equal(g.playCard(order, { targetUid: hidden.uid }).ok, true);
  assert.equal(hidden.damage, 3);
});

test('嘲讽：敌方前线的嘲讽单位会封锁其他目标与总部', () => {
  const g = freshBattle();
  const taunt = spawn(g, 1, 'kmt_tax', 'front', 0);
  const other = spawn(g, 1, 'ccp_militia', 'front', 1);
  const guard = spawn(g, 1, 'kmt_infantry', 'support', 0);
  const attacker = spawn(g, 0, 'kmt_cavalry', 'front', 2);
  const targets = g.getAttackTargets(attacker.uid);
  assert.deepEqual(targets.map((t) => t.kind), ['front']);
  assert.equal(targets[0].unit.uid, taunt.uid);
  assert.ok(!targets.some((t) => t.unit && t.unit.uid === other.uid));
  assert.ok(!targets.some((t) => t.kind === 'guard' || t.kind === 'hq'));
  assert.equal(g.attack(attacker.uid, { kind: 'hq' }).ok, false);
});

test('潜行：不能被单位选为目标，攻击后暴露', () => {
  const g = freshBattle();
  const stealth = spawn(g, 1, 'ccp_behind', 'front', 0);
  const attacker = spawn(g, 0, 'kmt_cavalry', 'front', 1);
  assert.ok(!g.getAttackTargets(attacker.uid).some((t) => t.unit && t.unit.uid === stealth.uid));
  stealth.ready = true;
  g.state.active = 1;
  const target = spawn(g, 0, 'ccp_militia', 'front', 2);
  target.ready = false;
  assert.equal(g.attack(stealth.uid, { kind: 'front', uid: target.uid }).ok, true);
  g.state.active = 0;
  assert.ok(g.getAttackTargets(attacker.uid).some((t) => t.unit && t.unit.uid === stealth.uid));
});

test('炮击：炮兵攻击不受到反击；普通单位互相反伤', () => {
  const g = freshBattle();
  const gun = spawn(g, 0, 'kmt_atgun', 'front', 0);
  const target = spawn(g, 1, 'ccp_eighth', 'front', 0);
  const before = gun.damage;
  assert.equal(g.attack(gun.uid, { kind: 'front', uid: target.uid }).ok, true);
  assert.equal(gun.damage, before);

  const attacker = spawn(g, 0, 'kmt_infantry', 'front', 1);
  const enemy = spawn(g, 1, 'jp_infantry', 'front', 1);
  const attackBefore = attacker.damage;
  g.state.active = 0;
  assert.equal(g.attack(attacker.uid, { kind: 'front', uid: enemy.uid }).ok, true);
  assert.equal(attacker.damage, attackBefore + 2);
});

test('地形：山地增强步兵/游击，河流减攻，城市加防，工业区给指挥点', () => {
  const g = freshBattle();
  setTerrain(g, 0, 'mountain');
  setTerrain(g, 1, 'river');
  setTerrain(g, 2, 'city');
  setTerrain(g, 3, 'industrial');
  const infantry = spawn(g, 0, 'ccp_eighth', 'front', 0);
  const guerrilla = spawn(g, 0, 'ccp_militia', 'front', 0);
  assert.equal(g.getMaxDefense(infantry), 3); // 1/2 + infantry mountain
  assert.equal(g.getAttack(guerrilla), 3); // 1 + guerrilla on mountain + 将领游击光环

  const riverUnit = spawn(g, 0, 'ccp_eighth', 'front', 1);
  assert.equal(g.getAttack(riverUnit), 0); // 1 - river

  const cityUnit = spawn(g, 0, 'ccp_militia', 'front', 2);
  assert.equal(g.getMaxDefense(cityUnit), 2); // 1 + city

  // industrial：回合开始且独占时 +1 当前指挥点
  spawn(g, 0, 'ccp_militia', 'front', 3);
  g.state.players[0].kredits = 0;
  g.state.players[0].maxKredits = 3;
  g.state.turn = 2;
  g.state.active = 0;
  g._startTurn(0, []);
  assert.equal(g.state.players[0].kredits, 5); // 自然成长 3→4，再 +1 工业区
});

test('指令：伤害、抽牌、增益、嘲讽、召唤与总部伤害', () => {
  const g = freshBattle();
  const enemy = spawn(g, 1, 'ccp_eighth', 'support', 1);
  let uid = give(g, 0, 'jp_air');
  assert.equal(g.playCard(uid, { targetUid: enemy.uid }).ok, true);
  assert.equal(enemy.alive, false);

  g.state.players[0].hand = [];
  g.state.players[0].kredits = 10;
  const own = spawn(g, 0, 'ccp_militia', 'support', 1);
  uid = give(g, 0, 'kmt_fortify');
  assert.equal(g.playCard(uid, { targetUid: own.uid }).ok, true);
  assert.equal(g.getMaxDefense(own), 4); // 1 + 3
  assert.equal(g.hasKeyword(own, 'taunt'), true);

  const beforeHand = g.state.players[0].hand.length;
  uid = give(g, 0, 'usa_ally_lease');
  assert.equal(g.playCard(uid).ok, true);
  assert.equal(g.state.players[0].hand.length, beforeHand + 2); // 抽2，打出的牌离开手牌

  // 召唤
  g.state.players[0].support = [null, null, null, null];
  const summon = give(g, 0, 'mk_ally_order');
  assert.equal(g.playCard(summon).ok, true);
  assert.equal(g.allUnits(0).length, 2);
  assert.ok(g.allUnits(0).every((u) => g.hasKeyword(u, 'puppet')));
});

test('傀儡补给：没有非傀儡日本单位时，回合结束傀儡掉血', () => {
  const g = freshBattle();
  const puppet = spawn(g, 0, 'mk_ally_infantry', 'support', 1);
  g.state.phase = 'playing';
  g.state.active = 0;
  g.state.players[0].hqHp = 12;
  g.endTurn();
  assert.equal(puppet.alive, false); // 1/1 失去 1
});

test('疲劳、手牌上限、总部归零与投降', () => {
  const g = freshBattle();
  const p = g.state.players[0];
  p.hand = [];
  for (let i = 0; i < 9; i++) p.hand.push({ uid: 'h' + i, defId: 'ccp_militia' });
  p.deck = [{ uid: 'last', defId: 'ccp_militia' }];
  const events = [];
  g._draw(p, {}, events);
  assert.equal(p.hand.length, 9);
  assert.equal(events.find((e) => e.type === 'draw').burned, true);
  p.deck = [];
  g._draw(p, {}, events);
  assert.equal(p.fatigue, 1);
  assert.equal(p.hqHp, p.hqMax - 1);

  const target = g.state.players[1];
  target.hqHp = 1;
  const attacker = spawn(g, 0, 'jp_elite', 'front', 0);
  assert.equal(g.attack(attacker.uid, { kind: 'hq' }).ok, true);
  assert.equal(g.state.phase, 'gameover');
  assert.equal(g.state.winner, 0);

  const g2 = freshBattle();
  assert.equal(g2.surrender(0).ok, true);
  assert.equal(g2.state.winner, 1);
});

test('部署当回合：普通单位不能推进，冲锋单位可以攻击', () => {
  const g = freshBattle();
  const regular = give(g, 0, 'ccp_eighth');
  g.playCard(regular, { zone: 'support', slot: 1 });
  const u = g.state.players[0].support[1];
  assert.equal(g.getPushTargets(u.uid).length, 0);

  const charge = give(g, 0, 'kmt_death');
  const frontTarget = spawn(g, 1, 'ccp_militia', 'front', 0);
  g.state.players[0].kredits = 10;
  g.state.turn = 1;
  // 冲锋不能攻击非前线目标；把敌人放在前线。
  assert.equal(g.playCard(charge, { zone: 'front', lane: 2 }).ok, true);
  const c = g.state.lanes[2].units[0];
  assert.equal(c.ready, true);
  assert.ok(g.getAttackTargets(c.uid).some((t) => t.kind === 'front' && t.unit.uid === frontTarget.uid));
});
