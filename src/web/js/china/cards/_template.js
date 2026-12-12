/* 卡包模板（不会被加载，复制为 my-pack.js 后加入 manifest.js）
 *
 * 规则：
 * - id 全局唯一，建议加扩展前缀，如 jp41_/cn44_；
 * - 主国卡：faction 为 ccp/kmt/japan，pool:'main'；
 * - 盟国卡：pool:'ally'，allyPool 为 kmt/usa/soviet/manchukuo/germany 等；
 * - 新关键词先在 keywords 中声明，并在引擎里实现其效果；
 * - 卡包中的卡不会自动进入起始卡组；请用 decks 或 DATA.registerDeck 添加 39 张卡组。
 */
(function (root) {
  'use strict';
  root.ChinaCardPacks = root.ChinaCardPacks || [];
  root.ChinaCardPacks.push({
    id: 'example-pack-1941',
    name: '示例扩展：1941',
    version: '0.1',
    keywords: {
      // 示例：新关键词必须同时在 src/web/js/china/engine.js 中实现效果
      // fortify: { name: '固守', short: '固', desc: '...' }
    },
    cards: [
      {
        id: 'jp41_type99_infantry',
        faction: 'japan',
        pool: 'main',
        name: '九九式步兵',
        en: 'TYPE 99 INFANTRY',
        kind: 'unit',
        type: 'infantry',
        cost: 2,
        attack: 2,
        defense: 3,
        copies: 2,
        keywords: [],
        text: '示例扩展卡。'
      },
      {
        id: 'cn41_field_order',
        faction: 'kmt',
        pool: 'main',
        name: '战区命令',
        en: 'WAR ZONE ORDER',
        kind: 'order',
        type: 'order',
        cost: 2,
        copies: 1,
        effects: [{ kind: 'draw', amount: 1 }],
        text: '抽 1 张牌。'
      }
    ],
    decks: [
      // 可选：一张完整 39 张卡组的配方；不填则只进入卡池。
      // {
      //   id: 'jp41-starter',
      //   name: '1941 派遣军',
      //   faction: 'japan',
      //   ally: 'manchukuo',
      //   commander: 'japan_cmd_1',
      //   cards: [{ id: 'jp41_type99_infantry', copies: 2 }, ...]
      // }
    ]
  });
})(typeof window !== 'undefined' ? window : globalThis);
