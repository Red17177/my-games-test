(function (global) {
  "use strict";

  var NS = (global.NaiwaRingDefense = global.NaiwaRingDefense || {});

  var CONFIG = {
    GAME_ID: "naiwa-ring-defense-test",
    VERSION: "0.1.0",
    STORAGE_KEYS: {
      MUTED: "test_naiwa_ring_muted",
      BEST_SCORE: "test_naiwa_ring_best_local",
      BEST_WAVE: "test_naiwa_ring_best_wave_local"
    },

    // 逻辑画布与坐标体系
    CANVAS_WIDTH: 1280,
    CANVAS_HEIGHT: 720,
    MAX_DT: 0.05,

    // 始祖奶蛙（唯一核心与发射源）
    PRIMORDIAL: {
      x: 150,
      y: 360,
      radius: 68,
      maxHp: 500,
      deliverRadius: 110,
      aimRange: 1200
    },

    // 三条直路几何（起点在右侧，交汇于 (265, 360) 后直抵始祖奶蛙）
    LANES: {
      converge: { x: 265, y: 360 },
      width: 68,
      paths: [
        { id: 0, name: "上路", start: { x: 1340, y: 130 }, end: { x: 265, y: 360 } },
        { id: 1, name: "中路", start: { x: 1340, y: 360 }, end: { x: 265, y: 360 } },
        { id: 2, name: "下路", start: { x: 1340, y: 590 }, end: { x: 265, y: 360 } }
      ]
    },

    // 法环可放置区域与合法性
    RING_ZONE: {
      minX: 285,
      maxX: 1140,
      minY: 90,
      maxY: 645,
      minSpacing: 78,
      interactRadius: 68,
      hitRadius: 34,
      maxUnpickedDrops: 4,
      maxBulletBounces: 6,
      maxBulletSplits: 3,
      maxActiveBullets: 360
    },

    // 预设折射角（度）
    MIRROR_ANGLES_DEG: [0, 30, 45, 60, 90, -90, -60, -45, -30],

    // 6 种纯能量符文法环
    RINGS: {
      mirror: {
        id: "mirror",
        modelId: "ring-mirror",
        name: "折射环",
        shortName: "折射",
        orbs: 1,
        spiritCost: 20,
        buildTime: 0.9,
        dismantleTime: 1.1,
        rotatable: true,
        refractBonus: 1.08,
        color: "#6BE7FF",
        coreColor: "#E8FBFF",
        desc: "重定向弹幕至预设角，首次折射+8%伤"
      },
      double: {
        id: "double",
        modelId: "ring-double",
        name: "双分环",
        shortName: "双分",
        orbs: 2,
        spiritCost: 50,
        buildTime: 1.0,
        dismantleTime: 1.2,
        rotatable: false,
        splitAnglesDeg: [-60, 60], // 固定 120° 夹角，无直行弹
        dmgMult: 0.86,
        color: "#FFD447",
        coreColor: "#FFF9D6",
        desc: "以 120° 夹角（±60°）一分为二（每弹86%）"
      },
      triple: {
        id: "triple",
        modelId: "ring-triple",
        name: "三分环",
        shortName: "三分",
        orbs: 3,
        spiritCost: 80,
        buildTime: 1.1,
        dismantleTime: 1.3,
        rotatable: false,
        splitAnglesDeg: [-55, 0, 55],
        dmgMult: 0.62,
        color: "#C47AFF",
        coreColor: "#F5E8FF",
        desc: "向 -55° / 0° / +55° 三向齐射（每弹62%）"
      },
      frost: {
        id: "frost",
        modelId: "ring-frost",
        name: "冰霜附魔环",
        shortName: "冰霜",
        orbs: 1,
        spiritCost: 50,
        buildTime: 1.0,
        dismantleTime: 1.2,
        rotatable: false,
        element: "frost",
        slowFactor: 0.38,
        slowDuration: 2.6,
        freezeStacks: 3,
        freezeDuration: 0.6,
        color: "#57C7FF",
        coreColor: "#E4F7FF",
        desc: "附魔寒霜：38%减速 2.6s，3层冻结 0.6s"
      },
      flame: {
        id: "flame",
        modelId: "ring-flame",
        name: "烈焰附魔环",
        shortName: "烈焰",
        orbs: 1,
        spiritCost: 45,
        buildTime: 1.0,
        dismantleTime: 1.2,
        rotatable: false,
        element: "flame",
        burnDuration: 3.0,
        burnTickInterval: 0.5,
        burnTickRatio: 0.12,
        armorShredPerHit: 0.06,
        maxArmorShred: 0.40,
        color: "#FF7833",
        coreColor: "#FFE6C7",
        desc: "附魔烈焰：3s 灼烧（每 0.5s 12%）并削甲 6%（上限40%）"
      },
      lightning: {
        id: "lightning",
        modelId: "ring-lightning",
        name: "雷电附魔环",
        shortName: "雷电",
        orbs: 1,
        spiritCost: 65,
        buildTime: 1.0,
        dismantleTime: 1.2,
        rotatable: false,
        element: "lightning",
        chainCount: 2,
        chainRadius: 150,
        chainDamageRatio: 0.36,
        soloBonusRatio: 0.12,
        color: "#B48CFF",
        coreColor: "#F2EBFF",
        desc: "附魔雷电：150px 连锁 2 敌（36%），单目标追加12%感电"
      }
    },

    RING_ORDER: ["mirror", "double", "triple", "frost", "flame", "lightning"],

    // 主角火柴人参数
    HERO: {
      startX: 340,
      startY: 360,
      speed: 235,
      radius: 20,
      maxHp: 100,
      iFrames: 0.75,
      rescueHeal: 15,
      aggroRadius: 165,
      maxAggroEnemies: 6,
      leashRadius: 275,
      reviveBaseCost: 75,
      reviveGrowth: 1.85,
      reviveInvuln: 2.5,
      bounds: { minX: 80, maxX: 1230, minY: 64, maxY: 668 }
    },

    // 小奶蛙救援与子弹升级阶梯
    BABY_FROG: {
      spawnMinX: 520,
      spawnMaxX: 1140,
      spawnMinY: 110,
      spawnMaxY: 620,
      lifeTimer: 18,
      alertThreshold: 6,
      droppedTimer: 11,
      pickupRadius: 56,
      pickupSpirit: 45,
      deliverGold: 50,
      passiveGoldAmount: 2,
      passiveFrogCap: 12,
      passiveGoldInterval: 4.0,
      spawnIntervalBase: 14.5,
      spawnIntervalMin: 8.5,
      maxOnField: 3
    },

    BULLET_TIERS: [
      { level: 1, minSaved: 0,  damage: 20, fireRate: 1.20, speed: 520, pierce: 1, sizeScale: 1.0, splashRadius: 0 },
      { level: 2, minSaved: 3,  damage: 30, fireRate: 1.45, speed: 560, pierce: 1, sizeScale: 1.2, splashRadius: 0 },
      { level: 3, minSaved: 6,  damage: 44, fireRate: 1.70, speed: 600, pierce: 2, sizeScale: 1.28, splashRadius: 0 },
      { level: 4, minSaved: 10, damage: 60, fireRate: 1.95, speed: 640, pierce: 2, sizeScale: 1.36, splashRadius: 28 },
      { level: 5, minSaved: 15, damage: 82, fireRate: 2.05, speed: 680, pierce: 3, sizeScale: 1.45, splashRadius: 34, extraPerFrog: 3, extraFrogCap: 10 }
    ],

    // 4 种敌方石蛙基础参数
    ENEMIES: {
      stone: {
        id: "stone",
        modelId: "enemy-stone",
        name: "普通碎石蛙",
        hp: 75,
        armor: 10,
        speed: 95,
        frogDmg: 15,
        heroDmg: 12,
        score: 20,
        spiritDrop: 8,
        goldDrop: 4,
        budgetCost: 4,
        radius: 24,
        attackInterval: 1.15,
        resist: { frost: 1.0, flame: 1.0, lightning: 1.0 }
      },
      granite: {
        id: "granite",
        modelId: "enemy-granite",
        name: "白花岗岩蛙",
        hp: 115,
        armor: 35,
        speed: 84,
        frogDmg: 22,
        heroDmg: 16,
        score: 35,
        spiritDrop: 12,
        goldDrop: 7,
        budgetCost: 8,
        radius: 26,
        attackInterval: 1.25,
        resist: { frost: 1.0, flame: 1.2, lightning: 1.0 }
      },
      rebar: {
        id: "rebar",
        modelId: "enemy-rebar",
        name: "螺纹钢蛙",
        hp: 150,
        armor: 65,
        speed: 78,
        frogDmg: 28,
        heroDmg: 20,
        score: 50,
        spiritDrop: 16,
        goldDrop: 10,
        budgetCost: 12,
        radius: 28,
        attackInterval: 1.3,
        resist: { frost: 1.0, flame: 1.0, lightning: 1.35 }
      },
      lava: {
        id: "lava",
        modelId: "enemy-lava",
        name: "熔岩黑石蛙",
        hp: 200,
        armor: 85,
        speed: 72,
        frogDmg: 35,
        heroDmg: 24,
        score: 75,
        spiritDrop: 22,
        goldDrop: 14,
        budgetCost: 18,
        radius: 30,
        attackInterval: 1.35,
        resist: { frost: 1.35, flame: 0.6, lightning: 1.0 }
      }
    },

    // 4 种渐进体型阶
    ENEMY_TIERS: [
      { tier: 1, label: "T1 幼岩", scale: 0.90, hpMult: 1.00, speedMult: 1.00, armorAdd: 0,  scoreMult: 1.0, budgetMult: 1.0 },
      { tier: 2, label: "T2 壮岩", scale: 1.08, hpMult: 1.45, speedMult: 0.97, armorAdd: 10, scoreMult: 1.5, budgetMult: 1.55 },
      { tier: 3, label: "T3 巨岩", scale: 1.28, hpMult: 2.10, speedMult: 0.90, armorAdd: 20, scoreMult: 2.3, budgetMult: 2.35 },
      { tier: 4, label: "T4 霸岩", scale: 1.52, hpMult: 3.10, speedMult: 0.82, armorAdd: 32, scoreMult: 3.6, budgetMult: 3.6 }
    ],

    // 大 Boss（每 5 波触发，依据 D:\gemination\大boss.jpg 建模）
    BOSS: {
      everyWaves: 5,
      modelId: "boss-hook",
      name: "深渊巨岩奶蛙王",
      baseHp: 640,
      hpPerCycle: 320,
      armor: 95,
      speed: 44,
      frogDmg: 52,
      heroDmg: 26,
      radius: 56,
      score: 450,
      spiritDrop: 80,
      goldDrop: 90,
      attackInterval: 1.6
    },

    // 波次导演参数
    WAVES: {
      durationSec: 28,
      bossDurationSec: 36,
      firstRelicWave: 1,
      secondRelicWave: 2,
      relicDropInterval: 10.5,
      waveHealPrimordial: 25,
      scoreWaveClearBase: 60,
      scoreWaveClearStep: 22,
      scoreRescueFrog: 120
    },

    // 公式函数
    getBulletSpec: function (frogsSaved) {
      var n = Math.max(0, frogsSaved | 0);
      var tiers = CONFIG.BULLET_TIERS;
      var chosen = tiers[0];
      for (var i = 0; i < tiers.length; i++) {
        if (n >= tiers[i].minSaved) chosen = tiers[i];
      }
      var dmg = chosen.damage;
      var extraCount = 0;
      if (chosen.extraPerFrog && n > chosen.minSaved) {
        extraCount = Math.min(chosen.extraFrogCap || 10, n - chosen.minSaved);
        dmg += extraCount * chosen.extraPerFrog;
      }
      return {
        level: chosen.level,
        label: n >= 15 ? ("Lv.5+" + extraCount) : ("Lv." + chosen.level),
        damage: dmg,
        fireRate: chosen.fireRate,
        speed: chosen.speed,
        pierce: chosen.pierce,
        sizeScale: chosen.sizeScale,
        splashRadius: chosen.splashRadius
      };
    },

    getReviveCost: function (reviveCount) {
      var k = Math.max(1, reviveCount | 0);
      return Math.round(CONFIG.HERO.reviveBaseCost * Math.pow(CONFIG.HERO.reviveGrowth, k - 1));
    },

    getWaveBudget: function (wave) {
      var w = Math.max(1, wave | 0);
      return Math.round(16 + w * 5.8 + Math.pow(w, 1.38) * 2.1);
    },

    calcArmorDamage: function (rawDmg, armor, shredRatio, isDot) {
      var effectiveArmor = Math.max(0, armor * (1 - Math.max(0, Math.min(0.6, shredRatio || 0))));
      var floorDmg = isDot ? 0.5 : 1;
      return Math.max(floorDmg, rawDmg * 100 / (100 + effectiveArmor));
    },

    getEndlessRank: function (score, wave) {
      if (score >= 160000 || wave >= 28) return { grade: "SS", title: "无尽法环" };
      if (score >= 70000 || wave >= 20) return { grade: "S", title: "石阵宗师" };
      if (score >= 26000 || wave >= 13) return { grade: "A", title: "奶蛙护卫" };
      if (score >= 6000 || wave >= 6) return { grade: "B", title: "环线守卫" };
      return { grade: "C", title: "碎石见习" };
    }
  };

  NS.CONFIG = CONFIG;
})(window);
