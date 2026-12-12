/* 烽火 · 中国战场 — 规则引擎
 * 最小闭环：部署 → 推进前线 → 攻击警戒区单位（附带 1 点总部伤害）或总部。
 * 无 DOM 依赖，可单独在 Node 中测试。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./data.js'));
  } else {
    root.ChinaEngine = factory(root.ChinaData);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (DATA) {
  'use strict';

  var SUPPORT_SLOTS = 4;
  var FRONT_SLOTS = 5;
  var HQ_BASE = 12;
  var KREDIT_CAP = 10;
  var KREDIT_OVER_CAP = 12;
  var HAND_MAX = 9;
  var DECK_DRAWABLE = 39;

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

  function Game(options) {
    options = options || {};
    this.options = options;
    this.seed = hashSeed(options.seed == null ? Date.now() : options.seed);
    this._random = mulberry32(this.seed);
    this._nextId = 0;
    this.state = {
      phase: 'ready',
      turn: 0,
      active: 0,
      firstPlayer: 0,
      lanes: [],
      players: [],
      winner: undefined,
      endReason: '',
      log: [],
      startedAt: Date.now()
    };

    var pf = DATA.FACTIONS[options.playerFaction] ? options.playerFaction : this._randomFaction();
    var playerAlly = this._validAlly(pf, options.playerAlly) || DATA.FACTIONS[pf].allies[0];
    var playerCmd = this._validCommander(pf, options.playerCommander) || DATA.FACTIONS[pf].commanders[0];
    var aiFaction = DATA.FACTIONS[options.aiFaction] ? options.aiFaction : this._randomOtherFaction(pf);
    var aiAlly = this._validAlly(aiFaction, options.aiAlly) || DATA.FACTIONS[aiFaction].allies[0];
    var aiCmd = this._validCommander(aiFaction, options.aiCommander) || DATA.FACTIONS[aiFaction].commanders[0];

    this.state.players.push(this._makePlayer(0, pf, playerAlly, playerCmd, false, '指挥官', options.playerDeckId));
    this.state.players.push(this._makePlayer(1, aiFaction, aiAlly, aiCmd, true, '敌军 AI', options.aiDeckId));
    this.state.firstPlayer = (options.firstPlayer === 0 || options.firstPlayer === 1)
      ? options.firstPlayer : (this._random() < 0.5 ? 0 : 1);
    this.state.active = this.state.firstPlayer;

    var terrainPool = this._shuffle(DATA.TERRAIN_POOL.slice());
    for (var i = 0; i < FRONT_SLOTS; i++) {
      this.state.lanes.push({
        terrain: terrainPool[i],
        units: [null, null]
      });
    }
    this._dealStartingHands();
    this._log('system', '中国战场推演开始：你使用' + DATA.FACTIONS[pf].name + '，敌军使用' + DATA.FACTIONS[aiFaction].name + '。');
    this._log('system', this.state.firstPlayer === 0 ? '你取得了先手。' : '敌军取得了先手。');
  }

  Game.prototype._randomFaction = function () {
    return DATA.FACTION_ORDER[Math.floor(this._random() * DATA.FACTION_ORDER.length)];
  };

  Game.prototype._randomOtherFaction = function (exclude) {
    var pool = DATA.FACTION_ORDER.filter(function (f) { return f !== exclude; });
    return pool[Math.floor(this._random() * pool.length)];
  };

  Game.prototype._validAlly = function (faction, ally) {
    if (!ally) return null;
    return DATA.FACTIONS[faction].allies.indexOf(ally) !== -1 ? ally : null;
  };

  Game.prototype._validCommander = function (faction, commander) {
    if (!commander) return null;
    var c = DATA.COMMANDERS[commander];
    return c && c.faction === faction ? commander : null;
  };

  Game.prototype._uid = function (prefix) {
    this._nextId += 1;
    return prefix + this._nextId;
  };

  Game.prototype._makePlayer = function (index, faction, ally, commanderId, isAI, name, deckId) {
    var commander = DATA.COMMANDERS[commanderId];
    var deckIds = DATA.buildDeck(faction, ally, deckId ? { deckId: deckId } : null);
    this._shuffle(deckIds);
    var p = {
      index: index,
      name: name,
      isAI: isAI,
      faction: faction,
      ally: ally,
      commanderId: commanderId,
      commander: commander,
      hqBase: HQ_BASE,
      hqHp: HQ_BASE + commander.hqBonus,
      hqMax: HQ_BASE + commander.hqBonus,
      kredits: 0,
      maxKredits: 0,
      deck: deckIds.map(function (id) { return { uid: this._uid('c'), defId: id }; }, this),
      hand: [],
      support: new Array(SUPPORT_SLOTS).fill(null),
      fatigue: 0,
      turnsStarted: 0,
      stats: {
        damageDealt: 0,
        unitsLost: 0,
        cardsPlayed: 0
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
      if (!p.deck.length) break;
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

  Game.prototype.getCardDef = function (cardId) {
    return DATA.getCard(cardId);
  };

  Game.prototype.getPlayer = function (index) {
    return this.state.players[index];
  };

  Game.prototype._log = function (kind, text, side) {
    this.state.log.push({
      turn: this.state.turn,
      kind: kind,
      text: text,
      side: side == null ? null : side
    });
    if (this.state.log.length > 160) this.state.log.shift();
  };

  Game.prototype._side = function (index, possessive) {
    if (index === 0) return possessive ? '你的' : '你';
    return possessive ? '敌军的' : '敌军';
  };

  Game.prototype._unitLabel = function (unit) {
    return this._side(unit.owner, true) + '「' + this.getCardDef(unit.cardId).name + '」';
  };

  Game.prototype._findUnit = function (uid) {
    var all = this.allUnits(0).concat(this.allUnits(1));
    for (var i = 0; i < all.length; i++) if (all[i].uid === uid) return all[i];
    return null;
  };

  Game.prototype.findUnit = function (uid) { return this._findUnit(uid); };

  Game.prototype.allUnits = function (playerIndex) {
    var p = this.state.players[playerIndex];
    if (!p) return [];
    var out = [];
    for (var s = 0; s < p.support.length; s++) {
      if (p.support[s] && p.support[s].alive) out.push(p.support[s]);
    }
    for (var i = 0; i < this.state.lanes.length; i++) {
      var u = this.state.lanes[i].units[playerIndex];
      if (u && u.alive) out.push(u);
    }
    return out;
  };

  Game.prototype._frontUnit = function (lane, owner) {
    var l = this.state.lanes[lane];
    return l ? l.units[owner] : null;
  };

  Game.prototype._guardUnit = function (owner) {
    return this.state.players[owner].support[0] || null;
  };

  Game.prototype.isHQTargetable = function (owner) {
    return !this._guardUnit(owner);
  };

  Game.prototype.getTerrain = function (lane) {
    return DATA.TERRAINS[this.state.lanes[lane].terrain];
  };

  Game.prototype._unitTerrain = function (unit) {
    if (unit.zone !== 'front') return null;
    return DATA.TERRAINS[this.state.lanes[unit.lane].terrain] || null;
  };

  Game.prototype._hasKeyword = function (unit, keyword) {
    return !!(unit && unit.keywords && unit.keywords.indexOf(keyword) !== -1);
  };

  Game.prototype.hasKeyword = function (unit, keyword) {
    return this._hasKeyword(unit, keyword);
  };

  Game.prototype._commanderPassive = function (unit) {
    var p = this.state.players[unit.owner];
    return p && p.commander ? p.commander.passive : null;
  };

  Game.prototype.getAttack = function (unit) {
    if (!unit || !unit.alive) return 0;
    var atk = unit.baseAttack;
    var terrain = this._unitTerrain(unit);
    var passive = this._commanderPassive(unit);
    if (terrain) {
      if (terrain.id === 'mountain' && this._hasKeyword(unit, 'guerrilla')) atk += 1;
      if (terrain.id === 'river') atk -= 1;
      if (terrain.id === 'city' && passive && passive.type === 'city_attack') atk += passive.value;
    }
    if (passive && passive.type === 'keyword_attack' && this._hasKeyword(unit, passive.keyword)) {
      atk += passive.value;
    }
    return Math.max(0, atk);
  };

  Game.prototype.getMaxDefense = function (unit) {
    if (!unit || !unit.alive) return 0;
    var def = unit.baseDefense;
    var terrain = this._unitTerrain(unit);
    var passive = this._commanderPassive(unit);
    var type = this.getCardDef(unit.cardId).type;
    if (terrain) {
      if (terrain.id === 'mountain' && type === 'infantry') def += 1;
      if (terrain.id === 'mountain' && this._hasKeyword(unit, 'mountain')) def += 1;
      if (terrain.id === 'city') def += 1;
    }
    if (passive) {
      if (passive.type === 'keyword_defense' && this._hasKeyword(unit, passive.keyword)) def += passive.value;
      if (passive.type === 'guard_defense' && unit.zone === 'support' && unit.slot === 0) def += passive.value;
    }
    return Math.max(0, def);
  };

  Game.prototype.getDefense = function (unit) {
    return Math.max(0, this.getMaxDefense(unit) - (unit ? unit.damage : 0));
  };

  Game.prototype.getHQDefense = function (playerIndex) {
    return this.state.players[playerIndex].hqHp;
  };

  Game.prototype.getCommander = function (playerIndex) {
    return this.state.players[playerIndex].commander;
  };

  Game.prototype.getTerrainLayout = function () {
    return this.state.lanes.map(function (lane) { return lane.terrain; });
  };

  Game.prototype.getAIMulliganChoice = function () {
    return [];
  };

  /* ───────────────────────── 起始 / 回合 ───────────────────────── */

  Game.prototype.beginBattle = function () {
    if (this.state.phase !== 'ready') return { ok: false, reason: '战斗已经开始。' };
    this.state.phase = 'playing';
    var events = [{ type: 'battleStart', firstPlayer: this.state.firstPlayer }];
    this._log('system', '战斗开始。' + (this.state.firstPlayer === 0 ? '你先手。' : '敌军先手。'));
    this._startTurn(this.state.firstPlayer, events);
    this._checkGameOver(events);
    return { ok: true, events: events };
  };

  Game.prototype._startTurn = function (index, outerEvents) {
    var events = outerEvents || [];
    var p = this.state.players[index];
    this.state.active = index;
    this.state.turn += 1;
    p.turnsStarted += 1;

    p.maxKredits = Math.min(KREDIT_CAP, p.maxKredits + 1);
    p.kredits = p.maxKredits;

    // 工业区控制：回合开始时获得额外当前指挥点。
    var industrial = 0;
    for (var l = 0; l < this.state.lanes.length; l++) {
      var lane = this.state.lanes[l];
      if (lane.terrain === 'industrial') {
        var a = lane.units[0], b = lane.units[1];
        if ((a && !b && index === 0) || (b && !a && index === 1)) industrial += 1;
      }
    }
    if (industrial > 0) {
      p.kredits = Math.min(KREDIT_OVER_CAP, p.kredits + industrial);
      this._log('effect', this._side(index) + '控制了 ' + industrial + ' 个工业区，获得 +' + industrial + ' 临时指挥点。', index);
    }

    this.allUnits(index).forEach(function (u) {
      u.ready = true;
      u.acted = false;
    });

    this._log('turn', '第 ' + this.state.turn + ' 回合 · ' + this._side(index) + '的回合。', index);
    events.push({ type: 'turnStart', player: index, turn: this.state.turn, kredits: p.kredits, maxKredits: p.maxKredits });

    if (!(p.turnsStarted === 1 && index === this.state.firstPlayer)) {
      this._draw(p, { reason: 'turn' }, events);
    } else {
      events.push({ type: 'noFirstDraw', player: index });
    }
    this._checkGameOver(events);
    return events;
  };

  Game.prototype._draw = function (p, opts, events) {
    events = events || [];
    if (!p.deck.length) {
      p.fatigue += 1;
      this._log('damage', this._side(p.index, true) + '牌库已空，总部受到 ' + p.fatigue + ' 点疲劳伤害。', p.index);
      this._damageHQ(p.index, p.fatigue, { reason: 'fatigue' }, events);
      events.push({ type: 'fatigue', player: p.index, amount: p.fatigue });
      return events;
    }
    var card = p.deck.pop();
    var def = this.getCardDef(card.defId);
    if (p.hand.length >= HAND_MAX) {
      p.discard = p.discard || [];
      p.discard.push(card);
      this._log('draw', this._side(p.index, true) + '手牌已满，抽到的「' + def.name + '」被弃置。', p.index);
      events.push({ type: 'draw', player: p.index, defId: card.defId, burned: true });
      return events;
    }
    p.hand.push(card);
    if (p.index === 0) this._log('draw', '你抽到了「' + def.name + '」。', 0);
    else this._log('draw', '敌军抽了 1 张牌。', 1);
    events.push({ type: 'draw', player: p.index, defId: card.defId, burned: false });
    return events;
  };

  Game.prototype.endTurn = function () {
    if (this.state.phase !== 'playing') return { ok: false, reason: '当前不能结束回合。' };
    var events = [];
    var p = this.state.players[this.state.active];
    this._log('system', this._side(p.index) + '结束了回合。', p.index);

    // 傀儡补给：没有非傀儡日本单位在场时，傀儡在己方回合结束时掉血。
    var own = this.allUnits(p.index);
    var hasJapaneseNonPuppet = own.some(function (u) {
      return this.getCardDef(u.cardId).faction === 'japan' && !this._hasKeyword(u, 'puppet');
    }, this);
    if (!hasJapaneseNonPuppet) {
      var puppets = own.filter(function (u) { return this._hasKeyword(u, 'puppet'); }, this);
      if (puppets.length) {
        this._log('effect', '没有日本正规军支援，傀儡部队补给崩溃。', p.index);
        puppets.forEach(function (u) {
          this._damageUnit(u, 1, { reason: 'puppet' }, events);
        }, this);
        this._cleanupDeaths(events);
      }
    }

    if (this._checkGameOver(events)) return { ok: true, events: events };
    var next = 1 - this.state.active;
    this._startTurn(next, events);
    return { ok: true, events: events };
  };

  Game.prototype.surrender = function (playerIndex) {
    if (this.state.phase !== 'playing') return { ok: false, reason: '战斗已经结束。' };
    this.state.phase = 'gameover';
    this.state.winner = 1 - playerIndex;
    this.state.endReason = 'surrender';
    this._log('system', this._side(playerIndex) + '投降，' + (this.state.winner === 0 ? '你获胜。' : '敌军获胜。'), this.state.winner);
    return { ok: true, events: [{ type: 'gameOver', winner: this.state.winner, reason: 'surrender' }] };
  };

  /* ───────────────────────── 出牌 / 部署 ───────────────────────── */

  Game.prototype._handCard = function (p, uid) {
    for (var i = 0; i < p.hand.length; i++) if (p.hand[i].uid === uid) return p.hand[i];
    return null;
  };

  Game.prototype.getDeployTargets = function (cardUid) {
    var p = this.state.players[this.state.active];
    var card = this._handCard(p, cardUid);
    if (!card) return [];
    var def = this.getCardDef(card.defId);
    if (def.kind !== 'unit') return [];
    var out = [];
    for (var s = 0; s < p.support.length; s++) {
      if (!p.support[s]) out.push({ zone: 'support', slot: s });
    }
    if (def.keywords && def.keywords.indexOf('charge') !== -1) {
      for (var l = 0; l < this.state.lanes.length; l++) {
        if (!this.state.lanes[l].units[p.index]) out.push({ zone: 'front', lane: l });
      }
    }
    return out;
  };

  Game.prototype.getPlayability = function (cardUid) {
    if (this.state.phase !== 'playing') return { ok: false, reason: '战斗尚未开始。', code: 'phase' };
    var p = this.state.players[this.state.active];
    var card = this._handCard(p, cardUid);
    if (!card) return { ok: false, reason: '手牌中没有这张牌。', code: 'notInHand' };
    var def = this.getCardDef(card.defId);
    if (p.kredits < def.cost) return { ok: false, reason: '指挥点不足（需要 ' + def.cost + '）。', code: 'kredits', def: def, card: card };
    if (def.kind === 'unit') {
      if (!this.getDeployTargets(cardUid).length) return { ok: false, reason: '没有可部署的位置。', code: 'noSlot', def: def, card: card };
    } else if (def.target) {
      if (!this.getOrderTargets(cardUid).length) return { ok: false, reason: '没有合法目标。', code: 'noTarget', def: def, card: card };
    }
    return { ok: true, def: def, card: card, cost: def.cost };
  };

  Game.prototype.getPlayableCards = function () {
    var p = this.state.players[this.state.active];
    return p.hand.filter(function (c) {
      return this.getPlayability(c.uid).ok;
    }, this).map(function (c) { return c.uid; });
  };

  Game.prototype.getOrderTargets = function (cardUid) {
    var p = this.state.players[this.state.active];
    var card = this._handCard(p, cardUid);
    if (!card) return [];
    var def = this.getCardDef(card.defId);
    if (!def.target) return [];
    if (def.target === 'enemyUnit') return this.allUnits(1 - p.index);
    if (def.target === 'friendlyUnit') return this.allUnits(p.index);
    if (def.target === 'anyUnit') return this.allUnits(0).concat(this.allUnits(1));
    return [];
  };

  Game.prototype.playCard = function (cardUid, options) {
    options = options || {};
    var check = this.getPlayability(cardUid);
    if (!check.ok) return check;
    var p = this.state.players[this.state.active];
    var def = check.def;
    var card = check.card;
    var events = [];
    var chosen = null;

    if (def.kind === 'order' && def.target) {
      var targets = this.getOrderTargets(cardUid);
      for (var i = 0; i < targets.length; i++) if (targets[i].uid === options.targetUid) chosen = targets[i];
      if (!chosen) return { ok: false, reason: '目标不合法。', code: 'badTarget' };
    }

    var zone = null, slot = null, lane = null;
    if (def.kind === 'unit') {
      if (options.zone === 'front' && def.keywords && def.keywords.indexOf('charge') !== -1) {
        if (options.lane == null || !this.state.lanes[options.lane] || this.state.lanes[options.lane].units[p.index]) {
          return { ok: false, reason: '该前线位置不可用。', code: 'badSlot' };
        }
        zone = 'front'; lane = options.lane;
      } else {
        var empty = this.getDeployTargets(cardUid).filter(function (t) { return t.zone === 'support'; });
        var target = options.slot != null ? empty.find(function (t) { return t.slot === options.slot; }) : empty[0];
        if (!target) return { ok: false, reason: '该支援位置不可用。', code: 'badSlot' };
        zone = 'support'; slot = target.slot;
      }
    }

    p.kredits = Math.max(0, p.kredits - def.cost);
    p.hand = p.hand.filter(function (c) { return c.uid !== cardUid; });
    p.stats.cardsPlayed += 1;

    if (def.kind === 'unit') {
      var unit = this._makeUnit(card.defId, p.index, zone, lane, slot);
      unit.ready = def.keywords && def.keywords.indexOf('charge') !== -1;
      if (zone === 'front') this.state.lanes[lane].units[p.index] = unit;
      else p.support[slot] = unit;
      if (zone === 'support' && slot === 0) {
        unit.ready = unit.ready;
        if (this._hasKeyword(unit, 'stealth')) {
          unit.keywords = unit.keywords.filter(function (k) { return k !== 'stealth'; });
          this._log('effect', '潜伏单位进入警戒区，暴露了位置。', p.index);
        }
      }
      events.push({ type: 'playCard', player: p.index, defId: card.defId, kind: 'unit' });
      events.push({ type: 'deploy', player: p.index, unitUid: unit.uid, defId: card.defId, zone: zone, lane: lane, slot: slot });
      this._log('play', this._side(p.index) + '部署了「' + def.name + '」至' + (zone === 'front' ? '前线' : (slot === 0 ? '总部警戒区' : '预备阵地')) + '。', p.index);
      if (def.onDeploy && def.onDeploy.length) {
        this._resolveEffects(def.onDeploy, p.index, { unit: unit, sourceLabel: def.name }, null, events);
      }
      this._cleanupDeaths(events);
    } else {
      p.discard = p.discard || [];
      p.discard.push(card);
      events.push({ type: 'playCard', player: p.index, defId: def.id, kind: 'order' });
      this._log('play', this._side(p.index) + '使用了指令「' + def.name + '」。', p.index);
      if (def.target && chosen) this._log('play', '目标：' + this._unitLabel(chosen) + '。', p.index);
      this._resolveEffects(def.effects || [], p.index, { unit: null, sourceLabel: def.name }, chosen, events);
      this._cleanupDeaths(events);
    }
    this._checkGameOver(events);
    return { ok: true, events: events, def: def };
  };

  Game.prototype._makeUnit = function (cardId, owner, zone, lane, slot) {
    var def = this.getCardDef(cardId);
    return {
      uid: this._uid('u'),
      cardId: cardId,
      owner: owner,
      zone: zone,
      lane: lane == null ? null : lane,
      slot: slot == null ? null : slot,
      baseAttack: def.attack,
      baseDefense: def.defense,
      damage: 0,
      keywords: (def.keywords || []).slice(),
      ready: false,
      acted: false,
      alive: true,
      enteredTurn: this.state.turn
    };
  };

  Game.prototype.getUnitActionInfo = function (unitUid) {
    var unit = this._findUnit(unitUid);
    if (!unit) return null;
    var active = this.state.phase === 'playing' && this.state.active === unit.owner;
    var ready = !!(unit.ready && active && unit.alive);
    var info = {
      unit: unit,
      ready: ready,
      canAct: ready,
      attackTargets: [],
      pushTargets: [],
      reason: ''
    };
    if (!unit.alive) info.reason = '单位已被摧毁。';
    else if (!active) info.reason = '现在不是它的回合。';
    else if (!unit.ready) info.reason = '该单位尚未就绪。';
    if (ready && unit.zone === 'front') {
      info.attackTargets = this.getAttackTargets(unitUid);
      if (!info.attackTargets.length) info.reason = '没有可攻击的目标。';
    } else if (ready && unit.zone === 'support') {
      info.pushTargets = this.getPushTargets(unitUid);
      if (!info.pushTargets.length) info.reason = '没有可推进的前线位置。';
    }
    return info;
  };

  Game.prototype.getPushTargets = function (unitUid) {
    var unit = this._findUnit(unitUid);
    if (!unit || unit.owner !== this.state.active || unit.zone !== 'support' || !unit.ready) return [];
    var out = [];
    for (var i = 0; i < this.state.lanes.length; i++) {
      if (!this.state.lanes[i].units[unit.owner]) out.push(i);
    }
    return out;
  };

  Game.prototype.pushUnit = function (unitUid, lane) {
    var unit = this._findUnit(unitUid);
    if (!unit) return { ok: false, reason: '单位不存在。' };
    if (this.state.phase !== 'playing' || this.state.active !== unit.owner) return { ok: false, reason: '现在不是它的回合。' };
    if (unit.zone !== 'support') return { ok: false, reason: '只有预备阵地的单位可以推进。' };
    if (!unit.ready) return { ok: false, reason: '该单位尚未就绪。' };
    if (lane == null || !this.state.lanes[lane] || this.state.lanes[lane].units[unit.owner]) {
      return { ok: false, reason: '该前线位置不可用。' };
    }
    var p = this.state.players[unit.owner];
    var oldZone = unit.zone, oldSlot = unit.slot;
    p.support[oldSlot] = null;
    unit.zone = 'front';
    unit.lane = lane;
    unit.slot = null;
    this.state.lanes[lane].units[unit.owner] = unit;

    var railFree = this.state.lanes[lane].terrain === 'railway' && this._hasKeyword(unit, 'rail');
    if (!railFree) unit.ready = false;
    var def = this.getCardDef(unit.cardId);
    this._log('move', this._side(unit.owner) + '的「' + def.name + '」推进至' +
      (DATA.TERRAINS[this.state.lanes[lane].terrain] ? DATA.TERRAINS[this.state.lanes[lane].terrain].name : '前线') + '（第 ' + (lane + 1) + ' 格）。', unit.owner);
    if (railFree) this._log('effect', '铁路机动：推进未消耗行动，可以继续攻击。', unit.owner);
    var events = [{
      type: 'push', player: unit.owner, unitUid: unit.uid, from: { zone: oldZone, slot: oldSlot }, lane: lane, railFree: railFree
    }];
    return { ok: true, events: events };
  };

  Game.prototype.getAttackTargets = function (unitUid) {
    var unit = this._findUnit(unitUid);
    if (!unit || unit.owner !== this.state.active || unit.zone !== 'front' || !unit.ready) return [];
    var enemy = 1 - unit.owner;
    var enemyFront = [];
    for (var i = 0; i < this.state.lanes.length; i++) {
      var u = this.state.lanes[i].units[enemy];
      if (u && u.alive && !this._hasKeyword(u, 'stealth')) {
        enemyFront.push({ kind: 'front', unit: u, lane: i });
      }
    }
    var taunts = enemyFront.filter(function (t) { return this._hasKeyword(t.unit, 'taunt'); }, this);
    if (taunts.length) {
      return taunts.map(function (t) { return this._targetPreview(unit, t); }, this);
    }
    var out = enemyFront.map(function (t) { return this._targetPreview(unit, t); }, this);
    var guard = this._guardUnit(enemy);
    if (guard && guard.alive && !this._hasKeyword(guard, 'stealth')) {
      out.push(this._targetPreview(unit, { kind: 'guard', unit: guard, lane: null }));
    }
    if (this.isHQTargetable(enemy)) {
      out.push(this._targetPreview(unit, { kind: 'hq', unit: null, lane: null }));
    }
    return out;
  };

  Game.prototype._targetPreview = function (attacker, target) {
    var attack = this.getAttack(attacker);
    var result = {
      kind: target.kind,
      unit: target.unit || null,
      lane: target.lane,
      attackDamage: attack,
      retaliation: 0,
      killsTarget: false,
      killsAttacker: false,
      hqDamage: 0,
      canRetaliate: false
    };
    if (!target.unit) {
      result.hqDamage = attack;
      return result;
    }
    result.killsTarget = this.getDefense(target.unit) - attack <= 0;
    result.canRetaliate = !this._hasKeyword(attacker, 'bombard') && target.unit.alive;
    if (result.canRetaliate) {
      result.retaliation = this.getAttack(target.unit);
      result.killsAttacker = this.getDefense(attacker) - result.retaliation <= 0;
    }
    if (target.kind === 'guard') result.hqDamage = 1;
    return result;
  };

  Game.prototype.attack = function (unitUid, target) {
    var unit = this._findUnit(unitUid);
    if (!unit) return { ok: false, reason: '单位不存在。' };
    if (!unit.ready || unit.zone !== 'front' || this.state.active !== unit.owner) {
      return { ok: false, reason: '该单位现在无法攻击。' };
    }
    var legal = this.getAttackTargets(unitUid);
    var chosen = null;
    for (var i = 0; i < legal.length; i++) {
      if (legal[i].kind === target.kind &&
        (target.kind !== 'front' || (legal[i].unit && legal[i].unit.uid === target.uid))) {
        chosen = legal[i];
        break;
      }
    }
    if (!chosen) return { ok: false, reason: '该目标当前无法被攻击。', code: 'badTarget' };
    var p = this.state.players[unit.owner];
    var atkDef = this.getCardDef(unit.cardId);
    unit.ready = false;
    unit.acted = true;
    if (this._hasKeyword(unit, 'stealth')) {
      unit.keywords = unit.keywords.filter(function (k) { return k !== 'stealth'; });
    }
    var events = [];
    var attackDamage = this.getAttack(unit);
    var summary = {
      type: 'attack',
      player: unit.owner,
      attackerUid: unit.uid,
      targetKind: chosen.kind,
      targetUid: chosen.unit ? chosen.unit.uid : null,
      targetPlayer: 1 - unit.owner,
      attackDamage: 0,
      retaliation: 0,
      hqDamage: 0
    };

    if (chosen.kind === 'hq') {
      var hq = this._damageHQ(1 - unit.owner, attackDamage, { reason: 'combat', sourcePlayer: unit.owner }, events);
      summary.attackDamage = hq.applied;
      summary.hqDamage = hq.applied;
      this._log('combat', this._side(unit.owner) + '的「' + atkDef.name + '」攻击敌军总部，造成 ' + hq.applied + ' 点伤害。', unit.owner);
    } else {
      var defender = chosen.unit;
      var canRet = !this._hasKeyword(unit, 'bombard');
      var counter = canRet ? this.getAttack(defender) : 0;
      var targetHit = this._damageUnit(defender, attackDamage, {
        reason: 'combat', sourcePlayer: unit.owner
      }, events);
      summary.attackDamage = targetHit.applied;
      var attackerHit = null;
      if (canRet && counter > 0) {
        attackerHit = this._damageUnit(unit, counter, {
          reason: 'retaliation', sourcePlayer: defender.owner
        }, events);
        summary.retaliation = attackerHit.applied;
      }
      if (chosen.kind === 'guard') {
        var splash = this._damageHQ(1 - unit.owner, 1, {
          reason: 'guard', sourcePlayer: unit.owner
        }, events);
        summary.hqDamage = splash.applied;
        this._log('combat', this._side(unit.owner) + '的「' + atkDef.name + '」攻击敌军警戒区，警戒部队受到 ' +
          targetHit.applied + ' 点伤害，总部同时受到 1 点伤害' +
          (attackerHit ? '，攻击者受到 ' + attackerHit.applied + ' 点反击。' : '，未受反击。'), unit.owner);
      } else {
        this._log('combat', this._side(unit.owner) + '的「' + atkDef.name + '」攻击 ' + this._unitLabel(defender) +
          '：造成 ' + targetHit.applied + ' 点伤害' + (attackerHit ? '，受到 ' + attackerHit.applied + ' 点反击。' : '，未受反击。'), unit.owner);
      }
      this._cleanupDeaths(events);
    }
    summary.attackerDead = !unit.alive;
    summary.defenderDead = !!(chosen.unit && !chosen.unit.alive);
    events.unshift(summary);
    this._checkGameOver(events);
    return { ok: true, events: events };
  };

  /* ───────────────────────── 伤害 / 死亡 ───────────────────────── */

  Game.prototype._damageUnit = function (unit, amount, info, events) {
    if (!unit || !unit.alive) return { applied: 0, lethal: false };
    info = info || {};
    var applied = Math.max(0, amount);
    var before = this.getDefense(unit);
    unit.damage += applied;
    if (applied > 0 && info.sourcePlayer != null && info.sourcePlayer !== unit.owner) {
      this.state.players[info.sourcePlayer].stats.damageDealt += applied;
    }
    var after = this.getDefense(unit);
    events.push({
      type: 'damageUnit', targetUid: unit.uid, player: unit.owner,
      amount: applied, before: before, after: after,
      lethal: after <= 0, reason: info.reason || 'damage'
    });
    return { applied: applied, lethal: after <= 0 };
  };

  Game.prototype._damageHQ = function (playerIndex, amount, info, events) {
    var p = this.state.players[playerIndex];
    info = info || {};
    var before = p.hqHp;
    var applied = Math.max(0, Math.min(before, amount));
    p.hqHp = Math.max(0, p.hqHp - amount);
    if (info.sourcePlayer != null && info.sourcePlayer !== playerIndex) {
      this.state.players[info.sourcePlayer].stats.damageDealt += applied;
    }
    events.push({
      type: 'damageHQ', player: playerIndex, amount: applied,
      before: before, after: p.hqHp, reason: info.reason || 'damage'
    });
    return { applied: applied, before: before, after: p.hqHp };
  };

  Game.prototype._damageAllHQ = function (amount, events) {
    this._damageHQ(0, amount, { reason: 'effect', sourcePlayer: null }, events);
    this._damageHQ(1, amount, { reason: 'effect', sourcePlayer: null }, events);
  };

  Game.prototype._cleanupDeaths = function (events) {
    events = events || [];
    var guard = 0;
    while (guard++ < 30) {
      var all = this.allUnits(0).concat(this.allUnits(1));
      var dead = all.filter(function (u) { return u.alive && this.getDefense(u) <= 0; }, this);
      if (!dead.length) break;
      dead.forEach(function (u) { this._destroyUnit(u, events); }, this);
    }
    return events;
  };

  Game.prototype._destroyUnit = function (unit, events) {
    if (!unit || !unit.alive) return;
    var def = this.getCardDef(unit.cardId);
    var owner = unit.owner;
    unit.alive = false;
    if (unit.zone === 'support') {
      this.state.players[owner].support[unit.slot] = null;
    } else if (unit.zone === 'front') {
      this.state.lanes[unit.lane].units[owner] = null;
    }
    this.state.players[owner].stats.unitsLost += 1;
    this._log('death', this._side(owner, true) + '「' + def.name + '」被摧毁。', owner);
    events.push({
      type: 'death', player: owner, unitUid: unit.uid, defId: unit.cardId, name: def.name,
      wasGuard: unit.zone === 'support' && unit.slot === 0
    });
    if (def.onDestroy && def.onDestroy.length) {
      this._resolveEffects(def.onDestroy, owner, { unit: unit, sourceLabel: def.name }, null, events);
    }
  };

  Game.prototype._checkGameOver = function (events) {
    if (this.state.phase === 'gameover') return true;
    var p0 = this.state.players[0], p1 = this.state.players[1];
    if (p0.hqHp > 0 && p1.hqHp > 0) return false;
    var winner = null;
    if (p0.hqHp <= 0 && p1.hqHp > 0) winner = 1;
    if (p1.hqHp <= 0 && p0.hqHp > 0) winner = 0;
    this.state.phase = 'gameover';
    this.state.winner = winner;
    this.state.endReason = 'hq';
    if (winner === 0) this._log('system', '敌军总部失守，你获胜！', 0);
    else if (winner === 1) this._log('system', '你的总部失守，敌军获胜。', 1);
    else this._log('system', '双方总部同时失守，平局。', null);
    if (events) events.push({ type: 'gameOver', winner: winner, reason: 'hq' });
    return true;
  };

  /* ───────────────────────── 效果 ───────────────────────── */

  Game.prototype._resolveEffects = function (effects, sourcePlayer, ctx, chosen, events) {
    events = events || [];
    var label = ctx && ctx.sourceLabel ? ctx.sourceLabel : '效果';
    effects.forEach(function (effect) {
      switch (effect.kind) {
        case 'damage': {
          var targets = [];
          if (effect.target === 'chosen' && chosen) targets = [chosen];
          else if (effect.target === 'randomEnemyUnit') {
            var pool = this.allUnits(1 - sourcePlayer);
            if (pool.length) targets = [pool[Math.floor(this._random() * pool.length)]];
          }
          targets.forEach(function (t) {
            this._damageUnit(t, effect.amount || 0, { sourcePlayer: sourcePlayer, reason: 'effect' }, events);
            this._log('effect', label + ' 对 ' + this._unitLabel(t) + ' 造成 ' + (effect.amount || 0) + ' 点伤害。', sourcePlayer);
          }, this);
          this._cleanupDeaths(events);
          break;
        }
        case 'damageAllFrontEnemies': {
          var enemy = 1 - sourcePlayer;
          var fronts = this.allUnits(enemy).filter(function (u) { return u.zone === 'front'; }, this);
          fronts.forEach(function (u) {
            this._damageUnit(u, effect.amount || 0, { sourcePlayer: sourcePlayer, reason: 'effect' }, events);
          }, this);
          this._log('effect', label + ' 对所有敌方前线单位造成 ' + (effect.amount || 0) + ' 点伤害。', sourcePlayer);
          this._cleanupDeaths(events);
          break;
        }
        case 'damageAllEnemies': {
          this.allUnits(1 - sourcePlayer).forEach(function (u) {
            this._damageUnit(u, effect.amount || 0, { sourcePlayer: sourcePlayer, reason: 'effect' }, events);
          }, this);
          this._log('effect', label + ' 对所有敌方单位造成 ' + (effect.amount || 0) + ' 点伤害。', sourcePlayer);
          this._cleanupDeaths(events);
          break;
        }
        case 'damageHQ': {
          var who = effect.who === 'self' ? sourcePlayer : 1 - sourcePlayer;
          this._damageHQ(who, effect.amount || 0, { reason: 'effect', sourcePlayer: sourcePlayer }, events);
          this._log('effect', label + ' 使' + this._side(who, true) + '总部受到 ' + (effect.amount || 0) + ' 点伤害。', sourcePlayer);
          break;
        }
        case 'healHQ': {
          var p = this.state.players[sourcePlayer];
          var before = p.hqHp;
          p.hqHp = Math.min(p.hqMax, p.hqHp + (effect.amount || 0));
          events.push({ type: 'healHQ', player: sourcePlayer, amount: p.hqHp - before, before: before, after: p.hqHp });
          this._log('effect', label + ' 为' + this._side(sourcePlayer, true) + '总部恢复 ' + (p.hqHp - before) + ' 点防御。', sourcePlayer);
          break;
        }
        case 'draw': {
          var dp = this.state.players[sourcePlayer];
          for (var d = 0; d < (effect.amount || 1); d++) this._draw(dp, { reason: 'effect' }, events);
          break;
        }
        case 'gainKredit': {
          var kp = this.state.players[sourcePlayer];
          var gain = Math.min(effect.amount || 0, KREDIT_OVER_CAP - kp.kredits);
          kp.kredits += gain;
          events.push({ type: 'gainKredit', player: sourcePlayer, amount: gain });
          this._log('effect', label + '：' + this._side(sourcePlayer) + '获得 ' + gain + ' 点指挥点。', sourcePlayer);
          break;
        }
        case 'buff': {
          if (chosen) {
            chosen.baseAttack += effect.attack || 0;
            chosen.baseDefense += effect.defense || 0;
            events.push({
              type: 'buff', player: sourcePlayer, targetUid: chosen.uid,
              attack: effect.attack || 0, defense: effect.defense || 0
            });
            this._log('effect', label + '：' + this._unitLabel(chosen) + ' 获得 +' + (effect.attack || 0) + '/+' + (effect.defense || 0) + '。', sourcePlayer);
          }
          break;
        }
        case 'buffAll': {
          var units = this.allUnits(sourcePlayer);
          units.forEach(function (u) {
            u.baseAttack += effect.attack || 0;
            u.baseDefense += effect.defense || 0;
          });
          events.push({
            type: 'buffAll', player: sourcePlayer,
            attack: effect.attack || 0, defense: effect.defense || 0
          });
          this._log('effect', label + '：所有友方单位获得 +' + (effect.attack || 0) + '/+' + (effect.defense || 0) + '。', sourcePlayer);
          break;
        }
        case 'addKeyword': {
          if (chosen && effect.keyword && chosen.keywords.indexOf(effect.keyword) === -1) {
            chosen.keywords.push(effect.keyword);
            events.push({ type: 'addKeyword', player: sourcePlayer, targetUid: chosen.uid, keyword: effect.keyword });
            var kw = DATA.KEYWORDS[effect.keyword];
            this._log('effect', label + '：' + this._unitLabel(chosen) + ' 获得「' + (kw ? kw.name : effect.keyword) + '」。', sourcePlayer);
          }
          break;
        }
        case 'summon': {
          var count = effect.count || 1;
          var owner = sourcePlayer;
          var slots = [];
          for (var s = 0; s < this.state.players[owner].support.length; s++) {
            if (!this.state.players[owner].support[s]) slots.push(s);
          }
          var summoned = 0;
          for (var i = 0; i < count && slots.length; i++) {
            var slot = slots.shift();
            var u2 = this._makeUnit(effect.tokenId, owner, 'support', null, slot);
            u2.ready = false;
            this.state.players[owner].support[slot] = u2;
            events.push({ type: 'deploy', player: owner, unitUid: u2.uid, defId: effect.tokenId, zone: 'support', slot: slot });
            summoned += 1;
          }
          this._log('effect', label + '：' + this._side(owner) + '召唤了 ' + summoned + ' 个傀儡步兵。', sourcePlayer);
          break;
        }
        default: break;
      }
    }, this);
    this._cleanupDeaths(events);
    return events;
  };

  /* ───────────────────────── 查询 ───────────────────────── */

  Game.prototype.getHQInfo = function (playerIndex) {
    var p = this.state.players[playerIndex];
    var guard = this._guardUnit(playerIndex);
    return {
      hp: p.hqHp,
      max: p.hqMax,
      base: p.hqBase,
      bonus: p.commander.hqBonus,
      guard: guard,
      targetable: !guard,
      commander: p.commander
    };
  };

  Game.prototype.getKreditInfo = function (playerIndex) {
    var p = this.state.players[playerIndex];
    return { current: p.kredits, max: p.maxKredits, cap: KREDIT_CAP };
  };

  Game.prototype.getTurnInfo = function () {
    return {
      phase: this.state.phase,
      turn: this.state.turn,
      active: this.state.active,
      firstPlayer: this.state.firstPlayer,
      winner: this.state.winner,
      commander: this.state.players.map(function (p) { return p.commander; })
    };
  };

  Game.prototype.canHumanAct = function () {
    return this.state.phase === 'playing' && this.state.active === 0;
  };

  return {
    Game: Game,
    DATA: DATA,
    constants: {
      SUPPORT_SLOTS: SUPPORT_SLOTS,
      FRONT_SLOTS: FRONT_SLOTS,
      HQ_BASE: HQ_BASE,
      KREDIT_CAP: KREDIT_CAP,
      HAND_MAX: HAND_MAX,
      DECK_DRAWABLE: DECK_DRAWABLE
    }
  };
});
