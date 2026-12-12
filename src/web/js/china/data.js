/* 烽火 · 中国战场 — 数据
 * 依据《中国抗战卡牌对战游戏 核心设计文档 v1.0》做的可玩纵切：
 * 三大主国 + 盟国、将领、地形、HQ 12、警戒区、预备→前线。
 * 视觉与卡牌内容为原创；未使用真实人物肖像或官方素材。
 */
(function (root, factory) {
  var DATA = factory();
  if (typeof module === 'object' && module.exports) module.exports = DATA;
  else root.ChinaData = DATA;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FACTION_ORDER = ['ccp', 'kmt', 'japan'];

  var FACTIONS = {
    ccp: {
      id: 'ccp',
      name: '中共',
      en: 'CCP FORCES',
      full: '八路军 · 新四军',
      color: '#9b3d32',
      dark: '#3d1f1a',
      accent: '#d2b477',
      emblem: 'star',
      style: '游击 · 地形 · 以弱胜强',
      motto: '到敌人后方去',
      description: '低费部队、潜伏与山地游击。用便宜的兵力反复消耗对手，把地形变成第二套卡组。',
      tips: '游击单位在山地 +1 攻击；潜伏单位出手前不能被攻击。',
      hqName: '延安总部',
      hqEn: 'YANAN HEADQUARTERS',
      allies: ['kmt', 'soviet'],
      commanders: ['ccp_cmd_1', 'ccp_cmd_2']
    },
    kmt: {
      id: 'kmt',
      name: '国军',
      en: 'NATIONALIST FORCES',
      full: '国民革命军',
      color: '#3f5c72',
      dark: '#1e303c',
      accent: '#cfbf96',
      emblem: 'sunburst',
      style: '正规军 · 工事 · 火力',
      motto: '以空间换时间',
      description: '中费硬单位、炮兵和防御体系。前期笨重，但守得住就有后期。',
      tips: '嘲讽单位会迫使敌方前线单位优先攻击它；炮兵攻击时不受反击。',
      hqName: '重庆统帅部',
      hqEn: 'CHONGQING COMMAND',
      allies: ['ccp', 'usa'],
      commanders: ['kmt_cmd_1', 'kmt_cmd_2']
    },
    japan: {
      id: 'japan',
      name: '日本',
      en: 'IMPERIAL FORCES',
      full: '中国派遣军',
      color: '#79503a',
      dark: '#342018',
      accent: '#d5b385',
      emblem: 'disc',
      style: '精锐 · 铁道 · 突击',
      motto: '速战速决',
      description: '单位素质高、冲锋和铁路机动强。补给线是优势，也是软肋。',
      tips: '冲锋单位可直接部署到前线；铁路单位推入铁路地形后仍可行动。',
      hqName: '派遣军总司令部',
      hqEn: 'EXPEDITIONARY COMMAND',
      allies: ['manchukuo', 'germany'],
      commanders: ['japan_cmd_1', 'japan_cmd_2']
    }
  };

  var ALLIES = {
    kmt: {
      id: 'kmt',
      name: '国军',
      en: 'NATIONALIST ALLY',
      color: '#3f5c72',
      accent: '#cfbf96',
      emblem: 'sunburst',
      style: '正规军 · 工事',
      description: '用中央军的硬单位和工事补足正面阵线。'
    },
    soviet: {
      id: 'soviet',
      name: '苏联',
      en: 'SOVIET VOLUNTEERS',
      color: '#8a3c35',
      accent: '#d1b47b',
      emblem: 'star',
      style: '志愿航空 · 轻装甲',
      description: '航空支援与 T-26 轻坦克，补上制空与突击。'
    },
    ccp: {
      id: 'ccp',
      name: '中共',
      en: 'CCP ALLY',
      color: '#9b3d32',
      accent: '#d2b477',
      emblem: 'star',
      style: '游击 · 破袭',
      description: '便宜的游击部队和破袭战术，适合牵制与补刀。'
    },
    usa: {
      id: 'usa',
      name: '美国',
      en: 'AMERICAN VOLUNTEERS',
      color: '#46657b',
      accent: '#d2be93',
      emblem: 'wing',
      style: '飞虎队 · 租借',
      description: '飞虎队空袭、美械步兵与租借物资，补足后期火力和手牌。'
    },
    manchukuo: {
      id: 'manchukuo',
      name: '满洲国军',
      en: 'MANCHUKUO FORCES',
      color: '#8a6c3e',
      accent: '#d6bd8d',
      emblem: 'shield',
      style: '铁路 · 傀儡 · 炮灰',
      description: '廉价守备部队与铁路警备队。没有日本正规军在场时，傀儡部队会损耗。'
    },
    germany: {
      id: 'germany',
      name: '德国',
      en: 'GERMAN ADVISORS',
      color: '#646b60',
      accent: '#d0c09b',
      emblem: 'cross',
      style: '顾问 · 重炮 · 装甲',
      description: '装备顾问与重型火炮，费用高但质量扎实。'
    }
  };

  var TERRAINS = {
    plain: {
      id: 'plain', name: '平原', short: '原',
      desc: '无额外效果。骑兵与装甲可以自由展开。'
    },
    mountain: {
      id: 'mountain', name: '山地', short: '山',
      desc: '步兵在此 +1 防御；游击单位在此 +1 攻击。'
    },
    city: {
      id: 'city', name: '城市', short: '城',
      desc: '位于此格的我方单位 +1 防御。城市是总部的最后屏障。'
    },
    river: {
      id: 'river', name: '河流', short: '河',
      desc: '从此格发起攻击时，攻击力 -1（最低 0）。'
    },
    railway: {
      id: 'railway', name: '铁路', short: '铁',
      desc: '铁路关键词单位推入此格时不消耗行动，可以继续攻击。'
    },
    industrial: {
      id: 'industrial', name: '工业区', short: '工',
      desc: '回合开始时，若你单独控制此格，获得 +1 指挥点。'
    }
  };

  var TERRAIN_POOL = ['plain', 'plain', 'mountain', 'city', 'river', 'railway', 'industrial'];

  var COMMANDERS = {
    ccp_cmd_1: {
      id: 'ccp_cmd_1',
      faction: 'ccp',
      name: '八路军副总指挥',
      en: 'DEPUTY COMMANDER',
      hqBonus: 1,
      passive: { type: 'keyword_attack', keyword: 'guerrilla', value: 1 },
      passiveText: '游击单位 +1 攻击。',
      description: '便宜、灵活，适合用游击队把山地变成火力点。',
      quote: '敌进我退，敌驻我扰。'
    },
    ccp_cmd_2: {
      id: 'ccp_cmd_2',
      faction: 'ccp',
      name: '山岳根据地司令',
      en: 'MOUNTAIN BASE COMMANDER',
      hqBonus: 2,
      passive: { type: 'keyword_defense', keyword: 'mountain', value: 1 },
      passiveText: '山地关键词单位 +1 防御。',
      description: '坚守山地根据地，拖长战线，等待敌人补给枯竭。',
      quote: '山高路远，正好打持久战。'
    },
    kmt_cmd_1: {
      id: 'kmt_cmd_1',
      faction: 'kmt',
      name: '中央军校校长',
      en: 'CENTRAL ACADEMY COMMANDER',
      hqBonus: 2,
      passive: { type: 'guard_defense', value: 1 },
      passiveText: '警戒区单位 +1 防御。',
      description: '正规军与工事体系，守住警戒区就能稳住总部。',
      quote: '阵地不失，则全局不崩。'
    },
    kmt_cmd_2: {
      id: 'kmt_cmd_2',
      faction: 'kmt',
      name: '第五战区司令',
      en: 'FIFTH WAR ZONE COMMANDER',
      hqBonus: 1,
      passive: { type: 'city_attack', value: 1 },
      passiveText: '位于城市地形的单位 +1 攻击。',
      description: '依托城市与交通线进行反击。巷战越打越强。',
      quote: '守住城，才守得住后方。'
    },
    japan_cmd_1: {
      id: 'japan_cmd_1',
      faction: 'japan',
      name: '派遣军总司令',
      en: 'EXPEDITIONARY COMMANDER',
      hqBonus: 1,
      passive: { type: 'keyword_attack', keyword: 'rail', value: 1 },
      passiveText: '铁路关键词单位 +1 攻击。',
      description: '铁路机动和快速增援，用移动速度压垮对手。',
      quote: '铁路所至，兵锋所向。'
    },
    japan_cmd_2: {
      id: 'japan_cmd_2',
      faction: 'japan',
      name: '关东军参谋长',
      en: 'KWANTUNG CHIEF OF STAFF',
      hqBonus: 2,
      passive: { type: 'keyword_attack', keyword: 'charge', value: 1 },
      passiveText: '冲锋单位 +1 攻击。',
      description: '集中精锐，以冲锋和火力在最短时间内解决战斗。',
      quote: '一击之下，不留第二回合。'
    }
  };

  var KEYWORDS = {
    charge: { name: '冲锋', short: '冲', desc: '可以直接部署到前线，并在部署当回合攻击。' },
    stealth: { name: '潜伏', short: '伏', desc: '无法被敌方单位选为目标，直到它发起攻击。进入警戒区时暴露。' },
    taunt: { name: '嘲讽', short: '嘲', desc: '位于前线时，敌方必须先攻击这个单位，才能攻击其他前线单位、警戒区或总部。' },
    bombard: { name: '炮击', short: '炮', desc: '发起攻击时不会受到反击伤害。' },
    guerrilla: { name: '游击', short: '游', desc: '位于山地时 +1 攻击。' },
    mountain: { name: '山地适应', short: '山', desc: '位于山地时额外获得 +1 防御。' },
    rail: { name: '铁路', short: '铁', desc: '推入铁路地形时，不消耗推进行动，可以继续攻击。' },
    puppet: { name: '傀儡补给', short: '傀', desc: '己方回合结束时，若场上没有非傀儡的日本单位，自身失去 1 防御。' }
  };

  var CARDS = {};

  function U(o) {
    return Object.assign({
      kind: 'unit',
      type: 'infantry',
      copies: 1,
      keywords: [],
      text: '',
      target: null
    }, o);
  }

  function O(o) {
    return Object.assign({
      kind: 'order',
      type: 'order',
      copies: 1,
      target: null,
      targetLabel: '',
      effects: [],
      text: ''
    }, o);
  }

  function add(card) {
    CARDS[card.id] = card;
  }

  /* ───────────────────────── 中共 · 主国 ───────────────────────── */
  add(U({
    id: 'ccp_militia', faction: 'ccp', pool: 'main', name: '民兵', en: 'MILITIA',
    type: 'infantry', cost: 1, attack: 1, defense: 1, copies: 4,
    keywords: ['guerrilla'],
    text: '游击：在山地时 +1 攻击。'
  }));
  add(U({
    id: 'ccp_eighth', faction: 'ccp', pool: 'main', name: '八路军战士', en: 'EIGHTH ROUTE ARMY',
    type: 'infantry', cost: 1, attack: 1, defense: 2, copies: 3,
    text: '便宜的基层连队。人少，但熟悉每一条山路。'
  }));
  add(U({
    id: 'ccp_guerrilla', faction: 'ccp', pool: 'main', name: '游击小队', en: 'GUERRILLA SQUAD',
    type: 'infantry', cost: 2, attack: 2, defense: 1, copies: 3,
    keywords: ['stealth'],
    text: '潜伏：出手前无法被敌方单位选为目标。'
  }));
  add(U({
    id: 'ccp_mountain', faction: 'ccp', pool: 'main', name: '山地连', en: 'MOUNTAIN COMPANY',
    type: 'infantry', cost: 3, attack: 2, defense: 3, copies: 3,
    keywords: ['mountain'],
    text: '山地适应：在山地时额外 +1 防御。'
  }));
  add(U({
    id: 'ccp_saboteur', faction: 'ccp', pool: 'main', name: '爆破组', en: 'DEMOLITION TEAM',
    type: 'infantry', cost: 2, attack: 2, defense: 1, copies: 3,
    onDeploy: [{ kind: 'damage', target: 'randomEnemyUnit', amount: 1 }],
    text: '部署：对一名随机敌方单位造成 1 点伤害。'
  }));
  add(U({
    id: 'ccp_cavalry', faction: 'ccp', pool: 'main', name: '骑兵侦察队', en: 'CAVALRY SCOUTS',
    type: 'cavalry', cost: 3, attack: 2, defense: 2, copies: 3,
    keywords: ['charge'],
    text: '冲锋：可以直接部署到前线，并在当回合攻击。'
  }));
  add(U({
    id: 'ccp_behind', faction: 'ccp', pool: 'main', name: '敌后武工队', en: 'BEHIND-LINES UNIT',
    type: 'infantry', cost: 3, attack: 3, defense: 2, copies: 3,
    keywords: ['stealth'],
    text: '潜伏。出现在敌人意想不到的地方。'
  }));
  add(O({
    id: 'ccp_ambush', faction: 'ccp', pool: 'main', name: '平型关伏击', en: 'PINGXINGGUAN AMBUSH',
    cost: 3, copies: 3, target: 'enemyUnit', targetLabel: '选择一名敌方单位',
    effects: [{ kind: 'damage', target: 'chosen', amount: 3 }],
    text: '对一名敌方单位造成 3 点伤害。'
  }));
  add(O({
    id: 'ccp_hundred', faction: 'ccp', pool: 'main', name: '百团大战', en: 'HUNDRED REGIMENTS',
    cost: 4, copies: 2,
    effects: [{ kind: 'buffAll', side: 'friendly', attack: 1, defense: 1 }],
    text: '所有友方单位获得 +1/+1。'
  }));
  add(O({
    id: 'ccp_support', faction: 'ccp', pool: 'main', name: '群众支援', en: 'POPULAR SUPPORT',
    cost: 2, copies: 2,
    effects: [
      { kind: 'draw', amount: 1 },
      { kind: 'healHQ', amount: 1 }
    ],
    text: '抽 1 张牌，己方总部恢复 1 点防御。'
  }));

  /* ───────────────────────── 国军 · 主国 ───────────────────────── */
  add(U({
    id: 'kmt_infantry', faction: 'kmt', pool: 'main', name: '中央军步兵', en: 'CENTRAL ARMY INFANTRY',
    type: 'infantry', cost: 2, attack: 2, defense: 2, copies: 4,
    text: '标准正规军步兵。装备不差，训练也还过得去。'
  }));
  add(U({
    id: 'kmt_tax', faction: 'kmt', pool: 'main', name: '税警总团', en: 'SALT GUARDS',
    type: 'infantry', cost: 3, attack: 2, defense: 4, copies: 3,
    keywords: ['taunt'],
    text: '嘲讽：敌方必须先攻击它，才能攻击其他前线目标和总部。'
  }));
  add(U({
    id: 'kmt_german', faction: 'kmt', pool: 'main', name: '德械师', en: 'GERMAN-EQUIPPED DIVISION',
    type: 'infantry', cost: 4, attack: 3, defense: 4, copies: 3,
    text: '中央军的精锐部队。正面阵线上的可靠支点。'
  }));
  add(U({
    id: 'kmt_atgun', faction: 'kmt', pool: 'main', name: '战防炮连', en: 'ANTI-TANK BATTERY',
    type: 'artillery', cost: 3, attack: 2, defense: 2, copies: 3,
    keywords: ['bombard'],
    text: '炮击：攻击时不受反击伤害。'
  }));
  add(U({
    id: 'kmt_howitzer', faction: 'kmt', pool: 'main', name: '山炮营', en: 'MOUNTAIN HOWITZER',
    type: 'artillery', cost: 4, attack: 3, defense: 2, copies: 3,
    keywords: ['bombard'],
    text: '炮击。火力压制是国军少有的确定性。'
  }));
  add(U({
    id: 'kmt_cavalry', faction: 'kmt', pool: 'main', name: '骑兵旅', en: 'CAVALRY BRIGADE',
    type: 'cavalry', cost: 3, attack: 3, defense: 2, copies: 3,
    keywords: ['charge'],
    text: '冲锋：可以直接部署到前线并当回合攻击。'
  }));
  add(U({
    id: 'kmt_death', faction: 'kmt', pool: 'main', name: '敢死队', en: 'DARE-TO-DIE SQUAD',
    type: 'infantry', cost: 2, attack: 2, defense: 1, copies: 3,
    keywords: ['charge'],
    text: '冲锋。打光最后一颗子弹，也要把阵地拿下来。'
  }));
  add(O({
    id: 'kmt_fortify', faction: 'kmt', pool: 'main', name: '碉堡工事', en: 'BUNKER WORKS',
    cost: 3, copies: 3, target: 'friendlyUnit', targetLabel: '选择一名友方单位',
    effects: [
      { kind: 'buff', target: 'chosen', attack: 0, defense: 3 },
      { kind: 'addKeyword', target: 'chosen', keyword: 'taunt' }
    ],
    text: '使一名友方单位获得 +0/+3 与嘲讽。'
  }));
  add(O({
    id: 'kmt_songhu', faction: 'kmt', pool: 'main', name: '淞沪会战', en: 'BATTLE OF SHANGHAI',
    cost: 4, copies: 2,
    effects: [{ kind: 'buffAll', side: 'friendly', attack: 1, defense: 1 }],
    text: '所有友方单位获得 +1/+1。'
  }));
  add(O({
    id: 'kmt_supply', faction: 'kmt', pool: 'main', name: '美械补给', en: 'AMERICAN SUPPLIES',
    cost: 3, copies: 2,
    effects: [{ kind: 'draw', amount: 2 }],
    text: '抽 2 张牌。'
  }));

  /* ───────────────────────── 日本 · 主国 ───────────────────────── */
  add(U({
    id: 'jp_infantry', faction: 'japan', pool: 'main', name: '派遣军步兵', en: 'EXPEDITIONARY INFANTRY',
    type: 'infantry', cost: 2, attack: 2, defense: 2, copies: 4,
    text: '训练有素的基层步兵。'
  }));
  add(U({
    id: 'jp_elite', faction: 'japan', pool: 'main', name: '关东军精锐', en: 'KWANTUNG ELITE',
    type: 'infantry', cost: 4, attack: 4, defense: 4, copies: 3,
    text: '精锐中的精锐。正面战斗能力极强。'
  }));
  add(U({
    id: 'jp_tank97', faction: 'japan', pool: 'main', name: '九七式战车', en: 'TYPE 97 CHI-HA',
    type: 'armor', cost: 4, attack: 3, defense: 4, copies: 3,
    text: '轻装甲、可靠、适合伴随步兵推进。'
  }));
  add(U({
    id: 'jp_brigade', faction: 'japan', pool: 'main', name: '独立混成旅团', en: 'INDEPENDENT MIXED BRIGADE',
    type: 'infantry', cost: 5, attack: 4, defense: 5, copies: 3,
    text: '合成化旅团。高费，但能同时承担进攻与守备。'
  }));
  add(U({
    id: 'jp_gun', faction: 'japan', pool: 'main', name: '山炮队', en: 'MOUNTAIN GUN BATTERY',
    type: 'artillery', cost: 3, attack: 2, defense: 3, copies: 3,
    keywords: ['bombard'],
    text: '炮击：攻击时不受反击伤害。'
  }));
  add(U({
    id: 'jp_rail', faction: 'japan', pool: 'main', name: '铁道机动队', en: 'RAILWAY MOBILE UNIT',
    type: 'infantry', cost: 2, attack: 2, defense: 1, copies: 3,
    keywords: ['rail'],
    text: '铁路：推入铁路地形后不消耗行动，可以继续攻击。'
  }));
  add(U({
    id: 'jp_marines', faction: 'japan', pool: 'main', name: '特别陆战队', en: 'SPECIAL NAVAL LANDING FORCE',
    type: 'infantry', cost: 3, attack: 3, defense: 2, copies: 3,
    keywords: ['charge'],
    text: '冲锋：可以直接部署到前线并当回合攻击。'
  }));
  add(O({
    id: 'jp_air', faction: 'japan', pool: 'main', name: '航空支援', en: 'AIR SUPPORT',
    cost: 3, copies: 3, target: 'enemyUnit', targetLabel: '选择一名敌方单位',
    effects: [{ kind: 'damage', target: 'chosen', amount: 3 }],
    text: '对一名敌方单位造成 3 点伤害。'
  }));
  add(O({
    id: 'jp_order', faction: 'japan', pool: 'main', name: '大本营令', en: 'GHQ ORDER',
    cost: 2, copies: 2,
    effects: [
      { kind: 'draw', amount: 1 },
      { kind: 'gainKredit', amount: 1 }
    ],
    text: '抽 1 张牌，获得 1 点指挥点。'
  }));
  add(O({
    id: 'jp_sweep', faction: 'japan', pool: 'main', name: '扫荡作战', en: 'SWEEP OPERATION',
    cost: 4, copies: 2,
    effects: [{ kind: 'damageAllFrontEnemies', amount: 2 }],
    text: '对所有敌方前线单位造成 2 点伤害。'
  }));

  /* ───────────────────────── 盟国卡池 ───────────────────────── */
  add(U({
    id: 'kmt_ally_infantry', faction: 'kmt', pool: 'ally', allyPool: 'kmt', name: '中央军援兵', en: 'CENTRAL ARMY REINFORCEMENTS',
    type: 'infantry', cost: 2, attack: 2, defense: 2, copies: 4,
    text: '来自正面战场的援军。'
  }));
  add(U({
    id: 'kmt_ally_gun', faction: 'kmt', pool: 'ally', allyPool: 'kmt', name: '山炮支援', en: 'MOUNTAIN GUN SUPPORT',
    type: 'artillery', cost: 3, attack: 2, defense: 2, copies: 3,
    keywords: ['bombard'],
    text: '炮击：攻击时不受反击。'
  }));
  add(O({
    id: 'kmt_ally_order', faction: 'kmt', pool: 'ally', allyPool: 'kmt', name: '统一战线', en: 'UNITED FRONT',
    cost: 2, copies: 3, target: 'friendlyUnit', targetLabel: '选择一名友方单位',
    effects: [
      { kind: 'buff', target: 'chosen', attack: 1, defense: 1 },
      { kind: 'addKeyword', target: 'chosen', keyword: 'taunt' }
    ],
    text: '使一名友方单位获得 +1/+1 与嘲讽。'
  }));

  add(O({
    id: 'soviet_ally_air', faction: 'soviet', pool: 'ally', allyPool: 'soviet', name: '志愿航空队', en: 'VOLUNTEER AIR GROUP',
    cost: 3, copies: 4, target: 'enemyUnit', targetLabel: '选择一名敌方单位',
    effects: [{ kind: 'damage', target: 'chosen', amount: 3 }],
    text: '对一名敌方单位造成 3 点伤害。'
  }));
  add(U({
    id: 'soviet_ally_t26', faction: 'soviet', pool: 'ally', allyPool: 'soviet', name: 'T-26 坦克', en: 'T-26 LIGHT TANK',
    type: 'armor', cost: 3, attack: 3, defense: 2, copies: 3,
    keywords: ['charge'],
    text: '冲锋：可以直接部署到前线并当回合攻击。'
  }));
  add(O({
    id: 'soviet_ally_aid', faction: 'soviet', pool: 'ally', allyPool: 'soviet', name: '国际援助', en: 'INTERNATIONAL AID',
    cost: 2, copies: 3,
    effects: [
      { kind: 'draw', amount: 1 },
      { kind: 'gainKredit', amount: 1 }
    ],
    text: '抽 1 张牌，获得 1 点指挥点。'
  }));

  add(U({
    id: 'ccp_ally_guerrilla', faction: 'ccp', pool: 'ally', allyPool: 'ccp', name: '游击队', en: 'GUERRILLA FIGHTERS',
    type: 'infantry', cost: 1, attack: 1, defense: 2, copies: 4,
    keywords: ['stealth'],
    text: '潜伏：出手前无法被敌方单位选为目标。'
  }));
  add(O({
    id: 'ccp_ally_sabotage', faction: 'ccp', pool: 'ally', allyPool: 'ccp', name: '破袭铁路', en: 'RAILWAY SABOTAGE',
    cost: 2, copies: 3, target: 'enemyUnit', targetLabel: '选择一名敌方单位',
    effects: [{ kind: 'damage', target: 'chosen', amount: 2 }],
    text: '对一名敌方单位造成 2 点伤害。'
  }));
  add(U({
    id: 'ccp_ally_mountain', faction: 'ccp', pool: 'ally', allyPool: 'ccp', name: '山地游击队', en: 'MOUNTAIN GUERRILLAS',
    type: 'infantry', cost: 3, attack: 2, defense: 3, copies: 3,
    keywords: ['guerrilla'],
    text: '游击：在山地时 +1 攻击。'
  }));

  add(O({
    id: 'usa_ally_air', faction: 'usa', pool: 'ally', allyPool: 'usa', name: '飞虎队空袭', en: 'FLYING TIGERS STRIKE',
    cost: 3, copies: 4, target: 'enemyUnit', targetLabel: '选择一名敌方单位',
    effects: [{ kind: 'damage', target: 'chosen', amount: 3 }],
    text: '对一名敌方单位造成 3 点伤害。'
  }));
  add(U({
    id: 'usa_ally_infantry', faction: 'usa', pool: 'ally', allyPool: 'usa', name: '美械步兵', en: 'AMERICAN-EQUIPPED INFANTRY',
    type: 'infantry', cost: 4, attack: 4, defense: 4, copies: 3,
    text: '装备了美式武器的精锐步兵。'
  }));
  add(O({
    id: 'usa_ally_lease', faction: 'usa', pool: 'ally', allyPool: 'usa', name: '租借物资', en: 'LEND-LEASE SUPPLIES',
    cost: 2, copies: 3,
    effects: [{ kind: 'draw', amount: 2 }],
    text: '抽 2 张牌。'
  }));

  add(U({
    id: 'mk_ally_infantry', faction: 'manchukuo', pool: 'ally', allyPool: 'manchukuo', name: '满洲国步兵', en: 'MANCHUKUO INFANTRY',
    type: 'infantry', cost: 1, attack: 1, defense: 1, copies: 4,
    keywords: ['puppet'],
    text: '傀儡补给：没有非傀儡日本单位在场时，回合结束失去 1 防御。'
  }));
  add(U({
    id: 'mk_ally_rail', faction: 'manchukuo', pool: 'ally', allyPool: 'manchukuo', name: '铁路警备队', en: 'RAILWAY GARRISON',
    type: 'infantry', cost: 2, attack: 1, defense: 3, copies: 3,
    keywords: ['puppet', 'rail'],
    text: '傀儡补给、铁路。'
  }));
  add(O({
    id: 'mk_ally_order', faction: 'manchukuo', pool: 'ally', allyPool: 'manchukuo', name: '协和动员', en: 'CONSCRIPTION DRIVE',
    cost: 3, copies: 3,
    effects: [{ kind: 'summon', tokenId: 'token_puppet_infantry', count: 2 }],
    text: '召唤 2 个 1/1 的傀儡步兵。'
  }));

  add(O({
    id: 'germany_ally_advisor', faction: 'germany', pool: 'ally', allyPool: 'germany', name: '德国顾问', en: 'GERMAN ADVISOR',
    cost: 2, copies: 4, target: 'friendlyUnit', targetLabel: '选择一名友方单位',
    effects: [{ kind: 'buff', target: 'chosen', attack: 2, defense: 1 }],
    text: '使一名友方单位获得 +2/+1。'
  }));
  add(U({
    id: 'germany_ally_88', faction: 'germany', pool: 'ally', allyPool: 'germany', name: '88 毫米炮', en: '88MM GUN',
    type: 'artillery', cost: 4, attack: 3, defense: 3, copies: 3,
    keywords: ['bombard'],
    text: '炮击：攻击时不受反击。'
  }));
  add(U({
    id: 'germany_ally_armor', faction: 'germany', pool: 'ally', allyPool: 'germany', name: '装甲顾问', en: 'ARMORED ADVISOR',
    type: 'armor', cost: 5, attack: 4, defense: 4, copies: 3,
    text: '重装顾问团。用钢铁和纪律补上日军的正面厚度。'
  }));

  var TOKENS = {
    token_puppet_infantry: {
      id: 'token_puppet_infantry',
      faction: 'manchukuo',
      name: '傀儡步兵',
      en: 'PUPPET INFANTRY',
      kind: 'unit',
      type: 'infantry',
      cost: 0,
      attack: 1,
      defense: 1,
      keywords: ['puppet'],
      text: '由协和动员征召的廉价炮灰。',
      token: true
    }
  };

  /* ───────────────────────── 卡池与索引 ─────────────────────────
   * 核心 48 张保持原样；扩展包通过 ChinaCardPacks 或 registerCardPack 合并。
   * CARDS 是卡池，STARTER_DECKS / DECKS 才是可抽取的 39 张卡组。
   * 这样增加 400 张卡时，不会把卡组自动撑成 400 张。
   */
  var CORE_IDS = Object.keys(CARDS);
  var CORE_CARDS = {};
  CORE_IDS.forEach(function (id) { CORE_CARDS[id] = CARDS[id]; if (CARDS[id]) CARDS[id].packId = 'core'; });

  var CARD_PACKS = [{ id: 'core', name: '核心卡池', cards: CORE_IDS.slice(), core: true }];
  var PACK_INDEX = { core: true };
  var CARD_INDEX = {};
  var CARD_LIST = [];
  var BY_FACTION = {};
  var BY_ALLY = {};
  var BY_TYPE = {};
  var BY_COST = {};
  var STARTER_DECKS = {};
  var DECKS = {};
  var DECK_SIZE = 39;
  var MAX_COPIES = 4;
  var CARD_TYPES = ['infantry', 'cavalry', 'armor', 'artillery', 'order'];

  function getCard(id) {
    return CARDS[id] || TOKENS[id] || null;
  }

  function getCommander(id) {
    return COMMANDERS[id] || null;
  }

  function rebuildIndexes() {
    CARD_INDEX = {};
    CARD_LIST = [];
    BY_FACTION = {};
    BY_ALLY = {};
    BY_TYPE = {};
    BY_COST = {};
    Object.keys(CARDS).forEach(function (id) {
      var c = CARDS[id];
      if (!c || c.token) return;
      CARD_INDEX[id] = c;
      CARD_LIST.push(c);
      if (!BY_FACTION[c.faction]) BY_FACTION[c.faction] = [];
      BY_FACTION[c.faction].push(c);
      if (c.pool === 'ally') {
        if (!BY_ALLY[c.allyPool]) BY_ALLY[c.allyPool] = [];
        BY_ALLY[c.allyPool].push(c);
      }
      if (!BY_TYPE[c.type]) BY_TYPE[c.type] = [];
      BY_TYPE[c.type].push(c);
      if (!BY_COST[c.cost]) BY_COST[c.cost] = [];
      BY_COST[c.cost].push(c);
    });
    CARD_LIST.sort(function (a, b) {
      if (a.faction !== b.faction) return String(a.faction).localeCompare(String(b.faction));
      if (a.cost !== b.cost) return a.cost - b.cost;
      return String(a.id).localeCompare(String(b.id));
    });
  }

  function cardsForFaction(faction) {
    return (BY_FACTION[faction] || []).filter(function (c) { return c.pool === 'main'; });
  }

  function cardsForAlly(allyId) {
    return (BY_ALLY[allyId] || []).filter(function (c) { return c.pool === 'ally'; });
  }

  function cardPoolSize() {
    return CARD_LIST.length;
  }

  function getCards(filter) {
    filter = filter || {};
    var out = CARD_LIST.filter(function (c) {
      if (filter.faction && c.faction !== filter.faction) return false;
      if (filter.ally && (c.pool !== 'ally' || c.allyPool !== filter.ally)) return false;
      if (filter.pool && c.pool !== filter.pool) return false;
      if (filter.type && c.type !== filter.type) return false;
      if (filter.keyword && c.keywords.indexOf(filter.keyword) === -1) return false;
      if (filter.costMin != null && c.cost < filter.costMin) return false;
      if (filter.costMax != null && c.cost > filter.costMax) return false;
      if (filter.packId && c.packId !== filter.packId) return false;
      if (filter.search) {
        var q = String(filter.search).toLowerCase();
        if (String(c.name).toLowerCase().indexOf(q) === -1 &&
            String(c.en).toLowerCase().indexOf(q) === -1 &&
            String(c.id).toLowerCase().indexOf(q) === -1) return false;
      }
      return true;
    });
    var sortBy = filter.sort || 'cost';
    out.sort(function (a, b) {
      if (sortBy === 'name') return String(a.name).localeCompare(String(b.name));
      if (sortBy === 'faction') return String(a.faction).localeCompare(String(b.faction)) || a.cost - b.cost;
      return a.cost - b.cost || String(a.id).localeCompare(String(b.id));
    });
    var total = out.length;
    var offset = Math.max(0, Number(filter.offset) || 0);
    var limit = filter.limit == null ? total : Math.max(0, Number(filter.limit) || 0);
    return { total: total, offset: offset, items: out.slice(offset, offset + limit) };
  }

  function normalizeCard(raw, packId) {
    if (!raw) return null;
    var c = Object.assign({}, raw);
    c.id = String(raw.id || '').trim();
    c.packId = raw.packId || packId || 'custom';
    c.kind = raw.kind || (raw.attack != null || raw.defense != null ? 'unit' : 'order');
    c.type = raw.type || (c.kind === 'order' ? 'order' : 'infantry');
    c.pool = raw.pool || (FACTIONS[c.faction] ? 'main' : 'ally');
    if (c.pool === 'ally') c.allyPool = raw.allyPool || c.faction;
    c.copies = Math.max(1, Math.min(MAX_COPIES, Number(raw.copies) || 1));
    c.keywords = Array.isArray(raw.keywords) ? raw.keywords.slice() : [];
    c.effects = Array.isArray(raw.effects) ? raw.effects.slice() : [];
    c.text = raw.text || '';
    c.target = raw.target || null;
    c.targetLabel = raw.targetLabel || '';
    return c;
  }

  function validateCardDefinition(c) {
    var errors = [];
    if (!c.id) errors.push('缺少 id');
    if (!c.name || !c.en) errors.push('缺少中文/英文名');
    if (c.pool !== 'main' && c.pool !== 'ally') errors.push('pool 必须是 main 或 ally');
    if (c.pool === 'ally') {
      if (!ALLIES[c.faction]) errors.push('盟国阵营不存在: ' + c.faction);
      if (!ALLIES[c.allyPool]) errors.push('allyPool 不存在: ' + c.allyPool);
    } else if (FACTION_ORDER.indexOf(c.faction) === -1) {
      errors.push('主国阵营不存在: ' + c.faction);
    }
    if (CARD_TYPES.indexOf(c.type) === -1) errors.push('未知兵种/类型: ' + c.type);
    if (typeof c.cost !== 'number' || c.cost < 0 || c.cost > 12) errors.push('cost 必须是 0-12');
    if (c.kind === 'unit') {
      if (c.type === 'order') errors.push('单位卡不能使用 order 类型');
      if (typeof c.attack !== 'number' || typeof c.defense !== 'number') errors.push('单位缺少 attack/defense');
      if (c.attack < 0 || c.defense < 0) errors.push('attack/defense 不能为负');
    } else if (c.kind === 'order') {
      if (c.type !== 'order') errors.push('指令卡 type 必须是 order');
      if (!Array.isArray(c.effects)) errors.push('指令卡缺少 effects 数组');
    } else {
      errors.push('未知卡牌种类: ' + c.kind);
    }
    c.keywords.forEach(function (k) {
      if (!KEYWORDS[k]) errors.push('未知关键词: ' + k);
    });
    if (c.copies < 1 || c.copies > MAX_COPIES) errors.push('copies 必须在 1-' + MAX_COPIES);
    return errors;
  }

  /* 扩展包格式：
   * { id, name, keywords?, tokens?, cards:[...], decks?:[...] }
   * cards 可以是数组，也可以是 { id: card } 对象。
   */
  function registerCardPack(pack, options) {
    options = options || {};
    var result = { ok: false, id: pack && pack.id, added: 0, decks: 0, errors: [], warnings: [] };
    if (!pack || !pack.id) {
      result.errors.push('扩展包缺少 id');
      return result;
    }
    if (PACK_INDEX[pack.id] && !options.allowDuplicate) {
      result.errors.push('扩展包已存在: ' + pack.id);
      return result;
    }
    if (pack.keywords) {
      Object.keys(pack.keywords).forEach(function (k) {
        if (!KEYWORDS[k]) KEYWORDS[k] = pack.keywords[k];
      });
    }
    if (pack.tokens) {
      Object.keys(pack.tokens).forEach(function (id) {
        if (TOKENS[id]) { result.warnings.push('token 已存在，跳过: ' + id); return; }
        var t = Object.assign({}, pack.tokens[id]);
        t.token = true;
        t.packId = pack.id;
        TOKENS[id] = t;
      });
    }
    var rawCards = Array.isArray(pack.cards) ? pack.cards :
      Object.keys(pack.cards || {}).map(function (id) { return Object.assign({ id: id }, pack.cards[id]); });
    rawCards.forEach(function (raw) {
      var c = normalizeCard(raw, pack.id);
      if (!c) { result.errors.push('空卡牌定义'); return; }
      if (CARDS[c.id] || TOKENS[c.id]) {
        result.errors.push('卡牌 id 重复: ' + c.id);
        return;
      }
      var errs = validateCardDefinition(c);
      if (errs.length) {
        result.errors.push(c.id + ': ' + errs.join('; '));
        return;
      }
      CARDS[c.id] = c;
      result.added += 1;
    });
    (pack.decks || []).forEach(function (recipe) {
      var r = registerDeck(recipe, { silent: true, packId: pack.id });
      if (r.ok) result.decks += 1;
      else result.errors.push('卡组 ' + (recipe.id || '?') + ': ' + r.errors.join('; '));
    });
    if (!PACK_INDEX[pack.id]) {
      CARD_PACKS.push({
        id: pack.id,
        name: pack.name || pack.id,
        cards: rawCards.map(function (c) { return c.id; }),
        version: pack.version || '',
        author: pack.author || ''
      });
      PACK_INDEX[pack.id] = true;
    }
    rebuildIndexes();
    result.ok = result.added > 0 || result.decks > 0;
    if (!options.silent) {
      if (result.ok) console.info('[ChinaData] pack ' + pack.id + ': +' + result.added + ' cards, +' + result.decks + ' decks');
      if (result.errors.length) console.warn('[ChinaData] pack ' + pack.id + ' errors', result.errors);
    }
    return result;
  }

  function expandDeckCards(entries) {
    var list = [];
    (entries || []).forEach(function (entry) {
      if (typeof entry === 'string') {
        list.push(entry);
      } else if (entry && entry.id) {
        var n = Math.max(1, Math.min(MAX_COPIES, Number(entry.copies || entry.count || 1)));
        for (var i = 0; i < n; i++) list.push(entry.id);
      }
    });
    return list;
  }

  function validateDeck(deck, faction, ally, commander) {
    var errors = [];
    var list;
    var meta;
    if (typeof deck === 'string') {
      meta = DECKS[deck];
      if (!meta) return ['卡组不存在: ' + deck];
      list = meta.cards;
      faction = faction || meta.faction;
      ally = ally || meta.ally;
      commander = commander || meta.commander;
    } else if (deck && Array.isArray(deck.cards)) {
      meta = deck;
      list = deck.cards;
      faction = faction || deck.faction;
      ally = ally || deck.ally;
      commander = commander || deck.commander;
    } else if (Array.isArray(deck)) {
      list = deck;
    } else {
      return ['无效卡组'];
    }
    if (FACTION_ORDER.indexOf(faction) === -1) errors.push('卡组主国无效');
    if (ally && (!ALLIES[ally] || (FACTIONS[faction] && FACTIONS[faction].allies.indexOf(ally) === -1))) {
      errors.push('盟国不适用于该主国: ' + ally);
    }
    if (list.length !== DECK_SIZE) errors.push('卡组数量为 ' + list.length + '（预期 ' + DECK_SIZE + '）');
    var counts = {};
    var mainCount = 0;
    var allyCount = 0;
    list.forEach(function (id) {
      var c = CARDS[id];
      if (!c || c.token) { errors.push('卡组包含无效/衍生物卡: ' + id); return; }
      counts[id] = (counts[id] || 0) + 1;
      if (counts[id] > MAX_COPIES) errors.push(id + ' 超过 ' + MAX_COPIES + ' 张上限');
      if (c.pool === 'main') {
        if (c.faction !== faction) errors.push(id + ' 不属于主国');
        mainCount += 1;
      } else if (c.pool === 'ally') {
        if (!ally || c.allyPool !== ally) errors.push(id + ' 不属于盟国 ' + ally);
        allyCount += 1;
      } else {
        errors.push(id + ' pool 无效');
      }
    });
    if (mainCount !== 29) errors.push('主国牌为 ' + mainCount + '（预期 29）');
    if (allyCount !== 10) errors.push('盟国牌为 ' + allyCount + '（预期 10）');
    if (commander) {
      var cmd = COMMANDERS[commander];
      if (!cmd) errors.push('将领不存在: ' + commander);
      else if (cmd.faction !== faction) errors.push('将领阵营不匹配');
    }
    return errors;
  }

  function registerDeck(recipe, options) {
    options = options || {};
    if (!recipe || !recipe.id) return { ok: false, errors: ['卡组缺少 id'] };
    if (DECKS[recipe.id] && !options.replace) return { ok: false, errors: ['卡组 id 重复: ' + recipe.id] };
    var deck = {
      id: recipe.id,
      name: recipe.name || recipe.id,
      faction: recipe.faction,
      ally: recipe.ally || null,
      commander: recipe.commander || null,
      cards: expandDeckCards(recipe.cards || recipe.cardIds || []),
      packId: recipe.packId || options.packId || 'custom',
      starter: !!recipe.starter,
      description: recipe.description || ''
    };
    var errs = validateDeck(deck, deck.faction, deck.ally, deck.commander);
    if (errs.length) {
      if (!options.silent) console.warn('[ChinaData] deck ' + recipe.id + ' invalid', errs);
      return { ok: false, errors: errs };
    }
    DECKS[deck.id] = deck;
    if (deck.starter) STARTER_DECKS[deck.faction + ':' + deck.ally] = deck.id;
    return { ok: true, deck: deck };
  }

  function buildStarterDecks() {
    FACTION_ORDER.forEach(function (f) {
      FACTIONS[f].allies.forEach(function (a) {
        var entries = [];
        CORE_IDS.forEach(function (id) {
          var c = CORE_CARDS[id];
          if (!c || c.token) return;
          if ((c.pool === 'main' && c.faction === f) ||
              (c.pool === 'ally' && c.allyPool === a)) {
            entries.push({ id: id, copies: c.copies });
          }
        });
        registerDeck({
          id: 'starter-' + f + '-' + a,
          name: FACTIONS[f].name + ' / ' + ALLIES[a].name,
          faction: f,
          ally: a,
          commander: FACTIONS[f].commanders[0],
          cards: entries,
          starter: true,
          description: '核心起始卡组'
        }, { silent: true });
      });
    });
  }

  function autoBuildDeck(faction, ally, options) {
    options = options || {};
    var maxCopies = Math.max(1, Math.min(MAX_COPIES, options.maxCopies || 4));
    function pick(pool, target) {
      var sorted = pool.filter(function (c) { return !c.token; }).slice();
      sorted.sort(function (a, b) { return a.cost - b.cost || String(a.id).localeCompare(String(b.id)); });
      // Take a focused slice (about 15 cards for 29 slots) and duplicate it,
      // instead of putting 29 different one-of cards into every auto deck.
      var focus = sorted.slice(0, Math.max(8, Math.ceil(target / 2)));
      var out = [];
      for (var copy = 1; copy <= maxCopies && out.length < target; copy++) {
        for (var i = 0; i < focus.length && out.length < target; i++) out.push(focus[i].id);
      }
      return out;
    }
    var main = pick(cardsForFaction(faction), 29);
    var allyCards = pick(cardsForAlly(ally), 10);
    return main.concat(allyCards);
  }

  function buildDeck(faction, ally, options) {
    options = options || {};
    var deck = null;
    if (options.recipe) {
      var temp = {
        id: options.recipe.id || ('inline-' + faction + '-' + ally),
        name: options.recipe.name || 'Inline Deck',
        faction: faction,
        ally: ally,
        commander: options.recipe.commander || null,
        cards: expandDeckCards(options.recipe.cards || options.recipe.cardIds || []),
        packId: 'inline'
      };
      if (!validateDeck(temp, faction, ally, temp.commander).length) deck = temp;
    } else if (options.deckId) {
      deck = DECKS[options.deckId] || null;
    }
    if (!deck) {
      var starterId = STARTER_DECKS[faction + ':' + ally];
      deck = starterId ? DECKS[starterId] : null;
    }
    if (!deck) return autoBuildDeck(faction, ally, options);
    var errors = validateDeck(deck, faction, ally);
    if (errors.length) {
      if (options.strict) throw new Error('Invalid deck: ' + errors.join('; '));
      return autoBuildDeck(faction, ally, options);
    }
    return deck.cards.slice();
  }

  function getDeckStats(deck) {
    var list = typeof deck === 'string' ? (DECKS[deck] || {}).cards : (deck && deck.cards ? deck.cards : deck);
    list = Array.isArray(list) ? list : [];
    var stats = { total: list.length, main: 0, ally: 0, unique: 0, curve: {} };
    var seen = {};
    list.forEach(function (id) {
      var c = CARDS[id];
      if (!c) return;
      if (!seen[id]) { seen[id] = true; stats.unique += 1; }
      if (c.pool === 'main') stats.main += 1;
      if (c.pool === 'ally') stats.ally += 1;
      stats.curve[c.cost] = (stats.curve[c.cost] || 0) + 1;
    });
    return stats;
  }

  function listDecks(faction, ally) {
    return Object.keys(DECKS).map(function (id) { return DECKS[id]; }).filter(function (d) {
      return (!faction || d.faction === faction) && (!ally || d.ally === ally);
    }).sort(function (a, b) {
      if (a.starter !== b.starter) return a.starter ? -1 : 1;
      return String(a.name).localeCompare(String(b.name));
    });
  }

  function validate() {
    var errors = [];
    FACTION_ORDER.forEach(function (f) {
      var main = CORE_IDS.map(function (id) { return CORE_CARDS[id]; }).filter(function (c) {
        return c.faction === f && c.pool === 'main';
      });
      var total = 0;
      if (main.length !== 10) errors.push(f + ' 主国卡牌数量为 ' + main.length + '（预期 10）');
      main.forEach(function (c) { total += c.copies; });
      if (total !== 29) errors.push(f + ' 主国可抽牌数量为 ' + total + '（预期 29）');
      FACTIONS[f].allies.forEach(function (a) {
        var allyCards = CORE_IDS.map(function (id) { return CORE_CARDS[id]; }).filter(function (c) {
          return c.pool === 'ally' && c.allyPool === a;
        });
        var at = 0;
        if (allyCards.length !== 3) errors.push(f + '/' + a + ' 盟国卡牌数量为 ' + allyCards.length + '（预期 3）');
        allyCards.forEach(function (c) { at += c.copies; });
        if (at !== 10) errors.push(f + '/' + a + ' 盟国可抽牌数量为 ' + at + '（预期 10）');
      });
      FACTIONS[f].commanders.forEach(function (id) {
        var c = COMMANDERS[id];
        if (!c) errors.push(f + ' 缺少将领 ' + id);
        else if (c.faction !== f) errors.push(id + ' 将领阵营不匹配');
      });
    });
    Object.keys(CARDS).forEach(function (id) {
      var c = CARDS[id];
      if (!c.name || !c.en) errors.push(id + ' 缺少名称');
      if (c.kind === 'unit' && (typeof c.attack !== 'number' || typeof c.defense !== 'number')) {
        errors.push(id + ' 缺少攻防');
      }
    });
    Object.keys(DECKS).forEach(function (id) {
      var d = DECKS[id];
      var errs = validateDeck(d, d.faction, d.ally, d.commander);
      if (errs.length) errors.push('卡组 ' + id + ': ' + errs.join('; '));
    });
    return errors;
  }

  /* 初始化索引和核心起始卡组；扩展包必须在 china-data.js 之前压入
   * window.ChinaCardPacks，或在运行时调用 registerCardPack。 */
  rebuildIndexes();
  buildStarterDecks();
  var pendingPacks = (typeof globalThis !== 'undefined' && globalThis.ChinaCardPacks) || [];
  pendingPacks.forEach(function (pack) {
    var r = registerCardPack(pack, { silent: true });
    if (!r.ok && typeof console !== 'undefined') console.warn('[ChinaData] pack failed:', r.id, r.errors);
  });
  rebuildIndexes();

  return {
    FACTION_ORDER: FACTION_ORDER,
    FACTIONS: FACTIONS,
    ALLIES: ALLIES,
    COMMANDERS: COMMANDERS,
    TERRAINS: TERRAINS,
    TERRAIN_POOL: TERRAIN_POOL,
    KEYWORDS: KEYWORDS,
    CARDS: CARDS,
    TOKENS: TOKENS,
    CARD_PACKS: CARD_PACKS,
    CARD_INDEX: CARD_INDEX,
    CARD_LIST: CARD_LIST,
    DECKS: DECKS,
    STARTER_DECKS: STARTER_DECKS,
    DECK_SIZE: DECK_SIZE,
    MAX_COPIES: MAX_COPIES,
    getCard: getCard,
    getCommander: getCommander,
    cardsForFaction: cardsForFaction,
    cardsForAlly: cardsForAlly,
    cardPoolSize: cardPoolSize,
    getCards: getCards,
    buildDeck: buildDeck,
    autoBuildDeck: autoBuildDeck,
    validateDeck: validateDeck,
    getDeckStats: getDeckStats,
    listDecks: listDecks,
    registerDeck: registerDeck,
    registerCardPack: registerCardPack,
    validate: validate
  };
});
