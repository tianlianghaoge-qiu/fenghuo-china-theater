/* FRONTLINE — 卡牌数据
 * 原创项目：机制致敬 KARDS，卡图为纯 CSS/SVG 绘制，无官方素材。
 * 数据结构保持轻量，方便引擎与 UI 共用。
 */
(function (root, factory) {
  var DATA = factory();
  if (typeof module === 'object' && module.exports) module.exports = DATA;
  else root.KardsData = DATA;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var NATION_ORDER = ['germany', 'ussr', 'usa', 'uk', 'japan'];

  var NATIONS = {
    germany: {
      id: 'germany',
      name: '德国',
      en: 'GERMANY',
      motto: '装甲洪流 · 闪电战',
      style: '闪击与坦克节奏',
      color: '#6f7567',
      dark: '#343a31',
      accent: '#c6b17c',
      emblem: 'cross',
      hqName: '柏林指挥部',
      hqEn: 'BERLIN COMMAND',
      description: '以闪击单位抢占前线，用坦克和俯冲轰炸把优势滚成胜势。',
      tips: '抢下前线后，用坦克连续移动与攻击；88 炮能惩罚敌方飞机和坦克。'
    },
    ussr: {
      id: 'ussr',
      name: '苏联',
      en: 'SOVIET UNION',
      motto: '钢铁意志 · 人海',
      style: '动员与数量优势',
      color: '#8c4037',
      dark: '#48231f',
      accent: '#d0b274',
      emblem: 'star_red',
      hqName: '莫斯科指挥部',
      hqEn: 'MOSCOW COMMAND',
      description: '用低费步兵铺满支援阵线，以动员成长和卫国战争消耗对手。',
      tips: '轻步兵和决不投降适合铺场；为了祖国可以把人海变成真正的威胁。'
    },
    usa: {
      id: 'usa',
      name: '美国',
      en: 'UNITED STATES',
      motto: '民主兵工厂 · 制空',
      style: '跳费与空中力量',
      color: '#42637a',
      dark: '#23333f',
      accent: '#d5b273',
      emblem: 'star_blue',
      hqName: '华盛顿指挥部',
      hqEn: 'WASHINGTON COMMAND',
      description: '前期用战争机器跳费，中后期用轰炸机与资源优势压垮对手。',
      tips: '战争债券和战争机器能突破 12 点指挥点上限；保留行动费用给飞机。'
    },
    uk: {
      id: 'uk',
      name: '英国',
      en: 'UNITED KINGDOM',
      motto: '坚守防线 · 皇家空军',
      style: '守护、回复与空优',
      color: '#57634b',
      dark: '#2d3428',
      accent: '#cec09a',
      emblem: 'roundel',
      hqName: '伦敦指挥部',
      hqEn: 'LONDON COMMAND',
      description: '用守护单位保护总部，靠要塞化和皇家空军把比赛拖入后期。',
      tips: '守护只保护相邻单位；把守护放在 HQ 旁能保护总部。空军可越过前线。'
    },
    japan: {
      id: 'japan',
      name: '日本',
      en: 'JAPAN',
      motto: '玉碎突击 · 速攻',
      style: '闪击、直伤与破灭',
      color: '#8d4d43',
      dark: '#462620',
      accent: '#dac59d',
      emblem: 'sun',
      hqName: '东京指挥部',
      hqEn: 'TOKYO COMMAND',
      description: '以低费闪击部队和直伤指令抢血，用破灭效果在交换中赚取节奏。',
      tips: '秋田联队被击毁时也会造成伤害；尽快把对手总部压到斩杀线。'
    }
  };

  var KEYWORDS = {
    blitz: {
      name: '闪击',
      short: '闪',
      icon: 'bolt',
      desc: '部署当回合即可移动或攻击。'
    },
    guard: {
      name: '守护',
      short: '守',
      icon: 'shield',
      desc: '保护相邻的非守护友方单位和总部。炮兵与轰炸机无视守护。'
    },
    smoke: {
      name: '烟幕',
      short: '烟',
      icon: 'smoke',
      desc: '此单位移动或攻击之前，无法被敌方单位攻击。'
    },
    ambush: {
      name: '伏击',
      short: '伏',
      icon: 'ambush',
      desc: '每回合第一次被攻击时，先手造成反击伤害。'
    },
    alpine: {
      name: '山地',
      short: '山',
      icon: 'mountain',
      desc: '每有一个其他友方山地单位，便获得 +1/+1。'
    },
    fury: {
      name: '奋战',
      short: '奋',
      icon: 'fury',
      desc: '每回合可以攻击两次。'
    },
    mobilize: {
      name: '动员',
      short: '动',
      icon: 'mobilize',
      desc: '每个己方回合开始时获得 +1/+1；受到伤害后失去动员。'
    },
    frontline_hunter: {
      name: '前线猎手',
      short: '猎',
      icon: 'crosshair',
      desc: '攻击位于前线的单位时，造成双倍伤害。'
    },
    flak: {
      name: '重型防空',
      short: '空',
      icon: 'flak',
      desc: '攻击战斗机、轰炸机和坦克时，造成双倍伤害。'
    },
    death_blow: {
      name: '玉碎',
      short: '碎',
      icon: 'skull',
      desc: '被摧毁时，对敌方总部造成 2 点伤害。'
    }
  };

  function U(o) {
    return Object.assign({
      kind: 'unit',
      type: 'infantry',
      op: 1,
      copies: 2,
      keywords: [],
      armor: 0,
      text: '',
      target: null
    }, o);
  }

  function O(o) {
    return Object.assign({
      kind: 'order',
      type: 'order',
      copies: 2,
      target: null,
      targetLabel: '',
      text: ''
    }, o);
  }

  var CARDS = {};

  function add(card) {
    CARDS[card.id] = card;
  }

  /* ────────────────────────────── 德国 ────────────────────────────── */
  add(U({
    id: 'ger_rifle', nation: 'germany', name: '第7步兵团', en: '7TH RIFLE REGIMENT',
    type: 'infantry', cost: 1, op: 1, attack: 1, defense: 2, copies: 4,
    text: '战争初期德军最普通的步兵骨干。便宜、可靠，用来填补阵线。'
  }));
  add(U({
    id: 'ger_grenadier', nation: 'germany', name: '国民掷弹兵', en: 'VOLKSGRENADIER',
    type: 'infantry', cost: 2, op: 1, attack: 1, defense: 3, copies: 3,
    keywords: ['guard'],
    text: '部署在总部旁时，可以为总部挡住除炮兵和轰炸机之外的火力。'
  }));
  add(U({
    id: 'ger_panzer2', nation: 'germany', name: '二号坦克 C 型', en: 'PANZER II C',
    type: 'tank', cost: 2, op: 1, attack: 2, defense: 2, copies: 3,
    keywords: ['blitz'],
    text: '廉价的闪击坦克，适合第一时间压到前线。'
  }));
  add(U({
    id: 'ger_fallschirm', nation: 'germany', name: '第1伞兵团', en: '1ST FALLSCHIRMJÄGER',
    type: 'infantry', cost: 3, op: 1, attack: 3, defense: 2, copies: 3,
    keywords: ['blitz'],
    text: '空降部队：落地即可行动，但身板很薄。'
  }));
  add(U({
    id: 'ger_panzer3', nation: 'germany', name: '三号坦克 J 型', en: 'PANZER III J',
    type: 'tank', cost: 3, op: 2, attack: 3, defense: 3, copies: 3,
    text: '可靠的中型坦克。坦克可以在一回合内先移动、再攻击。'
  }));
  add(U({
    id: 'ger_stuka', nation: 'germany', name: 'Ju 87 斯图卡', en: 'JU 87 STUKA',
    type: 'bomber', cost: 3, op: 2, attack: 3, defense: 2, copies: 2,
    onDeploy: [{ kind: 'damage', target: 'randomEnemyUnit', amount: 2 }],
    text: '部署：对一名随机敌方单位造成 2 点伤害。'
  }));
  add(U({
    id: 'ger_panzer4', nation: 'germany', name: '四号坦克 F2 型', en: 'PANZER IV F2',
    type: 'tank', cost: 4, op: 2, attack: 4, defense: 4, copies: 2,
    keywords: ['blitz'],
    text: '中期装甲核心，闪击上线后能立即对敌方支援阵线施压。'
  }));
  add(U({
    id: 'ger_nebel', nation: 'germany', name: '42 型火箭炮', en: 'NEBELWERFER 42',
    type: 'artillery', cost: 4, op: 2, attack: 2, defense: 2, copies: 2,
    onDeploy: [{ kind: 'damageAllEnemies', amount: 1 }],
    text: '部署：对所有敌方单位造成 1 点伤害。炮兵攻击时不受反击。'
  }));
  add(U({
    id: 'ger_flak88', nation: 'germany', name: '88 毫米高射炮', en: '8.8CM FLAK 36',
    type: 'artillery', cost: 5, op: 2, attack: 3, defense: 4, copies: 2,
    keywords: ['ambush', 'flak'],
    text: '对空、对坦克的万能火炮。伏击让它被攻击时也能先手还击。'
  }));
  add(U({
    id: 'ger_panther', nation: 'germany', name: '豹式坦克 A 型', en: 'PANTHER A',
    type: 'tank', cost: 6, op: 2, attack: 5, defense: 4, copies: 1,
    keywords: ['blitz'],
    text: '后期闪击坦克，上场即可抢线或换掉关键目标。'
  }));
  add(U({
    id: 'ger_tiger', nation: 'germany', name: '虎式坦克 E 型', en: 'TIGER I E',
    type: 'tank', cost: 7, op: 3, attack: 6, defense: 5, copies: 1,
    armor: 2,
    text: '重甲 2：受到的战斗伤害减少 2 点。高行动费是它唯一的负担。'
  }));
  add(O({
    id: 'ger_iron_cross', nation: 'germany', name: '铁十字', en: 'IRON CROSS',
    cost: 2, copies: 4, target: 'friendlyUnit', targetLabel: '选择一名友方单位',
    effects: [{ kind: 'buff', target: 'chosen', attack: 2, defense: 2 }],
    text: '使一名友方单位获得 +2/+2。'
  }));
  add(O({
    id: 'ger_blitzkrieg', nation: 'germany', name: '闪电战', en: 'BLITZKRIEG',
    cost: 3, copies: 2,
    effects: [
      { kind: 'buffAllUnits', side: 'friendly', filter: 'ground', attack: 1, defense: 1 },
      { kind: 'grantKeywordAll', side: 'friendly', filter: 'ground', keyword: 'blitz', temp: true }
    ],
    text: '所有友方地面单位获得 +1/+1 与闪击（本回合）。'
  }));
  add(O({
    id: 'ger_tactical', nation: 'germany', name: '战术打击', en: 'TACTICAL STRIKE',
    cost: 3, copies: 4, target: 'enemyUnit', targetLabel: '选择一名敌方单位',
    effects: [{ kind: 'damage', target: 'chosen', amount: 3 }],
    text: '对一名敌方单位造成 3 点伤害。'
  }));
  add(O({
    id: 'ger_supply', nation: 'germany', name: '装甲补给', en: 'PANZER SUPPLY',
    cost: 3, copies: 2,
    effects: [
      { kind: 'repairAllFriendly' },
      { kind: 'draw', amount: 1 }
    ],
    text: '完全修复所有友方单位，并抽 1 张牌。'
  }));
  add(O({
    id: 'ger_carpet', nation: 'germany', name: '地毯式轰炸', en: 'CARPET BOMBING',
    cost: 5, copies: 1,
    effects: [{ kind: 'damageAllEnemies', amount: 2 }],
    text: '对所有敌方单位造成 2 点伤害。'
  }));

  /* ────────────────────────────── 苏联 ────────────────────────────── */
  add(U({
    id: 's_rifles', nation: 'ussr', name: '第16步枪团', en: '16TH RIFLES',
    type: 'infantry', cost: 1, op: 1, attack: 0, defense: 2, copies: 4,
    keywords: ['smoke', 'mobilize'],
    text: '烟幕掩护下的动员步兵。每回合成长，直到被伤害打断。'
  }));
  add(U({
    id: 's_penal', nation: 'ussr', name: '惩戒营', en: 'PENAL BATTALION',
    type: 'infantry', cost: 2, op: 1, attack: 3, defense: 1, copies: 3,
    onDestroy: [{ kind: 'damageHQ', who: 'self', amount: 1 }],
    text: '破灭：对己方总部造成 1 点伤害。用生命换取进攻节奏。'
  }));
  add(U({
    id: 's_conscript', nation: 'ussr', name: '征召兵', en: 'CONSCRIPTS',
    type: 'infantry', cost: 2, op: 1, attack: 2, defense: 2, copies: 3,
    text: '数量就是力量。适合被全体增益指令强化。'
  }));
  add(U({
    id: 's_guards', nation: 'ussr', name: '近卫步兵第1师', en: '1ST GUARDS RIFLES',
    type: 'infantry', cost: 3, op: 1, attack: 3, defense: 3, copies: 3,
    keywords: ['guard'],
    text: '近卫军的防线。守护相邻单位与总部。'
  }));
  add(U({
    id: 's_zis3', nation: 'ussr', name: 'ZIS-3 野战炮', en: 'ZIS-3 DIVISIONAL GUN',
    type: 'artillery', cost: 3, op: 1, attack: 2, defense: 3, copies: 2,
    text: '便宜好用的炮兵。可从支援阵线直接攻击敌方支援阵线。'
  }));
  add(U({
    id: 's_t34', nation: 'ussr', name: 'T-34/76', en: 'T-34/76',
    type: 'tank', cost: 4, op: 2, attack: 4, defense: 3, copies: 3,
    keywords: ['blitz'],
    text: '苏联装甲洪流的代表：闪击、快速、便宜。'
  }));
  add(U({
    id: 's_il2', nation: 'ussr', name: '伊尔-2 强击机', en: 'IL-2 STURMOVIK',
    type: 'bomber', cost: 4, op: 2, attack: 3, defense: 3, copies: 3,
    armor: 1,
    text: '重甲 1。轰炸机攻击非战斗机目标时不会受到反击。'
  }));
  add(U({
    id: 's_su85', nation: 'ussr', name: 'SU-85 坦克歼击车', en: 'SU-85',
    type: 'tank', cost: 5, op: 2, attack: 4, defense: 4, copies: 2,
    keywords: ['ambush'],
    text: '伏击坦克：第一次被攻击时先手还击。'
  }));
  add(U({
    id: 's_kv1', nation: 'ussr', name: 'KV-1 重型坦克', en: 'KV-1',
    type: 'tank', cost: 5, op: 3, attack: 3, defense: 6, copies: 2,
    keywords: ['guard'], armor: 1,
    text: '重甲 1。把这座钢铁堡垒放在总部旁边，拖住对手。'
  }));
  add(U({
    id: 's_katyusha', nation: 'ussr', name: '喀秋莎火箭炮', en: 'KATYUSHA',
    type: 'artillery', cost: 5, op: 3, attack: 2, defense: 2, copies: 2,
    onDeploy: [{ kind: 'damageAllEnemies', amount: 1 }],
    text: '部署：对所有敌方单位造成 1 点伤害。'
  }));
  add(U({
    id: 's_is2', nation: 'ussr', name: 'IS-2 重型坦克', en: 'IS-2',
    type: 'tank', cost: 7, op: 3, attack: 6, defense: 6, copies: 1,
    text: '后期重锤。上前线后，一次攻击往往就能撕开敌方防线。'
  }));
  add(O({
    id: 's_motherland', nation: 'ussr', name: '为了祖国！', en: 'FOR THE MOTHERLAND!',
    cost: 3, copies: 3,
    effects: [{ kind: 'buffAllUnits', side: 'friendly', filter: 'all', attack: 1, defense: 1 }],
    text: '所有友方单位获得 +1/+1。'
  }));
  add(O({
    id: 's_surrender', nation: 'ussr', name: '决不投降', en: 'NO SURRENDER',
    cost: 4, copies: 2,
    effects: [{ kind: 'fillSupport', tokenId: 'token_light_infantry' }],
    text: '用 1/1 的轻步兵填满所有空的支援阵线位置。'
  }));
  add(O({
    id: 's_halve', nation: 'ussr', name: '伟大的卫国战争', en: 'GREAT PATRIOTIC WAR',
    cost: 6, copies: 1,
    effects: [{ kind: 'halveHQs' }],
    text: '双方总部各失去当前防御力一半的防御（向下取整）。'
  }));
  add(O({
    id: 's_defense', nation: 'ussr', name: '纵深防御', en: 'DEFENSE IN DEPTH',
    cost: 3, copies: 2,
    effects: [{ kind: 'repairAllFriendly' }],
    text: '完全修复所有友方单位。用空间换时间，再用时间换空间。'
  }));
  add(O({
    id: 's_barrage', nation: 'ussr', name: '炮火准备', en: 'ARTILLERY PREPARATION',
    cost: 4, copies: 3,
    effects: [{ kind: 'damageAllEnemies', amount: 2 }],
    text: '对所有敌方单位造成 2 点伤害。'
  }));

  /* ────────────────────────────── 美国 ────────────────────────────── */
  add(U({
    id: 'us_marines', nation: 'usa', name: '第5陆战团', en: '5TH MARINES',
    type: 'infantry', cost: 2, op: 1, attack: 2, defense: 2, copies: 4,
    keywords: ['smoke', 'frontline_hunter'],
    text: '烟幕。攻击前线单位时造成双倍伤害。'
  }));
  add(U({
    id: 'us_stuart', nation: 'usa', name: 'M5 斯图亚特', en: 'M5 STUART',
    type: 'tank', cost: 2, op: 1, attack: 2, defense: 2, copies: 3,
    keywords: ['blitz'],
    text: '轻装甲的闪击坦克，用来抢下前线。'
  }));
  add(U({
    id: 'us_m10', nation: 'usa', name: 'M10 狼獾', en: 'M10 WOLVERINE',
    type: 'tank', cost: 3, op: 1, attack: 3, defense: 2, copies: 2,
    keywords: ['ambush'],
    text: '伏击：面对冲上来的坦克，先开火。'
  }));
  add(U({
    id: 'us_priest', nation: 'usa', name: 'M7 牧师', en: 'M7 PRIEST',
    type: 'artillery', cost: 3, op: 1, attack: 1, defense: 2, copies: 3,
    onDeploy: [{ kind: 'buffIfFrontline', target: 'self', attack: 2, defense: 1 }],
    text: '部署：若你控制前线，获得 +2/+1。'
  }));
  add(U({
    id: 'us_sherman', nation: 'usa', name: 'M4 谢尔曼', en: 'M4 SHERMAN',
    type: 'tank', cost: 4, op: 2, attack: 4, defense: 4, copies: 3,
    text: '工业力量的象征。稳定的四费四四坦克。'
  }));
  add(U({
    id: 'us_wildcat', nation: 'usa', name: 'F4F 野猫', en: 'F4F WILDCAT',
    type: 'fighter', cost: 3, op: 1, attack: 3, defense: 2, copies: 3,
    text: '战斗机可以拦截同一条战线上敌方轰炸机的攻击。'
  }));
  add(U({
    id: 'us_mustang', nation: 'usa', name: 'P-51 野马', en: 'P-51 MUSTANG',
    type: 'fighter', cost: 4, op: 2, attack: 4, defense: 2, copies: 2,
    text: '远程制空战斗机。与敌方轰炸机交战时仍会互相造成伤害。'
  }));
  add(U({
    id: 'us_101', nation: 'usa', name: '第101空降师', en: '101ST AIRBORNE',
    type: 'infantry', cost: 5, op: 2, attack: 4, defense: 4, copies: 2,
    onDeploy: [{ kind: 'buffAllUnits', side: 'friendly', filter: 'infantry', attack: 1, defense: 1, excludeSelf: true }],
    text: '部署：所有其他友方步兵获得 +1/+1。'
  }));
  add(U({
    id: 'us_p47', nation: 'usa', name: 'P-47 雷电', en: 'P-47 THUNDERBOLT',
    type: 'fighter', cost: 5, op: 2, attack: 4, defense: 3, copies: 2,
    onDeploy: [{ kind: 'damageEnemyHQ', amount: 1 }],
    text: '部署：对敌方总部造成 1 点伤害。'
  }));
  add(U({
    id: 'us_b17', nation: 'usa', name: 'B-17 空中堡垒', en: 'B-17 FLYING FORTRESS',
    type: 'bomber', cost: 7, op: 3, attack: 6, defense: 6, copies: 1,
    text: '重型轰炸机。没有战斗机拦截时，它可以安全地轰炸任何目标。'
  }));
  add(O({
    id: 'us_warmachine', nation: 'usa', name: '战争机器', en: 'THE WAR MACHINE',
    cost: 2, copies: 3,
    effects: [{ kind: 'gainKredit', amount: 1 }],
    text: '永久获得 1 个额外指挥点槽位。'
  }));
  add(O({
    id: 'us_warbonds', nation: 'usa', name: '战争债券', en: 'WAR BONDS',
    cost: 5, copies: 2,
    effects: [
      { kind: 'gainKredit', amount: 2 },
      { kind: 'draw', amount: 1 }
    ],
    text: '永久获得 2 个额外指挥点槽位，并抽 1 张牌。'
  }));
  add(O({
    id: 'us_arsenal', nation: 'usa', name: '民主兵工厂', en: 'ARSENAL OF DEMOCRACY',
    cost: 5, copies: 2,
    effects: [
      { kind: 'draw', amount: 2 },
      { kind: 'gainKredit', amount: 1 }
    ],
    text: '抽 2 张牌，并永久获得 1 个额外指挥点槽位。'
  }));
  add(O({
    id: 'us_air', nation: 'usa', name: '空中优势', en: 'AIR SUPERIORITY',
    cost: 4, copies: 2,
    effects: [
      { kind: 'damageAllEnemies', amount: 1 },
      { kind: 'draw', amount: 1 }
    ],
    text: '对所有敌方单位造成 1 点伤害，并抽 1 张牌。'
  }));
  add(O({
    id: 'us_bombing', nation: 'usa', name: '战略轰炸', en: 'STRATEGIC BOMBING',
    cost: 5, copies: 2,
    effects: [{ kind: 'damageEnemyHQ', amount: 2 }],
    text: '对敌方总部造成 2 点伤害。'
  }));
  add(O({
    id: 'us_lendlease', nation: 'usa', name: '租借法案', en: 'LEND-LEASE',
    cost: 3, copies: 3,
    effects: [{ kind: 'draw', amount: 2 }],
    text: '抽 2 张牌。'
  }));

  /* ────────────────────────────── 英国 ────────────────────────────── */
  add(U({
    id: 'uk_homeguard', nation: 'uk', name: '国民警卫队', en: 'HOME GUARD',
    type: 'infantry', cost: 1, op: 1, attack: 1, defense: 3, copies: 3,
    keywords: ['guard'],
    text: '一费守护。放在总部旁就是最廉价的门板。'
  }));
  add(U({
    id: 'uk_brigade', nation: 'uk', name: '第5步兵旅', en: '5TH BRIGADE',
    type: 'infantry', cost: 2, op: 1, attack: 1, defense: 4, copies: 3,
    keywords: ['guard'],
    text: '经典的英国守护单位，血量远高于攻击。'
  }));
  add(U({
    id: 'uk_sappers', nation: 'uk', name: '皇家工兵', en: 'ROYAL ENGINEERS',
    type: 'infantry', cost: 2, op: 1, attack: 2, defense: 4, copies: 3,
    keywords: ['smoke'],
    text: '烟幕保护它直到第一次行动。适合占住支援阵线。'
  }));
  add(U({
    id: 'uk_commandos', nation: 'uk', name: '皇家突击队', en: 'ROYAL COMMANDOS',
    type: 'infantry', cost: 3, op: 1, attack: 3, defense: 2, copies: 2,
    keywords: ['smoke'],
    text: '隐藏的突击力量。第一次出手前很难被清除。'
  }));
  add(U({
    id: 'uk_desert', nation: 'uk', name: '沙漠之鼠', en: 'DESERT RATS',
    type: 'tank', cost: 2, op: 1, attack: 2, defense: 2, copies: 3,
    keywords: ['blitz'],
    text: '北非老兵。低廉的闪击坦克，适合抢占先机。'
  }));
  add(U({
    id: 'uk_25pdr', nation: 'uk', name: '25 磅炮', en: 'QF 25-POUNDER',
    type: 'artillery', cost: 3, op: 1, attack: 2, defense: 3, copies: 3,
    text: '皇家炮兵的标准火炮。从后方持续输出。'
  }));
  add(U({
    id: 'uk_hurricane', nation: 'uk', name: '飓风 Mk II', en: 'HURRICANE MK II',
    type: 'fighter', cost: 3, op: 1, attack: 2, defense: 3, copies: 2,
    text: '不列颠空战的主力。用战斗机锁住敌方轰炸机。'
  }));
  add(U({
    id: 'uk_spitfire', nation: 'uk', name: '喷火 Mk V', en: 'SPITFIRE MK V',
    type: 'fighter', cost: 4, op: 2, attack: 4, defense: 3, copies: 3,
    text: '优雅而致命。制空权就是英国的生命线。'
  }));
  add(U({
    id: 'uk_matilda', nation: 'uk', name: '玛蒂尔达 II', en: 'MATILDA II',
    type: 'tank', cost: 4, op: 2, attack: 2, defense: 6, copies: 3,
    armor: 1,
    text: '重甲 1。缓慢但坚固的步兵坦克。'
  }));
  add(U({
    id: 'uk_churchill', nation: 'uk', name: '丘吉尔 Mk IV', en: 'CHURCHILL MK IV',
    type: 'tank', cost: 6, op: 3, attack: 4, defense: 7, copies: 1,
    armor: 2,
    text: '重甲 2。英国防线的最后一块钢板。'
  }));
  add(U({
    id: 'uk_lancaster', nation: 'uk', name: '兰开斯特轰炸机', en: 'AVRO LANCASTER',
    type: 'bomber', cost: 6, op: 3, attack: 5, defense: 4, copies: 1,
    text: '夜间战略轰炸机。绕过前线直接打击目标，但害怕敌方战斗机。'
  }));
  add(O({
    id: 'uk_fortification', nation: 'uk', name: '要塞化', en: 'FORTIFICATION',
    cost: 3, copies: 3,
    effects: [{ kind: 'healHQ', amount: 6 }],
    text: '己方总部恢复 6 点防御力（可超过 20）。'
  }));
  add(O({
    id: 'uk_resolute', nation: 'uk', name: '坚决防御', en: 'RESOLUTE DEFENSE',
    cost: 2, copies: 2,
    effects: [{ kind: 'buffAllUnits', side: 'friendly', filter: 'guard', attack: 1, defense: 3 }],
    text: '所有友方守护单位获得 +1/+3。'
  }));
  add(O({
    id: 'uk_naval', nation: 'uk', name: '海上炮击', en: 'NAVAL BOMBARDMENT',
    cost: 5, copies: 3,
    effects: [{ kind: 'damageAllEnemies', amount: 2 }],
    text: '对所有敌方单位造成 2 点伤害。'
  }));
  add(O({
    id: 'uk_intercept', nation: 'uk', name: '超级情报', en: 'ULTRA INTERCEPT',
    cost: 2, copies: 2,
    effects: [{ kind: 'draw', amount: 2 }],
    text: '抽 2 张牌。'
  }));
  add(O({
    id: 'uk_repair', nation: 'uk', name: '战地维修', en: 'FIELD REPAIRS',
    cost: 3, copies: 2,
    effects: [
      { kind: 'repairAllFriendly' },
      { kind: 'draw', amount: 1 }
    ],
    text: '完全修复所有友方单位，并抽 1 张牌。'
  }));

  /* ────────────────────────────── 日本 ────────────────────────────── */
  add(U({
    id: 'jp_akita', nation: 'japan', name: '秋田联队', en: 'AKITA REGIMENT',
    type: 'infantry', cost: 2, op: 1, attack: 2, defense: 2, copies: 4,
    keywords: ['blitz'],
    onDestroy: [{ kind: 'damage', target: 'randomEnemyUnit', amount: 2 }],
    text: '破灭：对一名随机敌方单位造成 2 点伤害。'
  }));
  add(U({
    id: 'jp_hayabusa', nation: 'japan', name: '隼式战斗机', en: 'KI-43 HAYABUSA',
    type: 'fighter', cost: 2, op: 1, attack: 2, defense: 3, copies: 2,
    text: '轻巧的陆航战斗机。低费争夺制空。'
  }));
  add(U({
    id: 'jp_type97', nation: 'japan', name: '九七式战车', en: 'TYPE 97 CHI-HA',
    type: 'tank', cost: 3, op: 2, attack: 3, defense: 3, copies: 3,
    aura: { filter: 'infantry', attack: 1, defense: 0 },
    text: '光环：其他友方步兵 +1 攻击力。'
  }));
  add(U({
    id: 'jp_zero', nation: 'japan', name: '零式战斗机', en: 'A6M ZERO',
    type: 'fighter', cost: 3, op: 2, attack: 3, defense: 3, copies: 3,
    text: '灵活的舰载战斗机。可以攻击任意战线。'
  }));
  add(U({
    id: 'jp_val', nation: 'japan', name: '九九式舰爆', en: 'AICHI D3A VAL',
    type: 'bomber', cost: 3, op: 1, attack: 3, defense: 1, copies: 2,
    onDeploy: [{ kind: 'damageEnemyHQ', amount: 1 }],
    text: '部署：对敌方总部造成 1 点伤害。脆弱的俯冲轰炸机。'
  }));
  add(U({
    id: 'jp_howitzer', nation: 'japan', name: '九一式榴弹炮', en: 'TYPE 91 HOWITZER',
    type: 'artillery', cost: 3, op: 1, attack: 2, defense: 2, copies: 2,
    text: '轻型野战炮。炮兵攻击时不受反击。'
  }));
  add(U({
    id: 'jp_marines', nation: 'japan', name: '海军陆战队', en: 'IMPERIAL MARINES',
    type: 'infantry', cost: 4, op: 1, attack: 4, defense: 3, copies: 2,
    keywords: ['blitz', 'fury'],
    text: '闪击、奋战。用行动费换伤害，速战速决。'
  }));
  add(U({
    id: 'jp_type1', nation: 'japan', name: '一式中战车', en: 'TYPE 1 CHI-HE',
    type: 'tank', cost: 4, op: 2, attack: 4, defense: 4, copies: 3,
    text: '比九七式更坚固的中型坦克。'
  }));
  add(U({
    id: 'jp_type99', nation: 'japan', name: '九九式轰炸机', en: 'TYPE 99 BOMBER',
    type: 'bomber', cost: 5, op: 2, attack: 5, defense: 3, copies: 1,
    text: '陆航轰炸机。无视守护，但会被战斗机拦截。'
  }));
  add(U({
    id: 'jp_imperial', nation: 'japan', name: '近卫师团', en: 'IMPERIAL GUARDS',
    type: 'infantry', cost: 5, op: 2, attack: 5, defense: 5, copies: 1,
    keywords: ['guard'],
    text: '精锐近卫步兵。既能守总部，也能反击。'
  }));
  add(O({
    id: 'jp_banzai', nation: 'japan', name: '万岁冲锋', en: 'BANZAI CHARGE',
    cost: 2, copies: 4,
    effects: [{ kind: 'buffAllUnits', side: 'friendly', filter: 'infantry', attack: 2, defense: 2 }],
    text: '所有友方步兵获得 +2/+2。'
  }));
  add(O({
    id: 'jp_tora', nation: 'japan', name: '虎！虎！虎！', en: 'TORA! TORA! TORA!',
    cost: 2, copies: 3,
    effects: [{ kind: 'damageAllEnemies', amount: 1 }],
    text: '对所有敌方单位造成 1 点伤害。'
  }));
  add(O({
    id: 'jp_surprise', nation: 'japan', name: '奇袭', en: 'SURPRISE ATTACK',
    cost: 2, copies: 4, target: 'enemyUnit', targetLabel: '选择一名敌方单位',
    effects: [{ kind: 'damage', target: 'chosen', amount: 3 }],
    text: '对一名敌方单位造成 3 点伤害。'
  }));
  add(O({
    id: 'jp_fanaticism', nation: 'japan', name: '狂热', en: 'FANATICISM',
    cost: 2, copies: 2,
    effects: [
      { kind: 'draw', amount: 2 },
      { kind: 'damageHQ', who: 'self', amount: 1 }
    ],
    text: '抽 2 张牌，然后己方总部受到 1 点伤害。'
  }));
  add(O({
    id: 'jp_yamato', nation: 'japan', name: '大和', en: 'YAMATO',
    cost: 3, copies: 1,
    effects: [{ kind: 'grantKeywordAll', side: 'friendly', filter: 'all', keyword: 'death_blow' }],
    text: '所有友方单位获得「玉碎」：被摧毁时对敌方总部造成 2 点伤害。'
  }));
  add(O({
    id: 'jp_kamikaze', nation: 'japan', name: '神风特攻', en: 'KAMIKAZE',
    cost: 1, copies: 2, target: 'friendlyUnit', targetLabel: '选择一名友方单位',
    effects: [{ kind: 'sacrificeForHQ', target: 'chosen' }],
    text: '摧毁一名友方单位，并对敌方总部造成等同于其攻击力的伤害。'
  }));

  var TOKENS = {
    token_light_infantry: {
      id: 'token_light_infantry',
      nation: 'ussr',
      name: '轻步兵',
      en: 'LIGHT INFANTRY',
      kind: 'unit',
      type: 'infantry',
      cost: 1,
      op: 1,
      attack: 1,
      defense: 1,
      armor: 0,
      keywords: [],
      text: '由「决不投降」征召的民兵。',
      token: true
    }
  };

  function getCard(id) {
    return CARDS[id] || TOKENS[id] || null;
  }

  function buildDeck(nation) {
    var list = [];
    Object.keys(CARDS).forEach(function (id) {
      var c = CARDS[id];
      if (c.nation === nation) {
        for (var i = 0; i < c.copies; i++) list.push(id);
      }
    });
    return list;
  }

  var DECK_LISTS = {};
  NATION_ORDER.forEach(function (n) { DECK_LISTS[n] = buildDeck(n); });

  function validate() {
    var errors = [];
    NATION_ORDER.forEach(function (n) {
      var deck = DECK_LISTS[n];
      if (deck.length !== 39) {
        errors.push(n + ' 卡组张数为 ' + deck.length + '（预期 39 张可抽牌 + 1 张 HQ = 40）');
      }
    });
    Object.keys(CARDS).forEach(function (id) {
      var c = CARDS[id];
      if (!NATIONS[c.nation]) errors.push(id + ' 国家无效');
      if (c.kind === 'unit') {
        if (typeof c.attack !== 'number' || typeof c.defense !== 'number') errors.push(id + ' 缺少攻防');
        if (typeof c.op !== 'number') errors.push(id + ' 缺少行动费');
      }
      if (!c.name || !c.en) errors.push(id + ' 缺少名称');
      if (c.copies > 4) errors.push(id + ' 超过标准卡 4 张上限');
    });
    return errors;
  }

  return {
    NATION_ORDER: NATION_ORDER,
    NATIONS: NATIONS,
    KEYWORDS: KEYWORDS,
    CARDS: CARDS,
    TOKENS: TOKENS,
    DECK_LISTS: DECK_LISTS,
    getCard: getCard,
    buildDeck: buildDeck,
    validate: validate
  };
});
