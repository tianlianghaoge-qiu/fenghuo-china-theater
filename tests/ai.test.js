'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const DATA = require(path.join(__dirname, '..', 'src', 'web', 'js', 'west', 'data.js'));
const { Game } = require(path.join(__dirname, '..', 'src', 'web', 'js', 'west', 'engine.js'));
const AI = require(path.join(__dirname, '..', 'src', 'web', 'js', 'west', 'ai.js'));

async function playFullGame(seed, firstPlayer) {
  const nations = DATA.NATION_ORDER;
  const playerNation = nations[seed % nations.length];
  const aiNation = nations[(seed + 2) % nations.length];
  const g = new Game({ playerNation, aiNation, seed, firstPlayer });
  g.mulligan(0, []);
  g.mulligan(1, g.getAIMulliganChoice(1));
  const start = g.beginBattle();
  assert.equal(start.ok, true);
  let iterations = 0;
  while (g.state.phase === 'playing' && iterations < 400) {
    const beforeTurn = g.state.turn;
    const active = g.state.active;
    await AI.runTurn(g, null);
    iterations += 1;
    if (g.state.phase === 'playing') {
      assert.notEqual(g.state.active, active, 'AI 必须结束回合或结束对局');
    }
    if (g.state.turn - beforeTurn > 1) {
      // endTurn starts exactly one new half-turn
      assert.fail('AI 一次运行跳过了多个回合');
    }
  }
  assert.equal(g.state.phase, 'gameover');
  assert.ok([null, 0, 1].includes(g.state.winner));
  return g;
}

test('AI 对战：所有国家组合都能正常结束，且无死锁', async () => {
  const results = { 0: 0, 1: 0, draw: 0 };
  for (let seed = 1; seed <= 24; seed++) {
    const g = await playFullGame(seed, seed % 2);
    if (g.state.winner === null) results.draw += 1;
    else results[g.state.winner] += 1;
    assert.ok(g.state.turn < 200, '对局在没有结束的情况下拖得过长');
  }
  assert.equal(results.draw, 0);
  assert.equal(results[0] + results[1], 24);
});

test('AI 会主动使用单位、移动、攻击和结算斩杀', async () => {
  // 给 AI 一个可以直接攻击总部的战场，验证它会选择进攻而不是空过。
  const g = new Game({ playerNation: 'germany', aiNation: 'japan', seed: 77, firstPlayer: 0 });
  g.mulligan(0, []);
  g.mulligan(1, []);
  g.beginBattle();
  g.state.phase = 'playing';
  g.state.active = 1;
  g.state.turn = 2;
  const p = g.state.players[1];
  p.hand = [];
  p.kredits = 7;
  p.maxKredits = 7;
  p.baseKreditCap = 7;
  const unit = g._makeUnit('jp_marines', 1, 'front', 0);
  unit.ready = true;
  g.state.front[0] = unit;
  g._updateFrontlineOwner();
  g.state.players[0].hqHp = 20;
  const beforeLog = g.state.log.length;
  await AI.runTurn(g, null);
  assert.ok(g.state.players[0].hqHp < 20, 'AI 应该用前线单位攻击总部');
  assert.ok(g.state.log.length >= beforeLog);
});

test('AI 会使用指令和部署单位（不会只结束回合）', async () => {
  const game = new Game({ playerNation: 'ussr', aiNation: 'usa', seed: 99, firstPlayer: 1 });
  game.mulligan(0, []);
  game.mulligan(1, []);
  game.beginBattle();
  // 直接进入 AI 的第二个回合，保证有资源与手牌。
  game.state.active = 1;
  game.state.turn = 2;
  const p = game.state.players[1];
  p.kredits = 6;
  p.maxKredits = 6;
  p.baseKreditCap = 6;
  p.hand = [
    { uid: 'ai-card-1', defId: 'us_stuart' },
    { uid: 'ai-card-2', defId: 'us_warmachine' },
    { uid: 'ai-card-3', defId: 'ger_tactical' }
  ];
  p.support = [null, null, null, null];
  game.state.players[0].support = [null, null, null, null];
  game.state.players[0].hqHp = 20;
  const beforeCards = p.stats.cardsPlayed;
  await AI.runTurn(game, null);
  assert.ok(p.stats.cardsPlayed > beforeCards, 'AI 应该至少打出一张牌');
});
