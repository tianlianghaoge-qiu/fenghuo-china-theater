/* 烽火 · 中国战场 — 界面 / 交互 / 音效
 * 复用西线模式的美术语言，但使用独立的规则引擎与双前线/地形布局。
 */
(function () {
  'use strict';

  var DATA = window.ChinaData;
  var Engine = window.ChinaEngine;
  var AI = window.ChinaAI;
  if (!DATA || !Engine || !AI) {
    document.body.innerHTML = '<div style="padding:40px;color:#eee;font-family:sans-serif">中国战场资源加载失败，请确认 js/ 文件完整。</div>';
    return;
  }

  var TYPE = window.ChinaUI.TYPE;
  var TERRAIN_ICON = window.ChinaUI.TERRAIN_ICON;
  var EMBLEM_SVG = window.ChinaUI.EMBLEM_SVG;

  var App = {
    screen: 'menu',
    game: null,
    selectedFaction: 'ccp',
    selectedAlly: 'kmt',
    selectedCommander: 'ccp_cmd_1',
    selectedDeckId: null,
    overlay: null,
    selectedCardUid: null,
    selectedUnitUid: null,
    hoverInfo: null,
    busy: false,
    aiRunning: false,
    session: 0,
    soundOn: true,
    voiceOn: false,
    gameOverSoundPlayed: false,
    deckViewerFaction: null,
    lastHandUids: [],
    lastSelectedHandUid: null,
    lastLogLength: 0,
    logNewCount: 0,
    battleEpoch: Date.now(),
    lastRenderedScreen: null,
    enterScreen: true,
    logOpen: true,
    logWidth: 232,
    logResizing: false,
    logDragStart: 0,
    logDragWidth: 232,
    hoverAnchor: null,
    settingsReturn: null,
    isDesktop: false,
    reduceMotion: false,
    lastTurnKey: null,
    turnBannerUntil: 0,
    turnBannerTimers: []
  };

  var els = {};
  var Motion = window.ChinaMotion;
  var Audio = window.ChinaAudio;
  var Sound = {
    ensure: function () {
      if (App.soundOn && Audio) Audio.unlock();
    },
    play: function (name, opts) {
      if (App.soundOn && Audio) Audio.play(name, opts);
    },
    card: function (def, phase, opts) {
      if (App.soundOn && Audio) Audio.card(def, phase, opts);
    },
    speak: function (text) {
      if (App.soundOn && Audio) Audio.speak(text);
    }
  };

  /* ───────────────────────── 基础工具 ───────────────────────── */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function attr(s) { return esc(s); }
  function icon(name, cls) { return '<svg class="icon ' + (cls || '') + '" aria-hidden="true"><use href="#' + name + '"></use></svg>'; }
  function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function metaFor(id) { return DATA.FACTIONS[id] || DATA.ALLIES[id] || { name: id, color: '#777', dark: '#222', accent: '#ccc', emblem: 'star' }; }
  function factionMeta(id) { return DATA.FACTIONS[id]; }
  function allyMeta(id) { return DATA.ALLIES[id]; }
  function commanderMeta(id) { return DATA.COMMANDERS[id]; }
  function emblem(id, cls) {
    var m = metaFor(id);
    return '<span class="china-emblem em-' + (m.emblem || 'star') + ' ' + (cls || '') + '">' +
      (EMBLEM_SVG[m.emblem] || EMBLEM_SVG.star) + '</span>';
  }
  function nationVars(id) {
    var m = metaFor(id);
    return '--nc:' + m.color + ';--nd:' + m.dark + ';--na:' + (m.accent || '#c9a66b') + ';';
  }
  function typeIcon(type) {
    var t = TYPE[type] || TYPE.infantry;
    return icon(t.icon);
  }
  function unitLabel(unit) {
    return (unit.owner === 0 ? '你' : '敌军') + '「' + App.game.getCardDef(unit.cardId).name + '」';
  }
  function isHumanTurn() { return !!(App.game && App.game.state.phase === 'playing' && App.game.state.active === 0); }
  function isInteractive() {
    return !!(App.game && App.game.state.phase === 'playing' && App.game.state.active === 0 &&
      !App.busy && !App.aiRunning && !App.overlay && App.screen === 'battle');
  }
  function getHandCard(uid) {
    if (!App.game) return null;
    var p = App.game.state.players[0];
    for (var i = 0; i < p.hand.length; i++) if (p.hand[i].uid === uid) return p.hand[i];
    return null;
  }
  function getUnit(uid) { return App.game ? App.game.findUnit(uid) : null; }
  function selectedCard() { return App.selectedCardUid ? getHandCard(App.selectedCardUid) : null; }
  function selectedDef() { var c = selectedCard(); return c ? App.game.getCardDef(c.defId) : null; }
  function selectedUnit() { return App.selectedUnitUid ? getUnit(App.selectedUnitUid) : null; }

  function defKeywords(def) {
    var out = [];
    (def.keywords || []).forEach(function (id) {
      var k = DATA.KEYWORDS[id];
      if (k) out.push({ id: id, name: k.name, short: k.short, desc: k.desc });
    });
    return out;
  }
  function unitKeywords(unit) {
    var out = [], seen = {};
    (unit.keywords || []).forEach(function (id) {
      if (seen[id]) return;
      seen[id] = true;
      var k = DATA.KEYWORDS[id];
      if (k) out.push({ id: id, name: k.name, short: k.short, desc: k.desc });
    });
    return out;
  }
  function keywordChips(entries, limit) {
    return entries.slice(0, limit || 3).map(function (k) {
      return '<span class="kw" data-tip="' + attr(k.name + '：' + k.desc) + '">' + esc(k.short) + '</span>';
    }).join('');
  }
  function keywordDescHtml(entries) {
    return entries.map(function (k) {
      return '<div class="intel-kw-row"><b>' + esc(k.name) + '</b><span>' + esc(k.desc) + '</span></div>';
    }).join('');
  }
  function orderArtIcon(def) {
    var kinds = (def.effects || []).map(function (e) { return e.kind; });
    if (kinds.indexOf('damage') !== -1) return 'i-crosshair';
    if (kinds.indexOf('draw') !== -1) return 'i-scroll';
    if (kinds.indexOf('gainKredit') !== -1) return 'i-kredit';
    if (kinds.indexOf('healHQ') !== -1) return 'i-shield';
    if (kinds.indexOf('summon') !== -1) return 'i-infantry';
    if (kinds.indexOf('buffAll') !== -1 || kinds.indexOf('buff') !== -1) return 'i-sword';
    return 'i-order';
  }

  function cardArtUrl(def) {
    return 'assets/cards/' + encodeURIComponent(def.id) + '.webp';
  }

  function cardArtMarkup(def, compact) {
    return '<img class="card-art-img" src="' + cardArtUrl(def) + '" alt="" ' +
      'loading="eager" decoding="async" draggable="false" ' +
      'onerror="if(!this.dataset.fb){this.dataset.fb=\'1\';this.src=\'assets/cards/_fallback.webp\'}else{this.style.opacity=\'0\'}">' +
      '<span class="card-art-scrim" aria-hidden="true"></span>' +
      (compact ? '' : '<span class="card-art-stamp">' + esc(TYPE[def.type].short) + '</span>');
  }

  /* ───────────────────────── 卡牌渲染 ───────────────────────── */

  function cardStyleVars(def, unit) {
    var style = nationVars(def.faction);
    if (unit && unit.ready) {
      var phase = (Date.now() - (App.battleEpoch || Date.now())) % 2800;
      style += '--ready-delay:-' + phase + 'ms;';
    }
    return style;
  }

  function cardMarkup(def, opts) {
    opts = opts || {};
    var unit = opts.unit || null;
    var mode = opts.mode || 'hand';
    var front = mode === 'front';
    var board = mode === 'support' || front;
    var meta = metaFor(def.faction);
    var entries = unit ? unitKeywords(unit) : defKeywords(def);
    var atk = unit ? App.game.getAttack(unit) : def.attack;
    var dfn = unit ? App.game.getDefense(unit) : def.defense;
    var classes = ['card'];
    if (front) classes.push('unit-card', 'china-front-card');
    else if (mode === 'support') classes.push('unit-card');
    else classes.push('hand-card');
    if (opts.selected) classes.push('is-selected');
    if (opts.targetable) classes.push('is-targetable');
    if (opts.disabled) classes.push('is-disabled');
    if (opts.unaffordable) classes.push('is-unaffordable');
    var activeOwner = !!(unit && App.game.state.phase === 'playing' && App.game.state.active === unit.owner);
    if (front) {
      if (activeOwner && unit.ready) classes.push('is-ready');
      else if (activeOwner) classes.push('is-spent');
    } else if (mode === 'support' && activeOwner && !unit.ready) {
      classes.push('is-exhausted');
    }
    var data = ' data-def-id="' + attr(def.id) + '" data-card-type="' + attr(def.type) + '"';
    if (mode === 'hand') data += ' data-card-uid="' + attr(opts.uid) + '" data-info-card="' + attr(opts.uid) + '" data-action="select-card"';
    else data += ' data-unit-uid="' + attr(unit.uid) + '" data-info-unit="' + attr(unit.uid) + '" data-fx-uid="' + attr(unit.uid) + '" data-action="unit"';
    var aria = def.name + '，' + TYPE[def.type].name + '，费用 ' + def.cost;
    if (def.kind === 'unit') aria += '，攻击 ' + atk + '，防御 ' + dfn;
    if (entries.length) aria += '，关键词 ' + entries.map(function (e) { return e.name; }).join('、');
    if (def.text) aria += '。' + def.text;

    if (front) {
      return '<button type="button" class="' + classes.join(' ') + '" style="' + cardStyleVars(def, unit) + '"' + data +
        ' aria-label="' + attr(aria) + '" title="' + attr(def.name + (def.text ? '｜' + def.text : '')) + '">' +
        '<span class="china-fc-head">' +
          '<span class="card-type-icon">' + typeIcon(def.type) + '</span>' +
        '</span>' +
        '<span class="china-fc-name">' + esc(def.name) + '</span>' +
        '<span class="china-fc-art">' + cardArtMarkup(def, true) + '</span>' +
        '<span class="china-fc-body" aria-hidden="true">' + typeIcon(def.type) + '</span>' +
        '<span class="china-fc-kws">' + keywordChips(entries, 3) + '</span>' +
        '<span class="china-fc-stats">' +
          '<span class="china-fc-atk">' + icon('i-sword') + atk + '</span>' +
          '<span class="china-fc-def">' + icon('i-shield') + dfn + '</span>' +
        '</span>' +
        (unit.damage > 0 ? '<span class="china-front-damage">-' + unit.damage + '</span>' : '') +
        (unit.keywords.indexOf('stealth') !== -1 ? '<span class="china-unit-stealth" aria-hidden="true"></span>' : '') +
        '<span class="card-glare" aria-hidden="true"></span>' +
      '</button>';
    }

    var statBlock = def.kind === 'unit'
      ? '<span class="card-stats">' +
          '<span class="card-stat attack">' + icon('i-sword') + atk + '</span>' +
          '<span class="card-stat defense' + (unit && unit.damage > 0 ? ' is-damaged' : '') + '">' + icon('i-shield') + dfn + '</span>' +
        '</span>'
      : '<span class="card-order-label">指令</span>';
    return '<button type="button" class="' + classes.join(' ') + '" style="' + cardStyleVars(def, unit) + '"' + data +
      ' aria-label="' + attr(aria) + '" title="' + attr(def.name + (def.text ? '｜' + def.text : '')) + '">' +
      '<span class="card-frame" aria-hidden="true"></span>' +
      '<span class="card-top">' +
        '<span class="card-cost">' + def.cost + '</span>' +
        '<span class="card-type-icon" data-tip="' + attr(TYPE[def.type].name) + '">' + typeIcon(def.kind === 'order' ? 'order' : def.type) + '</span>' +
      '</span>' +
      '<span class="card-name">' + esc(def.name) + '</span>' +
      '<span class="card-art has-art ' + (def.kind === 'order' ? 'card-order-art' : '') + '">' +
        cardArtMarkup(def, false) +
        '<span class="card-art-corner">' + esc(meta.name) + ' · ' + TYPE[def.type].short + '</span>' +
        '<span class="card-art-icon">' + (def.kind === 'order' ? icon(orderArtIcon(def)) : typeIcon(def.type)) + '</span>' +
      '</span>' +
      '<span class="card-kws">' + keywordChips(entries, board ? 3 : 4) + '</span>' +
      '<span class="card-foot">' + statBlock + '<span class="card-nation-code">' + esc(meta.name) + '</span></span>' +
      (unit && unit.keywords.indexOf('stealth') !== -1 ? '<span class="china-unit-stealth" aria-hidden="true"></span>' : '') +
      (unit && unit.damage > 0 ? '<span class="unit-damage-flag" style="right:5px;bottom:20px">-' + unit.damage + '</span>' : '') +
      '<span class="card-glare" aria-hidden="true"></span>' +
    '</button>';
  }

  function handCardMarkup(card, ctx) {
    var def = App.game.getCardDef(card.defId);
    var check = App.game.getPlayability(card.uid);
    var interactive = ctx.interactive;
    return cardMarkup(def, {
      mode: 'hand',
      uid: card.uid,
      selected: App.selectedCardUid === card.uid,
      disabled: !interactive || !check.ok,
      unaffordable: App.game.state.players[0].kredits < def.cost
    });
  }

  /* ───────────────────────── 主菜单 ───────────────────────── */

  function setFactionDefaults(faction) {
    App.selectedFaction = faction;
    App.selectedAlly = DATA.FACTIONS[faction].allies[0];
    App.selectedCommander = DATA.FACTIONS[faction].commanders[0];
    App.selectedDeckId = null;
  }

  function renderMenu(detached) {
    var faction = DATA.FACTIONS[App.selectedFaction];
    var ally = allyMeta(App.selectedAlly);
    var cmd = commanderMeta(App.selectedCommander);
    var factionOptions = DATA.FACTION_ORDER.map(function (id) {
      var f = DATA.FACTIONS[id];
      return '<button type="button" class="nation-option ' + (id === App.selectedFaction ? 'is-selected' : '') + '"' +
        ' data-action="select-faction" data-faction="' + id + '" aria-pressed="' + (id === App.selectedFaction ? 'true' : 'false') + '" style="' + nationVars(id) + '">' +
        emblem(id) +
        '<span class="nation-option-main"><span class="nation-option-title">' + esc(f.name) + '</span>' +
        '<span class="nation-option-sub">' + esc(f.style) + ' · ' + esc(f.full) + '</span></span>' +
      '</button>';
    }).join('');
    var allyOptions = faction.allies.map(function (id) {
      var a = allyMeta(id);
      return '<button type="button" class="china-ally-option ' + (id === App.selectedAlly ? 'is-selected' : '') + '" data-action="select-ally" data-ally="' + id + '">' +
        '<span class="china-ally-top">' + emblem(id) + '<b>' + esc(a.name) + '</b></span>' +
        '<span>' + esc(a.style) + '</span>' +
      '</button>';
    }).join('');
    var cmdOptions = faction.commanders.map(function (id) {
      var c = commanderMeta(id);
      return '<button type="button" class="china-commander-option ' + (id === App.selectedCommander ? 'is-selected' : '') + '" data-action="select-commander" data-commander="' + id + '">' +
        '<span class="china-commander-top"><b>' + esc(c.name) + '</b><span class="china-cmd-hq">总部 +' + c.hqBonus + '</span></span>' +
        '<p>' + esc(c.passiveText) + '</p>' +
      '</button>';
    }).join('');
    return '<div class="screen menu-screen china-menu' + (!detached && App.enterScreen ? ' menu-enter' : '') + '" data-faction="' + esc(faction.id) + '">' +
      '<div class="menu-ambient" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>' +
      '<div class="menu-top">' +
        '<div class="menu-brand"><span class="menu-brand-mark" aria-hidden="true"></span><span class="menu-brand-word">烽火 <em>中国战场</em></span>' +
          (App.isDesktop ? '<span class="desktop-chip">桌面版</span>' : '') +
        '</div>' +
        '<div class="menu-nav">' +
          '<a class="china-back-link" href="index.html">西线模式</a>' +
          '<button type="button" class="btn btn-ghost btn-small" data-action="open-settings">' + icon('i-settings') + ' 设置</button>' +
          '<button type="button" class="btn btn-ghost btn-small" data-action="open-rules">' + icon('i-rules') + ' 战场规则</button>' +
          '<button type="button" class="btn btn-ghost btn-small" data-action="toggle-sound">' + icon(App.soundOn ? 'i-volume' : 'i-mute') + ' ' + (App.soundOn ? '音效开' : '音效关') + '</button>' +
        '</div>' +
      '</div>' +
      '<main class="menu-main">' +
        '<section class="hero-block">' +
          '<div class="hero-watermark" aria-hidden="true">' + emblem(faction.id) + '</div>' +
          '<div class="hero-kicker"><span>中国战场 · 1937—1945</span><em>桌面战术版</em></div>' +
          '<h1 class="hero-title"><span class="china-title-cn">烽火</span><span class="china-subtitle">中国战场 · 抗战卡牌</span></h1>' +
          '<div class="hero-rule">三个主国 / 一条战线</div>' +
          '<p class="hero-desc">不是西线的重演：<strong>总部只有 12 点防御</strong>，预备部队不能被攻击，想赢必须先把部队推上前线，再击穿敌方警戒区。<strong>三大主国、六支盟军、将领与地形</strong>共同决定战线。</p>' +
          '<div class="hero-actions">' +
            '<button type="button" class="btn btn-primary btn-command" data-action="start-battle">' + icon('i-flag') + ' 开赴战场</button>' +
            '<button type="button" class="btn" data-action="open-rules">' + icon('i-rules') + ' 阅读规则</button>' +
          '</div>' +
          '<div class="china-hero-note">单机 · 三主国 + 盟国 · 无护盾 · 地形与警戒区 · 原创几何视觉</div>' +
          '<div class="feature-row">' +
            '<span class="feature-chip"><i></i>总部 12</span>' +
            '<span class="feature-chip"><i></i>警戒区</span>' +
            '<span class="feature-chip"><i></i>预备 / 前线</span>' +
            '<span class="feature-chip"><i></i>地形战场</span>' +
            '<span class="feature-chip"><i></i>60 帧动效</span>' +
            '<span class="feature-chip"><i></i>卡牌音效</span>' +
          '</div>' +
          '<div class="hero-selected-line"><span class="hero-selected-flag">' + emblem(faction.id) + '</span><b>' + esc(faction.name) + '</b><i>/</i><span>' + esc(ally.name) + '</span><i>/</i><span>' + esc(cmd.name) + '</span><em>总部 ' + (12 + cmd.hqBonus) + '</em></div>' +
        '</section>' +
        '<section class="nation-panel" aria-label="选择阵营">' +
          '<div class="nation-panel-head"><h2>选择主国</h2><span>选择阵营</span></div>' +
          '<div class="nation-list">' + factionOptions + '</div>' +
          '<div class="china-subhead"><h3>盟国 · 选一</h3><span>选择盟国</span></div>' +
          '<div class="china-ally-list">' + allyOptions + '</div>' +
          '<div class="china-subhead"><h3>将领 · 绑定总部</h3><span>选择将领</span></div>' +
          '<div class="china-commander-list">' + cmdOptions + '</div>' +
          '<div class="china-subhead"><h3>卡组 · 39 张</h3><span>选择卡组</span></div>' +
          '<select class="china-deck-select" data-action="select-deck" aria-label="选择卡组">' +
            DATA.listDecks(faction.id, App.selectedAlly).map(function (d) {
              return '<option value="' + esc(d.id) + '"' + (d.id === App.selectedDeckId ? ' selected' : '') + '>' + esc(d.name) + '</option>';
            }).join('') +
          '</select>' +
          '<div class="china-brief">' +
            '<div class="china-brief-line"><span>' + esc(faction.name) + ' + ' + esc(ally.name) + '</span><span>总部 ' + (12 + cmd.hqBonus) + '</span></div>' +
            '<p>' + esc(cmd.description) + '</p>' +
            '<p style="margin-top:5px;color:#8d846f">' + esc(faction.tips) + '</p>' +
          '</div>' +
          '<div class="china-menu-actions">' +
            '<button type="button" class="btn btn-small" data-action="open-deck">' + icon('i-deck') + ' 查看卡组</button>' +
            '<button type="button" class="btn btn-primary btn-small" data-action="start-battle">' + icon('i-bolt') + ' 出击</button>' +
          '</div>' +
        '</section>' +
      '</main>' +
      '<footer class="menu-footer">' +
        '<span>烽火 / 中国战场 · 非官方设计原型。依据《中国抗战卡牌对战游戏 核心设计文档 v1.0》制作，使用原创几何徽记与卡牌文本。</span>' +
        '<span>三主国 · 六盟国 · ' + DATA.cardPoolSize() + ' 张卡牌 · 单机对战</span>' +
      '</footer>' +
    '</div>';
  }



  /* 主菜单选择只更新局部子树，避免整屏重建和闪烁。 */
  function refreshMenuUI(kind, pickedId) {
    var current = document.querySelector('.menu-screen');
    if (!current) { render(); return; }
    var holder = document.createElement('div');
    holder.innerHTML = renderMenu(true);
    var next = holder.firstElementChild;
    if (!next) return;

    var faction = DATA.FACTIONS[App.selectedFaction];
    current.setAttribute('data-faction', faction.id);

    function setOptionState(selector, dataName, selectedValue) {
      current.querySelectorAll(selector).forEach(function (el) {
        var on = el.getAttribute(dataName) === selectedValue;
        el.classList.toggle('is-selected', on);
        el.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    setOptionState('.nation-option', 'data-faction', App.selectedFaction);
    setOptionState('.china-ally-option', 'data-ally', App.selectedAlly);
    setOptionState('.china-commander-option', 'data-commander', App.selectedCommander);

    function replaceSection(selector, animation, stagger) {
      var old = current.querySelector(selector);
      var fresh = next.querySelector(selector);
      if (!old || !fresh) return;
      old.replaceWith(fresh);
      if (animation) {
        fresh.classList.add(animation);
        if (stagger) {
          Array.prototype.forEach.call(fresh.children, function (child, i) {
            child.style.setProperty('--menu-i', i);
          });
          fresh.classList.add('is-menu-stagger');
        }
        setTimeout(function () {
          fresh.classList.remove(animation);
          fresh.classList.remove('is-menu-stagger');
          Array.prototype.forEach.call(fresh.children, function (child) { child.style.removeProperty('--menu-i'); });
        }, 460);
      }
    }

    if (kind === 'faction') {
      replaceSection('.china-ally-list', 'is-menu-fade', true);
      replaceSection('.china-commander-list', 'is-menu-fade', true);
      replaceSection('.hero-watermark', 'is-menu-fade');
    }
    if (kind === 'faction' || kind === 'ally') {
      replaceSection('.china-deck-select', 'is-menu-fade');
    }
    if (kind === 'faction' || kind === 'ally' || kind === 'commander') {
      replaceSection('.hero-selected-line', 'is-menu-fade');
      replaceSection('.china-brief', 'is-menu-fade');
    }

    if (pickedId) {
      var picked = null;
      var attrs = { faction: ['data-faction', pickedId], ally: ['data-ally', pickedId], commander: ['data-commander', pickedId] };
      var info = attrs[kind];
      if (info) {
        current.querySelectorAll('[data-action="select-' + (kind === 'commander' ? 'commander' : kind) + '"]').forEach(function (el) {
          if (el.getAttribute(info[0]) === info[1]) picked = el;
        });
      }
      if (picked) {
        picked.classList.add('is-picked');
        setTimeout(function () { picked.classList.remove('is-picked'); }, 520);
      }
    }
  }

  /* ───────────────────────── 战场渲染 ───────────────────────── */

  function buildContext() {
    var g = App.game;
    var interactive = isInteractive();
    var card = selectedCard();
    var cdef = card ? g.getCardDef(card.defId) : null;
    var play = card ? g.getPlayability(card.uid) : null;
    var unit = selectedUnit();
    var unitInfo = null;
    if (unit && unit.owner === 0 && g.state.active === 0) unitInfo = g.getUnitActionInfo(unit.uid);
    var ctx = {
      interactive: interactive,
      card: card,
      cdef: cdef,
      play: play,
      unit: unit,
      unitInfo: unitInfo,
      deploySupport: new Set(),
      deployFront: new Set(),
      pushLanes: new Set(),
      orderTargets: new Set(),
      attackTargets: new Set(),
      hqTargetable: false,
      aiTurn: g.state.phase === 'playing' && g.state.active === 1
    };
    if (interactive && card && play && play.ok) {
      g.getDeployTargets(card.uid).forEach(function (t) {
        if (t.zone === 'support') ctx.deploySupport.add(t.slot);
        else ctx.deployFront.add(t.lane);
      });
      if (cdef.target) g.getOrderTargets(card.uid).forEach(function (u) { ctx.orderTargets.add(u.uid); });
    }
    if (interactive && unitInfo) {
      unitInfo.pushTargets.forEach(function (lane) { ctx.pushLanes.add(lane); });
      unitInfo.attackTargets.forEach(function (t) {
        if (t.kind === 'front') ctx.attackTargets.add(t.unit.uid);
        if (t.kind === 'guard') ctx.attackTargets.add(t.unit.uid);
        if (t.kind === 'hq') ctx.hqTargetable = true;
      });
    }
    return ctx;
  }

  function renderTopbar() {
    var g = App.game;
    var enemy = g.state.phase === 'playing' && g.state.active === 1;
    var canSurrender = g.state.phase === 'playing' && g.state.active === 0 && !App.busy && !App.aiRunning;
    var canRules = g.state.phase === 'playing' && !App.busy && !App.aiRunning;
    return '<header class="topbar china-topbar">' +
      '<div class="topbar-brand"><span class="topbar-mark" aria-hidden="true"></span>' +
        '<span class="topbar-word">烽火<span>·</span>中国战场</span>' +
        (App.isDesktop ? '<span class="desktop-chip">桌面版</span>' : '') +
      '</div>' +
      '<div class="topbar-status">' +
        '<span class="turn-badge ' + (enemy ? 'is-enemy' : '') + '"><span class="pulse-dot"></span>' +
          (g.state.phase === 'gameover' ? '战斗结束' : (enemy ? '敌军行动' : '你的行动')) + '</span>' +
        '<span class="turn-round">第 <b>' + Math.max(1, g.state.turn) + '</b> 回合</span>' +
      '</div>' +
      '<div class="topbar-actions">' +
        '<a class="btn btn-small china-mode-button" href="index.html" aria-label="返回西线模式">西线模式</a>' +
        '<button type="button" class="btn btn-small" data-action="open-settings" aria-label="设置与音效" title="设置（音效 / 动画 / 全屏）">' + icon('i-settings') + '</button>' +
        '<button type="button" class="btn btn-small" data-action="open-rules" ' + (!canRules ? 'disabled' : '') + ' aria-label="规则">' + icon('i-rules') + '<span class="rules-label">规则</span></button>' +
        '<button type="button" class="btn btn-small" data-action="toggle-sound" aria-label="音效开关">' + icon(App.soundOn ? 'i-volume' : 'i-mute') + '</button>' +
        '<button type="button" class="btn btn-small btn-danger" data-action="surrender" ' + (!canSurrender ? 'disabled' : '') + '>投降</button>' +
      '</div>' +
    '</header>';
  }

  function renderLogRail() {
    if (!App.logOpen) {
      return '<aside class="rail rail-left battle-log-rail is-collapsed" aria-label="战报已收起">' +
        '<button type="button" class="log-tab" data-action="toggle-log" aria-label="展开战报" title="展开战报">' +
          '<span>战报</span><b>›</b>' +
        '</button>' +
      '</aside>';
    }
    var allLog = App.game.state.log;
    var log = allLog.slice(-90);
    var newCount = Math.max(0, Math.min(log.length, allLog.length - (App.lastLogLength || 0)));
    App.lastLogLength = allLog.length;
    App.logNewCount = newCount;
    var firstNew = Math.max(0, log.length - newCount);
    var logHtml = log.map(function (l, i) {
      var cls = 'log-entry kind-' + (l.kind || 'system') + (l.side === 0 || l.side === 1 ? ' side-' + l.side : '');
      if (i >= firstNew) cls += ' is-new';
      return '<div class="' + cls + '"' + (i >= firstNew ? ' style="--log-delay:' + (i - firstNew) + '"' : '') +
        '><span class="log-text">' + esc(l.text) + '</span></div>';
    }).join('');
    return '<aside class="rail rail-left battle-log-rail" aria-label="战报" style="--log-width:' + App.logWidth + 'px">' +
      '<div class="rail-head"><h3>战报</h3>' +
        '<button type="button" class="log-collapse" data-action="toggle-log" aria-label="收起战报" title="收起战报">收起 ‹</button>' +
      '</div>' +
      '<div class="log-list">' + (logHtml || '<div class="log-entry kind-system"><span class="log-text">战斗尚未开始。</span></div>') + '</div>' +
      '<div class="rail-foot">山地 · 河流 · 铁路 · 城市<br>地形就是第二条战线。</div>' +
      '<span class="log-resize" data-log-resize title="拖动调整战报宽度" aria-hidden="true"></span>' +
    '</aside>';
  }

  function hqMarkup(owner, ctx) {
    var g = App.game;
    var p = g.state.players[owner];
    var info = g.getHQInfo(owner);
    var targetable = owner === 1 && ctx.hqTargetable;
    var guard = info.guard;
    var hpPercent = Math.max(0, Math.min(100, p.hqHp / p.hqMax * 100));
    var classes = 'china-hq ' + (owner === 0 ? 'is-player' : 'is-enemy') + (p.hqHp <= 5 ? ' is-low' : '') + (targetable ? ' is-targetable' : '');
    return '<button type="button" class="' + classes + '" style="' + nationVars(p.faction) + '" data-action="hq" data-hq-player="' + owner + '" data-info-hq="' + owner + '" data-fx-uid="hq-' + owner + '" aria-label="' + attr(factionMeta(p.faction).name + '总部，防御 ' + p.hqHp) + '">' +
      '<span class="china-hq-top">' +
        '<span class="china-hq-kicker">' + (owner === 0 ? '我方总部' : '敌方总部') + '</span>' +
        emblem(p.faction) +
      '</span>' +
      '<span class="china-hq-commander">' + esc(p.commander.name) + '</span>' +
      '<span class="china-hq-passive">' + esc(p.commander.passiveText) + '</span>' +
      (guard ? '<span class="china-hq-guard">' + icon('i-shield') + ' 警戒中</span>' : '<span class="china-hq-guard" style="color:#c2745d;border-color:rgba(194,116,93,.28)">暴露</span>') +
      '<span class="china-hq-hp">' + p.hqHp + '<small>/ ' + p.hqMax + '</small></span>' +
      '<span class="china-hq-hp-label">防御</span>' +
      '<span class="china-hq-bar"><i style="width:' + hpPercent + '%"></i></span>' +
    '</button>';
  }

  function emptySupport(owner, slot, ctx) {
    var valid = owner === 0 && ctx && ctx.interactive && ctx.deploySupport.has(slot);
    return '<div class="china-support-slot is-empty ' + (slot === 0 ? 'is-guard' : 'is-reserve') + (valid ? ' valid-deploy' : '') + '"' +
      ' data-action="support-slot" data-owner="' + owner + '" data-slot="' + slot + '"' +
      (valid ? ' role="button" tabindex="0"' : '') + '>' +
      (valid ? '<span class="slot-hint">部署</span>' : '') +
    '</div>';
  }

  function supportSlot(owner, slot, ctx) {
    var g = App.game;
    var u = g.state.players[owner].support[slot];
    if (!u) return emptySupport(owner, slot, ctx);
    var targetable = ctx && (ctx.orderTargets.has(u.uid) || ctx.attackTargets.has(u.uid));
    return '<div class="china-support-slot ' + (slot === 0 ? 'is-guard' : 'is-reserve') + '">' +
      cardMarkup(g.getCardDef(u.cardId), {
        mode: 'support', unit: u,
        selected: App.selectedUnitUid === u.uid,
        targetable: targetable
      }) +
    '</div>';
  }

  function renderSupportRow(owner, ctx) {
    var g = App.game;
    var p = g.state.players[owner];
    var cells = hqMarkup(owner, ctx);
    for (var i = 0; i < p.support.length; i++) cells += supportSlot(owner, i, ctx);
    return '<div class="line-block china-support-row">' +
      '<div class="line-caption"><span class="line-cn">' + (owner === 0 ? '你的后防 · 警戒区 / 预备阵地' : '敌军后防 · 警戒区 / 预备阵地') + '</span><span class="line-en">总部 + 4</span></div>' +
      '<div class="china-support-slots">' + cells + '</div>' +
    '</div>';
  }

  function frontCard(unit, lane, ctx) {
    var def = App.game.getCardDef(unit.cardId);
    var targetable = ctx && (ctx.attackTargets.has(unit.uid) || ctx.orderTargets.has(unit.uid));
    return cardMarkup(def, {
      mode: 'front', unit: unit,
      selected: App.selectedUnitUid === unit.uid,
      targetable: targetable
    });
  }

  function emptyFront(owner, lane, ctx) {
    var canDeploy = owner === 0 && ctx && ctx.interactive && ctx.deployFront.has(lane);
    var canPush = owner === 0 && ctx && ctx.interactive && ctx.pushLanes.has(lane);
    var valid = canDeploy || canPush;
    var hint = canDeploy ? '部署' : canPush ? '推进' : '';
    return '<div class="china-front-slot is-empty player-front' + (valid ? ' is-valid' : '') + '" data-action="front-slot" data-owner="' + owner + '" data-lane="' + lane + '"' +
      (valid ? ' role="button" tabindex="0"' : '') + ' aria-label="' + attr((owner === 0 ? '我方' : '敌方') + '前线第 ' + (lane + 1) + ' 格') + '">' +
      (hint ? '<span class="slot-hint">' + hint + '</span>' : '') +
    '</div>';
  }

  function renderLane(lane, index, ctx) {
    var g = App.game;
    var t = DATA.TERRAINS[lane.terrain];
    var enemy = lane.units[1];
    var player = lane.units[0];
    var contested = !!(enemy && player);
    return '<div class="china-lane terrain-' + lane.terrain + (contested ? ' is-contested' : '') + '" data-lane-index="' + index + '">' +
      '<div class="terrain-scenery" aria-hidden="true">' + icon(TERRAIN_ICON[lane.terrain] || 'i-plain') + '</div>' +
      '<div class="china-front-slot enemy-front ' + (enemy ? '' : 'is-empty') + '">' +
        (enemy ? frontCard(enemy, index, ctx) : '') +
      '</div>' +
      '<div class="china-terrain terrain-' + lane.terrain + '" data-info-terrain="' + index + '" data-tip="' + attr(t.name + '：' + t.desc) + '">' +
        '<b>' + esc(t.short) + '</b><span>' + esc(t.name) + '</span>' +
      '</div>' +
      (player ? '<div class="china-front-slot player-front">' + frontCard(player, index, ctx) + '</div>' : emptyFront(0, index, ctx)) +
    '</div>';
  }

  function frontlineMeter() {
    var g = App.game;
    return '<div class="china-front-meter" aria-label="前线控制">' +
      g.state.lanes.map(function (lane, i) {
        var p = !!lane.units[0], e = !!lane.units[1];
        var control = p && e ? 'contested' : p ? 'player' : e ? 'enemy' : 'neutral';
        var t = DATA.TERRAINS[lane.terrain];
        return '<span class="front-meter-cell control-' + control + '" data-info-terrain="' + i + '" data-tip="' + attr(t.name + ' · ' + (control === 'player' ? '我方控制' : control === 'enemy' ? '敌军控制' : control === 'contested' ? '交战中' : '无人控制')) + '">' +
          icon(TERRAIN_ICON[lane.terrain] || 'i-plain') +
          '<i></i><b>' + esc(t.short) + '</b>' +
        '</span>';
      }).join('') +
    '</div>';
  }

  function renderFrontZone(ctx) {
    var g = App.game;
    var lanes = g.state.lanes.map(function (lane, i) { return renderLane(lane, i, ctx); }).join('');
    return '<div class="china-front-zone">' +
      '<div class="china-front-caption"><span class="china-front-name">前线</span>' +
        frontlineMeter() +
        '<span class="front-caption-note">' + (ctx.aiTurn ? '<i class="enemy-dot"></i> 敌军正在推进' : '<i class="enemy-dot"></i> 敌军 <i class="player-dot"></i> 我军') + '</span></div>' +
      '<div class="china-lanes">' + lanes + '</div>' +
    '</div>';
  }

  function renderEnemyStrip() {
    var g = App.game;
    var p = g.state.players[1];
    var f = factionMeta(p.faction);
    var backs = '';
    for (var i = 0; i < Math.min(9, p.hand.length); i++) {
      backs += '<span class="card-back" style="--rot:' + ((i % 3) - 1) + 'deg"></span>';
    }
    return '<div class="enemy-strip china-enemy-strip">' +
      '<span class="opponent-avatar">' + emblem(p.faction) + '</span>' +
      '<span class="opponent-meta"><b>敌军</b><span>' + esc(f.name) + ' · ' + esc(allyMeta(p.ally).name) + '</span></span>' +
      '<span class="opponent-hand">' + backs + '<span class="hand-count-label">手牌 ' + p.hand.length + '</span></span>' +
      '<span class="opponent-counters">' +
        '<span class="counter-pill kredit-counter">' + icon('i-kredit') + p.kredits + ' / ' + p.maxKredits + '</span>' +
        '<span class="counter-pill">' + icon('i-deck') + p.deck.length + '</span>' +
      '</span>' +
    '</div>';
  }

  function kreditPips(p) {
    var html = '<span class="kredit-pips">';
    for (var i = 0; i < 10; i++) {
      var cls = 'kredit-pip';
      if (i < Math.min(p.kredits, 10)) cls += ' is-filled';
      else if (i < Math.min(p.maxKredits, 10)) cls += ' is-available';
      html += '<span class="' + cls + '"></span>';
    }
    if (p.kredits > 10) html += '<span class="kredit-pip is-filled is-bonus"></span><span style="font-family:var(--font-mono);font-size:8px;color:#c9a66b">+' + (p.kredits - 10) + '</span>';
    html += '</span>';
    return html;
  }

  function actionPrompt(ctx) {
    var g = App.game;
    if (g.state.phase !== 'playing') return '<span class="prompt-dot"></span><span>战斗结束</span>';
    if (ctx.aiTurn) return '<span class="prompt-dot"></span><span>敌军正在部署与推进</span>';
    if (App.busy) return '<span class="prompt-dot"></span><span>正在结算</span>';
    if (ctx.cdef) {
      if (!ctx.play || !ctx.play.ok) return '<span class="prompt-dot"></span><span class="is-warning">' + esc(ctx.play ? ctx.play.reason : '无法使用') + '</span>' +
        '<button type="button" class="btn btn-small" data-action="cancel-selection">取消</button>';
      if (ctx.cdef.kind === 'unit') {
        return '<span class="prompt-dot"></span><span>部署 <strong>' + esc(ctx.cdef.name) + '</strong>：点击后防空格' +
          (ctx.cdef.keywords && ctx.cdef.keywords.indexOf('charge') !== -1 ? '，或直接上前线' : '') + '</span>' +
          '<span class="prompt-sub">费用 ' + ctx.cdef.cost + ' 指挥点</span>' +
          '<button type="button" class="btn btn-small" data-action="cancel-selection">取消</button>';
      }
      if (ctx.cdef.target) return '<span class="prompt-dot"></span><span>为 <strong>' + esc(ctx.cdef.name) + '</strong> 选择目标</span>' +
        '<span class="prompt-sub">' + esc(ctx.cdef.targetLabel) + '</span>' +
        '<button type="button" class="btn btn-small" data-action="cancel-selection">取消</button>';
      return '<span class="prompt-dot"></span><span>指令 <strong>' + esc(ctx.cdef.name) + '</strong> 已就绪</span>' +
        '<button type="button" class="btn btn-small" data-action="cast-order">施放 · ' + ctx.cdef.cost + ' 指挥点</button>' +
        '<button type="button" class="btn btn-small" data-action="cancel-selection">取消</button>';
    }
    if (ctx.unit) {
      var info = ctx.unitInfo;
      if (!info) return '<span class="prompt-dot"></span><span class="is-warning">现在不能指挥该单位</span>';
      if (!info.canAct) return '<span class="prompt-dot"></span><span class="is-warning">' + esc(info.reason || '该单位无法行动') + '</span>' +
        '<button type="button" class="btn btn-small" data-action="cancel-selection">取消</button>';
      if (ctx.unit.zone === 'support') {
        return '<span class="prompt-dot"></span><span><strong>' + esc(App.game.getCardDef(ctx.unit.cardId).name) + '</strong>：点击亮起的前线空格推进</span>' +
          '<button type="button" class="btn btn-small" data-action="cancel-selection">取消</button>';
      }
      return '<span class="prompt-dot"></span><span><strong>' + esc(App.game.getCardDef(ctx.unit.cardId).name) + '</strong>：点击红色目标攻击' +
        (ctx.hqTargetable ? '，或点击敌军总部' : '') + '</span>' +
        '<button type="button" class="btn btn-small" data-action="cancel-selection">取消</button>';
    }
    return '<span class="prompt-dot"></span><span>你的回合 · 部署部队、推进前线，再攻击警戒区或暴露的总部</span>';
  }

  function renderHandDock(ctx) {
    var g = App.game;
    var p = g.state.players[0];
    var handCount = p.hand.length;
    var cards = p.hand.map(function (c, i) {
      var norm = handCount > 1 ? ((i - (handCount - 1) / 2) / ((handCount - 1) / 2)) : 0;
      var rot = norm * 13;
      var lift = Math.pow(Math.abs(norm), 1.65) * 17;
      // 选中时沿“扇形圆心 -> 卡牌”的半径方向突出，角度不变。
      var rad = rot * Math.PI / 180;
      var out = 30;
      var selX = Math.sin(rad) * out;
      var selY = -Math.cos(rad) * out;
      var selected = App.selectedCardUid === c.uid;
      return '<span class="hand-slot' + (selected ? ' is-selected' : '') + '" style="' +
        '--fan-rot:' + rot.toFixed(2) + 'deg;--fan-y:' + lift.toFixed(1) + 'px;' +
        '--sel-x:' + selX.toFixed(2) + 'px;--sel-y:' + selY.toFixed(2) + 'px;">' +
        handCardMarkup(c, ctx) +
      '</span>';
    }).join('');
    var disabled = !ctx.interactive;
    var label = g.state.phase === 'gameover' ? '战斗结束' : g.state.active === 1 ? '敌军回合' : '结束回合';
    return '<div class="hand-dock">' +
      '<div class="dock-status">' +
        '<div class="kredit-cluster" data-tip="指挥点：每回合 +1，自然上限 10。部署与指令消耗指挥点；推进/攻击不花指挥点。">' +
          '<span class="kredit-label">指挥点</span>' + kreditPips(p) +
          '<span class="kredit-number ' + (p.kredits === 0 ? 'is-low' : '') + '">' + p.kredits + '<small>/ ' + p.maxKredits + '</small></span>' +
        '</div>' +
        '<div class="action-prompt ' + (ctx.aiTurn ? 'is-ai' : '') + '">' + actionPrompt(ctx) + '</div>' +
        '<div class="dock-right">' +
          '<div class="dock-meta">' +
            '<span class="counter-pill" data-tip="牌库" data-deck-pill>' + icon('i-deck') + p.deck.length + '</span>' +
            '<span class="counter-pill" data-tip="手牌 / 上限 9">' + icon('i-hand') + p.hand.length + '</span>' +
          '</div>' +
          '<button type="button" class="end-turn ' + (g.state.active === 1 ? 'is-waiting' : '') + '" data-action="end-turn" ' + (disabled || g.state.active !== 0 ? 'disabled' : '') + '>' +
            icon(g.state.active === 1 ? 'i-scroll' : 'i-flag') + esc(label) +
          '</button>' +
        '</div>' +
      '</div>' +
      '<div class="hand-wrap"><div class="hand">' + (cards || '<div class="hand-empty">手牌为空</div>') + '</div>' +
        '<span class="china-hand-label">手牌</span>' +
        '<span class="china-hand-hint">点击右侧按钮结束回合 · 点击已选卡牌取消</span></div>' +
    '</div>';
  }

  function renderIntelContent(opts) {
    var g = App.game;
    var entity = getInfoEntity();
    var compact = !!(opts && opts.compact);
    var boardStats = compact ? '' : '<div class="intel-board-stats">' +
      '<span>我军 <b>' + g.allUnits(0).length + '</b></span>' +
      '<span>敌军 <b>' + g.allUnits(1).length + '</b></span>' +
      '<span>前线 <b>' + g.state.lanes.filter(function (l) { return l.units[0] || l.units[1]; }).length + ' / 5</b></span>' +
    '</div>';
    if (!entity) {
      var me = g.state.players[0];
      return '<div class="intel-empty">' +
        '<div class="intel-emblem">' + icon('i-crosshair') + '</div>' +
        '<h4>等待命令</h4>' +
        '<p>选择手牌，再点击后防空格部署。把单位推进到前线后，才能攻击敌军前线、警戒区，或暴露的总部。</p>' +
        '<div class="china-commander-detail intel-commander">' + emblem(me.faction) + '<div><h4>' + esc(me.commander.name) + '</h4><p><b>' + esc(me.commander.passiveText) + '</b><br>总部 ' + me.hqHp + ' / ' + me.hqMax + ' · ' + esc(factionMeta(me.faction).name) + ' + ' + esc(allyMeta(me.ally).name) + '</p></div></div>' +
        '<div class="intel-tip">总部 12 点。警戒区有部队时，敌军只能攻击该部队，且每次攻击附带 1 点总部伤害。警戒区为空时，总部暴露。</div>' +
        '<div class="intel-section-title">前线地形</div><div class="china-keyword-mini">' +
          g.state.lanes.map(function (l) { var t = DATA.TERRAINS[l.terrain]; return '<span data-info-terrain="' + g.state.lanes.indexOf(l) + '" data-tip="' + attr(t.desc) + '">' + t.short + ' ' + t.name + '</span>'; }).join('') +
        '</div>' +
        boardStats +
      '</div>';
    }
    if (entity.kind === 'card') {
      var def = entity.def;
      var entries = defKeywords(def);
      var play = g.getPlayability(entity.card.uid);
      var meta = metaFor(def.faction);
      return '<div class="intel-tag"><span>' + esc(meta.name) + ' · ' + TYPE[def.type].name + '</span><span>' + (def.pool === 'ally' ? '盟国' : '主国') + '</span></div>' +
        '<div class="intel-card-art"><img src="' + cardArtUrl(def) + '" alt="" loading="eager" decoding="async"><span>' + esc(def.name) + '</span></div>' +
        '<h3 class="intel-title">' + esc(def.name) + '</h3>' +
        (def.kind === 'unit'
          ? '<div class="intel-statline"><div class="intel-stat"><b>' + def.attack + '</b><span>攻击</span></div><div class="intel-stat"><b>' + def.defense + '</b><span>防御</span></div><div class="intel-stat"><b>' + def.cost + '</b><span>费用</span></div></div>'
          : '<div class="intel-statline"><div class="intel-stat"><b>' + def.cost + '</b><span>费用</span></div><div class="intel-stat"><b>' + (def.target ? '1' : '—') + '</b><span>目标</span></div><div class="intel-stat"><b>令</b><span>指令</span></div></div>') +
        (entries.length ? '<div class="intel-section-title">关键词</div><div class="intel-kw">' + keywordDescHtml(entries) + '</div>' : '') +
        '<div class="intel-section-title">卡牌文本</div><p class="intel-text">' + esc(def.text || '无额外效果。') + '</p>' +
        (App.selectedCardUid === entity.card.uid && !play.ok ? '<div class="intel-note intel-warning">当前不可使用：' + esc(play.reason) + '</div>' : '') +
        boardStats;
    }
    if (entity.kind === 'unit') {
      var u = entity.unit;
      var d = entity.def;
      var kws = unitKeywords(u);
      var terrain = u.zone === 'front' ? g.getTerrain(u.lane) : null;
      var status = [];
      status.push(u.owner === 0 ? '我方单位' : '敌方单位');
      if (u.zone === 'front') status.push('前线 · ' + (terrain ? terrain.name : '')); else status.push(u.slot === 0 ? '总部警戒区' : '预备阵地');
      status.push(u.ready ? '可行动' : '休整');
      if (g.hasKeyword(u, 'stealth')) status.push('潜伏中');
      return '<div class="intel-tag"><span>' + esc(metaFor(d.faction).name) + ' · ' + TYPE[d.type].name + '</span><span>战场单位</span></div>' +
        '<div class="intel-card-art"><img src="' + cardArtUrl(d) + '" alt="" loading="eager" decoding="async"><span>' + esc(d.name) + '</span></div>' +
        '<h3 class="intel-title">' + esc(d.name) + '</h3>' +
        '<div class="intel-statline"><div class="intel-stat"><b>' + g.getAttack(u) + '</b><span>攻击</span></div><div class="intel-stat"><b>' + g.getDefense(u) + '</b><span>防御</span></div><div class="intel-stat"><b>' + (Math.max(0, g.getMaxDefense(u) - g.getDefense(u))) + '</b><span>伤害</span></div></div>' +
        '<div class="intel-note" style="margin-top:0;border-top:0;padding-top:0">' + esc(status.join(' · ')) + '</div>' +
        (terrain ? '<div class="china-intel-terrain"><b>' + esc(terrain.short) + '</b>' + esc(terrain.name) + '：' + esc(terrain.desc) + '</div>' : '') +
        (u.zone === 'support' && u.slot === 0 ? '<div class="china-guard-note">警戒区：可被敌方前线单位攻击。每次被攻击时，总部额外受到 <b>1 点伤害</b>。</div>' : '') +
        (u.zone === 'front' ? '<div class="china-guard-note" style="border-color:#756a51;background:rgba(201,166,107,.06);color:#b7a98f">前线单位可以攻击敌方前线、警戒区，或暴露的总部。</div>' : '') +
        (kws.length ? '<div class="intel-section-title">关键词</div><div class="intel-kw">' + keywordDescHtml(kws) + '</div>' : '') +
        '<div class="intel-section-title">卡牌文本</div><p class="intel-text">' + esc(d.text || '无额外效果。') + '</p>' +
        boardStats;
    }
    if (entity.kind === 'hq') {
      var p = g.state.players[entity.index];
      var f = factionMeta(p.faction);
      var hqInfo = g.getHQInfo(entity.index);
      return '<div class="intel-tag"><span>' + esc(f.name) + ' · ' + (entity.index === 0 ? '我方总部' : '敌方总部') + '</span><span>总部</span></div>' +
        '<h3 class="intel-title">' + esc(f.hqName) + '</h3>' +
        '<div class="intel-statline"><div class="intel-stat"><b>' + p.hqHp + '</b><span>防御</span></div><div class="intel-stat"><b>' + p.commander.hqBonus + '</b><span>总部加值</span></div><div class="intel-stat"><b>' + (hqInfo.guard ? '守' : '空') + '</b><span>警戒</span></div></div>' +
        '<div class="china-commander-detail" style="margin-top:0">' + emblem(p.faction) + '<div><h4>' + esc(p.commander.name) + '</h4><p><b>' + esc(p.commander.passiveText) + '</b><br>' + esc(p.commander.description) + '</p></div></div>' +
        '<div class="china-guard-note">' + (hqInfo.guard ? '警戒区由 <b>' + esc(g.getCardDef(hqInfo.guard.cardId).name) + '</b> 驻守。敌军必须先击破它，每次攻击造成 1 点总部伤害。' : '<b>总部暴露。</b> 敌方前线单位可以直接攻击总部。部署一个单位到后防第一个格子即可重新建立警戒区。') + '</div>' +
        '<div class="intel-section-title">前线地形</div><div class="china-keyword-mini">' +
          g.state.lanes.map(function (l) { var t = DATA.TERRAINS[l.terrain]; return '<span data-tip="' + attr(t.desc) + '">' + t.short + ' ' + t.name + '</span>'; }).join('') +
        '</div>' + boardStats;
    }
    if (entity.kind === 'terrain') {
      var t2 = DATA.TERRAINS[g.state.lanes[entity.lane].terrain];
      return '<div class="intel-tag"><span>前线第 ' + (entity.lane + 1) + ' 格</span><span>地形</span></div>' +
        '<h3 class="intel-title">' + esc(t2.name) + '</h3>' +
        '<p class="intel-text">' + esc(t2.desc) + '</p>' +
        '<div class="china-guard-note">前线双方可以同时进入同一格；地形同时作用于双方单位。工业区的控制权要求“只有你一方的单位”。</div>' +
        boardStats;
    }
    return '';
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
        var p = App.game.state.players[App.hoverInfo.player];
        if (p) return { kind: 'hq', player: p, index: App.hoverInfo.player };
      } else if (App.hoverInfo.kind === 'terrain') {
        if (App.game.state.lanes[App.hoverInfo.lane]) return { kind: 'terrain', lane: App.hoverInfo.lane };
      }
    }
    if (App.selectedCardUid) {
      var c2 = getHandCard(App.selectedCardUid);
      if (c2) return { kind: 'card', card: c2, def: App.game.getCardDef(c2.defId) };
    }
    if (App.selectedUnitUid) {
      var u2 = getUnit(App.selectedUnitUid);
      if (u2) return { kind: 'unit', unit: u2, def: App.game.getCardDef(u2.cardId) };
    }
    return null;
  }

  function renderIntelRail() {
    return '<aside class="rail rail-right intel-rail" aria-label="战术情报">' +
      '<div class="rail-head"><h3>战术情报</h3><span>战场信息</span></div>' +
      '<div class="intel-body" id="intel-body">' + renderIntelContent() + '</div>' +
    '</aside>';
  }

  function renderBattle() {
    var ctx = buildContext();
    return '<div class="screen battle-screen china-battle' + (App.enterScreen ? ' screen-enter' : '') + '">' +
      renderTopbar() +
      '<div class="battle-layout' + (App.logOpen ? '' : ' is-log-collapsed') + '" style="--log-w:' + App.logWidth + 'px">' +
        renderLogRail() +
        '<section class="board-column">' +
          '<div class="board-stage">' +
            renderEnemyStrip() +
            renderSupportRow(1, ctx) +
            renderFrontZone(ctx) +
            renderSupportRow(0, ctx) +
          '</div>' +
          renderHandDock(ctx) +
        '</section>' +
      '</div>' +
    '</div>';
  }

  function animateHandDiff() {
    if (!Motion) return;
    if (App.screen !== 'battle' || !App.game) { App.lastHandUids = []; return; }
    var current = App.game.state.players[0].hand.map(function (c) { return c.uid; });
    var prev = App.lastHandUids || [];
    var added = prev.length ? current.filter(function (uid) { return prev.indexOf(uid) === -1; }) : current;
    App.lastHandUids = current;
    if (!added.length || App.overlay === 'settings') return;
    var els = added.map(function (uid) { return document.querySelector('[data-card-uid="' + uid + '"]'); }).filter(Boolean);
    if (els.length) {
      // 手牌从左到右排列；逆序传入 => 最右一张先落位，视觉上从右往左逐张加入。
      var ordered = els.slice().reverse();
      Motion.dealHand(ordered, {
        stagger: 130,
        duration: 440,
        distance: 170,
        onDeal: function (el, index) {
          // 每张牌一次落桌声，和动画一一对应。
          Sound.play('deal', { pan: 0.22 - index * 0.05 });
          var deck = document.querySelector('[data-deck-pill]');
          if (deck) {
            var r = deck.getBoundingClientRect();
            Motion.ring(r.left + r.width / 2, r.top + r.height / 2, {
              size: 10, color: 'rgba(201,166,107,.8)', scale: 2.1, duration: 360
            });
          }
        }
      });
    }
  }

  function animateSelectedHand() {
    var uid = App.selectedCardUid;
    if (uid === App.lastSelectedHandUid) return;
    App.lastSelectedHandUid = uid;
    if (!uid || !Motion || Motion.reduced) return;
    var slot = document.querySelector('.hand-slot.is-selected');
    if (!slot) return;
    var rot = parseFloat(slot.style.getPropertyValue('--fan-rot')) || 0;
    var fanY = parseFloat(slot.style.getPropertyValue('--fan-y')) || 0;
    var selX = parseFloat(slot.style.getPropertyValue('--sel-x')) || 0;
    var selY = parseFloat(slot.style.getPropertyValue('--sel-y')) || 0;
    var baseY = fanY - 36;
    var targetY = baseY + selY;
    // 先回到未选中的扇形位置，再用 60 帧补间沿半径推出。
    slot.style.transition = 'none';
    slot.style.transform = 'translate3d(0,' + baseY.toFixed(2) + 'px,0) rotate(' + rot.toFixed(2) + 'deg)';
    void slot.offsetWidth;
    Motion.tween({
      duration: 230,
      easing: 'outCubic',
      update: function (e) {
        slot.style.transform = 'translate3d(' + (selX * e).toFixed(2) + 'px,' +
          (baseY + selY * e).toFixed(2) + 'px,0) rotate(' + rot.toFixed(2) + 'deg)';
      },
      done: function () { slot.style.transform = ''; }
    });
  }

  function scheduleAfterRender() {
    requestAnimationFrame(function () {
      var log = document.querySelector('.log-list');
      if (log) {
        if (App.logNewCount > 0) {
          log.scrollTo({ top: log.scrollHeight, behavior: (Motion && Motion.reduced) ? 'auto' : 'smooth' });
        } else {
          log.scrollTop = log.scrollHeight;
        }
      }
      App.logNewCount = 0;
      hideTooltip();
      animateHandDiff();
      animateSelectedHand();
    });
  }

  function render() {
    if (!els.app) return;
    hideCardHover();
    App.enterScreen = App.screen !== App.lastRenderedScreen;
    App.lastRenderedScreen = App.screen;
    if (App.screen === 'battle' && App.game) els.app.innerHTML = renderBattle();
    else els.app.innerHTML = renderMenu();
    renderOverlay();
    scheduleAfterRender();
    maybeShowTurnStart();
  }

  function hideCardHover() {
    if (App.hoverCard) App.hoverCard.hide();
    App.hoverAnchor = null;
  }

  function updateIntel() {
    if (!App.hoverCard || App.screen !== 'battle' || !App.game || !App.hoverInfo || !App.hoverAnchor) {
      hideCardHover();
      return;
    }
    var html = renderIntelContent({ compact: true });
    if (!html) { hideCardHover(); return; }
    App.hoverCard.show(App.hoverAnchor, html);
  }

  /* ───────────────────────── 战斗流程 ───────────────────────── */

  function startBattle() {
    Sound.ensure();
    App.session += 1;
    App.screen = 'battle';
    App.selectedCardUid = null;
    App.selectedUnitUid = null;
    App.hoverInfo = null;
    App.overlay = null;
    App.busy = false;
    App.aiRunning = false;
    App.gameOverSoundPlayed = false;
    App.lastHandUids = [];
    App.lastSelectedHandUid = null;
    App.lastLogLength = 0;
    App.logNewCount = 0;
    App.battleEpoch = Date.now();
    App.lastTurnKey = null;
    App.turnBannerUntil = 0;
    clearTurnBanner();
    App.game = new Engine.Game({
      playerFaction: App.selectedFaction,
      playerAlly: App.selectedAlly,
      playerCommander: App.selectedCommander,
      playerDeckId: App.selectedDeckId,
      seed: Date.now() + Math.floor(Math.random() * 100000),
      firstPlayer: (Math.random() < 0.5 ? 0 : 1)
    });
    App.game.beginBattle();
    render();
    if (App.game.state.active === 1) {
      beginAITurnFlow();
    }
  }

  function beginAITurnFlow() {
    if (!App.game || App.game.state.phase !== 'playing' || App.game.state.active !== 1) return;
    if (App.aiRunning) return;
    App.aiRunning = true;
    App.busy = true;
    App.selectedCardUid = null;
    App.selectedUnitUid = null;
    App.hoverInfo = null;
    // 首个 AI 回合紧接着战场入场动画，不要立刻重建屏幕打断转场。
    if (!App.enterScreen) render();
    var wait = Math.max(520, (App.turnBannerUntil || 0) - performance.now() + 100);
    delay(wait).then(function () { return runAITurn(); });
  }

  async function runAITurn() {
    if (!App.game || App.game.state.phase !== 'playing' || App.game.state.active !== 1) {
      App.aiRunning = false; App.busy = false; render(); return;
    }
    var session = App.session;
    App.aiRunning = true;
    App.busy = true;
    var hooks = {
      wait: function (ms) { return delay(Math.min(200, ms || 110)); },
      beforeAction: async function (action) {
        if (App.session !== session) return;
        App.aiRects = captureRects();
        var p = App.game.state.players[1];
        if (action.type === 'attack') {
          var attacker = App.game.findUnit(action.unitUid);
          var def = attacker ? App.game.getCardDef(attacker.cardId) : null;
          if (def) Sound.card(def, 'attack', { faction: def.faction, ai: true });
          var attackerEl = document.querySelector('[data-fx-uid="' + action.unitUid + '"]');
          var targetEl = action.targetKind === 'hq'
            ? document.querySelector('[data-fx-uid="hq-0"]')
            : document.querySelector('[data-fx-uid="' + action.targetUid + '"]');
          if (Motion && attackerEl) await Motion.lunge(attackerEl, targetEl, { duration: Motion.quality === 'low' ? 110 : 180 });
        } else if (action.type === 'push') {
          Sound.play('move');
          var pushEl = document.querySelector('[data-fx-uid="' + action.unitUid + '"]');
          var laneEl = document.querySelector('.china-lane[data-lane-index="' + action.lane + '"] .enemy-front');
          if (Motion && pushEl) await Motion.flyCard(pushEl, laneEl, { duration: Motion.quality === 'low' ? 160 : 270, rotate: 0 });
        } else if (action.type === 'playCard') {
          var card = p.hand.find(function (c) { return c.uid === action.cardUid; });
          var playDef = card ? App.game.getCardDef(card.defId) : null;
          var back = document.querySelectorAll('.enemy-strip .card-back');
          var sourceEl = back.length ? back[back.length - 1] : null;
          var destEl = null;
          if (playDef && playDef.kind === 'unit') {
            if (action.zone === 'support') destEl = document.querySelector('.china-support-slot[data-owner="1"][data-slot="' + action.slot + '"]');
            else destEl = document.querySelector('.china-lane[data-lane-index="' + action.lane + '"] .enemy-front');
          } else if (action.targetUid) {
            destEl = document.querySelector('[data-fx-uid="' + action.targetUid + '"]');
          } else {
            destEl = document.querySelector('.china-front-zone');
          }
          if (Motion && sourceEl) await Motion.flyCard(sourceEl, destEl, { duration: Motion.quality === 'low' ? 170 : 300, rotate: 0 });
          if (playDef) Sound.card(playDef, 'play', { faction: playDef.faction, ai: true });
        }
      },
      afterAction: async function (payload) {
        if (App.session !== session) return;
        render();
        await animateEvents(payload.result ? payload.result.events : [], App.aiRects, {
          actor: 'ai', silentCard: true, silentAttack: true, skipDeployReveal: true
        });
        await delay(100);
      }
    };
    try {
      await AI.runTurn(App.game, hooks);
    } catch (err) {
      console.error('China AI error', err);
      toast('电脑行动异常，已自动结束其回合。', 'error');
      try {
        if (App.game && App.game.state.phase === 'playing' && App.game.state.active === 1) App.game.endTurn();
      } catch (e2) { /* ignore */ }
    }
    if (App.session !== session) return;
    App.aiRunning = false;
    App.busy = false;
    if (App.game.state.phase === 'gameover') { showGameOver(); return; }
    if (App.game.state.active === 1) App.game.endTurn();
    render();
  }

  async function endHumanTurn() {
    if (!isInteractive() || !App.game || App.game.state.active !== 0) return;
    App.busy = true;
    App.selectedCardUid = null;
    App.selectedUnitUid = null;
    App.hoverInfo = null;
    var result = App.game.endTurn();
    App.busy = false;
    if (!result.ok) { toast(result.reason, 'error'); render(); return; }
    render();
    if (App.game.state.phase === 'gameover') { showGameOver(); return; }
    beginAITurnFlow();
  }

  function showGameOver() {
    if (!App.game || App.game.state.phase !== 'gameover') return;
    App.aiRunning = false;
    App.busy = false;
    App.overlay = 'gameover';
    if (!App.gameOverSoundPlayed) {
      App.gameOverSoundPlayed = true;
      Sound.play(App.game.state.winner === 0 ? 'victory' : App.game.state.winner === 1 ? 'defeat' : 'deal');
    }
    render();
  }

  function finishPlayerAction() {
    App.busy = false;
    if (!App.game) return;
    if (App.game.state.phase === 'gameover') { showGameOver(); return; }
    render();
  }

  function handCardEl(uid) {
    return document.querySelector('[data-card-uid="' + String(uid).replace(/"/g, '') + '"]');
  }

  function playDestination(cardUid, options, def) {
    options = options || {};
    if (def.kind === 'unit') {
      if (options.zone === 'front') {
        return document.querySelector('.china-front-slot.player-front[data-action="front-slot"][data-lane="' + options.lane + '"]') ||
          document.querySelector('.china-front-slot.player-front[data-lane="' + options.lane + '"]');
      }
      return document.querySelector('.china-support-slot[data-owner="0"][data-slot="' + options.slot + '"]');
    }
    if (def.target && options.targetUid) return document.querySelector('[data-fx-uid="' + options.targetUid + '"]');
    return document.querySelector('.china-front-zone') || document.querySelector('.board-stage');
  }

  function elementCenter(el) {
    if (!el) return null;
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, rect: r };
  }

  async function executePlayCard(cardUid, options) {
    if (!isInteractive()) return;
    var check = App.game.getPlayability(cardUid);
    if (!check.ok) { toast(check.reason, 'error'); return; }
    var def = check.def;
    App.busy = true;
    var sourceEl = handCardEl(cardUid);
    var targetEl = playDestination(cardUid, options || {}, def);
    Sound.play('click');
    if (sourceEl && Motion) {
      await Motion.flyCard(sourceEl, targetEl, {
        duration: Motion.quality === 'low' ? 180 : 330,
        rotate: def.kind === 'order' ? 0 : (options && options.zone === 'front' ? 2.5 : -2.5)
      });
    }
    var before = captureRects();
    var result = App.game.playCard(cardUid, options || {});
    if (!result.ok) {
      App.busy = false;
      if (sourceEl) { sourceEl.classList.remove('is-flying'); sourceEl.style.opacity = ''; }
      toast(result.reason || '无法打出这张牌。', 'error');
      render();
      return;
    }
    App.selectedCardUid = null;
    App.selectedUnitUid = null;
    App.hoverInfo = null;
    render();
    Sound.card(def, 'play', { faction: def.faction });
    var deployed = (result.events || []).find(function (e) { return e.type === 'deploy'; });
    var impactEl = deployed ? document.querySelector('[data-fx-uid="' + deployed.unitUid + '"]') : targetEl;
    var center = elementCenter(impactEl) || elementCenter(document.querySelector('.china-front-zone'));
    if (center && Motion) {
      Motion.impact(center.x, center.y, def.kind === 'order' ? 'order' : 'deploy', { count: def.kind === 'order' ? 34 : 20 });
      Motion.ring(center.x, center.y, { size: 24, color: def.kind === 'order' ? 'rgba(238,196,103,.8)' : 'rgba(208,185,134,.65)', scale: 2.6 });
    }
    animateEvents(result.events, before, { actor: 'player', silentCard: true, skipDeployReveal: true }).then(function () { finishPlayerAction(); });
  }

  async function executeAttack(unitUid, target) {
    if (!isInteractive()) return;
    var unit = getUnit(unitUid);
    if (!unit) return;
    var def = App.game.getCardDef(unit.cardId);
    var attackerEl = document.querySelector('[data-fx-uid="' + unitUid + '"]');
    var targetEl = target.kind === 'hq'
      ? document.querySelector('[data-fx-uid="hq-' + (1 - unit.owner) + '"]')
      : document.querySelector('[data-fx-uid="' + target.uid + '"]');
    App.busy = true;
    Sound.card(def, 'attack', { faction: def.faction });
    if (Motion && attackerEl) {
      await Motion.lunge(attackerEl, targetEl, { duration: Motion.quality === 'low' ? 120 : 190 });
    }
    var before = captureRects();
    var result = App.game.attack(unitUid, target);
    if (!result.ok) {
      App.busy = false;
      if (attackerEl) attackerEl.classList.remove('is-lunging');
      toast(result.reason || '无法攻击。', 'error');
      render();
      return;
    }
    App.selectedCardUid = null;
    App.selectedUnitUid = null;
    App.hoverInfo = null;
    render();
    animateEvents(result.events, before, { actor: 'player', silentAttack: true, skipDeployReveal: true }).then(function () { finishPlayerAction(); });
  }

  async function executePush(unitUid, lane) {
    if (!isInteractive()) return;
    var unit = getUnit(unitUid);
    if (!unit) return;
    var def = App.game.getCardDef(unit.cardId);
    var sourceEl = document.querySelector('[data-fx-uid="' + unitUid + '"]');
    var targetEl = document.querySelector('.china-front-slot.player-front[data-action="front-slot"][data-lane="' + lane + '"]') ||
      document.querySelector('.china-front-slot.player-front[data-lane="' + lane + '"]');
    App.busy = true;
    Sound.play('move');
    if (sourceEl && Motion) {
      await Motion.flyCard(sourceEl, targetEl, { duration: Motion.quality === 'low' ? 170 : 290, rotate: 0 });
    }
    var before = captureRects();
    var result = App.game.pushUnit(unitUid, lane);
    if (!result.ok) {
      App.busy = false;
      toast(result.reason || '无法推进。', 'error');
      render();
      return;
    }
    App.selectedCardUid = null;
    App.selectedUnitUid = null;
    App.hoverInfo = null;
    render();
    var movedEl = document.querySelector('[data-fx-uid="' + unitUid + '"]');
    var center = elementCenter(movedEl);
    if (center && Motion) Motion.impact(center.x, center.y, 'deploy', { count: 16 });
    animateEvents(result.events, before, { actor: 'player', silentCard: true, skipDeployReveal: true }).then(function () { finishPlayerAction(); });
  }

  /* ───────────────────────── 输入 ───────────────────────── */

  function clearSelection() {
    App.selectedCardUid = null;
    App.selectedUnitUid = null;
    App.hoverInfo = null;
  }

  /* 选中/取消选中只更新局部状态，不重建牌桌，避免场上卡牌闪烁。 */
  function refreshSelectionUI() {
    if (!App.game || App.screen !== 'battle') return;
    var ctx = buildContext();

    document.querySelectorAll('.hand-card[data-card-uid]').forEach(function (card) {
      var on = card.getAttribute('data-card-uid') === App.selectedCardUid;
      card.classList.toggle('is-selected', on);
      card.setAttribute('aria-pressed', on ? 'true' : 'false');
      var slot = card.closest('.hand-slot');
      if (slot) slot.classList.toggle('is-selected', on);
    });

    document.querySelectorAll('[data-unit-uid]').forEach(function (el) {
      var uid = el.getAttribute('data-unit-uid');
      el.classList.toggle('is-selected', uid === App.selectedUnitUid);
      el.classList.toggle('is-targetable', ctx.attackTargets.has(uid) || ctx.orderTargets.has(uid));
    });

    document.querySelectorAll('.china-support-slot.is-empty[data-owner="0"]').forEach(function (el) {
      var slot = Number(el.getAttribute('data-slot'));
      var valid = ctx.interactive && ctx.deploySupport.has(slot);
      el.classList.toggle('valid-deploy', valid);
      if (valid) {
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        if (!el.querySelector('.slot-hint')) el.insertAdjacentHTML('beforeend', '<span class="slot-hint">部署</span>');
      } else {
        el.removeAttribute('role');
        el.removeAttribute('tabindex');
        var hint = el.querySelector('.slot-hint');
        if (hint) hint.remove();
      }
    });

    document.querySelectorAll('.china-front-slot.is-empty.player-front[data-owner="0"]').forEach(function (el) {
      var lane = Number(el.getAttribute('data-lane'));
      var canDeploy = ctx.interactive && ctx.deployFront.has(lane);
      var canPush = ctx.interactive && ctx.pushLanes.has(lane);
      var valid = canDeploy || canPush;
      el.classList.toggle('is-valid', valid);
      if (valid) {
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        var hint = el.querySelector('.slot-hint');
        if (!hint) {
          hint = document.createElement('span');
          hint.className = 'slot-hint';
          el.appendChild(hint);
        }
        hint.textContent = canDeploy ? '部署' : '推进';
      } else {
        el.removeAttribute('role');
        el.removeAttribute('tabindex');
        var oldHint = el.querySelector('.slot-hint');
        if (oldHint) oldHint.remove();
      }
    });

    var enemyHq = document.querySelector('.china-hq.is-enemy');
    if (enemyHq) enemyHq.classList.toggle('is-targetable', ctx.hqTargetable);

    var prompt = document.querySelector('.action-prompt');
    if (prompt) prompt.innerHTML = actionPrompt(ctx);

    if (!App.selectedCardUid) App.lastSelectedHandUid = null;
    else animateSelectedHand();
  }

  function handleFaction(id) {
    if (!DATA.FACTIONS[id]) return;
    setFactionDefaults(id);
    Sound.play('select');
    refreshMenuUI('faction', id);
  }

  function handleAlly(id) {
    if (DATA.FACTIONS[App.selectedFaction].allies.indexOf(id) === -1) return;
    App.selectedAlly = id;
    App.selectedDeckId = null;
    Sound.play('select');
    refreshMenuUI('ally', id);
  }

  function handleCommander(id) {
    var c = commanderMeta(id);
    if (!c || c.faction !== App.selectedFaction) return;
    App.selectedCommander = id;
    Sound.play('select');
    refreshMenuUI('commander', id);
  }

  function handleCardSelect(uid) {
    var g = App.game;
    if (!g || g.state.phase !== 'playing') return;
    if (!isInteractive()) {
      if (g.state.active === 1) toast('现在是对手的回合。', 'error');
      return;
    }
    if (App.selectedCardUid === uid) { App.selectedCardUid = null; refreshSelectionUI(); return; }
    var check = g.getPlayability(uid);
    App.selectedCardUid = uid;
    App.selectedUnitUid = null;
    App.hoverInfo = null;
    Sound.play('select');
    refreshSelectionUI();
    if (!check.ok) toast(check.reason, 'error');
  }

  function handleSupportSlot(owner, slot) {
    if (!isInteractive() || owner !== 0) return;
    if (App.selectedCardUid) {
      var card = getHandCard(App.selectedCardUid);
      if (!card) return;
      var def = App.game.getCardDef(card.defId);
      if (def.kind !== 'unit') { toast('请选择该指令的目标。', 'error'); return; }
      if (def.keywords && def.keywords.indexOf('charge') !== -1) {
        // 冲锋允许前线，但后防同样允许
      }
      executePlayCard(card.uid, { zone: 'support', slot: slot });
      return;
    }
    if (App.selectedUnitUid) {
      toast('单位只能从后防推进到前线。', 'error');
    }
  }

  function handleFrontSlot(owner, lane) {
    if (!isInteractive() || owner !== 0) return;
    if (App.selectedCardUid) {
      var card = getHandCard(App.selectedCardUid);
      if (!card) return;
      var def = App.game.getCardDef(card.defId);
      if (def.kind !== 'unit' || !(def.keywords && def.keywords.indexOf('charge') !== -1)) {
        toast('只有冲锋单位可以直接部署到前线。', 'error');
        return;
      }
      executePlayCard(card.uid, { zone: 'front', lane: lane });
      return;
    }
    if (App.selectedUnitUid) {
      var unit = getUnit(App.selectedUnitUid);
      if (!unit || unit.owner !== 0) return;
      if (owner !== 0) return;
      executePush(unit.uid, lane);
    }
  }

  function handleUnitClick(uid) {
    var g = App.game;
    var unit = getUnit(uid);
    if (!unit) return;
    if (!isInteractive()) { App.hoverInfo = { kind: 'unit', uid: uid }; updateIntel(); return; }
    if (App.selectedCardUid) {
      var card = getHandCard(App.selectedCardUid);
      if (!card) return;
      var def = g.getCardDef(card.defId);
      if (def.kind === 'order' && def.target) {
        var targets = g.getOrderTargets(card.uid);
        if (targets.some(function (t) { return t.uid === uid; })) {
          executePlayCard(card.uid, { targetUid: uid });
        } else {
          toast('该单位不是合法目标。', 'error');
        }
        return;
      }
      if (def.kind === 'order') { toast('这张指令无需目标，点击“施放”。', 'error'); return; }
      App.selectedCardUid = null;
    }
    if (App.selectedUnitUid === uid) { App.selectedUnitUid = null; refreshSelectionUI(); return; }
    if (App.selectedUnitUid) {
      var attacker = getUnit(App.selectedUnitUid);
      if (attacker && attacker.owner === 0 && g.state.active === 0) {
        var info = g.getUnitActionInfo(attacker.uid);
        var target = info && info.attackTargets.find(function (t) { return t.unit && t.unit.uid === uid; });
        if (target) {
          executeAttack(attacker.uid, { kind: target.kind, uid: uid });
          return;
        }
      }
    }
    if (unit.owner === 0 && g.state.active === 0) {
      App.selectedUnitUid = uid;
      App.selectedCardUid = null;
      App.hoverInfo = null;
      Sound.play('select');
      refreshSelectionUI();
    } else {
      App.hoverInfo = { kind: 'unit', uid: uid };
      updateIntel();
    }
  }

  function handleHQClick(playerIndex) {
    var g = App.game;
    if (!g) return;
    if (!isInteractive()) { App.hoverInfo = { kind: 'hq', player: playerIndex }; updateIntel(); return; }
    if (App.selectedUnitUid && playerIndex === 1) {
      var unit = getUnit(App.selectedUnitUid);
      if (unit) {
        var info = g.getUnitActionInfo(unit.uid);
        if (info && info.attackTargets.some(function (t) { return t.kind === 'hq'; })) {
          executeAttack(unit.uid, { kind: 'hq' });
          return;
        }
        toast('敌军总部当前不可直接攻击。', 'error');
        return;
      }
    }
    App.hoverInfo = { kind: 'hq', player: playerIndex };
    updateIntel();
  }

  function castSelectedOrder() {
    if (!isInteractive()) return;
    var card = selectedCard();
    if (!card) return;
    var def = App.game.getCardDef(card.defId);
    if (def.kind !== 'order') return;
    if (def.target) { toast('这张指令需要选择目标。', 'error'); return; }
    executePlayCard(card.uid, {});
  }

  function toggleLogPanel() {
    App.logOpen = !App.logOpen;
    try { localStorage.setItem('china.logOpen', App.logOpen ? '1' : '0'); } catch (e) { /* ignore */ }
    var rail = document.querySelector('.battle-log-rail');
    var layout = document.querySelector('.battle-layout');
    if (rail) {
      var holder = document.createElement('div');
      holder.innerHTML = renderLogRail();
      rail.replaceWith(holder.firstElementChild);
    }
    if (layout) {
      layout.classList.toggle('is-log-collapsed', !App.logOpen);
      layout.style.setProperty('--log-w', App.logWidth + 'px');
    }
    requestAnimationFrame(function () {
      var list = document.querySelector('.log-list');
      if (list) list.scrollTop = list.scrollHeight;
    });
  }

  function closeOverlayAnimated() {
    if (App.overlay === 'gameover') return;
    var root = document.querySelector('.overlay-root');
    if (!root || (Motion && Motion.reduced)) { App.overlay = null; render(); return; }
    if (root.classList.contains('is-closing')) return;
    root.classList.add('is-closing');
    setTimeout(function () {
      if (!root.isConnected) return;
      App.overlay = null;
      render();
    }, 180);
  }

  function updateSoundUI() {
    document.querySelectorAll('[data-action="toggle-sound"]').forEach(function (btn) {
      if (btn.classList.contains('setting-switch')) {
        btn.classList.toggle('is-on', App.soundOn);
        var em = btn.querySelector('em');
        if (em) em.textContent = App.soundOn ? '开' : '关';
        return;
      }
      var label = App.soundOn ? '音效开' : '音效关';
      var iconName = App.soundOn ? 'i-volume' : 'i-mute';
      if (btn.classList.contains('btn-ghost')) {
        btn.innerHTML = icon(iconName) + ' ' + label;
      } else {
        btn.innerHTML = icon(iconName);
        btn.setAttribute('aria-label', label);
      }
    });
  }

  function handleAction(el) {
    var action = el.getAttribute('data-action');
    switch (action) {
      case 'select-faction': handleFaction(el.getAttribute('data-faction')); break;
      case 'select-ally': handleAlly(el.getAttribute('data-ally')); break;
      case 'select-commander': handleCommander(el.getAttribute('data-commander')); break;
      case 'start-battle': startBattle(); break;
      case 'open-rules':
        if (App.busy || App.aiRunning) return;
        App.overlay = 'rules'; render(); break;
      case 'open-settings':
        if (App.busy || App.aiRunning) return;
        App.overlay = 'settings'; render(); break;
      case 'open-deck':
        App.deckViewerFaction = App.selectedFaction;
        App.overlay = 'deck'; render(); break;
      case 'close-overlay':
        closeOverlayAnimated(); break;
      case 'toggle-sound':
        App.soundOn = !App.soundOn;
        if (Audio) Audio.setMuted(!App.soundOn);
        if (App.soundOn) { Sound.ensure(); Sound.play('click'); }
        updateSoundUI(); break;
      case 'toggle-log':
        toggleLogPanel(); break;
      case 'toggle-voice':
        App.voiceOn = !App.voiceOn;
        if (Audio) Audio.setVoice(App.voiceOn);
        if (App.voiceOn) Sound.speak('语音播报已开启');
        render(); break;
      case 'set-quality':
        if (Motion) Motion.setQuality(el.getAttribute('data-quality'));
        Sound.play('click');
        render(); break;
      case 'toggle-reduced':
        if (Motion) Motion.setReduced(!Motion.reduced);
        Sound.play('click');
        render(); break;
      case 'toggle-fullscreen':
        if (App.isDesktop && window.chrome && window.chrome.webview) {
          window.chrome.webview.postMessage({ type: 'window', action: 'fullscreen' });
        } else if (document.fullscreenElement) {
          document.exitFullscreen();
        } else if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen();
        }
        break;
      case 'desktop-exit':
        if (App.isDesktop && window.chrome && window.chrome.webview) {
          window.chrome.webview.postMessage({ type: 'window', action: 'close' });
        }
        break;
      case 'select-card': handleCardSelect(el.getAttribute('data-card-uid')); break;
      case 'support-slot': handleSupportSlot(Number(el.getAttribute('data-owner')), Number(el.getAttribute('data-slot'))); break;
      case 'front-slot': handleFrontSlot(Number(el.getAttribute('data-owner')), Number(el.getAttribute('data-lane'))); break;
      case 'unit': handleUnitClick(el.getAttribute('data-unit-uid')); break;
      case 'hq': handleHQClick(Number(el.getAttribute('data-hq-player'))); break;
      case 'cast-order': castSelectedOrder(); break;
      case 'cancel-selection': clearSelection(); refreshSelectionUI(); break;
      case 'end-turn': endHumanTurn(); break;
      case 'surrender': if (!isInteractive()) return; App.overlay = 'surrender'; render(); break;
      case 'confirm-surrender':
        if (!App.game || App.game.state.phase !== 'playing') return;
        App.game.surrender(0);
        showGameOver();
        break;
      case 'restart-battle': startBattle(); break;
      case 'main-menu':
        App.session += 1; App.game = null; App.screen = 'menu'; App.overlay = null;
        App.aiRunning = false; App.busy = false; App.lastHandUids = []; App.lastLogLength = 0; App.logNewCount = 0; clearSelection(); render(); break;
      default: break;
    }
  }

  function onClick(event) {
    var el = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!el) return;
    handleAction(el);
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    if (event.key === 'F11' && App.isDesktop && window.chrome && window.chrome.webview) {
      event.preventDefault();
      window.chrome.webview.postMessage({ type: 'window', action: 'fullscreen' });
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && document.activeElement &&
      document.activeElement.matches && document.activeElement.matches('[data-action="front-slot"][role="button"],[data-action="support-slot"][role="button"]')) {
      event.preventDefault(); document.activeElement.click(); return;
    }
    if (event.key === 'Escape') {
      if (App.overlay === 'rules' || App.overlay === 'deck' || App.overlay === 'surrender' || App.overlay === 'settings') {
        closeOverlayAnimated(); return;
      }
      if (App.selectedCardUid || App.selectedUnitUid) { clearSelection(); refreshSelectionUI(); }
      return;
    }
    if ((event.key === 'e' || event.key === 'E') && !App.overlay && !App.busy && !App.aiRunning && App.screen === 'battle') {
      if (isHumanTurn()) { event.preventDefault(); endHumanTurn(); }
    }
  }

  /* ───────────────────────── 覆盖层 ───────────────────────── */

  function renderSettingsOverlay() {
    var vol = Math.round((Audio ? Audio.getVolume() : 0.72) * 100);
    var q = Motion ? Motion.quality : 'high';
    return '<div class="modal settings-modal">' +
      '<div class="modal-head"><div><div class="eyebrow">桌面版设置</div>' +
        '<h2 class="modal-title">战场设置</h2><p class="modal-sub">动画、音效与桌面显示。设置会保存在本机。</p></div>' +
        '<button type="button" class="modal-close" data-action="close-overlay">' + icon('i-close') + '</button></div>' +
      '<div class="modal-body settings-body">' +
        '<section class="settings-section">' +
          '<h3>音频</h3>' +
          '<div class="setting-row"><span>主音量</span><input type="range" min="0" max="100" value="' + vol + '" data-setting="volume" aria-label="主音量"><b id="setting-volume-value">' + vol + '%</b></div>' +
          '<div class="setting-audio-meter"><span>实时</span><i><b id="setting-audio-level"></b></i><em>输出</em></div>' +
          '<div class="setting-switch-row">' +
            '<button type="button" class="setting-switch ' + (App.soundOn ? 'is-on' : '') + '" data-action="toggle-sound"><i></i><span>动作音效</span><em>' + (App.soundOn ? '开' : '关') + '</em></button>' +
            '<button type="button" class="setting-switch ' + (App.voiceOn ? 'is-on' : '') + '" data-action="toggle-voice"><i></i><span>中文语音播报</span><em>' + (App.voiceOn ? '开' : '关') + '</em></button>' +
            '<button type="button" class="setting-switch ' + (Motion && Motion.reduced ? 'is-on' : '') + '" data-action="toggle-reduced"><i></i><span>减少动效</span><em>' + (Motion && Motion.reduced ? '开' : '关') + '</em></button>' +
          '</div>' +
          '<p class="settings-note">洗牌、发牌、落桌与滑牌使用本地卡牌拟音，由浏览器音频实时混音；语音使用系统中中文播报，默认关闭。</p>' +
        '</section>' +
        '<section class="settings-section">' +
          '<h3>画面与性能</h3>' +
          '<div class="setting-row"><span>动效质量</span><div class="quality-segment">' +
            '<button type="button" data-action="set-quality" data-quality="high" class="' + (q === 'high' ? 'is-active' : '') + '">高</button>' +
            '<button type="button" data-action="set-quality" data-quality="standard" class="' + (q === 'standard' ? 'is-active' : '') + '">标准</button>' +
            '<button type="button" data-action="set-quality" data-quality="low" class="' + (q === 'low' ? 'is-active' : '') + '">节能</button>' +
          '</div></div>' +
          '<div class="setting-meter"><span>动效目标</span><b>60 帧</b><i></i><span>实测</span><strong id="setting-fps">' + (Motion ? Motion.getFps() : 60) + ' 帧</strong></div>' +
          '<p class="settings-note">所有位移、粒子、卡牌飞行与伤害数字均由动画循环驱动；只修改位移和透明度，避免布局抖动。</p>' +
          (App.isDesktop ? '<div class="setting-desktop-actions"><button type="button" class="btn btn-small setting-wide" data-action="toggle-fullscreen">' + icon('i-expand') + ' 切换全屏</button>' +
            '<button type="button" class="btn btn-small btn-danger setting-wide" data-action="desktop-exit">退出桌面版</button></div>' : '') +
        '</section>' +
        '<section class="settings-section">' +
          '<h3>桌面版</h3>' +
          '<div class="desktop-info-row">' + icon('i-desktop') + '<div><b>' + (App.isDesktop ? '桌面窗口' : '浏览器预览') + '</b><span>' + (App.isDesktop ? '独立桌面外壳 · 无地址栏 · 离线运行' : '当前在浏览器中运行；双击「烽火.exe」获得桌面版体验') + '</span></div></div>' +
          '<p class="settings-note">通过桌面版启动器运行；游戏内容完全离线，不需要本地服务器。</p>' +
        '</section>' +
      '</div>' +
      '<div class="modal-foot"><span class="rules-foot-note">设置只保存在本机</span><button type="button" class="btn" data-action="close-overlay">完成</button></div>' +
    '</div>';
  }

  function renderRulesOverlay() {
    var terrainRows = Object.keys(DATA.TERRAINS).map(function (id) {
      var t = DATA.TERRAINS[id];
      return '<div class="rule-keyword"><b>' + esc(t.short + ' ' + t.name) + '</b><span>' + esc(t.desc) + '</span></div>';
    }).join('');
    var kwRows = Object.keys(DATA.KEYWORDS).map(function (id) {
      var k = DATA.KEYWORDS[id];
      return '<div class="rule-keyword"><b>' + esc(k.name) + '</b><span>' + esc(k.desc) + '</span></div>';
    }).join('');
    return '<div class="modal rules-modal">' +
      '<div class="modal-head"><div><div class="eyebrow">中国战场手册</div>' +
        '<h2 class="modal-title">抗战规则</h2><p class="modal-sub">总部只有 12 点。预备阵地安全，但无法攻击；要赢，必须把部队推上前线。</p></div>' +
        '<button type="button" class="modal-close" data-action="close-overlay">' + icon('i-close') + '</button></div>' +
      '<div class="modal-body rules-body">' +
        '<section class="rules-section china-rules-a"><h3>胜负与总部</h3>' +
          '<p>双方总部各 <strong>12 点防御</strong>，加上所选将领的加成。总部防御归零即败。</p>' +
          '<ul><li>总部不能被单位直接攻击，除非警戒区为空。</li><li>后防第 1 格是<strong>警戒区</strong>。警戒区有单位时，敌方只能攻击该单位；每次攻击额外对总部造成 <b>1 点伤害</b>。</li><li>后防第 2–4 格是<strong>预备阵地</strong>，敌方单位无法攻击。</li><li>警戒区为空时，敌方前线单位可以直接攻击总部。</li></ul></section>' +
        '<section class="rules-section china-rules-b"><h3>回合与指挥点</h3>' +
          '<p>先手 4 张、后手 5 张；没有调度阶段。先手首回合不抽牌，后手首回合抽 1 张。</p>' +
          '<ul><li>每回合指挥点 +1，自然上限 <b>10</b>。</li><li>部署单位和打出指令需要指挥点；推进和攻击不需要。</li><li>普通单位部署当回合不能行动，下回合开始时可推进或攻击。</li><li>所有单位每回合只能行动一次；推进后本回合不能再攻击（铁路关键词除外）。</li></ul></section>' +
        '<section class="rules-section china-rules-c"><h3>推进与前线</h3>' +
          '<ul><li>单位在预备阵地时不能攻击，使用行动<strong>推进</strong>到前线空格。</li><li>双方可以同时进入同一前线格；地形对该格双方生效。</li><li>前线单位可以攻击敌方前线、敌方警戒区或暴露的总部。</li><li>冲锋单位可以直接部署到前线，并在当回合攻击。</li></ul></section>' +
        '<section class="rules-section china-rules-full"><h3>地形</h3><div class="rule-keywords">' + terrainRows + '</div></section>' +
        '<section class="rules-section china-rules-full"><h3>关键词</h3><div class="rule-keywords">' + kwRows + '</div></section>' +
        '<section class="rules-section china-rules-op"><h3>操作</h3>' +
          '<ul><li>点击手牌选中；单位点击后防空格部署。冲锋单位可直接点击前线空格。</li><li>点击己方后防单位，再点击亮起的前线格推进。</li><li>点击前线单位，再点击红色敌军目标或暴露的敌军总部攻击。</li><li>点击结束回合按钮结束回合；点击已选卡牌取消选择。</li></ul>' +
          '<p class="intel-text" style="margin-top:8px">炮击单位攻击时不受反击；潜伏单位攻击后暴露；嘲讽单位会封锁敌方其他前线和总部目标。</p></section>' +
        '<div class="rule-note"><b>说明：</b>本模式依据用户提供的《中国抗战卡牌对战游戏 核心设计文档 v1.0》制作的可玩纵切。为保持单机可玩性，总部在警戒区为空时可被直接攻击；当前不含地图格移动、完整胜利点表校验与双语言管线。全部徽记与文本为原创。</div>' +
      '</div>' +
      '<div class="modal-foot"><span class="rules-foot-note">中国战场规则原型</span><button type="button" class="btn" data-action="close-overlay">关闭</button></div>' +
    '</div>';
  }

  function renderDeckOverlay() {
    var f = DATA.FACTIONS[App.deckViewerFaction || App.selectedFaction];
    var ally = allyMeta(App.selectedAlly);
    var commander = commanderMeta(App.selectedCommander);
    var deckIds = DATA.buildDeck(f.id, App.selectedAlly, { deckId: App.selectedDeckId });
    var counts = {};
    deckIds.forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
    var deckCards = Object.keys(counts).map(function (id) {
      var card = DATA.getCard(id);
      if (!card) return null;
      return Object.assign({}, card, { copies: counts[id] });
    }).filter(Boolean);
    var stats = DATA.getDeckStats(deckIds);
    var mainCards = deckCards.filter(function (c) { return c.pool === 'main'; });
    var allyCards = deckCards.filter(function (c) { return c.pool === 'ally'; });
    var rows = function (list) {
      return list.map(function (d) {
        return '<div class="deck-row">' +
          '<span class="deck-copies">×' + d.copies + '</span>' +
          '<span class="deck-cost"><span>' + d.cost + '</span></span>' +
          '<span class="deck-name">' + esc(d.name) + '</span>' +
          '<span class="deck-type">' + (TYPE[d.type] ? TYPE[d.type].name : d.type) + '</span>' +
        '</div>';
      }).join('');
    };
    var deckName = (DATA.DECKS[App.selectedDeckId] && DATA.DECKS[App.selectedDeckId].name) || '核心起始卡组';
    return '<div class="modal deck-modal">' +
      '<div class="modal-head"><div><div class="eyebrow">战斗序列</div>' +
        '<h2 class="modal-title">' + esc(f.name) + ' + ' + esc(ally.name) + '</h2>' +
        '<p class="modal-sub">' + esc(f.style) + ' · ' + stats.main + ' 张主国 + ' + stats.ally + ' 张盟国 + 1 张将领卡 = ' + (stats.total + 1) + '</p></div>' +
        '<button type="button" class="modal-close" data-action="close-overlay">' + icon('i-close') + '</button></div>' +
      '<div class="modal-body">' +
        '<div class="china-commander-detail">' + emblem(f.id) + '<div><h4>' + esc(commander.name) + ' <span style="color:#a99b82;font-size:10px">总部 +' + commander.hqBonus + '</span></h4><p><b>' + esc(commander.passiveText) + '</b><br>' + esc(commander.description) + '</p></div></div>' +
        '<div class="deck-name-row"><span class="deck-name-label">当前卡组</span><b>' + esc(deckName) + '</b><span class="deck-name-hint">卡池 ' + DATA.cardPoolSize() + ' 张</span></div>' +
        '<div class="deck-summary"><div class="deck-summary-item">主国<b>' + stats.main + '</b></div><div class="deck-summary-item">盟国<b>' + stats.ally + '</b></div><div class="deck-summary-item">将领<b>1</b></div><div class="deck-summary-item">可抽牌<b>' + stats.total + '</b></div></div>' +
        '<div class="deck-group-title">主国 · ' + esc(f.name) + '</div><div class="deck-grid">' + rows(mainCards) + '</div>' +
        '<div class="deck-group-title">盟国 · ' + esc(ally.name) + '</div><div class="deck-grid">' + rows(allyCards) + '</div>' +
      '</div>' +
      '<div class="modal-foot"><button type="button" class="btn" data-action="close-overlay">关闭</button></div>' +
    '</div>';
  }

  function renderGameOverOverlay() {
    var g = App.game;
    var p = g.state.players[0], ai = g.state.players[1];
    var winner = g.state.winner;
    var cls = winner === 1 ? 'is-loss' : winner === null ? 'is-draw' : '';
    var title = winner === 0 ? '胜利' : winner === 1 ? '战败' : '平局';
    var reason = g.state.endReason === 'surrender' ? '你选择了投降。' : (winner === 0 ? '敌军总部失守。' : winner === 1 ? '你的总部失守。' : '双方总部同时失守。');
    var stats = p.stats;
    return '<div class="modal gameover-modal china-gameover">' +
      '<div class="modal-head"><div><div class="eyebrow">战后报告</div><h2 class="modal-title">战斗结束</h2></div></div>' +
      '<div class="modal-body gameover-body">' +
        '<div class="gameover-matchup">' + emblem(p.faction) + esc(factionMeta(p.faction).name) + '<span class="vs">对</span>' + emblem(ai.faction) + esc(factionMeta(ai.faction).name) + '</div>' +
        '<div class="gameover-result ' + cls + '">' + title + '</div><div class="gameover-reason">' + esc(reason) + '</div>' +
        '<div class="gameover-stats">' +
          '<div class="gameover-stat"><b>' + Math.max(1, Math.ceil(g.state.turn / 2)) + '</b><span>回合</span></div>' +
          '<div class="gameover-stat"><b>' + stats.damageDealt + '</b><span>伤害</span></div>' +
          '<div class="gameover-stat"><b>' + stats.unitsLost + '</b><span>损失单位</span></div>' +
          '<div class="gameover-stat"><b>' + stats.cardsPlayed + '</b><span>出牌数</span></div>' +
        '</div>' +
        '<p class="modal-sub" style="margin-top:14px">总部防御：你 ' + p.hqHp + ' · 敌军 ' + ai.hqHp + '</p>' +
      '</div>' +
      '<div class="modal-foot gameover-foot"><button type="button" class="btn" data-action="main-menu">返回主菜单</button><button type="button" class="btn btn-primary" data-action="restart-battle">' + icon('i-flag') + ' 再战一局</button></div>' +
    '</div>';
  }

  function renderSurrenderOverlay() {
    return '<div class="modal confirm-modal">' +
      '<div class="modal-head"><div><div class="eyebrow">确认</div><h2 class="modal-title">退出战斗？</h2></div></div>' +
      '<div class="confirm-body">投降会立即结束本局。<br><strong>战线还没有崩溃，指挥官。</strong></div>' +
      '<div class="modal-foot"><button type="button" class="btn" data-action="close-overlay">继续战斗</button><button type="button" class="btn btn-danger" data-action="confirm-surrender">确认投降</button></div>' +
    '</div>';
  }

  function overlayType() {
    return App.overlay;
  }

  function startSettingsTimer() {
    if (!App.settingsTimer) {
      App.settingsTimer = setInterval(function () {
        var el = document.getElementById('setting-fps');
        if (el && Motion) el.textContent = Motion.getFps() + ' 帧';
        var level = document.getElementById('setting-audio-level');
        if (level && Audio) level.style.width = Math.round((Audio.getLevel ? Audio.getLevel() : 0) * 100) + '%';
      }, 180);
    }
  }

  function renderOverlay() {
    if (!els.overlay) return;
    var type = overlayType();
    if (!type) {
      els.overlay.className = '';
      els.overlay.innerHTML = '';
      if (App.settingsTimer) { clearInterval(App.settingsTimer); App.settingsTimer = null; }
      return;
    }
    var content = '';
    if (type === 'rules') content = renderRulesOverlay();
    else if (type === 'deck') content = renderDeckOverlay();
    else if (type === 'gameover') content = renderGameOverOverlay();
    else if (type === 'surrender') content = renderSurrenderOverlay();
    else if (type === 'settings') content = renderSettingsOverlay();
    var closeOnBackdrop = type === 'rules' || type === 'deck' || type === 'surrender' || type === 'settings';
    els.overlay.className = 'overlay-root';
    els.overlay.innerHTML = '<div class="modal-backdrop"' + (closeOnBackdrop ? ' data-action="close-overlay"' : '') + '></div><div class="modal-shell">' + content + '</div>';
    if (type === 'settings') startSettingsTimer();
    else if (App.settingsTimer) { clearInterval(App.settingsTimer); App.settingsTimer = null; }
  }

  /* ───────────────────────── 提示 / FX ───────────────────────── */

  function showTooltip(text, x, y) {
    if (!els.tooltip || !text) return;
    els.tooltip.textContent = text;
    els.tooltip.classList.add('is-visible');
    els.tooltip.style.left = Math.max(8, Math.min(x + 14, window.innerWidth - 320)) + 'px';
    els.tooltip.style.top = Math.max(8, Math.min(y + 16, window.innerHeight - 100)) + 'px';
  }
  function hideTooltip() { if (els.tooltip) els.tooltip.classList.remove('is-visible'); }
  function onPointerOver(event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var cardEl = target.closest('[data-info-card]');
    var unitEl = target.closest('[data-info-unit]');
    var hqEl = target.closest('[data-info-hq]');
    var terrainEl = target.closest('[data-info-terrain]');
    var next = null;
    if (cardEl) next = { kind: 'card', uid: cardEl.getAttribute('data-info-card') };
    else if (unitEl) next = { kind: 'unit', uid: unitEl.getAttribute('data-info-unit') };
    else if (hqEl) next = { kind: 'hq', player: Number(hqEl.getAttribute('data-info-hq')) };
    else if (terrainEl) next = { kind: 'terrain', lane: Number(terrainEl.getAttribute('data-info-terrain')) };
    if (next) {
      var prev = App.hoverInfo;
      if (!prev || prev.kind !== next.kind || prev.uid !== next.uid || prev.player !== next.player || prev.lane !== next.lane) {
        App.hoverInfo = next;
        App.hoverAnchor = cardEl || unitEl || hqEl || terrainEl;
        updateIntel();
      }
    } else if (App.hoverInfo) {
      App.hoverInfo = null;
      App.hoverAnchor = null;
      hideCardHover();
    }
    var tip = target.closest('[data-tip]');
    if (tip) showTooltip(tip.getAttribute('data-tip'), event.clientX, event.clientY); else hideTooltip();
  }
  function onPointerMove(e) {
    if (App.logResizing) {
      var layout = document.querySelector('.battle-layout');
      var next = Math.max(170, Math.min(380, App.logDragWidth + (e.clientX - App.logDragStart)));
      App.logWidth = next;
      if (layout) layout.style.setProperty('--log-w', next + 'px');
      var rail = document.querySelector('.battle-log-rail');
      if (rail) rail.style.setProperty('--log-width', next + 'px');
    }
    if (els.tooltip && els.tooltip.classList.contains('is-visible')) {
      els.tooltip.style.left = Math.max(8, Math.min(e.clientX + 14, window.innerWidth - 320)) + 'px';
      els.tooltip.style.top = Math.max(8, Math.min(e.clientY + 16, window.innerHeight - 100)) + 'px';
    }
  }
  function onPointerOut(event) {
    var tip = event.target.closest ? event.target.closest('[data-tip]') : null;
    if (tip) {
      var rel = event.relatedTarget;
      if (!rel || !rel.closest || !rel.closest('[data-tip]')) hideTooltip();
    }
    var info = event.target.closest ? (event.target.closest('[data-info-card]') || event.target.closest('[data-info-unit]') || event.target.closest('[data-info-hq]') || event.target.closest('[data-info-terrain]')) : null;
    if (info) {
      var rel2 = event.relatedTarget;
      if (!rel2 || !rel2.closest || !rel2.closest('[data-info-card],[data-info-unit],[data-info-hq],[data-info-terrain]')) {
        App.hoverInfo = null;
        App.hoverAnchor = null;
        hideCardHover();
      }
    }
  }
  function onPointerDown(event) {
    Sound.ensure();
    var handle = event && event.target && event.target.closest ? event.target.closest('[data-log-resize]') : null;
    if (!handle) return;
    App.logResizing = true;
    App.logDragStart = event.clientX;
    App.logDragWidth = App.logWidth;
    document.body.classList.add('is-resizing-log');
  }

  function onPointerUp() {
    if (!App.logResizing) return;
    App.logResizing = false;
    document.body.classList.remove('is-resizing-log');
    try { localStorage.setItem('china.logWidth', String(App.logWidth)); } catch (e) { /* ignore */ }
  }

  function onInput(event) {
    var input = event.target;
    if (!input || !input.getAttribute) return;
    if (input.getAttribute('data-setting') === 'volume') {
      var v = Math.max(0, Math.min(1, Number(input.value) / 100));
      if (Audio) Audio.setVolume(v);
      if (!App.soundOn) {
        App.soundOn = true;
        if (Audio) Audio.setMuted(false);
      }
      var label = document.getElementById('setting-volume-value');
      if (label) label.textContent = Math.round(v * 100) + '%';
      Sound.play('hover');
    }
  }

  function onChange(event) {
    var el = event.target;
    if (!el || !el.getAttribute) return;
    if (el.getAttribute('data-action') === 'select-deck') {
      App.selectedDeckId = (el.value && DATA.DECKS[el.value]) ? el.value : null;
      Sound.play('hover');
      refreshMenuUI('deck');
    }
  }

  function toast(msg, type) {
    if (!els.toast) return;
    var el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' is-error' : '');
    el.textContent = msg;
    els.toast.appendChild(el);
    setTimeout(function () {
      el.classList.add('is-out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 220);
    }, 2200);
  }

  function clearTurnBanner() {
    if (App.turnBannerTimers && App.turnBannerTimers.length) {
      App.turnBannerTimers.forEach(function (id) { clearTimeout(id); });
      App.turnBannerTimers = [];
    }
    if (els.banner) els.banner.innerHTML = '';
    App.turnBannerUntil = 0;
  }

  function maybeShowTurnStart() {
    if (!App.game || App.screen !== 'battle' || App.overlay) return;
    var state = App.game.state;
    if (state.phase !== 'playing') return;
    var key = state.turn + '|' + state.active;
    if (App.lastTurnKey === key) return;
    App.lastTurnKey = key;
    showTurnStart(state.active, state.turn);
  }

  function showTurnStart(player, turn) {
    if (!els.banner) return;
    clearTurnBanner();
    var p = App.game.state.players[player];
    var f = factionMeta(p.faction);
    var enemy = player === 1;
    var accent = f.accent || (enemy ? '#d58f78' : '#e2c68f');
    els.banner.innerHTML = '<div class="turn-pop ' + (enemy ? 'is-enemy' : 'is-player') + '" role="status" aria-live="assertive" style="--tp-accent:' + accent + ';">' +
      '<div class="turn-pop-top"><span>' + esc(f.name) + '</span><i></i><span>第 ' + String(turn).padStart(2, '0') + ' 回合</span></div>' +
      '<div class="turn-pop-main">' + (enemy ? '敌方回合' : '我方回合') + '</div>' +
      '<div class="turn-pop-sub">' + (enemy ? '敌军行动' : '轮到你行动') + '</div>' +
    '</div>';
    // 只是跳字：背景保持完整战场，不铺全屏遮罩。
    App.turnBannerUntil = nowMs() + 1000;
    // 不播放洗牌声；手牌加入的声音由 animateHandDiff() 逐张落牌声负责。

    var root = els.banner.querySelector('.turn-pop');
    if (!root) return;
    App.turnBannerTimers.push(setTimeout(function () {
      if (root) root.classList.add('is-leaving');
    }, 760));
    App.turnBannerTimers.push(setTimeout(function () {
      if (els.banner && els.banner.querySelector('.turn-pop') === root) {
        els.banner.innerHTML = '';
      }
    }, 1010));
  }

  function nowMs() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  function captureRects() {
    var map = {};
    document.querySelectorAll('[data-fx-uid]').forEach(function (el) {
      var r = el.getBoundingClientRect();
      map[el.getAttribute('data-fx-uid')] = {
        left: r.left, top: r.top, width: r.width, height: r.height,
        cx: r.left + r.width / 2, cy: r.top + r.height / 2,
        html: el.outerHTML
      };
    });
    return map;
  }
  function rectFor(uid, before) {
    var el = document.querySelector('[data-fx-uid="' + uid + '"]');
    if (el) {
      var r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    }
    return before ? before[uid] : null;
  }
  function addFloat(text, rect, cls) {
    if (!rect || !els.fx) return;
    var el = document.createElement('div');
    el.className = 'fx-damage ' + (cls || '');
    el.textContent = text;
    el.style.left = rect.cx + 'px';
    el.style.top = (rect.cy - 6) + 'px';
    els.fx.appendChild(el);
  }
  function addRing(rect, gold) {
    if (!rect || !els.fx) return;
    var el = document.createElement('div');
    el.className = 'fx-ring' + (gold ? ' is-gold' : '');
    el.style.left = rect.cx + 'px'; el.style.top = rect.cy + 'px';
    els.fx.appendChild(el);
  }
  function addDeath(rect) {
    if (!rect || !els.fx) return;
    var el = document.createElement('div');
    el.className = 'fx-death';
    el.innerHTML = '<svg class="icon" style="width:100%;height:100%"><use href="#i-skull"></use></svg>';
    el.style.left = rect.cx + 'px'; el.style.top = rect.cy + 'px';
    els.fx.appendChild(el);
  }
  function addTrace(from, to) {
    if (!from || !to || !els.fx) return;
    var dx = to.cx - from.cx, dy = to.cy - from.cy;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var angle = Math.atan2(dy, dx) * 180 / Math.PI;
    var wrap = document.createElement('div');
    wrap.style.position = 'absolute';
    wrap.style.left = from.cx + 'px'; wrap.style.top = from.cy + 'px';
    wrap.style.width = dist + 'px'; wrap.style.transformOrigin = '0 50%';
    wrap.style.transform = 'rotate(' + angle + 'deg)';
    wrap.innerHTML = '<div class="fx-trace" style="width:100%;height:1px"></div>';
    els.fx.appendChild(wrap);
  }
  async function animateAttackStart(unitUid) {
    var el = document.querySelector('[data-fx-uid="' + unitUid + '"]');
    if (el) el.classList.add('is-lunging');
    Sound.play('attack');
    await delay(100);
  }
  function deathGhost(rec) {
    if (!rec || !rec.html || !Motion) return;
    var wrap = document.createElement('div');
    wrap.className = 'motion-death-ghost';
    wrap.style.position = 'fixed';
    wrap.style.left = rec.left + 'px';
    wrap.style.top = rec.top + 'px';
    wrap.style.width = rec.width + 'px';
    wrap.style.height = rec.height + 'px';
    wrap.style.zIndex = '9150';
    wrap.style.pointerEvents = 'none';
    wrap.style.transformOrigin = '50% 80%';
    wrap.innerHTML = rec.html;
    var inner = wrap.firstElementChild;
    if (inner) {
      inner.style.width = '100%';
      inner.style.height = '100%';
      inner.style.margin = '0';
    }
    document.body.appendChild(wrap);
    Motion.tween({
      duration: Motion.quality === 'low' ? 260 : 520,
      easing: 'outCubic',
      update: function (e) {
        wrap.style.transform = 'translate3d(' + (e * 12).toFixed(1) + 'px,' + (e * 26).toFixed(1) + 'px,0) rotate(' + (e * (rec.cx < window.innerWidth / 2 ? -7 : 7)).toFixed(2) + 'deg) scale(' + (1 - e * 0.2).toFixed(3) + ')';
        wrap.style.opacity = (1 - e).toFixed(3);
        wrap.style.filter = 'blur(' + (e * 2.5).toFixed(2) + 'px)';
      },
      done: function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }
    });
  }

  async function animateEvents(events, before, opts) {
    opts = opts || {};
    if (!events || !events.length) return;
    if (!Motion) return;
    if (els.fx) els.fx.innerHTML = '';
    var attack = events.find(function (e) { return e.type === 'attack'; });
    var damage = events.filter(function (e) { return e.type === 'damageUnit' || e.type === 'damageHQ'; });
    var deaths = events.filter(function (e) { return e.type === 'death'; });
    var deploys = events.filter(function (e) { return e.type === 'deploy'; });
    var heals = events.filter(function (e) { return e.type === 'healHQ'; });
    var buffs = events.filter(function (e) { return e.type === 'buff' || e.type === 'buffAll' || e.type === 'addKeyword'; });
    if (attack) {
      var from = before[attack.attackerUid] || rectFor(attack.attackerUid, before);
      var to = attack.targetKind === 'hq' ? (before['hq-' + (1 - attack.player)] || rectFor('hq-' + (1 - attack.player), before)) : (before[attack.targetUid] || rectFor(attack.targetUid, before));
      if (from && to) {
        addTrace(from, to);
        Motion.impact(to.cx, to.cy, attack.targetKind === 'hq' ? 'hq' : 'impact', { count: attack.targetKind === 'hq' ? 38 : 22 });
        Motion.ring(to.cx, to.cy, { size: 16, color: 'rgba(255,210,145,.9)', scale: 3.2 });
        Motion.shake(attack.targetKind === 'hq' ? 1.55 : 0.75);
      }
      if (!opts.silentAttack) Sound.play('attack');
    }
    damage.forEach(function (ev) {
      var isHq = ev.type === 'damageHQ';
      var key = isHq ? 'hq-' + ev.player : ev.targetUid;
      var rect = rectFor(key, before) || before[key];
      if (!rect) return;
      var targetEl = isHq ? document.querySelector('[data-fx-uid="' + key + '"]') : document.querySelector('[data-fx-uid="' + ev.targetUid + '"]');
      if (targetEl && !isHq) {
        targetEl.classList.remove('is-hit');
        void targetEl.offsetWidth;
        targetEl.classList.add('is-hit');
        setTimeout(function () { targetEl.classList.remove('is-hit'); }, 420);
      }
      if (isHq) {
        var hqEl = document.querySelector('[data-fx-uid="hq-' + ev.player + '"]');
        if (hqEl) {
          hqEl.classList.remove('is-hit');
          void hqEl.offsetWidth;
          hqEl.classList.add('is-hit');
          setTimeout(function () { hqEl.classList.remove('is-hit'); }, 520);
        }
        Motion.floatText('-' + ev.amount, rect.cx, rect.cy - 18, { className: 'is-hq', duration: 1050 });
        Motion.impact(rect.cx, rect.cy, 'hq', { count: 48 });
        Motion.shake(1.8);
        Sound.play('hq');
      } else if (ev.amount > 0) {
        Motion.floatText('-' + ev.amount, rect.cx, rect.cy - 12, { className: '', duration: 860 });
        Motion.impact(rect.cx, rect.cy, 'impact', { count: 22 });
        Sound.play('hit');
      }
    });
    heals.forEach(function (ev) {
      var r = before['hq-' + ev.player] || rectFor('hq-' + ev.player, before);
      if (!r) return;
      Motion.floatText('+' + ev.amount, r.cx, r.cy - 14, { className: 'is-heal', duration: 1000 });
      Motion.ring(r.cx, r.cy, { size: 20, color: 'rgba(155,207,169,.85)', scale: 3 });
      Sound.play('heal');
    });
    if (buffs.length) {
      buffs.forEach(function (ev) {
        if (ev.type === 'buff' || ev.type === 'addKeyword') {
          var el = document.querySelector('[data-fx-uid="' + ev.targetUid + '"]');
          var r = el ? el.getBoundingClientRect() : null;
          if (r) {
            Motion.floatText(ev.type === 'addKeyword' ? '获得关键词' : '+' + ev.attack + '/+' + ev.defense, r.left + r.width / 2, r.top + 10, { className: 'is-buff', duration: 900 });
            Motion.ring(r.left + r.width / 2, r.top + r.height / 2, { size: 18, color: 'rgba(156,204,155,.8)', scale: 2.8 });
            el.classList.add('is-buffed');
            setTimeout(function () { el.classList.remove('is-buffed'); }, 700);
          }
        } else {
          var board = document.querySelector('.china-front-zone');
          if (board) {
            var br = board.getBoundingClientRect();
            Motion.floatText('全军 +' + ev.attack + '/+' + ev.defense, br.left + br.width / 2, br.top + 24, { className: 'is-buff', duration: 1100 });
          }
          document.querySelectorAll('.china-front-card').forEach(function (el) {
            el.classList.add('is-buffed');
            setTimeout(function () { el.classList.remove('is-buffed'); }, 700);
          });
        }
      });
      Sound.play('buff');
    }
    if (deaths.length) {
      deaths.forEach(function (ev) {
        if (before && before[ev.unitUid]) deathGhost(before[ev.unitUid]);
        var r = before && before[ev.unitUid];
        if (r) Motion.impact(r.cx, r.cy, 'death', { count: 18 });
      });
      Sound.play('death');
    }
    deploys.forEach(function (ev) {
      var el = document.querySelector('[data-fx-uid="' + ev.unitUid + '"]');
      if (el) {
        // 已经用飞牌 ghost 落到目标位时，不再做第二次 reveal，避免同一张牌闪两下。
        if (!opts.skipDeployReveal) Motion.reveal(el, { y: 8, duration: 320 });
        var r = el.getBoundingClientRect();
        Motion.impact(r.left + r.width / 2, r.top + r.height / 2, 'deploy', { count: 16 });
      }
      if (!opts.silentCard) Sound.play('deploy');
    });
    if (attack || damage.length || deaths.length || deploys.length || heals.length) {
      await delay(Motion.quality === 'low' ? 220 : 360);
    }
    if (els.fx) els.fx.innerHTML = '';
  }

  /* ───────────────────────── 初始化 ───────────────────────── */

  function init() {
    try {
      App.logOpen = localStorage.getItem('china.logOpen') !== '0';
      var savedLogWidth = Number(localStorage.getItem('china.logWidth'));
      if (savedLogWidth >= 170 && savedLogWidth <= 380) App.logWidth = savedLogWidth;
    } catch (e) { /* ignore */ }
    App.isDesktop = !!(window.__DESKTOP__ || (window.chrome && window.chrome.webview));
    if (App.isDesktop) {
      document.documentElement.classList.add('desktop-runtime');
      document.body.classList.add('desktop-runtime');
      document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
    if (Motion) Motion.init();
    if (Audio) {
      Audio.init();
      App.soundOn = !Audio.isMuted();
      App.voiceOn = Audio.hasVoice();
    } else {
      App.soundOn = false;
    }
    els.app = document.getElementById('china-app');
    els.overlay = document.getElementById('overlay-root');
    els.fx = document.getElementById('fx-layer');
    els.banner = document.getElementById('banner-layer');
    els.cardHover = document.getElementById('card-hover-layer');
    App.hoverCard = window.ChinaCardHover ? window.ChinaCardHover.create(els.cardHover) : null;
    els.toast = document.getElementById('toast-layer');
    els.tooltip = document.getElementById('tooltip');
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('pointerover', onPointerOver);
    document.addEventListener('pointerout', onPointerOut);
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('scroll', hideTooltip, true);
    window.addEventListener('resize', hideTooltip);
    document.documentElement.classList.add('app-ready');
    render();
    setTimeout(function () {
      // 只预热当前起始卡组；400 张卡池不应在启动时请求 400 张图。
      var seen = {};
      DATA.buildDeck(App.selectedFaction, App.selectedAlly).forEach(function (id) {
        if (seen[id]) return;
        seen[id] = true;
        var img = new Image();
        img.decoding = 'async';
        img.src = 'assets/cards/' + encodeURIComponent(id) + '.webp';
      });
    }, 700);

    // 截图/QA 用参数，正常游玩不需要。
    try {
      var params = new URLSearchParams(window.location.search);
      if (params.get('screen') === 'game') {
        var f = params.get('faction');
        if (f && DATA.FACTIONS[f]) setFactionDefaults(f);
        var ally = params.get('ally');
        if (ally && DATA.FACTIONS[App.selectedFaction].allies.indexOf(ally) !== -1) App.selectedAlly = ally;
        var cmd = params.get('commander');
        if (cmd && commanderMeta(cmd) && commanderMeta(cmd).faction === App.selectedFaction) App.selectedCommander = cmd;
        startBattle();
      }
    } catch (e) { /* ignore */ }

    window.__CHINA_FRONTLINE__ = {
      app: App,
      get game() { return App.game; },
      startBattle: startBattle,
      render: render
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
