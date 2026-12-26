/* =====================================================================
   保卫奶蛙 (Naiwa Defense) — 塔防音效与奶蛙大笑音频复用引擎
   导出：window.NaiwaDefenseAudio
   特性：
   - 复用测试版自包含奶蛙笑声音频：./assets/finale-laugh.mp3
     （支持 WebAudio Buffer 解码 + HTMLAudioElement 兜底 + 离线合成笑声兜底）
   - 内置 AnalyserNode 实时包络（getLaughEnvelope）驱动胜利捧腹大笑嘴巴跳动
   - 全套 WebAudio 清脆软陶塔防合成音效：12 塔独立音色 + 12 Boss 技能专属音效
     + ±6% 音高微随机 + 动态节流 + 软压缩防爆音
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
  var burstCount = {};
  var compressor = null;

  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  function pitchJitter(range) {
    var r = range != null ? range : 0.06;
    return 1 + (Math.random() * 2 - 1) * r;
  }

  function throttle(key, minGapMs, dynamicBurst) {
    var t = nowMs();
    var last = lastPlayAt[key] || 0;
    var gap = minGapMs;
    if (dynamicBurst) {
      var bc = burstCount[key] || 0;
      if (t - last < minGapMs * 3.5) {
        bc = Math.min(8, bc + 1);
      } else {
        bc = Math.max(0, bc - 1);
      }
      burstCount[key] = bc;
      gap = minGapMs * (1 + bc * 0.14);
    }
    if (last && (t - last) < gap) return false;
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

      if (typeof ctx.createDynamicsCompressor === 'function') {
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.knee.value = 18;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.004;
        compressor.release.value = 0.14;
        sfxGain.connect(compressor);
        compressor.connect(analyser);
      } else {
        sfxGain.connect(analyser);
      }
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
    unlock();
    var id = sfxType || 'aries';
    var key = 'shoot_' + id;
    if (!throttle(key, 58, true)) return;
    var j = pitchJitter(0.06);

    switch (id) {
      case 'aries':
      case 'wool':
        // 白羊座：软萌弹性毛球弹出 + 轻柔绒毛气声
        playTone({ type: 'sine', freq: 660 * j, freqEnd: 410 * j, expFreq: true, duration: 0.068, gain: 0.125 });
        playNoise({ filterType: 'bandpass', freq: 1850 * j, freqEnd: 1050 * j, q: 1.4, duration: 0.045, gain: 0.05 });
        break;

      case 'taurus':
      case 'heavy':
        // 金牛座：沉稳厚重四叶草重锤闷响 + 泥土震动
        playTone({ type: 'triangle', freq: 196 * j, freqEnd: 70 * j, expFreq: true, duration: 0.15, gain: 0.21 });
        playNoise({ filterType: 'lowpass', freq: 680 * j, freqEnd: 210 * j, duration: 0.12, gain: 0.11 });
        break;

      case 'gemini':
        // 双子座：灵动错拍双星铃音
        playTone({ type: 'triangle', freq: 880 * j, freqEnd: 1046 * j, duration: 0.07, gain: 0.1 });
        playTone({ type: 'sine', freq: 1175 * j, freqEnd: 1480 * j, duration: 0.08, delay: 0.032, gain: 0.095 });
        break;

      case 'cancer':
        // 巨蟹座：圆润清脆珍珠回旋木琴弹出 + 旋风气声
        playTone({ type: 'sine', freq: 520 * j, freqEnd: 790 * j, expFreq: true, duration: 0.065, gain: 0.11 });
        playTone({ type: 'triangle', freq: 720 * j, freqEnd: 460 * j, expFreq: true, duration: 0.075, delay: 0.03, gain: 0.085 });
        playNoise({ filterType: 'bandpass', freq: 1550 * j, freqEnd: 920 * j, q: 2.0, duration: 0.07, gain: 0.06 });
        break;

      case 'leo':
        // 狮子座：黄金狮吼低频共振冲击波
        playTone({ type: 'sawtooth', freq: 245 * j, freqEnd: 108 * j, expFreq: true, duration: 0.16, gain: 0.11 });
        playTone({ type: 'triangle', freq: 132 * j, freqEnd: 58 * j, expFreq: true, duration: 0.18, gain: 0.19 });
        playNoise({ filterType: 'lowpass', freq: 920 * j, freqEnd: 240 * j, duration: 0.14, gain: 0.1 });
        break;

      case 'virgo':
        // 处女座：空灵金色麦穗竖琴泛音
        playTone({ type: 'sine', freq: 1046.5 * j, freqEnd: 1318.5 * j, duration: 0.11, gain: 0.1 });
        playTone({ type: 'sine', freq: 1568 * j, freqEnd: 1480 * j, duration: 0.12, delay: 0.02, gain: 0.065 });
        break;

      case 'libra':
      case 'laser':
        // 天秤座：清澈高频锁定能量光束脉冲
        playTone({ type: 'sine', freq: 920 * j, freqEnd: 1260 * j, duration: 0.1, gain: 0.105 });
        playTone({ type: 'triangle', freq: 1380 * j, freqEnd: 1040 * j, duration: 0.085, gain: 0.065 });
        break;

      case 'scorpio':
      case 'poison':
        // 天蝎座：幽暗尖锐蝎毒嘶鸣滴落
        playTone({ type: 'sawtooth', freq: 278 * j, freqEnd: 510 * j, duration: 0.085, gain: 0.085 });
        playTone({ type: 'sine', freq: 560 * j, freqEnd: 215 * j, expFreq: true, duration: 0.095, delay: 0.028, gain: 0.1 });
        playNoise({ filterType: 'highpass', freq: 3100 * j, freqEnd: 1600 * j, duration: 0.06, gain: 0.045 });
        break;

      case 'sagittarius':
      case 'arrow':
        // 射手座：紧绷弓弦弹出 + 穿云箭羽破风声
        playTone({ type: 'triangle', freq: 760 * j, freqEnd: 265 * j, expFreq: true, duration: 0.09, gain: 0.145 });
        playNoise({ filterType: 'highpass', freq: 2600 * j, freqEnd: 920 * j, duration: 0.08, gain: 0.1 });
        break;

      case 'capricorn':
        // 摩羯座：厚实潮汐浪涌拍击声
        playTone({ type: 'sine', freq: 340 * j, freqEnd: 620 * j, expFreq: true, duration: 0.11, gain: 0.14 });
        playNoise({ filterType: 'bandpass', freq: 1150 * j, freqEnd: 460 * j, q: 1.8, duration: 0.125, gain: 0.1 });
        break;

      case 'aquarius':
      case 'water':
        // 水瓶座：清脆冰晶水瓶倾泻霜雾
        playTone({ type: 'sine', freq: 1240 * j, freqEnd: 760 * j, expFreq: true, duration: 0.095, gain: 0.1 });
        playTone({ type: 'sine', freq: 440 * j, freqEnd: 820 * j, expFreq: true, duration: 0.1, gain: 0.11 });
        playNoise({ filterType: 'bandpass', freq: 2400 * j, freqEnd: 1200 * j, q: 2.8, duration: 0.095, gain: 0.065 });
        break;

      case 'pisces':
        // 双鱼座：活泼灵动双锦鲤冒泡连音
        playTone({ type: 'sine', freq: 540 * j, freqEnd: 880 * j, expFreq: true, duration: 0.068, gain: 0.11 });
        playTone({ type: 'sine', freq: 740 * j, freqEnd: 1080 * j, expFreq: true, duration: 0.072, delay: 0.038, gain: 0.095 });
        break;

      default:
        playTone({ type: 'sine', freq: 620 * j, freqEnd: 410 * j, expFreq: true, duration: 0.065, gain: 0.12 });
        break;
    }
  }

  function playObstacleHit() {
    if (muted) return;
    unlock();
    if (!throttle('obs_hit', 85, true)) return;
    var j = pitchJitter(0.06);
    playTone({ type: 'triangle', freq: 340 * j, freqEnd: 205 * j, expFreq: true, duration: 0.055, gain: 0.1 });
  }

  function playObstacleBreak() {
    if (muted) return;
    unlock();
    var j = pitchJitter(0.05);
    playNoise({ filterType: 'bandpass', freq: 950 * j, freqEnd: 320 * j, q: 1.0, duration: 0.14, gain: 0.18 });
    playTone({ type: 'triangle', freq: 520 * j, freqEnd: 260 * j, duration: 0.1, gain: 0.16 });
    playTone({ type: 'sine', freq: 988 * j, freqEnd: 1318 * j, duration: 0.11, delay: 0.05, gain: 0.18 });
    playTone({ type: 'sine', freq: 1318 * j, freqEnd: 1760 * j, duration: 0.14, delay: 0.11, gain: 0.16 });
  }

  function playCoin() {
    if (muted) return;
    unlock();
    if (!throttle('coin', 68, true)) return;
    var j = pitchJitter(0.06);
    playTone({ type: 'sine', freq: 1174 * j, freqEnd: 1568 * j, duration: 0.08, gain: 0.135 });
  }

  function playEnemyDeath() {
    if (muted) return;
    unlock();
    if (!throttle('edie', 58, true)) return;
    var j = pitchJitter(0.06);
    playTone({ type: 'sine', freq: 440 * j, freqEnd: 690 * j, duration: 0.075, gain: 0.11 });
  }

  function playCrit() {
    if (muted) return;
    unlock();
    if (!throttle('crit', 95, true)) return;
    var j = pitchJitter(0.05);
    playTone({ type: 'triangle', freq: 1174 * j, freqEnd: 1760 * j, duration: 0.075, gain: 0.125 });
    playTone({ type: 'sine', freq: 1568 * j, freqEnd: 2093 * j, duration: 0.09, delay: 0.02, gain: 0.09 });
  }

  function playShieldBreak() {
    if (muted) return;
    unlock();
    if (!throttle('shield_break', 160, false)) return;
    var j = pitchJitter(0.04);
    playNoise({ filterType: 'highpass', freq: 2800 * j, freqEnd: 1100 * j, duration: 0.16, gain: 0.16 });
    playTone({ type: 'sine', freq: 1960 * j, freqEnd: 1320 * j, duration: 0.09, gain: 0.14 });
    playTone({ type: 'sine', freq: 1480 * j, freqEnd: 920 * j, duration: 0.11, delay: 0.04, gain: 0.13 });
    playTone({ type: 'triangle', freq: 1046 * j, freqEnd: 520 * j, duration: 0.15, delay: 0.07, gain: 0.12 });
  }

  function playStun() {
    if (muted) return;
    unlock();
    if (!throttle('stun', 140, true)) return;
    var j = pitchJitter(0.06);
    playTone({ type: 'sine', freq: 330 * j, freqEnd: 155 * j, expFreq: true, duration: 0.12, gain: 0.13 });
    playTone({ type: 'triangle', freq: 490 * j, freqEnd: 245 * j, expFreq: true, duration: 0.1, delay: 0.02, gain: 0.09 });
  }

  function playKnockback() {
    if (muted) return;
    unlock();
    if (!throttle('kb', 140, true)) return;
    var j = pitchJitter(0.06);
    playTone({ type: 'sine', freq: 285 * j, freqEnd: 575 * j, expFreq: true, duration: 0.1, gain: 0.11 });
    playNoise({ filterType: 'bandpass', freq: 1200 * j, freqEnd: 520 * j, q: 1.5, duration: 0.09, gain: 0.075 });
  }

  function playWaveStart() {
    if (muted) return;
    unlock();
    if (!throttle('wave_start', 350, false)) return;
    playTone({ type: 'triangle', freq: 392, freqEnd: 396, duration: 0.12, gain: 0.13 });
    playTone({ type: 'triangle', freq: 523.25, freqEnd: 528, duration: 0.24, delay: 0.11, gain: 0.15 });
    playTone({ type: 'sine', freq: 784, duration: 0.24, delay: 0.11, gain: 0.09 });
  }

  function playBossAlert() {
    if (muted) return;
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

  function playBossSkill(skillId) {
    if (muted) return;
    unlock();
    var id = skillId || 'default';
    var minGap = (id === 'titan_armor' || id === 'weapon_parry') ? 190 : 220;
    if (!throttle('boss_skill_' + id, minGap, true)) return;
    var j = pitchJitter(0.05);

    switch (id) {
      case 'crystal_wall':
        // 白羊·穆：水晶墙棱镜泛音凝结
        playTone({ type: 'sine', freq: 1320 * j, freqEnd: 1340 * j, duration: 0.18, gain: 0.13 });
        playTone({ type: 'sine', freq: 1760 * j, freqEnd: 1790 * j, duration: 0.2, delay: 0.05, gain: 0.12 });
        playTone({ type: 'sine', freq: 2093 * j, duration: 0.26, delay: 0.1, gain: 0.11 });
        playNoise({ filterType: 'highpass', freq: 3400 * j, freqEnd: 2200 * j, duration: 0.18, gain: 0.07 });
        break;

      case 'titan_armor':
        // 金牛·阿鲁迪巴：重甲格挡沉闷铁砧声
        playTone({ type: 'triangle', freq: 185 * j, freqEnd: 92 * j, expFreq: true, duration: 0.12, gain: 0.16 });
        playTone({ type: 'square', freq: 640 * j, freqEnd: 510 * j, duration: 0.055, gain: 0.045 });
        break;

      case 'twin_illusion':
        // 双子·撒加：异次元失谐漩涡
        playTone({ type: 'sine', freq: 220 * j, freqEnd: 460 * j, duration: 0.28, gain: 0.14 });
        playTone({ type: 'sawtooth', freq: 234 * j, freqEnd: 175 * j, duration: 0.28, gain: 0.065 });
        playNoise({ filterType: 'bandpass', freq: 520 * j, freqEnd: 1900 * j, q: 3.0, duration: 0.26, gain: 0.09 });
        break;

      case 'underworld_haste':
        // 巨蟹·迪斯马斯克：幽蓝冥火呼啸疾行
        playNoise({ filterType: 'bandpass', freq: 420 * j, freqEnd: 1580 * j, q: 1.6, duration: 0.26, gain: 0.13 });
        playTone({ type: 'sine', freq: 540 * j, freqEnd: 270 * j, expFreq: true, duration: 0.25, gain: 0.11 });
        break;

      case 'lightning_dash':
        // 狮子·艾欧里亚：雷霆光速闪击
        playNoise({ filterType: 'highpass', freq: 2200 * j, freqEnd: 520 * j, duration: 0.14, gain: 0.16 });
        playTone({ type: 'sawtooth', freq: 1120 * j, freqEnd: 180 * j, expFreq: true, duration: 0.14, gain: 0.11 });
        playTone({ type: 'triangle', freq: 145 * j, freqEnd: 55 * j, expFreq: true, duration: 0.2, delay: 0.03, gain: 0.18 });
        break;

      case 'lotus_zen':
        // 处女·沙加：莲台禅磬空灵长鸣
        playTone({ type: 'sine', freq: 528 * j, duration: 0.48, gain: 0.14 });
        playTone({ type: 'sine', freq: 1056 * j, duration: 0.42, delay: 0.015, gain: 0.085 });
        playTone({ type: 'sine', freq: 1584 * j, duration: 0.34, delay: 0.03, gain: 0.05 });
        break;

      case 'weapon_parry':
        // 天秤·童虎：黄金盾金属叮当格挡
        playTone({ type: 'triangle', freq: 880 * j, freqEnd: 855 * j, duration: 0.15, gain: 0.12 });
        playTone({ type: 'sine', freq: 1396 * j, freqEnd: 1360 * j, duration: 0.18, delay: 0.01, gain: 0.095 });
        playTone({ type: 'sine', freq: 2120 * j, duration: 0.11, gain: 0.05 });
        break;

      case 'scarlet_frenzy':
        // 天蝎·米罗：猩红毒针锐鸣狂暴
        playTone({ type: 'sawtooth', freq: 620 * j, freqEnd: 1260 * j, duration: 0.18, gain: 0.11 });
        playTone({ type: 'sawtooth', freq: 1220 * j, freqEnd: 840 * j, duration: 0.2, delay: 0.14, gain: 0.09 });
        playTone({ type: 'triangle', freq: 180 * j, freqEnd: 110 * j, duration: 0.28, gain: 0.16 });
        break;

      case 'golden_wings':
      case 'wing_gust':
        // 射手·艾俄洛斯：黄金双翼展翼疾风
        playNoise({ filterType: 'bandpass', freq: 340 * j, freqEnd: 1850 * j, q: 1.3, duration: 0.28, gain: 0.14 });
        playTone({ type: 'triangle', freq: 440 * j, freqEnd: 660 * j, duration: 0.22, delay: 0.04, gain: 0.12 });
        break;

      case 'excalibur_charge':
      case 'excalibur_rush':
        // 摩羯·修拉：圣剑破空锐利剑啸
        playNoise({ filterType: 'highpass', freq: 3600 * j, freqEnd: 720 * j, duration: 0.2, gain: 0.15 });
        playTone({ type: 'sawtooth', freq: 1480 * j, freqEnd: 580 * j, expFreq: true, duration: 0.19, gain: 0.09 });
        playTone({ type: 'triangle', freq: 210 * j, freqEnd: 72 * j, expFreq: true, duration: 0.18, gain: 0.15 });
        break;

      case 'aurora_frost':
        // 水瓶·卡妙：曙光女神极寒冰裂
        playNoise({ filterType: 'highpass', freq: 3200 * j, freqEnd: 1400 * j, duration: 0.16, gain: 0.13 });
        playTone({ type: 'sine', freq: 1976 * j, duration: 0.14, gain: 0.11 });
        playTone({ type: 'sine', freq: 1568 * j, duration: 0.16, delay: 0.06, gain: 0.1 });
        playTone({ type: 'sine', freq: 1175 * j, duration: 0.22, delay: 0.12, gain: 0.1 });
        break;

      case 'rose_mist':
        // 双鱼·阿布罗狄：玫瑰毒雾空灵风铃
        playTone({ type: 'sine', freq: 1046.5 * j, duration: 0.16, gain: 0.095 });
        playTone({ type: 'sine', freq: 1318.5 * j, duration: 0.17, delay: 0.055, gain: 0.09 });
        playTone({ type: 'sine', freq: 1568 * j, duration: 0.18, delay: 0.11, gain: 0.085 });
        playTone({ type: 'sine', freq: 1976 * j, duration: 0.22, delay: 0.16, gain: 0.08 });
        playNoise({ filterType: 'bandpass', freq: 2200 * j, freqEnd: 950 * j, q: 2.0, duration: 0.24, gain: 0.055 });
        break;

      default:
        playTone({ type: 'sawtooth', freq: 330 * j, freqEnd: 660 * j, duration: 0.18, gain: 0.1 });
        playTone({ type: 'sine', freq: 660 * j, freqEnd: 990 * j, duration: 0.2, delay: 0.06, gain: 0.12 });
        break;
    }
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

    // 3. 次选：HTMLAudioElement 直接播放 ./assets/finale-laugh.mp3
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
    playCrit: playCrit,
    playShieldBreak: playShieldBreak,
    playStun: playStun,
    playKnockback: playKnockback,
    playWaveStart: playWaveStart,
    playBossAlert: playBossAlert,
    playBossSkill: playBossSkill,
    playNaiwaHurt: playNaiwaHurt,
    playVictoryLaugh: playVictoryLaugh,
    stopVictoryLaugh: stopVictoryLaugh,
    playDefeat: playDefeat,
    getLaughEnvelope: getLaughEnvelope
  };
})(typeof window !== 'undefined' ? window : globalThis);
