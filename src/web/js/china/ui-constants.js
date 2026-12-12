/* 中国战场 UI 共享常量
 * 只放展示用常量，不依赖 DOM / 引擎状态，便于后续拆分 UI 模块。
 */
(function (root) {
  'use strict';

  var TYPE = {
    infantry: { name: '步兵', short: '步', icon: 'i-infantry' },
    cavalry: { name: '骑兵', short: '骑', icon: 'i-cavalry' },
    armor: { name: '装甲', short: '装', icon: 'i-tank' },
    artillery: { name: '炮兵', short: '炮', icon: 'i-artillery' },
    order: { name: '指令', short: '令', icon: 'i-order' }
  };

  var TERRAIN_ICON = {
    plain: 'i-plain', mountain: 'i-mountain', city: 'i-city',
    river: 'i-river', railway: 'i-rail', industrial: 'i-industry'
  };

  var EMBLEM_SVG = {
    star: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".45"/><path d="M20 3l5.2 11.6L38 16l-9.4 8.5 2.4 12L20 30.3 9 36.5l2.4-12L2 16l12.8-1.4z" fill="currentColor"/></svg>',
    sunburst: '<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="20" cy="20" r="15"/><g><path d="M20 5v8M20 27v8M5 20h8M27 20h8M9 9l5.5 5.5M25.5 25.5L31 31M31 9l-5.5 5.5M14.5 25.5L9 31"/></g></g><path d="M20 10l2.1 6.4 6.9.1-5.6 4 2.2 6.4-5.6-4.1-5.6 4.1 2.2-6.4-5.6-4 6.9-.1z" fill="currentColor"/></svg>',
    disc: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".7"/><circle cx="20" cy="20" r="8.5" fill="currentColor" opacity=".9"/><path d="M6 20h5M29 20h5M20 6v5M20 29v5" stroke="currentColor" stroke-width="1.8"/></svg>',
    wing: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 14l16 2-4 7-8-2-2 8 12 1 1 4-17-3z" fill="currentColor"/><path d="M35 14L19 16l4 7 8-2 2 8-12 1-1 4 17-3z" fill="currentColor" opacity=".65"/></svg>',
    shield: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3l14 5v12c0 9-6 14-14 17-8-3-14-8-14-17V8z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 11l3.5 7 7.5.8-5.5 5 1.5 7.3-7-3.9-7 3.9 1.5-7.3-5.5-5 7.5-.8z" fill="currentColor" opacity=".8"/></svg>',
    cross: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M16 3h8v13h13v8H24v13h-8V24H3v-8h13z" fill="currentColor"/></svg>'
  };

  root.ChinaUI = root.ChinaUI || {};
  root.ChinaUI.TYPE = TYPE;
  root.ChinaUI.TERRAIN_ICON = TERRAIN_ICON;
  root.ChinaUI.EMBLEM_SVG = EMBLEM_SVG;
})(typeof window !== 'undefined' ? window : globalThis);
