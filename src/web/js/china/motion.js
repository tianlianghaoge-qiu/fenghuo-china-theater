/* 烽火 · 中国战场 — 60FPS 动效层
 * 所有动态位移/跃迁/粒子/伤害数字都走 requestAnimationFrame，
 * 只改 transform / opacity，避免触发布局与重绘抖动。
 */
(function (root) {
  'use strict';

  var EASE = {
    linear: function (t) { return t; },
    outQuad: function (t) { return 1 - (1 - t) * (1 - t); },
    outCubic: function (t) { var p = 1 - t; return 1 - p * p * p; },
    inOutCubic: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    outQuint: function (t) { return 1 - Math.pow(1 - t, 5); },
    outBack: function (t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    outElastic: function (t) {
      if (t === 0 || t === 1) return t;
      return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1;
    }
  };

  var Motion = {
    fps: 60,
    quality: 'high',
    reduced: false,
    active: 0
  };

  var raf = root.requestAnimationFrame ? root.requestAnimationFrame.bind(root) : function (fn) { return setTimeout(function () { fn(performance.now()); }, 16); };
  var caf = root.cancelAnimationFrame ? root.cancelAnimationFrame.bind(root) : clearTimeout;
  var frameCount = 0;
  var frameMark = performance.now();
  var fxCanvas = null;
  var fxCtx = null;
  var dpr = 1;
  var particles = [];
  var particleLoop = 0;
  var lastParticleTime = 0;

  function now() { return performance.now(); }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  function measure() {
    if (Motion.reduced) return 0;
    var dprCap = Math.min(2, root.devicePixelRatio || 1);
    if (dpr !== dprCap) {
      dpr = dprCap;
      if (fxCanvas) {
        fxCanvas.width = Math.floor(root.innerWidth * dpr);
        fxCanvas.height = Math.floor(root.innerHeight * dpr);
        fxCanvas.style.width = root.innerWidth + 'px';
        fxCanvas.style.height = root.innerHeight + 'px';
      }
    }
    return dpr;
  }

  function ensureCanvas() {
    if (fxCanvas) return fxCanvas;
    fxCanvas = document.createElement('canvas');
    fxCanvas.id = 'china-fx-canvas';
    fxCanvas.setAttribute('aria-hidden', 'true');
    fxCanvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9000;';
    document.body.appendChild(fxCanvas);
    fxCtx = fxCanvas.getContext('2d', { alpha: true });
    measure();
    root.addEventListener('resize', measure);
    return fxCanvas;
  }

  function tween(options) {
    var duration = Math.max(0, options.duration == null ? 320 : options.duration);
    var easing = typeof options.easing === 'function' ? options.easing : (EASE[options.easing] || EASE.outCubic);
    var delay = options.delay || 0;
    var update = options.update || function () {};
    var done = options.done;
    var cancelled = false;
    var start = now() + delay;
    var resolvePromise;
    var promise = new Promise(function (resolve) { resolvePromise = resolve; });
    Motion.active++;
    var id = 0;
    function cancel() {
      if (cancelled) return;
      cancelled = true;
      if (id) caf(id);
      Motion.active = Math.max(0, Motion.active - 1);
      resolvePromise(false);
    }
    function frame(t) {
      if (cancelled) return;
      if (t < start) { id = raf(frame); return; }
      var raw = duration === 0 ? 1 : clamp((t - start) / duration, 0, 1);
      var eased = easing(raw);
      try { update(eased, raw); } catch (e) { console.error(e); }
      if (raw < 1) {
        id = raf(frame);
      } else {
        cancelled = true;
        Motion.active = Math.max(0, Motion.active - 1);
        if (done) { try { done(); } catch (e2) { console.error(e2); } }
        resolvePromise(true);
      }
    }
    id = raf(frame);
    return { promise: promise, cancel: cancel };
  }

  function animate(el, props, options) {
    options = options || {};
    if (!el) return Promise.resolve();
    var from = {
      x: 0, y: 0, scale: 1, rotate: 0, opacity: 1
    };
    var style = el.style;
    style.transformOrigin = options.origin || '50% 50%';
    style.willChange = 'transform, opacity';
    var startOpacity = style.opacity === '' ? 1 : parseFloat(style.opacity);
    return tween({
      duration: options.duration == null ? 300 : options.duration,
      delay: options.delay || 0,
      easing: options.easing || 'outCubic',
      update: function (e) {
        var x = from.x + ((props.x || 0) - from.x) * e;
        var y = from.y + ((props.y || 0) - from.y) * e;
        var scale = from.scale + ((props.scale == null ? 1 : props.scale) - from.scale) * e;
        var rotate = from.rotate + ((props.rotate || 0) - from.rotate) * e;
        var opacity = startOpacity + ((props.opacity == null ? startOpacity : props.opacity) - startOpacity) * e;
        style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0) scale(' + scale.toFixed(3) + ') rotate(' + rotate.toFixed(2) + 'deg)';
        style.opacity = opacity.toFixed(3);
      }
    }).promise;
  }

  function rectOf(el) {
    if (!el) return null;
    var r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  }

  function makeGhost(sourceEl, rect, className) {
    if (!rect || !sourceEl) return null;
    var ghost = sourceEl.cloneNode(true);
    ghost.removeAttribute('data-action');
    ghost.removeAttribute('data-card-uid');
    ghost.removeAttribute('data-unit-uid');
    ghost.removeAttribute('data-info-card');
    ghost.removeAttribute('data-info-unit');
    ghost.removeAttribute('data-tip');
    ghost.removeAttribute('tabindex');
    ghost.classList.add('motion-ghost');
    if (className) ghost.classList.add(className);
    ghost.style.position = 'fixed';
    ghost.style.left = rect.left + 'px';
    ghost.style.top = rect.top + 'px';
    ghost.style.width = rect.width + 'px';
    ghost.style.height = rect.height + 'px';
    ghost.style.margin = '0';
    ghost.style.zIndex = '9200';
    ghost.style.pointerEvents = 'none';
    ghost.style.transformOrigin = '50% 50%';
    ghost.style.willChange = 'transform, opacity';
    document.body.appendChild(ghost);
    return ghost;
  }

  function flyCard(sourceEl, targetEl, options) {
    options = options || {};
    if (Motion.reduced || !sourceEl) return Promise.resolve();
    measure();
    var from = rectOf(sourceEl);
    var to = targetEl ? rectOf(targetEl) : { cx: root.innerWidth / 2, cy: root.innerHeight * 0.43, width: 110, height: 120, left: root.innerWidth / 2 - 55, top: root.innerHeight * 0.43 - 60 };
    if (!from) return Promise.resolve();
    var ghost = makeGhost(sourceEl, from, 'motion-flying-card');
    if (!ghost) return Promise.resolve();
    sourceEl.classList.add('is-flying');
    sourceEl.style.opacity = '0';
    if (targetEl) targetEl.classList.add('is-receiving');
    var dx = to.cx - from.cx;
    var dy = to.cy - from.cy;
    var arc = Math.max(50, Math.min(180, Math.abs(dx) * 0.18 + 60));
    var midX = from.cx + dx * 0.5;
    var midY = Math.min(from.cy, to.cy) - arc;
    var scale = clamp(to.width / Math.max(1, from.width), 0.72, 1.35);
    var rotate = options.rotate == null ? (dx > 0 ? 4.5 : -4.5) : options.rotate;
    var duration = options.duration == null ? (Motion.quality === 'low' ? 220 : 360) : options.duration;
    var start = now();
    var promise = new Promise(function (resolve) {
      function frame(t) {
        var raw = clamp((t - start) / duration, 0, 1);
        var e = EASE.inOutCubic(raw);
        var bx = (1 - e) * (1 - e) * from.cx + 2 * (1 - e) * e * midX + e * e * to.cx;
        var by = (1 - e) * (1 - e) * from.cy + 2 * (1 - e) * e * midY + e * e * to.cy;
        var sc = 1 + (scale - 1) * e;
        ghost.style.transform = 'translate3d(' + (bx - from.cx).toFixed(2) + 'px,' + (by - from.cy).toFixed(2) + 'px,0) scale(' + sc.toFixed(3) + ') rotate(' + (rotate * (1 - e)).toFixed(2) + 'deg)';
        ghost.style.opacity = '1';
        if (raw < 1) {
          raf(frame);
        } else {
          if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
          if (targetEl) targetEl.classList.remove('is-receiving');
          // 等 UI 渲染新卡后再移除手牌，避免旧牌闪回。
          sourceEl.style.opacity = '0';
          resolve();
        }
      }
      raf(frame);
    });
    return promise;
  }

  function lunge(attackerEl, targetEl, options) {
    options = options || {};
    if (Motion.reduced || !attackerEl) return Promise.resolve();
    var from = rectOf(attackerEl);
    var to = rectOf(targetEl);
    if (!from || !to) { if (attackerEl) attackerEl.classList.add('is-lunging'); return new Promise(function (r) { setTimeout(r, 160); }); }
    var ghost = makeGhost(attackerEl, from, 'motion-lunging-card');
    if (!ghost) return Promise.resolve();
    attackerEl.classList.add('is-lunging');
    var dx = (to.cx - from.cx) * 0.74;
    var dy = (to.cy - from.cy) * 0.74;
    var angle = Math.atan2(dy, dx) * 180 / Math.PI;
    var duration = options.duration == null ? 190 : options.duration;
    var start = now();
    return new Promise(function (resolve) {
      function frame(t) {
        var raw = clamp((t - start) / duration, 0, 1);
        var e = EASE.outQuint(Math.min(1, raw * 1.7));
        ghost.style.transform = 'translate3d(' + (dx * e).toFixed(2) + 'px,' + (dy * e).toFixed(2) + 'px,0) scale(' + (1 + 0.06 * e).toFixed(3) + ') rotate(' + (angle > 0 ? 2 : -2 * e).toFixed(2) + 'deg)';
        ghost.style.opacity = (1 - Math.max(0, raw - 0.72) * 2.4).toFixed(3);
        if (raw < 1) raf(frame);
        else {
          if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
          resolve();
        }
      }
      raf(frame);
    });
  }

  function addRing(x, y, options) {
    options = options || {};
    if (Motion.reduced) return;
    var ring = document.createElement('div');
    ring.className = 'motion-ring ' + (options.className || '');
    ring.style.position = 'fixed';
    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    ring.style.width = (options.size || 20) + 'px';
    ring.style.height = (options.size || 20) + 'px';
    ring.style.marginLeft = -(options.size || 20) / 2 + 'px';
    ring.style.marginTop = -(options.size || 20) / 2 + 'px';
    ring.style.borderColor = options.color || 'rgba(255, 213, 143, .9)';
    ring.style.background = options.fill || 'transparent';
    ring.style.zIndex = '9100';
    ring.style.pointerEvents = 'none';
    document.body.appendChild(ring);
    var scale = options.scale || 3.1;
    tween({
      duration: options.duration || 420,
      easing: 'outCubic',
      update: function (e) {
        ring.style.transform = 'scale(' + (1 + (scale - 1) * e).toFixed(3) + ')';
        ring.style.opacity = (1 - e).toFixed(3);
      },
      done: function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }
    });
  }

  function floatText(text, x, y, options) {
    options = options || {};
    if (Motion.reduced) return;
    var el = document.createElement('div');
    el.className = 'motion-float ' + (options.className || '');
    el.textContent = text;
    el.style.position = 'fixed';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.zIndex = '9300';
    el.style.pointerEvents = 'none';
    document.body.appendChild(el);
    tween({
      duration: options.duration || 900,
      easing: 'outCubic',
      update: function (e) {
        el.style.transform = 'translate3d(-50%, ' + (-8 - 42 * e).toFixed(1) + 'px, 0) scale(' + (1 + 0.15 * e).toFixed(3) + ')';
        el.style.opacity = (e < 0.72 ? 1 : (1 - (e - 0.72) / 0.28)).toFixed(3);
      },
      done: function () { if (el.parentNode) el.parentNode.removeChild(el); }
    });
  }

  function spawnParticle(x, y, config) {
    particles.push({
      x: x, y: y,
      vx: config.vx, vy: config.vy,
      life: config.life || 1,
      maxLife: config.life || 1,
      size: config.size || 2,
      color: config.color || '255,210,150',
      gravity: config.gravity == null ? 0.05 : config.gravity,
      drag: config.drag == null ? 0.975 : config.drag,
      shape: config.shape || 'spark',
      glow: config.glow == null ? 1 : config.glow
    });
  }

  function impact(x, y, type, options) {
    options = options || {};
    if (Motion.reduced || Motion.quality === 'low') {
      addRing(x, y, { size: 18, color: type === 'hq' ? 'rgba(228,100,78,.9)' : 'rgba(255,208,135,.85)' });
      return;
    }
    ensureCanvas();
    var count = options.count || (type === 'hq' ? 46 : 26);
    if (Motion.quality === 'standard') count = Math.floor(count * 0.7);
    var palette = type === 'hq' ? ['235,96,69', '255,164,96', '255,220,160'] :
      type === 'deploy' ? ['206,185,139', '164,140,99', '238,219,169'] :
        type === 'order' ? ['238,196,103', '255,229,173', '175,120,255'] :
          ['255,224,168', '240,146,67', '255,255,225'];
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var speed = 1.2 + Math.random() * (type === 'hq' ? 7 : 4.4);
      spawnParticle(x, y, {
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - (type === 'deploy' ? 0.8 : 0.2),
        life: 0.5 + Math.random() * 0.75,
        size: 1 + Math.random() * (type === 'hq' ? 3.2 : 2.2),
        color: palette[i % palette.length],
        gravity: type === 'deploy' ? -0.006 : 0.09,
        drag: 0.965,
        shape: i % 4 === 0 ? 'line' : 'spark'
      });
    }
    addRing(x, y, {
      size: type === 'hq' ? 22 : 16,
      color: type === 'hq' ? 'rgba(228,100,78,.85)' : 'rgba(255,211,142,.8)',
      scale: type === 'hq' ? 4.6 : 3.2
    });
    startParticles();
  }

  function startParticles() {
    if (particleLoop) return;
    lastParticleTime = now();
    function frame(t) {
      particleLoop = 0;
      var dt = Math.min(40, t - lastParticleTime) / 16.667;
      lastParticleTime = t;
      if (!fxCtx) return;
      fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fxCtx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      fxCtx.globalCompositeOperation = 'lighter';
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life -= 0.016 * dt;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        p.vy += p.gravity * dt;
        p.vx *= Math.pow(p.drag, dt);
        p.vy *= Math.pow(p.drag, dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        var alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
        fxCtx.globalAlpha = alpha;
        fxCtx.fillStyle = 'rgba(' + p.color + ',' + alpha.toFixed(3) + ')';
        if (p.shape === 'line') {
          fxCtx.strokeStyle = 'rgba(' + p.color + ',' + alpha.toFixed(3) + ')';
          fxCtx.lineWidth = p.size;
          fxCtx.beginPath();
          fxCtx.moveTo(p.x, p.y);
          fxCtx.lineTo(p.x - p.vx * 2.4, p.y - p.vy * 2.4);
          fxCtx.stroke();
        } else {
          fxCtx.beginPath();
          fxCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          fxCtx.fill();
        }
      }
      fxCtx.globalAlpha = 1;
      fxCtx.globalCompositeOperation = 'source-over';
      if (particles.length) particleLoop = raf(frame);
      else if (fxCtx) fxCtx.clearRect(0, 0, root.innerWidth, root.innerHeight);
    }
    particleLoop = raf(frame);
  }

  function screenShake(intensity) {
    if (Motion.reduced || Motion.quality === 'low') return;
    var target = document.querySelector('.china-battle') || document.querySelector('#china-app');
    if (!target) return;
    target.style.setProperty('--shake-power', (intensity == null ? 1 : intensity).toFixed(2));
    target.classList.remove('motion-shake');
    void target.offsetWidth;
    target.classList.add('motion-shake');
    setTimeout(function () { target.classList.remove('motion-shake'); target.style.removeProperty('--shake-power'); }, 360);
  }

  function reveal(el, options) {
    if (!el || Motion.reduced) return Promise.resolve();
    options = options || {};
    el.classList.add('motion-reveal');
    el.style.willChange = 'transform, opacity';
    // 必须在首次绘制前隐藏，否则新卡会先完整闪现一帧再开始 reveal。
    el.style.transform = 'translate3d(0,' + (options.y == null ? 12 : options.y) + 'px,0) scale(.94)';
    el.style.opacity = '0';
    return tween({
      duration: options.duration || 300,
      easing: 'outBack',
      update: function (e) {
        el.style.transform = 'translate3d(0,' + ((1 - e) * (options.y == null ? 12 : options.y)).toFixed(2) + 'px,0) scale(' + (0.94 + 0.06 * e).toFixed(3) + ')';
        el.style.opacity = e.toFixed(3);
      },
      done: function () {
        el.style.transform = '';
        el.style.opacity = '';
        el.style.willChange = '';
        el.classList.remove('motion-reveal');
        el.classList.add('motion-revealed');
        setTimeout(function () { el.classList.remove('motion-revealed'); }, 320);
      }
    }).promise;
  }

  function dealHand(cards, options) {
    if (!cards || !cards.length) return;
    options = options || {};
    var list = Array.prototype.slice.call(cards);
    var stagger = options.stagger || 32;
    if (Motion.reduced) {
      list.forEach(function (el, i) {
        if (!el || !options.onDeal) return;
        setTimeout(function () { options.onDeal(el, i); }, i * Math.min(stagger, 80));
      });
      return;
    }
    var distance = options.distance == null ? 150 : options.distance;
    // 从右侧滑入；调用方把 list 逆序传入，即最右边一张先落位。
    var startX = options.from === 'left' ? -distance : distance;
    list.forEach(function (el, i) {
      if (!el) return;
      var at = i * stagger;
      el.classList.add('motion-dealt');
      el.style.willChange = 'transform, opacity';
      // 先隐藏并放到右侧，等自己的延迟到点后再滑入。
      el.style.transform = 'translate3d(' + startX.toFixed(2) + 'px,12px,0) rotate(2.5deg) scale(.94)';
      el.style.opacity = '0';
      if (options.onDeal) setTimeout(function () { options.onDeal(el, i); }, at);
      tween({
        duration: options.duration || 420,
        delay: at,
        easing: 'outBack',
        update: function (e) {
          var dx = (1 - e) * startX;
          var dy = (1 - e) * 12;
          var rot = (1 - e) * 2.5;
          el.style.transform = 'translate3d(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px,0) rotate(' + rot.toFixed(2) + 'deg) scale(' + (0.94 + 0.06 * e).toFixed(3) + ')';
          el.style.opacity = Math.min(1, 0.08 + e * 1.2).toFixed(3);
        },
        done: function () {
          el.style.transform = '';
          el.style.opacity = '';
          el.style.willChange = '';
          el.classList.remove('motion-dealt');
        }
      });
    });
  }

  function attachTilt(rootEl) {
    var target = rootEl || document;
    var pending = null;
    function onMove(e) {
      var card = e.target && e.target.closest ? e.target.closest('.hand-card, .china-front-card, .unit-card') : null;
      if (!card) return;
      if (Motion.reduced || Motion.quality === 'low') return;
      if (pending) cancelAnimationFrame(pending);
      pending = raf(function () {
        pending = null;
        var r = card.getBoundingClientRect();
        var mx = clamp((e.clientX - r.left) / r.width, 0, 1) * 100;
        var my = clamp((e.clientY - r.top) / r.height, 0, 1) * 100;
        card.style.setProperty('--mx', mx.toFixed(1) + '%');
        card.style.setProperty('--my', my.toFixed(1) + '%');
        card.style.setProperty('--tiltx', ((my - 50) * -0.05).toFixed(2) + 'deg');
        card.style.setProperty('--tilty', ((mx - 50) * 0.06).toFixed(2) + 'deg');
        card.classList.add('is-hovering');
      });
    }
    function onOut(e) {
      var card = e.target && e.target.closest ? e.target.closest('.hand-card, .china-front-card, .unit-card') : null;
      if (!card) return;
      var related = e.relatedTarget;
      if (related && related.closest && related.closest('.hand-card, .china-front-card, .unit-card') === card) return;
      card.classList.remove('is-hovering');
      card.style.removeProperty('--mx');
      card.style.removeProperty('--my');
      card.style.removeProperty('--tiltx');
      card.style.removeProperty('--tilty');
    }
    target.addEventListener('pointermove', onMove, { passive: true });
    target.addEventListener('pointerout', onOut, { passive: true });
  }

  function init() {
    try {
      Motion.reduced = localStorage.getItem('frontline.china.reduceMotion') === '1';
      var q = localStorage.getItem('frontline.china.motionQuality');
      if (q === 'high' || q === 'standard' || q === 'low') Motion.quality = q;
    } catch (e) { Motion.reduced = false; }
    if (Motion.reduced) document.documentElement.classList.add('reduce-motion');
    attachTilt(document);
    function meter(t) {
      frameCount++;
      if (t - frameMark >= 500) {
        Motion.fps = Math.round(frameCount * 1000 / (t - frameMark));
        frameCount = 0;
        frameMark = t;
      }
      raf(meter);
    }
    raf(meter);
    ensureCanvas();
  }

  Motion.tween = tween;
  Motion.animate = animate;
  Motion.flyCard = flyCard;
  Motion.lunge = lunge;
  Motion.impact = impact;
  Motion.ring = addRing;
  Motion.floatText = floatText;
  Motion.shake = screenShake;
  Motion.reveal = reveal;
  Motion.dealHand = dealHand;
  Motion.attachTilt = attachTilt;
  Motion.setQuality = function (q) {
    Motion.quality = q;
    try { localStorage.setItem('frontline.china.motionQuality', q); } catch (e) { /* ignore */ }
  };
  Motion.setReduced = function (v) {
    Motion.reduced = !!v;
    document.documentElement.classList.toggle('reduce-motion', Motion.reduced);
    try { localStorage.setItem('frontline.china.reduceMotion', Motion.reduced ? '1' : '0'); } catch (e) { /* ignore */ }
  };
  Motion.getFps = function () { return Motion.fps; };
  Motion.isReduced = function () { return Motion.reduced; };
  Motion.init = init;
  Motion.EASE = EASE;

  root.ChinaMotion = Motion;
})(typeof globalThis !== 'undefined' ? globalThis : window);
