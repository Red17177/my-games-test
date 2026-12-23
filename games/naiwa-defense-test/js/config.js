/* =====================================================================
   保卫奶蛙 (Naiwa Defense) — 全量游戏配置
   导出：window.NaiwaDefenseConfig
   内容：
   - 12×7 网格常量、金/银/铜奶蛙评级标准、经济常量
   - 全 12 座「十二星座萌系奶蛙」炮塔（Lv.1 / Lv.2 / Lv.3 完整数值与机制参数）
   - 4 种可击碎爆金币的保卫萝卜式场景障碍物
   - 6 种常规小怪 + 全 12 位「黄金圣斗士」阶段 Boss（含专属主/被动技）
   - 3 大精品关卡地图（10 / 11 / 12 波精细出怪，覆盖全 12 塔与全 12 Boss）
   ===================================================================== */
(function (global) {
  'use strict';

  var GRID_COLS = 12;
  var GRID_ROWS = 7;

  var ECONOMY = {
    sellRefundRatio: 0.80,
    earlyWaveGoldBonus: 25,
    waveClearBonusBase: 40,
    waveClearBonusStep: 8
  };

  // ==================== 对象池上限与战斗打击感总线配置 ====================
  var POOL_LIMITS = {
    projectiles: 220,
    effects: 260,
    coinFlies: 64,
    floatingTexts: 80,
    confetti: 240,
    trails: 180
  };

  var COMBAT_FEEL = {
    hitstopMin: 0.016,
    hitstopMax: 0.095,
    shakeDecay: 14.0,
    maxShakePx: 9.0,
    inputBufferSec: 0.14,
    hpWhiteDelaySec: 0.28,
    hpWhiteDrainRate: 1.65,
    bossTelegraphFlashHz: 14.0,
    defaultKnockbackDur: 0.16,
    critHitstopBonus: 0.024,
    bossKillHitstop: 0.075,
    bossKillShake: 7.5,
    naiwaHurtHitstop: 0.045,
    naiwaHurtShake: 6.5
  };

  var TOWER_EVOLUTION = {
    scaleStep: 0.028,
    lv1RimColor: 'rgba(255, 248, 224, 0.35)',
    lv2RimColor: 'rgba(218, 238, 255, 0.58)',
    lv3RimColor: 'rgba(255, 230, 128, 0.82)',
    lv3AuraColor: 'rgba(255, 214, 72, 0.32)'
  };

  var RATINGS = {
    gold: { id: 'gold', label: '金奶蛙 · 完美守护', shortLabel: '🥇 金奶蛙', icon: '🐸👑', minLivesRatio: 1.0 },
    silver: { id: 'silver', label: '银奶蛙 · 稳健防守', shortLabel: '🥈 银奶蛙', icon: '🐸🛡️', minLivesRatio: 0.6 },
    bronze: { id: 'bronze', label: '铜奶蛙 · 惊险过关', shortLabel: '🥉 铜奶蛙', icon: '🐸⭐', minLivesRatio: 0.01 }
  };

  // ==================== 4 种可击碎场景障碍物 ====================
  var OBSTACLES = {
    biscuit: {
      id: 'biscuit',
      name: '黄油小饼干',
      hp: 130,
      gold: 60,
      radius: 0.36,
      hitColor: '#f7c56b',
      breakHitstop: 0.022,
      breakShake: 2.2,
      debrisColors: ['#ffe29c', '#e6a84c', '#b87624', '#fff3cf'],
      desc: '酥脆松软，最容易击碎爆金币并腾出建塔空位。'
    },
    cheese: {
      id: 'cheese',
      name: '黄金奶酪堆',
      hp: 260,
      gold: 105,
      radius: 0.4,
      hitColor: '#ffe052',
      breakHitstop: 0.028,
      breakShake: 3.0,
      debrisColors: ['#fff18c', '#ffd633', '#e09a19', '#fffbe0'],
      desc: '香浓多层奶酪，击碎后奖励丰厚金币。'
    },
    pine: {
      id: 'pine',
      name: '奶油小松树',
      hp: 380,
      gold: 145,
      radius: 0.42,
      hitColor: '#7ad968',
      breakHitstop: 0.032,
      breakShake: 3.5,
      debrisColors: ['#7be05b', '#419e3c', '#fff9eb', '#a66b38'],
      desc: '顶着奶油雪帽的小松树，藏着不少零花钱。'
    },
    chest: {
      id: 'chest',
      name: '巨型珍珠宝箱',
      hp: 650,
      gold: 260,
      radius: 0.44,
      hitColor: '#ffd54f',
      breakHitstop: 0.055,
      breakShake: 5.5,
      debrisColors: ['#ffd54f', '#fff6c4', '#c77c32', '#ffe0f0'],
      desc: '黄金十二宫珍藏宝箱，集火敲开直接暴富！'
    }
  };

  // ==================== 全 12 座「十二星座萌系奶蛙」防守炮塔 ====================
  var TOWER_ORDER = [
    'aries', 'taurus', 'gemini', 'cancer',
    'leo', 'virgo', 'libra', 'scorpio',
    'sagittarius', 'capricorn', 'aquarius', 'pisces'
  ];

  var TOWERS = {
    aries: {
      id: 'aries',
      name: '白羊奶蛙',
      shortName: '白羊',
      zodiac: '白羊座',
      symbol: '♈',
      role: '高频连射',
      color: '#fff6e0',
      accentColor: '#f5b841',
      sfxType: 'wool',
      attackType: 'single',
      projectileType: 'wool_ball',
      frameData: { windup: 0.04, active: 0.05, recovery: 0.06, cancelWindow: 0.03, hitstop: 0, shake: 0, shakeBias: 0, muzzleOffsetX: 0.22, muzzleOffsetY: -0.06, projRadius: 0.14 },
      vfx: { trailColor: '#fff8e6', trailAlpha: 0.65, muzzleColor: '#fff5cf', impactColor: '#ffe9b8', impactFill: 'rgba(255, 240, 200, 0.28)', glowColor: '#ffd97d' },
      desc: '高速吐出蓬松软陶毛球，攻速极快、物美价廉，清道具与前期压制利器。',
      levels: [
        { level: 1, cost: 100, damage: 15, range: 2.5, fireRate: 2.5, projSpeed: 9.5, doubleShotChance: 0.15 },
        { level: 2, cost: 150, damage: 24, range: 2.8, fireRate: 3.1, projSpeed: 10.5, doubleShotChance: 0.25 },
        { level: 3, cost: 220, damage: 38, range: 3.1, fireRate: 3.8, projSpeed: 11.5, doubleShotChance: 0.40 }
      ]
    },
    taurus: {
      id: 'taurus',
      name: '金牛奶蛙',
      shortName: '金牛',
      zodiac: '金牛座',
      symbol: '♉',
      role: '重击眩晕',
      color: '#ffd65c',
      accentColor: '#58b947',
      sfxType: 'heavy',
      attackType: 'splash_stun',
      projectileType: 'clover_heavy',
      frameData: { windup: 0.11, active: 0.08, recovery: 0.14, cancelWindow: 0.08, hitstop: 0.028, shake: 3.2, shakeBias: 0.35, muzzleOffsetX: 0.24, muzzleOffsetY: -0.1, projRadius: 0.2 },
      vfx: { trailColor: '#7be05b', trailAlpha: 0.72, muzzleColor: '#d9ff9e', impactColor: '#6be04c', impactFill: 'rgba(110, 224, 76, 0.3)', glowColor: '#ffd65c' },
      desc: '投掷沉甸甸的四叶草幸运重锤，造成范围砸击并有高概率眩晕敌人。',
      levels: [
        { level: 1, cost: 140, damage: 34, range: 2.3, fireRate: 0.95, projSpeed: 7.2, splashRadius: 0.85, stunChance: 0.32, stunDuration: 0.85 },
        { level: 2, cost: 200, damage: 56, range: 2.5, fireRate: 1.05, projSpeed: 7.8, splashRadius: 1.0, stunChance: 0.42, stunDuration: 1.05 },
        { level: 3, cost: 280, damage: 88, range: 2.75, fireRate: 1.2, projSpeed: 8.5, splashRadius: 1.15, stunChance: 0.52, stunDuration: 1.3 }
      ]
    },
    gemini: {
      id: 'gemini',
      name: '双子奶蛙',
      shortName: '双子',
      zodiac: '双子座',
      symbol: '♊',
      role: '双星散射',
      color: '#ffe066',
      accentColor: '#69c9ff',
      sfxType: 'wool',
      attackType: 'multishot',
      projectileType: 'twin_star',
      frameData: { windup: 0.06, active: 0.06, recovery: 0.08, cancelWindow: 0.04, hitstop: 0.012, shake: 1.0, shakeBias: 0.1, muzzleOffsetX: 0.18, muzzleOffsetY: -0.12, projRadius: 0.15 },
      vfx: { trailColor: '#ffe559', trailAlpha: 0.75, muzzleColor: '#fff9be', impactColor: '#ffe052', impactFill: 'rgba(105, 201, 255, 0.26)', glowColor: '#80d8ff' },
      desc: '双胞胎奶蛙齐心掷出多枚星星弹，同时打击多名敌人与周围道具。',
      levels: [
        { level: 1, cost: 130, damage: 17, range: 2.6, fireRate: 1.45, projSpeed: 8.8, multiCount: 2, spreadAngle: 0.24 },
        { level: 2, cost: 185, damage: 27, range: 2.85, fireRate: 1.65, projSpeed: 9.4, multiCount: 3, spreadAngle: 0.30 },
        { level: 3, cost: 260, damage: 42, range: 3.1, fireRate: 1.9, projSpeed: 10.0, multiCount: 4, spreadAngle: 0.36 }
      ]
    },
    cancer: {
      id: 'cancer',
      name: '巨蟹奶蛙',
      shortName: '巨蟹',
      zodiac: '巨蟹座',
      symbol: '♋',
      role: '回旋穿透',
      color: '#ff6f59',
      accentColor: '#ffd4e5',
      sfxType: 'wool',
      attackType: 'boomerang',
      projectileType: 'pearl_disc',
      frameData: { windup: 0.08, active: 0.08, recovery: 0.1, cancelWindow: 0.06, hitstop: 0.016, shake: 1.4, shakeBias: 0.2, muzzleOffsetX: 0.2, muzzleOffsetY: -0.02, projRadius: 0.19 },
      vfx: { trailColor: '#ffd4e5', trailAlpha: 0.72, muzzleColor: '#fff4f8', impactColor: '#ff8eb8', impactFill: 'rgba(255, 196, 220, 0.3)', glowColor: '#ff6f59' },
      desc: '掷出闪亮回旋珍珠，沿直线穿透所有敌人与障碍物并折返造成二次伤害。',
      levels: [
        { level: 1, cost: 150, damage: 24, range: 2.8, fireRate: 1.05, projSpeed: 7.4, pierceMax: 6, returnMult: 0.8 },
        { level: 2, cost: 210, damage: 39, range: 3.1, fireRate: 1.2, projSpeed: 8.0, pierceMax: 8, returnMult: 0.9 },
        { level: 3, cost: 290, damage: 60, range: 3.4, fireRate: 1.35, projSpeed: 8.8, pierceMax: 12, returnMult: 1.0 }
      ]
    },
    leo: {
      id: 'leo',
      name: '狮子奶蛙',
      shortName: '狮子',
      zodiac: '狮子座',
      symbol: '♌',
      role: '音波震荡',
      color: '#f5a623',
      accentColor: '#b36b2c',
      sfxType: 'heavy',
      attackType: 'aoe_ring',
      projectileType: 'lion_roar',
      frameData: { windup: 0.1, active: 0.14, recovery: 0.14, cancelWindow: 0.08, hitstop: 0.022, shake: 3.4, shakeBias: 0, muzzleOffsetX: 0, muzzleOffsetY: -0.08, projRadius: 0.24 },
      vfx: { trailColor: '#ffd54f', trailAlpha: 0.8, muzzleColor: '#fff6b8', impactColor: '#ffae2b', impactFill: 'rgba(255, 212, 66, 0.25)', glowColor: '#ffe47a' },
      desc: '霸气狮吼释放 360° 黄金音波环，无视护甲削弱并震伤周围全部敌军与道具。',
      levels: [
        { level: 1, cost: 160, damage: 28, range: 2.1, fireRate: 1.0, projSpeed: 0, armorIgnore: 0.35 },
        { level: 2, cost: 230, damage: 46, range: 2.35, fireRate: 1.15, projSpeed: 0, armorIgnore: 0.5 },
        { level: 3, cost: 310, damage: 74, range: 2.65, fireRate: 1.3, projSpeed: 0, armorIgnore: 0.65 }
      ]
    },
    virgo: {
      id: 'virgo',
      name: '处女奶蛙',
      shortName: '处女',
      zodiac: '处女座',
      symbol: '♍',
      role: '圣光光环',
      color: '#fff6d6',
      accentColor: '#f79ec2',
      sfxType: 'laser',
      attackType: 'aura_pulse',
      projectileType: 'holy_wheat',
      frameData: { windup: 0.07, active: 0.06, recovery: 0.08, cancelWindow: 0.04, hitstop: 0, shake: 0, shakeBias: 0, muzzleOffsetX: 0.2, muzzleOffsetY: -0.08, projRadius: 0.16 },
      vfx: { trailColor: '#fff29c', trailAlpha: 0.7, muzzleColor: '#fffce0', impactColor: '#ffd966', impactFill: 'rgba(255, 232, 148, 0.24)', glowColor: '#ff9ec2' },
      desc: '洒出金色麦穗圣光减速敌人，同时为周围友军星座塔提供高额攻速加成光环。',
      levels: [
        { level: 1, cost: 155, damage: 14, range: 2.4, fireRate: 1.1, projSpeed: 8.2, slowFactor: 0.22, slowDuration: 2.0, auraRange: 1.85, auraSpeedBonus: 0.18 },
        { level: 2, cost: 215, damage: 22, range: 2.65, fireRate: 1.25, projSpeed: 8.8, slowFactor: 0.30, slowDuration: 2.3, auraRange: 2.1, auraSpeedBonus: 0.28 },
        { level: 3, cost: 295, damage: 34, range: 2.9, fireRate: 1.4, projSpeed: 9.4, slowFactor: 0.38, slowDuration: 2.6, auraRange: 2.4, auraSpeedBonus: 0.40 }
      ]
    },
    libra: {
      id: 'libra',
      name: '天秤奶蛙',
      shortName: '天秤',
      zodiac: '天秤座',
      symbol: '♎',
      role: '锁定激光',
      color: '#ffdf6b',
      accentColor: '#d99a1e',
      sfxType: 'laser',
      attackType: 'beam',
      projectileType: 'gold_beam',
      frameData: { windup: 0.08, active: 0.05, recovery: 0.04, cancelWindow: 0.02, hitstop: 0, shake: 0.6, shakeBias: 0, muzzleOffsetX: 0, muzzleOffsetY: -0.14, projRadius: 0.1 },
      vfx: { trailColor: '#ffe266', trailAlpha: 0.85, muzzleColor: '#ffffff', impactColor: '#ffd54f', impactFill: 'rgba(255, 224, 96, 0.42)', glowColor: '#ff9f1a' },
      desc: '持续发射黄金平衡光束锁定单体目标，锁定越久伤害越高，专克高血 Boss！',
      levels: [
        { level: 1, cost: 180, damage: 34, range: 2.9, fireRate: 1.0, projSpeed: 0, rampPerSec: 0.35, maxRamp: 2.2 },
        { level: 2, cost: 250, damage: 54, range: 3.2, fireRate: 1.0, projSpeed: 0, rampPerSec: 0.45, maxRamp: 2.7 },
        { level: 3, cost: 340, damage: 84, range: 3.5, fireRate: 1.0, projSpeed: 0, rampPerSec: 0.55, maxRamp: 3.3 }
      ]
    },
    scorpio: {
      id: 'scorpio',
      name: '天蝎奶蛙',
      shortName: '天蝎',
      zodiac: '天蝎座',
      symbol: '♏',
      role: '剧毒持续',
      color: '#884ea0',
      accentColor: '#b967db',
      sfxType: 'poison',
      attackType: 'poison',
      projectileType: 'venom_orb',
      frameData: { windup: 0.08, active: 0.06, recovery: 0.1, cancelWindow: 0.05, hitstop: 0.01, shake: 1.0, shakeBias: 0.1, muzzleOffsetX: 0.16, muzzleOffsetY: -0.22, projRadius: 0.17 },
      vfx: { trailColor: '#c972ff', trailAlpha: 0.72, muzzleColor: '#f2b8ff', impactColor: '#b454e8', impactFill: 'rgba(180, 88, 240, 0.3)', glowColor: '#ff6ef2' },
      desc: '喷射紫晶蝎毒弹，溅射目标并施加持续掉血的剧毒，无视重甲克制铁甲怪。',
      levels: [
        { level: 1, cost: 145, damage: 16, range: 2.6, fireRate: 1.2, projSpeed: 8.4, splashRadius: 0.75, poisonDps: 14, poisonDuration: 3.5 },
        { level: 2, cost: 205, damage: 25, range: 2.85, fireRate: 1.35, projSpeed: 9.0, splashRadius: 0.9, poisonDps: 24, poisonDuration: 4.0 },
        { level: 3, cost: 285, damage: 38, range: 3.15, fireRate: 1.5, projSpeed: 9.6, splashRadius: 1.05, poisonDps: 38, poisonDuration: 4.5 }
      ]
    },
    sagittarius: {
      id: 'sagittarius',
      name: '射手奶蛙',
      shortName: '射手',
      zodiac: '射手座',
      symbol: '♐',
      role: '超远暴击',
      color: '#ff965a',
      accentColor: '#56c2ff',
      sfxType: 'arrow',
      attackType: 'sniper',
      projectileType: 'gold_arrow',
      frameData: { windup: 0.12, active: 0.06, recovery: 0.14, cancelWindow: 0.08, hitstop: 0.032, shake: 3.6, shakeBias: 0.65, muzzleOffsetX: 0.32, muzzleOffsetY: 0.02, projRadius: 0.16 },
      vfx: { trailColor: '#ffe55c', trailAlpha: 0.85, muzzleColor: '#ffffff', impactColor: '#ffd54f', impactFill: 'rgba(255, 224, 96, 0.34)', glowColor: '#56c2ff' },
      desc: '拉满穿云长弓，拥有全场最远射程与超高暴击倍率，精准点杀残血与黄金 Boss。',
      levels: [
        { level: 1, cost: 165, damage: 46, range: 3.7, fireRate: 0.85, projSpeed: 14.5, critChance: 0.25, critMult: 2.0 },
        { level: 2, cost: 235, damage: 76, range: 4.1, fireRate: 0.98, projSpeed: 16.0, critChance: 0.35, critMult: 2.25 },
        { level: 3, cost: 325, damage: 120, range: 4.55, fireRate: 1.12, projSpeed: 17.5, critChance: 0.45, critMult: 2.5 }
      ]
    },
    capricorn: {
      id: 'capricorn',
      name: '摩羯奶蛙',
      shortName: '摩羯',
      zodiac: '摩羯座',
      symbol: '♑',
      role: '潮汐击退',
      color: '#5ec7c1',
      accentColor: '#f4b5c4',
      sfxType: 'water',
      attackType: 'knockback',
      projectileType: 'tidal_shell',
      frameData: { windup: 0.09, active: 0.08, recovery: 0.11, cancelWindow: 0.06, hitstop: 0.02, shake: 2.2, shakeBias: 0.3, muzzleOffsetX: 0.18, muzzleOffsetY: -0.02, projRadius: 0.19 },
      vfx: { trailColor: '#7be8e0', trailAlpha: 0.72, muzzleColor: '#e8fffd', impactColor: '#5ec7c1', impactFill: 'rgba(110, 232, 224, 0.3)', glowColor: '#f4b5c4' },
      desc: '海山羊奶蛙吹响粉色贝壳掀起潮汐波，范围杀伤并将敌人沿路径向后击退！',
      levels: [
        { level: 1, cost: 155, damage: 24, range: 2.45, fireRate: 0.95, projSpeed: 7.6, splashRadius: 0.9, knockbackDist: 0.45 },
        { level: 2, cost: 220, damage: 40, range: 2.7, fireRate: 1.08, projSpeed: 8.2, splashRadius: 1.05, knockbackDist: 0.65 },
        { level: 3, cost: 300, damage: 64, range: 2.95, fireRate: 1.2, projSpeed: 8.8, splashRadius: 1.2, knockbackDist: 0.85 }
      ]
    },
    aquarius: {
      id: 'aquarius',
      name: '水瓶奶蛙',
      shortName: '水瓶',
      zodiac: '水瓶座',
      symbol: '♒',
      role: '冰水减速',
      color: '#5cc8ff',
      accentColor: '#d9f5ff',
      sfxType: 'water',
      attackType: 'splash_slow',
      projectileType: 'frost_wave',
      frameData: { windup: 0.08, active: 0.07, recovery: 0.1, cancelWindow: 0.05, hitstop: 0.01, shake: 1.4, shakeBias: 0.15, muzzleOffsetX: -0.2, muzzleOffsetY: 0.02, projRadius: 0.19 },
      vfx: { trailColor: '#66e3ff', trailAlpha: 0.75, muzzleColor: '#e6fbff', impactColor: '#48c8ff', impactFill: 'rgba(102, 224, 255, 0.34)', glowColor: '#b5f0ff' },
      desc: '倾倒宝瓶泼出范围冰水浪花，大幅减缓成群敌军移速，防守拐角必建神塔！',
      levels: [
        { level: 1, cost: 125, damage: 16, range: 2.55, fireRate: 1.15, projSpeed: 8.0, splashRadius: 1.05, slowFactor: 0.40, slowDuration: 2.4 },
        { level: 2, cost: 180, damage: 26, range: 2.8, fireRate: 1.28, projSpeed: 8.6, splashRadius: 1.2, slowFactor: 0.48, slowDuration: 2.9 },
        { level: 3, cost: 255, damage: 42, range: 3.1, fireRate: 1.42, projSpeed: 9.2, splashRadius: 1.38, slowFactor: 0.56, slowDuration: 3.4 }
      ]
    },
    pisces: {
      id: 'pisces',
      name: '双鱼奶蛙',
      shortName: '双鱼',
      zodiac: '双鱼座',
      symbol: '♓',
      role: '追踪双鱼',
      color: '#ff9ec2',
      accentColor: '#69c2ff',
      sfxType: 'water',
      attackType: 'homing',
      projectileType: 'twin_fish',
      frameData: { windup: 0.07, active: 0.06, recovery: 0.08, cancelWindow: 0.05, hitstop: 0.008, shake: 0.8, shakeBias: 0.1, muzzleOffsetX: 0.2, muzzleOffsetY: -0.02, projRadius: 0.17 },
      vfx: { trailColor: '#ff9ec2', trailAlpha: 0.7, muzzleColor: '#e0f6ff', impactColor: '#69c2ff', impactFill: 'rgba(128, 212, 255, 0.28)', glowColor: '#ffc2dc' },
      desc: '召唤粉蓝双鱼自动拐弯追踪敌人，绝不落空，收割漏网飞毛腿的完美利器！',
      levels: [
        { level: 1, cost: 160, damage: 20, range: 3.15, fireRate: 1.25, projSpeed: 7.8, homingCount: 2 },
        { level: 2, cost: 225, damage: 32, range: 3.45, fireRate: 1.4, projSpeed: 8.5, homingCount: 2 },
        { level: 3, cost: 315, damage: 48, range: 3.8, fireRate: 1.55, projSpeed: 9.2, homingCount: 3 }
      ]
    }
  };

  // ==================== 常规小怪配置 ====================
  var ENEMIES = {
    slime_grunt: {
      id: 'slime_grunt',
      name: '贪吃泥团兵',
      hp: 82,
      speed: 1.25,
      armor: 0,
      reward: 14,
      damageToNaiwa: 1,
      radius: 0.27,
      hitShake: 1.0,
      squashAmp: 0.14,
      strideFreq: 7.5,
      deathParticles: ['#a8f07d', '#68c242', '#fff7cc'],
      color: '#8fd968',
      accentColor: '#4c9430'
    },
    dash_beetle: {
      id: 'dash_beetle',
      name: '疾风小甲虫',
      hp: 58,
      speed: 2.05,
      armor: 0,
      reward: 16,
      damageToNaiwa: 1,
      radius: 0.24,
      hitShake: 1.0,
      squashAmp: 0.08,
      strideFreq: 16.0,
      deathParticles: ['#ffb866', '#e06e16', '#fff2cf'],
      color: '#ff9f43',
      accentColor: '#c45b0e'
    },
    armored_crab: {
      id: 'armored_crab',
      name: '铁壳重甲兵',
      hp: 195,
      speed: 0.88,
      armor: 0.25,
      reward: 24,
      damageToNaiwa: 1,
      radius: 0.31,
      hitShake: 1.4,
      squashAmp: 0.05,
      strideFreq: 6.2,
      deathParticles: ['#b8c8d8', '#687e96', '#ffe47a'],
      color: '#7c90a8',
      accentColor: '#45576b'
    },
    twin_imp: {
      id: 'twin_imp',
      name: '淘气双生怪',
      hp: 74,
      speed: 1.62,
      armor: 0.05,
      reward: 15,
      damageToNaiwa: 1,
      radius: 0.24,
      hitShake: 1.0,
      squashAmp: 0.12,
      strideFreq: 12.0,
      deathParticles: ['#d6b0ff', '#824de0', '#ffe4f5'],
      color: '#b57cff',
      accentColor: '#6d3cb3'
    },
    healer_moth: {
      id: 'healer_moth',
      name: '星尘治愈蛾',
      hp: 135,
      speed: 1.15,
      armor: 0.08,
      reward: 26,
      damageToNaiwa: 1,
      radius: 0.28,
      hitShake: 1.1,
      squashAmp: 0.09,
      strideFreq: 10.5,
      deathParticles: ['#ffb3d0', '#ffe88a', '#98ff8a'],
      color: '#ff8fb8',
      accentColor: '#ffe07d',
      healAura: { interval: 3.2, radius: 1.5, amount: 22, telegraphDuration: 0.6 }
    },
    guard_golem: {
      id: 'guard_golem',
      name: '神殿青铜卫',
      hp: 320,
      speed: 0.82,
      armor: 0.3,
      reward: 36,
      damageToNaiwa: 1,
      radius: 0.34,
      hitShake: 1.8,
      squashAmp: 0.04,
      strideFreq: 4.8,
      deathParticles: ['#e8be70', '#a67224', '#fff0b8'],
      color: '#c79b52',
      accentColor: '#7a5219'
    },
    gemini_clone: {
      id: 'gemini_clone',
      name: '双子星幻影',
      hp: 210,
      speed: 1.48,
      armor: 0.1,
      reward: 22,
      damageToNaiwa: 1,
      radius: 0.29,
      hitShake: 1.2,
      squashAmp: 0.1,
      strideFreq: 9.0,
      deathParticles: ['#9eb5ff', '#5f46bd', '#ffffff'],
      color: '#7f8cff',
      accentColor: '#363b8c',
      isIllusion: true
    }
  };

  // ==================== 全 12 位「黄金圣斗士」阶段 Boss ====================
  var BOSS_ORDER = [
    'aries', 'taurus', 'gemini', 'cancer',
    'leo', 'virgo', 'libra', 'scorpio',
    'sagittarius', 'capricorn', 'aquarius', 'pisces'
  ];

  var BOSSES = {
    // 第一关：白羊 / 金牛 / 双子 / 巨蟹
    aries: {
      id: 'aries',
      name: '白羊座 · 穆',
      shortName: '白羊·穆',
      zodiac: '白羊座',
      symbol: '♈',
      stageIndex: 0,
      hp: 720,
      speed: 0.92,
      armor: 0.12,
      reward: 110,
      damageToNaiwa: 2,
      radius: 0.42,
      capeColor: '#f5f2e8',
      gemColor: '#7ee8ff',
      skill: {
        id: 'crystal_wall',
        name: '水晶墙护盾',
        desc: '周期展开水晶墙护盾，吸收 220 点伤害',
        cooldown: 6.5,
        shieldAmount: 220,
        duration: 4.5,
        telegraphDuration: 0.6,
        telegraphColor: '#8cf4ff',
        telegraphLabel: '水晶墙!',
        hitstop: 0.025,
        shake: 2.8,
        interruptible: false
      },
      weakTo: ['aries', 'sagittarius', 'taurus']
    },
    taurus: {
      id: 'taurus',
      name: '金牛座 · 阿鲁迪巴',
      shortName: '金牛·阿鲁迪巴',
      zodiac: '金牛座',
      symbol: '♉',
      stageIndex: 0,
      hp: 1320,
      speed: 0.72,
      armor: 0.34,
      reward: 145,
      damageToNaiwa: 2,
      radius: 0.46,
      capeColor: '#e8d7b0',
      gemColor: '#ffbf3f',
      skill: {
        id: 'titan_armor',
        name: '高血重甲',
        desc: '厚重黄金牛角圣衣，自带高额减伤并免疫击退',
        passive: true,
        knockbackImmune: true,
        damageReduction: 0.22,
        telegraphDuration: 0,
        telegraphColor: '#ffbf3f',
        telegraphLabel: '',
        hitstop: 0,
        shake: 1.6,
        interruptible: false
      },
      weakTo: ['scorpio', 'leo', 'libra']
    },
    gemini: {
      id: 'gemini',
      name: '双子座 · 撒加',
      shortName: '双子·撒加',
      zodiac: '双子座',
      symbol: '♊',
      stageIndex: 0,
      hp: 1480,
      speed: 0.88,
      armor: 0.18,
      reward: 175,
      damageToNaiwa: 2,
      radius: 0.44,
      capeColor: '#7689a8',
      gemColor: '#a27bff',
      skill: {
        id: 'twin_illusion',
        name: '召唤双子幻影',
        desc: '开启异次元星璇，周期召唤 1 名双子幻影共同冲锋',
        cooldown: 7.5,
        summonId: 'gemini_clone',
        summonCount: 1,
        telegraphDuration: 0.7,
        telegraphColor: '#a27bff',
        telegraphLabel: '异次元!',
        hitstop: 0.028,
        shake: 3.4,
        interruptible: false
      },
      weakTo: ['cancer', 'gemini', 'aquarius']
    },
    cancer: {
      id: 'cancer',
      name: '巨蟹座 · 迪斯马斯克',
      shortName: '巨蟹·迪斯马斯克',
      zodiac: '巨蟹座',
      symbol: '♋',
      stageIndex: 0,
      hp: 2150,
      speed: 0.94,
      armor: 0.22,
      reward: 240,
      damageToNaiwa: 2,
      radius: 0.46,
      capeColor: '#4c5f85',
      gemColor: '#ff5252',
      skill: {
        id: 'underworld_haste',
        name: '冥火加速',
        desc: '燃起积尸气冥火，周期爆发 1.65 倍疾行并弱化减速',
        cooldown: 6.2,
        duration: 2.8,
        speedMult: 1.65,
        slowResist: 0.55,
        telegraphDuration: 0.55,
        telegraphColor: '#58c4ff',
        telegraphLabel: '冥火波!',
        hitstop: 0.024,
        shake: 3.0,
        interruptible: false
      },
      weakTo: ['taurus', 'sagittarius', 'pisces']
    },

    // 第二关：狮子 / 处女 / 天秤 / 天蝎
    leo: {
      id: 'leo',
      name: '狮子座 · 艾欧里亚',
      shortName: '狮子·艾欧里亚',
      zodiac: '狮子座',
      symbol: '♌',
      stageIndex: 1,
      hp: 1380,
      speed: 1.02,
      armor: 0.16,
      reward: 150,
      damageToNaiwa: 2,
      radius: 0.44,
      capeColor: '#d93025',
      gemColor: '#4be3ff',
      skill: {
        id: 'lightning_dash',
        name: '闪电冲刺',
        desc: '挥出光速拳化作金色雷霆，瞬间向前突进 1.2 格',
        cooldown: 5.5,
        dashDistance: 1.2,
        duration: 0.75,
        telegraphDuration: 0.55,
        telegraphColor: '#ffe45c',
        telegraphLabel: '光速拳!',
        hitstop: 0.032,
        shake: 4.0,
        interruptible: false
      },
      weakTo: ['aquarius', 'capricorn', 'taurus']
    },
    virgo: {
      id: 'virgo',
      name: '处女座 · 沙加',
      shortName: '处女·沙加',
      zodiac: '处女座',
      symbol: '♍',
      stageIndex: 1,
      hp: 1950,
      speed: 0.84,
      armor: 0.22,
      reward: 190,
      damageToNaiwa: 2,
      radius: 0.45,
      capeColor: '#fff5d9',
      gemColor: '#ff4f6a',
      skill: {
        id: 'lotus_zen',
        name: '莲台免控回血',
        desc: '端坐金色莲台进入禅定，免疫眩晕/击退并持续回复生命',
        cooldown: 7.2,
        duration: 3.2,
        healPerSec: 65,
        ccImmune: true,
        telegraphDuration: 0.65,
        telegraphColor: '#ffe57a',
        telegraphLabel: '天舞禅定!',
        hitstop: 0.028,
        shake: 2.6,
        interruptible: false
      },
      weakTo: ['libra', 'sagittarius', 'scorpio']
    },
    libra: {
      id: 'libra',
      name: '天秤座 · 童虎',
      shortName: '天秤·童虎',
      zodiac: '天秤座',
      symbol: '♎',
      stageIndex: 1,
      hp: 2450,
      speed: 0.85,
      armor: 0.28,
      reward: 225,
      damageToNaiwa: 2,
      radius: 0.45,
      capeColor: '#f5ecd4',
      gemColor: '#ffcf40',
      skill: {
        id: 'weapon_parry',
        name: '格挡减伤',
        desc: '举起天秤黄金盾进入格挡姿态，受到伤害大幅降低 55%',
        cooldown: 6.5,
        duration: 3.0,
        damageReduction: 0.55,
        telegraphDuration: 0.5,
        telegraphColor: '#ffd54f',
        telegraphLabel: '黄金盾!',
        hitstop: 0.024,
        shake: 2.8,
        interruptible: false
      },
      weakTo: ['scorpio', 'leo', 'virgo']
    },
    scorpio: {
      id: 'scorpio',
      name: '天蝎座 · 米罗',
      shortName: '天蝎·米罗',
      zodiac: '天蝎座',
      symbol: '♏',
      stageIndex: 1,
      hp: 3150,
      speed: 0.96,
      armor: 0.24,
      reward: 290,
      damageToNaiwa: 2,
      radius: 0.46,
      capeColor: '#c92323',
      gemColor: '#ff3b5c',
      skill: {
        id: 'scarlet_frenzy',
        name: '猩红残血狂暴',
        desc: '生命低于 45% 时引爆猩红毒针，移速提升 55% 且免疫眩晕',
        passive: true,
        hpThreshold: 0.45,
        speedMult: 1.55,
        stunImmune: true,
        telegraphDuration: 0,
        telegraphColor: '#ff3b5c',
        telegraphLabel: '猩红狂暴!',
        hitstop: 0.05,
        shake: 5.2,
        interruptible: false
      },
      weakTo: ['capricorn', 'aquarius', 'pisces']
    },

    // 第三关：射手 / 摩羯 / 水瓶 / 双鱼
    sagittarius: {
      id: 'sagittarius',
      name: '射手座 · 艾俄洛斯',
      shortName: '射手·艾俄洛斯',
      zodiac: '射手座',
      symbol: '♐',
      stageIndex: 2,
      hp: 1950,
      speed: 1.12,
      armor: 0.18,
      reward: 190,
      damageToNaiwa: 2,
      radius: 0.45,
      capeColor: '#fff7e8',
      gemColor: '#6be5ff',
      skill: {
        id: 'golden_wings',
        name: '疾风展翼',
        desc: '展开黄金圣翼疾风滑翔，周期提升移速并闪避 30% 普攻',
        cooldown: 6.0,
        duration: 3.0,
        speedMult: 1.48,
        evadeChance: 0.30,
        telegraphDuration: 0.5,
        telegraphColor: '#8ef0ff',
        telegraphLabel: '黄金圣翼!',
        hitstop: 0.02,
        shake: 2.4,
        interruptible: false
      },
      weakTo: ['pisces', 'libra', 'aquarius']
    },
    capricorn: {
      id: 'capricorn',
      name: '摩羯座 · 修拉',
      shortName: '摩羯·修拉',
      zodiac: '摩羯座',
      symbol: '♑',
      stageIndex: 2,
      hp: 2680,
      speed: 0.96,
      armor: 0.30,
      reward: 235,
      damageToNaiwa: 2,
      radius: 0.45,
      capeColor: '#eef2f7',
      gemColor: '#ffd44d',
      skill: {
        id: 'excalibur_charge',
        name: '圣剑破甲冲锋',
        desc: '挥动黄金圣剑向前突进，震慑周围 1.8 格内炮塔使其短时减速',
        cooldown: 6.8,
        duration: 2.2,
        speedMult: 1.55,
        disruptRadius: 1.8,
        disruptSlow: 0.35,
        telegraphDuration: 0.6,
        telegraphColor: '#ffd44d',
        telegraphLabel: '圣剑!',
        hitstop: 0.036,
        shake: 4.5,
        interruptible: false
      },
      weakTo: ['sagittarius', 'virgo', 'aries']
    },
    aquarius: {
      id: 'aquarius',
      name: '水瓶座 · 卡妙',
      shortName: '水瓶·卡妙',
      zodiac: '水瓶座',
      symbol: '♒',
      stageIndex: 2,
      hp: 3350,
      speed: 0.94,
      armor: 0.26,
      reward: 275,
      damageToNaiwa: 2,
      radius: 0.45,
      capeColor: '#2d68b8',
      gemColor: '#66ecff',
      skill: {
        id: 'aurora_frost',
        name: '寒冰抗减速',
        desc: '绝对零度冻气护身，80% 抗减速并周期释放寒潮降低周边炮塔攻速',
        passive: true,
        slowResist: 0.80,
        cooldown: 7.5,
        chillRadius: 2.0,
        chillDuration: 2.4,
        chillFactor: 0.30,
        telegraphDuration: 0.65,
        telegraphColor: '#66ecff',
        telegraphLabel: '曙光女神!',
        hitstop: 0.032,
        shake: 3.8,
        interruptible: false
      },
      weakTo: ['libra', 'sagittarius', 'virgo']
    },
    pisces: {
      id: 'pisces',
      name: '双鱼座 · 阿布罗狄',
      shortName: '双鱼·阿布罗狄',
      zodiac: '双鱼座',
      symbol: '♓',
      stageIndex: 2,
      hp: 4450,
      speed: 0.92,
      armor: 0.28,
      reward: 380,
      damageToNaiwa: 2,
      radius: 0.48,
      capeColor: '#fff5f7',
      gemColor: '#ff476f',
      skill: {
        id: 'rose_mist',
        name: '玫瑰毒雾护体',
        desc: '漫天绯红玫瑰花瓣环绕，周期减伤 40% 并持续回复生命，终极考验！',
        cooldown: 6.8,
        duration: 3.4,
        damageReduction: 0.40,
        healPerSec: 85,
        telegraphDuration: 0.6,
        telegraphColor: '#ff4f76',
        telegraphLabel: '玫瑰结界!',
        hitstop: 0.035,
        shake: 3.6,
        interruptible: false
      },
      weakTo: ['libra', 'scorpio', 'pisces']
    }
  };

  // ==================== 3 大精品关卡地图（12×7 网格） ====================
  var STAGES = [
    // ---------- 第一宫：晨曦草坪（10 波） ----------
    {
      id: 'stage_1_meadow',
      index: 0,
      chapter: '第一宫',
      name: '晨曦草坪',
      fullTitle: '第一宫 · 晨曦草坪',
      theme: 'meadow',
      startGold: 460,
      maxLives: 10,
      allowedTowers: ['aries', 'taurus', 'gemini', 'cancer', 'aquarius', 'sagittarius'],
      bossRoster: ['aries', 'taurus', 'gemini', 'cancer'],
      waypoints: [
        [0, 1], [3, 1], [3, 5], [7, 5], [7, 1], [10, 1], [10, 4], [11, 4]
      ],
      obstacles: [
        { col: 1, row: 3, type: 'biscuit' },
        { col: 2, row: 4, type: 'cheese' },
        { col: 4, row: 2, type: 'biscuit' },
        { col: 5, row: 3, type: 'chest' },
        { col: 6, row: 2, type: 'cheese' },
        { col: 5, row: 0, type: 'pine' },
        { col: 8, row: 3, type: 'biscuit' },
        { col: 9, row: 4, type: 'cheese' },
        { col: 1, row: 5, type: 'pine' },
        { col: 9, row: 5, type: 'pine' },
        { col: 11, row: 1, type: 'chest' }
      ],
      waves: [
        { groups: [{ type: 'slime_grunt', count: 7, interval: 1.05, delay: 0.4, hpScale: 0.95 }] },
        { groups: [{ type: 'slime_grunt', count: 6, interval: 0.95, delay: 0.3, hpScale: 1.05 }, { type: 'dash_beetle', count: 4, interval: 0.72, delay: 4.5, hpScale: 1.0 }] },
        { bossId: 'aries', groups: [{ type: 'slime_grunt', count: 5, interval: 0.9, delay: 0.3, hpScale: 1.15 }, { type: 'aries', isBoss: true, count: 1, interval: 1.0, delay: 3.6, hpScale: 1.0 }, { type: 'dash_beetle', count: 4, interval: 0.75, delay: 6.0, hpScale: 1.1 }] },
        { groups: [{ type: 'armored_crab', count: 4, interval: 1.45, delay: 0.3, hpScale: 1.05 }, { type: 'twin_imp', count: 8, interval: 0.65, delay: 3.2, hpScale: 1.1 }] },
        { groups: [{ type: 'dash_beetle', count: 9, interval: 0.58, delay: 0.3, hpScale: 1.2 }, { type: 'healer_moth', count: 3, interval: 1.5, delay: 2.6, hpScale: 1.15 }] },
        { bossId: 'taurus', groups: [{ type: 'armored_crab', count: 4, interval: 1.25, delay: 0.3, hpScale: 1.2 }, { type: 'taurus', isBoss: true, count: 1, interval: 1.0, delay: 3.0, hpScale: 1.0 }, { type: 'slime_grunt', count: 7, interval: 0.75, delay: 5.5, hpScale: 1.3 }] },
        { groups: [{ type: 'twin_imp', count: 10, interval: 0.55, delay: 0.3, hpScale: 1.3 }, { type: 'guard_golem', count: 3, interval: 1.7, delay: 3.0, hpScale: 1.05 }] },
        { bossId: 'gemini', groups: [{ type: 'healer_moth', count: 3, interval: 1.3, delay: 0.3, hpScale: 1.35 }, { type: 'gemini', isBoss: true, count: 1, interval: 1.0, delay: 2.8, hpScale: 1.0 }, { type: 'dash_beetle', count: 8, interval: 0.55, delay: 5.2, hpScale: 1.35 }] },
        { groups: [{ type: 'guard_golem', count: 5, interval: 1.35, delay: 0.3, hpScale: 1.25 }, { type: 'armored_crab', count: 6, interval: 0.95, delay: 2.5, hpScale: 1.35 }, { type: 'twin_imp', count: 8, interval: 0.52, delay: 6.2, hpScale: 1.4 }] },
        { bossId: 'cancer', isFinalBossWave: true, groups: [{ type: 'guard_golem', count: 4, interval: 1.2, delay: 0.3, hpScale: 1.3 }, { type: 'healer_moth', count: 3, interval: 1.3, delay: 2.4, hpScale: 1.45 }, { type: 'cancer', isBoss: true, count: 1, interval: 1.0, delay: 4.0, hpScale: 1.0 }, { type: 'dash_beetle', count: 8, interval: 0.52, delay: 7.0, hpScale: 1.45 }] }
      ]
    },

    // ---------- 第二宫：黄金砂岩（11 波） ----------
    {
      id: 'stage_2_sandstone',
      index: 1,
      chapter: '第二宫',
      name: '黄金砂岩',
      fullTitle: '第二宫 · 黄金砂岩',
      theme: 'sandstone',
      startGold: 520,
      maxLives: 10,
      allowedTowers: ['leo', 'virgo', 'libra', 'scorpio', 'capricorn', 'pisces'],
      bossRoster: ['leo', 'virgo', 'libra', 'scorpio'],
      waypoints: [
        [0, 5], [2, 5], [2, 1], [6, 1], [6, 3], [4, 3], [4, 5], [9, 5], [9, 2], [11, 2]
      ],
      obstacles: [
        { col: 0, row: 2, type: 'pine' },
        { col: 1, row: 3, type: 'biscuit' },
        { col: 3, row: 3, type: 'cheese' },
        { col: 5, row: 2, type: 'biscuit' },
        { col: 5, row: 4, type: 'chest' },
        { col: 7, row: 2, type: 'cheese' },
        { col: 8, row: 3, type: 'biscuit' },
        { col: 7, row: 4, type: 'biscuit' },
        { col: 10, row: 4, type: 'chest' },
        { col: 1, row: 0, type: 'cheese' },
        { col: 8, row: 0, type: 'pine' },
        { col: 11, row: 5, type: 'pine' }
      ],
      waves: [
        { groups: [{ type: 'slime_grunt', count: 8, interval: 0.95, delay: 0.4, hpScale: 1.15 }] },
        { groups: [{ type: 'twin_imp', count: 8, interval: 0.65, delay: 0.3, hpScale: 1.2 }, { type: 'armored_crab', count: 4, interval: 1.3, delay: 3.5, hpScale: 1.15 }] },
        { bossId: 'leo', groups: [{ type: 'dash_beetle', count: 7, interval: 0.6, delay: 0.3, hpScale: 1.25 }, { type: 'leo', isBoss: true, count: 1, interval: 1.0, delay: 3.4, hpScale: 1.0 }, { type: 'slime_grunt', count: 6, interval: 0.8, delay: 6.0, hpScale: 1.3 }] },
        { groups: [{ type: 'armored_crab', count: 6, interval: 1.15, delay: 0.3, hpScale: 1.3 }, { type: 'healer_moth', count: 4, interval: 1.3, delay: 2.5, hpScale: 1.3 }] },
        { groups: [{ type: 'dash_beetle', count: 12, interval: 0.5, delay: 0.3, hpScale: 1.35 }, { type: 'guard_golem', count: 3, interval: 1.5, delay: 3.4, hpScale: 1.2 }] },
        { bossId: 'virgo', groups: [{ type: 'healer_moth', count: 4, interval: 1.2, delay: 0.3, hpScale: 1.4 }, { type: 'virgo', isBoss: true, count: 1, interval: 1.0, delay: 3.0, hpScale: 1.0 }, { type: 'twin_imp', count: 8, interval: 0.55, delay: 5.5, hpScale: 1.45 }] },
        { groups: [{ type: 'guard_golem', count: 5, interval: 1.3, delay: 0.3, hpScale: 1.35 }, { type: 'armored_crab', count: 6, interval: 0.95, delay: 3.0, hpScale: 1.45 }] },
        { groups: [{ type: 'twin_imp', count: 12, interval: 0.48, delay: 0.3, hpScale: 1.55 }, { type: 'dash_beetle', count: 10, interval: 0.46, delay: 4.5, hpScale: 1.55 }] },
        { bossId: 'libra', groups: [{ type: 'guard_golem', count: 5, interval: 1.15, delay: 0.3, hpScale: 1.45 }, { type: 'libra', isBoss: true, count: 1, interval: 1.0, delay: 3.2, hpScale: 1.0 }, { type: 'healer_moth', count: 4, interval: 1.25, delay: 5.5, hpScale: 1.55 }] },
        { groups: [{ type: 'armored_crab', count: 8, interval: 0.88, delay: 0.3, hpScale: 1.6 }, { type: 'guard_golem', count: 5, interval: 1.2, delay: 3.2, hpScale: 1.55 }, { type: 'dash_beetle', count: 9, interval: 0.48, delay: 7.0, hpScale: 1.65 }] },
        { bossId: 'scorpio', isFinalBossWave: true, groups: [{ type: 'guard_golem', count: 5, interval: 1.1, delay: 0.3, hpScale: 1.6 }, { type: 'healer_moth', count: 4, interval: 1.2, delay: 2.5, hpScale: 1.65 }, { type: 'scorpio', isBoss: true, count: 1, interval: 1.0, delay: 4.2, hpScale: 1.0 }, { type: 'twin_imp', count: 10, interval: 0.48, delay: 7.2, hpScale: 1.7 }] }
      ]
    },

    // ---------- 第三宫：星穹神殿（12 波） ----------
    {
      id: 'stage_3_starlight',
      index: 2,
      chapter: '第三宫',
      name: '星穹神殿',
      fullTitle: '第三宫 · 星穹神殿',
      theme: 'starlight',
      startGold: 580,
      maxLives: 10,
      allowedTowers: ['aries', 'virgo', 'libra', 'sagittarius', 'aquarius', 'pisces'],
      bossRoster: ['sagittarius', 'capricorn', 'aquarius', 'pisces'],
      waypoints: [
        [0, 1], [2, 1], [2, 5], [5, 5], [5, 1], [9, 1], [9, 3], [7, 3], [7, 5], [11, 5]
      ],
      obstacles: [
        { col: 0, row: 3, type: 'pine' },
        { col: 1, row: 4, type: 'biscuit' },
        { col: 3, row: 2, type: 'cheese' },
        { col: 4, row: 3, type: 'chest' },
        { col: 3, row: 4, type: 'biscuit' },
        { col: 6, row: 2, type: 'biscuit' },
        { col: 6, row: 4, type: 'cheese' },
        { col: 8, row: 2, type: 'chest' },
        { col: 8, row: 4, type: 'biscuit' },
        { col: 10, row: 2, type: 'pine' },
        { col: 11, row: 3, type: 'cheese' },
        { col: 4, row: 0, type: 'pine' }
      ],
      waves: [
        { groups: [{ type: 'slime_grunt', count: 9, interval: 0.85, delay: 0.4, hpScale: 1.35 }, { type: 'dash_beetle', count: 5, interval: 0.62, delay: 4.2, hpScale: 1.3 }] },
        { groups: [{ type: 'armored_crab', count: 6, interval: 1.1, delay: 0.3, hpScale: 1.35 }, { type: 'twin_imp', count: 8, interval: 0.58, delay: 3.4, hpScale: 1.4 }] },
        { bossId: 'sagittarius', groups: [{ type: 'dash_beetle', count: 8, interval: 0.55, delay: 0.3, hpScale: 1.45 }, { type: 'sagittarius', isBoss: true, count: 1, interval: 1.0, delay: 3.0, hpScale: 1.0 }, { type: 'healer_moth', count: 3, interval: 1.25, delay: 5.2, hpScale: 1.5 }] },
        { groups: [{ type: 'guard_golem', count: 5, interval: 1.25, delay: 0.3, hpScale: 1.4 }, { type: 'twin_imp', count: 10, interval: 0.5, delay: 3.0, hpScale: 1.55 }] },
        { groups: [{ type: 'healer_moth', count: 5, interval: 1.1, delay: 0.3, hpScale: 1.55 }, { type: 'armored_crab', count: 7, interval: 0.9, delay: 2.2, hpScale: 1.55 }] },
        { bossId: 'capricorn', groups: [{ type: 'guard_golem', count: 5, interval: 1.15, delay: 0.3, hpScale: 1.55 }, { type: 'capricorn', isBoss: true, count: 1, interval: 1.0, delay: 3.2, hpScale: 1.0 }, { type: 'dash_beetle', count: 10, interval: 0.48, delay: 5.6, hpScale: 1.6 }] },
        { groups: [{ type: 'twin_imp', count: 14, interval: 0.44, delay: 0.3, hpScale: 1.7 }, { type: 'guard_golem', count: 5, interval: 1.15, delay: 3.5, hpScale: 1.65 }] },
        { groups: [{ type: 'armored_crab', count: 8, interval: 0.82, delay: 0.3, hpScale: 1.75 }, { type: 'healer_moth', count: 5, interval: 1.1, delay: 2.8, hpScale: 1.75 }, { type: 'dash_beetle', count: 10, interval: 0.45, delay: 6.4, hpScale: 1.75 }] },
        { bossId: 'aquarius', groups: [{ type: 'guard_golem', count: 6, interval: 1.05, delay: 0.3, hpScale: 1.7 }, { type: 'aquarius', isBoss: true, count: 1, interval: 1.0, delay: 3.2, hpScale: 1.0 }, { type: 'twin_imp', count: 10, interval: 0.46, delay: 5.8, hpScale: 1.8 }] },
        { groups: [{ type: 'dash_beetle', count: 16, interval: 0.4, delay: 0.3, hpScale: 1.85 }, { type: 'guard_golem', count: 6, interval: 1.05, delay: 3.8, hpScale: 1.8 }] },
        { groups: [{ type: 'guard_golem', count: 7, interval: 0.95, delay: 0.3, hpScale: 1.9 }, { type: 'healer_moth', count: 5, interval: 1.05, delay: 2.2, hpScale: 1.9 }, { type: 'armored_crab', count: 8, interval: 0.78, delay: 5.2, hpScale: 1.95 }] },
        { bossId: 'pisces', isFinalBossWave: true, groups: [{ type: 'guard_golem', count: 6, interval: 1.0, delay: 0.3, hpScale: 1.95 }, { type: 'healer_moth', count: 5, interval: 1.1, delay: 2.4, hpScale: 2.0 }, { type: 'pisces', isBoss: true, count: 1, interval: 1.0, delay: 4.5, hpScale: 1.0 }, { type: 'dash_beetle', count: 12, interval: 0.44, delay: 7.5, hpScale: 2.0 }] }
      ]
    }
  ];

  // ==================== 工具函数（供 Part 2 与渲染层直接复用） ====================
  function expandRoadCells(waypoints) {
    var cells = [];
    var seen = {};
    if (!waypoints || !waypoints.length) return cells;
    for (var i = 0; i < waypoints.length - 1; i++) {
      var x0 = waypoints[i][0];
      var y0 = waypoints[i][1];
      var x1 = waypoints[i + 1][0];
      var y1 = waypoints[i + 1][1];
      var dx = x1 === x0 ? 0 : (x1 > x0 ? 1 : -1);
      var dy = y1 === y0 ? 0 : (y1 > y0 ? 1 : -1);
      var cx = x0;
      var cy = y0;
      while (true) {
        var key = cx + ',' + cy;
        if (!seen[key]) {
          seen[key] = true;
          cells.push({ col: cx, row: cy, key: key });
        }
        if (cx === x1 && cy === y1) break;
        cx += dx;
        cy += dy;
      }
    }
    return cells;
  }

  function getRoadCellMap(stage) {
    var cells = expandRoadCells(stage.waypoints);
    var map = {};
    for (var i = 0; i < cells.length; i++) {
      map[cells[i].key] = i;
    }
    return map;
  }

  function getStageByIndex(idx) {
    var i = Math.max(0, Math.min(STAGES.length - 1, idx | 0));
    return STAGES[i];
  }

  function getTowerLevelConfig(towerId, level) {
    var def = TOWERS[towerId];
    if (!def) return null;
    var idx = Math.max(0, Math.min(def.levels.length - 1, (level || 1) - 1));
    return def.levels[idx];
  }

  function getTowerTotalInvested(towerId, level) {
    var def = TOWERS[towerId];
    if (!def) return 0;
    var lv = Math.max(1, Math.min(def.levels.length, level || 1));
    var sum = 0;
    for (var i = 0; i < lv; i++) sum += def.levels[i].cost;
    return sum;
  }

  function getTowerSellRefund(towerId, level) {
    return Math.round(getTowerTotalInvested(towerId, level) * ECONOMY.sellRefundRatio);
  }

  function getMedalForLives(lives, maxLives) {
    var ratio = maxLives > 0 ? (lives / maxLives) : 0;
    if (ratio >= RATINGS.gold.minLivesRatio) return RATINGS.gold;
    if (ratio >= RATINGS.silver.minLivesRatio) return RATINGS.silver;
    if (lives > 0) return RATINGS.bronze;
    return null;
  }

  function getTowerFrameData(towerId) {
    var def = TOWERS[towerId];
    if (def && def.frameData) return def.frameData;
    return { windup: 0.06, active: 0.06, recovery: 0.08, cancelWindow: 0.04, hitstop: 0, shake: 0, shakeBias: 0, muzzleOffsetX: 0.2, muzzleOffsetY: -0.04, projRadius: 0.16 };
  }

  function getObstacleConfig(obsType) {
    return OBSTACLES[obsType] || OBSTACLES.biscuit;
  }

  // 预计算每个关卡的 roadCells 与 roadMap 方便高频查询
  for (var s = 0; s < STAGES.length; s++) {
    STAGES[s].roadCells = expandRoadCells(STAGES[s].waypoints);
    STAGES[s].roadMap = getRoadCellMap(STAGES[s]);
    STAGES[s].startCell = { col: STAGES[s].waypoints[0][0], row: STAGES[s].waypoints[0][1] };
    var lastWp = STAGES[s].waypoints[STAGES[s].waypoints.length - 1];
    STAGES[s].endCell = { col: lastWp[0], row: lastWp[1] };
  }

  global.NaiwaDefenseConfig = {
    GAME_ID: 'naiwa-defense-test',
    GRID_COLS: GRID_COLS,
    GRID_ROWS: GRID_ROWS,
    ECONOMY: ECONOMY,
    POOL_LIMITS: POOL_LIMITS,
    COMBAT_FEEL: COMBAT_FEEL,
    TOWER_EVOLUTION: TOWER_EVOLUTION,
    RATINGS: RATINGS,
    OBSTACLES: OBSTACLES,
    TOWER_ORDER: TOWER_ORDER,
    TOWERS: TOWERS,
    ENEMIES: ENEMIES,
    BOSS_ORDER: BOSS_ORDER,
    BOSSES: BOSSES,
    STAGES: STAGES,
    expandRoadCells: expandRoadCells,
    getRoadCellMap: getRoadCellMap,
    getStageByIndex: getStageByIndex,
    getTowerLevelConfig: getTowerLevelConfig,
    getTowerFrameData: getTowerFrameData,
    getObstacleConfig: getObstacleConfig,
    getTowerTotalInvested: getTowerTotalInvested,
    getTowerSellRefund: getTowerSellRefund,
    getMedalForLives: getMedalForLives
  };
})(typeof window !== 'undefined' ? window : globalThis);
