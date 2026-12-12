/* 烽火 · 中国战场 — 敌方 AI
 * 简单但完整的启发式：
 * 先补警戒区，再铺预备队/冲锋前线，计算交换，最后推进和攻击。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChinaAI = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function def(game, unit) { return game.getCardDef(unit.cardId); }
  function kw(game, unit, key) { return game.hasKeyword(unit, key); }

  function unitValue(game, unit) {
    var d = def(game, unit);
    var v = game.getAttack(unit) * 1.2 + Math.max(0, game.getDefense(unit)) * 1.0;
    if (kw(game, unit, 'charge')) v += 1.4;
    if (kw(game, unit, 'taunt')) v += 1.0;
    if (kw(game, unit, 'bombard')) v += 1.0;
    if (kw(game, unit, 'stealth')) v += 1.0;
    if (kw(game, unit, 'rail')) v += 0.7;
    if (kw(game, unit, 'guerrilla')) v += 0.4;
    if (kw(game, unit, 'mountain')) v += 0.4;
    if (kw(game, unit, 'puppet')) v -= 0.3;
    if (unit.zone === 'front') v += 0.4;
    return v;
  }

  function enemyFrontUnits(game, ai) {
    return game.allUnits(1 - ai).filter(function (u) { return u.zone === 'front'; });
  }

  function hasGuard(game, player) {
    return !!game.state.players[player].support[0];
  }

  function guardUnit(game, player) {
    return game.state.players[player].support[0];
  }

  function hqOpen(game, player) {
    return game.isHQTargetable(player);
  }

  function targetValue(game, target) {
    if (!target || !target.unit) return 0;
    return unitValue(game, target.unit);
  }

  function chooseAttack(game, ai) {
    var best = null;
    game.allUnits(ai).forEach(function (unit) {
      if (!unit.ready || unit.zone !== 'front') return;
      var targets = game.getAttackTargets(unit.uid);
      targets.forEach(function (t) {
        var score = 0;
        if (t.kind === 'hq') {
          score = t.attackDamage * 2.0;
          if (t.attackDamage >= game.state.players[1 - ai].hqHp) score += 1000;
        } else {
          score = t.attackDamage * 0.65;
          if (t.killsTarget) score += targetValue(game, t) * 0.9 + 1.2;
          if (t.killsAttacker) score -= unitValue(game, unit) * 0.8;
          else score += 0.6;
          if (t.kind === 'guard') score += 2.2 + t.hqDamage * 2;
          if (t.kind === 'front') score += 0.3;
        }
        if (!best || score > best.score) {
          best = { score: score, unitUid: unit.uid, kind: t.kind, targetUid: t.unit ? t.unit.uid : null };
        }
      });
    });
    return best;
  }

  function orderScore(game, ai, cardUid) {
    var p = game.state.players[ai];
    var card = p.hand.find(function (c) { return c.uid === cardUid; });
    if (!card) return null;
    var d = game.getCardDef(card.defId);
    if (!d || d.kind !== 'order') return null;
    var play = game.getPlayability(cardUid);
    if (!play.ok) return null;
    var targets = d.target ? game.getOrderTargets(cardUid) : [null];
    if (!targets.length) return null;
    var best = null;
    targets.forEach(function (target) {
      var score = 0;
      (d.effects || []).forEach(function (e) {
        if (e.kind === 'damage') {
          if (!target) return;
          var dealt = Math.min(game.getDefense(target), e.amount || 0);
          score += dealt * 1.0;
          if (dealt >= game.getDefense(target)) score += unitValue(game, target) * 0.9;
          if (target.zone === 'front') score += 0.4;
        } else if (e.kind === 'damageAllFrontEnemies') {
          enemyFrontUnits(game, ai).forEach(function (u) {
            score += Math.min(game.getDefense(u), e.amount || 0) * 0.9;
            if (game.getDefense(u) <= (e.amount || 0)) score += unitValue(game, u) * 0.7;
          });
        } else if (e.kind === 'damageAllEnemies') {
          game.allUnits(1 - ai).forEach(function (u) {
            score += Math.min(game.getDefense(u), e.amount || 0) * 0.7;
          });
        } else if (e.kind === 'damageHQ') {
          if (e.who === 'self') score -= (e.amount || 0) * 1.5;
          else {
            score += (e.amount || 0) * 2;
            if ((e.amount || 0) >= game.state.players[1 - ai].hqHp) score += 1000;
          }
        } else if (e.kind === 'healHQ') {
          var hp = p.hqHp;
          score += Math.min(e.amount || 0, p.hqMax - hp) * (hp < 8 ? 1.3 : 0.3);
        } else if (e.kind === 'draw') {
          var space = Math.max(0, 9 - p.hand.length);
          score += Math.min(e.amount || 1, space) * 2.3;
          if (!p.deck.length) score -= 2;
        } else if (e.kind === 'gainKredit') {
          score += (e.amount || 0) * 2.2;
        } else if (e.kind === 'buff') {
          if (target) score += ((e.attack || 0) * 0.8 + (e.defense || 0) * 0.7);
        } else if (e.kind === 'buffAll') {
          score += game.allUnits(ai).length * ((e.attack || 0) * 0.7 + (e.defense || 0) * 0.6);
        } else if (e.kind === 'addKeyword') {
          if (target) score += e.keyword === 'taunt' ? 1.3 : 0.5;
        } else if (e.kind === 'summon') {
          var free = game.getDeployTargets(cardUid).length;
          var slots = game.state.players[ai].support.filter(function (x) { return !x; }).length;
          score += Math.min(e.count || 1, slots) * 1.7;
        }
      });
      score -= d.cost * 0.55;
      if (!best || score > best.score) {
        best = { score: score, cardUid: cardUid, targetUid: target ? target.uid : null, def: d };
      }
    });
    return best;
  }

  function chooseOrder(game, ai) {
    var p = game.state.players[ai];
    var best = null;
    p.hand.forEach(function (c) {
      var d = game.getCardDef(c.defId);
      if (!d || d.kind !== 'order') return;
      var s = orderScore(game, ai, c.uid);
      if (s && (!best || s.score > best.score)) best = s;
    });
    return best && best.score > 0.4 ? best : null;
  }

  function deployUnitValue(game, ai, d, zone) {
    var v = d.attack * 1.15 + d.defense * 0.95;
    (d.keywords || []).forEach(function (k) {
      if (k === 'charge') v += 1.3;
      if (k === 'taunt') v += 1.0;
      if (k === 'bombard') v += 0.8;
      if (k === 'stealth') v += 0.8;
      if (k === 'rail') v += 0.7;
      if (k === 'guerrilla') v += 0.5;
      if (k === 'mountain') v += 0.5;
      if (k === 'puppet') v -= 0.4;
    });
    v -= d.cost * 0.45;
    if (!game.allUnits(ai).length) v += 1.2;
    if (zone === 'guard') v += 1.0;
    if (zone === 'front') v += 0.8;
    return v;
  }

  function chooseDeploy(game, ai) {
    var p = game.state.players[ai];
    var guardEmpty = !p.support[0];
    var best = null;
    p.hand.forEach(function (c) {
      var d = game.getCardDef(c.defId);
      if (!d || d.kind !== 'unit') return;
      var play = game.getPlayability(c.uid);
      if (!play.ok) return;
      var targets = game.getDeployTargets(c.uid);
      // 优先警戒区：如果警戒区空，先放一个高生命单位。
      if (guardEmpty) {
        var supportTarget = targets.find(function (t) { return t.zone === 'support' && t.slot === 0; });
        if (supportTarget) {
          var gv = deployUnitValue(game, ai, d, 'guard');
          if (!best || gv > best.value) {
            best = { value: gv, cardUid: c.uid, def: d, zone: 'support', slot: 0 };
          }
          return;
        }
      }
      targets.forEach(function (t) {
        if (t.zone === 'support' && t.slot === 0) return;
        var v = deployUnitValue(game, ai, d, t.zone);
        if (t.zone === 'front' && d.keywords && d.keywords.indexOf('charge') !== -1) v += 0.8;
        if (!best || v > best.value) {
          best = { value: v, cardUid: c.uid, def: d, zone: t.zone, slot: t.slot, lane: t.lane };
        }
      });
    });
    return best;
  }

  function choosePush(game, ai) {
    var p = game.state.players[ai];
    var best = null;
    game.allUnits(ai).forEach(function (unit) {
      if (unit.zone !== 'support' || !unit.ready) return;
      if (unit.slot === 0) return; // 警戒区守军留在后防
      var lanes = game.getPushTargets(unit.uid);
      if (!lanes.length) return;
      var d = def(game, unit);
      var score = unitValue(game, unit) * 0.5;
      if (kw(game, unit, 'rail')) {
        lanes.forEach(function (lane) {
          if (game.state.lanes[lane].terrain === 'railway') score += 3;
        });
      }
      if (kw(game, unit, 'taunt')) score += 1;
      if (unit.slot === 0) score -= 4; // 不要轻易把警戒区守军调走
      var lane = lanes[0];
      var railLane = lanes.find(function (l) { return game.state.lanes[l].terrain === 'railway'; });
      if (kw(game, unit, 'rail') && railLane != null) lane = railLane;
      if (!best || score > best.score) {
        best = { unitUid: unit.uid, lane: lane, score: score };
      }
    });
    return best;
  }

  async function hook(hooks, name, payload) {
    if (hooks && typeof hooks[name] === 'function') await hooks[name](payload);
  }

  async function perform(game, ai, action, hooks) {
    await hook(hooks, 'beforeAction', action);
    var result;
    if (action.type === 'playCard') {
      result = game.playCard(action.cardUid, {
        targetUid: action.targetUid || undefined,
        zone: action.zone,
        slot: action.slot,
        lane: action.lane
      });
    } else if (action.type === 'push') {
      result = game.pushUnit(action.unitUid, action.lane);
    } else if (action.type === 'attack') {
      result = game.attack(action.unitUid, { kind: action.targetKind, uid: action.targetUid });
    } else {
      result = { ok: false, reason: 'unknown action' };
    }
    if (result && result.ok) await hook(hooks, 'afterAction', { action: action, result: result, game: game });
    return result;
  }

  async function playOrders(game, ai, hooks) {
    var safety = 0;
    while (safety++ < 8) {
      if (game.state.phase !== 'playing' || game.state.active !== ai) break;
      var best = chooseOrder(game, ai);
      if (!best) break;
      var action = {
        type: 'playCard', cardUid: best.cardUid, targetUid: best.targetUid,
        source: 'ai', cardName: best.def.name
      };
      var result = await perform(game, ai, action, hooks);
      if (!result || !result.ok) break;
    }
  }

  async function playUnits(game, ai, hooks) {
    var safety = 0;
    while (safety++ < 6) {
      if (game.state.phase !== 'playing' || game.state.active !== ai) break;
      var best = chooseDeploy(game, ai);
      if (!best || best.value < 0.5) break;
      var action = {
        type: 'playCard', cardUid: best.cardUid, zone: best.zone,
        slot: best.slot, lane: best.lane, source: 'ai', cardName: best.def.name
      };
      var result = await perform(game, ai, action, hooks);
      if (!result || !result.ok) break;
    }
  }

  async function attackRound(game, ai, hooks) {
    var safety = 0;
    while (safety++ < 20) {
      if (game.state.phase !== 'playing' || game.state.active !== ai) break;
      var best = chooseAttack(game, ai);
      if (!best || best.score < 0.3) break;
      var action = {
        type: 'attack', unitUid: best.unitUid, targetKind: best.kind,
        targetUid: best.targetUid, source: 'ai'
      };
      var result = await perform(game, ai, action, hooks);
      if (!result || !result.ok) break;
    }
  }

  async function pushRound(game, ai, hooks) {
    var safety = 0;
    var moved = 0;
    while (safety++ < 6) {
      if (game.state.phase !== 'playing' || game.state.active !== ai) break;
      // 若前线已经有足够的压力，减少推进。
      var frontCount = game.allUnits(ai).filter(function (u) { return u.zone === 'front'; }).length;
      if (frontCount >= 4) break;
      var best = choosePush(game, ai);
      if (!best || best.score < 0.3) break;
      var action = { type: 'push', unitUid: best.unitUid, lane: best.lane, source: 'ai' };
      var result = await perform(game, ai, action, hooks);
      if (!result || !result.ok) break;
      moved += 1;
      if (moved >= 3) break;
    }
  }

  async function runTurn(game, hooks) {
    if (!game || !game.state || game.state.phase !== 'playing') return { ok: false, reason: '对局不在进行中。' };
    var ai = game.state.active;
    await hook(hooks, 'beforeTurn', { player: ai, game: game });
    if (hooks && hooks.wait) await hooks.wait(260);

    // 1. 先补警戒区，并尝试打出手牌。
    await playUnits(game, ai, hooks);
    if (game.state.phase !== 'playing' || game.state.active !== ai) {
      return { ok: true, ended: true };
    }

    // 2. 战斗；有铁路推进后再补一轮攻击。
    await attackRound(game, ai, hooks);
    if (game.state.phase !== 'playing' || game.state.active !== ai) {
      return { ok: true, ended: true };
    }
    await pushRound(game, ai, hooks);
    if (game.state.phase !== 'playing' || game.state.active !== ai) {
      return { ok: true, ended: true };
    }
    await attackRound(game, ai, hooks);
    if (game.state.phase !== 'playing' || game.state.active !== ai) {
      return { ok: true, ended: true };
    }

    // 3. 再使用指令/单位，然后最终攻击。
    await playOrders(game, ai, hooks);
    await playUnits(game, ai, hooks);
    await attackRound(game, ai, hooks);

    if (game.state.phase === 'playing' && game.state.active === ai) {
      var action = { type: 'endTurn', source: 'ai' };
      await hook(hooks, 'beforeAction', action);
      var result = game.endTurn();
      if (result && result.ok) await hook(hooks, 'afterAction', { action: action, result: result, game: game });
      await hook(hooks, 'afterTurn', { player: ai, game: game, turnEnded: true });
      return { ok: true, ended: true };
    }
    await hook(hooks, 'afterTurn', { player: ai, game: game, turnEnded: false });
    return { ok: true, ended: false };
  }

  return {
    runTurn: runTurn,
    sleep: delay,
    _chooseAttack: chooseAttack,
    _chooseOrder: chooseOrder,
    _chooseDeploy: chooseDeploy,
    _choosePush: choosePush
  };
});
