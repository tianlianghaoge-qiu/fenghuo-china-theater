'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const DATA = require('../src/web/js/china/data.js');
const Engine = require('../src/web/js/china/engine.js');

function group(ids) {
  const out = [];
  const seen = new Set();
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, copies: ids.filter((x) => x === id).length });
  }
  return out;
}

test('扩展包：注册卡牌、建立索引、生成 39 张卡组并通过校验', () => {
  assert.equal(DATA.validate().length, 0);
  const base = DATA.buildDeck('japan', 'manchukuo');
  assert.equal(base.length, 39);

  const newId = 'test41_type99';
  const pack = {
    id: 'test-pack-41',
    name: 'Test 1941',
    cards: [{
      id: newId,
      faction: 'japan',
      pool: 'main',
      name: '九九式试验步兵',
      en: 'TYPE 99 TEST INFANTRY',
      kind: 'unit',
      type: 'infantry',
      cost: 2,
      attack: 3,
      defense: 3,
      copies: 2,
      keywords: [],
      text: '测试扩展卡。'
    }]
  };
  const result = DATA.registerCardPack(pack, { silent: true });
  assert.equal(result.ok, true);
  assert.equal(result.added, 1);
  assert.equal(DATA.getCard(newId).name, '九九式试验步兵');
  assert.equal(DATA.cardPoolSize(), 49);
  assert.equal(DATA.getCards({ search: '试验步兵' }).total, 1);

  // 用新卡替换起始卡组里的一组主国卡，保持 29+10。
  const removed = base.filter((id) => {
    const c = DATA.getCard(id);
    return c && c.pool === 'main';
  })[0];
  const replacement = [];
  for (const id of base) if (id !== removed) replacement.push(id);
  for (let i = 0; i < 4; i++) replacement.push(newId);

  const recipe = {
    id: 'test41-starter',
    name: '1941 试验卡组',
    faction: 'japan',
    ally: 'manchukuo',
    commander: 'japan_cmd_1',
    cards: group(replacement)
  };
  assert.deepEqual(DATA.validateDeck(replacement, 'japan', 'manchukuo', 'japan_cmd_1'), []);
  const deckResult = DATA.registerDeck(recipe);
  assert.equal(deckResult.ok, true);
  assert.equal(DATA.buildDeck('japan', 'manchukuo', { deckId: 'test41-starter' }).length, 39);
  assert.equal(DATA.getDeckStats('test41-starter').total, 39);
  assert.equal(DATA.listDecks('japan', 'manchukuo').some((d) => d.id === 'test41-starter'), true);
  assert.deepEqual(DATA.validate(), []);

  // 引擎必须能直接吃 deckId，而不是只认全局起始卡组。
  const game = new Engine.Game({
    playerFaction: 'japan',
    playerAlly: 'manchukuo',
    playerCommander: 'japan_cmd_1',
    playerDeckId: 'test41-starter',
    firstPlayer: 0
  });
  const allCards = game.state.players[0].deck.concat(game.state.players[0].hand);
  assert.equal(allCards.length, 39);
  assert.equal(allCards.filter((c) => c.defId === newId).length, 4);

  // 重复 id 必须被拒绝，而不是悄悄覆盖核心卡。
  const duplicate = DATA.registerCardPack({
    id: 'duplicate-pack',
    cards: [{ id: newId, faction: 'japan', pool: 'main', name: '重复', en: 'DUP', kind: 'unit', type: 'infantry', cost: 1, attack: 1, defense: 1 }]
  }, { silent: true });
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.added, 0);
});

test('自动组牌：400 张级卡池仍按 29 主国 + 10 盟国生成合法卡组', () => {
  const cards = [];
  for (let i = 0; i < 200; i++) {
    cards.push({
      id: 'mass_jp_' + i,
      faction: 'japan',
      pool: 'main',
      name: '批量日军 ' + i,
      en: 'MASS JP ' + i,
      kind: 'unit',
      type: i % 3 === 0 ? 'infantry' : (i % 3 === 1 ? 'cavalry' : 'artillery'),
      cost: 1 + (i % 6),
      attack: 1 + (i % 4),
      defense: 1 + (i % 5),
      copies: 1,
      keywords: [],
      text: ''
    });
  }
  for (let i = 0; i < 100; i++) {
    cards.push({
      id: 'mass_mk_' + i,
      faction: 'manchukuo',
      pool: 'ally',
      allyPool: 'manchukuo',
      name: '批量伪军 ' + i,
      en: 'MASS MK ' + i,
      kind: 'unit',
      type: 'infantry',
      cost: 1 + (i % 4),
      attack: 1,
      defense: 1 + (i % 3),
      copies: 1,
      keywords: [],
      text: ''
    });
  }
  const result = DATA.registerCardPack({ id: 'mass-pack', name: '400 test', cards: cards }, { silent: true });
  assert.equal(result.ok, true);
  assert.equal(result.added, 300);
  assert.equal(DATA.cardPoolSize(), 349);
  assert.equal(DATA.getCards({ faction: 'japan', limit: 20 }).items.length, 20);
  assert.equal(DATA.getCards({ faction: 'japan', search: '批量日军 77' }).total, 1);

  const auto = DATA.autoBuildDeck('japan', 'manchukuo');
  assert.equal(auto.length, 39);
  assert.deepEqual(DATA.validateDeck(auto, 'japan', 'manchukuo', 'japan_cmd_1'), []);
  assert.equal(DATA.getDeckStats(auto).main, 29);
  assert.equal(DATA.getDeckStats(auto).ally, 10);
});
