/* ==========================================================================
   《奶蛙的试炼》核心数值与时间轴配置 (js/config.js)
   定位：5 分钟快节奏爽快割草 + 适度挑战的生存试炼
   严禁使用 ES Module，所有配置统一挂载于 window.NaiwaConfig
   ========================================================================== */

(function (global) {
  'use strict';

  /* ------------------------------------------------------------------------
     【7 分钟快节奏非线性经验曲线设计说明（严禁硬性等级锁）】
     1. 全构筑理论满配：6 主动 × 13 级 + 6 被动 × 7 级 = 119 次升级（满配后进入兜底祝福卡）。
        适配 7 分钟（420 秒）快节奏单局，前期升级顺滑不卡手、中段构筑迅速成型、
        后段保持非线性爬坡以维持构筑策略感。

     2. 三段式非线性成长 getExpToNextLevel(level)：
        - 【前段 Lv.1 ~ Lv.7（顺滑起步且防连弹窗）】：
          Lv.1→2 门槛 42，约开局 10~15 秒首次升级，00:22 首位生肖奶牛降临前即可
          稳定获得 1~2 次强化；Lv.1 升至 Lv.8 累计 1,027 EXP。
        - 【中段 Lv.8 ~ Lv.20（流畅构筑成型段）】：
          Lv.8→9 为 317 起平滑爬坡至 Lv.20→21 的 1,191，累计至 Lv.21 约 10,415 EXP，
          配合 12 生肖密集登场与铜/银/金宝箱掉落，03:30 前轻松成型 2~3 套核心技能。
        - 【后段 Lv.21+（陡峭多项式 + 指数复合曲线）】：
          21 级起叠加 k^2.08 与指数项 1.125^k：
          * Lv.21→22 = 1,420    * Lv.25→26 = 3,050    * Lv.30→31 = 6,854
          * Lv.35→36 ≈ 12,758
        - 最终落点：
          * 常规玩家 05:00 自然落在 **Lv.25 ~ Lv.30**；
          * 积极开箱 + 猎杀中立彩蛋 Boss + 叠「贪婪学识」可冲至 **Lv.32 ~ Lv.36+**。
     ------------------------------------------------------------------------ */

  function getExpToNextLevel(level) {
    var lv = Math.max(1, Math.floor(level));
    // 1~7 级：顺滑起步，避免开局瞬间连弹窗同时保证前期成长手感
    if (lv <= 7) {
      var n = lv - 1;
      return Math.round(42 + n * 24 + Math.pow(n, 1.42) * 6);
    }
    // 8~20 级：中段平滑爬坡，5 分钟局核心构筑流畅成型
    if (lv <= 20) {
      var d = lv - 7;
      return Math.round(262 + d * 48 + Math.pow(d, 1.50) * 6.5);
    }
    // 21 级以后：多项式 + 指数复合陡峭曲线，无硬性等级锁
    var k = lv - 20;
    return Math.round(
      1191 +
      k * 190 +
      Math.pow(k, 2.08) * 30 +
      (Math.pow(1.125, k) - 1) * 70
    );
  }

  function getCumulativeExp(targetLevel) {
    var total = 0;
    for (var lv = 1; lv < targetLevel; lv++) {
      total += getExpToNextLevel(lv);
    }
    return total;
  }

  /* ------------------------------------------------------------------------
     非最终 Boss 弹幕数量硬性上限配置
     - 所有小怪、12 生肖 Boss、5 位中立彩蛋 Boss 单次发射炮弹严格限制在 6 颗以内，
       绝不封死走位空间；密集弹幕与全屏压迫仅保留给最终 Boss「大笑奶蛙」。
     ------------------------------------------------------------------------ */
  var PROJECTILE_LIMITS = {
    nonFinalMaxPerShot: 6,
    minionMaxPerShot: 2,
    zodiacMaxPerShot: 6,
    easterMaxPerShot: 6
  };
  var NIGHTMARE = {
    bossSpeed: 1.18,
    skillRange: 1.25,
    volleyExtra: 2,
    fanSpread: 1.30,
    finalCooldown: 0.74,
    naichongCooldown: 0.76
  };
  // 奶鼠狂暴距离标尺静态常量：固定采用护体小汤圆（orbit_blade）Lv.1 基础环绕半径 84px（严禁运行时动态读取）
  var NAISHU_REF_RADIUS = 84;

  /* ------------------------------------------------------------------------
     终极 Boss 专属领地配置：「大笑奶蛙领地」
     - 位于 6000×6000 地图远离中心出生点 (3000, 3000) 的东北深处象限
     - triggerRadius 大幅收紧至 165px：玩家必须走到能在屏幕上亲眼看到沉睡奶蛙、
       贴近或直接打中它，才会提前唤醒终极 Boss；也可等 05:00 自然降临决战！
     ------------------------------------------------------------------------ */
  var FINAL_BOSS_TERRITORY = {
    id: 'naiwa_sanctum',
    name: '大笑奶蛙领地',
    subtitle: '终极禁区 · 贴近或惊扰沉睡奶蛙将提前开战',
    quadrant: 'NE',            // 东北深处固定象限
    x: 4950,                   // 领地中心 X（6000×6000 地图）
    y: 1050,                   // 领地中心 Y
    radius: 560,               // 领地主体疆域半径
    triggerRadius: 165,        // 贴近沉睡奶蛙（150~180px）才触发提前唤醒
    wakeOnDamage: true,        // 攻击命中沉睡奶蛙亦可直接唤醒
    warningRadius: 640,        // 外围压迫预警半径（接近禁区时提示危险）
    clearObstacleRadius: 620,  // 领地内部清理障碍物半径，保证纯净拉扯战场
    bossSpawnOffsetX: 0,       // 奶蛙在领地内的苏醒偏移 X
    bossSpawnOffsetY: -60,     // 奶蛙在领地内的苏醒偏移 Y
    themeColor: '#facc15',     // 禁区主色（狂笑奶黄）
    dangerColor: '#ef4444'     // 禁区警戒边界色
  };

  /* ------------------------------------------------------------------------
     宝箱系统配置（铜 / 银 / 金三种固定不动宝箱）
     - 铜箱：前期 00:00 ~ 01:40 (0 ~ 100s)
     - 银箱：中期 01:40 ~ 03:20 (100 ~ 200s)
     - 金箱：后期 03:20 ~ 05:00 (200 ~ 300s)
     - 打破后掉落大量经验球 + 急救血包（回复 45%~50% 最大生命值）
     ------------------------------------------------------------------------ */
  var CHESTS = {
    maxActive: 6,              // 场上同时存在的最大宝箱数
    initialSpawnCount: 3,      // 开局在周边生成 3 个青铜宝箱鼓励探索
    spawnInterval: 22,         // 每 22 秒补充刷新 1 个对应时段的宝箱
    minPlayerDist: 380,        // 刷新点距玩家最小距离
    maxPlayerDist: 1250,       // 刷新点距玩家最大距离
    minSpacing: 320,           // 宝箱之间最小间距
    tierOrder: ['bronze', 'silver', 'gold'],
    tiers: {
      bronze: {
        id: 'bronze',
        name: '青铜宝箱',
        startSec: 0,           // 00:00
        endSec: 140,           // 02:20
        hp: 95,
        radius: 22,
        color: '#cd7f32',
        trimColor: '#fde68a',
        glowColor: 'rgba(205, 127, 50, 0.45)',
        drops: {
          expOrbs: { green: 6, blue: 4, purple: 0, gold: 0 },
          medkitCount: 1,
          magnetChance: 0.15
        }
      },
      silver: {
        id: 'silver',
        name: '白银宝箱',
        startSec: 140,         // 02:20
        endSec: 280,           // 04:40
        hp: 260,
        radius: 24,
        color: '#cbd5e1',
        trimColor: '#e0f2fe',
        glowColor: 'rgba(148, 163, 184, 0.50)',
        drops: {
          expOrbs: { green: 0, blue: 8, purple: 3, gold: 0 },
          medkitCount: 1,
          magnetChance: 0.25
        }
      },
      gold: {
        id: 'gold',
        name: '黄金宝箱',
        startSec: 280,         // 04:40
        endSec: 420,           // 07:00
        hp: 520,
        radius: 26,
        color: '#facc15',
        trimColor: '#fef9c3',
        glowColor: 'rgba(250, 204, 21, 0.60)',
        drops: {
          expOrbs: { green: 0, blue: 4, purple: 6, gold: 2 },
          medkitCount: 1,
          magnetChance: 0.35
        }
      }
    },
    getTierByTime: function (elapsedSec) {
      var t = Math.max(0, Number(elapsedSec) || 0);
      if (t < CHESTS.tiers.bronze.endSec) return CHESTS.tiers.bronze;
      if (t < CHESTS.tiers.silver.endSec) return CHESTS.tiers.silver;
      return CHESTS.tiers.gold;
    }
  };

  var WORLD = {
    width: 6000,
    height: 6000,
    tileSize: 120,
    treeCount: 150,
    rockCount: 95,
    grassCount: 620,
    grassRespawnInterval: 2.6,
    maxGrass: 660,
    safeSpawnRadius: 280,
    bossTerritory: FINAL_BOSS_TERRITORY,
    chests: CHESTS,
    medkit: {
      normalRateMult: 1.5,
      finalBossRateMult: 3.0,
      trueBattleRateMult: 3.5,
      naichongRateMult: 4.0,
      normalMaxActive: 6,
      finalBossMaxActive: 12,
      trueBattleMaxActive: 14,
      naichongMaxActive: 16,
      baseIntervalMin: 30,
      baseIntervalMax: 45,
      chestBonusChance: 0.50
    },
    grassDropRates: {
      // 适配 5 分钟节奏与舒适续航（血包/回血概率按 1.5 倍提升）
      expOrbChance: 0.34,    // 绿/蓝经验球
      heartChance: 0.042,    // 红心回复 (0.028 * 1.5)
      magnetChance: 0.012,   // 全图吸铁石
      bombChance: 0.006      // 清屏炸弹（对小兵秒杀，对 Boss 造成固定高伤）
    }
  };

  var PLAYER = {
    maxHp: 110,
    maxLevel: 99,
    moveSpeed: 222,
    radius: 15,
    pickupRadius: 82,
    invulnDuration: 0.35,
    hpRegenBase: 0.25,
    levelUpHealPct: 0.14,    // 每次升级自动回复 14% 最大生命值（12%~15% 区间）
    startingSkill: 'random',
    maxActiveSkills: 6,
    maxPassiveSkills: 6,
    initialRerolls: 2
  };

  var EXP = {
    orbs: {
      green:  { value: 5,   radius: 6.5, color: '#4ade80', glow: '#86efac' },
      blue:   { value: 18,  radius: 7.5, color: '#38bdf8', glow: '#bae6fd' },
      purple: { value: 55,  radius: 9.0, color: '#c084fc', glow: '#e9d5ff' },
      gold:   { value: 180, radius: 11.5, color: '#ffd447', glow: '#fff3b0' }
    },
    getExpToNextLevel: getExpToNextLevel,
    getCumulativeExp: getCumulativeExp
  };

  var PICKUPS = {
    heart:  { healFlat: 24, healPct: 0.16, radius: 11 },
    medkit: { healPctMin: 0.45, healPctMax: 0.50, healPct: 0.48, minHeal: 45, radius: 14 },
    magnet: { radius: 12 },
    bomb:   { radius: 13, bossDamage: 480 }
  };

  /* ------------------------------------------------------------------------
     【一阶梯队】分阶段 Q 版软萌小怪建模（早期 / 中期 / 后期 + 旧版兼容映射）
     ------------------------------------------------------------------------ */
  var MINION_TYPES = {
    // --- 前期（00:00 ~ 01:40）：可爱低阶小怪 ---
    milk_bean: {
      id: 'milk_bean',
      name: '小奶豆',
      tierStage: 'early',
      radius: 11,
      hp: 16,
      speed: 88,
      damage: 6,
      knockbackResist: 0,
      expTier: 'green',
      weight: 0.85
    },
    slime: {
      id: 'slime',
      name: '小果冻史莱姆',
      tierStage: 'early',
      radius: 13,
      hp: 22,
      speed: 72,
      damage: 7,
      knockbackResist: 0.05,
      expTier: 'green',
      weight: 1.0
    },
    // --- 中期（01:40 ~ 03:20）：辨识度鲜明的中阶小怪 ---
    biscuit_guard: {
      id: 'biscuit_guard',
      name: '饼干盾奶兵',
      tierStage: 'mid',
      radius: 16,
      hp: 62,
      speed: 82,
      damage: 12,
      knockbackResist: 0.45,
      expTier: 'blue',
      weight: 1.65
    },
    milk_rat: {
      id: 'milk_rat',
      name: '冲刺小奶鼠',
      tierStage: 'mid',
      radius: 13,
      hp: 34,
      speed: 138,
      damage: 11,
      knockbackResist: 0.10,
      dashBurst: true,
      expTier: 'blue',
      weight: 1.15
    },
    bubble_fish: {
      id: 'bubble_fish',
      name: '吐泡小奶鱼',
      tierStage: 'mid',
      radius: 14,
      hp: 40,
      speed: 90,
      damage: 10,
      knockbackResist: 0.12,
      rangedType: 'bubble',
      rangedCooldown: 2.9,
      rangedSpeed: 195,
      rangedRange: 340,
      expTier: 'blue',
      weight: 1.1
    },
    // --- 后期（03:20 ~ 05:00）：造型帅气/压迫感的高阶精英怪 ---
    horned_clay: {
      id: 'horned_clay',
      name: '重装角盔粘土兽',
      tierStage: 'late',
      radius: 19,
      hp: 108,
      speed: 92,
      damage: 16,
      knockbackResist: 0.60,
      expTier: 'purple',
      weight: 2.2
    },
    cape_general: {
      id: 'cape_general',
      name: '红披风狂暴奶将',
      tierStage: 'late',
      radius: 17,
      hp: 86,
      speed: 146,
      damage: 15,
      knockbackResist: 0.25,
      dashBurst: true,
      expTier: 'purple',
      weight: 1.75
    },
    shadow_mage: {
      id: 'shadow_mage',
      name: '暗影尖帽小巫师',
      tierStage: 'late',
      radius: 15,
      hp: 68,
      speed: 98,
      damage: 14,
      knockbackResist: 0.15,
      rangedType: 'shadow_orb',
      rangedCooldown: 3.1,
      rangedSpeed: 215,
      rangedRange: 380,
      expTier: 'purple',
      weight: 1.5
    },
    // --- 旧版兼容映射（供鼠群召唤等沿用） ---
    ant: {
      id: 'ant',
      name: '小奶豆兵',
      tierStage: 'early',
      radius: 11,
      hp: 16,
      speed: 104,
      damage: 6,
      knockbackResist: 0,
      expTier: 'green',
      weight: 0.8
    },
    fly: {
      id: 'fly',
      name: '小奶鼠卫',
      tierStage: 'mid',
      radius: 11,
      hp: 24,
      speed: 128,
      damage: 8,
      knockbackResist: 0,
      expTier: 'blue',
      weight: 0.8
    },
    beetle: {
      id: 'beetle',
      name: '饼干硬壳兵',
      tierStage: 'mid',
      radius: 16,
      hp: 56,
      speed: 84,
      damage: 12,
      knockbackResist: 0.4,
      expTier: 'blue',
      weight: 1.6
    },
    mantis: {
      id: 'mantis',
      name: '狂暴小奶将',
      tierStage: 'late',
      radius: 15,
      hp: 74,
      speed: 128,
      damage: 15,
      knockbackResist: 0.2,
      expTier: 'purple',
      weight: 1.4
    },
    // --- 禁忌终局（奶虫战专属刷新小怪）：小奶毒虫 ---
    poison_worm: {
      id: 'poison_worm',
      name: '小奶毒虫',
      tierStage: 'forbidden',
      radius: 17,
      hp: 1650,
      speed: 205,
      damage: 42,
      knockbackResist: 0.35,
      dashBurst: true,
      expTier: 'purple',
      weight: 1.4
    }
  };

  /* ------------------------------------------------------------------------
     非线性凸函数刷怪曲线计算：p = clamp(elapsedSec / 300, 0, 1), w = p^2.3
     - 前期 (0~90s) 稀疏舒缓，利于任意初始武器起步发育
     - 中期 (90~200s) 稳步升温切换中阶小怪
     - 后期 (200~300s) 指数暴涨进入高阶精英狂潮割草
     ------------------------------------------------------------------------ */
  function getNonLinearSpawnParams(elapsedSec, isMobile) {
    var t = Math.max(0, Number(elapsedSec) || 0);
    var p = Math.min(1, t / 420);
    var w = Math.pow(p, 2.3);
    var mobile = !!isMobile;

    // 刷怪间隔：沿用 7 分钟平滑进度，维持防发烫基线
    var minInterval = 0.31;
    var spawnInterval = (1.65 - (1.65 - minInterval) * w) / 1.5;

    // 同屏上限：保持现有数值基线
    var maxCap = 128;
    var maxMobs = Math.round(21 + (maxCap - 21) * w);

    // 每次刷新数量
    var batchMaxCap = 7;
    var batchMin = Math.max(1, Math.round((1 + 3 * w) * 1.35));
    var batchMax = Math.max(batchMin, Math.round(2 + (batchMaxCap - 2) * w));

    // 属性倍率随 7 分钟平稳上升，绝不暴力暴涨
    var hpMult = 1.0 + 3.4 * Math.pow(p, 1.55);
    var dmgMult = 1.0 + 0.85 * Math.pow(p, 1.3);
    var spdMult = 1.0 + 0.20 * Math.pow(p, 1.2);

    // 分阶段 Q 版小怪池 & 经验球权重（0~2:20 前期 / 2:20~4:40 中期奶鸽大战 / 4:40~7:00 后期）
    var pool;
    var orbWeights;
    var label;
    if (t < 140) {
      pool = t < 75
        ? ['milk_bean', 'milk_bean', 'slime', 'slime']
        : ['milk_bean', 'slime', 'milk_bean', 'milk_rat'];
      orbWeights = t < 65
        ? { green: 0.90, blue: 0.10, purple: 0 }
        : { green: 0.72, blue: 0.28, purple: 0 };
      label = '前期 · 软萌热身波';
    } else if (t < 280) {
      pool = ['biscuit_guard', 'milk_rat', 'bubble_fish', 'biscuit_guard', 'milk_rat', 'slime'];
      orbWeights = t < 210
        ? { green: 0.32, blue: 0.56, purple: 0.12 }
        : { green: 0.18, blue: 0.56, purple: 0.26 };
      label = '中期 · 圣羽奶鸽决战';
    } else {
      pool = ['horned_clay', 'cape_general', 'shadow_mage', 'horned_clay', 'cape_general', 'bubble_fish'];
      orbWeights = t < 350
        ? { green: 0.04, blue: 0.44, purple: 0.52 }
        : { green: 0.0, blue: 0.28, purple: 0.72 };
      label = t >= 420 ? '07:00 终极决战 · 大笑奶蛙降临！' : '后期 · 精英狂潮割草';
    }

    // 终极决战阶段维持适中密度，留出性能与走位给大笑奶蛙
    if (t >= 420) {
      maxMobs = 80;
      spawnInterval = 0.42;
      batchMin = 3;
      batchMax = 5;
    }

    return {
      progress: p,
      convexFactor: w,
      spawnInterval: spawnInterval,
      maxMobs: maxMobs,
      batchMin: batchMin,
      batchMax: batchMax,
      hpMult: hpMult,
      dmgMult: dmgMult,
      spdMult: spdMult,
      pool: pool,
      orbWeights: orbWeights,
      label: label
    };
  }

  /* ------------------------------------------------------------------------
     7 分钟平滑刷怪波次时间轴（420 秒，每 42 秒推进一阶 + 07:00 决战波）
     ------------------------------------------------------------------------ */
  var WAVES = [
    {
      minute: 0, startSec: 0, label: '00:00 草地热身 · 00:20 奶牛首秀',
      spawnInterval: 0.55, batchMin: 2, batchMax: 3, maxMobs: 48,
      hpMult: 1.00, dmgMult: 1.00, spdMult: 1.00,
      pool: ['slime', 'ant'],
      orbWeights: { green: 0.92, blue: 0.08, purple: 0 }
    },
    {
      minute: 0.7, startSec: 42, label: '00:42 虫群初动 · 铜箱探索',
      spawnInterval: 0.43, batchMin: 2, batchMax: 3, maxMobs: 66,
      hpMult: 1.18, dmgMult: 1.06, spdMult: 1.02,
      pool: ['slime', 'ant', 'fly'],
      orbWeights: { green: 0.82, blue: 0.18, purple: 0 }
    },
    {
      minute: 1.4, startSec: 84, label: '01:24 兔虎集结 · 迎接奶鸡',
      spawnInterval: 0.33, batchMin: 2, batchMax: 4, maxMobs: 84,
      hpMult: 1.40, dmgMult: 1.13, spdMult: 1.04,
      pool: ['slime', 'ant', 'fly', 'beetle'],
      orbWeights: { green: 0.66, blue: 0.34, purple: 0 }
    },
    {
      minute: 2.1, startSec: 126, label: '02:06 奶鸡压阵 · 备战奶鸽',
      spawnInterval: 0.27, batchMin: 3, batchMax: 5, maxMobs: 102,
      hpMult: 1.66, dmgMult: 1.21, spdMult: 1.06,
      pool: ['ant', 'fly', 'beetle', 'slime'],
      orbWeights: { green: 0.48, blue: 0.46, purple: 0.06 }
    },
    {
      minute: 2.8, startSec: 168, label: '02:48 圣羽奶鸽 · 银箱现世',
      spawnInterval: 0.23, batchMin: 3, batchMax: 5, maxMobs: 120,
      hpMult: 1.98, dmgMult: 1.30, spdMult: 1.08,
      pool: ['fly', 'beetle', 'ant', 'mantis'],
      orbWeights: { green: 0.32, blue: 0.54, purple: 0.14 }
    },
    {
      minute: 3.5, startSec: 210, label: '03:30 圣翼觉醒 · 篮球鸡仔潮',
      spawnInterval: 0.20, batchMin: 3, batchMax: 6, maxMobs: 138,
      hpMult: 2.34, dmgMult: 1.39, spdMult: 1.10,
      pool: ['beetle', 'fly', 'mantis', 'slime'],
      orbWeights: { green: 0.20, blue: 0.56, purple: 0.24 }
    },
    {
      minute: 4.2, startSec: 252, label: '04:12 猴狗返场 · 生肖后篇',
      spawnInterval: 0.17, batchMin: 3, batchMax: 6, maxMobs: 156,
      hpMult: 2.75, dmgMult: 1.49, spdMult: 1.12,
      pool: ['beetle', 'mantis', 'fly'],
      orbWeights: { green: 0.12, blue: 0.52, purple: 0.36 }
    },
    {
      minute: 4.9, startSec: 294, label: '04:54 金箱现世 · 鼠羊猪围攻',
      spawnInterval: 0.15, batchMin: 3, batchMax: 7, maxMobs: 174,
      hpMult: 3.20, dmgMult: 1.60, spdMult: 1.14,
      pool: ['beetle', 'mantis', 'ant', 'fly'],
      orbWeights: { green: 0.06, blue: 0.46, purple: 0.48 }
    },
    {
      minute: 5.6, startSec: 336, label: '05:36 烈马狂奔 · 疯狂割草',
      spawnInterval: 0.14, batchMin: 4, batchMax: 7, maxMobs: 188,
      hpMult: 3.70, dmgMult: 1.71, spdMult: 1.16,
      pool: ['mantis', 'beetle', 'fly'],
      orbWeights: { green: 0.02, blue: 0.38, purple: 0.60 }
    },
    {
      minute: 6.3, startSec: 378, label: '06:18 奶龙压轴 · 终战将临',
      spawnInterval: 0.12, batchMin: 4, batchMax: 8, maxMobs: 202,
      hpMult: 4.20, dmgMult: 1.80, spdMult: 1.18,
      pool: ['mantis', 'beetle', 'fly'],
      orbWeights: { green: 0.0, blue: 0.30, purple: 0.70 }
    },
    {
      minute: 7, startSec: 420, label: '07:00 终极试炼 · 大笑奶蛙降临！',
      spawnInterval: 0.31, batchMin: 3, batchMax: 5, maxMobs: 128,
      hpMult: 4.40, dmgMult: 1.85, spdMult: 1.18,
      pool: ['slime', 'mantis', 'beetle'],
      orbWeights: { green: 0.0, blue: 0.25, purple: 0.75 }
    }
  ];

  /* ------------------------------------------------------------------------
     【二阶梯队】十二生肖奶黄 Boss 7 分钟重排时间轴（全部 neverDespawn: true）
     - 前期 (00:20 ~ 02:00)：奶牛 -> 奶蛇 -> 奶虎 -> 奶兔 -> 【奶鸡收尾】（击败奶鸡解锁 02:30 奶鸽）
     - 中局高潮 (02:30 ~ 04:00)：中期大 Boss「奶鸽」专属 90s 大战（暂停主线生肖）
     - 后期 (04:05 ~ 06:35)：奶狗 -> 奶羊 -> 奶鼠 -> 奶猪 -> 奶马 -> 奶猴 -> 奶龙
     ------------------------------------------------------------------------ */
  var ZODIAC_BOSSES = [
    {
      id: 'rabbit',
      name: '阶段Boss·奶兔',
      shortName: '奶兔',
      tier: 'zodiac',
      spawnTime: 18,        // 00:18
      neverDespawn: true,
      radius: 29,
      hp: 1800,
      speed: 126,
      damage: 16,
      attackType: 'hop_volley',
      attackCooldown: 2.9,
      leapRadius: 76,
      leapWindup: 0.30,
      hopChainCount: 2,
      hopPoolSlowDur: 0.65,
      projectileCount: 3,
      projectileSpeed: 260,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 5,
      alertSub: '首位生肖「奶兔」狡兔三窟！连续 3 跳封位留减速胡萝卜坑，末跳爆出紫金弹幕！'
    },
    {
      id: 'tiger',
      name: '阶段Boss·奶虎',
      shortName: '奶虎',
      tier: 'zodiac',
      spawnTime: 40,        // 00:40
      neverDespawn: true,
      radius: 35,
      hp: 3800,
      speed: 136,
      damage: 20,
      attackType: 'leap_slam',
      attackCooldown: 3.3,
      leapRadius: 96,
      leapWindup: 0.80,
      leapChainCount: 2,
      leapChainDelay: 0.24,
      clawWaveSpread: 0.66,
      clawWaveDamageMult: 0.65,
      roarSlowRadius: 190,
      rewardGoldOrbs: 2,
      rewardPurpleOrbs: 5,
      alertSub: '「奶虎」三连猎杀扑袭来！起跳虎啸震减速，每次落地再撕裂 ±38° 双道虎爪气刃！'
    },
    {
      id: 'cow',
      name: '阶段Boss·奶牛',
      shortName: '奶牛',
      tier: 'zodiac',
      spawnTime: 62,        // 01:02
      neverDespawn: true,
      radius: 34,
      hp: 7000,
      speed: 124,
      damage: 22,
      attackType: 'charge',
      attackCooldown: 1.7,
      chargeSpeed: 520,
      chargeWindup: 0.62,
      chargeDuration: 0.96,
      chargeDamageReduction: 0.45,
      reboundCharge: true,
      reboundWindup: 0.44,
      reboundSpeedMult: 1.05,
      reboundDurationMult: 0.65,
      rewardGoldOrbs: 2,
      rewardPurpleOrbs: 3,
      alertSub: '蛮牛「奶牛」霸体角冲享 45% 减伤！急刹甩石并发动折返二段冲，连续横闪破局！'
    },
    {
      id: 'rat',
      name: '阶段Boss·奶鼠',
      shortName: '奶鼠',
      tier: 'zodiac',
      spawnTime: 84,        // 01:24
      neverDespawn: true,
      radius: 29,
      hp: 11500,
      speed: 152,
      damage: 24,
      attackType: 'summon_dash',
      attackCooldown: 3.1,
      summonCount: 6,
      summonMaxAlive: 16,
      ratTrailInterval: 0.14,
      ratTrailDamage: 10,
      ratLowHpSpeedMult: 1.20,
      rewardGoldOrbs: 6,
      rewardPurpleOrbs: 9,
      alertSub: '统领「奶鼠」两翼钳形刷出含高速冲刺鼠的鼠潮，疾冲遗留紫咬减速迹！'
    },
    {
      id: 'pig',
      name: '阶段Boss·奶猪',
      shortName: '奶猪',
      tier: 'zodiac',
      spawnTime: 106,       // 01:46
      neverDespawn: true,
      radius: 38,
      hp: 17000,
      speed: 138,
      damage: 26,
      attackType: 'roll_crush',
      attackCooldown: 3.0,
      fartRadius: 63,
      fartLife: 9.2,
      chargeSpeed: 440,
      chargeWindup: 0.74,
      chargeDuration: 0.78,
      rollDamageReduction: 0.60,
      poopIntervalMin: 1.4,
      poopIntervalMax: 1.9,
      fartChainBlastDmg: 22,
      rewardGoldOrbs: 6,
      rewardPurpleOrbs: 10,
      alertSub: '铁甲「奶猪」翻滚享 60% 铁甲减伤！碾过毒屁云会引爆紫爆环，结束屁环还将二次扩爆！'
    },
    {
      id: 'dog',
      name: '阶段Boss·奶狗',
      shortName: '奶狗',
      tier: 'zodiac',
      spawnTime: 128,       // 02:08
      neverDespawn: true,
      radius: 32,
      hp: 24000,
      speed: 158,
      damage: 28,
      attackType: 'charge',
      attackCooldown: 2.7,
      chargeSpeed: 455,
      chargeWindup: 0.60,
      chargeDuration: 0.68,
      poopIntervalMin: 1.35,
      poopIntervalMax: 1.85,
      poopMineDamage: 14,
      poopMineSlowFactor: 0.22,
      poopMineSlowDuration: 1.0,
      poopMineRadius: 24,
      homingBoneCooldown: 4.2,
      homingBoneCount: 2,
      homingBoneSpeed: 235,
      homingBoneDamage: 18,
      madDogHpRatio: 0.50,
      rewardGoldOrbs: 5,
      rewardPurpleOrbs: 8,
      alertSub: '「奶狗」前半血后撤布雷甩追踪紫骨，半血化疯狗 2 连追咬扑冲！'
    },
    {
      id: 'rooster',
      name: '阶段Boss·奶鸡',
      shortName: '奶鸡',
      tier: 'zodiac',
      spawnTime: 150,       // 02:30 前期收尾（击杀解锁中期大 Boss 奶鸽）
      neverDespawn: true,
      radius: 33,
      hp: 33000,
      speed: 154,
      damage: 32,
      attackType: 'sonic_fan',
      attackCooldown: 2.6,
      projectileCount: 4,
      projectileSpeed: 330,
      staggeredWaves: true,
      secondWaveDelay: 0.32,
      crowThresholds: [0.60, 0.30],
      rewardGoldOrbs: 5,
      rewardPurpleOrbs: 8,
      alertSub: '前期压轴「奶鸡」错位双连羽扇！60%/30% 血量破晓狂啼震环并召唤鸡仔助阵！'
    },
    {
      id: 'monkey',
      name: '阶段Boss·奶猴',
      shortName: '奶猴',
      tier: 'zodiac',
      afterMidBoss: true,
      spawnTime: 260,       // 04:20
      neverDespawn: true,
      radius: 31,
      hp: 48000,
      speed: 164,
      damage: 34,
      attackType: 'staff_spin',
      splitGenerations: 4,
      splitHpFactor: 2 / 3,
      splitSpeedStep: 0.14,
      splitSpeedCap: 1.78,
      splitBoostDuration: 2.0,
      splitBurstBonus: 1.32,
      splitInvulnDuration: 0.40,
      splitInvulnByGen: [0.40, 0.22, 0.12, 0.10],
      splitScatterSpeed: 460,
      activeSplitHpRatio: 0.55,
      finalGenSplitCount: 3,
      finalGenMaxAlive: 22,
      finalGenDualCudgel: true,
      rewardGoldOrbs: 4,
      rewardPurpleOrbs: 7,
      alertSub: '「齐天奶猴」主动拔毛分身！末代分裂暴增为 3 只极速小猴并甩双发金箍棒，清除全族才算击败！'
    },
    {
      id: 'sheep',
      name: '阶段Boss·奶羊',
      shortName: '奶羊',
      tier: 'zodiac',
      afterMidBoss: true,
      spawnTime: 290,       // 04:50
      neverDespawn: true,
      radius: 34,
      hp: 118000,
      speed: 150,
      damage: 42,
      attackType: 'shock_ring',
      attackCooldown: 2.0,
      postSkillCooldown: 2.0,
      minSkillCooldown: 1.0,
      shieldReduction: 0.92,
      shieldTurnRate: 0.21,
      ringRadius: 175,
      mirrorRam: {
        minAbsorb: 2500,          // 低于此吸收量不召唤
        tier2Absorb: 9000,        // >= 9000 召唤 2 只
        tier3Absorb: 17000,       // >= 17000 召唤 3 只
        tier4Absorb: 26000,       // >= 26000 召唤 4 只
        tier5Absorb: 35000,       // >= 35000 召唤 5 只（上限 5 只）
        maxCount: 5,
        fullPowerAbsorb: 36000,   // 达到此吸收量触发满额 60% 最大生命伤害
        minPctMaxHp: 0.18,        // 低吸伤单撞比例（18% 最大生命）
        maxPctMaxHp: 0.60,        // 高吸伤单撞比例（60% 最大生命，半血以上但不致死）
        pierceThreshold: 0.45,    // ratio >= 0.45 触发高额破防
        lowPierceDr: 0.25,
        highPierceDr: 0.70,
        spawnDistMin: 270,        // 生成在玩家移动方向前方距离
        spawnDistMax: 325,
        spreadAngle: 0.42,        // 多只羊扇形偏角（约 ±24°）
        staggerDelay: 0.11,       // 多只羊依次蓄力错峰间隔
        windup: 0.55,             // 虚影预警时长
        dashSpeed: 700,           // 镜像羊高速冲锋速度
        maxDashDist: 900,         // 拉长冲刺距离至 900px（跨屏强存在感，撞人或冲满即消散）
        crossAngleExtra: 0.28,    // tier3+ 首尾镜像羊 ±16° 交叉剪刀偏角
        nightmarePurple: true,
        radius: 30
      },
      rewardGoldOrbs: 5,
      rewardPurpleOrbs: 8,
      alertSub: '重装「奶羊」携鎏金角盾压阵！硬打正面角盾会蓄能并在你逃跑前方召唤至多 5 头深渊紫镜像羊截击，务必绕背输出！'
    },
    {
      id: 'horse',
      name: '阶段Boss·奶马',
      shortName: '奶马',
      tier: 'zodiac',
      afterMidBoss: true,
      spawnTime: 320,       // 05:20
      neverDespawn: true,
      radius: 36,
      hp: 175000,
      speed: 180,
      damage: 50,
      attackType: 'horse_dash',
      attackCooldown: 7.4,
      chargeSpeed: 732,
      chargeWindup: 0.8,
      sprintBoostDuration: 2.5,
      sprintBoostBonus: 2.05,
      sprintSpeedCap: 3.60,
      sprintDamageReduction: 0.90,
      refRadius: 84,
      rageDamageThresholdRatio: 0.13,
      rageMinDuration: 1.4,
      rageMidDuration: 2.2,
      rageMaxDuration: 3.2,
      postRageCdNear: 3.2,
      postRageCdMid: 2.0,
      postRageCdFar: 1.0,
      postRageCdFloor: 0.5,
      rageStrikeRange: 145,
      rageCombinedSpeedCap: 4.0,
      rageTrailDuration: 2.5,
      rageTrailDamage: 28,
      rageTrailRadius: 36,
      nightmarePurple: true,
      rewardGoldOrbs: 7,
      rewardPurpleOrbs: 11,
      alertSub: '「奶马」顺势追击会持续加速，受损后将按距离触发狂暴免伤与破防踏击，切忌远距风筝！'
    },
    {
      id: 'snake',
      name: '阶段Boss·奶蛇',
      shortName: '奶蛇',
      tier: 'zodiac',
      afterMidBoss: true,
      spawnTime: 350,       // 05:50
      neverDespawn: true,
      radius: 36,
      hp: 240000,
      speed: 172,
      damage: 56,
      attackType: 'venom_spray',
      attackCooldown: 2.5,
      projectileCount: 5,
      projectileSpeed: 350,
      acidPoolDuration: 5.5,
      venomRange: 640,
      spiralVenom: {
        cooldown: 8.2,
        windup: 0.72,
        duration: 2.6,
        fireInterval: 0.18,
        arms: 6,
        rotSpeed: 2.15,
        reverseMid: true,
        nightmarePurple: true,
        projectileSpeed: 310,
        damage: 44,
        radius: 9,
        leaveAcidChance: 0.18,
        reverseDropPools: 2
      },
      rewardGoldOrbs: 8,
      rewardPurpleOrbs: 11,
      alertSub: '倒数第二强敌「奶蛇」降临！将释放六向反转螺旋毒雨弹幕，注意顺旋穿隙走位！'
    },
    {
      id: 'dragon',
      name: '阶段Boss·奶龙',
      shortName: '奶龙',
      tier: 'zodiac',
      afterMidBoss: true,
      spawnTime: 380,       // 06:20
      neverDespawn: true,
      radius: 42,
      hp: 340000,
      speed: 192,
      damage: 62,
      breathBoostDuration: 1.8,
      breathDamageReduction: 0.60,
      breathFireTrailDuration: 4.0,
      attackType: 'dragon_breath',
      breath: {
        length: 1350,
        moveSpeedMult: 0.45,
        width: 44,
        arc: 2.10,
        duration: 1.75,
        tickInterval: 0.38,
        damageMult: 1.20,
        slowFactor: 0.28,
        slowDuration: 1.2,
        nightmarePurple: true,
        endBurstFireballs: 6,
        endBurstSpeed: 290,
        endBurstDamage: 46,
        endBurstSecondWaveDelay: 0.70
      },
      attackCooldown: 2.6,
      projectileCount: 6,
      projectileSpeed: 365,
      rewardGoldOrbs: 9,
      rewardPurpleOrbs: 13,
      alertSub: '十二生肖最强压轴「奶龙」降世！超长灼烧龙息克制远程，横扫后留火带并齐射火球！'
    }
  ];

  /* ------------------------------------------------------------------------
     【三阶梯队】5 位中立彩蛋 Boss（按时间错峰刷新 · 永不消失 · 巨额奖励）
     - 00:50 豆奶 | 01:55 奶茶 | 03:15 奶蛋 | 04:35 奶屎 | 05:50 西格玛奶
     - 刷新后永不自动消失，击败必掉 2~3 大血包 + 巨量经验 + 永久 Buff 圣物 + 1 次免费升级选择
     ------------------------------------------------------------------------ */
  var EASTER_BOSSES = [
    {
      id: 'dounai',
      name: '中立 Boss·豆奶',
      shortName: '豆奶',
      tier: 'easter_neutral',
      neutral: true,
      aggroOnHit: true,
      neverDespawn: true,
      spawnTime: 50,        // 00:50
      spawnZoneName: '西北晴川草坡',
      spawnPos: { x: 2050, y: 2050 },
      radius: 33,
      hp: 26250,            // x2.5
      wanderSpeed: 74,
      aggroSpeed: 150,
      fleeSpeed: 150,
      fleeDetectRadius: 250,
      deaggroRadius: 1200,
      damage: 40,
      counterDamage: 40,
      counterType: 'soy_burst',
      attackCooldown: 3.1,
      projectileCount: 3,   // 严格限弹 <= 4
      projectileSpeed: 305,
      medkitDrops: 2,
      freeUpgradeChoices: 1,
      rewardGoldOrbs: 14,
      rewardPurpleOrbs: 10,
      alertSub: '豆奶现身西北草坡！击败可获得【全伤害 +16% & 冷却 -8%】、2 个大血包与 1 次免费升级！',
      relic: {
        id: 'relic_dounai',
        name: '豆奶圣杯',
        icon: '🥛',
        desc: '【豆奶永久祝福】全伤害 +16%，技能冷却 -8%',
        badgeText: '🥛 伤害+16%/冷却-8%',
        bannerSummary: '全伤害+16% / 冷却-8%',
        effects: { damageMultAdd: 0.16, cooldownReduceAdd: 0.08 }
      },
      // 豆奶盟友彩蛋机制配置（和平收服/结盟）
      ally: {
        baseHp: 500,                   // 盟友基础血量 500
        attackBase: 14,                // 基础攻击力（压在略低于主角同期单次输出）
        attackPerPlayerLevel: 3.2,     // 按主角当前等级温和线性成长，绝不喧宾夺主
        attackCooldown: 1.05,          // 协助攻击冷却
        attackRange: 300,              // 协助索敌射程
        projectileSpeed: 420,          // 盟友豆奶弹速度
        matchPlayerSpeed: true,        // 移速实时等于主角当前移速
        followDist: 95,                // 跟随主角距离
        candyHealMult: 0.22,           // 吃奶糖单次回血倍率 0.22（低于主角 0.30）
        pinkFrame: true,               // 粉色边框特殊视觉标识
        fallenRelic: {
          id: 'relic_dounai_double',
          name: '豆奶圣杯',
          icon: '🥛',
          pinkFrame: true,
          desc: '全伤害 +32%，技能冷却 -16%',
          badgeText: '伤害+32%/冷却-16%',
          bannerSummary: '全伤害+32% / 冷却-16%',
          effects: { damageMultAdd: 0.32, cooldownReduceAdd: 0.16 }
        }
      }
    },
    {
      id: 'naicha',
      name: '中立彩蛋·奶茶',
      shortName: '奶茶',
      tier: 'easter_neutral',
      neutral: true,
      aggroOnHit: true,
      neverDespawn: true,
      spawnTime: 115,       // 01:55
      spawnZoneName: '正南蜜糖草坪',
      spawnPos: { x: 3450, y: 4150 },
      radius: 36,
      hp: 50000,
      wanderSpeed: 76,
      aggroSpeed: 158,
      fleeSpeed: 170,
      fleeDetectRadius: 275,
      deaggroRadius: 1300,
      damage: 46,
      counterDamage: 46,
      counterType: 'boba_barrage',
      attackCooldown: 2.9,
      projectileCount: 4,   // 严格限弹 <= 4
      projectileSpeed: 335,
      acidPoolDuration: 4.8,
      medkitDrops: 2,
      freeUpgradeChoices: 1,
      rewardGoldOrbs: 16,
      rewardPurpleOrbs: 10,
      alertSub: '二档灵动彩蛋「奶茶」降临正南草坪！击败必得【冷却 -12% & 移速 +10% & 回复 30% 最大生命】+ 2 大血包 + 免费升级！',
      relic: {
        id: 'relic_naicha',
        name: '满杯珍珠奶茶',
        icon: '🧋',
        desc: '【奶茶永久祝福】全技能冷却减免 +12%，移速 +10%，立即回复 30% 最大生命',
        badgeText: '🧋 冷却-12%/移速+10%',
        bannerSummary: '冷却-12% / 移速+10% / 回复30%最大生命',
        effects: { cooldownReduceAdd: 0.12, speedMultAdd: 0.10, instantHealPct: 0.30 }
      },
      // 奶茶香气光环：范围内敌怪狂暴（移速 +25%、伤害 +22%、略微提升血量与缓回）
      aromaAura: {
        radius: 250,                   // 香气半径 250px
        speedMultAdd: 0.25,            // 范围内敌怪移速 +25%
        damageMultAdd: 0.22,           // 范围内敌怪伤害 +22%
        maxHpBonusPct: 0.12,           // 范围内敌怪最大生命略微提升 +12%
        regenPctPerSec: 0.015,         // 范围内敌怪每秒缓回 1.5% 最大生命
        regenFlatPerSec: 4,            // 缓回保底 4 HP/s
        color: '#fbbf24'
      }
    },
    {
      id: 'naishi',
      name: '中立彩蛋·奶屎',
      shortName: '奶屎',
      tier: 'easter_neutral',
      neutral: true,
      aggroOnHit: true,
      neverDespawn: true,
      spawnTime: 190,       // 03:10
      spawnZoneName: '正西秘境蘑菇林',
      spawnPos: { x: 1650, y: 2950 },
      radius: 40,
      maxRadius: 96,        // 吸收小奶屎成长封顶：严格不超过一阶段大笑奶蛙体型 (96)
      hp: 110000,
      wanderSpeed: 78,
      aggroSpeed: 178,
      fleeSpeed: 178,
      fleeDetectRadius: 295,
      deaggroRadius: 1400,
      damage: 54,
      counterDamage: 54,
      counterType: 'toxic_nova',
      attackCooldown: 2.9,
      projectileCount: 4,   // 严格限弹 <= 4
      projectileSpeed: 325,
      ringRadius: 225,
      stinkRadius: 108,
      mergeCount: 8,
      poopPullSpeed: 220,
      absorbMaxHpGain: 1800,
      absorbHealAmount: 3600,
      absorbDamageGrowthPct: 0.012,
      purpleAwakenCount: 9,
      purpleMaxHpMult: 1.5,
      purpleDamageMult: 1.20,
      purpleSpeedMult: 1.12,
      purpleStinkGrowInterval: 22.0,
      purpleStinkGrowStep: 32,
      acidPoolDuration: 5.5,
      medkitDrops: 2,
      freeUpgradeChoices: 1,
      rewardGoldOrbs: 20,
      rewardPurpleOrbs: 14,
      alertSub: '三档彩蛋「奶屎」降临正西蘑菇林！击败必得【全伤害+22% & 移速+16% & 拾取+45% & 毒抗+25%】+ 2 大血包 + 免费升级！',
      relic: {
        id: 'relic_naishi',
        name: '黄金奶屎冠',
        icon: '💩',
        desc: '【奶屎巅峰祝福】全伤害 +22%，移速 +16%，拾取范围 +45%，毒伤减免 +25%',
        badgeText: '💩 伤+22%/速+16%/吸+45%',
        bannerSummary: '全伤害+22% / 移速+16% / 拾取+45% / 毒抗+25%',
        effects: { damageMultAdd: 0.22, speedMultAdd: 0.16, pickupMultAdd: 0.45, poisonResistAdd: 0.25 }
      }
    },
    {
      id: 'naidan',
      name: '中立彩蛋·奶蛋',
      shortName: '奶蛋',
      tier: 'easter_neutral',
      neutral: true,
      aggroOnHit: true,
      neverDespawn: true,
      spawnTime: 250,       // 04:10
      spawnZoneName: '西南暖阳花田',
      spawnPos: { x: 2050, y: 3950 },
      radius: 35,
      hp: 165000,
      wanderSpeed: 70,
      aggroSpeed: 170,
      fleeSpeed: 162,
      fleeDetectRadius: 260,
      deaggroRadius: 1250,
      damage: 66,
      counterDamage: 66,
      counterType: 'shell_slam',
      attackCooldown: 3.3,
      chargeSpeed: 420,
      chargeWindup: 0.74,
      chargeDuration: 0.76,
      ringRadius: 180,
      medkitDrops: 3,
      freeUpgradeChoices: 1,
      rewardGoldOrbs: 26,
      rewardPurpleOrbs: 16,
      alertSub: '四档高坦彩蛋「奶蛋」降临西南花田！击败必得【最大生命 +22% & 常驻减伤 12%】+ 3 大血包 + 免费升级！',
      relic: {
        id: 'relic_naidan',
        name: '不碎奶蛋壳',
        icon: '🥚',
        desc: '【奶蛋永久祝福】最大生命值 +22%，常驻受到伤害降低 12%',
        badgeText: '🥚 生命+22%/减伤12%',
        bannerSummary: '最大生命+22% / 常驻减伤12%',
        effects: { maxHpMultAdd: 0.22, damageReduceAdd: 0.12 }
      },
      // 奶蛋三阶段觉醒 + 死亡巨爆 + 双蛋融合机制配置
      awakening: {
        phase2Time: 20,                // 激活 20s 进二阶段
        phase2SpeedMult: 1.25,         // 移速 +25%
        phase2DamageMult: 1.30,        // 伤害 +30%
        phase2Scale: 1.22,             // 体型 ×1.22
        phase3Time: 55,                // 激活后总计 55s（进入二阶段后 35s）
        phase3Scale: 1.45,             // 体型再放大至 ×1.45
        phase3SpeedMult: 1.42,         // 三阶段常态移速提升
        phase3ExtraDamageMult: 1.25,   // 普通技能伤较二阶段再 +25%
        phase3SkillDamageMult: 1.625,  // 综合技能伤害倍率 (1.30 × 1.25)
        bullRollCooldown: 4.2,         // 三阶段奶蛋冲击冷却
        bullRollWindup: 0.55,          // 冲撞短蓄力
        bullRollSpeed: 560,            // 高速滚动冲撞不遇停
        bullRollDuration: 1.15,        // 不遇停持续滚动时长
        bullRollKnockback: 420,        // 命中击退主角力度
        bullRollDamageMult: 1.20       // 奶蛋冲击伤害倍率
      },
      deathBlast: {
        radius: 260,                   // 普通死亡瞬间大爆半径 260px
        playerCurrentHpPct: 0.50       // 伤害等于主角当时血量的 50%
      },
      fusion: {
        distanceTiles: 2,              // 融合触发距离 <= 2 个草方格
        distancePx: 240,               // 2 × WORLD.tileSize (120) = 240px
        fusionCooldown: 0.7,           // 二蛋成型后 0.7s 冷却，再允许二蛋+二蛋合体成四蛋
        hpMult: 2.0,                   // 奶虫召唤的合体奶蛋额外血量倍率
        scaleMult: 1.50,               // 二蛋融合一阶段体型为单蛋基准的 1.50 倍
        phase2Scale: 1.72,             // 二蛋融合二阶段为单蛋基准的 1.72 倍
        phase3Scale: 1.95,             // 二蛋融合三阶段为单蛋基准的 1.95 倍
        tier4ScaleMult: 2.00,          // 四蛋融合一阶段基准半径精确为单蛋的 2.00 倍
        tier4Phase2Scale: 2.18,        // 四蛋融合二阶段为单蛋基准的 2.18 倍
        tier4Phase3Scale: 2.35,        // 四蛋融合三阶段为单蛋基准的 2.35 倍
        tier4MaxHpMult: 7.0,           // 四蛋融合最大生命上限（3只2x遗蛋+1只1x常规蛋=7x，确保血量绝不缩水）
        tier4BullRollCooldown: 0.28,   // 四蛋融合三阶段奶蛋冲击极短瞄准间隔（防死循环）
        inheritFastestAwakening: true, // 继承最快觉醒进度
        deathBlastRadius: 520,         // 二蛋死亡瞬间爆炸半径翻倍至 520px (2.0× 单蛋)
        deathBlastPlayerCurrentHpPct: 0.80, // 二蛋死亡爆炸伤害等于主角当时血量的 80%
        tier4DeathBlastMult: 2.4,      // 四蛋死亡爆炸半径扩大至单蛋爆炸半径的 2.4 倍
        tier4DeathBlastRadius: 624,    // 260 * 2.4 = 624px（随 NIGHTMARE.skillRange 缩放）
        tier4DeathBlastPlayerCurrentHpPct: 0.85 // 四蛋死亡爆炸伤害等于主角当时血量的 85%
      }
    },
    {
      id: 'sigmanai',
      name: '中立彩蛋·西格玛奶',
      shortName: '西格玛奶',
      tier: 'easter_neutral',
      neutral: true,
      aggroOnHit: true,
      neverDespawn: true,
      spawnTime: 335,       // 05:35
      spawnZoneName: '东南硬汉岩台',
      spawnPos: { x: 4250, y: 3650 },
      radius: 57,           // 体型半径再增大约 +22%（原 47 -> 57）
      bodyScale: 1.46,      // 体型缩放再增大约 +22%（原 1.2 -> 1.46）
      hp: 215000,
      wanderSpeed: 82,
      aggroSpeed: 180,
      fleeSpeed: 180,
      fleeDetectRadius: 285,
      deaggroRadius: 1350,
      damage: 68,
      counterDamage: 68,
      counterType: 'sigma_dash',
      attackCooldown: 3.0,
      chargeSpeed: 475,
      chargeWindup: 0.65,
      chargeDuration: 0.64,
      ringRadius: 205,
      reflectCooldown: 8.5,
      reflectThresholds: [0.75, 0.35],
      reflectDr: 0.75,
      reflectTelegraph: 0.45,
      reflectDuration: 3.0,
      reflect: { pctMaxHp: 0.16, minDmg: 35, maxDmg: 95, icd: 0.42, pierceDrRatio: 0.50 },
      phase2: {
        hpThreshold: 0.50,
        aggroTimeThreshold: 30.0,
        healMaxHpPct: 0.25,
        reflectCooldown: 5.2,
        reflectAuraRadius: 280,
        selfSpeedBonus: 0.28,
        auraSpeedBonus: 0.15,
        auraBuffRefresh: 0.22
      },
      medkitDrops: 3,
      bonusGoldChest: 1,
      freeUpgradeChoices: 1,
      rewardGoldOrbs: 34,
      rewardPurpleOrbs: 18,
      alertSub: '顶级强敌彩蛋「西格玛奶」降临东南岩台！击败必得【暴击+20% & 暴伤+35% & 范围+20%】+ 金箱 + 免费升级！',
      relic: {
        id: 'relic_sigmanai',
        name: '西格玛秘籍',
        icon: '🗿',
        desc: '【西格玛奶顶级祝福】暴击率 +20%，暴击伤害 +35%，全技能范围 +20%',
        badgeText: '🗿 暴击+20%/暴伤+35%/范围+20%',
        bannerSummary: '暴击+20% / 暴伤+35% / 技能范围+20%',
        effects: { critChanceAdd: 0.20, critDamageAdd: 0.35, areaMultAdd: 0.20 }
      }
    }
  ];

  /* ------------------------------------------------------------------------
     【中期核心大 Boss】圣羽奶鸽（击杀前期压轴「奶鸡」后约 02:30~02:40 登场）
     - 一阶段（粘土胖鸽）：高血量不可自动孵化奶蛋 + 羽刃扇射 + 肥鸽俯冲撞击
     - 二阶段（半血圣翼觉醒）：全场剩蛋瞬间孵化为 Q 版篮球鸡仔 + 治疗光圈（单次18%/累计上限50%自疗） + 圣翼裁决
     - 战斗时长锚定约 90 秒，兼顾高燃体验与 7 分钟数值平衡
     ------------------------------------------------------------------------ */
  var MID_BOSS_NAIGE = {
    id: 'naige',
    name: '中期大 Boss：奶鸽',
    shortName: '奶鸽',
    tier: 'mid_apex',
    requireZodiacId: 'rooster',
    spawnTime: 185,           // 03:05（需先击杀「奶鸡」）
    minSpawnTime: 160,        // 02:40（最早登场下限）
    neverDespawn: true,
    radius: 54,
    phase2Radius: 62,
    phase2TransitionDur: 0.55,
    jiAudioPath: './assets/naige-ji.mp3',
    hp: 235000,
    phase2Threshold: 0.5,
    egg: {
      hp: 7000,
      radius: 22,
      maxActive: 8,
      phase1IntervalMin: 4.5,
      phase1IntervalMax: 5.5,
      phase1CountMin: 1,
      phase1CountMax: 2,
      phase2IntervalMin: 1.9,
      phase2IntervalMax: 2.4,
      phase2HatchSec: 3.6
    },
    chick: {
      hp: 13000,
      radius: 20,
      speed: 132,
      contactDamage: 28,
      maxActive: 9,
      keepDist: 245,
      throwRange: 720,
      throwCooldownMin: 2.1,
      throwCooldownMax: 2.7,
      ballSpeed: 440,
      ballDamage: 24,
      ballSlowDuration: 1.5,
      ballSlowFactor: 0.70,
      ballRadius: 10,
      maxConcurrentBalls: 6
    },
    phase1: {
      badge: '一阶段 · 粘土胖鸽',
      speed: 146,
      contactDamage: 40,
      featherCooldown: 3.5,
      featherCount: 4,
      featherSpeed: 325,
      featherDamage: 30,
      diveCooldown: 5.8,
      diveWindup: 0.68,
      diveSpeed: 520,
      diveDuration: 0.72,
      diveDamage: 48,
      diveDamageReduction: 0.50
    },
    phase2: {
      badge: '二阶段 · 圣翼觉醒',
      speed: 168,
      contactDamage: 46,
      featherCooldown: 3.0,
      featherCount: 4,
      featherSpeed: 345,
      featherDamage: 34,
      spiralFeathers: {
        cooldown: 9.5,
        windup: 0.65,
        duration: 2.6,
        arms: 6,
        fireInterval: 0.145,
        rotSpeed: 1.45,
        reverseMid: true,
        nightmarePurple: true,
        speed: 330,
        damage: 26,
        radius: 11
      },
      healCooldown: 12.0,
      healRadius: 290,
      healDuration: 3.8,
      healBossMaxPct: 0.18,      // 单次完整光圈强自疗 18% 最大生命，肉眼可见血条明显回涨
      healBossMaxTotalPct: 0.5,  // 奶鸽累计自疗硬上限：最多回复 50% 最大生命
      healMinionPerSec: 45,
      healChickPerSec: 180,      // 对 Q 版篮球鸡仔高额优先治疗
      ultCooldown: 15.0,
      ultWindup: 0.90,
      ultPillarCount: 10,
      ultPillarRadius: 72,
      ultPillarDamage: 43,
      ultCrossWaveRadius: 380,
      ultCrossWaveDamage: 19,
      nightmarePurple: true
    },
    rewards: {
      goldOrbs: 14,
      purpleOrbs: 14,
      medkitDrops: 3,
      freeUpgradeChoices: 1
    },
    relic: {
      id: 'relic_naige_blessing',
      name: '圣羽庇护',
      icon: '🪽',
      desc: '【奶鸽专属被动】最大生命 +12%（立即回复等量生命），每 7 秒自身漾开圣羽治疗光环回复 3.0% 最大生命',
      badgeText: '🪽 生命+12%/7s圣疗',
      bannerSummary: '最大生命+12% / 每7秒圣羽治疗3.0%',
      effects: {
        maxHpMultAdd: 0.12,
        holyFeatherHalo: true,
        holyFeatherInterval: 7.0,
        holyFeatherHealPct: 0.030,
        holyFeatherRadius: 90
      }
    }
  };

  /* ------------------------------------------------------------------------
     【四阶梯队 · 碾压级存在】终极 Boss：大笑奶蛙（07:00 降临）
     ------------------------------------------------------------------------ */
  var FINAL_BOSS = {
    id: 'naiwa',
    name: '终极 Boss：大笑奶蛙',
    tier: 'final_apex',
    spawnTime: 455,            // 07:35 正式降临（搭配奶龙存活宽限锁，确保先打完奶龙）
    countdownWarningSec: 15,   // 降临前 15 秒触发全屏倒计时预警
    warningStartTime: 440,     // 07:20 触发全屏倒计时预警
    dragonGraceMaxSec: 45,     // 奶龙存活时最多宽限 45 秒再开终战倒计时
    territory: FINAL_BOSS_TERRITORY,
    radius: 96,
    phase2Radius: 112,
    phase2TransitionDur: 0.6,
    finaleLaughAudioPath: 'assets/finale-laugh.mp3',
    WAVE_DAMAGE_MULT: 0.30,    // 全屏/扩散波动技能伤害统一乘以 0.30（削弱 70%）
    hp: 2850000,
    milkArmor: {
      dr: 0.38,
      hpRatio: 0.16,
      minHp: 185000,
      weakDuration: 3.5,
      weakDmgMult: 1.50,
      regenDelay: 18.0
    },
    zodiacAbsorb: {
      dmgPerStack: 0.07,
      spdPerStack: 0.03,
      maxStacks: 12,
      empoweredDragonLength: 1200,
      tier1Stacks: 3,
      tier1CdReduction: 0.08,
      tier1MountDurationBonus: 0.15,
      tier2Stacks: 6,
      tier3Stacks: 10,
      tier3ResonanceEveryRounds: 2,
      p1VanguardHpStep: 0.25,
      p1VanguardCount: 3
    },
    passiveSheepBlock: {
      windowSec: 3.0,
      triggerHpRatio: 0.05,
      cooldown: 19.0,
      shieldDuration: 1.4,
      mirrorCountP1: 2,
      mirrorCountP2: 3,
      mirrorCountP3: 3,
      mirrorEmpoweredBonus: 1,
      mirrorMaxCount: 5
    },
    littleNaiwa: {
      duration: 6.8,
      baseCount: 3,
      empoweredCount: 4,
      radius: 26,
      waveInterval: 1.9,
      waveInitialDelay: 1.4,
      waveChargeTime: 0.45
    },
    phase2Threshold: 0.5,
    rearZodiacInterval: 0.35,
    horseDashSpeed: 612,       // 一/二阶段复刻奶马加速冲刺移速（原 510 提升 +20%）
    trueHorseDashSpeed: 732,   // 三阶段复刻奶马加速冲刺移速（原 610 提升 +20%）
    sprintDamageReduction: 0.60, // 大笑奶蛙马技冲刺期间保留 60% 减伤
    horseDashRageCap: 1.42,      // 马技距离递增狂暴封顶 1.42x
    horseHoofFireDuration: 3.8,  // 吸魂强化马技紫炎蹄印火带持续 3.8s
    sheepWaveCdReduce: 4.5,      // 主动奶羊波为被动奶羊格挡缩减 4.5s 内置 CD
    phase1: {
      badge: '一阶段 · 十二生肖合击',
      forcePhase2Time: 50.0,
      speed: 152,
      contactDamage: 66,
      concurrentCooldown: 2.25,   // 并发调度器周期（每轮同时释放 2 个不同技能）
      concurrentCount: 2,
      laughWaveCooldown: 3.6,
      laughWaveSpeed: 335,
      laughWaveMaxRadius: 1220,
      laughWaveDamage: 17,        // 波动降伤 ~70%（原 56）
      bellyBounceCooldown: 5.4,
      bellyBounceSpeed: 515,
      bellyBounceCount: 2,
      bellyBounceRadius: 210,
      bellyBounceDamage: 66,
      acidRainCooldown: 4.1,
      acidRainCount: 7,
      acidRadius: 82,
      acidWindup: 0.94,
      acidPoolDuration: 5.2,
      acidDamage: 62,
      jumpSlamCooldown: 5.8,
      jumpSlamRadius: 170,
      jumpWindup: 0.90,
      jumpDamage: 72,
      summonCooldown: 8.0,
      summonCount: 5
    },
    phase2: {
      badge: '二阶段 · 生肖列队狂笑',
      laughSpeedBonus: 0.55,
      laughSpeedDuration: 3.2,
      speed: 192,
      contactDamage: 82,
      concurrentCooldown: 1.65,   // 二阶段高频并发调度（每轮同时释放 2~3 个不同技能）
      concurrentMin: 2,
      concurrentMax: 3,
      laughWaveCooldown: 2.5,
      laughWaveBurstCount: 2,
      laughWaveSpeed: 395,
      laughWaveMaxRadius: 1520,
      laughWaveDamage: 20,        // 波动降伤 ~70%（原 68）
      acidRainCooldown: 3.0,
      acidRainCount: 10,
      acidRadius: 92,
      acidWindup: 0.80,
      acidPoolDuration: 5.8,
      acidDamage: 68,
      vortexCooldown: 7.0,
      vortexDuration: 2.4,
      vortexRadius: 560,
      vortexPullStrength: 195,
      jumpSlamCooldown: 4.2,
      jumpSlamRadius: 205,
      jumpWindup: 0.78,
      jumpDamage: 86,
      summonCooldown: 5.2,
      summonCount: 8,
      rageGainPerSec: 12,
      rageGainOnHit: 0.45,
      crazyLaughDuration: 5.5,
      crazyLaughSpeedMult: 1.60,
      crazyLaughPulseInterval: 0.80,
      crazyLaughWaveRadius: 195
    },
    trueForm: {
      badge: '真·完全体 · 狂暴音波',
      hp: 2450000,
      nightmareAcidStarCount: 6,
      nightmareAcidStarSpeed: 245,
      nightmareAcidStarDamage: 38,
      radius: 118,
      speed: 158,
      contactDamage: 72,
      fakeDeathDuration: 10.0,
      glitchStartSec: 8.0,
      fakeCelebrateDuration: 8.0,
      stanceDuration: 2.65,
      stanceRiseDuration: 0.45,
      stanceLeftStart: 0.45,
      stanceLeftDuration: 0.85,
      stanceRightStart: 1.30,
      stanceRightDuration: 0.85,
      stanceBellyDuration: 0.50,
      rageWaveIntervalMin: 2.2,
      rageWaveIntervalMax: 2.8,
      rageWaveRadius: 390,
      rageWaveSpeed: 340,
      rageWaveDamage: 14,
      frenzyDuration: 6.0,
      frenzySpeedMult: 1.30,
      frenzyFreqMult: 1.30,
      frenzyDmgMult: 1.20,
      frenzyScale: 1.12,
      zodiacLaughBurstDuration: 3.2,
      zodiacLaughBurstBonus: 0.55,
      fullFusionRamp: {
        interval: 10.0,
        maxStacks: 6,
        cdReductionPerStack: 0.05,
        laughSpeedBonusPerStack: 0.04,
        laughDurationBonusPerStack: 0.6
      },
      dragonBreath: { length: 924, width: 34, damage: 52, slowFactor: 0.28, slowDuration: 1.2 },
      medkitRateMult: 3.5,
      summonCooldown: 7,
      summonFuse: 7.5,
      summonWindup: 0.85,
      summonBlastDamage: 40,
      summonBlastRadius: 119,
      comboCooldown: 3.4,
      jumpThreshold: 440,
      jumpCooldown: 4.8,
      jumpWindup: 0.42,
      jumpDuration: 0.64,
      jumpRadius: 174,
      jumpDamage: 58,
      fusionHeal: 0.16,
      fusionGrowth: 0.18,
      palmDashCooldown: 5.5,
      palmDashSpeed: 490,
      palmDashDamage: 54,
      laughBarrageCooldown: 3.4
    },
    candy: {
      interval: 7.5,
      maxActive: 2,
      minDist: 150,
      maxDist: 370,
      instantHeal: 0.22,
      healPerSecond: 0.06,
      speedBoost: 0.45,
      buffDuration: 4.0
    }
  };

  var DYNAMIC_PACING = {
    minGapToCompress: 15,
    compressedGap: 14,
    earlyCompressedGap: 7,
    lateBossSoftTimeout: 50,
    stallExpPenaltyDelay: 35,
    stallMinionExpMult: 0.20,
    fullClearPrepBonus: { expPerSec: 16, maxGoldOrbs: 5, maxPurpleOrbs: 6 },
    finalPrepDuration: 25,
    finalPrepElites: 6,
    finalPrepMedkits: 2
  };

  /* ------------------------------------------------------------------------
     【真结局召唤兄弟 Boss】牛来 & 袋鼠（中期大 Boss 规格，75~110s 三兄弟决战校准）
     ------------------------------------------------------------------------ */
  var BROTHER_BOSSES = {
    niulai: {
      id: 'niulai',
      name: '兄弟 Boss：牛来',
      shortName: '牛来',
      icon: '🐂',
      radius: 62,
      hp: 1200000,
      nightmarePurple: true,
      speed: 214,
      contactDamage: 46,
      chargeCooldown: 4.1,
      chargeWindup: 0.58,
      chargeSpeed: 640,
      chargeTurnRate: 1.85,
      chargeDuration: 0.78,
      chargeDamage: 56,
      mudSlowFactor: 0.48,
      mudSlowDuration: 2.2,
      slamCooldown: 7.4,
      slamWindup: 0.72,
      slamWaves: 4,
      slamMaxRadius: 290,
      slamDamage: 24,
      roarCooldown: 8.6,
      roarRadius: 190,
      roarProjCount: 6,
      roarProjSpeed: 255,
      roarProjDamage: 34,
      rewards: {
        medkitDrops: 2,
        goldOrbs: 10,
        freeUpgradeChoices: 1
      }
    },
    daishu: {
      id: 'daishu',
      name: '兄弟 Boss：袋鼠',
      shortName: '袋鼠',
      icon: '🦘',
      radius: 56,
      hp: 1100000,
      nightmarePurple: true,
      speed: 162,
      contactDamage: 40,
      sonicCooldown: 8.0,
      sonicWindup: 0.45,
      sonicSpeed: 980,
      sonicDamage: 15,
      sonicRadius: 16,
      sonicCastRange: 1400,
      sonicRange: 1680,
      sonicInvertDuration: 1.5,
      slowFactor: 0.62,
      slowDuration: 1.7,
      homing: true,
      sonicHoming: true,
      sonicHomingTurnRate: 2.8,
      hopCooldown: 6.6,
      hopWindup: 0.60,
      hopCount: 4,
      hopDuration: 0.56,
      hopFrenzyDuration: 0.44,
      hopHeight: 135,
      hopLandingRadius: 112,
      hopDamage: 32,
      hopFrenzyPuffCount: 5,
      hopFrenzyPuffSpeed: 235,
      hopFrenzyPuffDamage: 22,
      tailCooldown: 7.0,
      tailWindup: 0.52,
      tailRange: 175,
      tailBladeSpeed: 330,
      tailBladeDamage: 34,
      bellySlideCooldown: 6.2,
      bellySlideWindup: 0.48,
      bellySlideSpeed: 440,
      bellySlideDur: 0.46,
      bellySlideDamage: 38,
      bellyRecoveryDur: 0.38,
      rewards: {
        medkitDrops: 2,
        goldOrbs: 10,
        freeUpgradeChoices: 1
      }
    }
  };

  /* ------------------------------------------------------------------------
     【隐藏禁忌终极 Boss】奶虫（三阶段三兄弟全灭 8 秒后从东北巨洞钻出）
     - 定位：遮天蔽日的隐藏禁忌终极存在（全面 1.5 倍强化 + 2 大硬核新技能 + 小奶毒虫潮）
     - 血量：2,340,000（原 1,560,000 × 1.5），全技能/接触伤害同步提升至 1.5 倍
     - 体型：头部基准半径 102px（68 × 1.5）+ 13 节平滑递减身体（总计 14 节，1.5 倍粗、2 倍长）
     - AI：高速大惯性乱撞不锁头 + 3~4 技能高并发 + 9 大原创技能 + 18s 终局强化中立召唤 + 1.45s 小奶毒虫
     ------------------------------------------------------------------------ */
  var NAICHONG = {
    id: 'naichong',
    name: '禁忌终极 Boss：奶虫',
    shortName: '奶虫',
    tier: 'forbidden_apex',
    badgeNormal: '禁忌降临 · 遮天巨虫',
    badgeFrenzy: '狂乱暴走 · 触角超载',

    // 血量与体型（14 节多段链式巨型身躯：1.5 倍粗、2 倍长）
    hp: 5500000,                  // 噩梦版奶虫一阶段增强（原 4,680,000 → 5,500,000）
    frenzyThreshold: 0.50,
    radius: 102,                  // 头部基准半径（68 × 1.5）
    headRadius: 102,
    segmentCount: 14,             // 1 头 + 13 节平滑递减身躯（原 7 节扩展至 14 节）
    segmentRadii: [102, 98, 94, 90, 86, 82, 78, 74, 70, 66, 61, 56, 51, 45],
    segmentSpacing: [94, 90, 86, 82, 78, 74, 70, 66, 62, 58, 54, 49, 44],
    legPairs: 12,                 // 对应巨型 14 节身躯的 12 对（二十四足）

    // 触发与钻出演出时间轴（延迟再晚 4 秒：6.0s 裂开、8.0s 钻出）
    preludeDuration: 8.0,         // 三兄弟全灭后喘息时间（原 4.0s -> 8.0s）
    burrowCrackAt: 6.0,           // 6.0s 时东北巨洞开始开裂
    emergeDuration: 2.6,          // 2.6s 逐节钻出动画（霸体免疫偷刀，适配 14 节巨躯）
    preludeCandies: 1,
    preludeMedkits: 2,

    // 高速乱撞不锁头移动参数（接触伤害统一 ×1.5）
    speed: 260,
    frenzySpeed: 300,
    contactDamage: 114,           // 76 × 1.5
    frenzyContactDamage: 132,     // 88 × 1.5
    turnRate: 2.35,               // 大惯性弧线转向（弧度/秒）
    frenzyTurnRate: 2.75,
    slitherFreq: 3.8,             // 正弦蛇形摆动频率
    slitherAmp: 0.50,             // 正弦蛇形摆动幅度（弧度）
    overshootMin: 150,            // 围绕主角随机偏移/过冲最小半径
    overshootMax: 280,            // 围绕主角随机偏移/过冲最大半径
    retargetMin: 1.05,
    retargetMax: 1.85,
    wallBounceShake: 5.5,

    // 多槽并发调度器参数（常态 3 并发，半血狂乱 3~4 并发）
    concurrentNormal: 4,
    concurrentFrenzyMin: 5,
    concurrentFrenzyMax: 5,
    schedulerTick: 0.35,
    staggerGap: 0.32,             // 并发起手错峰间隔，避免同帧预警重叠
    multiSegmentWindow: 0.075,    // 高频防同帧多节叠加瞬秒保护窗口

    abyss: {
      transitionDuration: 2.6,
      hpMultiplier: 1.32,
      radiusGrowth: 0.16,
      growthDuration: 0.8,
      speedMultiplier: 1.09,
      summonInterval: 10.5,
      maxSummons: 3,
      wormInterval: 1.0,
      maxWorms: 18,
      overloadHpRatio: 0.35,
      overloadMaxWorms: 22
    },

    // 顽固奶皮护甲与克制版深渊噬魂配置
    milkArmor: {
      dr: 0.38,
      hpRatio: 0.11,
      minHp: 380000,
      weakDuration: 3.5,
      weakDmgMult: 1.50,
      regenDelay: 18.0
    },
    abyssSoul: {
      wormsPerCharge: 5,
      maxCharges: 2,
      empowerCd: 6.0,
      baseDmgBonus: 0.15,
      stackDmgBonus: 0.03,
      maxStacks: 8
    },

    // 终局强化版中立彩蛋 + 圣光奶鸽召唤配置
    summons: {
      pool: ['dounai', 'naidan', 'naicha', 'naishi', 'sigma_nai', 'naige'],
      firstDelay: 8.5,
      interval: 18.0,             // 每 18 秒召唤 1 只
      naigeGuaranteeSec: 24.0,    // 开战 24 秒内保底圣光召唤 1 次奶鸽，后续可多次复出
      maxActive: 2,               // 场上最多同时存在 2 只防卡顿
      medkitDropCount: 1,         // 击杀直接掉落 1 个急救血包（不给永久 Buff）
      candyDropChance: 0.28,      // 小概率额外掉 1 颗奶糖
      scaling: {
        dounai:    { hpMult: 6.20, dmgMult: 1.35, speedMult: 1.12 }, // ~162,750 HP
        naidan:    { hpMult: 1.17, dmgMult: 1.25, speedMult: 1.10 }, // 165,000 × 1.17 ≈ 193,050 HP，二蛋 ~386k，四蛋上限 ~1.35M
        naicha:    { hpMult: 3.80, dmgMult: 1.32, speedMult: 1.12 }, // 190,000 HP
        naishi:    { hpMult: 1.35, dmgMult: 1.12, speedMult: 1.08 }, // ~209,250 HP
        sigma_nai: { hpMult: 1.12, dmgMult: 1.12, speedMult: 1.08 }, // ~240,800 HP
        naige:     { hp: 240000, dmgMult: 1.32, speedMult: 1.15, dropCandies: 1, dropMedkits: 1 }
      }
    },

    // 小奶毒虫（poison_worm）持续刷新配置（比奶鸽刷蛋更快）
    poisonWorm: {
      id: 'poison_worm',
      name: '小奶毒虫',
      spawnInterval: 1.45,        // 持续刷新间隔 1.45s
      frenzySpawnInterval: 1.25,
      maxActive: 12,              // 场上软上限 12 只防卡死
      hp: 1650,                   // 偏小怪血量，便于清杂同时保持威胁
      radius: 17,
      segmentCount: 4,            // 4 节迷你毒虫造型
      segmentRadii: [17, 14, 11, 8],
      speed: 205,                 // 较快移速
      damage: 42,
      knockbackResist: 0.35,
      dashCooldown: 4.2,          // 削弱版短蓄力冲刺冷却
      dashWindup: 0.50,           // 短蓄力 0.50s
      dashDuration: 0.45,         // 短暂冲刺时长
      dashSpeed: 460,             // 冲刺速度
      dashInvincible: true,       // 冲刺期间短暂无敌
      dashReflect: false,         // 无反伤
      deathPoolRadius: 68,        // 死亡在原地留下小半径减速毒滩（68px）
      deathPoolSlow: 0.35,        // 减速 35%
      deathPoolSlowFactor: 0.65,
      deathPoolDuration: 2.2,     // 减速持续 2.2s
      deathPoolDamagePerSec: 18,
      maxActivePools: 14
    },

    // 9 大奶虫专属原创技能参数（全部旧技能伤害统一 ×1.5 + 新增 2 个硬核技能）
    skills: {
      // 1. 触角高压电网
      antenna_grid: {
        cooldown: 6.8,
        frenzyCooldown: 5.4,
        warnDuration: 0.75,
        activeDuration: 2.35,
        beamCountNormal: 3,
        beamCountFrenzy: 4,
        beamLength: 1080,
        beamWidth: 22,
        rotSpeed: 0.36,
        frenzyRotSpeed: 0.48,
        damage: 78,               // 52 × 1.5
        tickInterval: 0.36,
        maxActiveBeams: 8
      },
      // 2. 十二足踏地波
      leg_stomp_wave: {
        cooldown: 6.2,
        frenzyCooldown: 4.9,
        segmentInterval: 0.15,
        waveRadius: 158,
        waveSpeed: 295,
        damage: 60,               // 40 × 1.5
        thickness: 12
      },
      // 3. 巨尾横扫
      tail_sweep: {
        cooldown: 5.6,
        frenzyCooldown: 4.5,
        warnDuration: 0.58,
        arcDeg: 160,
        bladeCountNormal: 5,
        bladeCountFrenzy: 6,
        bladeSpeed: 470,
        bladeDamage: 75,          // 50 × 1.5
        bladeRadius: 16,
        bladeLife: 2.1
      },
      // 4. 奶丝粘液网
      milk_web: {
        cooldown: 6.6,
        frenzyCooldown: 5.4,
        globCount: 3,
        leadTime: 0.52,
        spread: 118,
        flightSpeed: 540,
        arcHeight: 82,
        impactDamage: 45,         // 30 × 1.5
        webRadius: 96,
        webDuration: 7.0,
        slowDuration: 0.40,
        slowFactor: 0.55,         // 踩入减速 -45%
        rootDuration: 1.0,
        rootImmunity: 3.8,
        pullStrength: 62,         // 轻微粘滞拉拽
        maxActiveWebs: 9
      },
      // 5. 钻地乱窜突袭
      burrow_rush: {
        cooldown: 13.0,
        frenzyCooldown: 10.5,
        diveDuration: 0.65,
        undergroundDuration: 2.0,
        emergeWarnDuration: 0.48,
        undergroundSpeed: 455,
        frenzyUndergroundSpeed: 515,
        trailInterval: 0.11,
        trailLife: 0.95,
        eruptRadius: 124,
        eruptDamage: 87,          // 58 × 1.5
        eruptProjNormal: 10,
        eruptProjFrenzy: 12,
        eruptProjSpeed: 365,
        eruptProjDamage: 69,      // 46 × 1.5
        eruptProjRadius: 10
      },
      // 6. 蜕壳延迟地雷
      molt_mine: {
        cooldown: 7.2,
        frenzyCooldown: 5.8,
        mineCountNormal: 4,
        mineCountFrenzy: 5,
        dropInterval: 0.30,
        armDelay: 0.45,
        fuseDuration: 3.2,
        triggerRadius: 64,
        mineRadius: 24,
        crossLength: 235,
        crossWidth: 44,
        damage: 81,               // 54 × 1.5
        blastVisualDuration: 0.45,
        maxActiveMines: 12
      },
      // 7. 触角乱流漩涡
      chaos_vortex: {
        cooldown: 9.2,
        frenzyCooldown: 7.6,
        count: 2,
        duration: 5.5,
        radius: 265,
        spawnMinDist: 165,
        spawnMaxDist: 340,
        attractStrength: 215,
        repelStrength: 205,
        coreRadius: 48,
        coreDamage: 51,           // 34 × 1.5
        tickInterval: 0.52,
        maxActiveVortices: 4
      },
      // 8. 无敌反伤冲锋（硬核新技 1：短蓄力 0.7s 后极高速冲锋，途中完全无敌并按西格玛规则反伤）
      carapace_reflect_dash: {
        cooldown: 10.8,
        frenzyCooldown: 8.6,
        windupDuration: 0.7,
        dashDuration: 1.05,
        dashSpeed: 920,
        frenzyDashSpeed: 1040,
        turnRate: 1.35,
        damage: 138,
        invincible: true,
        reflectDamage: true,
        reflect: { pctMaxHp: 0.21, minDmg: 45, maxDmg: 80, icd: 0.32, pierceDrRatio: 0.50 }
      },
      // 9. 绝境缩圈·毒牙合围（硬核新技 2：大半径刷出带 2 个狭小缺口的毒牙光球环高速向心收缩）
      shrinking_fang_cage: {
        cooldown: 12.2,
        frenzyCooldown: 9.8,
        warnDuration: 0.72,
        startRadius: 420,
        minRadius: 55,
        shrinkSpeed: 215,
        frenzyShrinkSpeed: 255,
        orbCount: 14,
        gapCount: 2,
        gapWidthDeg: 40,
        orbRadius: 13,
        damage: 84,
        rotSpeed: 0.28,
        frenzyRotSpeed: 0.42,
        duration: 2.8
      },
      // 10. 深渊裂隙·猩瞳十字裁决（仅深渊二阶段释放）
      abyss_rift: {
        onlyAbyssPhase: true,      // 仅深渊二阶段释放
        cooldown: 14.5,            // 经 nightmare cooldown 0.76x 后 11.0s，满坡度约 5.6s
        frenzyCooldown: 12.2,      // 经 0.76x 后 9.27s，满坡度约 4.7s
        riftCount: 5,              // 环布 5 道深渊裂隙（留清晰走位扇区）
        spawnDistMin: 180,
        spawnDistMax: 340,
        warnDuration: 1.05,        // 猩红竖瞳凝视预警 1.05s（下限 0.62s）
        activeDuration: 1.35,      // 十字紫电光束持续 1.35s
        crossLength: 620,          // 经 nightmare range 1.25x 后约 775px
        crossWidth: 28,            // 经 nightmare range 1.25x 后约 35px
        damage: 96,                // 裂隙光束单跳伤害（走轨道 2 isBeam: true，可被糖衣格挡 1 次）
        tickInterval: 0.34,
        orbCount: 5,               // 光束爆发瞬间向斜向迸射 5 颗慢速紫星弹
        orbSpeed: 235,
        orbDamage: 48,
        orbRadius: 10              // 经 1.25x 后 12.5px
      },
      // 11. 猩瞳·天罚落雷阵（仅深渊二阶段：3 波追击落雷收束，每波留缺口）
      abyss_judgement: {
        onlyAbyssPhase: true,
        cooldown: 16.5,            // 经 0.76x 后 12.5s，满坡度约 6.4s
        frenzyCooldown: 14.0,      // 经 0.76x 后 10.6s，满坡度约 5.4s
        waveCounts: [3, 4, 5],
        waveInterval: 0.58,
        warnDuration: 1.05,        // 实际预警下限 0.72s，确保基础移速也能切出圈外
        radius: 68,                // 经 nightmare range 1.25x 后 85px（直径 170px）
        damage: 108,
        poolDuration: 2.0,
        poolDamage: 32,
        orbCount: 3,               // 每雷迸射 3 颗紫星，保留穿插通道
        orbSpeed: 215,
        orbDamage: 44,
        orbRadius: 9               // 经 1.25x 后 11.25px
      },
      // 12. 深渊日食·万瞳星陨（仅深渊二阶段：头/中/尾错拍震波 + 留缝双环紫星 + 收缩毒牙笼）
      abyss_eclipse: {
        onlyAbyssPhase: true,
        cooldown: 19.5,            // 经 0.76x 后 14.8s，满坡度约 7.6s
        frenzyCooldown: 16.8,      // 经 0.76x 后 12.8s，满坡度约 6.5s
        warnDuration: 1.25,        // 实际预警下限 0.82s
        waveDamage: 44,
        waveSpeeds: [340, 300, 260],
        orbRingCount: 12,
        orbSpeed: 255,
        orbDamage: 50,
        orbRadius: 10,             // 经 1.25x 后 12.5px
        cageDelay: 1.35,
        cageStartRadius: 380,
        cageMinRadius: 58,
        cageGapWidthDeg: 46,
        cageDamage: 88
      }
    },

    // 奶虫战持续补给配置（奶糖 + 急救血包）
    candy: {
      interval: 7.0,
      maxActive: 2,
      minDist: 160,
      maxDist: 380,
      instantHeal: 0.22,
      healPerSecond: 0.06,
      speedBoost: 0.45,
      buffDuration: 4.0
    },
    medkitRateMult: 4.0,
    medkitMaxActive: 16
  };

  /* ------------------------------------------------------------------------
     6 种 Q 版软萌/美食奶蛙风主动武器（保留兼容 ID，Lv.1 独立可用，上限调整为 13 级）
     ------------------------------------------------------------------------ */
  var ACTIVE_SKILLS = [
    {
      id: 'orbit_blade',
      name: '护体小汤圆',
      icon: '⚪',
      category: 'active',
      kindLabel: '主动 · 环绕糯米球',
      shortTag: '环绕防身·稳健割草',
      color: '#fde68a',
      maxLevel: 13,
      levels: [
        { count: 2, damage: 24, radius: 84,  rotSpeed: 3.3, bladeSize: 22, desc: '召唤 2 颗带萌眼高光的 Q 弹小汤圆环绕奶蛙，稳定撞击贴身敌人并割草。' },
        { count: 3, damage: 32, radius: 92,  rotSpeed: 3.7, bladeSize: 24, desc: '汤圆增至 3 颗，转速与撞击伤害提升，形成饱满甜糯护盾圈。' },
        { count: 4, damage: 42, radius: 100, rotSpeed: 4.1, bladeSize: 26, desc: '汤圆增至 4 颗，密集奶香拖尾护体撞飞围攻怪物。' },
        { count: 5, damage: 54, radius: 108, rotSpeed: 4.6, bladeSize: 28, desc: '汤圆增至 5 颗，撞击伤害与击退力同步跃升。' },
        { count: 6, damage: 70, radius: 116, rotSpeed: 5.1, bladeSize: 30, desc: '【5级突破】6 颗大汤圆高速狂旋，全向护体毫无死角！' }
      ]
    },
    {
      id: 'gale_slash',
      name: '巨无霸棒棒糖挥拍',
      icon: '🍭',
      category: 'active',
      kindLabel: '主动 · 糖果近战横扫',
      shortTag: '宽幅扇扫·强力击退',
      color: '#f472b6',
      maxLevel: 13,
      levels: [
        { slashes: 1, damage: 44,  cooldown: 1.05, range: 124, arcDeg: 135, slashInterval: 0.13,  knockback: 235, cutGrass: true, desc: '挥舞巨无霸糖果棒棒糖拍出粉嫩弧光大扇面，高伤近战横扫并强力击退。' },
        { slashes: 2, damage: 56,  cooldown: 0.96, range: 138, arcDeg: 150, slashInterval: 0.12,  knockback: 275, cutGrass: true, desc: '升级为正反 2 连拍击，糖果扇面更大、挥拍速度更快。' },
        { slashes: 2, damage: 72,  cooldown: 0.88, range: 154, arcDeg: 170, slashInterval: 0.11,  knockback: 315, cutGrass: true, desc: '2 连拍范围扩张至 170°，一拍扫倒整片高草与虫群。' },
        { slashes: 3, damage: 94,  cooldown: 0.78, range: 172, arcDeg: 190, slashInterval: 0.095, knockback: 365, cutGrass: true, desc: '极速 3 连糖果重拍（覆盖前后），星芒四溅手感极佳。' },
        { slashes: 4, damage: 122, cooldown: 0.68, range: 194, arcDeg: 225, slashInterval: 0.08,  knockback: 420, cutGrass: true, desc: '【5级突破】极速 4 连糖果风暴拍击，近战割草核心！' }
      ]
    },
    {
      id: 'flame_ring',
      name: '滚烫芝士泡',
      icon: '🧀',
      category: 'active',
      kindLabel: '主动 · 冒泡熔岩环',
      shortTag: '贴身融化·拉丝足迹',
      color: '#fb923c',
      maxLevel: 13,
      levels: [
        { radius: 102, damage: 17, tick: 0.40, knockback: 22, desc: '周身涌起咕嘟冒泡的拉丝芝士泡，并在移动身后留下滚烫芝士烫伤地面。' },
        { radius: 118, damage: 24, tick: 0.36, knockback: 26, desc: '芝士熔岩圈半径扩大至 118，气泡炸裂频率与伤害提高。' },
        { radius: 136, damage: 33, tick: 0.32, knockback: 32, desc: '拉丝芝士更加浓稠滚烫，贴身小怪瞬间融化并被温和推开。' },
        { radius: 156, damage: 44, tick: 0.28, knockback: 38, desc: '超大范围暖橘芝士熔池，跑图走过之处寸草不生。' },
        { radius: 178, damage: 58, tick: 0.24, knockback: 45, desc: '【5级突破】高频沸腾芝士风暴，构筑超舒适近身融怪禁区！' }
      ]
    },
    {
      id: 'blizzard',
      name: 'QQ 弹力珍珠',
      icon: '🧋',
      category: 'utility',
      kindLabel: '主动 · 弹射黑糖珍珠',
      shortTag: '弹壁撞怪·冰沙减速',
      color: '#a16207',
      maxLevel: 13,
      levels: [
        { count: 1, damage: 20, orbDamage: 26, orbCount: 1, radius: 106, duration: 2.8, cooldown: 3.3, slow: 0.32, desc: '发射 Q 弹挤压变形的黑糖珍珠在视野内疯狂弹射，并唤起冰沙奶茶区减速 32%。' },
        { count: 2, damage: 24, orbDamage: 30, orbCount: 2, radius: 118, duration: 3.0, cooldown: 3.0, slow: 0.38, desc: '黑糖珍珠增至 2 颗同时弹射，伴随 2 团奶茶冰沙稳健控场。' },
        { count: 2, damage: 29, orbDamage: 36, orbCount: 2, radius: 130, duration: 3.3, cooldown: 2.7, slow: 0.44, desc: '珍珠体积与弹跳伤害上升，冰沙减速升至 44%。' },
        { count: 3, damage: 34, orbDamage: 42, orbCount: 3, radius: 142, duration: 3.6, cooldown: 2.4, slow: 0.50, desc: '3 颗 QQ 珍珠满屏碰撞回弹，拉扯风筝空间极大！' },
        { count: 4, damage: 38, orbDamage: 48, orbCount: 4, radius: 154, duration: 4.0, cooldown: 2.1, slow: 0.56, desc: '【5级突破】4 颗爆浆珍珠弹射清屏 + 冰沙全控场！' }
      ]
    },
    {
      id: 'thunder_strike',
      name: '奶云小闪电',
      icon: '⛈️',
      category: 'active',
      kindLabel: '主动 · 萌云天雷爆发',
      shortTag: '锁敌直劈·高爆对单',
      color: '#facc15',
      maxLevel: 13,
      levels: [
        { strikes: 2, damage: 52,  aoeRadius: 60, cooldown: 1.75, desc: '怪物头顶鼓起 Q 版小乌云，瞬间劈下 2 道明黄可爱小闪电并炸出火花。' },
        { strikes: 3, damage: 68,  aoeRadius: 68, cooldown: 1.60, desc: '奶云小闪电增至 3 道，优先轰炸高威胁 Boss 目标。' },
        { strikes: 4, damage: 90,  aoeRadius: 76, cooldown: 1.45, desc: '4 朵奶云齐鸣落雷，电爆范围进一步扩张。' },
        { strikes: 5, damage: 118, aoeRadius: 84, cooldown: 1.30, desc: '5 道萌云闪电连环天降，单目标与小范围清杂双修。' },
        { strikes: 6, damage: 156, aoeRadius: 94, cooldown: 1.15, desc: '【5级突破】6 朵暴躁奶云轰炸全场，讨伐 Boss 爆发利器！' }
      ]
    },
    {
      id: 'boomerang',
      name: 'Q 弹爆打年糕',
      icon: '🍡',
      category: 'active',
      kindLabel: '主动 · 弹软烤年糕回旋',
      shortTag: '穿透折返·双段砸击',
      color: '#fef08a',
      maxLevel: 13,
      levels: [
        { count: 1, damage: 38, cooldown: 1.40, speed: 410, size: 22, maxDist: 295, desc: '向最近敌人掷出胖乎乎的微焦烤年糕，穿透往返双段砸击并爆出米香星星。' },
        { count: 2, damage: 50, cooldown: 1.30, speed: 430, size: 24, maxDist: 325, desc: '双份烤年糕齐飞，Q 弹回旋射程更远、双段打击超解压。' },
        { count: 3, damage: 64, cooldown: 1.20, speed: 450, size: 26, maxDist: 355, desc: '扇形抛出 3 块大年糕，来回清扫整片敌群与高草。' },
        { count: 4, damage: 82, cooldown: 1.10, speed: 470, size: 29, maxDist: 385, desc: '4 块爆打年糕高速飞旋，压扁反弹音效与手感情怀拉满。' },
        { count: 5, damage: 106, cooldown: 0.98, speed: 495, size: 32, maxDist: 420, desc: '【5级突破】5 块巨型香烤年糕往返绞杀，中距离清场王者！' }
      ]
    }
  ];

  /* ------------------------------------------------------------------------
     6 种防御与辅助被动技能（上限统一调整为 7 级，1~5 级为主档，6~7 级动态成长）
     ------------------------------------------------------------------------ */
  var PASSIVE_SKILLS = [
    {
      id: 'vitality',
      name: '奶娃棉花糖体魄',
      icon: '❤️',
      category: 'passive',
      kindLabel: '被动 · 生命与恢复',
      maxLevel: 7,
      levels: [
        { maxHpAdd: 27,  regenAdd: 0.75, instantHeal: 14, desc: '最大生命 +27，每秒回血 +0.75，立刻回复 14 点生命。' },
        { maxHpAdd: 55,  regenAdd: 1.50, instantHeal: 28, desc: '累计最大生命 +55，每秒回血 +1.5，立刻回复 28 点生命。' },
        { maxHpAdd: 83,  regenAdd: 2.25, instantHeal: 42, desc: '累计最大生命 +83，每秒回血 +2.25，立刻回复 42 点生命。' },
        { maxHpAdd: 111, regenAdd: 3.05, instantHeal: 56, desc: '累计最大生命 +111，每秒回血 +3.05，立刻回复 56 点生命。' },
        { maxHpAdd: 139, regenAdd: 3.85, instantHeal: 70, desc: '【5级突破】累计最大生命 +139，每秒回血 +3.85，立刻回复 70 点生命。' },
        { maxHpAdd: 167, regenAdd: 4.65, instantHeal: 85, desc: '累计最大生命 +167，每秒回血 +4.65，立刻回复 85 点生命。' },
        { maxHpAdd: 195, regenAdd: 5.50, instantHeal: 100, capstoneApplied: true, desc: '【满级突破】累计最大生命 +195，每秒回血 +5.5，立刻回复 100 点生命。' }
      ]
    },
    {
      id: 'swiftness',
      name: '轻盈蛙跳步',
      icon: '👟',
      category: 'utility',
      kindLabel: '被动 · 移速拉扯',
      maxLevel: 7,
      levels: [
        { speedMult: 0.10, desc: '移动速度 +10%，走位躲避生肖冲锋更从容。' },
        { speedMult: 0.20, desc: '累计移动速度 +20%，有效拉扯奶兔与奶马追击。' },
        { speedMult: 0.30, desc: '累计移动速度 +30%，应对中立彩蛋反击更具腾挪空间。' },
        { speedMult: 0.40, desc: '累计移动速度 +40%，躲避大笑奶蛙二阶段并发技能关键被动。' },
        { speedMult: 0.50, desc: '【5级突破】累计移动速度 +50%，灵动走位风筝核心！' }
      ]
    },
    {
      id: 'might',
      name: '加倍炼乳火力',
      icon: '💪',
      category: 'active',
      kindLabel: '被动 · 全局增伤',
      maxLevel: 7,
      levels: [
        { damageMult: 0.15, desc: '所有美食武器伤害 +15%。' },
        { damageMult: 0.30, desc: '累计所有武器伤害 +30%。' },
        { damageMult: 0.46, desc: '累计所有武器伤害 +46%。' },
        { damageMult: 0.64, desc: '累计所有武器伤害 +64%。' },
        { damageMult: 0.85, desc: '【5级突破】累计所有武器伤害 +85%，速破高血 Boss 必备！' }
      ]
    },
    {
      id: 'haste',
      name: '气泡加速施法',
      icon: '⏱️',
      category: 'utility',
      kindLabel: '被动 · 冷却缩减',
      maxLevel: 7,
      levels: [
        { cooldownReduce: 0.08, desc: '所有主动技能冷却 -8%（小汤圆转速与棒棒糖挥拍攻速同步提升）。' },
        { cooldownReduce: 0.16, desc: '累计技能冷却 -16%，斩击与珍珠弹射更紧凑。' },
        { cooldownReduce: 0.24, desc: '累计技能冷却 -24%，闪电、年糕与珍珠高频轮转。' },
        { cooldownReduce: 0.32, desc: '累计技能冷却 -32%，高强度输出循环成型。' },
        { cooldownReduce: 0.40, desc: '【5级突破】累计技能冷却 -40%，美食弹幕倾泻不止！' }
      ]
    },
    {
      id: 'magnet',
      name: '奶香吸铁石',
      icon: '🧲',
      category: 'passive',
      kindLabel: '被动 · 拾取范围',
      maxLevel: 4,
      levels: [
        { pickupMult: 0.78, desc: '经验球与血包吸附范围 +78%。' },
        { pickupMult: 1.56, desc: '累计吸附范围 +156%。' },
        { pickupMult: 2.34, desc: '累计吸附范围 +234%。' },
        { pickupMult: 3.12, capstoneApplied: true, desc: '【满级】累计吸附范围 +312%，吸收奶糖时获得 1 秒「糖衣格挡」（精准抵挡 1 次飞行物、毒气弹或激光/龙息伤害，不附带无敌帧）！' }
      ]
    },
    {
      id: 'wisdom',
      name: '小吃货经验簿',
      icon: '📘',
      category: 'passive',
      kindLabel: '被动 · 经验成长',
      maxLevel: 4,
      levels: [
        { expMult: 0.25, desc: '所有途径获取的经验值 +25%，加快冲破技能成长上限。' },
        { expMult: 0.55, desc: '累计经验值获取 +55%，更快突破前期发育节奏。' },
        { expMult: 0.85, desc: '累计经验值获取 +85%，配合宝箱与彩蛋讨伐迅速滚雪球。' },
        { expMult: 1.20, capstoneApplied: true, desc: '【满级】累计经验值获取 +120%，助力决战前把主力武器叠到满级！' }
      ]
    }
  ];

  /* ------------------------------------------------------------------------
     程序化生成递推成长数值表（主动 Lv.6~13，被动 Lv.6~7）
     - 最后一级（主动 Lv.13 / 被动 Lv.7）单级增量比常规高出约 20%~30%（满级突破微增）
     ------------------------------------------------------------------------ */
  // Lv.6～13 基础伤害，实际满级伤害还会应用 8% 奖励。
  var LATE_ACTIVE_DAMAGE = {
    orbit_blade:    [102, 162, 245, 350, 480, 635, 820, 1050],
    gale_slash:     [168, 218, 275, 340, 415, 495, 585, 680],
    flame_ring:     [105, 165, 238, 325, 425, 535, 660, 800],
    thunder_strike: [160, 192, 226, 262, 300, 340, 384, 430],
    blizzard:       [44, 51, 58, 66, 74, 83, 92, 102],
    blizzard_orb:   [55, 64, 73, 83, 93, 104, 116, 130],
    boomerang:      [135, 168, 206, 248, 294, 344, 398, 453]
  };

  function buildExtraActiveLevel(skill, lv) {
    var prev = skill.levels[lv - 2];
    var step = lv - 5;
    var maxLv = skill.maxLevel || 13;
    var isFinal = (lv === maxLv);
    var capBoost = isFinal ? 1.25 : 1.0; // 满级最后一级增幅约 +25%
    var capTag = isFinal ? '【满级突破】' : '';
    var milestoneCount = (lv % 5 === 0) ? 1 : 0;
    var id = skill.id;
    var next = {};
    for (var k in prev) {
      if (Object.prototype.hasOwnProperty.call(prev, k)) next[k] = prev[k];
    }

    if (id === 'orbit_blade') {
      next.damage = LATE_ACTIVE_DAMAGE[id][step - 1];
      next.count = Math.min(10, prev.count + (lv === 10 || isFinal ? 1 : 0));
      var rStep = step <= 6 ? 4 : 2;
      next.radius = Math.min(160, prev.radius + Math.round(rStep * capBoost));
      next.rotSpeed = Number((prev.rotSpeed + 0.16 * capBoost).toFixed(2));
      next.bladeSize = Math.min(40, prev.bladeSize + (lv % 4 === 0 || isFinal ? 1 : 0));
      next.desc = capTag + 'Lv.' + lv + ' 护体小汤圆：伤害提升至 ' + next.damage + '，转速与护圈同步强化' +
        (next.count > prev.count ? '，汤圆数量 +1（共 ' + next.count + ' 颗）！' : '。');
    } else if (id === 'gale_slash') {
      next.damage = LATE_ACTIVE_DAMAGE[id][step - 1];
      next.cooldown = Number(Math.max(0.38, prev.cooldown * (1 - 0.04 * capBoost)).toFixed(2));
      var gRangeStep = step <= 8 ? 5 : 3;
      next.range = Math.min(265, prev.range + Math.round(gRangeStep * capBoost));
      next.arcDeg = Math.min(270, prev.arcDeg + (isFinal ? 8 : (lv % 3 === 0 ? 6 : 0)));
      next.slashes = Math.min(6, prev.slashes + (lv === 10 ? 1 : 0));
      next.knockback = Math.min(540, prev.knockback + Math.round(10 * capBoost));
      next.desc = capTag + 'Lv.' + lv + ' 棒棒糖挥拍：伤害升至 ' + next.damage + '，冷却降至 ' + next.cooldown + 's' +
        (next.slashes > prev.slashes ? '，连拍段数 +1！' : '。');
    } else if (id === 'flame_ring') {
      next.damage = LATE_ACTIVE_DAMAGE[id][step - 1];
      var fRadiusStep = step <= 8 ? 6 : 3;
      next.radius = Math.min(245, prev.radius + Math.round(fRadiusStep * capBoost));
      next.tick = Number(Math.max(0.14, prev.tick * (1 - 0.04 * capBoost)).toFixed(2));
      next.knockback = Math.min(72, prev.knockback + Math.round(2 * capBoost));
      next.desc = capTag + 'Lv.' + lv + ' 滚烫芝士泡：每次灼烧伤害 ' + next.damage + '，熔池半径扩至 ' + next.radius + '！';
    } else if (id === 'blizzard') {
      next.damage = LATE_ACTIVE_DAMAGE.blizzard[step - 1];
      next.orbDamage = LATE_ACTIVE_DAMAGE.blizzard_orb[step - 1];
      next.count = Math.min(7, prev.count + (lv === 10 || isFinal ? 1 : 0));
      next.orbCount = Math.min(6, (prev.orbCount || prev.count) + (lv === 10 || isFinal ? 1 : 0));
      var bRadiusStep = step <= 8 ? 4 : 2;
      next.radius = Math.min(210, prev.radius + Math.round(bRadiusStep * capBoost));
      next.cooldown = Number(Math.max(1.05, prev.cooldown * (1 - 0.05 * capBoost)).toFixed(2));
      next.slow = Number(Math.min(0.72, prev.slow + 0.015 * capBoost).toFixed(3));
      next.desc = capTag + 'Lv.' + lv + ' QQ 弹力珍珠：珍珠弹伤 ' + next.orbDamage + '，减速 ' + Math.round(next.slow * 100) + '%' +
        (next.orbCount > (prev.orbCount || 1) ? '，珍珠数量 +1！' : '。');
    } else if (id === 'thunder_strike') {
      next.damage = LATE_ACTIVE_DAMAGE[id][step - 1];
      next.strikes = Math.min(12, prev.strikes + (lv === 8 || lv === 12 ? 1 : 0));
      next.aoeRadius = Math.min(138, prev.aoeRadius + Math.round(3 * capBoost));
      next.cooldown = Number(Math.max(0.55, prev.cooldown * (1 - 0.05 * capBoost)).toFixed(2));
      next.desc = capTag + 'Lv.' + lv + ' 奶云小闪电：单道雷伤 ' + next.damage + '，冷却 ' + next.cooldown + 's' +
        (next.strikes > prev.strikes ? '，额外再降 1 朵小乌云！' : '。');
    } else if (id === 'boomerang') {
      next.damage = LATE_ACTIVE_DAMAGE.boomerang[step - 1];
      next.count = Math.min(9, prev.count + (lv === 9 || isFinal ? 1 : 0));
      next.speed = Math.min(640, prev.speed + Math.round(10 * capBoost));
      next.size = Math.min(46, prev.size + (milestoneCount || isFinal ? 2 : 1));
      next.maxDist = Math.min(540, prev.maxDist + Math.round(8 * capBoost));
      next.cooldown = Number(Math.max(0.52, prev.cooldown * (1 - 0.05 * capBoost)).toFixed(2));
      next.desc = capTag + 'Lv.' + lv + ' Q 弹爆打年糕：往返伤害 ' + next.damage + '，飞行更远更快' +
        (next.count > prev.count ? '，年糕数量 +1！' : '。');
    }
    return next;
  }

  function buildExtraPassiveLevel(skill, lv) {
    var prev = skill.levels[lv - 2];
    var id = skill.id;
    var maxLv = skill.maxLevel || 7;
    var isFinal = (lv === maxLv);
    var capTag = isFinal ? '【满级突破】' : '';
    var next = {};
    if (id === 'swiftness') {
      next.speedMult = Number((prev.speedMult + (isFinal ? 0.06 : 0.05)).toFixed(2)); // 满级增量 +20%
      next.desc = capTag + 'Lv.' + lv + ' 轻盈蛙跳步：累计移动速度 +' + Math.round(next.speedMult * 100) + '%。';
    } else if (id === 'might') {
      next.damageMult = Number((prev.damageMult + (isFinal ? 0.18 : 0.14)).toFixed(2)); // 满级增量 +28.6%
      next.desc = capTag + 'Lv.' + lv + ' 加倍炼乳火力：累计全部武器伤害 +' + Math.round(next.damageMult * 100) + '%。';
    } else if (id === 'haste') {
      next.cooldownReduce = Number(Math.min(0.62, prev.cooldownReduce + (isFinal ? 0.025 : 0.02)).toFixed(3)); // 满级增量 +25%
      var cdText = isFinal ? (next.cooldownReduce * 100).toFixed(1) : String(Math.round(next.cooldownReduce * 100));
      next.desc = capTag + 'Lv.' + lv + ' 气泡加速施法：累计主动技能冷却缩减 -' + cdText + '%。';
    }
    return next;
  }

  function expandSkillLevelsToMax() {
    for (var i = 0; i < ACTIVE_SKILLS.length; i++) {
      var a = ACTIVE_SKILLS[i];
      var maxLv = a.maxLevel || 13;
      while (a.levels.length < maxLv) {
        a.levels.push(buildExtraActiveLevel(a, a.levels.length + 1));
      }
      if (a.id === 'flame_ring' || a.id === 'thunder_strike') {
        for (var levelIndex = 0; levelIndex < a.levels.length; levelIndex++) {
          var stats = a.levels[levelIndex];
          if (a.id === 'flame_ring') {
            stats.trailSlowFactor = (85 - 2 * levelIndex) / 100;
            stats.desc += '地面芝士拖尾命中时减速 ' + (15 + 2 * levelIndex) + '%，持续 0.6 秒。';
          } else {
            // 落雷仅施加短时间略微减速（Lv.1~13：12%~18%，持续 0.20~0.38 秒），不叠成长时间罚站
            var slowPct = Math.round(12 + 6 * levelIndex / 12);
            var slowDur = 0.20 + 0.18 * levelIndex / 12;
            stats.thunderSlowFactor = Number(((100 - slowPct) / 100).toFixed(2));
            stats.thunderSlowDuration = Number(slowDur.toFixed(2));
            stats.desc += '命中时短暂略微减速 ' + slowPct + '%，持续 ' + stats.thunderSlowDuration.toFixed(2) + ' 秒。';
          }
        }
      }
    }
    for (var j = 0; j < PASSIVE_SKILLS.length; j++) {
      var p = PASSIVE_SKILLS[j];
      var pMax = p.maxLevel || 7;
      while (p.levels.length < pMax) {
        p.levels.push(buildExtraPassiveLevel(p, p.levels.length + 1));
      }
    }
  }

  expandSkillLevelsToMax();

  function getActiveSkillLevelStats(skillId, level) {
    var def = ACTIVE_SKILL_MAP[skillId];
    if (!def || !def.levels || def.levels.length === 0) return null;
    var idx = Math.max(0, Math.min(def.levels.length - 1, (Math.floor(level) || 1) - 1));
    return def.levels[idx];
  }

  function getPassiveSkillLevelStats(skillId, level) {
    var def = PASSIVE_SKILL_MAP[skillId];
    if (!def || !def.levels || def.levels.length === 0) return null;
    var idx = Math.max(0, Math.min(def.levels.length - 1, (Math.floor(level) || 1) - 1));
    return def.levels[idx];
  }

  /* ------------------------------------------------------------------------
     所有已装备技能达到各自上限后的兜底祝福卡片（确保无硬性等级锁）
     ------------------------------------------------------------------------ */
  var OVERFLOW_UPGRADES = [
    {
      id: 'overflow_heal',
      name: '奶黄生命甘露',
      icon: '✨',
      category: 'max',
      kindLabel: '极限突破 · 恢复强化',
      desc: '立即回复 45% 最大生命，并永久增加 +15 最大生命。',
      effect: { healPct: 0.45, maxHpAdd: 15 }
    },
    {
      id: 'overflow_power',
      name: '奶黄极限之力',
      icon: '👑',
      category: 'max',
      kindLabel: '极限突破 · 极限增伤',
      desc: '永久增加 +8% 全局攻击伤害，满配后可重复叠加！',
      effect: { damageMultAdd: 0.08 }
    },
    {
      id: 'overflow_speed',
      name: '奶黄极速脉冲',
      icon: '⚡',
      category: 'max',
      kindLabel: '极限突破 · 极速祝福',
      desc: '永久增加 +4% 移速与 +5% 技能范围，并清空附近弹幕。',
      effect: { speedMultAdd: 0.04, areaMultAdd: 0.05, clearProjectiles: true, clearRadius: 520 }
    }
  ];

  // 快速索引表，供其他模块 O(1) 查询
  var ACTIVE_SKILL_MAP = {};
  for (var i = 0; i < ACTIVE_SKILLS.length; i++) {
    ACTIVE_SKILL_MAP[ACTIVE_SKILLS[i].id] = ACTIVE_SKILLS[i];
  }

  var PASSIVE_SKILL_MAP = {};
  for (var j = 0; j < PASSIVE_SKILLS.length; j++) {
    PASSIVE_SKILL_MAP[PASSIVE_SKILLS[j].id] = PASSIVE_SKILLS[j];
  }

  function scaleBossFields(config, multiplier, fields) {
    fields.forEach(function (field) {
      if (typeof config[field] === 'number') config[field] *= multiplier;
    });
  }

  // 只调整明确列出的移动、技能范围和调度字段。
  ZODIAC_BOSSES.forEach(function (boss) {
    scaleBossFields(boss, NIGHTMARE.bossSpeed, ['speed']);
    scaleBossFields(boss, NIGHTMARE.skillRange, ['leapRadius', 'venomRange']);
  });
  EASTER_BOSSES.forEach(function (boss) {
    scaleBossFields(boss, NIGHTMARE.bossSpeed, ['wanderSpeed', 'aggroSpeed', 'fleeSpeed']);
    scaleBossFields(boss, NIGHTMARE.skillRange, ['stinkRadius']);
    if (boss.aromaAura) scaleBossFields(boss.aromaAura, NIGHTMARE.skillRange, ['radius']);
    if (boss.deathBlast) scaleBossFields(boss.deathBlast, NIGHTMARE.skillRange, ['radius']);
    if (boss.fusion) scaleBossFields(boss.fusion, NIGHTMARE.skillRange, ['deathBlastRadius', 'tier4DeathBlastRadius']);
  });
  [MID_BOSS_NAIGE.phase1, MID_BOSS_NAIGE.phase2, FINAL_BOSS.phase1, FINAL_BOSS.phase2,
    FINAL_BOSS.trueForm, BROTHER_BOSSES.niulai, BROTHER_BOSSES.daishu, NAICHONG
  ].forEach(function (boss) {
    scaleBossFields(boss, NIGHTMARE.bossSpeed, ['speed', 'frenzySpeed']);
  });
  scaleBossFields(MID_BOSS_NAIGE.phase2, NIGHTMARE.skillRange, ['healRadius', 'ultPillarRadius']);
  scaleBossFields(FINAL_BOSS, NIGHTMARE.finalCooldown, ['rearZodiacInterval']);
  [FINAL_BOSS.phase1, FINAL_BOSS.phase2, FINAL_BOSS.trueForm].forEach(function (phase) {
    scaleBossFields(phase, NIGHTMARE.skillRange, ['bellyBounceRadius', 'acidRadius', 'vortexRadius',
      'jumpSlamRadius', 'jumpRadius', 'summonBlastRadius']);
    scaleBossFields(phase, NIGHTMARE.finalCooldown, Object.keys(phase).filter(function (key) {
      return key.endsWith('Cooldown') || /^(rageWaveInterval|crazyLaughPulseInterval)/.test(key);
    }));
  });
  scaleBossFields(BROTHER_BOSSES.niulai, NIGHTMARE.skillRange, ['roarRadius']);
  scaleBossFields(BROTHER_BOSSES.daishu, NIGHTMARE.skillRange, ['hopLandingRadius']);
  scaleBossFields(NAICHONG, NIGHTMARE.naichongCooldown, ['schedulerTick', 'staggerGap']);
  Object.keys(NAICHONG.skills).forEach(function (key) {
    var skill = NAICHONG.skills[key];
    scaleBossFields(skill, NIGHTMARE.naichongCooldown, ['cooldown', 'frenzyCooldown']);
    scaleBossFields(skill, NIGHTMARE.skillRange, ['beamLength', 'beamWidth', 'bladeRadius',
      'webRadius', 'eruptRadius', 'eruptProjRadius', 'triggerRadius', 'mineRadius',
      'crossLength', 'crossWidth', 'radius', 'coreRadius', 'orbRadius']);
  });

  global.NaiwaConfig = {
    NIGHTMARE: NIGHTMARE,
    NAISHU_REF_RADIUS: NAISHU_REF_RADIUS,
    TRIAL_DURATION: 420, // 7 分钟 = 420 秒
    PROJECTILE_LIMITS: PROJECTILE_LIMITS,
    WORLD: WORLD,
    FINAL_BOSS_TERRITORY: FINAL_BOSS_TERRITORY,
    CHESTS: CHESTS,
    PLAYER: PLAYER,
    EXP: EXP,
    PICKUPS: PICKUPS,
    MINION_TYPES: MINION_TYPES,
    WAVES: WAVES,
    ZODIAC_BOSSES: ZODIAC_BOSSES,
    EASTER_BOSSES: EASTER_BOSSES,
    MID_BOSS_NAIGE: MID_BOSS_NAIGE,
    FINAL_BOSS: FINAL_BOSS,
    BROTHER_BOSSES: BROTHER_BOSSES,
    NAICHONG: NAICHONG,
    DYNAMIC_PACING: DYNAMIC_PACING,
    ACTIVE_SKILLS: ACTIVE_SKILLS,
    PASSIVE_SKILLS: PASSIVE_SKILLS,
    ACTIVE_SKILL_MAP: ACTIVE_SKILL_MAP,
    PASSIVE_SKILL_MAP: PASSIVE_SKILL_MAP,
    OVERFLOW_UPGRADES: OVERFLOW_UPGRADES,
    getExpToNextLevel: getExpToNextLevel,
    getCumulativeExp: getCumulativeExp,
    getNonLinearSpawnParams: getNonLinearSpawnParams,
    getActiveSkillLevelStats: getActiveSkillLevelStats,
    getPassiveSkillLevelStats: getPassiveSkillLevelStats
  };
})(window);
