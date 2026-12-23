/* ==========================================================================
   《奶蛙的试炼》敌人波次、12生肖 Boss、5驻守彩蛋 Boss 与终极大笑奶蛙 AI (js/enemies.js)
   - 严格遵循 window.NaiwaConfig 的 5 分钟（300 秒）快节奏时间轴
   - 12 生肖阶段 Boss 刷新后永不消失（neverDespawn），单轮远程炮弹严格 <= 4 颗
   - 5 位中立彩蛋 Boss（豆奶/奶蛋/奶茶/西格玛奶/奶屎）开局固定驻守大地图不同据点，
     平时在极小范围内慢悠悠转悠绝不主动打人，受击或提前踢馆才暴怒反击（弹幕 <= 4 颗）
   - 04:45 触发 15 秒全屏倒计时预警，05:00 停止刷普通小兵并降临终极 Boss「大笑奶蛙」
   严禁 ES Module，统一挂载于 window.NaiwaEnemies
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var nextUid = 1;

  var enemies = [];
  var enemyProjectiles = [];
  var allyProjectiles = [];
  var sonicWaves = [];
  var telegraphs = [];
  var acidPools = [];
  var vortexes = [];
  var fartClouds = [];
  var fartCloudPool = [];
  var smallPoops = [];
  var naishiBoss = null;
  var naishiDefeated = false;
  var poopMerge = null;
  var pendingRoosterNaidans = [];
  var regularNaidan = null;
  var roosterEggsSpawned = false;
  var regularNaidanUnlockTriggered = false;
  var allyDounai = null;
  var naidanRelicGranted = false;
  var brotherSouls = [];
  var slowPits = [];
  var kingWaves = [];
  var dragonBeams = [];
  var sheepMirrors = [];
  var littleNaiwas = [];
  var candies = [];

  var spawnedZodiacMap = {};
  var defeatedZodiacMap = {};
  var spawnedEasterMap = {};
  var dynamicZodiacTimes = {};
  var dynamicNaigeTime = 150;
  var effectiveFinalTime = 420;
  var prepPhaseActive = false;
  var prepPhaseTimer = 0;
  var candySpawnTimer = 8;
  var sigmaSharedReflectCooldown = 0;
  var phase3AudioWatchdog = 0;
  var mainBossCooldownTimer = 0;
  var mainBossStallWarnShown = false;
  var roosterDefeated = false;
  var midBossNaige = null;
  var midBossNaigeSpawned = false;
  var midBossNaigeDefeated = false;
  var healZones = [];
  var finalBoss = null;
  var finalBossSpawned = false;
  var finalBossDefeated = false;
  var earlyProvoked = false;
  var sleepingFinalEntity = null;
  var territoryWarningShown = false;
  var lastCountdownSec = -1;
  var lastWaveLabel = '';
  var lastViewRect = null;

  // 真·最终彩蛋形态（诈死 -> 招架复活 -> 完全体+牛来+袋鼠总决战 -> 隐藏禁忌 Boss 奶虫）
  var trueFightState = 'none'; // 'none' | 'fake_death' | 'revive_stance' | 'true_battle' | 'naichong_prelude' | 'naichong_emerging' | 'naichong_battle' | 'naichong_defeated' | 'true_victory'
  var trueFightTimer = 0;
  var fakeGlitchTriggered = false;
  var stanceStep = 0;
  var brotherNiulai = null;
  var brotherDaishu = null;
  var trueEndingAchieved = false;

  // 隐藏禁忌终极 Boss「奶虫」运行时状态与专属危险物池
  var triBrothersCleared = false;
  var hazardVisualTime = 0;
  var naichong = null;
  var naichongSpawned = false;
  var naichongDefeated = false;
  var naichongPreludeTimer = 0;
  var naichongCrackTriggered = false;
  var naichongSummonDeck = [];
  var naichongSegmentProxies = [];
  var electricBeams = [];
  var milkWebs = [];
  var moltMines = [];
  var moltCrossBlasts = [];
  var chaosVortices = [];
  var burrowTrails = [];
  var shrinkingCages = [];
  var naichongStompQueues = [];
  var naichongMineDrops = [];
  var naichongPoisonOrbs = [];
  var naichongPoisonClouds = [];
  var bossHazardPuddles = [];
  var zodiacSouls = [];
  var abyssSouls = [];
  var abyssRifts = [];
  var holyDescents = [];
  var dragonGraceTimer = 0;
  var dragonGraceNotified = false;
  var naichongNaigeGuaranteed = false;
  var ZODIAC_TO_SKILL = {
    cow: 'cow_charge', dog: 'dog_charge', pig: 'pig_roll', horse: 'horse_dash',
    tiger: 'tiger_leap', snake: 'snake_venom', rabbit: 'rabbit_volley', monkey: 'monkey_staff',
    rooster: 'rooster_fan', sheep: 'sheep_wave', rat: 'rat_summon', dragon: 'dragon_breath'
  };
  var ZODIAC_SOUL_META = {
    rat: { color: '#94A3B8', icon: '🐭', name: '奶鼠' },
    cow: { color: '#D97706', icon: '🐮', name: '奶牛' },
    tiger: { color: '#F59E0B', icon: '🐯', name: '奶虎' },
    rabbit: { color: '#FDE047', icon: '🐰', name: '奶兔' },
    dragon: { color: '#F97316', icon: '🐉', name: '奶龙' },
    snake: { color: '#A3E635', icon: '🐍', name: '奶蛇' },
    horse: { color: '#FB923C', icon: '🐴', name: '奶马' },
    sheep: { color: '#E2E8F0', icon: '🐑', name: '奶羊' },
    monkey: { color: '#FB7185', icon: '🐵', name: '奶猴' },
    rooster: { color: '#F43F5E', icon: '🐔', name: '奶鸡' },
    dog: { color: '#FBBF24', icon: '🐶', name: '奶狗' },
    pig: { color: '#84CC16', icon: '🐷', name: '奶猪' }
  };
  var naiwaActiveCombatTime = 0;
  var naiwaFartDropTimer = 0;
  var naiwaFartDmgTimer = 0;
  var naiwaFartEnrageNotified = false;
  var naichongActiveCombatTime = 0;
  var naichongSlimeDropTimer = 0;
  var naichongSlimeDmgTimer = 0;
  var naichongSlimeEnrageNotified = false;
  var NAICHONG_SKILL_IDS = [
    'antenna_grid', 'leg_stomp_wave', 'tail_sweep', 'milk_web',
    'burrow_rush', 'molt_mine', 'chaos_vortex',
    'carapace_reflect_dash', 'shrinking_fang_cage', 'abyss_rift',
    'abyss_judgement', 'abyss_eclipse'
  ];
  var scheduledEvents = [];
  function scheduleBossEvent(delaySec, fn) {
    if (scheduledEvents.length >= 64) scheduledEvents.shift();
    scheduledEvents.push({ timer: Math.max(0.01, delaySec || 0.01), fn: fn });
  }

  // 二阶段「十二生肖点名」严格按传统十二生肖顺序循环：鼠→牛→虎→兔→龙→蛇→马→羊→猴→鸡→狗→猪
  var ZODIAC_ROLL_CALL_ORDER = [
    'rat', 'cow', 'tiger', 'rabbit', 'dragon', 'snake',
    'horse', 'sheep', 'monkey', 'rooster', 'dog', 'pig'
  ];

  // 最终 Boss 并发全生肖+专属技能库
  var FINAL_MOVE_SKILLS = [
    'cow_charge', 'tiger_leap', 'dog_charge', 'pig_roll', 'horse_dash', 'belly_bounce'
  ];
  var FINAL_INDEPENDENT_SKILLS = [
    'snake_venom', 'rabbit_volley', 'monkey_staff', 'rooster_fan',
    'sheep_wave', 'rat_summon', 'dragon_breath', 'laugh_wave', 'acid_rain'
  ];

  var minionSpawnTimer = 0.6;
  var currentWaveIndex = 0;

  var stats = {
    kills: 0,
    zodiacDefeated: 0,
    easterDefeated: 0
  };

  var callbacks = {
    onAlert: null,               // (badge, title, sub, styleType)
    onScreenShake: null,         // (intensity)
    onFinalBossCountdown: null,  // (remainingSec, totalWarningSec)
    onFinalBossSpawn: null,      // (boss)
    onFinalBossPhase2: null,     // (boss)
    onFinalBossDefeated: null,   // (boss, opts)
    onFakeDeathStart: null,      // (boss)
    onFakeDeathGlitch: null,     // (boss)
    onTrueReviveStance: null,    // (boss)
    onTrueBattleStart: null,     // (boss, niulai, daishu)
    onBrotherDefeated: null,     // (boss)
    onEarlyProvocation: null,    // (boss, summonedZodiacCount, enragedEasterCount)
    onWaveChange: null           // (waveCfg)
  };
  var runStats = null;

  function getCfg() {
    return global.NaiwaConfig || {};
  }

  function getEnemyKillerName(en) {
    if (!en) return '';
    if (en.bossCategory === 'naichong' || en.typeId === 'naichong' || en.kind === 'naichong') {
      return en.phase === 2 ? '深渊奶虫' : '奶虫';
    }
    if (en.bossCategory === 'final' || en.typeId === 'naiwa') {
      return (en.phase >= 3 || en.trueForm) ? '完全体大笑奶蛙' : '大笑奶蛙';
    }
    if (en.typeId === 'naidan') {
      var nTier = en.naidanFusionTier || (en.isFusedNaidan ? 2 : 1);
      if (nTier >= 4) return '四蛋奶蛋';
      if (nTier >= 2) return '融合奶蛋';
      return '奶蛋';
    }
    if (en.typeId === 'naishi' && en.naishiPurpleAwakened) {
      return '紫化奶屎';
    }
    if (en.brotherId === 'niulai') return '牛来';
    if (en.brotherId === 'daishu') return '袋鼠';
    if (en.bossCategory === 'mid_naige' || en.typeId === 'naige') return '奶鸽';
    var raw = en.shortName || en.name || (en.cfg && en.cfg.name) || '';
    return String(raw).replace(/^(?:阶段|中立|中期大|终极|禁忌终极|深渊终极|兄弟)?\s*(?:Boss|彩蛋)\s*[·：:]\s*/i, '').trim();
  }

  function makeDamageOpts(sourceName, skillName, extra) {
    var o = extra ? Object.assign({}, extra) : {};
    if (sourceName) o.sourceName = sourceName;
    if (skillName) o.skill = skillName;
    return o;
  }

  function tagHazardSource(obj, ownerOrName, skillName) {
    if (!obj) return obj;
    var oName = typeof ownerOrName === 'string' ? ownerOrName : getEnemyKillerName(ownerOrName);
    if (oName) obj.ownerName = oName;
    if (skillName) obj.skillName = skillName;
    return obj;
  }

  function capNonFinalProjectiles(requestedCount, category) {
    if (category !== 'minion') requestedCount = nightmareVolleyCount(requestedCount);
    var limits = getCfg().PROJECTILE_LIMITS || {};
    var globalMax = limits.nonFinalMaxPerShot != null ? limits.nonFinalMaxPerShot : 4;
    var catMax = category === 'minion'
      ? (limits.minionMaxPerShot != null ? limits.minionMaxPerShot : 2)
      : (category === 'easter'
        ? (limits.easterMaxPerShot != null ? limits.easterMaxPerShot : 4)
        : (limits.zodiacMaxPerShot != null ? limits.zodiacMaxPerShot : 4));
    var hardCap = Math.min(globalMax, catMax);
    return Math.max(1, Math.min(hardCap, Math.floor(requestedCount || 1)));
  }

  function nightmareRange(range) {
    return range * getCfg().NIGHTMARE.skillRange;
  }

  function nightmareVolleyCount(count) {
    return count + getCfg().NIGHTMARE.volleyExtra;
  }

  function nightmareFanAngle(aim, index, count, baseArc) {
    return aim + (index / (count - 1) - 0.5) * Math.min(TWO_PI, baseArc * getCfg().NIGHTMARE.fanSpread);
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function isMobileViewport() {
    if (typeof global.innerWidth === 'number' && global.innerWidth <= 860) return true;
    if (typeof global.navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(global.navigator.userAgent || '')) {
      return true;
    }
    return false;
  }

  function getCurrentWave(elapsedSec) {
    var cfg = getCfg();
    if (typeof cfg.getNonLinearSpawnParams === 'function') {
      var chosen = cfg.getNonLinearSpawnParams(elapsedSec || 0, isMobileViewport());
      if (chosen && chosen.label !== lastWaveLabel) {
        lastWaveLabel = chosen.label;
        if (callbacks.onWaveChange) callbacks.onWaveChange(chosen);
      }
      return chosen;
    }
    var waves = cfg.WAVES || [];
    if (!waves.length) {
      return {
        minute: 0, startSec: 0, label: '草地试炼',
        spawnInterval: 1.5, batchMin: 1, batchMax: 2, maxMobs: 24,
        hpMult: 1, dmgMult: 1, spdMult: 1, pool: ['milk_bean', 'slime'],
        orbWeights: { green: 0.9, blue: 0.1, purple: 0 }
      };
    }
    var chosenWave = waves[0];
    var idx = 0;
    for (var i = 0; i < waves.length; i++) {
      if (elapsedSec >= waves[i].startSec) {
        chosenWave = waves[i];
        idx = i;
      }
    }
    if (idx !== currentWaveIndex) {
      currentWaveIndex = idx;
      if (callbacks.onWaveChange) callbacks.onWaveChange(chosenWave);
    }
    return chosenWave;
  }

  /* ========================================================================
     1. 初始化重置
     ======================================================================== */
  function reset(cbs) {
    runStats = cbs && cbs.runStats;
    enemies = [];
    enemyProjectiles = [];
    allyProjectiles = [];
    sonicWaves = [];
    telegraphs = [];
    acidPools = [];
    vortexes = [];
    fartClouds = [];
    smallPoops = [];
    naishiBoss = null;
    naishiDefeated = false;
    poopMerge = null;
    pendingRoosterNaidans = [];
    regularNaidan = null;
    roosterEggsSpawned = false;
    regularNaidanUnlockTriggered = false;
    allyDounai = null;
    naidanRelicGranted = false;
    brotherSouls = [];
    slowPits = [];
    kingWaves = [];
    dragonBeams = [];
    sheepMirrors.length = 0;
    littleNaiwas.length = 0;
    candies = [];

    spawnedZodiacMap = {};
    defeatedZodiacMap = {};
    spawnedEasterMap = {};
    dynamicZodiacTimes = {};
    var cfgReset = getCfg();
    var zListReset = cfgReset.ZODIAC_BOSSES || [];
    for (var zri = 0; zri < zListReset.length; zri++) {
      dynamicZodiacTimes[zListReset[zri].id] = zListReset[zri].spawnTime || 0;
    }
    dynamicNaigeTime = (cfgReset.MID_BOSS_NAIGE && cfgReset.MID_BOSS_NAIGE.spawnTime) || 150;
    effectiveFinalTime = (cfgReset.FINAL_BOSS && cfgReset.FINAL_BOSS.spawnTime) || cfgReset.TRIAL_DURATION || 420;
    prepPhaseActive = false;
    prepPhaseTimer = 0;
    candySpawnTimer = 6.5;
    sigmaSharedReflectCooldown = 0;
    phase3AudioWatchdog = 0;
    mainBossCooldownTimer = 0;
    mainBossStallWarnShown = false;
    roosterDefeated = false;
    midBossNaige = null;
    midBossNaigeSpawned = false;
    midBossNaigeDefeated = false;
    healZones = [];
    finalBoss = null;
    finalBossSpawned = false;
    finalBossDefeated = false;
    earlyProvoked = false;
    sleepingFinalEntity = null;
    territoryWarningShown = false;
    lastCountdownSec = -1;
    lastWaveLabel = '';
    lastViewRect = null;

    trueFightState = 'none';
    trueFightTimer = 0;
    fakeGlitchTriggered = false;
    stanceStep = 0;
    brotherNiulai = null;
    brotherDaishu = null;
    trueEndingAchieved = false;

    triBrothersCleared = false;
    hazardVisualTime = 0;
    naichong = null;
    naichongSpawned = false;
    naichongDefeated = false;
    naichongPreludeTimer = 0;
    naichongCrackTriggered = false;
    naichongSummonDeck = [];
    naichongSegmentProxies = [];
    electricBeams = [];
    milkWebs = [];
    moltMines = [];
    moltCrossBlasts = [];
    chaosVortices = [];
    burrowTrails = [];
    shrinkingCages = [];
    naichongStompQueues = [];
    naichongMineDrops = [];
    naichongPoisonOrbs = [];
    zodiacSouls = [];
    abyssSouls = [];
    abyssRifts.length = 0;
    scheduledEvents.length = 0;
    holyDescents = [];
    dragonGraceTimer = 0;
    dragonGraceNotified = false;
    naichongNaigeGuaranteed = false;
    naichongPoisonClouds = [];
    bossHazardPuddles = [];
    naiwaActiveCombatTime = 0;
    naiwaFartDropTimer = 0;
    naiwaFartDmgTimer = 0;
    naiwaFartEnrageNotified = false;
    naichongActiveCombatTime = 0;
    naichongSlimeDropTimer = 0;
    naichongSlimeDmgTimer = 0;
    naichongSlimeEnrageNotified = false;
    if (global.NaiwaWorld) {
      if (typeof global.NaiwaWorld.setNeBurrowState === 'function') {
        global.NaiwaWorld.setNeBurrowState('closed');
      } else {
        global.NaiwaWorld.neBurrowState = 'closed';
      }
    }

    minionSpawnTimer = 0.75;
    currentWaveIndex = 0;
    stats.kills = 0;
    stats.zodiacDefeated = 0;
    stats.easterDefeated = 0;

    callbacks = {
      onAlert: (cbs && cbs.onAlert) || null,
      onScreenShake: (cbs && cbs.onScreenShake) || null,
      onFinalBossCountdown: (cbs && cbs.onFinalBossCountdown) || null,
      onFinalBossSpawn: (cbs && cbs.onFinalBossSpawn) || null,
      onFinalBossPhase2: (cbs && cbs.onFinalBossPhase2) || null,
      onFinalBossDefeated: (cbs && cbs.onFinalBossDefeated) || null,
      onFakeDeathStart: (cbs && cbs.onFakeDeathStart) || null,
      onFakeDeathGlitch: (cbs && cbs.onFakeDeathGlitch) || null,
      onTrueReviveStance: (cbs && cbs.onTrueReviveStance) || null,
      onTrueBattleStart: (cbs && cbs.onTrueBattleStart) || null,
      onBrotherDefeated: (cbs && cbs.onBrotherDefeated) || null,
      onTriBrothersCleared: (cbs && cbs.onTriBrothersCleared) || null,
      onNaichongCrack: (cbs && cbs.onNaichongCrack) || null,
      onNaichongEmergeStart: (cbs && cbs.onNaichongEmergeStart) || null,
      onNaichongBattleStart: (cbs && cbs.onNaichongBattleStart) || null,
      onNaichongFrenzy: (cbs && cbs.onNaichongFrenzy) || null,
      onNaichongDefeated: (cbs && cbs.onNaichongDefeated) || null,
      onMidBossSpawn: (cbs && cbs.onMidBossSpawn) || null,
      onMidBossPhase2: (cbs && cbs.onMidBossPhase2) || null,
      onMidBossDefeated: (cbs && cbs.onMidBossDefeated) || null,
      onEarlyProvocation: (cbs && cbs.onEarlyProvocation) || null,
      onEasterBossKilled: (cbs && cbs.onEasterBossKilled) || null,
      onWaveChange: (cbs && cbs.onWaveChange) || null
    };

    ensureSleepingFinalEntity();
  }

  function ensureSleepingFinalEntity() {
    if (finalBossSpawned || sleepingFinalEntity) return;
    var W = global.NaiwaWorld;
    var terr = W && W.getBossTerritory ? W.getBossTerritory() : null;
    if (!terr) return;
    if (W && W.isFinalBossSleeping && !W.isFinalBossSleeping()) return;

    sleepingFinalEntity = {
      uid: nextUid++,
      isBoss: true,
      isSleepingFinal: true,
      bossCategory: 'sleeping_final',
      peaceful: true,
      neverDespawn: true,
      typeId: 'naiwa',
      kind: 'naiwa',
      name: '沉睡的大笑奶蛙',
      shortName: '大笑奶蛙',
      cfg: getCfg().FINAL_BOSS || {},
      x: terr.bossX,
      y: terr.bossY,
      vx: 0,
      vy: 0,
      radius: terr.bossRadius || 96,
      hp: 999999,
      maxHp: 999999,
      speed: 0,
      damage: 0,
      weight: 999,
      facing: 1,
      animPhase: 0,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      jumpHeight: 0,
      dead: false
    };
    enemies.push(sleepingFinalEntity);
  }

  function removeSleepingFinalEntity() {
    if (sleepingFinalEntity) {
      sleepingFinalEntity.dead = true;
    }
    for (var i = enemies.length - 1; i >= 0; i--) {
      if (enemies[i] === sleepingFinalEntity || (enemies[i] && enemies[i].isSleepingFinal)) {
        enemies[i].dead = true;
        enemies.splice(i, 1);
      }
    }
    sleepingFinalEntity = null;
  }

  function clearTerritorySleepingState() {
    removeSleepingFinalEntity();
    territoryWarningShown = true;
    var W = global.NaiwaWorld;
    if (W && W.setTerritoryAwakened) W.setTerritoryAwakened(true);
    var terr = W && W.getBossTerritory ? W.getBossTerritory() : null;
    if (terr) {
      terr.awakened = true;
      terr.sleeping = false;
      terr.bossDeparted = true;
      terr.departed = true;
    }
  }

  /* ========================================================================
     2. 敌人生成：普通小兵 / 狂笑自爆小蛙 / 12生肖 Boss / 5和平彩蛋 Boss / 终极大笑奶蛙
     ======================================================================== */
  function getSpawnPosOutsideView(player, viewRect, minPad, maxPad, radius) {
    var W = global.NaiwaWorld;
    var halfW = (viewRect ? viewRect.w * 0.5 : 460);
    var halfH = (viewRect ? viewRect.h * 0.5 : 320);
    var baseDist = Math.hypot(halfW, halfH);
    var minD = Math.max(360, baseDist + (minPad || 50));
    var maxD = minD + (maxPad || 180);

    if (W && W.findSafeSpawnPos) {
      return W.findSafeSpawnPos(player.x, player.y, minD, maxD, radius || 18);
    }
    var ang = Math.random() * TWO_PI;
    return {
      x: player.x + Math.cos(ang) * minD,
      y: player.y + Math.sin(ang) * minD
    };
  }

  function spawnMinion(typeId, waveCfg, player, viewRect, customPos, extraOpts, waveElapsed) {
    var cfg = getCfg();
    var eo = extraOpts || {};
    var proto = (cfg.MINION_TYPES && cfg.MINION_TYPES[typeId]) || {
      id: 'slime', radius: 13, hp: 22, speed: 74, damage: 7, weight: 1
    };
    var pos = customPos || getSpawnPosOutsideView(player, viewRect, 45, 190, proto.radius);
    var hp = eo.hpOverride != null ? eo.hpOverride : Math.round(proto.hp * (waveCfg.hpMult || 1));
    if (waveElapsed != null) {
      var nightmareMinionHpMult = 2 + clamp(waveElapsed / cfg.TRIAL_DURATION, 0, 1);
      hp = Math.round(hp * nightmareMinionHpMult);
    }

    var mob = {
      uid: nextUid++,
      isBoss: false,
      bossCategory: 'minion',
      typeId: proto.id,
      kind: proto.id,
      name: eo.nameOverride || proto.name || proto.id,
      tierStage: proto.tierStage || 'early',
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius: eo.radiusOverride || proto.radius || 13,
      hp: hp,
      maxHp: hp,
      speed: (eo.speedOverride || proto.speed || 80) * (waveCfg.spdMult || 1),
      damage: eo.damageOverride != null ? eo.damageOverride : Math.round((proto.damage || 8) * (waveCfg.dmgMult || 1)),
      weight: proto.weight || 1,
      knockbackResist: proto.knockbackResist || 0,
      rangedType: eo.rangedTypeOverride != null ? eo.rangedTypeOverride : (proto.rangedType || ''),
      rangedCooldown: eo.rangedCooldownOverride || proto.rangedCooldown || 3.0,
      rangedSpeed: eo.rangedSpeedOverride || proto.rangedSpeed || 200,
      rangedRange: proto.rangedRange || 340,
      dashBurst: !!proto.dashBurst,
      dashTimer: randRange(1.2, 2.8),
      dashActiveTimer: 0,
      facing: 1,
      animPhase: Math.random() * TWO_PI,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      attackCd: randRange(0.9, 2.2),
      isLaughFrogling: false,
      isGoldElite: !!eo.isGoldElite,
      fuseTimer: 0,
      dead: false
    };
    enemies.push(mob);
    return mob;
  }

  // 二阶段终极奶蛙召唤的【狂笑自爆小蛙潮】
  function spawnLaughFrogling(originX, originY, angle) {
    var dist = randRange(75, 130);
    var pos = {
      x: originX + Math.cos(angle) * dist,
      y: originY + Math.sin(angle) * dist
    };
    var W = global.NaiwaWorld;
    var frog = {
      uid: nextUid++,
      isBoss: false,
      bossCategory: 'minion',
      typeId: 'fly', // 复用自爆蜂/小蛙高亮闪烁材质 + 额外绘制奶黄光晕
      kind: 'fly',
      name: '狂笑自爆小蛙',
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius: 13,
      hp: 115,
      maxHp: 115,
      speed: 205,
      damage: 24,
      weight: 0.7,
      facing: 1,
      animPhase: Math.random() * TWO_PI,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      attackCd: 99,
      isLaughFrogling: true,
      fuseTimer: 6.5,
      explodeRadius: 68,
      dead: false
    };
    if (W) W.clampToBounds(frog);
    enemies.push(frog);
    return frog;
  }

  function getSafeViewRect(player, viewRect) {
    var vr = viewRect || lastViewRect;
    if (vr && vr.w > 0 && vr.h > 0) return vr;
    var px = player ? player.x : 3000;
    var py = player ? player.y : 3000;
    return { x: px - 520, y: py - 340, w: 1040, h: 680 };
  }

  function isInsideViewRect(x, y, vr, pad) {
    var p = pad || 0;
    return x >= vr.x - p && x <= vr.x + vr.w + p && y >= vr.y - p && y <= vr.y + vr.h + p;
  }

  function getOffscreenBossSpawnPos(player, viewRect, radius, preferredSide) {
    var W = global.NaiwaWorld;
    var dims = (W && W.getDimensions) ? W.getDimensions() : { width: 6000, height: 6000 };
    var worldW = dims.width || 6000;
    var worldH = dims.height || 6000;
    var r = radius || 48;
    var margin = r + 75;
    var vr = getSafeViewRect(player, viewRect);
    var px = player ? player.x : (vr.x + vr.w * 0.5);
    var py = player ? player.y : (vr.y + vr.h * 0.5);
    var minPlayerDist = Math.max(vr.w * 0.5, vr.h * 0.5) + 140;

    var allSides = ['left', 'right', 'top', 'bottom'];
    var sides = [];
    if (preferredSide && allSides.indexOf(preferredSide) >= 0) {
      sides.push(preferredSide);
    }
    var randStart = Math.floor(Math.random() * allSides.length);
    for (var s = 0; s < allSides.length; s++) {
      var cand = allSides[(randStart + s) % allSides.length];
      if (sides.indexOf(cand) < 0) sides.push(cand);
    }

    var bestPos = null;
    var bestDist = -1;

    for (var si = 0; si < sides.length; si++) {
      var side = sides[si];
      for (var tries = 0; tries < 10; tries++) {
        var offset = randRange(140, 210) + r;
        var sx, sy;
        if (side === 'left') {
          sx = vr.x - offset;
          sy = randRange(vr.y + 40, vr.y + vr.h - 40);
        } else if (side === 'right') {
          sx = vr.x + vr.w + offset;
          sy = randRange(vr.y + 40, vr.y + vr.h - 40);
        } else if (side === 'top') {
          sx = randRange(vr.x + 40, vr.x + vr.w - 40);
          sy = vr.y - offset;
        } else {
          sx = randRange(vr.x + 40, vr.x + vr.w - 40);
          sy = vr.y + vr.h + offset;
        }
        sx = clamp(sx, margin, worldW - margin);
        sy = clamp(sy, margin, worldH - margin);

        var dP = Math.hypot(sx - px, sy - py);
        if (isInsideViewRect(sx, sy, vr, 60)) continue;
        if (dP < minPlayerDist) continue;
        if (W && W.isBlockedByObstacle && W.isBlockedByObstacle(sx, sy, r + 6)) continue;
        return { x: sx, y: sy, side: side };
      }
    }

    // 兜底：若玩家贴着某侧地图边界导致该侧无空间，选择远离视口最远的安全角外缘点
    var corners = [
      { x: clamp(vr.x - 210 - r, margin, worldW - margin), y: clamp(vr.y + vr.h * 0.5, margin, worldH - margin), side: 'left' },
      { x: clamp(vr.x + vr.w + 210 + r, margin, worldW - margin), y: clamp(vr.y + vr.h * 0.5, margin, worldH - margin), side: 'right' },
      { x: clamp(vr.x + vr.w * 0.5, margin, worldW - margin), y: clamp(vr.y - 210 - r, margin, worldH - margin), side: 'top' },
      { x: clamp(vr.x + vr.w * 0.5, margin, worldW - margin), y: clamp(vr.y + vr.h + 210 + r, margin, worldH - margin), side: 'bottom' }
    ];
    for (var ci = 0; ci < corners.length; ci++) {
      var c = corners[ci];
      var dc = Math.hypot(c.x - px, c.y - py);
      if (!isInsideViewRect(c.x, c.y, vr, 20) && dc > bestDist) {
        bestDist = dc;
        bestPos = c;
      }
    }
    if (bestPos) return bestPos;

    var fAng = Math.atan2((worldH * 0.5) - py, (worldW * 0.5) - px);
    return {
      x: clamp(px + Math.cos(fAng) * minPlayerDist, margin, worldW - margin),
      y: clamp(py + Math.sin(fAng) * minPlayerDist, margin, worldH - margin),
      side: 'right'
    };
  }

  function updateEntryGrace(boss, dt) {
    if (!boss || (boss.entryGraceTimer || 0) <= 0) return false;
    var vr = getSafeViewRect(null, lastViewRect);
    if (!boss.enteredScreen && isInsideViewRect(boss.x, boss.y, vr, -12)) {
      boss.enteredScreen = true;
    }
    if (boss.enteredScreen) {
      boss.entryGraceTimer = Math.max(0, boss.entryGraceTimer - dt);
    } else if (boss.spawnGraceMax != null) {
      boss.spawnGraceMax = Math.max(0, boss.spawnGraceMax - dt);
      if (boss.spawnGraceMax <= 0) boss.entryGraceTimer = 0;
    }
    return boss.entryGraceTimer > 0;
  }

  function spawnZodiacBoss(bossCfg, player, viewRect, opts) {
    var cfgOpts = opts || {};
    var W = global.NaiwaWorld;
    var radius = cfgOpts.radius || bossCfg.radius || 32;
    var pos = cfgOpts.pos
      || (cfgOpts.aroundPos && W && W.findSafeSpawnPos
        ? W.findSafeSpawnPos(cfgOpts.aroundPos.x, cfgOpts.aroundPos.y, cfgOpts.minDist || 160, cfgOpts.maxDist || 320, radius)
        : getOffscreenBossSpawnPos(player, viewRect, radius, cfgOpts.preferredSide));
    var hpVal = cfgOpts.hp != null ? cfgOpts.hp : bossCfg.hp;
    var dmgVal = cfgOpts.damage != null ? cfgOpts.damage : (bossCfg.damage || 18);
    var spdVal = cfgOpts.speed != null ? cfgOpts.speed : (bossCfg.speed || 110);

    var boss = {
      uid: nextUid++,
      isBoss: true,
      bossCategory: 'zodiac',
      isRollCallMini: !!cfgOpts.isRollCallMini,
      isFinalSummon: !!cfgOpts.isFinalSummon,
      isSelfDestructSummon: !!cfgOpts.isSelfDestructSummon,
      neverDespawn: true,
      typeId: bossCfg.id,
      kind: bossCfg.id,
      name: cfgOpts.name || bossCfg.name,
      shortName: bossCfg.shortName,
      cfg: bossCfg,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius: radius,
      hp: hpVal,
      maxHp: hpVal,
      speed: spdVal,
      damage: dmgVal,
      weight: cfgOpts.isRollCallMini ? 5 : 8,
      facing: 1,
      animPhase: Math.random() * TWO_PI,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      frenzyTimer: 0,
      entryGraceTimer: cfgOpts.skipGrace ? 0 : 1.2,
      spawnGraceMax: 3.2,
      enteredScreen: false,
      state: 'chase',       // 'chase' | 'windup' | 'action' | 'leap'
      stateTimer: 0,
      attackTimer: bossCfg.id === 'rat' ? 0.85 : Math.min(2.6, (bossCfg.attackCooldown || 4) * 0.65),
      actionDirX: 1,
      actionDirY: 0,
      actionTargetX: 0,
      actionTargetY: 0,
      comboLeft: 0,
      tigerJumpChainLeft: 0,
      jumpHeight: 0,
      jumpDuration: 0.65,
      monkeyGen: cfgOpts.monkeyGen || 0,
      monkeyFamily: bossCfg.id === 'monkey' ? (cfgOpts.monkeyFamily || { hp: hpVal, radius: radius, baseSpeed: spdVal, alive: 1 }) : null,
      splitBoost: cfgOpts.monkeyGen ? bossCfg.splitBoostDuration : 0,
      horseSprintTimer: 0,
      horseKnockbackCd: 0,
      poopTimer: bossCfg.id === 'dog' ? 0.65 : randRange(
        bossCfg.poopIntervalMin != null ? bossCfg.poopIntervalMin : 1.4,
        bossCfg.poopIntervalMax != null ? bossCfg.poopIntervalMax : 1.8
      ),
      aliveElapsed: 0,
      fartTrailTimer: 0.35,
      headingAngle: 0,
      headingInit: false,
      acuteAccel: 0,
      driftTimer: 0,
      hornShieldTimer: 0,
      hornShieldCooldown: bossCfg.hornShieldInitialCooldown != null ? bossCfg.hornShieldInitialCooldown : 2.0,
      sheepShieldAbsorbed: 0,
      sheepAbsorbFlashTimer: 0,
      _sheepSkillActiveTimer: 0,
      _sheepMinCdFloor: 0,
      shieldAngle: 0,
      venomAlt: false,
      spiralVenomCd: (bossCfg.spiralVenom && bossCfg.spiralVenom.initialCooldown != null) ? bossCfg.spiralVenom.initialCooldown : 3.5,
      spiralVenomState: 'idle',
      spiralVenomTimer: 0,
      spiralVenomFireTimer: 0,
      spiralVenomAngle: 0,
      spiralVenomWaveIdx: 0,
      _engaged: false,
      _naishuDamageAccum: 0,
      _naishuRageTimer: 0,
      _naishuRageDuration: 0,
      _naishuRageCd: 0,
      _naishuRage: { active: false, level: 0, triggerLevel: 0, dr: 0, speedMult: 1, nextHitMult: 1, cdMult: 1, dRatio: 0 },
      _nailongBeamLength: (bossCfg.id === 'dragon' && bossCfg.breath) ? Math.round(nightmareRange(bossCfg.breath.length)) : 0,
      dead: false
    };
    enemies.push(boss);
    if (!cfgOpts.isRollCallMini && bossCfg && bossCfg.id) {
      spawnedZodiacMap[bossCfg.id] = true;
    }

    if (!cfgOpts.silent) {
      if (global.NaiwaAudio && global.NaiwaAudio.playBossAlert) {
        global.NaiwaAudio.playBossAlert('zodiac');
      }
      if (callbacks.onAlert) {
        callbacks.onAlert('生肖降临', boss.name + ' 登场！', bossCfg.alertSub || '永不消失，持续施压！', 'zodiac');
      }
      if (callbacks.onScreenShake) callbacks.onScreenShake(5);
    }
    return boss;
  }

  function spawnEasterBoss(easterCfg, player, opts) {
    var W = global.NaiwaWorld;
    var o = opts || {};
    var r = easterCfg.radius || 34;
    var hp = easterCfg.hp * (o.isRoosterEgg ? 2 : 1);
    var anchorX = o.homeX != null ? o.homeX : (player ? player.x + 650 : 1450);
    var anchorY = o.homeY != null ? o.homeY : (player ? player.y - 320 : 1450);
    var pos = o.pos || (W && W.findSafeSpawnPos
      ? W.findSafeSpawnPos(anchorX, anchorY, 0, 150, r)
      : { x: anchorX, y: anchorY });
    var vr = getSafeViewRect(player, o.viewRect);
    if (!o.pos && isInsideViewRect(pos.x, pos.y, vr, 120)) {
      pos = getOffscreenBossSpawnPos(player, vr, r);
    }

    var boss = {
      uid: nextUid++,
      isBoss: true,
      bossCategory: 'easter',
      peaceful: true,
      aggro: false,
      aggroed: false,
      aggroElapsed: 0,
      sigmaPhase: 1,
      sigmaReflectAuraRadius: 0,
      sigmaReflectBuffTimer: 0,
      sigmaReflectSource: null,
      isMergedNaishi: !!o.isMergedNaishi,
      isNaichongSummon: !!o.isNaichongSummon,
      isRegularNaidan: !!o.isRegularNaidan,
      isRoosterEgg: !!o.isRoosterEgg,
      roosterEggLocked: !!o.isRoosterEgg,
      isAllyDounai: false,
      allyInvulnTimer: 0,
      allyAttackTimer: 0.4,
      naidanPhase: 1,
      naidanAwakenTimer: 0,
      naidanFusionTier: o.naidanFusionTier != null ? o.naidanFusionTier : (o.isFusedNaidan ? 2 : 1),
      isFusedNaidan: (o.naidanFusionTier != null ? o.naidanFusionTier >= 2 : !!o.isFusedNaidan),
      isMergedNaidan: !!o.isMergedNaidan,
      fusionCooldown: o.fusionCooldown || 0,
      naidanRolling: false,
      naidanRollAngle: 0,
      naidanRollHitCooldown: 0,
      naidanBaseRadius: easterCfg.radius || 35,
      naidanDmgMult: 1.0,
      naichaBuffTimer: 0,
      naichaHpBuffed: false,
      sprintDrTimer: 0,
      naishiGrowth: 0,
      absorbedPoopCount: 0,
      naishiPurpleAwakened: false,
      purpleStinkGrowTimer: 0,
      purpleStinkBonusRadius: 0,
      naishiPurpleDmgMult: 1.0,
      naishiPurpleSpdMult: 1.0,
      stinkRadius: easterCfg.id === 'naishi' ? (easterCfg.stinkRadius || 135) : 0,
      neverDespawn: true,
      typeId: easterCfg.id,
      kind: easterCfg.id,
      name: easterCfg.name,
      shortName: easterCfg.shortName,
      cfg: easterCfg,
      x: pos.x,
      y: pos.y,
      homeX: pos.x,
      homeY: pos.y,
      leashRadius: o.leashRadius || 95,
      vx: 0,
      vy: 0,
      radius: easterCfg.radius || 28,
      targetRadius: easterCfg.radius || 28,
      bodyScale: easterCfg.bodyScale || 1,
      hp: hp,
      maxHp: hp,
      speed: Math.min(34, easterCfg.wanderSpeed || 28),
      damage: 0, // 中立彩蛋 Boss 未激怒前绝不主动攻击或碰伤玩家；受击后转为高危反击
      weight: 6,
      facing: 1,
      animPhase: Math.random() * TWO_PI,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      state: 'idle',
      stateTimer: 0,
      attackTimer: 0.9,
      actionDirX: 1,
      actionDirY: 0,
      comboLeft: 0,
      reflectTelegraphTimer: 0,
      reflectTimer: 0,
      reflectCooldown: easterCfg.reflectCooldown ? easterCfg.reflectCooldown * 0.45 : 3.8,
      reflectHitCooldown: 0,
      reflectFlashTimer: 0,
      wanderAngle: Math.random() * TWO_PI,
      wanderTimer: randRange(1.4, 2.8),
      idleTimer: randRange(1.6, 3.4), // 平时大概率原地休息，偶尔慢悠悠走几步
      fleeBurstTimer: 0,
      fleePhase: Math.random() * TWO_PI,
      jumpHeight: 0,
      dead: false
    };
    enemies.push(boss);
    if (boss.isRegularNaidan) regularNaidan = boss;
    if (!boss.isMergedNaishi && !boss.isNaichongSummon && !boss.isRoosterEgg && !boss.isMergedNaidan) spawnedEasterMap[boss.typeId] = true;
    if (boss.typeId === 'naishi' && !boss.isNaichongSummon) naishiBoss = boss;

    if (!o.silent) {
      if (global.NaiwaAudio && global.NaiwaAudio.playBossAlert) {
        global.NaiwaAudio.playBossAlert('easter');
      }
      if (callbacks.onAlert) {
        callbacks.onAlert(easterCfg.id === 'dounai' ? '中立 Boss' : '中立彩蛋', easterCfg.name + ' 现身草地！', easterCfg.alertSub, 'easter');
      }
    }
    return boss;
  }

  function enrageEasterBoss(boss, fromTerritoryProvocation) {
    if (!boss || boss.dead || boss.bossCategory !== 'easter' || !boss.peaceful || boss.isAllyDounai) return false;
    if (boss.roosterEggLocked) return false;
    var cfg = boss.cfg || {};
    boss.peaceful = false;
    boss.aggro = true;
    boss.aggroed = true;
    boss.state = 'chase';
    boss.stateTimer = 0;
    var naishiDmgMult = (boss.typeId === 'naishi' && boss.naishiPurpleAwakened) ? (boss.naishiPurpleDmgMult || 1.20) : 1.0;
    var naishiSpdMult = (boss.typeId === 'naishi' && boss.naishiPurpleAwakened) ? (boss.naishiPurpleSpdMult || 1.12) : 1.0;
    boss.damage = Math.round(((cfg.counterDamage || cfg.damage || 60) + (boss.naishiGrowth || 0)) * naishiDmgMult);
    boss.speed = (cfg.aggroSpeed || 180) * naishiSpdMult;
    boss.attackTimer = fromTerritoryProvocation ? randRange(0.9, 1.8) : 0.75;
    if (boss.typeId === 'sigmanai' || boss.typeId === 'sigma_nai') {
      boss.reflectCooldown = 2.8;
    }
    if (boss.typeId === 'naidan') {
      applyNaidanPhaseStats(boss, boss.naidanPhase || 1, false);
    }

    var W = global.NaiwaWorld;
    if (W) {
      W.spawnRing(boss.x, boss.y, (boss.radius || 35) * 3.2, '#FF2A5F', 6, 0.45);
      W.spawnFloatingText(boss.x, boss.y - (boss.radius || 35) - 14,
        boss.isRoosterEgg ? '🥚 感应共鸣！奶鸡遗留的巨型奶蛋苏醒了！' : '💢 暴怒反击！',
        boss.isRoosterEgg ? '#FEF08A' : '#FF4D6D', true);
    }

    if (!fromTerritoryProvocation && !boss.isRoosterEgg) {
      if (global.NaiwaAudio && global.NaiwaAudio.playBossAlert) {
        global.NaiwaAudio.playBossAlert('rage');
      }
      if (callbacks.onScreenShake) callbacks.onScreenShake(6);
      if (callbacks.onAlert) {
        callbacks.onAlert('彩蛋暴怒', boss.name + ' 被激怒了！', '高危自卫反击启动！注意躲避其高伤专属技能！', 'rage');
      }
    }
    return true;
  }

  /* ------------------------------------------------------------------------
     豆奶盟友彩蛋 / 奶蛋 3 阶段与双蛋融合 / 奶鸡 5s 遗蛋 / 奶茶香气光环 辅助模块
     ------------------------------------------------------------------------ */
  function convertDounaiToAlly(boss, player) {
    if (!boss || boss.dead || boss.isAllyDounai || boss.typeId !== 'dounai' || boss.isNaichongSummon) return false;
    var cfg = boss.cfg || {};
    var allyCfg = cfg.ally || {};
    var baseHp = allyCfg.baseHp != null ? allyCfg.baseHp : 500;
    boss.peaceful = false;
    boss.aggroed = false;
    boss.isAllyDounai = true;
    boss.pinkFrame = true;
    boss.state = 'ally_follow';
    boss.stateTimer = 0;
    boss.maxHp = baseHp;
    boss.hp = baseHp;
    boss.damage = 0;
    boss.allyInvulnTimer = 0.65;
    boss.allyAttackTimer = 0.35;
    boss.shortName = '豆奶';
    boss.name = '豆奶';
    if (player && typeof player.moveSpeed === 'number') {
      boss.speed = Math.abs(player.moveSpeed);
    }
    allyDounai = boss;
    if (runStats) runStats.allyDounaiWitnessed = true;

    var W = global.NaiwaWorld;
    if (W) {
      W.spawnRing(boss.x, boss.y, (boss.radius || 33) * 3.4, '#F472B6', 7, 0.55);
      W.spawnRing(boss.x, boss.y, (boss.radius || 33) * 2.2, '#38BDF8', 5, 0.42);
      W.spawnBurst(boss.x, boss.y, 18, '#F9A8D4', 180, 'dot');
      W.spawnFloatingText(boss.x, boss.y - (boss.radius || 33) - 18, '豆奶加入战斗！', '#F9A8D4', true);
    }
    if (global.NaiwaAudio && global.NaiwaAudio.playPickup) {
      global.NaiwaAudio.playPickup('relic');
    }
    if (callbacks.onAlert) {
      callbacks.onAlert(
        '战况变化',
        '豆奶加入了战斗！',
        '战斗继续。',
        'easter'
      );
    }
    return true;
  }

  function healAllyDounai(ratio) {
    if (!allyDounai || allyDounai.dead || !allyDounai.isAllyDounai) return 0;
    var allyCfg = (allyDounai.cfg && allyDounai.cfg.ally) || {};
    var healRatio = (typeof ratio === 'number' && Number.isFinite(ratio) && ratio > 0)
      ? ratio
      : (allyCfg.candyHealMult != null ? allyCfg.candyHealMult : 0.22);
    var maxHp = Math.max(1, allyDounai.maxHp || 500);
    if (allyDounai.hp >= maxHp) return 0;
    var amount = Math.max(1, Math.round(maxHp * healRatio));
    var actual = Math.min(maxHp - allyDounai.hp, amount);
    allyDounai.hp += actual;
    var W = global.NaiwaWorld;
    if (W && actual > 0) {
      W.spawnRing(allyDounai.x, allyDounai.y, (allyDounai.radius || 33) * 1.9, '#F9A8D4', 4, 0.38);
      W.spawnFloatingText(allyDounai.x, allyDounai.y - (allyDounai.radius || 33) - 10, '🍬 +' + Math.round(actual), '#86EFAC', true);
    }
    return actual;
  }

  function killAllyDounai(ally) {
    if (!ally || ally.dead) return;
    ally.dead = true;
    if (allyDounai === ally) allyDounai = null;
    var W = global.NaiwaWorld;
    if (W) {
      W.spawnRing(ally.x, ally.y, (ally.radius || 33) * 4.0, '#F472B6', 9, 0.62);
      W.spawnBurst(ally.x, ally.y, 26, '#F9A8D4', 220, 'dot');
      W.spawnFloatingText(ally.x, ally.y - (ally.radius || 33) - 16, '全伤+32% / 冷却-16%', '#F9A8D4', true);
    }
    if (callbacks.onScreenShake) callbacks.onScreenShake(9);
    var S = global.NaiwaSkills;
    if (S && typeof S.grantRelic === 'function') {
      S.grantRelic('dounai', { doubled: true, pinkFrame: true });
    } else if (S && typeof S.applyRelic === 'function') {
      var fallenRelic = (ally.cfg && ally.cfg.ally && ally.cfg.ally.fallenRelic) || {
        id: 'relic_dounai',
        name: '豆奶圣杯',
        icon: '💗',
        doubled: true,
        pinkFrame: true,
        desc: '全伤+32% / 冷却-16%',
        badgeText: '全伤+32%/冷却-16%',
        bannerSummary: '全伤+32% / 冷却-16%',
        effects: { damageMultAdd: 0.32, cooldownReduceAdd: 0.16 }
      };
      S.applyRelic(fallenRelic, null, { doubled: true, pinkFrame: true });
    }
    if (callbacks.onAlert) {
      callbacks.onAlert(
        '豆奶倒下',
        '全伤+32% / 冷却-16%',
        '全伤害 +32% / 技能冷却 -16%',
        'easter'
      );
    }
  }

  function damageAllyDounai(ally, rawDmg, srcX, srcY) {
    if (!ally || ally.dead || !ally.isAllyDounai) return false;
    if ((ally.allyInvulnTimer || 0) > 0) return false;
    var dmg = Math.max(1, Math.round(Number(rawDmg) || 1));
    ally.hp = Math.max(0, ally.hp - dmg);
    ally.hitFlash = 0.14;
    ally.allyInvulnTimer = 0.45;
    if (srcX != null && srcY != null) {
      var dx = ally.x - srcX;
      var dy = ally.y - srcY;
      var d = Math.hypot(dx, dy) || 1;
      ally.kbVx += (dx / d) * 95;
      ally.kbVy += (dy / d) * 95;
    }
    var W = global.NaiwaWorld;
    if (W) {
      W.spawnFloatingText(ally.x, ally.y - (ally.radius || 33) - 8, '-' + dmg, '#FDA4AF', false);
    }
    if (ally.hp <= 0) {
      killAllyDounai(ally);
    }
    return true;
  }

  function hitNeutralOrAllyDounai(target, rawDmg, srcX, srcY, player) {
    if (!target || target.dead) return false;
    if (target.isAllyDounai) {
      return damageAllyDounai(target, rawDmg, srcX, srcY);
    }
    if (target.bossCategory === 'easter' && target.typeId === 'dounai' && target.peaceful && !target.isNaichongSummon) {
      return convertDounaiToAlly(target, player);
    }
    return false;
  }

  function getDounaiTargetsForHostileHit() {
    var list = [];
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead) continue;
      if (e.isAllyDounai || (e.bossCategory === 'easter' && e.typeId === 'dounai' && e.peaceful && !e.isNaichongSummon)) {
        list.push(e);
      }
    }
    return list;
  }

  function applyNaidanPhaseStats(boss, targetPhase, withFx) {
    if (!boss || boss.typeId !== 'naidan') return;
    var cfg = boss.cfg || {};
    var aw = cfg.awakening || {};
    var fCfg = cfg.fusion || {};
    var p = Math.max(1, Math.min(3, Math.floor(targetPhase || 1)));
    var prevPhase = boss.naidanPhase || 1;
    var baseR = boss.naidanBaseRadius || cfg.radius || 35;
    var tier = boss.naidanFusionTier || (boss.isFusedNaidan ? 2 : 1);
    boss.naidanFusionTier = tier;
    boss.isFusedNaidan = tier >= 2;

    var phaseScale = 1.0;
    var spdMult = 1.0;
    var dmgMult = 1.0;
    if (p === 2) {
      phaseScale = aw.phase2Scale || 1.22;
      spdMult = aw.phase2SpeedMult || 1.25;
      dmgMult = aw.phase2DamageMult || 1.30;
    } else if (p >= 3) {
      phaseScale = aw.phase3Scale || 1.45;
      spdMult = aw.phase3SpeedMult || 1.42;
      dmgMult = aw.phase3SkillDamageMult || ((aw.phase2DamageMult || 1.30) * (aw.phase3ExtraDamageMult || 1.25));
    }

    boss.naidanPhase = p;
    boss.naidanDmgMult = dmgMult;
    if (tier >= 4) {
      phaseScale = p === 1
        ? (fCfg.tier4ScaleMult != null ? fCfg.tier4ScaleMult : 2.00)
        : (p === 2
          ? (fCfg.tier4Phase2Scale != null ? fCfg.tier4Phase2Scale : 2.18)
          : (fCfg.tier4Phase3Scale != null ? fCfg.tier4Phase3Scale : 2.35));
    } else if (tier >= 2) {
      phaseScale = p === 1
        ? (fCfg.scaleMult != null ? fCfg.scaleMult : 1.50)
        : (p === 2
          ? (fCfg.phase2Scale != null ? fCfg.phase2Scale : 1.72)
          : (fCfg.phase3Scale != null ? fCfg.phase3Scale : 1.95));
    }
    var newR = tier >= 2 ? baseR * phaseScale : Math.round(baseR * phaseScale);
    boss.targetRadius = newR;
    boss.radius = newR;
    if (!boss.peaceful) {
      boss.speed = (cfg.aggroSpeed || 162) * spdMult;
      boss.damage = Math.round((cfg.counterDamage || cfg.damage || 50) * dmgMult);
    }

    if (withFx && p > prevPhase) {
      var W = global.NaiwaWorld;
      if (p === 2) {
        if (W) {
          W.spawnRing(boss.x, boss.y, newR * 3.0, tier >= 4 ? '#A855F7' : '#F59E0B', 7, 0.52);
          W.spawnBurst(boss.x, boss.y, 18, tier >= 4 ? '#E879F9' : '#FDE047', 210, 'dot');
          W.spawnFloatingText(boss.x, boss.y - newR - 14, tier >= 4 ? '🥚 四蛋二阶段魔化觉醒！' : '🥚 奶蛋二阶段觉醒！', tier >= 4 ? '#E879F9' : '#FACC15', true);
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(tier >= 4 ? 9 : 6);
      } else if (p >= 3) {
        var healAmt = Math.round(boss.maxHp / 3);
        var hpBeforeHeal = boss.hp;
        boss.hp = Math.min(boss.maxHp, boss.hp + healAmt);
        if (tier >= 4) {
          boss.attackTimer = Math.min(boss.attackTimer || 0.28, fCfg.tier4BullRollCooldown != null ? fCfg.tier4BullRollCooldown : 0.28);
        }
        if (W) {
          W.spawnRing(boss.x, boss.y, newR * 3.6, tier >= 4 ? '#A855F7' : '#EF4444', 10, 0.65);
          W.spawnRing(boss.x, boss.y, newR * 2.4, '#FACC15', 7, 0.48);
          W.spawnBurst(boss.x, boss.y, tier >= 4 ? 36 : 28, tier >= 4 ? '#E879F9' : '#FB923C', 250, 'dot');
          W.spawnFloatingText(boss.x, boss.y - newR - 18, tier >= 4 ? '🔥 四蛋三阶段·无限连撞狂暴！！' : '🔥 奶蛋三阶段狂暴！', '#FF4D6D', true);
          if (boss.hp > hpBeforeHeal) {
            W.spawnFloatingText(boss.x, boss.y - newR - 42, '+' + (boss.hp - hpBeforeHeal) + ' HP', '#86EFAC', true);
          }
        }
        if (global.NaiwaAudio && global.NaiwaAudio.playBossAlert) {
          global.NaiwaAudio.playBossAlert('rage');
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(tier >= 4 ? 14 : 10);
        if (callbacks.onAlert) {
          var titleName = tier >= 4 ? '四蛋终极奶蛋' : (tier >= 2 ? '巨型融合奶蛋' : '奶蛋');
          callbacks.onAlert(
            '🔥 奶蛋三阶段觉醒',
            '🥚 ' + titleName + ' 进入狂暴滚撞形态！',
            tier >= 4
              ? '瞬间回复约三分之一最大生命并启动几乎无冷却的无限连撞奶蛋冲击！！'
              : '瞬间回复约三分之一最大生命并发动奶蛋冲击，注意横向躲避！',
            'rage'
          );
        }
      }
    }
  }

  function updateNaidanUnlock() {
    if (!regularNaidanUnlockTriggered && regularNaidan) {
      regularNaidanUnlockTriggered = regularNaidan.dead || regularNaidan.hp <= regularNaidan.maxHp * 0.5;
    }
    if (!regularNaidanUnlockTriggered) return;

    // 遍历当前场上所有依然存活的沉睡奶鸡蛋并统一解锁唤醒（绝不复活已击杀的蛋）
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead || e.bossCategory !== 'easter' || e.typeId !== 'naidan') continue;
      if (!e.isRoosterEgg || !e.roosterEggLocked) continue;
      e.roosterEggLocked = false;
      e.aggro = true;
      enrageEasterBoss(e, false);
    }
  }

  function checkNaidanFusion(dt, player) {
    var stepDt = dt || 0;
    var candidates = [];
    for (var ci = 0; ci < enemies.length; ci++) {
      var en = enemies[ci];
      if (!en || en.dead || en._fusedAway) continue;
      if (en.bossCategory !== 'easter' || en.typeId !== 'naidan') continue;
      if ((en.fusionCooldown || 0) > 0 && stepDt > 0) {
        en.fusionCooldown = Math.max(0, en.fusionCooldown - stepDt);
      }
      // 严禁未解锁沉睡蛋、奶虫召唤奶蛋参与融合；冷却期内或已满级(tier 4)暂不参与
      if (en.roosterEggLocked || en.isNaichongSummon) continue;
      if ((en.fusionCooldown || 0) > 0) continue;
      var enTier = en.naidanFusionTier || (en.isFusedNaidan ? 2 : 1);
      if (enTier !== 1 && enTier !== 2) continue;
      candidates.push(en);
    }
    if (candidates.length < 2) return;

    var W = global.NaiwaWorld;
    var tileSize = (W && typeof W.getTileSize === 'function')
      ? W.getTileSize()
      : ((getCfg().WORLD || {}).tileSize || 120);

    for (var i = 0; i < candidates.length; i++) {
      var e1 = candidates[i];
      if (!e1 || e1.dead || e1._fusedAway) continue;
      var t1 = e1.naidanFusionTier || (e1.isFusedNaidan ? 2 : 1);
      var fCfg = (e1.cfg && e1.cfg.fusion) || {};
      var fuseDist = fCfg.distanceTiles != null ? tileSize * fCfg.distanceTiles : (fCfg.distancePx || tileSize * 2);

      for (var j = i + 1; j < candidates.length; j++) {
        var e2 = candidates[j];
        if (!e2 || e2.dead || e2._fusedAway) continue;
        var t2 = e2.naidanFusionTier || (e2.isFusedNaidan ? 2 : 1);
        // 严格阶梯匹配：仅允许 1+1 -> 2 或 2+2 -> 4，严禁跨级融合！
        if (t1 !== t2 || (t1 !== 1 && t1 !== 2)) continue;
        if (Math.hypot(e1.x - e2.x, e1.y - e2.y) > fuseDist) continue;

        // 立刻打上融合消失锁，杜绝同帧重复配对或触发死亡自爆
        e1._fusedAway = true;
        e2._fusedAway = true;
        e1.dead = true;
        e2.dead = true;
        e1.naidanRolling = false;
        e2.naidanRolling = false;

        if (e1.isRegularNaidan || e2.isRegularNaidan) {
          regularNaidanUnlockTriggered = true;
        }

        var nextTier = t1 * 2; // 2 或 4
        var baseCfg = e1.cfg || e2.cfg || {};
        var baseHp = baseCfg.hp || 112000;
        var maxCapMult = nextTier === 4 ? (fCfg.tier4MaxHpMult || 7.0) : 4.0;
        var combinedHp = Math.max(1, Math.round((e1.hp || 0) + (e2.hp || 0)));
        var rawFusedMaxHp = Math.round((e1.maxHp || baseHp) + (e2.maxHp || baseHp));
        var fusedMaxHp = Math.max(combinedHp, Math.min(Math.round(baseHp * maxCapMult), rawFusedMaxHp));
        var fusedHp = Math.min(fusedMaxHp, combinedHp);
        var midX = (e1.x + e2.x) * 0.5;
        var midY = (e1.y + e2.y) * 0.5;
        var fastTimer = Math.max(e1.naidanAwakenTimer || 0, e2.naidanAwakenTimer || 0);
        var fastPhase = Math.max(e1.naidanPhase || 1, e2.naidanPhase || 1);
        var nextCd = nextTier === 2 ? (fCfg.fusionCooldown != null ? fCfg.fusionCooldown : 0.7) : 0;

        var fused = spawnEasterBoss(baseCfg, player, {
          pos: { x: midX, y: midY },
          homeX: midX,
          homeY: midY,
          silent: true,
          isFusedNaidan: true,
          isMergedNaidan: true,
          naidanFusionTier: nextTier,
          fusionCooldown: nextCd
        });
        fused.isRoosterEgg = false;
        fused.roosterEggLocked = false;
        fused.isRegularNaidan = false;
        fused.naidanFusionTier = nextTier;
        fused.isFusedNaidan = true;
        fused.isMergedNaidan = true;
        fused.fusionCooldown = nextCd;
        fused.maxHp = fusedMaxHp;
        fused.hp = fusedHp;
        fused.naidanAwakenTimer = fastTimer;
        fused.naidanRolling = false;
        fused.peaceful = false;
        fused.aggro = true;
        fused.aggroed = true;
        fused.state = 'chase';
        fused.shortName = nextTier === 4 ? '四蛋终极奶蛋' : '巨型融合奶蛋';
        fused.name = nextTier === 4 ? '终极四蛋融合·魔神奶蛋' : '二蛋融合·巨型奶蛋';
        applyNaidanPhaseStats(fused, fastPhase, false);
        fused.attackTimer = (nextTier === 4 && fastPhase >= 3)
          ? (fCfg.tier4BullRollCooldown != null ? fCfg.tier4BullRollCooldown : 0.28)
          : 0.9;

        if (W) {
          W.resolveObstacleCollision(fused, fused.radius * 0.85);
          if (nextTier === 4) {
            W.spawnRing(fused.x, fused.y, fused.radius * 4.2, '#A855F7', 13, 0.82);
            W.spawnRing(fused.x, fused.y, fused.radius * 3.0, '#FF2A5F', 10, 0.65);
            W.spawnRing(fused.x, fused.y, fused.radius * 2.1, '#FACC15', 7, 0.50);
            W.spawnBurst(fused.x, fused.y, 46, '#E879F9', 320, 'dot');
            W.spawnFloatingText(fused.x, fused.y - fused.radius - 24, '🥚⚡ 四蛋终极融合降临！！', '#E879F9', true);
          } else {
            W.spawnRing(fused.x, fused.y, fused.radius * 3.8, '#FACC15', 11, 0.72);
            W.spawnRing(fused.x, fused.y, fused.radius * 2.5, '#EF4444', 8, 0.55);
            W.spawnBurst(fused.x, fused.y, 34, '#FDE047', 280, 'dot');
            W.spawnFloatingText(fused.x, fused.y - fused.radius - 20, '🥚💥 二蛋融合进化！！', '#FACC15', true);
          }
        }
        if (global.NaiwaAudio && global.NaiwaAudio.playBossAlert) {
          global.NaiwaAudio.playBossAlert('rage');
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(nextTier === 4 ? 18 : 12);
        if (callbacks.onAlert) {
          if (nextTier === 4) {
            callbacks.onAlert(
              '🥚⚡ 四蛋终极融合',
              '两只巨型融合奶蛋合体为【四蛋终极奶蛋】！！',
              '体型跃升至单蛋 2.0~2.35 倍！三阶段将发动无限连撞冲击，死亡触发 85% 血量紫红终极巨爆！',
              'phase2_crimson'
            );
          } else {
            callbacks.onAlert(
              '🥚 二蛋融合进化',
              '两只奶蛋融合成【巨型融合奶蛋】！',
              '合并双方生命并继承最快觉醒进度！若两只二蛋再次靠拢，将触发恐怖的四蛋终极融合！',
              'rage'
            );
          }
        }
        if (regularNaidanUnlockTriggered) updateNaidanUnlock();
        break;
      }
    }
  }

  function triggerNaidanDeathBlast(enemy, player) {
    if (!enemy || enemy._fusedAway) return;
    var cfg = enemy.cfg || {};
    var dbCfg = cfg.deathBlast || {};
    var fCfg = cfg.fusion || {};
    var tier = enemy.naidanFusionTier || (enemy.isFusedNaidan ? 2 : 1);
    var isTier4 = tier >= 4;
    var fused = tier >= 2;
    var baseBlastR = dbCfg.radius || 260;
    var blastR = isTier4
      ? (fCfg.tier4DeathBlastRadius || Math.round(baseBlastR * (fCfg.tier4DeathBlastMult || 2.4)))
      : (fused ? (fCfg.deathBlastRadius || baseBlastR * 2) : baseBlastR);
    var hpPct = isTier4
      ? (fCfg.tier4DeathBlastPlayerCurrentHpPct != null ? fCfg.tier4DeathBlastPlayerCurrentHpPct : 0.85)
      : (fused
        ? (fCfg.deathBlastPlayerCurrentHpPct != null ? fCfg.deathBlastPlayerCurrentHpPct : 0.80)
        : (dbCfg.playerCurrentHpPct != null ? dbCfg.playerCurrentHpPct : 0.50));

    var W = global.NaiwaWorld;
    if (W) {
      if (isTier4) {
        W.spawnRing(enemy.x, enemy.y, blastR, '#A855F7', 16, 0.85);
        W.spawnRing(enemy.x, enemy.y, blastR * 0.78, '#FF2A5F', 12, 0.68);
        W.spawnRing(enemy.x, enemy.y, blastR * 0.50, '#FDE047', 9, 0.50);
        W.spawnBurst(enemy.x, enemy.y, 56, '#E879F9', 380, 'dot');
        W.spawnFloatingText(enemy.x, enemy.y - (enemy.radius || 70) - 22, '💥 四蛋终极紫红巨爆！！', '#E879F9', true);
      } else {
        W.spawnRing(enemy.x, enemy.y, blastR, fused ? '#EF4444' : '#F97316', fused ? 14 : 10, fused ? 0.72 : 0.58);
        W.spawnRing(enemy.x, enemy.y, blastR * 0.65, '#FDE047', fused ? 10 : 7, 0.45);
        W.spawnBurst(enemy.x, enemy.y, fused ? 44 : 28, '#FACC15', fused ? 340 : 250, 'dot');
        W.spawnFloatingText(
          enemy.x,
          enemy.y - (enemy.radius || 40) - 18,
          fused ? '💥 融合巨蛋终极自爆！' : '💥 蛋壳瞬爆！',
          fused ? '#FF2A5F' : '#FB923C',
          true
        );
      }
    }
    if (callbacks.onScreenShake) callbacks.onScreenShake(isTier4 ? 24 : (fused ? 18 : 11));

    if (player && !player.dead) {
      var dist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
      if (dist <= blastR + (player.radius || 15)) {
        var curHp = player.hp || 1;
        var blastDmg = Math.max(1, Math.round(curHp * hpPct));
        // 四蛋融合 85% 当前血量伤害：保留至少 1 点生命的一丝极限锁血生机
        if (isTier4 && curHp > 1 && curHp - blastDmg < 1) {
          blastDmg = Math.max(1, Math.floor(curHp - 1));
        }
        var nextHp = Math.max(0, curHp - blastDmg);
        var blastOwnerName = getEnemyKillerName(enemy) || (isTier4 ? '四蛋奶蛋' : (fused ? '融合奶蛋' : '奶蛋'));
        var blastSkillName = isTier4 ? '紫红巨爆' : (fused ? '融合自爆' : '蛋壳瞬爆');
        player.hp = nextHp;
        if (global.NaiwaSkills && global.NaiwaSkills.recordDamageSource) {
          global.NaiwaSkills.recordDamageSource({ name: blastOwnerName, skill: blastSkillName }, nextHp <= 0);
        }
        player.hitFlash = 0.24;
        player.vignetteTimer = 0.42;
        player.invulnTimer = Math.max(player.invulnTimer || 0, 0.45);
        if (global.NaiwaAudio && global.NaiwaAudio.playPlayerHit) {
          global.NaiwaAudio.playPlayerHit();
        }
        if (W) {
          W.spawnFloatingText(
            player.x,
            player.y - 36,
            (isTier4 ? '💥 四蛋巨爆 -' : '💥 蛋爆 -') + blastDmg + ' (' + Math.round(hpPct * 100) + '%)',
            isTier4 ? '#E879F9' : '#FF2A5F',
            true
          );
        }
        if (nextHp <= 0 && global.NaiwaSkills && global.NaiwaSkills.damagePlayer) {
          player.invulnTimer = 0;
          global.NaiwaSkills.damagePlayer(1, enemy.x, enemy.y, enemies, makeDamageOpts(blastOwnerName, blastSkillName));
        }
      }
    }
  }

  function updatePendingRoosterNaidans(dt, player, viewRect) {
    if (!pendingRoosterNaidans.length) return;
    var easters = getCfg().EASTER_BOSSES || [];
    var naidanCfg = null;
    for (var e = 0; e < easters.length; e++) {
      if (easters[e] && easters[e].id === 'naidan') {
        naidanCfg = easters[e];
        break;
      }
    }
    if (!naidanCfg) {
      pendingRoosterNaidans.length = 0;
      return;
    }
    var W = global.NaiwaWorld;
    var eggSpacing = 68;
    var triR = eggSpacing / Math.sqrt(3); // 等边三角形外接圆半径 ≈ 39.26px，任意两蛋间距 68px
    var triAngles = [-Math.PI * 0.5, Math.PI / 6, Math.PI * 5 / 6];
    for (var i = pendingRoosterNaidans.length - 1; i >= 0; i--) {
      var item = pendingRoosterNaidans[i];
      item.timer -= dt;
      if (item.timer <= 0) {
        pendingRoosterNaidans.splice(i, 1);
        if (roosterEggsSpawned) continue;
        roosterEggsSpawned = true;
        var spawnedList = [];
        for (var k = 0; k < 3; k++) {
          var ang = triAngles[k];
          var rawX = clamp(item.x + Math.cos(ang) * triR, 90, 5910);
          var rawY = clamp(item.y + Math.sin(ang) * triR, 90, 5910);
          var eggPos = { x: rawX, y: rawY };
          var spawned = spawnEasterBoss(naidanCfg, player, {
            pos: eggPos,
            homeX: eggPos.x,
            homeY: eggPos.y,
            leashRadius: 110,
            viewRect: viewRect,
            silent: true,
            isRoosterEgg: true,
            naidanFusionTier: 1
          });
          if (spawned) {
            if (W) W.resolveObstacleCollision(spawned, spawned.radius * 0.85);
            spawnedList.push(spawned);
          }
        }
        updateNaidanUnlock();
        if (W && spawnedList.length) {
          W.spawnRing(item.x, item.y, 128, '#FEF08A', 7, 0.62);
          for (var si = 0; si < spawnedList.length; si++) {
            var sp = spawnedList[si];
            W.spawnRing(sp.x, sp.y, (sp.radius || 35) * 2.4, '#FEF08A', 5, 0.50);
            W.spawnBurst(sp.x, sp.y, 12, '#FDE68A', 165, 'dot');
          }
          W.spawnFloatingText(item.x, item.y - 54, '🥚🥚🥚 奶鸡遗留 3 枚沉睡奶蛋现世！', '#FEF08A', true);
        }
        if (global.NaiwaAudio && global.NaiwaAudio.playBossAlert) {
          global.NaiwaAudio.playBossAlert('easter');
        }
        if (callbacks.onAlert && spawnedList.length) {
          var anyLocked = spawnedList.some(function (eg) { return eg.roosterEggLocked; });
          callbacks.onAlert(
            '🥚 奶鸡三蛋现世',
            '3 枚中立彩蛋「奶蛋」在奶鸡倒下之处孵化！',
            anyLocked
              ? '3 枚遗蛋均处于沉睡态，受击可扣血但绝不提前苏醒；常规奶蛋半血或倒下时存活遗蛋将齐齐苏醒并支持 2+2 四蛋融合！'
              : '3 枚遗蛋已感应共鸣齐齐苏醒，小心它们合体进化成四蛋终极形态！',
            'easter'
          );
        }
      }
    }
  }

  function updateNaichaAroma(dt) {
    var i;
    for (i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead) continue;
      if ((e.naichaBuffTimer || 0) > 0) {
        e.naichaBuffTimer = Math.max(0, e.naichaBuffTimer - dt);
      }
    }

    var naichas = [];
    for (i = 0; i < enemies.length; i++) {
      var nc = enemies[i];
      if (!nc || nc.dead || nc.bossCategory !== 'easter' || nc.typeId !== 'naicha') continue;
      if (nc.peaceful) continue;
      naichas.push(nc);
    }
    if (!naichas.length) return;

    for (var nIdx = 0; nIdx < naichas.length; nIdx++) {
      var tea = naichas[nIdx];
      var aroma = (tea.cfg && tea.cfg.aromaAura) || {};
      var auraR = aroma.radius || 250;
      var auraR2 = auraR * auraR;
      var hpPct = aroma.maxHpBonusPct != null ? aroma.maxHpBonusPct : 0.12;
      var regenPct = aroma.regenPctPerSec != null ? aroma.regenPctPerSec : 0.015;
      var regenFlat = aroma.regenFlatPerSec != null ? aroma.regenFlatPerSec : 4;

      for (i = 0; i < enemies.length; i++) {
        var target = enemies[i];
        if (!target || target.dead || target.noHeal || target === tea || target.isAllyDounai || target.isSleepingFinal || target.isNaigeEgg) continue;
        if (target.bossCategory === 'easter' && target.peaceful) continue;
        var dx = target.x - tea.x;
        var dy = target.y - tea.y;
        if (dx * dx + dy * dy > auraR2) continue;

        target.naichaBuffTimer = 0.6;
        if (!target.naichaHpBuffed && target.maxHp > 0) {
          target.naichaHpBuffed = true;
          var rawBonus = Math.round(target.maxHp * hpPct);
          var capBonus = target.isBoss ? Math.min(rawBonus, 8000) : rawBonus;
          if (capBonus > 0) {
            target.maxHp += capBonus;
            target.hp += capBonus;
          }
        }
        if (target.hp > 0 && target.hp < target.maxHp) {
          var healRate = Math.max(regenFlat, target.maxHp * regenPct);
          var healAmt = Math.min(healRate * dt, 650 * dt);
          target.hp = Math.min(target.maxHp, target.hp + healAmt);
        }
      }
    }
  }

  function getSigmaDefaultReflectCfg() {
    var easterList = getCfg().EASTER_BOSSES || [];
    for (var i = 0; i < easterList.length; i++) {
      if (easterList[i] && (easterList[i].id === 'sigmanai' || easterList[i].id === 'sigma_nai') && easterList[i].reflect) {
        return easterList[i].reflect;
      }
    }
    return { pctMaxHp: 0.14, minDmg: 30, maxDmg: 55, icd: 0.35, pierceDrRatio: 0.50 };
  }

  function updateSigmaReflectAura(dt) {
    if (sigmaSharedReflectCooldown > 0) {
      sigmaSharedReflectCooldown = Math.max(0, sigmaSharedReflectCooldown - dt);
    }
    var i;
    for (i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead) continue;
      if ((e.sigmaReflectBuffTimer || 0) > 0) {
        e.sigmaReflectBuffTimer = Math.max(0, e.sigmaReflectBuffTimer - dt);
        if (e.sigmaReflectBuffTimer <= 0) {
          e.sigmaReflectSource = null;
        }
      }
    }

    var sigmas = [];
    for (i = 0; i < enemies.length; i++) {
      var sg = enemies[i];
      if (!sg || sg.dead || sg.bossCategory !== 'easter') continue;
      if (sg.typeId !== 'sigmanai' && sg.typeId !== 'sigma_nai') continue;
      if (sg.peaceful || !sg.aggro || (sg.sigmaPhase || 1) < 2) {
        sg.sigmaReflectAuraRadius = 0;
        continue;
      }
      if ((sg.reflectTimer || 0) > 0) {
        var p2Cfg = (sg.cfg && sg.cfg.phase2) || {};
        sg.sigmaReflectAuraRadius = p2Cfg.reflectAuraRadius != null ? p2Cfg.reflectAuraRadius : 280;
        sigmas.push(sg);
      } else {
        sg.sigmaReflectAuraRadius = 0;
      }
    }
    if (!sigmas.length) return;

    for (var sIdx = 0; sIdx < sigmas.length; sIdx++) {
      var sigma = sigmas[sIdx];
      var p2 = (sigma.cfg && sigma.cfg.phase2) || {};
      var auraR = sigma.sigmaReflectAuraRadius || 280;
      var auraR2 = auraR * auraR;
      var refreshDur = p2.auraBuffRefresh != null ? p2.auraBuffRefresh : 0.22;
      for (i = 0; i < enemies.length; i++) {
        var other = enemies[i];
        if (!other || other.dead || other === sigma) continue;
        if (other.isAllyDounai || other.isSleepingFinal || other.isNaigeEgg || other.roosterEggLocked) continue;
        if (other.bossCategory === 'easter' && other.peaceful) continue;
        var dx = other.x - sigma.x;
        var dy = other.y - sigma.y;
        if (dx * dx + dy * dy <= auraR2) {
          other.sigmaReflectBuffTimer = refreshDur;
          other.sigmaReflectSource = sigma;
        }
      }
    }
  }

  function updateAllyDounai(boss, dt, player, elapsedSec) {
    if (!boss || boss.dead || !player) return;
    var W = global.NaiwaWorld;
    var cfg = boss.cfg || {};
    var allyCfg = cfg.ally || {};

    if ((boss.allyInvulnTimer || 0) > 0) {
      boss.allyInvulnTimer = Math.max(0, boss.allyInvulnTimer - dt);
    }

    // 移速实时同步主角当前移速
    var grassSlow = (W && W.getPlayerSlowFactor) ? W.getPlayerSlowFactor(player.x, player.y, player.radius) : 1.0;
    var pitSlow = (player.slowPitTimer || 0) > 0 ? (player.slowPitFactor || 0.65) : 1.0;
    var candySpeed = (player.candyTimer || 0) > 0 ? (1 + (player.candySpeedBoost || 0)) : 1.0;
    var webSlow = (player.milkWebSlowTimer || 0) > 0 ? 0.55 : 1.0;
    var syncSpeed = Math.max(80, Math.abs(player.moveSpeed || 222) * grassSlow * pitSlow * candySpeed * webSlow);
    boss.speed = syncSpeed;

    var followDist = allyCfg.followDist || 95;
    var orbitAng = boss.animPhase * 0.22;
    var anchorX = player.x + Math.cos(orbitAng) * (followDist * 0.72);
    var anchorY = player.y + Math.sin(orbitAng) * (followDist * 0.72);
    var pdx = player.x - boss.x;
    var pdy = player.y - boss.y;
    var pDist = Math.hypot(pdx, pdy) || 0;

    if (pDist > 920) {
      var safePos = (W && W.findSafeSpawnPos)
        ? W.findSafeSpawnPos(player.x, player.y, 60, 120, boss.radius || 33)
        : { x: player.x + 80, y: player.y };
      boss.x = safePos.x;
      boss.y = safePos.y;
      boss.vx = 0;
      boss.vy = 0;
    } else {
      var adx = anchorX - boss.x;
      var ady = anchorY - boss.y;
      var aDist = Math.hypot(adx, ady) || 0;
      if (aDist > 16) {
        var stepFactor = aDist > followDist ? 1.0 : clamp(aDist / followDist, 0.25, 1.0);
        boss.vx = (adx / aDist) * syncSpeed * stepFactor;
        boss.vy = (ady / aDist) * syncSpeed * stepFactor;
      } else {
        boss.vx = 0;
        boss.vy = 0;
      }
      boss.x += (boss.vx + boss.kbVx) * dt;
      boss.y += (boss.vy + boss.kbVy) * dt;
      if (W) W.resolveObstacleCollision(boss, (boss.radius || 33) * 0.85);
    }
    if (Math.abs(boss.vx) > 2) boss.facing = boss.vx < 0 ? -1 : 1;

    // 主动发射蓝色技能攻击附近敌怪（含 Boss，跳过和平彩蛋与沉睡奶蛙）
    boss.allyAttackTimer = (boss.allyAttackTimer != null ? boss.allyAttackTimer : 0.4) - dt;
    if (boss.allyAttackTimer <= 0) {
      var atkRange = Math.max(320, allyCfg.attackRange || 320);
      var bestTarget = null;
      var bestD2 = atkRange * atkRange;
      for (var i = 0; i < enemies.length; i++) {
        var cand = enemies[i];
        if (!cand || cand.dead || cand === boss || cand.isAllyDounai || cand.isSleepingFinal) continue;
        if (cand.invulnerable || cand.burrowState === 'underground') continue;
        if (cand.bossCategory === 'easter' && cand.peaceful) continue;
        var cdx = cand.x - boss.x;
        var cdy = cand.y - boss.y;
        var d2 = cdx * cdx + cdy * cdy;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestTarget = cand;
        }
      }
      if (bestTarget) {
        var pLv = Math.max(1, Math.floor(player.level || 1));
        var atkBase = allyCfg.attackBase != null ? allyCfg.attackBase : 14;
        var atkPerLv = allyCfg.attackPerPlayerLevel != null ? allyCfg.attackPerPlayerLevel : 3.2;
        var allyDmg = Math.max(8, Math.round(atkBase + (pLv - 1) * atkPerLv));
        var projSpd = allyCfg.projectileSpeed || 440;
        var aim = Math.atan2(bestTarget.y - boss.y, bestTarget.x - boss.x);
        boss.facing = Math.cos(aim) < 0 ? -1 : 1;
        allyProjectiles.push({
          x: boss.x + Math.cos(aim) * ((boss.radius || 33) * 0.7),
          y: boss.y + Math.sin(aim) * ((boss.radius || 33) * 0.7),
          vx: Math.cos(aim) * projSpd,
          vy: Math.sin(aim) * projSpd,
          damage: allyDmg,
          radius: 9,
          life: 1.35,
          color: '#38BDF8',
          hitIds: {}
        });
        if (W) {
          W.spawnRing(boss.x, boss.y, (boss.radius || 33) * 1.45, '#38BDF8', 3, 0.22);
        }
        boss.allyAttackTimer = allyCfg.attackCooldown || 1.05;
      } else {
        boss.allyAttackTimer = 0.20;
      }
    }
  }

  function updateAllyProjectiles(dt, elapsedSec) {
    if (!allyProjectiles.length) return;
    var W = global.NaiwaWorld;
    for (var i = allyProjectiles.length - 1; i >= 0; i--) {
      var ap = allyProjectiles[i];
      ap.life -= dt;
      ap.x += ap.vx * dt;
      ap.y += ap.vy * dt;
      if (ap.life <= 0) {
        allyProjectiles.splice(i, 1);
        continue;
      }
      var hitTarget = null;
      for (var ei = 0; ei < enemies.length; ei++) {
        var en = enemies[ei];
        if (!en || en.dead || en.isAllyDounai || en.isSleepingFinal || en.invulnerable) continue;
        if (en.burrowState === 'underground') continue;
        if (en.bossCategory === 'easter' && en.peaceful) continue;
        if (ap.hitIds[en.uid]) continue;

        if (en.bossCategory === 'naichong' && en.segments && en.segments.length) {
          for (var si = 0; si < en.segments.length; si++) {
            var seg = en.segments[si];
            if (!seg) continue;
            var sr = (seg.radius || 44) + ap.radius;
            var sdx = seg.x - ap.x;
            var sdy = seg.y - ap.y;
            if (sdx * sdx + sdy * sdy <= sr * sr) {
              hitTarget = en;
              break;
            }
          }
          if (hitTarget) break;
        } else {
          var hr = (en.radius || 16) + ap.radius;
          var hdx = en.x - ap.x;
          var hdy = en.y - ap.y;
          if (hdx * hdx + hdy * hdy <= hr * hr) {
            hitTarget = en;
            break;
          }
        }
      }

      if (hitTarget) {
        ap.hitIds[hitTarget.uid] = true;
        var spdLen = Math.hypot(ap.vx, ap.vy) || 1;
        damageEnemy(
          hitTarget,
          ap.damage,
          false,
          (ap.vx / spdLen) * 55,
          (ap.vy / spdLen) * 55,
          0,
          elapsedSec,
          ap.x,
          ap.y,
          { fromAlly: true }
        );
        if (W) {
          W.spawnBurst(ap.x, ap.y, 5, '#7DD3FC', 110, 'dot');
          W.spawnFloatingText(hitTarget.x, hitTarget.y - (hitTarget.radius || 18), String(ap.damage), '#7DD3FC', false);
        }
        allyProjectiles.splice(i, 1);
      }
    }
  }

  function isMainStoryZodiacBoss(en) {
    return !!(en && !en.dead && en.bossCategory === 'zodiac' && !en.isRollCallMini && !en.isFinalSummon && !en.isSelfDestructSummon);
  }

  function hasAliveMainStoryBoss() {
    for (var i = 0; i < enemies.length; i++) {
      var en = enemies[i];
      if (!en || en.dead) continue;
      if (en.bossCategory === 'final' || en.bossCategory === 'mid_naige') return true;
      if (isMainStoryZodiacBoss(en)) return true;
    }
    return false;
  }

  function canSpawnLateZodiac(lateSoftTimeout) {
    var aliveLateCount = 0;
    var allTimedOut = true;
    for (var i = 0; i < enemies.length; i++) {
      var en = enemies[i];
      if (!en || en.dead) continue;
      if (en.bossCategory === 'final' || en.bossCategory === 'mid_naige') return false;
      if (isMainStoryZodiacBoss(en)) {
        if (en.cfg && en.cfg.afterMidBoss) {
          aliveLateCount++;
          if ((en.aliveElapsed || 0) < lateSoftTimeout) allTimedOut = false;
        } else {
          if ((en.aliveElapsed || 0) < lateSoftTimeout) return false;
        }
      }
    }
    if (aliveLateCount === 0) return mainBossCooldownTimer <= 0;
    return allTimedOut;
  }

  function isMainBossStalling() {
    var pacingCfg = (getCfg().DYNAMIC_PACING) || {};
    var warnSec = pacingCfg.bossStallWarnSec != null ? pacingCfg.bossStallWarnSec : 35;
    for (var i = 0; i < enemies.length; i++) {
      var en = enemies[i];
      if (isMainStoryZodiacBoss(en) && (en.aliveElapsed || 0) >= warnSec) {
        return true;
      }
    }
    return false;
  }

  function countAliveByProp(prop) {
    var c = 0;
    for (var i = 0; i < enemies.length; i++) {
      if (!enemies[i].dead && enemies[i][prop]) c++;
    }
    return c;
  }

  function countActiveProjectilesByKind(kind) {
    var c = 0;
    for (var i = 0; i < enemyProjectiles.length; i++) {
      if (enemyProjectiles[i].projKind === kind) c++;
    }
    return c;
  }

  function spawnNaigeEgg(x, y, isPhase2, isNaichongSummon) {
    var mCfg = getCfg().MID_BOSS_NAIGE || {};
    var eCfg = mCfg.egg || {};
    var eggs = countAliveByProp('isNaigeEgg');
    if (eggs >= eCfg.maxActive || eggs + countAliveByProp('isBasketballChick') >= eCfg.maxActive + mCfg.chick.maxActive) return null;

    var W = global.NaiwaWorld;
    var r = eCfg.radius || 22;
    var hp = isNaichongSummon ? Math.round(32000 * getNaichongSummonHpMult(naichong)) : eCfg.hp;
    var safe = (W && W.findSafeSpawnPos)
      ? W.findSafeSpawnPos(x, y, 28, 72, r + 4)
      : { x: x + randRange(-40, 40), y: y + randRange(-40, 40) };

    var egg = {
      uid: nextUid++,
      isBoss: false,
      bossCategory: 'minion',
      neverDespawn: true,
      isNaigeEgg: true,
      isNaichongSummon: !!isNaichongSummon,
      typeId: 'naige_egg',
      kind: 'naige_egg',
      name: '粘土大奶蛋',
      x: safe.x,
      y: safe.y,
      vx: 0,
      vy: 0,
      radius: r,
      hp: hp,
      maxHp: hp,
      speed: 0,
      damage: 0,
      weight: 99,
      knockbackResist: 1,
      facing: 1,
      animPhase: Math.random() * TWO_PI,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      hatchTimer: isPhase2 ? eCfg.phase2HatchSec : -1,
      hatchMax: eCfg.phase2HatchSec,
      dead: false
    };
    enemies.push(egg);
    if (W) W.spawnRing(egg.x, egg.y, 48, '#FDE047', 4, 0.28);
    return egg;
  }

  function spawnBasketballChick(x, y, isNaichongSummon) {
    var mCfg = getCfg().MID_BOSS_NAIGE || {};
    var cCfg = mCfg.chick || {};
    if (countAliveByProp('isBasketballChick') >= (cCfg.maxActive || 9)) return null;

    var W = global.NaiwaWorld;
    var r = cCfg.radius || 20;
    var hp = isNaichongSummon ? Math.round(58000 * getNaichongSummonHpMult(naichong)) : cCfg.hp;
    var chick = {
      uid: nextUid++,
      isBoss: false,
      bossCategory: 'minion',
      neverDespawn: true,
      isBasketballChick: true,
      isNaichongSummon: !!isNaichongSummon,
      typeId: 'basketball_chick',
      kind: 'basketball_chick',
      name: 'Q版篮球鸡仔',
      x: x,
      y: y,
      vx: 0,
      vy: 0,
      radius: r,
      hp: hp,
      maxHp: hp,
      speed: cCfg.speed || 122,
      damage: cCfg.contactDamage || 22,
      weight: 1.8,
      knockbackResist: 0.25,
      facing: 1,
      animPhase: Math.random() * TWO_PI,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      throwTimer: randRange(1.2, 2.2),
      throwAnimTimer: 0,
      _healFloatAccum: 0,
      dead: false
    };
    if (W) {
      W.resolveObstacleCollision(chick, r);
      W.spawnBurst(chick.x, chick.y, 8, '#FDE047', 120, 'dot');
    }
    enemies.push(chick);
    return chick;
  }

  function spawnMidBossNaige(player, viewRect) {
    var cfg = getCfg().MID_BOSS_NAIGE;
    if (!cfg || midBossNaigeSpawned) return null;
    var W = global.NaiwaWorld;
    var baseR = cfg.radius || 54;
    var pos = (W && W.findSafeSpawnPos && player)
      ? W.findSafeSpawnPos(player.x, player.y, 260, 360, baseR + 10)
      : { x: (player ? player.x + 300 : 3300), y: (player ? player.y - 120 : 2880) };
    var p1 = cfg.phase1 || {};
    var eCfg = cfg.egg || {};

    midBossNaige = {
      uid: nextUid++,
      isBoss: true,
      bossCategory: 'mid_naige',
      neverDespawn: true,
      typeId: 'naige',
      kind: 'naige',
      name: cfg.name || '中期大 Boss：奶鸽',
      shortName: cfg.shortName || '奶鸽',
      cfg: cfg,
      phase: 1,
      phase2TransitionTimer: 0,
      dropInTimer: 1.0,
      dropInDur: 1.0,
      invulnerable: true,
      baseRadius: baseR,
      targetRadius: baseR,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius: baseR,
      hp: cfg.hp || 64000,
      maxHp: cfg.hp || 64000,
      selfHealedTotal: 0,
      maxSelfHeal: (cfg.hp || 64000) * (((cfg.phase2 && cfg.phase2.healBossMaxTotalPct) != null) ? cfg.phase2.healBossMaxTotalPct : 0.5),
      speed: p1.speed || 126,
      damage: p1.contactDamage || 34,
      weight: 28,
      facing: 1,
      animPhase: 0,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      frenzyTimer: 0,
      jumpHeight: 520,
      state: 'chase', // 'chase' | 'dive_windup' | 'dive' | 'ult_windup'
      stateTimer: 0,
      actionDirX: 1,
      actionDirY: 0,
      castPoseTimer: 0,
      diveDrTimer: 0,
      spiralAngle: 0,
      spiralFireTimer: 0,
      spiralElapsed: 0,
      spiralReversed: false,
      timers: {
        egg: randRange(eCfg.phase1IntervalMin || 4.5, eCfg.phase1IntervalMax || 5.5),
        feather: 2.2,
        dive: 4.5,
        spiral: 4.2,
        heal: 2.4,
        ult: 8.5
      },
      dead: false
    };

    enemies.push(midBossNaige);
    midBossNaigeSpawned = true;

    // 奶鸽保留专属圣光空降：先落地 1.0s 圣光预警光柱，再优雅降临
    telegraphs.push({
      shape: 'holy_pillar',
      x: midBossNaige.x,
      y: midBossNaige.y,
      radius: baseR * 1.45,
      timer: 1.0,
      duration: 1.0,
      onComplete: null
    });

    if (W) {
      W.spawnRing(midBossNaige.x, midBossNaige.y, 260, '#FEF08A', 8, 0.55);
      if (W.spawnArenaMedkits && player) W.spawnArenaMedkits(player, 1);
    }
    if (global.NaiwaAudio && global.NaiwaAudio.playBossAlert) {
      global.NaiwaAudio.playBossAlert('final');
    }
    if (callbacks.onScreenShake) callbacks.onScreenShake(10);
    if (callbacks.onAlert) {
      callbacks.onAlert(
        '圣羽降临',
        '🕊️ 圣羽降临 · 中期大 Boss「奶鸽」来袭！',
        '清理一阶段高血量奶蛋防止半血孵化，准备迎接 90 秒高燃对决！',
        'zodiac'
      );
    }
    if (callbacks.onMidBossSpawn) callbacks.onMidBossSpawn(midBossNaige);
    return midBossNaige;
  }

  function triggerNaigePhase2(boss) {
    if (!boss || boss.phase === 2) return;
    boss.phase = 2;
    boss.state = 'chase';
    boss.stateTimer = 0;
    boss.castPoseTimer = 1.1;

    var cfg = boss.cfg || getCfg().MID_BOSS_NAIGE || {};
    var p2 = cfg.phase2 || {};
    boss.phase2TransitionTimer = cfg.phase2TransitionDur || 0.55;
    boss.targetRadius = cfg.phase2Radius || 62;
    boss.speed = p2.speed || 142;
    boss.damage = p2.contactDamage || 40;
    boss.timers.egg = randRange(cfg.egg.phase2IntervalMin, cfg.egg.phase2IntervalMax);
    boss.timers.heal = 2.5;
    boss.timers.ult = 8.5;

    var W = global.NaiwaWorld;
    if (W) {
      W.spawnRing(boss.x, boss.y, 320, '#FFFFFF', 10, 0.65);
      W.spawnRing(boss.x, boss.y, 220, '#FDE047', 7, 0.45);
      W.spawnBurst(boss.x, boss.y, 22, '#FFFBEB', 210, 'dot');
    }

    if (global.NaiwaAudio && global.NaiwaAudio.playNaigeJi) {
      global.NaiwaAudio.playNaigeJi();
    }

    // 半血觉醒瞬间，场上所有存活的奶蛋立刻破壳变成 Q 版篮球鸡仔！
    var hatched = 0;
    for (var i = 0; i < enemies.length; i++) {
      var en = enemies[i];
      if (!en.dead && en.isNaigeEgg) {
        en.dead = true;
        var ch = spawnBasketballChick(en.x, en.y, !!(en.isNaichongSummon || (boss && boss.isNaichongSummon)));
        if (ch) hatched++;
        else if (W) W.spawnBurst(en.x, en.y, 6, '#FDE047', 110, 'dot');
      }
    }

    if (callbacks.onScreenShake) callbacks.onScreenShake(14);
    if (callbacks.onAlert) {
      callbacks.onAlert(
        '二阶段觉醒',
        '✨ 圣翼觉醒 · 奶鸽展开白色天使翅膀！',
        (hatched > 0 ? ('场上 ' + hatched + ' 颗奶蛋瞬间破壳化作篮球鸡仔！') : '圣羽治疗与天使裁决启动！') + ' 快用走位压制输出！',
        'easter'
      );
    }
    if (callbacks.onMidBossPhase2) callbacks.onMidBossPhase2(boss);
  }

  function spawnFinalBoss(player, opts) {
    var fCfg = getCfg().FINAL_BOSS;
    if (!fCfg) return null;
    var spawnOpts = opts || {};

    if (finalBossSpawned) return finalBoss;
    prepPhaseActive = false;
    prepPhaseTimer = 0;
    clearTerritorySleepingState();
    var W = global.NaiwaWorld;

    var baseR = fCfg.radius || 96;
    var pos = spawnOpts.pos || getOffscreenBossSpawnPos(player, spawnOpts.viewRect, baseR);

    finalBoss = {
      uid: nextUid++,
      isBoss: true,
      bossCategory: 'final',
      neverDespawn: true,
      typeId: 'naiwa',
      kind: 'naiwa',
      name: fCfg.name || '终极 Boss：大笑奶蛙',
      shortName: '大笑奶蛙',
      cfg: fCfg,
      phase: 1,
      phase2TransitionTimer: 0,
      p1ElapsedTimer: 0,
      fusionCount: 0,
      postFusionElapsed: 0,
      fullFusionElapsed: 0,
      fullFusionStacks: 0,
      horseKnockbackCd: 0,
      sheepAbsorbFlashTimer: 0,
      rage: 0,
      rageMax: 100,
      crazyLaughTimer: 0,
      crazyLaughPulseTimer: 0,
      baseRadius: baseR,
      targetRadius: baseR,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius: baseR,
      hp: fCfg.hp,
      maxHp: fCfg.hp,
      speed: fCfg.phase1.speed,
      damage: fCfg.phase1.contactDamage,
      weight: 45,
      facing: 1,
      animPhase: 0,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      frenzyTimer: 0,
      invulnerable: false,
      entryGraceTimer: spawnOpts.earlyProvoked ? 0 : 1.2,
      spawnGraceMax: 3.2,
      enteredScreen: false,
      fakeDeathTime: 0,
      stanceTime: 0,
      stancePose: 'rise',
      stancePoseTime: 0,
      reviveSubState: 'none',
      reviveSubTimer: 0,
      laughCyclePhase: 0,
      laughCycleTimer: 0,
      laughTimer: 1.8,
      jumpHeight: 0,
      state: 'chase', // 'chase' | 'belly_windup' | 'belly_bounce' | 'leap_windup' | 'leap' | 'vortex' | 'fake_death' | 'revive_stance' | 'palm_windup' | 'palm_dash'
      stateTimer: 0,
      activeMoveSkill: '',
      bounceDirX: 1,
      bounceDirY: 0,
      bouncesLeft: 0,
      leapStartX: 0,
      leapStartY: 0,
      leapTargetX: 0,
      leapTargetY: 0,
      leapDuration: 0.62,
      zodiacRollIndex: 0,
      zodiacEmpowered: {},
      zodiacAbsorbStacks: 0,
      zodiacAbsorbDmgMult: 1,
      zodiacAbsorbSpdMult: 1,
      passiveSheepHits: [],
      passiveSheepCd: 0,
      passiveSheepActive: false,
      sheepShieldAbsorbed: 0,
      hornShieldTimer: 0,
      shieldAngle: 0,
      _sheepBlockEmpowered: false,
      p1VanguardTriggered: {},
      soulResonanceRounds: 0,
      lastFusionBonusTier: 0,
      ratStepTimer: 0,
      activeMoveEmpowered: false,
      horseDashRageMult: 1,
      hoofFireTimer: 0,
      pigTrailTimer: 0,
      milkArmor: null,
      concurrentCooldown: 1.35,
      concurrentToggle: 0,
      lastSkillBatch: [],
      pendingSkills: [],
      rearZodiacQueue: [],
      rearZodiacTimer: 0,
      aimAngle: 0,
      activeConcurrentNames: [],
      timers: {
        laughWave: 2.2,
        bellyBounce: 5.0,
        rockfall: 3.8,
        acidRain: 2.4,
        vortex: 6.2,
        frogSwarm: 3.4,
        zodiacRollCall: 10.0,
        frenzyWave: 0.4,
        palmDash: 4.5,
        laughBarrage: 2.6
      },
      dead: false
    };

    enemies.push(finalBoss);
    finalBossSpawned = true;
    finalBoss.arrivalEnragedEasters = 0;
    for (var ei = 0; ei < enemies.length; ei++) {
      var en = enemies[ei];
      if (en.dead || en.bossCategory !== 'easter' || en.isAllyDounai) continue;
      en.roosterEggLocked = false;
      en.forcedGlobalChase = true;
      en.aggro = true;
      if (enrageEasterBoss(en, true)) finalBoss.arrivalEnragedEasters++;
    }

    // 终极决战开始立刻在场地四周补给 2 个血包，并切换为 3 倍刷新率
    if (W && W.spawnArenaMedkits && player) {
      W.spawnArenaMedkits(player, 2);
    }

    if (global.NaiwaAudio) {
      if (global.NaiwaAudio.playBossAlert) global.NaiwaAudio.playBossAlert(spawnOpts.earlyProvoked ? 'rage' : 'final');
      if (global.NaiwaAudio.playNaiwaLaugh) global.NaiwaAudio.playNaiwaLaugh(spawnOpts.earlyProvoked ? 2 : 1);
    }
    if (W) W.spawnRing(finalBoss.x, finalBoss.y, 420, spawnOpts.earlyProvoked ? '#FF2A5F' : '#FFD447', 11, 0.75);
    if (callbacks.onScreenShake) callbacks.onScreenShake(spawnOpts.earlyProvoked ? 24 : 12);
    if (!spawnOpts.silentAlert && callbacks.onAlert) {
      callbacks.onAlert('终极试炼', '终极 Boss：大笑奶蛙降临！', '大笑奶蛙精通全 12 生肖绝技并支持多技能并发！战场血包补给提升至 3 倍！', 'final');
    }
    var zodiacs = getCfg().ZODIAC_BOSSES || [];
    finalBoss.arrivalZodiacs = 0;
    for (var i = 0; i < zodiacs.length; i++) {
      if (spawnedZodiacMap[zodiacs[i].id]) continue;
      spawnZodiacBoss(zodiacs[i], player, spawnOpts.viewRect || lastViewRect, {
        preferredSide: ['left', 'right', 'top', 'bottom'][i % 4],
        silent: true
      });
      finalBoss.arrivalZodiacs++;
    }
    if (callbacks.onFinalBossSpawn) callbacks.onFinalBossSpawn(finalBoss);

    return finalBoss;
  }

  function triggerEarlyProvocation(player, viewRect, elapsedSec, initialHitDmg) {
    if (finalBossSpawned || earlyProvoked) return null;
    earlyProvoked = true;

    var W = global.NaiwaWorld;
    var terr = W && W.getBossTerritory ? W.getBossTerritory() : null;
    var spawnPos = terr
      ? { x: terr.bossX, y: terr.bossY }
      : (player ? { x: player.x + 260, y: player.y - 160 } : { x: 4950, y: 1050 });

    // 1) 立刻苏醒大笑奶蛙，进入一阶段全力开战
    var boss = spawnFinalBoss(player, {
      pos: spawnPos,
      viewRect: viewRect,
      earlyProvoked: true,
      silentAlert: true
    });

    if (boss && initialHitDmg && initialHitDmg > 0) {
      boss.hp = Math.max(1, boss.hp - initialHitDmg);
      boss.hitFlash = 0.16;
    }

    var summonedZodiacCount = boss ? boss.arrivalZodiacs : 0;

    var enragedEasterCount = boss ? boss.arrivalEnragedEasters : 0;

    // 4) 全屏红光警报与剧烈震屏回调
    if (W && boss) {
      W.spawnBurst(boss.x, boss.y, 32, '#FF2A5F', 280, 'dot');
      W.spawnFloatingText(boss.x, boss.y - boss.radius - 20, '⚠️ 禁地暴走 · 全军出击！', '#FF2A5F', true);
    }
    if (callbacks.onEarlyProvocation) {
      callbacks.onEarlyProvocation(boss, summonedZodiacCount, enragedEasterCount);
    } else if (callbacks.onAlert) {
      callbacks.onAlert(
        '⚠️ 禁地暴走',
        '提前惊醒大笑奶蛙！全图 Boss 总攻！',
        '剩余 ' + summonedZodiacCount + ' 位生肖 Boss 瞬间降临，' + enragedEasterCount + ' 位彩蛋 Boss 强制敌对追杀！',
        'rage'
      );
    }
    return boss;
  }

  function queueRearZodiacs(boss, count, explosive) {
    var zodiacs = getCfg().ZODIAC_BOSSES;
    for (var i = 0; i < count; i++) {
      var id = ZODIAC_ROLL_CALL_ORDER[boss.zodiacRollIndex % ZODIAC_ROLL_CALL_ORDER.length];
      boss.zodiacRollIndex++;
      var cfg = zodiacs.find(function (entry) { return entry.id === id; });
      if (cfg) boss.rearZodiacQueue.push({ cfg: cfg, explosive: !!explosive });
    }
  }

  function updateRearZodiacs(boss, dt, player) {
    if (!boss.rearZodiacQueue.length) {
      boss.rearZodiacTimer = 0;
      return;
    }
    boss.rearZodiacTimer -= dt;
    if (boss.rearZodiacTimer > 0) return;
    boss.rearZodiacTimer += boss.cfg.rearZodiacInterval;
    var call = boss.rearZodiacQueue.shift();
    var cfg = call.cfg;
    var W = global.NaiwaWorld;
    var angle = boss.aimAngle + Math.PI;
    var radius = cfg.radius * 0.87;
    var x = boss.x + Math.cos(angle) * (boss.radius + radius * 0.25);
    var y = boss.y + Math.sin(angle) * (boss.radius + radius * 0.25);
    var baseSummonHp = Math.min(340000, Math.max(72000, cfg.hp * 1.65));
    var postFusionHpMult = (boss.phase === 3 && (boss.fusionCount || 0) >= 1)
      ? Math.min(2.0, 1 + ((boss.postFusionElapsed || 0) / 12) * 0.12)
      : 1.0;
    var guard = spawnZodiacBoss(cfg, player, null, {
      pos: { x: x, y: y },
      radius: radius,
      hp: Math.round(baseSummonHp * postFusionHpMult),
      damage: Math.max(46, Math.round(cfg.damage * 1.24)),
      speed: cfg.speed * 1.09,
      isRollCallMini: true,
      isFinalSummon: true,
      isSelfDestructSummon: !!call.explosive,
      silent: true,
      skipGrace: true
    });
    if (call.explosive) armSummonedZodiac(guard, boss.cfg.trueForm);
    guard.rearEntryTimer = 0.65;
    guard.rearEntryAngle = angle + (guard.uid % 2 ? -0.38 : 0.38);
    if (W) {
      W.resolveObstacleCollision(guard, radius);
      W.spawnBurst(guard.x, guard.y, 8, '#DDBD87', 125, 'dot');
    }
    return guard;
  }

  function countRollCallZodiacs() {
    var count = 0;
    for (var i = 0; i < enemies.length; i++) {
      if (!enemies[i].dead && enemies[i].isRollCallMini) count++;
    }
    return count;
  }

  /* ========================================================================
     3. 伤害结算、击杀掉落与清屏炸弹
     ======================================================================== */
  function spawnBrotherBoss(brotherId, player, viewRect, preferredSide) {
    var bMap = getCfg().BROTHER_BOSSES || {};
    var bCfg = bMap[brotherId];
    if (!bCfg) return null;
    var r = bCfg.radius || 58;
    var pos = getOffscreenBossSpawnPos(player, viewRect, r, preferredSide);
    var boss = {
      uid: nextUid++,
      isBoss: true,
      bossCategory: 'brother',
      brotherId: brotherId,
      neverDespawn: true,
      typeId: brotherId,
      kind: brotherId,
      name: bCfg.name,
      shortName: bCfg.shortName,
      cfg: bCfg,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius: r,
      hp: bCfg.hp,
      maxHp: bCfg.hp,
      speed: bCfg.speed,
      damage: bCfg.contactDamage,
      weight: 30,
      facing: (player && pos.x > player.x) ? -1 : 1,
      animPhase: Math.random() * TWO_PI,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      frenzyTimer: 0,
      invulnerable: false,
      entryGraceTimer: 1.2,
      spawnGraceMax: 3.2,
      enteredScreen: false,
      jumpHeight: 0,
      state: 'chase',
      stateTimer: 0,
      actionDirX: 1,
      actionDirY: 0,
      comboLeft: 0,
      slamWavesLeft: 0,
      slamWaveTimer: 0,
      hopCountLeft: 0,
      hopStartX: pos.x,
      hopStartY: pos.y,
      hopTargetX: pos.x,
      hopTargetY: pos.y,
      hopDuration: 0.56,
      landingSquashTimer: 0,
      timers: {
        skill1: 2.2,
        skill2: 4.5,
        skill3: 6.4,
        sonic: 3.2
      },
      dead: false
    };
    enemies.push(boss);
    return boss;
  }

  function triggerFinalBossFakeDeath(boss, player) {
    if (!boss || trueFightState !== 'none') return;
    var W = global.NaiwaWorld;
    var fCfg = boss.cfg || getCfg().FINAL_BOSS || {};
    var tf = fCfg.trueForm || {};

    trueFightState = 'fake_death';
    trueFightTimer = 0;
    fakeGlitchTriggered = false;
    stanceStep = 0;

    boss.hp = 1;
    boss.invulnerable = true;
    boss.state = 'fake_death';
    boss.stateTimer = 0;
    boss.vx = 0;
    boss.vy = 0;
    boss.fallHeight = boss.jumpHeight;
    boss.fallMovePose = boss.movePose || 0;
    boss.fallDirection = boss.poseDirection || 0;
    boss.jumpHeight = 0;
    boss.crazyLaughTimer = 0;
    boss.pendingSkills = [];
    boss.activeConcurrentNames = [];
    boss.rearZodiacQueue.length = 0;
    boss.laughTimer = 0;
    boss.fallBend = boss.poseBend || 0;
    boss.fallRadius = boss.radius;
    boss.fakeDeathTime = 0;
    boss.reviveSubState = 'none';
    boss.reviveSubTimer = 0;
    boss.laughCycleTimer = 0;
    boss.trueStaffTimer = 0;

    // 瞬间清空所有敌方危险物，并清除普通小怪与点名分身营造“假胜利”假象
    enemyProjectiles.length = 0;
    sonicWaves.length = 0;
    telegraphs.length = 0;
    acidPools.length = 0;
    vortexes.length = 0;
    fartClouds.length = 0;
    slowPits.length = 0;
    kingWaves.length = 0;
    dragonBeams.length = 0;
    sheepMirrors.length = 0;
    littleNaiwas.length = 0;
    for (var i = enemies.length - 1; i >= 0; i--) {
      var en = enemies[i];
      if (!en || en === boss) continue;
      if (!en.isBoss || en.isRollCallMini) {
        en.dead = true;
        enemies.splice(i, 1);
      }
    }

    if (global.NaiwaAudio) {
      if (global.NaiwaAudio.stopFinaleLaugh) global.NaiwaAudio.stopFinaleLaugh();
      if (global.NaiwaAudio.playFakeVictoryFanfare) global.NaiwaAudio.playFakeVictoryFanfare();
    }

    // 飘落彩带粒子 + 四周刷新 3 个急救血包 + 主角开心庆祝 8 秒
    if (W) {
      var colors = ['#FDE047', '#F472B6', '#38BDF8', '#4ADE80'];
      for (var ci = 0; ci < 4; ci++) {
        W.spawnBurst(boss.x + randRange(-80, 80), boss.y + randRange(-60, 60), 8, colors[ci], 190, 'dot');
        if (player) W.spawnBurst(player.x + randRange(-70, 70), player.y - 40, 6, colors[ci], 150, 'dot');
      }
      if (W.spawnArenaMedkits && player) {
        W.spawnArenaMedkits(player, 3);
      }
      W.spawnFloatingText(boss.x, boss.y - boss.radius - 10, '😵 晕倒了？！', '#FEF08A', true);
    }

    if (player) {
      player.fakeCelebrateTimer = tf.fakeCelebrateDuration || 8.0;
    }

    if (callbacks.onFakeDeathStart) callbacks.onFakeDeathStart(boss);
  }

  function reflectPlayerDamage(enemy, reflect, x, y, isNaichong, useSharedSigmaCd) {
    var S = global.NaiwaSkills;
    var player = S && S.getPlayer();
    if (!player || player.dead) return;
    if (useSharedSigmaCd) {
      if (sigmaSharedReflectCooldown > 0) return;
    } else if (enemy.reflectHitCooldown > 0) {
      return;
    }
    var icd = reflect && reflect.icd != null ? reflect.icd : 0.35;
    var damage = clamp(Math.round(player.maxHp * reflect.pctMaxHp), reflect.minDmg, reflect.maxDmg);
    enemy.reflectHitCooldown = icd;
    enemy.reflectFlashTimer = 0.25;
    if (useSharedSigmaCd) {
      sigmaSharedReflectCooldown = icd;
      if (enemy.sigmaReflectSource && !enemy.sigmaReflectSource.dead) {
        enemy.sigmaReflectSource.reflectHitCooldown = icd;
        enemy.sigmaReflectSource.reflectFlashTimer = 0.25;
      }
    }
    var reflectOwner = isNaichong
      ? (getEnemyKillerName(enemy) || '奶虫')
      : ((useSharedSigmaCd && enemy.sigmaReflectSource) ? '西格玛奶' : (getEnemyKillerName(enemy) || '西格玛奶'));
    var reflectSkill = isNaichong
      ? '无敌反伤'
      : ((useSharedSigmaCd && enemy.sigmaReflectSource) ? '反伤光环' : '护体反伤');
    var hit = S.damagePlayer(damage, x, y, enemies, makeDamageOpts(reflectOwner, reflectSkill, { pierceDrRatio: reflect.pierceDrRatio, isReflect: true, bypassInvuln: true }));

    var W = global.NaiwaWorld;
    if (W && hit) {
      W.spawnFloatingText(x, y - (enemy.radius || 20) - 14, isNaichong ? '🛡️无敌反伤' : '🪞 反伤', '#E879F9', true);
    }
  }

  // 噩梦版奶鼠狂暴静态距离标尺：固定护体小汤圆（orbit_blade）Lv.1 基础环绕半径 84px（绝不运行时动态读取）
  var NAISHU_REF_RADIUS = 84;
  var NAISHU_RAGE_HP_THRESHOLD = 0.16;
  var NAISHU_RAGE_MIN_CD = 0.5;

  function ensureNaishuRageState(boss) {
    if (!boss) return null;
    if (typeof boss._naishuDamageAccum !== 'number' || !Number.isFinite(boss._naishuDamageAccum)) {
      boss._naishuDamageAccum = 0;
    }
    if (typeof boss._naishuRageCd !== 'number' || !Number.isFinite(boss._naishuRageCd)) {
      boss._naishuRageCd = 0;
    }
    if (typeof boss._naishuRageTimer !== 'number' || !Number.isFinite(boss._naishuRageTimer)) {
      boss._naishuRageTimer = 0;
    }
    if (typeof boss._naishuRageDuration !== 'number' || !Number.isFinite(boss._naishuRageDuration)) {
      boss._naishuRageDuration = 0;
    }
    if (!boss._naishuRage) {
      boss._naishuRage = { active: false, level: 0, triggerLevel: 0, dr: 0, speedMult: 1, nextHitMult: 1, cdMult: 1, dRatio: 0 };
    }
    return boss._naishuRage;
  }

  function calcNaishuDistanceRatio(boss, player) {
    if (!boss || !player || !Number.isFinite(player.x) || !Number.isFinite(player.y)) return 1.0;
    return Math.hypot(player.x - boss.x, player.y - boss.y) / NAISHU_REF_RADIUS;
  }

  function calcNaishuDr(dRatio) {
    var ratio = Number.isFinite(dRatio) ? Math.max(0, dRatio) : 0;
    // 免伤锚点：1.0R 约 10%；2.0R 约 80%；> 2.0R 平滑上升并钳制在 0.95 以内（统一按玩家距离计算，不偏心年糕）
    var dr = 0;
    if (ratio <= 1) {
      dr = 0.10 * ratio;
    } else if (ratio <= 2) {
      dr = 0.10 + (0.80 - 0.10) * Math.pow(ratio - 1, 1.15);
    } else {
      var extraRatio = Math.min(4, ratio - 2);
      var extGain = 0.15 * (1 - Math.exp(-extraRatio * 1.15));
      dr = 0.80 + extGain;
    }
    return clamp(dr, 0, 0.95);
  }

  function calcNaishuRageDuration(dRatio) {
    // 狂暴时长平滑插值：1.0R -> 1.4s、2.0R -> 2.2s、>=3.5R -> 3.2s
    var r = clamp(Number.isFinite(dRatio) ? dRatio : 1.0, 1.0, 3.5);
    if (r <= 2.0) {
      return 1.4 + (r - 1.0) * (2.2 - 1.4);
    }
    return 2.2 + ((r - 2.0) / 1.5) * (3.2 - 2.2);
  }

  function calcNaishuRageBaseCd(dRatio) {
    // 狂暴结束后基础冷却：1.0R -> 3.2s、2.0R -> 2.0s、>=3.5R -> 1.0s
    var r = clamp(Number.isFinite(dRatio) ? dRatio : 1.0, 1.0, 3.5);
    if (r <= 2.0) {
      return 3.2 + (r - 1.0) * (2.0 - 3.2);
    }
    return 2.0 + ((r - 2.0) / 1.5) * (1.0 - 2.0);
  }

  function refreshNaishuActiveRage(boss, player) {
    var rage = ensureNaishuRageState(boss);
    if (!rage || !rage.active || boss.typeId !== 'horse' || boss.dead) return rage;
    var dRatio = player ? calcNaishuDistanceRatio(boss, player) : (rage.dRatio || 1.0);
    var dr = calcNaishuDr(dRatio);
    var liveLevel = clamp((dRatio - 0.85) / 1.65, 0, 1);
    var effLevel = Math.max(rage.triggerLevel || 0, liveLevel);
    var speedMult = 1 + 4.2 * Math.pow(effLevel, 1.35);
    var nextHitMult = 1 + 4.0 * Math.pow(effLevel, 1.45);
    var cdSpan = clamp((dRatio - 1) / 2.0, 0, 1);
    var cdMult = clamp(1 - 0.75 * Math.pow(cdSpan, 1.15), 0.25, 1.0);
    rage.dRatio = dRatio;
    rage.dr = dr;
    rage.level = effLevel;
    rage.speedMult = speedMult;
    rage.nextHitMult = nextHitMult;
    rage.peakNextHitMult = Math.max(rage.peakNextHitMult || 1, nextHitMult);
    rage.peakLevel = Math.max(rage.peakLevel || 0, effLevel);
    rage.cdMult = cdMult;
    return rage;
  }

  function activateNaishuDamageRage(boss, player) {
    if (!boss || boss.typeId !== 'horse' || boss.dead) return null;
    var rage = ensureNaishuRageState(boss);
    var dRatio = calcNaishuDistanceRatio(boss, player);
    var triggerLevel = clamp((dRatio - 0.85) / 1.65, 0, 1);
    rage.active = true;
    rage.triggerLevel = triggerLevel;
    rage.dRatio = dRatio;
    rage.peakNextHitMult = 1;
    rage.peakLevel = 0;
    boss._naishuRageTimer = 0;
    boss._naishuRageDuration = calcNaishuRageDuration(dRatio);
    refreshNaishuActiveRage(boss, player);
    rage.peakNextHitMult = Math.max(rage.peakNextHitMult || 1, rage.nextHitMult || 1);
    rage.peakLevel = Math.max(rage.peakLevel || 0, rage.level || 0);
    clearEnemySlows(boss);
    var W = global.NaiwaWorld;
    if (W) {
      W.spawnRing(boss.x, boss.y, (boss.radius || 29) * 2.1, '#FB7185', 4, 0.30);
      W.spawnFloatingText(boss.x, boss.y - (boss.radius || 29) - 14, '⚡ 奶马狂暴！', '#FB7185', true);
    }
    return rage;
  }

  function getNaishuNextCooldown(boss, player, baseCd) {
    var fallbackCd = (typeof baseCd === 'number' && Number.isFinite(baseCd) && baseCd > 0) ? baseCd : 3.5;
    if (!boss || boss.typeId !== 'horse') return fallbackCd;
    var rage = boss._naishuRage;
    var mult = (rage && rage.active && typeof rage.cdMult === 'number') ? rage.cdMult : 1.0;
    return Math.max(NAISHU_RAGE_MIN_CD, fallbackCd * clamp(mult, 0.25, 1.0));
  }

  function disarmNaishuDistanceRage(boss, player) {
    if (!boss || boss.typeId !== 'horse') return;
    var rage = ensureNaishuRageState(boss);
    var endRatio = player ? calcNaishuDistanceRatio(boss, player) : (rage.dRatio || 1.0);
    var baseCd = calcNaishuRageBaseCd(endRatio);
    var frenzyFreq = (boss.frenzyTimer || 0) > 0 ? 1.30 : 1.0;
    var cd = baseCd / frenzyFreq;
    boss._naishuRageTimer = 0;
    boss._naishuRageDuration = 0;
    boss._naishuDamageAccum = 0;
    // 噩梦版防无缝铁锁：最终写入冷却前强制 Math.max(0.5, cd) 兜底
    boss._naishuRageCd = Math.max(NAISHU_RAGE_MIN_CD, cd);
    rage.active = false;
    rage.level = 0;
    rage.triggerLevel = 0;
    rage.dr = 0;
    rage.speedMult = 1;
    rage.nextHitMult = 1;
    rage.peakNextHitMult = 0;
    rage.peakLevel = 0;
    rage.cdMult = 1;
    rage.dRatio = 0;
  }

  function initMilkArmor(boss, armorCfg) {
    if (!boss || !armorCfg) return null;
    var maxArmor = Math.max(armorCfg.minHp || 100000, Math.round((boss.maxHp || 500000) * (armorCfg.hpRatio || 0.14)));
    boss.milkArmor = {
      active: true,
      hp: maxArmor,
      maxHp: maxArmor,
      dr: armorCfg.dr != null ? armorCfg.dr : 0.25,
      weakTimer: 0,
      weakDuration: armorCfg.weakDuration || 3.5,
      weakDmgMult: armorCfg.weakDmgMult || 1.50,
      regenTimer: 0,
      regenDelay: armorCfg.regenDelay || 18.0
    };
    return boss.milkArmor;
  }

  function updateMilkArmor(boss, dt) {
    if (!boss || boss.dead || !boss.milkArmor) return;
    var ma = boss.milkArmor;
    if (ma.weakTimer > 0) {
      ma.weakTimer = Math.max(0, ma.weakTimer - dt);
    }
    if (!ma.active && ma.regenTimer > 0) {
      ma.regenTimer = Math.max(0, ma.regenTimer - dt);
      if (ma.regenTimer <= 0) {
        ma.active = true;
        ma.hp = ma.maxHp;
        var W = global.NaiwaWorld;
        if (W) {
          W.spawnRing(boss.x, boss.y, (boss.radius || 90) * 2.1, '#FEF08A', 7, 0.48);
          W.spawnFloatingText(boss.x, boss.y - (boss.radius || 90) - 18, '🛡️ 顽固奶皮再生！', '#FEF08A', true);
        }
      }
    }
  }

  function damageEnemy(enemy, dmg, isCrit, kbX, kbY, slowRatio, elapsedSec, srcX, srcY, dmgOpts) {
    if (!enemy || enemy.dead || enemy.isAllyDounai || !Number.isFinite(dmg) || dmg <= 0) return false;

    // 奶虫分段受击代理：任意一节命中均导向本体，并附带按技能分槽防多节瞬秒保护
    var hitSegIndex = -1;
    var hitSegObj = null;
    if ((enemy.isNaichongSegment || enemy.isNaichongSegmentProxy) && enemy.parentNaichong) {
      hitSegIndex = enemy.segmentIndex != null ? enemy.segmentIndex : 1;
      hitSegObj = enemy;
      enemy = enemy.parentNaichong;
    } else if (enemy.bossCategory === 'naichong') {
      hitSegIndex = 0;
    }
    if (!enemy || enemy.dead) return false;

    // 奶虫无敌冲锋期间免伤，头部和身体共用反伤冷却。
    if (enemy.bossCategory === 'naichong' && enemy.naichongInvulnReflect) {
      enemy._lastActualDamage = 0;
      if (enemy.burrowState !== 'underground' && dmg > 0) {
        reflectPlayerDamage(enemy, enemy.cfg.skills.carapace_reflect_dash.reflect,
          hitSegObj ? hitSegObj.x : enemy.x, hitSegObj ? hitSegObj.y : enemy.y, true);
      }
      return false;
    }

    // 小奶毒虫冲刺期间短暂无敌（无反伤）
    if (enemy.isPoisonWorm && (enemy.wormInvulnTimer || 0) > 0) {
      enemy._lastActualDamage = 0;
      var WInv = global.NaiwaWorld;
      if (WInv && !(enemy._invTextCd > 0)) {
        enemy._invTextCd = 0.45;
        WInv.spawnFloatingText(enemy.x, enemy.y - (enemy.radius || 17) - 8, '✨无敌', '#FEF08A', false);
      }
      return false;
    }

    if (enemy.invulnerable || (enemy.splitInvulnTimer || 0) > 0) {
      enemy._lastActualDamage = 0;
      return false;
    }
    if (enemy.bossCategory === 'naichong') {
      if (enemy.burrowState === 'underground') return false;
      if (!(dmgOpts && dmgOpts.segChecked)) {
        var ncCfg = enemy.cfg || getCfg().NAICHONG || {};
        var win = ncCfg.multiSegmentWindow != null ? ncCfg.multiSegmentWindow : 0.075;
        var nowT = typeof elapsedSec === 'number' ? elapsedSec : hazardVisualTime;
        var skKey = (dmgOpts && dmgOpts.skillId)
          ? String(dmgOpts.skillId)
          : ((dmgOpts && dmgOpts.fromAlly) ? 'ally_dounai' : 'direct');
        if (!enemy._segHitCooldowns) enemy._segHitCooldowns = {};
        var prevSegT = enemy._segHitCooldowns[skKey];
        if (prevSegT != null && (nowT - prevSegT) < win) {
          enemy._lastActualDamage = 0;
          return false;
        }
        enemy._segHitCooldowns[skKey] = nowT;
      }
      if (enemy.segments && enemy.segments[hitSegIndex]) {
        enemy.segments[hitSegIndex].hitFlash = 0.14;
      }
    }

    // 玩家攻击命中领地中央沉睡的大笑奶蛙 -> 立刻触发提前踢馆全图暴走！
    if (enemy.isSleepingFinal) {
      var player = global.NaiwaSkills && global.NaiwaSkills.getPlayer ? global.NaiwaSkills.getPlayer() : null;
      triggerEarlyProvocation(player, null, elapsedSec || 0, dmg);
      return false;
    }

    // 中立彩蛋 Boss 一旦受到玩家任何伤害（aggroOnHit），立即转为敌对高危反击状态！
    if (enemy.bossCategory === 'easter' && enemy.peaceful && enemy.cfg && enemy.cfg.aggroOnHit) {
      enrageEasterBoss(enemy, false);
    }

    // 奶羊正面角盾（92% 免伤）；绕背或侧击仍能增伤。
    var actualDmg = dmg;
    var W = global.NaiwaWorld;
    if ((enemy.hornShieldTimer || 0) > 0) {
      var pRef = global.NaiwaSkills && global.NaiwaSkills.getPlayer ? global.NaiwaSkills.getPlayer() : null;
      var ax = srcX != null ? srcX : (pRef ? pRef.x : enemy.x);
      var ay = srcY != null ? srcY : (pRef ? pRef.y : enemy.y);
      var atkAngle = Math.atan2(ay - enemy.y, ax - enemy.x);
      var diff = Math.abs(Math.atan2(Math.sin(atkAngle - (enemy.shieldAngle || 0)), Math.cos(atkAngle - (enemy.shieldAngle || 0))));
      if (diff <= 1.047) {
        var shieldRed = (enemy.cfg && enemy.cfg.shieldReduction != null) ? enemy.cfg.shieldReduction : 0.92;
        actualDmg = Math.max(1, Math.round(dmg * (1 - shieldRed)));
        var blockedDmg = Math.max(0, dmg - actualDmg);
        if ((enemy.typeId === 'sheep' || enemy.bossCategory === 'final') && blockedDmg > 0) {
          enemy.sheepShieldAbsorbed = (enemy.sheepShieldAbsorbed || 0) + blockedDmg;
          enemy.sheepAbsorbFlashTimer = 0.35;
        }
        if (W && Math.random() < 0.35) {
          var isFinalShield = enemy.bossCategory === 'final';
          W.spawnBurst(enemy.x + Math.cos(atkAngle) * enemy.radius, enemy.y + Math.sin(atkAngle) * enemy.radius, 3, isFinalShield ? '#C084FC' : '#E2E8F0', 140, 'dot');
          W.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 10, isFinalShield ? '🛡️紫羊格挡' : '🛡️角盾', isFinalShield ? '#E879F9' : '#CBD5E1', false);
        }
      } else if (enemy.typeId === 'sheep') {
        actualDmg = Math.round(dmg * 1.20);
      }
    }

    // 奶马冲刺减伤（sprintDrTimer > 0）与狂暴距离减伤（_naishuRage.active）：取 Math.max 只结算一次，绝不连乘
    var pHorse = null;
    var horseRageState = null;
    var sprintDrVal = 0;
    if ((enemy.sprintDrTimer || 0) > 0) {
      sprintDrVal = enemy.sprintDamageReduction != null
        ? enemy.sprintDamageReduction
        : ((enemy.cfg && enemy.cfg.sprintDamageReduction != null) ? enemy.cfg.sprintDamageReduction : 0.90);
    }
    var curNaishuDr = 0;
    if (enemy.typeId === 'horse' && actualDmg > 0) {
      pHorse = global.NaiwaSkills && global.NaiwaSkills.getPlayer ? global.NaiwaSkills.getPlayer() : null;
      if (!enemy._engaged) enemy._engaged = true;
      horseRageState = ensureNaishuRageState(enemy);
      if (horseRageState && horseRageState.active) {
        refreshNaishuActiveRage(enemy, pHorse);
        curNaishuDr = Math.min(0.95, Math.max(0, horseRageState.dr || 0));
      }
    }
    var bestHorseDr = Math.max(sprintDrVal, curNaishuDr);
    if (bestHorseDr > 0 && actualDmg > 0) {
      actualDmg = Math.max(1, Math.round(actualDmg * (1 - bestHorseDr)));
      if (W && Math.random() < 0.25) {
        W.spawnBurst(enemy.x, enemy.y, 2, curNaishuDr > sprintDrVal ? '#FB7185' : '#FDE047', 115, 'dot');
      }
    }

    // 奶猪翻滚铁甲 / 奶龙吐息龙鳞 / 奶鸽俯冲减伤
    if ((enemy.rollDrTimer || 0) > 0 && actualDmg > 0) {
      var rdr = enemy.rollDamageReduction != null ? enemy.rollDamageReduction : 0.60;
      actualDmg = Math.max(1, Math.round(actualDmg * (1 - rdr)));
    }
    if ((enemy.breathDrTimer || 0) > 0 && actualDmg > 0) {
      var bdr = enemy.breathDamageReduction != null ? enemy.breathDamageReduction : 0.50;
      actualDmg = Math.max(1, Math.round(actualDmg * (1 - bdr)));
    }
    if ((enemy.diveDrTimer || 0) > 0 && actualDmg > 0) {
      var ddr = enemy.diveDamageReduction != null ? enemy.diveDamageReduction : 0.35;
      actualDmg = Math.max(1, Math.round(actualDmg * (1 - ddr)));
    }

    // 顽固奶皮护甲：减伤并吸收护甲耐久，破甲触发 3.5s 1.5x 易伤窗口
    if (enemy.milkArmor && actualDmg > 0) {
      var ma = enemy.milkArmor;
      if (ma.weakTimer > 0) {
        actualDmg = Math.round(actualDmg * (ma.weakDmgMult || 1.50));
      } else if (ma.active && ma.hp > 0) {
        actualDmg = Math.max(1, Math.round(actualDmg * (1 - (ma.dr || 0.25))));
        ma.hp -= actualDmg;
        if (ma.hp <= 0) {
          ma.hp = 0;
          ma.active = false;
          ma.weakTimer = ma.weakDuration || 3.5;
          ma.regenTimer = ma.regenDelay || 18.0;
          if (W) {
            W.spawnRing(enemy.x, enemy.y, (enemy.radius || 96) * 2.5, '#FEF08A', 9, 0.52);
            W.spawnBurst(enemy.x, enemy.y, 22, '#FFFBEB', 250, 'dot');
            W.spawnFloatingText(enemy.x, enemy.y - (enemy.radius || 96) - 20, '💥 破甲！易伤 +50% (3.5s)', '#FDE047', true);
          }
          if (callbacks.onScreenShake) callbacks.onScreenShake(10);
        }
      }
    }

    // 西格玛奶反甲期间 75% 减伤（防硬灌秒杀）
    if ((enemy.typeId === 'sigmanai' || enemy.typeId === 'sigma_nai') && (enemy.reflectTimer || 0) > 0 && actualDmg > 0) {
      var sigmaReflectDr = (enemy.cfg && enemy.cfg.reflectDr != null) ? enemy.cfg.reflectDr : 0.75;
      actualDmg = Math.max(1, Math.round(actualDmg * (1 - sigmaReflectDr)));
    }

    if (runStats) {
      var damageDealt = Math.min(enemy.hp, actualDmg);
      runStats.totalDamageDealt += damageDealt;
      runStats.maxSingleHit = Math.max(runStats.maxSingleHit, damageDealt);
    }
    enemy.hp -= actualDmg;
    enemy._lastActualDamage = actualDmg;
    enemy.hitFlash = 0.12;
    if (enemy.typeId === 'horse' && enemy.hp > 0) {
      if (actualDmg > 0) {
        if (!horseRageState) horseRageState = ensureNaishuRageState(enemy);
        if (horseRageState && !horseRageState.active && (enemy._naishuRageCd || 0) <= 0) {
          enemy._naishuDamageAccum += actualDmg;
          var naishuTriggerHp = Math.max(1, (enemy.maxHp || 1) * NAISHU_RAGE_HP_THRESHOLD);
          if (enemy._naishuDamageAccum >= naishuTriggerHp) {
            enemy._naishuDamageAccum = 0;
            activateNaishuDamageRage(enemy, pHorse);
          }
        }
      }
    }

    // 西格玛奶本体及二阶段群体反伤光环内敌怪的反伤（共享 0.35s 冷却防 AoE 单帧叠伤）。
    if (!(dmgOpts && dmgOpts.fromAlly) && actualDmg > 0) {
      if (enemy.reflectTimer > 0 && enemy.cfg && enemy.cfg.reflect) {
        reflectPlayerDamage(enemy, enemy.cfg.reflect, enemy.x, enemy.y, false, true);
      } else if ((enemy.sigmaReflectBuffTimer || 0) > 0 && !enemy.isAllyDounai) {
        var auraReflectCfg = (enemy.sigmaReflectSource && enemy.sigmaReflectSource.cfg && enemy.sigmaReflectSource.cfg.reflect) || getSigmaDefaultReflectCfg();
        reflectPlayerDamage(enemy, auraReflectCfg, enemy.x, enemy.y, false, true);
      }
    }

    // 西格玛奶血线阈值强制触发反伤蓄力（默认 75% / 35% 血线，防止没开反甲就被秒）
    if ((enemy.typeId === 'sigmanai' || enemy.typeId === 'sigma_nai') && enemy.hp > 0 && enemy.maxHp > 0) {
      var sigmaCfg = enemy.cfg || {};
      var reflectThresholds = Array.isArray(sigmaCfg.reflectThresholds) ? sigmaCfg.reflectThresholds : [0.75, 0.35];
      if (!enemy._triggeredReflectThresholds) enemy._triggeredReflectThresholds = {};
      var hpRatioSigma = enemy.hp / enemy.maxHp;
      var inReflectCycle = (enemy.reflectTelegraphTimer || 0) > 0 || (enemy.reflectTimer || 0) > 0;
      for (var rti = 0; rti < reflectThresholds.length; rti++) {
        var th = reflectThresholds[rti];
        var thKey = String(th);
        if (!enemy._triggeredReflectThresholds[thKey] && hpRatioSigma <= th && !inReflectCycle) {
          enemy._triggeredReflectThresholds[thKey] = true;
          enemy.reflectTelegraphTimer = sigmaCfg.reflectTelegraph != null ? sigmaCfg.reflectTelegraph : 0.45;
          inReflectCycle = true;
          if (W) {
            W.spawnRing(enemy.x, enemy.y, (enemy.radius || 57) * 2.2, '#F0ABFC', 6, enemy.reflectTelegraphTimer);
            W.spawnFloatingText(enemy.x, enemy.y - (enemy.radius || 57) - 16, '⚠️ 血线触发反伤蓄力!', '#F0ABFC', true);
          }
        }
      }
    }

    if (slowRatio && slowRatio > 0 && !isEnemySlowImmune(enemy)) {
      // Boss 受减速效果折半但依然有效，提升暴风雪拉扯手感
      var effSlow = enemy.isBoss ? Math.min(0.32, slowRatio * 0.55) : slowRatio;
      enemy.slowAmount = Math.max(enemy.slowAmount || 0, effSlow);
      enemy.slowTimer = Math.max(enemy.slowTimer || 0, 1.35);
    }

    if ((kbX || kbY) && !enemy.roosterEggLocked) {
      var baseResist = enemy.bossCategory === 'naichong' ? 0.01 : (enemy.bossCategory === 'final' ? 0.04 : (enemy.isBoss ? 0.16 : 1.0));
      var mobResist = 1 - (enemy.knockbackResist || 0);
      var effResist = baseResist * mobResist;
      enemy.kbVx += (kbX || 0) * effResist * 4.5;
      enemy.kbVy += (kbY || 0) * effResist * 4.5;
    }

    // 检查隐藏禁忌 Boss「奶虫」是否跌破 50% 血量转入狂乱态（3~4 技能并发）
    if (enemy.bossCategory === 'naichong' && !enemy.isFrenzy && enemy.hp > 0) {
      var ncFrenzyThresh = (enemy.cfg && enemy.cfg.frenzyThreshold) || 0.50;
      if (enemy.hp <= enemy.maxHp * ncFrenzyThresh) {
        enemy.isFrenzy = true;
        if (W) {
          W.spawnRing(enemy.x, enemy.y, 380, '#F59E0B', 11, 0.62);
          W.spawnRing(enemy.x, enemy.y, 260, '#A855F7', 8, 0.48);
          W.spawnBurst(enemy.x, enemy.y, 26, '#FDE047', 260, 'dot');
        }
        if (global.NaiwaAudio && global.NaiwaAudio.playNaichongZap) {
          global.NaiwaAudio.playNaichongZap();
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(16);
        if (callbacks.onNaichongFrenzy) callbacks.onNaichongFrenzy(enemy);
        if (callbacks.onAlert) {
          callbacks.onAlert(
            '⚡ 禁忌狂乱',
            '🐛 「奶虫」触角超载 · 进入狂乱暴走！！',
            '同时并发至多 5 项禁忌绝技，极限走位求生！',
            'phase2_crimson'
          );
        }
      }
    }

    // 终极 Boss 被动奶羊格挡：3.0s 滑动受击窗口累计掉血 >= 5% MaxHP 且不在 19s CD 时自动举盾 1.4s
    if (enemy.bossCategory === 'final' && enemy.hp > 0 && actualDmg > 0 && !enemy.invulnerable) {
      var psb = (enemy.cfg && enemy.cfg.passiveSheepBlock) || {};
      var winSec = psb.windowSec != null ? psb.windowSec : 3.0;
      var trigRatio = psb.triggerHpRatio != null ? psb.triggerHpRatio : 0.05;
      var nowClock = hazardVisualTime || 0;
      if (!enemy.passiveSheepHits) enemy.passiveSheepHits = [];
      enemy.passiveSheepHits.push({ t: nowClock, dmg: actualDmg });
      var winSum = 0;
      for (var psi = enemy.passiveSheepHits.length - 1; psi >= 0; psi--) {
        if (nowClock - enemy.passiveSheepHits[psi].t > winSec) {
          enemy.passiveSheepHits.splice(psi, 1);
        } else {
          winSum += enemy.passiveSheepHits[psi].dmg;
        }
      }
      if ((enemy.passiveSheepCd || 0) <= 0 && (enemy.hornShieldTimer || 0) <= 0 && winSum >= enemy.maxHp * trigRatio) {
        enemy.passiveSheepHits.length = 0;
        enemy.passiveSheepCd = psb.cooldown != null ? psb.cooldown : 19.0;
        enemy.hornShieldTimer = psb.shieldDuration != null ? psb.shieldDuration : 1.4;
        enemy.passiveSheepActive = true;
        enemy.sheepShieldAbsorbed = 0;
        var psbPlayer = global.NaiwaSkills && global.NaiwaSkills.getPlayer ? global.NaiwaSkills.getPlayer() : null;
        enemy.shieldAngle = psbPlayer ? Math.atan2(psbPlayer.y - enemy.y, psbPlayer.x - enemy.x) : (enemy.aimAngle || 0);
        if (W) {
          W.spawnRing(enemy.x, enemy.y, (enemy.radius || 96) * 2.1, '#C084FC', 8, 0.45);
          W.spawnBurst(enemy.x, enemy.y, 16, '#E879F9', 210, 'dot');
          W.spawnFloatingText(enemy.x, enemy.y - (enemy.radius || 96) - 24, '🐑 被动奶羊格挡！', '#C084FC', true);
        }
      }
      // 破奶甲虚弱期内受击可顺带打断贴近飞来的残魂并掉落补给球
      if (enemy.milkArmor && enemy.milkArmor.weakTimer > 0 && zodiacSouls.length > 0) {
        for (var zbi = zodiacSouls.length - 1; zbi >= 0; zbi--) {
          var zbs = zodiacSouls[zbi];
          if (zbs && zbs.target === enemy && Math.hypot(zbs.x - enemy.x, zbs.y - enemy.y) <= (enemy.radius || 96) + 170) {
            zodiacSouls.splice(zbi, 1);
            if (W) {
              W.spawnRing(zbs.x, zbs.y, 84, '#38BDF8', 6, 0.38);
              W.spawnBurst(zbs.x, zbs.y, 14, '#7DD3FC', 190, 'dot');
              W.spawnPickup('heart', zbs.x, zbs.y, { value: 0 });
              W.spawnExpOrb(zbs.x, zbs.y, 'purple', 55);
              W.spawnFloatingText(zbs.x, zbs.y - 18, '⚡ 打断残魂！掉落补给！', '#38BDF8', true);
            }
          }
        }
      }
    }

    // 二阶段累加狂笑怒气
    if (enemy.bossCategory === 'final' && enemy.phase === 2 && enemy.crazyLaughTimer <= 0 && enemy.hp > 0) {
      var p2Cfg = enemy.cfg && enemy.cfg.phase2;
      var gain = (p2Cfg && p2Cfg.rageGainOnHit) || 0.45;
      enemy.rage = Math.min(enemy.rageMax || 100, (enemy.rage || 0) + gain);
    }

    // 奶猴主动拔毛分身（1~2代首次跌破 55% 血量提前拔毛甩 1 只脆皮小猴）
    if (enemy.bossCategory === 'zodiac' && enemy.typeId === 'monkey' && !enemy.monkeyActiveSplitDone && !enemy.isSelfDestructSummon && enemy.hp > 0 && enemy.monkeyGen <= 2) {
      var mActThresh = (enemy.cfg && enemy.cfg.activeSplitHpRatio) || 0.55;
      if (enemy.hp <= enemy.maxHp * mActThresh && enemy.monkeyFamily && enemy.monkeyFamily.alive < ((enemy.cfg && enemy.cfg.finalGenMaxAlive) || 22)) {
        enemy.monkeyActiveSplitDone = true;
        var mPlayer = global.NaiwaSkills && global.NaiwaSkills.getPlayer ? global.NaiwaSkills.getPlayer() : null;
        if (W) {
          W.spawnRing(enemy.x, enemy.y, (enemy.radius || 31) * 2.2, '#FACC15', 5, 0.35);
          W.spawnFloatingText(enemy.x, enemy.y - (enemy.radius || 31) - 18, '🐵 毫毛分身！', '#FDE047', true);
        }
        var activeAng = enemy.animPhase + Math.random() * TWO_PI;
        var hairClone = spawnZodiacBoss(enemy.cfg, mPlayer, null, {
          pos: { x: enemy.x + Math.cos(activeAng) * (enemy.radius + 26), y: enemy.y + Math.sin(activeAng) * (enemy.radius + 26) },
          radius: Math.max(18, Math.round(enemy.radius * 0.78)),
          hp: Math.max(1, Math.round(enemy.maxHp * 0.42)),
          speed: enemy.speed * 1.15,
          damage: Math.round(enemy.damage * 0.8),
          monkeyGen: Math.min(enemy.cfg.splitGenerations || 4, (enemy.monkeyGen || 0) + 1),
          monkeyFamily: enemy.monkeyFamily,
          isRollCallMini: enemy.isRollCallMini,
          isFinalSummon: !!enemy.isFinalSummon,
          silent: true,
          skipGrace: true
        });
        if (hairClone) {
          enemy.monkeyFamily.alive++;
          hairClone.monkeyActiveSplitDone = true;
          hairClone.splitInvulnTimer = 0.30;
          hairClone.kbVx = Math.cos(activeAng) * 320;
          hairClone.kbVy = Math.sin(activeAng) * 320;
          if (mPlayer) fireSpinningCudgel(hairClone, Math.atan2(mPlayer.y - hairClone.y, mPlayer.x - hairClone.x), Math.round(hairClone.damage * 0.8), 450);
        }
      }
    }

    // 奶鸡 60% / 30% 血量「破晓狂啼」：外扩震环 + 召唤 2 只脆皮篮球鸡仔呼应中期奶鸽
    if (enemy.bossCategory === 'zodiac' && enemy.typeId === 'rooster' && !enemy.isFinalSummon && !enemy.isSelfDestructSummon && !enemy.isRollCallMini && enemy.hp > 0) {
      if (!enemy.crowTriggered) enemy.crowTriggered = {};
      var rThresholds = (enemy.cfg && Array.isArray(enemy.cfg.crowThresholds)) ? enemy.cfg.crowThresholds : [0.60, 0.30];
      var rRatio = enemy.hp / Math.max(1, enemy.maxHp);
      var rPlayer = global.NaiwaSkills && global.NaiwaSkills.getPlayer ? global.NaiwaSkills.getPlayer() : null;
      for (var cti = 0; cti < rThresholds.length; cti++) {
        var cKey = String(rThresholds[cti]);
        if (rRatio <= rThresholds[cti] && !enemy.crowTriggered[cKey]) {
          enemy.crowTriggered[cKey] = true;
          spawnSonicWave(enemy.x, enemy.y, 260, 340, Math.round(enemy.damage * 0.65), false, 8, false, { owner: enemy, ownerName: '奶鸡', skillName: '破晓狂啼' });
          if (W) {
            W.spawnRing(enemy.x, enemy.y, (enemy.radius || 33) * 2.5, '#FB7185', 6, 0.42);
            W.spawnFloatingText(enemy.x, enemy.y - (enemy.radius || 33) - 18, '🐔 破晓狂啼！', '#FDA4AF', true);
          }
          if (rPlayer && typeof spawnBasketballChick === 'function') {
            for (var cki = 0; cki < 2; cki++) {
              var cka = Math.random() * TWO_PI;
              var ck = spawnBasketballChick(enemy.x + Math.cos(cka) * 52, enemy.y + Math.sin(cka) * 52, false);
              if (ck) { ck.maxHp = Math.min(ck.maxHp, 2600); ck.hp = ck.maxHp; }
            }
          }
        }
      }
    }

    // 深渊奶虫 P2 跌破 35% 血量：一次性「终焉超载·深渊降世」
    if (enemy.bossCategory === 'naichong' && enemy.phase === 2 && !enemy.abyssOverloaded && enemy.hp > 0) {
      var abCfg = (enemy.cfg && enemy.cfg.abyss) || {};
      var ovRatio = abCfg.overloadHpRatio != null ? abCfg.overloadHpRatio : 0.35;
      if (enemy.hp <= enemy.maxHp * ovRatio) {
        enemy.abyssOverloaded = true;
        var ovPlayer = global.NaiwaSkills && global.NaiwaSkills.getPlayer ? global.NaiwaSkills.getPlayer() : null;
        var ovX = ovPlayer ? ovPlayer.x : enemy.x;
        var ovY = ovPlayer ? ovPlayer.y : enemy.y;
        var ovBounds = getWorldBoundsPad(140);
        var ovRiftCfg = (enemy.cfg && enemy.cfg.skills && enemy.cfg.skills.abyss_rift) || {};
        // 超载六道裂隙直接替换旧裂隙并遵守同场 6 道上限，杜绝 11 束十字封死全图
        abyssRifts.length = 0;
        for (var ovi = 0; ovi < 6; ovi++) {
          var ovAng = (TWO_PI / 6) * ovi + Math.random() * 0.18;
          var ovDist = randRange(195, 360);
          abyssRifts.push({
            x: clamp(ovX + Math.cos(ovAng) * ovDist, ovBounds.minX, ovBounds.maxX),
            y: clamp(ovY + Math.sin(ovAng) * ovDist, ovBounds.minY, ovBounds.maxY),
            rot: ovAng + 0.35,
            state: 'warn',
            timer: 1.25,
            maxWarn: 1.25,
            activeTimer: 1.45,
            maxActive: 1.45,
            tickTimer: 0,
            firedOrbs: false,
            crossLength: ovRiftCfg.crossLength || 775,
            crossWidth: ovRiftCfg.crossWidth || 35,
            damage: 98,
            tickInterval: ovRiftCfg.tickInterval || 0.34,
            orbCount: ovRiftCfg.orbCount || 5,
            orbSpeed: ovRiftCfg.orbSpeed || 235,
            orbDamage: ovRiftCfg.orbDamage || 48,
            orbRadius: ovRiftCfg.orbRadius || 12.5,
            ownerName: '深渊奶虫',
            dead: false
          });
        }
        if (ovPlayer) spawnNaichongSummon(enemy, ovPlayer);
        if (W) {
          W.spawnRing(enemy.x, enemy.y, 680, '#E879F9', 12, 0.9);
          W.spawnFloatingText(enemy.x, enemy.y - (enemy.headRadius || 108) - 28, '☠️ 终焉超载！六道深渊裂隙！', '#F0ABFC', true);
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(20);
        if (callbacks.onAlert) {
          callbacks.onAlert('☠️ 终焉超载', '深渊奶虫狂暴觉醒！六道十字裂隙撕裂战场！', '保持S形走位切出红瞳预警区，破甲虚弱是最后翻盘窗口！', 'phase2_crimson');
        }
      }
    }

    // 检查中期大 Boss「奶鸽」是否跌破 50% 血量转入【二阶段：圣翼觉醒】
    if (enemy.bossCategory === 'mid_naige' && enemy.phase === 1 && enemy.hp > 0) {
      var nThreshold = (enemy.cfg && enemy.cfg.phase2Threshold) || 0.5;
      if (enemy.hp <= enemy.maxHp * nThreshold) {
        triggerNaigePhase2(enemy);
      }
    }

    // 一阶段每掉 25% 血召唤 2 只残魂生肖先遣队 + 检查跌破 50% 转入【二阶段】
    if (enemy.bossCategory === 'final' && enemy.phase === 1 && enemy.hp > 0) {
      if (!enemy.p1VanguardTriggered) enemy.p1VanguardTriggered = {};
      var p1HpRatio = enemy.hp / Math.max(1, enemy.maxHp);
      var zAbsP1 = (enemy.cfg && enemy.cfg.zodiacAbsorb) || {};
      var vCount = zAbsP1.p1VanguardCount || 2;
      if (p1HpRatio <= 0.75 && !enemy.p1VanguardTriggered['75']) {
        enemy.p1VanguardTriggered['75'] = true;
        queueRearZodiacs(enemy, vCount, false);
        if (W) W.spawnFloatingText(enemy.x, enemy.y - (enemy.radius || 96) - 22, '✨ 残魂生肖先遣队 ×' + vCount + '！', '#C084FC', true);
      }
      var threshold = (enemy.cfg && enemy.cfg.phase2Threshold) || 0.5;
      if (p1HpRatio <= threshold) {
        if (!enemy.p1VanguardTriggered['50']) {
          enemy.p1VanguardTriggered['50'] = true;
          queueRearZodiacs(enemy, vCount, false);
        }
        triggerFinalBossPhase2(enemy);
      }
    }

    if (enemy.hp <= 0) {
      if (enemy.bossCategory === 'final' && trueFightState === 'none') {
        var curP = global.NaiwaSkills && global.NaiwaSkills.getPlayer ? global.NaiwaSkills.getPlayer() : null;
        triggerFinalBossFakeDeath(enemy, curP);
        return false;
      }
      killEnemy(enemy, elapsedSec);
      return enemy.dead;
    }
    if (enemy.isRegularNaidan) updateNaidanUnlock();
    return false;
  }

  function triggerFinalBossCrazyLaugh(boss) {
    if (!boss || boss.dead || boss.phase < 2) return;
    var fCfg = boss.cfg || {};
    var p2 = fCfg.phase2 || {};
    var dur = p2.crazyLaughDuration || 5.5;
    boss.crazyLaughTimer = dur;
    boss.crazyLaughPulseTimer = 0.12;
    boss.rage = boss.rageMax || 100;
    boss.laughTimer = dur;
    var W = global.NaiwaWorld;
    if (W) {
      W.spawnRing(boss.x, boss.y, 260, '#FB923C', 10, 0.48);
      W.spawnRing(boss.x, boss.y, 180, '#FACC15', 7, 0.36);
    }
    if (global.NaiwaAudio && global.NaiwaAudio.playFinaleLaugh) {
      global.NaiwaAudio.playFinaleLaugh({ loop: true });
    }
    if (callbacks.onScreenShake) callbacks.onScreenShake(11);
    if (callbacks.onAlert) {
      callbacks.onAlert('狂笑怒气爆发', '😂 怒气满格 · 大笑奶蛙进入「疯狂大笑」！', '移速飙升并高频震出中小范围狂笑声波！', 'phase2_crimson');
    }
  }

  function recordRatDamage(boss, damage, elapsedSec) {
    var now = Number.isFinite(elapsedSec) ? elapsedSec : 0;
    if (now < (boss.panicReadyAt || 0)) return;
    var cfg = boss.cfg;
    var hits = boss.panicHits || (boss.panicHits = []);
    while (hits.length && hits[0].time < now - cfg.panicWindow) hits.shift();
    var last = hits[hits.length - 1];
    if (last && last.time === now) last.damage += damage;
    else hits.push({ time: now, damage: damage });
    var sum = 0;
    for (var i = 0; i < hits.length; i++) sum += hits[i].damage;
    if (sum < boss.maxHp * cfg.panicThreshold) return;
    hits.length = 0;
    boss.panicTimer = cfg.panicDuration;
    boss.panicReadyAt = now + cfg.panicCooldown;
    clearEnemySlows(boss);
    var W = global.NaiwaWorld;
    if (W) W.spawnFloatingText(boss.x, boss.y - boss.radius, '⚡受惊狂暴', '#FB7185', true);
  }

  function triggerFinalBossPhase2(boss, forced) {
    if (!boss || boss.phase !== 1) return;
    boss.phase = 2;
    boss.state = 'chase';
    boss.stateTimer = 0;
    boss.activeMoveSkill = '';
    boss.bouncesLeft = 0;
    boss.jumpHeight = 0;
    boss.pendingSkills = [];
    boss.laughTimer = 4.5;

    var fCfg = boss.cfg || {};
    var p2 = fCfg.phase2 || {};
    boss.phase2TransitionTimer = fCfg.phase2TransitionDur || 0.6;
    boss.targetRadius = fCfg.phase2Radius || 112;
    boss.speed = p2.speed || 184;
    boss.damage = p2.contactDamage || 68;
    boss.concurrentCooldown = 0.85;
    boss.timers.vortex = 4.5;
    boss.timers.frogSwarm = 2.6;
    boss.timers.zodiacRollCall = 5.5;

    var W = global.NaiwaWorld;
    var player = global.NaiwaSkills && global.NaiwaSkills.getPlayer ? global.NaiwaSkills.getPlayer() : null;
    if (W) {
      W.spawnRing(boss.x, boss.y, 520, '#FF2A5F', 14, 0.78);
      W.spawnRing(boss.x, boss.y, 380, '#FACC15', 9, 0.58);
      W.spawnBurst(boss.x, boss.y, 28, '#FFD447', 275, 'dot');
      if (W.spawnArenaMedkits && player) {
        W.spawnArenaMedkits(player, 3);
      }
    }

    // 爆发冲击波安全弹开贴脸玩家与周边单位（纯击退脱离贴脸）
    if (player && !player.dead && !(player.rootTimer > 0)) {
      var pdx = player.x - boss.x;
      var pdy = player.y - boss.y;
      var pDist = Math.hypot(pdx, pdy) || 1;
      if (pDist < 290) {
        var pushDist = 290 - pDist + 45;
        player.x += (pdx / pDist) * pushDist;
        player.y += (pdy / pDist) * pushDist;
        if (W && W.resolveObstacleCollision) {
          W.resolveObstacleCollision(player, player.radius);
        }
      }
    }

    if (global.NaiwaAudio) {
      if (global.NaiwaAudio.playBossAlert) global.NaiwaAudio.playBossAlert('rage');
      if (global.NaiwaAudio.playFinaleLaugh) global.NaiwaAudio.playFinaleLaugh({ loop: true });
      else if (global.NaiwaAudio.playNaiwaLaugh) global.NaiwaAudio.playNaiwaLaugh(2);
    }

    // 二阶段开场激活顽固奶皮护甲、排入十二生肖，并启动首轮狂笑。
    if (boss.cfg && boss.cfg.milkArmor) initMilkArmor(boss, boss.cfg.milkArmor);
    queueRearZodiacs(boss, ZODIAC_ROLL_CALL_ORDER.length);
    var queuedCount = boss.rearZodiacQueue.length;
    candySpawnTimer = 0.5;
    triggerFinalBossCrazyLaugh(boss);

    if (callbacks.onScreenShake) callbacks.onScreenShake(24);
    if (callbacks.onAlert) {
      callbacks.onAlert(
        '二阶段狂暴',
        forced ? '🐸 戏耍时间结束！大笑奶蛙强行进入二阶段！' : '⚠️ 终极觉醒 · 大笑奶蛙召唤十二生肖！',
        '全 ' + queuedCount + ' 位后期生肖将从奶蛙身后依次走出！',
        'phase2_crimson'
      );
    }
    if (callbacks.onFinalBossPhase2) callbacks.onFinalBossPhase2(boss);

    // 转阶段瞬间向外爆发一道低伤压血声波环（已应用 70% 减伤基线）
    spawnFinalLaughWave(boss, p2.laughWaveSpeed, p2.laughWaveMaxRadius, p2.laughWaveDamage, 13);
  }

  function handleMainBossKilledPacing(deadBoss, elapsedSec, player) {
    if (finalBossSpawned || earlyProvoked || prepPhaseActive) return null;
    var cfg = getCfg();
    var pacing = cfg.DYNAMIC_PACING || {};
    var W = global.NaiwaWorld;
    var tNow = elapsedSec || 0;
    var zodiacs = cfg.ZODIAC_BOSSES || [];
    var minGap = pacing.minGapToCompress != null ? pacing.minGapToCompress : 15;
    var compGap = (!roosterDefeated && pacing.earlyCompressedGap != null)
      ? pacing.earlyCompressedGap
      : (!roosterDefeated ? 7 : (pacing.compressedGap != null ? pacing.compressedGap : 14));

    // 1) 找到下一位尚未登场的主线 Boss（若奶鸡已倒且奶鸽未出，则下一位就是奶鸽）
    var nextKey = null;
    var nextScheduled = null;
    if (roosterDefeated && !midBossNaigeSpawned) {
      nextKey = 'naige';
      nextScheduled = dynamicNaigeTime;
    } else {
      for (var i = 0; i < zodiacs.length; i++) {
        var zc = zodiacs[i];
        if (spawnedZodiacMap[zc.id]) continue;
        if (zc.afterMidBoss && !midBossNaigeDefeated) continue;
        nextKey = zc.id;
        nextScheduled = dynamicZodiacTimes[zc.id] != null ? dynamicZodiacTimes[zc.id] : zc.spawnTime;
        break;
      }
    }

    if (nextKey !== null && nextScheduled != null) {
      var gap = nextScheduled - tNow;
      if (gap > minGap) {
        var newTime = tNow + compGap;
        if (nextKey === 'naige') {
          var minNaigeT = (cfg.MID_BOSS_NAIGE && cfg.MID_BOSS_NAIGE.minSpawnTime) || 160;
          newTime = Math.max(minNaigeT, newTime);
        }
        var skippedSec = nextScheduled - newTime;
        if (skippedSec > 0) {
          if (nextKey === 'naige') {
            dynamicNaigeTime = newTime;
          } else {
            dynamicZodiacTimes[nextKey] = newTime;
          }
          // 同步前移后续未出场的主线排期，保持间隔紧致但留足呼吸感
          for (var j = 0; j < zodiacs.length; j++) {
            var zj = zodiacs[j];
            if (spawnedZodiacMap[zj.id] || zj.id === nextKey) continue;
            var curT = dynamicZodiacTimes[zj.id] != null ? dynamicZodiacTimes[zj.id] : zj.spawnTime;
            if (curT >= nextScheduled) {
              dynamicZodiacTimes[zj.id] = Math.max(newTime + 18, curT - skippedSec);
            }
          }

          if (callbacks.onAlert) {
            callbacks.onAlert('排期提前', '下一位主线 Boss 提前登场！',
              '距离下一场战斗还有 ' + Math.round(newTime - tNow) + ' 秒。', 'easter');
          }
          return { compressed: true, skippedSec: skippedSec };
        }
      }
      return { compressed: false, skippedSec: 0 };
    }

    // 全部主线 Boss 已击败，且有足够时间安排备战与预警。
    if (midBossNaigeDefeated && zodiacs.every(function (zodiac) { return defeatedZodiacMap[zodiac.id]; })) {
      var warnSec = cfg.FINAL_BOSS.countdownWarningSec;
      var prepDur = pacing.finalPrepDuration;
      var remainingSec = cfg.FINAL_BOSS.spawnTime - tNow;
      if (remainingSec > prepDur + warnSec) {
        prepPhaseActive = true;
        prepPhaseTimer = prepDur;
        effectiveFinalTime = tNow + prepDur + warnSec;
        lastCountdownSec = -1;

        var pAnchor = player || deadBoss;
        if (W && pAnchor) {
          var bonus = pacing.fullClearPrepBonus;
          var expRemaining = Math.floor(remainingSec * bonus.expPerSec);
          var goldValue = cfg.EXP.orbs.gold.value;
          var purpleValue = cfg.EXP.orbs.purple.value;
          var goldCount = Math.min(bonus.maxGoldOrbs, Math.floor(expRemaining / goldValue));
          for (var gi = 0; gi < goldCount; gi++) {
            W.spawnExpOrb(pAnchor.x + randRange(-55, 55), pAnchor.y + randRange(-55, 55), 'gold', goldValue);
            expRemaining -= goldValue;
          }
          for (var pi = 0; pi < bonus.maxPurpleOrbs && expRemaining > 0; pi++) {
            var orbValue = Math.min(purpleValue, expRemaining);
            W.spawnExpOrb(pAnchor.x + randRange(-65, 65), pAnchor.y + randRange(-65, 65), 'purple', orbValue);
            expRemaining -= orbValue;
          }
          if (W.spawnArenaMedkits) W.spawnArenaMedkits(pAnchor, pacing.finalPrepMedkits || 2);
          var wCfg = getCurrentWave(tNow);
          var eliteN = pacing.finalPrepElites || 6;
          for (var ei = 0; ei < eliteN; ei++) {
            spawnMinion('horned_clay', wCfg, pAnchor, lastViewRect, null, {
              isGoldElite: true,
              nameOverride: '黄金备战精英',
              hpOverride: Math.round(90 * (wCfg.hpMult || 1.8))
            });
          }
        }
        if (callbacks.onAlert) {
          callbacks.onAlert(
            '🔥 全生肖制霸',
            '🔥 全生肖制霸！' + prepDur + '秒后开启终极决战预警',
            '战场刷出一次全清经验补给、急救血包与黄金备战精英！',
            'easter'
          );
        }
        return { finalPrepTriggered: true, effectiveFinalTime: effectiveFinalTime };
      }
    }
    return null;
  }

  function splitMonkey(boss, player, includeBlast) {
    var family = boss.monkeyFamily;
    family.alive--;
    if (boss.monkeyGen >= boss.cfg.splitGenerations) return family.alive > 0;

    var W = global.NaiwaWorld;
    var radius = boss.radius + 42;
    if (includeBlast && W) W.spawnRing(boss.x, boss.y, radius, '#FB6A33', 6, 0.38);
    if (includeBlast && player && Math.hypot(player.x - boss.x, player.y - boss.y) <= radius + player.radius) {
      global.NaiwaSkills.damagePlayer(boss.damage * 0.55, boss.x, boss.y, enemies, makeDamageOpts(getEnemyKillerName(boss) || '奶猴', '分裂冲击'));
    }
    var gen = boss.monkeyGen + 1;
    var childRadius = family.radius * Math.pow(0.88, gen);
    var hpFactor = (boss.cfg && boss.cfg.splitHpFactor != null) ? boss.cfg.splitHpFactor : (2 / 3);
    var childHp = Math.max(1, Math.round(family.hp * Math.pow(hpFactor, gen)));
    var baseSpd = family.baseSpeed || (boss.cfg && boss.cfg.speed) || boss.speed || 164;
    var spdStep = (boss.cfg && boss.cfg.splitSpeedStep != null) ? boss.cfg.splitSpeedStep : 0.09;
    var spdCap = (boss.cfg && boss.cfg.splitSpeedCap != null) ? boss.cfg.splitSpeedCap : 1.38;
    var childSpeed = baseSpd * Math.min(spdCap, 1 + spdStep * gen);
    var isFinalGen = (gen >= (boss.cfg.splitGenerations || 4));
    var maxAliveCap = (boss.cfg && boss.cfg.finalGenMaxAlive) || 22;
    var splitCount = isFinalGen
      ? Math.min((boss.cfg && boss.cfg.finalGenSplitCount) || 3, Math.max(family.alive === 0 ? 2 : 0, maxAliveCap - family.alive))
      : 2;
    if (splitCount <= 0) return family.alive > 0;
    if (isFinalGen && W) {
      W.spawnFloatingText(boss.x, boss.y - boss.radius - 16, '🐒 末代猴潮 ×' + splitCount + '！', '#FB7185', true);
    }
    var spawnedCount = 0;
    for (var i = 0; i < splitCount; i++) {
      var angle = boss.animPhase + i * (TWO_PI / splitCount);
      var child = spawnZodiacBoss(boss.cfg, player, null, {
        pos: { x: boss.x + Math.cos(angle) * childRadius, y: boss.y + Math.sin(angle) * childRadius },
        radius: childRadius,
        hp: childHp,
        speed: childSpeed,
        damage: boss.damage,
        monkeyGen: gen,
        monkeyFamily: family,
        isRollCallMini: boss.isRollCallMini,
        isFinalSummon: !!boss.isFinalSummon,
        isSelfDestructSummon: !!boss.isSelfDestructSummon,
        silent: true,
        skipGrace: true
      });
      if (child) {
        family.alive++;
        spawnedCount++;
        child.splitGen = gen;
        var invulnByGen = boss.cfg && Array.isArray(boss.cfg.splitInvulnByGen) ? boss.cfg.splitInvulnByGen : null;
        var invulnFallback = (boss.cfg && boss.cfg.splitInvulnDuration != null) ? boss.cfg.splitInvulnDuration : 0.40;
        if (invulnByGen && invulnByGen.length > 0) {
          var invulnIdx = Math.max(0, Math.min(invulnByGen.length - 1, (child.splitGen || 1) - 1));
          child.splitInvulnTimer = invulnByGen[invulnIdx] != null ? invulnByGen[invulnIdx] : invulnFallback;
        } else {
          child.splitInvulnTimer = invulnFallback;
        }
        var scatterSpd = (boss.cfg && boss.cfg.splitScatterSpeed != null) ? boss.cfg.splitScatterSpeed : 320;
        child.kbVx = Math.cos(angle) * scatterSpd;
        child.kbVy = Math.sin(angle) * scatterSpd;
        if (player && !boss.isSelfDestructSummon) {
          var cAim = Math.atan2(player.y - child.y, player.x - child.x);
          if (isFinalGen && boss.cfg && boss.cfg.finalGenDualCudgel) {
            fireSpinningCudgel(child, cAim - 0.31, Math.round((child.damage || 30) * 0.78), 485);
            fireSpinningCudgel(child, cAim + 0.31, Math.round((child.damage || 30) * 0.78), 485);
          } else {
            fireSpinningCudgel(child, cAim, Math.round((child.damage || 30) * 0.85), 470);
          }
        }
        if (boss.blastConfig) armSummonedZodiac(child, boss.blastConfig);
        if (W) W.resolveObstacleCollision(child, child.radius);
      }
    }
    return spawnedCount > 0 || family.alive > 0;
  }

  function killEnemy(enemy, elapsedSec) {
    if (enemy.dead) return;
    if (enemy.bossCategory === 'naichong' && enemy.phase === 1) {
      if (!enemy.abyssTransition) startNaichongAbyssTransition(enemy);
      return;
    }
    if (enemy.isAllyDounai) {
      killAllyDounai(enemy);
      return;
    }
    enemy.dead = true;
    enemy.naidanRolling = false;
    if (enemy.isRegularNaidan) updateNaidanUnlock();
    stats.kills++;

    var W = global.NaiwaWorld;
    var waveCfg = getCurrentWave(elapsedSec || 0);
    var curPlayer = global.NaiwaSkills && global.NaiwaSkills.getPlayer ? global.NaiwaSkills.getPlayer() : null;

    if (W) {
      var burstColor = enemy.bossCategory === 'easter' ? '#FFE066'
        : enemy.bossCategory === 'final' ? '#FF2A5F'
        : enemy.isBoss ? '#FFD447' : '#86EFAC';
      W.spawnBurst(enemy.x, enemy.y, enemy.isBoss ? 22 : 6, burstColor, enemy.isBoss ? 220 : 120, 'dot');
      if (enemy.isBoss) {
        W.spawnRing(enemy.x, enemy.y, enemy.radius * 3.4, burstColor, 7, 0.52);
      }
    }

    if (enemy.bossCategory === 'zodiac') {
      if (enemy.monkeyFamily && splitMonkey(enemy, curPlayer, !enemy.blastArmed)) return;
      if (!enemy.isRollCallMini && !enemy.isFinalSummon && !enemy.isSelfDestructSummon) {
        if (runStats && !defeatedZodiacMap[enemy.typeId]) runStats.bossesDefeated.zodiac++;
        defeatedZodiacMap[enemy.typeId] = true;
        stats.zodiacDefeated++;
        if (enemy.typeId === 'rooster' && !enemy.isFinalSummon && !enemy.isSelfDestructSummon) {
          roosterDefeated = true;
          // 噩梦版主线奶鸡死后 5 秒原地等边三角形生成 3 枚沉睡中立奶蛋（二/三阶段召唤奶鸡绝不触发）
          pendingRoosterNaidans.push({ x: enemy.x, y: enemy.y, timer: 5.0 });
          if (W) {
            W.spawnRing(enemy.x, enemy.y, 72, '#FEF08A', 4, 0.65);
            W.spawnFloatingText(enemy.x, enemy.y - (enemy.radius || 33) - 18, '🥚🥚🥚 5秒后3枚遗蛋孵化...', '#FEF08A', true);
          }
        }
        mainBossCooldownTimer = 2.4;
        if (W) {
          W.spawnEnemyDrops(enemy.x, enemy.y, waveCfg, enemy.cfg, false);
          if (enemy.typeId === 'dragon') {
            W.spawnPickup('medkit', enemy.x + randRange(-36, 36), enemy.y + randRange(-36, 36), { value: 0 });
          }
        }
        if (enemy.typeId === 'dragon' && dragonGraceTimer > 0 && !finalBossSpawned) {
          var fCfgDrg = getCfg().FINAL_BOSS || {};
          var wSecDrg = fCfgDrg.countdownWarningSec != null ? fCfgDrg.countdownWarningSec : 15;
          effectiveFinalTime = Math.min(effectiveFinalTime, (elapsedSec || 0) + wSecDrg);
          lastCountdownSec = -1;
        }
        var paceRes = handleMainBossKilledPacing(enemy, elapsedSec, curPlayer);
        if (callbacks.onAlert && (!paceRes || (!paceRes.compressed && !paceRes.finalPrepTriggered))) {
          callbacks.onAlert('生肖击破', '已击败 ' + enemy.name + '！', enemy.typeId === 'rooster' ? '前期收尾完成！中期大 Boss「奶鸽」即将降临，5 秒后原地还会孵出 3 枚沉睡中立奶蛋！' : (enemy.typeId === 'dragon' ? '掉落急救血包与海量经验，准备迎接终极决战！' : '掉落巨量高阶经验球与恢复红心！'), 'easter');
        }
      } else {
        if ((enemy.isRollCallMini || enemy.isFinalSummon) && finalBoss && !finalBoss.dead && ZODIAC_TO_SKILL[enemy.typeId]) {
          spawnZodiacSoul(enemy.x, enemy.y, enemy.typeId, finalBoss);
        }
        if (W) {
          W.spawnExpOrb(enemy.x, enemy.y, 'purple', 45);
          W.spawnPickup('heart', enemy.x + randRange(-20, 20), enemy.y + randRange(-20, 20), { value: 0 });
        }
      }
    } else if (enemy.bossCategory === 'mid_naige') {
      if (enemy.isNaichongSummon) {
        if (W) {
          var nmk = W.spawnPickup('medkit', enemy.x + randRange(-26, 26), enemy.y + randRange(-26, 26), { value: 0 });
          if (nmk) nmk.radius = 15;
          if (typeof W.spawnMilkCandy === 'function') {
            W.spawnMilkCandy(enemy.x + randRange(-24, 24), enemy.y + randRange(-24, 24), { isTimed: false });
          } else if (candies.length < 7) {
            candies.push({ x: enemy.x, y: enemy.y, radius: 16, phase: Math.random() * TWO_PI });
          }
          W.spawnRing(enemy.x, enemy.y, 130, '#FEF08A', 7, 0.50);
          W.spawnBurst(enemy.x, enemy.y, 20, '#FFFBEB', 210, 'dot');
          W.spawnFloatingText(enemy.x, enemy.y - (enemy.radius || 58) - 12, '🍬 奶糖 + 🩺 急救血包！', '#FEF08A', true);
        }
        if (naichong && !naichong.dead) {
          spawnAbyssSoul(enemy.x, enemy.y, naichong, true, '圣光奶鸽', '#FEF08A');
        }
        return;
      }
      if (runStats) runStats.bossesDefeated.naige = true;
      midBossNaigeDefeated = true;
      mainBossCooldownTimer = 2.6;
      healZones.length = 0;
      var nCfg = enemy.cfg || {};
      var nRew = nCfg.rewards || {};
      if (W) {
        var gCount = nRew.goldOrbs || 14;
        var pCount = nRew.purpleOrbs || 14;
        for (var gi = 0; gi < gCount; gi++) {
          W.spawnExpOrb(enemy.x + randRange(-65, 65), enemy.y + randRange(-65, 65), 'gold', 180);
        }
        for (var pi = 0; pi < pCount; pi++) {
          W.spawnExpOrb(enemy.x + randRange(-75, 75), enemy.y + randRange(-75, 75), 'purple', 55);
        }
        var mkCount = nRew.medkitDrops || 3;
        for (var mki = 0; mki < mkCount; mki++) {
          W.spawnPickup('medkit', enemy.x + randRange(-70, 70), enemy.y + randRange(-70, 70), { value: 0 });
        }
      }
      if (nCfg.relic && global.NaiwaSkills && global.NaiwaSkills.applyRelic) {
        global.NaiwaSkills.applyRelic(nCfg.relic);
      }
      if (global.NaiwaSkills && global.NaiwaSkills.grantFreeUpgrade) {
        global.NaiwaSkills.grantFreeUpgrade(nRew.freeUpgradeChoices || 1);
      }
      if (callbacks.onScreenShake) callbacks.onScreenShake(15);
      // 奶鸽晚于 245s 才被击杀时，顺延后续 7 生肖与终战时间防止扎堆
      var tKillNaige = elapsedSec || 0;
      if (tKillNaige > 245 && !finalBossSpawned && !earlyProvoked) {
        var zLateList = getCfg().ZODIAC_BOSSES || [];
        var lateIdx = 0;
        var lastLateT = tKillNaige;
        for (var lzi = 0; lzi < zLateList.length; lzi++) {
          var lzc = zLateList[lzi];
          if (!lzc || !lzc.afterMidBoss || spawnedZodiacMap[lzc.id]) continue;
          var shiftedT = tKillNaige + 12 + lateIdx * 25;
          dynamicZodiacTimes[lzc.id] = Math.max(dynamicZodiacTimes[lzc.id] || lzc.spawnTime || 0, shiftedT);
          lastLateT = dynamicZodiacTimes[lzc.id];
          lateIdx++;
        }
        if (lateIdx > 0) {
          effectiveFinalTime = Math.max(effectiveFinalTime, lastLateT + 60);
        }
      }
      handleMainBossKilledPacing(enemy, elapsedSec, curPlayer);
      if (callbacks.onAlert) {
        callbacks.onAlert(
          '🪽 圣羽庇护解锁',
          '🕊️ 击败「奶鸽」！获得专属被动【圣羽庇护】！',
          '永久效果：最大生命 +12%，且每 7 秒自动释放圣羽治疗光环回复 3.0% 生命！',
          'easter'
        );
      }
      if (callbacks.onMidBossDefeated) callbacks.onMidBossDefeated(enemy);
    } else if (enemy.bossCategory === 'easter') {
      if (enemy._fusedAway) return;
      if (runStats) runStats.bossesDefeated.neutral++;
      if (enemy.typeId === 'naidan') {
        triggerNaidanDeathBlast(enemy, curPlayer);
      }
      if (enemy === naishiBoss) {
        naishiBoss = null;
        naishiDefeated = true;
      }
      if (enemy.isNaichongSummon) {
        var ncSumCfg = (getCfg().NAICHONG && getCfg().NAICHONG.summons) || {};
        var dropMk = ncSumCfg.medkitDropCount != null ? ncSumCfg.medkitDropCount : 1;
        if (W) {
          for (var smi = 0; smi < dropMk; smi++) {
            var smk = W.spawnPickup('medkit', enemy.x + randRange(-26, 26), enemy.y + randRange(-26, 26), { value: 0 });
            if (smk) smk.radius = 15;
          }
          W.spawnBurst(enemy.x, enemy.y, 16, '#86EFAC', 190, 'dot');
        }
        var candyChance = ncSumCfg.candyDropChance != null ? ncSumCfg.candyDropChance : 0.28;
        var droppedCandy = false;
        if (Math.random() < candyChance) {
          if (W && typeof W.spawnMilkCandy === 'function') {
            W.spawnMilkCandy(enemy.x, enemy.y, { isTimed: false });
            droppedCandy = true;
          } else if (candies.length < 7) {
            candies.push({ x: enemy.x, y: enemy.y, radius: 16, phase: Math.random() * TWO_PI });
            if (W) W.spawnRing(enemy.x, enemy.y, 64, '#FFE3A3', 4, 0.52);
            droppedCandy = true;
          }
        }
        if (W) {
          W.spawnFloatingText(
            enemy.x,
            enemy.y - (enemy.radius || 36) - 10,
            droppedCandy ? '🩺 急救血包 + 🍬 奶糖！' : '🩺 击破召唤体！掉落急救血包',
            '#86EFAC',
            true
          );
        }
        if (naichong && !naichong.dead) {
          spawnAbyssSoul(enemy.x, enemy.y, naichong, true, enemy.shortName || '召唤体', '#C084FC');
        }
        return;
      }
      if (enemy.isMergedNaishi) {
        if (W) W.spawnEnemyDrops(enemy.x, enemy.y, waveCfg, enemy.cfg, true);
        return;
      }
      stats.easterDefeated++;
      if (W) {
        W.spawnEnemyDrops(enemy.x, enemy.y, waveCfg, enemy.cfg, true);
        if (enemy.cfg && enemy.cfg.bonusGoldChest && W.spawnChest && curPlayer) {
          W.spawnChest('gold', curPlayer.x, curPlayer.y, { fx: true });
        }
      }
      var eRelic = enemy.cfg && enemy.cfg.relic;
      var relicGrantedNow = false;
      if (enemy.typeId === 'naidan') {
        if (!naidanRelicGranted && eRelic && global.NaiwaSkills) {
          if (typeof global.NaiwaSkills.grantRelic === 'function') {
            relicGrantedNow = !!global.NaiwaSkills.grantRelic(eRelic);
          } else if (typeof global.NaiwaSkills.applyRelic === 'function') {
            relicGrantedNow = !!global.NaiwaSkills.applyRelic(eRelic);
          }
          naidanRelicGranted = true;
        }
      } else if (eRelic && global.NaiwaSkills) {
        if (typeof global.NaiwaSkills.grantRelic === 'function') {
          relicGrantedNow = !!global.NaiwaSkills.grantRelic(eRelic);
        } else if (typeof global.NaiwaSkills.applyRelic === 'function') {
          relicGrantedNow = !!global.NaiwaSkills.applyRelic(eRelic);
        }
      }
      if (global.NaiwaSkills && global.NaiwaSkills.grantFreeUpgrade) {
        global.NaiwaSkills.grantFreeUpgrade((enemy.cfg && enemy.cfg.freeUpgradeChoices) || 1);
      }
      if (callbacks.onEasterBossKilled) callbacks.onEasterBossKilled(enemy);
      if (callbacks.onAlert) {
        if (enemy.typeId === 'naidan' && !relicGrantedNow) {
          callbacks.onAlert(
            '🥚 彩蛋讨伐',
            '击败【' + enemy.shortName + '】！',
            '掉落海量经验与急救血包！（不碎奶蛋壳永久祝福全局仅限获得一次）',
            'easter'
          );
        } else {
          var sumText = (eRelic && eRelic.bannerSummary) || (eRelic && eRelic.desc) || '全属性强化';
          callbacks.onAlert(
            '🎁 彩蛋讨伐祝福',
            '🎁 击败【' + enemy.shortName + '】！获得永久祝福：' + sumText,
            '并掉落 ' + ((enemy.cfg && enemy.cfg.medkitDrops) || 3) + ' 个急救血包、海量经验' + ((enemy.cfg && enemy.cfg.bonusGoldChest) ? '、额外黄金宝箱' : '') + '及免费升级！',
            'easter'
          );
        }
      }
    } else if (enemy.bossCategory === 'brother') {
      if (runStats) runStats.bossesDefeated.brothers[enemy.brotherId] = true;
      if (trueFightState === 'true_battle' && finalBoss && !finalBoss.dead) {
        brotherSouls.push({ x: enemy.x, y: enemy.y, name: enemy.shortName, time: 0, target: finalBoss });
        return;
      }
      var bRew = (enemy.cfg && enemy.cfg.rewards) || {};
      if (W) {
        var bMk = bRew.medkitDrops || 2;
        for (var bmi = 0; bmi < bMk; bmi++) {
          W.spawnPickup('medkit', enemy.x + randRange(-55, 55), enemy.y + randRange(-55, 55), { value: 0 });
        }
        var bGolds = bRew.goldOrbs || 10;
        for (var bgi = 0; bgi < bGolds; bgi++) {
          W.spawnExpOrb(enemy.x + randRange(-60, 60), enemy.y + randRange(-60, 60), 'gold', 180);
        }
      }
      if (global.NaiwaSkills && global.NaiwaSkills.grantFreeUpgrade) {
        global.NaiwaSkills.grantFreeUpgrade(bRew.freeUpgradeChoices || 1);
      }
      if (callbacks.onScreenShake) callbacks.onScreenShake(12);
      if (callbacks.onBrotherDefeated) callbacks.onBrotherDefeated(enemy);
      if (callbacks.onAlert) {
        callbacks.onAlert(
          '兄弟击倒',
          ((enemy.cfg && enemy.cfg.icon) || '') + ' ' + enemy.shortName + ' 已被击败！',
          '掉落 2 个大血包与免费强化回血，继续收割剩余目标！',
          'easter'
        );
      }
      checkTrueBattleVictory();
    } else if (enemy.bossCategory === 'final') {
      if (runStats && enemy.phase === 3) runStats.bossesDefeated.brothers.naiwa = true;
      if (trueFightState === 'true_battle') {
        if (global.NaiwaAudio && global.NaiwaAudio.stopFinaleLaugh) {
          global.NaiwaAudio.stopFinaleLaugh();
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(18);
        if ((brotherNiulai && !brotherNiulai.dead) || (brotherDaishu && !brotherDaishu.dead)) {
          if (callbacks.onAlert) {
            callbacks.onAlert('主谋击倒', '🔥 完全体大笑奶蛙已倒下！', '狂暴音波停止！快收割剩余的牛来与袋鼠兄弟！', 'easter');
          }
        }
        checkTrueBattleVictory();
      } else {
        finalBossDefeated = true;
        enemyProjectiles.length = 0;
        sonicWaves.length = 0;
        telegraphs.length = 0;
        acidPools.length = 0;
        vortexes.length = 0;
        fartClouds.length = 0;
        slowPits.length = 0;
        kingWaves.length = 0;
        dragonBeams.length = 0;
        sheepMirrors.length = 0;
        littleNaiwas.length = 0;
        candies.length = 0;
        zodiacSouls.length = 0;
        clearBossHazardPuddlesByKind('naiwa_fart');
        if (callbacks.onScreenShake) callbacks.onScreenShake(20);
        if (callbacks.onFinalBossDefeated) callbacks.onFinalBossDefeated(enemy, { trueEnding: false });
      }
    } else if (enemy.bossCategory === 'naichong') {
      if (runStats) runStats.bossesDefeated.naichongP2 = true;
      naichongDefeated = true;
      trueFightState = 'naichong_defeated';
      naichongSegmentProxies.length = 0;
      clearNaichongHazards();
      naichongPoisonOrbs.length = 0;
      naichongPoisonClouds.length = 0;
      clearBossHazardPuddlesByKind('naichong_slime');
      // 清除所有残余奶虫中立召唤体与敌弹
      enemyProjectiles.length = 0;
      sonicWaves.length = 0;
      telegraphs.length = 0;
      acidPools.length = 0;
      vortexes.length = 0;
      fartClouds.length = 0;
      slowPits.length = 0;
      kingWaves.length = 0;
      dragonBeams.length = 0;
      sheepMirrors.length = 0;
      littleNaiwas.length = 0;
      abyssSouls.length = 0;
      holyDescents.length = 0;
      for (var nci = enemies.length - 1; nci >= 0; nci--) {
        if (enemies[nci] && (enemies[nci].isNaichongSummon || enemies[nci].isPoisonWorm)) {
          enemies[nci].dead = true;
        }
      }
      if (W) {
        var segList = enemy.segments || [];
        for (var dsi = 0; dsi < segList.length; dsi++) {
          W.spawnBurst(segList[dsi].x, segList[dsi].y, 14, dsi === 0 ? '#FEF08A' : '#F59E0B', 260, 'dot');
        }
        W.spawnRing(enemy.x, enemy.y, 560, '#FACC15', 14, 0.85);
        W.spawnRing(enemy.x, enemy.y, 420, '#C084FC', 10, 0.72);
      }
      if (callbacks.onScreenShake) callbacks.onScreenShake(26);
      if (callbacks.onNaichongDefeated) {
        callbacks.onNaichongDefeated(enemy);
      } else if (callbacks.onFinalBossDefeated) {
        callbacks.onFinalBossDefeated(enemy, { trueEnding: true, naichongDefeated: true });
      }
    } else if (enemy.isNaigeEgg) {
      if (W) {
        W.spawnExpOrb(enemy.x - 10, enemy.y, 'blue', 18);
        W.spawnExpOrb(enemy.x + 10, enemy.y, 'purple', 55);
      }
    } else if (enemy.isBasketballChick) {
      if (W) {
        W.spawnExpOrb(enemy.x - 8, enemy.y, 'purple', 55);
        W.spawnExpOrb(enemy.x + 8, enemy.y, 'blue', 18);
        if (Math.random() < 0.24) {
          W.spawnPickup('heart', enemy.x, enemy.y, { value: 0 });
        }
      }
    } else if (enemy.isPoisonWorm) {
      if (naichong && !naichong.dead) {
        spawnAbyssSoul(enemy.x, enemy.y, naichong, false, '小奶毒虫', '#A855F7');
      }
      var pwCfg = (getCfg().NAICHONG && getCfg().NAICHONG.poisonWorm) || {};
      var poolR = pwCfg.deathPoolRadius || 68;
      var poolDur = pwCfg.deathPoolDuration || 2.2;
      var poolSlow = pwCfg.deathPoolSlow != null ? pwCfg.deathPoolSlow : 0.35;
      var poolSlowFactor = pwCfg.deathPoolSlowFactor != null ? pwCfg.deathPoolSlowFactor : (1 - poolSlow);
      var maxWormPools = pwCfg.maxActivePools || 14;
      var wormPoolCount = 0;
      var oldestWormIdx = -1;
      for (var wpi = 0; wpi < acidPools.length; wpi++) {
        if (acidPools[wpi] && acidPools[wpi].isWormPool) {
          wormPoolCount++;
          if (oldestWormIdx < 0) oldestWormIdx = wpi;
        }
      }
      if (wormPoolCount >= maxWormPools && oldestWormIdx >= 0) {
        acidPools.splice(oldestWormIdx, 1);
      }
      if (acidPools.length >= 34) acidPools.shift();
      acidPools.push({
        x: enemy.x,
        y: enemy.y,
        radius: poolR,
        timer: poolDur,
        damage: Math.max(4, Math.round((pwCfg.deathPoolDamagePerSec || 18) * 0.45)),
        tickTimer: 0.15,
        venomMist: false,
        isWormPool: true,
        isSlowPool: true,
        isPoisonWormPool: true,
        ownerName: getEnemyKillerName(enemy) || '小奶毒虫',
        skillName: '死亡毒液',
        kind: 'poison_worm',
        type: 'worm_slow',
        source: 'poison_worm',
        slow: poolSlow,
        slowFactor: poolSlowFactor,
        seed: Math.random() * 10
      });
      if (W) {
        W.spawnRing(enemy.x, enemy.y, poolR, '#BEF264', 4, 0.35);
        W.spawnBurst(enemy.x, enemy.y, 8, '#D9F99D', 140, 'dot');
        W.spawnExpOrb(enemy.x, enemy.y, 'purple', 55);
      }
    } else if (enemy.isGoldElite) {
      if (W) {
        W.spawnExpOrb(enemy.x - 12, enemy.y, 'gold', 180);
        W.spawnExpOrb(enemy.x + 12, enemy.y, 'purple', 55);
      }
    } else if (!enemy.isLaughFrogling) {
      if (W) W.spawnEnemyDrops(enemy.x, enemy.y, waveCfg, null, false);
    }
  }

  function updateBrotherSouls(dt) {
    var W = global.NaiwaWorld;
    for (var i = brotherSouls.length - 1; i >= 0; i--) {
      var soul = brotherSouls[i];
      var boss = soul.target;
      soul.time += dt;
      if (boss.dead) {
        brotherSouls.splice(i, 1);
        if (W) {
          W.spawnPickup('medkit', soul.x, soul.y);
          W.spawnExpOrb(soul.x, soul.y, 'gold', 180);
        }
        continue;
      }
      var dist = Math.hypot(boss.x - soul.x, boss.y - soul.y);
      var speed = Math.max(820, dist / Math.max(0.04, 0.72 - soul.time));
      if (dist > boss.radius * 0.42 && soul.time < 0.76) {
        soul.x += (boss.x - soul.x) / dist * Math.min(dist, speed * dt);
        soul.y += (boss.y - soul.y) / dist * Math.min(dist, speed * dt);
        continue;
      }
      brotherSouls.splice(i, 1);
      var tf = boss.cfg.trueForm;
      boss.fusionCount++;
      boss.fusionStartRadius = boss.radius;
      boss.fusionTargetRadius = tf.radius * (1 + tf.fusionGrowth * boss.fusionCount);
      boss.fusionGrowTime = 0;
      var heal = Math.min(boss.maxHp - boss.hp, boss.maxHp * tf.fusionHeal);
      boss.hp += heal;
      var summonInterval = Math.max(3, tf.summonCooldown - boss.fusionCount * 2);
      boss.timers.trueSummon = Math.max(0, Math.min(summonInterval, boss.timers.trueSummon - 2));
      if (W) {
        W.spawnRing(boss.x, boss.y, boss.fusionTargetRadius * 1.65, '#FFD447', 10, 0.60);
        W.spawnBurst(boss.x, boss.y, 28, '#FF9D4D', 240, 'dot');
        W.spawnFloatingText(boss.x, boss.y - boss.radius, '+' + Math.ceil(heal) + ' HP', '#9EF39B', true);
      }
      if (callbacks.onAlert) callbacks.onAlert('兄弟融合', '🔥 ' + soul.name + '融入大笑奶蛙！', '体型成长、回血，生肖召唤大幅加速（-2秒）！', 'rage');
      if (callbacks.onScreenShake) callbacks.onScreenShake(13);
    }
  }

  function spawnZodiacSoul(x, y, zodiacId, targetBoss) {
    if (!targetBoss || targetBoss.dead) return;
    var skillId = ZODIAC_TO_SKILL[zodiacId];
    if (!skillId) return;
    var meta = ZODIAC_SOUL_META[zodiacId] || { color: '#FACC15', icon: '✨', name: zodiacId };
    zodiacSouls.push({
      x: x, y: y, startX: x, startY: y,
      zodiacId: zodiacId, skillId: skillId,
      color: meta.color, icon: meta.icon, name: meta.name,
      target: targetBoss, time: 0, duration: 0.72,
      trail: []
    });
  }

  function updateZodiacSouls(dt, player) {
    var W = global.NaiwaWorld;
    for (var i = zodiacSouls.length - 1; i >= 0; i--) {
      var s = zodiacSouls[i];
      var boss = s.target;
      if (!boss || boss.dead) {
        zodiacSouls.splice(i, 1);
        continue;
      }
      var bossWeak = !!(boss.milkArmor && boss.milkArmor.weakTimer > 0);
      s.interruptible = bossWeak;
      if (bossWeak && player && !player.dead && Math.hypot(player.x - s.x, player.y - s.y) <= 68) {
        zodiacSouls.splice(i, 1);
        if (W) {
          W.spawnRing(s.x, s.y, 88, '#38BDF8', 6, 0.40);
          W.spawnBurst(s.x, s.y, 16, '#7DD3FC', 200, 'dot');
          W.spawnPickup('heart', s.x, s.y, { value: 0 });
          W.spawnExpOrb(s.x, s.y, 'purple', 55);
          W.spawnFloatingText(s.x, s.y - 18, '⚡ 截断残魂！掉落补给球！', '#38BDF8', true);
        }
        continue;
      }
      s.time += dt;
      s.trail.push({ x: s.x, y: s.y });
      if (s.trail.length > 9) s.trail.shift();
      var dx = boss.x - s.x;
      var dy = boss.y - s.y;
      var dist = Math.hypot(dx, dy) || 1;
      var baseSpeed = Math.max(760, dist / Math.max(0.05, s.duration - s.time));
      var speed = bossWeak ? baseSpeed * 0.62 : baseSpeed;
      var maxFlyTime = bossWeak ? 1.45 : 0.85;
      if (dist > (boss.radius || 96) * 0.45 && s.time < maxFlyTime) {
        var step = Math.min(dist, speed * dt);
        s.x += (dx / dist) * step;
        s.y += (dy / dist) * step;
        continue;
      }
      zodiacSouls.splice(i, 1);
      if (boss.milkArmor && boss.milkArmor.weakTimer > 0) {
        if (W) {
          W.spawnRing(s.x, s.y, 96, '#38BDF8', 6, 0.42);
          W.spawnBurst(s.x, s.y, 16, '#7DD3FC', 200, 'dot');
          W.spawnPickup('heart', s.x, s.y, { value: 0 });
          W.spawnExpOrb(s.x, s.y, 'purple', 55);
          W.spawnFloatingText(boss.x, boss.y - (boss.radius || 96) - 24, '💥 破甲震碎' + s.name + '残魂！吸魂打断！', '#38BDF8', true);
        }
        continue;
      }
      if (!boss.zodiacEmpowered) boss.zodiacEmpowered = {};
      boss.zodiacEmpowered[s.skillId] = (boss.zodiacEmpowered[s.skillId] || 0) + 1;
      var zAbs = (boss.cfg && boss.cfg.zodiacAbsorb) || { dmgPerStack: 0.07, spdPerStack: 0.03, maxStacks: 12 };
      var prevStacks = boss.zodiacAbsorbStacks || 0;
      boss.zodiacAbsorbStacks = Math.min(zAbs.maxStacks || 12, prevStacks + 1);
      boss.zodiacAbsorbDmgMult = 1 + boss.zodiacAbsorbStacks * (zAbs.dmgPerStack || 0.07);
      boss.zodiacAbsorbSpdMult = 1 + boss.zodiacAbsorbStacks * (zAbs.spdPerStack || 0.03);
      if (W) {
        W.spawnRing(boss.x, boss.y, (boss.radius || 96) * 2.1, s.color, 7, 0.45);
        W.spawnBurst(boss.x, boss.y, 14, s.color, 200, 'dot');
        W.spawnFloatingText(boss.x, boss.y - (boss.radius || 96) - 24, s.icon + ' 吸收' + s.name + '残魂！(' + boss.zodiacAbsorbStacks + '层)', s.color, true);
        if (prevStacks < 3 && boss.zodiacAbsorbStacks >= 3) {
          W.spawnFloatingText(boss.x, boss.y - (boss.radius || 96) - 48, '✨ 吸魂3层：并发提速 & 挂载延长！', '#E879F9', true);
        } else if (prevStacks < 6 && boss.zodiacAbsorbStacks >= 6) {
          W.spawnFloatingText(boss.x, boss.y - (boss.radius || 96) - 48, '🟣 吸魂6层：镜像+1 & 小奶娃强化！', '#C084FC', true);
        } else if (prevStacks < 10 && boss.zodiacAbsorbStacks >= 10) {
          W.spawnRing(boss.x, boss.y, (boss.radius || 96) * 3.0, '#A855F7', 11, 0.65);
          W.spawnFloatingText(boss.x, boss.y - (boss.radius || 96) - 48, '🔥 满魂10层：深渊百兽共鸣！', '#F0ABFC', true);
        }
      }
    }
  }

  function spawnAbyssSoul(x, y, targetBoss, isBig, label, color) {
    if (!targetBoss || targetBoss.dead) return;
    if (!isBig && abyssSouls.length > 18) return;
    abyssSouls.push({
      x: x, y: y, target: targetBoss,
      isBig: !!isBig, label: label || '残魂',
      color: color || (isBig ? '#E879F9' : '#A855F7'),
      time: 0, duration: isBig ? 0.68 : 0.48,
      trail: []
    });
  }

  function updateAbyssSouls(dt) {
    var W = global.NaiwaWorld;
    for (var i = abyssSouls.length - 1; i >= 0; i--) {
      var s = abyssSouls[i];
      var boss = s.target;
      if (!boss || boss.dead) {
        abyssSouls.splice(i, 1);
        continue;
      }
      s.time += dt;
      s.trail.push({ x: s.x, y: s.y });
      if (s.trail.length > (s.isBig ? 8 : 5)) s.trail.shift();
      var dx = boss.x - s.x;
      var dy = boss.y - s.y;
      var dist = Math.hypot(dx, dy) || 1;
      var speed = Math.max(s.isBig ? 820 : 960, dist / Math.max(0.05, s.duration - s.time));
      if (dist > (boss.radius || 100) * 0.48 && s.time < 0.85) {
        var step = Math.min(dist, speed * dt);
        s.x += (dx / dist) * step;
        s.y += (dy / dist) * step;
        continue;
      }
      abyssSouls.splice(i, 1);
      var aCfg = (boss.cfg && boss.cfg.abyssSoul) || { wormsPerCharge: 5, maxCharges: 2, maxStacks: 6 };
      if (!boss.abyssSoul) boss.abyssSoul = { wormCount: 0, charges: 0, stacks: 0, empowerCd: 0 };
      var st = boss.abyssSoul;
      var gainedCharge = false;
      if (s.isBig) {
        st.charges = Math.min(aCfg.maxCharges || 2, st.charges + 1);
        st.stacks = Math.min(aCfg.maxStacks || 6, st.stacks + 1);
        gainedCharge = true;
      } else {
        st.wormCount++;
        if (st.wormCount >= (aCfg.wormsPerCharge || 5)) {
          st.wormCount = 0;
          st.charges = Math.min(aCfg.maxCharges || 2, st.charges + 1);
          st.stacks = Math.min(aCfg.maxStacks || 6, st.stacks + 1);
          gainedCharge = true;
        }
      }
      if (gainedCharge && W) {
        W.spawnRing(boss.x, boss.y, (boss.radius || 100) * 2.15, s.color, 7, 0.45);
        W.spawnBurst(boss.x, boss.y, 14, '#E879F9', 210, 'dot');
        W.spawnFloatingText(boss.x, boss.y - (boss.radius || 100) - 24, '🟣 深渊噬魂蓄能 (' + st.charges + '/' + (aCfg.maxCharges || 2) + ')', '#E879F9', true);
      }
    }
  }

  function updateAbyssRifts(dt, player) {
    var S = global.NaiwaSkills;
    for (var i = abyssRifts.length - 1; i >= 0; i--) {
      var r = abyssRifts[i];
      if (!r || r.dead) {
        abyssRifts.splice(i, 1);
        continue;
      }
      if (r.state === 'warn') {
        r.timer -= dt;
        if (r.timer <= 0) {
          r.state = 'active';
          if (callbacks.onScreenShake) callbacks.onScreenShake(7);
          if (!r.firedOrbs) {
            r.firedOrbs = true;
            var orbCount = r.orbCount || 4;
            var orbSpeed = r.orbSpeed || 205;
            var orbDamage = r.orbDamage || 46;
            var orbRadius = r.orbRadius || 10;
            for (var k = 0; k < orbCount; k++) {
              var ang = r.rot + Math.PI * 0.25 + k * (TWO_PI / orbCount);
              var orb = spawnEnemyProjectile(
                r.x, r.y,
                Math.cos(ang) * orbSpeed, Math.sin(ang) * orbSpeed,
                orbDamage, orbRadius, '#E879F9',
                false, 0, 'abyss_star'
              );
              if (orb) {
                orb.ownerName = r.ownerName || '深渊奶虫';
                orb.skillName = '深渊裂隙';
                orb.isProjectile = true;
                orb.isNightmarePurple = true;
                orb.life = 4.2;
              }
            }
          }
        }
      } else if (r.state === 'active') {
        r.activeTimer -= dt;
        r.tickTimer -= dt;
        if (r.tickTimer <= 0 && player && !player.dead && S && S.damagePlayer) {
          var dx = player.x - r.x;
          var dy = player.y - r.y;
          var cosR = Math.cos(r.rot);
          var sinR = Math.sin(r.rot);
          var lx = Math.abs(dx * cosR + dy * sinR);
          var ly = Math.abs(-dx * sinR + dy * cosR);
          var halfL = (r.crossLength || 260) * 0.5;
          var halfW = (r.crossWidth || 34) * 0.5;
          var pr = player.radius || 16;
          var hitBeam1 = (lx <= halfL + pr && ly <= halfW + pr);
          var hitBeam2 = (ly <= halfL + pr && lx <= halfW + pr);
          if (hitBeam1 || hitBeam2) {
            S.damagePlayer(
              r.damage, r.x, r.y, enemies,
              makeDamageOpts(r.ownerName, '深渊裂隙', { isBeam: true, isNightmarePurple: true })
            );
            r.tickTimer = r.tickInterval;
          }
        }
        if (r.activeTimer <= 0) {
          r.dead = true;
          abyssRifts.splice(i, 1);
        }
      }
    }
  }

  function hasAliveOrDescendingNaige() {
    if (holyDescents.length > 0) return true;
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e && !e.dead && e.bossCategory === 'mid_naige') return true;
    }
    return false;
  }

  function spawnNaichongNaigeDescent(boss, player) {
    if (!boss || boss.dead || hasAliveOrDescendingNaige()) return false;
    var W = global.NaiwaWorld;
    var anchorX = player ? player.x : boss.x;
    var anchorY = player ? player.y : boss.y;
    var pos = (W && W.findSafeSpawnPos)
      ? W.findSafeSpawnPos(anchorX, anchorY, 220, 360, 68)
      : { x: anchorX + 260, y: anchorY - 90 };
    holyDescents.push({
      x: pos.x, y: pos.y,
      timer: 0.90, duration: 0.90,
      boss: boss
    });
    if (W) {
      W.spawnRing(pos.x, pos.y, 175, '#A855F7', 8, 0.88);
      W.spawnRing(pos.x, pos.y, 145, '#FEF08A', 5, 0.80);
      W.spawnFloatingText(pos.x, pos.y - 78, '✨ 圣光降临！奶鸽复出！！', '#E879F9', true);
    }
    naichongNaigeGuaranteed = true;
    if (global.NaiwaAudio && global.NaiwaAudio.playBossAlert) global.NaiwaAudio.playBossAlert('final');
    if (callbacks.onAlert) {
      callbacks.onAlert('🕊️ 圣光降临', '圣光柱贯穿战场！终局二阶段【奶鸽】再度降临！', '注意规避【螺旋羽幕】！击杀必掉 1 颗奶糖 + 1 个急救血包！', 'easter');
    }
    return true;
  }

  function updateHolyDescents(dt, player) {
    var W = global.NaiwaWorld;
    for (var i = holyDescents.length - 1; i >= 0; i--) {
      var hd = holyDescents[i];
      hd.timer -= dt;
      if (hd.timer > 0) continue;
      holyDescents.splice(i, 1);
      if (!naichong || naichong.dead) continue;
      var cfg = getCfg().MID_BOSS_NAIGE || {};
      var ncSum = (getCfg().NAICHONG && getCfg().NAICHONG.summons && getCfg().NAICHONG.summons.scaling && getCfg().NAICHONG.summons.scaling.naige) || {};
      var p2 = cfg.phase2 || {};
      var eCfg = cfg.egg || {};
      var baseR = cfg.phase2Radius || 62;
      var endHp = Math.round((ncSum.hp || 240000) * getNaichongSummonHpMult(naichong));
      var endNaige = {
        uid: nextUid++,
        isBoss: true,
        isNaichongSummon: true,
        bossCategory: 'mid_naige',
        neverDespawn: true,
        typeId: 'naige',
        kind: 'naige',
        name: '圣光降临·奶鸽',
        shortName: '圣光奶鸽',
        cfg: cfg,
        phase: 2,
        phase2TransitionTimer: 0,
        dropInTimer: 0,
        dropInDur: 0,
        invulnerable: false,
        baseRadius: baseR,
        targetRadius: baseR,
        x: hd.x,
        y: hd.y,
        vx: 0,
        vy: 0,
        radius: baseR,
        hp: endHp,
        maxHp: endHp,
        selfHealedTotal: 0,
        maxSelfHeal: endHp * 0.35,
        speed: Math.round((p2.speed || 168) * (ncSum.speedMult || 1.15)),
        damage: Math.round((p2.contactDamage || 40) * (ncSum.dmgMult || 1.30)),
        weight: 30,
        facing: 1,
        animPhase: 0,
        hitFlash: 0,
        slowTimer: 0,
        slowAmount: 0,
        kbVx: 0,
        kbVy: 0,
        frenzyTimer: 0,
        jumpHeight: 0,
        state: 'chase',
        stateTimer: 0,
        actionDirX: 1,
        actionDirY: 0,
        castPoseTimer: 0.6,
        diveDrTimer: 0,
        spiralAngle: 0,
        spiralFireTimer: 0,
        spiralElapsed: 0,
        spiralReversed: false,
        timers: {
          egg: randRange(eCfg.phase2IntervalMin || 2.8, eCfg.phase2IntervalMax || 3.6),
          feather: 1.8,
          dive: 99,
          spiral: 2.2,
          heal: 6.5,
          ult: 7.5
        },
        dead: false
      };
      enemies.push(endNaige);
      if (W) {
        W.spawnRing(hd.x, hd.y, 265, '#A855F7', 10, 0.60);
        W.spawnRing(hd.x, hd.y, 220, '#E879F9', 7, 0.52);
        W.spawnRing(hd.x, hd.y, 160, '#FEF08A', 6, 0.42);
        W.spawnBurst(hd.x, hd.y, 18, '#A855F7', 270, 'dot');
        W.spawnBurst(hd.x, hd.y, 16, '#FEF08A', 240, 'dot');
      }
      if (callbacks.onScreenShake) callbacks.onScreenShake(10);
      // 落地瞬间向四周散射一圈圣羽弹幕
      for (var fk = 0; fk < 8; fk++) {
        var fang = (TWO_PI / 8) * fk;
        tagHazardSource(spawnEnemyProjectile(hd.x, hd.y, Math.cos(fang) * 320, Math.sin(fang) * 320, Math.round((p2.featherDamage || 26) * 0.9), 10, '#FEF08A', false, 0, 'spiral_feather'), endNaige, '圣光羽爆');
      }
    }
  }

  function checkTrueBattleVictory() {
    if (trueFightState !== 'true_battle') return false;
    var fDead = !finalBoss || finalBoss.dead;
    var nDead = !brotherNiulai || brotherNiulai.dead;
    var dDead = !brotherDaishu || brotherDaishu.dead;
    if (fDead && nDead && dDead) {
      triBrothersCleared = true;
      trueEndingAchieved = true;
      finalBossDefeated = true;
      trueFightState = 'naichong_prelude';
      naichongPreludeTimer = 0;
      naichongCrackTriggered = false;

      if (global.NaiwaAudio) {
        if (global.NaiwaAudio.stopFinaleLaugh) global.NaiwaAudio.stopFinaleLaugh();
        if (global.NaiwaAudio.stopKangarooVoice) global.NaiwaAudio.stopKangarooVoice();
      }
      enemyProjectiles.length = 0;
      sonicWaves.length = 0;
      telegraphs.length = 0;
      acidPools.length = 0;
      vortexes.length = 0;
      fartClouds.length = 0;
      slowPits.length = 0;
      kingWaves.length = 0;
      dragonBeams.length = 0;
      clearBossHazardPuddlesByKind('naiwa_fart');
      clearNaichongHazards();
      // 清除残余小怪与炸弹生肖，给玩家 8 秒干净喘息期
      for (var ci = enemies.length - 1; ci >= 0; ci--) {
        var ce = enemies[ci];
        if (!ce || ce.dead) continue;
        if (!ce.isBoss || ce.isRollCallMini || ce.blastConfig) {
          ce.dead = true;
        }
      }

      var W = global.NaiwaWorld;
      var cfg = getCfg();
      var ncCfg = cfg.NAICHONG || {};
      var candyCfg = ncCfg.candy || (cfg.FINAL_BOSS && cfg.FINAL_BOSS.candy) || { minDist: 160, maxDist: 360, maxActive: 2 };
      var curP = global.NaiwaSkills && global.NaiwaSkills.getPlayer ? global.NaiwaSkills.getPlayer() : null;
      if (W && curP) {
        W.spawnRing(curP.x, curP.y, 460, '#FACC15', 10, 0.7);
        W.spawnBurst(curP.x, curP.y, 28, '#FFE066', 240, 'dot');
        // 喘息补给：刷出 1 颗奶糖 + 2 个急救血包
        var preCandies = ncCfg.preludeCandies != null ? ncCfg.preludeCandies : 1;
        for (var pci = 0; pci < preCandies; pci++) {
          spawnCandy(curP, candyCfg);
        }
        var preMedkits = ncCfg.preludeMedkits != null ? ncCfg.preludeMedkits : 2;
        if (W.spawnArenaMedkits) {
          W.spawnArenaMedkits(curP, preMedkits);
        } else {
          for (var pmi = 0; pmi < preMedkits; pmi++) {
            var pPos = W.findSafeSpawnPos(curP.x, curP.y, 170, 320, 20);
            W.spawnPickup('medkit', pPos.x, pPos.y, { value: 0 });
          }
        }
      }
      if (callbacks.onScreenShake) callbacks.onScreenShake(18);
      if (callbacks.onTriBrothersCleared) callbacks.onTriBrothersCleared(finalBoss);
      if (callbacks.onAlert) {
        var preSecText = Math.round(ncCfg.preludeDuration != null ? ncCfg.preludeDuration : 8);
        callbacks.onAlert(
          '🎉 三兄弟全灭？',
          '🎉 三兄弟全灭……等等，东北角地底好像有什么东西在动？！',
          '已锁存三兄弟通关荣耀！抓紧 ' + preSecText + ' 秒拾取奶糖与急救血包，迎战禁忌存在！',
          'fake_win'
        );
      }
      return true;
    }
    return false;
  }

  function triggerClearBomb(bossDamage, originX, originY, elapsedSec) {
    var dmg = bossDamage || 480;
    var W = global.NaiwaWorld;
    if (callbacks.onScreenShake) callbacks.onScreenShake(14);
    if (W && originX != null) {
      W.cutGrassInCircle(originX, originY, 420, elapsedSec);
    }

    // 清屏同样在毒弹停止的位置结算毒雾。
    for (var bullet = 0; bullet < enemyProjectiles.length; bullet++) {
      finishEnemyProjectile(enemyProjectiles[bullet]);
    }
    enemyProjectiles.length = 0;

    for (var i = enemies.length - 1; i >= 0; i--) {
      var e = enemies[i];
      if (!e || e.dead) continue;
      if (e.isSleepingFinal || e.isAllyDounai) continue;
      if (e.isBoss) {
        // 彩蛋与 Boss 不秒杀，造成重创（未激怒的中立彩蛋不受全屏炸弹误伤激怒）
        if (e.bossCategory !== 'easter') {
          if (W) W.spawnFloatingText(e.x, e.y - e.radius, '-' + dmg, '#FB923C', true);
          damageEnemy(e, dmg, true, 0, 0, 0, elapsedSec);
        }
      } else {
        if (runStats) {
          runStats.totalDamageDealt += Math.max(0, e.hp);
          runStats.maxSingleHit = Math.max(runStats.maxSingleHit, e.hp);
        }
        killEnemy(e, elapsedSec);
      }
    }
  }

  /* ========================================================================
     4. 危险物生成辅助（声波 / 弹幕 / 红圈与红线预警 / 酸液池 / 引力漩涡）
     ======================================================================== */
  var MAX_ENEMY_PROJECTILES = 220;
  var MAX_SONIC_WAVES = 24;
  var MAX_TELEGRAPHS = 40;
  var MAX_VORTEXES = 8;
  var enemyProjPool = [];

  function spawnSonicWave(x, y, speed, maxRadius, damage, isPhase2, thickness, alreadyScaled, extra) {
    if (sonicWaves.length >= MAX_SONIC_WAVES) {
      sonicWaves.shift();
    }
    var fCfg = getCfg().FINAL_BOSS || {};
    var waveMult = alreadyScaled ? 1.0 : (fCfg.WAVE_DAMAGE_MULT != null ? fCfg.WAVE_DAMAGE_MULT : 0.30);
    var finalDamage = Math.max(6, Math.round((damage || 22) * waveMult));
    sonicWaves.push({
      x: x,
      y: y,
      radius: 26,
      prevRadius: 26,
      maxRadius: nightmareRange(maxRadius || 520),
      speed: speed || 260,
      damage: finalDamage,
      isPhase2: !!isPhase2,
      thickness: nightmareRange(thickness || (isPhase2 ? 12 : 9)),
      isFrenzyWave: !!(extra && extra.isFrenzyWave),
      laughSpeedBonus: (extra && extra.laughSpeedBonus) || 0,
      laughSpeedDuration: (extra && extra.laughSpeedDuration) || 0,
      owner: (extra && extra.owner) || null,
      ownerName: (extra && extra.ownerName) || (extra && extra.owner ? getEnemyKillerName(extra.owner) : ''),
      skillName: (extra && extra.skillName) || '',
      buffedIds: {},
      hitPlayer: false
    });
  }

  function spawnFinalLaughWave(boss, speed, radius, damage, thickness) {
    var phase2 = boss.cfg.phase2;
    var tf = boss.cfg.trueForm;
    var phase3 = boss.phase === 3;
    var stacks = boss.fullFusionStacks;
    var ramp = tf.fullFusionRamp;
    spawnSonicWave(boss.x, boss.y, speed, radius, damage, boss.phase >= 2, thickness, true, {
      owner: boss,
      ownerName: getEnemyKillerName(boss) || '大笑奶蛙',
      skillName: '狂笑音波',
      isFrenzyWave: phase3,
      laughSpeedBonus: phase3 ? tf.zodiacLaughBurstBonus + ramp.laughSpeedBonusPerStack * stacks : (boss.phase === 2 ? phase2.laughSpeedBonus : 0),
      laughSpeedDuration: phase3 ? tf.zodiacLaughBurstDuration + ramp.laughDurationBonusPerStack * stacks : phase2.laughSpeedDuration
    });
  }

  function clearEnemySlows(enemy) {
    if (!enemy) return;
    enemy.slowTimer = 0;
    enemy.slowAmount = 0;
    enemy.cheeseTrailSlowTimer = 0;
    enemy.cheeseTrailSlowFactor = 1;
    enemy.thunderSlowTimer = 0;
    enemy.thunderSlowFactor = 1;
  }

  function isEnemySlowImmune(enemy) {
    if (!enemy || enemy.isAllyDounai) return false;
    var cat = enemy.bossCategory;
    var tid = enemy.typeId || enemy.kind;
    // 大笑奶蛙全阶段（一/二/三阶段融合形态）、牛来、袋鼠、奶虫全阶段（一/二阶段）免疫减速
    if (cat === 'final' || tid === 'naiwa') return true;
    if (enemy.brotherId === 'niulai' || enemy.brotherId === 'daishu' || tid === 'niulai' || tid === 'daishu') return true;
    if (cat === 'naichong' || tid === 'naichong' || enemy.isNaichongSegment) return true;
    // 奶马加速冲刺阶段、狂暴/加速阶段免疫减速
    if (tid === 'horse' && ((enemy.horseSprintTimer || 0) > 0 || (enemy.sprintDrTimer || 0) > 0 || (enemy.panicTimer || 0) > 0 || (enemy.frenzyTimer || 0) > 0 || (enemy._naishuRage && enemy._naishuRage.active))) return true;
    return false;
  }

  function enemySlowFactor(enemy, slowResistance) {
    if (!enemy || isEnemySlowImmune(enemy)) return 1;
    var resist = (typeof slowResistance === 'number' && Number.isFinite(slowResistance)) ? slowResistance : 1;
    var slowAmt = (typeof enemy.slowAmount === 'number' && Number.isFinite(enemy.slowAmount)) ? enemy.slowAmount : 0;
    var factor = (enemy.slowTimer || 0) > 0 ? Math.max(0.1, Math.min(1, 1 - slowAmt * resist)) : 1;
    if ((enemy.cheeseTrailSlowTimer || 0) > 0 && typeof enemy.cheeseTrailSlowFactor === 'number' && Number.isFinite(enemy.cheeseTrailSlowFactor)) {
      factor = Math.min(factor, Math.max(0.1, Math.min(1, enemy.cheeseTrailSlowFactor)));
    }
    if ((enemy.thunderSlowTimer || 0) > 0 && typeof enemy.thunderSlowFactor === 'number' && Number.isFinite(enemy.thunderSlowFactor)) {
      factor = Math.min(factor, Math.max(0.1, Math.min(1, enemy.thunderSlowFactor)));
    }
    return factor;
  }

  function enemySpeedBuff(enemy) {
    var frenzyBonus = enemy.frenzyTimer > 0 ? 0.30 : 0;
    var laughBonus = enemy.laughBurstTimer > 0 ? enemy.laughBurstBonus : 0;
    var mult = 1 + Math.max(frenzyBonus, laughBonus);
    if ((enemy.typeId === 'sigmanai' || enemy.typeId === 'sigma_nai') &&
        (enemy.sigmaPhase || 1) >= 2 && (enemy.reflectTimer || 0) > 0) {
      var sp2 = (enemy.cfg && enemy.cfg.phase2) || {};
      mult *= (1 + (sp2.selfSpeedBonus != null ? sp2.selfSpeedBonus : 0.28));
    } else if ((enemy.sigmaReflectBuffTimer || 0) > 0 && !enemy.isAllyDounai) {
      mult *= 1.15;
    }
    return mult;
  }

  function spawnEnemyProjectile(x, y, vx, vy, damage, radius, color, leavesAcid, acidDur, projKind, maxRange) {
    var ep;
    if (enemyProjectiles.length >= MAX_ENEMY_PROJECTILES) {
      ep = enemyProjectiles.shift();
      finishEnemyProjectile(ep);
    } else {
      ep = enemyProjPool.length > 0 ? enemyProjPool.pop() : {};
    }
    ep.x = x;
    ep.y = y;
    ep.vx = vx;
    ep.vy = vy;
    ep.damage = damage || 14;
    ep.radius = radius || 7;
    ep.color = color || '#A3E635';
    ep.projKind = projKind || '';
    ep.type = projKind || '';
    ep.life = maxRange ? maxRange / Math.max(1, Math.hypot(vx, vy)) : 3.2;
    ep.checkWalls = projKind === 'snake_venom';
    ep.arcDuration = 0;
    ep.arcHeight = 0;
    ep.height = 0;
    ep.slowDuration = 0;
    ep.slowFactor = 1;
    ep.invertControlDuration = 0;
    ep.brotherId = '';
    ep.ownerName = '';
    ep.skillName = '';
    ep.homing = false;
    ep.homingTurnRate = 0;
    ep.speed = Math.hypot(vx, vy);
    ep.spinAngle = 0;
    ep.spinSpeed = 0;
    ep.splashRadius = 0;
    ep.leavesAcid = !!leavesAcid;
    ep.acidDur = acidDur || 4.5;
    ep.isPoisonProjectile = false;
    ep.isDogPoopBomb = false;
    ep.dogPoopEmpowered = false;
    ep.dogPoopOwner = null;
    ep.dogPoopBurstDamage = 0;
    ep.dogPoopBurstDelay = 0;
    ep.isNightmarePurple = false;
    ep.spiralAngularVel = 0;
    ep.boomerangPhase = '';
    ep.boomerangTimer = 0;
    ep.boomerangSpeed = 0;
    ep.boomerangOwner = null;
    ep.isProjectile = true;
    enemyProjectiles.push(ep);
    return ep;
  }

  function spawnArcingProjectile(x, y, targetX, targetY, speed, damage, radius, color, kind, height) {
    var dx = targetX - x;
    var dy = targetY - y;
    var duration = Math.max(0.2, Math.hypot(dx, dy) / speed);
    var projectile = spawnEnemyProjectile(x, y, dx / duration, dy / duration, damage, radius, color, false, 0, kind);
    projectile.arcDuration = projectile.life = duration;
    projectile.arcHeight = height;
    return projectile;
  }

  function finishEnemyProjectile(ep) {
    if (ep.leavesAcid) spawnAcidPool(ep.x, ep.y, nightmareRange(46), ep.acidDur, ep.damage * 0.75, ep.checkWalls || ep.projKind === 'spiral_venom', ep.ownerName, '腐蚀酸池');
  }

  function projectileImpactFraction(x, y, dx, dy, targetX, targetY, radius) {
    var ox = x - targetX;
    var oy = y - targetY;
    var c = ox * ox + oy * oy - radius * radius;
    if (c <= 0) return 0;
    var a = dx * dx + dy * dy;
    var b = ox * dx + oy * dy;
    var disc = b * b - a * c;
    if (a === 0 || b >= 0 || disc < 0) return Infinity;
    var t = (-b - Math.sqrt(disc)) / a;
    return t <= 1 ? t : Infinity;
  }

  function applyBrotherHitSlow(player, brotherId) {
    var cfg = getCfg().BROTHER_BOSSES;
    if (brotherId === 'niulai') {
      player.mudSlowTimer = Math.max(player.mudSlowTimer || 0, cfg.niulai.mudSlowDuration);
    } else if (brotherId === 'daishu') {
      player.daishuSlowTimer = Math.max(player.daishuSlowTimer || 0, cfg.daishu.slowDuration);
    }
  }

  function applyPlayerSlow(player, duration, factor) {
    var active = player.slowPitTimer > 0;
    player.slowPitTimer = Math.max(player.slowPitTimer || 0, duration);
    player.slowPitFactor = active ? Math.min(player.slowPitFactor, factor) : factor;
  }

  function spawnAcidPool(x, y, radius, duration, damage, venomMist, ownerName, skillName) {
    var pool = {
      x: x,
      y: y,
      radius: radius || 56,
      timer: duration || 5.2,
      damage: damage || 18,
      tickTimer: 0.1,
      venomMist: !!venomMist,
      ownerName: ownerName || '',
      skillName: skillName || '',
      isNightmarePurple: false,
      seed: Math.random() * 10
    };
    acidPools.push(pool);
    if (acidPools.length > 26) acidPools.shift();
    return pool;
  }

  function spawnCircleTelegraph(x, y, radius, duration, onComplete) {
    if (telegraphs.length >= MAX_TELEGRAPHS) {
      telegraphs.shift();
    }
    telegraphs.push({
      shape: 'circle',
      x: x,
      y: y,
      radius: radius || 62,
      timer: duration || 1.0,
      duration: duration || 1.0,
      onComplete: onComplete || null
    });
  }

  function spawnLineTelegraph(x, y, angle, length, width, duration) {
    if (telegraphs.length >= MAX_TELEGRAPHS) {
      telegraphs.shift();
    }
    telegraphs.push({
      shape: 'line',
      x: x,
      y: y,
      angle: angle,
      length: length || 280,
      width: width || 52,
      timer: duration || 0.8,
      duration: duration || 0.8,
      onComplete: null
    });
    return telegraphs[telegraphs.length - 1];
  }

  function spawnLaughVortex(boss, duration, radius, pullStrength) {
    if (vortexes.length >= MAX_VORTEXES) {
      vortexes.shift();
    }
    var vRad = radius || 390;
    var vDur = duration || 2.8;
    vortexes.push({
      owner: boss,
      x: boss.x,
      y: boss.y,
      radius: vRad,
      pullStrength: pullStrength || 185,
      timer: vDur,
      maxTimer: vDur
    });
    if (boss) {
      var vOwner = getEnemyKillerName(boss) || '大笑奶蛙';
      var vSwampRad = Math.min(132, Math.max(76, Math.round(vRad * 0.28)));
      var vSwamp = spawnVenomSwamp(boss.x, boss.y, vSwampRad, Math.max(4.6, vDur + 1.8), 32, vOwner, '漩涡紫毒沼泽', (boss.zodiacAbsorbStacks || 0) >= 6, boss);
      if (vSwamp) vSwamp.isNightmarePurple = true;
    }
  }

  function applyHorseSprintKnockback(attacker, player) {
    if (!attacker || !player || player.dead) return false;
    if ((attacker.sprintDrTimer || 0) <= 0 || (attacker.horseKnockbackCd || 0) > 0) return false;
    var cfg = attacker.cfg || {};
    var kbCd = cfg.sprintKnockbackCooldown != null ? cfg.sprintKnockbackCooldown : 0.6;
    var kbSpeed = cfg.sprintKnockbackSpeed != null ? cfg.sprintKnockbackSpeed : 680;
    var dx = player.x - attacker.x;
    var dy = player.y - attacker.y;
    var dist = Math.hypot(dx, dy);
    var nx, ny;
    if (dist > 0.01) {
      nx = dx / dist;
      ny = dy / dist;
    } else {
      var vLen = Math.hypot(attacker.vx || 0, attacker.vy || 0);
      nx = vLen > 0.01 ? (attacker.vx / vLen) : (attacker.facing >= 0 ? 1 : -1);
      ny = vLen > 0.01 ? (attacker.vy / vLen) : 0;
    }
    attacker.horseKnockbackCd = kbCd;
    var kx = nx * kbSpeed;
    var ky = ny * kbSpeed;
    if (global.NaiwaSkills && typeof global.NaiwaSkills.applyPlayerKnockback === 'function') {
      global.NaiwaSkills.applyPlayerKnockback(kx, ky);
    } else if (global.NaiwaGame && typeof global.NaiwaGame.applyPlayerKnockback === 'function') {
      global.NaiwaGame.applyPlayerKnockback(kx, ky);
    } else if (typeof global.applyPlayerKnockback === 'function') {
      global.applyPlayerKnockback(kx, ky);
    } else if (!(player.rootTimer > 0)) {
      player.kbVx = (player.kbVx || 0) + kx;
      player.kbVy = (player.kbVy || 0) + ky;
    }
    var W = global.NaiwaWorld;
    if (W) {
      W.spawnRing(player.x, player.y, 82, '#FACC15', 5, 0.30);
      W.spawnBurst(player.x, player.y, 10, '#FDE047', 170, 'dot');
      W.spawnFloatingText(player.x, player.y - 32, '🐎 疾马撞飞！', '#FACC15', true);
    }
    if (callbacks.onScreenShake) callbacks.onScreenShake(8);
    return true;
  }

  function spawnLandedDogPoopMine(x, y, isEmpowered, boss, fallbackOwnerName, isNightmarePurple, burstDamage, burstDelay) {
    var mine = {
      x: x,
      y: y,
      ownerName: (boss && getEnemyKillerName(boss)) || fallbackOwnerName || '奶狗'
    };
    if (isNightmarePurple) {
      mine.isNightmarePurple = true;
    }
    if (isEmpowered) {
      mine.isBossMine = true;
      mine.delayedBurstTimer = burstDelay > 0 ? burstDelay : 2.6;
      mine.burstDamage = burstDamage > 0 ? burstDamage : Math.round(((boss && boss.phase >= 2) ? 32 : 26) * ((boss && boss.zodiacAbsorbDmgMult) || 1));
    }
    smallPoops.push(mine);
    while (smallPoops.length > 24) smallPoops.shift();
    return mine;
  }

  function spawnDogPoopBomb(boss, aimAngle, targetDist, damage, isEmpowered, extraOpts) {
    var dogCfg = (getCfg().ZODIAC_BOSSES || []).find(function (entry) { return entry.id === 'dog'; }) || {};
    var bombSpd = 315;
    var bombDmg = damage != null ? damage : (dogCfg.poopMineDamage != null ? dogCfg.poopMineDamage : 14);
    var rawSlow = dogCfg.poopMineSlowFactor != null ? dogCfg.poopMineSlowFactor : 0.22;
    var slowSpeedFactor = rawSlow <= 0.5 ? (1 - rawSlow) : rawSlow;
    var slowDur = dogCfg.poopMineSlowDuration != null ? dogCfg.poopMineSlowDuration : 1.0;
    var range = Math.min(440, Math.max(180, (targetDist || 220) + 35));
    var sx = boss.x + Math.cos(aimAngle) * (boss.radius * 0.65);
    var sy = boss.y + Math.sin(aimAngle) * (boss.radius * 0.65);
    var isPurple = !!(extraOpts && extraOpts.isNightmarePurple);
    var ep = spawnEnemyProjectile(
      sx, sy,
      Math.cos(aimAngle) * bombSpd, Math.sin(aimAngle) * bombSpd,
      bombDmg, 9, isPurple ? '#C084FC' : '#B45309', false, 0, 'dog_poop_bomb', range
    );
    ep.isDogPoopBomb = true;
    ep.isPoisonProjectile = true;
    ep.isNightmarePurple = isPurple;
    ep.dogPoopEmpowered = !!isEmpowered;
    ep.dogPoopOwner = boss;
    ep.dogPoopBurstDamage = (extraOpts && extraOpts.burstDamage) || 0;
    ep.dogPoopBurstDelay = (extraOpts && extraOpts.burstDelay) || 0;
    ep.slowDuration = slowDur;
    ep.slowFactor = slowSpeedFactor;
    ep.spinAngle = Math.random() * TWO_PI;
    ep.spinSpeed = (Math.cos(aimAngle) >= 0 ? 1 : -1) * 11;
    tagHazardSource(ep, boss, '奶屎炸弹');
    return ep;
  }

  function updateDogPoop(boss, dt, player) {
    boss.poopTimer = (boss.poopTimer || 0) - dt;
    if (boss.poopTimer > 0) return;
    var dCfg = (boss && boss.cfg) || {};
    var minInt = dCfg.poopIntervalMin != null ? dCfg.poopIntervalMin : 1.35;
    var maxInt = dCfg.poopIntervalMax != null ? dCfg.poopIntervalMax : 1.85;
    boss.poopTimer = randRange(minInt, maxInt);
    if (!player || player.dead) return;
    var dx0 = player.x - boss.x;
    var dy0 = player.y - boss.y;
    var dist0 = Math.hypot(dx0, dy0) || 1;
    var leadT = clamp(dist0 / 315, 0.12, 0.55);
    var predX = player.x + (player.vx || 0) * leadT;
    var predY = player.y + (player.vy || 0) * leadT;
    var dx = predX - boss.x;
    var dy = predY - boss.y;
    var dist = Math.hypot(dx, dy) || 1;
    var dmg = dCfg.poopMineDamage != null ? dCfg.poopMineDamage : 14;
    spawnDogPoopBomb(boss, Math.atan2(dy, dx), dist, dmg, false);
  }

  function updateSmallPoops(dt, player) {
    if (!smallPoops.length && !poopMerge) return;
    var W = global.NaiwaWorld;
    // 小奶屎轻度踩雷毒伤减速判定（无论奶屎是否在场均可触发）
    if (player && !player.dead && smallPoops.length > 0) {
      var dogCfg = (getCfg().ZODIAC_BOSSES || []).find(function (entry) { return entry.id === 'dog'; }) || {};
      var baseMineDmg = dogCfg.poopMineDamage != null ? dogCfg.poopMineDamage : 14;
      var rawMineSlow = dogCfg.poopMineSlowFactor != null ? dogCfg.poopMineSlowFactor : 0.22;
      var mineSlowSpeedFactor = rawMineSlow <= 0.5 ? (1 - rawMineSlow) : rawMineSlow;
      var mineSlowDur = dogCfg.poopMineSlowDuration != null ? dogCfg.poopMineSlowDuration : 1.0;
      var stepR = 18 + (player.radius || 18);
      for (var si = smallPoops.length - 1; si >= 0; si--) {
        var sp = smallPoops[si];
        if (sp.delayedBurstTimer > 0) {
          sp.delayedBurstTimer -= dt;
          if (sp.delayedBurstTimer <= 0) {
            smallPoops[si] = smallPoops[smallPoops.length - 1];
            smallPoops.pop();
            var bOwner = sp.ownerName || '大笑奶蛙';
            var bDmg = sp.burstDamage || 32;
            for (var bpi = 0; bpi < 4; bpi++) {
              var bpa = (Math.PI * 0.5) * bpi + 0.35;
              var bProj = spawnEnemyProjectile(sp.x, sp.y, Math.cos(bpa) * 255, Math.sin(bpa) * 255, bDmg, 8.5, '#C084FC', false, 0, 'poop_splash', 380);
              bProj.isNightmarePurple = true;
              bProj.isPoisonProjectile = true;
              tagHazardSource(bProj, bOwner, '爆裂飞溅地雷');
            }
            if (W) {
              W.spawnRing(sp.x, sp.y, 78, '#A855F7', 5, 0.36);
              W.spawnBurst(sp.x, sp.y, 12, '#C084FC', 155, 'dot');
            }
            continue;
          }
        }
        if (Math.hypot(player.x - sp.x, player.y - sp.y) <= stepR) {
          smallPoops[si] = smallPoops[smallPoops.length - 1];
          smallPoops.pop();
          var poopDmg = Math.max(1, Math.round(baseMineDmg * (1 - (player.poisonResist || 0))));
          if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer) {
            global.NaiwaSkills.damagePlayer(poopDmg, sp.x, sp.y, enemies, makeDamageOpts(sp.ownerName || '奶狗', '踩雷臭气陷阱'));
          }
          applyPlayerSlow(player, mineSlowDur, mineSlowSpeedFactor);
          if (W) {
            W.spawnRing(sp.x, sp.y, 56, '#A3E635', 4, 0.36);
            W.spawnBurst(sp.x, sp.y, 8, '#EAB308', 115, 'dot');
            W.spawnFloatingText(player.x, player.y - 34, '💩 踩雷减速！', '#BEF264', false);
          }
        }
      }
    }
    if (!smallPoops.length && !poopMerge) return;
    if (!naishiBoss && naishiDefeated && !poopMerge) {
      var cfg = (getCfg().EASTER_BOSSES || []).find(function (entry) { return entry.id === 'naishi'; });
      if (cfg && smallPoops.length >= cfg.mergeCount) {
        var centerX = 0;
        var centerY = 0;
        for (var p = 0; p < smallPoops.length; p++) {
          centerX += smallPoops[p].x;
          centerY += smallPoops[p].y;
        }
        centerX /= smallPoops.length;
        centerY /= smallPoops.length;
        var center = W ? W.findSafeSpawnPos(centerX, centerY, 0, 80, cfg.radius) : { x: centerX, y: centerY };
        poopMerge = { x: center.x, y: center.y, timer: 1.1, cfg: cfg };
        if (W) W.spawnRing(center.x, center.y, 115, '#F9D272', 6, 1.1);
      }
    }
    var target = poopMerge || naishiBoss;
    if (!target) return;
    if (poopMerge) {
      poopMerge.timer -= dt;
    }
    var pullSpeed = (target.cfg && target.cfg.poopPullSpeed) || 220;
    for (var i = smallPoops.length - 1; i >= 0; i--) {
      var poop = smallPoops[i];
      var dx = target.x - poop.x;
      var dy = target.y - poop.y;
      var dist = Math.hypot(dx, dy);
      var step = (poopMerge ? Math.max(560, dist / Math.max(0.03, poopMerge.timer)) : pullSpeed) * dt;
      if (dist <= step + (poopMerge ? 8 : target.radius * 0.7)) {
        smallPoops[i] = smallPoops[smallPoops.length - 1];
        smallPoops.pop();
        if (!poopMerge) {
          var dmgGrowPct = target.cfg.absorbDamageGrowthPct != null ? target.cfg.absorbDamageGrowthPct : 0.012;
          var hpGain = target.cfg.absorbMaxHpGain != null ? target.cfg.absorbMaxHpGain : (target.cfg.hp * 0.011);
          var healGain = target.cfg.absorbHealAmount != null ? target.cfg.absorbHealAmount : (target.cfg.hp * 0.025);
          target.naishiGrowth += target.cfg.damage * dmgGrowPct;
          target.maxHp += hpGain;
          target.hp = Math.min(target.maxHp, target.hp + healGain);
          var finalP1R = (getCfg().FINAL_BOSS && getCfg().FINAL_BOSS.radius) || 96;
          var maxNaishiR = target.cfg.maxRadius != null ? Math.min(target.cfg.maxRadius, finalP1R) : finalP1R;
          var curGoalR = target.targetRadius != null ? target.targetRadius : target.radius;
          var growStep = 1.05 / (1 + Math.max(0, curGoalR - target.cfg.radius) / 24);
          target.targetRadius = Math.min(maxNaishiR, curGoalR + growStep);
          target.absorbedPoopCount = (target.absorbedPoopCount || 0) + 1;
          var awakenThreshold = target.cfg.purpleAwakenCount != null ? target.cfg.purpleAwakenCount : 15;
          if (target.absorbedPoopCount >= awakenThreshold && !target.naishiPurpleAwakened) {
            target.naishiPurpleAwakened = true;
            var hpMultP = target.cfg.purpleMaxHpMult != null ? target.cfg.purpleMaxHpMult : 1.5;
            var dmgMultP = target.cfg.purpleDamageMult != null ? target.cfg.purpleDamageMult : 1.20;
            var spdMultP = target.cfg.purpleSpeedMult != null ? target.cfg.purpleSpeedMult : 1.12;
            target.maxHp = Math.round(target.maxHp * hpMultP);
            target.hp = target.maxHp;
            target.naishiPurpleDmgMult = dmgMultP;
            target.naishiPurpleSpdMult = spdMultP;
            target.purpleStinkGrowTimer = 0;
            if (!target.peaceful) {
              target.speed = (target.cfg.aggroSpeed || 178) * spdMultP;
            }
            if (W) {
              W.spawnRing(target.x, target.y, (target.stinkRadius || target.cfg.stinkRadius || 135) * 1.45, '#A855F7', 8, 0.65);
              W.spawnBurst(target.x, target.y, 24, '#C084FC', 220, 'dot');
              W.spawnFloatingText(target.x, target.y - target.radius - 22, '🟣 紫化觉醒！毒臭无限扩散！', '#D8B4FE', true);
            }
            if (global.NaiwaAudio && global.NaiwaAudio.playBossAlert) {
              global.NaiwaAudio.playBossAlert('rage');
            }
            if (callbacks.onScreenShake) callbacks.onScreenShake(9);
            if (callbacks.onAlert) {
              callbacks.onAlert(
                '🟣 奶屎紫化觉醒',
                '🟣 奶屎吸收 ' + awakenThreshold + ' 坨小奶屎！紫化暴走，毒臭将无限扩散！',
                '生命上限 +50% 并回满，伤害/移速强化，每 30 秒毒臭范围无上限扩大！',
                'rage'
              );
            }
          }
          if (!target.peaceful) {
            var curPurpDmg = target.naishiPurpleAwakened ? (target.naishiPurpleDmgMult || 1.20) : 1.0;
            target.damage = Math.round((target.cfg.counterDamage + target.naishiGrowth) * curPurpDmg);
          }
          if (W && !(target.poopTextTimer > 0)) {
            W.spawnFloatingText(target.x, target.y - target.radius, '+强化', '#FDE68A', false);
            target.poopTextTimer = 0.55;
          }
        }
      } else {
        poop.x += dx / dist * step;
        poop.y += dy / dist * step;
      }
    }
    if (poopMerge && poopMerge.timer <= 0) {
      var merge = poopMerge;
      poopMerge = null;
      smallPoops.length = 0;
      spawnEasterBoss(merge.cfg, player, { pos: merge, isMergedNaishi: true, silent: true });
      if (W) {
        W.spawnBurst(merge.x, merge.y, 30, '#DBC383', 200, 'dot');
        W.spawnFloatingText(merge.x, merge.y - 60, '💩 聚屎重生！', '#FDE68A', true);
      }
      if (global.NaiwaAudio && global.NaiwaAudio.playBoingJump) global.NaiwaAudio.playBoingJump(1);
    }
  }

  function spawnFartCloud(x, y, damage, radius, life, ownerName, skillName) {
    var obj;
    if (fartClouds.length >= 28) {
      obj = fartClouds.shift();
    } else {
      obj = fartCloudPool.length > 0 ? fartCloudPool.pop() : {};
    }
    var dur = life || randRange(5.5, 6.5);
    obj.x = x;
    obj.y = y;
    // 噩梦版猪屁云半径精准控制为目标值（默认 140px，避免叠乘 nightmareRange 导致糊满屏）
    obj.radius = radius != null ? radius : 140;
    obj.damage = damage || 14;
    obj.timer = dur;
    obj.maxLife = dur;
    obj.phase = Math.random() * TWO_PI;
    obj.ownerName = ownerName || '奶猪';
    obj.skillName = skillName || '毒屁拖尾';
    obj._pigDetonated = false;
    fartClouds.push(obj);
  }

  function spawnSlowPit(x, y, radius, duration) {
    if (slowPits.length >= 10) slowPits.shift();
    var dur = duration || 5.0;
    slowPits.push({
      x: x,
      y: y,
      radius: nightmareRange(radius || 96),
      timer: dur,
      maxLife: dur
    });
  }

  function spawnKingWave(x, y, angle, damage, ownerName, skillName) {
    if (kingWaves.length >= 12) kingWaves.shift();
    kingWaves.push({
      x: x,
      y: y,
      vx: Math.cos(angle) * 440,
      vy: Math.sin(angle) * 440,
      angle: angle,
      radius: nightmareRange(34),
      damage: damage || 24,
      timer: 0.42,
      ownerName: ownerName || '奶虎',
      skillName: skillName || '王字冲击',
      hitPlayer: false
    });
  }

  function spawnDragonBeam(boss, aim, breath, damage) {
    if (dragonBeams.length >= 4) dragonBeams.shift().sweepTimer = 0;
    var dir = Math.random() < 0.5 ? 1 : -1;
    var arc = breath.arc * getCfg().NIGHTMARE.fanSpread;
    var halfArc = arc * 0.5;
    var beamLen = Math.round(nightmareRange(breath.length));
    if (boss) boss._nailongBeamLength = beamLen;
    var beam = {
      owner: boss,
      x: boss.x,
      y: boss.y,
      startAngle: aim - dir * halfArc,
      endAngle: aim + dir * halfArc,
      curAngle: aim - dir * halfArc,
      arc: arc,
      length: beamLen,
      width: nightmareRange(breath.width),
      warnTimer: 0.85,
      warnTotal: 0.85,
      sweepTimer: breath.duration,
      sweepTotal: breath.duration,
      tickInterval: breath.tickInterval,
      tickTimer: 0,
      hitCooldowns: {},
      damage: Math.round(damage),
      slowFactor: (breath && breath.slowFactor != null) ? breath.slowFactor : 0.28,
      slowDuration: breath.slowDuration,
      invulnOverride: (breath && breath.invulnOverride != null) ? breath.invulnOverride : 0.40,
      fireTrailTimer: 0.12
    };
    if (boss && boss.typeId === 'dragon') {
      boss.breathDrTimer = Math.max(boss.breathDrTimer || 0, beam.warnTotal + beam.sweepTotal);
      boss.breathDamageReduction = (boss.cfg && boss.cfg.breathDamageReduction != null) ? boss.cfg.breathDamageReduction : 0.50;
    }
    dragonBeams.push(beam);
    return beam;
  }

  function spawnSheepMirrorRams(boss, player) {
    if (!boss || !player || player.dead) return;
    var mr = (boss.cfg && boss.cfg.mirrorRam) || {};
    var absorbed = boss.sheepShieldAbsorbed || 0;
    if (absorbed < (mr.minAbsorb || 2500)) return;

    var count = absorbed >= (mr.tier5Absorb || 35000) ? 5
      : (absorbed >= (mr.tier4Absorb || 26000) ? 4
        : (absorbed >= (mr.tier3Absorb || 17000) ? 3
          : (absorbed >= (mr.tier2Absorb || 9000) ? 2 : 1)));
    count = Math.min(mr.maxCount || 5, count);

    var ratio = clamp(absorbed / (mr.fullPowerAbsorb || 36000), 0, 1);
    var minPct = mr.minPctMaxHp != null ? mr.minPctMaxHp : 0.18;
    var maxPct = mr.maxPctMaxHp != null ? mr.maxPctMaxHp : 0.60;
    var pct = minPct + (maxPct - minPct) * ratio;
    var pierceDr = ratio >= (mr.pierceThreshold != null ? mr.pierceThreshold : 0.45)
      ? (mr.highPierceDr != null ? mr.highPierceDr : 0.70)
      : (mr.lowPierceDr != null ? mr.lowPierceDr : 0.25);

    var pvx = player.vx != null ? player.vx : (player.moveX || 0);
    var pvy = player.vy != null ? player.vy : (player.moveY || 0);
    var pSpd = Math.hypot(pvx, pvy);
    var moveAngle = pSpd > 20
      ? Math.atan2(pvy, pvx)
      : Math.atan2(player.y - boss.y, player.x - boss.x);

    var offsets = count === 1 ? [0]
      : (count === 2 ? [-0.32, 0.32]
        : (count === 3 ? [0, -0.46, 0.46]
          : (count === 4 ? [-0.18, 0.18, -0.58, 0.58]
            : [0, -0.35, 0.35, -0.78, 0.78])));
    var crossExtra = (count >= 3 && mr.crossAngleExtra) ? mr.crossAngleExtra : 0;
    var W = global.NaiwaWorld;
    var worldSize = (W && W.getSize) ? W.getSize() : { width: 6000, height: 6000 };
    var worldW = worldSize.width || 6000;
    var worldH = worldSize.height || 6000;
    var windupBase = mr.windup != null ? mr.windup : 0.55;
    var stagger = mr.staggerDelay != null ? mr.staggerDelay : 0.14;
    var ownerName = getEnemyKillerName(boss) || '奶羊';
    var isPurple = !!mr.nightmarePurple;

    for (var idx = 0; idx < count; idx++) {
      var ang = moveAngle + offsets[idx];
      var spawnDist = randRange(mr.spawnDistMin || 270, mr.spawnDistMax || 325);
      var sx = clamp(player.x + Math.cos(ang) * spawnDist, 60, worldW - 60);
      var sy = clamp(player.y + Math.sin(ang) * spawnDist, 60, worldH - 60);
      sheepMirrors.push({
        x: sx,
        y: sy,
        angle: Math.atan2(player.y - sy, player.x - sx) + (crossExtra && (idx === count - 2 || idx === count - 1) ? (idx % 2 === 0 ? -crossExtra : crossExtra) : 0),
        vx: 0,
        vy: 0,
        state: 'windup',
        timer: windupBase + idx * stagger,
        maxWindup: windupBase,
        dashSpeed: mr.dashSpeed || 680,
        maxDashDist: mr.maxDashDist || 860,
        traveled: 0,
        radius: mr.radius || 30,
        pctMaxHp: pct,
        pierceDrRatio: pierceDr,
        powerRatio: ratio,
        ownerName: ownerName,
        nightmarePurple: isPurple,
        dead: false
      });
    }
    if (W) {
      W.spawnFloatingText(boss.x, boss.y - boss.radius - 18, '🐏 镜像羊截击 ×' + count + '！', isPurple ? '#C084FC' : '#67E8F9', true);
    }
  }

  function updateSheepMirrors(dt, player) {
    if (!sheepMirrors.length) return;
    var W = global.NaiwaWorld;
    var S = global.NaiwaSkills;
    var worldSize = (W && W.getSize) ? W.getSize() : { width: 6000, height: 6000 };
    var worldW = worldSize.width || 6000;
    var worldH = worldSize.height || 6000;
    for (var i = sheepMirrors.length - 1; i >= 0; i--) {
      var m = sheepMirrors[i];
      if (!m || m.dead) {
        sheepMirrors.splice(i, 1);
        continue;
      }
      if (m.state === 'windup') {
        m.timer -= dt;
        if (m.timer > 0.18 && player && !player.dead) {
          m.angle = Math.atan2(player.y - m.y, player.x - m.x);
        }
        if (m.timer <= 0) {
          m.state = 'dash';
          m.vx = Math.cos(m.angle) * m.dashSpeed;
          m.vy = Math.sin(m.angle) * m.dashSpeed;
        }
      } else if (m.state === 'dash') {
        var stepX = m.vx * dt;
        var stepY = m.vy * dt;
        m.x += stepX;
        m.y += stepY;
        m.traveled += Math.hypot(stepX, stepY);
        if (player && !player.dead && Math.hypot(player.x - m.x, player.y - m.y) <= m.radius + (player.radius || 18)) {
          var rawDmg = Math.max(1, Math.round((player.maxHp || 150) * m.pctMaxHp));
          var isNaiwaMirror = m.mirrorKind === 'naiwa_mirror';
          if (S && S.damagePlayer) {
            S.damagePlayer(rawDmg, m.x, m.y, enemies, makeDamageOpts(m.ownerName, isNaiwaMirror ? '深渊镜像奶蛙' : '镜像羊截击', { pierceDrRatio: m.pierceDrRatio, nonLethal: true }));
          }
          if (W) {
            W.spawnRing(m.x, m.y, 92, isNaiwaMirror ? '#A855F7' : '#67E8F9', 6, 0.38);
            W.spawnBurst(m.x, m.y, 16, isNaiwaMirror ? '#E879F9' : '#FDE047', 190, 'dot');
          }
          m.dead = true;
        } else if (m.traveled >= m.maxDashDist || m.x < 20 || m.y < 20 || m.x > worldW - 20 || m.y > worldH - 20) {
          m.dead = true;
        }
      }
      if (m.dead) {
        sheepMirrors.splice(i, 1);
      }
    }
  }

  function getFinalBossMountDurMult(boss) {
    if (!boss) return 1.0;
    var zAbs = (boss.cfg && boss.cfg.zodiacAbsorb) || {};
    var t1 = zAbs.tier1Stacks != null ? zAbs.tier1Stacks : 3;
    var bonus = zAbs.tier1MountDurationBonus != null ? zAbs.tier1MountDurationBonus : 0.15;
    return (boss.zodiacAbsorbStacks || 0) >= t1 ? (1 + bonus) : 1.0;
  }

  function getFinalBossCdMult(boss) {
    if (!boss) return 1.0;
    var zAbs = (boss.cfg && boss.cfg.zodiacAbsorb) || {};
    var t1 = zAbs.tier1Stacks != null ? zAbs.tier1Stacks : 3;
    var red = zAbs.tier1CdReduction != null ? zAbs.tier1CdReduction : 0.08;
    return (boss.zodiacAbsorbStacks || 0) >= t1 ? (1 - red) : 1.0;
  }

  function grantRandomZodiacEmpower(boss, labelText) {
    if (!boss || boss.dead) return '';
    var keys = Object.keys(ZODIAC_TO_SKILL);
    var zid = keys[Math.floor(Math.random() * keys.length)];
    var sk = ZODIAC_TO_SKILL[zid];
    if (!sk) return '';
    if (!boss.zodiacEmpowered) boss.zodiacEmpowered = {};
    boss.zodiacEmpowered[sk] = (boss.zodiacEmpowered[sk] || 0) + 1;
    var W = global.NaiwaWorld;
    var meta = ZODIAC_SOUL_META[zid] || { icon: '🟣', name: zid };
    if (W) {
      W.spawnRing(boss.x, boss.y, (boss.radius || 96) * 2.3, '#C084FC', 8, 0.45);
      W.spawnFloatingText(boss.x, boss.y - (boss.radius || 96) - 34, (labelText || '🟣 深渊百兽共鸣！') + ' ' + meta.icon + meta.name, '#E879F9', true);
    }
    return sk;
  }

  function spawnVenomSwamp(x, y, radius, duration, damage, ownerName, skillName, isEmpowered, boss) {
    var durMult = getFinalBossMountDurMult(boss);
    var finalRad = Math.round((radius || 76) * (isEmpowered ? 1.30 : 1.0));
    var finalDur = (duration || 5.2) * durMult;
    var pool = spawnAcidPool(x, y, finalRad, finalDur, damage || 34, true, ownerName || '大笑奶蛙', skillName || (isEmpowered ? '强化紫毒沼泽' : '毒气沼泽'));
    if (pool) {
      pool.isVenomSwamp = true;
      pool.isNightmarePurple = true;
      pool.isEmpoweredSwamp = !!isEmpowered;
      pool.slowFactor = isEmpowered ? 0.68 : 0.76;
      pool.spiralTimer = 1.25;
      pool.spiralDir = 1;
      pool.spiralAngle = Math.random() * TWO_PI;
    }
    return pool;
  }

  function spawnFinalBossNaiwaMirrors(boss, player) {
    if (!boss || boss.dead || !player || player.dead) return;
    var psb = (boss.cfg && boss.cfg.passiveSheepBlock) || {};
    var baseCount = boss.phase === 1
      ? (psb.mirrorCountP1 != null ? psb.mirrorCountP1 : 2)
      : (boss.phase === 2 ? (psb.mirrorCountP2 != null ? psb.mirrorCountP2 : 3) : (psb.mirrorCountP3 != null ? psb.mirrorCountP3 : 3));
    var bonus = 0;
    if ((boss.zodiacAbsorbStacks || 0) >= 6) bonus += (psb.mirrorEmpoweredBonus != null ? psb.mirrorEmpoweredBonus : 1);
    if (boss._sheepBlockEmpowered) {
      bonus += 1;
      boss._sheepBlockEmpowered = false;
    }
    var count = clamp(baseCount + bonus, 2, psb.mirrorMaxCount != null ? psb.mirrorMaxCount : 5);
    var absorbed = boss.sheepShieldAbsorbed || 0;
    boss.sheepShieldAbsorbed = 0;
    var ratio = clamp(absorbed / Math.max(1, boss.maxHp * 0.08), 0, 1);
    var pct = 0.16 + 0.22 * ratio;
    var pierceDr = 0.30 + 0.30 * ratio;
    var pvx = player.vx != null ? player.vx : (player.moveX || 0);
    var pvy = player.vy != null ? player.vy : (player.moveY || 0);
    var moveAngle = Math.hypot(pvx, pvy) > 20 ? Math.atan2(pvy, pvx) : Math.atan2(player.y - boss.y, player.x - boss.x);
    var offsets = count === 2 ? [-0.34, 0.34]
      : (count === 3 ? [0, -0.44, 0.44]
        : (count === 4 ? [-0.20, 0.20, -0.56, 0.56]
          : [0, -0.35, 0.35, -0.70, 0.70]));
    var W = global.NaiwaWorld;
    var worldSize = (W && W.getSize) ? W.getSize() : { width: 6000, height: 6000 };
    var worldW = worldSize.width || 6000;
    var worldH = worldSize.height || 6000;
    var ownerName = getEnemyKillerName(boss) || '大笑奶蛙';
    for (var idx = 0; idx < count; idx++) {
      var ang = moveAngle + offsets[idx];
      var spawnDist = randRange(275, 335);
      var sx = clamp(player.x + Math.cos(ang) * spawnDist, 60, worldW - 60);
      var sy = clamp(player.y + Math.sin(ang) * spawnDist, 60, worldH - 60);
      sheepMirrors.push({
        x: sx,
        y: sy,
        angle: Math.atan2(player.y - sy, player.x - sx) + (count >= 3 && (idx === count - 2 || idx === count - 1) ? (idx % 2 === 0 ? -0.28 : 0.28) : 0),
        vx: 0,
        vy: 0,
        state: 'windup',
        timer: 0.52 + idx * 0.14,
        maxWindup: 0.52,
        dashSpeed: 700,
        maxDashDist: 900,
        traveled: 0,
        radius: 34,
        pctMaxHp: pct,
        pierceDrRatio: pierceDr,
        powerRatio: ratio,
        ownerName: ownerName,
        mirrorKind: 'naiwa_mirror',
        isNightmarePurple: true,
        nightmarePurple: true,
        dead: false
      });
    }
    if (W) {
      W.spawnRing(boss.x, boss.y, (boss.radius || 96) * 2.2, '#A855F7', 8, 0.42);
      W.spawnFloatingText(boss.x, boss.y - (boss.radius || 96) - 22, '🟣 镜像大笑奶蛙 ×' + count + '！', '#E879F9', true);
    }
  }

  function updateFinalBossPassiveSheepBlock(boss, dt, player) {
    if (!boss || boss.dead) return;
    if (boss.passiveSheepCd > 0) boss.passiveSheepCd = Math.max(0, boss.passiveSheepCd - dt);
    if (boss.hornShieldTimer > 0) {
      boss.hornShieldTimer = Math.max(0, boss.hornShieldTimer - dt);
      var aim = boss.aimAngle || 0;
      var diff = Math.atan2(Math.sin(aim - (boss.shieldAngle || 0)), Math.cos(aim - (boss.shieldAngle || 0)));
      boss.shieldAngle = (boss.shieldAngle || 0) + clamp(diff, -0.85 * dt, 0.85 * dt);
      if (boss.hornShieldTimer <= 0 && boss.passiveSheepActive) {
        boss.passiveSheepActive = false;
        spawnFinalBossNaiwaMirrors(boss, player);
      }
    }
  }

  function spawnLittleNaiwaSquad(boss, player, isEmpowered) {
    if (!boss || boss.dead) return;
    var lnCfg = (boss.cfg && boss.cfg.littleNaiwa) || {};
    var tier2Empowered = (boss.zodiacAbsorbStacks || 0) >= 6;
    var squadEmpowered = !!(isEmpowered || tier2Empowered);
    var count = (squadEmpowered || boss.phase === 3) ? (lnCfg.empoweredCount || 4) : (lnCfg.baseCount || 3);
    var maxLife = lnCfg.duration != null ? lnCfg.duration : 6.8;
    var rad = lnCfg.radius != null ? lnCfg.radius : 26;
    var initWaveTimer = lnCfg.waveInitialDelay != null ? lnCfg.waveInitialDelay : 1.4;
    var isFrenzied = (boss.fusionCount > 0 || boss.phase === 3);
    var W = global.NaiwaWorld;
    for (var i = 0; i < count; i++) {
      if (littleNaiwas.length >= 8) littleNaiwas.shift();
      var ang = (TWO_PI / count) * i + (boss.aimAngle || 0);
      var dist = (boss.radius || 96) + 64;
      littleNaiwas.push({
        x: boss.x + Math.cos(ang) * dist,
        y: boss.y + Math.sin(ang) * dist,
        vx: 0,
        vy: 0,
        radius: rad,
        life: maxLife,
        maxLife: maxLife,
        facing: 1,
        bouncePhase: i * (TWO_PI / count),
        waveTimer: initWaveTimer + i * 0.14,
        waveCharge: 0,
        empowered: squadEmpowered,
        isFrenzied: isFrenzied,
        isNightmarePurple: true,
        owner: boss
      });
    }
    if (W) {
      W.spawnRing(boss.x, boss.y, (boss.radius || 96) * 2.0, '#A855F7', 7, 0.42);
      W.spawnFloatingText(boss.x, boss.y - (boss.radius || 96) - 22, '🟣 召唤小奶娃合击小队 ×' + count + '！', '#E879F9', true);
    }
  }

  function updateLittleNaiwas(dt, player) {
    if (trueFightState === 'fake_death' || trueFightState === 'revive_stance') {
      littleNaiwas.length = 0;
      return;
    }
    if (!littleNaiwas.length) return;
    var W = global.NaiwaWorld;
    for (var i = littleNaiwas.length - 1; i >= 0; i--) {
      var ln = littleNaiwas[i];
      var owner = ln.owner;
      ln.life -= dt;
      if (ln.life <= 0 || !owner || owner.dead) {
        if (owner && !owner.dead) {
          spawnSonicWave(ln.x, ln.y, 260, 175, ln.empowered ? 20 : 14, false, 6, false, { owner: owner, ownerName: getEnemyKillerName(owner) || '大笑奶蛙', skillName: '小奶娃收尾波' });
        }
        if (W) W.spawnBurst(ln.x, ln.y, 8, '#C084FC', 140, 'dot');
        littleNaiwas.splice(i, 1);
        continue;
      }
      var lateHaste = ln.life <= 1.8 ? 1.25 : 1.0;
      ln.isFrenzied = (owner.fusionCount > 0 || owner.phase === 3);
      ln.bouncePhase += dt * (ln.isFrenzied ? 10.5 : 8.2) * lateHaste;
      var orbitAngle = ln.bouncePhase * 0.34 + i * 1.57;
      var orbitDist = (owner.radius || 96) + 78 + Math.abs(Math.sin(ln.bouncePhase)) * 22;
      var targetX = owner.x + Math.cos(orbitAngle) * orbitDist;
      var targetY = owner.y + Math.sin(orbitAngle) * orbitDist;
      var steer = Math.min(1, dt * 6.5);
      var nx = ln.x + (targetX - ln.x) * steer;
      var ny = ln.y + (targetY - ln.y) * steer;
      ln.vx = (nx - ln.x) / Math.max(0.001, dt);
      ln.vy = (ny - ln.y) / Math.max(0.001, dt);
      ln.x = nx;
      ln.y = ny;
      if (player) ln.facing = player.x < ln.x ? -1 : 1;

      ln.waveTimer -= dt;
      if (ln.waveTimer <= 0.45 && ln.waveTimer > 0) {
        ln.waveCharge = clamp((0.45 - ln.waveTimer) / 0.45, 0, 1);
      } else if (ln.waveTimer <= 0) {
        ln.waveTimer = 1.9;
        ln.waveCharge = 0;
        if (player && !player.dead) {
          var aim = Math.atan2(player.y - ln.y, player.x - ln.x);
          var wDmg = Math.round((ln.empowered ? 24 : 18) * (ln.isFrenzied ? 1.15 : 1.0));
          var wSpd = ln.empowered ? 315 : 285;
          var spread = ln.empowered ? [-0.30, 0, 0.30] : [0];
          for (var si = 0; si < spread.length; si++) {
            var wa = aim + spread[si];
            var wp = spawnEnemyProjectile(ln.x, ln.y, Math.cos(wa) * wSpd, Math.sin(wa) * wSpd, wDmg, 9.5, '#C084FC', false, 0, 'little_naiwa_wave', 660);
            wp.isNightmarePurple = true;
            tagHazardSource(wp, owner, '小奶娃合击笑波');
          }
          if (W) W.spawnRing(ln.x, ln.y, 64, '#C084FC', 4, 0.28);
        }
      } else {
        ln.waveCharge = 0;
      }
    }
  }

  function dragonBeamHits(beam, unit, dx, dy) {
    var ox = unit.x - beam.x;
    var oy = unit.y - beam.y;
    var along = clamp(ox * dx + oy * dy, 0, beam.length);
    return Math.hypot(ox - along * dx, oy - along * dy) <= beam.width * 0.5 + unit.radius;
  }

  function spawnCandy(player, cfg) {
    var W = global.NaiwaWorld;
    if (W && typeof W.spawnMilkCandyNearPlayer === 'function') {
      W.spawnMilkCandyNearPlayer(player, {
        isTimed: false,
        minDist: (cfg && cfg.minDist) || 160,
        maxDist: (cfg && cfg.maxDist) || 360
      });
      return;
    }
    if (candies.length >= cfg.maxActive) return;
    var pos = W.findSafeSpawnPos(player.x, player.y, cfg.minDist, cfg.maxDist, 24);
    candies.push({ x: pos.x, y: pos.y, radius: 16, phase: Math.random() * TWO_PI });
    W.spawnRing(pos.x, pos.y, 56, '#FFE3A3', 4, 0.52);
  }

  function updateCandies(dt, player, fCfg) {
    var W = global.NaiwaWorld;
    var ncCfg = getCfg().NAICHONG || {};
    var isNaichongFight = isNaichongActive();
    var cfg = (isNaichongFight && ncCfg.candy) ? ncCfg.candy : fCfg.candy;
    // 若 world.js 已接管统一奶糖系统（前期限 2 颗 + 后期计时永不暂停并自动淘汰最远旧糖），避免重复刷定时糖
    var worldHandlesTimedCandies = !!(W && typeof W.getMilkCandies === 'function');
    if (!worldHandlesTimedCandies) {
      var active = (finalBoss && !finalBoss.dead && finalBoss.phase === 2 && trueFightState === 'none')
        || trueFightState === 'true_battle'
        || isNaichongFight;
      if (active && candies.length < cfg.maxActive) {
        candySpawnTimer -= dt;
        if (candySpawnTimer <= 0) {
          spawnCandy(player, cfg);
          candySpawnTimer = cfg.interval;
        }
      }
    }
    for (var i = candies.length - 1; i >= 0; i--) {
      var candy = candies[i];
      if (Math.hypot(player.x - candy.x, player.y - candy.y) > candy.radius + player.radius + 7) continue;
      candies.splice(i, 1);
      if (runStats) runStats.milkCandiesEaten++;
      player.hp = Math.min(player.maxHp, player.hp + player.maxHp * cfg.instantHeal);
      player.candyTimer = cfg.buffDuration;
      player.candyHealRate = cfg.healPerSecond;
      player.candySpeedBoost = cfg.speedBoost;
      if (allyDounai && !allyDounai.dead) {
        var allyCfgCandy = (allyDounai.cfg && allyDounai.cfg.ally) || {};
        healAllyDounai(allyCfgCandy.candyHealMult != null ? allyCfgCandy.candyHealMult : 0.22);
      }
      W.spawnFloatingText(player.x, player.y - 38, '🍬 奶糖狂欢！极速+狂暴回血!', '#FFF0A9', true);
      W.spawnBurst(player.x, player.y, 12, '#FDE68A', 150, 'dot');
      if (global.NaiwaAudio && global.NaiwaAudio.playCandyPickup) global.NaiwaAudio.playCandyPickup();
    }
  }

  function updateZodiacBoss(boss, dt, player, elapsedSec) {
    var cfg = boss.cfg;
    var W = global.NaiwaWorld;
    var dx = player.x - boss.x;
    var dy = player.y - boss.y;
    var dist = Math.hypot(dx, dy) || 1;
    var dirX = dx / dist;
    var dirY = dy / dist;
    boss.facing = dx < 0 ? -1 : 1;

    var frenzy = (boss.frenzyTimer || 0) > 0;
    var naichaSpd = (boss.naichaBuffTimer || 0) > 0 ? 1.25 : 1.0;
    var naichaDmg = (boss.naichaBuffTimer || 0) > 0 ? 1.22 : 1.0;
    var frenzySpd = enemySpeedBuff(boss) * naichaSpd;
    var frenzyFreq = frenzy ? 1.30 : 1.0;
    var frenzyDmg = (frenzy ? 1.20 : 1.0) * naichaDmg;
    boss.splitBoost = Math.max(0, (boss.splitBoost || 0) - dt);
    boss.panicTimer = Math.max(0, (boss.panicTimer || 0) - dt);
    boss.horseSprintTimer = Math.max(0, (boss.horseSprintTimer || 0) - dt);
    if (boss.typeId === 'horse' && boss._wasHorseSprinting && boss.horseSprintTimer <= 0 && !boss.dead) {
      boss._wasHorseSprinting = false;
      var hsPool = spawnAcidPool(boss.x, boss.y, 58, 2.5, 24, false, getEnemyKillerName(boss) || '奶马', '紫炎蹄印');
      if (hsPool) { hsPool.isNightmarePurple = true; hsPool.isHoofFire = true; }
      var hsWave = spawnSonicWave(boss.x, boss.y, 290, 260, Math.round(boss.damage * 0.65), false, 8, false, { owner: boss, ownerName: getEnemyKillerName(boss) || '奶马', skillName: '回马紫波' });
      if (hsWave) hsWave.isNightmarePurple = true;
    }
    if (boss.typeId === 'horse' && boss.horseSprintTimer > 0) boss._wasHorseSprinting = true;
    var panicBonus = cfg.panicSpeedBonus != null ? cfg.panicSpeedBonus : 1.275;
    var splitBonus = cfg.splitBurstBonus != null ? cfg.splitBurstBonus : 1.275;
    var burst = 1 + panicBonus * (boss.panicTimer / (cfg.panicDuration || 1))
      + splitBonus * (boss.splitBoost / (cfg.splitBoostDuration || 1));
    var naishuRageMult = 1.0;
    if (boss.typeId === 'horse') {
      var ratStateRage = ensureNaishuRageState(boss);
      if ((boss._naishuRageCd || 0) > 0) {
        boss._naishuRageCd = Math.max(0, boss._naishuRageCd - dt);
      }
      if (!boss._engaged && dist <= 650) {
        boss._engaged = true;
      }
      if (ratStateRage && ratStateRage.active) {
        refreshNaishuActiveRage(boss, player);
        boss._naishuRageTimer = (boss._naishuRageTimer || 0) + dt;
        var rageDur = (boss._naishuRageDuration && boss._naishuRageDuration > 0)
          ? boss._naishuRageDuration
          : calcNaishuRageDuration(ratStateRage.dRatio || 1.0);
        if (boss._naishuRageTimer >= rageDur) {
          disarmNaishuDistanceRage(boss, player);
          boss._horseRageTrailTimer = 0;
        } else {
          naishuRageMult = ratStateRage.speedMult;
          clearEnemySlows(boss);
          if (cfg.rageTrailDuration > 0) {
            boss._horseRageTrailTimer = (boss._horseRageTrailTimer != null ? boss._horseRageTrailTimer : 0) - dt;
            if (boss._horseRageTrailTimer <= 0) {
              boss._horseRageTrailTimer = 0.28;
              var trailSpd = Math.hypot(boss.vx || 0, boss.vy || 0);
              var backX = trailSpd > 10 ? -(boss.vx / trailSpd) * (boss.radius * 0.7) : -dirX * (boss.radius * 0.7);
              var backY = trailSpd > 10 ? -(boss.vy / trailSpd) * (boss.radius * 0.7) : -dirY * (boss.radius * 0.7);
              var trailPool = spawnAcidPool(
                boss.x + backX,
                boss.y + backY,
                cfg.rageTrailRadius || 36,
                cfg.rageTrailDuration || 2.5,
                cfg.rageTrailDamage || 28,
                false,
                getEnemyKillerName(boss) || '奶马',
                '狂暴紫焰'
              );
              if (trailPool) trailPool.isNightmarePurple = true;
            }
          }
          if (W && Math.random() < dt * 16) {
            W.spawnBurst(boss.x, boss.y, 2, cfg.nightmarePurple ? '#C084FC' : '#FB7185', 145, 'dot');
          }
        }
      } else {
        boss._naishuRageTimer = 0;
        boss._horseRageTrailTimer = 0;
      }
    }
    var breathBeam = boss.breathBeam;
    var breathing = breathBeam && breathBeam.warnTimer <= 0 && breathBeam.sweepTimer > 0;
    var moveMult = breathing ? cfg.breath.moveSpeedMult : frenzySpd * burst * naishuRageMult;
    var slowMult = enemySlowFactor(boss, 1) * moveMult;

    if (boss.typeId === 'dog') updateDogPoop(boss, dt, player);
    if (boss.rearEntryTimer > 0) {
      boss.rearEntryTimer = Math.max(0, boss.rearEntryTimer - dt);
      var rearSpd = boss.speed * frenzySpd;
      boss.vx = Math.cos(boss.rearEntryAngle) * rearSpd;
      boss.vy = Math.sin(boss.rearEntryAngle) * rearSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      if (W) W.resolveObstacleCollision(boss, boss.radius);
      return;
    }
    if (updateEntryGrace(boss, dt)) {
      var eSpd = boss.speed * slowMult * 1.15;
      boss.vx = dirX * eSpd;
      boss.vy = dirY * eSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      if (W) W.resolveObstacleCollision(boss, boss.radius * 0.85);
      return;
    }

    if (boss.typeId === 'pig') {
      boss.fartTrailTimer -= dt;
      if (boss.fartTrailTimer <= 0) {
        boss.fartTrailTimer = 0.45;
        spawnFartCloud(boss.x, boss.y, boss.damage * 0.38, cfg.fartRadius, cfg.fartLife, getEnemyKillerName(boss) || '奶猪', '毒屁拖尾');
      }
    }
    if (cfg.attackType === 'staff_spin') {
      boss.staffAngle = boss.animPhase * 1.6;
      var staffRange = boss.radius * 2.35;
      var tipX = Math.cos(boss.staffAngle) * staffRange;
      var tipY = Math.sin(boss.staffAngle) * staffRange;
      var staffSpot = clamp((dx * tipX + dy * tipY) / (staffRange * staffRange), 0, 1);
      if (Math.hypot(dx - tipX * staffSpot, dy - tipY * staffSpot) <= player.radius + 8 && global.NaiwaSkills) {
        global.NaiwaSkills.damagePlayer(boss.damage * 0.82, boss.x, boss.y, enemies, makeDamageOpts(getEnemyKillerName(boss) || '奶猴', '金箍旋斩'));
      }
    }

    // 处于蓄力阶段
    if (boss.state === 'windup') {
      boss.vx = boss.vy = 0;
      boss.stateTimer -= dt;
      if (boss.typeId === 'horse' && W && Math.random() < dt * 14) {
        W.spawnBurst(boss.x, boss.y + boss.radius * 0.5, 2, '#FBBF24', 70, 'dot');
      }
      if (boss.stateTimer <= 0) {
        if (cfg.attackType === 'horse_dash') {
          boss.state = 'chase';
          var sprintDurCfg = cfg.sprintBoostDuration || 2.5;
          boss.horseSprintTimer = sprintDurCfg;
          boss.sprintDrTimer = sprintDurCfg;
          clearEnemySlows(boss);
          boss.sprintDamageReduction = cfg.sprintDamageReduction != null ? cfg.sprintDamageReduction : 0.90;
          boss.attackTimer = getNaishuNextCooldown(boss, player, cfg.attackCooldown || 7.4);
          boss.headingInit = true;
          boss.headingAngle = Math.atan2(dy, dx);
          boss.driftTimer = 0;
          if (W) {
            W.spawnRing(boss.x, boss.y, boss.radius * 2.6, '#FB923C', 6, 0.35);
            W.spawnBurst(boss.x, boss.y, 12, '#FDE047', 165, 'dot');
            W.spawnFloatingText(boss.x, boss.y - boss.radius - 14, '⚡ 爆发冲刺！减伤90%', '#FACC15', true);
          }
        } else if (cfg.attackType === 'leap_slam' || cfg.attackType === 'hop_volley') {
          boss.state = 'leap';
          boss.jumpDuration = boss.typeId === 'rabbit' ? 0.43 : 0.56;
          boss.jumpStartX = boss.x;
          boss.jumpStartY = boss.y;
          boss.stateTimer = boss.jumpDuration;
        } else {
          boss.state = 'action';
          boss.stateTimer = cfg.chargeDuration || 0.72;
          if (boss.typeId === 'pig') {
            boss.rollDrTimer = boss.stateTimer + 0.08;
            boss.rollDamageReduction = cfg.rollDamageReduction != null ? cfg.rollDamageReduction : 0.60;
          } else if (boss.typeId === 'cow' && cfg.chargeDamageReduction > 0) {
            boss.rollDrTimer = boss.stateTimer + 0.08;
            boss.rollDamageReduction = cfg.chargeDamageReduction;
          }
        }
      }
      return;
    }

    // 处于高速冲锋 / 翻滚碾压阶段
    if (boss.state === 'action') {
      boss.stateTimer -= dt;
      var chSpd = (cfg.chargeSpeed || 350) * slowMult;
      boss.vx = boss.actionDirX * chSpd;
      boss.vy = boss.actionDirY * chSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      if (boss.typeId === 'pig') {
        boss.fartTrailTimer = (boss.fartTrailTimer || 0) - dt;
        if (boss.fartTrailTimer <= 0) {
          boss.fartTrailTimer = 0.45;
          spawnFartCloud(boss.x, boss.y, boss.damage * 0.38, cfg.fartRadius, cfg.fartLife, getEnemyKillerName(boss) || '奶猪', '毒屁拖尾');
        }
        for (var pfi2 = 0; pfi2 < fartClouds.length; pfi2++) {
          var pfc = fartClouds[pfi2];
          if (!pfc || pfc._pigDetonated || (pfc.maxLife - pfc.timer) < 0.75) continue;
          if (Math.hypot(boss.x - pfc.x, boss.y - pfc.y) <= boss.radius + (pfc.radius || 63) * 0.55) {
            pfc._pigDetonated = true;
            var pbX = pfc.x, pbY = pfc.y, pbR = Math.round((pfc.radius || 63) * 1.35);
            var pbDmg = cfg.fartChainBlastDmg || 22;
            (function (tx, ty, rad, dmg) {
              spawnCircleTelegraph(tx, ty, rad, 0.45, function () {
                if (W) W.spawnRing(tx, ty, rad, '#C084FC', 6, 0.32);
                if (Math.hypot(player.x - tx, player.y - ty) <= rad + player.radius && global.NaiwaSkills) {
                  global.NaiwaSkills.damagePlayer(dmg, tx, ty, enemies, makeDamageOpts('奶猪', '连锁屁爆'));
                }
              });
            })(pbX, pbY, pbR, pbDmg);
          }
        }
      } else if (boss.typeId === 'rat' && (cfg.ratTrailInterval || 0) > 0) {
        boss._ratTrailTimer = (boss._ratTrailTimer || 0) - dt;
        if (boss._ratTrailTimer <= 0) {
          boss._ratTrailTimer = cfg.ratTrailInterval;
          var rtPool = spawnAcidPool(boss.x, boss.y, 30, 2.0, cfg.ratTrailDamage || 10, false, getEnemyKillerName(boss) || '奶鼠', '啮咬毒迹');
          if (rtPool) rtPool.isNightmarePurple = true;
        }
      }
      if (W) {
        W.resolveObstacleCollision(boss, boss.radius * 0.85);
        W.cutGrassInCircle(boss.x, boss.y, boss.radius, elapsedSec);
      }

      if (boss.stateTimer <= 0) {
        if (boss.typeId === 'pig') {
          var ringFartN = 6;
          var pigRingPts = [];
          for (var pfi = 0; pfi < ringFartN; pfi++) {
            var pfa = (TWO_PI / ringFartN) * pfi;
            var rpx = boss.x + Math.cos(pfa) * 68;
            var rpy = boss.y + Math.sin(pfa) * 68;
            pigRingPts.push({ x: rpx, y: rpy });
            spawnFartCloud(rpx, rpy, boss.damage * 0.44, (cfg.fartRadius || 58) * 1.05, cfg.fartLife || 3.8, getEnemyKillerName(boss) || '奶猪', '翻滚毒屁爆');
          }
          if (W) W.spawnRing(boss.x, boss.y, 145, '#84CC16', 6, 0.38);
          var pigBlastDmg = Math.round((cfg.fartChainBlastDmg || 22) * 0.85);
          for (var riP = 0; riP < pigRingPts.length; riP++) {
            (function (pt) {
              spawnCircleTelegraph(pt.x, pt.y, 76, 0.75, function () {
                if (boss.dead) return;
                if (W) W.spawnRing(pt.x, pt.y, 76, '#A855F7', 5, 0.32);
                if (player && !player.dead && Math.hypot(player.x - pt.x, player.y - pt.y) <= 76 + player.radius && global.NaiwaSkills) {
                  global.NaiwaSkills.damagePlayer(pigBlastDmg, pt.x, pt.y, enemies, makeDamageOpts('奶猪', '毒屁二段扩爆'));
                }
              });
            })(pigRingPts[riP]);
          }
        } else if (boss.typeId === 'cow') {
          var cowAimEnd = Math.atan2(player.y - boss.y, player.x - boss.x);
          for (var cri = -1; cri <= 1; cri++) {
            var cra = cowAimEnd + cri * 0.28;
            var crp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(cra) * 320, Math.sin(cra) * 320, Math.round(boss.damage * 0.72), 9.5, '#C084FC', false, 0, 'cow_rock', 480);
            if (crp) { crp.isNightmarePurple = true; tagHazardSource(crp, boss, '蛮牛裂石'); }
          }
          if (cfg.reboundCharge && !boss._cowRebounding) {
            boss._cowRebounding = true;
            boss.actionDirX = (player.x - boss.x) / (Math.hypot(player.x - boss.x, player.y - boss.y) || 1);
            boss.actionDirY = (player.y - boss.y) / (Math.hypot(player.x - boss.x, player.y - boss.y) || 1);
            boss.state = 'windup';
            boss.stateTimer = cfg.reboundWindup || 0.44;
            spawnLineTelegraph(boss.x, boss.y, cowAimEnd, (cfg.chargeSpeed || 520) * (cfg.chargeDuration || 0.96) * (cfg.reboundDurationMult || 0.65), boss.radius * 1.7, boss.stateTimer);
            if (W) W.spawnFloatingText(boss.x, boss.y - boss.radius - 14, '🐮 折返角冲！', '#FDE047', true);
            return;
          }
          boss._cowRebounding = false;
        } else if (boss.typeId === 'dog' && boss.comboLeft > 0) {
          boss.comboLeft--;
          var ddx2 = player.x - boss.x, ddy2 = player.y - boss.y, dlen2 = Math.hypot(ddx2, ddy2) || 1;
          boss.actionDirX = ddx2 / dlen2;
          boss.actionDirY = ddy2 / dlen2;
          boss.state = 'windup';
          boss.stateTimer = 0.48;
          spawnLineTelegraph(boss.x, boss.y, Math.atan2(ddy2, ddx2), (cfg.chargeSpeed || 455) * (cfg.chargeDuration || 0.68), boss.radius * 1.65, 0.48);
          return;
        }
        boss.state = 'chase';
        boss.attackTimer = cfg.attackCooldown || 4.0;
      }
      return;
    }

    // 奶虎飞扑腾空阶段
    if (boss.state === 'leap') {
      boss.stateTimer -= dt;
      var t = clamp(1 - boss.stateTimer / Math.max(0.05, boss.jumpDuration), 0, 1);
      boss.x = boss.jumpStartX + (boss.actionTargetX - boss.jumpStartX) * t;
      boss.y = boss.jumpStartY + (boss.actionTargetY - boss.jumpStartY) * t;
      boss.jumpHeight = Math.sin(t * Math.PI) * (boss.typeId === 'rabbit' ? 47 : 95);

      if (boss.stateTimer <= 0) {
        boss.jumpHeight = 0;
        var rabbit = boss.typeId === 'rabbit';
        var slamR = cfg.leapRadius || 96;
        if (W) {
          W.resolveObstacleCollision(boss, boss.radius * 0.85);
          W.spawnRing(boss.x, boss.y, slamR, rabbit ? '#FFF1BD' : '#F59E0B', 6, 0.36);
          W.spawnBurst(boss.x, boss.y, 12, '#FFE066', 170, 'dot');
        }
        if (!rabbit && callbacks.onScreenShake) callbacks.onScreenShake(6);
        if (Math.hypot(player.x - boss.x, player.y - boss.y) <= slamR + player.radius && global.NaiwaSkills) {
          if (global.NaiwaSkills.damagePlayer(boss.damage * (rabbit ? 0.75 : 1.25), boss.x, boss.y, enemies, makeDamageOpts(getEnemyKillerName(boss), rabbit ? '重踏冲击' : '飞扑重击')) && rabbit) {
            applyPlayerSlow(player, 1.5, 0.70);
          }
        }
        if (rabbit) {
          if ((boss.rabbitHopChainLeft || 0) > 0) {
            boss.rabbitHopChainLeft--;
            spawnSlowPit(boss.x, boss.y, 58, cfg.hopPoolSlowDur || 0.65);
            if (slowPits.length > 0) slowPits[slowPits.length - 1].isNightmarePurple = true;
            var rPredX = boss.x + dirX * Math.min(dist, 130) + (player.vx || 0) * 0.22;
            var rPredY = boss.y + dirY * Math.min(dist, 130) + (player.vy || 0) * 0.22;
            boss.actionTargetX = clamp(rPredX, 90, 5910);
            boss.actionTargetY = clamp(rPredY, 90, 5910);
            boss.state = 'windup';
            boss.stateTimer = 0.22;
            spawnCircleTelegraph(boss.actionTargetX, boss.actionTargetY, cfg.leapRadius || 76, 0.22 + 0.43);
            return;
          }
          var count = capNonFinalProjectiles(cfg.projectileCount || 4, 'zodiac');
          for (var i = 0; i < count; i++) {
            var angle = Math.atan2(dy, dx) + TWO_PI * i / count;
            var rProj = spawnEnemyProjectile(boss.x, boss.y, Math.cos(angle) * cfg.projectileSpeed, Math.sin(angle) * cfg.projectileSpeed,
              boss.damage * 0.85, 7.5, '#C084FC', false);
            if (rProj) { rProj.isNightmarePurple = true; tagHazardSource(rProj, boss, '狡兔弹幕'); }
          }
        }
        if (boss.typeId === 'tiger') {
          var landAim = Math.atan2(player.y - boss.y, player.x - boss.x);
          spawnKingWave(boss.x, boss.y, landAim, boss.damage * 0.95, getEnemyKillerName(boss) || '奶虎', '王字冲击');
          if (cfg.clawWaveSpread) {
            var cwMult = cfg.clawWaveDamageMult || 0.65;
            spawnKingWave(boss.x, boss.y, landAim - cfg.clawWaveSpread, boss.damage * cwMult, getEnemyKillerName(boss) || '奶虎', '虎爪裂刃');
            if (kingWaves.length > 0) kingWaves[kingWaves.length - 1].isNightmarePurple = true;
            spawnKingWave(boss.x, boss.y, landAim + cfg.clawWaveSpread, boss.damage * cwMult, getEnemyKillerName(boss) || '奶虎', '虎爪裂刃');
            if (kingWaves.length > 0) kingWaves[kingWaves.length - 1].isNightmarePurple = true;
          }
          if ((boss.tigerJumpChainLeft || 0) > 0) {
            boss.tigerJumpChainLeft--;
            var chainDelay = cfg.leapChainDelay != null ? cfg.leapChainDelay : 0.22;
            var predX2 = (player.vx || 0) * 0.58;
            var predY2 = (player.vy || 0) * 0.58;
            var predLen2 = Math.hypot(predX2, predY2);
            if (predLen2 > 240) {
              predX2 = (predX2 / predLen2) * 240;
              predY2 = (predY2 / predLen2) * 240;
            }
            boss.actionTargetX = clamp(player.x + predX2, 90, 5910);
            boss.actionTargetY = clamp(player.y + predY2, 90, 5910);
            boss.state = 'windup';
            boss.stateTimer = chainDelay;
            var ldx2 = boss.actionTargetX - boss.x;
            var ldy2 = boss.actionTargetY - boss.y;
            spawnLineTelegraph(boss.x, boss.y, Math.atan2(ldy2, ldx2), Math.hypot(ldx2, ldy2), boss.radius * 1.35, chainDelay);
            spawnCircleTelegraph(boss.actionTargetX, boss.actionTargetY, slamR, chainDelay + 0.56);
            return;
          }
        }
        boss.state = 'chase';
        if (rabbit) {
          var rMin = cfg.attackCooldownMin != null ? cfg.attackCooldownMin : 0.35;
          var rMax = cfg.attackCooldownMax != null ? cfg.attackCooldownMax : 0.55;
          boss.attackTimer = randRange(rMin, rMax);
        } else {
          boss.attackTimer = cfg.attackCooldown || 3.9;
        }
      }
      return;
    }

    // 奶羊（sheep）正面角盾定时开关与慢速朝向追踪（技能完全结束后才开始冷却，加速结算后强钳制 >= 1.0s）
    if (boss.typeId === 'sheep') {
      if (boss.sheepAbsorbFlashTimer > 0) {
        boss.sheepAbsorbFlashTimer = Math.max(0, boss.sheepAbsorbFlashTimer - dt);
      }
      if (boss.hornShieldTimer > 0) {
        boss.hornShieldTimer = Math.max(0, boss.hornShieldTimer - dt);
        var sAim = Math.atan2(dy, dx);
        var sDiff = Math.atan2(Math.sin(sAim - boss.shieldAngle), Math.cos(sAim - boss.shieldAngle));
        var sTurn = cfg.shieldTurnRate != null ? cfg.shieldTurnRate : 0.21;
        boss.shieldAngle += clamp(sDiff, -sTurn * dt, sTurn * dt);
        if (boss.hornShieldTimer <= 0) {
          spawnSheepMirrorRams(boss, player);
          boss.sheepShieldAbsorbed = 0;
          var shieldBaseCd = cfg.hornShieldCooldown != null ? cfg.hornShieldCooldown : 2.0;
          var shieldNextCd = shieldBaseCd / frenzyFreq;
          boss.hornShieldCooldown = Math.max(1.0, shieldNextCd);
        }
      } else {
        boss.hornShieldCooldown -= dt;
        if (boss.hornShieldCooldown <= 0) {
          boss.hornShieldTimer = cfg.hornShieldDuration != null ? cfg.hornShieldDuration : 2.5;
          boss.sheepShieldAbsorbed = 0;
          boss.hornShieldCooldown = 0;
          boss.shieldAngle = Math.atan2(dy, dx);
          if (W) W.spawnFloatingText(boss.x, boss.y - boss.radius - 12, '🛡️正面角盾！', '#E2E8F0', false);
        }
      }
    }

    // 普通追击走位（分生肖实装特色移动逻辑）
    var moveX = dirX;
    var moveY = dirY;
    var horseBoost = 1.0;

    if (boss.typeId === 'horse') {
      // 奶马「锐角顺势冲锋加速」：<38° 持续加速至 1.95x；>55° 急转触发甩尾失衡重置
      // 同时叠加原地蓄力后 2.5s 平滑衰减爆发冲刺（期间可正常转向追人并享 60% 减伤）
      var aimH = Math.atan2(dy, dx);
      if (!boss.headingInit) {
        boss.headingInit = true;
        boss.headingAngle = aimH;
      }
      var angDiff = Math.atan2(Math.sin(aimH - boss.headingAngle), Math.cos(aimH - boss.headingAngle));
      var absAng = Math.abs(angDiff);
      var sprintDur = cfg.sprintBoostDuration || 2.5;
      var sprintFrac = sprintDur > 0 ? clamp((boss.horseSprintTimer || 0) / sprintDur, 0, 1) : 0;
      var sprintBonus = (cfg.sprintBoostBonus != null ? cfg.sprintBoostBonus : 2.05) * Math.pow(sprintFrac, 1.3);
      var sprintCap = cfg.sprintSpeedCap != null ? cfg.sprintSpeedCap : 3.60;
      var turnRate = sprintFrac > 0 ? 2.8 : 2.2;
      if (boss.driftTimer > 0) {
        boss.driftTimer = Math.max(0, boss.driftTimer - dt);
        boss.headingAngle += clamp(angDiff, -3.6 * dt, 3.6 * dt);
        horseBoost = 0.68 + sprintBonus * 0.35;
      } else if (absAng < 0.663) {
        boss.acuteAccel = Math.min(1, boss.acuteAccel + dt * 0.48);
        boss.headingAngle += clamp(angDiff, -turnRate * dt, turnRate * dt);
        horseBoost = Math.min(sprintCap, (1 + 0.95 * boss.acuteAccel) + sprintBonus);
        if ((boss.acuteAccel > 0.35 || sprintFrac > 0) && W && Math.random() < (sprintFrac > 0 ? 0.55 : 0.35)) {
          W.spawnBurst(boss.x, boss.y + boss.radius * 0.6, 1, sprintFrac > 0 ? '#FACC15' : '#FB923C', 85, 'dot');
        }
      } else if (absAng > 0.96 && boss.acuteAccel > 0.15) {
        boss.driftTimer = 0.55;
        boss.acuteAccel = 0;
        horseBoost = 0.68 + sprintBonus * 0.35;
        if (W) {
          W.spawnBurst(boss.x, boss.y, 7, '#FDE68A', 120, 'dot');
          W.spawnFloatingText(boss.x, boss.y - boss.radius - 12, '💨急转甩尾!', '#FDE047', false);
        }
      } else {
        boss.acuteAccel = Math.max(0, boss.acuteAccel - dt * 0.45);
        boss.headingAngle += clamp(angDiff, -(sprintFrac > 0 ? 3.0 : 2.5) * dt, (sprintFrac > 0 ? 3.0 : 2.5) * dt);
        horseBoost = Math.min(sprintCap, (1 + 0.95 * boss.acuteAccel) + sprintBonus);
        if (sprintFrac > 0 && W && Math.random() < 0.4) {
          W.spawnBurst(boss.x, boss.y + boss.radius * 0.6, 1, '#FACC15', 80, 'dot');
        }
      }
      moveX = Math.cos(boss.headingAngle);
      moveY = Math.sin(boss.headingAngle);
    } else if (boss.typeId === 'snake') {
      // 奶蛇正弦 S 形包抄走位
      var perpX = -dirY;
      var perpY = dirX;
      var sWave = Math.sin(boss.animPhase * 0.55) * 0.72;
      var sLen = Math.hypot(dirX + perpX * sWave, dirY + perpY * sWave) || 1;
      moveX = (dirX + perpX * sWave) / sLen;
      moveY = (dirY + perpY * sWave) / sLen;
    } else if (boss.typeId === 'dog') {
      // 奶狗前半血后撤拉扯产屎；半血化疯狗停止后撤追咬扑冲！
      var isMadDog = boss.hp <= boss.maxHp * (cfg.madDogHpRatio || 0.50);
      if (isMadDog && !boss._madDogAnnounced) {
        boss._madDogAnnounced = true;
        if (W) W.spawnFloatingText(boss.x, boss.y - boss.radius - 16, '🐶 疯狗追咬！', '#FB7185', true);
      }
      if (!isMadDog) {
        var keepDist = cfg.keepDistMin != null ? cfg.keepDistMin : 320;
        if (dist < keepDist) {
          var retreatAng = Math.atan2(-dy, -dx) + Math.sin(boss.animPhase * 0.35) * 0.42;
          moveX = Math.cos(retreatAng);
          moveY = Math.sin(retreatAng);
        } else if (dist < keepDist + 120) {
          var strafeSign = (boss.uid % 2 === 0) ? 1 : -1;
          var stX = -dirY * strafeSign * 0.88 - dirX * 0.14;
          var stY = dirX * strafeSign * 0.88 - dirY * 0.14;
          var stLen = Math.hypot(stX, stY) || 1;
          moveX = stX / stLen;
          moveY = stY / stLen;
        }
      }
      if (cfg.homingBoneCooldown > 0 && dist < 760) {
        boss._boneTimer = (boss._boneTimer != null ? boss._boneTimer : cfg.homingBoneCooldown) - dt;
        if (boss._boneTimer <= 0) {
          boss._boneTimer = cfg.homingBoneCooldown;
          var hbN = cfg.homingBoneCount || 2;
          var hbSpd = cfg.homingBoneSpeed || 235;
          var hbDmg = cfg.homingBoneDamage || 18;
          var hbAim = Math.atan2(dy, dx);
          for (var hbi = 0; hbi < hbN; hbi++) {
            var hba = hbAim + (hbi - (hbN - 1) * 0.5) * 0.46;
            var hbEp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(hba) * hbSpd, Math.sin(hba) * hbSpd, hbDmg, 9, '#C084FC', false, 0, 'homing_bone', 650);
            if (hbEp) {
              hbEp.homing = true;
              hbEp.homingTurnRate = 1.5;
              hbEp.speed = hbSpd;
              hbEp.life = 2.4;
              hbEp.isNightmarePurple = true;
              tagHazardSource(hbEp, boss, '追踪紫骨弹');
            }
          }
        }
      }
    }

    // 巳蛇专属小大招：雷霆战机式「螺旋旋转毒气弹幕」（spiralVenom，噩梦版默认 5 臂）
    var snakeSpiralMoveMult = 1.0;
    var snakeSpiralBusy = false;
    if (boss.typeId === 'snake' && cfg.spiralVenom) {
      var sv = cfg.spiralVenom;
      if (boss.spiralVenomCd == null) {
        boss.spiralVenomCd = sv.initialCooldown != null ? sv.initialCooldown : 3.5;
      }
      if (boss.spiralVenomState === 'windup') {
        snakeSpiralBusy = true;
        snakeSpiralMoveMult = sv.windupMoveMult != null ? sv.windupMoveMult : 0.25;
        boss.spiralVenomTimer -= dt;
        if (W && Math.random() < dt * 10) {
          W.spawnBurst(boss.x, boss.y, 1, '#C084FC', 90, 'dot');
        }
        if (boss.spiralVenomTimer <= 0) {
          boss.spiralVenomState = 'firing';
          boss.spiralVenomTimer = sv.duration != null ? sv.duration : 2.6;
          boss.spiralVenomReversed = false;
          boss.spiralVenomFireTimer = 0;
          boss.spiralVenomAngle = Math.atan2(dy, dx);
          boss.spiralVenomWaveIdx = 0;
          if (W) W.spawnRing(boss.x, boss.y, boss.radius * 2.4, '#84CC16', 5, 0.35);
        }
      } else if (boss.spiralVenomState === 'firing') {
        snakeSpiralBusy = true;
        snakeSpiralMoveMult = sv.firingMoveMult != null ? sv.firingMoveMult : 0.35;
        var svDur = sv.duration != null ? sv.duration : 2.6;
        var svElapsed = svDur - boss.spiralVenomTimer;
        var svRotSpd = sv.rotSpeed != null ? sv.rotSpeed : 2.15;
        if (sv.reverseMid && svElapsed > svDur * 0.5) {
          if (!boss.spiralVenomReversed) {
            boss.spiralVenomReversed = true;
            if (W) W.spawnRing(boss.x, boss.y, boss.radius * 2.2, '#A855F7', 5, 0.30);
            var revPools = sv.reverseDropPools || 0;
            for (var rpi = 0; rpi < revPools; rpi++) {
              var rpAng = Math.atan2(dy, dx) + (rpi === 0 ? -0.45 : 0.45);
              var rpx = clamp(player.x + Math.cos(rpAng) * 145 + (player.vx || 0) * 0.28, 120, 5880);
              var rpy = clamp(player.y + Math.sin(rpAng) * 145 + (player.vy || 0) * 0.28, 120, 5880);
              (function (tx, ty) {
                spawnCircleTelegraph(tx, ty, nightmareRange(68), 0.75, function () {
                  spawnAcidPool(tx, ty, nightmareRange(68), 5.0, Math.round(svDmg * 0.65), true, getEnemyKillerName(boss) || '奶蛇', '蛇信毒沼');
                });
              })(rpx, rpy);
            }
          }
          svRotSpd = -svRotSpd;
        }
        boss.spiralVenomAngle = (boss.spiralVenomAngle || 0) + svRotSpd * dt;
        boss.spiralVenomTimer -= dt;
        boss.spiralVenomFireTimer -= dt;
        var svFireInt = Math.max(0.05, sv.fireInterval != null ? sv.fireInterval : 0.145);
        var svArms = Math.max(1, Math.round(sv.arms != null ? sv.arms : 5));
        var svSpd = sv.projectileSpeed != null ? sv.projectileSpeed : 310;
        var svDmg = Math.round((sv.damage != null ? sv.damage : 42) * frenzyDmg);
        var svRad = sv.radius != null ? sv.radius : 11;
        var svAcidChance = sv.leaveAcidChance != null ? sv.leaveAcidChance : 0.35;
        var svAcidDur = sv.acidDuration != null ? sv.acidDuration : (cfg.acidPoolDuration || 4.2);
        var svMaxRange = sv.maxRange != null ? sv.maxRange : (cfg.venomRange || 520);
        while (boss.spiralVenomFireTimer <= 0) {
          boss.spiralVenomFireTimer += svFireInt;
          var svWaveIdx = boss.spiralVenomWaveIdx || 0;
          boss.spiralVenomWaveIdx = svWaveIdx + 1;
          for (var svArm = 0; svArm < svArms; svArm++) {
            var svAng = boss.spiralVenomAngle + (TWO_PI / svArms) * svArm;
            var svCol = ((svArm + svWaveIdx) % 2 === 0) ? '#84CC16' : '#A855F7';
            var svLeaveAcid = Math.random() < svAcidChance;
            var svEp = spawnEnemyProjectile(
              boss.x + Math.cos(svAng) * (boss.radius * 0.65),
              boss.y + Math.sin(svAng) * (boss.radius * 0.65),
              Math.cos(svAng) * svSpd,
              Math.sin(svAng) * svSpd,
              svDmg,
              svRad,
              svCol,
              svLeaveAcid,
              svAcidDur,
              'spiral_venom',
              svMaxRange
            );
            svEp.isPoisonProjectile = true;
            if (sv.nightmarePurple) svEp.isNightmarePurple = true;
            tagHazardSource(svEp, boss, '剧毒螺旋');
          }
          if (acidPools.length < 36 && Math.random() < svAcidChance * 0.35) {
            spawnAcidPool(boss.x, boss.y, nightmareRange(44), svAcidDur, Math.round(svDmg * 0.45), true, getEnemyKillerName(boss) || '奶蛇', '剧毒螺旋毒沼');
          }
        }
        if (boss.spiralVenomTimer <= 0) {
          boss.spiralVenomState = 'idle';
          boss.spiralVenomCd = sv.cooldown != null ? sv.cooldown : 8.2;
        }
      } else {
        boss.spiralVenomCd -= dt * frenzyFreq;
        if (boss.spiralVenomCd <= 0 && dist < 820) {
          var svWindup = sv.windup != null ? sv.windup : 0.72;
          boss.spiralVenomState = 'windup';
          boss.spiralVenomTimer = svWindup;
          snakeSpiralBusy = true;
          snakeSpiralMoveMult = sv.windupMoveMult != null ? sv.windupMoveMult : 0.25;
          if (W) {
            W.spawnRing(boss.x, boss.y, boss.radius * 2.5, '#C084FC', 6, svWindup);
            W.spawnRing(boss.x, boss.y, boss.radius * 1.85, '#84CC16', 5, svWindup);
            W.spawnFloatingText(boss.x, boss.y - boss.radius - 16, '🐍 剧毒螺旋！', '#C084FC', true);
          }
        }
      }
    }

    var ratLowHpBoost = (boss.typeId === 'rat' && boss.hp <= boss.maxHp * 0.5) ? (cfg.ratLowHpSpeedMult || 1.20) : 1.0;
    var combinedMoveMult = slowMult * horseBoost * snakeSpiralMoveMult * ratLowHpBoost;
    if (boss.typeId === 'horse') {
      var maxHorseCombined = (cfg && cfg.rageCombinedSpeedCap) || 4.0;
      combinedMoveMult = Math.min(maxHorseCombined, combinedMoveMult);
    }
    var spd = boss.speed * combinedMoveMult;
    boss.vx = moveX * spd;
    boss.vy = moveY * spd;
    boss.x += (boss.vx + boss.kbVx) * dt;
    boss.y += (boss.vy + boss.kbVy) * dt;
    if (W) W.resolveObstacleCollision(boss, boss.radius * 0.85);

    // 触发各自专属技能（奶羊严格在技能完全结束后开始后摇冷却，并强制 >= 1.0s 真空期硬下限）
    if (boss.typeId === 'sheep') {
      if ((boss._sheepSkillActiveTimer || 0) > 0) {
        boss._sheepSkillActiveTimer = Math.max(0, boss._sheepSkillActiveTimer - dt);
      } else {
        if ((boss._sheepMinCdFloor || 0) > 0) {
          boss._sheepMinCdFloor = Math.max(0, boss._sheepMinCdFloor - dt);
        }
        boss.attackTimer -= dt;
      }
    } else if (!snakeSpiralBusy) {
      boss.attackTimer -= dt * frenzyFreq;
    }
    var sheepSkillReady = boss.typeId !== 'sheep' || ((boss._sheepSkillActiveTimer || 0) <= 0 && (boss._sheepMinCdFloor || 0) <= 0);
    if (!snakeSpiralBusy && boss.attackTimer <= 0 && sheepSkillReady && dist < 760) {
      var atk = cfg.attackType;
      var aimAngle = Math.atan2(dy, dx);

      if (atk === 'horse_dash') {
        // 奶马原地停步蓄力约 0.8s，蓄力后爆发 2.5s 平滑衰减加速冲刺（可正常转向追人）
        boss.state = 'windup';
        boss.stateTimer = cfg.chargeWindup || 0.8;
        boss.driftTimer = 0;
        boss.headingInit = true;
        boss.headingAngle = aimAngle;
        if (W) {
          W.spawnRing(boss.x, boss.y, boss.radius * 2.35, '#FACC15', 5, boss.stateTimer);
          W.spawnFloatingText(boss.x, boss.y - boss.radius - 14, '🐎 原地蓄力!', '#FDE047', true);
        }
      } else if (atk === 'charge' || atk === 'roll_crush') {
        boss.actionDirX = dirX;
        boss.actionDirY = dirY;
        boss.comboLeft = (boss.typeId === 'dog' && boss.hp <= boss.maxHp * (cfg.madDogHpRatio || 0.50)) ? 1 : 0;
        boss.state = 'windup';
        boss.stateTimer = cfg.chargeWindup || 0.8;
        if (boss.typeId === 'cow') {
          spawnSlowPit(boss.x, boss.y, 96, 5.0);
          for (var csi = -1; csi <= 1; csi++) {
            var csa = aimAngle + csi * 0.28;
            var csp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(csa) * 320, Math.sin(csa) * 320, Math.round(boss.damage * 0.72), 9.5, '#C084FC', false, 0, 'cow_rock', 480);
            if (csp) { csp.isNightmarePurple = true; tagHazardSource(csp, boss, '蛮牛裂石'); }
          }
        }
        spawnLineTelegraph(
          boss.x, boss.y, aimAngle,
          (cfg.chargeSpeed || 350) * (cfg.chargeDuration || 0.75),
          boss.radius * 1.7,
          boss.stateTimer
        );
      } else if (atk === 'leap_slam') {
        // 奶虎预判扑杀：按主角速度提前预判落点（限距 <= 240px），红线+红圈同时标注，并启用连续三段跳
        boss.tigerJumpChainLeft = boss.typeId === 'tiger'
          ? (cfg.leapChainCount != null ? cfg.leapChainCount : 2)
          : 0;
        if (boss.typeId === 'tiger' && cfg.roarSlowRadius > 0) {
          if (W) W.spawnRing(boss.x, boss.y, cfg.roarSlowRadius, '#FB923C', 5, 0.42);
          if (dist <= cfg.roarSlowRadius + player.radius) {
            applyPlayerSlow(player, 0.7, 0.80);
          }
        }
        var predX = player.vx * 0.58;
        var predY = player.vy * 0.58;
        var predLen = Math.hypot(predX, predY);
        if (predLen > 240) {
          predX = (predX / predLen) * 240;
          predY = (predY / predLen) * 240;
        }
        boss.actionTargetX = clamp(player.x + predX, 90, 5910);
        boss.actionTargetY = clamp(player.y + predY, 90, 5910);
        boss.state = 'windup';
        boss.stateTimer = cfg.leapWindup || 0.85;
        var ldx = boss.actionTargetX - boss.x;
        var ldy = boss.actionTargetY - boss.y;
        spawnLineTelegraph(boss.x, boss.y, Math.atan2(ldy, ldx), Math.hypot(ldx, ldy), boss.radius * 1.35, boss.stateTimer);
        spawnCircleTelegraph(boss.actionTargetX, boss.actionTargetY, cfg.leapRadius || 96, boss.stateTimer + 0.56);
      } else if (atk === 'venom_spray') {
        // 奶蛇交替发射两组错位慢速毒牙弹（严格 <= 4 颗）
        boss.venomAlt = !boss.venomAlt;
        var vCount = nightmareVolleyCount(boss.venomAlt ? 2 : 3);
        var vArc = boss.venomAlt ? 0.44 : 0.80;
        var vSpd = (cfg.projectileSpeed || 245) * 0.84;
        for (var vi = 0; vi < vCount; vi++) {
          var va = nightmareFanAngle(aimAngle, vi, vCount, vArc);
          var vEp = spawnEnemyProjectile(
            boss.x, boss.y,
            Math.cos(va) * vSpd, Math.sin(va) * vSpd,
            boss.damage * 0.85 * frenzyDmg, 8, '#A3E635', true, cfg.acidPoolDuration, 'snake_venom', cfg.venomRange
          );
          vEp.isPoisonProjectile = true;
          tagHazardSource(vEp, boss, '毒液飞弹');
        }
        boss.attackTimer = cfg.attackCooldown || 3.4;
      } else if (atk === 'hop_volley') {
        boss.rabbitHopChainLeft = cfg.hopChainCount != null ? cfg.hopChainCount : 2;
        var hopLength = Math.min(dist, 145);
        boss.actionTargetX = boss.x + dirX * hopLength;
        boss.actionTargetY = boss.y + dirY * hopLength;
        boss.state = 'windup';
        boss.stateTimer = cfg.leapWindup;
        spawnCircleTelegraph(boss.actionTargetX, boss.actionTargetY, cfg.leapRadius, cfg.leapWindup + 0.43);
      } else if (atk === 'sonic_fan') {
        var sSpd = cfg.projectileSpeed || 275;
        if (cfg.staggeredWaves) {
          for (var si1 = 0; si1 < 4; si1++) {
            var sa1 = nightmareFanAngle(aimAngle, si1, 4, 0.72);
            var sp1 = spawnEnemyProjectile(boss.x, boss.y, Math.cos(sa1) * sSpd, Math.sin(sa1) * sSpd, boss.damage * 0.80, 7.5, '#FB7185', false);
            if (sp1) { sp1.isNightmarePurple = true; tagHazardSource(sp1, boss, '羽刃双连波'); }
          }
          scheduleBossEvent(cfg.secondWaveDelay || 0.32, function () {
            if (boss.dead || !player || player.dead) return;
            var aim2 = Math.atan2(player.y - boss.y, player.x - boss.x);
            for (var si2 = 0; si2 < 5; si2++) {
              var sa2 = nightmareFanAngle(aim2, si2, 5, 0.88) + 0.10;
              var sp2 = spawnEnemyProjectile(boss.x, boss.y, Math.cos(sa2) * (sSpd * 1.04), Math.sin(sa2) * (sSpd * 1.04), boss.damage * 0.80, 7.5, '#C084FC', false);
              if (sp2) { sp2.isNightmarePurple = true; tagHazardSource(sp2, boss, '羽刃二段波'); }
            }
          });
        } else {
          var sc = capNonFinalProjectiles(cfg.projectileCount || 4, 'zodiac');
          for (var si = 0; si < sc; si++) {
            var sa = nightmareFanAngle(aimAngle, si, sc, ((cfg.projectileCount || 4) - 1) * 0.22);
            tagHazardSource(spawnEnemyProjectile(boss.x, boss.y, Math.cos(sa) * sSpd, Math.sin(sa) * sSpd, boss.damage * 0.85, 7.5, '#FB7185', false), boss, '羽刃齐射');
          }
        }
        boss.attackTimer = cfg.attackCooldown || 3.1;
      } else if (atk === 'shock_ring') {
        var sheepWaveSpeed = 230;
        var sheepWaveRawMaxR = (cfg.ringRadius || 155) * 1.45;
        var sheepWaveActualMaxR = nightmareRange(sheepWaveRawMaxR);
        spawnSonicWave(boss.x, boss.y, sheepWaveSpeed, sheepWaveRawMaxR, boss.damage * 0.9, false, 8, false, { owner: boss, ownerName: getEnemyKillerName(boss) || '奶羊', skillName: '绵羊震波' });
        var sheepWaveBaseCd = cfg.postSkillCooldown != null ? cfg.postSkillCooldown : (cfg.attackCooldown != null ? cfg.attackCooldown : 2.0);
        var sheepMinCd = Math.max(1.0, cfg.minSkillCooldown != null ? cfg.minSkillCooldown : 1.0);
        if (boss.typeId === 'sheep') {
          boss._sheepSkillActiveTimer = Math.max(0.25, (sheepWaveActualMaxR - 26) / sheepWaveSpeed);
          boss._sheepMinCdFloor = sheepMinCd;
        }
        var sheepWaveNextCd = sheepWaveBaseCd / frenzyFreq;
        boss.attackTimer = Math.max(sheepMinCd, sheepWaveNextCd);
      } else if (atk === 'summon_dash') {
        // 奶鼠极速侧冲并从两翼钳形召唤紫化小奶鼠群
        var waveCfg = getCurrentWave(elapsedSec);
        var maxRatAlive = cfg.summonMaxAlive || 16;
        if (countAliveByProp('isRatSummon') < maxRatAlive) {
          var sumN = Math.min(maxRatAlive - countAliveByProp('isRatSummon'), cfg.summonCount);
          for (var sui = 0; sui < sumN; sui++) {
            var sang = aimAngle + (sui % 2 === 0 ? 1.45 : -1.45) + (Math.random() - 0.5) * 0.45;
            var rSpawn = spawnMinion('milk_rat', waveCfg, player, null, {
              x: clamp(player.x + Math.cos(sang) * 230, 70, 5930),
              y: clamp(player.y + Math.sin(sang) * 230, 70, 5930)
            });
            if (rSpawn) {
              rSpawn.isRatSummon = true;
              rSpawn.isNightmarePurple = true;
            }
          }
        }
        boss.actionDirX = dirX;
        boss.actionDirY = dirY;
        boss.state = 'action';
        boss.stateTimer = 0.48;
        boss.attackTimer = getNaishuNextCooldown(boss, player, cfg.attackCooldown);
      } else if (atk === 'dragon_breath') {
        // 奶龙：4 向龙息弹 + 扇形预警扫射龙息弧线
        var dc = capNonFinalProjectiles(cfg.projectileCount || 4, 'zodiac');
        var dSpd = cfg.projectileSpeed || 290;
        for (var di = 0; di < dc; di++) {
          var da = aimAngle + (TWO_PI / dc) * di;
          tagHazardSource(spawnEnemyProjectile(boss.x, boss.y, Math.cos(da) * dSpd, Math.sin(da) * dSpd, boss.damage * 0.9, 9.5, '#F97316', false), boss, '龙炎火球');
        }
        boss.breathBeam = spawnDragonBeam(boss, aimAngle, cfg.breath, boss.damage * cfg.breath.damageMult);
        boss.attackTimer = cfg.attackCooldown || 3.4;
      } else {
        boss.attackTimer = getNaishuNextCooldown(boss, player, 3.5);
      }
    }
  }

  /* ========================================================================
     6. 5 位中立彩蛋 Boss AI（固定驻守各自小据点，平时几乎不动/慢悠悠转悠；
        一旦受击 aggroOnHit 或提前踢馆才暴怒反击，且反击弹幕严格 <= 4 颗！）
     ======================================================================== */
  function updateEasterBoss(boss, dt, player, elapsedSec) {
    if (boss.isAllyDounai) {
      updateAllyDounai(boss, dt, player, elapsedSec);
      return;
    }
    var cfg = boss.cfg || {};
    var W = global.NaiwaWorld;
    var naichaSpd = (boss.naichaBuffTimer || 0) > 0 ? 1.25 : 1.0;
    var naichaDmg = (boss.naichaBuffTimer || 0) > 0 ? 1.22 : 1.0;
    var slowMult = enemySlowFactor(boss, 1) * naichaSpd;

    // 奶屎紫化觉醒后每 30s 无上限扩臭，并实时同步 boss.stinkRadius 供判定与渲染统一读取
    if (boss.typeId === 'naishi') {
      var baseStinkRadius = (cfg.stinkRadius != null && Number.isFinite(cfg.stinkRadius)) ? cfg.stinkRadius : 135;
      if (boss.naishiPurpleAwakened) {
        var growInterval = (cfg.purpleStinkGrowInterval != null && cfg.purpleStinkGrowInterval > 0) ? cfg.purpleStinkGrowInterval : 30.0;
        var growStepPx = (cfg.purpleStinkGrowStep != null && cfg.purpleStinkGrowStep > 0) ? cfg.purpleStinkGrowStep : 32;
        boss.purpleStinkGrowTimer = (boss.purpleStinkGrowTimer || 0) + dt;
        while (boss.purpleStinkGrowTimer >= growInterval) {
          boss.purpleStinkGrowTimer -= growInterval;
          boss.purpleStinkBonusRadius = (boss.purpleStinkBonusRadius || 0) + growStepPx;
          if (W) {
            W.spawnRing(boss.x, boss.y, baseStinkRadius + boss.purpleStinkBonusRadius, '#A855F7', 5, 0.55);
            W.spawnFloatingText(boss.x, boss.y - (boss.radius || 40) - 18, '🟣 毒臭扩散 +' + growStepPx + 'px！', '#D8B4FE', true);
          }
          // 紫化扩臭脉冲同步向外抛 3 颗慢速红圈毒滩
          var pOwnerN = getEnemyKillerName(boss) || '奶屎';
          for (var npi = 0; npi < 3; npi++) {
            var npAng = Math.random() * TWO_PI;
            var npDist = randRange(130, 250);
            var npx = clamp(player.x + Math.cos(npAng) * npDist, 120, 5880);
            var npy = clamp(player.y + Math.sin(npAng) * npDist, 120, 5880);
            (function (tx, ty) {
              spawnCircleTelegraph(tx, ty, 64, 0.72, function () {
                spawnAcidPool(tx, ty, 64, 5.0, 28, true, pOwnerN, '恶臭抛团');
              });
            })(npx, npy);
          }
        }
      }
      boss.stinkRadius = baseStinkRadius + (boss.purpleStinkBonusRadius || 0);
    }

    // A) 未激怒：固定驻守自己据点极小区域（leashRadius ≈ 95px），停顿为主、偶尔慢步转悠
    if (boss.peaceful && !boss.forcedGlobalChase) {
      boss.fleePhase += dt * 1.8;
      boss.jumpHeight = 0;
      boss.naidanRolling = false;

      var homeX = boss.homeX != null ? boss.homeX : boss.x;
      var homeY = boss.homeY != null ? boss.homeY : boss.y;
      var leashR = boss.leashRadius || 95;
      var hdx = homeX - boss.x;
      var hdy = homeY - boss.y;
      var distFromHome = Math.hypot(hdx, hdy);

      if (boss.state === 'idle') {
        boss.vx = 0;
        boss.vy = 0;
        boss.idleTimer = (boss.idleTimer != null ? boss.idleTimer : 2.0) - dt;
        if (boss.idleTimer <= 0) {
          boss.state = 'stroll';
          boss.wanderTimer = randRange(1.0, 2.0);
          if (distFromHome > leashR * 0.65) {
            boss.wanderAngle = Math.atan2(hdy, hdx) + randRange(-0.5, 0.5);
          } else {
            boss.wanderAngle = Math.random() * TWO_PI;
          }
        }
      } else {
        boss.wanderTimer -= dt;
        if (boss.wanderTimer <= 0) {
          boss.state = 'idle';
          boss.idleTimer = randRange(1.8, 3.6);
          boss.vx = 0;
          boss.vy = 0;
        } else {
          var moveAngle = boss.wanderAngle;
          if (distFromHome > leashR) {
            moveAngle = Math.atan2(hdy, hdx);
            boss.wanderAngle = moveAngle;
          }
          var strollSpd = Math.min(28, (cfg.wanderSpeed || 72) * 0.34) * slowMult * enemySpeedBuff(boss);
          boss.vx = Math.cos(moveAngle) * strollSpd;
          boss.vy = Math.sin(moveAngle) * strollSpd;
          if (Math.abs(boss.vx) > 1.5) boss.facing = boss.vx < 0 ? -1 : 1;
          boss.x += boss.vx * dt;
          boss.y += boss.vy * dt;
          if (W) W.resolveObstacleCollision(boss, boss.radius * 0.9);
        }
      }
      return;
    }

    // B) 已激怒（aggroOnHit / 禁地暴走）：强力追击 + 专属高杀伤反击技能！
    // 奶蛋觉醒按激活后的总时间计时：20s 进二阶段，55s 进三阶段。
    if (boss.typeId === 'naidan') {
      var awCfg = cfg.awakening || {};
      var p2Sec = awCfg.phase2Time != null ? awCfg.phase2Time : 20;
      var p3Sec = awCfg.phase3Time != null ? awCfg.phase3Time : p2Sec + 35;
      boss.naidanAwakenTimer = (boss.naidanAwakenTimer || 0) + dt;
      if ((boss.naidanPhase || 1) < 2 && boss.naidanAwakenTimer >= p2Sec) {
        applyNaidanPhaseStats(boss, 2, true);
      }
      if ((boss.naidanPhase || 1) < 3 && boss.naidanAwakenTimer >= p3Sec) {
        applyNaidanPhaseStats(boss, 3, true);
      }
      if ((boss.naidanRollHitCooldown || 0) > 0) {
        boss.naidanRollHitCooldown = Math.max(0, boss.naidanRollHitCooldown - dt);
      }
    }

    var dx = player.x - boss.x;
    var dy = player.y - boss.y;
    var dist = Math.hypot(dx, dy) || 1;
    var dirX = dx / dist;
    var dirY = dy / dist;
    var aimAngle = Math.atan2(dy, dx);
    var phaseDmgMult = boss.typeId === 'naidan' ? (boss.naidanDmgMult || 1.0) : 1.0;
    var naishiPurpDmgMult = (boss.typeId === 'naishi' && boss.naishiPurpleAwakened) ? (boss.naishiPurpleDmgMult || 1.20) : 1.0;
    var counterDmg = ((cfg.counterDamage || cfg.damage || 60) * phaseDmgMult + (boss.naishiGrowth || 0)) * naishiPurpDmgMult * naichaDmg;
    boss.facing = dx < 0 ? -1 : 1;

    // 西格玛奶二阶段觉醒 + 主动反伤技能：0.6s 预警 (reflectTelegraphTimer) -> 3.0s 反伤 (reflectTimer)
    if (boss.typeId === 'sigmanai' || boss.typeId === 'sigma_nai') {
      var sigmaP2 = cfg.phase2 || {};
      if (boss.aggro === true && !boss.peaceful) {
        boss.aggroElapsed = (boss.aggroElapsed || 0) + dt;
        var p2HpThresh = sigmaP2.hpThreshold != null ? sigmaP2.hpThreshold : 0.50;
        var p2TimeThresh = sigmaP2.aggroTimeThreshold != null ? sigmaP2.aggroTimeThreshold : 30.0;
        if ((boss.sigmaPhase || 1) === 1 && (boss.hp <= boss.maxHp * p2HpThresh || boss.aggroElapsed >= p2TimeThresh)) {
          boss.sigmaPhase = 2;
          var healPct = sigmaP2.healMaxHpPct != null ? sigmaP2.healMaxHpPct : 0.25;
          var heal = Math.round(boss.maxHp * healPct);
          boss.hp = Math.min(boss.maxHp, boss.hp + heal);
          var p2CdCap = sigmaP2.reflectCooldown != null ? sigmaP2.reflectCooldown : 5.2;
          if ((boss.reflectCooldown || 0) > p2CdCap) {
            boss.reflectCooldown = p2CdCap;
          }
          if (W) {
            W.spawnRing(boss.x, boss.y, sigmaP2.reflectAuraRadius != null ? sigmaP2.reflectAuraRadius : 280, '#E879F9', 8, 0.65);
            W.spawnBurst(boss.x, boss.y, 22, '#C084FC', 210, 'dot');
            W.spawnFloatingText(boss.x, boss.y - (boss.radius || 57) - 36, '+' + heal + ' HP', '#4ADE80', true);
            W.spawnFloatingText(boss.x, boss.y - (boss.radius || 57) - 14, '⚡ 二阶段！反伤光环觉醒！', '#E879F9', true);
          }
          if (global.NaiwaAudio && global.NaiwaAudio.playBossAlert) {
            global.NaiwaAudio.playBossAlert('rage');
          }
          if (callbacks.onScreenShake) callbacks.onScreenShake(10);
          if (callbacks.onAlert) {
            callbacks.onAlert(
              '⚡ 西格玛奶二阶段',
              '⚡ 西格玛奶进入二阶段！反伤光环觉醒！',
              '立即回复 25% 生命，反伤冷却缩短至 5.2s，开启反伤时展开 280px 群体反伤光环！',
              'rage'
            );
          }
        }
      }
      var sigmaReflectCd = (boss.sigmaPhase || 1) >= 2
        ? (sigmaP2.reflectCooldown != null ? sigmaP2.reflectCooldown : 5.2)
        : (cfg.reflectCooldown != null ? cfg.reflectCooldown : 8.5);
      if ((boss.reflectHitCooldown || 0) > 0) {
        boss.reflectHitCooldown = Math.max(0, boss.reflectHitCooldown - dt);
      }
      if ((boss.reflectTelegraphTimer || 0) > 0) {
        boss.reflectTelegraphTimer = Math.max(0, boss.reflectTelegraphTimer - dt);
        if (boss.reflectTelegraphTimer <= 0) {
          boss.reflectTimer = cfg.reflectDuration != null ? cfg.reflectDuration : 3.0;
          var isSigmaP2 = (boss.sigmaPhase || 1) >= 2;
          boss.sigmaReflectAuraRadius = isSigmaP2
            ? (sigmaP2.reflectAuraRadius != null ? sigmaP2.reflectAuraRadius : 280)
            : 0;
          if (W) {
            W.spawnRing(boss.x, boss.y, isSigmaP2 ? boss.sigmaReflectAuraRadius : (boss.radius || 57) * 2.2, '#C084FC', 6, 0.45);
            W.spawnFloatingText(
              boss.x,
              boss.y - (boss.radius || 57) - 16,
              isSigmaP2 ? '🪞 群体反伤光环！' : '🪞 反伤护体！',
              '#E879F9',
              true
            );
          }
        }
      } else if ((boss.reflectTimer || 0) > 0) {
        boss.reflectTimer = Math.max(0, boss.reflectTimer - dt);
        boss.sigmaReflectAuraRadius = (boss.sigmaPhase || 1) >= 2
          ? (sigmaP2.reflectAuraRadius != null ? sigmaP2.reflectAuraRadius : 280)
          : 0;
        if (boss.reflectTimer <= 0) {
          boss.sigmaReflectAuraRadius = 0;
          boss.reflectCooldown = sigmaReflectCd;
          if (boss.state === 'chase' && dist < 760) {
            boss.actionDirX = dirX;
            boss.actionDirY = dirY;
            boss.comboLeft = 0;
            boss.state = 'windup';
            boss.stateTimer = 0.60;
            spawnLineTelegraph(boss.x, boss.y, Math.atan2(dy, dx), 360, (boss.radius || 57) * 1.6, 0.60);
            if (W) W.spawnFloatingText(boss.x, boss.y - (boss.radius || 57) - 16, '💢 破甲反扑！', '#F472B6', true);
          }
        }
      } else {
        boss.sigmaReflectAuraRadius = 0;
        boss.reflectCooldown = Math.max(0, (boss.reflectCooldown != null ? boss.reflectCooldown : sigmaReflectCd) - dt);
        if (boss.reflectCooldown <= 0 && dist < 820 && boss.state === 'chase') {
          boss.reflectTelegraphTimer = cfg.reflectTelegraph != null ? cfg.reflectTelegraph : 0.6;
          if (W) {
            W.spawnRing(boss.x, boss.y, (boss.radius || 57) * 2.1, '#F0ABFC', 5, boss.reflectTelegraphTimer);
            W.spawnFloatingText(boss.x, boss.y - (boss.radius || 57) - 16, '⚠️ 反伤蓄力!', '#F0ABFC', true);
          }
        }
      }
    }

    // 冲锋与奶蛋冲击的蓄力
    if (boss.state === 'windup') {
      boss.stateTimer -= dt;
      boss.vx = 0;
      boss.vy = 0;
      if (boss.stateTimer <= 0) {
        if (boss.typeId === 'naidan' && (boss.naidanPhase || 1) >= 3) {
          var awRoll = cfg.awakening || {};
          boss.state = 'bull_roll';
          boss.naidanRolling = true;
          boss.stateTimer = awRoll.bullRollDuration || 1.15;
          boss.naidanRollHitCooldown = 0;
          if (W) {
            W.spawnRing(boss.x, boss.y, (boss.radius || 50) * 2.2, '#F97316', 6, 0.35);
            W.spawnFloatingText(boss.x, boss.y - (boss.radius || 50) - 14, '🥚 奶蛋冲击！', '#FB923C', true);
          }
        } else {
          boss.state = 'action';
          boss.stateTimer = cfg.chargeDuration || 0.72;
        }
      }
      return;
    }

    // 三阶段奶蛋冲击：高速滚动并强力击退主角
    if (boss.state === 'bull_roll') {
      var awB = cfg.awakening || {};
      boss.stateTimer -= dt;
      boss.naidanRolling = true;
      var rollSpd = (awB.bullRollSpeed || 560) * slowMult * enemySpeedBuff(boss);
      boss.vx = boss.actionDirX * rollSpd;
      boss.vy = boss.actionDirY * rollSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      var rollSign = boss.actionDirX >= 0 ? 1 : -1;
      boss.naidanRollAngle = (boss.naidanRollAngle || 0) + dt * 14.5 * rollSign;
      if (W) {
        W.resolveObstacleCollision(boss, boss.radius * 0.85);
        W.cutGrassInCircle(boss.x, boss.y, boss.radius * 1.25, elapsedSec || 0);
        if (Math.random() < 0.45) {
          W.spawnBurst(boss.x, boss.y + boss.radius * 0.55, 1, '#FDE68A', 95, 'dot');
        }
      }
      if ((boss.naidanPhase || 1) >= 3) {
        boss._eggTrailTimer = (boss._eggTrailTimer || 0) - dt;
        if (boss._eggTrailTimer <= 0) {
          boss._eggTrailTimer = 0.16;
          var ePool = spawnAcidPool(boss.x, boss.y, Math.max(32, Math.round((boss.radius || 45) * 0.72)), 1.8, 22, false, getEnemyKillerName(boss) || '奶蛋', '裂壳碎蛋迹');
          if (ePool) ePool.isNightmarePurple = true;
        }
      }
      // 撞击主角不减速且强力击退
      var hitDist = Math.hypot(player.x - boss.x, player.y - boss.y);
      if (hitDist <= (boss.radius || 45) * 0.92 + (player.radius || 15) && (boss.naidanRollHitCooldown || 0) <= 0) {
        boss.naidanRollHitCooldown = 0.45;
        var rollDmg = Math.round(counterDmg * (awB.bullRollDamageMult || 1.20));
        if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer) {
          global.NaiwaSkills.damagePlayer(rollDmg, boss.x, boss.y, enemies, makeDamageOpts(getEnemyKillerName(boss) || '奶蛋', '狂暴冲撞'));
        }
        var kbForce = awB.bullRollKnockback || 420;
        var kbPush = Math.min(180, kbForce * 0.34);
        var pnx = hitDist > 0.01 ? (player.x - boss.x) / hitDist : boss.actionDirX;
        var pny = hitDist > 0.01 ? (player.y - boss.y) / hitDist : boss.actionDirY;
        var pushX = boss.actionDirX * 0.65 + pnx * 0.35;
        var pushY = boss.actionDirY * 0.65 + pny * 0.35;
        var pushLen = Math.hypot(pushX, pushY) || 1;
        if (!(player.rootTimer > 0)) {
          player.x += (pushX / pushLen) * kbPush;
          player.y += (pushY / pushLen) * kbPush;
          if (W) W.resolveObstacleCollision(player, player.radius || 15);
        }
        if (W) {
          W.spawnRing(player.x, player.y, 75, '#FB923C', 5, 0.30);
          W.spawnFloatingText(player.x, player.y - 32, '💥 猛撞击飞！', '#FB923C', true);
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(8);
      }
      if (boss.stateTimer <= 0) {
        boss.naidanRolling = false;
        boss.state = 'chase';
        var isTier4P3 = (boss.naidanFusionTier || 1) >= 4 && (boss.naidanPhase || 1) >= 3;
        var fCfgRoll = cfg.fusion || {};
        // 四蛋融合三阶段：仅 0.28s 极短重新瞄准转身间隔即刻发动下一轮冲撞（严禁 0 冷却死循环）
        boss.attackTimer = isTier4P3
          ? Math.max(0.28, fCfgRoll.tier4BullRollCooldown != null ? fCfgRoll.tier4BullRollCooldown : 0.28)
          : (awB.bullRollCooldown || 4.2);
        var rRad3 = (cfg.ringRadius || 180) * (isTier4P3 ? 1.8 : (boss.isFusedNaidan ? 1.5 : 1.2));
        spawnSonicWave(boss.x, boss.y, 310, rRad3 * 1.4, counterDmg * 1.0, true, 12, false, { owner: boss, ownerName: getEnemyKillerName(boss), skillName: '震荡冲击' });
        if (W) W.spawnRing(boss.x, boss.y, rRad3, isTier4P3 ? '#A855F7' : '#EF4444', 7, 0.42);
        if (callbacks.onScreenShake) callbacks.onScreenShake(isTier4P3 ? 10 : 7);
      }
      return;
    }

    // 高速冲锋阶段（奶蛋 1~2 阶段 / 西格玛奶）
    if (boss.state === 'action') {
      boss.stateTimer -= dt;
      boss.naidanRolling = false;
      var cSpd = (cfg.chargeSpeed || 480) * slowMult * enemySpeedBuff(boss);
      boss.vx = boss.actionDirX * cSpd;
      boss.vy = boss.actionDirY * cSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      if (W) {
        W.resolveObstacleCollision(boss, boss.radius * 0.85);
        W.cutGrassInCircle(boss.x, boss.y, boss.radius * 1.15, elapsedSec || 0);
      }
      if (boss.stateTimer <= 0) {
        var rRad = cfg.ringRadius || 200;
        spawnSonicWave(boss.x, boss.y, 280, rRad * 1.35, counterDmg * 0.95, true, 10, false, { owner: boss, ownerName: getEnemyKillerName(boss), skillName: '震荡冲击' });
        if (W) W.spawnRing(boss.x, boss.y, rRad, '#FF2A5F', 6, 0.38);
        if (callbacks.onScreenShake) callbacks.onScreenShake(6);

        if (boss.comboLeft > 0) {
          boss.comboLeft--;
          var ndx = player.x - boss.x;
          var ndy = player.y - boss.y;
          var nd = Math.hypot(ndx, ndy) || 1;
          boss.actionDirX = ndx / nd;
          boss.actionDirY = ndy / nd;
          boss.state = 'windup';
          boss.stateTimer = (cfg.chargeWindup || 0.58) * 0.82;
          spawnLineTelegraph(boss.x, boss.y, Math.atan2(ndy, ndx), 420, boss.radius * 1.75, boss.stateTimer);
        } else {
          boss.state = 'chase';
          boss.attackTimer = cfg.attackCooldown || 2.8;
        }
      }
      return;
    }

    // 常规高速追击
    boss.naidanRolling = false;
    var baseChaseSpd = boss.speed > 40 ? boss.speed : (cfg.aggroSpeed || 180);
    var aggroSpd = baseChaseSpd * slowMult * enemySpeedBuff(boss);
    boss.vx = dirX * aggroSpd;
    boss.vy = dirY * aggroSpd;
    boss.x += (boss.vx + boss.kbVx) * dt;
    boss.y += (boss.vy + boss.kbVy) * dt;
    if (W) W.resolveObstacleCollision(boss, boss.radius * 0.88);

    boss.attackTimer -= dt;
    if (boss.typeId === 'dounai') {
      boss._soyPoolTimer = (boss._soyPoolTimer != null ? boss._soyPoolTimer : 6.5) - dt;
    } else if (boss.typeId === 'naicha' && boss.hp <= boss.maxHp * 0.5 && cfg.aromaAura) {
      boss._naichaWaveTimer = (boss._naichaWaveTimer != null ? boss._naichaWaveTimer : 7.0) - dt;
    }
    var triggerDist = (boss.typeId === 'naidan' && (boss.naidanFusionTier || 1) >= 4 && (boss.naidanPhase || 1) >= 3) ? 1200 : 760;
    if (boss.attackTimer <= 0 && dist < triggerDist) {
      var cType = cfg.counterType || 'soy_burst';
      if (cType === 'soy_burst') {
        // 豆奶：错位双发豆乳弹 + 每 6.5s 沸腾奶沫减速圈
        var sc = capNonFinalProjectiles(cfg.projectileCount || 3, 'easter');
        var sSpd = cfg.projectileSpeed || 305;
        for (var si = 0; si < sc; si++) {
          var sa = nightmareFanAngle(aimAngle, si, sc, ((cfg.projectileCount || 3) - 1) * 0.24);
          tagHazardSource(spawnEnemyProjectile(boss.x, boss.y, Math.cos(sa) * sSpd, Math.sin(sa) * sSpd, counterDmg * 0.88, 9, '#FEF9C3', false), boss, '反击弹幕');
        }
        scheduleBossEvent(0.25, function () {
          if (boss.dead || !player || player.dead) return;
          var aim2 = Math.atan2(player.y - boss.y, player.x - boss.x);
          for (var si2 = 0; si2 < 3; si2++) {
            var sa2 = nightmareFanAngle(aim2, si2, 3, 0.48);
            var dp2 = spawnEnemyProjectile(boss.x, boss.y, Math.cos(sa2) * (sSpd * 0.96), Math.sin(sa2) * (sSpd * 0.96), counterDmg * 0.72, 8.5, '#FDE047', false);
            if (dp2) { dp2.isNightmarePurple = true; tagHazardSource(dp2, boss, '豆乳二连波'); }
          }
        });
        if ((boss._soyPoolTimer != null ? boss._soyPoolTimer : 6.5) <= 0) {
          boss._soyPoolTimer = 6.5;
          var fx = player.x + (player.vx || 0) * 0.25;
          var fy = player.y + (player.vy || 0) * 0.25;
          (function (tx, ty) {
            spawnCircleTelegraph(tx, ty, 68, 0.75, function () {
              spawnSlowPit(tx, ty, 68, 3.2);
              if (slowPits.length > 0) slowPits[slowPits.length - 1].isNightmarePurple = true;
              if (Math.hypot(player.x - tx, player.y - ty) <= 68 + player.radius && global.NaiwaSkills) {
                global.NaiwaSkills.damagePlayer(Math.round(counterDmg * 0.65), tx, ty, enemies, makeDamageOpts('豆奶', '沸腾奶沫'));
              }
            });
          })(fx, fy);
        }
        if (W) W.spawnRing(boss.x, boss.y, 130, '#FEF08A', 5, 0.32);
        boss.attackTimer = cfg.attackCooldown || 3.1;
      } else if (cType === 'shell_slam') {
        // 奶蛋：1~2 阶段铁壳冲撞，3 阶段奶蛋冲击（四蛋三阶段短锁角立刻连撞）
        boss.actionDirX = dirX;
        boss.actionDirY = dirY;
        boss.comboLeft = 0;
        boss.state = 'windup';
        var isP3 = (boss.naidanPhase || 1) >= 3;
        var isT4P3 = isP3 && (boss.naidanFusionTier || 1) >= 4;
        var awWind = cfg.awakening || {};
        boss.stateTimer = isT4P3
          ? Math.min(0.32, awWind.bullRollWindup || 0.55)
          : (isP3 ? (awWind.bullRollWindup || 0.55) : (cfg.chargeWindup || 0.74));
        var lineL = isT4P3 ? 640 : (isP3 ? 560 : 390);
        spawnLineTelegraph(boss.x, boss.y, aimAngle, lineL, boss.radius * 1.85, boss.stateTimer);
      } else if (cType === 'boba_barrage') {
        // 奶茶：严格限弹 <= 4 的高伤珍珠弹 + 1 处沸腾奶茶池
        var bc = capNonFinalProjectiles(cfg.projectileCount || 4, 'easter');
        var bSpd = cfg.projectileSpeed || 335;
        for (var bi = 0; bi < bc; bi++) {
          var ba = nightmareFanAngle(aimAngle, bi, bc, ((cfg.projectileCount || 4) - 1) * 0.26);
          tagHazardSource(spawnEnemyProjectile(boss.x, boss.y, Math.cos(ba) * bSpd, Math.sin(ba) * bSpd, counterDmg * 0.92, 9, '#92400E', false), boss, '毒泥弹');
        }
        var poolDur = cfg.acidPoolDuration || 4.8;
        var px = player.x + randRange(-55, 55);
        var py = player.y + randRange(-55, 55);
        (function (tx, ty, dur, dmg, ownerName) {
          var poolRadius = nightmareRange(64);
          spawnCircleTelegraph(tx, ty, poolRadius, 0.78, function () {
            spawnAcidPool(tx, ty, poolRadius, dur, dmg * 0.72, false, ownerName, '臭酸毒池');
            if (Math.hypot(player.x - tx, player.y - ty) <= poolRadius + player.radius * 0.7) {
              if (global.NaiwaSkills) global.NaiwaSkills.damagePlayer(dmg, tx, ty, enemies, makeDamageOpts(ownerName, '天降毒泥'));
            }
          });
        })(px, py, poolDur, counterDmg, getEnemyKillerName(boss) || '奶茶');
        if (boss.hp <= boss.maxHp * 0.5 && cfg.aromaAura) {
          if ((boss._naichaWaveTimer != null ? boss._naichaWaveTimer : 7.0) <= 0) {
            boss._naichaWaveTimer = 7.0;
            spawnSonicWave(boss.x, boss.y, 250, Math.round((cfg.aromaAura.radius || 250) * 1.18), Math.round(counterDmg * 0.7), false, 9, false, { owner: boss, ownerName: '奶茶', skillName: '黑糖粘液波' });
          }
        }
        boss.attackTimer = cfg.attackCooldown || 2.9;
      } else if (cType === 'sigma_dash') {
        // 西格玛奶：极速二连突袭 + 双重震荡波
        boss.actionDirX = dirX;
        boss.actionDirY = dirY;
        boss.comboLeft = 1;
        boss.state = 'windup';
        boss.stateTimer = cfg.chargeWindup || 0.65;
        spawnLineTelegraph(boss.x, boss.y, aimAngle, 430, boss.radius * 1.75, boss.stateTimer);
      } else if (cType === 'toxic_nova') {
        // 奶屎：4 向剧毒反击弹（严格限弹 <= 4，落地残留毒池）+ 震荡环
        var tc = capNonFinalProjectiles(cfg.projectileCount || 4, 'easter');
        var tSpd = cfg.projectileSpeed || 325;
        var tDur = cfg.acidPoolDuration || 5.5;
        for (var ti = 0; ti < tc; ti++) {
          var ta = aimAngle + (TWO_PI / tc) * ti;
          tagHazardSource(spawnEnemyProjectile(boss.x, boss.y, Math.cos(ta) * tSpd, Math.sin(ta) * tSpd, counterDmg * 0.95, 9.5, '#84CC16', true, tDur), boss, '腐蚀弹幕');
        }
        spawnSonicWave(boss.x, boss.y, 280, (cfg.ringRadius || 225) * 1.45, counterDmg, true, 10, false, { owner: boss, ownerName: getEnemyKillerName(boss), skillName: '震荡冲击' });
        if (callbacks.onScreenShake) callbacks.onScreenShake(6);
        boss.attackTimer = cfg.attackCooldown || 2.9;
      } else {
        boss.attackTimer = 2.9;
      }
    }
  }

  /* ========================================================================
     7. 终极 Boss「大笑奶蛙」并发全 12 生肖技能 + 0.6s 二阶段转场 AI
     - 精通全部 12 生肖绝技 + 专属声波/肚皮弹射/酸雨/漩涡/蛙潮
     - 并发调度器：一阶段同时组合释放 2 个不同技能；二阶段同时并发 2~3 个技能
     ======================================================================== */
  function executeFinalBossSkill(boss, skillId, player, elapsedSec) {
    var cfg = boss.cfg || {};
    var pCfg = boss.phase === 2 ? cfg.phase2 : cfg.phase1;
    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;
    var ownerName = getEnemyKillerName(boss) || '大笑奶蛙';

    var dx = player.x - boss.x;
    var dy = player.y - boss.y;
    var dist = Math.hypot(dx, dy) || 1;
    var dirX = dx / dist;
    var dirY = dy / dist;
    var aimAngle = Math.atan2(dy, dx);
    var isEmpowered = !!(boss.zodiacEmpowered && boss.zodiacEmpowered[skillId] > 0);
    if (isEmpowered) {
      boss.zodiacEmpowered[skillId]--;
      if (W) {
        W.spawnRing(boss.x, boss.y, (boss.radius || 96) * 2.2, '#C084FC', 8, 0.42);
        W.spawnFloatingText(boss.x, boss.y - (boss.radius || 96) - 26, '🟣 生肖残魂质变！', '#E879F9', true);
      }
    }
    var durMult = getFinalBossMountDurMult(boss);
    var baseDmg = Math.round((boss.phase === 2 ? 48 : 38) * (boss.zodiacAbsorbDmgMult || 1) * (isEmpowered ? 1.22 : 1));
    var projSpdMult = boss.zodiacAbsorbSpdMult || 1;

    // --- 移动占用类技能（最多同时执行 1 个） ---
    if (skillId === 'cow_charge' || skillId === 'dog_charge' || skillId === 'pig_roll' || skillId === 'horse_dash' || skillId === 'belly_bounce') {
      if (boss.state !== 'chase') return;
      boss.activeMoveSkill = skillId;
      boss.activeMoveEmpowered = isEmpowered;
      boss.bounceDirX = dirX;
      boss.bounceDirY = dirY;
      boss.bouncesLeft = skillId === 'belly_bounce' ? 1
        : (skillId === 'cow_charge' ? 1 : ((skillId === 'dog_charge' && isEmpowered) ? 1 : 0));
      var windup = skillId === 'horse_dash' ? 0.82 : (skillId === 'dog_charge' ? 0.54 : (skillId === 'cow_charge' ? 0.60 : 0.68));
      boss.state = 'belly_windup';
      boss.stateTimer = windup;
      boss.laughTimer = Math.max(boss.laughTimer, 0.7);
      boss.hoofFireTimer = 0;
      boss.pigTrailTimer = 0;
      var lineLen = skillId === 'cow_charge' ? (isEmpowered ? 610 : 510) : ((skillId === 'pig_roll' ? 420 : 370) * (isEmpowered ? 1.22 : 1));
      if (skillId === 'horse_dash') {
        var rageCap = cfg.horseDashRageCap != null ? cfg.horseDashRageCap : 1.42;
        boss.horseDashRageMult = Math.min(rageCap, 1 + clamp(dist / 650, 0, 1) * (rageCap - 1));
        if (W) {
          W.spawnRing(boss.x, boss.y, (boss.radius || 96) * (isEmpowered ? 2.4 : 1.9), '#C084FC', 7, 0.42);
        }
      } else {
        boss.horseDashRageMult = 1;
      }
      if (skillId === 'cow_charge') {
        spawnSlowPit(boss.x, boss.y, isEmpowered ? 148 : 102, (isEmpowered ? 6.4 : 5.0) * durMult);
        if (slowPits.length > 0) slowPits[slowPits.length - 1].isNightmarePurple = true;
        var rockCount = isEmpowered ? 8 : 3;
        for (var cbi = 0; cbi < rockCount; cbi++) {
          var cba = isEmpowered ? ((TWO_PI / rockCount) * cbi) : (aimAngle + (cbi - 1) * 0.28);
          var cRock = spawnEnemyProjectile(boss.x, boss.y, Math.cos(cba) * 340 * projSpdMult, Math.sin(cba) * 340 * projSpdMult, baseDmg * 0.88, 10.5, '#C084FC', false, 0, 'cow_rock', 560);
          cRock.isNightmarePurple = true;
          tagHazardSource(cRock, boss, isEmpowered ? '强化环形裂石' : '蛮牛裂石');
        }
      }
      if (skillId === 'dog_charge') {
        var dogBombN = isEmpowered ? 4 : (boss.phase >= 2 ? 3 : 2);
        var dogBombDmg = Math.round(baseDmg * 0.65);
        for (var dmi = 0; dmi < dogBombN; dmi++) {
          var dmAng = aimAngle + (dmi - (dogBombN - 1) * 0.5) * 0.32;
          spawnDogPoopBomb(boss, dmAng, dist, dogBombDmg, isEmpowered, {
            isNightmarePurple: true,
            burstDelay: isEmpowered ? (2.4 + dmi * 0.35) : 0,
            burstDamage: Math.round(baseDmg * 0.78)
          });
        }
      }
      if (skillId === 'pig_roll' && isEmpowered) {
        for (var pgi = 0; pgi < 6; pgi++) {
          var pga = (TWO_PI / 6) * pgi;
          spawnFartCloud(boss.x + Math.cos(pga) * 86, boss.y + Math.sin(pga) * 86, baseDmg * 0.55, 72, 4.6 * durMult, ownerName, '强化毒屁翻滚');
        }
      }
      spawnLineTelegraph(boss.x, boss.y, aimAngle, lineLen, boss.radius * (isEmpowered ? 1.9 : 1.65), windup);
      return;
    }

    if (skillId === 'tiger_leap') {
      if (boss.state !== 'chase') return;
      boss.activeMoveSkill = 'tiger_leap';
      boss.activeMoveEmpowered = isEmpowered;
      boss.leapStartX = boss.x;
      boss.leapStartY = boss.y;
      boss.leapTargetX = clamp(player.x + (player.vx || 0) * 0.25, 160, ((W && W.getDimensions) ? W.getDimensions().width : 6000) - 160);
      boss.leapTargetY = clamp(player.y + (player.vy || 0) * 0.25, 160, ((W && W.getDimensions) ? W.getDimensions().height : 6000) - 160);
      boss.leapDuration = isEmpowered ? 0.50 : 0.58;
      boss.state = 'leap_windup';
      boss.stateTimer = pCfg.jumpWindup || 0.80;
      var slamR = Math.round((pCfg.jumpSlamRadius || 175) * (isEmpowered ? 1.28 : 1));
      spawnCircleTelegraph(boss.leapTargetX, boss.leapTargetY, slamR, boss.stateTimer + boss.leapDuration);
      return;
    }

    // --- 独立弹幕 / 范围 / 召唤类技能（噩梦深渊紫化 + 吸魂质变） ---
    if (skillId === 'snake_venom') {
      var baseVenomCount = (boss.phase === 2 ? 7 : 5) + (isEmpowered ? 3 : 0);
      var vc = nightmareVolleyCount(baseVenomCount);
      var spiralDir = (Math.random() < 0.5) ? 1 : -1;
      for (var vi = 0; vi < vc; vi++) {
        var va = aimAngle + (TWO_PI / vc) * vi;
        var vp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(va) * 280 * projSpdMult, Math.sin(va) * 280 * projSpdMult, baseDmg * 0.84, 9.5, '#C084FC', true, 5.0 * durMult, 'spiral_venom', nightmareRange(540));
        vp.isNightmarePurple = true;
        vp.isPoisonProjectile = true;
        vp.spiralAngularVel = (vi % 2 === 0 ? 1 : -1) * 0.92 * spiralDir;
        tagHazardSource(vp, boss, isEmpowered ? '强化紫螺旋毒弹' : '紫螺旋毒弹');
      }
      spawnVenomSwamp(boss.x + dirX * Math.min(dist, 220), boss.y + dirY * Math.min(dist, 220), nightmareRange(78), 5.4, baseDmg * 0.65, ownerName, isEmpowered ? '强化紫毒沼泽' : '毒气沼泽', isEmpowered, boss);
      if (isEmpowered) {
        spawnVenomSwamp(player.x, player.y, nightmareRange(74), 5.4, baseDmg * 0.65, ownerName, '强化紫毒沼泽', true, boss);
      }
    } else if (skillId === 'rabbit_volley') {
      var fireRabbitRing = function (originX, originY, ringN, spd, offsetA, skillLabel) {
        for (var ri = 0; ri < ringN; ri++) {
          if (ri % 5 === 4) continue; // 保留明确走位缝隙
          var ra = offsetA + (TWO_PI / ringN) * ri;
          var rp = spawnEnemyProjectile(originX, originY, Math.cos(ra) * spd * projSpdMult, Math.sin(ra) * spd * projSpdMult, baseDmg * 0.78, 8.5, ri % 2 === 0 ? '#C084FC' : '#FDE047', false, 0, 'rabbit_orb', 640);
          rp.isNightmarePurple = true;
          tagHazardSource(rp, boss, skillLabel);
        }
      };
      var rc = nightmareVolleyCount((boss.phase === 2 ? 9 : 7) + (isEmpowered ? 3 : 0));
      fireRabbitRing(boss.x, boss.y, rc, 305, aimAngle + 0.16, isEmpowered ? '强化紫金环弹' : '兔跃环弹');
      if (isEmpowered) {
        fireRabbitRing(boss.x, boss.y, Math.max(6, rc - 2), 215, aimAngle + 0.48, '强化内环紫金弹');
        var stompX = player.x;
        var stompY = player.y;
        var stompR = nightmareRange(125);
        spawnCircleTelegraph(stompX, stompY, stompR, 0.52, function () {
          if (boss.dead) return;
          if (W) W.spawnRing(stompX, stompY, stompR, '#C084FC', 7, 0.36);
          if (Math.hypot(player.x - stompX, player.y - stompY) <= stompR + player.radius && global.NaiwaSkills) {
            if (global.NaiwaSkills.damagePlayer(Math.round(baseDmg * 0.85), stompX, stompY, enemies, makeDamageOpts(ownerName, '强化兔跃重踏'))) {
              applyPlayerSlow(player, 1.8 * durMult, 0.65);
            }
          }
        });
      } else {
        // 常规连跳第 2 次撒留缝环弹
        var hop2X = boss.x + dirX * Math.min(110, dist * 0.45);
        var hop2Y = boss.y + dirY * Math.min(110, dist * 0.45);
        spawnCircleTelegraph(hop2X, hop2Y, 72, 0.42, function () {
          if (boss.dead) return;
          if (W) W.spawnRing(hop2X, hop2Y, 96, '#C084FC', 5, 0.30);
          fireRabbitRing(boss.x, boss.y, Math.max(6, rc - 1), 280, aimAngle + 0.45, '连跳环弹');
        });
      }
    } else if (skillId === 'monkey_staff') {
      // 彻底移除金箍棒：召唤限时 6.8s 的紫瞳狂笑「小奶娃」合击小队
      spawnLittleNaiwaSquad(boss, player, isEmpowered);
    } else if (skillId === 'rooster_fan') {
      var baseRoosterCount = (boss.phase === 2 ? 7 : 5) + (isEmpowered ? 3 : 0);
      var sc = nightmareVolleyCount(baseRoosterCount);
      var fSpd = (isEmpowered ? 375 : 335) * projSpdMult;
      if (!isEmpowered) {
        for (var si1 = 0; si1 < 4; si1++) {
          var sa1 = nightmareFanAngle(aimAngle, si1, 4, 0.76);
          var fp1 = spawnEnemyProjectile(boss.x, boss.y, Math.cos(sa1) * fSpd, Math.sin(sa1) * fSpd, baseDmg * 0.80, 9.0, '#C084FC', false, 0, 'rooster_feather', 640);
          fp1.isNightmarePurple = true;
          fp1.spinSpeed = 16;
          tagHazardSource(fp1, boss, '紫羽双连波');
        }
        scheduleBossEvent(0.32, function () {
          if (boss.dead || !player || player.dead) return;
          var aim2 = Math.atan2(player.y - boss.y, player.x - boss.x);
          for (var si2 = 0; si2 < 5; si2++) {
            var sa2 = nightmareFanAngle(aim2, si2, 5, 0.94) + 0.11;
            var fp2 = spawnEnemyProjectile(boss.x, boss.y, Math.cos(sa2) * (fSpd * 1.05), Math.sin(sa2) * (fSpd * 1.05), baseDmg * 0.80, 9.0, '#E879F9', false, 0, 'rooster_feather', 660);
            fp2.isNightmarePurple = true;
            fp2.spinSpeed = 18;
            tagHazardSource(fp2, boss, '紫羽二段波');
          }
        });
      } else {
        for (var si = 0; si < sc; si++) {
          var sa = nightmareFanAngle(aimAngle, si, sc, (baseRoosterCount - 1) * 0.20);
          var fp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(sa) * fSpd, Math.sin(sa) * fSpd, baseDmg * 0.82, 9.0, '#C084FC', false, 0, 'rooster_feather', 950);
          fp.isNightmarePurple = true;
          fp.spinSpeed = 16;
          fp.boomerangPhase = 'out';
          fp.boomerangTimer = 0.52;
          fp.boomerangSpeed = fSpd;
          fp.boomerangOwner = boss;
          fp.life = 2.4;
          tagHazardSource(fp, boss, '回旋紫羽风暴');
        }
      }
    } else if (skillId === 'sheep_wave') {
      // 主动奶羊波转为给被动奶羊格挡充能并缩减 4.5s 内置 CD
      var cdReduce = (cfg.sheepWaveCdReduce != null ? cfg.sheepWaveCdReduce : 4.5) + (isEmpowered ? 2.0 : 0);
      boss.passiveSheepCd = Math.max(0, (boss.passiveSheepCd || 0) - cdReduce);
      if (isEmpowered) boss._sheepBlockEmpowered = true;
      var swWave = spawnSonicWave(boss.x, boss.y, 295 * projSpdMult, isEmpowered ? 540 : 440, baseDmg * 0.85, boss.phase === 2, 10, false, { owner: boss, ownerName: ownerName, skillName: isEmpowered ? '强化紫羊充能波' : '紫羊充能波' });
      if (swWave) swWave.isNightmarePurple = true;
      if (W) {
        W.spawnRing(boss.x, boss.y, (boss.radius || 96) * 2.1, '#C084FC', 7, 0.38);
        W.spawnFloatingText(boss.x, boss.y - (boss.radius || 96) - 20, '🐑 格挡充能 CD -' + cdReduce.toFixed(1) + 's', '#E879F9', true);
      }
    } else if (skillId === 'rat_summon') {
      var ratWaveElapsed = Math.max(600, elapsedSec || 600);
      var waveCfg = getCurrentWave(ratWaveElapsed);
      var sumN = (boss.phase === 2 ? 6 : 5) + (isEmpowered ? 2 : 0);
      boss.ratStepTimer = Math.max(boss.ratStepTimer || 0, 2.2 * durMult);
      for (var sui = 0; sui < sumN; sui++) {
        var sang = (TWO_PI / sumN) * sui + Math.random() * 0.35;
        var ratMob = spawnMinion('milk_rat', waveCfg, player, null, {
          x: boss.x + Math.cos(sang) * (boss.radius + 36),
          y: boss.y + Math.sin(sang) * (boss.radius + 36)
        }, null, ratWaveElapsed);
        if (ratMob) {
          ratMob.isNightmarePurple = true;
          if (isEmpowered) {
            ratMob.ratShieldOwner = boss;
            ratMob.ratReturnTimer = 5.0;
          }
        }
      }
      if (W) W.spawnFloatingText(boss.x, boss.y - (boss.radius || 96) - 18, isEmpowered ? '🐭 鼠影疾步 + 5s回冲化盾！' : '🐭 鼠影疾步！', '#C084FC', true);
    } else if (skillId === 'dragon_breath') {
      var baseDragonCount = (boss.phase === 2 ? 7 : 6) + (isEmpowered ? 2 : 0);
      var dc = nightmareVolleyCount(baseDragonCount);
      for (var di = 0; di < dc; di++) {
        var da = nightmareFanAngle(aimAngle, di, dc, (baseDragonCount - 1) * 0.22);
        var dp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(da) * 340 * projSpdMult, Math.sin(da) * 340 * projSpdMult, baseDmg * 0.88, 10.5, '#C084FC', false, 0, 'dragon_fire', 700);
        dp.isNightmarePurple = true;
        tagHazardSource(dp, boss, isEmpowered ? '强化紫炎火球' : '紫炎火球');
      }
      var empLen = (boss.cfg && boss.cfg.zodiacAbsorb && boss.cfg.zodiacAbsorb.empoweredDragonLength) || 1200;
      var beamCfg = isEmpowered
        ? { arc: 1.60, length: empLen, width: 64, duration: 2.1 * durMult, tickInterval: 0.30, slowFactor: 0.28, slowDuration: 1.2 }
        : { arc: 1.28, length: 780, width: 48, duration: 1.55 * durMult, tickInterval: 0.32, slowFactor: 0.28, slowDuration: 1.2 };
      var dBeam = spawnDragonBeam(boss, aimAngle, beamCfg, baseDmg * (isEmpowered ? 0.95 : 0.78));
      if (dBeam) {
        dBeam.isNightmarePurple = true;
        if (isEmpowered) dBeam.endRainCount = 8;
      }
    } else if (skillId === 'laugh_wave') {
      boss.laughTimer = Math.max(boss.laughTimer, boss.phase === 2 ? 1.5 : 1.0);
      if (A && A.playNaiwaLaugh && boss.phase === 1) A.playNaiwaLaugh(1);
      if (callbacks.onScreenShake) callbacks.onScreenShake(boss.phase === 2 ? 8 : 5);
      // 波动技已于 config 削弱 70% (alreadyScaled = true)
      spawnFinalLaughWave(boss, pCfg.laughWaveSpeed, pCfg.laughWaveMaxRadius, pCfg.laughWaveDamage, boss.phase === 2 ? 11 : 9);
    } else if (skillId === 'acid_rain') {
      boss.laughTimer = Math.max(boss.laughTimer, 0.9);
      var rainCount = nightmareVolleyCount((boss.phase === 2 ? (pCfg.acidRainCount || 10) : (pCfg.acidRainCount || 7)) + 2);
      var rainRad = Math.round((pCfg.acidRadius || 82) * 1.18);
      var rainDmg = pCfg.acidDamage || 50;
      var rainDur = pCfg.acidPoolDuration || 5.2;
      var tfAcid = (boss.cfg && boss.cfg.trueForm) || {};
      var starCount = tfAcid.nightmareAcidStarCount > 0 ? tfAcid.nightmareAcidStarCount : 0;
      var starSpd = tfAcid.nightmareAcidStarSpeed || 245;
      var starDmg = tfAcid.nightmareAcidStarDamage || 38;
      var empowerSwampRain = (boss.zodiacAbsorbStacks || 0) >= 6;
      for (var rk = 0; rk < rainCount; rk++) {
        var rAng = (TWO_PI / rainCount) * rk + randRange(-0.22, 0.22);
        var rDist = rk === 0 ? 18 : randRange(80, 275);
        var tx = player.x + Math.cos(rAng) * rDist;
        var ty = player.y + Math.sin(rAng) * rDist;
        (function (px, py, rad, dmg, dur, isCoreDrop, ownerStr) {
          spawnCircleTelegraph(px, py, rad, pCfg.acidWindup || 0.88, function () {
            spawnVenomSwamp(px, py, rad, dur, dmg * 0.52, ownerStr, '腐蚀紫毒沼泽', empowerSwampRain && isCoreDrop, boss);
            if (boss.phase >= 2 && starCount > 0) {
              for (var si = 0; si < starCount; si++) {
                var sAng = (Math.PI * 0.5) * si;
                var starEp = spawnEnemyProjectile(px, py, Math.cos(sAng) * starSpd, Math.sin(sAng) * starSpd, starDmg, 9, '#C084FC', false, 0, 'nightmare_star');
                starEp.isProjectile = true;
                starEp.isNightmarePurple = true;
                tagHazardSource(starEp, ownerStr, '暗紫毒星');
              }
            }
            if (W) {
              W.spawnRing(px, py, rad, '#A855F7', 6, 0.34);
              W.spawnBurst(px, py, 8, '#C084FC', 150, 'dot');
              W.cutGrassInCircle(px, py, rad, elapsedSec);
            }
            if (Math.hypot(player.x - px, player.y - py) <= rad + player.radius * 0.7) {
              if (global.NaiwaSkills) global.NaiwaSkills.damagePlayer(dmg, px, py, enemies, makeDamageOpts(ownerStr, '腐蚀酸雨'));
            }
          });
        })(tx, ty, rainRad, rainDmg, rainDur, rk < 2, ownerName);
      }
    }
  }

  function scheduleFinalBossConcurrentWave(boss) {
    var pCfg = boss.phase === 2 ? boss.cfg.phase2 : boss.cfg.phase1;
    var targetCount = boss.phase === 2
      ? (Math.random() < 0.70 ? (pCfg.concurrentMax || 3) : (pCfg.concurrentMin || 2))
      : (pCfg.concurrentCount || 2);

    // 10 层满魂「深渊百兽共鸣」：每 2 轮技能必带 1 次随机残魂质变
    var zAbs = (boss.cfg && boss.cfg.zodiacAbsorb) || {};
    var t3Stacks = zAbs.tier3Stacks != null ? zAbs.tier3Stacks : 10;
    var resEvery = zAbs.tier3ResonanceEveryRounds || 2;
    if ((boss.zodiacAbsorbStacks || 0) >= t3Stacks) {
      boss.soulResonanceRounds = (boss.soulResonanceRounds || 0) + 1;
      if (boss.soulResonanceRounds % resEvery === 0) {
        grantRandomZodiacEmpower(boss, '🟣 深渊百兽共鸣！');
      }
    }

    var picked = [];
    var recent = boss.lastSkillBatch || [];

    // 0) 优先释放已吸收生肖残魂蓄能的强化技能
    if (boss.zodiacEmpowered) {
      for (var ek in boss.zodiacEmpowered) {
        if (Object.prototype.hasOwnProperty.call(boss.zodiacEmpowered, ek) && boss.zodiacEmpowered[ek] > 0) {
          if (FINAL_MOVE_SKILLS.indexOf(ek) >= 0 && boss.state !== 'chase') continue;
          picked.push(ek);
          break;
        }
      }
    }

    // 1) 若当前处于追击状态且尚未挑选移动技，55% 概率搭配 1 个生肖移动压迫技能
    var hasMovePicked = picked.some(function (s) { return FINAL_MOVE_SKILLS.indexOf(s) >= 0; });
    if (!hasMovePicked && boss.state === 'chase' && Math.random() < 0.58) {
      var moveCand = FINAL_MOVE_SKILLS.filter(function (s) { return recent.indexOf(s) < 0; });
      if (!moveCand.length) moveCand = FINAL_MOVE_SKILLS;
      picked.push(moveCand[Math.floor(Math.random() * moveCand.length)]);
    }

    // 2) 补齐其余 1~2 个独立的弹幕/落雷/酸雨/召唤/低伤波动技能，保证每轮并发 >= 2 个（二阶段可达 3 个）不同技能
    var indPool = FINAL_INDEPENDENT_SKILLS.slice();
    while (picked.length < targetCount && indPool.length > 0) {
      var candidates = indPool.filter(function (s) {
        return picked.indexOf(s) < 0 && recent.indexOf(s) < 0;
      });
      if (!candidates.length) {
        candidates = indPool.filter(function (s) { return picked.indexOf(s) < 0; });
      }
      if (!candidates.length) break;
      var pick = candidates[Math.floor(Math.random() * candidates.length)];
      picked.push(pick);
      var rmIdx = indPool.indexOf(pick);
      if (rmIdx >= 0) indPool.splice(rmIdx, 1);
    }

    boss.lastSkillBatch = picked.slice();
    boss.activeConcurrentNames = picked.slice();

    // 错峰压入待执行队列（0s / 0.28s / 0.56s），确保交错预警且保留可操作缝隙
    for (var i = 0; i < picked.length; i++) {
      boss.pendingSkills.push({
        id: picked[i],
        delay: i * 0.28
      });
    }
  }

  function armSummonedZodiac(guard, tf) {
    guard.blastConfig = tf;
    guard.blastFuse = tf.summonFuse;
    guard.isSelfDestructSummon = true;
  }

  function updateExplosiveZodiac(guard, dt, player) {
    if (guard.rearEntryTimer > 0) return false;
    var tf = guard.blastConfig;
    var W = global.NaiwaWorld;
    guard.blastFuse -= dt;
    if (!guard.blastArmed) {
      if (guard.blastFuse > 0 && Math.hypot(player.x - guard.x, player.y - guard.y) > 85) return false;
      guard.blastArmed = true;
      guard.tigerJumpChainLeft = 0;
      guard.blastFuse = tf.summonWindup;
      guard.vx = guard.vy = 0;
      guard.jumpHeight = 0;
      spawnCircleTelegraph(guard.x, guard.y, tf.summonBlastRadius, tf.summonWindup);
    }
    if (guard.blastFuse > 0) return true;
    guard.dead = true;
    if (guard.monkeyFamily) splitMonkey(guard, player, false);
    if (W) {
      W.spawnRing(guard.x, guard.y, tf.summonBlastRadius, '#FF633E', 8, 0.48);
      W.spawnBurst(guard.x, guard.y, 18, '#FB923C', 205, 'dot');
    }
    if (global.NaiwaSkills && Math.hypot(player.x - guard.x, player.y - guard.y) <= tf.summonBlastRadius + player.radius) {
      global.NaiwaSkills.damagePlayer(tf.summonBlastDamage, guard.x, guard.y, enemies, makeDamageOpts(getEnemyKillerName(guard) || '大笑奶蛙', '自爆护卫'));
    }
    return true;
  }

  var TRUE_FORM_SKILLS = ['snake', 'pig', 'dragon', 'sheep', 'rat', 'dog', 'rooster', 'monkey', 'tiger', 'cow', 'rabbit'];

  function castTrueFormSkill(boss, skill, player, aim) {
    var W = global.NaiwaWorld;
    var configs = getCfg().ZODIAC_BOSSES;
    var cfg = configs.find(function (entry) { return entry.id === skill; }) || {};
    var ownerName = getEnemyKillerName(boss) || '完全体大笑奶蛙';
    var mappedSkill = ZODIAC_TO_SKILL[skill] || skill;
    var isEmpowered = !!(boss.zodiacEmpowered && boss.zodiacEmpowered[mappedSkill] > 0);
    if (isEmpowered) {
      boss.zodiacEmpowered[mappedSkill]--;
      if (W) {
        W.spawnRing(boss.x, boss.y, (boss.radius || 118) * 2.1, '#C084FC', 8, 0.40);
        W.spawnFloatingText(boss.x, boss.y - (boss.radius || 118) - 24, '🟣 真·残魂质变！', '#E879F9', true);
      }
    }
    var durMult = getFinalBossMountDurMult(boss);
    var dmgMult = (boss.zodiacAbsorbDmgMult || 1) * (isEmpowered ? 1.20 : 1.0);
    var spdMult = boss.zodiacAbsorbSpdMult || 1;
    var baseDmg = Math.round(42 * dmgMult);

    if (skill === 'snake') {
      var venomCount = nightmareVolleyCount(5 + (isEmpowered ? 3 : 0));
      var sDir = (Math.random() < 0.5) ? 1 : -1;
      for (var i = 0; i < venomCount; i++) {
        var a = aim + (TWO_PI / venomCount) * i;
        var sp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(a) * 285 * spdMult, Math.sin(a) * 285 * spdMult, Math.round(38 * dmgMult), 9.5, '#C084FC', true,
          (cfg.acidPoolDuration || 5.0) * durMult, 'spiral_venom', cfg.venomRange || 540);
        sp.isNightmarePurple = true;
        sp.isPoisonProjectile = true;
        sp.spiralAngularVel = (i % 2 === 0 ? 1 : -1) * 0.95 * sDir;
        tagHazardSource(sp, boss, isEmpowered ? '真·强化紫螺旋毒弹' : '真·紫螺旋毒弹');
      }
      spawnVenomSwamp(boss.x + Math.cos(aim) * 180, boss.y + Math.sin(aim) * 180, nightmareRange(82), 5.4, Math.round(32 * dmgMult), ownerName, isEmpowered ? '真·强化紫毒沼泽' : '真·紫毒沼泽', isEmpowered, boss);
    } else if (skill === 'pig') {
      boss.trueFartTime = 2.4 * durMult;
      boss.trueFartTick = 0;
      if (isEmpowered) {
        var pigShock = spawnSonicWave(boss.x, boss.y, 310, 480, Math.round(baseDmg * 0.85), true, 11, false, { owner: boss, ownerName: ownerName, skillName: '超级臭屁震爆' });
        if (pigShock) pigShock.isNightmarePurple = true;
        for (var pgi = 0; pgi < 6; pgi++) {
          var pga = (TWO_PI / 6) * pgi;
          spawnFartCloud(boss.x + Math.cos(pga) * 95, boss.y + Math.sin(pga) * 95, Math.round(22 * dmgMult), 84, 5.4 * durMult, ownerName, '强化毒屁震爆');
        }
      }
    } else if (skill === 'dragon') {
      boss.breathBoost = cfg.breathBoostDuration || 1.8;
      var dCnt = nightmareVolleyCount(5 + (isEmpowered ? 2 : 0));
      for (var di = 0; di < dCnt; di++) {
        var da = nightmareFanAngle(aim, di, dCnt, 0.95);
        var dp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(da) * 345 * spdMult, Math.sin(da) * 345 * spdMult, Math.round(38 * dmgMult), 10.5, '#C084FC', false, 0, 'dragon_fire', 700);
        dp.isNightmarePurple = true;
        tagHazardSource(dp, boss, '真·紫炎火球');
      }
      var stitchedBreath = boss.cfg.trueForm.dragonBreath;
      var empLen = (boss.cfg && boss.cfg.zodiacAbsorb && boss.cfg.zodiacAbsorb.empoweredDragonLength) || 1200;
      var bCfg = Object.assign({}, cfg.breath || { arc: 1.3, duration: 1.8, tickInterval: 0.30 }, stitchedBreath, isEmpowered ? { length: empLen, width: 56, duration: 2.1 * durMult } : { duration: 1.65 * durMult });
      var dBeam = spawnDragonBeam(boss, aim, bCfg, Math.round((stitchedBreath.damage || 52) * dmgMult));
      if (dBeam) {
        dBeam.isNightmarePurple = true;
        if (isEmpowered) dBeam.endRainCount = 8;
      }
    } else if (skill === 'sheep') {
      var fCfgS = boss.cfg || {};
      var cdRed = (fCfgS.sheepWaveCdReduce != null ? fCfgS.sheepWaveCdReduce : 4.5) + (isEmpowered ? 2.0 : 0);
      boss.passiveSheepCd = Math.max(0, (boss.passiveSheepCd || 0) - cdRed);
      if (isEmpowered) boss._sheepBlockEmpowered = true;
      var swS = spawnSonicWave(boss.x, boss.y, 300 * spdMult, isEmpowered ? 540 : 440, Math.round(baseDmg * 0.8), true, 10, false, { owner: boss, ownerName: ownerName, skillName: '真·紫羊充能波' });
      if (swS) swS.isNightmarePurple = true;
      if (W) W.spawnFloatingText(boss.x, boss.y - (boss.radius || 118) - 20, '🐑 格挡充能 CD -' + cdRed.toFixed(1) + 's', '#E879F9', true);
    } else if (skill === 'rat') {
      boss.trueRush = 2.75;
      boss.ratStepTimer = Math.max(boss.ratStepTimer || 0, 2.2 * durMult);
      var ratCnt = 4 + (isEmpowered ? 2 : 0);
      var ratWaveElapsedR = Math.max(600, elapsedSec || 600);
      var wCfgR = getCurrentWave(ratWaveElapsedR);
      for (var rui = 0; rui < ratCnt; rui++) {
        var rAng = (TWO_PI / ratCnt) * rui + aim;
        var rm = spawnMinion('milk_rat', wCfgR, player, null, {
          x: boss.x + Math.cos(rAng) * (boss.radius + 38),
          y: boss.y + Math.sin(rAng) * (boss.radius + 38)
        }, null, ratWaveElapsedR);
        if (rm) {
          rm.isNightmarePurple = true;
          if (isEmpowered) {
            rm.ratShieldOwner = boss;
            rm.ratReturnTimer = 5.0;
          }
        }
      }
      if (W) W.spawnFloatingText(boss.x, boss.y - boss.radius, isEmpowered ? '🐭 鼠影疾步 + 5s回冲化盾！' : '⚡ 鼠影疾步', '#C084FC', true);
    } else if (skill === 'dog') {
      var dmCount = isEmpowered ? 4 : 3;
      var dogDist = Math.hypot(player.x - boss.x, player.y - boss.y) || 240;
      var dogBombDmg = Math.round(30 * dmgMult);
      for (var dmi = 0; dmi < dmCount; dmi++) {
        var dmA = aim + (dmi - (dmCount - 1) * 0.5) * 0.32;
        spawnDogPoopBomb(boss, dmA, dogDist, dogBombDmg, isEmpowered, {
          isNightmarePurple: true,
          burstDelay: isEmpowered ? (2.4 + dmi * 0.35) : 0,
          burstDamage: Math.round(34 * dmgMult)
        });
      }
    } else if (skill === 'rooster') {
      var fanCount = nightmareVolleyCount(5 + (isEmpowered ? 3 : 0));
      for (var j = 0; j < fanCount; j++) {
        var angle = nightmareFanAngle(aim, j, fanCount, 0.85);
        var fSpd = (isEmpowered ? 390 : 365) * spdMult;
        var fp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(angle) * fSpd, Math.sin(angle) * fSpd, Math.round(35 * dmgMult), 9.5, '#C084FC', false, 0, 'rooster_feather', isEmpowered ? 950 : 660);
        fp.isNightmarePurple = true;
        fp.spinSpeed = 16;
        if (isEmpowered) {
          fp.boomerangPhase = 'out';
          fp.boomerangTimer = 0.50;
          fp.boomerangSpeed = fSpd;
          fp.boomerangOwner = boss;
          fp.life = 2.4;
        }
        tagHazardSource(fp, boss, isEmpowered ? '真·回旋紫羽风暴' : '真·紫羽齐射');
      }
    } else if (skill === 'monkey') {
      // 三阶段同样彻底移除金箍棒：召唤 4 只紫瞳狂笑「小奶娃」合击小队
      spawnLittleNaiwaSquad(boss, player, isEmpowered);
    } else if (skill === 'tiger') {
      var predicted = Math.atan2(player.y + (player.vy || 0) * 0.35 - boss.y, player.x + (player.vx || 0) * 0.35 - boss.x);
      var tOffsets = isEmpowered ? [-0.36, 0, 0.36] : [0];
      for (var ti = 0; ti < tOffsets.length; ti++) {
        spawnKingWave(boss.x, boss.y, predicted + tOffsets[ti], Math.round(41 * dmgMult), ownerName, isEmpowered ? '强化紫王波' : '紫王冲击');
        if (kingWaves.length > 0) kingWaves[kingWaves.length - 1].isNightmarePurple = true;
      }
    } else if (skill === 'cow') {
      spawnSlowPit(boss.x, boss.y, isEmpowered ? 152 : 112, (isEmpowered ? 6.4 : 5.0) * durMult);
      if (slowPits.length > 0) slowPits[slowPits.length - 1].isNightmarePurple = true;
      var crCount = isEmpowered ? 8 : 3;
      for (var cri = 0; cri < crCount; cri++) {
        var cra = isEmpowered ? ((TWO_PI / crCount) * cri) : (aim + (cri - 1) * 0.30);
        var crp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(cra) * 345 * spdMult, Math.sin(cra) * 345 * spdMult, Math.round(36 * dmgMult), 10.5, '#C084FC', false, 0, 'cow_rock', 560);
        crp.isNightmarePurple = true;
        tagHazardSource(crp, boss, isEmpowered ? '真·环形紫裂石' : '真·蛮牛裂石');
      }
    } else if (skill === 'rabbit') {
      var rbCnt = nightmareVolleyCount(8 + (isEmpowered ? 3 : 0));
      for (var rbi = 0; rbi < rbCnt; rbi++) {
        if (rbi % 5 === 4) continue;
        var rba = aim + (TWO_PI / rbCnt) * rbi;
        var rbp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(rba) * 305 * spdMult, Math.sin(rba) * 305 * spdMult, Math.round(34 * dmgMult), 8.5, rbi % 2 === 0 ? '#C084FC' : '#FDE047', false, 0, 'rabbit_orb', 640);
        rbp.isNightmarePurple = true;
        tagHazardSource(rbp, boss, isEmpowered ? '真·紫金双环弹' : '真·兔跃环弹');
      }
      if (isEmpowered) {
        for (var rbi2 = 0; rbi2 < Math.max(6, rbCnt - 2); rbi2++) {
          var rba2 = aim + 0.35 + (TWO_PI / Math.max(6, rbCnt - 2)) * rbi2;
          var rbp2 = spawnEnemyProjectile(boss.x, boss.y, Math.cos(rba2) * 210 * spdMult, Math.sin(rba2) * 210 * spdMult, Math.round(32 * dmgMult), 8.5, '#FDE047', false, 0, 'rabbit_orb', 580);
          rbp2.isNightmarePurple = true;
          tagHazardSource(rbp2, boss, '真·紫金内环弹');
        }
      }
      var rx = boss.x + Math.cos(aim) * (boss.radius + 35);
      var ry = boss.y + Math.sin(aim) * (boss.radius + 35);
      var rLeapR = (cfg.leapRadius || 115) * (isEmpowered ? 1.2 : 1.0);
      spawnCircleTelegraph(rx, ry, rLeapR, 0.43, function () {
        if (boss.dead) return;
        if (W) W.spawnRing(rx, ry, rLeapR, '#C084FC', 6, 0.35);
        if (Math.hypot(rx - player.x, ry - player.y) <= rLeapR + player.radius &&
            global.NaiwaSkills.damagePlayer(Math.round(34 * dmgMult), rx, ry, enemies, makeDamageOpts(ownerName, '真·兔跃重踏'))) applyPlayerSlow(player, 1.6 * durMult, 0.68);
      });
    }
  }

  function fireSpinningCudgel(boss, aimAngle, damage, speed) {
    if (!boss || boss.dead) return null;
    var tf = (boss.cfg && boss.cfg.trueForm) || {};
    var spd = speed || tf.cudgelSpeed || 580;
    var dmg = damage || tf.cudgelDamage || 42;
    var rad = tf.cudgelRadius || 18;
    var maxRange = tf.cudgelRange || 980;
    var sx = boss.x + Math.cos(aimAngle) * (boss.radius * 0.72);
    var sy = boss.y + Math.sin(aimAngle) * (boss.radius * 0.72);
    var ep = spawnEnemyProjectile(
      sx, sy,
      Math.cos(aimAngle) * spd, Math.sin(aimAngle) * spd,
      dmg, rad, '#FACC15', false, 0, 'spinning_cudgel', maxRange
    );
    ep.type = 'spinning_cudgel';
    ep.projKind = 'spinning_cudgel';
    tagHazardSource(ep, boss, '旋风金箍');
    ep.spinAngle = aimAngle;
    ep.spinSpeed = 18;
    var W = global.NaiwaWorld;
    if (W) {
      W.spawnBurst(sx, sy, 8, '#FDE047', 165, 'dot');
    }
    if (global.NaiwaAudio && global.NaiwaAudio.playMartialWhoosh) {
      global.NaiwaAudio.playMartialWhoosh();
    }
    return ep;
  }

  function updateTrueFormSkills(boss, dt, player, canStartMovement, cooldownMult) {
    if (trueFightState !== 'true_battle') return;
    var tf = boss.cfg.trueForm;
    var W = global.NaiwaWorld;
    var aim = boss.aimAngle;
    boss.timers.trueSummon -= dt;
    if (boss.timers.trueSummon <= 0) {
      var finalCooldown = getCfg().NIGHTMARE.finalCooldown;
      boss.timers.trueSummon += Math.max(3 * finalCooldown, tf.summonCooldown - boss.fusionCount * 2 * finalCooldown) * cooldownMult;
      queueRearZodiacs(boss, Math.random() < 0.5 ? 1 : 2, true);
    }
    boss.timers.trueCombo -= dt;
    if (boss.timers.trueCombo <= 0) {
      boss.timers.trueCombo += tf.comboCooldown * cooldownMult * getFinalBossCdMult(boss);
      var zAbsT = (boss.cfg && boss.cfg.zodiacAbsorb) || {};
      if ((boss.zodiacAbsorbStacks || 0) >= (zAbsT.tier3Stacks != null ? zAbsT.tier3Stacks : 10)) {
        boss.soulResonanceRounds = (boss.soulResonanceRounds || 0) + 1;
        if (boss.soulResonanceRounds % (zAbsT.tier3ResonanceEveryRounds || 2) === 0) {
          grantRandomZodiacEmpower(boss, '🟣 深渊百兽共鸣！');
        }
      }
      var choices = TRUE_FORM_SKILLS.slice();
      var count = Math.random() < 0.55 ? 3 : 2;
      var batch = [];
      if (canStartMovement && Math.random() < 0.35) {
        boss.state = 'palm_windup';
        boss.stateTimer = 0.82;
        boss.bounceDirX = Math.cos(aim);
        boss.bounceDirY = Math.sin(aim);
        boss.trueHorseDash = true;
        var hDist = Math.hypot(player.x - boss.x, player.y - boss.y);
        var hRageCap = (boss.cfg && boss.cfg.horseDashRageCap != null) ? boss.cfg.horseDashRageCap : 1.42;
        boss.horseDashRageMult = Math.min(hRageCap, 1 + clamp(hDist / 650, 0, 1) * (hRageCap - 1));
        boss.activeMoveEmpowered = !!(boss.zodiacEmpowered && boss.zodiacEmpowered.horse_dash > 0);
        if (boss.activeMoveEmpowered) boss.zodiacEmpowered.horse_dash--;
        boss.hoofFireTimer = 0;
        spawnLineTelegraph(boss.x, boss.y, aim, 380, boss.radius * 1.45, boss.stateTimer).goldTrim = true;
        batch.push('horse');
      }
      while (batch.length < count) {
        var pick = choices.splice(Math.floor(Math.random() * choices.length), 1)[0];
        castTrueFormSkill(boss, pick, player, aim);
        batch.push(pick);
      }
      boss.activeConcurrentNames = batch;
    }
    if (boss.trueFartTime > 0) {
      boss.trueFartTime -= dt;
      boss.trueFartTick -= dt;
      if (boss.trueFartTick <= 0) {
        boss.trueFartTick += 0.48;
        var pigCfg = (getCfg().ZODIAC_BOSSES || []).find(function (entry) { return entry.id === 'pig'; });
        spawnFartCloud(boss.x, boss.y, 16, (pigCfg && pigCfg.fartRadius) || 140, ((pigCfg && pigCfg.fartLife) || 9.2) * getFinalBossMountDurMult(boss), getEnemyKillerName(boss) || '完全体大笑奶蛙', '毒屁拖尾');
      }
    }
    boss.trueStaffTimer = 0;
    boss.trueRush = Math.max(0, (boss.trueRush || 0) - dt);
    boss.breathBoost = Math.max(0, (boss.breathBoost || 0) - dt);
    if (boss.fusionGrowTime < 0.6) {
      boss.fusionGrowTime = Math.min(0.6, boss.fusionGrowTime + dt);
      var t = boss.fusionGrowTime / 0.6;
      var ease = t * t * (3 - 2 * t) + Math.sin(t * Math.PI * 2) * 0.07 * (1 - t);
      boss.radius = boss.fusionStartRadius + (boss.fusionTargetRadius - boss.fusionStartRadius) * ease;
    }
  }

  function startTrueLeap(boss, player, radius, cooldownMult) {
    var tf = boss.cfg.trueForm;
    var W = global.NaiwaWorld;
    var leadX = player.x + (player.vx || 0) * 0.12;
    var leadY = player.y + (player.vy || 0) * 0.12;
    var dest = W ? W.findSafeSpawnPos(leadX, leadY, 0, 62, boss.radius * 0.9) : {x: leadX, y: leadY};
    boss.timers.trueJump = tf.jumpCooldown * cooldownMult;
    boss.state = 'true_jump_windup';
    boss.stateTimer = tf.jumpWindup;
    boss.leapStartX = boss.x;
    boss.leapStartY = boss.y;
    boss.leapTargetX = dest.x;
    boss.leapTargetY = dest.y;
    spawnCircleTelegraph(dest.x, dest.y, radius, tf.jumpWindup + tf.jumpDuration);
  }

  function updateTrueLeap(boss, dt, player) {
    var tf = boss.cfg.trueForm;
    var W = global.NaiwaWorld;
    boss.stateTimer -= dt;
    boss.vx = boss.vy = 0;
    if (boss.state === 'true_jump_windup') {
      if (boss.stateTimer <= 0) {
        boss.state = 'true_jump';
        boss.stateTimer = tf.jumpDuration;
      }
      return;
    }
    var t = clamp(1 - boss.stateTimer / tf.jumpDuration, 0, 1);
    boss.x = boss.leapStartX + (boss.leapTargetX - boss.leapStartX) * t;
    boss.y = boss.leapStartY + (boss.leapTargetY - boss.leapStartY) * t;
    boss.jumpHeight = Math.sin(t * Math.PI) * 176;
    if (t < 1) return;
    boss.state = 'chase';
    boss.jumpHeight = 0;
    if (W) {
      W.resolveObstacleCollision(boss, boss.radius * 0.86);
      W.spawnRing(boss.x, boss.y, tf.jumpRadius, '#A855F7', 9, 0.45);
      W.spawnBurst(boss.x, boss.y, 24, '#C084FC', 220, 'dot');
    }
    spawnVenomSwamp(boss.x, boss.y, Math.round(tf.jumpRadius * 0.72), 5.2, Math.round(tf.jumpDamage * 0.55), getEnemyKillerName(boss) || '完全体大笑奶蛙', '真·落地紫毒沼泽', (boss.zodiacAbsorbStacks || 0) >= 6, boss);
    if (callbacks.onScreenShake) callbacks.onScreenShake(12);
    if (Math.hypot(player.x - boss.x, player.y - boss.y) <= tf.jumpRadius + player.radius) {
      global.NaiwaSkills.damagePlayer(tf.jumpDamage, boss.x, boss.y, enemies, makeDamageOpts(getEnemyKillerName(boss) || '完全体大笑奶蛙', '泰山压顶'));
    }
  }

  function updateFinalBoss(boss, dt, player, elapsedSec) {
    var cfg = boss.cfg;
    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;
    var tf = (cfg && cfg.trueForm) || {};

    if (boss.phase === 1 && trueFightState === 'none') {
      boss.p1ElapsedTimer += dt;
      var atHalfHp = boss.hp <= boss.maxHp * cfg.phase2Threshold;
      if (atHalfHp || boss.p1ElapsedTimer + 1e-9 >= cfg.phase1.forcePhase2Time) {
        triggerFinalBossPhase2(boss, !atHalfHp);
      }
    }

    // A) 真·最终彩蛋阶段 1：诈死 10 秒（0~8s 晕厥 + 主角庆祝；8~10s 手指抽动 + 地面裂纹预警）
    if (trueFightState === 'fake_death') {
      trueFightTimer += dt;
      boss.fakeDeathTime = trueFightTimer;
      boss.vx = 0;
      boss.vy = 0;
      boss.invulnerable = true;

      var glitchAt = tf.glitchStartSec != null ? tf.glitchStartSec : 8.0;
      var reviveAt = tf.fakeDeathDuration != null ? tf.fakeDeathDuration : 10.0;

      if (trueFightTimer >= glitchAt && !fakeGlitchTriggered) {
        fakeGlitchTriggered = true;
        if (A && A.playGlitchCrack) A.playGlitchCrack();
        if (callbacks.onScreenShake) callbacks.onScreenShake(5);
        if (callbacks.onFakeDeathGlitch) callbacks.onFakeDeathGlitch(boss);
      }

      if (trueFightTimer >= glitchAt) {
        if (callbacks.onScreenShake && Math.random() < 0.25) callbacks.onScreenShake(2.8);
        if (W && Math.random() < 0.35) {
          W.spawnBurst(boss.x + randRange(-55, 55), boss.y + randRange(-25, 35), 2, '#FF2A5F', 95, 'dot');
        }
      }

      if (trueFightTimer >= reviveAt) {
        trueFightState = 'revive_stance';
        trueFightTimer = 0;
        stanceStep = 0;

        boss.phase = 3;
        boss.maxHp = tf.hp;
        boss.hp = boss.maxHp;
        if (boss.cfg && boss.cfg.milkArmor) initMilkArmor(boss, boss.cfg.milkArmor);
        boss.baseRadius = tf.radius || 118;
        boss.targetRadius = tf.radius || 118;
        boss.radius = boss.fallRadius;
        boss.speed = tf.speed || 158;
        boss.damage = tf.contactDamage || 72;
        boss.invulnerable = true;
        boss.state = 'revive_stance';
        boss.stateTimer = 0;
        boss.pendingSkills = [];
        boss.rearZodiacQueue.length = 0;
        boss.trueStaffTimer = 0;
        boss.stanceTime = 0;
        boss.stancePose = 'rise';
        boss.stancePoseTime = 0;
        boss.reviveSubState = 'rise';
        boss.reviveSubTimer = 0;
        boss.laughCyclePhase = 0;
        boss.laughCycleTimer = 0;

        if (player) player.fakeCelebrateTimer = 0;
        if (W) {
          if (W.shatterAllGrass) W.shatterAllGrass(boss.x, boss.y);
          W.spawnRing(boss.x, boss.y, 290, '#FACC15', 10, 0.55);
          W.spawnRing(boss.x, boss.y, 190, '#FF2A5F', 7, 0.42);
          W.spawnBurst(boss.x, boss.y, 24, '#FFE066', 230, 'dot');
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(14);
        if (callbacks.onTrueReviveStance) callbacks.onTrueReviveStance(boss);
      }
      return;
    }

    // B) 真·最终彩蛋阶段 2：复活起手 · 严格串行完成 rise -> parry_left(0.85s) -> parry_right(0.85s) -> belly_slap 后再入三阶段
    if (trueFightState === 'revive_stance') {
      var stepDt = Math.min(dt, 0.1);
      trueFightTimer += stepDt;
      boss.stanceTime = trueFightTimer;
      boss.state = 'revive_stance';
      boss.vx = 0;
      boss.vy = 0;
      boss.invulnerable = true;
      boss.trueStaffTimer = 0;

      var riseDur = tf.stanceRiseDuration != null ? tf.stanceRiseDuration : 0.45;
      var leftDur = tf.stanceLeftDuration != null ? tf.stanceLeftDuration : 0.85;
      var rightDur = tf.stanceRightDuration != null ? tf.stanceRightDuration : 0.85;
      var bellyDur = tf.stanceBellyDuration != null ? tf.stanceBellyDuration : 0.50;

      var growth = clamp(trueFightTimer / Math.max(0.1, riseDur), 0, 1);
      boss.radius = boss.fallRadius + (boss.targetRadius - boss.fallRadius) * growth * growth * (3 - 2 * growth);

      if (!boss.reviveSubState || boss.reviveSubState === 'none') {
        boss.reviveSubState = 'rise';
        boss.reviveSubTimer = 0;
      }
      boss.reviveSubTimer = (boss.reviveSubTimer || 0) + stepDt;

      if (boss.reviveSubState === 'rise') {
        boss.stancePose = 'rise';
        boss.stancePoseTime = boss.reviveSubTimer;
        if (boss.reviveSubTimer >= riseDur) {
          boss.reviveSubState = 'parry_left';
          boss.reviveSubTimer = 0;
          boss.stancePose = 'parry_left';
          boss.stancePoseTime = 0;
          stanceStep = 1;
          if (A && A.playMartialWhoosh) A.playMartialWhoosh();
          if (W) W.spawnBurst(boss.x, boss.y + boss.radius * 0.75, 10, '#FDE68A', 130, 'dot');
          if (callbacks.onScreenShake) callbacks.onScreenShake(6);
        }
        return;
      }

      if (boss.reviveSubState === 'parry_left') {
        boss.stancePose = 'parry_left';
        boss.stancePoseTime = boss.reviveSubTimer;
        if (boss.reviveSubTimer >= leftDur) {
          boss.reviveSubState = 'parry_right';
          boss.reviveSubTimer = 0;
          boss.stancePose = 'parry_right';
          boss.stancePoseTime = 0;
          stanceStep = 2;
          if (A && A.playMartialWhoosh) A.playMartialWhoosh();
          if (W) W.spawnBurst(boss.x, boss.y + boss.radius * 0.75, 10, '#FDE68A', 130, 'dot');
          if (callbacks.onScreenShake) callbacks.onScreenShake(6);
        }
        return;
      }

      if (boss.reviveSubState === 'parry_right') {
        boss.stancePose = 'parry_right';
        boss.stancePoseTime = boss.reviveSubTimer;
        if (boss.reviveSubTimer >= rightDur) {
          boss.reviveSubState = 'belly_slap';
          boss.reviveSubTimer = 0;
          boss.stancePose = 'belly_slap';
          boss.stancePoseTime = 0;
          stanceStep = 3;
          if (W) W.spawnRing(boss.x, boss.y, 220, '#FACC15', 8, 0.45);
          if (callbacks.onScreenShake) callbacks.onScreenShake(10);
        }
        return;
      }

      boss.stancePose = 'belly_slap';
      boss.stancePoseTime = boss.reviveSubTimer;
      if (boss.reviveSubTimer >= bellyDur) {
        trueFightState = 'true_battle';
        boss.invulnerable = false;
        boss.state = 'chase';
        boss.reviveSubState = 'none';
        boss.reviveSubTimer = 0;
        boss.stancePose = 'laugh_cycle';
        boss.laughTimer = 999;
        boss.laughCycleTimer = 0;
        boss.laughCyclePhase = 0;
        boss.poseBend = 0;
        boss.movePose = 0;
        boss.parryPose = 0;
        boss.poseDirection = 0;
        boss.timers.frenzyWave = 0.25;
        boss.timers.palmDash = 4.2;
        boss.timers.laughBarrage = 2.6;
        boss.timers.trueSummon = tf.summonCooldown;
        boss.timers.trueCombo = 1.7;
        boss.timers.trueJump = 0;
        candySpawnTimer = Math.min(2, candySpawnTimer);

        if (A && A.playFinaleLaugh) A.playFinaleLaugh({ loop: true });
        var vr = getSafeViewRect(player, lastViewRect);
        brotherNiulai = spawnBrotherBoss('niulai', player, vr, 'left');
        brotherDaishu = spawnBrotherBoss('daishu', player, vr, 'right');
        if (callbacks.onTrueBattleStart) callbacks.onTrueBattleStart(boss, brotherNiulai, brotherDaishu);
      }
      return;
    }

    var dx = player.x - boss.x;
    var dy = player.y - boss.y;
    var dist = Math.hypot(dx, dy) || 1;
    var dirX = dx / dist;
    var dirY = dy / dist;
    boss.facing = dx < 0 ? -1 : 1;

    boss.aimAngle = Math.atan2(dy, dx);
    boss.ratStepTimer = Math.max(0, (boss.ratStepTimer || 0) - dt);
    updateFinalBossPassiveSheepBlock(boss, dt, player);
    if (boss.rearZodiacQueue && boss.rearZodiacQueue.length > 0) {
      updateRearZodiacs(boss, dt, player);
    }
    if (boss.phase >= 2) {
      if (boss.phase === 3 && trueFightState === 'true_battle') {
        boss.reviveSubState = 'none';
        boss.stancePose = 'laugh_cycle';
        boss.laughCycleTimer = (boss.laughCycleTimer || 0) + dt;
        boss.laughCyclePhase = boss.laughCycleTimer * 4.2;
      } else {
        boss.laughCyclePhase = (boss.laughCyclePhase || 0) + dt * 5.8;
      }
      var cycle = Math.sin(boss.laughCyclePhase);
      boss.poseBend = cycle * Math.abs(cycle);
      var moving = boss.state.indexOf('leap') >= 0 || boss.state.indexOf('bounce') >= 0 || boss.state.indexOf('palm') >= 0 || boss.state.indexOf('true_jump') >= 0;
      var parry = boss.state.indexOf('palm') >= 0;
      boss.movePose = (boss.movePose || 0) + ((moving ? 1 : 0) - (boss.movePose || 0)) * Math.min(1, dt * 10);
      boss.parryPose = (boss.parryPose || 0) + ((parry ? 1 : 0) - (boss.parryPose || 0)) * Math.min(1, dt * 10);
      boss.poseDirection = (boss.poseDirection || 0) + (boss.facing - (boss.poseDirection || 0)) * Math.min(1, dt * 9);
    }

    // C) 真·最终彩蛋阶段 3：完全体持续前仰后合狂笑 + 狂暴音波光环 + 招架冲掌
    if (trueFightState === 'true_battle' && boss.phase === 3) {
      updateNaiwaPermanentFart(boss, dt);
      boss.laughTimer = 999;
      phase3AudioWatchdog -= dt;
      if (phase3AudioWatchdog <= 0) {
        phase3AudioWatchdog = 0.8;
        if (A && A.playFinaleLaugh && (!A.isMuted || !A.isMuted()) && (!A.isFinaleLaughPlaying || !A.isFinaleLaughPlaying())) {
          A.playFinaleLaugh({ loop: true });
        }
      }
      var slowM = enemySlowFactor(boss, 0.45);
      var brosDead = (!brotherNiulai || brotherNiulai.dead) && (!brotherDaishu || brotherDaishu.dead);
      var lastStand = brosDead ? 1.12 : 1.0;
      var ramp = tf.fullFusionRamp;
      if ((boss.fusionCount || 0) >= 1) {
        boss.postFusionElapsed = (boss.postFusionElapsed || 0) + dt;
      }
      if (boss.fusionCount >= 2 && boss.fullFusionStacks < ramp.maxStacks) {
        boss.fullFusionElapsed = Math.min(ramp.interval * ramp.maxStacks, boss.fullFusionElapsed + dt);
        boss.fullFusionStacks = Math.min(ramp.maxStacks, Math.floor((boss.fullFusionElapsed + 1e-9) / ramp.interval));
        var fusionBonusTier = Math.floor(boss.fullFusionStacks / 2);
        if (fusionBonusTier > (boss.lastFusionBonusTier || 0)) {
          boss.lastFusionBonusTier = fusionBonusTier;
          grantRandomZodiacEmpower(boss, '🔥 融合残魂质变！');
        }
      }
      var cooldownMult = 1 - ramp.cdReductionPerStack * boss.fullFusionStacks;

      // 周期扩散金红狂暴笑声音波（同时强化场上小怪与牛来、袋鼠！）
      boss.timers.frenzyWave -= dt;
      if (boss.timers.frenzyWave <= 0) {
        boss.timers.frenzyWave = randRange(tf.rageWaveIntervalMin, tf.rageWaveIntervalMax) * cooldownMult;
        spawnFinalLaughWave(boss, tf.rageWaveSpeed, tf.rageWaveRadius, tf.rageWaveDamage, 12);
        if (W) W.spawnFloatingText(boss.x, boss.y - boss.radius - 14, '😂 狂暴哈哈波！', '#FDE047', true);
      }

      boss.timers.trueJump -= dt;
      var inLeap = boss.state === 'true_jump_windup' || boss.state === 'true_jump';
      if (!inLeap && boss.timers.trueJump <= 0 && dist > tf.jumpThreshold) {
        startTrueLeap(boss, player, tf.jumpRadius, cooldownMult);
        inLeap = true;
      }
      updateTrueFormSkills(boss, dt, player, !inLeap && boss.state === 'chase', cooldownMult);
      if (inLeap) {
        updateTrueLeap(boss, dt, player);
        return;
      }

      // 招架冲掌位移处理（若为马技冲锋，同步享 90% 减伤、+20% 移速与撞飞主角）
      if (boss.state === 'palm_windup') {
        boss.stateTimer -= dt;
        boss.vx = 0;
        boss.vy = 0;
        if (boss.stateTimer <= 0) {
          boss.state = 'palm_dash';
          boss.stateTimer = 0.52;
          if (boss.trueHorseDash) {
            boss.sprintDrTimer = Math.max(boss.sprintDrTimer || 0, boss.stateTimer + 0.12);
            boss.sprintDamageReduction = cfg.sprintDamageReduction != null ? cfg.sprintDamageReduction : 0.60;
            if (W) W.spawnFloatingText(boss.x, boss.y - boss.radius - 14, '⚡ 疾马冲刺·减伤60% (' + (boss.horseDashRageMult || 1).toFixed(2) + 'x)', '#E879F9', true);
          }
          if (A && A.playMartialWhoosh) A.playMartialWhoosh();
        }
        return;
      }
      if (boss.state === 'palm_dash') {
        boss.stateTimer -= dt;
        var trueHorseSpd = (cfg.trueHorseDashSpeed || 732) * (boss.horseDashRageMult || 1);
        var pSpd = (boss.trueHorseDash ? trueHorseSpd : tf.palmDashSpeed) * slowM;
        boss.vx = boss.bounceDirX * pSpd;
        boss.vy = boss.bounceDirY * pSpd;
        boss.x += boss.vx * dt;
        boss.y += boss.vy * dt;
        if (boss.trueHorseDash && boss.activeMoveEmpowered) {
          boss.hoofFireTimer = (boss.hoofFireTimer || 0) - dt;
          if (boss.hoofFireTimer <= 0) {
            boss.hoofFireTimer = 0.11;
            var hfDur = (cfg.horseHoofFireDuration || 3.8) * getFinalBossMountDurMult(boss);
            var hfPool = spawnAcidPool(boss.x, boss.y, 54, hfDur, 36, false, getEnemyKillerName(boss) || '完全体大笑奶蛙', '紫炎蹄印火带');
            if (hfPool) { hfPool.isNightmarePurple = true; hfPool.isHoofFire = true; }
          }
        }
        if (W) {
          W.resolveObstacleCollision(boss, boss.radius * 0.86);
          W.cutGrassInCircle(boss.x, boss.y, boss.radius, elapsedSec);
        }
        if (boss.stateTimer <= 0) {
          if (boss.trueHorseDash && boss.activeMoveEmpowered) {
            var hBackWave = spawnSonicWave(boss.x, boss.y, 330, 420, 42, true, 10, false, { owner: boss, ownerName: getEnemyKillerName(boss) || '完全体大笑奶蛙', skillName: '终点回马紫波' });
            if (hBackWave) hBackWave.isNightmarePurple = true;
            var backAim = Math.atan2(player.y - boss.y, player.x - boss.x);
            for (var hbi = -2; hbi <= 2; hbi++) {
              var hba = backAim + hbi * 0.24;
              var hbp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(hba) * 330, Math.sin(hba) * 330, 34, 9.5, '#C084FC', false, 0, 'horse_wave', 540);
              hbp.isNightmarePurple = true;
              tagHazardSource(hbp, boss, '终点回马紫波');
            }
          }
          boss.state = 'chase';
          boss.trueHorseDash = false;
          boss.activeMoveEmpowered = false;
          boss.horseDashRageMult = 1;
          if (W) W.spawnRing(boss.x, boss.y, 175, '#C084FC', 7, 0.36);
        }
        return;
      }

      boss.timers.palmDash -= dt * lastStand;
      if (boss.timers.palmDash <= 0 && dist < 620) {
        boss.timers.palmDash = tf.palmDashCooldown * cooldownMult;
        boss.bounceDirX = dirX;
        boss.bounceDirY = dirY;
        boss.state = 'palm_windup';
        boss.stateTimer = 0.62;
        spawnLineTelegraph(boss.x, boss.y, Math.atan2(dy, dx), 340, boss.radius * 1.45, 0.62);
        return;
      }

      // 金色笑声扇形弹幕（留有清晰走位缝隙）
      boss.timers.laughBarrage -= dt * lastStand;
      if (boss.timers.laughBarrage <= 0 && dist < 760) {
        boss.timers.laughBarrage = tf.laughBarrageCooldown * cooldownMult;
        var aimA = Math.atan2(dy, dx);
        var baseBarrageCount = brosDead ? 6 : 5;
        var bCount = nightmareVolleyCount(baseBarrageCount);
        for (var bi = 0; bi < bCount; bi++) {
          var ba = nightmareFanAngle(aimA, bi, bCount, (baseBarrageCount - 1) * 0.24);
          tagHazardSource(spawnEnemyProjectile(boss.x, boss.y, Math.cos(ba) * 310, Math.sin(ba) * 310, 32, 10, '#FACC15', false), boss, '狂笑弹幕');
        }
      }

      var tRatMult = (boss.ratStepTimer || 0) > 0 ? 1.38 : 1.0;
      var tSpd = tf.speed * slowM * lastStand * tRatMult * (1 + boss.trueRush / 2.75 * 0.85 + boss.breathBoost / 1.8 * 0.50);
      boss.vx = dirX * tSpd;
      boss.vy = dirY * tSpd;
      boss.x += (boss.vx + boss.kbVx) * dt;
      boss.y += (boss.vy + boss.kbVy) * dt;
      if (W) {
        W.resolveObstacleCollision(boss, boss.radius * 0.86);
        W.cutGrassInCircle(boss.x, boss.y, boss.radius, elapsedSec);
      }
      return;
    }

    var pCfg = boss.phase === 2 ? cfg.phase2 : cfg.phase1;
    boss.trueStaffTimer = 0;
    if (updateEntryGrace(boss, dt)) {
      var gSpd = pCfg.speed * 1.15;
      boss.vx = dirX * gSpd;
      boss.vy = dirY * gSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      if (W) W.resolveObstacleCollision(boss, boss.radius * 0.85);
      return;
    }

    // 二阶段真 MP3 笑声驱动嘴巴与肚皮常驻颤动
    if (boss.phase === 2 && A && A.isFinaleLaughPlaying && A.isFinaleLaughPlaying()) {
      boss.laughTimer = Math.max(boss.laughTimer, 0.35);
    } else if (boss.laughTimer > 0) {
      boss.laughTimer = Math.max(0, boss.laughTimer - dt);
    }

    // 0.6s 二阶段觉醒转场演出（镜头震屏、体型膨胀一圈、击退波纹）
    if (boss.phase2TransitionTimer > 0) {
      var dur = (cfg && cfg.phase2TransitionDur) || 0.6;
      boss.phase2TransitionTimer = Math.max(0, boss.phase2TransitionTimer - dt);
      var prog = 1 - boss.phase2TransitionTimer / Math.max(0.05, dur);
      var startR = boss.baseRadius || 96;
      var endR = boss.targetRadius || 112;
      boss.radius = startR + (endR - startR) * prog;
      boss.laughTimer = 1.2;
      boss.vx = 0;
      boss.vy = 0;
      return;
    } else if (boss.targetRadius && boss.radius !== boss.targetRadius) {
      boss.radius = boss.targetRadius;
    }

    var slowMult = enemySlowFactor(boss, 0.55);

    // 二阶段狂笑怒气系统（满格触发 5.5s 疯狂大笑加速狂追 + 中小范围声波震荡）
    var crazySpeedMult = 1.0;
    if (boss.phase === 2) {
      updateNaiwaPermanentFart(boss, dt);
      if (boss.crazyLaughTimer > 0) {
        boss.crazyLaughTimer = Math.max(0, boss.crazyLaughTimer - dt);
        var cDur = pCfg.crazyLaughDuration || 5.5;
        boss.rage = Math.max(0, (boss.crazyLaughTimer / Math.max(0.5, cDur)) * (boss.rageMax || 100));
        boss.laughTimer = Math.max(boss.laughTimer, 0.45);
        crazySpeedMult = pCfg.crazyLaughSpeedMult || 1.60;
        boss.crazyLaughPulseTimer -= dt;
        if (boss.crazyLaughPulseTimer <= 0) {
          boss.crazyLaughPulseTimer = pCfg.crazyLaughPulseInterval || 0.80;
          spawnFinalLaughWave(boss, 340, pCfg.crazyLaughWaveRadius, pCfg.laughWaveDamage, 10);
        }
      } else {
        var rGain = pCfg.rageGainPerSec != null ? pCfg.rageGainPerSec : 12;
        boss.rage = Math.min(boss.rageMax || 100, (boss.rage || 0) + rGain * dt);
        if (boss.rage >= (boss.rageMax || 100)) {
          triggerFinalBossCrazyLaugh(boss);
        }
      }
    }

    // 无论 Boss 本体是否处于移动技能动作中，独立并发技能队列始终准时触发！
    for (var qi = boss.pendingSkills.length - 1; qi >= 0; qi--) {
      var ps = boss.pendingSkills[qi];
      ps.delay -= dt;
      if (ps.delay <= 0) {
        boss.pendingSkills.splice(qi, 1);
        executeFinalBossSkill(boss, ps.id, player, elapsedSec);
      }
    }

    // 并发调度计时器（一阶段 2 技能并发，二阶段 2~3 技能并发；3 层吸魂并发 CD -8%）
    boss.concurrentCooldown -= dt;
    if (boss.concurrentCooldown <= 0) {
      boss.concurrentCooldown = (pCfg.concurrentCooldown || (boss.phase === 2 ? 1.72 : 2.35)) * getFinalBossCdMult(boss);
      scheduleFinalBossConcurrentWave(boss);
    }

    // 二阶段额外周期：狂笑漩涡 / 自爆小蛙潮 / 生肖点名
    if (boss.phase === 2) {
      boss.timers.frogSwarm -= dt;
      if (boss.timers.frogSwarm <= 0) {
        boss.timers.frogSwarm = pCfg.summonCooldown || 5.4;
        var swarmN = Math.min(9, pCfg.summonCount || 8);
        for (var fi = 0; fi < swarmN; fi++) {
          spawnLaughFrogling(boss.x, boss.y, (TWO_PI / swarmN) * fi + Math.random() * 0.25);
        }
        if (W) W.spawnRing(boss.x, boss.y, 165, '#FACC15', 5, 0.35);
      }

      boss.timers.zodiacRollCall -= dt;
      if (boss.timers.zodiacRollCall <= 0) {
        boss.timers.zodiacRollCall = randRange(9, 13) * getCfg().NIGHTMARE.finalCooldown;
        if (countRollCallZodiacs() < 4 && !boss.rearZodiacQueue.length) queueRearZodiacs(boss, 1);
      }
    }

    // 1) 移动动作 A：【牛/狗/猪/马/肚皮弹射】蓄力与高速冲撞
    if (boss.state === 'belly_windup') {
      boss.stateTimer -= dt;
      boss.laughTimer = Math.max(boss.laughTimer, 0.45);
      if (boss.stateTimer <= 0) {
        boss.state = 'belly_bounce';
        boss.stateTimer = boss.activeMoveSkill === 'pig_roll' ? 0.85 : (boss.activeMoveSkill === 'cow_charge' ? (boss.activeMoveEmpowered ? (610 / 520) : (510 / 520)) : 0.64);
        if (boss.activeMoveSkill === 'horse_dash') {
          var empDr = boss.activeMoveEmpowered ? 0.80 : (cfg.sprintDamageReduction != null ? cfg.sprintDamageReduction : 0.60);
          boss.sprintDrTimer = Math.max(boss.sprintDrTimer || 0, boss.stateTimer + 0.15);
          boss.sprintDamageReduction = empDr;
          if (W) W.spawnFloatingText(boss.x, boss.y - boss.radius - 14, '⚡ 疾马冲刺·减伤' + Math.round(empDr * 100) + '% (' + (boss.horseDashRageMult || 1).toFixed(2) + 'x)', '#E879F9', true);
        } else if (boss.activeMoveSkill === 'pig_roll') {
          boss.rollDrTimer = Math.max(boss.rollDrTimer || 0, boss.stateTimer + 0.12);
          boss.rollDamageReduction = 0.60;
        } else if (boss.activeMoveSkill === 'cow_charge') {
          boss.rollDrTimer = Math.max(boss.rollDrTimer || 0, boss.stateTimer + 0.12);
          boss.rollDamageReduction = 0.45;
        }
        if (A && A.playNaiwaLaugh && boss.phase === 1) A.playNaiwaLaugh(1);
      }
      return;
    }

    if (boss.state === 'belly_bounce') {
      boss.stateTimer -= dt;
      var fHorseSpd = (cfg.horseDashSpeed || 612) * (boss.horseDashRageMult || 1);
      var bounceSpd = (boss.activeMoveSkill === 'horse_dash' ? fHorseSpd : (boss.activeMoveSkill === 'cow_charge' ? 520 : 465)) * slowMult;
      boss.vx = boss.bounceDirX * bounceSpd;
      boss.vy = boss.bounceDirY * bounceSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      var mOwnerName = getEnemyKillerName(boss) || '大笑奶蛙';
      var mDurMult = getFinalBossMountDurMult(boss);
      if (boss.activeMoveSkill === 'horse_dash' && boss.activeMoveEmpowered) {
        boss.hoofFireTimer = (boss.hoofFireTimer || 0) - dt;
        if (boss.hoofFireTimer <= 0) {
          boss.hoofFireTimer = 0.11;
          var hfPool12 = spawnAcidPool(boss.x, boss.y, 52, (cfg.horseHoofFireDuration || 3.8) * mDurMult, 32, false, mOwnerName, '紫炎蹄印火带');
          if (hfPool12) { hfPool12.isNightmarePurple = true; hfPool12.isHoofFire = true; }
        }
      } else if (boss.activeMoveSkill === 'pig_roll') {
        boss.pigTrailTimer = (boss.pigTrailTimer || 0) - dt;
        if (boss.pigTrailTimer <= 0) {
          boss.pigTrailTimer = 0.16;
          spawnFartCloud(boss.x, boss.y, 18, 76, 4.8 * mDurMult, mOwnerName, '翻滚拖尾毒屁');
        }
      }
      if (W) {
        W.cutGrassInCircle(boss.x, boss.y, boss.radius * 1.2, elapsedSec);
        var hitWall = W.resolveObstacleCollision(boss, boss.radius * 0.88);
        if (hitWall) {
          boss.bounceDirX = -boss.bounceDirX;
          boss.bounceDirY = -boss.bounceDirY;
          if (callbacks.onScreenShake) callbacks.onScreenShake(6);
        }
      }
      if (boss.stateTimer <= 0) {
        if (W) W.spawnRing(boss.x, boss.y, 175, '#C084FC', 7, 0.38);
        if (callbacks.onScreenShake) callbacks.onScreenShake(7);
        if (boss.activeMoveSkill === 'horse_dash' && boss.activeMoveEmpowered) {
          var endWave = spawnSonicWave(boss.x, boss.y, 320, 420, 38, boss.phase === 2, 10, false, { owner: boss, ownerName: mOwnerName, skillName: '终点回马紫波' });
          if (endWave) endWave.isNightmarePurple = true;
          var endAim = Math.atan2(player.y - boss.y, player.x - boss.x);
          for (var ebi = -2; ebi <= 2; ebi++) {
            var eba = endAim + ebi * 0.24;
            var ebp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(eba) * 320, Math.sin(eba) * 320, 32, 9, '#C084FC', false, 0, 'horse_wave', 540);
            ebp.isNightmarePurple = true;
            tagHazardSource(ebp, boss, '终点回马紫波');
          }
        } else if (boss.activeMoveSkill === 'pig_roll' && boss.activeMoveEmpowered) {
          var pigEndW = spawnSonicWave(boss.x, boss.y, 305, 480, 42, true, 11, false, { owner: boss, ownerName: mOwnerName, skillName: '超级臭屁震爆' });
          if (pigEndW) pigEndW.isNightmarePurple = true;
          var fpPts = [];
          for (var pei = 0; pei < 6; pei++) {
            var pea = (TWO_PI / 6) * pei;
            var fpx = boss.x + Math.cos(pea) * 94, fpy = boss.y + Math.sin(pea) * 94;
            fpPts.push({ x: fpx, y: fpy });
            spawnFartCloud(fpx, fpy, 22, 82, 5.2 * mDurMult, mOwnerName, '超级臭屁震爆');
          }
          for (var pi2 = 0; pi2 < fpPts.length; pi2++) {
            (function (fp) {
              spawnCircleTelegraph(fp.x, fp.y, 82, 0.75, function () {
                if (boss.dead) return;
                if (W) W.spawnRing(fp.x, fp.y, 82, '#C084FC', 5, 0.30);
                if (player && !player.dead && Math.hypot(player.x - fp.x, player.y - fp.y) <= 82 + player.radius && global.NaiwaSkills) {
                  global.NaiwaSkills.damagePlayer(26, fp.x, fp.y, enemies, makeDamageOpts(mOwnerName, '超级臭屁二段爆'));
                }
              });
            })(fpPts[pi2]);
          }
        } else if (boss.activeMoveSkill === 'dog_charge') {
          var dgAim = Math.atan2(player.y - boss.y, player.x - boss.x);
          for (var dbi = 0; dbi < 2; dbi++) {
            var dba = dgAim + (dbi === 0 ? -0.28 : 0.28);
            var dbp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(dba) * 240, Math.sin(dba) * 240, 26, 9.5, '#C084FC', false, 0, 'homing_bone', 650);
            if (dbp) { dbp.homing = true; dbp.homingTurnRate = 1.45; dbp.speed = 240; dbp.life = 2.4; dbp.isNightmarePurple = true; tagHazardSource(dbp, boss, '追踪紫骨弹'); }
          }
        } else if (boss.activeMoveSkill === 'cow_charge' && boss.activeMoveEmpowered) {
          spawnSlowPit(boss.x, boss.y, 152, 6.4 * mDurMult);
          if (slowPits.length > 0) slowPits[slowPits.length - 1].isNightmarePurple = true;
          for (var cei = 0; cei < 8; cei++) {
            var cea = (TWO_PI / 8) * cei;
            var cep = spawnEnemyProjectile(boss.x, boss.y, Math.cos(cea) * 330, Math.sin(cea) * 330, 34, 10, '#C084FC', false, 0, 'cow_rock', 540);
            cep.isNightmarePurple = true;
            tagHazardSource(cep, boss, '强化环形裂石');
          }
        }
        if (boss.bouncesLeft > 0) {
          boss.bouncesLeft--;
          var bdx = player.x - boss.x;
          var bdy = player.y - boss.y;
          var bd = Math.hypot(bdx, bdy) || 1;
          boss.bounceDirX = bdx / bd;
          boss.bounceDirY = bdy / bd;
          boss.state = 'belly_windup';
          boss.stateTimer = 0.46;
          var reboundLen = boss.activeMoveSkill === 'cow_charge' ? (boss.activeMoveEmpowered ? 610 : 510) : 360;
          spawnLineTelegraph(boss.x, boss.y, Math.atan2(bdy, bdx), reboundLen, boss.radius * 1.65, 0.46);
        } else {
          boss.state = 'chase';
          boss.activeMoveSkill = '';
          boss.activeMoveEmpowered = false;
          boss.horseDashRageMult = 1;
        }
      }
      return;
    }

    // 2) 移动动作 B：【猛虎扑杀】蓄力与高空飞扑重砸（落地自动挂载紫毒沼泽 + 紫色王字波）
    if (boss.state === 'leap_windup') {
      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) {
        boss.state = 'leap';
        boss.stateTimer = boss.leapDuration || 0.58;
      }
      return;
    }

    if (boss.state === 'leap') {
      boss.stateTimer -= dt;
      var lProg = clamp(1 - boss.stateTimer / Math.max(0.05, boss.leapDuration || 0.58), 0, 1);
      boss.x = boss.leapStartX + (boss.leapTargetX - boss.leapStartX) * lProg;
      boss.y = boss.leapStartY + (boss.leapTargetY - boss.leapStartY) * lProg;
      boss.jumpHeight = Math.sin(lProg * Math.PI) * 115;
      if (boss.stateTimer <= 0) {
        boss.jumpHeight = 0;
        var wasEmpLeap = !!boss.activeMoveEmpowered;
        boss.state = 'chase';
        boss.activeMoveSkill = '';
        boss.activeMoveEmpowered = false;
        var slamRad = pCfg.jumpSlamRadius || 175;
        var lOwner = getEnemyKillerName(boss) || '大笑奶蛙';
        if (W) {
          W.resolveObstacleCollision(boss, boss.radius * 0.85);
          W.spawnRing(boss.x, boss.y, slamRad, '#A855F7', 7, 0.42);
          W.spawnBurst(boss.x, boss.y, 14, '#C084FC', 180, 'dot');
        }
        spawnVenomSwamp(boss.x, boss.y, Math.round(slamRad * 0.72), 5.2, Math.round((pCfg.jumpDamage || 72) * 0.50), lOwner, '虎跃紫毒沼泽', wasEmpLeap || (boss.zodiacAbsorbStacks || 0) >= 6, boss);
        var landAim = Math.atan2(player.y - boss.y, player.x - boss.x);
        var kwAngles = wasEmpLeap ? [-0.66, -0.36, 0, 0.36, 0.66] : [-0.66, 0, 0.66];
        var kwDmg = Math.round((boss.phase === 2 ? 48 : 38) * (boss.zodiacAbsorbDmgMult || 1) * (wasEmpLeap ? 1.22 : 1));
        for (var kwi = 0; kwi < kwAngles.length; kwi++) {
          spawnKingWave(boss.x, boss.y, landAim + kwAngles[kwi], kwDmg, lOwner, wasEmpLeap ? '强化紫王波' : '紫王冲击');
          if (kingWaves.length > 0) kingWaves[kingWaves.length - 1].isNightmarePurple = true;
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(9);
        if (Math.hypot(player.x - boss.x, player.y - boss.y) <= slamRad + player.radius * 0.75) {
          if (global.NaiwaSkills) global.NaiwaSkills.damagePlayer(pCfg.jumpDamage || 60, boss.x, boss.y, enemies, makeDamageOpts(lOwner, '虎跃重砸'));
        }
      }
      return;
    }

    // 3) 移动动作 C：二阶段专属【笑到肚子疼大吸力漩涡】
    if (boss.state === 'vortex') {
      boss.stateTimer -= dt;
      boss.laughTimer = 1.0;
      if (boss.stateTimer <= 0) {
        boss.state = 'chase';
        boss.activeMoveSkill = '';
        if (callbacks.onScreenShake) callbacks.onScreenShake(10);
        spawnFinalLaughWave(boss, pCfg.laughWaveSpeed * 1.05, pCfg.laughWaveMaxRadius, pCfg.laughWaveDamage, 12);
      }
      return;
    }

    // 触发二阶段大吸力漩涡
    if (boss.phase === 2) {
      boss.timers.vortex -= dt;
      if (boss.timers.vortex <= 0 && dist < 560) {
        boss.timers.vortex = pCfg.vortexCooldown || 7.2;
        boss.state = 'vortex';
        boss.activeMoveSkill = 'vortex';
        boss.stateTimer = pCfg.vortexDuration || 2.4;
        spawnLaughVortex(boss, boss.stateTimer, pCfg.vortexRadius || 520, pCfg.vortexPullStrength || 185);
        if (callbacks.onScreenShake) callbacks.onScreenShake(8);
        return;
      }
    }

    // 常规压迫追击移动（疯狂大笑状态移速大幅飙升）
    var ratStepMult = (boss.ratStepTimer || 0) > 0 ? 1.38 : 1.0;
    var spd = pCfg.speed * slowMult * crazySpeedMult * ratStepMult;
    boss.vx = dirX * spd;
    boss.vy = dirY * spd;
    boss.x += (boss.vx + boss.kbVx) * dt;
    boss.y += (boss.vy + boss.kbVy) * dt;
    if (W) {
      W.resolveObstacleCollision(boss, boss.radius * 0.85);
      W.cutGrassInCircle(boss.x, boss.y, boss.radius, elapsedSec);
    }
  }

  /* ========================================================================
     7.5 中期大 Boss「奶鸽」双阶段 AI、高血量奶蛋与 Q 版篮球鸡仔逻辑
     ======================================================================== */
  function updateNaigeEgg(egg, dt) {
    if (egg.hatchTimer > 0) {
      egg.hatchTimer -= dt;
      if (egg.hatchTimer <= 0) {
        var chick = spawnBasketballChick(egg.x, egg.y, !!egg.isNaichongSummon);
        if (chick) egg.dead = true;
        else egg.hatchTimer = 0.4;
      }
    }
  }

  function updateBasketballChick(chick, dt, player) {
    if (chick.throwAnimTimer > 0) chick.throwAnimTimer = Math.max(0, chick.throwAnimTimer - dt);
    var dx = player.x - chick.x;
    var dy = player.y - chick.y;
    var dist = Math.hypot(dx, dy) || 1;
    chick.facing = dx < 0 ? -1 : 1;
    var slowMult = enemySlowFactor(chick, 1) * enemySpeedBuff(chick);

    var mCfgPre = getCfg().MID_BOSS_NAIGE || {};
    var cCfgPre = mCfgPre.chick || {};
    var keepDist = cCfgPre.keepDist != null ? cCfgPre.keepDist : 245;
    var throwRange = cCfgPre.throwRange != null ? cCfgPre.throwRange : 720;
    // 滑稽弹跳趋近至中远程投篮射程 (~245px)
    if (dist > keepDist) {
      var spd = chick.speed * slowMult;
      chick.vx = (dx / dist) * spd;
      chick.vy = (dy / dist) * spd;
    } else {
      var sideSign = (chick.uid % 2 === 0) ? 1 : -1;
      var strafeSpd = chick.speed * 0.55 * slowMult;
      chick.vx = (-dy / dist) * strafeSpd * sideSign;
      chick.vy = (dx / dist) * strafeSpd * sideSign;
    }
    chick.x += (chick.vx + chick.kbVx) * dt;
    chick.y += (chick.vy + chick.kbVy) * dt;
    if (global.NaiwaWorld) global.NaiwaWorld.resolveObstacleCollision(chick, chick.radius);

    chick.throwTimer -= dt;
    if (chick.throwTimer <= 0 && dist < throwRange) {
      var mCfg = mCfgPre;
      var cCfg = cCfgPre;
      chick.throwTimer = randRange(cCfg.throwCooldownMin || 2.2, cCfg.throwCooldownMax || 2.8);
      if (countActiveProjectilesByKind('basketball') < (cCfg.maxConcurrentBalls || 6)) {
        chick.throwAnimTimer = 0.28;
        var originX = chick.x + chick.facing * 12;
        var originY = chick.y - 6;
        var ball = spawnArcingProjectile(originX, originY, player.x, player.y,
          cCfg.ballSpeed, cCfg.ballDamage, cCfg.ballRadius, '#F97316', 'basketball', 76);
        tagHazardSource(ball, chick, '篮球砸击');
    ball.slowDuration = cCfg.ballSlowDuration;
        ball.slowFactor = cCfg.ballSlowFactor;
      }
    }
  }

  function updateMidBossNaige(boss, dt, player, elapsedSec) {
    var cfg = boss.cfg || getCfg().MID_BOSS_NAIGE || {};
    var pCfg = boss.phase === 2 ? (cfg.phase2 || {}) : (cfg.phase1 || {});
    var eCfg = cfg.egg || {};
    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;

    if (boss.castPoseTimer > 0) boss.castPoseTimer = Math.max(0, boss.castPoseTimer - dt);

    if (boss.dropInTimer > 0) {
      boss.dropInTimer = Math.max(0, boss.dropInTimer - dt);
      var dFrac = boss.dropInTimer / Math.max(0.1, boss.dropInDur || 1.0);
      boss.jumpHeight = 520 * Math.pow(dFrac, 2.1);
      boss.vx = 0;
      boss.vy = 0;
      boss.invulnerable = true;
      if (boss.dropInTimer <= 0) {
        boss.jumpHeight = 0;
        boss.invulnerable = false;
        if (W) {
          W.spawnRing(boss.x, boss.y, 190, '#FEF08A', 8, 0.48);
          W.spawnBurst(boss.x, boss.y, 18, '#FFFBEB', 190, 'dot');
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(8);
      }
      return;
    }

    if (boss.phase2TransitionTimer > 0) {
      var dur = cfg.phase2TransitionDur || 0.55;
      boss.phase2TransitionTimer = Math.max(0, boss.phase2TransitionTimer - dt);
      var prog = 1 - boss.phase2TransitionTimer / Math.max(0.05, dur);
      var sR = boss.baseRadius || 54;
      var eR = boss.targetRadius || 62;
      boss.radius = sR + (eR - sR) * prog;
      boss.vx = 0;
      boss.vy = 0;
      return;
    } else if (boss.targetRadius && boss.radius !== boss.targetRadius) {
      boss.radius = boss.targetRadius;
    }

    var dx = player.x - boss.x;
    var dy = player.y - boss.y;
    var dist = Math.hypot(dx, dy) || 1;
    var dirX = dx / dist;
    var dirY = dy / dist;
    var aimAngle = Math.atan2(dy, dx);
    boss.facing = dx < 0 ? -1 : 1;
    var slowMult = enemySlowFactor(boss, 0.5);

    // 1) 边打边生奶蛋（一阶段慢速不孵化；二阶段加快产蛋，并在 3.6 秒后孵化）
    boss.timers.egg -= dt;
    if (boss.timers.egg <= 0) {
      if (boss.phase === 1) {
        boss.timers.egg = randRange(eCfg.phase1IntervalMin || 4.5, eCfg.phase1IntervalMax || 5.5);
        var eggN = Math.random() < 0.45 ? (eCfg.phase1CountMax || 2) : (eCfg.phase1CountMin || 1);
        for (var ei = 0; ei < eggN; ei++) spawnNaigeEgg(boss.x, boss.y, false, !!boss.isNaichongSummon);
      } else {
        boss.timers.egg = randRange(eCfg.phase2IntervalMin, eCfg.phase2IntervalMax);
        spawnNaigeEgg(boss.x, boss.y, true, !!boss.isNaichongSummon);
      }
    }

    // 2) 羽刃扇射（两阶段通用，遵守 <= 4 弹限制）
    boss.timers.feather -= dt;
    if (boss.timers.feather <= 0 && boss.state === 'chase' && dist < 680) {
      boss.timers.feather = pCfg.featherCooldown || 3.4;
      boss.castPoseTimer = 0.45;
      var fc = capNonFinalProjectiles(pCfg.featherCount || 4, 'zodiac');
      var fSpd = pCfg.featherSpeed || 320;
      var fDmg = pCfg.featherDamage || 25;
      for (var fi = 0; fi < fc; fi++) {
        var fa = nightmareFanAngle(aimAngle, fi, fc, ((pCfg.featherCount || 4) - 1) * 0.22);
        tagHazardSource(spawnEnemyProjectile(boss.x, boss.y, Math.cos(fa) * fSpd, Math.sin(fa) * fSpd, fDmg, 9, '#FEF08A', false, 0, 'feather'), boss, '圣羽飞刃');
      }
    }

    // 3) 一阶段：肥鸽俯冲撞击 + 终点产蛋
    if (boss.phase === 1) {
      if (boss.state === 'dive_windup') {
        boss.stateTimer -= dt;
        if (boss.stateTimer <= 0) {
          boss.state = 'dive';
          boss.stateTimer = pCfg.diveDuration || 0.72;
          boss.diveDrTimer = boss.stateTimer + 0.08;
          boss.diveDamageReduction = pCfg.diveDamageReduction != null ? pCfg.diveDamageReduction : 0.35;
        }
        return;
      }
      if (boss.state === 'dive') {
        boss.stateTimer -= dt;
        var dSpd = (pCfg.diveSpeed || 430) * slowMult;
        boss.vx = boss.actionDirX * dSpd;
        boss.vy = boss.actionDirY * dSpd;
        boss.x += boss.vx * dt;
        boss.y += boss.vy * dt;
        if (W) {
          W.resolveObstacleCollision(boss, boss.radius * 0.86);
          W.cutGrassInCircle(boss.x, boss.y, boss.radius, elapsedSec);
        }
        if (boss.stateTimer <= 0) {
          boss.state = 'chase';
          spawnNaigeEgg(boss.x, boss.y, false, !!boss.isNaichongSummon);
          if (W) W.spawnRing(boss.x, boss.y, 130, '#FACC15', 5, 0.34);
        }
        return;
      }
      boss.timers.dive -= dt;
      if (boss.timers.dive <= 0 && dist < 560) {
        boss.timers.dive = pCfg.diveCooldown || 6.2;
        boss.actionDirX = dirX;
        boss.actionDirY = dirY;
        boss.state = 'dive_windup';
        boss.stateTimer = pCfg.diveWindup || 0.72;
        spawnLineTelegraph(boss.x, boss.y, aimAngle, 340, boss.radius * 1.5, boss.stateTimer);
        return;
      }
    } else {
      // 4) 二阶段：圣翼裁决蓄力状态
      if (boss.state === 'ult_windup') {
        boss.stateTimer -= dt;
        boss.castPoseTimer = Math.max(boss.castPoseTimer, 0.3);
        boss.vx = 0;
        boss.vy = 0;
        if (boss.stateTimer <= 0) {
          boss.state = 'chase';
          var pCount = pCfg.ultPillarCount || 6;
          var pRad = pCfg.ultPillarRadius || 72;
          var pDmg = pCfg.ultPillarDamage || 36;
          for (var uk = 0; uk < pCount; uk++) {
            var uAng = (TWO_PI / pCount) * uk + randRange(-0.2, 0.2);
            var uDist = uk === 0 ? 48 : randRange(125, 265);
            var ux = player.x + Math.cos(uAng) * uDist;
            var uy = player.y + Math.sin(uAng) * uDist;
            (function (tx, ty, rad, dmg) {
              spawnCircleTelegraph(tx, ty, rad, 0.78, function () {
                if (W) {
                  W.spawnRing(tx, ty, rad, '#A855F7', 7, 0.38);
                  W.spawnRing(tx, ty, rad * 0.72, '#FEF08A', 5, 0.32);
                  W.spawnBurst(tx, ty, 7, '#E879F9', 155, 'dot');
                  W.spawnBurst(tx, ty, 6, '#FEF08A', 135, 'dot');
                }
                if (Math.hypot(player.x - tx, player.y - ty) <= rad + player.radius * 0.7) {
                  if (global.NaiwaSkills) global.NaiwaSkills.damagePlayer(dmg, tx, ty, enemies, makeDamageOpts(getEnemyKillerName(boss) || '奶鸽', '圣羽天罚', { isBeam: true }));
                }
              });
            })(ux, uy, pRad, pDmg);
          }
          spawnSonicWave(boss.x, boss.y, 310, pCfg.ultCrossWaveRadius || 380, pCfg.ultCrossWaveDamage || 16, false, 10, true, { owner: boss, ownerName: getEnemyKillerName(boss) || '奶鸽', skillName: '圣羽十字波' });
          if (callbacks.onScreenShake) callbacks.onScreenShake(8);
        }
        return;
      }

      // 圣羽治疗光圈（释放触发「鸡！」音效，单次强自疗 ~18%，累计硬上限 50% 最大生命；上限后仍照常奶鸡仔和小怪）
      boss.timers.heal -= dt;
      if (boss.timers.heal <= 0) {
        boss.timers.heal = pCfg.healCooldown || 12.0;
        boss.castPoseTimer = 1.2;
        if (A && A.playNaigeJi) A.playNaigeJi();
        var hDur = pCfg.healDuration || 3.8;
        var maxSelfHealCap = boss.maxSelfHeal != null ? boss.maxSelfHeal : (boss.maxHp * 0.5);
        var selfRemaining = Math.max(0, maxSelfHealCap - (boss.selfHealedTotal || 0));
        var perCastCap = boss.maxHp * (pCfg.healBossMaxPct != null ? pCfg.healBossMaxPct : 0.18);
        var hCap = Math.min(perCastCap, selfRemaining);
        healZones.push({
          owner: boss,
          x: boss.x,
          y: boss.y,
          radius: pCfg.healRadius || 290,
          timer: hDur,
          duration: hDur,
          bossTotalCap: perCastCap,
          bossHealRemaining: hCap,
          chickPerSec: pCfg.healChickPerSec || 180,
          minionPerSec: pCfg.healMinionPerSec || 45,
          bossFloatAccum: 0
        });
        if (W) {
          W.spawnRing(boss.x, boss.y, pCfg.healRadius || 290, '#4ADE80', 6, 0.45);
          W.spawnFloatingText(boss.x, boss.y - boss.radius - 16, '✨ 圣羽治疗光圈!', '#86EFAC', true);
        }
      }

      // 招牌技：圣翼回旋·螺旋羽幕（雷霆战机式旋转羽刃弹幕）
      var spCfg = pCfg.spiralFeathers || null;
      if (spCfg) {
        if (boss.state === 'spiral_windup') {
          boss.stateTimer -= dt;
          boss.castPoseTimer = Math.max(boss.castPoseTimer, 0.35);
          boss.vx = 0;
          boss.vy = 0;
          if (boss.stateTimer <= 0) {
            boss.state = 'spiral_cast';
            boss.stateTimer = spCfg.duration || 2.8;
            boss.spiralElapsed = 0;
            boss.spiralFireTimer = 0;
            boss.spiralReversed = false;
            boss.spiralAngle = aimAngle;
            if (W) {
              W.spawnRing(boss.x, boss.y, 188, '#A855F7', 8, 0.42);
              W.spawnRing(boss.x, boss.y, 152, '#FEF08A', 5, 0.36);
            }
          }
          return;
        }
        if (boss.state === 'spiral_cast') {
          boss.stateTimer -= dt;
          boss.spiralElapsed += dt;
          boss.castPoseTimer = 0.28;
          var spDur = spCfg.duration || 2.8;
          var revMid = !!(spCfg.reverseMid || boss.isNaichongSummon);
          if (revMid && !boss.spiralReversed && boss.spiralElapsed >= spDur * 0.5) {
            boss.spiralReversed = true;
            if (W) W.spawnRing(boss.x, boss.y, 145, spCfg.nightmarePurple ? '#C084FC' : '#FACC15', 5, 0.30);
            if (typeof spawnBasketballChick === 'function') spawnBasketballChick(boss.x + randRange(-55, 55), boss.y + randRange(-55, 55), !!boss.isNaichongSummon);
          }
          var rotDir = boss.spiralReversed ? -1 : 1;
          boss.spiralAngle += (spCfg.rotSpeed || 1.6) * rotDir * dt;
          boss.spiralFireTimer -= dt;
          if (boss.spiralFireTimer <= 0) {
            boss.spiralFireTimer = spCfg.fireInterval || 0.14;
            var armN = boss.isNaichongSummon ? Math.max(5, spCfg.arms || 5) : (spCfg.arms || 4);
            var spSpd = spCfg.speed || 345;
            var spDmg = Math.round((spCfg.damage || 24) * (boss.isNaichongSummon ? 1.15 : 1));
            var spRad = spCfg.radius || 11;
            var spWaveIdx = boss.spiralWaveIdx || 0;
            boss.spiralWaveIdx = spWaveIdx + 1;
            for (var ai = 0; ai < armN; ai++) {
              var sAng = boss.spiralAngle + (TWO_PI / armN) * ai;
              var spCol = spCfg.nightmarePurple ? (((ai + spWaveIdx) % 2 === 0) ? '#C084FC' : '#FACC15') : '#FEF08A';
              var spEp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(sAng) * spSpd, Math.sin(sAng) * spSpd, spDmg, spRad, spCol, false, 0, 'spiral_feather');
              if (spCfg.nightmarePurple) spEp.isNightmarePurple = true;
              tagHazardSource(spEp, boss, '螺旋羽幕');
            }
          }
          var spMove = (pCfg.speed || 168) * 0.38 * slowMult;
          boss.vx = dirX * spMove;
          boss.vy = dirY * spMove;
          boss.x += boss.vx * dt;
          boss.y += boss.vy * dt;
          if (W) W.resolveObstacleCollision(boss, boss.radius * 0.85);
          if (boss.stateTimer <= 0) {
            boss.state = 'chase';
          }
          return;
        }
        boss.timers.spiral = (boss.timers.spiral != null ? boss.timers.spiral : 4.2) - dt;
        if (boss.timers.spiral <= 0 && boss.state === 'chase' && dist < 820) {
          boss.timers.spiral = spCfg.cooldown || 8.6;
          boss.state = 'spiral_windup';
          boss.stateTimer = spCfg.windup || 0.60;
          boss.castPoseTimer = 1.0;
          if (A && A.playNaigeJi) A.playNaigeJi();
          if (W) {
            W.spawnRing(boss.x, boss.y, 178, '#A855F7', 7, 0.56);
            W.spawnRing(boss.x, boss.y, 146, '#FACC15', 5, 0.48);
            W.spawnFloatingText(boss.x, boss.y - boss.radius - 18, '✨ 圣翼回旋·螺旋羽幕！', '#E879F9', true);
          }
          return;
        }
      }

      // 圣翼裁决大招（释放触发「鸡！」音效，错峰冷却）
      boss.timers.ult -= dt;
      if (boss.timers.ult <= 0 && dist < 760) {
        boss.timers.ult = pCfg.ultCooldown || 15.0;
        boss.state = 'ult_windup';
        boss.stateTimer = pCfg.ultWindup || 0.90;
        boss.castPoseTimer = 1.2;
        if (A && A.playNaigeJi) A.playNaigeJi();
        if (W) W.spawnRing(boss.x, boss.y, 190, '#FFFBEB', 7, 0.45);
        return;
      }
    }

    // 常规压迫移动
    var spd = (pCfg.speed || 130) * slowMult;
    boss.vx = dirX * spd;
    boss.vy = dirY * spd;
    boss.x += (boss.vx + boss.kbVx) * dt;
    boss.y += (boss.vy + boss.kbVy) * dt;
    if (W) {
      W.resolveObstacleCollision(boss, boss.radius * 0.85);
      W.cutGrassInCircle(boss.x, boss.y, boss.radius, elapsedSec);
    }
  }

  /* ========================================================================
     7.6 终极彩蛋兄弟 Boss：「牛来」与「袋鼠」专属高规格 AI（支持大笑狂暴增益）
     ======================================================================== */
  function updateBrotherNiulai(boss, dt, player, elapsedSec) {
    var bCfg = boss.cfg || {};
    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;

    var dx = player.x - boss.x;
    var dy = player.y - boss.y;
    var dist = Math.hypot(dx, dy) || 1;
    var dirX = dx / dist;
    var dirY = dy / dist;
    boss.facing = dx < 0 ? -1 : 1;

    var frenzy = (boss.frenzyTimer || 0) > 0;
    var spdMult = enemySlowFactor(boss, 0.5) * enemySpeedBuff(boss);
    var freqMult = frenzy ? 1.30 : 1.0;
    var dmgMult = frenzy ? 1.20 : 1.0;

    if (updateEntryGrace(boss, dt)) {
      var eSpd = (bCfg.speed || 148) * spdMult * 1.18;
      boss.vx = dirX * eSpd;
      boss.vy = dirY * eSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      if (W) W.resolveObstacleCollision(boss, boss.radius * 0.85);
      return;
    }

    // 1) 「牛来冲撞 · 霸体蛮冲」
    if (boss.state === 'charge_windup') {
      boss.stateTimer -= dt;
      boss.vx = 0;
      boss.vy = 0;
      if (boss.stateTimer <= 0) {
        boss.state = 'charge';
        boss.stateTimer = bCfg.chargeDuration || 0.78;
        if (A && A.playBullRoar) A.playBullRoar();
      }
      return;
    }
    if (boss.state === 'charge') {
      boss.stateTimer -= dt;
      var cSpd = bCfg.chargeSpeed * spdMult;
      var heading = Math.atan2(boss.actionDirY, boss.actionDirX);
      var delta = Math.atan2(Math.sin(Math.atan2(dy, dx) - heading), Math.cos(Math.atan2(dy, dx) - heading));
      heading += clamp(delta, -bCfg.chargeTurnRate * dt, bCfg.chargeTurnRate * dt);
      boss.actionDirX = Math.cos(heading);
      boss.actionDirY = Math.sin(heading);
      boss.vx = boss.actionDirX * cSpd;
      boss.vy = boss.actionDirY * cSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      if (W) {
        W.resolveObstacleCollision(boss, boss.radius * 0.86);
        W.cutGrassInCircle(boss.x, boss.y, boss.radius, elapsedSec);
        if (Math.random() < dt * 22) {
          W.spawnBurst(boss.x - boss.actionDirX * 32, boss.y - boss.actionDirY * 32, 3, '#F5C669', 120, 'dot');
          W.spawnBurst(boss.x + boss.actionDirX * boss.radius, boss.y + boss.actionDirY * boss.radius, 2, '#FFF5E5', 95, 'dot');
        }
      }
      if (boss.stateTimer <= 0) {
        if (boss.comboLeft > 0) {
          boss.comboLeft--;
          var ndx = player.x - boss.x;
          var ndy = player.y - boss.y;
          var nd = Math.hypot(ndx, ndy) || 1;
          boss.actionDirX = ndx / nd;
          boss.actionDirY = ndy / nd;
          boss.state = 'charge_windup';
          boss.stateTimer = 0.45;
          spawnLineTelegraph(boss.x, boss.y, Math.atan2(ndy, ndx), cSpd * (bCfg.chargeDuration || 0.78), boss.radius * 1.55, 0.45);
        } else {
          boss.state = 'chase';
          spawnSlowPit(boss.x - boss.actionDirX * 36, boss.y - boss.actionDirY * 36, 76, 2.0);
          spawnSlowPit(boss.x + boss.actionDirX * 36, boss.y + boss.actionDirY * 36, 76, 2.0);
          if (W) W.spawnRing(boss.x, boss.y, 130, '#F59E0B', 5, 0.34);
        }
      }
      return;
    }

    // 2) 「裂地双拳砸」蓄力与错峰地震波释放
    if (boss.state === 'slam_windup') {
      boss.stateTimer -= dt;
      boss.vx = 0;
      boss.vy = 0;
      if (boss.stateTimer <= 0) {
        boss.state = 'slam_recover';
        boss.stateTimer = 0.56;
        boss.slamWavesLeft = (bCfg.slamWaves || 3) - 1;
        boss.slamWaveTimer = 0.24;
        spawnSonicWave(boss.x, boss.y, 260, bCfg.slamMaxRadius || 290, Math.round((bCfg.slamDamage || 24) * dmgMult), true, 10, true, { owner: boss, ownerName: getEnemyKillerName(boss) || '牛来', skillName: '震地猛砸' });
        if (callbacks.onScreenShake) callbacks.onScreenShake(9);
        if (W) W.spawnBurst(boss.x, boss.y + boss.radius * 0.5, 14, '#FACC15', 175, 'dot');
      }
      return;
    }
    if (boss.state === 'slam_recover') {
      boss.stateTimer -= dt;
      if (boss.slamWavesLeft > 0) {
        boss.slamWaveTimer -= dt;
        if (boss.slamWaveTimer <= 0) {
          boss.slamWavesLeft--;
          boss.slamWaveTimer = 0.24;
          spawnSonicWave(boss.x, boss.y, 280, (bCfg.slamMaxRadius || 290) + 30, Math.round((bCfg.slamDamage || 24) * dmgMult), true, 9, true, { owner: boss, ownerName: getEnemyKillerName(boss) || '牛来', skillName: '震地猛砸' });
        }
      }
      if (boss.stateTimer <= 0) {
        boss.state = 'chase';
      }
      return;
    }

    // 3) 「牛气震吼」硬直动作
    if (boss.state === 'roar') {
      boss.stateTimer -= dt;
      boss.vx = 0;
      boss.vy = 0;
      if (boss.stateTimer <= 0) boss.state = 'chase';
      return;
    }

    // 技能调度
    boss.timers.skill1 -= dt * freqMult;
    boss.timers.skill2 -= dt * freqMult;
    boss.timers.skill3 -= dt * freqMult;

    if (boss.timers.skill1 <= 0 && dist < 660) {
      boss.timers.skill1 = bCfg.chargeCooldown || 6.2;
      boss.actionDirX = dirX;
      boss.actionDirY = dirY;
      boss.comboLeft = frenzy ? 2 : 1;
      boss.state = 'charge_windup';
      boss.stateTimer = bCfg.chargeWindup || 0.75;
      spawnLineTelegraph(boss.x, boss.y, Math.atan2(dy, dx), (bCfg.chargeSpeed || 480) * (bCfg.chargeDuration || 0.78), boss.radius * 1.55, boss.stateTimer);
      return;
    }

    if (boss.timers.skill2 <= 0 && dist < 440) {
      boss.timers.skill2 = bCfg.slamCooldown || 7.4;
      boss.state = 'slam_windup';
      boss.stateTimer = bCfg.slamWindup || 0.72;
      spawnCircleTelegraph(boss.x, boss.y, bCfg.slamMaxRadius || 290, boss.stateTimer);
      return;
    }

    if (boss.timers.skill3 <= 0 && dist < 640) {
      boss.timers.skill3 = bCfg.roarCooldown || 8.6;
      boss.state = 'roar';
      boss.stateTimer = 0.55;
      if (A && A.playBullRoar) A.playBullRoar();
      if (callbacks.onScreenShake) callbacks.onScreenShake(8);
      if (W) {
        W.spawnRing(boss.x, boss.y, bCfg.roarRadius || 190, '#A855F7', 7, 0.36);
        W.spawnFloatingText(boss.x, boss.y - boss.radius - 14, '🐂 牛气震吼!', '#E879F9', true);
      }
      var aimA = Math.atan2(dy, dx);
      var baseRoarCount = bCfg.roarProjCount || 4;
      var rCount = nightmareVolleyCount(baseRoarCount);
      var rSpd = bCfg.roarProjSpeed || 255;
      var rDmg = Math.round((bCfg.roarProjDamage || 34) * dmgMult);
      for (var ri = 0; ri < rCount; ri++) {
        var ra = nightmareFanAngle(aimA, ri, rCount, (baseRoarCount - 1) * 0.25);
        var roarCol = (ri % 2 === 0) ? '#A855F7' : '#E879F9';
        var roarEp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(ra) * rSpd, Math.sin(ra) * rSpd, rDmg, 15, roarCol, false, 0, 'rock_wave');
        roarEp.isNightmarePurple = true;
        tagHazardSource(roarEp, boss, '碎岩冲击').brotherId = boss.brotherId;
      }
      return;
    }

    var spd = (bCfg.speed || 148) * spdMult;
    boss.vx = dirX * spd;
    boss.vy = dirY * spd;
    boss.x += (boss.vx + boss.kbVx) * dt;
    boss.y += (boss.vy + boss.kbVy) * dt;
    if (W) W.resolveObstacleCollision(boss, boss.radius * 0.85);
  }

  function updateBrotherDaishu(boss, dt, player, elapsedSec) {
    var bCfg = boss.cfg || {};
    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;
    var dims = (W && W.getDimensions) ? W.getDimensions() : { width: 6000, height: 6000 };

    if (boss.landingSquashTimer > 0) boss.landingSquashTimer = Math.max(0, boss.landingSquashTimer - dt);

    var dx = player.x - boss.x;
    var dy = player.y - boss.y;
    var dist = Math.hypot(dx, dy) || 1;
    var dirX = dx / dist;
    var dirY = dy / dist;
    boss.facing = dx < 0 ? -1 : 1;

    var frenzy = (boss.frenzyTimer || 0) > 0;
    var naichaSpd = (boss.naichaBuffTimer || 0) > 0 ? 1.25 : 1.0;
    var naichaDmg = (boss.naichaBuffTimer || 0) > 0 ? 1.22 : 1.0;
    var spdMult = enemySlowFactor(boss, 0.5) * enemySpeedBuff(boss) * naichaSpd;
    var freqMult = frenzy ? 1.30 : 1.0;
    var dmgMult = (frenzy ? 1.20 : 1.0) * naichaDmg;

    if (updateEntryGrace(boss, dt)) {
      var eSpd = (bCfg.speed || 162) * spdMult * 1.18;
      boss.vx = dirX * eSpd;
      boss.vy = dirY * eSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      boss.jumpHeight = Math.abs(Math.sin(boss.animPhase * 1.3)) * 28;
      if (W) W.resolveObstacleCollision(boss, boss.radius * 0.85);
      return;
    }

    boss.timers.sonic = (boss.timers.sonic != null ? boss.timers.sonic : 4.2) - dt;
    if (boss.state === 'sonic_windup') {
      boss.stateTimer -= dt;
      boss.vx = boss.vy = 0;
      if (boss.stateTimer > 0.16) {
        boss.sonicAimAngle = Math.atan2(dy, dx);
      }
      if (boss.stateTimer <= 0) {
        boss.state = 'chase';
        // 注意：不在发射时播袋鼠语音，改在追踪音波实际命中主角时触发 playKangarooVoice()
        var sSpd = bCfg.sonicSpeed || 980;
        var sDmg = bCfg.sonicDamage;
        var sRad = bCfg.sonicRadius || 16;
        var sRange = bCfg.sonicRange;
        var sAng = boss.sonicAimAngle != null ? boss.sonicAimAngle : Math.atan2(dy, dx);
        var sx = boss.x + Math.cos(sAng) * (boss.radius * 0.65);
        var sy = boss.y + Math.sin(sAng) * (boss.radius * 0.65);
        var sonicProj = spawnEnemyProjectile(
          sx, sy,
          Math.cos(sAng) * sSpd, Math.sin(sAng) * sSpd,
          sDmg, sRad, '#FFFFFF', false, 0, 'kangaroo_sonic', sRange
        );
        tagHazardSource(sonicProj, boss, '音爆追踪');
        sonicProj.type = 'kangaroo_sonic';
        sonicProj.projKind = 'kangaroo_sonic';
        sonicProj.homing = bCfg.homing !== false;
        sonicProj.homingTurnRate = bCfg.sonicHomingTurnRate != null ? bCfg.sonicHomingTurnRate : 2.8;
        sonicProj.speed = sSpd;
        sonicProj.invertControlDuration = bCfg.sonicInvertDuration;
        if (W) {
          W.spawnRing(sx, sy, 78, '#FFFFFF', 5, 0.24);
          W.spawnBurst(sx, sy, 10, '#F8FAFC', 220, 'dot');
        }
      }
      return;
    }
    if (boss.state === 'chase' && boss.timers.sonic <= 0 && dist >= 140 && dist <= bCfg.sonicCastRange) {
      boss.timers.sonic = bCfg.sonicCooldown;
      boss.state = 'sonic_windup';
      boss.stateTimer = bCfg.sonicWindup != null ? bCfg.sonicWindup : 0.45;
      boss.jumpHeight = 0;
      boss.sonicAimAngle = Math.atan2(dy, dx);
      spawnLineTelegraph(boss.x, boss.y, boss.sonicAimAngle, 520, 30, boss.stateTimer);
      if (W) W.spawnRing(boss.x, boss.y, boss.radius * 1.65, '#FFFFFF', 4, 0.35);
      return;
    }

    // 1) 「肥嘟嘟泰山三连跳」
    if (boss.state === 'hop_windup') {
      boss.stateTimer -= dt;
      boss.vx = 0;
      boss.vy = 0;
      if (boss.stateTimer <= 0) {
        boss.state = 'hop';
        boss.hopCountLeft = (bCfg.hopCount || 3) - 1;
        boss.hopStartX = boss.x;
        boss.hopStartY = boss.y;
        boss.hopTargetX = clamp(player.x + (player.vx || 0) * 0.25, 110, (dims.width || 6000) - 110);
        boss.hopTargetY = clamp(player.y + (player.vy || 0) * 0.25, 110, (dims.height || 6000) - 110);
        boss.hopDuration = frenzy ? (bCfg.hopFrenzyDuration || 0.44) : (bCfg.hopDuration || 0.56);
        boss.stateTimer = boss.hopDuration;
        if (A && A.playBoingJump) A.playBoingJump();
        spawnCircleTelegraph(boss.hopTargetX, boss.hopTargetY, bCfg.hopLandingRadius || 112, boss.hopDuration);
      }
      return;
    }
    if (boss.state === 'hop') {
      boss.stateTimer -= dt * enemySpeedBuff(boss);
      var hProg = clamp(1 - boss.stateTimer / Math.max(0.05, boss.hopDuration || 0.56), 0, 1);
      boss.x = boss.hopStartX + (boss.hopTargetX - boss.hopStartX) * hProg;
      boss.y = boss.hopStartY + (boss.hopTargetY - boss.hopStartY) * hProg;
      boss.jumpHeight = Math.sin(hProg * Math.PI) * (bCfg.hopHeight || 135);

      if (boss.stateTimer <= 0) {
        boss.jumpHeight = 0;
        boss.landingSquashTimer = 0.24;
        var lRad = bCfg.hopLandingRadius || 112;
        var lDmg = Math.round((bCfg.hopDamage || 32) * dmgMult);
        if (W) {
          W.resolveObstacleCollision(boss, boss.radius * 0.85);
          W.spawnRing(boss.x, boss.y, lRad, frenzy ? '#A855F7' : '#C084FC', 6, 0.34);
          W.spawnBurst(boss.x, boss.y, 10, '#E879F9', 145, 'dot');
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(7);
        if (Math.hypot(player.x - boss.x, player.y - boss.y) <= lRad + player.radius * 0.75) {
          if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer(lDmg, boss.x, boss.y, enemies, makeDamageOpts(getEnemyKillerName(boss) || '袋鼠', '重踏落地'))) {
            applyBrotherHitSlow(player, boss.brotherId);
          }
        }
        if (frenzy) {
          var pCount = nightmareVolleyCount(bCfg.hopFrenzyPuffCount || 3);
          var pSpd = bCfg.hopFrenzyPuffSpeed || 235;
          var pDmg = Math.round((bCfg.hopFrenzyPuffDamage || 22) * dmgMult);
          var baseP = Math.atan2(player.y - boss.y, player.x - boss.x);
          for (var pi = 0; pi < pCount; pi++) {
            var pa = baseP + (TWO_PI / pCount) * pi;
            var puffCol = (pi % 2 === 0) ? '#A855F7' : '#E879F9';
            var puffEp = spawnEnemyProjectile(boss.x, boss.y, Math.cos(pa) * pSpd, Math.sin(pa) * pSpd, pDmg, 11, puffCol, false, 0, 'air_puff');
            puffEp.isNightmarePurple = true;
            tagHazardSource(puffEp, boss, '气浪弹').brotherId = boss.brotherId;
          }
        }

        if (boss.hopCountLeft > 0) {
          boss.hopCountLeft--;
          boss.hopStartX = boss.x;
          boss.hopStartY = boss.y;
          boss.hopTargetX = clamp(player.x + (player.vx || 0) * 0.22, 110, (dims.width || 6000) - 110);
          boss.hopTargetY = clamp(player.y + (player.vy || 0) * 0.22, 110, (dims.height || 6000) - 110);
          boss.hopDuration = frenzy ? (bCfg.hopFrenzyDuration || 0.44) : (bCfg.hopDuration || 0.56);
          boss.stateTimer = boss.hopDuration;
          if (A && A.playBoingJump) A.playBoingJump();
          spawnCircleTelegraph(boss.hopTargetX, boss.hopTargetY, lRad, boss.hopDuration);
        } else {
          boss.state = 'chase';
        }
      }
      return;
    }

    // 2) 「大尾巴旋风扫」
    if (boss.state === 'tail_windup') {
      boss.stateTimer -= dt;
      boss.vx = 0;
      boss.vy = 0;
      if (boss.stateTimer <= 0) {
        boss.state = 'tail_spin';
        boss.stateTimer = 0.36;
        var tDmg = Math.round((bCfg.tailBladeDamage || 34) * dmgMult);
        var aimT = Math.atan2(dy, dx);
        var tbSpd = bCfg.tailBladeSpeed || 330;
        var tbAngles = boss.hp <= boss.maxHp * 0.5 ? [aimT - 0.31, aimT + 0.31] : [aimT];
        for (var tbi = 0; tbi < tbAngles.length; tbi++) {
          tagHazardSource(spawnEnemyProjectile(boss.x, boss.y, Math.cos(tbAngles[tbi]) * tbSpd, Math.sin(tbAngles[tbi]) * tbSpd, tDmg, 18, '#FACC15', false, 0, 'tail_blade'), boss, '尾刃斩').brotherId = boss.brotherId;
        }
        var tRange = bCfg.tailRange || 175;
        if (W) W.spawnRing(boss.x, boss.y, tRange, '#FACC15', 5, 0.30);
        if (dist <= tRange + player.radius && global.NaiwaSkills) {
          if (global.NaiwaSkills.damagePlayer(tDmg, boss.x, boss.y, enemies, makeDamageOpts(getEnemyKillerName(boss) || '袋鼠', '旋尾横扫'))) {
            applyBrotherHitSlow(player, boss.brotherId);
          }
          if (!(player.rootTimer > 0)) {
            player.x += dirX * 42;
            player.y += dirY * 42;
          }
        }
      }
      return;
    }
    if (boss.state === 'tail_spin') {
      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) boss.state = 'chase';
      return;
    }

    // 3) 「胖肚弹反突进」
    if (boss.state === 'slide_windup') {
      boss.stateTimer -= dt;
      boss.vx = 0;
      boss.vy = 0;
      if (boss.stateTimer <= 0) {
        boss.state = 'slide';
        boss.stateTimer = bCfg.bellySlideDur || 0.46;
      }
      return;
    }
    if (boss.state === 'slide') {
      boss.stateTimer -= dt;
      var slSpd = (bCfg.bellySlideSpeed || 440) * spdMult;
      boss.vx = boss.actionDirX * slSpd;
      boss.vy = boss.actionDirY * slSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      if (W) W.resolveObstacleCollision(boss, boss.radius * 0.85);
      if (boss.stateTimer <= 0) {
        boss.state = 'slide_wobble';
        boss.stateTimer = bCfg.bellyRecoveryDur || 0.38;
        boss.landingSquashTimer = 0.36;
        if (W) W.spawnRing(boss.x, boss.y, 105, '#FEF08A', 4, 0.28);
      }
      return;
    }
    if (boss.state === 'slide_wobble') {
      boss.stateTimer -= dt;
      boss.vx = 0;
      boss.vy = 0;
      if (boss.stateTimer <= 0) boss.state = 'chase';
      return;
    }

    boss.timers.skill1 -= dt * freqMult;
    boss.timers.skill2 -= dt * freqMult;
    boss.timers.skill3 -= dt * freqMult;

    if (boss.timers.skill1 <= 0 && dist < 680) {
      boss.timers.skill1 = bCfg.hopCooldown || 6.6;
      boss.state = 'hop_windup';
      boss.stateTimer = bCfg.hopWindup || 0.60;
      return;
    }
    if (boss.timers.skill2 <= 0 && dist < 440) {
      boss.timers.skill2 = bCfg.tailCooldown || 7.0;
      boss.state = 'tail_windup';
      boss.stateTimer = bCfg.tailWindup || 0.52;
      spawnCircleTelegraph(boss.x, boss.y, bCfg.tailRange || 175, boss.stateTimer);
      return;
    }
    if (boss.timers.skill3 <= 0 && dist < 520) {
      boss.timers.skill3 = bCfg.bellySlideCooldown || 6.2;
      boss.actionDirX = dirX;
      boss.actionDirY = dirY;
      boss.state = 'slide_windup';
      boss.stateTimer = bCfg.bellySlideWindup || 0.48;
      spawnLineTelegraph(boss.x, boss.y, Math.atan2(dy, dx), (bCfg.bellySlideSpeed || 440) * (bCfg.bellySlideDur || 0.46), boss.radius * 1.45, boss.stateTimer);
      return;
    }

    boss.jumpHeight = Math.abs(Math.sin(boss.animPhase * 1.25)) * 18;
    var spd = (bCfg.speed || 162) * spdMult;
    boss.vx = dirX * spd;
    boss.vy = dirY * spd;
    boss.x += (boss.vx + boss.kbVx) * dt;
    boss.y += (boss.vy + boss.kbVy) * dt;
    if (W) W.resolveObstacleCollision(boss, boss.radius * 0.85);
  }

  /* ========================================================================
     8. 普通小兵 AI 与互相分离推力（含投掷怪远程毒弹、自爆蜂/狂笑自爆小蛙爆炸）
     ======================================================================== */
  function explodeFroglingOrBee(mob, player, elapsedSec) {
    if (mob.dead) return;
    mob.dead = true;
    var rad = mob.explodeRadius || 66;
    var W = global.NaiwaWorld;
    if (W) {
      W.spawnRing(mob.x, mob.y, rad, '#FF6B4A', 5, 0.32);
      W.spawnBurst(mob.x, mob.y, 10, '#FACC15', 165, 'dot');
      W.cutGrassInCircle(mob.x, mob.y, rad, elapsedSec);
    }
    if (Math.hypot(player.x - mob.x, player.y - mob.y) <= rad + player.radius * 0.75) {
      if (global.NaiwaSkills) global.NaiwaSkills.damagePlayer(mob.damage, mob.x, mob.y, enemies, makeDamageOpts(getEnemyKillerName(mob) || '狂笑自爆小蛙', '狂笑自爆'));
    }
    var dounaiList = getDounaiTargetsForHostileHit();
    for (var di = 0; di < dounaiList.length; di++) {
      var dtarg = dounaiList[di];
      if (Math.hypot(dtarg.x - mob.x, dtarg.y - mob.y) <= rad + (dtarg.radius || 33) * 0.85) {
        hitNeutralOrAllyDounai(dtarg, mob.damage, mob.x, mob.y, player);
      }
    }
  }

  function updateMinion(mob, dt, player, elapsedSec) {
    var dx = player.x - mob.x;
    var dy = player.y - mob.y;
    var dist = Math.hypot(dx, dy) || 1;
    var naichaSpd = (mob.naichaBuffTimer || 0) > 0 ? 1.25 : 1.0;
    var naichaDmg = (mob.naichaBuffTimer || 0) > 0 ? 1.22 : 1.0;
    var slowMult = enemySlowFactor(mob, 1) * enemySpeedBuff(mob) * naichaSpd;
    var freqMult = (mob.frenzyTimer || 0) > 0 ? 1.30 : 1.0;

    // 冲刺型小怪（milk_rat / cape_general）周期性短促冲锋加速
    var dashMult = 1.0;
    if (mob.dashBurst) {
      if (mob.dashActiveTimer > 0) {
        mob.dashActiveTimer = Math.max(0, mob.dashActiveTimer - dt);
        dashMult = 1.38;
      } else {
        mob.dashTimer -= dt * freqMult;
        if (mob.dashTimer <= 0 && dist < 480) {
          mob.dashActiveTimer = 0.42;
          mob.dashTimer = randRange(2.4, 3.4);
        }
      }
    }

    var spd = mob.speed * slowMult * dashMult;
    mob.vx = (dx / dist) * spd;
    mob.vy = (dy / dist) * spd;
    mob.facing = mob.vx < -2 ? -1 : 1;

    mob.x += (mob.vx + mob.kbVx) * dt;
    mob.y += (mob.vy + mob.kbVy) * dt;

    // 远程型小怪（bubble_fish 吐单发泡泡 / shadow_mage 发射紫光法球 / mantis 绿刺）
    if (mob.rangedType && dist > 145 && dist < (mob.rangedRange || 360)) {
      mob.attackCd -= dt * freqMult;
      if (mob.attackCd <= 0) {
        mob.attackCd = randRange(mob.rangedCooldown || 2.8, (mob.rangedCooldown || 2.8) + 1.1);
        var pSpd = mob.rangedSpeed || 200;
        var pColor = mob.rangedType === 'shadow_orb' ? '#C084FC' : '#7DD3FC';
        var pRadius = mob.rangedType === 'shadow_orb' ? 7.5 : 8;
        tagHazardSource(spawnEnemyProjectile(mob.x, mob.y, (dx / dist) * pSpd, (dy / dist) * pSpd, mob.damage * 0.85 * ((mob.frenzyTimer || 0) > 0 ? 1.2 : 1.0) * naichaDmg, pRadius, pColor, false), mob, mob.rangedType === 'shadow_orb' ? '暗影球' : '泡泡弹');
      }
    } else if (mob.typeId === 'mantis' && dist > 160 && dist < 440) {
      mob.attackCd -= dt * freqMult;
      if (mob.attackCd <= 0) {
        mob.attackCd = randRange(3.2, 4.6);
        tagHazardSource(spawnEnemyProjectile(mob.x, mob.y, (dx / dist) * 215, (dy / dist) * 215, mob.damage * 0.85 * ((mob.frenzyTimer || 0) > 0 ? 1.2 : 1.0) * naichaDmg, 6, '#A3E635', false), mob, '毒针');
      }
    }

    // 吸魂奶鼠：5s 未清回冲大笑奶蛙化盾
    if (mob.ratShieldOwner && !mob.ratShieldOwner.dead && mob.ratReturnTimer > 0) {
      mob.ratReturnTimer -= dt;
      if (mob.ratReturnTimer <= 0) {
        var rOwner = mob.ratShieldOwner;
        if (rOwner.milkArmor) {
          if (rOwner.milkArmor.active && rOwner.milkArmor.hp > 0) {
            rOwner.milkArmor.hp = Math.min(rOwner.milkArmor.maxHp, rOwner.milkArmor.hp + Math.round(rOwner.milkArmor.maxHp * 0.04));
          } else {
            rOwner.milkArmor.regenTimer = Math.max(0, (rOwner.milkArmor.regenTimer || 0) - 3.5);
          }
        }
        rOwner.rollDrTimer = Math.max(rOwner.rollDrTimer || 0, 0.9);
        rOwner.rollDamageReduction = Math.max(rOwner.rollDamageReduction || 0, 0.45);
        if (global.NaiwaWorld) {
          global.NaiwaWorld.spawnRing(rOwner.x, rOwner.y, (rOwner.radius || 96) * 1.85, '#C084FC', 6, 0.34);
          global.NaiwaWorld.spawnFloatingText(rOwner.x, rOwner.y - (rOwner.radius || 96) - 16, '🐭 鼠影回冲化盾！', '#E879F9', false);
        }
        mob.dead = true;
        return;
      }
    }

    // 二阶段狂笑自爆小蛙：贴近或倒计时结束立即自爆！
    if (mob.isLaughFrogling) {
      mob.fuseTimer -= dt;
      if (dist <= mob.radius + player.radius + 14 || mob.fuseTimer <= 0) {
        explodeFroglingOrBee(mob, player, elapsedSec);
        return;
      }
    }

    // 距离过远的普通小兵自动回收重刷在前方（带 neverDespawn 的 Boss 绝不销毁）
    if (!mob.isLaughFrogling && !mob.neverDespawn && dist > 1450) {
      mob.dead = true;
      return;
    }

    if (global.NaiwaWorld) {
      global.NaiwaWorld.resolveObstacleCollision(mob, mob.radius);
    }
  }

  /* ========================================================================
     8.5 隐藏禁忌终极 Boss「奶虫」14 节超长链式 AI + 9 大原创技能 + 小奶毒虫 + 中立召唤
     ======================================================================== */
  function clearNaichongHazards() {
    electricBeams.length = 0;
    milkWebs.length = 0;
    moltMines.length = 0;
    moltCrossBlasts.length = 0;
    chaosVortices.length = 0;
    burrowTrails.length = 0;
    shrinkingCages.length = 0;
    naichongStompQueues.length = 0;
    naichongMineDrops.length = 0;
    abyssRifts.length = 0;
  }

  function clearBossHazardPuddlesByKind(kind) {
    for (var i = bossHazardPuddles.length - 1; i >= 0; i--) {
      if (!kind || (bossHazardPuddles[i] && bossHazardPuddles[i].kind === kind)) {
        bossHazardPuddles.splice(i, 1);
      }
    }
  }

  function tryDropBossHazardPuddle(x, y, radius, kind, maxCount, minSpacing, ownerName) {
    var minSpSq = (minSpacing || 55) * (minSpacing || 55);
    var count = 0;
    var oldestIdx = -1;
    for (var i = 0; i < bossHazardPuddles.length; i++) {
      var p = bossHazardPuddles[i];
      if (!p || p.kind !== kind) continue;
      count++;
      if (oldestIdx < 0) oldestIdx = i;
      var dx = p.x - x;
      var dy = p.y - y;
      if (dx * dx + dy * dy < minSpSq) {
        return false;
      }
    }
    if (count >= maxCount && oldestIdx >= 0) {
      bossHazardPuddles.splice(oldestIdx, 1);
    }
    bossHazardPuddles.push({
      ownerName: ownerName || '',
      x: x,
      y: y,
      radius: radius,
      kind: kind,
      age: 0
    });
    return true;
  }

  function updateNaiwaPermanentFart(boss, dt) {
    if (!boss || boss.dead) return;
    naiwaActiveCombatTime += dt;
    if (naiwaActiveCombatTime < 180.0) return;
    if (!naiwaFartEnrageNotified) {
      naiwaFartEnrageNotified = true;
      if (callbacks.onAlert) {
        callbacks.onAlert(
          '☠️ 3 分钟毒屁警戒',
          '大笑奶蛙激战超 3 分钟 · 脚下开始遗留永久毒屁！',
          '毒屁持续存在直至三兄弟全灭，踩踏造成 8% 最大生命伤害与 0.65× 减速！',
          'rage'
        );
      }
    }
    naiwaFartDropTimer -= dt;
    if (naiwaFartDropTimer <= 0) {
      if (tryDropBossHazardPuddle(boss.x, boss.y, 115, 'naiwa_fart', 120, 55, getEnemyKillerName(boss) || '大笑奶蛙')) {
        naiwaFartDropTimer = 1.6;
      } else {
        naiwaFartDropTimer = 0.2;
      }
    }
  }

  function updateNaichongPermanentSlime(boss, dt) {
    if (!boss || boss.dead) return;
    naichongActiveCombatTime += dt;
    if (naichongActiveCombatTime < 180.0) return;
    if (!naichongSlimeEnrageNotified) {
      naichongSlimeEnrageNotified = true;
      if (callbacks.onAlert) {
        callbacks.onAlert(
          '☠️ 3 分钟毒液警戒',
          '奶虫跨阶段激战超 3 分钟 · 沿途留下永久腐蚀毒液！',
          '毒液持续存在直至奶虫二阶段彻底陨落，踩踏造成 10% 最大生命伤害与 0.58× 减速！',
          'phase2_crimson'
        );
      }
    }
    if (boss.burrowState === 'underground') return;
    naichongSlimeDropTimer -= dt;
    if (naichongSlimeDropTimer <= 0) {
      if (tryDropBossHazardPuddle(boss.x, boss.y, 120, 'naichong_slime', 120, 55, getEnemyKillerName(boss) || '奶虫')) {
        naichongSlimeDropTimer = 1.4;
      } else {
        naichongSlimeDropTimer = 0.2;
      }
    }
  }

  function spawnNaichongPoisonOrb(boss, player) {
    if (!boss || boss.dead || !player || player.dead) return false;
    var dx = player.x - boss.x;
    var dy = player.y - boss.y;
    var dist = Math.hypot(dx, dy);
    if (dist > 3000) return false;

    boss.poisonOrbCastCount = (boss.poisonOrbCastCount || 0) + 1;
    var k = boss.poisonOrbCastCount;
    var hpRatio = 0.075 + 0.017 * k + 0.00155 * k * k;
    var pCfg = getCfg().PLAYER || {};
    var playerBaseSpeed = (typeof player.moveSpeed === 'number' && player.moveSpeed > 0)
      ? player.moveSpeed
      : (pCfg.moveSpeed || 222);
    var initSpeed = Math.max(245, playerBaseSpeed * 1.10);
    var aimAng = Math.atan2(dy, dx);

    naichongPoisonOrbs.push({
      id: nextUid++,
      ownerName: getEnemyKillerName(boss) || (boss.phase === 2 ? '深渊奶虫' : '奶虫'),
      x: boss.x,
      y: boss.y,
      vx: Math.cos(aimAng) * initSpeed,
      vy: Math.sin(aimAng) * initSpeed,
      angle: aimAng,
      radius: 22,
      speed: initSpeed,
      baseSpeed: initSpeed,
      age: 0,
      castIndex: k,
      hpRatio: hpRatio,
      lethal: hpRatio >= 1.0,
      phase2: boss.phase === 2
    });

    var W = global.NaiwaWorld;
    if (W) {
      W.spawnRing(boss.x, boss.y, 130, hpRatio >= 1.0 ? '#E879F9' : '#84CC16', 6, 0.42);
      W.spawnBurst(boss.x, boss.y, 12, hpRatio >= 1.0 ? '#C084FC' : '#A3E635', 190, 'dot');
      W.spawnFloatingText(
        boss.x,
        boss.y - (boss.headRadius || 102) - 24,
        hpRatio >= 1.0 ? ('☠️ 第' + k + '发 · 穿盾斩杀毒气弹！') : ('☠️ 第' + k + '发 · 追踪毒气弹'),
        hpRatio >= 1.0 ? '#F472B6' : '#BEF264',
        true
      );
    }
    if (global.NaiwaAudio && global.NaiwaAudio.playNaichongWeb) {
      global.NaiwaAudio.playNaichongWeb();
    }
    return true;
  }

  function updateNaichongPoisonOrbsAndClouds(dt, player) {
    var W = global.NaiwaWorld;
    var i;
    for (i = naichongPoisonOrbs.length - 1; i >= 0; i--) {
      var orb = naichongPoisonOrbs[i];
      if (!orb) {
        naichongPoisonOrbs.splice(i, 1);
        continue;
      }
      orb.age = (orb.age || 0) + dt;
      if (!player || player.dead) {
        orb.x += (orb.vx || 0) * dt;
        orb.y += (orb.vy || 0) * dt;
        if (orb.age > 20) naichongPoisonOrbs.splice(i, 1);
        continue;
      }

      var pCfg = getCfg().PLAYER || {};
      var pBaseSpd = (typeof player.moveSpeed === 'number' && player.moveSpeed > 0)
        ? player.moveSpeed
        : (pCfg.moveSpeed || 222);
      var pCandyMult = (player.candyTimer || 0) > 0 ? (1 + (player.candySpeedBoost || 0.45)) : 1;
      var playerCurrentSpeed = Math.max(
        pBaseSpd * pCandyMult,
        Math.hypot(player.vx || 0, player.vy || 0)
      );
      var maxOrbSpeed = Math.max(orb.baseSpeed || 245, playerCurrentSpeed * 1.45);
      if (orb.age > 3.0) {
        orb.speed = Math.min(maxOrbSpeed, (orb.speed || orb.baseSpeed || 245) * Math.pow(1.22, dt));
      } else {
        orb.speed = Math.min(maxOrbSpeed, Math.max(orb.speed || 245, orb.baseSpeed || 245));
      }

      var dx = player.x - orb.x;
      var dy = player.y - orb.y;
      var targetAng = Math.atan2(dy, dx);
      var turnDiff = normalizeAngle(targetAng - (orb.angle || 0));
      var maxTurn = (orb.age > 3.0 ? 15.0 : 10.0) * dt;
      if (Math.abs(turnDiff) <= maxTurn) {
        orb.angle = targetAng;
      } else {
        orb.angle = normalizeAngle((orb.angle || 0) + (turnDiff > 0 ? maxTurn : -maxTurn));
      }

      orb.vx = Math.cos(orb.angle) * orb.speed;
      orb.vy = Math.sin(orb.angle) * orb.speed;
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;

      var hitR = (orb.radius || 22) + (player.radius || 15);
      var hdx = player.x - orb.x;
      var hdy = player.y - orb.y;
      if (hdx * hdx + hdy * hdy <= hitR * hitR) {
        var hpRatio = orb.hpRatio || 0.092;
        var poisonResistMult = Math.max(0, 1 - (player.poisonResist || 0));
        var dmg = Math.max(1, Math.round(Math.max(18, Math.round((player.maxHp || 110) * hpRatio)) * poisonResistMult));
        if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer) {
          global.NaiwaSkills.damagePlayer(dmg, orb.x, orb.y, enemies, makeDamageOpts(orb.ownerName || (orb.phase2 ? '深渊奶虫' : '奶虫'), hpRatio >= 1.0 ? '穿盾毒弹' : '追踪毒弹', {
            pierceDrRatio: 1.0,
            bypassShield: hpRatio >= 1.0,
            isPoisonOrb: true
          }));
        }
        player.naichongPoisonSlowTimer = Math.max(player.naichongPoisonSlowTimer || 0, 2.2);
        naichongPoisonClouds.push({
          x: orb.x,
          y: orb.y,
          radius: 170,
          timer: 0.85,
          maxTimer: 0.85,
          age: 0,
          lethal: hpRatio >= 1.0
        });
        if (W) {
          W.spawnRing(orb.x, orb.y, 170, hpRatio >= 1.0 ? '#E879F9' : '#84CC16', 7, 0.48);
          W.spawnBurst(orb.x, orb.y, 18, hpRatio >= 1.0 ? '#C084FC' : '#A3E635', 220, 'dot');
          W.spawnFloatingText(
            orb.x,
            orb.y - 28,
            hpRatio >= 1.0 ? '☠️ 穿盾剧毒斩杀！' : ('☠️ 毒气弹命中 (-40%速)'),
            hpRatio >= 1.0 ? '#F472B6' : '#BEF264',
            true
          );
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(hpRatio >= 1.0 ? 18 : 9);
        naichongPoisonOrbs.splice(i, 1);
      }
    }

    for (i = naichongPoisonClouds.length - 1; i >= 0; i--) {
      var pc = naichongPoisonClouds[i];
      if (!pc) {
        naichongPoisonClouds.splice(i, 1);
        continue;
      }
      pc.age = (pc.age || 0) + dt;
      pc.timer -= dt;
      if (pc.timer <= 0) {
        naichongPoisonClouds.splice(i, 1);
      }
    }
  }

  function updateBossHazardPuddles(dt, player) {
    if (naiwaFartDmgTimer > 0) naiwaFartDmgTimer = Math.max(0, naiwaFartDmgTimer - dt);
    if (naichongSlimeDmgTimer > 0) naichongSlimeDmgTimer = Math.max(0, naichongSlimeDmgTimer - dt);

    var hitFart = null;
    var hitSlime = null;
    var pr = (player && player.radius ? player.radius : 15) * 0.4;
    for (var i = 0; i < bossHazardPuddles.length; i++) {
      var p = bossHazardPuddles[i];
      if (!p) continue;
      p.age = (p.age || 0) + dt;
      if (!player || player.dead) continue;
      var rr = (p.radius || 115) + pr;
      var dx = player.x - p.x;
      var dy = player.y - p.y;
      if (dx * dx + dy * dy <= rr * rr) {
        if (p.kind === 'naiwa_fart' && !hitFart) hitFart = p;
        else if (p.kind === 'naichong_slime' && !hitSlime) hitSlime = p;
      }
    }

    if (hitFart && player && !player.dead) {
      applyPlayerSlow(player, 0.25, 0.65);
      if (naiwaFartDmgTimer <= 0) {
        naiwaFartDmgTimer = 0.45;
        var fartDmg = Math.max(1, Math.round((player.maxHp || 110) * 0.08 * Math.max(0, 1 - (player.poisonResist || 0))));
        if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer) {
          global.NaiwaSkills.damagePlayer(fartDmg, hitFart.x, hitFart.y, enemies, makeDamageOpts(hitFart.ownerName || '大笑奶蛙', '永久毒屁'));
        }
      }
    }
    if (hitSlime && player && !player.dead) {
      applyPlayerSlow(player, 0.25, 0.58);
      if (naichongSlimeDmgTimer <= 0) {
        naichongSlimeDmgTimer = 0.45;
        var slimeDmg = Math.max(1, Math.round((player.maxHp || 110) * 0.10 * Math.max(0, 1 - (player.poisonResist || 0))));
        if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer) {
          global.NaiwaSkills.damagePlayer(slimeDmg, hitSlime.x, hitSlime.y, enemies, makeDamageOpts(hitSlime.ownerName || '奶虫', '腐蚀毒液'));
        }
      }
    }
  }

  function hasAliveAllyDounai() {
    if (allyDounai && !allyDounai.dead && allyDounai.isAllyDounai) return true;
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e && !e.dead && e.isAllyDounai) {
        allyDounai = e;
        return true;
      }
    }
    return false;
  }

  function countAlivePoisonWorms() {
    var cnt = 0;
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e && !e.dead && (e.isPoisonWorm || e.typeId === 'poison_worm')) cnt++;
    }
    return cnt;
  }

  function getNaichongSummonHpMult(boss) {
    if (!boss) return 1.0;
    var elapsed = Math.max(0, boss.battleElapsed || 0);
    return Math.min(2.0, 1 + (elapsed / 15) * 0.12);
  }

  function spawnPoisonWorm(boss, player) {
    if (!boss || boss.dead) return null;
    var ncCfg = boss.cfg || getCfg().NAICHONG || {};
    var pwCfg = ncCfg.poisonWorm || {};
    var maxWorms = boss.phase === 2
      ? (boss.abyssOverloaded ? (ncCfg.abyss.overloadMaxWorms || 22) : ncCfg.abyss.maxWorms)
      : (pwCfg.maxActive != null ? pwCfg.maxActive : 12);
    if (countAlivePoisonWorms() >= maxWorms) return null;

    var W = global.NaiwaWorld;
    var segs = (boss.segments && boss.segments.length > 0) ? boss.segments : [boss];
    var pickStart = Math.max(1, Math.floor(segs.length * 0.35));
    var pickIdx = segs.length > 1 ? Math.min(segs.length - 1, pickStart + Math.floor(Math.random() * (segs.length - pickStart))) : 0;
    var anchorSeg = segs[pickIdx] || boss;
    var side = Math.random() < 0.5 ? -1 : 1;
    var perpAng = (Number.isFinite(anchorSeg.angle) ? anchorSeg.angle : (boss.angle || 0)) + side * (Math.PI * 0.5);
    var offsetR = (anchorSeg.radius || 56) + 28;
    var rawX = anchorSeg.x + Math.cos(perpAng) * offsetR;
    var rawY = anchorSeg.y + Math.sin(perpAng) * offsetR;
    var bounds = getWorldBoundsPad(80);
    rawX = clamp(Number.isFinite(rawX) ? rawX : boss.x, bounds.minX, bounds.maxX);
    rawY = clamp(Number.isFinite(rawY) ? rawY : boss.y, bounds.minY, bounds.maxY);
    var wormR = pwCfg.radius || 17;
    var pos = (W && W.findSafeSpawnPos)
      ? W.findSafeSpawnPos(rawX, rawY, 0, 56, wormR)
      : { x: rawX, y: rawY };

    var initAng = player ? Math.atan2(player.y - pos.y, player.x - pos.x) : perpAng;
    var hpVal = Math.round((pwCfg.hp || 1650) * getNaichongSummonHpMult(boss));
    var worm = {
      uid: nextUid++,
      isBoss: false,
      bossCategory: 'minion',
      typeId: 'poison_worm',
      kind: 'poison_worm',
      name: pwCfg.name || '小奶毒虫',
      tierStage: 'forbidden',
      isPoisonWorm: true,
      isNaichongMinion: true,
      neverDespawn: true,
      x: pos.x,
      y: pos.y,
      vx: Math.cos(initAng) * 40,
      vy: Math.sin(initAng) * 40,
      angle: initAng,
      facing: Math.cos(initAng) < 0 ? -1 : 1,
      radius: wormR,
      hp: hpVal,
      maxHp: hpVal,
      speed: pwCfg.speed || 205,
      damage: pwCfg.damage || 42,
      weight: 1.4,
      knockbackResist: pwCfg.knockbackResist != null ? pwCfg.knockbackResist : 0.35,
      rangedType: '',
      dashBurst: false,
      state: 'chase',
      wormDashState: 'chase', // 'chase' | 'windup' | 'dash'
      wormDashTimer: randRange(1.8, 3.2),
      wormInvulnTimer: 0,
      dashInvuln: false,
      wormDashDirX: Math.cos(initAng),
      wormDashDirY: Math.sin(initAng),
      _invTextCd: 0,
      animPhase: Math.random() * TWO_PI,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      isLaughFrogling: false,
      isGoldElite: false,
      fuseTimer: 0,
      dead: false
    };
    enemies.push(worm);
    if (W) {
      W.spawnRing(pos.x, pos.y, wormR * 2.2, '#FEF08A', 3, 0.28);
      W.spawnBurst(pos.x, pos.y, 4, '#BEF264', 110, 'dot');
    }
    return worm;
  }

  function updatePoisonWorm(mob, dt, player) {
    if (!mob || mob.dead || !player) return;
    var W = global.NaiwaWorld;
    var pwCfg = (getCfg().NAICHONG && getCfg().NAICHONG.poisonWorm) || {};
    var dx = player.x - mob.x;
    var dy = player.y - mob.y;
    var dist = Math.hypot(dx, dy) || 1;
    var dirX = dx / dist;
    var dirY = dy / dist;

    if ((mob._invTextCd || 0) > 0) mob._invTextCd = Math.max(0, mob._invTextCd - dt);
    if ((mob.wormInvulnTimer || 0) > 0) {
      mob.wormInvulnTimer = Math.max(0, mob.wormInvulnTimer - dt);
    }
    mob.dashInvuln = mob.wormInvulnTimer > 0;

    var naichaSpd = (mob.naichaBuffTimer || 0) > 0 ? 1.25 : 1.0;
    var slowMult = enemySlowFactor(mob, 1) * enemySpeedBuff(mob) * naichaSpd;

    if (mob.wormDashState === 'windup') {
      mob.state = 'windup';
      mob.vx = 0;
      mob.vy = 0;
      mob.wormDashDirX = dirX;
      mob.wormDashDirY = dirY;
      mob.angle = Math.atan2(dy, dx);
      mob.facing = dirX < 0 ? -1 : 1;
      mob.wormDashTimer -= dt;
      if (mob.wormDashTimer <= 0) {
        var dDur = pwCfg.dashDuration || 0.45;
        mob.wormDashState = 'dash';
        mob.state = 'dash';
        mob.wormDashTimer = dDur;
        mob.wormInvulnTimer = pwCfg.dashInvincible !== false ? dDur : 0;
        mob.dashInvuln = mob.wormInvulnTimer > 0;
        if (W) {
          W.spawnRing(mob.x, mob.y, (mob.radius || 17) * 2.0, '#FEF08A', 3, 0.24);
        }
      }
      return;
    }

    if (mob.wormDashState === 'dash') {
      mob.state = 'dash';
      var dSpd = (pwCfg.dashSpeed || 460) * naichaSpd * (mob.laughBurstTimer > 0 ? 1 + mob.laughBurstBonus : 1);
      mob.vx = mob.wormDashDirX * dSpd;
      mob.vy = mob.wormDashDirY * dSpd;
      mob.x += mob.vx * dt;
      mob.y += mob.vy * dt;
      mob.angle = Math.atan2(mob.vy, mob.vx);
      mob.facing = mob.vx < 0 ? -1 : 1;
      if (W) W.resolveObstacleCollision(mob, mob.radius);
      mob.wormDashTimer -= dt;
      if (mob.wormDashTimer <= 0) {
        var cdBase = pwCfg.dashCooldown || 4.2;
        mob.wormDashState = 'chase';
        mob.state = 'chase';
        mob.wormDashTimer = randRange(cdBase * 0.82, cdBase * 1.18);
        mob.wormInvulnTimer = 0;
        mob.dashInvuln = false;
      }
      return;
    }

    // 常态较快游动追击 + 周期性进入削弱版短蓄力冲刺
    mob.state = 'chase';
    var baseAng = Math.atan2(dy, dx);
    var wiggle = Math.sin(mob.animPhase * 0.95) * 0.26;
    var moveAng = baseAng + wiggle;
    var spd = (mob.speed || pwCfg.speed || 205) * slowMult;
    mob.vx = Math.cos(moveAng) * spd;
    mob.vy = Math.sin(moveAng) * spd;
    mob.x += (mob.vx + mob.kbVx) * dt;
    mob.y += (mob.vy + mob.kbVy) * dt;
    mob.angle = Math.atan2(mob.vy, mob.vx);
    mob.facing = mob.vx < -2 ? -1 : 1;
    if (W) W.resolveObstacleCollision(mob, mob.radius);

    mob.wormDashTimer = (mob.wormDashTimer != null ? mob.wormDashTimer : 3.2) - dt;
    if (mob.wormDashTimer <= 0 && dist > 65 && dist < 440) {
      mob.wormDashState = 'windup';
      mob.state = 'windup';
      mob.wormDashTimer = pwCfg.dashWindup || 0.50;
      mob.wormDashDirX = dirX;
      mob.wormDashDirY = dirY;
      mob.angle = baseAng;
    }
  }

  function normalizeAngle(a) {
    var x = a;
    while (x > Math.PI) x -= TWO_PI;
    while (x < -Math.PI) x += TWO_PI;
    return x;
  }

  function getWorldBoundsPad(pad) {
    var W = global.NaiwaWorld;
    var dims = (W && W.getDimensions) ? W.getDimensions() : { width: 6000, height: 6000 };
    return {
      minX: pad,
      maxX: Math.max(pad + 100, (dims.width || 6000) - pad),
      minY: pad,
      maxY: Math.max(pad + 100, (dims.height || 6000) - pad)
    };
  }

  function pickNaichongOvershootTarget(boss, player) {
    var ncCfg = boss.cfg || getCfg().NAICHONG || {};
    var minOff = ncCfg.overshootMin != null ? ncCfg.overshootMin : 150;
    var maxOff = ncCfg.overshootMax != null ? ncCfg.overshootMax : 280;
    var bounds = getWorldBoundsPad(220);
    var px = player ? player.x : 3000;
    var py = player ? player.y : 3000;
    var baseAng = Math.atan2(py - boss.y, px - boss.x);
    // 绝不直锁主角脸上：围绕主角做 ±150~280px 随机偏角与过冲点
    var sideSign = Math.random() < 0.5 ? -1 : 1;
    var offsetAng = baseAng + sideSign * randRange(0.55, 1.38) + randRange(-0.35, 0.35);
    var offsetDist = randRange(minOff, maxOff);
    var extraPass = randRange(90, 210);
    var tx = px + Math.cos(offsetAng) * offsetDist + Math.cos(baseAng) * extraPass * 0.45;
    var ty = py + Math.sin(offsetAng) * offsetDist + Math.sin(baseAng) * extraPass * 0.45;
    // 确保目标点距主角至少 minOff 像素
    var dpx = tx - px;
    var dpy = ty - py;
    var dp = Math.hypot(dpx, dpy);
    if (dp < minOff) {
      var pushAng = dp > 0.01 ? Math.atan2(dpy, dpx) : (baseAng + sideSign * 1.1);
      tx = px + Math.cos(pushAng) * minOff;
      ty = py + Math.sin(pushAng) * minOff;
    }
    boss.targetX = clamp(tx, bounds.minX, bounds.maxX);
    boss.targetY = clamp(ty, bounds.minY, bounds.maxY);
    boss.retargetTimer = randRange(ncCfg.retargetMin || 1.05, ncCfg.retargetMax || 1.85);
  }

  function updateNaichongSegments(boss, dt, isEmerging) {
    var segs = boss.segments;
    if (!segs || !segs.length) return;
    var ncCfg = boss.cfg || getCfg().NAICHONG || {};
    var spacings = ncCfg.segmentSpacing || [94, 90, 86, 82, 78, 74, 70, 66, 62, 58, 54, 49, 44];

    if (!Number.isFinite(boss.x)) boss.x = 4950;
    if (!Number.isFinite(boss.y)) boss.y = 990;
    if (!Number.isFinite(boss.angle)) boss.angle = Math.PI * 0.75;

    segs[0].x = boss.x;
    segs[0].y = boss.y;
    segs[0].angle = boss.angle;
    var legRate = boss.naichongDashState === 'dash' ? 24.0 : (boss.isFrenzy ? 17.5 : 14.2);
    segs[0].legPhase = (segs[0].legPhase || 0) + dt * legRate;
    if (segs[0].hitFlash > 0) segs[0].hitFlash = Math.max(0, segs[0].hitFlash - dt);

    for (var i = 1; i < segs.length; i++) {
      var prev = segs[i - 1];
      var curr = segs[i];
      var gap = spacings[i - 1] != null ? spacings[i - 1] : ((prev.radius + curr.radius) * 0.50);
      if (!Number.isFinite(gap) || gap < 12) gap = 44;
      if (curr.hitFlash > 0) curr.hitFlash = Math.max(0, curr.hitFlash - dt);

      if (isEmerging) {
        var revealStart = (i / Math.max(1, segs.length)) * 0.78;
        if ((boss.emergeProgress || 0) <= revealStart) {
          curr.x = boss.burrowOriginX;
          curr.y = boss.burrowOriginY;
          curr.angle = boss.angle;
          curr.legPhase = prev.legPhase - i * 0.65;
          continue;
        }
      }

      if (!Number.isFinite(curr.x) || !Number.isFinite(curr.y)) {
        var initA = Number.isFinite(prev.angle) ? prev.angle : boss.angle;
        curr.x = prev.x - Math.cos(initA) * gap;
        curr.y = prev.y - Math.sin(initA) * gap;
      }

      var dx = prev.x - curr.x;
      var dy = prev.y - curr.y;
      var distSq = dx * dx + dy * dy;
      if (distSq > 0.0004) {
        var rawAng = Math.atan2(dy, dx);
        // 限制相邻两节最大折角（<= 52°），确保 14 节超长巨虫急转弯绝不打结、不瞬移
        var prevAng = Number.isFinite(prev.angle) ? prev.angle : boss.angle;
        var bendDiff = normalizeAngle(rawAng - prevAng);
        var maxBend = 0.90;
        var ang = Math.abs(bendDiff) > maxBend
          ? normalizeAngle(prevAng + (bendDiff > 0 ? maxBend : -maxBend))
          : rawAng;
        curr.angle = ang;
        curr.x = prev.x - Math.cos(ang) * gap;
        curr.y = prev.y - Math.sin(ang) * gap;
      } else {
        var fallbackAng = Number.isFinite(prev.angle) ? prev.angle : boss.angle;
        curr.angle = fallbackAng;
        curr.x = prev.x - Math.cos(fallbackAng) * gap;
        curr.y = prev.y - Math.sin(fallbackAng) * gap;
      }
      curr.legPhase = prev.legPhase - i * 0.65;
    }
  }

  function syncNaichongSegmentProxies(boss) {
    if (!boss || boss.dead || !boss.segments) {
      naichongSegmentProxies.length = 0;
      return;
    }
    var segs = boss.segments;
    var need = Math.max(0, segs.length - 1);
    if (naichongSegmentProxies.length > need) {
      naichongSegmentProxies.length = need;
    }
    while (naichongSegmentProxies.length < need) {
      var idx = naichongSegmentProxies.length + 1;
      naichongSegmentProxies.push({
        uid: nextUid++,
        rootUid: boss.uid,
        isBoss: true,
        isNaichongSegment: true,
        isNaichongSegmentProxy: true,
        parentNaichong: boss,
        segmentIndex: idx,
        bossCategory: 'naichong_seg',
        typeId: 'naichong',
        x: segs[idx].x,
        y: segs[idx].y,
        radius: segs[idx].radius,
        hp: boss.hp,
        maxHp: boss.maxHp,
        invulnerable: boss.invulnerable,
        dead: false
      });
    }
    for (var i = 1; i < segs.length; i++) {
      var proxy = naichongSegmentProxies[i - 1];
      proxy.rootUid = boss.uid;
      proxy.isNaichongSegment = true;
      proxy.isNaichongSegmentProxy = true;
      proxy.parentNaichong = boss;
      proxy.x = segs[i].x;
      proxy.y = segs[i].y;
      proxy.radius = segs[i].radius;
      proxy.hp = boss.hp;
      proxy.maxHp = boss.maxHp;
      proxy.invulnerable = !!(boss.invulnerable || boss.burrowState === 'underground');
      proxy.dead = !!boss.dead;
    }
  }

  function countAliveNaichongSummons() {
    var cnt = 0;
    for (var i = 0; i < enemies.length; i++) {
      if (enemies[i] && !enemies[i].dead && enemies[i].isNaichongSummon) cnt++;
    }
    return cnt;
  }

  function spawnNaichongSummon(boss, player) {
    var cfg = getCfg();
    var ncCfg = boss.cfg || cfg.NAICHONG || {};
    var sCfg = ncCfg.summons || {};
    var maxAct = boss.phase === 2 ? ncCfg.abyss.maxSummons : (sCfg.maxActive != null ? sCfg.maxActive : 2);
    if (countAliveNaichongSummons() >= maxAct) return null;

    var allyDounaiAlive = hasAliveAllyDounai();
    var rawPool = sCfg.pool || ['dounai', 'naidan', 'naicha', 'naishi', 'sigma_nai'];
    var pool = [];
    for (var pi = 0; pi < rawPool.length; pi++) {
      if (allyDounaiAlive && rawPool[pi] === 'dounai') continue;
      pool.push(rawPool[pi]);
    }
    if (!pool.length) pool = ['naidan', 'naicha', 'naishi', 'sigma_nai'];

    // 若场上存在存活的盟友豆奶，立刻从现有牌库中剔除豆奶，绝不重复召唤
    if (allyDounaiAlive && naichongSummonDeck.length > 0) {
      for (var di = naichongSummonDeck.length - 1; di >= 0; di--) {
        if (naichongSummonDeck[di] === 'dounai') {
          naichongSummonDeck.splice(di, 1);
        }
      }
    }

    if (!naichongSummonDeck.length) {
      naichongSummonDeck = pool.slice();
      for (var si = naichongSummonDeck.length - 1; si > 0; si--) {
        var rj = Math.floor(Math.random() * (si + 1));
        var tmp = naichongSummonDeck[si];
        naichongSummonDeck[si] = naichongSummonDeck[rj];
        naichongSummonDeck[rj] = tmp;
      }
    }
    var rawKey = naichongSummonDeck.pop() || pool[0];
    if (allyDounaiAlive && rawKey === 'dounai') {
      rawKey = pool[0] || 'naidan';
    }
    if (rawKey === 'naige') {
      if (!hasAliveOrDescendingNaige()) {
        return spawnNaichongNaigeDescent(boss, player);
      }
      rawKey = pool.filter(function (k) { return k !== 'naige'; })[0] || 'naidan';
    }
    var lookupId = rawKey === 'sigma_nai' ? 'sigmanai' : rawKey;
    var easterList = cfg.EASTER_BOSSES || [];
    var baseDef = null;
    for (var ei = 0; ei < easterList.length; ei++) {
      if (easterList[ei] && (easterList[ei].id === lookupId || easterList[ei].id === rawKey)) {
        baseDef = easterList[ei];
        break;
      }
    }
    if (!baseDef) return null;

    var scaleMap = sCfg.scaling || {};
    var sc = scaleMap[rawKey] || scaleMap[lookupId] || { hpMult: 1.5, dmgMult: 1.15, speedMult: 1.1 };
    var boostedCfg = {};
    for (var k in baseDef) {
      if (Object.prototype.hasOwnProperty.call(baseDef, k)) boostedCfg[k] = baseDef[k];
    }
    var isFusedNaidan = baseDef.id === 'naidan';
    var fusion = baseDef.fusion || {};
    var hpMult = (sc.hpMult || 1.5) * (isFusedNaidan ? (fusion.hpMult || 2) : 1) * getNaichongSummonHpMult(boss);
    boostedCfg.hp = Math.round((baseDef.hp || 100000) * hpMult);
    boostedCfg.damage = Math.round((baseDef.damage || 50) * (sc.dmgMult || 1.15));
    boostedCfg.counterDamage = Math.round((baseDef.counterDamage || baseDef.damage || 50) * (sc.dmgMult || 1.15));
    boostedCfg.aggroSpeed = Math.round((baseDef.aggroSpeed || 170) * (sc.speedMult || 1.1));
    if (isFusedNaidan) boostedCfg.shortName = '巨型融合奶蛋';
    boostedCfg.name = '禁忌召唤·' + (boostedCfg.shortName || baseDef.name);

    var W = global.NaiwaWorld;
    var burrow = W && W.getNeBurrow ? W.getNeBurrow() : { x: 4950, y: 990 };
    var tailSeg = (boss.segments && boss.segments.length) ? boss.segments[boss.segments.length - 1] : boss;
    var useBurrow = Math.random() < 0.45 && player && Math.hypot(player.x - burrow.x, player.y - burrow.y) < 1100;
    var anchorX = useBurrow ? burrow.x : tailSeg.x;
    var anchorY = useBurrow ? burrow.y : tailSeg.y;
    var spawnRadius = (boostedCfg.radius || 38) * (isFusedNaidan
      ? (fusion.scaleMult != null ? fusion.scaleMult : 1.50)
      : 1);
    var pos = (W && W.findSafeSpawnPos)
      ? W.findSafeSpawnPos(anchorX, anchorY, 40, 140, spawnRadius)
      : { x: anchorX, y: anchorY };

    var summoned = spawnEasterBoss(boostedCfg, player, {
      pos: pos,
      isNaichongSummon: true,
      isFusedNaidan: isFusedNaidan,
      naidanFusionTier: isFusedNaidan ? 2 : 1,
      silent: true
    });
    if (summoned) {
      // 直接以激怒敌对态进场并保留原版招牌技能（西格玛反伤 / 奶屎臭味等）
      summoned.peaceful = false;
      summoned.aggro = true;
      summoned.aggroed = true;
      summoned.state = 'chase';
      summoned.damage = boostedCfg.counterDamage;
      summoned.speed = boostedCfg.aggroSpeed;
      if (isFusedNaidan) applyNaidanPhaseStats(summoned, 1, false);
      if (baseDef.id === 'naishi' || summoned.typeId === 'naishi') {
        summoned.naishiPurpleAwakened = true;
      }
      summoned.attackTimer = randRange(1.2, 2.0);
      if (W) {
        W.spawnRing(summoned.x, summoned.y, (summoned.radius || 38) * 3.0, '#C084FC', 6, 0.52);
        W.spawnBurst(summoned.x, summoned.y, 16, '#FACC15', 180, 'dot');
        W.spawnFloatingText(summoned.x, summoned.y - (summoned.radius || 38) - 12, '🐛 禁忌召唤：' + summoned.shortName + '！', '#FDE047', true);
      }
      if (callbacks.onAlert) {
        callbacks.onAlert(
          '🐛 禁忌召唤',
          '奶虫召唤出终局强化版【' + summoned.shortName + '】！',
          '击杀可掉落急救血包与概率奶糖（不重复发放永久圣物）！',
          'rage'
        );
      }
    }
    return summoned;
  }

  function getNaichongNightmareSpeedScale(cfg) {
    var nmBossSpd = cfg && cfg.NIGHTMARE && cfg.NIGHTMARE.bossSpeed;
    if (typeof nmBossSpd === 'number' && nmBossSpd > 1.10) {
      return Math.min(1.10, nmBossSpd) / nmBossSpd;
    }
    return 1;
  }

  function spawnNaichong(player) {
    if (naichong && !naichong.dead) return naichong;
    var cfg = getCfg();
    var ncCfg = cfg.NAICHONG || {};
    var ncSpdScale = getNaichongNightmareSpeedScale(cfg);
    var W = global.NaiwaWorld;
    var burrow = (W && W.getNeBurrow) ? W.getNeBurrow() : { x: 4950, y: 990, radius: 142 };
    var bx = burrow && burrow.x != null ? burrow.x : 4950;
    var by = burrow && burrow.y != null ? burrow.y : 990;

    if (W) {
      if (typeof W.setNeBurrowState === 'function') W.setNeBurrowState('open');
      else W.neBurrowState = 'open';
    }

    var aimAng = player ? Math.atan2(player.y - by, player.x - bx) : (Math.PI * 0.75);
    var radii = ncCfg.segmentRadii || [102, 98, 94, 90, 86, 82, 78, 74, 70, 66, 61, 56, 51, 45];
    var segs = [];
    for (var i = 0; i < radii.length; i++) {
      segs.push({
        x: bx,
        y: by,
        angle: aimAng,
        radius: radii[i],
        legPhase: -i * 0.65,
        hitFlash: 0
      });
    }

    var hpVal = ncCfg.hp || 4680000;
    var headR = ncCfg.headRadius || ncCfg.radius || 102;
    var pwCfg = ncCfg.poisonWorm || {};
    var headUid = nextUid++;
    var boss = {
      uid: headUid,
      rootUid: headUid,
      isBoss: true,
      bossCategory: 'naichong',
      phase: 1,
      neverDespawn: true,
      typeId: 'naichong',
      kind: 'naichong',
      name: ncCfg.name || '禁忌终极 Boss：奶虫',
      shortName: ncCfg.shortName || '奶虫',
      cfg: ncCfg,
      x: bx,
      y: by,
      vx: 0,
      vy: 0,
      angle: aimAng,
      facing: Math.cos(aimAng) < 0 ? -1 : 1,
      radius: headR,
      headRadius: headR,
      hp: hpVal,
      maxHp: hpVal,
      speed: (ncCfg.speed || 288) * ncSpdScale,
      damage: ncCfg.contactDamage || 114,
      weight: 48,
      animPhase: 0,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      isFrenzy: false,
      invulnerable: true, // 2.6s 钻出动画期间霸体免疫偷刀
      emergeProgress: 0,
      emergeTimer: 0,
      emergeDuration: ncCfg.emergeDuration || 2.6,
      burrowOriginX: bx,
      burrowOriginY: by,
      burrowState: 'surface', // 'surface' | 'diving' | 'underground' | 'emerging'
      burrowProgress: 0,
      burrowTimer: 0,
      burrowTrailAccum: 0,
      burrowCurveDir: 1,
      burrowCurveTimer: 0,
      // 无敌反伤狂飙冲锋状态
      naichongDashState: 'idle', // 'idle' | 'charge' | 'dash'
      naichongDashTimer: 0,
      naichongDashWindupDuration: 0.7,
      naichongDashWindupProgress: 0,
      naichongDashAngle: aimAng,
      naichongDashDirX: Math.cos(aimAng),
      naichongDashDirY: Math.sin(aimAng),
      naichongDashTargetX: bx,
      naichongDashTargetY: by,
      naichongDashLength: 980,
      naichongDashWidth: Math.max(200, headR * 2.15),
      naichongInvulnReflect: false,
      reflectHitCooldown: 0,
      reflectFlashTimer: 0,
      antennaCharge: 0,
      tailCharge: 0,
      slitherPhase: 0,
      targetX: player ? player.x : 3000,
      targetY: player ? player.y : 3000,
      retargetTimer: 0.4,
      segments: segs,
      // 9 大技能 3~4 并发调度器状态
      skillCooldowns: {
        antenna_grid: 1.4,
        leg_stomp_wave: 0.8,
        tail_sweep: 1.8,
        milk_web: 1.1,
        burrow_rush: 7.5,
        molt_mine: 2.2,
        chaos_vortex: 3.0,
        carapace_reflect_dash: 4.0,
        shrinking_fang_cage: 3.4
      },
      activeSkills: {},
      activeSkillCount: 0,
      schedulerTimer: 0.25,
      staggerTimer: 0,
      battleElapsed: 0,
      _segHitCooldowns: {},
      poisonOrbTimer: 12.0,
      poisonOrbCastCount: 0,
      summonTimer: (ncCfg.summons && ncCfg.summons.firstDelay != null) ? ncCfg.summons.firstDelay : 8.5,
      poisonWormTimer: pwCfg.spawnInterval != null ? pwCfg.spawnInterval : 1.45,
      milkArmor: null,
      abyssSoul: { wormCount: 0, charges: 0, stacks: 0, empowerCd: 0 },
      dead: false
    };
    if (ncCfg.milkArmor) initMilkArmor(boss, ncCfg.milkArmor);
    naichongNaigeGuaranteed = false;

    naichong = boss;
    naichongSpawned = true;
    trueFightState = 'naichong_emerging';
    enemies.push(boss);
    syncNaichongSegmentProxies(boss);

    if (global.NaiwaAudio && global.NaiwaAudio.playNaichongEmerge) {
      global.NaiwaAudio.playNaichongEmerge();
    }
    if (W) {
      W.spawnRing(bx, by, 340, '#F59E0B', 10, 0.72);
      W.spawnRing(bx, by, 240, '#A855F7', 8, 0.58);
      W.spawnBurst(bx, by, 32, '#784824', 260, 'dot');
    }
    if (callbacks.onScreenShake) callbacks.onScreenShake(18);
    if (callbacks.onNaichongEmergeStart) callbacks.onNaichongEmergeStart(boss);
    if (callbacks.onAlert) {
      callbacks.onAlert(
        '🕳️ 禁忌降临',
        '🐛 东北巨洞崩塌！隐藏终极 Boss「奶虫」破土而出！！',
        '超巨型 14 节禁忌体！高速乱撞 + 无敌反伤冲锋 + 毒牙缩圈 + 小毒虫潮，坚持求生或挑战弑神传说！',
        'phase2_crimson'
      );
    }
    return boss;
  }

  function startNaichongSkill(boss, skillId, player) {
    var ncCfg = boss.cfg || getCfg().NAICHONG || {};
    var sAll = ncCfg.skills || {};
    var sCfg = sAll[skillId] || {};
    var isFr = !!boss.isFrenzy;
    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;
    var segs = boss.segments || [{ x: boss.x, y: boss.y, angle: boss.angle, radius: boss.radius }];
    var tail = segs[segs.length - 1] || boss;
    var aimToPlayer = player ? Math.atan2(player.y - boss.y, player.x - boss.x) : boss.angle;
    var cd = isFr ? (sCfg.frenzyCooldown || sCfg.cooldown || 6.0) : (sCfg.cooldown || 7.0);
    if (boss.phase === 2) cd = Math.max(0.75, cd / boss.freqMult);
    var speedMult = boss.hazardSpeedMult || 1;
    var castSpeed = boss.castSpeedMult || 1;
    var soulEmp = false;
    var soulDmgMult = 1;
    var aSoulCfg = ncCfg.abyssSoul || {};
    var canEmpowerSkill = (skillId === 'antenna_grid' || skillId === 'leg_stomp_wave' || skillId === 'tail_sweep');
    if (canEmpowerSkill && boss.abyssSoul && boss.abyssSoul.charges > 0 && (boss.abyssSoul.empowerCd || 0) <= 0) {
      boss.abyssSoul.charges--;
      boss.abyssSoul.empowerCd = aSoulCfg.empowerCd || 6.0;
      soulEmp = true;
      soulDmgMult = 1 + (aSoulCfg.baseDmgBonus || 0.15) + (boss.abyssSoul.stacks || 0) * (aSoulCfg.stackDmgBonus || 0.03);
      if (W) {
        W.spawnRing(boss.x, boss.y, (boss.radius || 102) * 2.4, '#E879F9', 8, 0.45);
        W.spawnFloatingText(boss.x, boss.y - (boss.radius || 102) - 24, '🟣 深渊噬魂强化！', '#E879F9', true);
      }
    }

    if (skillId === 'antenna_grid') {
      var bCount = nightmareVolleyCount(isFr ? (sCfg.beamCountFrenzy || 4) : (sCfg.beamCountNormal || 3)) + (soulEmp ? 1 : 0);
      var warnDur = Math.max(0.32, (sCfg.warnDuration || 0.75) / castSpeed);
      var actDur = sCfg.activeDuration || 2.35;
      var maxBeams = sCfg.maxActiveBeams || 8;
      var rotDir = Math.random() < 0.5 ? 1 : -1;
      var rotSpd = (isFr ? (sCfg.frenzyRotSpeed || 0.48) : (sCfg.rotSpeed || 0.36)) * rotDir * speedMult;
      var baseAng = aimToPlayer + randRange(-0.22, 0.22);
      for (var bi = 0; bi < bCount; bi++) {
        if (electricBeams.length >= maxBeams) electricBeams.shift();
        var spreadAng = baseAng + (TWO_PI / bCount) * bi + (bi % 2 === 0 ? 0.08 : -0.08);
        electricBeams.push({
          id: nextUid++,
          owner: boss,
          x: boss.x,
          y: boss.y,
          angle: spreadAng,
          rotSpeed: rotSpd * (bi % 2 === 0 ? 1 : -0.78),
          length: sCfg.beamLength || 1080,
          width: (sCfg.beamWidth || 22) * (soulEmp ? 1.18 : 1),
          warnTimer: warnDur,
          warnDuration: warnDur,
          activeTimer: actDur,
          damage: Math.round((sCfg.damage || 52) * soulDmgMult),
          tickTimer: 0.05,
          tickInterval: sCfg.tickInterval || 0.36,
          empowered: soulEmp,
          firedAudio: false,
          seed: Math.random() * 100
        });
      }
      boss.antennaCharge = 1.0;
      boss.activeSkills.antenna_grid = warnDur + actDur;
      boss.skillCooldowns.antenna_grid = cd;
      return true;
    }

    if (skillId === 'leg_stomp_wave') {
      var segInt = sCfg.segmentInterval || 0.15;
      naichongStompQueues.push({
        owner: boss,
        nextIndex: 0,
        timer: 0,
        interval: segInt,
        waveRadius: Math.round((sCfg.waveRadius || 158) * (soulEmp ? 1.15 : 1)),
        waveSpeed: (sCfg.waveSpeed || 295) * speedMult,
        damage: Math.round((sCfg.damage || 40) * soulDmgMult),
        thickness: sCfg.thickness || 12
      });
      if (naichongStompQueues.length > 3) naichongStompQueues.shift();
      boss.activeSkills.leg_stomp_wave = segInt * segs.length + 0.4;
      boss.skillCooldowns.leg_stomp_wave = cd;
      return true;
    }

    if (skillId === 'tail_sweep') {
      var tWarn = Math.max(0.32, (sCfg.warnDuration || 0.58) / castSpeed);
      var arcRad = ((sCfg.arcDeg || 160) * Math.PI) / 180;
      var bladeN = nightmareVolleyCount(isFr ? (sCfg.bladeCountFrenzy || 6) : (sCfg.bladeCountNormal || 5)) + (soulEmp ? 2 : 0);
      var bSpd = (sCfg.bladeSpeed || 470) * speedMult;
      var bDmg = Math.round((sCfg.bladeDamage || 50) * soulDmgMult);
      var bRad = sCfg.bladeRadius || 16;
      var bLife = sCfg.bladeLife || 2.1;
      var tailAim = player ? Math.atan2(player.y - tail.y, player.x - tail.x) : (tail.angle + Math.PI);
      boss.tailCharge = 1.0;
      spawnCircleTelegraph(tail.x, tail.y, nightmareRange((tail.radius || 32) * 2.4), tWarn, function () {
        if (!boss || boss.dead || boss.burrowState === 'underground') return;
        var curTail = (boss.segments && boss.segments.length) ? boss.segments[boss.segments.length - 1] : boss;
        var fireAim = player ? Math.atan2(player.y - curTail.y, player.x - curTail.x) : tailAim;
        for (var ki = 0; ki < bladeN; ki++) {
          var ang = nightmareFanAngle(fireAim, ki, bladeN, arcRad);
          var ep = spawnEnemyProjectile(
            curTail.x,
            curTail.y,
            Math.cos(ang) * bSpd,
            Math.sin(ang) * bSpd,
            bDmg,
            bRad,
            '#FEF08A',
            false,
            0,
            'naichong_crescent'
          );
          tagHazardSource(ep, boss, '月牙尾刃');
          if (ep) {
            ep.life = bLife;
            ep.angle = ang;
          }
        }
        if (W) {
          W.spawnRing(curTail.x, curTail.y, 130, '#FEF08A', 5, 0.34);
          W.spawnBurst(curTail.x, curTail.y, 10, '#FACC15', 220, 'dot');
        }
        if (A && A.playMartialWhoosh) A.playMartialWhoosh();
      });
      boss.activeSkills.tail_sweep = tWarn + 0.55;
      boss.skillCooldowns.tail_sweep = cd;
      return true;
    }

    if (skillId === 'milk_web') {
      var baseGlobCount = sCfg.globCount || 3;
      var gCount = nightmareVolleyCount(baseGlobCount);
      var leadT = sCfg.leadTime || 0.52;
      var spread = (sCfg.spread || 118) * getCfg().NIGHTMARE.fanSpread * (baseGlobCount - 1) / (gCount - 1);
      var fSpd = (sCfg.flightSpeed || 540) * speedMult;
      var maxWebs = sCfg.maxActiveWebs || 9;
      var bounds = getWorldBoundsPad(140);
      var leadX = player ? (player.x + (player.vx || 0) * leadT) : (boss.x + Math.cos(boss.angle) * 220);
      var leadY = player ? (player.y + (player.vy || 0) * leadT) : (boss.y + Math.sin(boss.angle) * 220);
      var dirAng = Math.atan2(leadY - boss.y, leadX - boss.x);
      var perpX = -Math.sin(dirAng);
      var perpY = Math.cos(dirAng);

      for (var wi = 0; wi < gCount; wi++) {
        if (milkWebs.length >= maxWebs) milkWebs.shift();
        var lane = wi - (gCount - 1) * 0.5;
        var tx = clamp(leadX + perpX * lane * spread + randRange(-26, 26), bounds.minX, bounds.maxX);
        var ty = clamp(leadY + perpY * lane * spread + randRange(-26, 26), bounds.minY, bounds.maxY);
        var dist = Math.hypot(tx - boss.x, ty - boss.y);
        var fDur = clamp(dist / Math.max(120, fSpd), 0.28, 1.05);
        milkWebs.push({
          ownerName: getEnemyKillerName(boss) || '奶虫',
          x: boss.x,
          y: boss.y,
          startX: boss.x,
          startY: boss.y,
          targetX: tx,
          targetY: ty,
          radius: sCfg.webRadius || 96,
          state: 'flying',
          flightTimer: 0,
          flightDuration: fDur,
          arcHeight: sCfg.arcHeight || 82,
          height: 0,
          timer: sCfg.webDuration || 7.0,
          maxTimer: sCfg.webDuration || 7.0,
          impactDamage: sCfg.impactDamage || 30,
          slowDuration: sCfg.slowDuration,
          rootDuration: sCfg.rootDuration,
          pullStrength: sCfg.pullStrength || 62,
          rot: Math.random() * TWO_PI,
          seed: Math.random() * 10
        });
      }
      if (A && A.playNaichongWeb) A.playNaichongWeb();
      boss.activeSkills.milk_web = 1.4;
      boss.skillCooldowns.milk_web = cd;
      return true;
    }

    if (skillId === 'burrow_rush') {
      if (boss.burrowState !== 'surface' || boss.naichongDashState !== 'idle') return false;
      var diveDur = Math.max(0.32, (sCfg.diveDuration || 0.65) / castSpeed);
      var ugDur = sCfg.undergroundDuration || 2.0;
      var emWarn = Math.max(0.32, (sCfg.emergeWarnDuration || 0.48) / castSpeed);
      boss.burrowState = 'diving';
      boss.burrowProgress = 0;
      boss.burrowTimer = diveDur;
      boss.burrowDiveDuration = diveDur;
      boss.burrowEmergeDuration = emWarn;
      boss.burrowTrailAccum = 0;
      boss.burrowCurveDir = Math.random() < 0.5 ? 1 : -1;
      boss.burrowCurveTimer = randRange(0.45, 0.85);
      if (A && A.playNaichongBurrow) A.playNaichongBurrow();
      if (W) {
        W.spawnRing(boss.x, boss.y, 145, '#D97706', 6, 0.45);
        W.spawnBurst(boss.x, boss.y, 18, '#784824', 200, 'dot');
      }
      boss.activeSkills.burrow_rush = diveDur + ugDur + emWarn + 0.55;
      boss.skillCooldowns.burrow_rush = cd;
      return true;
    }

    if (skillId === 'molt_mine') {
      var mCount = isFr ? (sCfg.mineCountFrenzy || 4) : (sCfg.mineCountNormal || 3);
      var dropInt = sCfg.dropInterval || 0.30;
      naichongMineDrops.push({
        owner: boss,
        remaining: mCount,
        timer: 0,
        interval: dropInt,
        armDelay: Math.max(0.32, (sCfg.armDelay || 0.45) / castSpeed),
        fuseDuration: sCfg.fuseDuration || 3.2,
        triggerRadius: sCfg.triggerRadius || 64,
        mineRadius: sCfg.mineRadius || 24,
        crossLength: sCfg.crossLength || 235,
        crossWidth: sCfg.crossWidth || 44,
        damage: sCfg.damage || 54,
        blastVisualDuration: sCfg.blastVisualDuration || 0.45,
        maxActiveMines: sCfg.maxActiveMines || 12
      });
      if (naichongMineDrops.length > 3) naichongMineDrops.shift();
      boss.activeSkills.molt_mine = dropInt * mCount + 0.8;
      boss.skillCooldowns.molt_mine = cd;
      return true;
    }

    if (skillId === 'chaos_vortex') {
      var vCount = sCfg.count || 2;
      var maxVort = sCfg.maxActiveVortices || 4;
      var minD = sCfg.spawnMinDist || 165;
      var maxD = sCfg.spawnMaxDist || 340;
      var boundsV = getWorldBoundsPad(200);
      var baseVAng = Math.random() * TWO_PI;
      for (var vi = 0; vi < vCount; vi++) {
        if (chaosVortices.length >= maxVort) chaosVortices.shift();
        var va = baseVAng + vi * Math.PI + randRange(-0.45, 0.45);
        var vd = randRange(minD, maxD);
        var vx = clamp((player ? player.x : boss.x) + Math.cos(va) * vd, boundsV.minX, boundsV.maxX);
        var vy = clamp((player ? player.y : boss.y) + Math.sin(va) * vd, boundsV.minY, boundsV.maxY);
        var pol = (vi % 2 === 0) ? 1 : -1; // 1 = 吸引(冷紫青), -1 = 排斥(暖金橙)
        chaosVortices.push({
          ownerName: getEnemyKillerName(boss) || '奶虫',
          x: vx,
          y: vy,
          radius: sCfg.radius || 265,
          coreRadius: sCfg.coreRadius || 48,
          polarity: pol,
          mode: pol > 0 ? 'attract' : 'repel',
          pullStrength: pol > 0 ? (sCfg.attractStrength || 215) : (sCfg.repelStrength || 205),
          damage: sCfg.coreDamage || 34,
          tickTimer: 0.35,
          tickInterval: sCfg.tickInterval || 0.52,
          timer: sCfg.duration || 5.5,
          maxTimer: sCfg.duration || 5.5
        });
      }
      boss.antennaCharge = Math.max(boss.antennaCharge || 0, 0.92);
      if (A && A.playNaichongZap) A.playNaichongZap();
      boss.activeSkills.chaos_vortex = Math.min(3.0, sCfg.duration || 5.5);
      boss.skillCooldowns.chaos_vortex = cd;
      return true;
    }

    // 8. 硬核新技 1：无敌反伤狂飙冲锋（短蓄力 0.7s -> 极高速冲锋，期间完全无敌并按西格玛规则反伤）
    if (skillId === 'carapace_reflect_dash') {
      if (boss.burrowState !== 'surface' || boss.naichongDashState !== 'idle') return false;
      var wDur = Math.max(0.32, (sCfg.windupDuration != null ? sCfg.windupDuration : 0.7) / castSpeed);
      var dDur = sCfg.dashDuration != null ? sCfg.dashDuration : 1.05;
      var dSpd = isFr ? (sCfg.frenzyDashSpeed || 1040) : (sCfg.dashSpeed || 920);
      var slightSide = (Math.random() < 0.5 ? -1 : 1) * randRange(0.03, 0.09);
      var initDashAng = normalizeAngle(aimToPlayer + slightSide);
      boss.naichongDashState = 'charge';
      boss.naichongDashTimer = wDur;
      boss.naichongDashWindupDuration = wDur;
      boss.naichongDashWindupProgress = 0;
      boss.naichongDashAngle = initDashAng;
      boss.naichongDashDirX = Math.cos(initDashAng);
      boss.naichongDashDirY = Math.sin(initDashAng);
      boss.naichongDashLength = Math.max(840, dSpd * dDur);
      boss.naichongDashWidth = nightmareRange(Math.max(200, (boss.headRadius || 102) * 2.15));
      boss.naichongInvulnReflect = false;
      boss.angle = initDashAng;
      boss.antennaCharge = Math.max(boss.antennaCharge || 0, 1.0);
      if (A && A.playNaichongZap) A.playNaichongZap();
      if (W) {
        W.spawnRing(boss.x, boss.y, (boss.headRadius || 102) * 2.3, '#C084FC', 7, wDur);
        W.spawnFloatingText(boss.x, boss.y - (boss.headRadius || 102) - 18, '⚠️ 甲壳反伤冲锋蓄力！', '#FDE047', true);
      }
      boss.activeSkills.carapace_reflect_dash = wDur + dDur + 0.35;
      boss.skillCooldowns.carapace_reflect_dash = cd;
      return true;
    }

    // 9. 硬核新技 2：绝境缩圈·毒牙合围（以主角为中心 420px 刷出 14 枚发光毒牙球环 + 2 对称逃生缺口，2.8s 缩至 55px）
    if (skillId === 'shrinking_fang_cage') {
      if (shrinkingCages.length >= 2) shrinkingCages.shift();
      var boundsC = getWorldBoundsPad(180);
      var cx = clamp(player ? player.x : boss.x, boundsC.minX, boundsC.maxX);
      var cy = clamp(player ? player.y : boss.y, boundsC.minY, boundsC.maxY);
      var startR = nightmareRange(sCfg.startRadius != null ? sCfg.startRadius : 420);
      var minR = nightmareRange(sCfg.minRadius != null ? sCfg.minRadius : 55);
      var shrinkDur = (sCfg.duration != null ? sCfg.duration : 2.8) / speedMult;
      var warnDurC = Math.max(0.42, (sCfg.warnDuration != null ? sCfg.warnDuration : 0.72) / castSpeed);
      var orbTotal = nightmareVolleyCount(sCfg.orbCount != null ? sCfg.orbCount : 14);
      if (orbTotal % 2 !== 0) orbTotal += 1;
      var perHalf = orbTotal / 2;
      var gapHalfRad = sCfg.gapWidthDeg != null ? (sCfg.gapWidthDeg * Math.PI / 360) : 0.42;
      var baseRot = Math.random() * TWO_PI;
      var rotDirC = Math.random() < 0.5 ? 1 : -1;
      var rotSpdC = (isFr ? (sCfg.frenzyRotSpeed || 0.36) : (sCfg.rotSpeed || 0.24)) * rotDirC * speedMult;
      var orbs = [];
      for (var half = 0; half < 2; half++) {
        var arcStart = half * Math.PI + gapHalfRad;
        var arcEnd = (half + 1) * Math.PI - gapHalfRad;
        var arcSpan = Math.max(0.2, arcEnd - arcStart);
        for (var oi = 0; oi < perHalf; oi++) {
          var fracO = perHalf > 1 ? (oi / (perHalf - 1)) : 0.5;
          var relAng = arcStart + arcSpan * fracO;
          var worldAng = normalizeAngle(baseRot + relAng);
          orbs.push({
            relAngle: relAng,
            angle: worldAng,
            x: cx + Math.cos(worldAng) * startR,
            y: cy + Math.sin(worldAng) * startR,
            dead: false
          });
        }
      }
      shrinkingCages.push({
        id: nextUid++,
        ownerName: getEnemyKillerName(boss) || '奶虫',
        x: cx,
        y: cy,
        radius: startR,
        currentRadius: startR,
        startRadius: startR,
        minRadius: minR,
        warnTimer: warnDurC,
        warnDuration: warnDurC,
        timer: shrinkDur,
        shrinkDuration: shrinkDur,
        rot: baseRot,
        rotSpeed: rotSpdC,
        gapCount: 2,
        gapWidthRad: gapHalfRad * 2,
        gaps: [
          { center: baseRot, halfWidth: gapHalfRad, relative: false },
          { center: baseRot + Math.PI, halfWidth: gapHalfRad, relative: false }
        ],
        orbCount: orbTotal,
        orbRadius: sCfg.orbRadius || 13,
        damage: sCfg.damage || 84,
        hitCooldown: 0,
        orbs: orbs
      });
      if (A && A.playNaichongWeb) A.playNaichongWeb();
      if (W) {
        W.spawnRing(cx, cy, startR, '#C084FC', 6, 0.42);
        W.spawnFloatingText(cx, cy - 58, '🟣 毒牙合围！寻找绿青缺口突围！', '#E879F9', true);
      }
      boss.activeSkills.shrinking_fang_cage = warnDurC + shrinkDur;
      boss.skillCooldowns.shrinking_fang_cage = cd;
      return true;
    }

    // 10. 二阶段专属高规格技能：深渊裂隙（硬门槛 boss.phase >= 2）
    if (skillId === 'abyss_rift') {
      if ((boss.phase || 1) < 2) return false;
      var riftCount = sCfg.riftCount || 3;
      var spawnDistMin = sCfg.spawnDistMin != null ? sCfg.spawnDistMin : 180;
      var spawnDistMax = sCfg.spawnDistMax != null ? sCfg.spawnDistMax : 340;
      var warnDurR = Math.max(0.62, (sCfg.warnDuration || 1.05) / castSpeed);
      var actDurR = sCfg.activeDuration || 1.35;
      var crossLen = sCfg.crossLength || 775;
      var crossW = sCfg.crossWidth || 35;
      var riftDmg = sCfg.damage || 96;
      var riftTick = sCfg.tickInterval || 0.34;
      var riftOrbCount = sCfg.orbCount || 5;
      var riftOrbSpeed = (sCfg.orbSpeed || 235) * speedMult;
      var riftOrbDmg = sCfg.orbDamage || 48;
      var riftOrbR = sCfg.orbRadius || 12.5;
      var boundsR = getWorldBoundsPad(140);
      var anchorX = player ? player.x : boss.x;
      var anchorY = player ? player.y : boss.y;
      var baseRiftAng = Math.random() * TWO_PI;
      var stepAng = TWO_PI / riftCount;
      for (var idx = 0; idx < riftCount; idx++) {
        if (abyssRifts.length >= 6) abyssRifts.shift();
        var rAng = baseRiftAng + idx * stepAng;
        var rDist = randRange(spawnDistMin, spawnDistMax);
        var rx = clamp(anchorX + Math.cos(rAng) * rDist, boundsR.minX, boundsR.maxX);
        var ry = clamp(anchorY + Math.sin(rAng) * rDist, boundsR.minY, boundsR.maxY);
        abyssRifts.push({
          x: rx,
          y: ry,
          rot: idx * 0.52 + Math.random() * 0.4,
          state: 'warn',
          timer: warnDurR,
          maxWarn: warnDurR,
          activeTimer: actDurR,
          maxActive: actDurR,
          tickTimer: 0,
          firedOrbs: false,
          crossLength: crossLen,
          crossWidth: crossW,
          damage: riftDmg,
          tickInterval: riftTick,
          orbCount: riftOrbCount,
          orbSpeed: riftOrbSpeed,
          orbDamage: riftOrbDmg,
          orbRadius: riftOrbR,
          ownerName: '深渊奶虫',
          dead: false
        });
      }
      if (callbacks.onScreenShake) callbacks.onScreenShake(12);
      if (W) {
        W.spawnFloatingText(boss.x, boss.y - (boss.headRadius || 102) - 26, '👁️ 深渊裂隙！', '#E879F9', true);
      }
      boss.activeSkills.abyss_rift = warnDurR + actDurR;
      boss.skillCooldowns.abyss_rift = cd;
      return true;
    }

    // 11. 深渊二阶段专属技能：猩瞳·天罚落雷阵（3 波追击落雷收束，每波留逃生缺口）
    if (skillId === 'abyss_judgement') {
      if ((boss.phase || 1) < 2) return false;
      var jCounts = sCfg.waveCounts || [3, 4, 5];
      var jInterval = sCfg.waveInterval || 0.58;
      var jWarn = Math.max(0.72, (sCfg.warnDuration || 1.05) / castSpeed);
      var jRad = sCfg.radius || 85;
      var jDmg = sCfg.damage || 108;
      var jPoolDur = sCfg.poolDuration || 2.0;
      var jPoolDmg = sCfg.poolDamage || 32;
      var jOrbN = sCfg.orbCount || 3;
      var jOrbSpd = (sCfg.orbSpeed || 215) * speedMult;
      var jOrbDmg = sCfg.orbDamage || 44;
      var jBounds = getWorldBoundsPad(120);
      for (var jw = 0; jw < jCounts.length; jw++) {
        (function (waveIdx, cnt) {
          var fireWave = function () {
            if (boss.dead || !player || player.dead) return;
            var baseA = Math.random() * TWO_PI;
            var px0 = player.x + (player.vx || 0) * 0.25 * waveIdx;
            var py0 = player.y + (player.vy || 0) * 0.25 * waveIdx;
            for (var ji = 0; ji < cnt; ji++) {
              var ja = baseA + (TWO_PI / (cnt + 1)) * ji;
              var jd = waveIdx === 0 ? randRange(70, 210) : randRange(80, 260);
              var jx = clamp(px0 + Math.cos(ja) * jd, jBounds.minX, jBounds.maxX);
              var jy = clamp(py0 + Math.sin(ja) * jd, jBounds.minY, jBounds.maxY);
              (function (tx, ty) {
                spawnCircleTelegraph(tx, ty, jRad, jWarn, function () {
                  if (boss.dead) return;
                  if (W) {
                    W.spawnRing(tx, ty, jRad * 1.15, '#E879F9', 8, 0.42);
                    W.spawnBurst(tx, ty, 12, '#A855F7', 190, 'dot');
                  }
                  if (callbacks.onScreenShake) callbacks.onScreenShake(7);
                  if (player && !player.dead && Math.hypot(player.x - tx, player.y - ty) <= jRad + player.radius * 0.85 && global.NaiwaSkills) {
                    global.NaiwaSkills.damagePlayer(jDmg, tx, ty, enemies, makeDamageOpts('深渊奶虫', '猩瞳天罚', { isBeam: true, isNightmarePurple: true }));
                  }
                  var jp = spawnAcidPool(tx, ty, Math.round(jRad * 0.72), jPoolDur, jPoolDmg, false, '深渊奶虫', '天罚焦雷');
                  if (jp) jp.isNightmarePurple = true;
                  for (var ok = 0; ok < jOrbN; ok++) {
                    var oa = Math.PI * 0.25 + (TWO_PI / jOrbN) * ok;
                    var oEp = spawnEnemyProjectile(tx, ty, Math.cos(oa) * jOrbSpd, Math.sin(oa) * jOrbSpd, jOrbDmg, sCfg.orbRadius || 11, '#E879F9', false, 0, 'abyss_star', 520);
                    if (oEp) { oEp.isNightmarePurple = true; tagHazardSource(oEp, boss, '天罚紫星'); }
                  }
                });
              })(jx, jy);
            }
          };
          if (waveIdx === 0) fireWave();
          else scheduleBossEvent(waveIdx * jInterval, fireWave);
        })(jw, jCounts[jw]);
      }
      if (W) W.spawnFloatingText(boss.x, boss.y - (boss.headRadius || 108) - 26, '⛈️ 猩瞳·天罚落雷阵！', '#F0ABFC', true);
      boss.activeSkills.abyss_judgement = jCounts.length * jInterval + jWarn;
      boss.skillCooldowns.abyss_judgement = cd;
      return true;
    }

    // 12. 深渊二阶段专属技能：深渊日食·万瞳星陨（头/中/尾三连错拍震波 + 留缝双环紫星 + 收缩毒牙笼）
    if (skillId === 'abyss_eclipse') {
      if ((boss.phase || 1) < 2) return false;
      var ecWarn = Math.max(0.82, (sCfg.warnDuration || 1.25) / castSpeed);
      var ecWaves = sCfg.waveSpeeds || [340, 300, 260];
      var ecWaveDmg = sCfg.waveDamage || 44;
      var ecOrbN = sCfg.orbRingCount || 12;
      var ecOrbSpd = (sCfg.orbSpeed || 255) * speedMult;
      var ecOrbDmg = sCfg.orbDamage || 50;
      if (W) {
        W.spawnRing(boss.x, boss.y, 290, '#A855F7', 10, ecWarn);
        W.spawnRing(boss.x, boss.y, 195, '#FACC15', 6, ecWarn);
        W.spawnFloatingText(boss.x, boss.y - (boss.headRadius || 108) - 28, '🌑 深渊日食·万瞳星陨！', '#F0ABFC', true);
      }
      if (callbacks.onScreenShake) callbacks.onScreenShake(12);
      scheduleBossEvent(ecWarn, function () {
        if (boss.dead) return;
        var segs = (boss.segments && boss.segments.length >= 3) ? boss.segments : [boss];
        var nodes = [segs[0], segs[Math.floor(segs.length * 0.5)], segs[segs.length - 1]];
        for (var ni = 0; ni < nodes.length; ni++) {
          var nd = nodes[ni] || boss;
          var ew = spawnSonicWave(nd.x, nd.y, ecWaves[ni % ecWaves.length], 680, ecWaveDmg, true, 12, false, { owner: boss, ownerName: '深渊奶虫', skillName: '深渊日食波' });
          if (ew) ew.isNightmarePurple = true;
        }
        var gapA = Math.random() * TWO_PI;
        for (var oi = 0; oi < ecOrbN; oi++) {
          var oa = (TWO_PI / ecOrbN) * oi + gapA;
          var d1 = Math.abs(Math.atan2(Math.sin(oa - gapA), Math.cos(oa - gapA)));
          var d2 = Math.abs(Math.atan2(Math.sin(oa - (gapA + Math.PI)), Math.cos(oa - (gapA + Math.PI))));
          if (d1 < 0.39 || d2 < 0.39) continue;
          var ep = spawnEnemyProjectile(boss.x, boss.y, Math.cos(oa) * ecOrbSpd, Math.sin(oa) * ecOrbSpd, ecOrbDmg, sCfg.orbRadius || 12, '#E879F9', false, 0, 'abyss_star', 860);
          if (ep) { ep.isNightmarePurple = true; tagHazardSource(ep, boss, '日食紫星'); }
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(15);
      });
      scheduleBossEvent(ecWarn + (sCfg.cageDelay || 1.35), function () {
        if (boss.dead || !player || player.dead || shrinkingCages.length >= 1) return;
        var cStartR = sCfg.cageStartRadius || 380;
        var cMinR = sCfg.cageMinRadius || 58;
        var cGapHalf = ((sCfg.cageGapWidthDeg || 46) * Math.PI / 180) * 0.5;
        var cRot = Math.random() * TWO_PI;
        var cOrbs = [];
        for (var ci = 0; ci < 2; ci++) {
          var aStart = ci * Math.PI + cGapHalf;
          var aSpan = Math.PI - cGapHalf * 2;
          for (var j = 0; j < 7; j++) {
            var relA = aStart + aSpan * ((j + 0.5) / 7);
            var wA = normalizeAngle(cRot + relA);
            cOrbs.push({ relAngle: relA, angle: wA, x: player.x + Math.cos(wA) * cStartR, y: player.y + Math.sin(wA) * cStartR, dead: false });
          }
        }
        shrinkingCages.push({
          id: nextUid++, ownerName: '深渊奶虫', x: player.x, y: player.y,
          radius: cStartR, currentRadius: cStartR, startRadius: cStartR, minRadius: cMinR,
          warnTimer: 0.72, warnDuration: 0.72, timer: 2.3, shrinkDuration: 2.3,
          rot: cRot, rotSpeed: 0.34, gapCount: 2, gapWidthRad: cGapHalf * 2,
          gaps: [{ center: cRot, halfWidth: cGapHalf, relative: false }, { center: cRot + Math.PI, halfWidth: cGapHalf, relative: false }],
          orbCount: 14, orbRadius: 13, damage: sCfg.cageDamage || 88, hitCooldown: 0, orbs: cOrbs
        });
        boss.activeSkills.shrinking_fang_cage = Math.max(boss.activeSkills.shrinking_fang_cage || 0, 3.02);
        boss.skillCooldowns.shrinking_fang_cage = Math.max(boss.skillCooldowns.shrinking_fang_cage || 0, 5.5);
      });
      boss.activeSkills.abyss_eclipse = ecWarn + (sCfg.cageDelay || 1.30) + 1.4;
      boss.skillCooldowns.abyss_eclipse = cd;
      return true;
    }

    return false;
  }

  function detonateMoltMine(mine, player) {
    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;
    var cLen = mine.crossLength || 235;
    var cHalfW = (mine.crossWidth || 44) * 0.5;
    var blastDur = mine.blastVisualDuration || 0.45;
    if (moltCrossBlasts.length >= 16) moltCrossBlasts.shift();
    moltCrossBlasts.push({
      x: mine.x,
      y: mine.y,
      crossLength: cLen,
      crossWidth: mine.crossWidth || 44,
      timer: blastDur,
      maxTimer: blastDur,
      angle: 0
    });
    if (W) {
      W.spawnRing(mine.x, mine.y, 92, '#FACC15', 5, 0.32);
      W.spawnBurst(mine.x, mine.y, 12, '#FB923C', 210, 'dot');
    }
    if (A && A.playNaichongBurrow) A.playNaichongBurrow();
    if (callbacks.onScreenShake) callbacks.onScreenShake(5.5);

    if (player && !player.dead) {
      var dx = Math.abs(player.x - mine.x);
      var dy = Math.abs(player.y - mine.y);
      var pr = player.radius * 0.8;
      var inHoriz = (dx <= cLen + pr && dy <= cHalfW + pr);
      var inVert = (dy <= cLen + pr && dx <= cHalfW + pr);
      if ((inHoriz || inVert) && global.NaiwaSkills && global.NaiwaSkills.damagePlayer) {
        global.NaiwaSkills.damagePlayer(mine.damage || 54, mine.x, mine.y, enemies, makeDamageOpts(mine.ownerName || '奶虫', '蜕壳地雷'));
      }
    }
  }

  function startNaichongAbyssTransition(boss) {
    if (runStats) runStats.bossesDefeated.naichongP1 = true;
    boss.hp = 0;
    boss.noHeal = true;
    boss.invulnerable = true;
    boss.abyssTransition = boss.cfg.abyss.transitionDuration;
    boss.naichongInvulnReflect = false;
    boss.naichongDashState = 'idle';
    boss.burrowState = 'surface';
    boss.burrowProgress = 0;
    boss.vx = boss.vy = boss.kbVx = boss.kbVy = 0;
    boss.antennaCharge = 1;
    trueFightState = 'naichong_abyss_transition';
    clearNaichongHazards();
    clearEnemyProjectiles(boss.x, boss.y, 1100);
    telegraphs.length = 0;
    scheduledEvents.length = 0;
    var W = global.NaiwaWorld;
    if (W) {
      W.spawnRing(boss.x, boss.y, 760, '#a855f7', 15, 1.15);
      W.spawnRing(boss.x, boss.y, 540, '#e879f9', 9, 0.72);
      W.spawnBurst(boss.x, boss.y, 36, '#a855f7', 285, 'dot');
    }
    if (global.NaiwaAudio && global.NaiwaAudio.playNaichongZap) global.NaiwaAudio.playNaichongZap();
    if (callbacks.onScreenShake) callbacks.onScreenShake(22);
    if (callbacks.onAlert) {
      callbacks.onAlert('☠️ 深渊觉醒', '禁忌「奶虫」蜕变进入二阶段！！', '黑紫雷暴正在聚集。', 'phase2_crimson');
    }
  }

  function updateNaichongAbyssTransition(boss, dt, player) {
    var abyss = boss.cfg.abyss;
    boss.abyssTransition = Math.max(0, boss.abyssTransition - dt);
    if (boss.abyssTransition > 0) return;
    boss.phase = 2;
    boss.p2Elapsed = 0;
    boss.freqMult = 1;
    if (runStats) runStats.maxNaichongP2Ramp = 1;
    boss.castSpeedMult = 1;
    boss.hazardSpeedMult = 1;
    boss.noHeal = true;
    boss.maxHp = Math.round(boss.cfg.hp * abyss.hpMultiplier);
    boss.hp = boss.maxHp;
    if (boss.cfg && boss.cfg.milkArmor) initMilkArmor(boss, boss.cfg.milkArmor);
    boss.speed = boss.cfg.speed * getNaichongNightmareSpeedScale(getCfg()) * abyss.speedMultiplier;
    boss.isFrenzy = false;
    boss.invulnerable = false;
    boss.hitFlash = 0;
    clearEnemySlows(boss);
    boss.activeSkills = {};
    for (var i = 0; i < NAICHONG_SKILL_IDS.length; i++) {
      var skill = NAICHONG_SKILL_IDS[i];
      boss.skillCooldowns[skill] = 0.75 + i * 0.12;
    }
    boss.activeSkillCount = 0;
    boss.staggerTimer = 0;
    boss.schedulerTimer = 0;
    boss.summonTimer = abyss.summonInterval;
    boss.poisonWormTimer = abyss.wormInterval;
    // 严格保留跨一/二阶段累计的 poisonOrbCastCount 与 poisonOrbTimer，严禁重置为 0
    if (boss.poisonOrbCastCount == null) boss.poisonOrbCastCount = 0;
    if (boss.poisonOrbTimer == null) boss.poisonOrbTimer = 15.0;
    pickNaichongOvershootTarget(boss, player);
    syncNaichongSegmentProxies(boss);
    trueFightState = 'naichong_battle';
    var W = global.NaiwaWorld;
    if (W) {
      W.spawnRing(boss.x, boss.y, 620, '#e879f9', 12, 0.8);
      W.spawnRing(boss.x, boss.y, 440, '#FACC15', 8, 0.62);
    }
    if (callbacks.onScreenShake) callbacks.onScreenShake(18);
  }

  function updateNaichongSpawns(boss, dt, player, abyss) {
    var pwCfg = boss.cfg.poisonWorm || {};
    var wormInterval = abyss ? abyss.wormInterval : (boss.isFrenzy ? (pwCfg.frenzySpawnInterval || 1.25) : (pwCfg.spawnInterval || 1.45));
    boss.poisonWormTimer -= dt;
    if (boss.poisonWormTimer <= 1e-9) {
      boss.poisonWormTimer = spawnPoisonWorm(boss, player) ? boss.poisonWormTimer + wormInterval : 0.65;
    }

    // 开战 24s 内保底圣光召唤 1 次二阶段奶鸽，后续仍在召唤池中可多次复出
    var naigeGuarSec = (boss.cfg.summons && boss.cfg.summons.naigeGuaranteeSec != null) ? boss.cfg.summons.naigeGuaranteeSec : 24.0;
    if (!naichongNaigeGuaranteed && (boss.battleElapsed || 0) >= naigeGuarSec && !hasAliveOrDescendingNaige()) {
      if (spawnNaichongNaigeDescent(boss, player)) {
        naichongNaigeGuaranteed = true;
      }
    }

    var summonInterval = abyss ? abyss.summonInterval : ((boss.cfg.summons || {}).interval || 18);
    boss.summonTimer -= dt;
    if (boss.summonTimer <= 1e-9) {
      boss.summonTimer = spawnNaichongSummon(boss, player) ? boss.summonTimer + summonInterval : 2.5;
    }
  }

  function updateNaichong(boss, dt, player, elapsedSec) {
    var ncCfg = boss.cfg || getCfg().NAICHONG || {};
    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;
    if (boss.abyssTransition > 0) {
      updateNaichongAbyssTransition(boss, dt, player);
      return;
    }
    var abyss = boss.phase === 2 ? ncCfg.abyss : null;
    if (abyss) {
      boss.p2Elapsed += dt;
      var ramp = 1 - Math.exp(-boss.p2Elapsed / 45);
      boss.freqMult = 1 + 0.96 * ramp;
      if (runStats) runStats.maxNaichongP2Ramp = Math.max(runStats.maxNaichongP2Ramp, boss.freqMult);
      boss.castSpeedMult = 1 + 0.92 * ramp;
      boss.hazardSpeedMult = Math.min(1.95, 1 + 0.70 * ramp);
      if (boss.p2Elapsed - dt < abyss.growthDuration) {
        var growth = Math.min(1, boss.p2Elapsed / abyss.growthDuration);
        var remaining = growth - 1;
        var scale = 1 + abyss.radiusGrowth * (1 + 2.2 * remaining * remaining * remaining + 1.2 * remaining * remaining);
        for (var i = 0; i < boss.segments.length; i++) {
          boss.segments[i].radius = ncCfg.segmentRadii[i] * scale;
        }
        boss.radius = boss.headRadius = boss.segments[0].radius;
      }
    }
    var bounds = getWorldBoundsPad((boss.headRadius || 102) + 26);

    // 同步头部动画衰减与反伤内置冷却
    if (boss.antennaCharge > 0) boss.antennaCharge = Math.max(0, boss.antennaCharge - dt * 0.48);
    if (boss.tailCharge > 0) boss.tailCharge = Math.max(0, boss.tailCharge - dt * 1.15);
    if ((boss.reflectHitCooldown || 0) > 0) {
      boss.reflectHitCooldown = Math.max(0, boss.reflectHitCooldown - dt);
    }
    if (boss.abyssSoul && (boss.abyssSoul.empowerCd || 0) > 0) {
      boss.abyssSoul.empowerCd = Math.max(0, boss.abyssSoul.empowerCd - dt);
    }
    if (boss.phase === 2 && W && Math.random() < dt * 2.2) {
      var aAng = Math.random() * TWO_PI;
      var aRad = (boss.radius || 108) * (1.2 + Math.random() * 1.1);
      W.spawnBurst(boss.x + Math.cos(aAng) * aRad, boss.y + Math.sin(aAng) * aRad, 2, '#E879F9', 150, 'dot');
    }

    // 1) 东北巨洞 2.2s 逐节钻出演出（霸体免疫偷刀）
    if (boss.emergeProgress < 1) {
      boss.emergeTimer += dt;
      boss.emergeProgress = clamp(boss.emergeTimer / Math.max(0.4, boss.emergeDuration || 2.2), 0, 1);
      boss.invulnerable = true;
      var emergeSpd = 210;
      boss.vx = Math.cos(boss.angle) * emergeSpd;
      boss.vy = Math.sin(boss.angle) * emergeSpd;
      boss.x = clamp(boss.x + boss.vx * dt, bounds.minX, bounds.maxX);
      boss.y = clamp(boss.y + boss.vy * dt, bounds.minY, bounds.maxY);
      boss.facing = boss.vx < 0 ? -1 : 1;
      updateNaichongSegments(boss, dt, true);
      syncNaichongSegmentProxies(boss);

      if (W && Math.random() < 0.35) {
        W.spawnBurst(boss.burrowOriginX, boss.burrowOriginY, 2, '#784824', 170, 'dot');
      }

      if (boss.emergeProgress >= 1) {
        boss.emergeProgress = 1;
        boss.invulnerable = false;
        trueFightState = 'naichong_battle';
        pickNaichongOvershootTarget(boss, player);
        if (callbacks.onNaichongBattleStart) callbacks.onNaichongBattleStart(boss);
        if (callbacks.onAlert) {
          callbacks.onAlert(
            '🐛 禁忌开战',
            '「奶虫」完全钻出！极限生存战正式打响！！',
            '善用场地奶糖与急救血包，切忌被粘网与乱流漩涡封死走位！',
            'rage'
          );
        }
      }
      return;
    }

    // 2) 钻地乱窜突袭状态机（diving -> underground -> emerging -> surface）
    boss.battleElapsed = (boss.battleElapsed || 0) + dt;
    // 跨一/二阶段累计活跃战斗计时（3 分钟起每 1.4s 留永久腐蚀毒液）
    updateNaichongPermanentSlime(boss, dt);
    // 半图追踪毒气弹独立固定时钟（严禁乘 freqMult：首次 12.0s，后续每 15.0s）
    boss.poisonOrbTimer = (boss.poisonOrbTimer != null ? boss.poisonOrbTimer : 12.0) - dt;
    if (boss.poisonOrbTimer <= 0 && boss.burrowState !== 'underground') {
      if (spawnNaichongPoisonOrb(boss, player)) {
        boss.poisonOrbTimer = 15.0;
      } else {
        boss.poisonOrbTimer = 0.5;
      }
    }
    updateNaichongSpawns(boss, dt, player, abyss);
    var brCfg = (ncCfg.skills && ncCfg.skills.burrow_rush) || {};
    if (boss.burrowState === 'diving') {
      var dTotal = boss.burrowDiveDuration || brCfg.diveDuration || 0.65;
      boss.burrowTimer -= dt;
      boss.burrowProgress = clamp(1 - boss.burrowTimer / dTotal, 0, 1);
      var diveSpd = (ncCfg.speed || 288) * 0.55;
      boss.x = clamp(boss.x + Math.cos(boss.angle) * diveSpd * dt, bounds.minX, bounds.maxX);
      boss.y = clamp(boss.y + Math.sin(boss.angle) * diveSpd * dt, bounds.minY, bounds.maxY);
      updateNaichongSegments(boss, dt, false);
      syncNaichongSegmentProxies(boss);
      if (boss.burrowTimer <= 0) {
        boss.burrowState = 'underground';
        boss.burrowProgress = 0;
        boss.burrowTimer = brCfg.undergroundDuration || 2.0;
        boss.burrowTrailAccum = 0;
        pickNaichongOvershootTarget(boss, player);
      }
      return;
    }

    if (boss.burrowState === 'underground') {
      boss.burrowTimer -= dt;
      boss.burrowCurveTimer -= dt;
      if (boss.burrowCurveTimer <= 0) {
        boss.burrowCurveTimer = randRange(0.38, 0.72);
        boss.burrowCurveDir = -boss.burrowCurveDir;
        pickNaichongOvershootTarget(boss, player);
      }
      var desiredUgAng = Math.atan2(boss.targetY - boss.y, boss.targetX - boss.x);
      var ugDiff = normalizeAngle(desiredUgAng - boss.angle);
      boss.angle = normalizeAngle(boss.angle + clamp(ugDiff, -3.2 * dt, 3.2 * dt) + boss.burrowCurveDir * 1.45 * dt);
      var ugSpd = boss.isFrenzy ? (brCfg.frenzyUndergroundSpeed || 515) : (brCfg.undergroundSpeed || 455);
      var nextUgX = boss.x + Math.cos(boss.angle) * ugSpd * dt;
      var nextUgY = boss.y + Math.sin(boss.angle) * ugSpd * dt;
      if (nextUgX < bounds.minX || nextUgX > bounds.maxX) {
        boss.angle = normalizeAngle(Math.PI - boss.angle);
        nextUgX = clamp(nextUgX, bounds.minX, bounds.maxX);
      }
      if (nextUgY < bounds.minY || nextUgY > bounds.maxY) {
        boss.angle = normalizeAngle(-boss.angle);
        nextUgY = clamp(nextUgY, bounds.minY, bounds.maxY);
      }
      boss.x = nextUgX;
      boss.y = nextUgY;
      updateNaichongSegments(boss, dt, false);
      syncNaichongSegmentProxies(boss);

      // 沿潜行弯曲路线留下翻土预警轨
      boss.burrowTrailAccum += dt;
      var tInt = brCfg.trailInterval || 0.11;
      if (boss.burrowTrailAccum >= tInt) {
        boss.burrowTrailAccum = 0;
        if (burrowTrails.length >= 28) burrowTrails.shift();
        burrowTrails.push({
          x: boss.x,
          y: boss.y,
          radius: 44,
          angle: boss.angle,
          life: brCfg.trailLife || 0.95,
          maxLife: brCfg.trailLife || 0.95
        });
      }

      if (boss.burrowTimer <= 0) {
        boss.burrowState = 'emerging';
        boss.burrowProgress = 0;
        var emWarn = boss.burrowEmergeDuration || brCfg.emergeWarnDuration || 0.48;
        boss.burrowTimer = emWarn;
        boss._eruptTriggered = false;
        spawnCircleTelegraph(boss.x, boss.y, brCfg.eruptRadius || 124, emWarn, null);
      }
      return;
    }

    if (boss.burrowState === 'emerging') {
      var eTotal = boss.burrowEmergeDuration || brCfg.emergeWarnDuration || 0.48;
      boss.burrowTimer -= dt;
      boss.burrowProgress = clamp(1 - boss.burrowTimer / eTotal, 0, 1);
      if (!boss._eruptTriggered && boss.burrowProgress >= 0.45) {
        boss._eruptTriggered = true;
        if (A && A.playNaichongBurrow) A.playNaichongBurrow();
        if (callbacks.onScreenShake) callbacks.onScreenShake(12);
        var eRad = brCfg.eruptRadius || 124;
        if (W) {
          W.spawnRing(boss.x, boss.y, eRad * 1.45, '#F59E0B', 8, 0.45);
          W.spawnBurst(boss.x, boss.y, 22, '#784824', 240, 'dot');
        }
        if (player && !player.dead && Math.hypot(player.x - boss.x, player.y - boss.y) <= eRad + player.radius) {
          if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer) {
            global.NaiwaSkills.damagePlayer(brCfg.eruptDamage || 58, boss.x, boss.y, enemies, makeDamageOpts(getEnemyKillerName(boss) || '奶虫', '破土冲击'));
          }
        }
        // 破土瞬间 360° 爆出 10~12 枚碎石弹
        var rockN = nightmareVolleyCount(boss.isFrenzy ? (brCfg.eruptProjFrenzy || 12) : (brCfg.eruptProjNormal || 10));
        var rockSpd = (brCfg.eruptProjSpeed || 365) * (boss.hazardSpeedMult || 1);
        var rockDmg = brCfg.eruptProjDamage || 46;
        var rockR = brCfg.eruptProjRadius || 10;
        var baseR = Math.random() * TWO_PI;
        for (var ri = 0; ri < rockN; ri++) {
          var rAng = baseR + (TWO_PI / rockN) * ri;
          tagHazardSource(spawnEnemyProjectile(
            boss.x,
            boss.y,
            Math.cos(rAng) * rockSpd,
            Math.sin(rAng) * rockSpd,
            rockDmg,
            rockR,
            '#F59E0B',
            false,
            0,
            'naichong_rock'
          ), boss, '破土碎石');
        }
      }
      updateNaichongSegments(boss, dt, false);
      syncNaichongSegmentProxies(boss);
      if (boss.burrowTimer <= 0) {
        boss.burrowState = 'surface';
        boss.burrowProgress = 0;
        pickNaichongOvershootTarget(boss, player);
      }
      return;
    }

    // 3) 地面运动态：优先处理「无敌反伤狂飙冲锋」(charge / dash)，否则走高速大惯性乱撞不锁头 AI
    var dashCfg = (ncCfg.skills && ncCfg.skills.carapace_reflect_dash) || {};
    var isDashingMode = boss.naichongDashState === 'charge' || boss.naichongDashState === 'dash';
    if (boss.naichongDashState === 'charge') {
      boss.naichongDashTimer -= dt;
      boss.naichongInvulnReflect = false;
      var wTotal = Math.max(0.1, boss.naichongDashWindupDuration || dashCfg.windupDuration || 0.7);
      boss.naichongDashWindupProgress = clamp(1 - boss.naichongDashTimer / wTotal, 0, 1);
      // 蓄力前 70% 轻微调整朝向，后 30% 锁角留出横向规避窗口
      if (player && boss.naichongDashWindupProgress < 0.70) {
        var wantDashAng = Math.atan2(player.y - boss.y, player.x - boss.x);
        var dDiff = normalizeAngle(wantDashAng - boss.naichongDashAngle);
        boss.naichongDashAngle = normalizeAngle(boss.naichongDashAngle + clamp(dDiff, -2.4 * dt, 2.4 * dt));
        boss.naichongDashDirX = Math.cos(boss.naichongDashAngle);
        boss.naichongDashDirY = Math.sin(boss.naichongDashAngle);
        boss.angle = boss.naichongDashAngle;
      }
      boss.vx = 0;
      boss.vy = 0;
      boss.facing = Math.cos(boss.angle) < 0 ? -1 : 1;
      if (W && Math.random() < 0.45) {
        W.spawnBurst(boss.x, boss.y, 1, Math.random() < 0.5 ? '#C084FC' : '#FDE047', 135, 'dot');
      }
      if (boss.naichongDashTimer <= 0) {
        boss.naichongDashState = 'dash';
        boss.naichongDashTimer = dashCfg.dashDuration || 1.05;
        boss.naichongInvulnReflect = true;
        boss.naichongDashDirX = Math.cos(boss.naichongDashAngle);
        boss.naichongDashDirY = Math.sin(boss.naichongDashAngle);
        boss.angle = boss.naichongDashAngle;
        // 设定远端轻微过冲目标（大惯性冲过主角，不死锁头）
        var overDist = (boss.naichongDashLength || 960) * 1.15;
        boss.naichongDashTargetX = clamp(boss.x + boss.naichongDashDirX * overDist, bounds.minX, bounds.maxX);
        boss.naichongDashTargetY = clamp(boss.y + boss.naichongDashDirY * overDist, bounds.minY, bounds.maxY);
        if (A && A.playNaichongEmerge) A.playNaichongEmerge();
        if (callbacks.onScreenShake) callbacks.onScreenShake(12);
        if (W) {
          W.spawnRing(boss.x, boss.y, (boss.headRadius || 102) * 2.8, '#FACC15', 9, 0.42);
          W.spawnRing(boss.x, boss.y, (boss.headRadius || 102) * 2.0, '#A855F7', 6, 0.34);
          W.spawnBurst(boss.x, boss.y, 20, '#FDE047', 260, 'dot');
          W.spawnFloatingText(boss.x, boss.y - (boss.headRadius || 102) - 20, '🛡️ 无敌反伤狂飙冲锋！！', '#E879F9', true);
        }
      }
      updateNaichongSegments(boss, dt, false);
      syncNaichongSegmentProxies(boss);
    } else if (boss.naichongDashState === 'dash') {
      boss.naichongDashTimer -= dt;
      boss.naichongInvulnReflect = true;
      boss.damage = dashCfg.damage || 138;
      var dashSpd = boss.isFrenzy ? (dashCfg.frenzyDashSpeed || 1040) : (dashCfg.dashSpeed || 920);
      // 大惯性微弱偏航（仅在远离主角时略微带弧，绝不死锁头，确保高速过冲）
      if (player) {
        var distToP = Math.hypot(player.x - boss.x, player.y - boss.y);
        if (distToP > 260) {
          var pAng = Math.atan2(player.y - boss.y, player.x - boss.x);
          var pDiff = normalizeAngle(pAng - boss.naichongDashAngle);
          if (Math.abs(pDiff) < 0.75) {
            var gentleTurn = Math.min(0.65, (dashCfg.turnRate || 1.35) * 0.45);
            boss.naichongDashAngle = normalizeAngle(boss.naichongDashAngle + clamp(pDiff, -gentleTurn * dt, gentleTurn * dt));
          }
        }
      }
      boss.angle = boss.naichongDashAngle;
      boss.naichongDashDirX = Math.cos(boss.angle);
      boss.naichongDashDirY = Math.sin(boss.angle);
      boss.vx = boss.naichongDashDirX * dashSpd;
      boss.vy = boss.naichongDashDirY * dashSpd;
      var dnx = boss.x + boss.vx * dt;
      var dny = boss.y + boss.vy * dt;
      var dashBounce = false;
      if (dnx < bounds.minX) {
        dnx = bounds.minX;
        boss.vx = Math.abs(boss.vx);
        dashBounce = true;
      } else if (dnx > bounds.maxX) {
        dnx = bounds.maxX;
        boss.vx = -Math.abs(boss.vx);
        dashBounce = true;
      }
      if (dny < bounds.minY) {
        dny = bounds.minY;
        boss.vy = Math.abs(boss.vy);
        dashBounce = true;
      } else if (dny > bounds.maxY) {
        dny = bounds.maxY;
        boss.vy = -Math.abs(boss.vy);
        dashBounce = true;
      }
      if (dashBounce) {
        boss.naichongDashAngle = Math.atan2(boss.vy, boss.vx);
        boss.angle = boss.naichongDashAngle;
        if (callbacks.onScreenShake) callbacks.onScreenShake(9);
        if (W) W.spawnRing(dnx, dny, 180, '#C084FC', 8, 0.38);
      }
      boss.x = dnx;
      boss.y = dny;
      boss.facing = Math.cos(boss.angle) < 0 ? -1 : 1;
      if (W) {
        W.cutGrassInCircle(boss.x, boss.y, (boss.headRadius || 102) * 1.35, elapsedSec || 0);
        if (Math.random() < 0.65) {
          W.spawnBurst(boss.x, boss.y, 2, Math.random() < 0.5 ? '#C084FC' : '#FACC15', 180, 'dot');
        }
      }
      updateNaichongSegments(boss, dt, false);
      syncNaichongSegmentProxies(boss);
      if (boss.naichongDashTimer <= 0) {
        boss.naichongDashState = 'idle';
        boss.naichongInvulnReflect = false;
        boss.damage = boss.isFrenzy ? (ncCfg.frenzyContactDamage || 132) : (ncCfg.contactDamage || 114);
        pickNaichongOvershootTarget(boss, player);
        if (W) {
          W.spawnRing(boss.x, boss.y, (boss.headRadius || 102) * 2.2, '#FACC15', 7, 0.36);
        }
      }
    } else {
      boss.naichongInvulnReflect = false;
      boss.damage = boss.isFrenzy ? (ncCfg.frenzyContactDamage || 132) : (ncCfg.contactDamage || 114);
      var slowMult = enemySlowFactor(boss, 1);
      var ncFrenzySpd = (ncCfg.frenzySpeed || 338) * getNaichongNightmareSpeedScale(getCfg());
      var moveSpd = (abyss ? boss.speed : (boss.isFrenzy ? ncFrenzySpd : boss.speed)) * slowMult * enemySpeedBuff(boss);
      var turnRate = boss.isFrenzy ? (ncCfg.frenzyTurnRate || 2.75) : (ncCfg.turnRate || 2.35);

      boss.retargetTimer -= dt;
      var distToTarget = Math.hypot(boss.targetX - boss.x, boss.targetY - boss.y);
      if (boss.retargetTimer <= 0 || distToTarget < 105) {
        pickNaichongOvershootTarget(boss, player);
      }

      boss.slitherPhase += dt * (ncCfg.slitherFreq || 3.8);
      var slitherOffset = Math.sin(boss.slitherPhase) * (ncCfg.slitherAmp || 0.50);
      var desiredAng = Math.atan2(boss.targetY - boss.y, boss.targetX - boss.x) + slitherOffset;
      var angDiff = normalizeAngle(desiredAng - boss.angle);
      boss.angle = normalizeAngle(boss.angle + clamp(angDiff, -turnRate * dt, turnRate * dt));

      boss.vx = Math.cos(boss.angle) * moveSpd;
      boss.vy = Math.sin(boss.angle) * moveSpd;
      var nx = boss.x + (boss.vx + boss.kbVx) * dt;
      var ny = boss.y + (boss.vy + boss.kbVy) * dt;

      var bounced = false;
      if (nx < bounds.minX) {
        nx = bounds.minX;
        boss.vx = Math.abs(boss.vx);
        bounced = true;
      } else if (nx > bounds.maxX) {
        nx = bounds.maxX;
        boss.vx = -Math.abs(boss.vx);
        bounced = true;
      }
      if (ny < bounds.minY) {
        ny = bounds.minY;
        boss.vy = Math.abs(boss.vy);
        bounced = true;
      } else if (ny > bounds.maxY) {
        ny = bounds.maxY;
        boss.vy = -Math.abs(boss.vy);
        bounced = true;
      }
      if (bounced) {
        boss.angle = Math.atan2(boss.vy, boss.vx) + randRange(-0.22, 0.22);
        pickNaichongOvershootTarget(boss, player);
        if (callbacks.onScreenShake) callbacks.onScreenShake(ncCfg.wallBounceShake || 5.5);
        if (W) {
          W.spawnRing(nx, ny, 130, '#F59E0B', 6, 0.34);
          W.spawnBurst(nx, ny, 10, '#FDE047', 200, 'dot');
        }
      }

      boss.x = nx;
      boss.y = ny;
      boss.facing = Math.cos(boss.angle) < 0 ? -1 : 1;

      updateNaichongSegments(boss, dt, false);
      syncNaichongSegmentProxies(boss);
    }

    // 4) 技能并发调度（常态 4 槽，半血狂乱 5 槽）
    var activeCnt = 0;
    for (var si = 0; si < NAICHONG_SKILL_IDS.length; si++) {
      var skId = NAICHONG_SKILL_IDS[si];
      if ((boss.skillCooldowns[skId] || 0) > 0) {
        boss.skillCooldowns[skId] = Math.max(0, boss.skillCooldowns[skId] - dt);
      }
      if ((boss.activeSkills[skId] || 0) > 0) {
        boss.activeSkills[skId] = Math.max(0, boss.activeSkills[skId] - dt);
        if (boss.activeSkills[skId] > 0) activeCnt++;
      }
    }
    boss.activeSkillCount = activeCnt;

    var targetConcurrent = boss.isFrenzy
      ? (ncCfg.concurrentFrenzyMax || 4)
      : (ncCfg.concurrentNormal || 3);
    if (boss.staggerTimer > 0) {
      boss.staggerTimer = Math.max(0, boss.staggerTimer - dt);
    }
    boss.schedulerTimer -= dt;
    if (boss.schedulerTimer <= 0 && boss.staggerTimer <= 0 && activeCnt < targetConcurrent) {
      boss.schedulerTimer = (ncCfg.schedulerTick || 0.35) / (boss.freqMult || 1);
      var readyList = [];
      for (var ri2 = 0; ri2 < NAICHONG_SKILL_IDS.length; ri2++) {
        var cid = NAICHONG_SKILL_IDS[ri2];
        if ((boss.activeSkills[cid] || 0) > 0) continue;
        if ((boss.skillCooldowns[cid] || 0) > 0) continue;
        // 钻地与冲锋互斥，且钻地不与高压电网同帧起手
        if (cid === 'burrow_rush' && ((boss.activeSkills.antenna_grid || 0) > 0 || isDashingMode)) continue;
        if (cid === 'carapace_reflect_dash' && (boss.burrowState !== 'surface' || isDashingMode)) continue;
        if (cid === 'shrinking_fang_cage' && (shrinkingCages.length >= 1 || (boss.activeSkills.abyss_eclipse || 0) > 0)) continue;
        if ((cid === 'abyss_rift' || cid === 'abyss_judgement' || cid === 'abyss_eclipse') && (boss.phase || 1) < 2) continue;
        if (cid === 'abyss_judgement' && (boss.activeSkills.abyss_eclipse || 0) > 0) continue;
        if (cid === 'abyss_eclipse' && (boss.activeSkills.abyss_judgement || 0) > 0) continue;
        readyList.push(cid);
      }
      if (readyList.length > 0) {
        var chosen = readyList[Math.floor(Math.random() * readyList.length)];
        if (startNaichongSkill(boss, chosen, player)) {
          boss.activeSkillCount++;
          boss.staggerTimer = ncCfg.staggerGap || 0.32;
        }
      }
    }

  }

  function updateNaichongPrelude(dt, player) {
    if (trueFightState !== 'naichong_prelude') return;
    var cfg = getCfg();
    var ncCfg = cfg.NAICHONG || {};
    var crackAt = ncCfg.burrowCrackAt != null ? ncCfg.burrowCrackAt : 6.0;
    var dur = ncCfg.preludeDuration != null ? ncCfg.preludeDuration : 8.0;
    var W = global.NaiwaWorld;

    naichongPreludeTimer += dt;
    if (!naichongCrackTriggered && naichongPreludeTimer >= crackAt) {
      naichongCrackTriggered = true;
      if (W) {
        if (typeof W.setNeBurrowState === 'function') W.setNeBurrowState('cracking');
        else W.neBurrowState = 'cracking';
        var bPos = W.getNeBurrow ? W.getNeBurrow() : { x: 4950, y: 990 };
        W.spawnRing(bPos.x, bPos.y, 260, '#F59E0B', 7, 0.65);
        W.spawnBurst(bPos.x, bPos.y, 20, '#A855F7', 200, 'dot');
      }
      if (global.NaiwaAudio && global.NaiwaAudio.playGlitchCrack) {
        global.NaiwaAudio.playGlitchCrack();
      }
      if (callbacks.onScreenShake) callbacks.onScreenShake(10);
      if (callbacks.onNaichongCrack) callbacks.onNaichongCrack();
      if (callbacks.onAlert) {
        callbacks.onAlert(
          '⚠️ 地底异动',
          '⚠️ 东北角地洞剧烈裂开！深渊禁忌正在苏醒！！',
          '快看右上角小地图东北暗金虫标！做好迎接极限隐藏 Boss 的准备！',
          'glitch_crack'
        );
      }
    }

    if (naichongPreludeTimer >= dur) {
      spawnNaichong(player);
    }
  }

  function updateNaichongHazards(dt, player) {
    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;
    var i;

    // 1) 踏地波队列（从头到尾 0.15s 间隔依次在全节段坐标炸出震荡环）
    for (i = naichongStompQueues.length - 1; i >= 0; i--) {
      var sq = naichongStompQueues[i];
      if (!sq.owner || sq.owner.dead || sq.owner.burrowState === 'underground') {
        naichongStompQueues.splice(i, 1);
        continue;
      }
      sq.timer -= dt;
      if (sq.timer <= 0) {
        var segs = sq.owner.segments || [sq.owner];
        if (sq.nextIndex >= segs.length) {
          naichongStompQueues.splice(i, 1);
          continue;
        }
        var curSeg = segs[sq.nextIndex];
        spawnSonicWave(curSeg.x, curSeg.y, sq.waveSpeed, sq.waveRadius, sq.damage, true, sq.thickness, true, {
          owner: sq.owner || null,
          ownerName: (sq.owner ? getEnemyKillerName(sq.owner) : '') || '奶虫',
          skillName: '震地踏波',
          isNaichongStomp: true,
          style: 'naichong_stomp'
        });
        if (sq.nextIndex === 0 && callbacks.onScreenShake) callbacks.onScreenShake(4.5);
        sq.nextIndex++;
        sq.timer = sq.interval;
        if (sq.nextIndex >= segs.length) {
          naichongStompQueues.splice(i, 1);
        }
      }
    }

    // 2) 蜕壳延迟地雷投放队列（从尾节依次甩下 3~4 枚发光粘土壳）
    for (i = naichongMineDrops.length - 1; i >= 0; i--) {
      var md = naichongMineDrops[i];
      if (!md.owner || md.owner.dead || md.owner.burrowState === 'underground') {
        naichongMineDrops.splice(i, 1);
        continue;
      }
      md.timer -= dt;
      if (md.timer <= 0) {
        var mSegs = md.owner.segments || [md.owner];
        var mTail = mSegs[mSegs.length - 1] || md.owner;
        if (moltMines.length >= md.maxActiveMines) moltMines.shift();
        moltMines.push({
          ownerName: (md.owner ? getEnemyKillerName(md.owner) : '') || '奶虫',
          x: mTail.x + randRange(-18, 18),
          y: mTail.y + randRange(-18, 18),
          radius: md.mineRadius,
          armTimer: md.armDelay,
          fuseTimer: md.fuseDuration,
          maxFuse: md.fuseDuration,
          triggered: false,
          triggerRadius: md.triggerRadius,
          crossLength: md.crossLength,
          crossWidth: md.crossWidth,
          damage: md.damage,
          blastVisualDuration: md.blastVisualDuration,
          seed: Math.random() * 10
        });
        if (W) W.spawnRing(mTail.x, mTail.y, 46, '#FDE047', 3, 0.25);
        md.remaining--;
        md.timer = md.interval;
        if (md.remaining <= 0) {
          naichongMineDrops.splice(i, 1);
        }
      }
    }

    // 3) 触角高压电网激光束（预警 0.75s -> 旋转切割激光点到线段精准判定）
    for (i = electricBeams.length - 1; i >= 0; i--) {
      var bm = electricBeams[i];
      if (!bm.owner || bm.owner.dead || bm.owner.burrowState === 'underground') {
        electricBeams.splice(i, 1);
        continue;
      }
      bm.x = bm.owner.x;
      bm.y = bm.owner.y;
      if (bm.warnTimer > 0) {
        bm.warnTimer -= dt;
        bm.owner.antennaCharge = Math.max(bm.owner.antennaCharge || 0, 0.85);
        continue;
      }
      if (!bm.firedAudio) {
        bm.firedAudio = true;
        if (A && A.playNaichongZap) A.playNaichongZap();
      }
      bm.activeTimer -= dt;
      bm.angle = normalizeAngle(bm.angle + (bm.rotSpeed || 0) * dt);
      bm.owner.antennaCharge = Math.max(bm.owner.antennaCharge || 0, 0.72);
      if (bm.activeTimer <= 0) {
        electricBeams.splice(i, 1);
        continue;
      }
      bm.tickTimer -= dt;
      if (bm.tickTimer <= 0 && player && !player.dead) {
        var ux = Math.cos(bm.angle);
        var uy = Math.sin(bm.angle);
        var px = player.x - bm.x;
        var py = player.y - bm.y;
        var proj = px * ux + py * uy;
        if (proj >= 0 && proj <= bm.length) {
          var perp = Math.abs(px * (-uy) + py * ux);
          if (perp <= (bm.width * 0.5 + player.radius * 0.72)) {
            bm.tickTimer = bm.tickInterval || 0.36;
            if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer) {
              global.NaiwaSkills.damagePlayer(bm.damage || 52, bm.x + ux * proj, bm.y + uy * proj, enemies, makeDamageOpts((bm.owner ? getEnemyKillerName(bm.owner) : '') || '奶虫', '高压电弧', { isBeam: true }));
            }
          }
        }
      }
    }

    // 4) 奶丝粘液网（抛射飞行 -> 落地 7s 减速 -45% + 轻微向心拉拽）
    for (i = milkWebs.length - 1; i >= 0; i--) {
      var wb = milkWebs[i];
      if (wb.state === 'flying') {
        wb.flightTimer += dt;
        var fp = clamp(wb.flightTimer / Math.max(0.08, wb.flightDuration), 0, 1);
        wb.x = wb.startX + (wb.targetX - wb.startX) * fp;
        wb.y = wb.startY + (wb.targetY - wb.startY) * fp;
        wb.height = wb.arcHeight * 4 * fp * (1 - fp);
        if (fp >= 1) {
          wb.state = 'landed';
          wb.x = wb.targetX;
          wb.y = wb.targetY;
          wb.height = 0;
          if (W) {
            W.spawnRing(wb.x, wb.y, wb.radius, '#FFFBEB', 4, 0.35);
            W.spawnBurst(wb.x, wb.y, 8, '#FFFBEB', 130, 'dot');
          }
          if (player && !player.dead && Math.hypot(player.x - wb.x, player.y - wb.y) <= wb.radius * 0.72 + player.radius) {
            if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer) {
              global.NaiwaSkills.damagePlayer(wb.impactDamage || 30, wb.x, wb.y, enemies, makeDamageOpts(wb.ownerName || '奶虫', '奶丝粘网'));
            }
          }
        }
        continue;
      }
      wb.timer -= dt;
      if (wb.timer <= 0) {
        milkWebs.splice(i, 1);
        continue;
      }
      if (player && !player.dead) {
        var wdx = wb.x - player.x;
        var wdy = wb.y - player.y;
        var wDist = Math.hypot(wdx, wdy);
        if (wDist <= wb.radius + player.radius * 0.45) {
          player.milkWebSlowTimer = Math.max(player.milkWebSlowTimer || 0, wb.slowDuration);
          if (!(player.rootTimer > 0) && !(player.rootImmunityTimer > 0)) {
            player.rootTimer = wb.rootDuration;
            if (W) W.spawnFloatingText(player.x, player.y - 32, '🕸️禁锢!', '#FFFBEB', false);
          }
          if (wDist > 12) {
            var webPull = wb.pullStrength || 62;
            player.vortexPullX = (player.vortexPullX || 0) + (wdx / wDist) * webPull;
            player.vortexPullY = (player.vortexPullY || 0) + (wdy / wDist) * webPull;
          }
        }
      }
    }

    // 5) 蜕壳延迟地雷 & 十字光束爆裂
    for (i = moltMines.length - 1; i >= 0; i--) {
      var mn = moltMines[i];
      if (mn.armTimer > 0) mn.armTimer = Math.max(0, mn.armTimer - dt);
      mn.fuseTimer -= dt;
      if (mn.armTimer <= 0 && !mn.triggered && player && !player.dead) {
        if (Math.hypot(player.x - mn.x, player.y - mn.y) <= (mn.triggerRadius || 64) + player.radius) {
          mn.triggered = true;
          mn.fuseTimer = Math.min(mn.fuseTimer, 0.32);
        }
      }
      if (mn.fuseTimer <= 0) {
        detonateMoltMine(mn, player);
        moltMines.splice(i, 1);
      }
    }
    for (i = moltCrossBlasts.length - 1; i >= 0; i--) {
      moltCrossBlasts[i].timer -= dt;
      if (moltCrossBlasts[i].timer <= 0) moltCrossBlasts.splice(i, 1);
    }

    // 6) 触角乱流漩涡（写入 player.vortexPullX / Y 推拉向量 + 核心低频伤害）
    for (i = chaosVortices.length - 1; i >= 0; i--) {
      var cv = chaosVortices[i];
      cv.timer -= dt;
      if (cv.timer <= 0) {
        chaosVortices.splice(i, 1);
        continue;
      }
      if (player && !player.dead) {
        var vdx = cv.x - player.x;
        var vdy = cv.y - player.y;
        var vDist = Math.hypot(vdx, vdy) || 1;
        if (vDist < cv.radius) {
          var falloff = 1 - (vDist / cv.radius) * 0.42;
          var dirMul = (cv.polarity != null && cv.polarity < 0) ? -1 : 1;
          var mag = (cv.pullStrength || 210) * falloff;
          if (vDist > 18 || dirMul < 0) {
            player.vortexPullX = (player.vortexPullX || 0) + (vdx / vDist) * mag * dirMul;
            player.vortexPullY = (player.vortexPullY || 0) + (vdy / vDist) * mag * dirMul;
          }
          if (vDist <= (cv.coreRadius || 48) + player.radius * 0.5) {
            cv.tickTimer -= dt;
            if (cv.tickTimer <= 0) {
              cv.tickTimer = cv.tickInterval || 0.52;
              if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer) {
                global.NaiwaSkills.damagePlayer(cv.damage || 34, cv.x, cv.y, enemies, makeDamageOpts(cv.ownerName || '奶虫', '触角漩涡'));
              }
            }
          }
        }
      }
    }

    // 7) 钻地翻土轨迹衰减
    for (i = burrowTrails.length - 1; i >= 0; i--) {
      burrowTrails[i].life -= dt;
      if (burrowTrails[i].life <= 0) burrowTrails.splice(i, 1);
    }

    // 8) 绝境缩圈·毒牙合围（shrinkingCages：420px -> 55px 持续 2.8s 高速向心收缩 + 2 对称逃生缺口）
    var cageDounaiList = getDounaiTargetsForHostileHit();
    for (i = shrinkingCages.length - 1; i >= 0; i--) {
      var cg = shrinkingCages[i];
      if (!cg) {
        shrinkingCages.splice(i, 1);
        continue;
      }
      if ((cg.hitCooldown || 0) > 0) {
        cg.hitCooldown = Math.max(0, cg.hitCooldown - dt);
      }
      if (cg.warnTimer > 0) {
        cg.warnTimer = Math.max(0, cg.warnTimer - dt);
      } else {
        cg.timer -= dt;
        var sDur = Math.max(0.2, cg.shrinkDuration || 2.8);
        var prog = clamp(1 - cg.timer / sDur, 0, 1);
        var startR = cg.startRadius || 420;
        var minR = cg.minRadius || 55;
        cg.radius = startR + (minR - startR) * prog;
        cg.currentRadius = cg.radius;
        cg.rot = normalizeAngle((cg.rot || 0) + (cg.rotSpeed || 0) * dt);
      }

      // 同步更新 2 个逃生缺口中心角与 14 枚发光毒牙光球坐标
      if (cg.gaps && cg.gaps.length >= 2) {
        cg.gaps[0].center = cg.rot;
        cg.gaps[1].center = normalizeAngle(cg.rot + Math.PI);
      }
      var orbHitR = (cg.orbRadius || 13) + (player ? (player.radius || 15) * 0.78 : 12);
      var orbHitR2 = orbHitR * orbHitR;
      var orbs = cg.orbs || [];
      for (var oi = 0; oi < orbs.length; oi++) {
        var ob = orbs[oi];
        if (!ob || ob.dead) continue;
        var oAng = normalizeAngle(cg.rot + (ob.relAngle || 0));
        ob.angle = oAng;
        ob.x = cg.x + Math.cos(oAng) * cg.radius;
        ob.y = cg.y + Math.sin(oAng) * cg.radius;

        if (cg.warnTimer <= 0) {
          if (player && !player.dead && (cg.hitCooldown || 0) <= 0) {
            var pdx = player.x - ob.x;
            var pdy = player.y - ob.y;
            if (pdx * pdx + pdy * pdy <= orbHitR2) {
              cg.hitCooldown = 0.45;
              if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer) {
                var cageDmg = Math.max(1, Math.round((cg.damage || 84) * Math.max(0, 1 - (player.poisonResist || 0))));
                global.NaiwaSkills.damagePlayer(cageDmg, ob.x, ob.y, enemies, makeDamageOpts(cg.ownerName || '奶虫', '毒牙合围'));
              }
              if (W) {
                W.spawnBurst(ob.x, ob.y, 8, '#E879F9', 160, 'dot');
                W.spawnRing(ob.x, ob.y, 44, '#FDE047', 4, 0.26);
              }
            }
          }
          for (var cdi = 0; cdi < cageDounaiList.length; cdi++) {
            var cdt = cageDounaiList[cdi];
            if (!cdt || cdt.dead) continue;
            var cdR = (cg.orbRadius || 13) + (cdt.radius || 33) * 0.75;
            var cddx = cdt.x - ob.x;
            var cddy = cdt.y - ob.y;
            if (cddx * cddx + cddy * cddy <= cdR * cdR) {
              hitNeutralOrAllyDounai(cdt, cg.damage || 84, ob.x, ob.y, player);
            }
          }
        }
      }

      if (cg.timer <= 0 || cg.radius <= (cg.minRadius || 55)) {
        if (W) {
          W.spawnRing(cg.x, cg.y, (cg.minRadius || 55) * 1.4, '#C084FC', 5, 0.30);
          W.spawnBurst(cg.x, cg.y, 12, '#FDE047', 165, 'dot');
        }
        shrinkingCages.splice(i, 1);
      }
    }

    // 9) 奶虫半图追踪毒气弹与爆炸毒雾 + 3 分钟永久毒屁/毒液地面池
    updateNaichongPoisonOrbsAndClouds(dt, player);
    updateBossHazardPuddles(dt, player);
  }

  /* ========================================================================
     9. 主更新入口（时间轴调度 + 实体更新 + 危险物判定）
     ======================================================================== */
  function update(dt, elapsedSec, player, viewRect) {
    if (!player || player.dead) return;
    hazardVisualTime += dt;
    if (viewRect && viewRect.w > 0 && viewRect.h > 0) {
      lastViewRect = viewRect;
    }
    if ((player.fakeCelebrateTimer || 0) > 0) {
      player.fakeCelebrateTimer = Math.max(0, player.fakeCelebrateTimer - dt);
    }
    updateNaichongPrelude(dt, player);
    var cfg = getCfg();
    var waveCfg = getCurrentWave(elapsedSec);

    // 1) 7 分钟主线 Boss 严格单线串行调度：
    //    - 前期 (00:20~02:00)：牛->蛇->虎->兔->奶鸡（击杀奶鸡解锁中期大 Boss 奶鸽）
    //    - 中局 (02:30~04:00)：奶鸽大战期间暂停刷其他主线生肖
    //    - 后期 (04:10~06:34)：猴->狗->羊->鼠->猪->马->龙
    if (mainBossCooldownTimer > 0) {
      mainBossCooldownTimer = Math.max(0, mainBossCooldownTimer - dt);
    }
    var W = global.NaiwaWorld;
    var fCfg = cfg.FINAL_BOSS || {};
    var nCfg = cfg.MID_BOSS_NAIGE || null;
    var finalTime = effectiveFinalTime;
    var zodiacs = cfg.ZODIAC_BOSSES || [];
    if (prepPhaseActive) {
      prepPhaseTimer = Math.max(0, prepPhaseTimer - dt);
    }
    if (!finalBossSpawned && elapsedSec < finalTime && !prepPhaseActive) {
      var pacingSchedule = cfg.DYNAMIC_PACING || {};
      var lateSoftTimeout = pacingSchedule.lateBossSoftTimeout != null ? pacingSchedule.lateBossSoftTimeout : 50;
      var naigeAlive = !!(midBossNaige && !midBossNaige.dead);
      var naigeMinT = (nCfg && nCfg.minSpawnTime != null) ? nCfg.minSpawnTime : 160;
      if (nCfg && roosterDefeated && !midBossNaigeSpawned && !hasAliveMainStoryBoss() && mainBossCooldownTimer <= 0 && elapsedSec >= Math.max(dynamicNaigeTime, naigeMinT)) {
        spawnMidBossNaige(player, viewRect);
      } else if (!naigeAlive) {
        for (var zi = 0; zi < zodiacs.length; zi++) {
          var zc = zodiacs[zi];
          if (spawnedZodiacMap[zc.id]) continue;
          var schedT = dynamicZodiacTimes[zc.id] != null ? dynamicZodiacTimes[zc.id] : zc.spawnTime;
          if (elapsedSec < schedT) continue;
          if (!zc.afterMidBoss) {
            // 前期 7 生肖：固定时间轴直刷，不被 hasAliveMainStoryBoss() 卡死
            spawnedZodiacMap[zc.id] = true;
            spawnZodiacBoss(zc, player, viewRect);
            break;
          } else if (midBossNaigeDefeated && canSpawnLateZodiac(lateSoftTimeout)) {
            // 后期 5 生肖：单 Boss 排队 + 50s 软超时自动破锁
            spawnedZodiacMap[zc.id] = true;
            spawnZodiacBoss(zc, player, viewRect);
            break;
          }
        }
      }
    }

    // 2) 按配置刷新五位中立彩蛋 & 奶鸡死后 5s 原地遗蛋刷新
    var easters = cfg.EASTER_BOSSES || [];
    for (var ei = 0; ei < easters.length; ei++) {
      var ec = easters[ei];
      if (!ec || spawnedEasterMap[ec.id]) continue;
      if (elapsedSec >= ec.spawnTime || (ec.id === 'naishi' && spawnedZodiacMap.dog)) {
        var sp = ec.spawnPos || { x: 2000 + ei * 400, y: 2200 + (ei % 2) * 1400 };
        spawnEasterBoss(ec, player, {
          homeX: sp.x,
          homeY: sp.y,
          leashRadius: 110,
          viewRect: viewRect,
          isRegularNaidan: ec.id === 'naidan',
          silent: false
        });
      }
    }
    updateNaidanUnlock();
    updatePendingRoosterNaidans(dt, player, viewRect);
    checkNaidanFusion(dt, player);
    updateNaichaAroma(dt);
    updateSigmaReflectAura(dt);

    // 3) 奶龙存活宽限锁 + 最终 Boss 降临前 15 秒全屏倒计时预警
    var warnSec = fCfg.countdownWarningSec != null ? fCfg.countdownWarningSec : 15;
    var dragonGraceMax = fCfg.dragonGraceMaxSec != null ? fCfg.dragonGraceMaxSec : 45;
    if (!finalBossSpawned && !earlyProvoked) {
      var aliveMainDragon = false;
      for (var drgi = 0; drgi < enemies.length; drgi++) {
        var drge = enemies[drgi];
        if (drge && !drge.dead && drge.bossCategory === 'zodiac' && drge.typeId === 'dragon' && !drge.isRollCallMini && !drge.isFinalSummon && !drge.isSelfDestructSummon) {
          aliveMainDragon = true;
          break;
        }
      }
      if (aliveMainDragon && elapsedSec >= (effectiveFinalTime - warnSec - 0.8) && dragonGraceTimer < dragonGraceMax) {
        dragonGraceTimer += dt;
        effectiveFinalTime = Math.max(effectiveFinalTime, elapsedSec + warnSec + 1.2);
        finalTime = effectiveFinalTime;
        if (!dragonGraceNotified) {
          dragonGraceNotified = true;
          if (callbacks.onAlert) {
            callbacks.onAlert('🐉 决战暂缓', '奶龙激战中！大笑奶蛙终战倒计时已自动延后！', '击败奶龙后立即掉落血包并开启 15 秒终战倒计时！', 'easter');
          }
        }
      }
    }
    var warnStart = Math.max(0, finalTime - warnSec);

    // 7 分钟自然登场或备战结束登场：优先立刻召唤终极奶蛙并彻底清除东北角领地沉睡状态
    if (!finalBossSpawned && elapsedSec >= finalTime) {
      spawnFinalBoss(player, { viewRect: viewRect });
    }

    if (finalBossSpawned) {
      if (sleepingFinalEntity || (W && W.isFinalBossSleeping && W.isFinalBossSleeping())) {
        clearTerritorySleepingState();
      }
    } else {
      ensureSleepingFinalEntity();
      var terr = W && W.getBossTerritory ? W.getBossTerritory() : null;
      if (terr && W.isFinalBossSleeping && W.isFinalBossSleeping()) {
        var bossAnchorX = terr.bossX != null ? terr.bossX : terr.x;
        var bossAnchorY = terr.bossY != null ? terr.bossY : terr.y;
        var distToTerr = Math.hypot(player.x - terr.x, player.y - terr.y);
        var distToSleepingBoss = Math.hypot(player.x - bossAnchorX, player.y - bossAnchorY);
        var warnR = terr.warningRadius || 640;
        var trigR = terr.triggerRadius != null ? terr.triggerRadius : 165;

        if (!territoryWarningShown && distToTerr <= warnR && distToSleepingBoss > trigR) {
          territoryWarningShown = true;
          if (callbacks.onAlert) {
            callbacks.onAlert(
              '⚠️ 禁地警告',
              '你已步入【大笑奶蛙领地】！',
              '贴近沉睡的大笑奶蛙或用技能击中它，将立刻提前触发全图暴走！',
              'rage'
            );
          }
        }
        // 只有玩家真正贴近到屏幕上亲眼可见沉睡奶蛙的近距离（triggerRadius ≈ 165px）才唤醒
        if (distToSleepingBoss <= trigR) {
          triggerEarlyProvocation(player, viewRect, elapsedSec, 0);
        }
      }
    }

    // 终极 Boss 降临前 15 秒全屏倒计时预警
    if (!finalBossSpawned && elapsedSec >= warnStart && elapsedSec < finalTime) {
      var remSec = Math.max(1, Math.ceil(finalTime - elapsedSec));
      if (remSec !== lastCountdownSec) {
        lastCountdownSec = remSec;
        if (remSec === warnSec || remSec <= 5) {
          if (global.NaiwaAudio && global.NaiwaAudio.playBossAlert) {
            global.NaiwaAudio.playBossAlert(remSec <= 5 ? 'rage' : 'final');
          }
        }
        if (callbacks.onFinalBossCountdown) {
          callbacks.onFinalBossCountdown(remSec, warnSec);
        }
      }
    }

    // 4) 0~05:00 期间按波次节奏刷普通割草小兵（05:00 奶蛙降临后立即停止刷普通小兵！）
    if (!finalBossSpawned) {
      minionSpawnTimer -= dt;
      if (minionSpawnTimer <= 0) {
        minionSpawnTimer = waveCfg.spawnInterval || 0.6;
        var currentMinions = 0;
        for (var ci = 0; ci < enemies.length; ci++) {
          if (!enemies[ci].dead && !enemies[ci].isBoss) currentMinions++;
        }
        var maxMobs = waveCfg.maxMobs || 80;
        if (currentMinions < maxMobs) {
          var batch = Math.floor(randRange(waveCfg.batchMin || 1, (waveCfg.batchMax || 2) + 0.99));
          var pool = waveCfg.pool || ['slime'];
          for (var b = 0; b < batch && currentMinions < maxMobs; b++) {
            var pick = pool[Math.floor(Math.random() * pool.length)];
            spawnMinion(pick, waveCfg, player, viewRect, null, null, elapsedSec);
            currentMinions++;
          }
        }
      }
    }

    // 5) 更新所有敌人 AI 与碰伤判定
    var i;
    var isRevivalScene = trueFightState === 'fake_death' || trueFightState === 'revive_stance';
    for (i = enemies.length - 1; i >= 0; i--) {
      var en = enemies[i];
      if (en.dead) {
        enemies.splice(i, 1);
        continue;
      }

      if (en.reflectFlashTimer > 0) en.reflectFlashTimer = Math.max(0, en.reflectFlashTimer - dt);
      if (isRevivalScene && en !== finalBoss) continue;
      en.animPhase += dt * 7;
      if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);
      if (en.roosterEggLocked) continue;
      if ((en.frenzyTimer || 0) > 0) en.frenzyTimer = Math.max(0, en.frenzyTimer - dt);
      if (en.laughBurstTimer > 0) en.laughBurstTimer = Math.max(0, en.laughBurstTimer - dt);
      if ((en.sprintDrTimer || 0) > 0) en.sprintDrTimer = Math.max(0, en.sprintDrTimer - dt);
      if ((en.splitInvulnTimer || 0) > 0) en.splitInvulnTimer = Math.max(0, en.splitInvulnTimer - dt);
      if ((en.rollDrTimer || 0) > 0) en.rollDrTimer = Math.max(0, en.rollDrTimer - dt);
      if ((en.breathDrTimer || 0) > 0) en.breathDrTimer = Math.max(0, en.breathDrTimer - dt);
      if ((en.diveDrTimer || 0) > 0) en.diveDrTimer = Math.max(0, en.diveDrTimer - dt);
      if (en.milkArmor) updateMilkArmor(en, dt);
      if ((en.horseKnockbackCd || 0) > 0) en.horseKnockbackCd = Math.max(0, en.horseKnockbackCd - dt);
      if ((en.sheepAbsorbFlashTimer || 0) > 0) en.sheepAbsorbFlashTimer = Math.max(0, en.sheepAbsorbFlashTimer - dt);
      if (isEnemySlowImmune(en)) {
        clearEnemySlows(en);
      } else {
        if (en.thunderSlowTimer > 0) {
          en.thunderSlowTimer = Math.max(0, en.thunderSlowTimer - dt);
          if (en.thunderSlowTimer <= 0) en.thunderSlowFactor = 1;
        }
        if (en.cheeseTrailSlowTimer > 0) {
          en.cheeseTrailSlowTimer = Math.max(0, en.cheeseTrailSlowTimer - dt);
          if (en.cheeseTrailSlowTimer <= 0) en.cheeseTrailSlowFactor = 1;
        }
        if (en.slowTimer > 0) {
          en.slowTimer = Math.max(0, en.slowTimer - dt);
          if (en.slowTimer <= 0) en.slowAmount = 0;
        }
      }
      var kbDecay = Math.pow(0.002, dt);
      en.kbVx *= kbDecay;
      en.kbVy *= kbDecay;

      if (en.isSleepingFinal) {
        continue;
      } else if (en.bossCategory === 'naichong') {
        updateNaichong(en, dt, player, elapsedSec);
      } else if (en.bossCategory === 'final') {
        updateFinalBoss(en, dt, player, elapsedSec);
      } else if (en.bossCategory === 'brother') {
        if (en.brotherId === 'niulai') updateBrotherNiulai(en, dt, player, elapsedSec);
        else updateBrotherDaishu(en, dt, player, elapsedSec);
      } else if (en.bossCategory === 'mid_naige') {
        updateMidBossNaige(en, dt, player, elapsedSec);
      } else if (en.bossCategory === 'zodiac') {
        if (isMainStoryZodiacBoss(en)) {
          en.aliveElapsed = (en.aliveElapsed || 0) + dt;
          if (!mainBossStallWarnShown && isMainBossStalling()) {
            mainBossStallWarnShown = true;
            if (W && player) {
              W.spawnFloatingText(player.x, player.y - 54, '⚠️ 强敌威压笼罩，击败当前 Boss 后恢复小怪全额经验', '#FDE047', true);
            }
            if (callbacks.onAlert) {
              callbacks.onAlert('强敌威压', '⚠️ 强敌威压笼罩，击败当前 Boss 后恢复小怪全额经验', '击败当前主线生肖后立即恢复小怪全额经验。', 'easter');
            }
          }
        }
        if (!en.blastConfig || !updateExplosiveZodiac(en, dt, player)) updateZodiacBoss(en, dt, player, elapsedSec);
      } else if (en.bossCategory === 'easter') {
        updateEasterBoss(en, dt, player, elapsedSec);
      } else if (en.isNaigeEgg) {
        updateNaigeEgg(en, dt);
      } else if (en.isBasketballChick) {
        updateBasketballChick(en, dt, player);
      } else if (en.isPoisonWorm) {
        updatePoisonWorm(en, dt, player);
      } else {
        updateMinion(en, dt, player, elapsedSec);
      }

      if (en.dead) {
        enemies.splice(i, 1);
        continue;
      }

      // 敌我接触伤害判定（奶虫按各身体节段精准圆形独立判定；潜地/霸体/和平/盟友/腾空不造成接触伤害）
      var dounaiTargets = getDounaiTargetsForHostileHit();
      if (en.bossCategory === 'naichong') {
        if (!en.invulnerable && en.burrowState !== 'underground' && en.damage > 0 && en.segments) {
          for (var nsi = 0; nsi < en.segments.length; nsi++) {
            var seg = en.segments[nsi];
            if (!seg) continue;
            var segTouchR = (seg.radius || 44) * 0.84 + player.radius;
            var sdx = player.x - seg.x;
            var sdy = player.y - seg.y;
            if (sdx * sdx + sdy * sdy <= segTouchR * segTouchR) {
              if (global.NaiwaSkills) {
                global.NaiwaSkills.damagePlayer(en.damage, seg.x, seg.y, enemies, makeDamageOpts(getEnemyKillerName(en) || '奶虫', ''));
              }
              break;
            }
          }
          for (var dni = 0; dni < dounaiTargets.length; dni++) {
            var dtgN = dounaiTargets[dni];
            if (!dtgN || dtgN.dead) continue;
            for (var nsi2 = 0; nsi2 < en.segments.length; nsi2++) {
              var seg2 = en.segments[nsi2];
              if (!seg2) continue;
              var segDTouchR = (seg2.radius || 44) * 0.84 + (dtgN.radius || 33) * 0.85;
              var dsdx = dtgN.x - seg2.x;
              var dsdy = dtgN.y - seg2.y;
              if (dsdx * dsdx + dsdy * dsdy <= segDTouchR * segDTouchR) {
                hitNeutralOrAllyDounai(dtgN, en.damage, seg2.x, seg2.y, player);
                break;
              }
            }
          }
        }
      } else if (!en.peaceful && !en.isAllyDounai && !en.invulnerable && !en.blastArmed && (en.jumpHeight || 0) < 26 && en.damage > 0) {
        var contactDamage = en.damage;
        if (en.brotherId === 'niulai' && en.state === 'charge') contactDamage = en.cfg.chargeDamage;
        if (en.brotherId === 'daishu' && en.state === 'slide') contactDamage = en.cfg.bellySlideDamage;
        var touchDmg = contactDamage * ((en.frenzyTimer || 0) > 0 ? 1.20 : 1.0) * ((en.naichaBuffTimer || 0) > 0 ? 1.22 : 1.0);
        var touchR = (en.radius || 14) * 0.85 + player.radius;
        var tdx = player.x - en.x;
        var tdy = player.y - en.y;
        var touchDist = Math.hypot(tdx, tdy);
        var horseStrikeRange = (en.cfg && en.cfg.rageStrikeRange) || 145;
        if (en.typeId === 'horse' && en._naishuRage && en._naishuRage.active && touchDist <= horseStrikeRange) {
          var strikeLvl = Math.max(en._naishuRage.peakLevel || 0, en._naishuRage.level || 0);
          var strikeMult = Math.max(en._naishuRage.peakNextHitMult || 1, en._naishuRage.nextHitMult || (1 + 4.0 * Math.pow(strikeLvl, 1.45)));
          var strikeDmg = touchDmg * strikeMult;
          var strikeOpts = undefined;
          if (strikeLvl >= 0.92) {
            strikeDmg = Math.max(strikeDmg, Math.round(player.maxHp * 1.05));
            strikeOpts = { pierceDrRatio: 1.0, bypassShield: true };
          } else if (strikeLvl >= 0.75) {
            strikeOpts = { pierceDrRatio: 0.60 };
          }
          if (global.NaiwaSkills) {
            global.NaiwaSkills.damagePlayer(strikeDmg, en.x, en.y, enemies, makeDamageOpts(getEnemyKillerName(en) || '奶马', strikeLvl >= 0.92 ? '绝杀踏击' : '狂暴踏击', strikeOpts));
          }
          if (W) {
            W.spawnRing(en.x, en.y, 110, '#FF2A5F', 6, 0.34);
            W.spawnFloatingText(en.x, en.y - (en.radius || 29) - 14, strikeLvl >= 0.92 ? '💥 绝杀踏击！' : '⚡ 狂暴踏击！', '#FF2A5F', true);
          }
          disarmNaishuDistanceRage(en, player);
        } else if (tdx * tdx + tdy * tdy <= touchR * touchR) {
          if ((en.sprintDrTimer || 0) > 0) {
            applyHorseSprintKnockback(en, player);
          }
          if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer(touchDmg, en.x, en.y, enemies, makeDamageOpts(getEnemyKillerName(en), (en.brotherId === 'niulai' && en.state === 'charge') ? '蛮牛冲撞' : ((en.brotherId === 'daishu' && en.state === 'slide') ? '肚皮滑铲' : ''))) && en.brotherId) {
            applyBrotherHitSlow(player, en.brotherId);
          }
        }
        // 敌方接触也可命中和平态豆奶（触发转盟友）或扣减盟友豆奶血量
        for (var dti = 0; dti < dounaiTargets.length; dti++) {
          var dtg = dounaiTargets[dti];
          if (!dtg || dtg.dead || dtg === en) continue;
          var dTouchR = (en.radius || 14) * 0.85 + (dtg.radius || 33) * 0.85;
          var dtdx = dtg.x - en.x;
          var dtdy = dtg.y - en.y;
          if (dtdx * dtdx + dtdy * dtdy <= dTouchR * dTouchR) {
            hitNeutralOrAllyDounai(dtg, touchDmg, en.x, en.y, player);
          }
        }
      }
    }

    if (isRevivalScene) return;
    updateAllyProjectiles(dt, elapsedSec);
    if (naishiBoss && !naishiBoss.dead) {
      naishiBoss.poopTextTimer = Math.max(0, (naishiBoss.poopTextTimer || 0) - dt);
      var finalP1Cap = (fCfg && fCfg.radius) || 96;
      var naishiCap = (naishiBoss.cfg && naishiBoss.cfg.maxRadius != null)
        ? Math.min(naishiBoss.cfg.maxRadius, finalP1Cap)
        : finalP1Cap;
      if (naishiBoss.targetRadius != null) {
        if (naishiBoss.targetRadius > naishiCap) naishiBoss.targetRadius = naishiCap;
        if (naishiBoss.radius < naishiBoss.targetRadius) {
          naishiBoss.radius = Math.min(
            naishiCap,
            naishiBoss.radius + (naishiBoss.targetRadius - naishiBoss.radius) * Math.min(1, dt * 5.5)
          );
        }
      }
      if (naishiBoss.radius > naishiCap) naishiBoss.radius = naishiCap;
    }
    updateSmallPoops(dt, player);
    updateSheepMirrors(dt, player);
    updateLittleNaiwas(dt, player);
    updateBrotherSouls(dt);
    updateZodiacSouls(dt, player);
    updateAbyssSouls(dt);
    updateAbyssRifts(dt, player);
    updateHolyDescents(dt, player);

    // 6) 轻量化敌人防重叠分离（仅检查小步长邻近项，保持 60FPS）
    var count = enemies.length;
    for (i = 0; i < count; i++) {
      var a = enemies[i];
      if (a.dead || a.isSleepingFinal || a.rearEntryTimer > 0) continue;
      for (var j = i + 1; j < count && j < i + 18; j++) {
        var b = enemies[j];
        if (b.dead || b.isSleepingFinal || b.rearEntryTimer > 0) continue;
        var minD = (a.radius + b.radius) * 0.78;
        var sdx = b.x - a.x;
        var sdy = b.y - a.y;
        var d2 = sdx * sdx + sdy * sdy;
        if (d2 > 0.01 && d2 < minD * minD) {
          var d = Math.sqrt(d2);
          var overlap = (minD - d) * 0.32;
          var nx = sdx / d;
          var ny = sdy / d;
          var totalW = (a.weight || 1) + (b.weight || 1);
          var ra = (b.weight || 1) / totalW;
          var rb = (a.weight || 1) / totalW;
          a.x -= nx * overlap * ra;
          a.y -= ny * overlap * ra;
          b.x += nx * overlap * rb;
          b.y += ny * overlap * rb;
        }
      }
    }

    // 7) 更新红圈/红线预警与暂停安全延时事件队列
    for (i = scheduledEvents.length - 1; i >= 0; i--) {
      var sev = scheduledEvents[i];
      sev.timer -= dt;
      if (sev.timer <= 0) {
        scheduledEvents.splice(i, 1);
        if (sev.fn) sev.fn();
      }
    }
    for (i = telegraphs.length - 1; i >= 0; i--) {
      var tg = telegraphs[i];
      tg.timer -= dt;
      if (tg.timer <= 0) {
        if (tg.onComplete) tg.onComplete();
        telegraphs.splice(i, 1);
      }
    }

    // 8) 更新大笑声波环（精准环带碰撞判定 + 狂暴音波给怪物与兄弟挂【大笑狂暴】）
    for (i = sonicWaves.length - 1; i >= 0; i--) {
      var sw = sonicWaves[i];
      sw.prevRadius = sw.radius;
      sw.radius = Math.min(sw.maxRadius, sw.radius + sw.speed * dt);
      if (sw.laughSpeedBonus > 0) {
        for (var fi = 0; fi < enemies.length; fi++) {
          var targetEn = enemies[fi];
          if (targetEn.dead || targetEn === sw.owner || targetEn.isSleepingFinal || targetEn.isAllyDounai) continue;
          if (sw.buffedIds[targetEn.uid]) continue;
          var eDist = Math.hypot(targetEn.x - sw.x, targetEn.y - sw.y);
          var eBand = (targetEn.radius || 20) + sw.thickness;
          if (eDist < sw.prevRadius - eBand || eDist > sw.radius + eBand) continue;
          sw.buffedIds[targetEn.uid] = true;
          if (sw.isFrenzyWave) targetEn.frenzyTimer = fCfg.trueForm.frenzyDuration;
          if (!(targetEn.laughBurstTimer > 0) || sw.laughSpeedBonus >= targetEn.laughBurstBonus) {
            targetEn.laughBurstBonus = sw.laughSpeedBonus;
            targetEn.laughBurstTimer = sw.laughSpeedDuration;
          }
          if (W) W.spawnRing(targetEn.x, targetEn.y, (targetEn.radius || 20) * 1.75, '#FACC15', 4, 0.34);
        }
      }
      if (!sw.hitPlayer) {
        var pd = Math.hypot(player.x - sw.x, player.y - sw.y);
        var band = (sw.thickness || 10) + player.radius * 0.85;
        if (pd >= sw.prevRadius - band && pd <= sw.radius + band) {
          sw.hitPlayer = true;
          var swOwner = sw.ownerName || (sw.owner ? getEnemyKillerName(sw.owner) : (sw.isNaichongStomp ? '奶虫' : '大笑奶蛙'));
          var swSkill = sw.skillName || (sw.isNaichongStomp ? '震地踏波' : '音波冲击');
          if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer(sw.damage, sw.x, sw.y, enemies, makeDamageOpts(swOwner, swSkill)) && sw.owner && sw.owner.brotherId) {
            applyBrotherHitSlow(player, sw.owner.brotherId);
          }
        }
      }
      var swDounaiList = getDounaiTargetsForHostileHit();
      if (swDounaiList.length > 0) {
        if (!sw.hitDounaiIds) sw.hitDounaiIds = {};
        for (var swdi = 0; swdi < swDounaiList.length; swdi++) {
          var sdT = swDounaiList[swdi];
          if (!sdT || sdT.dead || sdT === sw.owner || sw.hitDounaiIds[sdT.uid]) continue;
          var sdpd = Math.hypot(sdT.x - sw.x, sdT.y - sw.y);
          var sdband = (sw.thickness || 10) + (sdT.radius || 33) * 0.85;
          if (sdpd >= sw.prevRadius - sdband && sdpd <= sw.radius + sdband) {
            sw.hitDounaiIds[sdT.uid] = true;
            hitNeutralOrAllyDounai(sdT, sw.damage, sw.x, sw.y, player);
          }
        }
      }
      if (sw.radius >= sw.maxRadius) sonicWaves.splice(i, 1);
    }

    // 9) 更新敌方投射物（回收进对象池；支持追踪锁定主角弹道与敌弹命中豆奶判定）
    for (i = enemyProjectiles.length - 1; i >= 0; i--) {
      var ep = enemyProjectiles[i];
      var travel = Math.min(dt, Math.max(0, ep.life));
      ep.life -= dt;
      if (ep.spiralAngularVel && travel > 0) {
        var sRot = ep.spiralAngularVel * travel;
        var sCos = Math.cos(sRot);
        var sSin = Math.sin(sRot);
        var nVx = ep.vx * sCos - ep.vy * sSin;
        var nVy = ep.vx * sSin + ep.vy * sCos;
        ep.vx = nVx;
        ep.vy = nVy;
      }
      if (ep.boomerangPhase && travel > 0) {
        ep.boomerangTimer -= travel;
        if (ep.boomerangPhase === 'out' && ep.boomerangTimer <= 0) {
          ep.boomerangPhase = 'hover';
          ep.boomerangTimer = 0.36;
          ep.vx = 0;
          ep.vy = 0;
        } else if (ep.boomerangPhase === 'hover' && ep.boomerangTimer <= 0) {
          ep.boomerangPhase = 'return';
          var bTarget = (player && !player.dead) ? player : ep.boomerangOwner;
          if (bTarget) {
            var bAng = Math.atan2(bTarget.y - ep.y, bTarget.x - ep.x);
            var bSpd = ep.boomerangSpeed || 370;
            ep.vx = Math.cos(bAng) * bSpd;
            ep.vy = Math.sin(bAng) * bSpd;
          }
        }
      }
      if (ep.homing && player && !player.dead && travel > 0) {
        var hSpd = ep.speed || Math.hypot(ep.vx, ep.vy) || 1;
        var curAng = Math.atan2(ep.vy, ep.vx);
        var wantAng = Math.atan2(player.y - ep.y, player.x - ep.x);
        var hDiff = Math.atan2(Math.sin(wantAng - curAng), Math.cos(wantAng - curAng));
        var maxTurn = (ep.homingTurnRate || 2.8) * travel;
        var nextAng = curAng + clamp(hDiff, -maxTurn, maxTurn);
        ep.vx = Math.cos(nextAng) * hSpd;
        ep.vy = Math.sin(nextAng) * hSpd;
      }
      var stepX = ep.vx * travel;
      var stepY = ep.vy * travel;
      var hitFraction = projectileImpactFraction(ep.x, ep.y, stepX, stepY, player.x, player.y, ep.radius + player.radius * 0.85);
      var hitDounaiTarget = null;
      var hitDounaiFrac = Infinity;
      var projDounaiList = getDounaiTargetsForHostileHit();
      for (var pdi = 0; pdi < projDounaiList.length; pdi++) {
        var pdt = projDounaiList[pdi];
        if (!pdt || pdt.dead) continue;
        var df = projectileImpactFraction(ep.x, ep.y, stepX, stepY, pdt.x, pdt.y, ep.radius + (pdt.radius || 33) * 0.85);
        if (df < hitDounaiFrac) {
          hitDounaiFrac = df;
          hitDounaiTarget = pdt;
        }
      }
      if (ep.arcDuration) {
        var arcProgress = clamp(1 - ep.life / ep.arcDuration, 0, 1);
        ep.height = ep.arcHeight * 4 * arcProgress * (1 - arcProgress);
        if (ep.splashRadius || ep.height > 22 || arcProgress < 0.5) {
          hitFraction = Infinity;
          hitDounaiFrac = Infinity;
        }
      }
      var wallFraction = Infinity;
      if (ep.checkWalls && W && W.isBlockedByObstacle(ep.x + stepX, ep.y + stepY, ep.radius)) {
        var start = 0;
        var end = 1;
        for (var refine = 0; refine < 9; refine++) {
          var middle = (start + end) * 0.5;
          if (W.isBlockedByObstacle(ep.x + stepX * middle, ep.y + stepY * middle, ep.radius)) end = middle;
          else start = middle;
        }
        wallFraction = end;
      }
      var stop = Math.min(1, hitFraction, hitDounaiFrac, wallFraction);
      ep.x += stepX * stop;
      ep.y += stepY * stop;
      if (ep.spinSpeed) {
        ep.spinAngle = (ep.spinAngle || 0) + ep.spinSpeed * dt;
      }
      var hitPlayerNow = hitFraction <= 1 && hitFraction <= hitDounaiFrac && hitFraction < wallFraction;
      var hitDounaiNow = !hitPlayerNow && hitDounaiFrac <= 1 && hitDounaiFrac < wallFraction && hitDounaiTarget;
      if (hitPlayerNow && global.NaiwaSkills) {
        var epOwner = ep.ownerName || (ep.brotherId === 'niulai' ? '牛来' : (ep.brotherId === 'daishu' ? '袋鼠' : ''));
        var epDmg = ep.isPoisonProjectile ? Math.max(1, Math.round(ep.damage * (1 - (player.poisonResist || 0)))) : ep.damage;
        var projHitPlayer = global.NaiwaSkills.damagePlayer(epDmg, ep.x, ep.y, enemies, makeDamageOpts(epOwner, ep.skillName || '', { isProjectile: true }));
        if (projHitPlayer && ep.brotherId) applyBrotherHitSlow(player, ep.brotherId);
        if (projHitPlayer && ep.slowDuration) {
          applyPlayerSlow(player, ep.slowDuration, ep.slowFactor);
          if (W) W.spawnRing(player.x, player.y, 32, '#BAE6FD', 3, 0.55);
        }
        if (projHitPlayer && (ep.type === 'kangaroo_sonic' || ep.projKind === 'kangaroo_sonic')) {
          if (global.NaiwaAudio && global.NaiwaAudio.playKangarooVoice) {
            global.NaiwaAudio.playKangarooVoice();
          }
          player.invertControlTimer = Math.max(player.invertControlTimer || 0, ep.invertControlDuration);
          if (W) {
            W.spawnRing(player.x, player.y, 54, '#FFFFFF', 5, 0.36);
            W.spawnFloatingText(player.x, player.y - 34, '🌀 方向颠倒!', '#E2E8F0', true);
          }
        }
      } else if (hitDounaiNow) {
        hitNeutralOrAllyDounai(hitDounaiTarget, ep.damage, ep.x, ep.y, player);
      }
      if (ep.life <= 0 || hitFraction <= 1 || hitDounaiFrac <= 1 || wallFraction <= 1) {
        if (ep.splashRadius && ep.life <= 0) {
          if (W) {
            W.spawnRing(ep.x, ep.y, ep.splashRadius, '#EAB255', 6, 0.35);
            W.spawnBurst(ep.x, ep.y, 14, '#D69A38', 185, 'dot');
          }
          if (Math.hypot(player.x - ep.x, player.y - ep.y) <= ep.splashRadius + player.radius && global.NaiwaSkills) {
            var epSplashOwner = ep.ownerName || (ep.brotherId === 'niulai' ? '牛来' : (ep.brotherId === 'daishu' ? '袋鼠' : ''));
            var epSplashDmg = ep.isPoisonProjectile ? Math.max(1, Math.round(ep.damage * (1 - (player.poisonResist || 0)))) : ep.damage;
            global.NaiwaSkills.damagePlayer(epSplashDmg, ep.x, ep.y, enemies, makeDamageOpts(epSplashOwner, ep.skillName || '溅射冲击', { isProjectile: true }));
          }
          for (var sdi = 0; sdi < projDounaiList.length; sdi++) {
            var spdt = projDounaiList[sdi];
            if (spdt && !spdt.dead && Math.hypot(spdt.x - ep.x, spdt.y - ep.y) <= ep.splashRadius + (spdt.radius || 33)) {
              hitNeutralOrAllyDounai(spdt, ep.damage, ep.x, ep.y, player);
            }
          }
        }
        if (ep.isDogPoopBomb && !hitPlayerNow && !hitDounaiNow && ep.life <= 0) {
          spawnLandedDogPoopMine(ep.x, ep.y, !!ep.dogPoopEmpowered, ep.dogPoopOwner, ep.ownerName, !!ep.isNightmarePurple, ep.dogPoopBurstDamage, ep.dogPoopBurstDelay);
        }
        finishEnemyProjectile(ep);
        enemyProjectiles.splice(i, 1);
        if (enemyProjPool.length < MAX_ENEMY_PROJECTILES) enemyProjPool.push(ep);
      }
    }

    // 10) 更新酸液毒池（含小奶毒虫死亡减速毒滩：68px 减速 35% 持续 2.2s）
    var poolDounaiList = getDounaiTargetsForHostileHit();
    for (i = acidPools.length - 1; i >= 0; i--) {
      var ap = acidPools[i];
      ap.timer -= dt;
      if (ap.timer <= 0) {
        acidPools.splice(i, 1);
        continue;
      }
      var adx = player.x - ap.x;
      var ady = player.y - ap.y;
      var arr = ap.radius + player.radius * 0.5;
      var playerInPool = (adx * adx + ady * ady <= arr * arr);
      if (playerInPool && (ap.isWormPool || (ap.slowFactor > 0 && ap.slowFactor < 1))) {
        applyPlayerSlow(player, 0.30, ap.slowFactor || 0.65);
      }
      // 吸魂强化版紫毒沼泽：每隔 1.25s 向外交替正反向喷出 1 圈 5 颗慢速紫色螺旋毒珠
      if (ap.isVenomSwamp && ap.isEmpoweredSwamp) {
        ap.spiralTimer = (ap.spiralTimer != null ? ap.spiralTimer : 1.25) - dt;
        if (ap.spiralTimer <= 0) {
          ap.spiralTimer = 1.25;
          ap.spiralDir = -(ap.spiralDir || 1);
          ap.spiralAngle = (ap.spiralAngle || 0) + 0.45 * ap.spiralDir;
          for (var spi = 0; spi < 5; spi++) {
            var spAng = ap.spiralAngle + (TWO_PI / 5) * spi;
            var spOrb = spawnEnemyProjectile(ap.x, ap.y, Math.cos(spAng) * 168, Math.sin(spAng) * 168, Math.max(14, Math.round((ap.damage || 28) * 0.72)), 7.5, '#C084FC', false, 0, 'spiral_venom', 440);
            spOrb.isNightmarePurple = true;
            spOrb.isPoisonProjectile = true;
            spOrb.spiralAngularVel = 0.85 * ap.spiralDir;
            tagHazardSource(spOrb, ap.ownerName || '大笑奶蛙', '毒沼螺旋紫珠');
          }
        }
      }
      ap.tickTimer -= dt;
      if (ap.tickTimer <= 0) {
        ap.tickTimer = 0.45;
        if (playerInPool) {
          if (global.NaiwaSkills) {
            global.NaiwaSkills.damagePlayer(ap.damage * (1 - (player.poisonResist || 0)), ap.x, ap.y, enemies, makeDamageOpts(ap.ownerName || (ap.isWormPool ? '小奶毒虫' : '奶蛇'), ap.skillName || (ap.isWormPool ? '死亡毒液' : '腐蚀酸池')));
          }
        }
        for (var api = 0; api < poolDounaiList.length; api++) {
          var apd = poolDounaiList[api];
          if (!apd || apd.dead) continue;
          var apdx = apd.x - ap.x;
          var apdy = apd.y - ap.y;
          var aprr = ap.radius + (apd.radius || 33) * 0.55;
          if (apdx * apdx + apdy * apdy <= aprr * aprr) {
            hitNeutralOrAllyDounai(apd, ap.damage, ap.x, ap.y, player);
          }
        }
      }
    }

    // 11) 更新二阶段【笑到肚子疼大吸力漩涡】
    for (i = vortexes.length - 1; i >= 0; i--) {
      var vxObj = vortexes[i];
      vxObj.timer -= dt;
      if (vxObj.owner && !vxObj.owner.dead) {
        vxObj.x = vxObj.owner.x;
        vxObj.y = vxObj.owner.y;
      }
      if (vxObj.timer <= 0 || (vxObj.owner && vxObj.owner.dead)) {
        vortexes.splice(i, 1);
        continue;
      }
      var vdx = vxObj.x - player.x;
      var vdy = vxObj.y - player.y;
      var vDist = Math.hypot(vdx, vdy) || 1;
        if (!(player.rootTimer > 0) && vDist < vxObj.radius && vDist > 42) {
        var falloff = 1 - (vDist / vxObj.radius) * 0.45;
        var pull = vxObj.pullStrength * falloff * dt;
        player.x += (vdx / vDist) * pull;
        player.y += (vdy / vDist) * pull;
        if (global.NaiwaWorld) global.NaiwaWorld.resolveObstacleCollision(player, player.radius);
      }
    }

    // 12) 更新奶鸽「圣羽治疗光圈」（单次强自疗 ~18%，累计自疗受 maxSelfHeal = maxHp * 0.5 硬上限控制；达上限后继续奶鸡仔与小怪）
    for (i = healZones.length - 1; i >= 0; i--) {
      var hz = healZones[i];
      hz.timer -= dt;
      if (hz.owner && !hz.owner.dead) {
        hz.x = hz.owner.x;
        hz.y = hz.owner.y;
      }
      if (hz.timer <= 0 || (hz.owner && hz.owner.dead)) {
        healZones.splice(i, 1);
        continue;
      }
      var r2 = hz.radius * hz.radius;
      if (hz.owner && !hz.owner.dead && hz.bossHealRemaining > 0 && hz.owner.hp < hz.owner.maxHp) {
        var maxSelfHeal = hz.owner.maxSelfHeal != null ? hz.owner.maxSelfHeal : (hz.owner.maxHp * 0.5);
        var curSelfHealed = hz.owner.selfHealedTotal || 0;
        var remainingQuota = Math.max(0, maxSelfHeal - curSelfHealed);
        if (remainingQuota <= 0) {
          hz.bossHealRemaining = 0;
        } else {
          var wantBoss = Math.min(
            hz.bossHealRemaining,
            remainingQuota,
            (hz.bossTotalCap / Math.max(0.5, hz.duration)) * dt
          );
          var actualBoss = Math.min(wantBoss, hz.owner.maxHp - hz.owner.hp);
          if (actualBoss > 0) {
            hz.owner.hp += actualBoss;
            hz.owner.selfHealedTotal = curSelfHealed + actualBoss;
            hz.bossHealRemaining = Math.max(0, hz.bossHealRemaining - actualBoss);
            hz.bossFloatAccum += actualBoss;
            if (hz.bossFloatAccum >= 450 || hz.owner.selfHealedTotal >= maxSelfHeal || hz.bossHealRemaining <= 0) {
              if (W && hz.bossFloatAccum >= 1) {
                W.spawnFloatingText(hz.owner.x, hz.owner.y - hz.owner.radius - 10, '+' + Math.round(hz.bossFloatAccum), '#4ADE80', true);
              }
              hz.bossFloatAccum = 0;
            }
          }
        }
      }
      for (var hi = 0; hi < enemies.length; hi++) {
        var ally = enemies[hi];
        if (!ally || ally.dead || ally === hz.owner || ally.isNaigeEgg || ally.isBoss || ally.bossCategory === 'naichong') continue;
        var hdx = ally.x - hz.x;
        var hdy = ally.y - hz.y;
        if (hdx * hdx + hdy * hdy <= r2 && ally.hp < ally.maxHp) {
          var rate = ally.isBasketballChick ? (hz.chickPerSec || 180) : (hz.minionPerSec || 45);
          var gain = Math.min(ally.maxHp - ally.hp, rate * dt);
          ally.hp += gain;
          if (ally.isBasketballChick) {
            ally._healFloatAccum = (ally._healFloatAccum || 0) + gain;
            if (ally._healFloatAccum >= 75) {
              if (W) W.spawnFloatingText(ally.x, ally.y - ally.radius - 8, '+' + Math.round(ally._healFloatAccum), '#4ADE80', false);
              ally._healFloatAccum = 0;
            }
          }
        }
      }
    }

    // 13) 奶猪「递增毒屁拖尾」毒云判定（每 0.40s 递增伤害 35%，最高 5 层，离开 1.2s 重置）
    var inFartCloud = false;
    var fartHitDmg = 0;
    var fartSrcX = 0;
    var fartSrcY = 0;
    var fartOwnerName = '奶猪';
    var fartSkillName = '毒屁拖尾';
    for (i = fartClouds.length - 1; i >= 0; i--) {
      var fc = fartClouds[i];
      fc.timer -= dt;
      if (fc.timer <= 0) {
        fartClouds.splice(i, 1);
        if (fartCloudPool.length < 32) fartCloudPool.push(fc);
        continue;
      }
      var fdx = player.x - fc.x;
      var fdy = player.y - fc.y;
      var frr = fc.radius + player.radius * 0.45;
      if (fdx * fdx + fdy * fdy <= frr * frr && fc.damage > fartHitDmg) {
        inFartCloud = true;
        fartHitDmg = fc.damage;
        fartSrcX = fc.x;
        fartSrcY = fc.y;
        fartOwnerName = fc.ownerName || '奶猪';
        fartSkillName = fc.skillName || '毒屁拖尾';
      }
    }
    if (naishiBoss && !naishiBoss.dead) {
      var naishiStinkR = (naishiBoss.stinkRadius != null && naishiBoss.stinkRadius > 0)
        ? naishiBoss.stinkRadius
        : ((naishiBoss.cfg && naishiBoss.cfg.stinkRadius) || 135);
      if (Math.hypot(player.x - naishiBoss.x, player.y - naishiBoss.y) <= naishiStinkR) {
        var naishiPurpMult = naishiBoss.naishiPurpleAwakened ? (naishiBoss.naishiPurpleDmgMult || 1.20) : 1.0;
        var stinkDamage = (naishiBoss.cfg.damage + naishiBoss.naishiGrowth) * 0.23 * naishiPurpMult;
        if (stinkDamage > fartHitDmg) {
          fartHitDmg = stinkDamage;
          fartSrcX = naishiBoss.x;
          fartSrcY = naishiBoss.y;
          fartOwnerName = getEnemyKillerName(naishiBoss) || '奶屎';
          fartSkillName = '臭气光环';
        }
        inFartCloud = true;
      }
    }
    for (i = 0; i < enemies.length; i++) {
      var sNaishi = enemies[i];
      if (!sNaishi || sNaishi.dead || !sNaishi.isNaichongSummon || sNaishi.typeId !== 'naishi') continue;
      var sStinkR = (sNaishi.stinkRadius != null && sNaishi.stinkRadius > 0)
        ? sNaishi.stinkRadius
        : ((sNaishi.cfg && sNaishi.cfg.stinkRadius) || 135);
      if (Math.hypot(player.x - sNaishi.x, player.y - sNaishi.y) <= sStinkR) {
        var sPurpMult = sNaishi.naishiPurpleAwakened ? (sNaishi.naishiPurpleDmgMult || 1.20) : 1.0;
        var sStinkDmg = (((sNaishi.cfg && sNaishi.cfg.damage) || 64) + (sNaishi.naishiGrowth || 0)) * 0.23 * sPurpMult;
        if (sStinkDmg > fartHitDmg) {
          fartHitDmg = sStinkDmg;
          fartSrcX = sNaishi.x;
          fartSrcY = sNaishi.y;
        }
        inFartCloud = true;
      }
    }
    if (inFartCloud) {
      player.pigFartDecayTimer = 1.2;
      player.pigFartTickTimer = (player.pigFartTickTimer || 0) - dt;
      if (player.pigFartTickTimer <= 0) {
        player.pigFartTickTimer = 0.40;
        player.pigFartStacks = Math.min(5, (player.pigFartStacks || 0) + 1);
        var stackMult = 1 + (player.pigFartStacks - 1) * 0.35;
        var resMult = 1 - (player.poisonResist || 0);
        var fDmg = Math.max(2, Math.round(fartHitDmg * stackMult * resMult));
        if (global.NaiwaSkills && global.NaiwaSkills.damagePlayer) {
          global.NaiwaSkills.damagePlayer(fDmg, fartSrcX, fartSrcY, enemies, makeDamageOpts(fartOwnerName, fartSkillName));
        }
        if (W) {
          W.spawnBurst(player.x, player.y - 10, 4, '#F5E478', 75, 'dot');
          W.spawnFloatingText(player.x, player.y - 38, '☠臭气×' + player.pigFartStacks, '#F5E478', player.pigFartStacks >= 3);
        }
      }
    } else if ((player.pigFartStacks || 0) > 0) {
      player.pigFartDecayTimer = Math.max(0, (player.pigFartDecayTimer || 0) - dt);
      if (player.pigFartDecayTimer <= 0) {
        player.pigFartStacks = 0;
        player.pigFartTickTimer = 0;
      }
    } else {
      player.pigFartDecayTimer = 0;
      player.pigFartTickTimer = 0;
    }

    // 毒屁云与奶屎臭气也可命中豆奶（和平态触发转盟友 / 盟友态扣血）
    var fartDounaiList = getDounaiTargetsForHostileHit();
    for (var fdi = 0; fdi < fartDounaiList.length; fdi++) {
      var fdt = fartDounaiList[fdi];
      if (!fdt || fdt.dead) continue;
      for (var fci = 0; fci < fartClouds.length; fci++) {
        var fcc = fartClouds[fci];
        var dfr = fcc.radius + (fdt.radius || 33) * 0.45;
        if (Math.hypot(fdt.x - fcc.x, fdt.y - fcc.y) <= dfr) {
          hitNeutralOrAllyDounai(fdt, fcc.damage, fcc.x, fcc.y, player);
          break;
        }
      }
    }

    // 14) 奶牛「震地龟裂减速区」
    for (i = slowPits.length - 1; i >= 0; i--) {
      var sp = slowPits[i];
      sp.timer -= dt;
      if (sp.timer <= 0) {
        slowPits.splice(i, 1);
        continue;
      }
      var sdx = player.x - sp.x;
      var sdy = player.y - sp.y;
      if (sdx * sdx + sdy * sdy <= (sp.radius + player.radius * 0.4) * (sp.radius + player.radius * 0.4)) {
        applyPlayerSlow(player, 0.25, 0.65);
      }
    }

    // 15) 奶虎「王」字短距冲击波 & 奶龙「扫射龙息弧线」
    var kwDounaiList = getDounaiTargetsForHostileHit();
    for (i = kingWaves.length - 1; i >= 0; i--) {
      var kw = kingWaves[i];
      kw.timer -= dt;
      kw.x += kw.vx * dt;
      kw.y += kw.vy * dt;
      if (!kw.hitPlayer && Math.hypot(player.x - kw.x, player.y - kw.y) <= kw.radius + player.radius * 0.6) {
        kw.hitPlayer = true;
        if (global.NaiwaSkills) global.NaiwaSkills.damagePlayer(kw.damage, kw.x, kw.y, enemies, makeDamageOpts(kw.ownerName || '奶虎', kw.skillName || '王字冲击'));
      }
      for (var kdi = 0; kdi < kwDounaiList.length; kdi++) {
        var kdt = kwDounaiList[kdi];
        if (kdt && !kdt.dead && Math.hypot(kdt.x - kw.x, kdt.y - kw.y) <= kw.radius + (kdt.radius || 33) * 0.6) {
          hitNeutralOrAllyDounai(kdt, kw.damage, kw.x, kw.y, player);
        }
      }
      if (kw.timer <= 0) kingWaves.splice(i, 1);
    }

    for (i = dragonBeams.length - 1; i >= 0; i--) {
      var db = dragonBeams[i];
      if (db.owner && !db.owner.dead) {
        db.x = db.owner.x;
        db.y = db.owner.y;
      }
      if (db.warnTimer > 0) {
        db.warnTimer -= dt;
        continue;
      }
      db.sweepTimer -= dt;
      var swProg = clamp(1 - db.sweepTimer / Math.max(0.05, db.sweepTotal), 0, 1);
      db.curAngle = db.startAngle + (db.endAngle - db.startAngle) * swProg;
      var beamX = Math.cos(db.curAngle);
      var beamY = Math.sin(db.curAngle);
      db.tickTimer = Math.max(0, db.tickTimer - dt);
      if (!player.dead && dragonBeamHits(db, player, beamX, beamY)) {
        player.dragonSlowTimer = Math.max(player.dragonSlowTimer || 0, db.slowDuration);
        if (db.tickTimer <= 0 && global.NaiwaSkills) {
          db.tickTimer = db.tickInterval;
          var dbInvuln = db.invulnOverride != null
            ? db.invulnOverride
            : ((db.owner && db.owner.cfg && db.owner.cfg.breath && db.owner.cfg.breath.invulnOverride != null) ? db.owner.cfg.breath.invulnOverride : 0.40);
          global.NaiwaSkills.damagePlayer(db.damage, db.x, db.y, enemies, makeDamageOpts((db.owner ? getEnemyKillerName(db.owner) : '') || '奶龙', '扫射龙息', { invulnOverride: dbInvuln, isBeam: true }));
        }
      }
      for (var dbi = 0; dbi < kwDounaiList.length; dbi++) {
        var dbdt = kwDounaiList[dbi];
        if (!dbdt || dbdt.dead) continue;
        var beamHitCd = Math.max(0, (db.hitCooldowns[dbdt.uid] || 0) - dt);
        if (beamHitCd <= 0 && dragonBeamHits(db, dbdt, beamX, beamY)) {
          beamHitCd = db.tickInterval;
          hitNeutralOrAllyDounai(dbdt, db.damage, db.x, db.y, player);
        }
        db.hitCooldowns[dbdt.uid] = beamHitCd;
      }
      // 奶龙吐息沿途灼烧火痕（3.0s，封锁远程走位）
      if (db.owner && db.owner.typeId === 'dragon') {
        db.fireTrailTimer = (db.fireTrailTimer != null ? db.fireTrailTimer : 0.24) - dt;
        if (db.fireTrailTimer <= 0 && acidPools.length < 22) {
          db.fireTrailTimer = 0.30;
          var fDist1 = db.length * 0.42;
          var fDist2 = db.length * 0.78;
          spawnAcidPool(db.x + beamX * fDist1, db.y + beamY * fDist1, 46, 3.0, Math.round(db.damage * 0.48), false, getEnemyKillerName(db.owner) || '奶龙', '龙炎灼痕');
          spawnAcidPool(db.x + beamX * fDist2, db.y + beamY * fDist2, 46, 3.0, Math.round(db.damage * 0.48), false, getEnemyKillerName(db.owner) || '奶龙', '龙炎灼痕');
        }
      }
      if (db.sweepTimer <= 0) {
        if (db.endRainCount > 0 && db.owner && !db.owner.dead) {
          for (var eri = 0; eri < db.endRainCount; eri++) {
            var era = (TWO_PI / db.endRainCount) * eri + db.curAngle;
            var erp = spawnEnemyProjectile(db.owner.x, db.owner.y, Math.cos(era) * 305, Math.sin(era) * 305, Math.round((db.damage || 42) * 0.82), 10.5, '#C084FC', false, 0, 'dragon_fire', 620);
            erp.isNightmarePurple = true;
            tagHazardSource(erp, db.owner, '深渊紫炎火球雨');
          }
        }
        if (db.owner && !db.owner.dead && db.owner.typeId === 'dragon') {
          var dbCfg = db.owner.cfg || {};
          if (dbCfg.breath && dbCfg.breath.endBurstFireballs > 0) {
            var ebCount = dbCfg.breath.endBurstFireballs;
            var ebSpd = dbCfg.breath.endBurstSpeed || 290;
            var ebDmg = dbCfg.breath.endBurstDamage || 46;
            for (var ebi = 0; ebi < ebCount; ebi++) {
              var eba = (TWO_PI / ebCount) * ebi;
              var ebProj = spawnEnemyProjectile(
                db.owner.x, db.owner.y,
                Math.cos(eba) * ebSpd, Math.sin(eba) * ebSpd,
                ebDmg, 11, '#C084FC', false
              );
              ebProj.isProjectile = true;
              ebProj.isNightmarePurple = true;
              tagHazardSource(ebProj, db.owner, '紫炎收尾弹');
            }
            if (dbCfg.breath.endBurstSecondWaveDelay > 0) {
              var dOwnerRef = db.owner;
              scheduleBossEvent(dbCfg.breath.endBurstSecondWaveDelay, function () {
                if (!dOwnerRef || dOwnerRef.dead) return;
                for (var ebi2 = 0; ebi2 < ebCount; ebi2++) {
                  var eba2 = (TWO_PI / ebCount) * ebi2 + (Math.PI / ebCount);
                  var ebProj2 = spawnEnemyProjectile(dOwnerRef.x, dOwnerRef.y, Math.cos(eba2) * (ebSpd * 0.92), Math.sin(eba2) * (ebSpd * 0.92), ebDmg, 10.5, '#E879F9', false);
                  if (ebProj2) { ebProj2.isProjectile = true; ebProj2.isNightmarePurple = true; tagHazardSource(ebProj2, dOwnerRef, '紫炎二段余烬'); }
                }
              });
            }
          } else {
            var finN = 8;
            for (var fbi = 0; fbi < finN; fbi++) {
              var fba = (TWO_PI / finN) * fbi;
              tagHazardSource(spawnEnemyProjectile(db.owner.x, db.owner.y, Math.cos(fba) * 340, Math.sin(fba) * 340, Math.round(db.damage * 0.85), 10, '#F97316', false), db.owner, '收尾龙炎弹');
            }
          }
        }
        dragonBeams.splice(i, 1);
      }
    }

    // 16) 隐藏禁忌 Boss「奶虫」7 大原创技能危险物更新（电网 / 踏地波 / 粘网 / 蜕壳雷 / 乱流漩涡 / 翻土轨）
    updateNaichongHazards(dt, player);

    if (W && fCfg.candy) updateCandies(dt, player, fCfg);
  }

  /* ========================================================================
     10. 分层渲染接口（地面危险层 / 敌人主体层 / 空中弹幕与声波层）
     ======================================================================== */
  function renderGroundHazards(ctx, camX, camY, viewW, viewH, time) {
    var R = global.NaiwaRenderer;
    var i;

    // 龟裂减速土坑（奶牛）
    for (i = 0; i < slowPits.length; i++) {
      var sp = slowPits[i];
      if (sp.x + sp.radius < camX || sp.x - sp.radius > camX + viewW || sp.y + sp.radius < camY || sp.y - sp.radius > camY + viewH) continue;
      var spAlpha = Math.min(1, sp.timer / 0.6);
      ctx.save();
      ctx.globalAlpha = spAlpha * 0.72;
      ctx.fillStyle = sp.isNightmarePurple ? 'rgba(88, 28, 135, 0.52)' : 'rgba(92, 64, 34, 0.45)';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.radius, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = sp.isNightmarePurple ? 'rgba(232, 121, 249, 0.72)' : 'rgba(245, 158, 11, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 奶猪毒屁云（零 shadowBlur）
    for (i = 0; i < fartClouds.length; i++) {
      var fc = fartClouds[i];
      if (fc.x + fc.radius < camX || fc.x - fc.radius > camX + viewW || fc.y + fc.radius < camY || fc.y - fc.radius > camY + viewH) continue;
      if (R) R.drawStinkCloud(ctx, fc.x, fc.y, fc.radius, time + fc.phase, Math.min(1, fc.timer), false);
    }
    if (R && naishiBoss && !naishiBoss.dead) {
      var nbStinkR = (naishiBoss.stinkRadius != null && naishiBoss.stinkRadius > 0)
        ? naishiBoss.stinkRadius
        : ((naishiBoss.cfg && naishiBoss.cfg.stinkRadius) || 135);
      R.drawStinkCloud(ctx, naishiBoss.x, naishiBoss.y, nbStinkR, time, 0.8, true, naishiBoss);
    }
    if (R) {
      for (i = 0; i < enemies.length; i++) {
        var sn = enemies[i];
        if (!sn || sn.dead || !sn.isNaichongSummon || sn.typeId !== 'naishi') continue;
        var snR = (sn.stinkRadius != null && sn.stinkRadius > 0)
          ? sn.stinkRadius
          : ((sn.cfg && sn.cfg.stinkRadius) || 135);
        if (sn.x + snR < camX || sn.x - snR > camX + viewW || sn.y + snR < camY || sn.y - snR > camY + viewH) continue;
        R.drawStinkCloud(ctx, sn.x, sn.y, snR, time, 0.8, true, sn);
      }
    }
    for (i = 0; R && i < smallPoops.length; i++) {
      var poop = smallPoops[i];
      if (poop.x + 22 < camX || poop.x - 22 > camX + viewW || poop.y + 22 < camY || poop.y - 22 > camY + viewH) continue;
      R.drawSmallPoop(ctx, poop.x, poop.y, !!poop.isNightmarePurple);
    }

    // 奶龙与三阶段奶蛙共用龙息渲染。
    for (i = 0; R && i < dragonBeams.length; i++) {
      R.drawDragonBeam(ctx, dragonBeams[i], time);
    }

    for (i = 0; R && i < candies.length; i++) {
      var candy = candies[i];
      if (candy.x + 40 < camX || candy.x - 40 > camX + viewW || candy.y + 40 < camY || candy.y - 40 > camY + viewH) continue;
      R.drawCandy(ctx, candy, time);
    }

    // 酸液池与圣羽治疗光圈
    for (i = 0; i < healZones.length; i++) {
      var hz = healZones[i];
      if (hz.x + hz.radius < camX || hz.x - hz.radius > camX + viewW ||
          hz.y + hz.radius < camY || hz.y - hz.radius > camY + viewH) continue;
      if (R && R.drawHealZone) R.drawHealZone(ctx, hz, time);
    }

    for (i = 0; i < acidPools.length; i++) {
      var ap = acidPools[i];
      if (ap.x + ap.radius < camX || ap.x - ap.radius > camX + viewW ||
          ap.y + ap.radius < camY || ap.y - ap.radius > camY + viewH) continue;
      if (R && R.drawAcidPool) R.drawAcidPool(ctx, ap, time);
    }

    // 二阶段【笑到肚子疼大吸力漩涡】旋转气流特效
    for (i = 0; i < vortexes.length; i++) {
      var v = vortexes[i];
      var alpha = Math.min(1, v.timer / 0.45);
      ctx.save();
      ctx.globalAlpha = alpha * 0.78;
      ctx.translate(v.x, v.y);

      var vg = ctx.createRadialGradient(0, 0, 26, 0, 0, v.radius);
      vg.addColorStop(0, 'rgba(255, 42, 95, 0.34)');
      vg.addColorStop(0.58, 'rgba(255, 212, 71, 0.16)');
      vg.addColorStop(1, 'rgba(255, 42, 95, 0)');
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.arc(0, 0, v.radius, 0, TWO_PI);
      ctx.fill();

      // 旋转吸入螺旋线
      ctx.rotate(-time * 5.2);
      ctx.strokeStyle = 'rgba(255, 232, 138, 0.72)';
      ctx.lineWidth = 3;
      for (var arm = 0; arm < 5; arm++) {
        ctx.rotate(TWO_PI / 5);
        ctx.beginPath();
        for (var s = 0; s <= 12; s++) {
          var frac = s / 12;
          var r = v.radius * (1 - frac * 0.85);
          var ang = frac * 2.1;
          var sx = Math.cos(ang) * r;
          var sy = Math.sin(ang) * r;
          if (s === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 隐藏禁忌 Boss「奶虫」地面危险物（翻土轨 / 奶丝粘网 / 乱流漩涡 / 蜕壳地雷 / 十字光束）
    if (R && typeof R.drawNaichongHazards === 'function') {
      R.drawNaichongHazards(ctx, getNaichongHazards(), camX, camY, viewW, viewH, time);
    }

    // 奶茶香气光环（激活/战斗期间半径 250px 淡金色香气圈，零 shadowBlur）
    for (i = 0; i < enemies.length; i++) {
      var teaEn = enemies[i];
      if (!teaEn || teaEn.dead || teaEn.bossCategory !== 'easter' || teaEn.typeId !== 'naicha' || teaEn.peaceful) continue;
      var teaR = (teaEn.cfg && teaEn.cfg.aromaAura && teaEn.cfg.aromaAura.radius) || 250;
      if (teaEn.x + teaR < camX || teaEn.x - teaR > camX + viewW || teaEn.y + teaR < camY || teaEn.y - teaR > camY + viewH) continue;
      ctx.save();
      var teaG = ctx.createRadialGradient(teaEn.x, teaEn.y, teaEn.radius || 36, teaEn.x, teaEn.y, teaR);
      teaG.addColorStop(0, 'rgba(251, 191, 36, 0.16)');
      teaG.addColorStop(0.72, 'rgba(245, 158, 11, 0.08)');
      teaG.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = teaG;
      ctx.beginPath();
      ctx.arc(teaEn.x, teaEn.y, teaR, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, ' + (0.42 + Math.sin(time * 4.5) * 0.14).toFixed(2) + ')';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(teaEn.x, teaEn.y, teaR, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 红圈/红线预警
    for (i = 0; i < telegraphs.length; i++) {
      if (R && R.drawTelegraph) R.drawTelegraph(ctx, telegraphs[i]);
    }
  }

  function renderEnemies(ctx, camX, camY, viewW, viewH, time) {
    var R = global.NaiwaRenderer;
    if (!R) return;

    var pad = 110;
    var minX = camX - pad;
    var maxX = camX + viewW + pad;
    var minY = camY - pad;
    var maxY = camY + viewH + pad;

    var visible = [];
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e.dead || e.isSleepingFinal) continue;
      if (e.bossCategory === 'naichong') {
        var ncPad = 560;
        if (e.x < camX - ncPad || e.x > camX + viewW + ncPad || e.y < camY - ncPad || e.y > camY + viewH + ncPad) {
          continue;
        }
        visible.push(e);
        continue;
      }
      if (e.x < minX || e.x > maxX || e.y < minY || e.y > maxY) continue;
      visible.push(e);
    }

    visible.sort(function (a, b) { return a.y - b.y; });
    for (var soul = 0; soul < brotherSouls.length; soul++) R.drawBrotherSoul(ctx, brotherSouls[soul]);
    // 圣光降临光柱（奶鸽终局复出）
    for (var hdi = 0; hdi < holyDescents.length; hdi++) {
      var hd = holyDescents[hdi];
      var hdProg = 1 - Math.max(0, hd.timer) / Math.max(0.1, hd.duration || 0.9);
      ctx.save();
      var beamW = 54 + Math.sin(hdProg * Math.PI) * 34;
      var lg = ctx.createLinearGradient(hd.x - beamW, hd.y, hd.x + beamW, hd.y);
      lg.addColorStop(0, 'rgba(168, 85, 247, 0)');
      lg.addColorStop(0.24, 'rgba(168, 85, 247, 0.48)');
      lg.addColorStop(0.38, 'rgba(232, 121, 249, 0.66)');
      lg.addColorStop(0.5, 'rgba(254, 240, 138, 0.94)');
      lg.addColorStop(0.62, 'rgba(232, 121, 249, 0.66)');
      lg.addColorStop(0.76, 'rgba(168, 85, 247, 0.48)');
      lg.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = lg;
      ctx.fillRect(hd.x - beamW, hd.y - 950, beamW * 2, 970);
      ctx.translate(hd.x, hd.y);
      ctx.rotate(time * 2.8);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 74 * (1 - hdProg * 0.25), 0, TWO_PI);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(232, 121, 249, 0.90)';
      ctx.lineWidth = 4.5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 102, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    // 十二生肖残魂彗星飞球（飞向大笑奶蛙）
    for (var zsi = 0; zsi < zodiacSouls.length; zsi++) {
      var zs = zodiacSouls[zsi];
      ctx.save();
      for (var zti = 0; zti < zs.trail.length; zti++) {
        var ztp = zs.trail[zti];
        var zta = (zti + 1) / (zs.trail.length + 1);
        ctx.globalAlpha = zta * 0.65;
        ctx.fillStyle = zs.color;
        ctx.beginPath();
        ctx.arc(ztp.x, ztp.y, 4 + zta * 10, 0, TWO_PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = zs.color;
      ctx.beginPath();
      ctx.arc(zs.x, zs.y, 16, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(zs.icon || '✨', zs.x, zs.y);
      ctx.restore();
    }
    // 奶虫深渊噬魂飞球
    for (var asi = 0; asi < abyssSouls.length; asi++) {
      var as = abyssSouls[asi];
      var aRad = as.isBig ? 14 : 6.5;
      ctx.save();
      for (var ati = 0; ati < as.trail.length; ati++) {
        var atp = as.trail[ati];
        var ata = (ati + 1) / (as.trail.length + 1);
        ctx.globalAlpha = ata * 0.55;
        ctx.fillStyle = as.color;
        ctx.beginPath();
        ctx.arc(atp.x, atp.y, aRad * ata * 0.85, 0, TWO_PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = as.color;
      ctx.beginPath();
      ctx.arc(as.x, as.y, aRad, 0, TWO_PI);
      ctx.fill();
      if (as.isBig) {
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    for (var v = 0; v < visible.length; v++) {
      var en = visible[v];
      if (en.isBoss) {
        if (en.isAllyDounai) {
          // 盟友豆奶：柔和粉蓝羁绊光环（非敌对红环）
          ctx.save();
          var aPulse = 0.62 + Math.sin(time * 7) * 0.22;
          ctx.strokeStyle = 'rgba(244, 114, 182, ' + aPulse.toFixed(2) + ')';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(en.x, en.y, (en.radius || 33) + 9, 0, TWO_PI);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.arc(en.x, en.y, (en.radius || 33) + 14, time * 1.4, time * 1.4 + TWO_PI);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        } else if (en.bossCategory === 'easter' && !en.peaceful) {
          // 已被激怒的中立彩蛋 Boss 绘制醒目红色暴怒光环提示高危反击
          ctx.save();
          var pulse = 0.65 + Math.sin(time * 12) * 0.28;
          ctx.strokeStyle = 'rgba(255, 42, 95, ' + pulse + ')';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(en.x, en.y, (en.radius || 34) + 10 + Math.sin(time * 10) * 3, 0, TWO_PI);
          ctx.stroke();
          ctx.restore();
        }
        R.drawBoss(ctx, en, time);
        if (en.blastArmed) R.drawExplosiveWarning(ctx, en, time);
        // 奶茶香气狂暴增益光环
        if ((en.naichaBuffTimer || 0) > 0 && !en.isAllyDounai) {
          ctx.save();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(en.x, en.y, (en.radius || 34) + 6 + Math.sin(time * 9) * 2, 0, TWO_PI);
          ctx.stroke();
          ctx.restore();
        }
        // 大笑奶蛙马技冲刺减伤金盾光圈
        if (en.bossCategory === 'final' && (en.sprintDrTimer || 0) > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.88)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(en.x, en.y, (en.radius || 96) + 12, 0, TWO_PI);
          ctx.stroke();
          ctx.restore();
        }
        // 顽固奶皮护甲光环 + 护甲条 / 破甲易伤提示 + 残魂层数徽章
        if (en.milkArmor) {
          var maDraw = en.milkArmor;
          var maR = (en.radius || 96) + 10;
          ctx.save();
          if (maDraw.weakTimer > 0) {
            ctx.strokeStyle = 'rgba(244, 63, 94, ' + (0.65 + Math.sin(time * 18) * 0.3).toFixed(2) + ')';
            ctx.lineWidth = 5;
            ctx.setLineDash([10, 6]);
            ctx.beginPath();
            ctx.arc(en.x, en.y, maR + 4, 0, TWO_PI);
            ctx.stroke();
            ctx.setLineDash([]);
          } else if (maDraw.active && maDraw.hp > 0) {
            ctx.strokeStyle = 'rgba(254, 243, 199, 0.86)';
            ctx.lineWidth = 5.5;
            ctx.beginPath();
            ctx.arc(en.x, en.y, maR, 0, TWO_PI);
            ctx.stroke();
            var aFrac = clamp(maDraw.hp / Math.max(1, maDraw.maxHp), 0, 1);
            var barW = Math.min(130, (en.radius || 96) * 1.4);
            var barX = en.x - barW * 0.5;
            var barY = en.y - (en.radius || 96) - 24;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
            ctx.fillRect(barX, barY, barW, 6);
            ctx.fillStyle = '#FDE047';
            ctx.fillRect(barX, barY, barW * aFrac, 6);
          }
          ctx.restore();
        }
        if (en.bossCategory === 'final' && (en.zodiacAbsorbStacks || 0) > 0) {
          ctx.save();
          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          ctx.fillRect(en.x - 46, en.y - (en.radius || 96) - 44, 92, 16);
          ctx.fillStyle = '#FDE047';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✨ 残魂 ' + en.zodiacAbsorbStacks + '层', en.x, en.y - (en.radius || 96) - 36);
          ctx.restore();
        }
        if (en.bossCategory === 'naichong' && en.abyssSoul && (en.abyssSoul.charges > 0 || en.abyssSoul.stacks > 0)) {
          ctx.save();
          ctx.fillStyle = 'rgba(30, 12, 48, 0.82)';
          ctx.fillRect(en.x - 54, en.y - (en.radius || 102) - 44, 108, 16);
          ctx.fillStyle = '#E879F9';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🟣 噬魂 ' + en.abyssSoul.charges + '充能/' + en.abyssSoul.stacks + '层', en.x, en.y - (en.radius || 102) - 36);
          ctx.restore();
        }
        if ((en.rollDrTimer || 0) > 0 || (en.breathDrTimer || 0) > 0 || (en.diveDrTimer || 0) > 0 || (en.splitInvulnTimer || 0) > 0) {
          ctx.save();
          ctx.strokeStyle = (en.splitInvulnTimer || 0) > 0 ? 'rgba(255, 255, 255, 0.92)' : 'rgba(250, 204, 21, 0.82)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(en.x, en.y, (en.radius || 42) + 8, 0, TWO_PI);
          ctx.stroke();
          ctx.restore();
        }
        // 奶羊正面角盾招架弧光（大笑奶蛙深渊紫化）
        if ((en.hornShieldTimer || 0) > 0) {
          ctx.save();
          ctx.strokeStyle = en.bossCategory === 'final' ? '#C084FC' : '#E0F2FE';
          ctx.lineWidth = en.bossCategory === 'final' ? 7 : 6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(en.x, en.y, (en.radius || 34) + 11, (en.shieldAngle || 0) - 1.0, (en.shieldAngle || 0) + 1.0);
          ctx.stroke();
          ctx.restore();
        }
        // 西格玛奶反伤预警与反伤护盾环已统一交由 renderer.js drawSigmaReflectOverlay 绘制，避免叠画重影
        // 奶马原地蓄力 / 爆发冲刺 / 锐角提速蹄火风线
        if (en.typeId === 'horse' && ((en.acuteAccel || 0) > 0.3 || (en.horseSprintTimer || 0) > 0 || en.state === 'windup')) {
          ctx.save();
          if (en.state === 'windup') {
            ctx.strokeStyle = 'rgba(250, 204, 21, ' + (0.65 + Math.sin(time * 20) * 0.3).toFixed(2) + ')';
            ctx.lineWidth = 4;
            ctx.setLineDash([7, 5]);
            ctx.beginPath();
            ctx.arc(en.x, en.y, (en.radius || 36) + 11, 0, TWO_PI);
            ctx.stroke();
            ctx.setLineDash([]);
          } else {
            var hAlpha = (en.horseSprintTimer || 0) > 0 ? 0.88 : (0.35 + (en.acuteAccel || 0) * 0.5);
            ctx.strokeStyle = (en.horseSprintTimer || 0) > 0
              ? 'rgba(250, 204, 21, ' + hAlpha.toFixed(2) + ')'
              : 'rgba(251, 146, 60, ' + hAlpha.toFixed(2) + ')';
            ctx.lineWidth = (en.horseSprintTimer || 0) > 0 ? 4 : 3;
            ctx.beginPath();
            ctx.arc(en.x, en.y, (en.radius || 36) + 8, 0, TWO_PI);
            ctx.stroke();
          }
          ctx.restore();
        }
      } else {
        R.drawMinion(ctx, en, time);
        if ((en.naichaBuffTimer || 0) > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(en.x, en.y, (en.radius || 14) + 4, 0, TWO_PI);
          ctx.stroke();
          ctx.restore();
        }
        // 狂笑自爆小蛙额外红色自爆预警环
        if (en.isLaughFrogling) {
          ctx.save();
          ctx.strokeStyle = Math.sin(time * 24) > 0 ? 'rgba(255, 68, 68, 0.88)' : 'rgba(255, 224, 102, 0.72)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(en.x, en.y, en.radius + 5, 0, TWO_PI);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    if (R.drawLittleNaiwas) R.drawLittleNaiwas(ctx, littleNaiwas, time);
  }

  function renderAirHazards(ctx, camX, camY, viewW, viewH) {
    var R = global.NaiwaRenderer;
    if (!R) return;
    var i;

    for (i = 0; i < enemyProjectiles.length; i++) {
      var ep = enemyProjectiles[i];
      if (ep.x < camX - 30 || ep.x > camX + viewW + 30 ||
          ep.y < camY - 30 || ep.y > camY + viewH + 30) continue;
      R.drawEnemyProjectile(ctx, ep);
    }

    // 盟友豆奶蓝色协助技能弹
    for (i = 0; i < allyProjectiles.length; i++) {
      var apj = allyProjectiles[i];
      if (apj.x < camX - 30 || apj.x > camX + viewW + 30 ||
          apj.y < camY - 30 || apj.y > camY + viewH + 30) continue;
      ctx.save();
      var ag = ctx.createRadialGradient(apj.x - 2, apj.y - 2, 1.5, apj.x, apj.y, apj.radius + 4);
      ag.addColorStop(0, '#FFFFFF');
      ag.addColorStop(0.45, '#7DD3FC');
      ag.addColorStop(1, 'rgba(56, 189, 248, 0.15)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(apj.x, apj.y, apj.radius + 4, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.arc(apj.x, apj.y, apj.radius * 0.65, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    for (i = 0; i < sonicWaves.length; i++) {
      R.drawSonicWave(ctx, sonicWaves[i]);
    }

    // 奶虎贴地“王”字冲击波
    for (i = 0; i < kingWaves.length; i++) {
      var kw = kingWaves[i];
      ctx.save();
      ctx.translate(kw.x, kw.y);
      ctx.rotate(kw.angle);
      ctx.fillStyle = kw.isNightmarePurple ? 'rgba(168, 85, 247, 0.42)' : 'rgba(245, 158, 11, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 0, kw.radius * 1.1, kw.radius * 0.65, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = kw.isNightmarePurple ? '#E879F9' : '#FDE047';
      ctx.font = '900 24px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('王', 0, 0);
      ctx.restore();
    }

    // 隐藏禁忌 Boss「奶虫」空中高压电网激光
    if (R && typeof R.drawNaichongAirHazards === 'function') {
      R.drawNaichongAirHazards(ctx, getNaichongHazards(), camX, camY, viewW, viewH, hazardVisualTime);
    }
  }

  /* ========================================================================
     11. 状态查询接口（供 HUD / 指示器 / 技能系统读取）
     ======================================================================== */
  function getAllEnemies() {
    var list = [];
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead || e.isAllyDounai) continue;
      list.push(e);
    }
    if (naichong && !naichong.dead && naichong.burrowState !== 'underground' && naichongSegmentProxies.length > 0) {
      return list.concat(naichongSegmentProxies);
    }
    return list;
  }

  function getAllyDounai() {
    return (allyDounai && !allyDounai.dead && allyDounai.isAllyDounai) ? allyDounai : null;
  }

  function getNaichong() {
    return (naichong && !naichong.dead) ? naichong : null;
  }

  function getNaichongHazards() {
    return {
      electricBeams: electricBeams,
      milkWebs: milkWebs,
      moltMines: moltMines,
      moltCrossBlasts: moltCrossBlasts,
      chaosVortices: chaosVortices,
      burrowTrails: burrowTrails,
      shrinkingCages: shrinkingCages,
      poisonOrbs: naichongPoisonOrbs,
      poisonClouds: naichongPoisonClouds,
      bossHazardPuddles: bossHazardPuddles
    };
  }

  function getNaichongPoisonOrbs() {
    return naichongPoisonOrbs;
  }

  function getNaichongPoisonClouds() {
    return naichongPoisonClouds;
  }

  function getBossHazardPuddles() {
    return bossHazardPuddles;
  }

  function isNaichongActive() {
    return trueFightState === 'naichong_prelude' ||
      trueFightState === 'naichong_emerging' ||
      trueFightState === 'naichong_battle' ||
      !!(naichong && !naichong.dead);
  }

  function getActiveBosses() {
    var list = [];
    for (var i = 0; i < enemies.length; i++) {
      if (!enemies[i].dead && enemies[i].isBoss && !enemies[i].isSleepingFinal && !enemies[i].isAllyDounai) list.push(enemies[i]);
    }
    return list;
  }

  function getBossHudEntries() {
    var entries = getActiveBosses();
    var families = new Map();
    var result = [];
    for (var i = 0; i < entries.length; i++) {
      var boss = entries[i];
      var family = boss.monkeyFamily;
      if (!family) {
        result.push(boss);
        continue;
      }
      var summary = families.get(family);
      if (!summary) {
        summary = { shortName: family.alive > 1 ? '奶猴 ×' + family.alive : boss.shortName, bossCategory: boss.bossCategory, hp: 0, maxHp: 0 };
        families.set(family, summary);
        result.push(summary);
      }
      summary.hp += boss.hp;
      summary.maxHp += boss.maxHp;
    }
    return result;
  }

  function getFinalBoss() {
    return (finalBoss && !finalBoss.dead) ? finalBoss : null;
  }

  function getMidBoss() {
    return (midBossNaige && !midBossNaige.dead) ? midBossNaige : null;
  }

  function getMidBossMetaCounts() {
    return {
      eggs: countAliveByProp('isNaigeEgg'),
      chicks: countAliveByProp('isBasketballChick')
    };
  }

  function getHealZones() {
    return healZones;
  }

  function getCandies() {
    return candies;
  }

  function getHazardState() {
    return {
      fartClouds: fartClouds,
      smallPoops: smallPoops,
      slowPits: slowPits,
      kingWaves: kingWaves,
      dragonBeams: dragonBeams,
      candies: candies,
      electricBeams: electricBeams,
      milkWebs: milkWebs,
      moltMines: moltMines,
      moltCrossBlasts: moltCrossBlasts,
      chaosVortices: chaosVortices,
      burrowTrails: burrowTrails,
      shrinkingCages: shrinkingCages,
      naichongPoisonOrbs: naichongPoisonOrbs,
      naichongPoisonClouds: naichongPoisonClouds,
      bossHazardPuddles: bossHazardPuddles,
      prepPhaseActive: prepPhaseActive,
      effectiveFinalTime: effectiveFinalTime,
      dynamicNaigeTime: dynamicNaigeTime,
      dynamicZodiacTimes: dynamicZodiacTimes
    };
  }

  function getFinalBossState() {
    if (!finalBoss || finalBoss.dead) {
      return {
        active: false,
        phase: 0,
        phase2TransitionTimer: 0,
        hpRatio: 1,
        rageIntensity: 0
      };
    }
    return {
      active: true,
      phase: finalBoss.phase || 1,
      phase2TransitionTimer: finalBoss.phase2TransitionTimer || 0,
      hpRatio: Math.max(0, finalBoss.hp / Math.max(1, finalBoss.maxHp)),
      rageIntensity: finalBoss.phase === 2 ? 1 : 0,
      activeConcurrentNames: finalBoss.activeConcurrentNames || []
    };
  }

  function getBrotherBosses() {
    return {
      niulai: brotherNiulai,
      daishu: brotherDaishu
    };
  }

  function getTrueFightState() {
    return {
      state: trueFightState,
      timer: trueFightTimer,
      trueEndingAchieved: trueEndingAchieved
    };
  }

  function isTrueBattleActive() {
    return trueFightState === 'true_battle' || trueFightState === 'revive_stance';
  }

  function getStats() {
    return {
      kills: stats.kills,
      zodiacDefeated: stats.zodiacDefeated,
      easterDefeated: stats.easterDefeated,
      finalBossSpawned: finalBossSpawned,
      finalBossDefeated: finalBossDefeated,
      earlyProvoked: earlyProvoked,
      trueFightState: trueFightState,
      trueEndingAchieved: trueEndingAchieved,
      triBrothersCleared: triBrothersCleared,
      naichongSpawned: naichongSpawned,
      naichongDefeated: naichongDefeated
    };
  }

  function clearEnemyProjectiles(originX, originY, radius) {
    var clearR = (typeof radius === 'number' && Number.isFinite(radius) && radius > 0) ? radius : 520;
    var r2 = clearR * clearR;
    var removed = 0;
    var hasOrigin = (typeof originX === 'number' && typeof originY === 'number');
    for (var i = enemyProjectiles.length - 1; i >= 0; i--) {
      var ep = enemyProjectiles[i];
      if (!ep) {
        enemyProjectiles.splice(i, 1);
        continue;
      }
      if (hasOrigin) {
        var dx = ep.x - originX;
        var dy = ep.y - originY;
        if (dx * dx + dy * dy > r2) continue;
      }
      enemyProjectiles.splice(i, 1);
      if (enemyProjPool.length < MAX_ENEMY_PROJECTILES) enemyProjPool.push(ep);
      removed++;
    }
    return removed;
  }

  global.NaiwaEnemies = {
    reset: reset,
    update: update,
    damageEnemy: damageEnemy,
    isEnemySlowImmune: isEnemySlowImmune,
    clearEnemyProjectiles: clearEnemyProjectiles,
    healAllyDounai: healAllyDounai,
    getAllyDounai: getAllyDounai,
    triggerClearBomb: triggerClearBomb,
    triggerEarlyProvocation: triggerEarlyProvocation,
    enrageEasterBoss: enrageEasterBoss,
    spawnZodiacBoss: spawnZodiacBoss,
    spawnEasterBoss: spawnEasterBoss,
    spawnMidBossNaige: spawnMidBossNaige,
    spawnFinalBoss: spawnFinalBoss,
    spawnBrotherBoss: spawnBrotherBoss,
    spawnNaichong: spawnNaichong,
    renderGroundHazards: renderGroundHazards,
    renderEnemies: renderEnemies,
    renderAirHazards: renderAirHazards,
    getAllEnemies: getAllEnemies,
    getActiveBosses: getActiveBosses,
    getBossHudEntries: getBossHudEntries,
    getMidBoss: getMidBoss,
    getMidBossMetaCounts: getMidBossMetaCounts,
    getHealZones: getHealZones,
    getCandies: getCandies,
    getHazardState: getHazardState,
    getFinalBoss: getFinalBoss,
    getFinalBossState: getFinalBossState,
    getBrotherBosses: getBrotherBosses,
    getNaichong: getNaichong,
    getNaichongHazards: getNaichongHazards,
    getNaichongPoisonOrbs: getNaichongPoisonOrbs,
    getNaichongPoisonClouds: getNaichongPoisonClouds,
    getBossHazardPuddles: getBossHazardPuddles,
    isNaichongActive: isNaichongActive,
    getTrueFightState: getTrueFightState,
    isTrueBattleActive: isTrueBattleActive,
    getCurrentWave: getCurrentWave,
    getStats: getStats,
    isMainBossStalling: isMainBossStalling,
    getSheepMirrors: function () { return sheepMirrors; },
    getLittleNaiwas: function () { return littleNaiwas; },
    getAbyssRifts: function () { return abyssRifts; }
  };
})(window);
