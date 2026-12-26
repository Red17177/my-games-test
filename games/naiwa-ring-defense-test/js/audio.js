(function (global) {
  "use strict";

  var NS = (global.NaiwaRingDefense = global.NaiwaRingDefense || {});

  function createAudioEngine() {
    var ctx = null;
    var muted = false;
    var channelOsc = null;
    var channelGain = null;
    var storageKey = (NS.CONFIG && NS.CONFIG.STORAGE_KEYS && NS.CONFIG.STORAGE_KEYS.MUTED) || "test_naiwa_ring_muted";

    try {
      muted = global.localStorage && global.localStorage.getItem(storageKey) === "1";
    } catch (e) {
      muted = false;
    }

    function ensureContext() {
      if (muted) return null;
      if (!ctx) {
        var AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        try {
          ctx = new AudioCtx();
        } catch (e) {
          return null;
        }
      }
      if (ctx && ctx.state === "suspended") {
        try {
          ctx.resume();
        } catch (e) {}
      }
      return ctx;
    }

    function playTone(opts) {
      var c = ensureContext();
      if (!c) return;
      var now = c.currentTime + (opts.delay || 0);
      var dur = opts.duration || 0.12;
      var osc = c.createOscillator();
      var gain = c.createGain();
      osc.type = opts.type || "sine";
      osc.frequency.setValueAtTime(opts.freq || 440, now);
      if (opts.freqEnd && opts.freqEnd !== opts.freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(24, opts.freqEnd), now + dur);
      }
      var vol = opts.volume != null ? opts.volume : 0.14;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + Math.min(0.015, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    function playNoise(opts) {
      var c = ensureContext();
      if (!c) return;
      var dur = opts.duration || 0.12;
      var sampleRate = c.sampleRate;
      var len = Math.max(1, Math.floor(sampleRate * dur));
      var buffer = c.createBuffer(1, len, sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
      }
      var src = c.createBufferSource();
      src.buffer = buffer;

      var filter = c.createBiquadFilter();
      filter.type = opts.filterType || "bandpass";
      filter.frequency.value = opts.freq || 900;
      filter.Q.value = opts.q || 1.2;

      var gain = c.createGain();
      var now = c.currentTime + (opts.delay || 0);
      gain.gain.setValueAtTime(opts.volume != null ? opts.volume : 0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start(now);
      src.stop(now + dur + 0.02);
    }

    function startChannelHum(isDismantle) {
      stopSustained();
      var c = ensureContext();
      if (!c) return;
      try {
        var now = c.currentTime;
        channelOsc = c.createOscillator();
        channelGain = c.createGain();
        channelOsc.type = isDismantle ? "sawtooth" : "triangle";
        channelOsc.frequency.setValueAtTime(isDismantle ? 190 : 280, now);
        channelOsc.frequency.linearRampToValueAtTime(isDismantle ? 120 : 520, now + 1.2);
        channelGain.gain.setValueAtTime(0.0001, now);
        channelGain.gain.linearRampToValueAtTime(0.055, now + 0.08);
        channelOsc.connect(channelGain);
        channelGain.connect(c.destination);
        channelOsc.start(now);
      } catch (e) {
        stopSustained();
      }
    }

    function stopSustained() {
      if (channelOsc) {
        try {
          channelOsc.stop();
          channelOsc.disconnect();
        } catch (e) {}
        channelOsc = null;
      }
      if (channelGain) {
        try {
          channelGain.disconnect();
        } catch (e) {}
        channelGain = null;
      }
    }

    // 16 种游戏核心程序化音效
    function play(name) {
      if (muted) return;
      switch (name) {
        case "shoot":
          playTone({ type: "triangle", freq: 520, freqEnd: 290, duration: 0.09, volume: 0.11 });
          break;
        case "hit_stone":
          playNoise({ freq: 720, duration: 0.07, volume: 0.11 });
          playTone({ type: "square", freq: 180, freqEnd: 95, duration: 0.06, volume: 0.07 });
          break;
        case "hit_metal":
          playTone({ type: "square", freq: 980, freqEnd: 640, duration: 0.07, volume: 0.09 });
          playTone({ type: "sine", freq: 1620, freqEnd: 1180, duration: 0.09, volume: 0.06 });
          break;
        case "ring_refract":
          playTone({ type: "sine", freq: 880, freqEnd: 1320, duration: 0.09, volume: 0.09 });
          break;
        case "ring_split":
          playTone({ type: "triangle", freq: 660, freqEnd: 1180, duration: 0.1, volume: 0.1 });
          playTone({ type: "sine", freq: 990, freqEnd: 1480, duration: 0.09, delay: 0.03, volume: 0.08 });
          break;
        case "ring_frost":
          playTone({ type: "sine", freq: 1480, freqEnd: 980, duration: 0.12, volume: 0.09 });
          break;
        case "ring_flame":
          playNoise({ filterType: "lowpass", freq: 620, duration: 0.14, volume: 0.12 });
          break;
        case "ring_lightning":
          playNoise({ filterType: "highpass", freq: 1800, duration: 0.08, volume: 0.11 });
          playTone({ type: "sawtooth", freq: 1200, freqEnd: 420, duration: 0.09, volume: 0.07 });
          break;
        case "pickup_frog":
          playTone({ type: "sine", freq: 440, freqEnd: 660, duration: 0.1, volume: 0.13 });
          playTone({ type: "sine", freq: 660, freqEnd: 880, duration: 0.12, delay: 0.07, volume: 0.12 });
          break;
        case "deliver_frog":
          playTone({ type: "triangle", freq: 523, freqEnd: 523, duration: 0.09, volume: 0.14 });
          playTone({ type: "triangle", freq: 659, freqEnd: 659, duration: 0.09, delay: 0.07, volume: 0.14 });
          playTone({ type: "triangle", freq: 784, freqEnd: 1046, duration: 0.18, delay: 0.14, volume: 0.15 });
          break;
        case "ring_place":
          playTone({ type: "triangle", freq: 320, freqEnd: 640, duration: 0.14, volume: 0.14 });
          playTone({ type: "sine", freq: 640, freqEnd: 960, duration: 0.15, delay: 0.06, volume: 0.11 });
          break;
        case "ring_rotate":
          playTone({ type: "sine", freq: 720, freqEnd: 860, duration: 0.06, volume: 0.09 });
          break;
        case "ring_dismantle":
          playTone({ type: "sawtooth", freq: 360, freqEnd: 160, duration: 0.16, volume: 0.1 });
          break;
        case "enemy_shatter":
          playNoise({ freq: 520, duration: 0.16, volume: 0.15 });
          playTone({ type: "triangle", freq: 210, freqEnd: 68, duration: 0.15, volume: 0.11 });
          break;
        case "hurt":
          playTone({ type: "sawtooth", freq: 210, freqEnd: 95, duration: 0.16, volume: 0.14 });
          break;
        case "wave_clear":
          playTone({ type: "triangle", freq: 523, freqEnd: 523, duration: 0.11, volume: 0.13 });
          playTone({ type: "triangle", freq: 659, freqEnd: 659, duration: 0.11, delay: 0.09, volume: 0.13 });
          playTone({ type: "triangle", freq: 784, freqEnd: 1046, duration: 0.24, delay: 0.18, volume: 0.15 });
          break;
        case "boss_warn":
          playTone({ type: "sawtooth", freq: 140, freqEnd: 110, duration: 0.35, volume: 0.14 });
          playTone({ type: "sawtooth", freq: 165, freqEnd: 120, duration: 0.35, delay: 0.28, volume: 0.14 });
          break;
        case "revive":
          playTone({ type: "sine", freq: 392, freqEnd: 784, duration: 0.22, volume: 0.15 });
          playTone({ type: "sine", freq: 587, freqEnd: 1174, duration: 0.26, delay: 0.12, volume: 0.14 });
          break;
        case "gameover":
          playTone({ type: "triangle", freq: 360, freqEnd: 240, duration: 0.22, volume: 0.14 });
          playTone({ type: "triangle", freq: 240, freqEnd: 130, duration: 0.36, delay: 0.2, volume: 0.14 });
          break;
        default:
          break;
      }
    }

    function setMuted(val) {
      muted = !!val;
      if (muted) stopSustained();
      try {
        if (global.localStorage) {
          global.localStorage.setItem(storageKey, muted ? "1" : "0");
        }
      } catch (e) {}
      return muted;
    }

    function toggleMute() {
      return setMuted(!muted);
    }

    function isMuted() {
      return muted;
    }

    return {
      unlock: ensureContext,
      play: play,
      startChannelHum: startChannelHum,
      stopSustained: stopSustained,
      setMuted: setMuted,
      toggleMute: toggleMute,
      isMuted: isMuted
    };
  }

  NS.audio = createAudioEngine();
})(window);
