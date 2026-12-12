/* FRONTLINE — 界面 / 交互 / 音效
 * 经典脚本，无需构建工具。直接双击 index.html 也能运行。
 */
(function () {
  'use strict';

  var DATA = window.KardsData;
  var Engine = window.KardsEngine;
  var AI = window.KardsAI;

  if (!DATA || !Engine || !AI) {
    document.body.innerHTML = '<div style="padding:40px;color:#eee;font-family:sans-serif">游戏资源加载失败。请确认 js/ 目录完整。</div>';
    return;
  }

  var TYPE = {
    infantry: { name: '步兵', short: 'INF', icon: 'i-infantry' },
    tank: { name: '坦克', short: 'ARM', icon: 'i-tank' },
    artillery: { name: '炮兵', short: 'ART', icon: 'i-artillery' },
    fighter: { name: '战斗机', short: 'FIG', icon: 'i-fighter' },
    bomber: { name: '轰炸机', short: 'BMB', icon: 'i-bomber' },
    order: { name: '指令', short: 'ORD', icon: 'i-order' }
  };

  var NATION_CODE = { germany: 'GER', ussr: 'SOV', usa: 'USA', uk: 'GBR', japan: 'JPN' };
  var NATION_SHORT = { germany: 'DEU', ussr: 'SUN', usa: 'USA', uk: 'GBR', japan: 'JPN' };

  var NATION_EMBLEM = {
    cross: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M16 2h8v12h12v8H24v12h-8V22H4v-8h12z" fill="currentColor"/><path d="M18 6h4v28h-4zM6 18h28v4H6z" fill="rgba(0,0,0,.18)"/></svg>',
    star_red: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".45"/><path class="emblem-star" d="M20 3l5.2 11.6L38 16l-9.4 8.5 2.4 12L20 30.3 9 36.5l2.4-12L2 16l12.8-1.4z" fill="currentColor"/></svg>',
    star_blue: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".45"/><path class="emblem-star" d="M20 5l4.6 12.2H38l-10.4 7.5 4 12.5L20 29.5 8.4 37.2l4-12.5L2 17.2h13.4z" fill="currentColor"/></svg>',
    roundel: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="20" cy="20" r="11" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="20" cy="20" r="5.5" fill="currentColor" opacity=".75"/><path d="M20 3v34M3 20h34" stroke="currentColor" stroke-width="1" opacity=".4"/></svg>',
    sun: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".35"/><circle cx="20" cy="20" r="10" fill="currentColor"/><path d="M20 3v5M20 32v5M3 20h5M32 20h5M8 8l3.5 3.5M28.5 28.5L32 32M32 8l-3.5 3.5M11.5 28.5L8 32" stroke="currentColor" stroke-width="1.6" opacity=".55"/></svg>'
  };

  var App = {
    screen: 'menu',
    selectedNation: 'germany',
    game: null,
    overlay: null,
    deckNation: null,
    selectedCardUid: null,
    selectedUnitUid: null,
    hoverInfo: null,
    mulliganSelected: new Set(),
    soundOn: true,
    busy: false,
    aiRunning: false,
    session: 0,
    gameOverSoundPlayed: false,
    lastBanner: 0,
    dev: false
  };

  var els = {};
  var Sound = (function () {
    var ctx = null;
    var master = null;
    function ensure() {
      if (!App.soundOn) return null;
      try {
        if (!ctx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.09;
          master.connect(ctx.destination);
        }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
      } catch (e) {
        return null;
      }
    }
    function tone(opts) {
      var c = ensure();
      if (!c) return;
      var t0 = c.currentTime + (opts.delay || 0);
      var osc = c.createOscillator();
      var gain = c.createGain();
      osc.type = opts.type || 'sine';
      osc.frequency.setValueAtTime(opts.freq, t0);
      if (opts.end) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.end), t0 + opts.dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(opts.vol == null ? 0.08 : opts.vol, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + opts.dur + 0.02);
    }
    function noise(opts) {
      var c = ensure();
      if (!c) return;
      var dur = opts.dur || 0.12;
      var buffer = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      }
      var source = c.createBufferSource();
      source.buffer = buffer;
      var filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = opts.freq || 900;
      var gain = c.createGain();
      gain.gain.value = opts.vol == null ? 0.08 : opts.vol;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(c.currentTime + (opts.delay || 0));
    }
    function play(name) {
      if (!App.soundOn) return;
      switch (name) {
        case 'select':
          tone({ freq: 740, end: 690, dur: 0.045, type: 'sine', vol: 0.035 });
          break;
        case 'deploy':
          tone({ freq: 160, end: 72, dur: 0.16, type: 'triangle', vol: 0.12 });
          noise({ dur: 0.08, freq: 500, vol: 0.035 });
          break;
        case 'attack':
          noise({ dur: 0.12, freq: 1500, vol: 0.065 });
          tone({ freq: 130, end: 70, dur: 0.14, type: 'sawtooth', vol: 0.045 });
          break;
        case 'hit':
          noise({ dur: 0.16, freq: 700, vol: 0.1 });
          tone({ freq: 88, end: 48, dur: 0.2, type: 'square', vol: 0.07 });
          break;
        case 'hq':
          noise({ dur: 0.3, freq: 420, vol: 0.13 });
          tone({ freq: 58, end: 32, dur: 0.35, type: 'sawtooth', vol: 0.09 });
          break;
        case 'death':
          tone({ freq: 220, end: 60, dur: 0.3, type: 'triangle', vol: 0.07 });
          break;
        case 'move':
          tone({ freq: 240, end: 320, dur: 0.08, type: 'sine', vol: 0.04 });
          break;
        case 'heal':
          tone({ freq: 440, end: 660, dur: 0.25, type: 'sine', vol: 0.05 });
          break;
        case 'turn':
          tone({ freq: 330, dur: 0.18, type: 'sine', vol: 0.04 });
          tone({ freq: 494, dur: 0.24, type: 'sine', vol: 0.035, delay: 0.12 });
          break;
        case 'victory':
          tone({ freq: 392, dur: 0.6, type: 'triangle', vol: 0.07 });
          tone({ freq: 494, dur: 0.6, type: 'triangle', vol: 0.06, delay: 0.12 });
          tone({ freq: 587, dur: 0.8, type: 'triangle', vol: 0.06, delay: 0.24 });
          break;
        case 'defeat':
          tone({ freq: 220, end: 160, dur: 0.8, type: 'triangle', vol: 0.06 });
          tone({ freq: 146, end: 98, dur: 1.1, type: 'sine', vol: 0.06, delay: 0.16 });
          break;
        case 'error':
          tone({ freq: 130, end: 100, dur: 0.12, type: 'square', vol: 0.04 });
          break;
        default:
          tone({ freq: 520, dur: 0.04, type: 'sine', vol: 0.025 });
      }
    }
    return { play: play, ensure: ensure };
  })();

  /* ────────────────────────────── 基础工具 ────────────────────────────── */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function attr(s) { return esc(s); }

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function icon(name, cls) {
    return '<svg class="icon ' + (cls || '') + '" aria-hidden="true"><use href="#' + name + '"></use></svg>';
  }

  function emblem(nation, cls) {
    var n = DATA.NATIONS[nation];
    if (!n) return '';
    return '<span class="nation-emblem ' + (cls || '') + '" style="color:' + n.accent + '">' +
      (NATION_EMBLEM[n.emblem] || '') + '</span>';
  }

  function typeIcon(type) {
    var t = TYPE[type] || TYPE.order;
    return icon(t.icon);
  }

  function nationVars(nation) {
    var n = DATA.NATIONS[nation];
    return '--nc:' + n.color + ';--nd:' + n.dark + ';--na:' + n.accent + ';';
  }

  function typeName(def) {
    return TYPE[def.kind === 'order' ? 'order' : def.type].name;
  }

  function orderArtIcon(def) {
    var effects = def.effects || [];
    var kinds = effects.map(function (e) { return e.kind; });
    if (kinds.indexOf('damageEnemyHQ') !== -1 || kinds.indexOf('sacrificeForHQ') !== -1 || kinds.indexOf('halveHQs') !== -1) return 'i-skull';
    if (kinds.indexOf('damage') !== -1 || kinds.indexOf('damageAllEnemies') !== -1) return 'i-crosshair';
    if (kinds.indexOf('gainKredit') !== -1) return 'i-kredit';
    if (kinds.indexOf('draw') !== -1) return 'i-scroll';
    if (kinds.indexOf('healHQ') !== -1 || kinds.indexOf('repairAllFriendly') !== -1) return 'i-shield';
    if (kinds.indexOf('buff') !== -1 || kinds.indexOf('buffAllUnits') !== -1) return 'i-sword';
    if (kinds.indexOf('fillSupport') !== -1 || kinds.indexOf('summon') !== -1) return 'i-infantry';
    if (kinds.indexOf('grantKeywordAll') !== -1) return 'i-flag';
    return 'i-order';
  }

  function isInteractive() {
    return !!(App.game && App.game.state.phase === 'playing' &&
      App.game.state.active === 0 && !App.busy && !App.aiRunning && !App.overlay && App.screen === 'battle');
  }

  function isHumanTurn() {
    return !!(App.game && App.game.state.phase === 'playing' && App.game.state.active === 0);
  }

  function playerOf(index) { return App.game ? App.game.state.players[index] : null; }

  function getHandCard(uid) {
    if (!App.game) return null;
    var p = App.game.state.players[0];
    for (var i = 0; i < p.hand.length; i++) if (p.hand[i].uid === uid) return p.hand[i];
    return null;
  }

  function getUnit(uid) {
    return App.game ? App.game.findUnit(uid) : null;
  }

  function selectedCard() {
    if (!App.selectedCardUid || !App.game) return null;
    return getHandCard(App.selectedCardUid);
  }

  function selectedCardDef() {
    var c = selectedCard();
    return c ? App.game.getCardDef(c.defId) : null;
  }

  function selectedUnit() {
    if (!App.selectedUnitUid || !App.game) return null;
    return getUnit(App.selectedUnitUid);
  }

  function defKeywords(def) {
    var entries = [];
    (def.keywords || []).forEach(function (id) {
      var k = DATA.KEYWORDS[id];
      if (k) entries.push({ id: id, name: k.name, short: k.short, desc: k.desc });
    });
    if (def.armor) {
      entries.push({
        id: 'armor',
        name: '重甲 ' + def.armor,
        short: '重' + def.armor,
        desc: '重甲 ' + def.armor + '：受到的单位战斗伤害减少 ' + def.armor + ' 点。'
      });
    }
    return entries;
  }

  function unitKeywords(unit) {
    var entries = [];
    var seen = {};
    (unit.keywords || []).concat(unit.tempKeywords || []).forEach(function (id) {
      if (seen[id]) return;
      seen[id] = true;
      var k = DATA.KEYWORDS[id];
      if (k) entries.push({ id: id, name: k.name, short: k.short, desc: k.desc });
    });
    if (unit.armor) {
      entries.push({
        id: 'armor',
        name: '重甲 ' + unit.armor,
        short: '重' + unit.armor,
        desc: '重甲 ' + unit.armor + '：受到的单位战斗伤害减少 ' + unit.armor + ' 点。'
      });
    }
    return entries;
  }

  function keywordChips(entries, limit) {
    var list = entries;
    if (limit) list = entries.slice(0, limit);
    return list.map(function (k) {
      var cls = 'kw';
      if (k.id === 'armor') cls += ' kw-armor';
      if (k.id === 'death_blow') cls += ' kw-death';
      return '<span class="' + cls + '" data-tip="' + attr(k.name + '：' + k.desc) + '">' + esc(k.short) + '</span>';
    }).join('');
  }

  function unitActionsLeft(unit) {
    if (!unit || !unit.alive) return 0;
    if (!unit.ready || unit.pinned) return 0;
    var def = App.game.getCardDef(unit.cardId);
    var maxAttacks = App.game.hasKeyword(unit, 'fury') ? 2 : 1;
    if (def.type === 'tank') {
      return (unit.attacks < maxAttacks ? 1 : 0) + (!unit.moved ? 1 : 0);
    }
    return (unit.attacks > 0 || unit.moved) ? 0 : 1;
  }

  function activeUnit(unit) {
    return App.game && App.game.state.phase === 'playing' && App.game.state.active === unit.owner;
  }

  /* ────────────────────────────── 卡牌渲染 ────────────────────────────── */

  function cardMarkup(def, opts) {
    opts = opts || {};
    var unit = opts.unit || null;
    var mode = opts.mode || 'hand';
    var board = mode === 'board';
    var large = mode === 'large';
    var nation = DATA.NATIONS[def.nation];
    var entries = unit ? unitKeywords(unit) : defKeywords(def);
    var atk = unit ? App.game.getAttack(unit) : def.attack;
    var dfn = unit ? App.game.getDefense(unit) : def.defense;
    var maxDfn = unit ? App.game.getMaxDefense(unit) : def.defense;
    var classes = ['card'];
    if (board) classes.push('unit-card');
    if (mode === 'hand') classes.push('hand-card');
    if (large) classes.push('card--large');
    if (opts.selected) classes.push('is-selected');
    if (opts.targetable) classes.push('is-targetable');
    if (opts.disabled) classes.push('is-disabled');
    if (opts.unaffordable) classes.push('is-unaffordable');
    if (unit) {
      if (unit.token || def.token) classes.push('unit-token');
      var acts = unitActionsLeft(unit);
      if (activeUnit(unit)) {
        if (acts > 0) classes.push('is-ready');
        else classes.push('is-exhausted');
      }
    }
    if (opts.extraClass) classes.push(opts.extraClass);

    var action = '';
    var data = '';
    if (mode === 'hand') {
      action = 'select-card';
      data = ' data-card-uid="' + attr(opts.uid || '') + '" data-info-card="' + attr(opts.uid || '') + '"';
    } else if (board) {
      action = 'unit';
      data = ' data-unit-uid="' + attr(unit.uid) + '" data-info-unit="' + attr(unit.uid) + '" data-fx-uid="' + attr(unit.uid) + '"';
    } else if (mode === 'large') {
      action = opts.action || 'mulligan-toggle';
      data = ' data-card-uid="' + attr(opts.uid || '') + '"';
    }

    var aria = def.name + '，' + typeName(def) + '，费用 ' + def.cost;
    if (def.kind === 'unit') {
      aria += '，攻击 ' + atk + '，防御 ' + dfn + '，行动费 ' + def.op;
      if (entries.length) aria += '，关键词：' + entries.map(function (e) { return e.name; }).join('、');
    }
    if (def.text) aria += '。' + def.text;

    var opBadge = def.kind === 'unit' ? '<span class="card-op-badge" data-tip="行动费用：移动或攻击一次需要支付的指挥点">' + def.op + '</span>' : '';
    var statBlock = '';
    if (def.kind === 'unit') {
      var atkBuffed = unit && atk > def.attack;
      var damaged = unit && unit.damage > 0;
      statBlock = '<span class="card-stats">' +
        '<span class="card-stat attack ' + (atkBuffed ? 'is-buffed' : '') + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#i-sword"></use></svg>' + atk + '</span>' +
        '<span class="card-stat defense ' + (damaged ? 'is-damaged' : '') + '" data-tip="' + attr('防御力 ' + dfn + (maxDfn !== dfn ? ' / 最大 ' + maxDfn : '')) + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#i-shield"></use></svg>' + dfn + '</span>' +
        '</span>';
    } else {
      statBlock = '<span class="card-order-label">ORDER / 指令</span>';
    }

    var extras = '';
    var ability = '';
    if (large && def.text) ability = '<span class="card-ability">' + esc(def.text) + '</span>';
    if (board) {
      if (unit) {
        var acts2 = unitActionsLeft(unit);
        if (activeUnit(unit) && acts2 > 0) extras += '<span class="unit-ready-pip" aria-hidden="true"></span>';
        if (App.game.isUnitGuarded(unit)) {
          extras += '<span class="unit-guard-cover" data-tip="受相邻守护单位保护：只能被炮兵或轰炸机攻击">' + icon('i-shield') + '</span>';
        }
        if (App.game.hasKeyword(unit, 'smoke')) extras += '<span class="unit-smoke-veil" aria-hidden="true"></span>';
        if (unit.damage > 0) extras += '<span class="unit-damage-flag">-' + unit.damage + '</span>';
      }
    }

    return '<button type="button" class="' + classes.join(' ') + '"' +
      data + ' data-action="' + action + '" style="' + nationVars(def.nation) + '" aria-label="' + attr(aria) + '" title="' + attr(def.name + (def.text ? '｜' + def.text : '')) + '">' +
      '<span class="card-frame" aria-hidden="true"></span>' +
      '<span class="card-top">' +
        '<span class="card-cost">' + def.cost + '</span>' +
        '<span class="card-type-icon" data-tip="' + attr(typeName(def)) + '">' + typeIcon(def.kind === 'order' ? 'order' : def.type) + '</span>' +
        opBadge +
      '</span>' +
      '<span class="card-name">' + esc(def.name) + '</span>' +
      '<span class="card-en">' + esc(def.en) + '</span>' +
      '<span class="card-art ' + (def.kind === 'order' ? 'card-order-art' : '') + '" aria-hidden="true">' +
        '<span class="card-art-corner">' + (NATION_CODE[def.nation] || '') + ' // ' + (TYPE[def.kind === 'order' ? 'order' : def.type].short) + '</span>' +
        '<span class="card-art-icon">' + (def.kind === 'order' ? icon(orderArtIcon(def)) : typeIcon(def.type)) + '</span>' +
        '<span class="card-art-code">' + (NATION_SHORT[def.nation] || '') + ' / ' + (def.kind === 'unit' ? 'UNIT' : 'ORDER') + '</span>' +
      '</span>' +
      ability +
      '<span class="card-kws">' + keywordChips(entries, board ? 3 : 4) + '</span>' +
      '<span class="card-foot">' + statBlock + '<span class="card-nation-code">' + (NATION_CODE[def.nation] || '') + '</span></span>' +
      extras +
      '</button>';
  }

  function handCardMarkup(card, ctx) {
    var def = App.game.getCardDef(card.defId);
    var check = App.game.getCardPlayability(0, card.uid);
    var interactive = ctx ? ctx.interactive : isInteractive();
    var selected = App.selectedCardUid === card.uid;
    var unaffordable = playerOf(0).kredits < def.cost;
    var disabled = !interactive || !check.ok;
    if (!interactive) disabled = true;
    return cardMarkup(def, {
      mode: 'hand',
      uid: card.uid,
      selected: selected,
      disabled: disabled,
      unaffordable: unaffordable
    });
  }

  /* ────────────────────────────── 主菜单 ────────────────────────────── */

  function renderMenu() {
    var selected = DATA.NATIONS[App.selectedNation];
    var options = DATA.NATION_ORDER.map(function (id) {
      var n = DATA.NATIONS[id];
      return '<button type="button" class="nation-option ' + (id === App.selectedNation ? 'is-selected' : '') + '"' +
        ' data-action="select-nation" data-nation="' + id + '" style="' + nationVars(id) + '">' +
        emblem(id) +
        '<span class="nation-option-main">' +
          '<span class="nation-option-title">' + esc(n.name) + ' <em>' + esc(n.en) + '</em></span>' +
          '<span class="nation-option-sub">' + esc(n.style) + ' · ' + esc(n.motto) + '</span>' +
        '</span>' +
        '<span class="nation-option-code">' + (NATION_CODE[id] || '') + '</span>' +
      '</button>';
    }).join('');

    return '<div class="screen menu-screen">' +
      '<div class="menu-top">' +
        '<div class="menu-brand">' +
          '<span class="menu-brand-mark" aria-hidden="true"></span>' +
          '<span class="menu-brand-word">FRONTLINE <em>// 前线</em></span>' +
        '</div>' +
        '<div class="menu-nav">' +
          '<button type="button" class="btn btn-ghost btn-small" data-action="open-rules">' + icon('i-rules') + ' 玩法说明</button>' +
          '<button type="button" class="btn btn-ghost btn-small" data-action="toggle-sound">' +
            icon(App.soundOn ? 'i-sound' : 'i-mute') +
            '<span class="sound-label">' + (App.soundOn ? '音效开' : '音效关') + '</span>' +
          '</button>' +
        '</div>' +
      '</div>' +
      '<main class="menu-main">' +
        '<section class="hero-block">' +
          '<div class="hero-kicker"><span>WWII CARD BATTLE · 1939—1945</span></div>' +
          '<h1 class="hero-title">FRONT<span class="gold">LINE</span><span class="cn">前线</span></h1>' +
          '<div class="hero-rule">THE WAR ON THREE LINES</div>' +
          '<p class="hero-desc">三线战场、指挥点、行动花费与五个二战主国。<strong>用坦克争夺前线，用炮兵和空军绕过战线，用指令扭转战局。</strong></p>' +
          '<div class="hero-actions">' +
            '<button type="button" class="btn btn-primary" data-action="start-battle">' +
              icon('i-flag') + ' 开始战斗' +
            '</button>' +
            '<button type="button" class="btn" data-action="open-rules">' + icon('i-rules') + ' 阅读规则</button>' +
            '<a class="btn" href="china.html" style="border-color:rgba(164,68,50,.45);color:#d8b79d">烽火 · 中国战场</a>' +
          '</div>' +
          '<div class="hero-note">单机对战 · 40 张卡组 · 标准 AI 对手 · 双战场模式 · 无需联网</div>' +
          '<div class="feature-row">' +
            '<span class="feature-chip"><i></i>三线前线</span>' +
            '<span class="feature-chip"><i></i>行动花费</span>' +
            '<span class="feature-chip"><i></i>五国卡组</span>' +
            '<span class="feature-chip"><i></i>完整战斗结算</span>' +
          '</div>' +
        '</section>' +
        '<section class="nation-panel" aria-label="选择主国">' +
          '<div class="nation-panel-head"><h2>选择主国</h2><span>SELECT COMMAND</span></div>' +
          '<div class="nation-list">' + options + '</div>' +
          '<div class="nation-brief">' +
            '<div class="nation-brief-line"><strong>' + esc(selected.name) + ' · ' + esc(selected.style) + '</strong><span>' + esc(selected.en) + '</span></div>' +
            '<p>' + esc(selected.description) + '</p>' +
            '<div class="nation-brief-actions">' +
              '<button type="button" class="btn btn-small" data-action="open-deck">' + icon('i-deck') + ' 查看卡组</button>' +
              '<button type="button" class="btn btn-small" data-action="start-battle">' + icon('i-bolt') + ' 即刻出击</button>' +
            '</div>' +
          '</div>' +
        '</section>' +
      '</main>' +
      '<footer class="menu-footer">' +
        '<span>FRONTLINE / 前线 · 非官方粉丝项目。规则机制致敬 KARDS，卡牌、UI、图形均为原创；不包含官方素材。</span>' +
        '<span>单机原型 · 核心规则复刻 · 不含反制 / 海军 / 盟国构筑</span>' +
      '</footer>' +
    '</div>';
  }

  /* ────────────────────────────── 对局渲染 ────────────────────────────── */

  function buildContext() {
    var g = App.game;
    var interactive = isInteractive();
    var selectedCardObj = selectedCard();
    var selectedDef = selectedCardObj ? g.getCardDef(selectedCardObj.defId) : null;
    var selectedCardPlayability = selectedCardObj ? g.getCardPlayability(0, selectedCardObj.uid) : null;
    var selectedUnitObj = selectedUnit();
    var selectedUnitInfo = null;
    if (selectedUnitObj && selectedUnitObj.owner === 0 && selectedUnitObj.alive && g.state.active === 0) {
      selectedUnitInfo = g.getUnitActionInfo(selectedUnitObj.uid);
    }

    var ctx = {
      interactive: interactive,
      selectedCardObj: selectedCardObj,
      selectedDef: selectedDef,
      selectedCardPlayability: selectedCardPlayability,
      selectedUnitObj: selectedUnitObj,
      selectedUnitInfo: selectedUnitInfo,
      deploySlots: new Set(),
      validMoves: new Set(),
      targetUids: new Set(),
      hqTargetable: false,
      aiTurn: g.state.phase === 'playing' && g.state.active === 1
    };

    if (interactive && selectedCardObj && selectedCardPlayability && selectedCardPlayability.ok) {
      if (selectedDef.kind === 'unit') {
        g.getDeploySlots(0).forEach(function (s) { ctx.deploySlots.add(s); });
      } else if (selectedDef.target) {
        g.getOrderTargets(0, selectedCardObj.uid).forEach(function (u) { ctx.targetUids.add(u.uid); });
      }
    }
    if (interactive && selectedUnitInfo) {
      selectedUnitInfo.moveTargets.forEach(function (m) { ctx.validMoves.add(m.zone + ':' + m.slot); });
      selectedUnitInfo.attackTargets.forEach(function (t) {
        if (t.kind === 'unit') ctx.targetUids.add(t.uid);
        if (t.kind === 'hq') ctx.hqTargetable = true;
      });
    }
    return ctx;
  }

  function turnLabel() {
    var g = App.game;
    if (!g) return '';
    if (g.state.phase === 'mulligan') return '战前调度';
    if (g.state.phase === 'gameover') return '战斗结束';
    return g.state.active === 0 ? '你的回合' : '敌方回合';
  }

  function renderTopbar() {
    var g = App.game;
    var info = g.getTurnInfo();
    var enemyTurn = g.state.phase === 'playing' && g.state.active === 1;
    var canRules = g.state.phase === 'playing' && !App.busy && !App.aiRunning;
    var canSurrender = g.state.phase === 'playing' && g.state.active === 0 && !App.busy && !App.aiRunning;
    return '<header class="topbar">' +
      '<div class="topbar-brand">' +
        '<span class="topbar-mark" aria-hidden="true"></span>' +
        '<span class="topbar-word">FRONT<span>LINE</span><em>二战卡牌 · 前线</em></span>' +
      '</div>' +
      '<div class="topbar-status">' +
        '<span class="turn-badge ' + (enemyTurn ? 'is-enemy' : '') + '"><span class="pulse-dot"></span>' +
          (g.state.phase === 'mulligan' ? '战前调度' : g.state.phase === 'gameover' ? '战斗结束' : (enemyTurn ? '敌方行动' : '你的行动')) +
        '</span>' +
        '<span>T' + Math.max(1, info.turn) + ' / ' + (enemyTurn ? 'ENEMY' : 'PLAYER') + '</span>' +
      '</div>' +
      '<div class="topbar-actions">' +
        '<button type="button" class="btn btn-small" data-action="open-rules" ' + (!canRules ? 'disabled' : '') + ' aria-label="玩法说明">' +
          icon('i-rules') + '<span class="rules-label">规则</span>' +
        '</button>' +
        '<button type="button" class="btn btn-small" data-action="toggle-sound" aria-label="开关音效">' +
          icon(App.soundOn ? 'i-sound' : 'i-mute') + '<span class="sound-state">' + (App.soundOn ? 'ON' : 'OFF') + '</span>' +
        '</button>' +
        '<button type="button" class="btn btn-small btn-danger" data-action="surrender" ' + (!canSurrender ? 'disabled' : '') + '>' +
          icon('i-close') + '<span class="surrender-label">投降</span>' +
        '</button>' +
      '</div>' +
    '</header>';
  }

  function renderOpponentStrip() {
    var p = playerOf(1);
    var n = DATA.NATIONS[p.nation];
    var backCount = Math.min(9, p.hand.length);
    var backs = '';
    for (var i = 0; i < backCount; i++) backs += '<span class="card-back" style="--rot:' + ((i % 3) - 1) + 'deg"></span>';
    return '<div class="enemy-strip">' +
      '<span class="opponent-avatar">' + emblem(p.nation) + '</span>' +
      '<span class="opponent-meta"><b>敌军 AI</b><span>' + esc(n.name) + ' · ' + esc(n.style) + '</span></span>' +
      '<span class="opponent-hand">' + backs + '<span class="hand-count-label">手牌 ' + p.hand.length + '</span></span>' +
      '<span class="opponent-counters">' +
        '<span class="counter-pill kredit-counter">' + icon('i-kredit') + p.kredits + ' / ' + p.maxKredits + '</span>' +
        '<span class="counter-pill">' + icon('i-deck') + p.deck.length + '</span>' +
      '</span>' +
    '</div>';
  }

  function renderHQ(playerIndex, ctx) {
    var p = playerOf(playerIndex);
    var n = DATA.NATIONS[p.nation];
    var guarded = App.game.getHQGuardStatus(playerIndex);
    var targetable = playerIndex === 1 && ctx && ctx.hqTargetable;
    var hpPercent = Math.min(100, Math.max(0, p.hqHp / 20 * 100));
    var classes = 'hq-tile' + (p.hqHp <= 8 ? ' hp-low' : '') + (guarded ? ' is-guarded' : '') + (targetable ? ' is-targetable' : '');
    return '<button type="button" class="' + classes + '" style="' + nationVars(p.nation) + '" data-action="hq" data-hq-player="' + playerIndex + '" data-info-hq="' + playerIndex + '" data-fx-uid="hq-' + playerIndex + '" aria-label="' + attr(n.name + '总部，防御 ' + p.hqHp) + '">' +
      '<span class="hq-top">' +
        '<span class="hq-label">' + (playerIndex === 0 ? 'YOUR HQ' : 'ENEMY HQ') + '<strong>总部</strong></span>' +
        '<span class="hq-emblem">' + emblem(p.nation) + '</span>' +
      '</span>' +
      '<span class="hq-name">' + esc(n.hqName) + '</span>' +
      '<span class="hq-sub">' + esc(n.hqEn) + '</span>' +
      (guarded ? '<span class="hq-shield">' + icon('i-shield') + '守护</span>' : '') +
      '<span class="hq-hp-line"><span class="hq-hp">' + p.hqHp + '</span><span class="hq-hp-label">DEFENSE</span></span>' +
      '<span class="hq-bar"><i style="width:' + hpPercent + '%"></i></span>' +
    '</button>';
  }

  function renderEmptySlot(owner, zone, slot, ctx) {
    var key = zone + ':' + slot;
    var canDeploy = owner === 0 && zone === 'support' && ctx && ctx.deploySlots.has(slot);
    var canMove = owner === 0 && ctx && ctx.validMoves.has(key);
    var classes = 'unit-slot unit-slot-empty';
    var hint = '';
    var label = (owner === 0 ? '己方' : '敌方') + (zone === 'support' ? '支援阵线' : '前线') + '第 ' + (slot + 1) + ' 位';
    if (canDeploy) { classes += ' valid-deploy'; hint = '部署'; label += '，可部署'; }
    else if (canMove) { classes += ' valid-move'; hint = '移动'; label += '，可移动'; }
    return '<div class="' + classes + '" data-action="slot" data-slot-owner="' + owner + '" data-zone="' + zone + '" data-slot="' + slot + '" aria-label="' + attr(label) + '"' +
      (canDeploy || canMove ? ' role="button" tabindex="0"' : '') + '>' +
      (hint ? '<span class="slot-hint">' + hint + '</span>' : '') +
    '</div>';
  }

  function renderUnitSlot(unit, ctx) {
    if (!unit) return null;
    var targetable = ctx && ctx.targetUids.has(unit.uid);
    var selected = App.selectedUnitUid === unit.uid;
    var def = App.game.getCardDef(unit.cardId);
    return '<div class="unit-slot is-toggle-target">' +
      cardMarkup(def, {
        mode: 'board',
        unit: unit,
        selected: selected,
        targetable: targetable
      }) +
    '</div>';
  }

  function renderSupportLine(playerIndex, ctx) {
    var p = playerOf(playerIndex);
    var units = p.support;
    var cells = renderHQ(playerIndex, ctx);
    for (var i = 0; i < units.length; i++) {
      var unit = units[i];
      cells += unit ? renderUnitSlot(unit, ctx) : renderEmptySlot(playerIndex, 'support', i, ctx);
    }
    var isEnemy = playerIndex === 1;
    return '<div class="line-block">' +
      '<div class="line-caption"><span class="line-cn">' + (isEnemy ? '敌方支援阵线' : '你的支援阵线') + '</span><span class="line-en">HQ + 4 UNITS</span></div>' +
      '<div class="line-slots">' + cells + '</div>' +
    '</div>';
  }

  function renderFrontZone(ctx) {
    var g = App.game;
    var cells = '';
    for (var i = 0; i < g.state.front.length; i++) {
      var unit = g.state.front[i];
      if (unit) {
        cells += renderUnitSlot(unit, ctx);
      } else {
        var key = 'front:' + i;
        var canMove = ctx && ctx.interactive && ctx.validMoves.has(key);
        cells += '<div class="unit-slot unit-slot-empty' + (canMove ? ' valid-move' : '') + '" data-action="slot" data-slot-owner="' + (g.state.frontlineOwner == null ? 0 : g.state.frontlineOwner) + '" data-zone="front" data-slot="' + i + '"' +
          (canMove ? ' role="button" tabindex="0"' : '') + '>' +
          (canMove ? '<span class="slot-hint">移动</span>' : '') + '</div>';
      }
    }
    var owner = g.state.frontlineOwner;
    var controlText = owner === null ? '无人控制 · UNCONTROLLED' : (owner === 0 ? '你控制前线 · YOUR FRONTLINE' : '敌方控制 · ENEMY FRONTLINE');
    return '<div class="front-zone">' +
      '<div class="front-ribbon">' +
        '<span class="front-name">前线 <span style="color:var(--muted-2)">FRONTLINE</span></span>' +
        '<span class="front-control ' + (owner === 0 ? 'owner-0' : owner === 1 ? 'owner-1' : '') + '">' + controlText + '</span>' +
      '</div>' +
      '<div class="line-slots">' + cells + '</div>' +
    '</div>';
  }

  function kreditPips(p) {
    var html = '<span class="kredit-pips">';
    for (var i = 0; i < 12; i++) {
      var cls = 'kredit-pip';
      if (i < Math.min(p.kredits, 12)) cls += ' is-filled';
      else if (i < Math.min(p.maxKredits, 12)) cls += ' is-available';
      html += '<span class="' + cls + '"></span>';
    }
    if (p.maxKredits > 12) {
      html += '<span class="kredit-pip is-bonus is-filled"></span><span class="kredit-number" style="font-size:10px;min-width:0;color:#a7c7a4">+' + (p.maxKredits - 12) + '</span>';
    }
    html += '</span>';
    return html;
  }

  function actionPrompt(ctx) {
    var g = App.game;
    if (g.state.phase === 'mulligan') {
      return '<span class="prompt-dot"></span><span>战前调度：确认起始手牌</span>';
    }
    if (g.state.phase !== 'playing') {
      return '<span class="prompt-dot"></span><span>战斗结束</span>';
    }
    if (g.state.active === 1) {
      return '<span class="prompt-dot"></span><span>敌军正在部署与攻击</span><span class="prompt-sub">ENEMY COMMAND</span>';
    }
    if (App.busy) {
      return '<span class="prompt-dot"></span><span>正在结算</span>';
    }
    if (ctx.selectedDef) {
      var check = ctx.selectedCardPlayability;
      if (ctx.selectedDef.kind === 'unit') {
        if (!check || !check.ok) return '<span class="prompt-dot"></span><span class="is-warning">' + esc(check ? check.reason : '无法部署') + '</span>';
        return '<span class="prompt-dot"></span><span>部署 <strong>' + esc(ctx.selectedDef.name) + '</strong>：点击空的支援阵线位置</span>' +
          '<span class="prompt-sub">费用 ' + ctx.selectedDef.cost + ' K · 行动费 ' + ctx.selectedDef.op + '</span>' +
          '<button type="button" class="btn btn-small" data-action="cancel-selection">取消</button>';
      }
      if (!check || !check.ok) return '<span class="prompt-dot"></span><span class="is-warning">' + esc(check ? check.reason : '无法使用') + '</span>';
      if (ctx.selectedDef.target) {
        return '<span class="prompt-dot"></span><span>为 <strong>' + esc(ctx.selectedDef.name) + '</strong> 选择目标</span>' +
          '<span class="prompt-sub">' + esc(ctx.selectedDef.targetLabel || '选择目标') + '</span>' +
          '<button type="button" class="btn btn-small" data-action="cancel-selection">取消</button>';
      }
      return '<span class="prompt-dot"></span><span>指令 <strong>' + esc(ctx.selectedDef.name) + '</strong> 已就绪</span>' +
        '<button type="button" class="btn btn-small" data-action="cast-order">施放 · ' + ctx.selectedDef.cost + ' K</button>' +
        '<button type="button" class="btn btn-small" data-action="cancel-selection">取消</button>';
    }
    if (ctx.selectedUnitObj) {
      var info = ctx.selectedUnitInfo;
      if (!info) return '<span class="prompt-dot"></span><span class="is-warning">现在不能指挥该单位</span><button type="button" class="btn btn-small" data-action="cancel-selection">取消</button>';
      if (!info.canAttack && !info.canMove) {
        return '<span class="prompt-dot"></span><span class="is-warning">' + esc(info.attackReason || info.moveReason || '该单位目前无法行动') + '</span>' +
          '<button type="button" class="btn btn-small" data-action="cancel-selection">取消</button>';
      }
      return '<span class="prompt-dot"></span><span>已选择 <strong>' + esc(App.game.getCardDef(ctx.selectedUnitObj.cardId).name) + '</strong>：点击红色目标攻击，或金色空格移动</span>' +
        '<span class="prompt-sub">行动费 ' + info.op + ' K</span>' +
        '<button type="button" class="btn btn-small" data-action="cancel-selection">取消</button>';
    }
    return '<span class="prompt-dot"></span><span>你的回合：选择手牌或点击单位行动</span><span class="prompt-sub">E 结束回合</span>';
  }

  function renderHandDock(ctx) {
    var g = App.game;
    var p = playerOf(0);
    var interactive = ctx.interactive;
    var cards = p.hand.map(function (card) { return handCardMarkup(card, ctx); }).join('');
    var endDisabled = !interactive || g.state.phase !== 'playing' || g.state.active !== 0;
    var endLabel = g.state.phase === 'mulligan' ? '调度阶段' : (g.state.active === 1 ? '敌军回合' : (g.state.phase === 'gameover' ? '战斗结束' : '结束回合'));
    return '<div class="hand-dock">' +
      '<div class="dock-status">' +
        '<div class="kredit-cluster" data-tip="指挥点：部署、移动与攻击都会消耗。每回合增加 1 点，自然上限 12。">' +
          '<span class="kredit-label">KREDITS</span>' +
          kreditPips(p) +
          '<span class="kredit-number ' + (p.kredits === 0 ? 'is-low' : '') + '">' + p.kredits + '<small>/ ' + p.maxKredits + '</small></span>' +
        '</div>' +
        '<div class="action-prompt ' + (g.state.active === 1 ? 'is-ai' : '') + '">' + actionPrompt(ctx) + '</div>' +
        '<div class="dock-right">' +
          '<div class="dock-meta">' +
            '<span class="counter-pill" data-tip="牌库剩余张数">' + icon('i-deck') + p.deck.length + '</span>' +
            '<span class="counter-pill" data-tip="手牌 / 上限 9">' + icon('i-hand') + p.hand.length + '</span>' +
          '</div>' +
          '<button type="button" class="end-turn ' + (g.state.active === 1 ? 'is-waiting' : '') + '" data-action="end-turn" ' + (endDisabled ? 'disabled' : '') + '>' +
            icon(g.state.active === 1 ? 'i-scroll' : 'i-flag') + esc(endLabel) +
          '</button>' +
        '</div>' +
      '</div>' +
      '<div class="hand-wrap">' +
        '<div class="hand">' + (cards || '<div class="hand-empty">NO CARDS IN HAND · 手牌为空</div>') + '</div>' +
        '<span class="hand-hint"><kbd>E</kbd> 结束回合 · <kbd>Esc</kbd> 取消选择</span>' +
      '</div>' +
    '</div>';
  }

  function renderLogRail() {
    var log = App.game.state.log.slice(-85);
    var items = log.map(function (l) {
      var cls = 'log-entry kind-' + (l.kind || 'system') + (l.side === 0 || l.side === 1 ? ' side-' + l.side : '');
      return '<div class="' + cls + '"><span class="log-text">' + esc(l.text) + '</span></div>';
    }).join('');
    return '<aside class="rail rail-left" aria-label="战报">' +
      '<div class="rail-head"><h3>战报</h3><span>BATTLE LOG</span></div>' +
      '<div class="log-list">' + (items || '<div class="log-entry kind-system"><span class="log-text">等待第一声枪响。</span></div>') + '</div>' +
      '<div class="rail-foot">炮火覆盖 · 装甲突击<br>补给线保持畅通。</div>' +
    '</aside>';
  }

  function skillRow(entry) {
    return '<div class="intel-kw-row"><b>' + esc(entry.name) + '</b><span>' + esc(entry.desc) + '</span></div>';
  }

  function getInfoEntity() {
    if (!App.game) return null;
    if (App.hoverInfo) {
      if (App.hoverInfo.kind === 'card') {
        var c = getHandCard(App.hoverInfo.uid);
        if (c) return { kind: 'card', card: c, def: App.game.getCardDef(c.defId) };
      } else if (App.hoverInfo.kind === 'unit') {
        var u = getUnit(App.hoverInfo.uid);
        if (u) return { kind: 'unit', unit: u, def: App.game.getCardDef(u.cardId) };
      } else if (App.hoverInfo.kind === 'hq') {
        var p = playerOf(App.hoverInfo.player);
        if (p) return { kind: 'hq', player: p, index: App.hoverInfo.player };
      }
    }
    if (App.selectedCardUid) {
      var c2 = getHandCard(App.selectedCardUid);
      if (c2) return { kind: 'card', card: c2, def: App.game.getCardDef(c2.defId), selected: true };
    }
    if (App.selectedUnitUid) {
      var u2 = getUnit(App.selectedUnitUid);
      if (u2) return { kind: 'unit', unit: u2, def: App.game.getCardDef(u2.cardId), selected: true };
    }
    return null;
  }

  function selectedAttackForecast(entity) {
    if (!App.game) return null;
    var info = null;
    if (App.selectedUnitUid) {
      var selected = getUnit(App.selectedUnitUid);
      if (selected && selected.owner === 0 && App.game.state.active === 0) {
        var targets = App.game.getAttackTargets(selected.uid);
        if (entity.kind === 'unit' && entity.unit.owner === 1) {
          info = targets.find(function (t) { return t.kind === 'unit' && t.uid === entity.unit.uid; });
        } else if (entity.kind === 'hq' && entity.index === 1) {
          info = targets.find(function (t) { return t.kind === 'hq'; });
        }
      }
    }
    if (info && info.preview) {
      var pv = info.preview;
      var lines = [];
      lines.push('预计造成 <b>' + pv.attackDamage + '</b> 点伤害');
      if (pv.armorAbsorbed) lines.push('重甲吸收 ' + pv.armorAbsorbed);
      if (info.kind === 'unit') {
        if (pv.killsTarget) lines.push('<span class="intel-good">可摧毁目标</span>');
        if (pv.retaliation > 0) {
          lines.push('预计受到 <b>' + pv.retaliation + '</b> 点反击');
          if (pv.killsAttacker) lines.push('<span class="intel-warning">攻击者会被摧毁</span>');
        } else {
          lines.push('<span class="intel-good">不会受到反击</span>');
        }
        if (pv.ambush) lines.push('<span class="intel-warning">目标拥有伏击：先手反击</span>');
      }
      return '<div class="intel-forecast">' + lines.join('<br>') + '</div>';
    }
    return null;
  }

  function renderIntelContent() {
    var entity = getInfoEntity();
    var boardStats = '<div class="intel-board-stats">' +
      '<span>你的单位 <b>' + App.game.allUnits(0).length + '</b></span>' +
      '<span>敌方单位 <b>' + App.game.allUnits(1).length + '</b></span>' +
      '<span>前线 <b>' + (App.game.state.frontlineOwner === null ? '中立' : App.game.state.frontlineOwner === 0 ? '我方' : '敌方') + '</b></span>' +
    '</div>';

    if (!entity) {
      var tip = '点击手牌选中，再点击支援阵线空位部署。';
      if (App.game.state.frontlineOwner === null) tip = '前线无人控制。坦克与步兵需要移动到前线，才能攻击敌方支援阵线或总部。';
      else if (App.game.state.frontlineOwner === 1) tip = '敌方控制前线。用炮兵、空军或指令清除前线，地面部队才能重新进入。';
      else if (App.game.state.frontlineOwner === 0) tip = '你控制前线。前线的地面单位可以攻击敌方支援阵线和总部。';
      return '<div class="intel-empty">' +
        '<div class="intel-emblem">' + icon('i-crosshair') + '</div>' +
        '<h4>等待命令</h4>' +
        '<p>悬停任意卡牌或单位查看完整情报。选择手牌后，再选择阵线位置或目标。</p>' +
        '<div class="intel-tip">' + esc(tip) + '</div>' +
        boardStats +
      '</div>';
    }

    if (entity.kind === 'card') {
      var def = entity.def;
      var entries = defKeywords(def);
      var check = App.game.getCardPlayability(0, entity.card.uid);
      var title = esc(def.name);
      var tag = (DATA.NATIONS[def.nation] ? DATA.NATIONS[def.nation].name : '') + ' · ' + typeName(def);
      var stats = '';
      if (def.kind === 'unit') {
        stats = '<div class="intel-statline">' +
          '<div class="intel-stat"><b>' + def.attack + '</b><span>ATTACK</span></div>' +
          '<div class="intel-stat"><b>' + def.defense + '</b><span>DEFENSE</span></div>' +
          '<div class="intel-stat"><b>' + def.op + '</b><span>OPERATION</span></div>' +
        '</div>';
      } else {
        stats = '<div class="intel-statline">' +
          '<div class="intel-stat"><b>' + def.cost + '</b><span>COST</span></div>' +
          '<div class="intel-stat"><b>' + (def.target ? '1' : '—') + '</b><span>TARGET</span></div>' +
          '<div class="intel-stat"><b>ORD</b><span>TYPE</span></div>' +
        '</div>';
      }
      return '<div class="intel-tag"><span>' + esc(tag) + '</span><span>' + (NATION_CODE[def.nation] || '') + '</span></div>' +
        '<h3 class="intel-title">' + title + '</h3>' +
        '<div class="intel-en">' + esc(def.en) + '</div>' +
        stats +
        (entries.length ? '<div class="intel-section-title">KEYWORDS</div><div class="intel-kw">' + entries.map(skillRow).join('') + '</div>' : '') +
        '<div class="intel-section-title">FIELD TEXT</div>' +
        '<p class="intel-text">' + esc(def.text || '（无额外效果）') + '</p>' +
        (entity.selected && !check.ok ? '<div class="intel-note intel-warning">当前不可使用：' + esc(check.reason) + '</div>' : '') +
        (entity.selected && check.ok && def.target ? '<div class="intel-note">选择目标后施放。' + esc(def.targetLabel || '') + '</div>' : '') +
        boardStats;
    }

    if (entity.kind === 'unit') {
      var unit = entity.unit;
      var udef = entity.def;
      var uentries = unitKeywords(unit);
      var status = [];
      status.push(unit.owner === 0 ? '我方单位' : '敌方单位');
      if (unit.ready) status.push('已就绪'); else status.push('休整中');
      if (unit.moved) status.push('本回合已移动');
      if (unit.attacks > 0) status.push('本回合已攻击 ×' + unit.attacks);
      if (unit.damage > 0) status.push('已受伤 ' + unit.damage);
      if (App.game.hasKeyword(unit, 'smoke')) status.push('烟幕仍有效');
      if (App.game.isUnitGuarded(unit)) status.push('受守护保护');
      if (App.game.hasKeyword(unit, 'guard')) status.push('正在守护相邻单位与总部');
      var stat = '<div class="intel-statline">' +
        '<div class="intel-stat"><b>' + App.game.getAttack(unit) + '</b><span>ATTACK</span></div>' +
        '<div class="intel-stat"><b>' + App.game.getDefense(unit) + '</b><span>DEFENSE</span></div>' +
        '<div class="intel-stat"><b>' + udef.op + '</b><span>OPERATION</span></div>' +
      '</div>';
      return '<div class="intel-tag"><span>' + esc((DATA.NATIONS[udef.nation] ? DATA.NATIONS[udef.nation].name : '') + ' · ' + typeName(udef)) + '</span><span>ON FIELD</span></div>' +
        '<h3 class="intel-title">' + esc(udef.name) + '</h3>' +
        '<div class="intel-en">' + esc(udef.en) + '</div>' +
        stat +
        '<div class="intel-note" style="margin-top:0;border-top:0;padding-top:0">' + esc(status.join(' · ')) + '</div>' +
        (uentries.length ? '<div class="intel-section-title">KEYWORDS</div><div class="intel-kw">' + uentries.map(skillRow).join('') + '</div>' : '') +
        '<div class="intel-section-title">FIELD TEXT</div>' +
        '<p class="intel-text">' + esc(udef.text || '（无额外效果）') + '</p>' +
        (selectedAttackForecast(entity) || '') +
        boardStats;
    }

    if (entity.kind === 'hq') {
      var hp = entity.player;
      var nation = DATA.NATIONS[hp.nation];
      var guarded = App.game.getHQGuardStatus(entity.index);
      var isEnemy = entity.index === 1;
      return '<div class="intel-tag"><span>' + esc(nation.name) + ' · HEADQUARTERS</span><span>' + (isEnemy ? 'ENEMY' : 'YOURS') + '</span></div>' +
        '<h3 class="intel-title">' + esc(nation.hqName) + '</h3>' +
        '<div class="intel-en">' + esc(nation.hqEn) + '</div>' +
        '<div class="intel-statline">' +
          '<div class="intel-stat"><b>' + hp.hqHp + '</b><span>DEFENSE</span></div>' +
          '<div class="intel-stat"><b>' + hp.hand.length + '</b><span>HAND</span></div>' +
          '<div class="intel-stat"><b>' + hp.deck.length + '</b><span>DECK</span></div>' +
        '</div>' +
        '<div class="intel-section-title">TACTICAL READ</div>' +
        '<p class="intel-text">' + esc(nation.description) + '</p>' +
        '<div class="intel-note">' + (guarded ? '<span class="intel-good">总部正受相邻守护单位保护。</span>' : (isEnemy ? '攻破总部即可赢得战斗。' : '总部被摧毁则战斗失败。')) + '</div>' +
        (selectedAttackForecast(entity) || '') +
        boardStats;
    }
    return '';
  }

  function renderIntelRail() {
    return '<aside class="rail rail-right intel-rail" aria-label="战术情报">' +
      '<div class="rail-head"><h3>战术情报</h3><span>INTELLIGENCE</span></div>' +
      '<div class="intel-body" id="intel-body">' + renderIntelContent() + '</div>' +
    '</aside>';
  }

  function renderBattle() {
    var ctx = buildContext();
    var g = App.game;
    return '<div class="screen battle-screen">' +
      renderTopbar() +
      '<div class="battle-layout">' +
        renderLogRail() +
        '<section class="board-column">' +
          '<div class="board-stage">' +
            renderOpponentStrip() +
            renderSupportLine(1, ctx) +
            renderFrontZone(ctx) +
            renderSupportLine(0, ctx) +
          '</div>' +
          renderHandDock(ctx) +
        '</section>' +
        renderIntelRail() +
      '</div>' +
    '</div>';
  }

  function scheduleAfterRender() {
    requestAnimationFrame(function () {
      var log = document.querySelector('.log-list');
      if (log) log.scrollTop = log.scrollHeight;
      hideTooltip();
    });
  }

  function render() {
    if (!els.app) return;
    if (App.screen === 'battle' && App.game) {
      els.app.innerHTML = renderBattle();
    } else {
      els.app.innerHTML = renderMenu();
    }
    renderOverlay();
    scheduleAfterRender();
  }

  function updateIntel() {
    if (!els.app || App.screen !== 'battle' || !App.game) return;
    var body = document.getElementById('intel-body');
    if (body) body.innerHTML = renderIntelContent();
  }

  /* ────────────────────────────── 覆盖层 ────────────────────────────── */

  function overlayType() {
    if (App.overlay) return App.overlay;
    if (App.game && App.game.state.phase === 'mulligan') return 'mulligan';
    if (App.game && App.game.state.phase === 'gameover' && !App.busy) return 'gameover';
    return null;
  }

  function renderMulliganOverlay() {
    var g = App.game;
    var p = g.state.players[0];
    var ai = g.state.players[1];
    var first = g.state.firstPlayer === 0;
    var cards = p.hand.map(function (card) {
      var def = g.getCardDef(card.defId);
      var marked = App.mulliganSelected.has(card.uid);
      return '<div class="mulligan-card-wrap ' + (marked ? 'is-marked' : '') + '">' +
        cardMarkup(def, { mode: 'large', uid: card.uid, action: 'mulligan-toggle', selected: marked }) +
        '<span class="mulligan-mark">换掉 / REPLACE</span>' +
      '</div>';
    }).join('');
    return '<div class="modal mulligan-modal">' +
      '<div class="modal-head mulligan-head">' +
        '<div>' +
          '<div class="eyebrow">PRE-BATTLE / 战前调度</div>' +
          '<h2 class="modal-title">选择要换掉的牌</h2>' +
          '<p class="modal-sub">每张牌只能调度一次。换掉的牌会洗回牌库，并抽取等量的新牌。</p>' +
        '</div>' +
        '<div class="mulligan-matchup">' +
          emblem(p.nation) + esc(DATA.NATIONS[p.nation].name) +
          '<span class="vs">vs</span>' +
          emblem(ai.nation) + esc(DATA.NATIONS[ai.nation].name) +
        '</div>' +
      '</div>' +
      '<div class="modal-body mulligan-body">' +
        '<div class="mulligan-info">' +
          '<span>' + (first ? '<strong>你先手</strong> · 起始 4 张，首回合不额外抽牌。' : '<strong>你后手</strong> · 起始 5 张，你的首回合会额外抽 1 张。') + '</span>' +
          '<span>点击卡牌标记为“换掉”。</span>' +
        '</div>' +
        '<div class="mulligan-cards">' + cards + '</div>' +
      '</div>' +
      '<div class="modal-foot mulligan-footer">' +
        '<span class="mulligan-count">已选择 <b>' + App.mulliganSelected.size + '</b> / ' + p.hand.length + ' 张</span>' +
        '<div class="mulligan-footer-actions">' +
          '<button type="button" class="btn btn-ghost" data-action="mulligan-clear">清空选择</button>' +
          '<button type="button" class="btn btn-primary" data-action="confirm-mulligan">' + icon('i-flag') + ' 确认出击</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderRulesOverlay() {
    var keywordList = '<div class="rule-keyword"><b>重甲 X</b><span>受到的战斗伤害减少 X 点。不减少指令或部署效果造成的伤害。</span></div>' +
      Object.keys(DATA.KEYWORDS).map(function (id) {
        var k = DATA.KEYWORDS[id];
        return '<div class="rule-keyword"><b>' + esc(k.name) + '</b><span>' + esc(k.desc) + '</span></div>';
      }).join('');
    return '<div class="modal rules-modal">' +
      '<div class="modal-head">' +
        '<div><div class="eyebrow">FIELD MANUAL / 规则手册</div><h2 class="modal-title">如何作战</h2>' +
        '<p class="modal-sub">接近 KARDS 核心规则的单机复刻。先看三条战线，再看指挥点与行动费。</p></div>' +
        '<button type="button" class="modal-close" data-action="close-overlay" aria-label="关闭">' + icon('i-close') + '</button>' +
      '</div>' +
      '<div class="modal-body rules-body">' +
        '<section class="rules-section">' +
          '<h3>胜利与回合</h3>' +
          '<p>双方总部各有 <strong>20 点防御力</strong>，先把对方总部降到 0 的一方获胜。牌库抽空后，每次抽牌会对己方总部造成递增的疲劳伤害。</p>' +
          '<ul><li>先手起始 4 张，首回合不抽牌；后手起始 5 张，首回合额外抽 1 张。</li><li>手牌上限 9 张，多抽的牌会被弃置。</li><li>每套卡组 40 张（含总部），实际可抽牌 39 张。</li></ul>' +
        '</section>' +
        '<section class="rules-section">' +
          '<h3>三条战线</h3>' +
          '<p>双方各有一条支援阵线，中央是共享前线。</p>' +
          '<ul><li>支援阵线 = 总部 + 最多 4 个单位；前线 = 最多 5 个单位。</li><li>同一时间只能有一方控制前线。敌方单位在前线时，你无法进入。</li><li><strong>步兵 / 坦克 / 炮兵</strong>只能攻击相邻战线；要打击敌方支援阵线或总部，地面单位必须位于前线。</li><li><strong>战斗机 / 轰炸机</strong>可以从支援阵线直接攻击任意战线。</li></ul>' +
        '</section>' +
        '<section class="rules-section">' +
          '<h3>指挥点与行动费</h3>' +
          '<p>每回合开始，指挥点槽位 +1 并回满。自然上限为 <strong>12</strong>；跳费牌可以把上限推到 24，但不会自动超过自然成长速度。</p>' +
          '<ul><li>部署单位支付左上角费用。</li><li>移动或攻击还要支付单位上的<span class="rule-key">行动费</span>。</li><li>普通单位每回合只能做一次动作（移动 <em>或</em> 攻击）；<strong>坦克可以移动并攻击</strong>，行动费各付一次。</li><li>闪击单位部署当回合即可行动。</li></ul>' +
        '</section>' +
        '<section class="rules-section">' +
          '<h3>兵种</h3>' +
          '<ul><li><strong>步兵</strong>：最基础的地面单位，只能攻击相邻战线。</li><li><strong>坦克</strong>：同一回合可以移动和攻击，顺序任意。</li><li><strong>炮兵</strong>：攻击任何战线，攻击时不受反击，并无视守护。</li><li><strong>战斗机</strong>：攻击任意战线；同一条战线上有战斗机时，敌方轰炸机只能攻击该战斗机。</li><li><strong>轰炸机</strong>：攻击任意战线并受守护；攻击非战斗机目标时不受反击。被攻击时也不会反击。</li></ul>' +
        '</section>' +
        '<section class="rules-section">' +
          '<h3>关键词</h3>' +
          '<div class="rule-keywords">' + keywordList + '</div>' +
        '</section>' +
        '<section class="rules-section">' +
          '<h3>操作提示</h3>' +
          '<ul><li>点击手牌选中：单位选择支援阵线空位；指令选择目标或点击“施放”。</li><li>点击己方单位选中：红色描边为可攻击目标，金色空格为可移动位置。</li><li>未就绪、行动费不足或没有合法目标时，单位不能行动。</li><li>按 <strong>E</strong> 结束回合，按 <strong>Esc</strong> 取消选择。</li></ul>' +
          '<p class="intel-text" style="margin-top:8px">守护只保护<strong>相邻</strong>单位与总部；重甲只减少<strong>战斗伤害</strong>，不减少指令伤害。</p>' +
        '</section>' +
        '<div class="rule-note"><b>说明：</b>本项目是非官方单机原型，聚焦 KARDS 的核心战斗流程。当前版本使用五国预组卡组，暂不包含反制、海军、盟国混编、完整收藏与排位系统。全部视觉素材为原创 SVG / CSS。</div>' +
      '</div>' +
      '<div class="modal-foot">' +
        '<span class="rules-foot-note">FRONTLINE FIELD MANUAL · REV.01</span>' +
        '<button type="button" class="btn" data-action="close-overlay">关闭</button>' +
      '</div>' +
    '</div>';
  }

  function renderDeckOverlay() {
    var nationId = App.deckNation || App.selectedNation;
    var nation = DATA.NATIONS[nationId];
    var counts = {};
    DATA.DECK_LISTS[nationId].forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
    var groups = {};
    Object.keys(counts).forEach(function (id) {
      var def = DATA.getCard(id);
      var key = def.cost;
      if (!groups[key]) groups[key] = [];
      groups[key].push({ def: def, copies: counts[id] });
    });
    var totalUnits = 0; var totalOrders = 0; var costSum = 0;
    Object.keys(counts).forEach(function (id) {
      var def = DATA.getCard(id);
      costSum += def.cost * counts[id];
      if (def.kind === 'unit') totalUnits += counts[id]; else totalOrders += counts[id];
    });
    var rows = Object.keys(groups).sort(function (a, b) { return Number(a) - Number(b); }).map(function (cost) {
      var items = groups[cost].sort(function (a, b) {
        return a.def.kind.localeCompare(b.def.kind) || a.def.name.localeCompare(b.def.name, 'zh');
      });
      return '<div class="deck-group-title">' + cost + ' KREDITS</div>' + items.map(function (it) {
        var def = it.def;
        return '<div class="deck-row">' +
          '<span class="deck-copies">×' + it.copies + '</span>' +
          '<span class="deck-cost"><span>' + def.cost + '</span></span>' +
          '<span class="deck-name">' + esc(def.name) + '</span>' +
          '<span class="deck-type">' + (def.kind === 'unit' ? typeName(def) : '指令') + '</span>' +
        '</div>';
      }).join('');
    }).join('');
    return '<div class="modal deck-modal">' +
      '<div class="modal-head">' +
        '<div><div class="eyebrow">ORDER OF BATTLE / 卡组</div><h2 class="modal-title">' + esc(nation.name) + ' · 预组卡组</h2>' +
        '<p class="modal-sub">' + esc(nation.style) + ' · ' + esc(nation.description) + '</p></div>' +
        '<button type="button" class="modal-close" data-action="close-overlay" aria-label="关闭">' + icon('i-close') + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div class="deck-summary">' +
          '<div class="deck-summary-item">总张数<b>40</b></div>' +
          '<div class="deck-summary-item">可抽牌<b>39</b></div>' +
          '<div class="deck-summary-item">单位<b>' + totalUnits + '</b></div>' +
          '<div class="deck-summary-item">指令<b>' + totalOrders + '</b></div>' +
          '<div class="deck-summary-item">平均费用<b>' + (costSum / 39).toFixed(1) + '</b></div>' +
        '</div>' +
        '<div class="deck-grid">' + rows + '</div>' +
      '</div>' +
      '<div class="modal-foot"><button type="button" class="btn" data-action="close-overlay">关闭</button></div>' +
    '</div>';
  }

  function renderGameOverOverlay() {
    var g = App.game;
    var p = g.state.players[0];
    var ai = g.state.players[1];
    var winner = g.state.winner;
    var resultClass = winner === 1 ? 'is-loss' : (winner === null ? 'is-draw' : '');
    var resultText = winner === null ? '平局' : (winner === 0 ? '胜利' : '战败');
    var reason = g.state.endReason === 'surrender' ? '你选择了投降。' : (winner === 0 ? '敌方总部被摧毁。' : winner === 1 ? '你的总部被摧毁。' : '双方总部同时被摧毁。');
    var stats = p.stats;
    var rounds = Math.max(1, Math.ceil(g.state.turn / 2));
    return '<div class="modal gameover-modal">' +
      '<div class="modal-head">' +
        '<div><div class="eyebrow">AFTER ACTION REPORT / 战后报告</div><h2 class="modal-title">战斗结束</h2></div>' +
      '</div>' +
      '<div class="modal-body gameover-body">' +
        '<div class="gameover-matchup">' +
          emblem(p.nation) + esc(DATA.NATIONS[p.nation].name) +
          '<span class="vs">vs</span>' +
          emblem(ai.nation) + esc(DATA.NATIONS[ai.nation].name) +
        '</div>' +
        '<div class="gameover-result ' + resultClass + '">' + resultText + '</div>' +
        '<div class="gameover-reason">' + esc(reason) + '</div>' +
        '<div class="gameover-stats">' +
          '<div class="gameover-stat"><b>' + rounds + '</b><span>ROUNDS</span></div>' +
          '<div class="gameover-stat"><b>' + stats.damageDealt + '</b><span>DAMAGE</span></div>' +
          '<div class="gameover-stat"><b>' + stats.unitsLost + '</b><span>UNITS LOST</span></div>' +
          '<div class="gameover-stat"><b>' + stats.cardsPlayed + '</b><span>CARDS PLAYED</span></div>' +
        '</div>' +
        '<p class="modal-sub" style="margin-top:14px">总部防御力：你 ' + p.hqHp + ' · 敌军 ' + ai.hqHp + '</p>' +
      '</div>' +
      '<div class="modal-foot gameover-foot">' +
        '<button type="button" class="btn" data-action="main-menu">返回主菜单</button>' +
        '<button type="button" class="btn btn-primary" data-action="restart-battle">' + icon('i-flag') + ' 再战一局</button>' +
      '</div>' +
    '</div>';
  }

  function renderSurrenderOverlay() {
    return '<div class="modal confirm-modal">' +
      '<div class="modal-head"><div><div class="eyebrow">CONFIRM / 确认</div><h2 class="modal-title">退出战斗？</h2></div></div>' +
      '<div class="confirm-body">投降会立即结束本局并判定失败。<br><strong>战斗尚未结束，指挥官。</strong></div>' +
      '<div class="modal-foot">' +
        '<button type="button" class="btn" data-action="close-overlay">继续战斗</button>' +
        '<button type="button" class="btn btn-danger" data-action="confirm-surrender">确认投降</button>' +
      '</div>' +
    '</div>';
  }

  function renderOverlay() {
    if (!els.overlay) return;
    var type = overlayType();
    if (!type) {
      els.overlay.className = '';
      els.overlay.innerHTML = '';
      return;
    }
    var content = '';
    if (type === 'mulligan') content = renderMulliganOverlay();
    else if (type === 'rules') content = renderRulesOverlay();
    else if (type === 'deck') content = renderDeckOverlay();
    else if (type === 'gameover') content = renderGameOverOverlay();
    else if (type === 'surrender') content = renderSurrenderOverlay();
    var closeOnBackdrop = (type === 'rules' || type === 'deck' || type === 'surrender');
    els.overlay.className = 'overlay-root';
    els.overlay.innerHTML = '<div class="modal-backdrop"' + (closeOnBackdrop ? ' data-action="close-overlay"' : '') + '></div>' +
      '<div class="modal-shell">' + content + '</div>';
  }

  /* ────────────────────────────── 对局流程 ────────────────────────────── */

  function startBattle(opts) {
    opts = opts || {};
    Sound.ensure();
    if (els.banner) els.banner.innerHTML = '';
    if (els.fx) els.fx.innerHTML = '';
    if (els.toast) els.toast.innerHTML = '';
    hideTooltip();
    App.session += 1;
    App.screen = 'battle';
    App.game = new Engine.Game({
      playerNation: App.selectedNation,
      seed: opts.seed == null ? (Date.now() + Math.floor(Math.random() * 100000)) : opts.seed,
      firstPlayer: opts.firstPlayer
    });
    App.overlay = 'mulligan';
    App.deckNation = null;
    App.mulliganSelected = new Set();
    App.selectedCardUid = null;
    App.selectedUnitUid = null;
    App.hoverInfo = null;
    App.busy = false;
    App.aiRunning = false;
    App.gameOverSoundPlayed = false;
    render();
  }

  function clearSelection() {
    App.selectedCardUid = null;
    App.selectedUnitUid = null;
    App.hoverInfo = null;
  }

  function confirmMulligan() {
    if (!App.game || App.game.state.phase !== 'mulligan' || App.busy) return;
    App.busy = true;
    var uids = Array.from(App.mulliganSelected);
    var r1 = App.game.mulligan(0, uids);
    if (!r1.ok) {
      App.busy = false;
      toast(r1.reason, 'error');
      return;
    }
    App.game.autoMulligan(1);
    var res = App.game.beginBattle();
    App.busy = false;
    if (!res.ok) {
      toast(res.reason, 'error');
      return;
    }
    App.overlay = null;
    App.mulliganSelected = new Set();
    clearSelection();
    render();
    Sound.play('turn');
    if (App.game.state.active === 1) {
      beginAITurnFlow();
    } else {
      showBanner('你的回合', 'YOU HAVE THE INITIATIVE');
    }
  }

  function beginAITurnFlow() {
    if (!App.game || App.game.state.phase !== 'playing' || App.game.state.active !== 1) return;
    if (App.aiRunning) return;
    App.aiRunning = true;
    App.busy = true;
    clearSelection();
    render();
    showBanner('敌军回合', 'ENEMY COMMAND');
    Sound.play('turn');
    delay(520).then(function () { return runAITurn(); });
  }

  async function runAITurn() {
    if (!App.game || App.game.state.phase !== 'playing' || App.game.state.active !== 1) {
      App.aiRunning = false;
      App.busy = false;
      render();
      return;
    }
    var session = App.session;
    App.aiRunning = true;
    App.busy = true;
    var hooks = {
      wait: function (ms) { return delay(Math.min(300, ms || 160)); },
      beforeAction: async function (action) {
        if (App.session !== session) return;
        App.aiSnapshot = captureRects();
        if (action.type === 'attack') {
          await animateAttackStart(action.unitUid);
        }
      },
      afterAction: async function (payload) {
        if (App.session !== session) return;
        render();
        await animateEvents(payload.result ? payload.result.events : [], App.aiSnapshot, { actor: 'ai' });
        await delay(100);
      }
    };
    try {
      await AI.runTurn(App.game, hooks);
    } catch (err) {
      console.error('AI turn error', err);
      toast('AI 行动异常，已自动结束其回合。', 'error');
      try {
        if (App.game && App.game.state.phase === 'playing' && App.game.state.active === 1) App.game.endTurn();
      } catch (e2) { /* noop */ }
    }
    if (App.session !== session) return;
    App.aiRunning = false;
    App.busy = false;
    if (App.game.state.phase === 'gameover') {
      showGameOver();
      return;
    }
    // 保险：如果 AI 没有正常结束回合，帮它结束，避免卡死。
    if (App.game.state.active === 1) {
      App.game.endTurn();
    }
    render();
    if (App.game.state.active === 0) {
      showBanner('你的回合', 'YOUR COMMAND');
      Sound.play('turn');
    }
  }

  async function endHumanTurn() {
    if (!isInteractive() || !App.game || App.game.state.active !== 0) return;
    App.busy = true;
    clearSelection();
    var result = App.game.endTurn();
    App.busy = false;
    if (!result.ok) {
      toast(result.reason, 'error');
      render();
      return;
    }
    render();
    if (App.game.state.phase === 'gameover') {
      showGameOver();
      return;
    }
    beginAITurnFlow();
  }

  function showGameOver() {
    if (!App.game || App.game.state.phase !== 'gameover') return;
    App.aiRunning = false;
    App.busy = false;
    App.overlay = 'gameover';
    if (!App.gameOverSoundPlayed) {
      App.gameOverSoundPlayed = true;
      Sound.play(App.game.state.winner === 0 ? 'victory' : App.game.state.winner === 1 ? 'defeat' : 'turn');
    }
    render();
  }

  function finishPlayerAction() {
    App.busy = false;
    if (!App.game) return;
    if (App.game.state.phase === 'gameover') {
      showGameOver();
      return;
    }
    render();
  }

  function executePlayCard(cardUid, options) {
    if (!isInteractive()) return;
    var card = getHandCard(cardUid);
    if (!card) return;
    var def = App.game.getCardDef(card.defId);
    var check = App.game.getCardPlayability(0, cardUid);
    if (!check.ok) {
      toast(check.reason, 'error');
      return;
    }
    App.busy = true;
    var before = captureRects();
    var result = App.game.playCard(cardUid, options || {});
    if (!result.ok) {
      App.busy = false;
      toast(result.reason || '无法打出这张牌。', 'error');
      render();
      return;
    }
    clearSelection();
    render();
    Sound.play(def.kind === 'unit' ? 'deploy' : 'select');
    animateEvents(result.events, before, { actor: 'player' }).then(function () {
      finishPlayerAction();
    });
  }

  function executeAttack(unitUid, target) {
    if (!isInteractive()) return;
    var unit = getUnit(unitUid);
    if (!unit) return;
    App.busy = true;
    var before = captureRects();
    animateAttackStart(unitUid).then(function () {
      var result = App.game.attack(unitUid, target);
      if (!result.ok) {
        App.busy = false;
        toast(result.reason || '无法攻击该目标。', 'error');
        render();
        return;
      }
      clearSelection();
      render();
      animateEvents(result.events, before, { actor: 'player' }).then(function () {
        finishPlayerAction();
      });
    });
  }

  function executeMove(unitUid, zone, slot) {
    if (!isInteractive()) return;
    var unit = getUnit(unitUid);
    if (!unit) return;
    App.busy = true;
    var before = captureRects();
    var result = App.game.moveUnit(unitUid, { zone: zone, slot: slot });
    if (!result.ok) {
      App.busy = false;
      toast(result.reason || '无法移动到该位置。', 'error');
      render();
      return;
    }
    clearSelection();
    render();
    Sound.play('move');
    animateEvents(result.events, before, { actor: 'player' }).then(function () {
      finishPlayerAction();
    });
  }

  /* ────────────────────────────── 输入 ────────────────────────────── */

  function handleNationSelect(id) {
    if (!DATA.NATIONS[id]) return;
    App.selectedNation = id;
    try { localStorage.setItem('frontline.nation', id); } catch (e) { /* ignore */ }
    Sound.play('select');
    render();
  }

  function handleCardSelect(uid) {
    var g = App.game;
    if (!g || g.state.phase !== 'playing') return;
    if (!isInteractive()) {
      if (g.state.active === 1) toast('现在是对手的回合。', 'error');
      return;
    }
    var card = getHandCard(uid);
    if (!card) return;
    if (App.selectedCardUid === uid) {
      App.selectedCardUid = null;
      App.hoverInfo = null;
      render();
      return;
    }
    var check = g.getCardPlayability(0, uid);
    App.selectedCardUid = uid;
    App.selectedUnitUid = null;
    App.hoverInfo = null;
    Sound.play('select');
    render();
    if (!check.ok) toast(check.reason, 'error');
  }

  function handleSlotClick(owner, zone, slot) {
    if (!isInteractive()) return;
    var g = App.game;
    if (App.selectedCardUid) {
      var card = getHandCard(App.selectedCardUid);
      if (!card) return;
      var def = g.getCardDef(card.defId);
      if (def.kind === 'unit') {
        if (owner !== 0 || zone !== 'support') {
          toast('单位只能部署在自己的支援阵线。', 'error');
          return;
        }
        var playability = g.getCardPlayability(0, card.uid);
        if (!playability.ok) { toast(playability.reason, 'error'); return; }
        executePlayCard(card.uid, { slot: slot });
        return;
      }
      toast('请选择该指令的目标。', 'error');
      return;
    }
    if (App.selectedUnitUid) {
      var unit = getUnit(App.selectedUnitUid);
      if (!unit || unit.owner !== 0) return;
      var info = g.getUnitActionInfo(unit.uid);
      if (!info) return;
      var valid = info.moveTargets.some(function (m) { return m.zone === zone && m.slot === slot; });
      if (valid) executeMove(unit.uid, zone, slot);
      else {
        var occupied = zone === 'support' ? playerOf(owner).support[slot] : g.state.front[slot];
        toast(occupied ? '该位置已被占用。' : '现在不能移动到这个位置。', 'error');
      }
    }
  }

  function handleUnitClick(uid) {
    var g = App.game;
    var unit = getUnit(uid);
    if (!unit || !g) return;
    if (!isInteractive()) {
      App.hoverInfo = { kind: 'unit', uid: uid };
      updateIntel();
      return;
    }
    if (App.selectedCardUid) {
      var card = getHandCard(App.selectedCardUid);
      if (!card) return;
      var def = g.getCardDef(card.defId);
      if (def.kind === 'order') {
        if (def.target) {
          var targets = g.getOrderTargets(0, card.uid);
          if (targets.some(function (u) { return u.uid === uid; })) {
            executePlayCard(card.uid, { targetUid: uid });
          } else {
            toast('该单位不是合法目标。', 'error');
          }
        } else {
          toast('这张指令无需目标。点击“施放”。', 'error');
        }
        return;
      }
      App.selectedCardUid = null;
    }
    if (App.selectedUnitUid === uid) {
      App.selectedUnitUid = null;
      render();
      return;
    }
    if (App.selectedUnitUid) {
      var attacker = getUnit(App.selectedUnitUid);
      if (attacker && attacker.owner === 0 && g.state.active === 0) {
        var info = g.getUnitActionInfo(attacker.uid);
        var isTarget = info && info.attackTargets.some(function (t) { return t.kind === 'unit' && t.uid === uid; });
        if (isTarget) {
          executeAttack(attacker.uid, { kind: 'unit', uid: uid });
          return;
        }
      }
    }
    if (unit.owner === 0 && g.state.active === 0) {
      App.selectedUnitUid = uid;
      App.selectedCardUid = null;
      App.hoverInfo = null;
      Sound.play('select');
      render();
    } else {
      App.hoverInfo = { kind: 'unit', uid: uid };
      updateIntel();
    }
  }

  function handleHQClick(playerIndex) {
    var g = App.game;
    if (!g) return;
    if (!isInteractive()) {
      App.hoverInfo = { kind: 'hq', player: playerIndex };
      updateIntel();
      return;
    }
    if (App.selectedUnitUid) {
      var unit = getUnit(App.selectedUnitUid);
      if (unit && unit.owner === 0 && playerIndex === 1) {
        var info = g.getUnitActionInfo(unit.uid);
        var canHit = info && info.attackTargets.some(function (t) { return t.kind === 'hq'; });
        if (canHit) {
          executeAttack(unit.uid, { kind: 'hq', owner: 1 });
          return;
        }
        toast('敌方总部当前无法被该单位攻击。', 'error');
        return;
      }
    }
    App.hoverInfo = { kind: 'hq', player: playerIndex };
    updateIntel();
  }

  function toggleMulligan(uid) {
    if (!App.game || App.game.state.phase !== 'mulligan' || App.busy) return;
    if (App.mulliganSelected.has(uid)) App.mulliganSelected.delete(uid);
    else App.mulliganSelected.add(uid);
    Sound.play('select');
    renderOverlay();
  }

  function castSelectedOrder() {
    if (!isInteractive()) return;
    var card = selectedCard();
    if (!card) return;
    var def = App.game.getCardDef(card.defId);
    if (def.kind !== 'order') return;
    if (def.target) {
      var targets = App.game.getOrderTargets(0, card.uid);
      if (targets.length === 0) { toast('没有合法目标。', 'error'); return; }
      toast('这张指令需要先选择目标。', 'error');
      return;
    }
    executePlayCard(card.uid, {});
  }

  function handleAction(actionEl) {
    var action = actionEl.getAttribute('data-action');
    if (!action) return;
    switch (action) {
      case 'select-nation':
        handleNationSelect(actionEl.getAttribute('data-nation'));
        break;
      case 'start-battle':
        if (App.screen === 'menu') startBattle();
        break;
      case 'open-rules':
        if (App.busy || App.aiRunning) return;
        if (App.game && App.game.state.phase === 'mulligan') return;
        App.overlay = 'rules';
        render();
        break;
      case 'open-deck':
        App.deckNation = App.selectedNation;
        App.overlay = 'deck';
        render();
        break;
      case 'close-overlay':
        if (App.overlay === 'gameover') return;
        App.overlay = null;
        render();
        break;
      case 'toggle-sound':
        App.soundOn = !App.soundOn;
        try { localStorage.setItem('frontline.sound', App.soundOn ? '1' : '0'); } catch (e) { /* ignore */ }
        if (App.soundOn) { Sound.ensure(); Sound.play('select'); }
        render();
        break;
      case 'mulligan-toggle':
        toggleMulligan(actionEl.getAttribute('data-card-uid'));
        break;
      case 'mulligan-clear':
        App.mulliganSelected.clear();
        renderOverlay();
        break;
      case 'confirm-mulligan':
        confirmMulligan();
        break;
      case 'select-card':
        handleCardSelect(actionEl.getAttribute('data-card-uid'));
        break;
      case 'cast-order':
        castSelectedOrder();
        break;
      case 'cancel-selection':
        clearSelection();
        render();
        break;
      case 'slot':
        handleSlotClick(Number(actionEl.getAttribute('data-slot-owner')), actionEl.getAttribute('data-zone'), Number(actionEl.getAttribute('data-slot')));
        break;
      case 'unit':
        handleUnitClick(actionEl.getAttribute('data-unit-uid'));
        break;
      case 'hq':
        handleHQClick(Number(actionEl.getAttribute('data-hq-player')));
        break;
      case 'end-turn':
        endHumanTurn();
        break;
      case 'surrender':
        if (!isInteractive()) return;
        App.overlay = 'surrender';
        render();
        break;
      case 'confirm-surrender':
        if (!App.game || App.game.state.phase !== 'playing') return;
        App.game.surrender(0);
        App.overlay = 'gameover';
        showGameOver();
        break;
      case 'restart-battle':
        startBattle();
        break;
      case 'main-menu':
        App.session += 1;
        App.game = null;
        App.screen = 'menu';
        App.overlay = null;
        App.aiRunning = false;
        App.busy = false;
        if (els.banner) els.banner.innerHTML = '';
        if (els.fx) els.fx.innerHTML = '';
        if (els.toast) els.toast.innerHTML = '';
        hideTooltip();
        clearSelection();
        render();
        break;
      default:
        break;
    }
  }

  function onClick(event) {
    var actionEl = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!actionEl) return;
    // 卡牌内部的 keyword chip 也会冒泡到卡牌按钮，这没关系。
    handleAction(actionEl);
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    if ((event.key === 'Enter' || event.key === ' ') && document.activeElement &&
      document.activeElement.matches && document.activeElement.matches('[data-action="slot"][role="button"]')) {
      event.preventDefault();
      document.activeElement.click();
      return;
    }
    if (event.key === 'Escape') {
      if (App.overlay === 'rules' || App.overlay === 'deck' || App.overlay === 'surrender') {
        App.overlay = null;
        render();
        return;
      }
      if (App.selectedCardUid || App.selectedUnitUid) {
        clearSelection();
        render();
      }
      return;
    }
    if (event.key === 'e' || event.key === 'E') {
      if (App.overlay || App.busy || App.aiRunning) return;
      if (App.screen === 'battle' && App.game && App.game.state.phase === 'playing' && App.game.state.active === 0) {
        event.preventDefault();
        endHumanTurn();
      }
    }
  }

  /* ────────────────────────────── 悬停 / 提示 ────────────────────────────── */

  function showTooltip(text, x, y) {
    if (!els.tooltip || !text) return;
    els.tooltip.textContent = text;
    els.tooltip.classList.add('is-visible');
    var maxX = window.innerWidth - Math.min(320, window.innerWidth * 0.8) - 16;
    var left = Math.min(x + 14, maxX);
    var top = Math.min(y + 16, window.innerHeight - 100);
    els.tooltip.style.left = Math.max(8, left) + 'px';
    els.tooltip.style.top = Math.max(8, top) + 'px';
  }

  function hideTooltip() {
    if (els.tooltip) els.tooltip.classList.remove('is-visible');
  }

  function onPointerOver(event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var cardEl = target.closest('[data-info-card]');
    var unitEl = target.closest('[data-info-unit]');
    var hqEl = target.closest('[data-info-hq]');
    var next = null;
    if (cardEl) next = { kind: 'card', uid: cardEl.getAttribute('data-info-card') };
    else if (unitEl) next = { kind: 'unit', uid: unitEl.getAttribute('data-info-unit') };
    else if (hqEl) next = { kind: 'hq', player: Number(hqEl.getAttribute('data-info-hq')) };
    if (next) {
      var prev = App.hoverInfo;
      if (!prev || prev.kind !== next.kind || prev.uid !== next.uid || prev.player !== next.player) {
        App.hoverInfo = next;
        updateIntel();
      }
    } else if (App.hoverInfo) {
      App.hoverInfo = null;
      updateIntel();
    }

    var tipEl = target.closest('[data-tip]');
    if (tipEl) {
      showTooltip(tipEl.getAttribute('data-tip'), event.clientX, event.clientY);
    } else {
      hideTooltip();
    }
  }

  function onPointerMove(event) {
    if (els.tooltip && els.tooltip.classList.contains('is-visible')) {
      showTooltip(els.tooltip.textContent, event.clientX, event.clientY);
    }
  }

  function onPointerOut(event) {
    var tipEl = event.target.closest ? event.target.closest('[data-tip]') : null;
    if (tipEl) {
      var related = event.relatedTarget;
      if (!related || !related.closest || !related.closest('[data-tip]')) hideTooltip();
    }
    // 只有当离开所有信息载体时才清空悬停信息；pointerover 会处理新目标。
    var infoEl = event.target.closest ? (event.target.closest('[data-info-card]') || event.target.closest('[data-info-unit]') || event.target.closest('[data-info-hq]')) : null;
    if (infoEl) {
      var related2 = event.relatedTarget;
      if (!related2 || !related2.closest || !related2.closest('[data-info-card],[data-info-unit],[data-info-hq]')) {
        App.hoverInfo = null;
        updateIntel();
      }
    }
  }

  function onPointerDown() {
    Sound.ensure();
  }

  function toast(message, type) {
    if (!els.toast) return;
    var el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' is-error' : '');
    el.textContent = message;
    els.toast.appendChild(el);
    setTimeout(function () {
      el.classList.add('is-out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 220);
    }, 2200);
  }

  function showBanner(main, sub, enemy) {
    if (!els.banner) return;
    var layer = els.banner;
    var now = Date.now();
    if (now - App.lastBanner < 500) return;
    App.lastBanner = now;
    layer.innerHTML = '<div class="turn-banner ' + (enemy ? 'is-enemy' : '') + '">' +
      '<div class="banner-kicker">FRONTLINE // COMMAND</div>' +
      '<div class="banner-main">' + esc(main) + '</div>' +
      '<div class="banner-sub">' + esc(sub || '') + '</div>' +
    '</div>';
    setTimeout(function () {
      if (layer.firstChild) layer.innerHTML = '';
    }, 1750);
  }

  /* ────────────────────────────── FX ────────────────────────────── */

  function captureRects() {
    var map = {};
    document.querySelectorAll('[data-fx-uid]').forEach(function (el) {
      var r = el.getBoundingClientRect();
      map[el.getAttribute('data-fx-uid')] = {
        left: r.left, top: r.top, width: r.width, height: r.height,
        cx: r.left + r.width / 2, cy: r.top + r.height / 2
      };
    });
    return map;
  }

  function rectForUid(uid, before) {
    var el = document.querySelector('[data-fx-uid="' + uid + '"]');
    if (el) {
      var r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    }
    return before ? before[uid] : null;
  }

  function fxRect(uid, before) {
    return rectForUid(uid, before);
  }

  function addFloat(text, rect, cls, offsetX) {
    if (!rect || !els.fx) return;
    var el = document.createElement('div');
    el.className = 'fx-damage ' + (cls || '');
    el.textContent = text;
    el.style.left = (rect.cx + (offsetX || 0)) + 'px';
    el.style.top = (rect.cy - 6) + 'px';
    els.fx.appendChild(el);
  }

  function addRing(rect, gold) {
    if (!rect || !els.fx) return;
    var el = document.createElement('div');
    el.className = 'fx-ring' + (gold ? ' is-gold' : '');
    el.style.left = rect.cx + 'px';
    el.style.top = rect.cy + 'px';
    els.fx.appendChild(el);
  }

  function addDeath(rect) {
    if (!rect || !els.fx) return;
    var el = document.createElement('div');
    el.className = 'fx-death';
    el.innerHTML = '<svg class="icon" style="width:100%;height:100%"><use href="#i-skull"></use></svg>';
    el.style.left = rect.cx + 'px';
    el.style.top = rect.cy + 'px';
    els.fx.appendChild(el);
  }

  function addTrace(from, to) {
    if (!from || !to || !els.fx) return;
    var dx = to.cx - from.cx;
    var dy = to.cy - from.cy;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var angle = Math.atan2(dy, dx) * 180 / Math.PI;
    var wrap = document.createElement('div');
    wrap.style.position = 'absolute';
    wrap.style.left = from.cx + 'px';
    wrap.style.top = from.cy + 'px';
    wrap.style.width = dist + 'px';
    wrap.style.transformOrigin = '0 50%';
    wrap.style.transform = 'rotate(' + angle + 'deg)';
    wrap.innerHTML = '<div class="fx-trace" style="width:100%;height:1px"></div>';
    els.fx.appendChild(wrap);
  }

  async function animateAttackStart(unitUid) {
    var el = document.querySelector('[data-fx-uid="' + unitUid + '"]');
    if (el) el.classList.add('is-lunging');
    Sound.play('attack');
    await delay(120);
  }

  async function animateEvents(events, beforeRects, opts) {
    if (!events || !events.length) return;
    opts = opts || {};
    if (!els.fx) return;
    els.fx.innerHTML = '';
    var attack = events.find(function (e) { return e.type === 'attack'; });
    var damageEvents = events.filter(function (e) { return e.type === 'damageUnit' || e.type === 'damageHQ'; });
    var deathEvents = events.filter(function (e) { return e.type === 'death'; });
    var deployEvents = events.filter(function (e) { return e.type === 'deploy'; });
    var healEvents = events.filter(function (e) { return e.type === 'healHQ' || e.type === 'healUnit' || e.type === 'repairUnit'; });
    var hasHqDamage = damageEvents.some(function (e) { return e.type === 'damageHQ'; });

    if (attack) {
      var from = fxRect(attack.attackerUid, beforeRects);
      var to;
      if (attack.targetKind === 'hq') {
        to = fxRect('hq-' + (1 - attack.player), beforeRects);
      } else {
        to = fxRect(attack.targetUid, beforeRects);
      }
      addTrace(from, to);
      if (to) addRing(to, false);
    }

    var delays = 0;
    damageEvents.forEach(function (ev, idx) {
      var rect;
      if (ev.type === 'damageHQ') rect = fxRect('hq-' + ev.player, beforeRects);
      else rect = fxRect(ev.targetUid, beforeRects);
      if (!rect) return;
      if (ev.amount > 0) {
        var isHq = ev.type === 'damageHQ';
        addFloat('-' + ev.amount, rect, isHq ? 'is-hq' : '', (idx % 2 ? 9 : -9));
        if (isHq) {
          var appEl = document.getElementById('app');
          if (appEl) {
            appEl.classList.remove('screen-shake');
            void appEl.offsetWidth;
            appEl.classList.add('screen-shake');
            setTimeout(function () { appEl.classList.remove('screen-shake'); }, 340);
          }
          Sound.play('hq');
        } else {
          Sound.play('hit');
        }
      }
      if (ev.absorbed > 0) {
        var sub = document.createElement('div');
        sub.className = 'fx-sub';
        sub.textContent = '装甲抵挡 ' + ev.absorbed;
        sub.style.left = rect.cx + 'px';
        sub.style.top = (rect.cy + 17) + 'px';
        els.fx.appendChild(sub);
      }
      var el = document.querySelector('[data-fx-uid="' + (ev.type === 'damageHQ' ? 'hq-' + ev.player : ev.targetUid) + '"]');
      if (el) {
        el.classList.remove('is-hit');
        void el.offsetWidth;
        el.classList.add('is-hit');
        setTimeout(function () { el.classList.remove('is-hit'); }, 400);
      }
    });

    deathEvents.forEach(function (ev) {
      var rect = beforeRects ? beforeRects[ev.unitUid] : null;
      if (rect) addDeath(rect);
    });
    if (deathEvents.length) Sound.play('death');

    deployEvents.forEach(function (ev) {
      var rect = rectForUid(ev.unitUid, null);
      if (rect) addRing(rect, true);
    });
    if (deployEvents.length && !damageEvents.length) Sound.play('deploy');

    if (healEvents.length) {
      healEvents.forEach(function (ev) {
        var rect = ev.type === 'healHQ' ? rectForUid('hq-' + ev.player, beforeRects) : rectForUid(ev.targetUid, beforeRects);
        if (rect && (ev.amount || 0) > 0) addFloat('+' + (ev.amount || (ev.type === 'repairUnit' ? '修' : 0)), rect, 'is-heal');
      });
      Sound.play('heal');
    }

    // Only wait if something visible happened.
    var visual = !!(attack || damageEvents.length || deathEvents.length || deployEvents.length || healEvents.length);
    if (visual) await delay(330);
    if (els.fx) els.fx.innerHTML = '';
  }

  /* ────────────────────────────── 初始化 ────────────────────────────── */

  function init() {
    try {
      var snd = localStorage.getItem('frontline.sound');
      if (snd === '0') App.soundOn = false;
      var nat = localStorage.getItem('frontline.nation');
      if (nat && DATA.NATIONS[nat]) App.selectedNation = nat;
    } catch (e) { /* ignore */ }

    els.app = document.getElementById('app');
    els.overlay = document.getElementById('overlay-root');
    els.fx = document.getElementById('fx-layer');
    els.banner = document.getElementById('banner-layer');
    els.toast = document.getElementById('toast-layer');
    els.tooltip = document.getElementById('tooltip');

    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerover', onPointerOver);
    document.addEventListener('pointerout', onPointerOut);
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('scroll', hideTooltip, true);
    window.addEventListener('resize', hideTooltip);

    render();

    // 隐藏的开发参数：便于本地截图/自动化检查，不影响正常游玩。
    try {
      var params = new URLSearchParams(window.location.search);
      var screenParam = params.get('screen');
      if (screenParam === 'mulligan' || screenParam === 'game') {
        var natParam = params.get('nation');
        if (natParam && DATA.NATIONS[natParam]) App.selectedNation = natParam;
        var first = params.get('first') === '1' ? 1 : 0;
        startBattle({ firstPlayer: first });
        if (screenParam === 'game') {
          App.game.mulligan(0, []);
          App.game.autoMulligan(1);
          App.game.beginBattle();
          App.overlay = null;
          App.mulliganSelected = new Set();
          App.busy = false;
          App.aiRunning = false;
          render();
        }
      }
    } catch (e) { /* ignore */ }

    // 开发/自动化检查入口。正常 UI 不会调用。
    window.__FRONTLINE__ = {
      app: App,
      get game() { return App.game; },
      startBattle: startBattle,
      render: render
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
