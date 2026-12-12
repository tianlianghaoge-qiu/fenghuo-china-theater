'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const DATA = require(path.join(__dirname, '..', 'src', 'web', 'js', 'china', 'data.js'));
const { Game } = require(path.join(__dirname, '..', 'src', 'web', 'js', 'china', 'engine.js'));
const AI = require(path.join(__dirname, '..', 'src', 'web', 'js', 'china', 'ai.js'));

async function playFullGame(seed, firstPlayer) {
  const f = DATA.FACTION_ORDER[seed % 3];
  const ally = DATA.FACTIONS[f].allies[seed % 2];
  const cmd = DATA.FACTIONS[f].commanders[seed % 2];
  const g = new Game({ playerFaction: f, playerAlly: ally, playerCommander: cmd, seed, firstPlayer });
  assert.equal(g.beginBattle().ok, true);
  let iterations = 0;
  while (g.state.phase === 'playing' && iterations < 300) {
    const beforeTurn = g.state.turn;
    const active = g.state.active;
    await AI.runTurn(g, null);
    iterations += 1;
    if (g.state.phase === 'playing') {
      assert.notEqual(g.state.active, active, 'AI 必须结束回合或以胜利结束对局');
    }
    assert.ok(g.state.turn - beforeTurn <= 1, 'AI 不应跳过回合');
  }
  assert.equal(g.state.phase, 'gameover');
  assert.ok([null, 0, 1].includes(g.state.winner));
  return g;
}

test('中国战场 AI：多组完整对局可以正常结束', async () => {
  const results = { 0: 0, 1: 0, draw: 0 };
  for (let seed = 1; seed <= 18; seed++) {
    const g = await playFullGame(seed, seed % 2);
    if (g.state.winner === null) results.draw += 1;
    else results[g.state.winner] += 1;
    assert.ok(g.state.turn < 180);
  }
  assert.equal(results[0] + results[1] + results.draw, 18);
  assert.equal(results.draw, 0);
});

test('中国战场 AI：会补警戒区、部署/推进并攻击', async () => {
  const g = new Game({
    playerFaction: 'kmt', playerAlly: 'usa', playerCommander: 'kmt_cmd_1',
    aiFaction: 'japan', aiAlly: 'manchukuo', aiCommander: 'japan_cmd_1',
    seed: 42, firstPlayer: 0
  });
  g.beginBattle();
  g.state.phase = 'playing';
  g.state.active = 1;
  g.state.turn = 4;
  const p = g.state.players[1];
  p.kredits = 8; p.maxKredits = 8;
  p.hand = [
    { uid: 'ai1', defId: 'jp_infantry' },
    { uid: 'ai2', defId: 'jp_marines' },
    { uid: 'ai3', defId: 'jp_rail' },
    { uid: 'ai4', defId: 'jp_elite' }
  ];
  p.support = [null, null, null, null];
  g.state.lanes.forEach((l) => { l.units = [null, null]; });
  // 敌方（人类方）空场，AI 可以直接压制总部。
  const enemy = g.state.players[0];
  enemy.support = [null, null, null, null];
  g.state.active = 1;
  await AI.runTurn(g, null);
  const aiUnits = g.allUnits(1);
  assert.ok(aiUnits.length > 0, 'AI 应该部署单位');
  const hqLost = g.state.players[0].hqHp < g.state.players[0].hqMax;
  const frontDeployed = aiUnits.some((u) => u.zone === 'front');
  assert.ok(hqLost || frontDeployed, 'AI 应该推进或攻击');
});

test('中国战场 AI：空场时也能正常结束回合而不是卡死', async () => {
  const g = new Game({ playerFaction: 'ccp', aiFaction: 'kmt', seed: 5, firstPlayer: 0 });
  g.beginBattle();
  g.state.phase = 'playing';
  g.state.active = 1;
  g.state.turn = 2;
  const p = g.state.players[1];
  p.kredits = 0; p.maxKredits = 1; p.hand = []; p.support = [null, null, null, null];
  const before = g.state.active;
  await AI.runTurn(g, null);
  assert.notEqual(g.state.active, before);
});
