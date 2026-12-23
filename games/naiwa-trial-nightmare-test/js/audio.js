/* ==========================================================================
   《奶蛙的试炼》Web Audio 合成音效引擎 (js/audio.js)
   纯原生 Web Audio API，无外部音频依赖，挂载于 window.NaiwaAudio
   ========================================================================== */

(function (global) {
  'use strict';

  var AudioCtx = global.AudioContext || global.webkitAudioContext;

  var ctx = null;
  var masterGain = null;
  var compressor = null;
  var noiseBuffer = null;
  var muted = false;
  var unlocked = false;

  // 各类高频音效节流时间戳（毫秒），防止割草高峰期破音或节点堆积
  var lastPlayTime = {};
  // 连续拾取经验球音高递增计数
  var expCombo = 0;
  var lastExpTime = 0;

  // 二阶段终极 Boss 真实笑声 MP3 播放与振幅分析器
  var finaleAudio = null;
  var finaleMediaSource = null;
  var finaleAnalyser = null;
  var finaleFreqBuf = null;
  var finaleUnlocked = false;
  var finalePlaying = false;
  var finaleUsingFallback = false;
  var finaleFallbackUntil = 0;
  var finaleFallbackLoopTimer = 0;
  var finaleLoopDesired = true;
  var finalePlayStartMs = 0;
  var finalePausedBySuspend = false;
  var finalePausedByGame = false;

  // 中期大 Boss「奶鸽」专属「鸡！」音效播放器（带 600ms 防抖与合成兜底）
  var jiAudio = null;
  var jiUnlocked = false;
  var jiFailed = false;
  var jiLastPlayMs = 0;

  function getNaigeJiPath() {
    var cfg = global.NaiwaConfig;
    if (cfg && cfg.MID_BOSS_NAIGE && cfg.MID_BOSS_NAIGE.jiAudioPath) {
      return cfg.MID_BOSS_NAIGE.jiAudioPath;
    }
    return './assets/naige-ji.mp3';
  }

  function ensureNaigeJiAudio() {
    var AudioCtor = global.Audio || (typeof Audio !== 'undefined' ? Audio : null);
    if (jiAudio || jiFailed || !AudioCtor) return jiAudio;
    try {
      var a = new AudioCtor(getNaigeJiPath());
      a.preload = 'auto';
      a.loop = false;
      a.muted = muted;
      a.volume = 0.92;
      a.addEventListener('error', function () {
        jiFailed = true;
      });
      jiAudio = a;
    } catch (e) {
      jiFailed = true;
      jiAudio = null;
    }
    return jiAudio;
  }

  function preloadNaigeJi() {
    var a = ensureNaigeJiAudio();
    if (!a || jiUnlocked) return false;
    try {
      if (typeof a.play === 'function') {
        var prevVol = a.volume;
        a.volume = 0;
        var p = a.play();
        if (p && typeof p.then === 'function') {
          p.then(function () {
            try {
              a.pause();
              a.currentTime = 0;
            } catch (e2) {}
            a.volume = prevVol || 0.92;
            jiUnlocked = true;
          }).catch(function () {
            a.volume = prevVol || 0.92;
          });
        }
      }
    } catch (e) {}
    return true;
  }

  function playNaigeJiFallback() {
    if (muted) return;
    var audioCtx = initContext();
    if (!audioCtx || audioCtx.state === 'suspended') return;
    try {
      var t = audioCtx.currentTime;
      var o = audioCtx.createOscillator();
      var g = audioCtx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(520, t);
      o.frequency.exponentialRampToValueAtTime(1040, t + 0.08);
      o.frequency.exponentialRampToValueAtTime(760, t + 0.22);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.28, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      o.connect(g);
      g.connect(compressor || masterGain || audioCtx.destination);
      bindAutoDisconnect(o, [g]);
      o.start(t);
      o.stop(t + 0.26);
    } catch (e) {}
  }

  function playNaigeJi() {
    if (muted) return false;
    var tMs = nowMs();
    if (tMs - jiLastPlayMs < 600) return false;
    jiLastPlayMs = tMs;

    unlock();
    var a = ensureNaigeJiAudio();
    if (!a || jiFailed) {
      playNaigeJiFallback();
      return false;
    }
    try {
      a.muted = muted;
      a.volume = 0.92;
      a.currentTime = 0;
      var p = a.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          playNaigeJiFallback();
        });
      }
      return true;
    } catch (e) {
      playNaigeJiFallback();
      return false;
    }
  }

  function stopNaigeJi() {
    if (!jiAudio) return;
    try {
      jiAudio.pause();
      jiAudio.currentTime = 0;
    } catch (e) {}
  }

  // 三阶段兄弟 Boss「袋鼠」专属语音播放器（带 800ms 防抖与 Web Audio 合成兜底）
  var kangarooAudio = null;
  var kangarooUnlocked = false;
  var kangarooFailed = false;
  var kangarooLastPlayMs = 0;

  function getKangarooVoicePath() {
    var cfg = global.NaiwaConfig;
    if (cfg && cfg.BROTHER_BOSSES && cfg.BROTHER_BOSSES.daishu && cfg.BROTHER_BOSSES.daishu.voiceAudioPath) {
      return cfg.BROTHER_BOSSES.daishu.voiceAudioPath;
    }
    return './assets/kangaroo-wave.mp3';
  }

  function ensureKangarooVoiceAudio() {
    var AudioCtor = global.Audio || (typeof Audio !== 'undefined' ? Audio : null);
    if (kangarooAudio || kangarooFailed || !AudioCtor) return kangarooAudio;
    try {
      var a = new AudioCtor(getKangarooVoicePath());
      a.preload = 'auto';
      a.loop = false;
      a.muted = muted;
      a.volume = 0.94;
      a.addEventListener('error', function () {
        kangarooFailed = true;
      });
      kangarooAudio = a;
    } catch (e) {
      kangarooFailed = true;
      kangarooAudio = null;
    }
    return kangarooAudio;
  }

  function preloadKangarooVoice() {
    var a = ensureKangarooVoiceAudio();
    if (!a || kangarooUnlocked) return false;
    try {
      if (typeof a.play === 'function') {
        var prevVol = a.volume;
        a.volume = 0;
        var p = a.play();
        if (p && typeof p.then === 'function') {
          p.then(function () {
            try {
              a.pause();
              a.currentTime = 0;
            } catch (e2) {}
            a.volume = prevVol || 0.94;
            kangarooUnlocked = true;
          }).catch(function () {
            a.volume = prevVol || 0.94;
          });
        }
      }
    } catch (e) {}
    return true;
  }

  function playKangarooVoiceFallback() {
    if (muted) return;
    var audioCtx = initContext();
    if (!audioCtx || audioCtx.state === 'suspended') return;
    try {
      var t = audioCtx.currentTime;
      var o = audioCtx.createOscillator();
      var g = audioCtx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(210, t);
      o.frequency.exponentialRampToValueAtTime(420, t + 0.10);
      o.frequency.exponentialRampToValueAtTime(165, t + 0.28);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
      o.connect(g);
      g.connect(compressor || masterGain || audioCtx.destination);
      bindAutoDisconnect(o, [g]);
      o.start(t);
      o.stop(t + 0.32);
    } catch (e) {}
  }

  function playKangarooVoice() {
    if (muted) return false;
    var tMs = nowMs();
    if (tMs - kangarooLastPlayMs < 800) return false;
    kangarooLastPlayMs = tMs;

    unlock();
    var a = ensureKangarooVoiceAudio();
    if (!a || kangarooFailed) {
      playKangarooVoiceFallback();
      return false;
    }
    try {
      a.muted = muted;
      a.volume = 0.94;
      a.currentTime = 0;
      var p = a.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          playKangarooVoiceFallback();
        });
      }
      return true;
    } catch (e) {
      playKangarooVoiceFallback();
      return false;
    }
  }

  function stopKangarooVoice() {
    if (!kangarooAudio) return;
    try {
      kangarooAudio.pause();
      kangarooAudio.currentTime = 0;
    } catch (e) {}
  }

  function clearFallbackLoopTimer() {
    if (finaleFallbackLoopTimer) {
      clearInterval(finaleFallbackLoopTimer);
      finaleFallbackLoopTimer = 0;
    }
  }

  function startFallbackLaughLoop(shouldLoop) {
    clearFallbackLoopTimer();
    finaleUsingFallback = true;
    finalePlaying = true;
    finaleFallbackUntil = shouldLoop ? Infinity : (nowMs() + 4800);
    if (!muted) playNaiwaLaugh(2);
    if (shouldLoop) {
      finaleFallbackLoopTimer = setInterval(function () {
        if (!finalePlaying || muted || finalePausedBySuspend || finalePausedByGame) return;
        playNaiwaLaugh(2);
      }, 2100);
    }
  }

  function getFinaleAudioPath() {
    var cfg = global.NaiwaConfig;
    if (cfg && cfg.FINAL_BOSS && cfg.FINAL_BOSS.finaleLaughAudioPath) {
      return cfg.FINAL_BOSS.finaleLaughAudioPath;
    }
    return 'assets/finale-laugh.mp3';
  }

  function ensureFinaleAudio() {
    var AudioCtor = global.Audio || (typeof Audio !== 'undefined' ? Audio : null);
    if (finaleAudio || !AudioCtor) return finaleAudio;
    try {
      var a = new AudioCtor(getFinaleAudioPath());
      a.preload = 'auto';
      a.loop = true;
      a.muted = muted;
      a.volume = 0.95;
      a.addEventListener('ended', function () {
        if (a.loop && finalePlaying && !finalePausedBySuspend && !finalePausedByGame) {
          try {
            a.currentTime = 0;
            var rp = a.play();
            if (rp && typeof rp.catch === 'function') rp.catch(function () {});
          } catch (e3) {}
          return;
        }
        finalePlaying = false;
        finalePausedBySuspend = false;
      });
      a.addEventListener('error', function () {
        if (finalePlaying) {
          startFallbackLaughLoop(finaleLoopDesired);
        } else {
          finaleUsingFallback = true;
        }
      });
      finaleAudio = a;
    } catch (e) {
      finaleAudio = null;
    }
    return finaleAudio;
  }

  function preloadFinaleLaugh() {
    var a = ensureFinaleAudio();
    if (!a) return false;
    try {
      if (!finaleUnlocked && typeof a.play === 'function') {
        var prevVol = a.volume;
        a.volume = 0;
        var p = a.play();
        if (p && typeof p.then === 'function') {
          p.then(function () {
            try {
              a.pause();
              a.currentTime = 0;
            } catch (e2) {}
            a.volume = prevVol || 0.95;
            finaleUnlocked = true;
          }).catch(function () {
            a.volume = prevVol || 0.95;
          });
        }
      }
    } catch (e) {}
    return true;
  }

  function setupFinaleAnalyser() {
    if (!finaleAudio || finaleMediaSource || !ctx || typeof ctx.createMediaElementSource !== 'function') return;
    try {
      // file:// 协议下部分浏览器不允许对 media element 建 analyser，包一层 try/catch 避免报错
      if (global.location && global.location.protocol === 'file:') return;
      finaleMediaSource = ctx.createMediaElementSource(finaleAudio);
      finaleAnalyser = ctx.createAnalyser();
      finaleAnalyser.fftSize = 64;
      finaleFreqBuf = new Uint8Array(finaleAnalyser.frequencyBinCount);
      finaleMediaSource.connect(finaleAnalyser);
      finaleAnalyser.connect(masterGain || ctx.destination);
    } catch (e) {
      finaleMediaSource = null;
      finaleAnalyser = null;
      finaleFreqBuf = null;
    }
  }

  function playFinaleLaugh(opts) {
    var o = opts || {};
    var shouldLoop = (o.loop === false) ? false : true;
    finaleLoopDesired = shouldLoop;
    finalePlayStartMs = nowMs();
    finalePausedBySuspend = false;
    finalePausedByGame = false;
    clearFallbackLoopTimer();

    if (muted) {
      finalePlaying = true;
      var ma = ensureFinaleAudio();
      if (ma) {
        ma.loop = shouldLoop;
        ma.muted = true;
      } else {
        finaleUsingFallback = true;
      }
      return false;
    }
    unlock();
    var a = ensureFinaleAudio();

    if (!a) {
      startFallbackLaughLoop(shouldLoop);
      return false;
    }

    try {
      setupFinaleAnalyser();
      a.loop = shouldLoop;
      a.muted = muted;
      a.volume = 0.96;
      a.currentTime = 0;
      finaleUsingFallback = false;
      finalePlaying = true;
      var playPromise = a.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(function () {
          startFallbackLaughLoop(shouldLoop);
        });
      }
      return true;
    } catch (e) {
      startFallbackLaughLoop(shouldLoop);
      return false;
    }
  }

  function pauseFinaleLaugh() {
    if (!finalePlaying) return;
    finalePausedByGame = true;
    if (finaleAudio && !finaleAudio.paused) {
      try { finaleAudio.pause(); } catch (e) {}
    }
  }

  function resumeFinaleLaugh() {
    if (!finalePlaying) {
      finalePausedByGame = false;
      finalePausedBySuspend = false;
      return;
    }
    var wasPaused = !!(finalePausedByGame || finalePausedBySuspend || (finaleAudio && finaleAudio.paused));
    finalePausedByGame = false;
    finalePausedBySuspend = false;
    if (!wasPaused) return;
    if (muted) return;

    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        var cp = ctx.resume();
        if (cp && typeof cp.catch === 'function') cp.catch(function () {});
      } catch (e) {}
    }

    if (finaleUsingFallback) {
      startFallbackLaughLoop(finaleLoopDesired);
      return;
    }

    if (finaleAudio) {
      try {
        finaleAudio.loop = finaleLoopDesired;
        finaleAudio.muted = false;
        var fp = finaleAudio.play();
        if (fp && typeof fp.catch === 'function') {
          fp.catch(function () {
            if (!muted && finalePlaying && !finalePausedByGame && !finalePausedBySuspend) {
              startFallbackLaughLoop(finaleLoopDesired);
            }
          });
        }
      } catch (e) {
        if (!muted && finalePlaying && !finalePausedByGame && !finalePausedBySuspend) {
          startFallbackLaughLoop(finaleLoopDesired);
        }
      }
    } else {
      startFallbackLaughLoop(finaleLoopDesired);
    }
  }

  function stopFinaleLaugh() {
    clearFallbackLoopTimer();
    finalePlaying = false;
    finaleUsingFallback = false;
    finaleFallbackUntil = 0;
    finalePausedBySuspend = false;
    finalePausedByGame = false;
    if (finaleAudio) {
      try {
        finaleAudio.pause();
        finaleAudio.currentTime = 0;
      } catch (e) {}
    }
  }

  function isFinaleLaughPlaying() {
    if (muted || !finalePlaying || finalePausedByGame || finalePausedBySuspend) return false;
    if (finaleAudio && !finaleAudio.paused && !finaleAudio.ended) return true;
    if (finaleUsingFallback && nowMs() < finaleFallbackUntil) return true;
    return finalePlaying && !!finaleAudio && finaleAudio.loop;
  }

  function getFinaleLaughAmplitude() {
    if (muted) return 0;
    var active = isFinaleLaughPlaying();
    if (!active) return 0;

    if (finaleAnalyser && finaleFreqBuf && !finaleUsingFallback) {
      try {
        finaleAnalyser.getByteFrequencyData(finaleFreqBuf);
        var sumSq = 0;
        var len = Math.min(16, finaleFreqBuf.length);
        for (var i = 0; i < len; i++) {
          var v = finaleFreqBuf[i] / 255;
          sumSq += v * v;
        }
        var rms = Math.sqrt(sumSq / Math.max(1, len));
        if (rms > 0.02) {
          return Math.min(1, rms * 1.85);
        }
      } catch (e) {}
    }

    // file:// 或兜底播放时，用魔性节奏包络精准驱动嘴巴与肚皮抖动
    var t = (nowMs() - finalePlayStartMs) * 0.001;
    var burst = Math.abs(Math.sin(t * 14.2));
    var wave = 0.55 + 0.45 * Math.sin(t * 3.8);
    return Math.min(1, Math.max(0.18, 0.22 + burst * wave * 0.78));
  }

  function nowMs() {
    return (global.performance && performance.now) ? performance.now() : Date.now();
  }

  // 单次音频节点播放完毕后自动断开连接，防止移动端 Web Audio 节点图内存泄漏
  function bindAutoDisconnect(sourceNode, nodes) {
    if (!sourceNode) return;
    sourceNode.onended = function () {
      try { sourceNode.disconnect(); } catch (e) {}
      if (nodes) {
        for (var i = 0; i < nodes.length; i++) {
          if (nodes[i]) {
            try { nodes[i].disconnect(); } catch (e2) {}
          }
        }
      }
      sourceNode.onended = null;
    };
  }

  function suspend() {
    stopNaigeJi();
    stopKangarooVoice();
    if (finalePlaying) {
      finalePausedBySuspend = true;
      clearFallbackLoopTimer();
    }
    if (finaleAudio && !finaleAudio.paused && !finaleAudio.ended) {
      try {
        finaleAudio.pause();
      } catch (e) {}
    }
    if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') {
      try {
        var p = ctx.suspend();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } catch (e) {}
    }
  }

  function resume() {
    var wasSuspended = finalePausedBySuspend;
    finalePausedBySuspend = false;
    if (!muted && finalePlaying && !finalePausedByGame && (wasSuspended || (finaleAudio && finaleAudio.paused))) {
      if (finaleUsingFallback) {
        startFallbackLaughLoop(finaleLoopDesired);
      } else if (finaleAudio) {
        try {
          finaleAudio.loop = finaleLoopDesired;
          finaleAudio.muted = false;
          var fp = finaleAudio.play();
          if (fp && typeof fp.catch === 'function') {
            fp.catch(function () {
              if (!muted && finalePlaying && !finalePausedByGame && !finalePausedBySuspend) {
                startFallbackLaughLoop(finaleLoopDesired);
              }
            });
          }
        } catch (e) {
          if (!muted && finalePlaying && !finalePausedByGame && !finalePausedBySuspend) {
            startFallbackLaughLoop(finaleLoopDesired);
          }
        }
      }
    }
    if (!muted && ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        var p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } catch (e) {}
    }
  }

  function initContext() {
    if (!AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(6, ctx.currentTime);
        compressor.attack.setValueAtTime(0.004, ctx.currentTime);
        compressor.release.setValueAtTime(0.14, ctx.currentTime);

        masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(muted ? 0 : 0.72, ctx.currentTime);

        compressor.connect(masterGain);
        masterGain.connect(ctx.destination);
        noiseBuffer = createNoiseBuffer(ctx);
      } catch (e) {
        ctx = null;
      }
    }
    return ctx;
  }

  function createNoiseBuffer(audioCtx) {
    var duration = 1.2;
    var length = Math.floor(audioCtx.sampleRate * duration);
    var buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  // 首次点击 / 触屏 / 按键解锁音频上下文（兼容 iOS Safari 与现代浏览器）
  function unlock() {
    if (!finaleUnlocked) {
      preloadFinaleLaugh();
    }
    if (!jiUnlocked) {
      preloadNaigeJi();
    }
    if (!kangarooUnlocked) {
      preloadKangarooVoice();
    }
    var audioCtx = initContext();
    if (!audioCtx) return false;

    if (audioCtx.state === 'suspended') {
      try {
        var res = audioCtx.resume();
        if (res && typeof res.catch === 'function') {
          res.catch(function () {});
        }
      } catch (e) {}
    }

    if (!unlocked) {
      try {
        var silent = audioCtx.createBuffer(1, 1, 22050);
        var src = audioCtx.createBufferSource();
        src.buffer = silent;
        src.connect(audioCtx.destination);
        src.start(0);
        unlocked = true;
      } catch (e) {}
    }
    return true;
  }

  // 自动绑定首次用户交互以无感解锁 AudioContext
  function bindAutoUnlock() {
    var events = ['pointerdown', 'touchstart', 'mousedown', 'keydown'];
    function onFirstGesture() {
      unlock();
      if (ctx && ctx.state === 'running') {
        for (var i = 0; i < events.length; i++) {
          global.removeEventListener(events[i], onFirstGesture, true);
        }
      }
    }
    for (var i = 0; i < events.length; i++) {
      global.addEventListener(events[i], onFirstGesture, { capture: true, passive: true });
    }
  }
  bindAutoUnlock();

  function canPlay(key, minIntervalMs) {
    if (muted) return false;
    var audioCtx = initContext();
    if (!audioCtx) return false;
    if (audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (e) {}
      return false;
    }
    var t = nowMs();
    if (minIntervalMs > 0 && lastPlayTime[key] && (t - lastPlayTime[key]) < minIntervalMs) {
      return false;
    }
    lastPlayTime[key] = t;
    return true;
  }

  function setMuted(flag) {
    muted = !!flag;
    if (ctx && masterGain) {
      var t = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(t);
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, t, 0.015);
    }
    if (finaleAudio) {
      finaleAudio.muted = muted;
      if (muted && !finaleAudio.paused) {
        try { finaleAudio.pause(); } catch (e) {}
      } else if (!muted && finalePlaying && !finalePausedByGame && !finalePausedBySuspend) {
        if (finaleUsingFallback) {
          startFallbackLaughLoop(finaleLoopDesired);
        } else {
          try {
            finaleAudio.loop = finaleLoopDesired;
            var rp = finaleAudio.play();
            if (rp && typeof rp.catch === 'function') rp.catch(function () { startFallbackLaughLoop(finaleLoopDesired); });
          } catch (e2) {}
        }
      }
    } else if (!muted && finalePlaying && !finalePausedByGame && !finalePausedBySuspend && finaleUsingFallback) {
      startFallbackLaughLoop(finaleLoopDesired);
    }
    if (muted) clearFallbackLoopTimer();
    if (jiAudio) {
      jiAudio.muted = muted;
      if (muted) stopNaigeJi();
    }
    if (kangarooAudio) {
      kangarooAudio.muted = muted;
      if (muted) stopKangarooVoice();
    }
    try {
      global.localStorage && global.localStorage.setItem('test_naiwa_trial_nightmare_muted', muted ? '1' : '0');
    } catch (e) {}
    return muted;
  }

  function toggleMute() {
    unlock();
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  // 读取上次静音偏好
  try {
    if (global.localStorage && global.localStorage.getItem('test_naiwa_trial_nightmare_muted') === '1') {
      muted = true;
    }
  } catch (e) {}

  /* ========================================================================
     1. 割草沙沙声（带通滤波白噪快速扫频 + 轻微叶刃脆响）
     ======================================================================== */
  function playGrassCut() {
    if (!canPlay('grass', 45)) return;
    var t = ctx.currentTime;

    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    var offset = Math.random() * 0.6;

    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    var startFreq = 1800 + Math.random() * 650;
    bp.frequency.setValueAtTime(startFreq, t);
    bp.frequency.exponentialRampToValueAtTime(3400 + Math.random() * 800, t + 0.085);
    bp.Q.setValueAtTime(2.6, t);

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(compressor);

    bindAutoDisconnect(src, [bp, gain]);
    src.start(t, offset, 0.11);
  }

  /* ========================================================================
     2. 拾取经验球（清脆音阶连击爬升，tier: green / blue / purple / gold）
     ======================================================================== */
  function playExpPickup(tier) {
    if (!canPlay('exp', 38)) return;
    var t = ctx.currentTime;
    var now = nowMs();

    if (now - lastExpTime < 340) {
      expCombo = Math.min(expCombo + 1, 14);
    } else {
      expCombo = 0;
    }
    lastExpTime = now;

    // 五声音阶半音偏移，连吸经验球极度解压
    var pentatonic = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33];
    var tierBase = tier === 'gold' ? 740 : tier === 'purple' ? 620 : tier === 'blue' ? 540 : 480;
    var semitone = pentatonic[expCombo] || 0;
    var freq = tierBase * Math.pow(2, semitone / 12);

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = tier === 'gold' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.24, t + 0.075);

    var peak = tier === 'gold' ? 0.22 : 0.14;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (tier === 'gold' ? 0.19 : 0.11));

    osc.connect(gain);
    gain.connect(compressor);
    bindAutoDisconnect(osc, [gain]);
    osc.start(t);
    osc.stop(t + 0.21);

    // 金色大经验核附加一个高八度闪亮泛音
    if (tier === 'gold') {
      var spark = ctx.createOscillator();
      var sGain = ctx.createGain();
      spark.type = 'sine';
      spark.frequency.setValueAtTime(freq * 2, t + 0.03);
      sGain.gain.setValueAtTime(0.001, t + 0.03);
      sGain.gain.linearRampToValueAtTime(0.14, t + 0.045);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      spark.connect(sGain);
      sGain.connect(compressor);
      bindAutoDisconnect(spark, [sGain]);
      spark.start(t + 0.03);
      spark.stop(t + 0.26);
    }
  }

  /* ========================================================================
     3. 升级提示（明亮上行大三和弦琶音 + 闪亮收尾）
     ======================================================================== */
  function playLevelUp() {
    if (!canPlay('levelup', 120)) return;
    var t = ctx.currentTime;
    var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]; // C5 E5 G5 C6 E6

    for (var i = 0; i < notes.length; i++) {
      var start = t + i * 0.068;
      var osc = ctx.createOscillator();
      var osc2 = ctx.createOscillator();
      var gain = ctx.createGain();

      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(notes[i], start);
      osc2.frequency.setValueAtTime(notes[i] * 2, start);

      var dur = (i === notes.length - 1) ? 0.42 : 0.18;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.20, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(compressor);

      bindAutoDisconnect(osc, [osc2, gain]);
      bindAutoDisconnect(osc2);
      osc.start(start);
      osc2.start(start);
      osc.stop(start + dur + 0.02);
      osc2.stop(start + dur + 0.02);
    }
  }

  /* ========================================================================
     4. 受击音效（玩家受伤沉闷冲击 / 敌人命中轻脆打击）
     ======================================================================== */
  function playPlayerHit() {
    if (!canPlay('player_hit', 140)) return;
    var t = ctx.currentTime;

    // 低频下坠重击
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(195, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.18);

    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, t);
    lp.frequency.exponentialRampToValueAtTime(140, t + 0.18);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.32, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.21);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(compressor);
    bindAutoDisconnect(osc, [lp, gain]);
    osc.start(t);
    osc.stop(t + 0.22);

    // 轻微噪音撞击层
    var nSrc = ctx.createBufferSource();
    nSrc.buffer = noiseBuffer;
    var nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.16, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    nSrc.connect(nGain);
    nGain.connect(compressor);
    bindAutoDisconnect(nSrc, [nGain]);
    nSrc.start(t, 0.1, 0.1);
  }

  function playHit() {
    if (!canPlay('enemy_hit', 36)) return;
    var t = ctx.currentTime;

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'triangle';
    var f = 220 + Math.random() * 90;
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(88, t + 0.055);

    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

    osc.connect(gain);
    gain.connect(compressor);
    bindAutoDisconnect(osc, [gain]);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  /* ========================================================================
     5. 暴击音效（高能双频裂击 + 金属脆响）
     ======================================================================== */
  function playCrit() {
    if (!canPlay('crit', 52)) return;
    var t = ctx.currentTime;

    // 主冲击下扫
    var punch = ctx.createOscillator();
    var pGain = ctx.createGain();
    punch.type = 'square';
    punch.frequency.setValueAtTime(520, t);
    punch.frequency.exponentialRampToValueAtTime(115, t + 0.09);
    pGain.gain.setValueAtTime(0.18, t);
    pGain.gain.exponentialRampToValueAtTime(0.001, t + 0.10);
    punch.connect(pGain);
    pGain.connect(compressor);
    bindAutoDisconnect(punch, [pGain]);
    punch.start(t);
    punch.stop(t + 0.11);

    // 高频金属叮鸣
    var ding = ctx.createOscillator();
    var dGain = ctx.createGain();
    ding.type = 'triangle';
    ding.frequency.setValueAtTime(1480, t);
    ding.frequency.exponentialRampToValueAtTime(2220, t + 0.05);
    dGain.gain.setValueAtTime(0.20, t);
    dGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    ding.connect(dGain);
    dGain.connect(compressor);
    bindAutoDisconnect(ding, [dGain]);
    ding.start(t);
    ding.stop(t + 0.16);
  }

  /* ========================================================================
     6. Boss 降临警报（普通生肖警报 / 终极奶蛙重低音警报 / 彩蛋柔和金铃）
     ======================================================================== */
  function playBossAlert(kind) {
    if (!canPlay('boss_alert', 280)) return;
    var t = ctx.currentTime;

    if (kind === 'easter') {
      // 和平彩蛋 Boss：俏皮金色八音盒提示音
      var chimes = [784, 987.77, 1174.66, 1567.98];
      for (var c = 0; c < chimes.length; c++) {
        var ct = t + c * 0.08;
        var co = ctx.createOscillator();
        var cg = ctx.createGain();
        co.type = 'sine';
        co.frequency.setValueAtTime(chimes[c], ct);
        cg.gain.setValueAtTime(0.001, ct);
        cg.gain.linearRampToValueAtTime(0.22, ct + 0.012);
        cg.gain.exponentialRampToValueAtTime(0.001, ct + 0.34);
        co.connect(cg);
        cg.connect(compressor);
        co.start(ct);
        co.stop(ct + 0.36);
      }
      return;
    }

    var isFinal = (kind === 'final' || kind === 'rage');
    var cycles = isFinal ? 3 : 2;
    var step = isFinal ? 0.28 : 0.32;

    for (var i = 0; i < cycles; i++) {
      var st = t + i * step;
      var osc = ctx.createOscillator();
      var sub = ctx.createOscillator();
      var lp = ctx.createBiquadFilter();
      var gain = ctx.createGain();

      osc.type = 'sawtooth';
      sub.type = 'triangle';
      var lowF = isFinal ? 190 : 240;
      var highF = isFinal ? 460 : 520;

      osc.frequency.setValueAtTime(lowF, st);
      osc.frequency.exponentialRampToValueAtTime(highF, st + step * 0.55);
      osc.frequency.exponentialRampToValueAtTime(lowF * 0.9, st + step * 0.92);

      sub.frequency.setValueAtTime(lowF * 0.5, st);
      sub.frequency.exponentialRampToValueAtTime(highF * 0.5, st + step * 0.55);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, st);

      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(isFinal ? 0.28 : 0.22, st + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, st + step * 0.94);

      osc.connect(lp);
      sub.connect(lp);
      lp.connect(gain);
      gain.connect(compressor);

      osc.start(st);
      sub.start(st);
      osc.stop(st + step);
      sub.stop(st + step);
    }
  }

  /* ========================================================================
     7. 清屏炸弹（蓄压瞬爆 + 低频震荡冲击波 + 碎屑白噪余震）
     ======================================================================== */
  function playBomb() {
    if (!canPlay('bomb', 250)) return;
    var t = ctx.currentTime;

    // 1) 超低频震地波
    var sub = ctx.createOscillator();
    var subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(150, t);
    sub.frequency.exponentialRampToValueAtTime(28, t + 0.65);

    subGain.gain.setValueAtTime(0.001, t);
    subGain.gain.linearRampToValueAtTime(0.46, t + 0.015);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.72);

    sub.connect(subGain);
    subGain.connect(compressor);
    sub.start(t);
    sub.stop(t + 0.75);

    // 2) 爆轰滤波白噪
    var noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + 0.68);

    var nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, t);
    nGain.gain.linearRampToValueAtTime(0.38, t + 0.012);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.70);

    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(compressor);
    noise.start(t, 0, 0.74);

    // 3) 闪光能量清屏扫频
    var sweep = ctx.createOscillator();
    var swGain = ctx.createGain();
    sweep.type = 'triangle';
    sweep.frequency.setValueAtTime(880, t);
    sweep.frequency.exponentialRampToValueAtTime(110, t + 0.42);
    swGain.gain.setValueAtTime(0.18, t);
    swGain.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
    sweep.connect(swGain);
    swGain.connect(compressor);
    sweep.start(t);
    sweep.stop(t + 0.46);
  }

  /* ========================================================================
     8. 大笑奶蛙一二阶段魔性大笑音效（共振峰喉音合成“哈-哈-哈-哈！”）
        phase = 1：浑厚魔性捂肚大笑；
        phase = 2：频率明显加快、音高上扬且带癫狂抖动的狂暴大笑！
     ======================================================================== */
  function playNaiwaLaugh(phase) {
    var isPhase2 = (phase === 2);
    if (!canPlay('naiwa_laugh', isPhase2 ? 360 : 520)) return;
    var t = ctx.currentTime;

    var syllables = isPhase2 ? 7 : 5;
    var step = isPhase2 ? 0.095 : 0.155; // 二阶段频率显著加快
    var basePitch = isPhase2 ? 255 : 185;
    var formantF1 = isPhase2 ? 980 : 760;  // "A" 元音口腔共振峰

    for (var i = 0; i < syllables; i++) {
      var st = t + i * step;
      var dur = step * 0.84;

      // 每个“哈”音的魔性音高曲线（一阶段下滑憨笑，二阶段先飙高再狂甩）
      var pitch = basePitch * (isPhase2
        ? (1.0 + 0.08 * Math.sin(i * 1.4) + i * 0.045)
        : (1.06 - i * 0.045));

      var osc = ctx.createOscillator();
      var oscSub = ctx.createOscillator();
      osc.type = 'sawtooth';
      oscSub.type = 'triangle';

      osc.frequency.setValueAtTime(pitch * 1.12, st);
      osc.frequency.exponentialRampToValueAtTime(pitch * (isPhase2 ? 0.94 : 0.82), st + dur);

      oscSub.frequency.setValueAtTime(pitch * 0.52, st);
      oscSub.frequency.exponentialRampToValueAtTime(pitch * 0.44, st + dur);

      // 共振峰带通滤波器模拟蛙嘴张大后的“哈哈哈”喉腔共鸣
      var formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(formantF1 * (isPhase2 ? 1.15 : 1.0), st);
      formant.frequency.exponentialRampToValueAtTime(formantF1 * 0.72, st + dur);
      formant.Q.setValueAtTime(isPhase2 ? 4.2 : 3.2, st);

      // 胸腔共鸣低频补偿
      var bodyFilter = ctx.createBiquadFilter();
      bodyFilter.type = 'lowpass';
      bodyFilter.frequency.setValueAtTime(isPhase2 ? 1800 : 1200, st);

      var gain = ctx.createGain();
      var amp = isPhase2 ? 0.34 : 0.28;
      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(amp, st + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.001, st + dur);

      osc.connect(formant);
      formant.connect(gain);
      oscSub.connect(bodyFilter);
      bodyFilter.connect(gain);
      gain.connect(compressor);

      bindAutoDisconnect(osc, [formant]);
      bindAutoDisconnect(oscSub, [bodyFilter, gain]);
      osc.start(st);
      oscSub.start(st);
      osc.stop(st + dur + 0.015);
      oscSub.stop(st + dur + 0.015);

      // 每个“哈”起音叠一点气声噪音，让笑声更魔性有肉感
      var breath = ctx.createBufferSource();
      breath.buffer = noiseBuffer;
      var bBp = ctx.createBiquadFilter();
      bBp.type = 'bandpass';
      bBp.frequency.setValueAtTime(isPhase2 ? 1600 : 1150, st);
      bBp.Q.setValueAtTime(2.2, st);
      var bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.001, st);
      bGain.gain.linearRampToValueAtTime(isPhase2 ? 0.13 : 0.09, st + 0.01);
      bGain.gain.exponentialRampToValueAtTime(0.001, st + dur * 0.55);

      breath.connect(bBp);
      bBp.connect(bGain);
      bGain.connect(compressor);
      bindAutoDisconnect(breath, [bBp, bGain]);
      breath.start(st, (i * 0.13) % 0.7, dur * 0.6);
    }
  }

  /* ========================================================================
     9. 辅助实用音效：拾取道具 / 落雷 / 神装 / 按钮 / 胜负结算
     ======================================================================== */
  function playPickup(kind) {
    if (!canPlay('pickup_' + kind, 70)) return;
    var t = ctx.currentTime;

    if (kind === 'heart') {
      var seq = [523.25, 659.25, 783.99];
      for (var i = 0; i < seq.length; i++) {
        var o = ctx.createOscillator();
        var g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(seq[i], t + i * 0.055);
        g.gain.setValueAtTime(0.001, t + i * 0.055);
        g.gain.linearRampToValueAtTime(0.18, t + i * 0.055 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.15);
        o.connect(g);
        g.connect(compressor);
        bindAutoDisconnect(o, [g]);
        o.start(t + i * 0.055);
        o.stop(t + i * 0.055 + 0.16);
      }
      return;
    }

    if (kind === 'magnet') {
      var m = ctx.createOscillator();
      var mg = ctx.createGain();
      m.type = 'sine';
      m.frequency.setValueAtTime(260, t);
      m.frequency.exponentialRampToValueAtTime(1180, t + 0.34);
      mg.gain.setValueAtTime(0.001, t);
      mg.gain.linearRampToValueAtTime(0.22, t + 0.04);
      mg.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      m.connect(mg);
      mg.connect(compressor);
      bindAutoDisconnect(m, [mg]);
      m.start(t);
      m.stop(t + 0.38);
      return;
    }

    // 默认彩蛋神装获得华丽音效
    var relicNotes = [587.33, 739.99, 880, 1174.66, 1479.98];
    for (var r = 0; r < relicNotes.length; r++) {
      var rt = t + r * 0.06;
      var ro = ctx.createOscillator();
      var rg = ctx.createGain();
      ro.type = 'triangle';
      ro.frequency.setValueAtTime(relicNotes[r], rt);
      rg.gain.setValueAtTime(0.001, rt);
      rg.gain.linearRampToValueAtTime(0.22, rt + 0.012);
      rg.gain.exponentialRampToValueAtTime(0.001, rt + 0.32);
      ro.connect(rg);
      rg.connect(compressor);
      bindAutoDisconnect(ro, [rg]);
      ro.start(rt);
      ro.stop(rt + 0.34);
    }
  }

  function playThunder() {
    if (!canPlay('thunder', 90)) return;
    var t = ctx.currentTime;

    var n = ctx.createBufferSource();
    n.buffer = noiseBuffer;
    var hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1400, t);
    hp.frequency.exponentialRampToValueAtTime(260, t + 0.22);
    hp.Q.setValueAtTime(1.1, t);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    n.connect(hp);
    hp.connect(g);
    g.connect(compressor);
    bindAutoDisconnect(n, [hp, g]);
    n.start(t, Math.random() * 0.4, 0.26);
  }

  function playUiClick() {
    if (!canPlay('ui_click', 40)) return;
    var t = ctx.currentTime;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(640, t);
    o.frequency.exponentialRampToValueAtTime(920, t + 0.045);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    o.connect(g);
    g.connect(compressor);
    bindAutoDisconnect(o, [g]);
    o.start(t);
    o.stop(t + 0.06);
  }

  function playFakeVictoryFanfare() {
    if (!canPlay('fake_win', 500)) return;
    var t = ctx.currentTime;
    var notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    for (var i = 0; i < notes.length; i++) {
      var st = t + i * 0.085;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(notes[i], st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.24, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.36);
      o.connect(g);
      g.connect(compressor);
      bindAutoDisconnect(o, [g]);
      o.start(st);
      o.stop(st + 0.38);
    }
  }

  function playGlitchCrack() {
    if (!canPlay('glitch_crack', 220)) return;
    var t = ctx.currentTime;
    var n = ctx.createBufferSource();
    n.buffer = noiseBuffer;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, t);
    bp.frequency.exponentialRampToValueAtTime(340, t + 0.28);
    bp.Q.setValueAtTime(2.5, t);
    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.32, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(compressor);
    bindAutoDisconnect(n, [bp, ng]);
    n.start(t, 0.08, 0.32);

    var o = ctx.createOscillator();
    var og = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(310, t);
    o.frequency.setValueAtTime(145, t + 0.08);
    o.frequency.setValueAtTime(420, t + 0.15);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.32);
    og.gain.setValueAtTime(0.18, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.33);
    o.connect(og);
    og.connect(compressor);
    bindAutoDisconnect(o, [og]);
    o.start(t);
    o.stop(t + 0.35);
  }

  function playMartialWhoosh() {
    if (!canPlay('martial_whoosh', 140)) return;
    var t = ctx.currentTime;
    var n = ctx.createBufferSource();
    n.buffer = noiseBuffer;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(550, t);
    bp.frequency.exponentialRampToValueAtTime(1850, t + 0.09);
    bp.frequency.exponentialRampToValueAtTime(480, t + 0.24);
    bp.Q.setValueAtTime(1.8, t);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.30, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    n.connect(bp);
    bp.connect(g);
    g.connect(compressor);
    bindAutoDisconnect(n, [bp, g]);
    n.start(t, 0.12, 0.28);

    var o = ctx.createOscillator();
    var og = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(75, t + 0.18);
    og.gain.setValueAtTime(0.22, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.20);
    o.connect(og);
    og.connect(compressor);
    bindAutoDisconnect(o, [og]);
    o.start(t);
    o.stop(t + 0.22);
  }

  function playBullRoar() {
    if (!canPlay('bull_roar', 300)) return;
    var t = ctx.currentTime;
    var o = ctx.createOscillator();
    var og = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(125, t);
    o.frequency.exponentialRampToValueAtTime(62, t + 0.42);
    og.gain.setValueAtTime(0.001, t);
    og.gain.linearRampToValueAtTime(0.26, t + 0.05);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
    o.connect(og);
    og.connect(compressor);
    bindAutoDisconnect(o, [og]);
    o.start(t);
    o.stop(t + 0.46);
  }

  function playBoingJump() {
    if (!canPlay('boing_jump', 120)) return;
    var t = ctx.currentTime;
    var o = ctx.createOscillator();
    var og = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(175, t);
    o.frequency.exponentialRampToValueAtTime(520, t + 0.16);
    o.frequency.exponentialRampToValueAtTime(340, t + 0.24);
    og.gain.setValueAtTime(0.001, t);
    og.gain.linearRampToValueAtTime(0.22, t + 0.02);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    o.connect(og);
    og.connect(compressor);
    bindAutoDisconnect(o, [og]);
    o.start(t);
    o.stop(t + 0.28);
  }

  function playCandyPickup() {
    if (!canPlay('candy_pickup', 120)) return;
    var t = ctx.currentTime;
    var o = ctx.createOscillator();
    var og = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(340, t);
    o.frequency.exponentialRampToValueAtTime(1080, t + 0.14);
    o.frequency.exponentialRampToValueAtTime(720, t + 0.28);
    og.gain.setValueAtTime(0.001, t);
    og.gain.linearRampToValueAtTime(0.28, t + 0.025);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
    o.connect(og);
    og.connect(compressor);
    bindAutoDisconnect(o, [og]);
    o.start(t);
    o.stop(t + 0.32);
  }

  /* ========================================================================
     10. 隐藏禁忌 Boss「奶虫」专属轻量合成音效（节点播完自动 stop + disconnect）
     ======================================================================== */
  function playNaichongEmerge() {
    if (!canPlay('naichong_emerge', 500)) return;
    var t = ctx.currentTime;

    // 1) 地底巨洞塌陷超低频震鸣
    var sub = ctx.createOscillator();
    var subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(92, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + 1.02);
    subGain.gain.setValueAtTime(0.001, t);
    subGain.gain.linearRampToValueAtTime(0.42, t + 0.06);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
    sub.connect(subGain);
    subGain.connect(compressor);
    bindAutoDisconnect(sub, [subGain]);
    sub.start(t);
    sub.stop(t + 1.08);

    // 2) 巨虫破土低吼锯齿层
    var growl = ctx.createOscillator();
    var lp = ctx.createBiquadFilter();
    var gGain = ctx.createGain();
    growl.type = 'sawtooth';
    growl.frequency.setValueAtTime(118, t + 0.05);
    growl.frequency.exponentialRampToValueAtTime(64, t + 0.55);
    growl.frequency.exponentialRampToValueAtTime(46, t + 0.96);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(440, t + 0.05);
    lp.frequency.exponentialRampToValueAtTime(130, t + 0.96);
    lp.Q.setValueAtTime(3.2, t + 0.05);
    gGain.gain.setValueAtTime(0.001, t + 0.05);
    gGain.gain.linearRampToValueAtTime(0.28, t + 0.16);
    gGain.gain.exponentialRampToValueAtTime(0.001, t + 0.98);
    growl.connect(lp);
    lp.connect(gGain);
    gGain.connect(compressor);
    bindAutoDisconnect(growl, [lp, gGain]);
    growl.start(t + 0.05);
    growl.stop(t + 1.00);

    // 3) 泥石崩裂白噪
    var rubble = ctx.createBufferSource();
    rubble.buffer = noiseBuffer;
    var rLp = ctx.createBiquadFilter();
    rLp.type = 'lowpass';
    rLp.frequency.setValueAtTime(920, t);
    rLp.frequency.exponentialRampToValueAtTime(175, t + 0.85);
    var rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.001, t);
    rGain.gain.linearRampToValueAtTime(0.30, t + 0.04);
    rGain.gain.exponentialRampToValueAtTime(0.001, t + 0.86);
    rubble.connect(rLp);
    rLp.connect(rGain);
    rGain.connect(compressor);
    bindAutoDisconnect(rubble, [rLp, rGain]);
    rubble.start(t, 0.05, 0.88);
    rubble.stop(t + 0.88);
  }

  function playNaichongZap() {
    if (!canPlay('naichong_zap', 95)) return;
    var t = ctx.currentTime;

    // 1) 触角高压电弧抖动
    var arc = ctx.createOscillator();
    var bp = ctx.createBiquadFilter();
    var aGain = ctx.createGain();
    arc.type = 'sawtooth';
    arc.frequency.setValueAtTime(1450, t);
    arc.frequency.setValueAtTime(640, t + 0.04);
    arc.frequency.setValueAtTime(1820, t + 0.085);
    arc.frequency.exponentialRampToValueAtTime(360, t + 0.19);
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, t);
    bp.Q.setValueAtTime(2.8, t);
    aGain.gain.setValueAtTime(0.001, t);
    aGain.gain.linearRampToValueAtTime(0.24, t + 0.01);
    aGain.gain.exponentialRampToValueAtTime(0.001, t + 0.20);
    arc.connect(bp);
    bp.connect(aGain);
    aGain.connect(compressor);
    bindAutoDisconnect(arc, [bp, aGain]);
    arc.start(t);
    arc.stop(t + 0.21);

    // 2) 高频电火花爆裂声
    var spark = ctx.createBufferSource();
    spark.buffer = noiseBuffer;
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2200, t);
    var sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.001, t);
    sGain.gain.linearRampToValueAtTime(0.20, t + 0.008);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    spark.connect(hp);
    hp.connect(sGain);
    sGain.connect(compressor);
    bindAutoDisconnect(spark, [hp, sGain]);
    spark.start(t, Math.random() * 0.4, 0.15);
    spark.stop(t + 0.15);
  }

  function playNaichongBurrow() {
    if (!canPlay('naichong_burrow', 180)) return;
    var t = ctx.currentTime;

    // 1) 钻地/破土低频震击
    var thud = ctx.createOscillator();
    var tGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(135, t);
    thud.frequency.exponentialRampToValueAtTime(36, t + 0.40);
    tGain.gain.setValueAtTime(0.001, t);
    tGain.gain.linearRampToValueAtTime(0.36, t + 0.02);
    tGain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    thud.connect(tGain);
    tGain.connect(compressor);
    bindAutoDisconnect(thud, [tGain]);
    thud.start(t);
    thud.stop(t + 0.44);

    // 2) 碎土喷溅带通噪
    var dirt = ctx.createBufferSource();
    dirt.buffer = noiseBuffer;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(480, t);
    bp.frequency.exponentialRampToValueAtTime(140, t + 0.36);
    bp.Q.setValueAtTime(1.5, t);
    var dGain = ctx.createGain();
    dGain.gain.setValueAtTime(0.001, t);
    dGain.gain.linearRampToValueAtTime(0.26, t + 0.025);
    dGain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    dirt.connect(bp);
    bp.connect(dGain);
    dGain.connect(compressor);
    bindAutoDisconnect(dirt, [bp, dGain]);
    dirt.start(t, Math.random() * 0.35, 0.40);
    dirt.stop(t + 0.40);
  }

  function playNaichongWeb() {
    if (!canPlay('naichong_web', 110)) return;
    var t = ctx.currentTime;

    // 1) 粘稠奶丝弹射拉丝音
    var web = ctx.createOscillator();
    var wGain = ctx.createGain();
    web.type = 'sine';
    web.frequency.setValueAtTime(340, t);
    web.frequency.exponentialRampToValueAtTime(980, t + 0.07);
    web.frequency.exponentialRampToValueAtTime(510, t + 0.18);
    wGain.gain.setValueAtTime(0.001, t);
    wGain.gain.linearRampToValueAtTime(0.20, t + 0.015);
    wGain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    web.connect(wGain);
    wGain.connect(compressor);
    bindAutoDisconnect(web, [wGain]);
    web.start(t);
    web.stop(t + 0.20);

    // 2) 吐丝嘶声
    var hiss = ctx.createBufferSource();
    hiss.buffer = noiseBuffer;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, t);
    bp.frequency.exponentialRampToValueAtTime(3800, t + 0.15);
    bp.Q.setValueAtTime(3.2, t);
    var hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.001, t);
    hGain.gain.linearRampToValueAtTime(0.15, t + 0.015);
    hGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    hiss.connect(bp);
    bp.connect(hGain);
    hGain.connect(compressor);
    bindAutoDisconnect(hiss, [bp, hGain]);
    hiss.start(t, Math.random() * 0.45, 0.17);
    hiss.stop(t + 0.17);
  }

  function playResult(isWin, nightmareVictory) {
    if (!canPlay('result', 300)) return;
    var t = ctx.currentTime;
    var notes = nightmareVictory
      ? [130.81, 196, 261.63, 311.13, 392, 523.25, 622.25, 783.99, 1046.50]
      : isWin
      ? [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5]
      : [392.0, 349.23, 311.13, 261.63];
    var step = nightmareVictory ? 0.13 : (isWin ? 0.11 : 0.18);

    for (var i = 0; i < notes.length; i++) {
      var st = t + i * step;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = isWin ? 'triangle' : 'sawtooth';
      o.frequency.setValueAtTime(notes[i], st);

      var dur = (i === notes.length - 1) ? (nightmareVictory ? 0.95 : 0.55) : step * (nightmareVictory ? 2.4 : 1.1);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(isWin ? 0.24 : 0.16, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, st + dur);

      o.connect(g);
      g.connect(compressor);
      bindAutoDisconnect(o, [g]);
      o.start(st);
      o.stop(st + dur + 0.02);
    }
  }

  global.NaiwaAudio = {
    unlock: unlock,
    suspend: suspend,
    resume: resume,
    setMuted: setMuted,
    toggleMute: toggleMute,
    isMuted: isMuted,
    preloadFinaleLaugh: preloadFinaleLaugh,
    preloadNaigeJi: preloadNaigeJi,
    playNaigeJi: playNaigeJi,
    stopNaigeJi: stopNaigeJi,
    preloadKangarooVoice: preloadKangarooVoice,
    playKangarooVoice: playKangarooVoice,
    stopKangarooVoice: stopKangarooVoice,
    playFinaleLaugh: playFinaleLaugh,
    pauseFinaleLaugh: pauseFinaleLaugh,
    resumeFinaleLaugh: resumeFinaleLaugh,
    stopFinaleLaugh: stopFinaleLaugh,
    isFinaleLaughPlaying: isFinaleLaughPlaying,
    getFinaleLaughAmplitude: getFinaleLaughAmplitude,
    playGrassCut: playGrassCut,
    playExpPickup: playExpPickup,
    playLevelUp: playLevelUp,
    playPlayerHit: playPlayerHit,
    playHit: playHit,
    playCrit: playCrit,
    playBossAlert: playBossAlert,
    playBomb: playBomb,
    playNaiwaLaugh: playNaiwaLaugh,
    playPickup: playPickup,
    playThunder: playThunder,
    playUiClick: playUiClick,
    playFakeVictoryFanfare: playFakeVictoryFanfare,
    playGlitchCrack: playGlitchCrack,
    playMartialWhoosh: playMartialWhoosh,
    playBullRoar: playBullRoar,
    playBoingJump: playBoingJump,
    playCandyPickup: playCandyPickup,
    playNaichongEmerge: playNaichongEmerge,
    playNaichongZap: playNaichongZap,
    playNaichongBurrow: playNaichongBurrow,
    playNaichongWeb: playNaichongWeb,
    playResult: playResult
  };
})(window);
