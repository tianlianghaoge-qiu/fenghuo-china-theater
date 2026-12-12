/* 烽火 · 中国战场 — 现实卡牌拟音
 * 使用 CC0 卡牌 Foley 采样：洗牌、发牌、抽牌、翻牌、落桌、滑牌。
 * 采样经过本地化，路径 assets/audio；Web Audio 负责音量、声像、混响与分析。
 * 不包含枪炮/引擎合成音，动作反馈全部来自真实卡牌拟音。
 */
(function (root) {
  'use strict';

  var Audio = {
    ctx: null,
    master: null,
    compressor: null,
    dry: null,
    wet: null,
    convolver: null,
    analyser: null,
    analyserData: null,
    buffers: {},
    elements: {},
    loading: {},
    base: 'assets/audio/',
    muted: false,
    voice: false,
    volume: 0.78,
    voiceVolume: 0.5,
    last: {},
    unlocked: false,
    ready: false
  };

  var FILES = {
    shuffle: 'shuffle_long.mp3',
    shuffleShort: 'shuffle.mp3',
    deal: 'deal.mp3',
    play: 'play.mp3',
    slide: 'slide.mp3',
    place: 'place_sharp.mp3'
  };

  function now() { return Audio.ctx ? Audio.ctx.currentTime : 0; }

  function loadPrefs() {
    try {
      var m = localStorage.getItem('frontline.china.audioMuted');
      var v = localStorage.getItem('frontline.china.audioVoice');
      var vol = localStorage.getItem('frontline.china.audioVolume');
      if (m === '1') Audio.muted = true;
      if (v === '1') Audio.voice = true;
      if (vol != null) Audio.volume = Math.max(0, Math.min(1, parseFloat(vol)));
    } catch (e) { /* ignore */ }
  }

  function persist() {
    try {
      localStorage.setItem('frontline.china.audioMuted', Audio.muted ? '1' : '0');
      localStorage.setItem('frontline.china.audioVoice', Audio.voice ? '1' : '0');
      localStorage.setItem('frontline.china.audioVolume', String(Audio.volume));
    } catch (e) { /* ignore */ }
  }

  function makeImpulse(duration, decay) {
    var rate = Audio.ctx.sampleRate;
    var len = Math.max(1, Math.floor(rate * duration));
    var buffer = Audio.ctx.createBuffer(2, len, rate);
    for (var c = 0; c < 2; c++) {
      var data = buffer.getChannelData(c);
      for (var i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buffer;
  }

  function init() {
    if (Audio.ctx) return Audio.ctx;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try {
      Audio.ctx = new AC();
      Audio.master = Audio.ctx.createGain();
      Audio.master.gain.value = Audio.muted ? 0 : Audio.volume;
      Audio.compressor = Audio.ctx.createDynamicsCompressor();
      Audio.compressor.threshold.value = -20;
      Audio.compressor.knee.value = 22;
      Audio.compressor.ratio.value = 4;
      Audio.compressor.attack.value = 0.004;
      Audio.compressor.release.value = 0.2;
      Audio.dry = Audio.ctx.createGain();
      Audio.dry.gain.value = 0.94;
      Audio.wet = Audio.ctx.createGain();
      Audio.wet.gain.value = 0.14;
      Audio.convolver = Audio.ctx.createConvolver();
      Audio.convolver.buffer = makeImpulse(0.5, 3);
      Audio.dry.connect(Audio.master);
      Audio.wet.connect(Audio.convolver);
      Audio.convolver.connect(Audio.master);
      Audio.master.connect(Audio.compressor);
      Audio.compressor.connect(Audio.ctx.destination);
      Audio.analyser = Audio.ctx.createAnalyser();
      Audio.analyser.fftSize = 256;
      Audio.analyserData = new Uint8Array(Audio.analyser.fftSize);
      Audio.master.connect(Audio.analyser);
      loadPrefs();
      loadSamples();
      return Audio.ctx;
    } catch (e) {
      console.warn('ChinaAudio init failed', e);
      return null;
    }
  }

  function assetUrl(file) {
    return new URL(Audio.base + file, root.location.href).href;
  }

  function loadSamples() {
    Object.keys(FILES).forEach(function (name) {
      if (Audio.buffers[name] || Audio.elements[name] || Audio.loading[name]) return;
      var url = assetUrl(FILES[name]);
      var p = fetch(url, { cache: 'force-cache' })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.arrayBuffer();
        })
        .then(function (array) {
          return new Promise(function (resolve, reject) {
            Audio.ctx.decodeAudioData(array, resolve, reject);
          });
        })
        .then(function (buffer) {
          Audio.buffers[name] = buffer;
          Audio.ready = true;
        })
        .catch(function () {
          // file:// 下 fetch 可能被限制，退回 HTMLAudio。
          try {
            var el = new Audio(assetUrl(FILES[name]));
            el.preload = 'auto';
            el.crossOrigin = 'anonymous';
            Audio.elements[name] = el;
            Audio.ready = true;
          } catch (e) { /* ignore */ }
        });
      Audio.loading[name] = p;
    });
  }

  function chain(node, pan, send) {
    var out = node;
    if (pan != null && Audio.ctx.createStereoPanner) {
      var p = Audio.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      out.connect(p);
      out = p;
    }
    out.connect(Audio.dry);
    if (send !== false) {
      var sendGain = Audio.ctx.createGain();
      sendGain.gain.value = 0.1;
      out.connect(sendGain);
      sendGain.connect(Audio.wet);
    }
  }

  function playBuffer(name, opts) {
    opts = opts || {};
    var buf = Audio.buffers[name];
    if (!buf) return false;
    var t = now() + (opts.delay || 0);
    var rate = Math.max(0.55, Math.min(1.5, opts.rate || 1));
    var dur = Math.min(buf.duration, opts.duration || buf.duration);
    var src = Audio.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    src.detune.value = opts.detune || 0;
    var gain = Audio.ctx.createGain();
    var vol = Math.max(0.001, opts.volume == null ? 0.7 : opts.volume);
    var attack = Math.min(0.025, dur * 0.15);
    var release = Math.min(0.12, dur * 0.3);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + attack);
    gain.gain.setValueAtTime(vol, t + Math.max(attack + 0.01, dur - release));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(gain);
    chain(gain, opts.pan, opts.send);
    src.start(t, Math.min(opts.offset || 0, Math.max(0, buf.duration - 0.02)), dur);
    return true;
  }

  function playElement(name, opts) {
    opts = opts || {};
    var base = Audio.elements[name];
    if (!base) return false;
    try {
      var el = base.cloneNode(true);
      el.volume = Math.max(0, Math.min(1, (opts.volume == null ? 0.7 : opts.volume) * (Audio.muted ? 0 : 1)));
      el.playbackRate = Math.max(0.55, Math.min(1.5, opts.rate || 1));
      el.currentTime = 0;
      var p = el.play();
      if (p && p.catch) p.catch(function () {});
      el.addEventListener('ended', function () {
        el.removeAttribute('src');
        el.load && el.load();
      }, { once: true });
      return true;
    } catch (e) { return false; }
  }

  function sample(name, opts) {
    init();
    if (!Audio.ctx) return;
    if (Audio.ctx.state === 'suspended') Audio.ctx.resume();
    if (playBuffer(name, opts)) return;
    if (playElement(name, opts)) return;
    var pending = Audio.loading[name];
    if (pending) {
      pending.then(function () {
        if (!playBuffer(name, opts)) playElement(name, opts);
      });
    }
  }

  function throttle(key, ms) {
    var t = Date.now();
    if (Audio.last[key] && t - Audio.last[key] < (ms || 18)) return false;
    Audio.last[key] = t;
    return true;
  }

  function play(name, opts) {
    opts = opts || {};
    if (Audio.muted) return;
    switch (name) {
      case 'shuffle':
        sample('shuffle', { volume: 0.55, rate: 1.0, duration: 1.4 });
        break;
      case 'draw':
        if (!throttle('draw', 30)) return;
        sample('deal', { volume: 0.48, rate: 1.02, duration: 0.65, pan: opts.pan });
        break;
      case 'deal':
        sample('deal', { volume: 0.5, rate: 1.0, duration: 0.6, pan: opts.pan });
        break;
      case 'select':
        sample('slide', { volume: 0.2, rate: 1.04, duration: 0.22, send: false });
        break;
      case 'click':
        sample('slide', { volume: 0.16, rate: 1.12, duration: 0.16, send: false });
        break;
      case 'hover':
        break;
      case 'play':
      case 'deploy':
        sample('play', { volume: 0.62, rate: opts.rate || 0.98, duration: 0.45 });
        sample('place', { volume: 0.22, rate: 0.98, duration: 0.24, delay: 0.035 });
        break;
      case 'move':
      case 'order':
        sample('slide', { volume: 0.58, rate: opts.rate || 1.0, duration: 0.36 });
        sample('play', { volume: 0.3, rate: 1.04, duration: 0.3, delay: 0.025 });
        break;
      case 'attack':
        sample('slide', { volume: 0.62, rate: 1.12, duration: 0.3 });
        sample('place', { volume: 0.38, rate: 1.08, duration: 0.2, delay: 0.025 });
        break;
      case 'attack_armor':
        sample('slide', { volume: 0.68, rate: 0.86, duration: 0.42 });
        sample('place', { volume: 0.32, rate: 0.84, duration: 0.28, delay: 0.04 });
        break;
      case 'attack_artillery':
        sample('shuffleShort', { volume: 0.55, rate: 0.8, duration: 0.4 });
        sample('place', { volume: 0.45, rate: 0.78, duration: 0.3, delay: 0.06 });
        break;
      case 'hit':
        if (!throttle('hit', 22)) return;
        sample('place', { volume: 0.55, rate: 1.15, duration: 0.2 });
        break;
      case 'hq':
        sample('place', { volume: 0.75, rate: 0.7, duration: 0.4 });
        sample('shuffleShort', { volume: 0.45, rate: 0.7, duration: 0.6, delay: 0.02 });
        break;
      case 'death':
        sample('slide', { volume: 0.6, rate: 0.72, duration: 0.5 });
        sample('place', { volume: 0.28, rate: 0.65, duration: 0.3, delay: 0.06 });
        break;
      case 'heal':
      case 'buff':
        sample('play', { volume: 0.4, rate: 1.16, duration: 0.45 });
        break;
      case 'turn':
        sample('shuffleShort', { volume: 0.38, rate: 0.95, duration: 0.45 });
        sample('deal', { volume: 0.28, rate: 1.0, duration: 0.36, delay: 0.08 });
        break;
      case 'victory':
        sample('deal', { volume: 0.5, rate: 1.05, duration: 0.6 });
        sample('play', { volume: 0.36, rate: 1.1, duration: 0.4, delay: 0.18 });
        sample('place', { volume: 0.25, rate: 1.18, duration: 0.25, delay: 0.32 });
        break;
      case 'defeat':
        sample('slide', { volume: 0.45, rate: 0.65, duration: 0.7 });
        sample('place', { volume: 0.3, rate: 0.58, duration: 0.45, delay: 0.1 });
        break;
      case 'error':
        sample('place', { volume: 0.35, rate: 0.72, duration: 0.2 });
        break;
      default:
        sample('slide', { volume: 0.18, rate: 1.0, duration: 0.2, send: false });
    }
  }

  function card(def, phase, opts) {
    init();
    if (!def || Audio.muted) return;
    opts = opts || {};
    var rate = 1;
    var pan = opts.pan == null ? 0 : opts.pan;
    if (phase === 'play') {
      if (def.kind === 'order') {
        sample('play', { volume: 0.55, rate: 0.95, duration: 0.45, pan: pan });
        sample('slide', { volume: 0.42, rate: 1.0, duration: 0.3, delay: 0.03, pan: pan });
      } else {
        if (def.faction === 'japan') rate = 0.94;
        if (def.faction === 'soviet') rate = 0.9;
        sample('play', { volume: 0.65, rate: rate, duration: 0.5, pan: pan });
        sample('place', { volume: 0.22, rate: rate, duration: 0.25, delay: 0.04, pan: pan });
      }
      if (Audio.voice && !opts.ai) speakCard(def);
    } else if (phase === 'attack') {
      var type = def.type || 'infantry';
      if (type === 'armor') play('attack_armor', opts);
      else if (type === 'artillery') play('attack_artillery', opts);
      else play('attack', opts);
    } else if (phase === 'death') {
      play('death', opts);
    } else {
      play('select', opts);
    }
  }

  function pickVoice() {
    if (!root.speechSynthesis) return null;
    var voices = root.speechSynthesis.getVoices() || [];
    for (var i = 0; i < voices.length; i++) {
      if (/^zh(-|_)?(CN|Hans)/i.test(voices[i].lang) || /Chinese|中文|普通话/i.test(voices[i].name)) return voices[i];
    }
    for (var j = 0; j < voices.length; j++) if (/^zh/i.test(voices[j].lang)) return voices[j];
    return null;
  }

  function speakCard(def) {
    if (!root.speechSynthesis || !def || !def.name) return;
    try {
      root.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(def.name);
      u.lang = 'zh-CN';
      u.rate = 1.12;
      u.pitch = 0.82;
      u.volume = Audio.voiceVolume;
      var v = pickVoice();
      if (v) u.voice = v;
      root.speechSynthesis.speak(u);
    } catch (e) { /* ignore */ }
  }

  function speak(text) {
    init();
    if (!Audio.ctx || !root.speechSynthesis || !text) return;
    try {
      root.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = 1.14;
      u.pitch = 0.86;
      u.volume = Audio.voiceVolume;
      var v = pickVoice();
      if (v) u.voice = v;
      root.speechSynthesis.speak(u);
    } catch (e) { /* ignore */ }
  }

  function unlock() {
    init();
    if (!Audio.ctx) return;
    if (Audio.ctx.state === 'suspended') Audio.ctx.resume();
    Audio.unlocked = true;
  }

  function setMuted(v) {
    Audio.muted = !!v;
    if (Audio.master) Audio.master.gain.setTargetAtTime(Audio.muted ? 0 : Audio.volume, Audio.ctx.currentTime, 0.02);
    persist();
  }

  function setVolume(v) {
    Audio.volume = Math.max(0, Math.min(1, v));
    if (Audio.master && !Audio.muted) Audio.master.gain.setTargetAtTime(Audio.volume, Audio.ctx.currentTime, 0.02);
    persist();
  }

  function setVoice(v) {
    Audio.voice = !!v;
    if (!Audio.voice && root.speechSynthesis) root.speechSynthesis.cancel();
    persist();
  }

  Audio.init = init;
  Audio.unlock = unlock;
  Audio.play = play;
  Audio.card = card;
  Audio.speak = speak;
  Audio.setMuted = setMuted;
  Audio.setVolume = setVolume;
  Audio.setVoice = setVoice;
  Audio.isMuted = function () { return Audio.muted; };
  Audio.hasVoice = function () { return Audio.voice; };
  Audio.getVolume = function () { return Audio.volume; };
  Audio.getLevel = function () {
    if (!Audio.analyser || !Audio.analyserData) return 0;
    Audio.analyser.getByteTimeDomainData(Audio.analyserData);
    var sum = 0;
    for (var i = 0; i < Audio.analyserData.length; i++) {
      var v = (Audio.analyserData[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / Audio.analyserData.length) * 4.2);
  };
  Audio.sampleFiles = FILES;

  root.ChinaAudio = Audio;
})(typeof globalThis !== 'undefined' ? globalThis : window);
