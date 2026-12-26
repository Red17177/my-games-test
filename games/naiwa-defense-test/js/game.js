/* =====================================================================
   保卫奶蛙 (Naiwa Defense) — 核心塔防主控脚本
   依赖顺序：player-store.js → config.js → audio.js → renderer.js → game.js
   特性：
   - 完整保卫萝卜式交互闭环（空地六星座建造轮盘、炮塔射程圈+升级Lv.3+80%拆除、
     点击障碍物/敌人挂集火准星、碎道具爆金币飞入顶栏并立即可建塔）
   - 12 座十二星座炮塔差异化战斗机制 + 12 位黄金圣斗士 Boss 专属技能
   - 1x/2x 倍速、暂停、重开、3 关直选、十二星座图鉴、一键横屏（原生锁屏 + CSS 90°双保险）
   - 胜利聚光特写 + 终点奶蛙捧腹大笑演出 + 站内笑声音频 + 全屏抛洒彩带 + 排行榜上报
   ===================================================================== */
(function (global) {
  'use strict';

  var Config = global.NaiwaDefenseConfig;
  var Audio = global.NaiwaDefenseAudio;
  var Renderer = global.NaiwaDefenseRenderer;

  if (!Config || !Renderer) {
    return;
  }

  var SAVE_KEY = 'test_naiwa_defense_progress_v1';
  var UNLOCK_STAGE_KEY = 'test_naiwa_defense_unlocked_stage_v1';
  var CONFETTI_COLORS = ['#ffd23f', '#ff6b5a', '#6ec84f', '#4eb7f5', '#ff9ec2', '#b983ff', '#fff7a8'];
  var FEEL_CFG = Config.COMBAT_FEEL || {
    hitstopMin: 0.016,
    hitstopMax: 0.095,
    shakeDecay: 14.0,
    maxShakePx: 9.0,
    inputBufferSec: 0.14,
    critHitstopBonus: 0.024,
    bossKillHitstop: 0.075,
    bossKillShake: 7.5,
    naiwaHurtHitstop: 0.045,
    naiwaHurtShake: 6.5
  };
  var MAX_SIM_STEP = 0.02;

  // ==================== 通用轻量对象池（零 GC 热路径） ====================
  var POOL_CAPS = Config.POOL_LIMITS || {
    projectiles: 220,
    effects: 260,
    coinFlies: 64,
    floatingTexts: 80,
    confetti: 240
  };

  function createObjectPool(factory, resetter, maxCap) {
    var freeList = [];
    var stats = { created: 0, reused: 0, dropped: 0, maxCap: maxCap };
    return {
      acquire: function () {
        var item;
        if (freeList.length > 0) {
          item = freeList.pop();
          stats.reused += 1;
        } else {
          item = factory();
          stats.created += 1;
        }
        resetter(item);
        return item;
      },
      release: function (item) {
        if (!item) return;
        resetter(item);
        if (freeList.length < maxCap) {
          freeList.push(item);
        } else {
          stats.dropped += 1;
        }
      },
      size: function () {
        return freeList.length;
      },
      getStats: function () {
        return {
          created: stats.created,
          reused: stats.reused,
          dropped: stats.dropped,
          pooled: freeList.length,
          maxCap: stats.maxCap
        };
      }
    };
  }

  function clearObjKeys(obj) {
    for (var k in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, k)) {
        delete obj[k];
      }
    }
  }

  function resetProjectileObj(p) {
    p.type = '';
    p.color = '';
    p.x = 0;
    p.y = 0;
    p.originX = 0;
    p.originY = 0;
    p.vx = 0;
    p.vy = 0;
    p.speed = 0;
    p.angle = 0;
    p.damage = 0;
    p.crit = false;
    p.target = null;
    p.targetX = 0;
    p.targetY = 0;
    p.splashRadius = 0;
    p.stunChance = 0;
    p.stunDuration = 0;
    p.slowFactor = 0;
    p.slowDuration = 0;
    p.poisonDps = 0;
    p.poisonDuration = 0;
    p.knockbackDist = 0;
    p.effectType = '';
    p.effectColor = '';
    p.effectFill = '';
    p.homing = false;
    p.homingCurved = false;
    p.straight = false;
    p.boomerang = false;
    p.returning = false;
    p.returnMult = 1;
    p.maxDist = 0;
    p.traveled = 0;
    p.pierceMax = 0;
    p.life = 0;
    p.radius = 0.16;
    if (p.hitIds) clearObjKeys(p.hitIds);
    else p.hitIds = {};
  }

  function resetEffectObj(ef) {
    ef.type = 'ring';
    ef.x = 0;
    ef.y = 0;
    ef.vx = 0;
    ef.vy = 0;
    ef.drag = 0;
    ef.radius = 0.85;
    ef.size = 4;
    ef.lineWidth = 0;
    ef.color = '#ffe46b';
    ef.fillColor = 'rgba(255, 224, 102, 0.28)';
    ef.life = 0;
    ef.maxLife = 0.35;
    ef.progress = null;
  }

  function resetCoinFlyObj(cf) {
    cf.startX = 0;
    cf.startY = 0;
    cf.t = 0;
    cf.speed = 1.6;
    cf.targetPxX = 180;
    cf.targetPxY = 26;
    cf.spin = 0;
  }

  function resetFloatingTextObj(ft) {
    ft.x = 0;
    ft.y = 0;
    ft.vx = 0;
    ft.vy = -0.95;
    ft.text = '';
    ft.color = '#ffffff';
    ft.crit = false;
    ft.size = 13;
    ft.life = 0.65;
    ft.maxLife = 0.65;
  }

  function resetConfettiObj(cf) {
    cf.x = 0;
    cf.y = 0;
    cf.vx = 0;
    cf.vy = 0;
    cf.g = 120;
    cf.rot = 0;
    cf.vrot = 0;
    cf.spinPhase = 0;
    cf.w = 8;
    cf.h = 4;
    cf.color = '#ffd23f';
    cf.life = 3.0;
    cf.maxLife = 4.2;
  }

  var projectilePool = createObjectPool(function () { return {}; }, resetProjectileObj, POOL_CAPS.projectiles);
  var effectPool = createObjectPool(function () { return {}; }, resetEffectObj, POOL_CAPS.effects);
  var coinFlyPool = createObjectPool(function () { return {}; }, resetCoinFlyObj, POOL_CAPS.coinFlies);
  var floatingTextPool = createObjectPool(function () { return {}; }, resetFloatingTextObj, POOL_CAPS.floatingTexts);
  var confettiPool = createObjectPool(function () { return {}; }, resetConfettiObj, POOL_CAPS.confetti);

  function swapPopAt(arr, index, pool) {
    var item = arr[index];
    var lastIdx = arr.length - 1;
    if (index !== lastIdx) {
      arr[index] = arr[lastIdx];
    }
    arr.pop();
    if (pool) pool.release(item);
  }

  function drainArrayToPool(arr, pool) {
    for (var i = arr.length - 1; i >= 0; i--) {
      pool.release(arr[i]);
    }
    arr.length = 0;
  }

  // ==================== 工具函数 ====================
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function distSq(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return dx * dx + dy * dy;
  }

  function dist2(ax, ay, bx, by) {
    return Math.sqrt(distSq(ax, ay, bx, by));
  }

  function isMobileDevice() {
    if (typeof navigator === 'undefined') return false;
    return /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent || '');
  }

  function medalRank(id) {
    if (id === 'gold') return 3;
    if (id === 'silver') return 2;
    if (id === 'bronze') return 1;
    return 0;
  }

  // ==================== 本地存档（记录每关最高分、金/银/铜奶蛙与顺序解锁进度） ====================
  function normalizeUnlockedStage(rawVal) {
    var maxIdx = Math.max(0, Config.STAGES.length - 1);
    var n = parseInt(rawVal, 10);
    if (isNaN(n)) return 0;
    return clamp(n, 0, maxIdx);
  }

  function loadSave() {
    var fallback = { stages: [{}, {}, {}], unlockedStageIndex: 0, muted: false };
    try {
      var unlockRaw = global.localStorage && global.localStorage.getItem(UNLOCK_STAGE_KEY);
      var raw = global.localStorage && global.localStorage.getItem(SAVE_KEY);
      var parsed = raw ? JSON.parse(raw) : null;
      if (!parsed || typeof parsed !== 'object') {
        fallback.unlockedStageIndex = unlockRaw !== null ? normalizeUnlockedStage(unlockRaw) : 0;
        return fallback;
      }
      if (!Array.isArray(parsed.stages)) parsed.stages = [{}, {}, {}];
      while (parsed.stages.length < Config.STAGES.length) parsed.stages.push({});
      if (unlockRaw !== null) {
        parsed.unlockedStageIndex = normalizeUnlockedStage(unlockRaw);
      } else {
        parsed.unlockedStageIndex = normalizeUnlockedStage(parsed.unlockedStageIndex);
      }
      return parsed;
    } catch (_e) {
      return fallback;
    }
  }

  function writeSave(data) {
    try {
      if (global.localStorage) {
        var unlocked = normalizeUnlockedStage(data && data.unlockedStageIndex);
        data.unlockedStageIndex = unlocked;
        global.localStorage.setItem(UNLOCK_STAGE_KEY, String(unlocked));
        global.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      }
    } catch (_e) {}
  }

  function isStageUnlocked(stageIdx) {
    var idx = stageIdx | 0;
    if (idx < 0 || idx >= Config.STAGES.length) return false;
    var unlocked = normalizeUnlockedStage(saveData && saveData.unlockedStageIndex);
    return idx <= unlocked;
  }

  function getLockedStageHint(stageIdx) {
    var idx = stageIdx | 0;
    if (idx > 0 && Config.STAGES[idx - 1]) {
      var prev = Config.STAGES[idx - 1];
      return '🔒 请先通关「' + prev.chapter + ' · ' + prev.name + '」解锁';
    }
    return '🔒 通关上一关后自动解锁';
  }

  function unlockNextStageAfterClear(clearedIdx) {
    var idx = clearedIdx | 0;
    var nextIdx = idx + 1;
    var curUnlocked = normalizeUnlockedStage(saveData && saveData.unlockedStageIndex);
    if (nextIdx < Config.STAGES.length && nextIdx > curUnlocked) {
      saveData.unlockedStageIndex = nextIdx;
      writeSave(saveData);
      return true;
    }
    writeSave(saveData);
    return false;
  }

  // ==================== DOM 缓存 ====================
  var dom = {};

  function cacheDom() {
    var ids = [
      'appShell', 'landscapeTipBar', 'btnTipLandscape', 'btnTipDismiss',
      'gameStage', 'gameCanvas', 'topHud', 'btnBackLobby', 'btnStageMap',
      'hudGoldPill', 'hudHpPill', 'hudGold', 'hudLives', 'hudMaxLives', 'hudStageName', 'hudWaveText',
      'hudNextBossTag', 'hudWaveProgressFill',
      'btnStartWave', 'btnStartWaveText', 'btnSpeed', 'speedLabel',
      'btnPause', 'pauseIcon', 'btnMute', 'muteIcon',
      'btnHudLandscape', 'hudLandscapeText',
      'bossBanner', 'bossBannerSymbol', 'bossBannerTitle', 'bossBannerSkill',
      'toastNotice', 'towerRosterBar', 'rosterHintText', 'rosterChips',
      'radialMenu', 'radialBuildPanel', 'radialBuildSlots',
      'radialUpgradePanel', 'radialTowerInfo', 'rtiName', 'rtiLevel', 'rtiStats',
      'btnUpgradeTower', 'upgradeBtnLabel', 'upgradeBtnCost',
      'btnSellTower', 'sellBtnRefund',
      'stageSelectOverlay', 'btnOpenLeaderboard', 'btnSelectMute', 'btnSelectLandscape',
      'stageCardGrid', 'btnCodexToggle',
      'codexModal', 'btnCloseCodex', 'codexGrid',
      'pauseModal', 'btnResume', 'btnRestartFromPause', 'btnBackToSelectFromPause', 'btnMuteFromPause',
      'resultModal', 'resultCard', 'resultMedalWrap', 'resultMedalIcon', 'resultMedalLabel',
      'resultTitle', 'resultSubtitle',
      'resStatWaves', 'resStatLives', 'resStatObs', 'resStatScore',
      'btnResultNext', 'btnResultRetry', 'btnResultSelect', 'btnResultLeaderboard'
    ];
    for (var i = 0; i < ids.length; i++) {
      dom[ids[i]] = document.getElementById(ids[i]);
    }
  }

  // ==================== 全局游戏运行态 ====================
  var saveData = loadSave();
  var canvas = null;
  var ctx = null;
  var stageCssW = 960;
  var stageCssH = 540;
  var currentLayout = null;
  var rafId = 0;
  var lastFrameTs = 0;

  // 横屏控制态（参考 thunder-crash）
  var virtualLandscape = false;
  var nativeLandscapeLocked = false;
  var tipDismissed = false;
  var resizeTimer1 = 0;
  var resizeTimer2 = 0;

  // UI 计时器
  var toastTimer = 0;
  var bossBannerTimer = 0;
  var nextEntityUid = 1;
  var lastHudGold = -1;

  // 核心战场状态
  var game = {
    screen: 'select', // select | playing
    phase: 'idle',    // idle | playing | paused | victory_celebration | victory | defeat
    stageIndex: 0,
    stage: Config.STAGES[0],
    pathSegments: [],
    totalPathLen: 1,
    speed: 1,
    time: 0,
    gold: 460,
    lives: 10,
    maxLives: 10,
    waveIndex: -1,         // 当前进行中的波次索引 (0-based)，-1 表示尚未出第一波
    wavesCleared: 0,
    waveSpawning: false,
    wavePrepTimer: 0,      // 距离下一波自动出怪的倒计时
    spawnQueue: [],
    waveClock: 0,

    // 实体集合
    obstacles: [],
    towers: [],
    enemies: [],
    projectiles: [],
    beams: [],
    effects: [],
    coinFlies: [],
    floatingTexts: [],
    confetti: [],

    // 交互选中
    selectedCell: null,
    selectedTower: null,
    focusTarget: null,     // { kind: 'obstacle' | 'enemy', ref }

    // 终点奶蛙状态与统计
    naiwaState: {
      hp: 10,
      maxHp: 10,
      mood: 'idle',
      hurtTimer: 0,
      laughTimer: 0,
      laughLevel: 0
    },
    kills: 0,
    bossKills: 0,
    obstaclesBroken: 0,
    totalObstacles: 0,
    victoryDelayTimer: 0,
    confettiEmitTimer: 0,
    scoreSubmitted: false,

    // 打击感总线与输入缓冲
    hitstopTimer: 0,
    shakeMag: 0,
    shakeX: 0,
    shakeY: 0,
    shakeDirX: 0,
    shakeDirY: 0,
    shakeBias: 0,
    shakePhase: 0,
    inputBuffer: null
  };

  // ==================== 打击感总线（顿帧 / 方向性微震屏 / 输入缓冲） ====================
  function triggerHitstop(durationSec) {
    if (!durationSec || durationSec <= 0) return;
    var dur = clamp(durationSec, FEEL_CFG.hitstopMin || 0.016, FEEL_CFG.hitstopMax || 0.095);
    game.hitstopTimer = Math.max(game.hitstopTimer || 0, dur);
  }

  function triggerShake(magnitude, dirX, dirY, bias) {
    if (!magnitude || magnitude <= 0) return;
    var maxPx = FEEL_CFG.maxShakePx || 9.0;
    var nextMag = Math.min(maxPx, Math.max(game.shakeMag || 0, magnitude));
    game.shakeMag = nextMag;
    if (typeof dirX === 'number' && typeof dirY === 'number') {
      var len = Math.sqrt(dirX * dirX + dirY * dirY);
      if (len > 0.001) {
        game.shakeDirX = dirX / len;
        game.shakeDirY = dirY / len;
        game.shakeBias = clamp(bias != null ? bias : 0.45, 0, 1);
      } else {
        game.shakeBias = 0;
      }
    } else {
      game.shakeBias = 0;
    }
  }

  function updateCombatFeel(rawDt) {
    if (game.hitstopTimer > 0) {
      game.hitstopTimer = Math.max(0, game.hitstopTimer - rawDt);
    }
    if (game.shakeMag > 0.04) {
      game.shakePhase += rawDt * 68;
      var decay = Math.exp(-(FEEL_CFG.shakeDecay || 14.0) * rawDt);
      game.shakeMag *= decay;
      var wave = Math.sin(game.shakePhase);
      var perpX = (Math.random() - 0.5) * 1.4;
      var perpY = (Math.random() - 0.5) * 1.4;
      var bias = game.shakeBias || 0;
      game.shakeX = (game.shakeDirX * wave * bias + perpX * (1 - bias * 0.55)) * game.shakeMag;
      game.shakeY = (game.shakeDirY * wave * bias + perpY * (1 - bias * 0.55)) * game.shakeMag;
    } else {
      game.shakeMag = 0;
      game.shakeX = 0;
      game.shakeY = 0;
    }
    if (game.inputBuffer) {
      game.inputBuffer.timer -= rawDt;
      if (game.inputBuffer.timer <= 0) {
        game.inputBuffer = null;
      } else if (game.hitstopTimer <= 0 && game.phase === 'playing') {
        var buffered = game.inputBuffer;
        game.inputBuffer = null;
        if (buffered.kind === 'pointer') {
          processCanvasPoint(buffered.pt);
        }
      }
    }
  }

  // ==================== 路径预计算（精确网格弧长采样） ====================
  function buildPathData(stage) {
    var wps = stage.waypoints || [];
    var segs = [];
    var total = 0;
    for (var i = 0; i < wps.length - 1; i++) {
      var x0 = wps[i][0] + 0.5;
      var y0 = wps[i][1] + 0.5;
      var x1 = wps[i + 1][0] + 0.5;
      var y1 = wps[i + 1][1] + 0.5;
      var len = dist2(x0, y0, x1, y1);
      if (len < 0.0001) continue;
      segs.push({
        x0: x0,
        y0: y0,
        x1: x1,
        y1: y1,
        len: len,
        startDist: total,
        endDist: total + len,
        angle: Math.atan2(y1 - y0, x1 - x0)
      });
      total += len;
    }
    game.pathSegments = segs;
    game.totalPathLen = Math.max(0.01, total);
  }

  function samplePathAtDist(d) {
    var segs = game.pathSegments;
    if (!segs.length) return { x: 0.5, y: 0.5, angle: 0, finished: true };
    if (d <= 0) {
      return { x: segs[0].x0, y: segs[0].y0, angle: segs[0].angle, finished: false };
    }
    if (d >= game.totalPathLen) {
      var last = segs[segs.length - 1];
      return { x: last.x1, y: last.y1, angle: last.angle, finished: true };
    }
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (d <= s.endDist || i === segs.length - 1) {
        var t = clamp((d - s.startDist) / s.len, 0, 1);
        return {
          x: s.x0 + (s.x1 - s.x0) * t,
          y: s.y0 + (s.y1 - s.y0) * t,
          angle: s.angle,
          finished: false
        };
      }
    }
    var fallback = segs[segs.length - 1];
    return { x: fallback.x1, y: fallback.y1, angle: fallback.angle, finished: true };
  }

  // ==================== 音频安全包装 ====================
  function safeAudio(method, arg) {
    if (!Audio || typeof Audio[method] !== 'function') return;
    try {
      Audio[method](arg);
    } catch (_e) {}
  }

  function syncMuteUI() {
    var muted = Audio && typeof Audio.isMuted === 'function' ? Audio.isMuted() : Boolean(saveData.muted);
    if (dom.btnMute) dom.btnMute.classList.toggle('is-muted', muted);
    if (dom.muteIcon) dom.muteIcon.textContent = muted ? '🔇' : '🔊';
    if (dom.btnSelectMute) dom.btnSelectMute.textContent = muted ? '🔇 静音' : '🔊 音效';
    if (dom.btnMuteFromPause) dom.btnMuteFromPause.textContent = muted ? '🔇 音效：关闭' : '🔊 音效：开启';
  }

  function toggleMute() {
    safeAudio('unlock');
    var next = Audio && typeof Audio.toggleMute === 'function' ? Audio.toggleMute() : !saveData.muted;
    saveData.muted = Boolean(next);
    writeSave(saveData);
    syncMuteUI();
    if (!next) safeAudio('playUiClick');
  }

  // ==================== 横屏切换（原生全屏锁屏 + CSS 90° 虚拟横屏双保险） ====================
  function isPhysicalPortrait() {
    var vw = global.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 960;
    var vh = global.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 540;
    return vh > vw;
  }

  function isCompactViewport() {
    var vw = global.innerWidth || 960;
    var vh = global.innerHeight || 540;
    return isMobileDevice() || Math.min(vw, vh) <= 560;
  }

  function updateOrientationUI() {
    var portrait = isPhysicalPortrait();
    if (!portrait && virtualLandscape) {
      virtualLandscape = false;
      if (dom.appShell) dom.appShell.classList.remove('is-virtual-landscape');
    }

    var showTip = !tipDismissed && !virtualLandscape && portrait && isCompactViewport();
    if (dom.landscapeTipBar) {
      dom.landscapeTipBar.classList.toggle('hidden', !showTip);
    }

    var active = Boolean(virtualLandscape || nativeLandscapeLocked);
    var label = virtualLandscape ? '还原' : '横屏';
    if (dom.btnHudLandscape) {
      dom.btnHudLandscape.classList.toggle('is-active', active);
      dom.btnHudLandscape.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    if (dom.hudLandscapeText) {
      dom.hudLandscapeText.textContent = label;
    }
    if (dom.btnSelectLandscape) {
      dom.btnSelectLandscape.classList.toggle('is-active', active);
      dom.btnSelectLandscape.setAttribute('aria-pressed', active ? 'true' : 'false');
      dom.btnSelectLandscape.textContent = virtualLandscape ? '📱 退出横屏' : '📱 横屏';
    }
  }

  function applyVirtualLandscape(enable) {
    virtualLandscape = Boolean(enable);
    if (dom.appShell) {
      dom.appShell.classList.toggle('is-virtual-landscape', virtualLandscape);
    }
    if (virtualLandscape) tipDismissed = true;
    updateOrientationUI();
    scheduleResizePass();
  }

  function tryExitNativeLandscape() {
    try {
      if (global.screen && global.screen.orientation && typeof global.screen.orientation.unlock === 'function') {
        global.screen.orientation.unlock();
      }
    } catch (_e1) {}
    try {
      var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (fsEl) {
        var exitFn = document.exitFullscreen || document.webkitExitFullscreen;
        if (typeof exitFn === 'function') {
          var p = exitFn.call(document);
          if (p && typeof p.catch === 'function') p.catch(function () {});
        }
      }
    } catch (_e2) {}
  }

  function toggleLandscapeMode() {
    safeAudio('unlock');
    safeAudio('playUiClick');

    if (virtualLandscape) {
      nativeLandscapeLocked = false;
      tryExitNativeLandscape();
      applyVirtualLandscape(false);
      return;
    }

    if (nativeLandscapeLocked) {
      nativeLandscapeLocked = false;
      tryExitNativeLandscape();
      updateOrientationUI();
      scheduleResizePass();
      return;
    }

    if (!isPhysicalPortrait()) {
      try {
        var docEl0 = document.documentElement;
        var reqFs0 = docEl0 && (docEl0.requestFullscreen || docEl0.webkitRequestFullscreen);
        if (typeof reqFs0 === 'function') {
          var p0 = reqFs0.call(docEl0);
          if (p0 && typeof p0.catch === 'function') p0.catch(function () {});
        }
      } catch (_e0) {}
      updateOrientationUI();
      scheduleResizePass();
      return;
    }

    var settled = false;
    function fallbackToVirtual() {
      if (settled) return;
      settled = true;
      if (!isPhysicalPortrait()) {
        nativeLandscapeLocked = true;
        applyVirtualLandscape(false);
      } else {
        nativeLandscapeLocked = false;
        applyVirtualLandscape(true);
      }
    }

    var canLock = Boolean(
      global.screen &&
      global.screen.orientation &&
      typeof global.screen.orientation.lock === 'function'
    );
    if (!canLock) {
      fallbackToVirtual();
      return;
    }

    function attemptLock() {
      try {
        var lp = global.screen.orientation.lock('landscape');
        if (lp && typeof lp.then === 'function') {
          lp.then(function () {
            global.setTimeout(function () {
              if (!isPhysicalPortrait()) {
                settled = true;
                nativeLandscapeLocked = true;
                tipDismissed = true;
                updateOrientationUI();
                scheduleResizePass();
              } else {
                fallbackToVirtual();
              }
            }, 160);
          }).catch(function () {
            fallbackToVirtual();
          });
        } else {
          global.setTimeout(fallbackToVirtual, 160);
        }
      } catch (_eLock) {
        fallbackToVirtual();
      }
    }

    try {
      var docEl = document.documentElement;
      var reqFs = docEl && (docEl.requestFullscreen || docEl.webkitRequestFullscreen);
      if (typeof reqFs === 'function') {
        var fsRes = reqFs.call(docEl);
        if (fsRes && typeof fsRes.then === 'function') {
          fsRes.then(attemptLock).catch(attemptLock);
        } else {
          attemptLock();
        }
      } else {
        attemptLock();
      }
    } catch (_eFs) {
      attemptLock();
    }
  }

  // ==================== 画布尺寸自适应与精准坐标映射 ====================
  function getStageCssSize() {
    var vw = Math.max(240, Math.round(global.innerWidth || 960));
    var vh = Math.max(200, Math.round(global.innerHeight || 540));
    var host = dom.appShell || canvas;
    var cw = host && host.clientWidth ? Math.round(host.clientWidth) : 0;
    var ch = host && host.clientHeight ? Math.round(host.clientHeight) : 0;
    if (cw >= 160 && ch >= 160) {
      return { width: cw, height: ch };
    }
    if (virtualLandscape) {
      return { width: Math.max(vw, vh), height: Math.min(vw, vh) };
    }
    return { width: vw, height: vh };
  }

  function getLayoutOpts() {
    var isPortraitMode = !virtualLandscape && (stageCssW <= 640 || stageCssH > stageCssW);
    if (isPortraitMode) {
      return {
        hudTop: 76,
        hudBottom: 112
      };
    }
    var compact = stageCssH < 480 || stageCssW < 720;
    return {
      hudTop: compact ? 44 : 58,
      hudBottom: compact ? 46 : 54
    };
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    var size = getStageCssSize();
    stageCssW = Math.max(260, size.width);
    stageCssH = Math.max(200, size.height);
    var dpr = clamp(global.devicePixelRatio || 1, 1, isMobileDevice() ? 1.5 : 2);
    var targetW = Math.round(stageCssW * dpr);
    var targetH = Math.round(stageCssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    currentLayout = Renderer.computeLayout(stageCssW, stageCssH, getLayoutOpts());

    // 若轮盘处于开启状态，同步重新定位避免错位
    if (dom.radialMenu && !dom.radialMenu.classList.contains('hidden')) {
      if (game.selectedTower) {
        positionRadialMenuAtCell(game.selectedTower.col, game.selectedTower.row, 'upgrade');
      } else if (game.selectedCell) {
        positionRadialMenuAtCell(game.selectedCell.col, game.selectedCell.row, 'build');
      }
    }
  }

  function scheduleResizePass() {
    resizeCanvas();
    updateOrientationUI();
    if (resizeTimer1) global.clearTimeout(resizeTimer1);
    if (resizeTimer2) global.clearTimeout(resizeTimer2);
    resizeTimer1 = global.setTimeout(function () {
      resizeCanvas();
      updateOrientationUI();
    }, 90);
    resizeTimer2 = global.setTimeout(function () {
      resizeCanvas();
      updateOrientationUI();
    }, 280);
  }

  // 支持正常视口 + 缩放 + CSS 90° 虚拟横屏的 100% 精准逆映射
  function getCanvasLocalPoint(e) {
    if (!canvas) return { x: 0, y: 0 };
    var rect = canvas.getBoundingClientRect();
    var rw = Math.max(1, rect.width);
    var rh = Math.max(1, rect.height);
    var relX;
    var relY;
    if (virtualLandscape) {
      relX = clamp((e.clientY - rect.top) / rh, 0, 1);
      relY = clamp(1 - (e.clientX - rect.left) / rw, 0, 1);
    } else {
      relX = clamp((e.clientX - rect.left) / rw, 0, 1);
      relY = clamp((e.clientY - rect.top) / rh, 0, 1);
    }
    return {
      x: relX * stageCssW,
      y: relY * stageCssH
    };
  }

  function getGoldTargetPx() {
    if (currentLayout) {
      return {
        x: currentLayout.offsetX + Math.min(220, currentLayout.boardW * 0.24),
        y: 26
      };
    }
    return { x: 180, y: 26 };
  }

  // ==================== 轻量提示与 Boss 来袭横幅 ====================
  function showToast(msg, durationMs) {
    if (!dom.toastNotice) return;
    dom.toastNotice.textContent = msg;
    dom.toastNotice.classList.remove('hidden');
    if (toastTimer) global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(function () {
      if (dom.toastNotice) dom.toastNotice.classList.add('hidden');
    }, durationMs || 1900);
  }

  var BOSS_BANNER_THEME = {
    aries:       { accent: '#8cf4ff', bg1: 'rgba(18, 58, 72, 0.95)',  bg2: 'rgba(38, 102, 118, 0.95)', glow: 'rgba(140, 244, 255, 0.45)', ico: '🛡' },
    taurus:      { accent: '#ffcf5c', bg1: 'rgba(66, 38, 10, 0.95)',  bg2: 'rgba(116, 68, 18, 0.95)',  glow: 'rgba(255, 207, 92, 0.45)',  ico: '🐂' },
    gemini:      { accent: '#b7a4ff', bg1: 'rgba(34, 24, 78, 0.95)',  bg2: 'rgba(72, 48, 134, 0.95)',  glow: 'rgba(183, 164, 255, 0.48)', ico: '🌀' },
    cancer:      { accent: '#6cd2ff', bg1: 'rgba(18, 36, 72, 0.95)',  bg2: 'rgba(34, 74, 126, 0.95)',  glow: 'rgba(108, 210, 255, 0.45)', ico: '👻' },
    leo:         { accent: '#ffe45c', bg1: 'rgba(84, 24, 12, 0.95)',  bg2: 'rgba(142, 54, 12, 0.95)',  glow: 'rgba(255, 228, 92, 0.5)',   ico: '⚡' },
    virgo:       { accent: '#fff29c', bg1: 'rgba(74, 54, 12, 0.95)',  bg2: 'rgba(128, 94, 18, 0.95)',  glow: 'rgba(255, 242, 156, 0.48)', ico: '🪷' },
    libra:       { accent: '#ffd866', bg1: 'rgba(54, 48, 16, 0.95)',  bg2: 'rgba(102, 86, 22, 0.95)',  glow: 'rgba(255, 216, 102, 0.45)', ico: '⚔' },
    scorpio:     { accent: '#ff5d78', bg1: 'rgba(76, 14, 28, 0.95)',  bg2: 'rgba(128, 24, 44, 0.95)',  glow: 'rgba(255, 93, 120, 0.48)',  ico: '🦂' },
    sagittarius: { accent: '#9cf2ff', bg1: 'rgba(26, 48, 76, 0.95)',  bg2: 'rgba(74, 92, 118, 0.95)',  glow: 'rgba(156, 242, 255, 0.45)', ico: '🪽' },
    capricorn:   { accent: '#ffe070', bg1: 'rgba(48, 42, 18, 0.95)',  bg2: 'rgba(108, 84, 20, 0.95)',  glow: 'rgba(255, 224, 112, 0.48)', ico: '🗡' },
    aquarius:    { accent: '#7cf2ff', bg1: 'rgba(14, 44, 78, 0.95)',  bg2: 'rgba(28, 88, 134, 0.95)',  glow: 'rgba(124, 242, 255, 0.5)',  ico: '❄' },
    pisces:      { accent: '#ff80a6', bg1: 'rgba(78, 18, 48, 0.95)',  bg2: 'rgba(132, 34, 76, 0.95)',  glow: 'rgba(255, 128, 166, 0.48)', ico: '🌹' }
  };

  var BOSS_COUNTER_MAP = {
    aries:       ['libra', 'cancer'],
    taurus:      ['leo', 'scorpio'],
    gemini:      ['gemini', 'cancer'],
    cancer:      ['aquarius', 'capricorn'],
    leo:         ['taurus', 'aquarius'],
    virgo:       ['libra', 'sagittarius'],
    libra:       ['scorpio', 'leo'],
    scorpio:     ['aquarius', 'taurus'],
    sagittarius: ['aquarius', 'capricorn'],
    capricorn:   ['pisces', 'virgo'],
    aquarius:    ['sagittarius', 'libra'],
    pisces:      ['scorpio', 'libra']
  };

  var scoreRollRaf = 0;

  function showBossBanner(bossDef) {
    if (!dom.bossBanner || !bossDef) return;
    var theme = BOSS_BANNER_THEME[bossDef.id];
    if (theme) {
      dom.bossBanner.style.setProperty('--boss-accent', theme.accent);
      dom.bossBanner.style.setProperty('--boss-bg1', theme.bg1);
      dom.bossBanner.style.setProperty('--boss-bg2', theme.bg2);
      dom.bossBanner.style.setProperty('--boss-glow', theme.glow);
    }
    if (dom.bossBannerSymbol) dom.bossBannerSymbol.textContent = bossDef.symbol || '★';
    if (dom.bossBannerTitle) dom.bossBannerTitle.textContent = bossDef.name;
    if (dom.bossBannerSkill) {
      var sk = bossDef.skill;
      var ico = (theme && theme.ico) ? (theme.ico + ' ') : '';
      dom.bossBannerSkill.textContent = sk ? (ico + '绝技：' + sk.name + ' · ' + sk.desc) : '黄金圣斗士强力突袭！';
    }
    dom.bossBanner.classList.remove('hidden');
    if (bossBannerTimer) global.clearTimeout(bossBannerTimer);
    bossBannerTimer = global.setTimeout(function () {
      if (dom.bossBanner) dom.bossBanner.classList.add('hidden');
    }, 3600);
  }

  function hideBossBanner() {
    if (bossBannerTimer) {
      global.clearTimeout(bossBannerTimer);
      bossBannerTimer = 0;
    }
    if (dom.bossBanner) dom.bossBanner.classList.add('hidden');
  }

  // ==================== 选关界面 & 图鉴弹窗 ====================
  function renderStageMiniPreviews() {
    if (!Renderer || typeof Renderer.renderFrame !== 'function') return;
    var canvases = document.querySelectorAll('canvas.stage-mini-canvas[data-stage-preview]');
    for (var i = 0; i < canvases.length; i++) {
      var cv = canvases[i];
      var idx = parseInt(cv.getAttribute('data-stage-preview'), 10);
      if (isNaN(idx)) continue;
      var stage = Config.getStageByIndex(idx);
      if (!stage) continue;
      var pCtx = cv.getContext('2d');
      if (!pCtx) continue;

      var obsPreview = [];
      var srcObs = stage.obstacles || [];
      for (var o = 0; o < srcObs.length; o++) {
        var so = srcObs[o];
        var oDef = Config.OBSTACLES[so.type];
        if (!oDef) continue;
        obsPreview.push({
          col: so.col, row: so.row, type: so.type,
          hp: oDef.hp, maxHp: oDef.hp, radius: oDef.radius || 0.36, hitFlash: 0
        });
      }
      var sampleTowers = [];
      var allowed = stage.allowedTowers || [];
      var spots = [
        [{ col: 2, row: 2 }, { col: 5, row: 1 }],
        [{ col: 3, row: 2 }, { col: 6, row: 3 }],
        [{ col: 2, row: 1 }, { col: 7, row: 2 }]
      ][idx] || [];
      for (var s = 0; s < spots.length; s++) {
        var sp = spots[s];
        var blocked = false;
        if (stage.roadMap && stage.roadMap[sp.col + ',' + sp.row] != null) blocked = true;
        for (var k = 0; k < obsPreview.length && !blocked; k++) {
          if (obsPreview[k].col === sp.col && obsPreview[k].row === sp.row) blocked = true;
        }
        if (!blocked && allowed[s]) {
          sampleTowers.push({ col: sp.col, row: sp.row, type: allowed[s], level: s + 1, angle: 0.25, attackAnim: 0 });
        }
      }

      pCtx.clearRect(0, 0, cv.width, cv.height);
      Renderer.renderFrame(pCtx, cv.width, cv.height, {
        phase: 'preview',
        time: 0.6 + idx * 0.9,
        stage: stage,
        obstacles: obsPreview,
        towers: sampleTowers,
        enemies: [],
        beams: [],
        projectiles: [],
        effects: [],
        coinFlies: [],
        floatingTexts: [],
        confetti: [],
        layoutOpts: { hudTop: 2, hudBottom: 2, hudSide: 2 },
        naiwaState: { hp: stage.maxLives, maxHp: stage.maxLives, mood: 'idle', hurtTimer: 0, laughLevel: 0 }
      });
    }
  }

  function refreshStageSelectCards() {
    for (var i = 0; i < Config.STAGES.length; i++) {
      var rec = (saveData.stages && saveData.stages[i]) || {};
      var unlocked = isStageUnlocked(i);
      var cardEl = document.querySelector('.stage-card[data-stage-index="' + i + '"]');
      var medalEl = document.querySelector('[data-medal-slot="' + i + '"]');
      var bestEl = document.querySelector('[data-best-slot="' + i + '"]');
      var lockEl = document.querySelector('[data-lock-slot="' + i + '"]');
      var playBtn = cardEl ? cardEl.querySelector('.btn-play-stage') : null;

      if (cardEl) {
        cardEl.classList.toggle('is-locked', !unlocked);
        cardEl.setAttribute('aria-disabled', unlocked ? 'false' : 'true');
      }
      if (lockEl) {
        lockEl.textContent = (i > 0 && Config.STAGES[i - 1])
          ? ('🔒 通关' + Config.STAGES[i - 1].chapter + '解锁')
          : '🔒 通关上一关解锁';
      }
      if (medalEl) {
        medalEl.classList.remove('medal-gold', 'medal-silver', 'medal-bronze');
        if (!unlocked) {
          medalEl.textContent = '🔒 未解锁';
        } else if (rec.medal && Config.RATINGS[rec.medal]) {
          medalEl.textContent = Config.RATINGS[rec.medal].shortLabel;
          medalEl.classList.add('medal-' + rec.medal);
        } else {
          medalEl.textContent = i === 0 ? '已解锁 · 可出击' : '新解锁 · 待挑战';
        }
      }
      if (playBtn) {
        playBtn.textContent = !unlocked ? '🔒 未解锁' : (rec.medal ? '再次挑战' : '出击防守');
      }
      if (bestEl) {
        bestEl.textContent = (unlocked && rec.bestScore) ? ('最高分 ' + rec.bestScore) : '最高分 --';
      }
    }
    renderStageMiniPreviews();
  }

  function showStageSelect() {
    if (scoreRollRaf) {
      global.cancelAnimationFrame(scoreRollRaf);
      scoreRollRaf = 0;
    }
    safeAudio('stopVictoryLaugh');
    closeRadialMenu();
    hideBossBanner();
    game.screen = 'select';
    game.phase = 'idle';
    if (dom.topHud) dom.topHud.classList.add('hidden');
    if (dom.towerRosterBar) dom.towerRosterBar.classList.add('hidden');
    if (dom.pauseModal) dom.pauseModal.classList.add('hidden');
    if (dom.resultModal) dom.resultModal.classList.add('hidden');
    if (dom.stageSelectOverlay) dom.stageSelectOverlay.classList.remove('hidden');
    refreshStageSelectCards();
    updateOrientationUI();
  }

  function renderCodex(tab) {
    if (!dom.codexGrid) return;
    dom.codexGrid.innerHTML = '';
    var tabs = document.querySelectorAll('.codex-tab');
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].classList.toggle('is-active', tabs[t].getAttribute('data-codex-tab') === tab);
    }

    var makePreview = function (kind, id) {
      var wrap = document.createElement('div');
      wrap.className = 'codex-item-preview' + (kind === 'boss' ? ' is-boss' : '');
      var c = document.createElement('canvas');
      c.className = 'codex-preview-canvas';
      c.width = 256;
      c.height = 256;
      var cctx = c.getContext('2d');
      if (cctx) {
        var s = 256 / 72;
        cctx.scale(s, s);
        if (kind === 'boss' && typeof Renderer.drawBossIcon === 'function') {
          Renderer.drawBossIcon(cctx, id, 36, 39, 30.5, 0);
        } else if (typeof Renderer.drawTowerIcon === 'function') {
          Renderer.drawTowerIcon(cctx, id, 36, 39, 30.5, 0);
        }
      }
      wrap.appendChild(c);
      return wrap;
    };

    if (tab === 'bosses') {
      for (var i = 0; i < Config.BOSS_ORDER.length; i++) {
        var b = Config.BOSSES[Config.BOSS_ORDER[i]];
        var card = document.createElement('div');
        card.className = 'codex-item';
        var stName = Config.STAGES[b.stageIndex] ? Config.STAGES[b.stageIndex].chapter : '';
        card.appendChild(makePreview('boss', b.id));
        var sk = b.skill || {};
        var statChips = [
          'HP ' + b.hp,
          '甲 ' + Math.round((b.armor || 0) * 100) + '%',
          '速 ' + (b.speed ? b.speed.toFixed(2) : '1.00'),
          '🪙' + b.reward
        ];
        if (sk.cooldown) statChips.push('CD ' + sk.cooldown + 's');
        if (sk.damageReduction) statChips.push('减伤 ' + Math.round(sk.damageReduction * 100) + '%');
        if (sk.shieldAmount) statChips.push('盾 ' + sk.shieldAmount);
        if (sk.healPerSec) statChips.push('回血 ' + sk.healPerSec + '/s');
        var statHtml = statChips.map(function (t) { return '<span class="codex-stat-chip">' + t + '</span>'; }).join('');
        var ctrIds = (b.weakTo && b.weakTo.length) ? b.weakTo : (BOSS_COUNTER_MAP[b.id] || []);
        var ctrHtml = ctrIds.map(function (cid) {
          var cdef = Config.TOWERS[cid];
          return cdef ? ('<span class="codex-counter-chip">' + cdef.symbol + cdef.shortName + '</span>') : '';
        }).join('');
        var info = document.createElement('div');
        info.className = 'codex-item-body';
        info.innerHTML =
          '<div class="codex-item-head">' +
            '<span>' + b.symbol + ' ' + b.name + '</span>' +
            '<span class="codex-item-tag">' + stName + '</span>' +
          '</div>' +
          '<div class="codex-item-desc"><strong>' + (sk.name || '黄金技') + '：</strong>' + (sk.desc || '') + '</div>' +
          '<div class="codex-boss-stats">' + statHtml + '</div>' +
          (ctrHtml ? ('<div class="codex-counters"><span class="codex-counter-label">推荐克制:</span>' + ctrHtml + '</div>') : '');
        card.appendChild(info);
        dom.codexGrid.appendChild(card);
      }
    } else {
      for (var k = 0; k < Config.TOWER_ORDER.length; k++) {
        var tw = Config.TOWERS[Config.TOWER_ORDER[k]];
        var item = document.createElement('div');
        item.className = 'codex-item';
        item.appendChild(makePreview('tower', tw.id));
        var lvRows = '<span class="clv-h">等级</span><span class="clv-h">造价</span><span class="clv-h">伤害</span><span class="clv-h">射程/速</span>';
        for (var lv = 0; lv < tw.levels.length; lv++) {
          var lc = tw.levels[lv];
          lvRows += '<span class="clv-k">Lv.' + lc.level + '</span>' +
                    '<span>🪙' + lc.cost + '</span>' +
                    '<span>' + lc.damage + '</span>' +
                    '<span>' + lc.range.toFixed(1) + '/' + (lc.fireRate || 1).toFixed(1) + '</span>';
        }
        var tInfo = document.createElement('div');
        tInfo.className = 'codex-item-body';
        tInfo.innerHTML =
          '<div class="codex-item-head">' +
            '<span>' + tw.symbol + ' ' + tw.name + '</span>' +
            '<span class="codex-item-tag">' + tw.role + '</span>' +
          '</div>' +
          '<div class="codex-item-desc">' + tw.desc + '</div>' +
          '<div class="codex-lv-table">' + lvRows + '</div>';
        item.appendChild(tInfo);
        dom.codexGrid.appendChild(item);
      }
    }
  }

  function openLeaderboard() {
    safeAudio('unlock');
    safeAudio('playUiClick');
    var store = global.PlayroomStore;
    if (store) {
      if (typeof store.openModal === 'function') {
        store.openModal(Config.GAME_ID);
        return;
      }
      if (typeof store.openLeaderboardModal === 'function') {
        store.openLeaderboardModal(Config.GAME_ID);
        return;
      }
      if (typeof store.openLeaderboard === 'function') {
        store.openLeaderboard(Config.GAME_ID);
        return;
      }
      if (typeof store.showLeaderboard === 'function') {
        store.showLeaderboard(Config.GAME_ID);
        return;
      }
    }
    showToast('排行榜组件加载中，本关最高分已记录本地', 2200);
  }

  // ==================== 关卡启动与 HUD 同步 ====================
  function findWaveBossDef(waveDef) {
    if (!waveDef || !waveDef.groups) return null;
    for (var g = 0; g < waveDef.groups.length; g++) {
      var grp = waveDef.groups[g];
      if (grp.isBoss && Config.BOSSES && Config.BOSSES[grp.type]) {
        return Config.BOSSES[grp.type];
      }
    }
    return null;
  }

  function renderRosterBar() {
    if (!dom.rosterChips) return;
    dom.rosterChips.innerHTML = '';
    var list = game.stage.allowedTowers || [];
    for (var i = 0; i < list.length; i++) {
      var tid = list[i];
      var def = Config.TOWERS[tid];
      if (!def) continue;
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'roster-chip' + (game.gold < def.levels[0].cost ? ' is-unaffordable' : '');
      chip.setAttribute('data-tower-id', tid);
      chip.title = def.name + ' · ' + def.role + '（快捷键 ' + (i + 1) + '）';
      chip.innerHTML = '<span class="rc-key">' + (i + 1) + '</span><span>' + def.symbol + ' ' + def.shortName + '</span><span class="rc-cost">🪙' + def.levels[0].cost + '</span>';
      (function (towerId, towerDef) {
        chip.addEventListener('click', function () {
          safeAudio('playUiClick');
          if (dom.radialBuildPanel && !dom.radialBuildPanel.classList.contains('hidden') && game.selectedCell && !game.selectedTower) {
            buildTowerAtSelected(towerId);
            return;
          }
          var lv1 = towerDef.levels[0];
          showToast(towerDef.symbol + ' ' + towerDef.name + ' · 攻' + lv1.damage + ' · 射程' + lv1.range.toFixed(1) + ' · ' + towerDef.role, 2000);
        });
      })(tid, def);
      dom.rosterChips.appendChild(chip);
    }
  }

  function updateHud() {
    var goldNow = Math.floor(game.gold);
    if (dom.hudGold) dom.hudGold.textContent = String(goldNow);
    if (dom.hudGoldPill && lastHudGold !== -1 && goldNow !== lastHudGold) {
      dom.hudGoldPill.classList.remove('is-pop-gain', 'is-pop-spend');
      void dom.hudGoldPill.offsetWidth;
      dom.hudGoldPill.classList.add(goldNow > lastHudGold ? 'is-pop-gain' : 'is-pop-spend');
    }
    lastHudGold = goldNow;

    if (dom.hudLives) dom.hudLives.textContent = String(Math.max(0, game.lives));
    if (dom.hudMaxLives) dom.hudMaxLives.textContent = String(game.maxLives);
    if (dom.hudHpPill) {
      dom.hudHpPill.classList.toggle('is-danger', game.lives > 0 && game.lives <= 3);
    }
    if (dom.hudStageName) dom.hudStageName.textContent = game.stage.fullTitle;
    var totalWaves = game.stage.waves.length || 1;
    var curWave = Math.min(totalWaves, Math.max(1, game.waveIndex + 1));
    if (dom.hudWaveText) {
      dom.hudWaveText.textContent = '第 ' + curWave + '/' + totalWaves + ' 波';
    }
    if (dom.hudWaveProgressFill) {
      var progPct = game.waveIndex < 0 ? 0 : Math.min(100, Math.round((curWave / totalWaves) * 100));
      dom.hudWaveProgressFill.style.width = progPct + '%';
    }
    if (dom.hudNextBossTag) {
      var curBoss = game.waveIndex >= 0 ? findWaveBossDef(game.stage.waves[game.waveIndex]) : null;
      var nextBoss = (game.waveIndex + 1 < totalWaves) ? findWaveBossDef(game.stage.waves[game.waveIndex + 1]) : null;
      if (curBoss && (game.waveSpawning || game.enemies.some(function (en) { return en.isBoss && en.hp > 0; }))) {
        dom.hudNextBossTag.textContent = 'BOSS ' + curBoss.symbol;
        dom.hudNextBossTag.classList.add('is-active');
        dom.hudNextBossTag.classList.remove('hidden');
      } else if (nextBoss) {
        dom.hudNextBossTag.textContent = '下波 ' + nextBoss.symbol + ' ' + nextBoss.shortName.split('·')[1];
        dom.hudNextBossTag.classList.remove('is-active');
        dom.hudNextBossTag.classList.remove('hidden');
      } else {
        dom.hudNextBossTag.classList.add('hidden');
      }
    }

    if (dom.rosterChips) {
      var chips = dom.rosterChips.querySelectorAll('.roster-chip[data-tower-id]');
      for (var c = 0; c < chips.length; c++) {
        var cDef = Config.TOWERS[chips[c].getAttribute('data-tower-id')];
        if (cDef) chips[c].classList.toggle('is-unaffordable', game.gold < cDef.levels[0].cost);
      }
    }

    // 提前出怪按钮显隐
    var hasNextWave = (game.waveIndex + 1) < game.stage.waves.length;
    var canCallEarly = game.phase === 'playing' && hasNextWave && !game.waveSpawning && game.wavePrepTimer > 0.2;
    if (dom.btnStartWave) {
      dom.btnStartWave.classList.toggle('hidden', !canCallEarly);
    }
    if (canCallEarly && dom.btnStartWaveText) {
      var sec = Math.ceil(game.wavePrepTimer);
      dom.btnStartWaveText.textContent = game.waveIndex < 0
        ? ('立即开战 (' + sec + 's)')
        : ('提前出怪 +' + Config.ECONOMY.earlyWaveGoldBonus + '🪙 (' + sec + 's)');
    }

    // 倍速与暂停态
    if (dom.btnSpeed) {
      dom.btnSpeed.classList.toggle('is-fast', game.speed > 1);
      dom.btnSpeed.setAttribute('data-speed', String(game.speed));
    }
    if (dom.speedLabel) dom.speedLabel.textContent = game.speed + 'x';
    if (dom.btnPause) dom.btnPause.classList.toggle('is-paused', game.phase === 'paused');
    if (dom.pauseIcon) dom.pauseIcon.textContent = game.phase === 'paused' ? '▶' : '⏸';

    // 实时同步轮盘金币可买状态
    refreshRadialAffordability();
  }

  function startStage(stageIdx) {
    var targetIdx = Math.max(0, Math.min(Config.STAGES.length - 1, stageIdx | 0));
    if (!isStageUnlocked(targetIdx)) {
      safeAudio('playUiClick');
      showToast(getLockedStageHint(targetIdx), 2200);
      if (game.screen === 'select') {
        refreshStageSelectCards();
      }
      return false;
    }

    safeAudio('unlock');
    safeAudio('stopVictoryLaugh');
    safeAudio('playUiClick');

    var stage = Config.getStageByIndex(targetIdx);
    game.stageIndex = stage.index;
    game.stage = stage;
    buildPathData(stage);

    game.screen = 'playing';
    game.phase = 'playing';
    game.time = 0;
    game.gold = stage.startGold;
    game.lives = stage.maxLives;
    game.maxLives = stage.maxLives;
    game.waveIndex = -1;
    game.wavesCleared = 0;
    game.waveSpawning = false;
    game.wavePrepTimer = 4.2;
    game.spawnQueue = [];
    game.waveClock = 0;

    // 初始化场景可摧毁障碍物（对齐 Config.OBSTACLES 真实半径与碎裂参数）
    game.obstacles = [];
    for (var i = 0; i < stage.obstacles.length; i++) {
      var o = stage.obstacles[i];
      var def = Config.getObstacleConfig ? Config.getObstacleConfig(o.type) : Config.OBSTACLES[o.type];
      if (!def) continue;
      game.obstacles.push({
        id: 'obs_' + (nextEntityUid++),
        col: o.col,
        row: o.row,
        type: o.type,
        name: def.name,
        hp: def.hp,
        maxHp: def.hp,
        gold: def.gold,
        radius: def.radius || 0.36,
        hitColor: def.hitColor,
        debrisColors: def.debrisColors || null,
        breakHitstop: def.breakHitstop || 0.025,
        breakShake: def.breakShake || 2.4,
        hitFlash: 0
      });
    }
    game.totalObstacles = game.obstacles.length;
    game.obstaclesBroken = 0;
    game.hitstopTimer = 0;
    game.shakeMag = 0;
    game.shakeX = 0;
    game.shakeY = 0;
    game.shakeBias = 0;
    game.inputBuffer = null;

    game.towers = [];
    game.enemies = [];
    drainArrayToPool(game.projectiles, projectilePool);
    game.beams = [];
    drainArrayToPool(game.effects, effectPool);
    drainArrayToPool(game.coinFlies, coinFlyPool);
    drainArrayToPool(game.floatingTexts, floatingTextPool);
    drainArrayToPool(game.confetti, confettiPool);

    game.selectedCell = null;
    game.selectedTower = null;
    game.focusTarget = null;
    lastHudGold = -1;
    game.kills = 0;
    game.bossKills = 0;
    game.victoryDelayTimer = 0;
    game.confettiEmitTimer = 0;
    game.scoreSubmitted = false;

    game.naiwaState = {
      hp: stage.maxLives,
      maxHp: stage.maxLives,
      mood: 'idle',
      hurtTimer: 0,
      laughTimer: 0,
      laughLevel: 0
    };

    closeRadialMenu();
    hideBossBanner();
    if (dom.stageSelectOverlay) dom.stageSelectOverlay.classList.add('hidden');
    if (dom.pauseModal) dom.pauseModal.classList.add('hidden');
    if (dom.resultModal) dom.resultModal.classList.add('hidden');
    if (dom.codexModal) dom.codexModal.classList.add('hidden');
    if (dom.topHud) dom.topHud.classList.remove('hidden');
    if (dom.towerRosterBar) dom.towerRosterBar.classList.remove('hidden');

    renderRosterBar();
    resizeCanvas();
    updateHud();
    showToast('点击空地建塔，点击饼干/宝箱可集火爆金币！', 2600);
  }

  // ==================== 悬浮轮盘（建塔 / 升级 / 拆除 80%） ====================
  function closeRadialMenu() {
    game.selectedCell = null;
    game.selectedTower = null;
    if (dom.radialMenu) dom.radialMenu.classList.add('hidden');
    if (dom.radialBuildPanel) dom.radialBuildPanel.classList.add('hidden');
    if (dom.radialUpgradePanel) dom.radialUpgradePanel.classList.add('hidden');
  }

  function positionRadialMenuAtCell(col, row, mode) {
    if (!dom.radialMenu || !currentLayout) return;
    var world = Renderer.gridToWorld(currentLayout, col, row);
    var padX = mode === 'build' ? 116 : 108;
    var padTop = mode === 'build' ? 124 : 118;
    var padBot = mode === 'build' ? 112 : 84;
    var left = clamp(world.x, padX, Math.max(padX, stageCssW - padX));
    var top = clamp(world.y, padTop, Math.max(padTop, stageCssH - padBot));
    dom.radialMenu.style.left = Math.round(left) + 'px';
    dom.radialMenu.style.top = Math.round(top) + 'px';
  }

  function openBuildRadial(col, row) {
    game.selectedCell = { col: col, row: row };
    game.selectedTower = null;

    if (!dom.radialMenu || !dom.radialBuildPanel || !dom.radialBuildSlots) return;
    dom.radialBuildSlots.innerHTML = '';

    var allowed = game.stage.allowedTowers || [];
    var count = allowed.length;
    var ringR = (stageCssH < 460 || stageCssW < 680) ? 68 : 80;

    for (var i = 0; i < count; i++) {
      var tid = allowed[i];
      var def = Config.TOWERS[tid];
      if (!def) continue;
      var cost = def.levels[0].cost;
      var angle = -Math.PI * 0.5 + (i / count) * Math.PI * 2;
      var tx = Math.round(Math.cos(angle) * ringR);
      var ty = Math.round(Math.sin(angle) * ringR);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'radial-tower-btn' + (game.gold < cost ? ' is-locked' : '');
      btn.setAttribute('data-tower-id', tid);
      btn.style.setProperty('--tx', tx + 'px');
      btn.style.setProperty('--ty', ty + 'px');
      btn.title = def.name + ' · ' + def.role + '（🪙' + cost + ' · 快捷键 ' + (i + 1) + '）';

      var keyHint = document.createElement('span');
      keyHint.className = 'radial-hotkey';
      keyHint.textContent = String(i + 1);
      keyHint.setAttribute('aria-hidden', 'true');
      btn.appendChild(keyHint);

      var iconWrap = document.createElement('span');
      iconWrap.className = 'rtb-icon-wrap';
      var ic = document.createElement('canvas');
      ic.className = 'rtb-icon-canvas';
      ic.width = 72;
      ic.height = 72;
      var icCtx = ic.getContext('2d');
      if (icCtx) {
        icCtx.scale(2, 2);
        Renderer.drawTowerIcon(icCtx, tid, 18, 19, 15.5, game.time);
      }
      iconWrap.appendChild(ic);

      var nameEl = document.createElement('span');
      nameEl.className = 'rtb-name';
      nameEl.textContent = def.shortName;

      var costEl = document.createElement('span');
      costEl.className = 'rtb-cost';
      costEl.textContent = '🪙' + cost;

      btn.appendChild(iconWrap);
      btn.appendChild(nameEl);
      btn.appendChild(costEl);

      (function (towerId) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          buildTowerAtSelected(towerId);
        });
      })(tid);

      dom.radialBuildSlots.appendChild(btn);
    }

    dom.radialUpgradePanel.classList.add('hidden');
    dom.radialBuildPanel.classList.remove('hidden');
    dom.radialMenu.classList.remove('hidden');
    positionRadialMenuAtCell(col, row, 'build');
  }

  function openUpgradeRadial(tower) {
    game.selectedTower = tower;
    game.selectedCell = { col: tower.col, row: tower.row };

    if (!dom.radialMenu || !dom.radialUpgradePanel) return;
    var def = Config.TOWERS[tower.type];
    var lvCfg = Config.getTowerLevelConfig(tower.type, tower.level);
    var isMax = tower.level >= def.levels.length;
    var nextCfg = isMax ? null : def.levels[tower.level];
    var refund = Config.getTowerSellRefund(tower.type, tower.level);

    if (dom.rtiName) dom.rtiName.textContent = def.symbol + ' ' + def.name;
    if (dom.rtiLevel) dom.rtiLevel.textContent = 'Lv.' + tower.level;
    if (dom.rtiStats) {
      if (!isMax && nextCfg) {
        var parts = [];
        parts.push('攻 ' + lvCfg.damage + '<span class="rti-diff">→' + nextCfg.damage + '</span>');
        if (nextCfg.range > lvCfg.range + 0.01) {
          parts.push('射程 ' + lvCfg.range.toFixed(1) + '<span class="rti-diff">→' + nextCfg.range.toFixed(1) + '</span>');
        } else {
          parts.push('射程 ' + lvCfg.range.toFixed(1));
        }
        if (lvCfg.fireRate && nextCfg.fireRate && nextCfg.fireRate > lvCfg.fireRate + 0.01) {
          parts.push('攻速 ' + lvCfg.fireRate.toFixed(1) + '<span class="rti-diff">→' + nextCfg.fireRate.toFixed(1) + '</span>');
        }
        dom.rtiStats.innerHTML = parts.join(' · ');
      } else {
        dom.rtiStats.textContent = '满级属性 · 攻 ' + lvCfg.damage + ' · 射程 ' + lvCfg.range.toFixed(1) + ' · ' + def.role;
      }
    }

    if (dom.btnUpgradeTower) {
      dom.btnUpgradeTower.classList.toggle('is-max', isMax);
      dom.btnUpgradeTower.classList.toggle('is-disabled', !isMax && game.gold < nextCfg.cost);
    }
    if (dom.upgradeBtnLabel) {
      dom.upgradeBtnLabel.textContent = isMax ? '已满级' : '升级';
    }
    if (dom.upgradeBtnCost) {
      dom.upgradeBtnCost.textContent = isMax ? 'MAX' : ('🪙 ' + nextCfg.cost);
    }
    if (dom.sellBtnRefund) {
      dom.sellBtnRefund.textContent = '+' + refund + '🪙';
    }

    dom.radialBuildPanel.classList.add('hidden');
    dom.radialUpgradePanel.classList.remove('hidden');
    dom.radialMenu.classList.remove('hidden');
    positionRadialMenuAtCell(tower.col, tower.row, 'upgrade');
  }

  function refreshRadialAffordability() {
    if (!dom.radialMenu || dom.radialMenu.classList.contains('hidden')) return;
    if (dom.radialBuildPanel && !dom.radialBuildPanel.classList.contains('hidden') && dom.radialBuildSlots) {
      var btns = dom.radialBuildSlots.querySelectorAll('.radial-tower-btn');
      for (var i = 0; i < btns.length; i++) {
        var tid = btns[i].getAttribute('data-tower-id');
        var def = Config.TOWERS[tid];
        if (def) {
          btns[i].classList.toggle('is-locked', game.gold < def.levels[0].cost);
        }
      }
    }
    if (game.selectedTower && dom.radialUpgradePanel && !dom.radialUpgradePanel.classList.contains('hidden')) {
      var tdef = Config.TOWERS[game.selectedTower.type];
      var isMax = game.selectedTower.level >= tdef.levels.length;
      if (!isMax && dom.btnUpgradeTower) {
        var nextCost = tdef.levels[game.selectedTower.level].cost;
        dom.btnUpgradeTower.classList.toggle('is-disabled', game.gold < nextCost);
      }
    }
  }

  // ==================== 建塔 / 升级 / 拆除操作 ====================
  function getObstacleAt(col, row) {
    for (var i = 0; i < game.obstacles.length; i++) {
      var o = game.obstacles[i];
      if (o.hp > 0 && o.col === col && o.row === row) return o;
    }
    return null;
  }

  function getTowerAt(col, row) {
    for (var i = 0; i < game.towers.length; i++) {
      var t = game.towers[i];
      if (t.col === col && t.row === row) return t;
    }
    return null;
  }

  function isCellBuildable(col, row) {
    if (col < 0 || col >= Config.GRID_COLS || row < 0 || row >= Config.GRID_ROWS) return false;
    if (game.stage.roadMap && game.stage.roadMap[col + ',' + row] != null) return false;
    if (getObstacleAt(col, row)) return false;
    if (getTowerAt(col, row)) return false;
    return true;
  }

  function buildTowerAtSelected(towerId) {
    if (!game.selectedCell || game.phase !== 'playing') return;
    var col = game.selectedCell.col;
    var row = game.selectedCell.row;
    if (!isCellBuildable(col, row)) {
      closeRadialMenu();
      return;
    }
    var def = Config.TOWERS[towerId];
    if (!def) return;
    var cost = def.levels[0].cost;
    if (game.gold < cost) {
      safeAudio('playUiClick');
      showToast('金币不足！点击饼干/宝箱集火可快速爆金币', 1800);
      return;
    }

    game.gold -= cost;
    game.towers.push({
      id: 'tw_' + (nextEntityUid++),
      type: towerId,
      col: col,
      row: row,
      level: 1,
      cooldown: 0.08,
      angle: 0,
      attackAnim: 0,
      beamTarget: null,
      beamRampTime: 0,
      beamTextAccum: 0,
      beamTextTimer: 0,
      hasteBonus: 0,
      chilledTimer: 0,
      chillFactor: 0,
      extraShotTimer: 0,
      extraShotTarget: null
    });

    spawnRingEffect(col + 0.5, row + 0.5, 0.72, 'ring', '#fff4a8', 'rgba(255, 240, 140, 0.25)', 0.32);
    spawnBurstParticles(col + 0.5, row + 0.5, def.accentColor || '#ffd23f', 7);
    spawnFloatingText(col + 0.5, row + 0.2, '-' + cost + '🪙', '#ffe47a', false, 12);
    safeAudio('playBuild');
    closeRadialMenu();
    updateHud();
  }

  function upgradeSelectedTower() {
    var tower = game.selectedTower;
    if (!tower || game.phase !== 'playing') return;
    var def = Config.TOWERS[tower.type];
    if (!def || tower.level >= def.levels.length) {
      safeAudio('playUiClick');
      showToast(def.name + ' 已达到最高等级 Lv.3！', 1400);
      return;
    }
    var nextCfg = def.levels[tower.level];
    if (game.gold < nextCfg.cost) {
      safeAudio('playUiClick');
      showToast('升级需要 🪙' + nextCfg.cost + '，金币不足！', 1600);
      return;
    }

    game.gold -= nextCfg.cost;
    tower.level += 1;
    spawnRingEffect(tower.col + 0.5, tower.row + 0.5, 0.95, 'ring', '#ffe04d', 'rgba(255, 232, 112, 0.3)', 0.42);
    spawnBurstParticles(tower.col + 0.5, tower.row + 0.5, '#ffe04d', 10);
    spawnFloatingText(tower.col + 0.5, tower.row + 0.12, 'Lv.' + tower.level + ' ⬆', '#9dff70', true, 15);
    safeAudio('playUpgrade');
    openUpgradeRadial(tower);
    updateHud();
  }

  function sellSelectedTower() {
    var tower = game.selectedTower;
    if (!tower || game.phase !== 'playing') return;
    var refund = Config.getTowerSellRefund(tower.type, tower.level);
    var idx = game.towers.indexOf(tower);
    if (idx !== -1) game.towers.splice(idx, 1);

    game.gold += refund;
    spawnCoinFlyBurst(tower.col + 0.5, tower.row + 0.5, 3);
    spawnFloatingText(tower.col + 0.5, tower.row + 0.2, '+' + refund + '🪙', '#ffe46b', false, 14);
    spawnBurstParticles(tower.col + 0.5, tower.row + 0.5, '#ffd54f', 6);
    safeAudio('playSell');
    closeRadialMenu();
    updateHud();
  }

  // ==================== 画布点击交互（集火敌人/障碍物、选塔、建塔，含输入缓冲） ====================
  function processCanvasPoint(pt) {
    var cs = currentLayout.cellSize;

    // 1. 优先命中路上的敌人（使用实体真实 radius + 舒适点击容差）
    var hitEnemy = null;
    var bestDist = Infinity;
    for (var i = 0; i < game.enemies.length; i++) {
      var en = game.enemies[i];
      if (en.hp <= 0) continue;
      var ex = currentLayout.offsetX + en.x * cs;
      var ey = currentLayout.offsetY + en.y * cs;
      var baseR = en.radius || (en.isBoss ? 0.44 : 0.27);
      var hitR = cs * (baseR + (en.isBoss ? 0.18 : 0.14));
      var d = dist2(pt.x, pt.y, ex, ey);
      if (d <= hitR) {
        var scoreD = en.isBoss ? d * 0.72 : d;
        if (scoreD < bestDist) {
          bestDist = scoreD;
          hitEnemy = en;
        }
      }
    }

    if (hitEnemy) {
      closeRadialMenu();
      if (game.focusTarget && game.focusTarget.kind === 'enemy' && game.focusTarget.ref === hitEnemy) {
        game.focusTarget = null;
        showToast('已取消集火', 900);
      } else {
        game.focusTarget = { kind: 'enemy', ref: hitEnemy };
        showToast('🎯 集火目标：' + hitEnemy.name, 1300);
      }
      safeAudio('playUiClick');
      return;
    }

    // 2. 映射到 12×7 棋盘网格
    var cell = Renderer.worldToGrid(currentLayout, pt.x, pt.y);
    if (!cell) {
      closeRadialMenu();
      return;
    }

    // 3. 点击障碍物 → 挂上/取消红准星集火
    var obs = getObstacleAt(cell.col, cell.row);
    if (obs) {
      closeRadialMenu();
      if (game.focusTarget && game.focusTarget.kind === 'obstacle' && game.focusTarget.ref === obs) {
        game.focusTarget = null;
        showToast('已取消障碍物集火', 900);
      } else {
        game.focusTarget = { kind: 'obstacle', ref: obs };
        showToast('🎯 集火道具：' + obs.name + '（击碎爆 🪙' + obs.gold + '）', 1500);
      }
      safeAudio('playUiClick');
      return;
    }

    // 4. 点击已有炮塔 → 显示射程圈 + 升级/拆除轮盘
    var tower = getTowerAt(cell.col, cell.row);
    if (tower) {
      if (game.selectedTower === tower) {
        closeRadialMenu();
      } else {
        openUpgradeRadial(tower);
        safeAudio('playUiClick');
      }
      return;
    }

    // 5. 点击空地 → 打开 6 星座建塔轮盘；点击路径则关闭轮盘
    if (isCellBuildable(cell.col, cell.row)) {
      if (
        game.selectedCell &&
        !game.selectedTower &&
        game.selectedCell.col === cell.col &&
        game.selectedCell.row === cell.row
      ) {
        closeRadialMenu();
      } else {
        openBuildRadial(cell.col, cell.row);
        safeAudio('playUiClick');
      }
    } else {
      closeRadialMenu();
    }
  }

  function handleCanvasPointerDown(e) {
    if (game.screen !== 'playing' || game.phase !== 'playing') return;
    var latestSize = getStageCssSize();
    if (!currentLayout || latestSize.width !== stageCssW || latestSize.height !== stageCssH) {
      resizeCanvas();
    }
    safeAudio('unlock');
    var pt = getCanvasLocalPoint(e);
    if (game.hitstopTimer > 0) {
      game.inputBuffer = { kind: 'pointer', pt: pt, timer: FEEL_CFG.inputBufferSec || 0.14 };
      return;
    }
    processCanvasPoint(pt);
  }

  // ==================== 波次生成与黄金圣斗士登场 ====================
  function beginNextWave(calledEarly) {
    var nextIdx = game.waveIndex + 1;
    if (nextIdx >= game.stage.waves.length) return;

    if (calledEarly && game.waveIndex >= 0) {
      var bonus = Config.ECONOMY.earlyWaveGoldBonus;
      game.gold += bonus;
      spawnCoinFlyBurst(game.stage.startCell.col + 0.5, game.stage.startCell.row + 0.5, 3);
      spawnFloatingText(game.stage.startCell.col + 0.5, game.stage.startCell.row + 0.2, '+' + bonus + '🪙 抢攻奖励', '#ffe46b', false, 13);
      safeAudio('playCoin');
    }

    game.waveIndex = nextIdx;
    game.waveSpawning = true;
    game.wavePrepTimer = 0;
    game.waveClock = 0;
    game.spawnQueue = [];
    if (nextIdx >= 0) safeAudio('playWaveStart');

    var waveDef = game.stage.waves[nextIdx];
    var groups = waveDef.groups || [];
    for (var g = 0; g < groups.length; g++) {
      var grp = groups[g];
      var count = grp.count || 1;
      var baseDelay = grp.delay || 0;
      var interval = grp.interval || 1.0;
      for (var c = 0; c < count; c++) {
        game.spawnQueue.push({
          time: baseDelay + c * interval,
          type: grp.type,
          isBoss: Boolean(grp.isBoss),
          hpScale: grp.hpScale || 1.0
        });
      }
    }
    game.spawnQueue.sort(function (a, b) { return a.time - b.time; });
    updateHud();
  }

  function spawnEnemyEntity(type, isBoss, hpScale, startDist) {
    var def = isBoss ? Config.BOSSES[type] : Config.ENEMIES[type];
    if (!def) return null;
    var d0 = startDist != null ? startDist : 0;
    var pos = samplePathAtDist(d0);
    var maxHp = Math.round(def.hp * (hpScale || 1));

    var en = {
      id: 'en_' + (nextEntityUid++),
      type: type,
      isBoss: Boolean(isBoss),
      name: def.name,
      shortName: def.shortName || def.name,
      hp: maxHp,
      maxHp: maxHp,
      baseSpeed: def.speed,
      armor: def.armor || 0,
      reward: def.reward || 15,
      damageToNaiwa: isBoss ? 2 : 1,
      radius: def.radius || (isBoss ? 0.44 : 0.27),
      dist: d0,
      x: pos.x,
      y: pos.y,
      angle: pos.angle,
      animSeed: Math.random() * 10,

      // 状态与异常
      shield: 0,
      maxShield: 0,
      shieldTimer: 0,
      slowTimer: 0,
      slowFactor: 0,
      stunTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      poisonTickTimer: 0,
      kbResistTimer: 0,
      hitFlash: 0,

      // Boss 技能运行态
      skillDef: isBoss ? def.skill : null,
      skillCooldown: (isBoss && def.skill && def.skill.cooldown) ? (def.skill.cooldown * 0.45) : 0,
      skillActiveTimer: 0,
      dashRemain: 0,
      enraged: false,
      healAuraTimer: (!isBoss && def.healAura) ? def.healAura.interval * 0.6 : 0
    };

    game.enemies.push(en);
    if (isBoss) {
      showBossBanner(def);
      safeAudio('playBossAlert');
      spawnRingEffect(en.x, en.y, 1.35, 'ring', '#ffd54f', 'rgba(255, 214, 74, 0.3)', 0.55);
    }
    return en;
  }

  // ==================== 特效 / 飘字 / 飞金币 / 全屏彩带（对象池） ====================
  function spawnRingEffect(x, y, radius, type, color, fillColor, maxLife) {
    if (game.effects.length >= POOL_CAPS.effects) {
      var oldestRing = game.effects.shift();
      effectPool.release(oldestRing);
    }
    var ef = effectPool.acquire();
    ef.type = type || 'ring';
    ef.x = x;
    ef.y = y;
    ef.radius = radius || 0.85;
    ef.color = color || '#ffe46b';
    ef.fillColor = fillColor || 'rgba(255, 224, 102, 0.28)';
    ef.life = maxLife || 0.35;
    ef.maxLife = maxLife || 0.35;
    game.effects.push(ef);
  }

  function spawnBurstParticles(x, y, color, count) {
    var n = count || 6;
    for (var i = 0; i < n; i++) {
      if (game.effects.length >= POOL_CAPS.effects) {
        var oldestFx = game.effects.shift();
        effectPool.release(oldestFx);
      }
      var a = Math.random() * Math.PI * 2;
      var spd = 0.8 + Math.random() * 1.8;
      var ef = effectPool.acquire();
      ef.type = 'spark';
      ef.x = x;
      ef.y = y;
      ef.vx = Math.cos(a) * spd;
      ef.vy = Math.sin(a) * spd;
      ef.drag = 2.6;
      ef.size = 3 + Math.random() * 3.5;
      ef.color = color || '#ffe46b';
      ef.life = 0.25 + Math.random() * 0.2;
      ef.maxLife = 0.45;
      game.effects.push(ef);
    }
  }

  function spawnFloatingText(x, y, text, color, crit, size) {
    if (game.floatingTexts.length >= POOL_CAPS.floatingTexts) {
      var oldestFt = game.floatingTexts.shift();
      floatingTextPool.release(oldestFt);
    }
    var ft = floatingTextPool.acquire();
    ft.x = x + (Math.random() - 0.5) * 0.16;
    ft.y = y;
    ft.vx = 0;
    ft.vy = -0.95;
    ft.text = text;
    ft.color = color || '#ffffff';
    ft.crit = Boolean(crit);
    ft.size = size || 13;
    ft.life = crit ? 0.85 : 0.65;
    ft.maxLife = crit ? 0.85 : 0.65;
    game.floatingTexts.push(ft);
  }

  function spawnCoinFlyBurst(gx, gy, count) {
    var target = getGoldTargetPx();
    var n = count || 3;
    for (var i = 0; i < n; i++) {
      if (game.coinFlies.length >= POOL_CAPS.coinFlies) {
        var oldestCf = game.coinFlies.shift();
        coinFlyPool.release(oldestCf);
      }
      var cf = coinFlyPool.acquire();
      cf.startX = gx + (Math.random() - 0.5) * 0.35;
      cf.startY = gy + (Math.random() - 0.5) * 0.35;
      cf.t = -i * 0.08;
      cf.speed = 1.55 + Math.random() * 0.35;
      cf.targetPxX = target.x;
      cf.targetPxY = target.y;
      cf.spin = Math.random() * Math.PI * 2;
      game.coinFlies.push(cf);
    }
  }

  function spawnConfettiBurst(count) {
    var n = count || 40;
    for (var i = 0; i < n; i++) {
      if (game.confetti.length >= POOL_CAPS.confetti) {
        var oldestCf2 = game.confetti.shift();
        confettiPool.release(oldestCf2);
      }
      var fromLeft = i % 2 === 0;
      var startX = Math.random() * stageCssW;
      var startY = -12 - Math.random() * 90;
      var cf = confettiPool.acquire();
      if (i < n * 0.4 && currentLayout && game.stage.endCell) {
        var wp = Renderer.gridToWorld(currentLayout, game.stage.endCell.col, game.stage.endCell.row);
        var ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.2;
        var spd = 160 + Math.random() * 260;
        cf.x = wp.x;
        cf.y = wp.y - 10;
        cf.vx = Math.cos(ang) * spd;
        cf.vy = Math.sin(ang) * spd - 90;
        cf.g = 360 + Math.random() * 140;
        cf.rot = Math.random() * Math.PI * 2;
        cf.vrot = (Math.random() - 0.5) * 11;
        cf.spinPhase = Math.random() * Math.PI * 2;
        cf.w = 7 + Math.random() * 6;
        cf.h = 4 + Math.random() * 4;
        cf.color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
        cf.life = 2.8 + Math.random() * 1.4;
        cf.maxLife = 4.2;
      } else {
        cf.x = startX;
        cf.y = startY;
        cf.vx = (fromLeft ? 1 : -1) * (15 + Math.random() * 45);
        cf.vy = 90 + Math.random() * 130;
        cf.g = 65 + Math.random() * 45;
        cf.rot = Math.random() * Math.PI * 2;
        cf.vrot = (Math.random() - 0.5) * 8;
        cf.spinPhase = Math.random() * Math.PI * 2;
        cf.w = 8 + Math.random() * 6;
        cf.h = 4 + Math.random() * 4;
        cf.color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
        cf.life = 3.0 + Math.random() * 1.8;
        cf.maxLife = 4.8;
      }
      game.confetti.push(cf);
    }
  }

  // ==================== 伤害结算（护甲、护盾、闪避、道具爆金币） ====================
  function damageObstacle(obs, rawDamage, showNumber) {
    if (!obs || obs.hp <= 0) return;
    var dmg = Math.max(1, rawDamage);
    obs.hp -= dmg;
    obs.hitFlash = 0.16;

    if (showNumber !== false) {
      spawnFloatingText(obs.col + 0.5, obs.row + 0.15, '-' + Math.round(dmg), '#fff1b8', false, 12);
    }

    if (obs.hp <= 0) {
      obs.hp = 0;
      game.obstaclesBroken += 1;
      game.gold += obs.gold;
      if (game.focusTarget && game.focusTarget.kind === 'obstacle' && game.focusTarget.ref === obs) {
        game.focusTarget = null;
      }
      var idx = game.obstacles.indexOf(obs);
      if (idx !== -1) game.obstacles.splice(idx, 1);

      spawnRingEffect(obs.col + 0.5, obs.row + 0.5, Math.max(0.75, (obs.radius || 0.36) * 2.3), 'ring', '#ffd54f', 'rgba(255, 224, 96, 0.34)', 0.42);
      if (obs.debrisColors && obs.debrisColors.length) {
        for (var dc = 0; dc < obs.debrisColors.length; dc++) {
          spawnBurstParticles(obs.col + 0.5, obs.row + 0.5, obs.debrisColors[dc], 3);
        }
      } else {
        spawnBurstParticles(obs.col + 0.5, obs.row + 0.5, obs.hitColor || '#ffd54f', 12);
      }
      spawnCoinFlyBurst(obs.col + 0.5, obs.row + 0.5, obs.gold >= 200 ? 6 : 4);
      spawnFloatingText(obs.col + 0.5, obs.row + 0.08, '+' + obs.gold + '🪙', '#ffe45e', true, 16);
      triggerHitstop(obs.breakHitstop || 0.025);
      triggerShake(obs.breakShake || 2.4);
      safeAudio('playObstacleBreak');
      safeAudio('playCoin');
      updateHud();
    } else {
      safeAudio('playObstacleHit');
    }
  }

  function getEnemySlowResist(enemy) {
    var resist = 0;
    if (enemy.skillDef) {
      if (enemy.skillDef.id === 'aurora_frost') {
        resist = Math.max(resist, enemy.skillDef.slowResist || 0.8);
      }
      if (enemy.skillDef.id === 'underworld_haste' && enemy.skillActiveTimer > 0) {
        resist = Math.max(resist, enemy.skillDef.slowResist || 0.55);
      }
      if (enemy.skillDef.id === 'lotus_zen' && enemy.skillActiveTimer > 0) {
        resist = 1;
      }
    }
    return resist;
  }

  function applySlow(enemy, factor, duration) {
    if (!enemy || enemy.hp <= 0) return;
    var resist = getEnemySlowResist(enemy);
    if (resist >= 0.99) return;
    var eff = clamp(factor * (1 - resist), 0.05, 0.72);
    if (eff >= enemy.slowFactor || enemy.slowTimer <= 0.15) {
      enemy.slowFactor = eff;
    }
    enemy.slowTimer = Math.max(enemy.slowTimer, duration * (1 - resist * 0.5));
  }

  function applyStun(enemy, duration) {
    if (!enemy || enemy.hp <= 0) return;
    if (enemy.skillDef && enemy.skillDef.id === 'lotus_zen' && enemy.skillActiveTimer > 0) return;
    if (enemy.enraged && enemy.skillDef && enemy.skillDef.stunImmune) return;
    var dur = enemy.isBoss ? duration * 0.55 : duration;
    enemy.stunTimer = Math.max(enemy.stunTimer, dur);
    spawnFloatingText(enemy.x, enemy.y - 0.42, '眩晕!', '#ffe55c', false, 12);
    safeAudio('playStun');
  }

  function applyPoison(enemy, dps, duration) {
    if (!enemy || enemy.hp <= 0) return;
    enemy.poisonDps = Math.max(enemy.poisonDps, dps);
    enemy.poisonTimer = Math.max(enemy.poisonTimer, duration);
  }

  function applyKnockback(enemy, distAmount) {
    if (!enemy || enemy.hp <= 0) return;
    if (enemy.kbResistTimer > 0) return;
    if (enemy.skillDef && enemy.skillDef.knockbackImmune) return;
    if (enemy.skillDef && enemy.skillDef.id === 'lotus_zen' && enemy.skillActiveTimer > 0) return;

    var actual = enemy.isBoss ? distAmount * 0.5 : distAmount;
    enemy.kbStartDist = enemy.dist;
    enemy.kbTargetDist = Math.max(0.15, enemy.dist - actual);
    enemy.kbDuration = 0.16;
    enemy.kbTimer = 0.16;
    enemy.kbResistTimer = enemy.isBoss ? 2.2 : 1.35;
    spawnBurstParticles(enemy.x, enemy.y, '#8ef0eb', 5);
    spawnFloatingText(enemy.x, enemy.y - 0.35, '击退!', '#7be8ff', false, 12);
    safeAudio('playKnockback');
  }

  function damageEnemy(enemy, rawDamage, opts) {
    if (!enemy || enemy.hp <= 0) return 0;
    var o = opts || {};

    // 射手座 Boss 疾风展翼闪避普攻
    if (
      !o.noEvade &&
      enemy.skillDef &&
      enemy.skillDef.id === 'golden_wings' &&
      enemy.skillActiveTimer > 0 &&
      Math.random() < (enemy.skillDef.evadeChance || 0.3)
    ) {
      spawnFloatingText(enemy.x, enemy.y - 0.42, '闪避!', '#8eeeff', false, 12);
      return 0;
    }

    var dmg = rawDamage;
    if (!o.trueDamage) {
      var effArmor = Math.max(0, (enemy.armor || 0) * (1 - (o.armorIgnore || 0)));
      dmg *= (1 - effArmor);
    }

    // Boss 减伤技（金牛重甲 / 天秤格挡 / 双鱼玫瑰护体）
    if (enemy.skillDef) {
      if (enemy.skillDef.id === 'titan_armor') {
        dmg *= (1 - (enemy.skillDef.damageReduction || 0.22));
      } else if (
        (enemy.skillDef.id === 'weapon_parry' || enemy.skillDef.id === 'rose_mist') &&
        enemy.skillActiveTimer > 0
      ) {
        dmg *= (1 - (enemy.skillDef.damageReduction || 0.4));
      }
    }

    dmg = Math.max(1, dmg);

    // 水晶墙护盾优先吸收（破盾瞬间触发碎晶粒子、微顿帧与震屏）
    if (enemy.shield > 0) {
      var prevSh = enemy.shield;
      var absorbed = Math.min(enemy.shield, dmg);
      enemy.shield -= absorbed;
      dmg -= absorbed;
      if (absorbed > 0 && !o.silent) {
        spawnFloatingText(enemy.x, enemy.y - 0.32, '盾-' + Math.round(absorbed), '#8cf4ff', false, 11);
      }
      if (prevSh > 0 && enemy.shield <= 0) {
        enemy.shield = 0;
        spawnRingEffect(enemy.x, enemy.y, 1.15, 'frost', '#b5f8ff', 'rgba(140, 244, 255, 0.25)', 0.42);
        spawnBurstParticles(enemy.x, enemy.y, '#9ef6ff', 12);
        spawnFloatingText(enemy.x, enemy.y - 0.56, '破盾!', '#a8f8ff', true, 14);
        triggerHitstop(0.03);
        triggerShake(3.2);
        safeAudio('playShieldBreak');
      }
    }

    // 金牛·阿鲁迪巴重甲 / 天秤·童虎黄金盾格挡火花与金属反馈（低频节流不遮挡）
    if (dmg > 0 && enemy.skillDef && (enemy.skillDef.id === 'titan_armor' || (enemy.skillDef.id === 'weapon_parry' && enemy.skillActiveTimer > 0)) && Math.random() < 0.34) {
      spawnBurstParticles(enemy.x, enemy.y - 0.08, '#ffe066', 2);
      safeAudio('playBossSkill', enemy.skillDef.id);
    }

    if (dmg > 0) {
      enemy.hp -= dmg;
      enemy.hitFlash = 0.14;
      if (o.crit) safeAudio('playCrit');
      if (!o.silent) {
        var txt = o.crit ? ('暴击 ' + Math.round(dmg) + '!') : ('-' + Math.round(dmg));
        var col = o.color || (o.crit ? '#ffea59' : '#ffffff');
        spawnFloatingText(enemy.x, enemy.y - 0.3, txt, col, o.crit, o.crit ? 16 : 12);
      }
    }

    // 天蝎座·米罗：残血低于 45% 引爆猩红狂暴
    if (
      enemy.hp > 0 &&
      !enemy.enraged &&
      enemy.skillDef &&
      enemy.skillDef.id === 'scarlet_frenzy' &&
      (enemy.hp / enemy.maxHp) <= (enemy.skillDef.hpThreshold || 0.45)
    ) {
      enemy.enraged = true;
      enemy.stunTimer = 0;
      spawnRingEffect(enemy.x, enemy.y, 1.25, 'ring', '#ff3658', 'rgba(255, 42, 78, 0.3)', 0.5);
      spawnFloatingText(enemy.x, enemy.y - 0.55, '猩红狂暴!', '#ff4769', true, 15);
      triggerHitstop(enemy.skillDef.hitstop || 0.05);
      triggerShake(enemy.skillDef.shake || 5.2);
      safeAudio('playBossSkill', 'scarlet_frenzy');
    }

    // 击杀判定
    if (enemy.hp <= 0) {
      enemy.hp = 0;
      game.kills += 1;
      if (enemy.isBoss) game.bossKills += 1;
      game.gold += enemy.reward;

      if (game.focusTarget && game.focusTarget.kind === 'enemy' && game.focusTarget.ref === enemy) {
        game.focusTarget = null;
      }

      spawnBurstParticles(enemy.x, enemy.y, enemy.isBoss ? '#ffd54f' : (enemy.type === 'gemini_clone' ? '#c4b5ff' : '#fff2a6'), enemy.isBoss ? 16 : (enemy.type === 'gemini_clone' ? 12 : 7));
      if (enemy.isBoss) {
        spawnRingEffect(enemy.x, enemy.y, 1.5, 'ring', '#ffe04d', 'rgba(255, 224, 96, 0.36)', 0.55);
        spawnCoinFlyBurst(enemy.x, enemy.y, 6);
        spawnFloatingText(enemy.x, enemy.y - 0.2, '击破 ' + enemy.shortName + ' +' + enemy.reward + '🪙', '#ffe45e', true, 16);
        triggerHitstop(FEEL_CFG.bossKillHitstop || 0.075);
        triggerShake(FEEL_CFG.bossKillShake || 7.5);
        safeAudio('playObstacleBreak');
      } else {
        spawnCoinFlyBurst(enemy.x, enemy.y, 1);
        spawnFloatingText(enemy.x, enemy.y - 0.15, '+' + enemy.reward + '🪙', '#ffe47a', false, 12);
        safeAudio('playEnemyDeath');
      }
      updateHud();
    }

    return dmg;
  }

  // ==================== 炮塔索敌与 12 星座攻击逻辑 ====================
  function getTargetWorldPos(target) {
    if (!target) return null;
    if (target.kind === 'obstacle') {
      return { x: target.ref.col + 0.5, y: target.ref.row + 0.5 };
    }
    return { x: target.ref.x, y: target.ref.y };
  }

  function isTargetAlive(target) {
    return Boolean(target && target.ref && target.ref.hp > 0);
  }

  function acquireTowerTarget(tower, range) {
    var tx = tower.col + 0.5;
    var ty = tower.row + 0.5;
    var rangeSq = range * range;

    // 1. 优先响应玩家红准星集火目标（障碍物或敌人）
    if (isTargetAlive(game.focusTarget)) {
      var fp = getTargetWorldPos(game.focusTarget);
      if (distSq(tx, ty, fp.x, fp.y) <= rangeSq) {
        return game.focusTarget;
      }
    }

    // 2. 否则攻击射程内沿路径最接近终点的敌人
    var bestEnemy = null;
    var bestDist = -1;
    for (var i = 0; i < game.enemies.length; i++) {
      var en = game.enemies[i];
      if (en.hp <= 0) continue;
      if (distSq(tx, ty, en.x, en.y) <= rangeSq) {
        if (en.dist > bestDist) {
          bestDist = en.dist;
          bestEnemy = en;
        }
      }
    }
    if (bestEnemy) {
      return { kind: 'enemy', ref: bestEnemy };
    }
    return null;
  }

  function spawnProjectile(opts) {
    if (game.projectiles.length >= POOL_CAPS.projectiles) {
      var oldest = game.projectiles.shift();
      projectilePool.release(oldest);
    }
    var pr = projectilePool.acquire();
    for (var k in opts) {
      if (Object.prototype.hasOwnProperty.call(opts, k) && k !== 'hitIds') {
        pr[k] = opts[k];
      }
    }
    game.projectiles.push(pr);
    return pr;
  }

  function fireTowerWeapon(tower, def, lvCfg, target) {
    var tx = tower.col + 0.5;
    var ty = tower.row + 0.5;
    var tp = getTargetWorldPos(target);
    var angle = tp ? Math.atan2(tp.y - ty, tp.x - tx) : (tower.angle || 0);
    var fd = Config.getTowerFrameData ? Config.getTowerFrameData(def.id) : (def.frameData || {});
    var projR = fd.projRadius != null ? fd.projRadius : 0.16;
    tower.angle = angle;
    tower.attackAnim = 1.0;

    safeAudio('playShoot', def.id || def.sfxType);

    switch (def.attackType) {
      case 'single': { // 白羊：高频连射毛球 + 概率二连射
        var mColor = (def.vfx && def.vfx.muzzleColor) || '#fff5cf';
        var mxA = tx + Math.cos(angle) * (fd.muzzleOffsetX || 0.22);
        var myA = ty + (fd.muzzleOffsetY || -0.06) + Math.sin(angle) * 0.12;
        spawnProjectile({
          type: def.projectileType,
          x: mxA,
          y: myA,
          vx: Math.cos(angle) * lvCfg.projSpeed,
          vy: Math.sin(angle) * lvCfg.projSpeed,
          speed: lvCfg.projSpeed,
          angle: angle,
          radius: projR,
          damage: lvCfg.damage,
          target: target,
          targetX: tp.x,
          targetY: tp.y,
          homing: true,
          life: 2.2
        });
        spawnBurstParticles(mxA, myA, mColor, 3);
        if (Math.random() < (lvCfg.doubleShotChance || 0)) {
          tower.extraShotTimer = 0.09;
          tower.extraShotTarget = target;
        }
        break;
      }

      case 'splash_stun': { // 金牛：重击四叶草眩晕
        var tMuzzle = (def.vfx && def.vfx.muzzleColor) || '#d9ff9e';
        var mxT = tx + Math.cos(angle) * (fd.muzzleOffsetX || 0.24);
        var myT = ty + (fd.muzzleOffsetY || -0.1) + Math.sin(angle) * 0.1;
        spawnProjectile({
          type: def.projectileType,
          x: mxT,
          y: myT,
          vx: Math.cos(angle) * lvCfg.projSpeed,
          vy: Math.sin(angle) * lvCfg.projSpeed,
          speed: lvCfg.projSpeed,
          angle: angle,
          radius: projR,
          damage: lvCfg.damage,
          hitstop: fd.hitstop || 0,
          shake: fd.shake || 0,
          target: target,
          targetX: tp.x,
          targetY: tp.y,
          splashRadius: lvCfg.splashRadius,
          stunChance: lvCfg.stunChance,
          stunDuration: lvCfg.stunDuration,
          effectType: 'ring',
          effectColor: '#7be05b',
          effectFill: 'rgba(123, 224, 91, 0.3)',
          life: 2.5
        });
        spawnBurstParticles(mxT, myT, tMuzzle, 4);
        break;
      }

      case 'multishot': { // 双子：多发星星散射（优先锁定射程内最靠前不同敌人）
        var cnt = lvCfg.multiCount || 2;
        var spread = lvCfg.spreadAngle || 0.25;
        var rangeSq = lvCfg.range * lvCfg.range;
        var extraEnemies = [];
        for (var c = 0; c < game.enemies.length; c++) {
          var en = game.enemies[c];
          if (en.hp > 0 && en !== target.ref && distSq(tx, ty, en.x, en.y) <= rangeSq) {
            extraEnemies.push(en);
          }
        }
        extraEnemies.sort(function (ea, eb) { return (eb.dist || 0) - (ea.dist || 0); });
        var candidates = [target];
        for (var ce = 0; ce < extraEnemies.length && candidates.length < cnt; ce++) {
          candidates.push({ kind: 'enemy', ref: extraEnemies[ce] });
        }
        var gMuzzle = (def.vfx && def.vfx.muzzleColor) || '#fff9be';
        for (var m = 0; m < cnt; m++) {
          var subTarget = candidates[m] || null;
          var subPos = subTarget ? getTargetWorldPos(subTarget) : null;
          var a = subPos
            ? Math.atan2(subPos.y - ty, subPos.x - tx)
            : (angle + (m - (cnt - 1) * 0.5) * spread);
          var sideOff = (m % 2 === 0 ? -1 : 1) * 0.16;
          var mxG = tx + sideOff;
          var myG = ty + (fd.muzzleOffsetY || -0.12);
          spawnProjectile({
            type: def.projectileType,
            x: mxG,
            y: myG,
            vx: Math.cos(a) * lvCfg.projSpeed,
            vy: Math.sin(a) * lvCfg.projSpeed,
            speed: lvCfg.projSpeed,
            angle: a,
            radius: projR,
            damage: lvCfg.damage,
            target: subTarget,
            targetX: subPos ? subPos.x : (mxG + Math.cos(a) * (lvCfg.range + 0.45)),
            targetY: subPos ? subPos.y : (myG + Math.sin(a) * (lvCfg.range + 0.45)),
            homing: Boolean(subTarget),
            straight: !subTarget,
            maxDist: lvCfg.range + 0.45,
            traveled: 0,
            life: 2.0
          });
        }
        spawnBurstParticles(tx - 0.16, ty - 0.12, gMuzzle, 2);
        spawnBurstParticles(tx + 0.16, ty - 0.12, '#80d8ff', 2);
        break;
      }

      case 'boomerang': { // 巨蟹：回旋穿透珍珠
        var cMuzzle = (def.vfx && def.vfx.muzzleColor) || '#fff4f8';
        var mxC = tx + Math.cos(angle) * (fd.muzzleOffsetX || 0.2);
        var myC = ty + (fd.muzzleOffsetY || -0.02) + Math.sin(angle) * 0.08;
        spawnProjectile({
          type: def.projectileType,
          x: mxC,
          y: myC,
          originX: tx,
          originY: ty,
          vx: Math.cos(angle) * lvCfg.projSpeed,
          vy: Math.sin(angle) * lvCfg.projSpeed,
          speed: lvCfg.projSpeed,
          angle: angle,
          radius: projR,
          damage: lvCfg.damage,
          hitstop: fd.hitstop || 0.016,
          shake: fd.shake || 1.4,
          targetX: tp ? tp.x : (mxC + Math.cos(angle) * lvCfg.range),
          targetY: tp ? tp.y : (myC + Math.sin(angle) * lvCfg.range),
          returnMult: lvCfg.returnMult || 0.85,
          maxDist: lvCfg.range + 0.35,
          traveled: 0,
          returning: false,
          pierceMax: lvCfg.pierceMax || 8,
          boomerang: true,
          life: 3.5
        });
        spawnBurstParticles(mxC, myC, cMuzzle, 4);
        break;
      }

      case 'aoe_ring': { // 狮子：360° 双层黄金音波震荡（无视部分护甲）
        var rng = lvCfg.range;
        var hitAny = false;
        var hitArmored = false;
        spawnRingEffect(tx, ty, rng, 'sonic', '#ffd54f', 'rgba(255, 212, 66, 0.24)', 0.42);
        spawnRingEffect(tx, ty, rng * 0.62, 'sonic', '#fff6b8', 'rgba(255, 246, 184, 0.18)', 0.28);
        for (var e = 0; e < game.enemies.length; e++) {
          var em = game.enemies[e];
          var emHitR = rng + (em.radius || 0.27);
          if (em.hp > 0 && distSq(tx, ty, em.x, em.y) <= emHitR * emHitR) {
            damageEnemy(em, lvCfg.damage, { armorIgnore: lvCfg.armorIgnore || 0.35 });
            if (em.armor > 0) {
              spawnBurstParticles(em.x, em.y, '#ffe47a', 5);
              hitArmored = true;
            }
            hitAny = true;
          }
        }
        // 同时震伤射程内道具（倒序遍历，消除 .slice() 分配，使用真实半径）
        for (var ob = game.obstacles.length - 1; ob >= 0; ob--) {
          var oItem = game.obstacles[ob];
          if (!oItem || oItem.hp <= 0) continue;
          var obHitR = rng + (oItem.radius || 0.36);
          if (distSq(tx, ty, oItem.col + 0.5, oItem.row + 0.5) <= obHitR * obHitR) {
            var isFocusedOb = game.focusTarget && game.focusTarget.kind === 'obstacle' && game.focusTarget.ref === oItem;
            damageObstacle(oItem, isFocusedOb ? lvCfg.damage : lvCfg.damage * 0.55, isFocusedOb);
            hitAny = true;
          }
        }
        if (hitAny && fd.shake > 0) {
          triggerShake(hitArmored ? fd.shake * 0.85 : fd.shake * 0.65);
        }
        break;
      }

      case 'aura_pulse': { // 处女：金色麦穗圣光（减速 + 友军攻速光环在每帧生效）
        var vMuzzle = (def.vfx && def.vfx.muzzleColor) || '#fffce0';
        var mxV = tx + Math.cos(angle) * (fd.muzzleOffsetX || 0.2);
        var myV = ty + (fd.muzzleOffsetY || -0.08) + Math.sin(angle) * 0.08;
        spawnProjectile({
          type: def.projectileType,
          x: mxV,
          y: myV,
          vx: Math.cos(angle) * lvCfg.projSpeed,
          vy: Math.sin(angle) * lvCfg.projSpeed,
          speed: lvCfg.projSpeed,
          angle: angle,
          radius: projR,
          damage: lvCfg.damage,
          target: target,
          targetX: tp.x,
          targetY: tp.y,
          homing: true,
          slowFactor: lvCfg.slowFactor,
          slowDuration: lvCfg.slowDuration,
          life: 2.2
        });
        spawnBurstParticles(mxV, myV, vMuzzle, 3);
        break;
      }

      case 'poison': { // 天蝎：剧毒持续掉血溅射弹
        var scMuzzle = (def.vfx && def.vfx.muzzleColor) || '#e699ff';
        var mxSc = tx + Math.cos(angle) * (fd.muzzleOffsetX || 0.2);
        var mySc = ty + (fd.muzzleOffsetY || -0.1) + Math.sin(angle) * 0.1;
        spawnProjectile({
          type: def.projectileType,
          x: mxSc,
          y: mySc,
          vx: Math.cos(angle) * lvCfg.projSpeed,
          vy: Math.sin(angle) * lvCfg.projSpeed,
          speed: lvCfg.projSpeed,
          angle: angle,
          radius: projR,
          damage: lvCfg.damage,
          target: target,
          targetX: tp.x,
          targetY: tp.y,
          splashRadius: lvCfg.splashRadius,
          poisonDps: lvCfg.poisonDps,
          poisonDuration: lvCfg.poisonDuration,
          effectType: 'poison',
          effectColor: '#c972ff',
          effectFill: 'rgba(180, 88, 240, 0.3)',
          life: 2.4
        });
        spawnBurstParticles(mxSc, mySc, scMuzzle, 4);
        break;
      }

      case 'sniper': { // 射手：超远暴击穿云箭
        var isCrit = Math.random() < (lvCfg.critChance || 0.25);
        var sMuzzle = isCrit ? '#ffe55c' : ((def.vfx && def.vfx.muzzleColor) || '#fff5b8');
        var mxSn = tx + Math.cos(angle) * (fd.muzzleOffsetX || 0.26);
        var mySn = ty + (fd.muzzleOffsetY || -0.02) + Math.sin(angle) * 0.14;
        if (fd.shake > 0) {
          triggerShake(isCrit ? fd.shake : fd.shake * 0.45, Math.cos(angle), Math.sin(angle), fd.shakeBias || 0.65);
        }
        spawnProjectile({
          type: def.projectileType,
          x: mxSn,
          y: mySn,
          vx: Math.cos(angle) * lvCfg.projSpeed,
          vy: Math.sin(angle) * lvCfg.projSpeed,
          speed: lvCfg.projSpeed,
          angle: angle,
          radius: projR,
          damage: isCrit ? lvCfg.damage * (lvCfg.critMult || 2.0) : lvCfg.damage,
          crit: isCrit,
          hitstop: isCrit ? (fd.hitstop || 0.032) : 0,
          target: target,
          targetX: tp.x,
          targetY: tp.y,
          homing: true,
          life: 2.2
        });
        spawnBurstParticles(mxSn, mySn, sMuzzle, isCrit ? 6 : 3);
        break;
      }

      case 'knockback': { // 摩羯：潮汐击退贝壳
        var cpMuzzle = (def.vfx && def.vfx.muzzleColor) || '#9cf5ee';
        var mxCp = tx + Math.cos(angle) * (fd.muzzleOffsetX || 0.22);
        var myCp = ty + (fd.muzzleOffsetY || 0.04) + Math.sin(angle) * 0.1;
        spawnProjectile({
          type: def.projectileType,
          x: mxCp,
          y: myCp,
          vx: Math.cos(angle) * lvCfg.projSpeed,
          vy: Math.sin(angle) * lvCfg.projSpeed,
          speed: lvCfg.projSpeed,
          angle: angle,
          radius: projR,
          damage: lvCfg.damage,
          hitstop: fd.hitstop || 0,
          shake: fd.shake || 0,
          target: target,
          targetX: tp.x,
          targetY: tp.y,
          splashRadius: lvCfg.splashRadius,
          knockbackDist: lvCfg.knockbackDist,
          effectType: 'frost',
          effectColor: '#7be8e0',
          effectFill: 'rgba(110, 232, 224, 0.3)',
          life: 2.4
        });
        spawnBurstParticles(mxCp, myCp, cpMuzzle, 4);
        break;
      }

      case 'splash_slow': { // 水瓶：范围冰水强减速
        var aqMuzzle = (def.vfx && def.vfx.muzzleColor) || '#b5eeff';
        var mxAq = tx + Math.cos(angle) * (fd.muzzleOffsetX || 0.22);
        var myAq = ty + (fd.muzzleOffsetY || -0.02) + Math.sin(angle) * 0.1;
        spawnProjectile({
          type: def.projectileType,
          x: mxAq,
          y: myAq,
          vx: Math.cos(angle) * lvCfg.projSpeed,
          vy: Math.sin(angle) * lvCfg.projSpeed,
          speed: lvCfg.projSpeed,
          angle: angle,
          radius: projR,
          damage: lvCfg.damage,
          target: target,
          targetX: tp.x,
          targetY: tp.y,
          splashRadius: lvCfg.splashRadius,
          slowFactor: lvCfg.slowFactor,
          slowDuration: lvCfg.slowDuration,
          effectType: 'frost',
          effectColor: '#66e3ff',
          effectFill: 'rgba(102, 224, 255, 0.34)',
          life: 2.4
        });
        spawnBurstParticles(mxAq, myAq, aqMuzzle, 4);
        break;
      }

      case 'homing': { // 双鱼：自动追踪双鱼弹（可绕弯、死目标自动换锁）
        var fCount = lvCfg.homingCount || 2;
        var colors = ['#ff8eb6', '#62c4ff', '#ffe066'];
        for (var f = 0; f < fCount; f++) {
          var initOff = (f - (fCount - 1) * 0.5) * 0.72;
          var a0 = angle + initOff;
          spawnProjectile({
            type: def.projectileType,
            color: colors[f % colors.length],
            x: tx,
            y: ty,
            vx: Math.cos(a0) * lvCfg.projSpeed,
            vy: Math.sin(a0) * lvCfg.projSpeed,
            speed: lvCfg.projSpeed,
            angle: a0,
            radius: projR,
            damage: lvCfg.damage,
            target: target,
            targetX: tp.x,
            targetY: tp.y,
            homingCurved: true,
            life: 3.4
          });
        }
        spawnBurstParticles(tx - 0.16, ty, '#ff8eb6', 2);
        spawnBurstParticles(tx + 0.16, ty, '#62c4ff', 2);
        break;
      }
    }
  }

  // ==================== 核心模拟步进（战斗、Boss技能、弹道、胜负） ====================
  function updateVirgoAuras() {
    for (var i = 0; i < game.towers.length; i++) {
      game.towers[i].hasteBonus = 0;
    }
    for (var v = 0; v < game.towers.length; v++) {
      var vt = game.towers[v];
      if (vt.type !== 'virgo') continue;
      var lvCfg = Config.getTowerLevelConfig('virgo', vt.level);
      if (!lvCfg || !lvCfg.auraRange) continue;
      var rSq = lvCfg.auraRange * lvCfg.auraRange;
      for (var j = 0; j < game.towers.length; j++) {
        var ally = game.towers[j];
        if (ally === vt) continue;
        if (distSq(vt.col + 0.5, vt.row + 0.5, ally.col + 0.5, ally.row + 0.5) <= rSq) {
          ally.hasteBonus = Math.max(ally.hasteBonus, lvCfg.auraSpeedBonus || 0.2);
        }
      }
    }
  }

  function updateTowers(dt) {
    game.beams = [];
    updateVirgoAuras();

    for (var i = 0; i < game.towers.length; i++) {
      var tower = game.towers[i];
      var def = Config.TOWERS[tower.type];
      var lvCfg = Config.getTowerLevelConfig(tower.type, tower.level);
      if (!def || !lvCfg) continue;

      if (tower.attackAnim > 0) tower.attackAnim = Math.max(0, tower.attackAnim - dt * 4.5);
      if (tower.chilledTimer > 0) {
        tower.chilledTimer = Math.max(0, tower.chilledTimer - dt);
        if (tower.chilledTimer <= 0) tower.chillFactor = 0;
      }

      var speedMult = (1 + (tower.hasteBonus || 0)) * (1 - (tower.chillFactor || 0));
      speedMult = Math.max(0.35, speedMult);

      // 白羊座二连射延迟补发（完整补齐初速、碰撞半径、目标坐标、朝向与音效）
      if (tower.extraShotTimer > 0) {
        tower.extraShotTimer -= dt;
        if (tower.extraShotTimer <= 0) {
          var subT = isTargetAlive(tower.extraShotTarget) ? tower.extraShotTarget : acquireTowerTarget(tower, lvCfg.range);
          if (subT) {
            var subFd = Config.getTowerFrameData ? Config.getTowerFrameData(def.id) : (def.frameData || {});
            var subProjR = subFd.projRadius != null ? subFd.projRadius : 0.14;
            var sp = getTargetWorldPos(subT);
            var subTx = tower.col + 0.5;
            var subTy = tower.row + 0.5;
            var sa = Math.atan2(sp.y - subTy, sp.x - subTx);
            var subMx = subTx + Math.cos(sa) * (subFd.muzzleOffsetX || 0.22);
            var subMy = subTy + (subFd.muzzleOffsetY || -0.06) + Math.sin(sa) * 0.12;
            tower.angle = sa;
            spawnProjectile({
              type: def.projectileType,
              x: subMx,
              y: subMy,
              vx: Math.cos(sa) * lvCfg.projSpeed,
              vy: Math.sin(sa) * lvCfg.projSpeed,
              speed: lvCfg.projSpeed,
              angle: sa,
              radius: subProjR,
              damage: lvCfg.damage,
              target: subT,
              targetX: sp.x,
              targetY: sp.y,
              homing: true,
              life: 2.2
            });
            spawnBurstParticles(subMx, subMy, (def.vfx && def.vfx.muzzleColor) || '#fff5cf', 3);
            safeAudio('playShoot', def.id || def.sfxType);
            tower.attackAnim = 0.85;
          }
          tower.extraShotTarget = null;
        }
      }

      // 天秤座持续锁定激光特殊分支（修复护盾吸收无「盾-X」飘字问题）
      if (def.attackType === 'beam') {
        var bTarget = acquireTowerTarget(tower, lvCfg.range);
        if (bTarget && isTargetAlive(bTarget)) {
          if (tower.beamTarget === bTarget.ref) {
            tower.beamRampTime += dt;
          } else {
            tower.beamTarget = bTarget.ref;
            tower.beamRampTime = 0;
            tower.beamTextAccum = 0;
            tower.beamShieldAccum = 0;
          }
          var ramp = Math.min(lvCfg.maxRamp || 2.5, 1 + tower.beamRampTime * (lvCfg.rampPerSec || 0.4));
          var tickDmg = lvCfg.damage * ramp * speedMult * dt;
          var bp = getTargetWorldPos(bTarget);
          tower.angle = Math.atan2(bp.y - (tower.row + 0.5), bp.x - (tower.col + 0.5));
          tower.attackAnim = Math.max(tower.attackAnim || 0, Math.min(1, 0.35 + (ramp - 1) * 0.42));

          if (bTarget.kind === 'enemy') {
            var prevShield = bTarget.ref.shield || 0;
            var prevHp = bTarget.ref.hp || 0;
            damageEnemy(bTarget.ref, tickDmg, { silent: true });
            var absDelta = Math.max(0, prevShield - (bTarget.ref.shield || 0));
            var hpDelta = Math.max(0, prevHp - (bTarget.ref.hp || 0));
            tower.beamShieldAccum = (tower.beamShieldAccum || 0) + absDelta;
            tower.beamTextAccum += hpDelta;
          } else {
            damageObstacle(bTarget.ref, tickDmg, false);
            tower.beamTextAccum += tickDmg;
          }

          tower.beamTextTimer += dt;
          if (tower.beamTextTimer >= 0.34) {
            if ((tower.beamShieldAccum || 0) >= 1) {
              spawnFloatingText(bp.x, bp.y - 0.36, '盾-' + Math.round(tower.beamShieldAccum), '#8cf4ff', false, 11);
            }
            if (tower.beamTextAccum >= 1) {
              spawnFloatingText(bp.x, bp.y - 0.28, '-' + Math.round(tower.beamTextAccum), ramp > 1.7 ? '#ffe85c' : '#fff5b8', ramp > 2.0, 12);
            }
            tower.beamShieldAccum = 0;
            tower.beamTextAccum = 0;
            tower.beamTextTimer = 0;
            safeAudio('playShoot', def.id || 'libra');
          }

          game.beams.push({
            x1: tower.col + 0.5,
            y1: tower.row + 0.32,
            x2: bp.x,
            y2: bp.y,
            ramp: ramp,
            width: 4.0 + (ramp - 1) * 2.8,
            outerColor: ramp > 1.75 ? 'rgba(255, 168, 36, 0.56)' : 'rgba(255, 224, 96, 0.44)',
            coreColor: '#fffef0'
          });
        } else {
          tower.beamTarget = null;
          tower.beamRampTime = 0;
          tower.beamTextAccum = 0;
          tower.beamShieldAccum = 0;
        }
        continue;
      }

      // 其余 11 座炮塔冷却开火
      tower.cooldown -= dt * speedMult;
      if (tower.cooldown <= 0) {
        var target = acquireTowerTarget(tower, lvCfg.range);
        if (target) {
          fireTowerWeapon(tower, def, lvCfg, target);
          tower.cooldown = 1 / Math.max(0.2, lvCfg.fireRate || 1);
        } else {
          tower.cooldown = 0.05;
        }
      }
    }
  }

  function resolveProjectileImpact(pr, impactX, impactY) {
    if (pr.splashRadius) {
      var r = pr.splashRadius;
      var hitAnySplash = false;
      var stunnedAny = false;
      spawnRingEffect(impactX, impactY, r, pr.effectType || 'ring', pr.effectColor || '#ffe46b', pr.effectFill || 'rgba(255, 224, 102, 0.3)', 0.34);

      for (var i = 0; i < game.enemies.length; i++) {
        var en = game.enemies[i];
        if (en.hp <= 0) continue;
        var er = r + (en.radius || 0.27);
        if (distSq(impactX, impactY, en.x, en.y) <= er * er) {
          damageEnemy(en, pr.damage, { crit: pr.crit });
          hitAnySplash = true;
          if (en.hp > 0) {
            if (pr.slowFactor) applySlow(en, pr.slowFactor, pr.slowDuration || 2.0);
            if (pr.poisonDps) applyPoison(en, pr.poisonDps, pr.poisonDuration || 3.5);
            if (pr.stunChance && Math.random() < pr.stunChance) {
              applyStun(en, pr.stunDuration || 0.9);
              stunnedAny = true;
            }
            if (pr.knockbackDist) applyKnockback(en, pr.knockbackDist);
          }
        }
      }

      // 溅射同时打到范围内的障碍物（使用真实障碍物 radius）
      for (var j = game.obstacles.length - 1; j >= 0; j--) {
        var ob = game.obstacles[j];
        if (!ob || ob.hp <= 0) continue;
        var orad = r + (ob.radius || 0.36);
        if (distSq(impactX, impactY, ob.col + 0.5, ob.row + 0.5) <= orad * orad) {
          var direct = pr.target && pr.target.kind === 'obstacle' && pr.target.ref === ob;
          damageObstacle(ob, direct ? pr.damage : pr.damage * 0.65, direct);
          hitAnySplash = true;
        }
      }
      if (hitAnySplash) {
        if (stunnedAny && pr.hitstop) triggerHitstop(pr.hitstop);
        if (pr.shake) triggerShake(stunnedAny ? pr.shake : pr.shake * 0.55);
      }
      return;
    }

    // 单体命中
    if (isTargetAlive(pr.target)) {
      if (pr.target.kind === 'enemy') {
        var enemy = pr.target.ref;
        damageEnemy(enemy, pr.damage, { crit: pr.crit });
        if (pr.crit && pr.hitstop) {
          triggerHitstop(pr.hitstop);
        } else if (pr.hitstop > 0) {
          triggerHitstop(pr.hitstop * 0.6);
        }
        if (enemy.hp > 0 && pr.slowFactor) {
          applySlow(enemy, pr.slowFactor, pr.slowDuration || 2.0);
        }
      } else {
        damageObstacle(pr.target.ref, pr.damage, true);
      }
      spawnBurstParticles(impactX, impactY, pr.crit ? '#ffe55c' : '#fff5c4', pr.crit ? 9 : 4);
    }
  }

  function findFallbackTarget(x, y) {
    if (isTargetAlive(game.focusTarget)) return game.focusTarget;
    var best = null;
    var bestD = Infinity;
    for (var i = 0; i < game.enemies.length; i++) {
      var en = game.enemies[i];
      if (en.hp <= 0) continue;
      var d = distSq(x, y, en.x, en.y);
      if (d < bestD) {
        bestD = d;
        best = en;
      }
    }
    return best ? { kind: 'enemy', ref: best } : null;
  }

  function updateProjectiles(dt) {
    for (var i = game.projectiles.length - 1; i >= 0; i--) {
      var pr = game.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        swapPopAt(game.projectiles, i, projectilePool);
        continue;
      }

      // 1. 巨蟹座回旋穿透珍珠
      if (pr.boomerang) {
        if (!pr.returning) {
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
          pr.traveled += pr.speed * dt;
          if (pr.traveled >= pr.maxDist) {
            pr.returning = true;
            clearObjKeys(pr.hitIds);
          }
        } else {
          var rdx = pr.originX - pr.x;
          var rdy = pr.originY - pr.y;
          var rd = Math.sqrt(rdx * rdx + rdy * rdy);
          var retSpeed = pr.speed * 1.22;
          if (rd <= retSpeed * dt + 0.16) {
            swapPopAt(game.projectiles, i, projectilePool);
            continue;
          }
          pr.vx = (rdx / rd) * retSpeed;
          pr.vy = (rdy / rd) * retSpeed;
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
          pr.angle = Math.atan2(rdy, rdx);
        }

        var hitDmg = pr.returning ? pr.damage * (pr.returnMult || 0.85) : pr.damage;
        var pRad = pr.radius || 0.19;
        for (var e = 0; e < game.enemies.length; e++) {
          var en = game.enemies[e];
          if (en.hp <= 0 || pr.hitIds[en.id]) continue;
          var enHitR = (en.radius || 0.27) + pRad;
          if (distSq(pr.x, pr.y, en.x, en.y) <= enHitR * enHitR) {
            pr.hitIds[en.id] = true;
            damageEnemy(en, hitDmg, {});
            spawnBurstParticles(en.x, en.y, pr.returning ? '#fff4f8' : '#ffd4e5', pr.returning ? 5 : 4);
            if (pr.returning && en.isBoss && pr.hitstop) {
              triggerHitstop(pr.hitstop * 0.55);
            }
          }
        }
        for (var o = game.obstacles.length - 1; o >= 0; o--) {
          var ob = game.obstacles[o];
          if (!ob || ob.hp <= 0 || pr.hitIds[ob.id]) continue;
          var obHitR2 = (ob.radius || 0.36) + pRad;
          if (distSq(pr.x, pr.y, ob.col + 0.5, ob.row + 0.5) <= obHitR2 * obHitR2) {
            pr.hitIds[ob.id] = true;
            damageObstacle(ob, hitDmg, true);
          }
        }
        continue;
      }

      // 2. 双子座直线散射星弹（精准叠加双方真实半径）
      if (pr.straight) {
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.traveled += pr.speed * dt;
        var hit = false;
        var stRad = pr.radius || 0.15;
        for (var se = 0; se < game.enemies.length; se++) {
          var sen = game.enemies[se];
          var sEnR = (sen.radius || 0.27) + stRad;
          if (sen.hp > 0 && distSq(pr.x, pr.y, sen.x, sen.y) <= sEnR * sEnR) {
            damageEnemy(sen, pr.damage, {});
            spawnBurstParticles(pr.x, pr.y, '#ffe559', 4);
            hit = true;
            break;
          }
        }
        if (!hit) {
          for (var so = 0; so < game.obstacles.length; so++) {
            var sob = game.obstacles[so];
            var sObR = (sob.radius || 0.36) + stRad;
            if (sob.hp > 0 && distSq(pr.x, pr.y, sob.col + 0.5, sob.row + 0.5) <= sObR * sObR) {
              damageObstacle(sob, pr.damage, true);
              hit = true;
              break;
            }
          }
        }
        if (hit || pr.traveled >= pr.maxDist) {
          swapPopAt(game.projectiles, i, projectilePool);
        }
        continue;
      }

      // 3. 双鱼座弧线追踪双鱼弹（目标阵亡自动换锁，碰撞对齐目标真实半径）
      if (pr.homingCurved) {
        if (!isTargetAlive(pr.target)) {
          pr.target = findFallbackTarget(pr.x, pr.y);
          if (!pr.target) {
            swapPopAt(game.projectiles, i, projectilePool);
            continue;
          }
        }
        var fp = getTargetWorldPos(pr.target);
        var desired = Math.atan2(fp.y - pr.y, fp.x - pr.x);
        var diff = desired - pr.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        var maxTurn = 9.5 * dt;
        pr.angle += clamp(diff, -maxTurn, maxTurn);
        pr.x += Math.cos(pr.angle) * pr.speed * dt;
        pr.y += Math.sin(pr.angle) * pr.speed * dt;

        var fRef = pr.target.ref;
        var fHitR = (fRef && fRef.radius ? fRef.radius * 0.8 : 0.22) + (pr.radius || 0.17);
        if (distSq(pr.x, pr.y, fp.x, fp.y) <= fHitR * fHitR) {
          resolveProjectileImpact(pr, fp.x, fp.y);
          swapPopAt(game.projectiles, i, projectilePool);
        }
        continue;
      }

      // 4. 常规追踪/定点溅射弹道（命中容差对齐目标真实半径）
      var tx = pr.targetX;
      var ty = pr.targetY;
      if (isTargetAlive(pr.target)) {
        var tp = getTargetWorldPos(pr.target);
        tx = tp.x;
        ty = tp.y;
        pr.targetX = tx;
        pr.targetY = ty;
      } else if (pr.homing && !pr.splashRadius) {
        swapPopAt(game.projectiles, i, projectilePool);
        continue;
      }

      var dx = tx - pr.x;
      var dy = ty - pr.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var step = pr.speed * dt;
      var tRef = pr.target && pr.target.ref;
      var targetRad = (tRef && tRef.radius) ? tRef.radius * 0.55 : 0.12;
      if (d <= step + Math.max(0.08, targetRad)) {
        resolveProjectileImpact(pr, tx, ty);
        swapPopAt(game.projectiles, i, projectilePool);
      } else {
        pr.angle = Math.atan2(dy, dx);
        pr.x += (dx / d) * step;
        pr.y += (dy / d) * step;
      }
    }
  }

  // ==================== 12 黄金圣斗士 Boss 技能与敌人行进 ====================
  function triggerBossActiveSkill(enemy) {
    var sk = enemy.skillDef;
    if (!sk) return;

    switch (sk.id) {
      case 'crystal_wall': // 白羊·穆：水晶墙护盾
        enemy.shield = sk.shieldAmount || 220;
        enemy.maxShield = enemy.shield;
        enemy.shieldTimer = sk.duration || 4.5;
        enemy.skillActiveTimer = sk.duration || 4.5;
        spawnRingEffect(enemy.x, enemy.y, 1.0, 'frost', '#8cf4ff', 'rgba(140, 244, 255, 0.28)', 0.48);
        spawnFloatingText(enemy.x, enemy.y - 0.55, '水晶墙护盾!', '#8cf4ff', true, 14);
        safeAudio('playBossSkill', sk.id);
        break;

      case 'twin_illusion': // 双子·撒加：召唤双子幻影（补齐星漩裂隙粒子）
        enemy.skillActiveTimer = 1.4;
        var cloneDist = Math.max(0.2, enemy.dist - 0.45);
        spawnEnemyEntity(sk.summonId || 'gemini_clone', false, 1.15, cloneDist);
        spawnRingEffect(enemy.x, enemy.y, 1.15, 'poison', '#9e88ff', 'rgba(130, 100, 255, 0.3)', 0.52);
        spawnBurstParticles(enemy.x, enemy.y, '#c4b5ff', 8);
        spawnFloatingText(enemy.x, enemy.y - 0.55, '异次元双子幻影!', '#c4b5ff', true, 14);
        safeAudio('playBossSkill', sk.id);
        break;

      case 'underworld_haste': // 巨蟹·迪斯马斯克：冥火加速
        enemy.skillActiveTimer = sk.duration || 2.8;
        spawnRingEffect(enemy.x, enemy.y, 1.05, 'frost', '#58c4ff', 'rgba(72, 160, 255, 0.3)', 0.48);
        spawnBurstParticles(enemy.x, enemy.y, '#7ce0ff', 7);
        spawnFloatingText(enemy.x, enemy.y - 0.55, '冥火疾行!', '#7ce0ff', true, 14);
        safeAudio('playBossSkill', sk.id);
        break;

      case 'lightning_dash': // 狮子·艾欧里亚：闪电冲刺
        enemy.skillActiveTimer = sk.duration || 0.75;
        enemy.dashRemain = sk.dashDistance || 1.2;
        spawnRingEffect(enemy.x, enemy.y, 1.1, 'sonic', '#ffe45c', 'rgba(255, 224, 92, 0.35)', 0.4);
        spawnBurstParticles(enemy.x, enemy.y, '#fff5a8', 9);
        triggerShake(sk.shake || 2.6);
        spawnFloatingText(enemy.x, enemy.y - 0.55, '闪电光速拳!', '#ffe866', true, 15);
        safeAudio('playBossSkill', sk.id);
        break;

      case 'lotus_zen': // 处女·沙加：莲台免控回血
        enemy.skillActiveTimer = sk.duration || 3.2;
        enemy.stunTimer = 0;
        enemy.slowTimer = 0;
        spawnRingEffect(enemy.x, enemy.y, 1.2, 'ring', '#ffe57a', 'rgba(255, 238, 150, 0.32)', 0.55);
        spawnFloatingText(enemy.x, enemy.y - 0.55, '莲台禅定回血!', '#fff29c', true, 14);
        safeAudio('playBossSkill', sk.id);
        break;

      case 'weapon_parry': // 天秤·童虎：黄金盾格挡减伤
        enemy.skillActiveTimer = sk.duration || 3.0;
        spawnRingEffect(enemy.x, enemy.y, 1.0, 'ring', '#ffd54f', 'rgba(255, 213, 79, 0.3)', 0.45);
        spawnFloatingText(enemy.x, enemy.y - 0.55, '黄金盾格挡!', '#ffe066', true, 14);
        safeAudio('playBossSkill', sk.id);
        break;

      case 'golden_wings': // 射手·艾俄洛斯：疾风展翼
        enemy.skillActiveTimer = sk.duration || 3.0;
        spawnRingEffect(enemy.x, enemy.y, 1.15, 'ring', '#8ef0ff', 'rgba(142, 240, 255, 0.25)', 0.45);
        spawnBurstParticles(enemy.x, enemy.y, '#c4f6ff', 8);
        spawnFloatingText(enemy.x, enemy.y - 0.55, '疾风展翼!', '#b8f4ff', true, 14);
        safeAudio('playBossSkill', sk.id);
        break;

      case 'excalibur_charge': // 摩羯·修拉：圣剑破甲冲锋 + 震慑周边炮塔
        enemy.skillActiveTimer = sk.duration || 2.2;
        var dr = sk.disruptRadius || 1.8;
        spawnRingEffect(enemy.x, enemy.y, dr, 'sonic', '#ffd54f', 'rgba(255, 200, 50, 0.26)', 0.5);
        spawnBurstParticles(enemy.x, enemy.y, '#ffe56b', 10);
        triggerShake(sk.shake || 3.4);
        for (var ti = 0; ti < game.towers.length; ti++) {
          var tw = game.towers[ti];
          if (distSq(enemy.x, enemy.y, tw.col + 0.5, tw.row + 0.5) <= dr * dr) {
            tw.chilledTimer = Math.max(tw.chilledTimer, 2.3);
            tw.chillFactor = Math.max(tw.chillFactor, sk.disruptSlow || 0.35);
          }
        }
        spawnFloatingText(enemy.x, enemy.y - 0.55, '圣剑破甲冲锋!', '#ffe05c', true, 14);
        safeAudio('playBossSkill', sk.id);
        break;

      case 'aurora_frost': // 水瓶·卡妙：曙光女神寒潮降炮塔攻速
        enemy.skillActiveTimer = 2.0;
        var cr = sk.chillRadius || 2.0;
        spawnRingEffect(enemy.x, enemy.y, cr, 'frost', '#70eeff', 'rgba(112, 238, 255, 0.28)', 0.55);
        spawnBurstParticles(enemy.x, enemy.y, '#a6f4ff', 10);
        triggerShake(sk.shake || 2.8);
        for (var ci = 0; ci < game.towers.length; ci++) {
          var ctw = game.towers[ci];
          if (distSq(enemy.x, enemy.y, ctw.col + 0.5, ctw.row + 0.5) <= cr * cr) {
            ctw.chilledTimer = Math.max(ctw.chilledTimer, sk.chillDuration || 2.4);
            ctw.chillFactor = Math.max(ctw.chillFactor, sk.chillFactor || 0.3);
          }
        }
        spawnFloatingText(enemy.x, enemy.y - 0.55, '曙光女神寒潮!', '#7ef0ff', true, 14);
        safeAudio('playBossSkill', sk.id);
        break;

      case 'rose_mist': // 双鱼·阿布罗狄：玫瑰毒雾护体减伤回血
        enemy.skillActiveTimer = sk.duration || 3.4;
        spawnRingEffect(enemy.x, enemy.y, 1.2, 'ring', '#ff4f76', 'rgba(255, 79, 118, 0.28)', 0.55);
        spawnBurstParticles(enemy.x, enemy.y, '#ff7597', 10);
        spawnFloatingText(enemy.x, enemy.y - 0.55, '玫瑰毒雾护体!', '#ff7597', true, 14);
        safeAudio('playBossSkill', sk.id);
        break;
    }
  }

  function updateEnemies(dt) {
    var nearestDistToEnd = Infinity;

    for (var i = game.enemies.length - 1; i >= 0; i--) {
      var en = game.enemies[i];
      if (en.hp <= 0) {
        game.enemies.splice(i, 1);
        continue;
      }

      if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);
      var hpRatioNow = en.maxHp > 0 ? clamp(en.hp / en.maxHp, 0, 1) : 0;
      if (en.hpBarTrail == null || en.hpBarTrail < hpRatioNow) {
        en.hpBarTrail = hpRatioNow;
      } else if (en.hpBarTrail > hpRatioNow) {
        if (en.hitFlash <= 0.04) {
          en.hpBarTrail = Math.max(hpRatioNow, en.hpBarTrail - dt * 0.58);
        }
      }
      if (en.kbResistTimer > 0) en.kbResistTimer = Math.max(0, en.kbResistTimer - dt);
      if (en.slowTimer > 0) {
        en.slowTimer -= dt;
        if (en.slowTimer <= 0) en.slowFactor = 0;
      }
      if (en.stunTimer > 0) en.stunTimer = Math.max(0, en.stunTimer - dt);
      if (en.shieldTimer > 0) {
        en.shieldTimer -= dt;
        if (en.shieldTimer <= 0) en.shield = 0;
      }

      // 剧毒持续掉血（无视护甲）
      if (en.poisonTimer > 0) {
        en.poisonTimer -= dt;
        en.poisonTickTimer += dt;
        if (en.poisonTickTimer >= 0.5) {
          en.poisonTickTimer -= 0.5;
          damageEnemy(en, en.poisonDps * 0.5, { trueDamage: true, noEvade: true, color: '#d78cff' });
          if (en.hp <= 0) {
            game.enemies.splice(i, 1);
            continue;
          }
        }
      }

      // 治愈蛾周期群体治疗（新增 0.6s 蓄力金光预警与被治疗友军 +22 绿字反馈）
      var eDef = !en.isBoss ? Config.ENEMIES[en.type] : null;
      if (eDef && eDef.healAura) {
        var hTeleDur = eDef.healAura.telegraphDuration || 0.6;
        en.healAuraTimer -= dt;
        if (en.healAuraTimer <= hTeleDur && en.healAuraTimer > 0) {
          en.healTelegraph = 1 - en.healAuraTimer / hTeleDur;
        } else {
          en.healTelegraph = 0;
        }
        if (en.healAuraTimer <= 0) {
          en.healAuraTimer = eDef.healAura.interval;
          en.healTelegraph = 0;
          var hrSq = eDef.healAura.radius * eDef.healAura.radius;
          spawnRingEffect(en.x, en.y, eDef.healAura.radius, 'ring', '#98ff8a', 'rgba(152, 255, 138, 0.2)', 0.42);
          for (var h = 0; h < game.enemies.length; h++) {
            var al = game.enemies[h];
            if (al.hp > 0 && al.hp < al.maxHp && distSq(en.x, en.y, al.x, al.y) <= hrSq) {
              var healGain = Math.min(eDef.healAura.amount, al.maxHp - al.hp);
              al.hp += healGain;
              if (healGain >= 1) {
                spawnBurstParticles(al.x, al.y, '#98ff8a', 3);
                spawnFloatingText(al.x, al.y - 0.36, '+' + Math.round(healGain), '#8cff7a', false, 11);
              }
            }
          }
        }
      }

      // Boss 主动技能冷却、蓄力前摇预警与持续效果
      if (en.isBoss && en.skillDef) {
        var sk = en.skillDef;
        if (en.skillActiveTimer > 0) {
          en.skillActiveTimer = Math.max(0, en.skillActiveTimer - dt);
          if ((sk.id === 'lotus_zen' || sk.id === 'rose_mist') && sk.healPerSec) {
            var beforeHp = en.hp;
            en.hp = Math.min(en.maxHp, en.hp + sk.healPerSec * dt);
            var hGain = en.hp - beforeHp;
            if (hGain > 0) {
              en.healPopAccum = (en.healPopAccum || 0) + hGain;
              en.healPopTimer = (en.healPopTimer || 0) + dt;
              if (en.healPopTimer >= 0.75) {
                spawnFloatingText(en.x, en.y - 0.52, '+' + Math.round(en.healPopAccum), '#8cff7a', false, 12);
                spawnBurstParticles(en.x, en.y, '#98ff8a', 3);
                en.healPopAccum = 0;
                en.healPopTimer = 0;
              }
            }
          }
        } else if (en.healPopAccum > 0) {
          en.healPopAccum = 0;
          en.healPopTimer = 0;
        }
        if (sk.cooldown) {
          var teleDur = sk.telegraphDuration || 0;
          en.skillCooldown -= dt;
          if (teleDur > 0 && en.skillCooldown <= teleDur && en.skillCooldown > 0) {
            if (!en.skillTelegraphFired && sk.telegraphLabel) {
              en.skillTelegraphFired = true;
              spawnFloatingText(en.x, en.y - 0.62, '蓄力: ' + sk.telegraphLabel, sk.telegraphColor || '#ffe159', true, 12);
            }
            en.skillTelegraph = 1 - en.skillCooldown / teleDur;
          } else {
            en.skillTelegraph = 0;
          }
          if (en.skillCooldown <= 0) {
            en.skillCooldown = sk.cooldown;
            en.skillTelegraph = 0;
            en.skillTelegraphFired = false;
            triggerBossActiveSkill(en);
          }
        }
      }

      // 沿路径移动（优先结算 0.16s 缓出潮汐击退滑退曲线）
      if (en.kbTimer > 0) {
        en.kbTimer = Math.max(0, en.kbTimer - dt);
        var kbProg = 1 - en.kbTimer / (en.kbDuration || 0.16);
        var kbEase = 1 - Math.pow(1 - kbProg, 3);
        en.dist = en.kbStartDist + (en.kbTargetDist - en.kbStartDist) * kbEase;
        var kbPos = samplePathAtDist(en.dist);
        en.x = kbPos.x;
        en.y = kbPos.y;
        en.angle = kbPos.angle;
        if (Math.random() < 0.35) {
          spawnBurstParticles(en.x, en.y, '#9cf5ee', 1);
        }
      } else if (en.stunTimer <= 0) {
        var spdMult = 1 - (en.slowFactor || 0);
        if (en.skillDef && en.skillActiveTimer > 0 && en.skillDef.speedMult) {
          spdMult *= en.skillDef.speedMult;
          if (en.skillDef.id === 'underworld_haste' && Math.random() < 0.25) {
            spawnBurstParticles(en.x, en.y + 0.08, '#5ccfff', 1);
          }
        }
        if (en.enraged && en.skillDef && en.skillDef.speedMult) {
          spdMult *= en.skillDef.speedMult;
          if (en.skillDef.id === 'scarlet_frenzy' && Math.random() < 0.3) {
            spawnBurstParticles(en.x, en.y, '#ff4769', 1);
          }
        }
        var moveDist = en.baseSpeed * spdMult * dt;

        // 狮子·艾欧里亚闪电突进增量
        if (en.dashRemain > 0) {
          var dashStep = Math.min(en.dashRemain, 3.4 * dt);
          en.dashRemain -= dashStep;
          moveDist += dashStep;
          if (Math.random() < 0.45) {
            spawnBurstParticles(en.x, en.y, '#ffe55c', 2);
          }
        }

        en.dist += moveDist;
        var nextPos = samplePathAtDist(en.dist);
        en.x = nextPos.x;
        en.y = nextPos.y;
        en.angle = nextPos.angle;

        if (nextPos.finished) {
          handleEnemyReachEnd(en);
          game.enemies.splice(i, 1);
          if (game.phase !== 'playing') return;
          continue;
        }
      }

      var remain = game.totalPathLen - en.dist;
      if (remain < nearestDistToEnd) nearestDistToEnd = remain;
    }

    // 同步终点奶蛙情绪（逼近冒冷汗 / 受击委屈 / 正常眨眼）
    if (game.phase === 'playing') {
      if (game.naiwaState.hurtTimer > 0) {
        game.naiwaState.hurtTimer = Math.max(0, game.naiwaState.hurtTimer - dt);
        game.naiwaState.mood = 'hurt';
      } else if (nearestDistToEnd < 2.65) {
        game.naiwaState.mood = 'nervous';
      } else {
        game.naiwaState.mood = 'idle';
      }
      game.naiwaState.hp = game.lives;
    }
  }

  function handleEnemyReachEnd(enemy) {
    var dmg = enemy.isBoss ? 2 : 1;
    game.lives = Math.max(0, game.lives - dmg);
    game.naiwaState.hp = game.lives;
    game.naiwaState.hurtTimer = 1.25;
    game.naiwaState.mood = 'hurt';

    if (game.focusTarget && game.focusTarget.kind === 'enemy' && game.focusTarget.ref === enemy) {
      game.focusTarget = null;
    }

    var endCell = game.stage.endCell;
    spawnRingEffect(endCell.col + 0.5, endCell.row + 0.5, 1.0, 'ring', '#ff4d42', 'rgba(255, 77, 66, 0.34)', 0.45);
    spawnFloatingText(endCell.col + 0.5, endCell.row + 0.1, '-' + dmg + ' ❤', '#ff4d42', true, 18);
    triggerHitstop(FEEL_CFG.naiwaHurtHitstop || 0.045);
    triggerShake(FEEL_CFG.naiwaHurtShake || 6.5);
    safeAudio('playNaiwaHurt');
    updateHud();

    if (game.lives <= 0) {
      triggerDefeat();
    }
  }

  function updateWaves(dt) {
    if (game.waveSpawning) {
      game.waveClock += dt;
      while (game.spawnQueue.length > 0 && game.spawnQueue[0].time <= game.waveClock) {
        var item = game.spawnQueue.shift();
        spawnEnemyEntity(item.type, item.isBoss, item.hpScale, 0);
      }
      if (game.spawnQueue.length === 0) {
        game.waveSpawning = false;
        // 还有后续波次时开启自动间隔倒计时（可随时提前召唤）
        if (game.waveIndex + 1 < game.stage.waves.length) {
          game.wavePrepTimer = 7.5;
          updateHud();
        }
      }
    } else {
      // 检查本波全部消灭奖励
      if (game.waveIndex >= 0 && game.enemies.length === 0 && game.wavesCleared <= game.waveIndex) {
        game.wavesCleared = game.waveIndex + 1;
        if (game.wavesCleared >= game.stage.waves.length) {
          triggerVictory();
          return;
        }
        var clearBonus = Config.ECONOMY.waveClearBonusBase + game.waveIndex * Config.ECONOMY.waveClearBonusStep;
        game.gold += clearBonus;
        spawnFloatingText(game.stage.endCell.col + 0.5, game.stage.endCell.row - 0.15, '波次全清 +' + clearBonus + '🪙', '#9dff70', true, 14);
        safeAudio('playCoin');
        // 清空本波后缩短下一波等待时间，节奏紧凑
        if (game.wavePrepTimer > 3.2) game.wavePrepTimer = 3.2;
        updateHud();
      }

      if (game.waveIndex + 1 < game.stage.waves.length && game.wavePrepTimer > 0) {
        var prevSec = Math.ceil(game.wavePrepTimer);
        game.wavePrepTimer -= dt;
        if (game.wavePrepTimer <= 0) {
          beginNextWave(false);
        } else if (Math.ceil(game.wavePrepTimer) !== prevSec) {
          updateHud();
        }
      }
    }
  }

  function updateVisualParticles(dt) {
    for (var o = 0; o < game.obstacles.length; o++) {
      if (game.obstacles[o].hitFlash > 0) {
        game.obstacles[o].hitFlash = Math.max(0, game.obstacles[o].hitFlash - dt);
      }
    }

    for (var i = game.effects.length - 1; i >= 0; i--) {
      var ef = game.effects[i];
      ef.life -= dt;
      if (ef.life <= 0) {
        swapPopAt(game.effects, i, effectPool);
        continue;
      }
      if (ef.vx) ef.x += ef.vx * dt;
      if (ef.vy) ef.y += ef.vy * dt;
      if (ef.drag > 0) {
        var damp = Math.max(0, 1 - ef.drag * dt);
        ef.vx *= damp;
        ef.vy *= damp;
      }
    }

    for (var c = game.coinFlies.length - 1; c >= 0; c--) {
      var cf = game.coinFlies[c];
      cf.t += cf.speed * dt;
      if (cf.t >= 1) {
        swapPopAt(game.coinFlies, c, coinFlyPool);
      }
    }

    for (var f = game.floatingTexts.length - 1; f >= 0; f--) {
      var ft = game.floatingTexts[f];
      ft.life -= dt;
      ft.y += (ft.vy || -0.9) * dt;
      if (ft.life <= 0) {
        swapPopAt(game.floatingTexts, f, floatingTextPool);
      }
    }

    for (var k = game.confetti.length - 1; k >= 0; k--) {
      var cf2 = game.confetti[k];
      cf2.life -= dt;
      cf2.vy += (cf2.g || 120) * dt;
      cf2.x += cf2.vx * dt;
      cf2.y += cf2.vy * dt;
      cf2.rot += cf2.vrot * dt;
      if (cf2.life <= 0 || cf2.y > stageCssH + 40) {
        swapPopAt(game.confetti, k, confettiPool);
      }
    }
  }

  // ==================== 胜负结算、金/银/铜奶蛙评级与排行榜上报 ====================
  function computeFinalScore(isVictory) {
    var stageMult = 1 + game.stageIndex * 0.25;
    var base =
      game.wavesCleared * 320 +
      game.kills * 22 +
      game.bossKills * 450 +
      game.obstaclesBroken * 90 +
      Math.floor(game.gold * 0.6);
    if (isVictory) {
      base += game.lives * 360;
      if (game.lives >= game.maxLives) base += 1200; // 满血金奶蛙完美加分
    }
    return Math.round(base * stageMult);
  }

  function submitScoreSafely(score, stars) {
    if (game.scoreSubmitted) return;
    game.scoreSubmitted = true;
    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      try {
        global.PlayroomStore.submitScore(Config.GAME_ID, score, {
          stage: game.stage.fullTitle,
          wavesCleared: game.wavesCleared,
          stars: stars,
          kills: game.kills
        });
      } catch (_e) {}
    }
  }

  function showResultModal(isVictory) {
    var medal = isVictory ? Config.getMedalForLives(game.lives, game.maxLives) : null;
    var stars = medal ? medalRank(medal.id) : 0;
    var score = computeFinalScore(isVictory);

    // 写入本地关卡最佳成绩、最高奶蛙星级与顺序通关解锁进度
    var rec = saveData.stages[game.stageIndex] || {};
    if (score > (rec.bestScore || 0)) rec.bestScore = score;
    if (medal && medalRank(medal.id) > medalRank(rec.medal)) rec.medal = medal.id;
    if (stars > (rec.stars || 0)) rec.stars = stars;
    if (isVictory) rec.cleared = true;
    saveData.stages[game.stageIndex] = rec;

    if (isVictory) {
      unlockNextStageAfterClear(game.stageIndex);
    } else {
      writeSave(saveData);
    }

    // 上报全局排行榜
    submitScoreSafely(score, stars);

    if (dom.resultMedalWrap) {
      dom.resultMedalWrap.classList.remove('medal-gold', 'medal-silver', 'medal-bronze', 'medal-defeat');
      dom.resultMedalWrap.classList.add(medal ? ('medal-' + medal.id) : 'medal-defeat');
    }
    if (dom.resultMedalIcon) {
      dom.resultMedalIcon.textContent = medal ? medal.icon : '🐸💧';
    }
    if (dom.resultMedalLabel) {
      dom.resultMedalLabel.textContent = medal ? medal.label : '防守失利 · 再接再厉';
    }
    if (dom.resultTitle) {
      dom.resultTitle.textContent = isVictory ? '防守大胜利！捧腹大笑！' : '奶蛙被啃到啦！';
    }
    if (dom.resultSubtitle) {
      dom.resultSubtitle.textContent = isVictory
        ? (medal.id === 'gold'
          ? '满血零失误击退全部黄金圣斗士，奶蛙笑得捂不住肚皮啦！'
          : '成功守住 ' + game.stage.fullTitle + '，奶蛙开心大笑庆祝！')
        : '试试前期优先集火道具爆金币，搭配水瓶减速与射手暴击！';
    }

    if (dom.resStatWaves) dom.resStatWaves.textContent = game.wavesCleared + '/' + game.stage.waves.length;
    if (dom.resStatLives) dom.resStatLives.textContent = game.lives + '/' + game.maxLives;
    if (dom.resStatObs) dom.resStatObs.textContent = game.obstaclesBroken + '/' + game.totalObstacles;
    if (scoreRollRaf) {
      global.cancelAnimationFrame(scoreRollRaf);
      scoreRollRaf = 0;
    }
    if (dom.resStatScore) {
      var targetScore = Math.max(0, Math.round(score));
      var rollStart = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      var rollDur = 680;
      dom.resStatScore.textContent = '0';
      var stepRoll = function (nowTs) {
        var elapsed = (nowTs || ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now())) - rollStart;
        var p = clamp(elapsed / rollDur, 0, 1);
        var ease = 1 - Math.pow(1 - p, 3);
        if (dom.resStatScore) dom.resStatScore.textContent = String(Math.round(targetScore * ease));
        if (p < 1 && dom.resultModal && !dom.resultModal.classList.contains('hidden')) {
          scoreRollRaf = global.requestAnimationFrame(stepRoll);
        } else {
          if (dom.resStatScore) dom.resStatScore.textContent = String(targetScore);
          scoreRollRaf = 0;
        }
      };
      scoreRollRaf = global.requestAnimationFrame(stepRoll);
    }

    var nextStageIdx = game.stageIndex + 1;
    var hasNextStage = isVictory && nextStageIdx < Config.STAGES.length && isStageUnlocked(nextStageIdx);
    if (dom.btnResultNext) {
      dom.btnResultNext.classList.toggle('hidden', !hasNextStage);
    }

    if (dom.resultModal) dom.resultModal.classList.remove('hidden');
  }

  function triggerVictory() {
    if (game.phase === 'victory_celebration' || game.phase === 'victory') return;
    closeRadialMenu();
    hideBossBanner();
    game.focusTarget = null;
    game.beams = [];
    game.phase = 'victory_celebration';
    game.victoryDelayTimer = 2.35;
    game.confettiEmitTimer = 0.25;

    // 防守成功即刻写入下一关解锁进度，防止庆祝动画期间刷新丢失进度
    unlockNextStageAfterClear(game.stageIndex);

    game.naiwaState.mood = 'victory';
    game.naiwaState.hurtTimer = 0;
    game.naiwaState.laughTimer = 0;
    game.naiwaState.laughLevel = 0.85;

    spawnConfettiBurst(85);
    safeAudio('playVictoryLaugh', 8.0);
    updateHud();
  }

  function triggerDefeat() {
    if (game.phase === 'defeat') return;
    closeRadialMenu();
    hideBossBanner();
    game.focusTarget = null;
    game.beams = [];
    game.phase = 'defeat';
    safeAudio('playDefeat');
    updateHud();
    global.setTimeout(function () {
      if (game.screen === 'playing' && game.phase === 'defeat') {
        showResultModal(false);
      }
    }, 650);
  }

  // ==================== 暂停与倍速 ====================
  function setPaused(paused) {
    if (game.screen !== 'playing') return;
    if (game.phase !== 'playing' && game.phase !== 'paused') return;
    game.phase = paused ? 'paused' : 'playing';
    if (paused) closeRadialMenu();
    if (dom.pauseModal) dom.pauseModal.classList.toggle('hidden', !paused);
    syncMuteUI();
    updateHud();
  }

  function toggleSpeed() {
    safeAudio('unlock');
    safeAudio('playUiClick');
    game.speed = game.speed === 1 ? 2 : 1;
    updateHud();
  }

  // ==================== 主渲染与时间循环 ====================
  function tick(ts) {
    rafId = global.requestAnimationFrame(tick);
    if (!lastFrameTs) lastFrameTs = ts;
    var rawDt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;

    if (game.screen === 'playing') {
      updateCombatFeel(rawDt);
      if (game.phase === 'playing') {
        if (game.hitstopTimer > 0) {
          // 顿帧期间仅冻结战斗逻辑，保留微量粒子呼吸与微震屏衰减
          updateVisualParticles(rawDt * 0.2);
        } else {
          var simDt = rawDt * game.speed;
          // 固定最大子步长 0.02s，彻底消除 2x 倍速尖峰穿透
          var subSteps = Math.max(game.speed > 1 ? 2 : 1, Math.ceil(simDt / MAX_SIM_STEP));
          var stepDt = simDt / subSteps;
          for (var s = 0; s < subSteps; s++) {
            if (game.phase !== 'playing') break;
            game.time += stepDt;
            updateWaves(stepDt);
            if (game.phase !== 'playing') break;
            updateEnemies(stepDt);
            if (game.phase !== 'playing') break;
            updateTowers(stepDt);
            updateProjectiles(stepDt);
            updateVisualParticles(stepDt);
          }
        }
      } else if (game.phase === 'victory_celebration' || game.phase === 'victory') {
        game.time += rawDt;
        game.naiwaState.laughTimer += rawDt;
        game.naiwaState.laughLevel = (Audio && typeof Audio.getLaughEnvelope === 'function')
          ? Math.max(0.35, Audio.getLaughEnvelope())
          : (0.45 + 0.45 * Math.abs(Math.sin(game.time * 12)));

        updateVisualParticles(rawDt);

        if (game.phase === 'victory_celebration') {
          game.confettiEmitTimer -= rawDt;
          if (game.confettiEmitTimer <= 0) {
            game.confettiEmitTimer = 0.52;
            spawnConfettiBurst(26);
          }
          game.victoryDelayTimer -= rawDt;
          if (game.victoryDelayTimer <= 0) {
            game.phase = 'victory';
            showResultModal(true);
          }
        }
      } else if (game.phase === 'defeat') {
        game.time += rawDt;
        updateVisualParticles(rawDt);
      }

      if (ctx) {
        currentLayout = Renderer.renderFrame(ctx, stageCssW, stageCssH, {
          stage: game.stage,
          layoutOpts: getLayoutOpts(),
          time: game.time,
          selectedCell: game.selectedCell,
          selectedTower: game.selectedTower,
          focusTarget: game.focusTarget,
          obstacles: game.obstacles,
          towers: game.towers,
          enemies: game.enemies,
          beams: game.beams,
          projectiles: game.projectiles,
          effects: game.effects,
          coinFlies: game.coinFlies,
          floatingTexts: game.floatingTexts,
          confetti: game.confetti,
          naiwaState: game.naiwaState,
          shakeX: game.shakeX,
          shakeY: game.shakeY
        });
      }
    }
  }

  // ==================== 事件绑定 ====================
  function bindEvents() {
    if (canvas) {
      canvas.addEventListener('pointerdown', handleCanvasPointerDown);
    }

    // 选关卡片：必须通关前一关才解锁下一关，未解锁关卡拦截并轻提示
    if (dom.stageCardGrid) {
      dom.stageCardGrid.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('.btn-play-stage') : null;
        var card = e.target && e.target.closest ? e.target.closest('.stage-card') : null;
        var targetEl = btn || card;
        if (!targetEl) return;
        var idx = parseInt(targetEl.getAttribute('data-stage-index'), 10);
        if (isNaN(idx)) return;
        if (!isStageUnlocked(idx)) {
          safeAudio('playUiClick');
          if (card) {
            card.classList.remove('is-locked-shake');
            void card.offsetWidth;
            card.classList.add('is-locked-shake');
          }
          showToast(getLockedStageHint(idx), 2200);
          return;
        }
        startStage(idx);
      });
    }

    // 顶栏 HUD 按钮
    if (dom.btnStageMap) {
      dom.btnStageMap.addEventListener('click', function () {
        safeAudio('playUiClick');
        showStageSelect();
      });
    }
    if (dom.btnStartWave) {
      dom.btnStartWave.addEventListener('click', function () {
        if (game.phase !== 'playing') return;
        safeAudio('unlock');
        safeAudio('playUiClick');
        beginNextWave(true);
      });
    }
    if (dom.btnSpeed) dom.btnSpeed.addEventListener('click', toggleSpeed);
    if (dom.btnPause) {
      dom.btnPause.addEventListener('click', function () {
        safeAudio('unlock');
        safeAudio('playUiClick');
        setPaused(game.phase !== 'paused');
      });
    }
    if (dom.btnMute) dom.btnMute.addEventListener('click', toggleMute);
    if (dom.btnSelectMute) dom.btnSelectMute.addEventListener('click', toggleMute);
    if (dom.btnMuteFromPause) dom.btnMuteFromPause.addEventListener('click', toggleMute);

    // 升级 & 拆除轮盘按钮
    if (dom.btnUpgradeTower) {
      dom.btnUpgradeTower.addEventListener('click', function (e) {
        e.stopPropagation();
        upgradeSelectedTower();
      });
    }
    if (dom.btnSellTower) {
      dom.btnSellTower.addEventListener('click', function (e) {
        e.stopPropagation();
        sellSelectedTower();
      });
    }

    // 暂停弹窗
    if (dom.btnResume) {
      dom.btnResume.addEventListener('click', function () {
        safeAudio('playUiClick');
        setPaused(false);
      });
    }
    if (dom.btnRestartFromPause) {
      dom.btnRestartFromPause.addEventListener('click', function () {
        startStage(game.stageIndex);
      });
    }
    if (dom.btnBackToSelectFromPause) {
      dom.btnBackToSelectFromPause.addEventListener('click', function () {
        safeAudio('playUiClick');
        showStageSelect();
      });
    }

    // 结算弹窗
    if (dom.btnResultNext) {
      dom.btnResultNext.addEventListener('click', function () {
        startStage(Math.min(Config.STAGES.length - 1, game.stageIndex + 1));
      });
    }
    if (dom.btnResultRetry) {
      dom.btnResultRetry.addEventListener('click', function () {
        startStage(game.stageIndex);
      });
    }
    if (dom.btnResultSelect) {
      dom.btnResultSelect.addEventListener('click', function () {
        safeAudio('playUiClick');
        showStageSelect();
      });
    }
    if (dom.btnResultLeaderboard) dom.btnResultLeaderboard.addEventListener('click', openLeaderboard);
    if (dom.btnOpenLeaderboard) dom.btnOpenLeaderboard.addEventListener('click', openLeaderboard);

    // 星座图鉴弹窗
    if (dom.btnCodexToggle) {
      dom.btnCodexToggle.addEventListener('click', function () {
        safeAudio('unlock');
        safeAudio('playUiClick');
        renderCodex('towers');
        if (dom.codexModal) dom.codexModal.classList.remove('hidden');
      });
    }
    if (dom.btnCloseCodex) {
      dom.btnCloseCodex.addEventListener('click', function () {
        safeAudio('playUiClick');
        if (dom.codexModal) dom.codexModal.classList.add('hidden');
      });
    }
    if (dom.codexModal) {
      dom.codexModal.addEventListener('click', function (e) {
        if (e.target === dom.codexModal) {
          dom.codexModal.classList.add('hidden');
          return;
        }
        var tabBtn = e.target && e.target.closest ? e.target.closest('.codex-tab') : null;
        if (tabBtn) {
          safeAudio('playUiClick');
          renderCodex(tabBtn.getAttribute('data-codex-tab') || 'towers');
        }
      });
    }

    // 一键横屏与竖屏提示条
    if (dom.btnHudLandscape) dom.btnHudLandscape.addEventListener('click', toggleLandscapeMode);
    if (dom.btnSelectLandscape) dom.btnSelectLandscape.addEventListener('click', toggleLandscapeMode);
    if (dom.btnTipLandscape) dom.btnTipLandscape.addEventListener('click', toggleLandscapeMode);
    if (dom.btnTipDismiss) {
      dom.btnTipDismiss.addEventListener('click', function () {
        tipDismissed = true;
        updateOrientationUI();
      });
    }

    // 键盘快捷键（PC 端便捷操作）
    global.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      var k = (e.key || '').toLowerCase();
      if (k === 'escape') {
        if (dom.codexModal && !dom.codexModal.classList.contains('hidden')) {
          dom.codexModal.classList.add('hidden');
        } else if (dom.radialMenu && !dom.radialMenu.classList.contains('hidden')) {
          closeRadialMenu();
        } else if (game.screen === 'playing' && (game.phase === 'playing' || game.phase === 'paused')) {
          setPaused(game.phase !== 'paused');
        }
      } else if (k === 'p' || k === ' ') {
        if (game.screen === 'playing' && (game.phase === 'playing' || game.phase === 'paused')) {
          e.preventDefault();
          setPaused(game.phase !== 'paused');
        }
      } else if (k === 'm') {
        toggleMute();
      } else if (k === 'f' && game.screen === 'playing') {
        toggleSpeed();
      } else if (k === 'u' && game.screen === 'playing' && game.phase === 'playing' && game.selectedTower && dom.radialUpgradePanel && !dom.radialUpgradePanel.classList.contains('hidden')) {
        upgradeSelectedTower();
      } else if ((k === 'x' || k === 'delete' || k === 'backspace') && game.screen === 'playing' && game.phase === 'playing' && game.selectedTower && dom.radialUpgradePanel && !dom.radialUpgradePanel.classList.contains('hidden')) {
        e.preventDefault();
        sellSelectedTower();
      } else if (/^[1-6]$/.test(k) && game.screen === 'playing' && game.phase === 'playing' && dom.radialBuildPanel && !dom.radialBuildPanel.classList.contains('hidden') && game.selectedCell && !game.selectedTower) {
        var idxKey = parseInt(k, 10) - 1;
        var allowedKeys = game.stage.allowedTowers || [];
        if (allowedKeys[idxKey]) {
          buildTowerAtSelected(allowedKeys[idxKey]);
        }
      }
    });

    global.addEventListener('resize', scheduleResizePass);
    global.addEventListener('orientationchange', scheduleResizePass);
    if (global.screen && global.screen.orientation && typeof global.screen.orientation.addEventListener === 'function') {
      global.screen.orientation.addEventListener('change', scheduleResizePass);
    }
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden && game.screen === 'playing' && game.phase === 'playing') {
          setPaused(true);
        }
        lastFrameTs = 0;
      });
    }
  }

  // ==================== 启动入口 ====================
  function init() {
    cacheDom();
    canvas = dom.gameCanvas;
    ctx = canvas ? canvas.getContext('2d') : null;

    writeSave(saveData);
    if (saveData.muted && Audio && typeof Audio.setMuted === 'function') {
      Audio.setMuted(true);
    }
    syncMuteUI();
    bindEvents();
    scheduleResizePass();
    showStageSelect();

    lastFrameTs = 0;
    if (rafId) global.cancelAnimationFrame(rafId);
    rafId = global.requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.NaiwaDefenseGame = {
    startStage: startStage,
    showStageSelect: showStageSelect,
    toggleLandscapeMode: toggleLandscapeMode,
    isStageUnlocked: isStageUnlocked,
    getState: function () { return game; },
    getPoolStats: function () {
      return {
        projectiles: projectilePool.getStats(),
        effects: effectPool.getStats(),
        coinFlies: coinFlyPool.getStats(),
        floatingTexts: floatingTextPool.getStats(),
        confetti: confettiPool.getStats()
      };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
