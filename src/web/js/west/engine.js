/* FRONTLINE — 规则引擎
 * 无 DOM 依赖，可单独在 Node 中运行测试。
 * 设计原则：规则尽量贴近 KARDS：三线战场、指挥点、行动费、兵种、关键词、疲劳。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./data.js'));
  } else {
    root.KardsEngine = factory(root.KardsData);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (DATA) {
  'use strict';

  var MAX_HAND = 9;
  var NATURAL_KREDIT_CAP = 12;
  var KREDIT_HARD_CAP = 24;
  var START_HQ = 20;
  var HQ_HEAL_CAP = 40;
  var SUPPORT_SLOTS = 4;
  var FRONT_SLOTS = 5;

  var GROUND_TYPES = { infantry: true, tank: true, artillery: true };
  var AIR_TYPES = { fighter: true, bomber: true };

  function hashSeed(input) {
    if (typeof input === 'number' && isFinite(input)) return input >>> 0;
    var str = String(input == null ? Date.now() : input);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function Game(options) {
    options = options || {};
    this.options = options;
    this.seed = hashSeed(options.seed == null ? Date.now() : options.seed);
    this._random = mulberry32(this.seed);
    this._nextId = 0;
    this.state = {
      phase: 'mulligan',
      turn: 0,
      active: 0,
      firstPlayer: 0,
      front: new Array(FRONT_SLOTS).fill(null),
      frontlineOwner: null,
      players: [],
      winner: undefined,
      endReason: '',
      log: [],
      startedAt: Date.now()
    };

    var playerNation = DATA.NATIONS[options.playerNation] ? options.playerNation : 'germany';
    var aiNation = DATA.NATIONS[options.aiNation] ? options.aiNation : this._pickOtherNation(playerNation);
    if (aiNation === playerNation) aiNation = this._pickOtherNation(playerNation);

    this.state.players.push(this._makePlayer(0, playerNation, false, '指挥官'));
    this.state.players.push(this._makePlayer(1, aiNation, true, '敌军 AI'));

    this.state.firstPlayer = (options.firstPlayer === 0 || options.firstPlayer === 1)
      ? options.firstPlayer
      : (this._random() < 0.5 ? 0 : 1);
    this.state.active = this.state.firstPlayer;

    this._dealStartingHands();
    this._log('system', '战斗准备：你使用' + DATA.NATIONS[playerNation].name +
      '，敌方使用' + DATA.NATIONS[aiNation].name + '。');
    this._log('system', this.state.firstPlayer === 0 ? '你取得了先手。' : '敌方取得了先手。');
  }

  Game.prototype._pickOtherNation = function (nation) {
    var others = DATA.NATION_ORDER.filter(function (n) { return n !== nation; });
    return others[Math.floor(this._random() * others.length)];
  };

  Game.prototype._uid = function (prefix) {
    this._nextId += 1;
    return prefix + this._nextId;
  };

  Game.prototype._makePlayer = function (index, nation, isAI, name) {
    var defs = DATA.DECK_LISTS[nation].slice();
    this._shuffle(defs);
    var p = {
      index: index,
      name: name,
      isAI: isAI,
      nation: nation,
      hqHp: START_HQ,
      hqMax: START_HQ,
      hqHealCap: HQ_HEAL_CAP,
      baseKreditCap: 0,
      bonusKredits: 0,
      maxKredits: 0,
      kredits: 0,
      deck: defs.map(function (id) { return { uid: this._uid('c'), defId: id }; }, this),
      hand: [],
      support: new Array(SUPPORT_SLOTS).fill(null),
      discard: [],
      fatigue: 0,
      turnsStarted: 0,
      mulliganDone: false,
      stats: {
        damageDealt: 0,
        unitsLost: 0,
        cardsPlayed: 0,
        kreditsSpent: 0
      }
    };
    return p;
  };

  Game.prototype._dealStartingHands = function () {
    var first = this.state.firstPlayer;
    var second = 1 - first;
    this._startingDraw(this.state.players[first], 4);
    this._startingDraw(this.state.players[second], 5);
  };

  Game.prototype._startingDraw = function (p, n) {
    for (var i = 0; i < n; i++) {
      if (p.deck.length === 0) break;
      p.hand.push(p.deck.pop());
    }
  };

  Game.prototype._shuffle = function (arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(this._random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  };

  Game.prototype._getDef = function (cardId) {
    return DATA.getCard(cardId);
  };

  Game.prototype.getCardDef = function (cardId) {
    return DATA.getCard(cardId);
  };

  Game.prototype._getUnitDef = function (unit) {
    return DATA.getCard(unit.cardId);
  };

  Game.prototype.getPlayer = function (index) {
    return this.state.players[index];
  };

  Game.prototype.getActivePlayer = function () {
    return this.state.players[this.state.active];
  };

  Game.prototype.getPlayerNation = function (index) {
    return DATA.NATIONS[this.state.players[index].nation];
  };

  Game.prototype._log = function (kind, text, side) {
    if (arguments.length < 3) side = null;
    this.state.log.push({
      turn: this.state.turn,
      kind: kind,
      text: text,
      side: side
    });
    if (this.state.log.length > 160) this.state.log.shift();
  };

  Game.prototype._side = function (index, possessive) {
    if (index === 0) return possessive ? '你的' : '你';
    return possessive ? '敌方的' : '敌方';
  };

  Game.prototype._unitLabel = function (unit) {
    return this._side(unit.owner, true) + '「' + this._getUnitDef(unit).name + '」';
  };

  Game.prototype._handCard = function (p, uid) {
    for (var i = 0; i < p.hand.length; i++) {
      if (p.hand[i].uid === uid) return p.hand[i];
    }
    return null;
  };

  Game.prototype._findUnit = function (uid) {
    var all = this.allUnits(0).concat(this.allUnits(1));
    for (var i = 0; i < all.length; i++) {
      if (all[i].uid === uid) return all[i];
    }
    return null;
  };

  Game.prototype.findUnit = function (uid) {
    return this._findUnit(uid);
  };

  Game.prototype.allUnits = function (playerIndex) {
    var p = this.state.players[playerIndex];
    if (!p) return [];
    var units = [];
    for (var i = 0; i < p.support.length; i++) {
      if (p.support[i] && p.support[i].alive) units.push(p.support[i]);
    }
    for (var j = 0; j < this.state.front.length; j++) {
      var u = this.state.front[j];
      if (u && u.owner === playerIndex && u.alive) units.push(u);
    }
    return units;
  };

  Game.prototype.getFrontUnits = function () {
    return this.state.front.filter(function (u) { return u && u.alive; });
  };

  Game.prototype._updateFrontlineOwner = function () {
    var first = null;
    for (var i = 0; i < this.state.front.length; i++) {
      if (this.state.front[i] && this.state.front[i].alive) {
        first = this.state.front[i].owner;
        break;
      }
    }
    this.state.frontlineOwner = first;
  };

  Game.prototype._hasKeyword = function (unit, keyword) {
    if (!unit) return false;
    return (unit.keywords && unit.keywords.indexOf(keyword) !== -1) ||
      (unit.tempKeywords && unit.tempKeywords.indexOf(keyword) !== -1);
  };

  Game.prototype.hasKeyword = function (unit, keyword) {
    return this._hasKeyword(unit, keyword);
  };

  Game.prototype._removeKeyword = function (unit, keyword) {
    if (!unit) return;
    var i = unit.keywords.indexOf(keyword);
    if (i !== -1) unit.keywords.splice(i, 1);
    var j = unit.tempKeywords.indexOf(keyword);
    if (j !== -1) unit.tempKeywords.splice(j, 1);
  };

  Game.prototype._auraBonus = function (unit) {
    var bonus = { attack: 0, defense: 0 };
    if (!unit || !unit.alive) return bonus;
    var allies = this.allUnits(unit.owner);
    for (var i = 0; i < allies.length; i++) {
      var ally = allies[i];
      if (ally.uid === unit.uid) continue;
      var def = this._getUnitDef(ally);
      if (def.aura) {
        var matches = true;
        if (def.aura.filter && def.aura.filter !== 'all') {
          matches = (def.aura.filter === this._getUnitDef(unit).type);
        }
        if (matches) {
          bonus.attack += def.aura.attack || 0;
          bonus.defense += def.aura.defense || 0;
        }
      }
      if (this._hasKeyword(ally, 'alpine') && this._hasKeyword(unit, 'alpine')) {
        bonus.attack += 1;
        bonus.defense += 1;
      }
    }
    return bonus;
  };

  Game.prototype.getAttack = function (unit) {
    if (!unit) return 0;
    var aura = this._auraBonus(unit);
    return Math.max(0, unit.baseAttack + unit.attackBonus + aura.attack);
  };

  Game.prototype.getMaxDefense = function (unit) {
    if (!unit) return 0;
    var aura = this._auraBonus(unit);
    return Math.max(0, unit.baseDefense + unit.defenseBonus + aura.defense);
  };

  Game.prototype.getDefense = function (unit) {
    if (!unit) return 0;
    return this.getMaxDefense(unit) - unit.damage;
  };

  Game.prototype.getArmor = function (unit) {
    return unit ? Math.max(0, unit.armor || 0) : 0;
  };

  Game.prototype._makeUnit = function (cardId, owner, zone, slot) {
    var def = DATA.getCard(cardId);
    if (!def || def.kind !== 'unit') throw new Error('不是单位卡: ' + cardId);
    return {
      uid: this._uid('u'),
      cardId: cardId,
      owner: owner,
      zone: zone || 'support',
      slot: slot == null ? null : slot,
      baseAttack: def.attack,
      baseDefense: def.defense,
      attackBonus: 0,
      defenseBonus: 0,
      armor: def.armor || 0,
      damage: 0,
      keywords: (def.keywords || []).slice(),
      tempKeywords: [],
      ready: false,
      moved: false,
      attacks: 0,
      pinned: false,
      ambushUsed: false,
      hasBeenDamaged: false,
      enteredTurn: this.state.turn,
      alive: true
    };
  };

  Game.prototype._insertUnit = function (unit, zone, slot) {
    if (zone === 'front') {
      if (slot < 0 || slot >= FRONT_SLOTS) return false;
      if (this.state.front[slot]) return false;
      this.state.front[slot] = unit;
    } else {
      if (slot < 0 || slot >= SUPPORT_SLOTS) return false;
      if (this.state.players[unit.owner].support[slot]) return false;
      this.state.players[unit.owner].support[slot] = unit;
    }
    unit.zone = zone;
    unit.slot = slot;
    this._updateFrontlineOwner();
    return true;
  };

  Game.prototype._removeUnitFromBoard = function (unit) {
    if (unit.zone === 'front') {
      if (this.state.front[unit.slot] === unit) this.state.front[unit.slot] = null;
    } else {
      var p = this.state.players[unit.owner];
      if (p.support[unit.slot] === unit) p.support[unit.slot] = null;
    }
    unit.alive = false;
    this._updateFrontlineOwner();
  };

  Game.prototype.getDeploySlots = function (playerIndex) {
    var p = this.state.players[playerIndex];
    var out = [];
    for (var i = 0; i < p.support.length; i++) {
      if (!p.support[i]) out.push(i);
    }
    return out;
  };

  /* ────────────────────────────── 调度 ────────────────────────────── */

  Game.prototype.mulligan = function (playerIndex, uids) {
    if (this.state.phase !== 'mulligan') return { ok: false, reason: '已经过了调度阶段。' };
    var p = this.state.players[playerIndex];
    if (!p) return { ok: false, reason: '玩家不存在。' };
    if (p.mulliganDone) return { ok: false, reason: '已经完成调度。' };
    var selected = [];
    var seen = {};
    uids = uids || [];
    for (var i = 0; i < uids.length; i++) {
      if (seen[uids[i]]) return { ok: false, reason: '重复选择。' };
      seen[uids[i]] = true;
      var c = this._handCard(p, uids[i]);
      if (!c) return { ok: false, reason: '牌不在起始手牌中。' };
      selected.push(c);
    }
    var events = [];
    var selectedUids = {};
    selected.forEach(function (c) { selectedUids[c.uid] = true; });
    p.hand = p.hand.filter(function (c) { return !selectedUids[c.uid]; });
    var drawn = [];
    for (var n = 0; n < selected.length; n++) {
      if (p.deck.length === 0) break;
      var card = p.deck.pop();
      p.hand.push(card);
      drawn.push(card);
    }
    // 换掉的牌洗回牌库。
    p.deck = p.deck.concat(selected);
    this._shuffle(p.deck);
    p.mulliganDone = true;
    events.push({
      type: 'mulligan',
      player: playerIndex,
      count: selected.length,
      replaced: selected.map(function (c) { return c.defId; }),
      drawn: drawn.map(function (c) { return c.defId; })
    });
    return { ok: true, events: events };
  };

  Game.prototype.getAIMulliganChoice = function (playerIndex) {
    var p = this.state.players[playerIndex];
    var replace = [];
    var cheap = 0;
    for (var i = 0; i < p.hand.length; i++) {
      var def = DATA.getCard(p.hand[i].defId);
      if (def.cost <= 3) cheap += 1;
    }
    for (var j = 0; j < p.hand.length; j++) {
      var d = DATA.getCard(p.hand[j].defId);
      var replaceThis = d.cost >= 5;
      if (!replaceThis && d.cost === 4 && cheap < 2) replaceThis = true;
      if (!replaceThis && d.kind === 'order' && d.cost >= 4 && cheap < 2) replaceThis = true;
      if (replaceThis) replace.push(p.hand[j].uid);
    }
    // 不要把整手牌全部换掉。
    if (replace.length >= p.hand.length) replace.pop();
    return replace;
  };

  Game.prototype.autoMulligan = function (playerIndex) {
    var uids = this.getAIMulliganChoice(playerIndex);
    return this.mulligan(playerIndex, uids);
  };

  Game.prototype.beginBattle = function () {
    if (this.state.phase !== 'mulligan') return { ok: false, reason: '战斗已经开始。' };
    if (!this.state.players[0].mulliganDone || !this.state.players[1].mulliganDone) {
      return { ok: false, reason: '双方尚未完成调度。' };
    }
    this.state.phase = 'playing';
    var events = [{ type: 'battleStart', firstPlayer: this.state.firstPlayer }];
    this._log('system', '战斗开始。' + (this.state.firstPlayer === 0 ? '你先手。' : '敌方先手。'));
    var turnEvents = this._startTurn(this.state.firstPlayer, events);
    if (turnEvents && turnEvents.length) {
      events = events.concat(turnEvents);
    }
    this._checkGameOver(events);
    return { ok: true, events: events };
  };

  /* ────────────────────────────── 回合 / 指挥点 ────────────────────────────── */

  Game.prototype._recomputeKredits = function (p) {
    p.maxKredits = Math.min(KREDIT_HARD_CAP, p.baseKreditCap + p.bonusKredits);
    if (p.kredits > p.maxKredits) p.kredits = p.maxKredits;
  };

  Game.prototype._startTurn = function (index, outerEvents) {
    var events = outerEvents || [];
    var p = this.state.players[index];
    this.state.active = index;
    this.state.turn += 1;
    p.turnsStarted += 1;

    if (p.baseKreditCap < NATURAL_KREDIT_CAP) p.baseKreditCap += 1;
    this._recomputeKredits(p);
    p.kredits = p.maxKredits;

    // 重置换击标记与本单位行动状态。
    var everyUnit = this.allUnits(0).concat(this.allUnits(1));
    everyUnit.forEach(function (u) { u.ambushUsed = false; });
    this.allUnits(index).forEach(function (u) {
      u.ready = true;
      u.moved = false;
      u.attacks = 0;
      u.pinned = false;
    });

    var turnLogKind = 'turn';
    this._log(turnLogKind, '第 ' + this.state.turn + ' 回合 · ' + this._side(index) + '的回合。', index);
    events.push({
      type: 'turnStart',
      player: index,
      turn: this.state.turn,
      kredits: p.kredits,
      maxKredits: p.maxKredits
    });

    // 动员：己方回合开始成长。
    var grown = 0;
    this.allUnits(index).forEach(function (u) {
      if (this._hasKeyword(u, 'mobilize') && !u.hasBeenDamaged) {
        u.attackBonus += 1;
        u.defenseBonus += 1;
        grown += 1;
      }
    }, this);
    if (grown > 0) {
      this._log('buff', this._side(index) + '的 ' + grown + ' 个动员单位获得 +1/+1。', index);
    }

    // 抽牌：先手的第一回合不抽；后手第一回合抽 1 张。
    if (!(p.turnsStarted === 1 && index === this.state.firstPlayer)) {
      this._draw(p, { reason: 'turn' }, events);
    } else {
      events.push({ type: 'noFirstDraw', player: index });
    }

    this._checkGameOver(events);
    return events;
  };

  Game.prototype._draw = function (p, opts, events) {
    opts = opts || {};
    events = events || [];
    var label = this._side(p.index, true);
    if (p.deck.length === 0) {
      p.fatigue += 1;
      this._log('damage', label + '牌库已空，总部受到 ' + p.fatigue + ' 点疲劳伤害。', p.index);
      this._damageHQ(p.index, p.fatigue, {
        reason: 'fatigue',
        sourcePlayer: null
      }, events);
      events.push({ type: 'fatigue', player: p.index, amount: p.fatigue });
      return events;
    }
    var card = p.deck.pop();
    var def = DATA.getCard(card.defId);
    var burned = false;
    if (p.hand.length >= MAX_HAND) {
      p.discard.push(card);
      burned = true;
      this._log('draw', label + '手牌已满，抽到的「' + def.name + '」被弃置。', p.index);
    } else {
      p.hand.push(card);
      if (p.index === 0) {
        this._log('draw', '你抽到了「' + def.name + '」。', 0);
      } else {
        this._log('draw', '敌方抽了 1 张牌。', 1);
      }
    }
    events.push({
      type: 'draw',
      player: p.index,
      cardUid: card.uid,
      defId: card.defId,
      burned: burned,
      reason: opts.reason || 'effect'
    });
    return events;
  };

  Game.prototype.endTurn = function () {
    if (this.state.phase !== 'playing') return { ok: false, reason: '当前不能结束回合。' };
    var p = this.state.players[this.state.active];
    var events = [];
    // 清除本回合获得的临时关键词。
    this.allUnits(0).concat(this.allUnits(1)).forEach(function (u) {
      if (u.tempKeywords && u.tempKeywords.length) {
        u.tempKeywords = [];
      }
    });
    this._log('system', this._side(p.index) + '结束了回合。', p.index);
    events.push({ type: 'turnEnd', player: p.index });
    var next = 1 - this.state.active;
    this._startTurn(next, events);
    return { ok: true, events: events };
  };

  Game.prototype.surrender = function (playerIndex) {
    if (this.state.phase !== 'playing' && this.state.phase !== 'mulligan') {
      return { ok: false, reason: '战斗已经结束。' };
    }
    var winner = 1 - playerIndex;
    this.state.phase = 'gameover';
    this.state.winner = winner;
    this.state.endReason = 'surrender';
    this._log('system', this._side(playerIndex) + '投降，' +
      (winner === 0 ? '你获胜。' : '敌方获胜。'), winner);
    return { ok: true, events: [{ type: 'gameOver', winner: winner, reason: 'surrender' }] };
  };

  /* ────────────────────────────── 卡牌可玩性 ────────────────────────────── */

  Game.prototype.getCardCost = function (cardOrDef) {
    if (!cardOrDef) return 0;
    if (cardOrDef.defId) {
      var d = DATA.getCard(cardOrDef.defId);
      return d ? d.cost : 0;
    }
    return cardOrDef.cost || 0;
  };

  Game.prototype.getOrderTargets = function (playerIndex, cardUid) {
    var p = this.state.players[playerIndex];
    if (!p) return [];
    var card = null;
    if (typeof cardUid === 'string') card = this._handCard(p, cardUid);
    else if (cardUid && cardUid.defId) card = cardUid;
    if (!card) return [];
    var def = DATA.getCard(card.defId);
    if (!def || def.kind !== 'order' || !def.target) return [];
    var enemy = this.state.players[1 - playerIndex];
    if (def.target === 'enemyUnit') return this.allUnits(enemy.index);
    if (def.target === 'friendlyUnit') return this.allUnits(playerIndex);
    if (def.target === 'anyUnit') return this.allUnits(0).concat(this.allUnits(1));
    return [];
  };

  Game.prototype.getCardPlayability = function (playerIndex, cardUid) {
    if (this.state.phase !== 'playing') return { ok: false, reason: '战斗尚未进行。', code: 'phase' };
    if (this.state.active !== playerIndex) return { ok: false, reason: '现在不是你的回合。', code: 'turn' };
    var p = this.state.players[playerIndex];
    var card = this._handCard(p, cardUid);
    if (!card) return { ok: false, reason: '手牌中没有这张牌。', code: 'notInHand' };
    var def = DATA.getCard(card.defId);
    if (p.kredits < def.cost) {
      return { ok: false, reason: '指挥点不足（需要 ' + def.cost + '）。', code: 'kredits', def: def, card: card };
    }
    if (def.kind === 'unit') {
      if (this.getDeploySlots(playerIndex).length === 0) {
        return { ok: false, reason: '支援阵线已满。', code: 'supportFull', def: def, card: card };
      }
    } else if (def.target) {
      var targets = this.getOrderTargets(playerIndex, cardUid);
      if (targets.length === 0) {
        return { ok: false, reason: '没有合法目标。', code: 'noTarget', def: def, card: card };
      }
    }
    return { ok: true, def: def, card: card, cost: def.cost };
  };

  Game.prototype.canPlayCard = function (playerIndex, cardUid) {
    return this.getCardPlayability(playerIndex, cardUid).ok;
  };

  Game.prototype.getPlayableCards = function (playerIndex) {
    var p = this.state.players[playerIndex];
    var out = [];
    for (var i = 0; i < p.hand.length; i++) {
      if (this.getCardPlayability(playerIndex, p.hand[i].uid).ok) out.push(p.hand[i].uid);
    }
    return out;
  };

  Game.prototype._spendKredits = function (p, cost) {
    p.kredits = Math.max(0, p.kredits - cost);
    p.stats.kreditsSpent += cost;
  };

  Game.prototype.playCard = function (cardUid, options) {
    options = options || {};
    var playerIndex = this.state.active;
    var check = this.getCardPlayability(playerIndex, cardUid);
    if (!check.ok) return check;
    var p = this.state.players[playerIndex];
    var card = check.card;
    var def = check.def;
    var events = [];
    var chosen = null;

    if (def.kind === 'order' && def.target) {
      var targets = this.getOrderTargets(playerIndex, cardUid);
      if (!options.targetUid) {
        return { ok: false, reason: '需要选择一个目标。', code: 'needTarget' };
      }
      for (var t = 0; t < targets.length; t++) {
        if (targets[t].uid === options.targetUid) chosen = targets[t];
      }
      if (!chosen) return { ok: false, reason: '目标不合法。', code: 'badTarget' };
    }

    var slot = null;
    if (def.kind === 'unit') {
      var empty = this.getDeploySlots(playerIndex);
      if (options.slot != null) {
        if (empty.indexOf(options.slot) === -1) {
          return { ok: false, reason: '该支援阵线位置不可用。', code: 'badSlot' };
        }
        slot = options.slot;
      } else {
        slot = empty[0];
      }
    }

    this._spendKredits(p, def.cost);
    p.hand = p.hand.filter(function (c) { return c.uid !== cardUid; });
    p.stats.cardsPlayed += 1;

    if (def.kind === 'unit') {
      var unit = this._makeUnit(card.defId, playerIndex, 'support', slot);
      unit.ready = this._hasKeyword(unit, 'blitz');
      this.state.players[playerIndex].support[slot] = unit;
      events.push({
        type: 'playCard',
        player: playerIndex,
        cardUid: card.uid,
        defId: card.defId,
        kind: 'unit'
      });
      events.push({
        type: 'deploy',
        player: playerIndex,
        unitUid: unit.uid,
        defId: card.defId,
        slot: slot,
        ready: unit.ready
      });
      this._log('play', this._side(playerIndex) + '部署了「' + def.name + '」。', playerIndex);
      if (def.onDeploy && def.onDeploy.length) {
        this._resolveEffects(def.onDeploy, playerIndex, {
          unit: unit,
          sourceLabel: def.name
        }, null, events);
      }
      this._cleanupDeaths(events);
    } else {
      p.discard.push(card);
      events.push({
        type: 'playCard',
        player: playerIndex,
        cardUid: card.uid,
        defId: def.id,
        kind: 'order'
      });
      this._log('play', this._side(playerIndex) + '使用了指令「' + def.name + '」。', playerIndex);
      if (def.target && chosen) {
        this._log('play', '目标：' + this._unitLabel(chosen) + '。', playerIndex);
      }
      this._resolveEffects(def.effects || [], playerIndex, {
        unit: null,
        sourceLabel: def.name
      }, chosen, events);
      this._cleanupDeaths(events);
    }

    this._checkGameOver(events);
    return { ok: true, events: events, card: def };
  };

  /* ────────────────────────────── 单位行动 ────────────────────────────── */

  Game.prototype._unitActionBudget = function (unit) {
    var p = this.state.players[unit.owner];
    return {
      enoughKredits: p.kredits >= this._getUnitDef(unit).op,
      op: this._getUnitDef(unit).op
    };
  };

  Game.prototype._baseCanAct = function (unit) {
    if (!unit || !unit.alive) return { ok: false, reason: '单位不存在。' };
    if (this.state.phase !== 'playing') return { ok: false, reason: '战斗尚未进行。' };
    if (this.state.active !== unit.owner) return { ok: false, reason: '现在不是它的回合。' };
    if (!unit.ready) return { ok: false, reason: '该单位尚未就绪。' };
    if (unit.pinned) return { ok: false, reason: '该单位被压制。' };
    if (this.state.players[unit.owner].kredits < this._getUnitDef(unit).op) {
      return { ok: false, reason: '行动费用不足。' };
    }
    return { ok: true };
  };

  Game.prototype._canAttackState = function (unit) {
    var base = this._baseCanAct(unit);
    if (!base.ok) return base;
    var maxAttacks = this._hasKeyword(unit, 'fury') ? 2 : 1;
    if (unit.attacks >= maxAttacks) return { ok: false, reason: '本回合攻击次数已用完。' };
    var def = this._getUnitDef(unit);
    if (def.type !== 'tank' && unit.moved) return { ok: false, reason: '本回合已经移动过。' };
    return { ok: true };
  };

  Game.prototype._canMoveState = function (unit) {
    var base = this._baseCanAct(unit);
    if (!base.ok) return base;
    if (unit.moved) return { ok: false, reason: '本回合已经移动过。' };
    var def = this._getUnitDef(unit);
    if (def.type !== 'tank' && unit.attacks > 0) return { ok: false, reason: '本回合已经攻击过。' };
    var targets = this._moveTargetsRaw(unit);
    if (!targets.length) return { ok: false, reason: '没有可移动的位置。' };
    return { ok: true };
  };

  Game.prototype._moveTargetsRaw = function (unit) {
    var out = [];
    if (!unit || !unit.alive) return out;
    if (unit.zone === 'support') {
      if (this.state.frontlineOwner !== null && this.state.frontlineOwner !== unit.owner) return out;
      var enemyFront = false;
      for (var i = 0; i < this.state.front.length; i++) {
        var u = this.state.front[i];
        if (u && u.alive && u.owner !== unit.owner) enemyFront = true;
      }
      if (enemyFront) return out;
      for (var j = 0; j < this.state.front.length; j++) {
        if (!this.state.front[j]) out.push({ zone: 'front', slot: j });
      }
    } else if (unit.zone === 'front') {
      var support = this.state.players[unit.owner].support;
      for (var k = 0; k < support.length; k++) {
        if (!support[k]) out.push({ zone: 'support', slot: k });
      }
    }
    return out;
  };

  Game.prototype.getMoveTargets = function (unitUid) {
    var unit = this._findUnit(unitUid);
    if (!unit) return [];
    var state = this._canMoveState(unit);
    if (!state.ok) return [];
    return this._moveTargetsRaw(unit);
  };

  Game.prototype.moveUnit = function (unitUid, target) {
    var unit = this._findUnit(unitUid);
    if (!unit) return { ok: false, reason: '单位不存在。' };
    var can = this._canMoveState(unit);
    if (!can.ok) return can;
    if (!target || typeof target.slot !== 'number') {
      return { ok: false, reason: '没有指定移动位置。' };
    }
    var legal = this._moveTargetsRaw(unit);
    var found = legal.some(function (t) { return t.zone === target.zone && t.slot === target.slot; });
    if (!found) return { ok: false, reason: '该位置无法移动。' };

    var p = this.state.players[unit.owner];
    var def = this._getUnitDef(unit);
    this._spendKredits(p, def.op);
    var from = { zone: unit.zone, slot: unit.slot };
    if (from.zone === 'front') this.state.front[from.slot] = null;
    else p.support[from.slot] = null;

    unit.zone = target.zone;
    unit.slot = target.slot;
    if (target.zone === 'front') this.state.front[target.slot] = unit;
    else p.support[target.slot] = unit;

    var oldFrontlineOwner = this.state.frontlineOwner;
    unit.moved = true;
    this._removeKeyword(unit, 'smoke');
    this._updateFrontlineOwner();

    var events = [{
      type: 'move',
      player: unit.owner,
      unitUid: unit.uid,
      from: from,
      to: { zone: target.zone, slot: target.slot }
    }];
    this._log('move', this._side(unit.owner) + '的「' + def.name + '」移动至' +
      (target.zone === 'front' ? '前线' : '支援阵线') + '（位置 ' + (target.slot + 1) + '）。', unit.owner);
    if (oldFrontlineOwner === null && this.state.frontlineOwner === unit.owner) {
      this._log('control', this._side(unit.owner) + '控制了前线。', unit.owner);
    } else if (oldFrontlineOwner === unit.owner && this.state.frontlineOwner === null) {
      this._log('control', '前线现已无人控制。', null);
    }
    this._cleanupDeaths(events);
    this._checkGameOver(events);
    return { ok: true, events: events };
  };

  Game.prototype._unitProtectedByGuard = function (target) {
    if (!target || this._hasKeyword(target, 'guard')) return false;
    var p = this.state.players[target.owner];
    var line = target.zone === 'front' ? this.state.front : p.support;
    var neighbours = [target.slot - 1, target.slot + 1];
    for (var i = 0; i < neighbours.length; i++) {
      var n = neighbours[i];
      if (n < 0 || n >= line.length) continue;
      var u = line[n];
      if (u && u.alive && this._hasKeyword(u, 'guard')) return true;
    }
    return false;
  };

  Game.prototype._hqProtectedByGuard = function (playerIndex) {
    var p = this.state.players[playerIndex];
    var guardian = p.support[0];
    return !!(guardian && guardian.alive && this._hasKeyword(guardian, 'guard'));
  };

  Game.prototype._lineHasFighter = function (playerIndex, zone, excludeUid) {
    var units;
    if (zone === 'front') {
      units = this.state.front.filter(function (u) { return u && u.alive && u.owner === playerIndex; });
    } else {
      units = this.state.players[playerIndex].support.filter(function (u) { return u && u.alive; });
    }
    return units.some(function (u) {
      return u.uid !== excludeUid && this._getUnitDef(u).type === 'fighter';
    }, this);
  };

  Game.prototype._fighterInterceptsBomber = function (attacker, targetUnit, targetHqOwner) {
    if (this._getUnitDef(attacker).type !== 'bomber') return false;
    if (targetUnit && this._getUnitDef(targetUnit).type === 'fighter') return false;
    var owner, zone;
    if (targetUnit) {
      owner = targetUnit.owner;
      zone = targetUnit.zone;
      return this._lineHasFighter(owner, zone, targetUnit.uid);
    }
    owner = targetHqOwner;
    zone = 'support';
    return this._lineHasFighter(owner, zone, null);
  };

  Game.prototype._targetZoneAllowed = function (attacker, targetUnit) {
    var type = this._getUnitDef(attacker).type;
    if (type === 'artillery' || type === 'fighter' || type === 'bomber') return true;
    // 地面单位只能攻击相邻战线。
    if (attacker.zone === 'support') return targetUnit.zone === 'front';
    if (attacker.zone === 'front') return targetUnit.zone === 'support';
    return false;
  };

  Game.prototype._canUnitTargetHQ = function (attacker) {
    var type = this._getUnitDef(attacker).type;
    if (type === 'artillery' || type === 'fighter' || type === 'bomber') return true;
    return attacker.zone === 'front';
  };

  Game.prototype._attackDamageRaw = function (attacker, targetUnit) {
    var dmg = this.getAttack(attacker);
    if (!targetUnit) return dmg;
    var tdef = this._getUnitDef(targetUnit);
    if (this._hasKeyword(attacker, 'flak') &&
      (tdef.type === 'fighter' || tdef.type === 'bomber' || tdef.type === 'tank')) {
      dmg *= 2;
    }
    if (this._hasKeyword(attacker, 'frontline_hunter') && targetUnit.zone === 'front') {
      dmg *= 2;
    }
    return dmg;
  };

  Game.prototype._canRetaliate = function (attacker, defender) {
    if (!defender) return false;
    var atkType = this._getUnitDef(attacker).type;
    var defType = this._getUnitDef(defender).type;
    if (defType === 'bomber') return false;
    if (atkType === 'artillery') return false;
    if (atkType === 'bomber' && defType !== 'fighter') return false;
    return true;
  };

  Game.prototype._applyArmor = function (unit, raw, combat) {
    if (!unit) return { applied: raw, absorbed: 0 };
    var absorbed = 0;
    if (combat) {
      var armor = this.getArmor(unit);
      absorbed = Math.min(armor, Math.max(0, raw));
    }
    return { applied: Math.max(0, raw - absorbed), absorbed: absorbed };
  };

  Game.prototype._combatPreview = function (attacker, targetUnit) {
    var raw = this._attackDamageRaw(attacker, targetUnit);
    var hit = targetUnit ? this._applyArmor(targetUnit, raw, true) : { applied: raw, absorbed: 0 };
    var lethal = targetUnit ? (this.getDefense(targetUnit) - hit.applied <= 0) : false;
    var retaliation = 0;
    var retaliationApplied = 0;
    var killsAttacker = false;
    var ambush = false;
    if (targetUnit) {
      var canRet = this._canRetaliate(attacker, targetUnit);
      if (canRet) {
        retaliation = this.getAttack(targetUnit);
        var back = this._applyArmor(attacker, retaliation, true);
        retaliationApplied = back.applied;
        killsAttacker = this.getDefense(attacker) - retaliationApplied <= 0;
        ambush = this._hasKeyword(targetUnit, 'ambush') && !targetUnit.ambushUsed;
      }
    }
    return {
      attackDamage: hit.applied,
      armorAbsorbed: hit.absorbed,
      retaliation: retaliationApplied,
      killsTarget: lethal,
      killsAttacker: killsAttacker,
      ambush: ambush,
      canRetaliate: canRet
    };
  };

  Game.prototype.getAttackTargets = function (unitUid) {
    var attacker = this._findUnit(unitUid);
    if (!attacker) return [];
    var state = this._canAttackState(attacker);
    if (!state.ok) return [];
    var type = this._getUnitDef(attacker).type;
    var enemyIndex = 1 - attacker.owner;
    var enemy = this.state.players[enemyIndex];
    var targets = [];
    var units = this.allUnits(enemyIndex);

    for (var i = 0; i < units.length; i++) {
      var target = units[i];
      if (!target.alive) continue;
      if (this._hasKeyword(target, 'smoke')) continue;
      if (!this._targetZoneAllowed(attacker, target)) continue;
      if (this._fighterInterceptsBomber(attacker, target, null)) continue;
      if (type !== 'artillery' && type !== 'bomber') {
        if (this._unitProtectedByGuard(target)) continue;
      }
      var preview = this._combatPreview(attacker, target);
      targets.push({
        kind: 'unit',
        uid: target.uid,
        owner: target.owner,
        unit: target,
        preview: preview
      });
    }

    if (this._canUnitTargetHQ(attacker)) {
      var hqAllowed = true;
      if (type !== 'artillery' && type !== 'bomber') {
        if (this._hqProtectedByGuard(enemyIndex)) hqAllowed = false;
      }
      if (this._fighterInterceptsBomber(attacker, null, enemyIndex)) hqAllowed = false;
      if (hqAllowed) {
        var hqPreview = this._combatPreview(attacker, null);
        targets.push({
          kind: 'hq',
          owner: enemyIndex,
          preview: hqPreview,
          guarded: this._hqProtectedByGuard(enemyIndex)
        });
      }
    }
    return targets;
  };

  Game.prototype._damageUnit = function (unit, amount, info, events) {
    if (!unit || !unit.alive) return { applied: 0, absorbed: 0, lethal: false };
    info = info || {};
    var hit = this._applyArmor(unit, amount, !!info.combat);
    var before = this.getDefense(unit);
    unit.damage += hit.applied;
    if (hit.applied > 0) {
      unit.hasBeenDamaged = true;
      if (this._hasKeyword(unit, 'mobilize')) {
        this._removeKeyword(unit, 'mobilize');
      }
    }
    var after = this.getDefense(unit);
    if (hit.applied > 0 && info.sourcePlayer != null && info.sourcePlayer !== unit.owner) {
      this.state.players[info.sourcePlayer].stats.damageDealt += hit.applied;
    }
    events.push({
      type: 'damageUnit',
      targetUid: unit.uid,
      player: unit.owner,
      amount: hit.applied,
      absorbed: hit.absorbed,
      before: before,
      after: after,
      lethal: after <= 0,
      reason: info.reason || 'damage'
    });
    return { applied: hit.applied, absorbed: hit.absorbed, lethal: after <= 0 };
  };

  Game.prototype._damageHQ = function (playerIndex, amount, info, events) {
    var p = this.state.players[playerIndex];
    info = info || {};
    var before = p.hqHp;
    var applied = Math.max(0, Math.min(before, amount));
    p.hqHp = Math.max(0, p.hqHp - amount);
    if (info.sourcePlayer != null && info.sourcePlayer !== playerIndex && applied > 0) {
      this.state.players[info.sourcePlayer].stats.damageDealt += applied;
    }
    events.push({
      type: 'damageHQ',
      player: playerIndex,
      amount: applied,
      before: before,
      after: p.hqHp,
      reason: info.reason || 'damage'
    });
    return { applied: applied, before: before, after: p.hqHp };
  };

  Game.prototype._healHQ = function (playerIndex, amount, events) {
    var p = this.state.players[playerIndex];
    var before = p.hqHp;
    p.hqHp = Math.min(p.hqHealCap, p.hqHp + Math.max(0, amount));
    var healed = p.hqHp - before;
    if (events) {
      events.push({ type: 'healHQ', player: playerIndex, amount: healed, before: before, after: p.hqHp });
    }
    return healed;
  };

  Game.prototype.attack = function (attackerUid, target) {
    var attacker = this._findUnit(attackerUid);
    if (!attacker) return { ok: false, reason: '攻击单位不存在。' };
    var can = this._canAttackState(attacker);
    if (!can.ok) return can;
    if (!target) return { ok: false, reason: '没有攻击目标。' };

    var legal = this.getAttackTargets(attackerUid);
    var chosen = null;
    for (var i = 0; i < legal.length; i++) {
      if (legal[i].kind === target.kind &&
        (legal[i].kind === 'hq' || legal[i].uid === target.uid)) {
        chosen = legal[i];
        break;
      }
    }
    if (!chosen) return { ok: false, reason: '该目标无法被此单位攻击。', code: 'badTarget' };

    var p = this.state.players[attacker.owner];
    var def = this._getUnitDef(attacker);
    this._spendKredits(p, def.op);
    attacker.attacks += 1;
    this._removeKeyword(attacker, 'smoke');

    var events = [];
    var targetUnit = chosen.kind === 'unit' ? chosen.unit : null;
    var targetName = targetUnit ? this._unitLabel(targetUnit) : this._side(chosen.owner, true) + '总部';
    var attackRaw = this._attackDamageRaw(attacker, targetUnit);
    var canRet = targetUnit ? this._canRetaliate(attacker, targetUnit) : false;
    var retaliationRaw = canRet ? this.getAttack(targetUnit) : 0;
    var ambush = targetUnit && canRet && this._hasKeyword(targetUnit, 'ambush') && !targetUnit.ambushUsed;

    var summary = {
      type: 'attack',
      player: attacker.owner,
      attackerUid: attacker.uid,
      targetKind: chosen.kind,
      targetUid: targetUnit ? targetUnit.uid : null,
      targetPlayer: chosen.owner,
      attackDamage: 0,
      retaliation: 0,
      ambush: !!ambush
    };

    if (chosen.kind === 'hq') {
      var hqHit = this._damageHQ(chosen.owner, attackRaw, {
        reason: 'combat',
        sourcePlayer: attacker.owner
      }, events);
      summary.attackDamage = hqHit.applied;
      this._log('combat', this._side(attacker.owner) + '的「' + def.name + '」攻击 ' +
        this._side(chosen.owner, true) + '总部，造成 ' + hqHit.applied + ' 点伤害。', attacker.owner);
    } else if (ambush) {
      targetUnit.ambushUsed = true;
      this._log('combat', this._side(attacker.owner) + '的「' + def.name + '」攻击 ' + targetName + '。'
        + '敌方伏击触发，先受到 ' + retaliationRaw + ' 点反击。', attacker.owner);
      var backHit = this._damageUnit(attacker, retaliationRaw, {
        combat: true,
        reason: 'ambush',
        sourcePlayer: targetUnit.owner
      }, events);
      summary.retaliation = backHit.applied;
      if (this.getDefense(attacker) <= 0) {
        this._cleanupDeaths(events);
        this._log('combat', '伏击摧毁了攻击者，攻击未造成伤害。', targetUnit.owner);
      } else {
        var ambushHit = this._damageUnit(targetUnit, attackRaw, {
          combat: true,
          reason: 'combat',
          sourcePlayer: attacker.owner
        }, events);
        summary.attackDamage = ambushHit.applied;
        this._cleanupDeaths(events);
      }
    } else {
      var defenderHit = this._damageUnit(targetUnit, attackRaw, {
        combat: true,
        reason: 'combat',
        sourcePlayer: attacker.owner
      }, events);
      var attackerHit = null;
      if (canRet && retaliationRaw > 0) {
        attackerHit = this._damageUnit(attacker, retaliationRaw, {
          combat: true,
          reason: 'retaliation',
          sourcePlayer: targetUnit.owner
        }, events);
      }
      summary.attackDamage = defenderHit.applied;
      summary.retaliation = attackerHit ? attackerHit.applied : 0;

      var combatLine = this._side(attacker.owner) + '的「' + def.name + '」攻击 ' + targetName +
        '：造成 ' + defenderHit.applied + ' 点伤害';
      if (attackerHit) {
        combatLine += '，受到 ' + attackerHit.applied + ' 点反击。';
      } else if (canRet) {
        combatLine += '，未受到反击。';
      } else {
        combatLine += '，未受反击。';
      }
      this._log('combat', combatLine, attacker.owner);
      this._cleanupDeaths(events);
    }

    summary.attackerDead = !attacker.alive;
    summary.defenderDead = !!targetUnit && !targetUnit.alive;
    events.unshift(summary);
    this._checkGameOver(events);
    return { ok: true, events: events };
  };

  /* ────────────────────────────── 伤害 / 死亡 / 效果 ────────────────────────────── */

  Game.prototype._destroyUnit = function (unit, reason, events) {
    if (!unit || !unit.alive) return;
    var def = this._getUnitDef(unit);
    var owner = unit.owner;
    var wasFront = unit.zone === 'front';
    var oldFrontlineOwner = this.state.frontlineOwner;
    this._removeUnitFromBoard(unit);
    if (wasFront && oldFrontlineOwner !== null && this.state.frontlineOwner === null) {
      this._log('control', '前线现已无人控制。', null);
    }
    this.state.players[owner].discard.push({ uid: unit.uid, defId: unit.cardId });
    this.state.players[owner].stats.unitsLost += 1;
    this._log('death', this._side(owner, true) + '「' + def.name + '」被摧毁。', owner);
    events.push({
      type: 'death',
      player: owner,
      unitUid: unit.uid,
      defId: unit.cardId,
      name: def.name,
      reason: reason || 'destroyed'
    });

    var deathEffects = (def.onDestroy || []).slice();
    if (this._hasKeyword(unit, 'death_blow')) {
      deathEffects.push({ kind: 'damageEnemyHQ', amount: 2 });
      this._log('death', this._side(owner, true) + '「' + def.name + '」的玉碎效果触发。', owner);
    }
    if (deathEffects.length) {
      this._resolveEffects(deathEffects, owner, {
        unit: unit,
        sourceLabel: def.name
      }, null, events);
    }
  };

  Game.prototype._cleanupDeaths = function (events) {
    events = events || [];
    var guard = 0;
    while (guard < 40) {
      guard += 1;
      var dead = [];
      var all = this.allUnits(0).concat(this.allUnits(1));
      for (var i = 0; i < all.length; i++) {
        if (all[i].alive && this.getDefense(all[i]) <= 0) dead.push(all[i]);
      }
      if (dead.length === 0) break;
      for (var j = 0; j < dead.length; j++) {
        if (dead[j].alive) this._destroyUnit(dead[j], 'combat', events);
      }
    }
    return events;
  };

  Game.prototype._checkGameOver = function (events) {
    if (this.state.phase === 'gameover') return true;
    var p0 = this.state.players[0];
    var p1 = this.state.players[1];
    if (p0.hqHp > 0 && p1.hqHp > 0) return false;
    var winner = null;
    if (p0.hqHp <= 0 && p1.hqHp > 0) winner = 1;
    if (p1.hqHp <= 0 && p0.hqHp > 0) winner = 0;
    this.state.phase = 'gameover';
    this.state.winner = winner;
    this.state.endReason = this.state.endReason || 'hq';
    if (winner === 0) this._log('system', '敌方总部被摧毁，你获胜！', 0);
    else if (winner === 1) this._log('system', '你的总部被摧毁，敌方获胜。', 1);
    else this._log('system', '双方总部同时被摧毁，战斗以平局结束。', null);
    if (events) {
      events.push({ type: 'gameOver', winner: winner, reason: this.state.endReason });
    }
    return true;
  };

  Game.prototype._filterUnits = function (sourcePlayer, side, filter, sourceUnit) {
    var owner = side === 'friendly' ? sourcePlayer : 1 - sourcePlayer;
    var units = this.allUnits(owner);
    return units.filter(function (u) {
      if (filter === 'ground') return !!GROUND_TYPES[this._getUnitDef(u).type];
      if (filter === 'air') return !!AIR_TYPES[this._getUnitDef(u).type];
      if (filter === 'infantry') return this._getUnitDef(u).type === 'infantry';
      if (filter === 'guard') return this._hasKeyword(u, 'guard');
      if (filter === 'all') return true;
      return true;
    }, this);
  };

  Game.prototype._buffUnit = function (unit, attack, defense, events) {
    if (!unit || !unit.alive) return;
    unit.attackBonus += attack || 0;
    unit.defenseBonus += defense || 0;
    events.push({
      type: 'buffUnit',
      player: unit.owner,
      targetUid: unit.uid,
      attack: attack || 0,
      defense: defense || 0
    });
  };

  Game.prototype._grantKeyword = function (unit, keyword, temp) {
    if (!unit || !unit.alive) return false;
    if (this._hasKeyword(unit, keyword)) return false;
    if (temp) unit.tempKeywords.push(keyword);
    else unit.keywords.push(keyword);
    if (keyword === 'blitz') {
      unit.ready = true;
    }
    return true;
  };

  Game.prototype._summonTokens = function (playerIndex, tokenId, count, events) {
    var tokenDef = DATA.getCard(tokenId);
    if (!tokenDef) return 0;
    var slots = this.getDeploySlots(playerIndex);
    var n = count == null ? slots.length : Math.min(count, slots.length);
    var summoned = 0;
    for (var i = 0; i < n; i++) {
      var slot = slots[i];
      var unit = this._makeUnit(tokenId, playerIndex, 'support', slot);
      unit.ready = this._hasKeyword(unit, 'blitz');
      this.state.players[playerIndex].support[slot] = unit;
      summoned += 1;
      events.push({
        type: 'deploy',
        player: playerIndex,
        unitUid: unit.uid,
        defId: tokenId,
        slot: slot,
        ready: unit.ready,
        summoned: true
      });
      if (tokenDef.onDeploy && tokenDef.onDeploy.length) {
        this._resolveEffects(tokenDef.onDeploy, playerIndex, {
          unit: unit,
          sourceLabel: tokenDef.name
        }, null, events);
      }
    }
    return summoned;
  };

  Game.prototype._resolveEffects = function (effects, sourcePlayer, context, chosen, events) {
    if (!effects || !effects.length) return events;
    events = events || [];
    var sourceLabel = context && context.sourceLabel ? context.sourceLabel : '效果';
    var sourceUnit = context && context.unit ? context.unit : null;

    for (var e = 0; e < effects.length; e++) {
      var effect = effects[e];
      if (this.state.phase === 'gameover') break;
      switch (effect.kind) {
        case 'damage': {
          var targets = [];
          if (effect.target === 'chosen') {
            if (chosen) targets = [chosen];
          } else if (effect.target === 'allEnemyUnits') {
            targets = this.allUnits(1 - sourcePlayer);
          } else if (effect.target === 'randomEnemyUnit') {
            var pool = this.allUnits(1 - sourcePlayer);
            if (pool.length) targets = [pool[Math.floor(this._random() * pool.length)]];
          } else if (effect.target === 'self') {
            if (sourceUnit) targets = [sourceUnit];
          }
          if (!targets.length) {
            if (effect.target === 'randomEnemyUnit') {
              this._log('effect', sourceLabel + '没有找到可伤害的目标。', sourcePlayer);
            }
            break;
          }
          for (var i = 0; i < targets.length; i++) {
            var t = targets[i];
            this._damageUnit(t, effect.amount, {
              sourcePlayer: sourcePlayer,
              reason: 'effect'
            }, events);
            this._log('effect', sourceLabel + ' 对 ' + this._unitLabel(t) + ' 造成 ' +
              effect.amount + ' 点伤害。', sourcePlayer);
          }
          this._cleanupDeaths(events);
          break;
        }
        case 'damageAllEnemies': {
          var enemies = this.allUnits(1 - sourcePlayer);
          if (!enemies.length) {
            this._log('effect', sourceLabel + ' 没有命中任何目标。', sourcePlayer);
            break;
          }
          for (var j = 0; j < enemies.length; j++) {
            this._damageUnit(enemies[j], effect.amount, {
              sourcePlayer: sourcePlayer,
              reason: 'effect'
            }, events);
          }
          this._log('effect', sourceLabel + ' 对所有敌方单位造成 ' + effect.amount + ' 点伤害。', sourcePlayer);
          this._cleanupDeaths(events);
          break;
        }
        case 'damageEnemyHQ': {
          var enemyIndex = 1 - sourcePlayer;
          this._damageHQ(enemyIndex, effect.amount, {
            reason: 'effect',
            sourcePlayer: sourcePlayer
          }, events);
          this._log('effect', sourceLabel + ' 对' + this._side(enemyIndex, true) + '总部造成 ' +
            effect.amount + ' 点伤害。', sourcePlayer);
          break;
        }
        case 'damageHQ': {
          var who = effect.who === 'enemy' ? 1 - sourcePlayer : sourcePlayer;
          this._damageHQ(who, effect.amount, {
            reason: 'effect',
            sourcePlayer: null
          }, events);
          this._log('effect', sourceLabel + ' 使' + this._side(who, true) + '总部受到 ' +
            effect.amount + ' 点伤害。', sourcePlayer);
          break;
        }
        case 'healHQ': {
          var healed = this._healHQ(sourcePlayer, effect.amount, events);
          this._log('effect', sourceLabel + ' 使' + this._side(sourcePlayer, true) + '总部恢复 ' +
            healed + ' 点防御力。', sourcePlayer);
          break;
        }
        case 'draw': {
          var p = this.state.players[sourcePlayer];
          for (var d = 0; d < (effect.amount || 1); d++) {
            this._draw(p, { reason: 'effect' }, events);
          }
          break;
        }
        case 'gainKredit': {
          var kp = this.state.players[sourcePlayer];
          kp.bonusKredits += effect.amount;
          this._recomputeKredits(kp);
          kp.kredits = Math.min(kp.maxKredits, kp.kredits + effect.amount);
          events.push({
            type: 'kreditsGained',
            player: sourcePlayer,
            amount: effect.amount,
            maxKredits: kp.maxKredits
          });
          this._log('effect', sourceLabel + ' 使' + this._side(sourcePlayer, true) +
            '指挥点上限提高至 ' + kp.maxKredits + '。', sourcePlayer);
          break;
        }
        case 'buff': {
          var buffTarget = effect.target === 'chosen' ? chosen : (effect.target === 'self' ? sourceUnit : null);
          if (buffTarget) {
            this._buffUnit(buffTarget, effect.attack || 0, effect.defense || 0, events);
            if (effect.keyword) this._grantKeyword(buffTarget, effect.keyword, !!effect.temp);
            this._log('effect', sourceLabel + ' 使 ' + this._unitLabel(buffTarget) +
              ' 获得 +' + (effect.attack || 0) + '/+' + (effect.defense || 0) + '。', sourcePlayer);
          }
          break;
        }
        case 'buffAllUnits': {
          var side = effect.side === 'enemy' ? 'enemy' : 'friendly';
          var units = this._filterUnits(sourcePlayer, side, effect.filter, sourceUnit);
          if (effect.excludeSelf && sourceUnit) {
            units = units.filter(function (u) { return u.uid !== sourceUnit.uid; });
          }
          if (!units.length) {
            this._log('effect', sourceLabel + ' 没有可增益的友方单位。', sourcePlayer);
            break;
          }
          for (var b = 0; b < units.length; b++) {
            this._buffUnit(units[b], effect.attack || 0, effect.defense || 0, events);
            if (effect.keyword) this._grantKeyword(units[b], effect.keyword, !!effect.temp);
          }
          this._log('effect', sourceLabel + ' 使 ' + units.length + ' 个友方单位获得 +' +
            (effect.attack || 0) + '/+' + (effect.defense || 0) + '。', sourcePlayer);
          break;
        }
        case 'grantKeywordAll': {
          var keyword = effect.keyword;
          var sideFilter = effect.side === 'enemy' ? 'enemy' : 'friendly';
          var unitList = this._filterUnits(sourcePlayer, sideFilter, effect.filter, sourceUnit);
          var count = 0;
          for (var g = 0; g < unitList.length; g++) {
            if (this._grantKeyword(unitList[g], keyword, !!effect.temp)) count += 1;
          }
          if (keyword === 'death_blow') {
            this._log('effect', sourceLabel + '：' + count + ' 个友方单位获得「玉碎」。', sourcePlayer);
          } else if (keyword === 'blitz') {
            this._log('effect', sourceLabel + '：' + count + ' 个友方地面单位获得闪击。', sourcePlayer);
          } else {
            this._log('effect', sourceLabel + '：' + count + ' 个友方单位获得关键词。', sourcePlayer);
          }
          break;
        }
        case 'repairAllFriendly': {
          var friendly = this.allUnits(sourcePlayer);
          for (var r = 0; r < friendly.length; r++) {
            friendly[r].damage = 0;
            events.push({ type: 'repairUnit', player: sourcePlayer, targetUid: friendly[r].uid });
          }
          this._log('effect', sourceLabel + ' 完全修复了 ' + friendly.length + ' 个友方单位。', sourcePlayer);
          break;
        }
        case 'heal': {
          var healTarget = effect.target === 'chosen' ? chosen : null;
          if (healTarget) {
            var beforeHeal = healTarget.damage;
            healTarget.damage = Math.max(0, healTarget.damage - (effect.amount || 0));
            events.push({
              type: 'healUnit', player: healTarget.owner, targetUid: healTarget.uid,
              amount: beforeHeal - healTarget.damage
            });
            this._log('effect', sourceLabel + ' 为 ' + this._unitLabel(healTarget) + ' 恢复了 ' +
              (beforeHeal - healTarget.damage) + ' 点防御。', sourcePlayer);
          }
          break;
        }
        case 'fillSupport': {
          var emptyCount = this.getDeploySlots(sourcePlayer).length;
          var summoned = this._summonTokens(sourcePlayer, effect.tokenId, emptyCount, events);
          this._log('effect', sourceLabel + ' 征召了 ' + summoned + ' 个轻步兵。', sourcePlayer);
          break;
        }
        case 'summon': {
          var num = this._summonTokens(sourcePlayer, effect.tokenId, effect.count || 1, events);
          this._log('effect', sourceLabel + ' 召唤了 ' + num + ' 个单位。', sourcePlayer);
          break;
        }
        case 'buffIfFrontline': {
          if (sourceUnit && this.state.frontlineOwner === sourcePlayer) {
            this._buffUnit(sourceUnit, effect.attack || 0, effect.defense || 0, events);
            this._log('effect', sourceLabel + '：你控制前线，' + this._unitLabel(sourceUnit) +
              ' 获得 +' + (effect.attack || 0) + '/+' + (effect.defense || 0) + '。', sourcePlayer);
          } else {
            this._log('effect', sourceLabel + '：未控制前线，没有获得增益。', sourcePlayer);
          }
          break;
        }
        case 'halveHQs': {
          var p0 = this.state.players[0];
          var p1 = this.state.players[1];
          var d0 = Math.floor(p0.hqHp / 2);
          var d1 = Math.floor(p1.hqHp / 2);
          this._damageHQ(0, d0, { reason: 'effect', sourcePlayer: null }, events);
          this._damageHQ(1, d1, { reason: 'effect', sourcePlayer: null }, events);
          this._log('effect', sourceLabel + '：双方总部各失去当前防御力的一半。', sourcePlayer);
          break;
        }
        case 'sacrificeForHQ': {
          if (!chosen) break;
          var atk = this.getAttack(chosen);
          var chosenName = this._getUnitDef(chosen).name;
          this._destroyUnit(chosen, 'sacrifice', events);
          this._cleanupDeaths(events);
          this._damageHQ(1 - sourcePlayer, atk, {
            reason: 'effect',
            sourcePlayer: sourcePlayer
          }, events);
          this._log('effect', sourceLabel + '：牺牲「' + chosenName + '」，对' +
            this._side(1 - sourcePlayer, true) + '总部造成 ' + atk + ' 点伤害。', sourcePlayer);
          break;
        }
        default: {
          this._log('system', '未知效果：' + effect.kind, null);
          break;
        }
      }
      this._cleanupDeaths(events);
    }
    return events;
  };

  /* ────────────────────────────── 查询辅助（UI / AI） ────────────────────────────── */

  Game.prototype.getUnitActionInfo = function (unitUid) {
    var unit = this._findUnit(unitUid);
    if (!unit) return null;
    var attackCheck = this._canAttackState(unit);
    var moveCheck = this._canMoveState(unit);
    var targets = attackCheck.ok ? this.getAttackTargets(unitUid) : [];
    var moves = moveCheck.ok ? this._moveTargetsRaw(unit) : [];
    return {
      unit: unit,
      canAttack: targets.length > 0,
      canMove: moves.length > 0,
      attackTargets: targets,
      moveTargets: moves,
      attackReason: attackCheck.ok ? (targets.length ? '' : '没有可攻击的目标。') : attackCheck.reason,
      moveReason: moveCheck.ok ? (moves.length ? '' : '没有可移动的位置。') : moveCheck.reason,
      maxAttacks: this._hasKeyword(unit, 'fury') ? 2 : 1,
      op: this._getUnitDef(unit).op
    };
  };

  Game.prototype.getTurnInfo = function () {
    return {
      phase: this.state.phase,
      active: this.state.active,
      turn: this.state.turn,
      round: Math.max(1, Math.ceil(this.state.turn / 2)),
      firstPlayer: this.state.firstPlayer,
      winner: this.state.winner,
      frontlineOwner: this.state.frontlineOwner
    };
  };

  Game.prototype.canHumanAct = function () {
    return this.state.phase === 'playing' && this.state.active === 0;
  };

  Game.prototype.getKreditInfo = function (playerIndex) {
    var p = this.state.players[playerIndex];
    return {
      current: p.kredits,
      max: p.maxKredits,
      base: p.baseKreditCap,
      bonus: p.bonusKredits
    };
  };

  Game.prototype.getHQGuardStatus = function (playerIndex) {
    return this._hqProtectedByGuard(playerIndex);
  };

  Game.prototype.isUnitGuarded = function (unit) {
    return this._unitProtectedByGuard(unit);
  };

  Game.prototype.getFrontlineStatus = function () {
    return {
      owner: this.state.frontlineOwner,
      count: this.getFrontUnits().length
    };
  };

  return {
    Game: Game,
    DATA: DATA,
    constants: {
      MAX_HAND: MAX_HAND,
      NATURAL_KREDIT_CAP: NATURAL_KREDIT_CAP,
      KREDIT_HARD_CAP: KREDIT_HARD_CAP,
      START_HQ: START_HQ,
      HQ_HEAL_CAP: HQ_HEAL_CAP,
      SUPPORT_SLOTS: SUPPORT_SLOTS,
      FRONT_SLOTS: FRONT_SLOTS
    },
    clone: clone
  };
});
