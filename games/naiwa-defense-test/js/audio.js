/* =====================================================================
   保卫奶蛙 (Naiwa Defense) — 塔防音效与奶蛙大笑音频复用引擎
   导出：window.NaiwaDefenseAudio
   特性：
   - 复用站内现有奶蛙笑声音频：../laughing-naiwa/assets/finale-laugh.mp3
     （支持 WebAudio Buffer 解码 + HTMLAudioElement 兜底 + 离线合成笑声兜底）
   - 内置 AnalyserNode 实时包络（getLaughEnvelope）驱动胜利捧腹大笑嘴巴跳动
   - 全套 WebAudio 清脆软陶塔防合成音效，并带节流防爆音
   ===================================================================== */
(function (global) {
  'use strict';

  var LAUGH_MP3_PATH = './assets/finale-laugh.mp3';

  var ctx = null;
  var masterGain = null;
  var sfxGain = null;
  var analyser = null;
  var timeDomainBuf = null;
  var noiseBuf = null;

  var laughBuf = null;
  var decodingLaugh = false;
  var activeLaughSrc = null;
  var activeLaughGain = null;
  var laughFallbackEl = null;
  var laughStopTimer = null;
  var laughPlayingUntil = 0;

  var muted = false;
  var unlocked = false;
  var lastPlayAt = {};

  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  function throttle(key, minGapMs) {
    var t = nowMs();
    if (lastPlayAt[key] && (t - lastPlayAt[key]) < minGapMs) return false;
    lastPlayAt[key] = t;
    return true;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function ensureContext() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      masterGain = ctx.createGain();
      sfxGain = ctx.createGain();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      timeDomainBuf = new Uint8Array(analyser.fftSize);

      sfxGain.connect(analyser);
      analyser.connect(masterGain);
      masterGain.connect(ctx.destination);
      masterGain.gain.value = muted ? 0 : 1;

      buildNoiseBuffer();
      preloadLaughBuffer();
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function buildNoiseBuffer() {
    if (!ctx || noiseBuf) return;
    var sr = ctx.sampleRate || 44100;
    var len = Math.floor(sr * 1.0);
    noiseBuf = ctx.createBuffer(1, len, sr);
    var ch = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
  }

  function b64ToUint8(b64) {
    var bin = global.atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function preloadLaughBuffer() {
    if (!ctx || laughBuf || decodingLaugh) return;
    decodingLaugh = true;

    var decodeArrayBuffer = function (ab) {
      if (!ab || !ctx) {
        decodingLaugh = false;
        return;
      }
      try {
        var res = ctx.decodeAudioData(ab, function (decoded) {
          laughBuf = decoded;
          decodingLaugh = false;
        }, function () {
          decodingLaugh = false;
        });
        if (res && typeof res.catch === 'function') {
          res.catch(function () { decodingLaugh = false; });
        }
      } catch (e) {
        decodingLaugh = false;
      }
    };

    if (global.NAIWA_LAUGH_B64) {
      try {
        decodeArrayBuffer(b64ToUint8(global.NAIWA_LAUGH_B64).buffer);
        return;
      } catch (e) {
        decodingLaugh = false;
      }
    }

    if (typeof global.fetch === 'function') {
      try {
        global.fetch(LAUGH_MP3_PATH)
          .then(function (resp) {
            if (!resp.ok) throw new Error('laugh fetch failed');
            return resp.arrayBuffer();
          })
          .then(decodeArrayBuffer)
          .catch(function () {
            decodingLaugh = false;
          });
      } catch (e) {
        decodingLaugh = false;
      }
    } else {
      decodingLaugh = false;
    }
  }

  function getLaughFallbackEl() {
    if (laughFallbackEl) return laughFallbackEl;
    if (typeof global.Audio !== 'function') return null;
    try {
      var src = global.NAIWA_LAUGH_B64
        ? ('data:audio/mpeg;base64,' + global.NAIWA_LAUGH_B64)
        : LAUGH_MP3_PATH;
      var el = new global.Audio(src);
      el.preload = 'auto';
      el.muted = muted;
      laughFallbackEl = el;
    } catch (e) {
      laughFallbackEl = null;
    }
    return laughFallbackEl;
  }

  function unlock() {
    var c = ensureContext();
    if (c && c.state === 'suspended') {
      try {
        var p = c.resume();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } catch (e) {}
    }
    if (!laughBuf) preloadLaughBuffer();
    if (!unlocked) {
      unlocked = true;
      var el = getLaughFallbackEl();
      if (el && el.paused) {
        try {
          var prevMuted = el.muted;
          el.muted = true;
          var playRes = el.play();
          if (playRes && typeof playRes.then === 'function') {
            playRes.then(function () {
              el.pause();
              el.currentTime = 0;
              el.muted = prevMuted;
            }).catch(function () {
              el.muted = prevMuted;
            });
          }
        } catch (e) {}
      }
    }
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
    }
    if (laughFallbackEl) {
      laughFallbackEl.muted = muted;
    }
    if (muted) stopVictoryLaugh();
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  // -------------------- 基础 WebAudio 合成原语 --------------------
  function playTone(opts) {
    if (muted) return;
    var c = ensureContext();
    if (!c || !sfxGain) return;
    var now = c.currentTime + (opts.delay || 0);
    var dur = opts.duration || 0.14;
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq || 440, now);
    if (opts.freqEnd && opts.freqEnd !== opts.freq) {
      if (opts.expFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), now + dur);
      } else {
        osc.frequency.linearRampToValueAtTime(opts.freqEnd, now + dur);
      }
    }
    var peak = opts.gain || 0.22;
    var attack = Math.min(opts.attack || 0.01, dur * 0.4);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playNoise(opts) {
    if (muted) return;
    var c = ensureContext();
    if (!c || !sfxGain || !noiseBuf) return;
    var now = c.currentTime + (opts.delay || 0);
    var dur = opts.duration || 0.12;
    var src = c.createBufferSource();
    src.buffer = noiseBuf;
    var filter = c.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.freq || 1200, now);
    if (opts.freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, opts.freqEnd), now + dur);
    }
    filter.Q.value = opts.q || 1.2;

    var gain = c.createGain();
    var peak = opts.gain || 0.16;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(sfxGain);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  // -------------------- 塔防核心音效 --------------------
  function playUiClick() {
    unlock();
    if (!throttle('ui', 35)) return;
    playTone({ type: 'triangle', freq: 580, freqEnd: 740, duration: 0.055, gain: 0.14 });
  }

  function playBuild() {
    unlock();
    playTone({ type: 'triangle', freq: 360, freqEnd: 520, duration: 0.09, gain: 0.22 });
    playTone({ type: 'sine', freq: 540, freqEnd: 780, duration: 0.11, delay: 0.06, gain: 0.22 });
  }

  function playUpgrade() {
    unlock();
    var notes = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      playTone({
        type: 'triangle',
        freq: notes[i],
        freqEnd: notes[i] * 1.03,
        duration: 0.14,
        delay: i * 0.055,
        gain: 0.2
      });
    }
  }

  function playSell() {
    unlock();
    playTone({ type: 'sine', freq: 880, freqEnd: 1175, duration: 0.09, gain: 0.18 });
    playTone({ type: 'sine', freq: 1175, freqEnd: 1480, duration: 0.11, delay: 0.07, gain: 0.16 });
  }

  function playShoot(sfxType) {
    if (muted) return;
    var key = 'shoot_' + (sfxType || 'wool');
    if (!throttle(key, 55)) return;

    switch (sfxType) {
      case 'arrow':
      case 'sagittarius':
        playTone({ type: 'triangle', freq: 720, freqEnd: 290, expFreq: true, duration: 0.09, gain: 0.15 });
        playNoise({ filterType: 'highpass', freq: 2400, freqEnd: 900, duration: 0.075, gain: 0.1 });
        break;
      case 'water':
      case 'aquarius':
      case 'capricorn':
      case 'pisces':
        playTone({ type: 'sine', freq: 420, freqEnd: 780, expFreq: true, duration: 0.1, gain: 0.15 });
        playNoise({ filterType: 'bandpass', freq: 1400, freqEnd: 620, q: 2.2, duration: 0.11, gain: 0.09 });
        break;
      case 'laser':
      case 'libra':
      case 'virgo':
        playTone({ type: 'sine', freq: 880, freqEnd: 1220, duration: 0.1, gain: 0.11 });
        playTone({ type: 'triangle', freq: 1320, freqEnd: 990, duration: 0.09, gain: 0.07 });
        break;
      case 'poison':
      case 'scorpio':
        playTone({ type: 'sawtooth', freq: 290, freqEnd: 480, duration: 0.085, gain: 0.09 });
        playTone({ type: 'sine', freq: 520, freqEnd: 240, expFreq: true, duration: 0.09, delay: 0.03, gain: 0.1 });
        break;
      case 'heavy':
      case 'taurus':
      case 'leo':
        playTone({ type: 'triangle', freq: 210, freqEnd: 78, expFreq: true, duration: 0.15, gain: 0.22 });
        playNoise({ filterType: 'lowpass', freq: 700, freqEnd: 220, duration: 0.12, gain: 0.12 });
        break;
      default: // wool / aries / gemini / cancer
        playTone({ type: 'sine', freq: 620, freqEnd: 410, expFreq: true, duration: 0.065, gain: 0.12 });
        break;
    }
  }

  function playObstacleHit() {
    if (!throttle('obs_hit', 85)) return;
    playTone({ type: 'triangle', freq: 340, freqEnd: 210, expFreq: true, duration: 0.055, gain: 0.1 });
  }

  function playObstacleBreak() {
    unlock();
    playNoise({ filterType: 'bandpass', freq: 950, freqEnd: 320, q: 1.0, duration: 0.14, gain: 0.18 });
    playTone({ type: 'triangle', freq: 520, freqEnd: 260, duration: 0.1, gain: 0.16 });
    playTone({ type: 'sine', freq: 988, freqEnd: 1318, duration: 0.11, delay: 0.05, gain: 0.18 });
    playTone({ type: 'sine', freq: 1318, freqEnd: 1760, duration: 0.14, delay: 0.11, gain: 0.16 });
  }

  function playCoin() {
    if (!throttle('coin', 65)) return;
    playTone({ type: 'sine', freq: 1174, freqEnd: 1568, duration: 0.08, gain: 0.14 });
  }

  function playEnemyDeath() {
    if (!throttle('edie', 55)) return;
    playTone({ type: 'sine', freq: 440, freqEnd: 680, duration: 0.075, gain: 0.11 });
  }

  function playBossAlert() {
    unlock();
    // 黄金圣殿号角：两段上行五度铜管质感
    var horn = [
      { f: 392, d: 0.18, t: 0 },
      { f: 587.3, d: 0.2, t: 0.16 },
      { f: 523.25, d: 0.16, t: 0.36 },
      { f: 784, d: 0.42, t: 0.52 }
    ];
    for (var i = 0; i < horn.length; i++) {
      playTone({ type: 'sawtooth', freq: horn[i].f, freqEnd: horn[i].f * 1.01, duration: horn[i].d, delay: horn[i].t, gain: 0.14 });
      playTone({ type: 'triangle', freq: horn[i].f * 0.5, duration: horn[i].d, delay: horn[i].t, gain: 0.16 });
    }
  }

  function playBossSkill() {
    if (!throttle('boss_skill', 260)) return;
    playTone({ type: 'sawtooth', freq: 330, freqEnd: 660, duration: 0.18, gain: 0.1 });
    playTone({ type: 'sine', freq: 660, freqEnd: 990, duration: 0.2, delay: 0.06, gain: 0.12 });
  }

  function playNaiwaHurt() {
    unlock();
    // 滑稽委屈惨叫 “呜哇~”
    playTone({ type: 'sawtooth', freq: 720, freqEnd: 290, expFreq: true, duration: 0.24, gain: 0.18 });
    playTone({ type: 'sine', freq: 860, freqEnd: 340, expFreq: true, duration: 0.22, delay: 0.04, gain: 0.16 });
  }

  function playDefeat() {
    unlock();
    stopVictoryLaugh();
    var notes = [392, 370, 349, 293.6];
    for (var i = 0; i < notes.length; i++) {
      playTone({
        type: 'triangle',
        freq: notes[i],
        freqEnd: notes[i] * (i === 3 ? 0.86 : 0.98),
        duration: i === 3 ? 0.55 : 0.22,
        delay: i * 0.21,
        gain: 0.2
      });
    }
  }

  // -------------------- 奶蛙捧腹大笑庆典（复用 finale-laugh.mp3 + 兜底合成） --------------------
  function stopVictoryLaugh() {
    if (laughStopTimer) {
      global.clearTimeout(laughStopTimer);
      laughStopTimer = null;
    }
    laughPlayingUntil = 0;
    if (activeLaughSrc && ctx && activeLaughGain) {
      try {
        var now = ctx.currentTime;
        activeLaughGain.gain.cancelScheduledValues(now);
        activeLaughGain.gain.setValueAtTime(activeLaughGain.gain.value, now);
        activeLaughGain.gain.linearRampToValueAtTime(0.0001, now + 0.15);
        var src = activeLaughSrc;
        global.setTimeout(function () {
          try { src.stop(); } catch (e) {}
        }, 180);
      } catch (e) {}
    }
    activeLaughSrc = null;
    activeLaughGain = null;
    if (laughFallbackEl) {
      try {
        laughFallbackEl.pause();
        laughFallbackEl.loop = false;
        laughFallbackEl.currentTime = 0;
      } catch (e) {}
    }
  }

  function playSynthLaughFallback(durationSec) {
    // 离线 / 解码失败兜底：欢快抑扬顿挫的“哈哈哈哈哈”共振峰合成
    var syllables = Math.min(18, Math.max(8, Math.round((durationSec || 4.0) * 3.6)));
    for (var i = 0; i < syllables; i++) {
      var t = i * 0.22 + (i % 2) * 0.02;
      var base = 420 + (i % 4) * 52 + (i < 4 ? 40 : -15);
      playTone({ type: 'triangle', freq: base, freqEnd: base * 0.82, duration: 0.14, delay: t, gain: 0.2 });
      playTone({ type: 'sine', freq: base * 1.48, freqEnd: base * 1.2, duration: 0.12, delay: t + 0.015, gain: 0.12 });
    }
  }

  function playVictoryLaugh(durationSec) {
    unlock();
    stopVictoryLaugh();
    if (muted) return;

    var dur = clamp(durationSec || 6.0, 2.0, 12.0);
    laughPlayingUntil = nowMs() + dur * 1000;

    // 1. 先奏响明亮胜利欢呼和弦
    var fanfare = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < fanfare.length; i++) {
      playTone({
        type: 'triangle',
        freq: fanfare[i],
        duration: i === 3 ? 0.42 : 0.14,
        delay: i * 0.08,
        gain: 0.18
      });
    }

    // 2. 优先使用 WebAudio 解码后的真实奶蛙笑声 Buffer
    if (ctx && laughBuf) {
      try {
        var src = ctx.createBufferSource();
        src.buffer = laughBuf;
        src.loop = true;
        var g = ctx.createGain();
        var startAt = ctx.currentTime + 0.26;
        g.gain.setValueAtTime(0.001, startAt);
        g.gain.linearRampToValueAtTime(0.92, startAt + 0.08);
        g.gain.setValueAtTime(0.92, startAt + Math.max(0.3, dur - 0.35));
        g.gain.linearRampToValueAtTime(0.0001, startAt + dur);
        src.connect(g);
        g.connect(sfxGain);
        src.start(startAt, 0);
        src.stop(startAt + dur + 0.05);
        activeLaughSrc = src;
        activeLaughGain = g;
        return;
      } catch (e) {}
    }

    // 3. 次选：HTMLAudioElement 直接播放 ../laughing-naiwa/assets/finale-laugh.mp3
    var el = getLaughFallbackEl();
    if (el) {
      try {
        el.loop = true;
        el.currentTime = 0;
        el.muted = muted;
        var p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {
            playSynthLaughFallback(dur);
          });
        }
        laughStopTimer = global.setTimeout(function () {
          stopVictoryLaugh();
        }, dur * 1000);
        return;
      } catch (e) {}
    }

    // 4. 兜底：WebAudio 合成奶蛙欢快大笑
    playSynthLaughFallback(dur);
  }

  function getLaughEnvelope() {
    if (muted) return 0;
    if (analyser && timeDomainBuf && activeLaughSrc) {
      try {
        analyser.getByteTimeDomainData(timeDomainBuf);
        var sumSq = 0;
        for (var i = 0; i < timeDomainBuf.length; i++) {
          var v = (timeDomainBuf[i] - 128) / 128;
          sumSq += v * v;
        }
        var rms = Math.sqrt(sumSq / timeDomainBuf.length);
        return clamp(rms * 3.8, 0, 1);
      } catch (e) {}
    }
    if (nowMs() < laughPlayingUntil) {
      return 0.45 + 0.45 * Math.abs(Math.sin(nowMs() * 0.015));
    }
    return 0;
  }

  global.NaiwaDefenseAudio = {
    LAUGH_MP3_PATH: LAUGH_MP3_PATH,
    unlock: unlock,
    setMuted: setMuted,
    isMuted: isMuted,
    toggleMute: toggleMute,
    playUiClick: playUiClick,
    playBuild: playBuild,
    playUpgrade: playUpgrade,
    playSell: playSell,
    playShoot: playShoot,
    playObstacleHit: playObstacleHit,
    playObstacleBreak: playObstacleBreak,
    playCoin: playCoin,
    playEnemyDeath: playEnemyDeath,
    playBossAlert: playBossAlert,
    playBossSkill: playBossSkill,
    playNaiwaHurt: playNaiwaHurt,
    playVictoryLaugh: playVictoryLaugh,
    stopVictoryLaugh: stopVictoryLaugh,
    playDefeat: playDefeat,
    getLaughEnvelope: getLaughEnvelope
  };
})(typeof window !== 'undefined' ? window : globalThis);
