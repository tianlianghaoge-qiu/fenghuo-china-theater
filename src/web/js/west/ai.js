/* FRONTLINE — 敌方 AI
 * 启发式 AI：会跳费、铺场、抢前线、用炮兵/空军绕过守护、计算交换与斩杀。
 * 对外只有 runTurn(game, hooks)，方便 UI 逐步播放，也方便 Node 自动跑对局。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.KardsAI = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var GROUND = { infantry: true, tank: true, artillery: true };
  var AIR = { fighter: true, bomber: true };

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function unitDef(game, unit) {
    return game.getCardDef(unit.cardId);
  }

  function keyword(game, unit, kw) {
    return game.hasKeyword(unit, kw);
  }

  function unitValue(game, unit) {
    if (!unit || !unit.alive) return 0;
    var def = unitDef(game, unit);
    var v = game.getAttack(unit) * 1.35 + Math.max(0, game.getDefense(unit)) * 1.0;
    v += (def.armor || 0) * 1.1;
    if (keyword(game, unit, 'guard')) v += 1.6;
    if (keyword(game, unit, 'blitz')) v += 0.9;
    if (keyword(game, unit, 'ambush')) v += 1.2;
    if (keyword(game, unit, 'smoke')) v += 0.8;
    if (keyword(game, unit, 'fury')) v += 1.6;
    if (keyword(game, unit, 'flak')) v += 1.6;
    if (keyword(game, unit, 'frontline_hunter')) v += 0.9;
    if (keyword(game, unit, 'death_blow')) v += 0.6;
    if (def.aura) v += 1.2;
    if (def.onDeploy) v += 0.8;
    if (def.onDestroy) v += 0.5;
    if (unit.zone === 'front') v += 0.5;
    return v;
  }

  function hqValue(game, playerIndex) {
    return game.state.players[playerIndex].hqHp;
  }

  function activeUnits(game, playerIndex) {
    return game.allUnits(playerIndex).filter(function (u) { return u.alive; });
  }

  function frontOwner(game) {
    return game.state.frontlineOwner;
  }

  function supportFree(game, playerIndex) {
    return game.getDeploySlots(playerIndex);
  }

  function enemyThreat(game, ai) {
    var enemy = game.allUnits(1 - ai);
    var total = 0;
    enemy.forEach(function (u) {
      var targets = game.getAttackTargets(u.uid);
      if (targets.some(function (t) { return t.kind === 'hq'; })) {
        total += game.getAttack(u) * 1.4;
      } else {
        total += game.getAttack(u) * 0.5;
      }
    });
    return total;
  }

  function canKillHqNow(game, ai) {
    var hp = hqValue(game, 1 - ai);
    var total = 0;
    game.allUnits(ai).forEach(function (u) {
      var targets = game.getAttackTargets(u.uid);
      if (targets.some(function (t) { return t.kind === 'hq'; })) {
        total += game.getAttack(u) * (keyword(game, u, 'fury') ? 2 : 1);
      }
    });
    return total >= hp;
  }

  function chooseSlot(game, ai, card) {
    var free = supportFree(game, ai);
    if (!free.length) return null;
    var isGuard = (card.keywords || []).indexOf('guard') !== -1;
    var p = game.state.players[ai];
    if (isGuard) {
      if (free.indexOf(0) !== -1) return 0;
      // 尽量贴近总部已有防线。
      for (var i = 0; i < free.length; i++) {
        if (free[i] === 1) return 1;
      }
    }
    // 非守护单位优先站在守护旁边，享受保护。
    var guardSlots = [];
    for (var g = 0; g < p.support.length; g++) {
      var u = p.support[g];
      if (u && u.alive && keyword(game, u, 'guard')) {
        if (g + 1 < p.support.length && !p.support[g + 1]) guardSlots.push(g + 1);
        if (g - 1 >= 0 && !p.support[g - 1]) guardSlots.push(g - 1);
      }
    }
    for (var s = 0; s < free.length; s++) {
      if (guardSlots.indexOf(free[s]) !== -1) return free[s];
    }
    return free[0];
  }

  function effectDamageScore(game, ai, target, amount, opts) {
    if (!target || !target.alive) return 0;
    var def = game.getDefense(target);
    var dealt = Math.min(def, amount);
    var score = dealt * 0.95;
    if (dealt >= def) {
      score += unitValue(game, target) * 0.95 + 1.8;
      if (keyword(game, target, 'guard')) score += 0.6;
      if (target.zone === 'front' && frontOwner(game) !== ai) score += 0.8;
    }
    return score;
  }

  function effectScore(game, ai, effect, chosen) {
    var enemy = 1 - ai;
    switch (effect.kind) {
      case 'damage': {
        var amount = effect.amount || 0;
        if (effect.target === 'chosen') return effectDamageScore(game, ai, chosen, amount);
        if (effect.target === 'self') return 0;
        if (effect.target === 'randomEnemyUnit') {
          var pool = game.allUnits(enemy);
          if (!pool.length) return 0;
          var total = 0;
          pool.forEach(function (u) {
            total += effectDamageScore(game, ai, u, amount) / pool.length;
          });
          return total;
        }
        if (effect.target === 'allEnemyUnits') {
          var sum = 0;
          game.allUnits(enemy).forEach(function (u) {
            sum += effectDamageScore(game, ai, u, amount);
          });
          return sum;
        }
        return 0;
      }
      case 'damageAllEnemies': {
        var totalAoe = 0;
        game.allUnits(enemy).forEach(function (u) {
          totalAoe += effectDamageScore(game, ai, u, effect.amount || 0);
        });
        return totalAoe;
      }
      case 'damageEnemyHQ': {
        var hp = hqValue(game, enemy);
        var dmg = Math.min(hp, effect.amount || 0);
        var sc = dmg * 1.7;
        if (dmg >= hp) sc += 10000;
        if (hp <= 10) sc += dmg * 0.5;
        return sc;
      }
      case 'damageHQ': {
        if (effect.who === 'enemy') {
          return (effect.amount || 0) * 1.7;
        }
        return -(effect.amount || 0) * 1.4;
      }
      case 'healHQ': {
        var p = game.state.players[ai];
        var heal = Math.min(p.hqHealCap - p.hqHp, effect.amount || 0);
        if (heal <= 0) return 0;
        var factor = p.hqHp <= 10 ? 1.25 : (p.hqHp <= 15 ? 0.8 : 0.35);
        return heal * factor;
      }
      case 'draw': {
        var me = game.state.players[ai];
        var space = Math.max(0, 9 - me.hand.length);
        var n = Math.min(effect.amount || 1, space);
        var score = n * 2.35;
        if (me.deck.length === 0) score -= (effect.amount || 1) * 2.2;
        else if (me.deck.length < (effect.amount || 1)) score -= 1.5;
        return score;
      }
      case 'gainKredit': {
        var owner = game.state.players[ai];
        var gain = Math.min(effect.amount || 0, 24 - owner.maxKredits);
        if (gain <= 0) return 0;
        var early = game.state.turn <= 8;
        return gain * (early ? 3.3 : 1.8);
      }
      case 'buff': {
        var target = chosen;
        if (!target || !target.alive) return 0;
        var value = (effect.attack || 0) * 0.9 + (effect.defense || 0) * 0.75;
        if (game.getAttack(target) > 0) value += 0.5;
        if (keyword(game, target, 'guard')) value += 0.4;
        return value;
      }
      case 'buffAllUnits': {
        var filter = effect.filter || 'all';
        var units = game.allUnits(effect.side === 'enemy' ? enemy : ai);
        var totalBuff = 0;
        units.forEach(function (u) {
          var def = unitDef(game, u);
          var matches = true;
          if (filter === 'ground') matches = !!GROUND[def.type];
          else if (filter === 'air') matches = !!AIR[def.type];
          else if (filter === 'infantry') matches = def.type === 'infantry';
          else if (filter === 'guard') matches = keyword(game, u, 'guard');
          if (matches) {
            totalBuff += (effect.attack || 0) * 0.75 + (effect.defense || 0) * 0.6;
          }
        });
        return totalBuff;
      }
      case 'grantKeywordAll': {
        var unitsG = game.allUnits(effect.side === 'enemy' ? enemy : ai);
        var nG = 0;
        unitsG.forEach(function (u) {
          var def = unitDef(game, u);
          var matches = true;
          if (effect.filter === 'ground') matches = !!GROUND[def.type];
          else if (effect.filter === 'infantry') matches = def.type === 'infantry';
          else if (effect.filter === 'guard') matches = keyword(game, u, 'guard');
          if (matches) nG += 1;
        });
        if (effect.keyword === 'death_blow') return nG * 1.4;
        if (effect.keyword === 'blitz') return nG * 0.8;
        return nG * 0.4;
      }
      case 'repairAllFriendly': {
        var totalRepair = 0;
        var damaged = 0;
        game.allUnits(ai).forEach(function (u) {
          if (u.damage > 0) {
            damaged += 1;
            totalRepair += Math.min(u.damage, game.getMaxDefense(u));
          }
        });
        return totalRepair * 0.55 + damaged * 0.8;
      }
      case 'fillSupport': {
        var empty = supportFree(game, ai).length;
        return empty * 2.4;
      }
      case 'summon': {
        return (effect.count || 1) * 2.2;
      }
      case 'halveHQs': {
        var p0 = game.state.players[0];
        var p1 = game.state.players[1];
        var ownLoss = Math.floor(game.state.players[ai].hqHp / 2);
        var enemyLoss = Math.floor(game.state.players[1 - ai].hqHp / 2);
        var hs = enemyLoss * 1.3 - ownLoss * 1.15;
        if (enemyLoss >= game.state.players[1 - ai].hqHp) hs += 10000;
        return hs;
      }
      case 'sacrificeForHQ': {
        if (!chosen) return 0;
        var atk = game.getAttack(chosen);
        var hp = hqValue(game, enemy);
        var s = atk * 1.55;
        if (atk >= hp) s += 10000;
        s -= unitValue(game, chosen) * 0.55;
        return s;
      }
      default:
        return 0;
    }
  }

  function orderTargets(game, ai, cardUid, def) {
    if (!def.target) return [null];
    return game.getOrderTargets(ai, cardUid);
  }

  function evaluateOrder(game, ai, cardUid) {
    var p = game.state.players[ai];
    var card = p.hand.find(function (c) { return c.uid === cardUid; });
    if (!card) return null;
    var def = game.getCardDef(card.defId);
    var playability = game.getCardPlayability(ai, cardUid);
    if (!playability.ok) return null;
    var targets = orderTargets(game, ai, cardUid, def);
    if (!targets.length) return null;
    var best = { score: -Infinity, targetUid: null, card: def };
    var baseCostPenalty = def.cost * 0.95;
    targets.forEach(function (target) {
      var score = 0;
      (def.effects || []).forEach(function (effect) {
        score += effectScore(game, ai, effect, target);
      });
      score -= baseCostPenalty;
      if (score > best.score) {
        best.score = score;
        best.targetUid = target ? target.uid : null;
      }
    });
    if (game.state.players[1 - ai].hqHp <= 12) {
      // 临近斩杀时，直伤与冲锋类指令更优先。
      if ((def.effects || []).some(function (e) { return e.kind === 'damageEnemyHQ'; })) {
        best.score += 2;
      }
    }
    return best;
  }

  function unitPlayValue(game, ai, def) {
    var v = def.attack * 1.25 + def.defense * 0.95;
    var kws = def.keywords || [];
    if (kws.indexOf('guard') !== -1) v += 1.4;
    if (kws.indexOf('blitz') !== -1) v += 1.5;
    if (kws.indexOf('ambush') !== -1) v += 1.2;
    if (kws.indexOf('smoke') !== -1) v += 0.7;
    if (kws.indexOf('fury') !== -1) v += 1.6;
    if (kws.indexOf('flak') !== -1) v += 1.4;
    if (kws.indexOf('frontline_hunter') !== -1) v += 0.8;
    if (def.armor) v += def.armor * 1.0;
    if (def.aura) v += 1.0;
    if (def.onDeploy) v += 0.8;
    if (def.onDestroy) v += 0.4;
    v -= def.cost * 0.35;
    if (!game.allUnits(ai).length) v += 2.2;
    if (game.state.players[ai].hqHp <= 10 && kws.indexOf('guard') !== -1) v += 1.5;
    return v;
  }

  function chooseUnitPlay(game, ai, reserve) {
    var p = game.state.players[ai];
    if (!supportFree(game, ai).length) return null;
    var best = null;
    p.hand.forEach(function (card) {
      var def = game.getCardDef(card.defId);
      if (!def || def.kind !== 'unit') return;
      var check = game.getCardPlayability(ai, card.uid);
      if (!check.ok) return;
      if (p.kredits - reserve < def.cost) return;
      var value = unitPlayValue(game, ai, def);
      if (!best || value > best.value) {
        best = { cardUid: card.uid, def: def, value: value };
      }
    });
    return best;
  }

  function chooseOrderPlay(game, ai, opts) {
    opts = opts || {};
    var p = game.state.players[ai];
    var best = null;
    p.hand.forEach(function (card) {
      var def = game.getCardDef(card.defId);
      if (!def || def.kind !== 'order') return;
      if (p.kredits - (opts.reserve || 0) < def.cost) return;
      var evaluation = evaluateOrder(game, ai, card.uid);
      if (!evaluation) return;
      if (!best || evaluation.score > best.score) {
        best = {
          cardUid: card.uid,
          def: def,
          score: evaluation.score,
          targetUid: evaluation.targetUid
        };
      }
    });
    return best;
  }

  function actionReserve(game, ai) {
    var units = game.allUnits(ai);
    if (!units.length) return 0;
    var minOp = 99;
    var canDoSomething = false;
    units.forEach(function (u) {
      if (!u.ready) return;
      var op = unitDef(game, u).op || 0;
      if (game.getMoveTargets(u.uid).length || game.getAttackTargets(u.uid).length) {
        canDoSomething = true;
        if (op < minOp) minOp = op;
      }
    });
    if (!canDoSomething) return 0;
    return Math.min(2, minOp === 99 ? 0 : minOp);
  }

  function chooseAttack(game, ai, lethalOnly) {
    var enemy = 1 - ai;
    var best = null;
    game.allUnits(ai).forEach(function (unit) {
      var targets = game.getAttackTargets(unit.uid);
      if (!targets.length) return;
      targets.forEach(function (target) {
        if (lethalOnly && target.kind !== 'hq') return;
        var preview = target.preview;
        if (!preview || preview.attackDamage <= 0 && !preview.killsTarget) return;
        var score = 0;
        if (target.kind === 'hq') {
          var hp = hqValue(game, enemy);
          score = preview.attackDamage * 1.75;
          if (preview.attackDamage >= hp) score += 10000;
          if (hp <= 10) score += preview.attackDamage * 0.4;
        } else {
          var tdef = unitDef(game, target.unit);
          var tv = unitValue(game, target.unit);
          score += preview.attackDamage * 0.75;
          if (preview.killsTarget) score += tv * 1.0 + 1.8;
          if (preview.killsAttacker) score -= unitValue(game, unit) * 0.85;
          else score += 0.7;
          if (!preview.canRetaliate) score += 0.8;
          if (target.unit.zone === 'front' && frontOwner(game) === ai) score += 1.1;
          if (target.unit.zone === 'front' && frontOwner(game) !== ai) score += 0.8;
          if (keyword(game, target.unit, 'guard')) score += 0.7;
          if (tdef.type === 'artillery' || tdef.type === 'fighter' || tdef.type === 'bomber') score += 0.5;
          if (target.unit.zone === 'support') score += 0.2;
        }
        if (!best || score > best.score) {
          best = {
            score: score,
            unitUid: unit.uid,
            targetKind: target.kind,
            targetUid: target.uid || null,
            target: target
          };
        }
      });
    });
    return best;
  }

  function chooseMove(game, ai, movedThisTurn) {
    var p = game.state.players[ai];
    var owner = frontOwner(game);
    var frontCount = game.getFrontUnits().length;
    var myFront = game.getFrontUnits().filter(function (u) { return u.owner === ai; }).length;
    if (owner !== null && owner !== ai) return null; // 敌方控制前线，无法进入
    var best = null;
    game.allUnits(ai).forEach(function (unit) {
      if (unit.zone !== 'support') return;
      var def = unitDef(game, unit);
      if (!GROUND[def.type]) return;
      var moves = game.getMoveTargets(unit.uid);
      if (!moves.length) return;
      var frontMove = moves.find(function (m) { return m.zone === 'front'; });
      if (!frontMove) return;
      var value = 0;
      if (owner === null) value += 6;
      else value += 1.4;
      if (def.type === 'tank') {
        value += 2.2;
        if (p.kredits >= (def.op || 0) * 2) value += 1.2;
      }
      if (def.type === 'artillery' || def.type === 'bomber' || def.type === 'fighter') value -= 5;
      if (keyword(game, unit, 'guard')) value -= 2.0;
      if (game.state.players[ai].hqHp <= 9 && keyword(game, unit, 'guard')) value -= 4;
      if (myFront >= 3) value -= 1.5;
      if (frontCount >= 4) value -= 2;
      if (movedThisTurn > 0 && owner !== null) value -= 1.5;
      value += game.getAttack(unit) * 0.15;
      if (!best || value > best.value) {
        best = {
          value: value,
          unitUid: unit.uid,
          zone: frontMove.zone,
          slot: frontMove.slot
        };
      }
    });
    return best;
  }

  async function runHooks(hooks, type, payload) {
    if (!hooks) return;
    var fn = hooks[type];
    if (typeof fn === 'function') {
      await fn(payload);
    }
  }

  async function perform(game, ai, action, hooks) {
    await runHooks(hooks, 'beforeAction', action);
    var result;
    if (action.type === 'playCard') {
      result = game.playCard(action.cardUid, { slot: action.slot, targetUid: action.targetUid });
    } else if (action.type === 'attack') {
      result = game.attack(action.unitUid, {
        kind: action.targetKind,
        uid: action.targetUid
      });
    } else if (action.type === 'move') {
      result = game.moveUnit(action.unitUid, { zone: action.zone, slot: action.slot });
    } else {
      result = { ok: false, reason: 'unknown action' };
    }
    if (result && result.ok) {
      await runHooks(hooks, 'afterAction', { action: action, result: result, game: game });
    }
    return result;
  }

  async function playOrders(game, ai, hooks, mode, context) {
    var p = game.state.players[ai];
    var threshold = mode === 'setup' ? 0.8 : 0.4;
    var safety = 0;
    var reserve = actionReserve(game, ai);
    while (safety++ < 10) {
      if (game.state.phase !== 'playing' || game.state.active !== ai) break;
      var best = chooseOrderPlay(game, ai, { reserve: reserve });
      if (!best || best.score < threshold) break;
      if (!best.def.target) {
        // 没有目标的指令，使用之前再确认一次可支付。
        if (p.kredits < best.def.cost) break;
      }
      var action = {
        type: 'playCard',
        cardUid: best.cardUid,
        targetUid: best.targetUid || undefined,
        cardName: best.def.name,
        source: 'ai'
      };
      context.actions += 1;
      var result = await perform(game, ai, action, hooks);
      if (!result || !result.ok) {
        context.failed[action.cardUid] = true;
        break;
      }
      if (game.state.phase !== 'playing') break;
    }
  }

  async function playUnits(game, ai, hooks, mode, context) {
    var p = game.state.players[ai];
    var safety = 0;
    var reserve = mode === 'late' ? 0 : actionReserve(game, ai);
    while (safety++ < 6) {
      if (game.state.phase !== 'playing' || game.state.active !== ai) break;
      var best = chooseUnitPlay(game, ai, reserve);
      if (!best || best.value < 0.6) break;
      var slot = chooseSlot(game, ai, best.def);
      if (slot == null) break;
      var action = {
        type: 'playCard',
        cardUid: best.cardUid,
        slot: slot,
        cardName: best.def.name,
        source: 'ai'
      };
      context.actions += 1;
      var result = await perform(game, ai, action, hooks);
      if (!result || !result.ok) {
        context.failed[action.cardUid] = true;
        break;
      }
      if (game.state.phase !== 'playing') break;
    }
  }

  async function attackRound(game, ai, hooks, context, lethalOnly) {
    var safety = 0;
    var any = false;
    while (safety++ < 18) {
      if (game.state.phase !== 'playing' || game.state.active !== ai) break;
      var atk = chooseAttack(game, ai, lethalOnly);
      if (!atk) break;
      if (!lethalOnly && atk.score < 0.6) break;
      var action = {
        type: 'attack',
        unitUid: atk.unitUid,
        targetKind: atk.targetKind,
        targetUid: atk.targetUid,
        score: Math.round(atk.score * 10) / 10,
        source: 'ai'
      };
      context.actions += 1;
      var result = await perform(game, ai, action, hooks);
      if (!result || !result.ok) break;
      any = true;
      if (game.state.phase !== 'playing') break;
    }
    return any;
  }

  async function moveRound(game, ai, hooks, context, maxMoves) {
    var moved = 0;
    var safety = 0;
    while (moved < maxMoves && safety++ < 6) {
      if (game.state.phase !== 'playing' || game.state.active !== ai) break;
      var mv = chooseMove(game, ai, moved);
      if (!mv || mv.value < 1.2) break;
      var action = {
        type: 'move',
        unitUid: mv.unitUid,
        zone: mv.zone,
        slot: mv.slot,
        source: 'ai'
      };
      context.actions += 1;
      var result = await perform(game, ai, action, hooks);
      if (!result || !result.ok) break;
      moved += 1;
      if (game.state.phase !== 'playing') break;
    }
    return moved;
  }

  async function runTurn(game, hooks, options) {
    options = options || {};
    if (!game || !game.state || game.state.phase !== 'playing') return { ok: false, reason: '对局不在进行中。' };
    var ai = game.state.active;
    var me = game.state.players[ai];
    if (!me) return { ok: false, reason: '没有行动玩家。' };
    var context = { actions: 0, failed: {} };

    await runHooks(hooks, 'beforeTurn', { player: ai, game: game });
    if (hooks && hooks.wait) await hooks.wait(320);

    // 1. 先跳费、抽牌、回复。
    await playOrders(game, ai, hooks, 'setup', context);
    if (game.state.phase !== 'playing' || game.state.active !== ai) {
      return { ok: true, ended: true, actions: context.actions };
    }

    // 2. 铺场，同时保留少量行动费。
    await playUnits(game, ai, hooks, 'setup', context);
    if (game.state.phase !== 'playing' || game.state.active !== ai) {
      return { ok: true, ended: true, actions: context.actions };
    }

    // 3. 如果有直接斩杀，集中攻击总部。
    var lethalFromBoard = canKillHqNow(game, ai);
    if (lethalFromBoard) {
      await attackRound(game, ai, hooks, context, true);
    }
    if (game.state.phase !== 'playing' || game.state.active !== ai) {
      return { ok: true, ended: true, actions: context.actions };
    }

    // 4. 战斗与抢线。
    await attackRound(game, ai, hooks, context, false);
    if (game.state.phase !== 'playing' || game.state.active !== ai) {
      return { ok: true, ended: true, actions: context.actions };
    }
    var moved = await moveRound(game, ai, hooks, context, 2);
    if (moved > 0) {
      await attackRound(game, ai, hooks, context, false);
    }
    if (game.state.phase !== 'playing' || game.state.active !== ai) {
      return { ok: true, ended: true, actions: context.actions };
    }

    // 5. 用剩余费用补指令/单位，再寻找攻击机会。
    await playOrders(game, ai, hooks, 'late', context);
    if (game.state.phase !== 'playing' || game.state.active !== ai) {
      return { ok: true, ended: true, actions: context.actions };
    }
    await playUnits(game, ai, hooks, 'late', context);
    if (game.state.phase !== 'playing' || game.state.active !== ai) {
      return { ok: true, ended: true, actions: context.actions };
    }
    await attackRound(game, ai, hooks, context, false);

    if (game.state.phase === 'playing' && game.state.active === ai) {
      var endAction = { type: 'endTurn', source: 'ai' };
      await runHooks(hooks, 'beforeAction', endAction);
      var ended = game.endTurn();
      if (ended && ended.ok) {
        await runHooks(hooks, 'afterAction', { action: endAction, result: ended, game: game });
      }
      await runHooks(hooks, 'afterTurn', { player: ai, game: game, turnEnded: true });
      return { ok: true, ended: true, actions: context.actions };
    }

    await runHooks(hooks, 'afterTurn', { player: ai, game: game, turnEnded: false });
    return { ok: true, ended: false, actions: context.actions };
  }

  return {
    runTurn: runTurn,
    sleep: sleep,
    _unitValue: unitValue,
    _evaluateOrder: evaluateOrder,
    _chooseAttack: chooseAttack
  };
});
