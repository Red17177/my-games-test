/* ==========================================================================
   《奶蛙的试炼》世界地图、可割草丛与高性能对象池系统 (js/world.js)
   - 6000×6000 超大草地地图 + 空间网格索引（树木/岩石障碍物 + 可破坏高草丛）
   - 玩家走入高草丛轻微减速；技能经过割除高草爆出草屑并概率掉落经验球/金币/红心
   - 大草丛小概率额外掉落全屏磁铁或清屏炸弹
   - 全对象池管理：经验球（绿/蓝/紫/金）、道具、伤害飘字（暴击放大）、割草与战斗粒子
   严禁使用 ES Module，统一挂载于 window.NaiwaWorld
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var CELL_SIZE = 240;
  // 地图棋盘草方格尺寸常量（与 renderer.js 背景草方格严格一致，供窗口 B 计算双奶蛋融合距离）
  var TILE_SIZE = 160;

  // 对象池容量上限（预分配，杜绝后期 GC 卡顿）
  var PICKUP_POOL_SIZE = 900;
  var PARTICLE_POOL_SIZE = 520;
  var TEXT_POOL_SIZE = 180;

  var worldWidth = 6000;
  var worldHeight = 6000;
  var gridCols = Math.ceil(worldWidth / CELL_SIZE);
  var gridRows = Math.ceil(worldHeight / CELL_SIZE);

  // 场景静态与可破坏对象
  var trees = [];
  var rocks = [];
  var obstacles = [];
  var grassList = [];
  var chests = [];
  var obstacleGrid = [];
  var grassGrid = [];
  var bossTerritory = null;
  var neBurrow = {
    x: 4950,
    y: 990,
    radius: 142,
    state: 'closed' // 'closed' | 'cracking' | 'open'
  };
  var neBurrowState = 'closed';

  // 对象池数组与活跃游标
  var pickupPool = [];
  var particlePool = [];
  var textPool = [];

  var activePickupCount = 0;
  var activeParticleCount = 0;
  var activeTextCount = 0;

  // 运行时状态与统计
  var grassRespawnTimer = 0;
  var grassShatteredMode = false;
  var globalMagnetTimer = 0;
  var medkitSpawnTimer = 24;
  var chestSpawnTimer = 22;
  var nextChestId = 1;
  var lastChestTierId = 'bronze';
  var wasFinalBossActive = false;
  var MAX_ACTIVE_MEDKITS = 6;
  // 全阶段奶糖运行时状态（前期限量 2 颗 + 后期计时器永不卡停自动替换最远/最久那颗 + 盟友豆奶回血联动）
  var milkCandies = [];
  var earlyMilkCandySpawned = 0;
  var MAX_EARLY_MILK_CANDIES = 2;
  var EARLY_MILK_CANDY_TIMES = [100, 260]; // 01:40 与 04:20 各刷 1 颗，满 2 颗后前期不再刷
  var lateMilkCandyTimer = 2.0;
  var wasLateCandyStage = false;
  var nextCandySeq = 1;
  var stats = {
    grassCut: 0,
    coinsCollected: 0,
    medkitsSpawned: 0,
    chestsOpened: 0,
    milkCandiesSpawned: 0,
    milkCandiesCollected: 0
  };

  function getCfg() {
    return global.NaiwaConfig || {};
  }

  function isFinalBossBattleActive() {
    var E = global.NaiwaEnemies;
    if (E && typeof E.isNaichongActive === 'function' && E.isNaichongActive()) {
      return true;
    }
    if (E && typeof E.getStats === 'function') {
      var st = E.getStats();
      if (st && st.finalBossSpawned && !st.finalBossDefeated) return true;
    }
    return false;
  }

  function getMedkitSpawnSettings() {
    var cfg = getCfg();
    var mCfg = (cfg.WORLD && cfg.WORLD.medkit) || {};
    var E = global.NaiwaEnemies;
    var isNaichong = !!(E && typeof E.isNaichongActive === 'function' && E.isNaichongActive());
    var isTrueBattle = !!(E && typeof E.isTrueBattleActive === 'function' && E.isTrueBattleActive());
    var isFinal = isFinalBossBattleActive();
    var mult = isNaichong
      ? (mCfg.naichongRateMult || 4.0)
      : (isTrueBattle
        ? (mCfg.trueBattleRateMult || 3.5)
        : (isFinal ? (mCfg.finalBossRateMult || 3.0) : (mCfg.normalRateMult || 1.5)));
    var maxActive = isNaichong
      ? (mCfg.naichongMaxActive || 16)
      : (isTrueBattle
        ? (mCfg.trueBattleMaxActive || 14)
        : (isFinal ? (mCfg.finalBossMaxActive || 12) : (mCfg.normalMaxActive || 6)));
    var minInt = (mCfg.baseIntervalMin || 30) / mult;
    var maxInt = (mCfg.baseIntervalMax || 45) / mult;
    return {
      isFinal: isFinal,
      isTrueBattle: isTrueBattle,
      isNaichong: isNaichong,
      mult: mult,
      maxActive: maxActive,
      intervalMin: minInt,
      intervalMax: maxInt
    };
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function cellIndex(col, row) {
    return row * gridCols + col;
  }

  function initGrid(arr) {
    arr.length = gridCols * gridRows;
    for (var i = 0; i < arr.length; i++) {
      arr[i] = [];
    }
  }

  function insertIntoGrid(grid, obj, pad) {
    var r = (obj.colliderRadius || obj.radius || 24) + (pad || 0);
    var c0 = clamp(Math.floor((obj.x - r) / CELL_SIZE), 0, gridCols - 1);
    var c1 = clamp(Math.floor((obj.x + r) / CELL_SIZE), 0, gridCols - 1);
    var r0 = clamp(Math.floor((obj.y - r) / CELL_SIZE), 0, gridRows - 1);
    var r1 = clamp(Math.floor((obj.y + r) / CELL_SIZE), 0, gridRows - 1);
    for (var row = r0; row <= r1; row++) {
      for (var col = c0; col <= c1; col++) {
        grid[cellIndex(col, row)].push(obj);
      }
    }
  }

  /* ========================================================================
     1. 对象池预分配初始化
     ======================================================================== */
  function createPools() {
    var i;
    if (pickupPool.length === 0) {
      for (i = 0; i < PICKUP_POOL_SIZE; i++) {
        pickupPool.push({
          active: false,
          kind: 'exp',      // 'exp' | 'coin' | 'heart' | 'magnet' | 'bomb' | 'relic'
          tier: 'green',    // 'green' | 'blue' | 'purple' | 'gold'
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          value: 4,
          radius: 7,
          phase: 0,
          age: 0,
          magnetized: false,
          pullSpeed: 0,
          icon: '',
          relic: null
        });
      }
    }

    if (particlePool.length === 0) {
      for (i = 0; i < PARTICLE_POOL_SIZE; i++) {
        particlePool.push({
          active: false,
          kind: 'dot',      // 'leaf' | 'dot' | 'ring'
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          drag: 0.92,
          size: 4,
          radius: 10,
          maxRadius: 40,
          lineWidth: 3,
          rot: 0,
          vrot: 0,
          color: '#65C449',
          life: 0,
          maxLife: 0.5
        });
      }
    }

    if (textPool.length === 0) {
      for (i = 0; i < TEXT_POOL_SIZE; i++) {
        textPool.push({
          active: false,
          x: 0,
          y: 0,
          vx: 0,
          vy: -42,
          text: '',
          color: '#FFFFFF',
          crit: false,
          scale: 1,
          life: 0,
          maxLife: 0.72
        });
      }
    }
  }

  function clearPools() {
    var i;
    for (i = 0; i < pickupPool.length; i++) pickupPool[i].active = false;
    for (i = 0; i < particlePool.length; i++) particlePool[i].active = false;
    for (i = 0; i < textPool.length; i++) textPool[i].active = false;
    activePickupCount = 0;
    activeParticleCount = 0;
    activeTextCount = 0;
  }

  /* ========================================================================
     2. 6000×6000 草地世界生成（大笑奶蛙领地与巨石阵 / 树木 / 岩石 / 可破坏高草丛）
     ======================================================================== */
  function isInsideBossTerritory(x, y, extraPad) {
    if (!bossTerritory) return false;
    var r = (bossTerritory.radius || 560) + (extraPad || 0);
    var dx = x - bossTerritory.x;
    var dy = y - bossTerritory.y;
    return (dx * dx + dy * dy) < (r * r);
  }

  function isPointInBossTerritory(x, y, useTriggerRadius) {
    if (!bossTerritory) return false;
    var r = useTriggerRadius ? (bossTerritory.triggerRadius || 165) : (bossTerritory.radius || 560);
    var refX = useTriggerRadius && bossTerritory.bossX != null ? bossTerritory.bossX : bossTerritory.x;
    var refY = useTriggerRadius && bossTerritory.bossY != null ? bossTerritory.bossY : bossTerritory.y;
    var dx = x - refX;
    var dy = y - refY;
    return (dx * dx + dy * dy) <= (r * r);
  }

  function isFinalBossSleeping() {
    return !!(bossTerritory && !bossTerritory.awakened);
  }

  function setTerritoryAwakened(val) {
    if (bossTerritory) {
      bossTerritory.awakened = !!val;
    }
  }

  function getBossTerritory() {
    return bossTerritory;
  }

  function getNeBurrow() {
    return neBurrow;
  }

  function getNeBurrowState() {
    return neBurrowState;
  }

  function setNeBurrowState(nextState) {
    var st = (nextState === 'cracking' || nextState === 'open') ? nextState : 'closed';
    neBurrowState = st;
    neBurrow.state = st;
    if (bossTerritory) {
      bossTerritory.neBurrowState = st;
    }
    if (global.NaiwaWorld) {
      global.NaiwaWorld.neBurrowState = st;
      global.NaiwaWorld.neBurrow = neBurrow;
    }
    return st;
  }

  function initBossTerritory(cfg) {
    var tCfg = cfg.FINAL_BOSS_TERRITORY ||
      (cfg.WORLD && cfg.WORLD.bossTerritory) ||
      (cfg.FINAL_BOSS && cfg.FINAL_BOSS.territory);
    if (!tCfg) {
      bossTerritory = null;
      return;
    }

    var tx = tCfg.x != null ? tCfg.x : 4950;
    var ty = tCfg.y != null ? tCfg.y : 1050;
    var radius = tCfg.radius || 560;
    var clearR = tCfg.clearObstacleRadius || (radius + 60);

    bossTerritory = {
      id: tCfg.id || 'naiwa_sanctum',
      name: tCfg.name || '大笑奶蛙领地',
      subtitle: tCfg.subtitle || '终极禁区 · 擅闯者将提前唤醒大笑奶蛙',
      quadrant: tCfg.quadrant || 'NE',
      x: tx,
      y: ty,
      radius: radius,
      triggerRadius: tCfg.triggerRadius != null ? tCfg.triggerRadius : 165,
      wakeOnDamage: tCfg.wakeOnDamage !== false,
      warningRadius: tCfg.warningRadius || 640,
      clearObstacleRadius: clearR,
      bossSpawnOffsetX: tCfg.bossSpawnOffsetX || 0,
      bossSpawnOffsetY: tCfg.bossSpawnOffsetY != null ? tCfg.bossSpawnOffsetY : -60,
      bossX: tx + (tCfg.bossSpawnOffsetX || 0),
      bossY: ty + (tCfg.bossSpawnOffsetY != null ? tCfg.bossSpawnOffsetY : -60),
      bossRadius: (cfg.FINAL_BOSS && cfg.FINAL_BOSS.radius) || 96,
      themeColor: tCfg.themeColor || '#facc15',
      dangerColor: tCfg.dangerColor || '#ef4444',
      awakened: false,
      neBurrowState: 'closed',
      monoliths: []
    };

    neBurrow.x = bossTerritory.bossX;
    neBurrow.y = bossTerritory.bossY;
    neBurrow.radius = 142;
    setNeBurrowState('closed');

    // 围绕领地外沿生成一圈古老巨石阵，并在四角留出宽阔通道（西南正门直面玩家出生点）
    var ringR = radius + 34;
    var totalSlots = 24;
    var gateAngles = [
      Math.PI * 0.25,  // 东南
      Math.PI * 0.75,  // 西南主门（直面 3000,3000 出生点）
      Math.PI * 1.25,  // 西北
      Math.PI * 1.75   // 东北
    ];

    for (var s = 0; s < totalSlots; s++) {
      var ang = (TWO_PI / totalSlots) * s;
      var skipGate = false;
      var isGateFlank = false;
      for (var g = 0; g < gateAngles.length; g++) {
        var diff = Math.abs(Math.atan2(Math.sin(ang - gateAngles[g]), Math.cos(ang - gateAngles[g])));
        if (diff < 0.20) {
          skipGate = true;
          break;
        }
        if (diff < 0.34) {
          isGateFlank = true;
        }
      }
      if (skipGate) continue;

      var jitterR = isGateFlank ? 0 : randRange(-8, 10);
      var mx = clamp(tx + Math.cos(ang) * (ringR + jitterR), 90, worldWidth - 90);
      var my = clamp(ty + Math.sin(ang) * (ringR + jitterR), 90, worldHeight - 90);
      var mr = isGateFlank ? randRange(40, 45) : randRange(31, 38);

      var monolith = {
        id: obstacles.length,
        kind: 'monolith',
        x: mx,
        y: my,
        radius: mr,
        colliderRadius: mr * 0.66,
        isGatePillar: isGateFlank,
        heightScale: isGateFlank ? 1.32 : randRange(1.02, 1.22),
        runePhase: Math.random() * TWO_PI,
        angle: ang
      };
      bossTerritory.monoliths.push(monolith);
      rocks.push(monolith);
      obstacles.push(monolith);
      insertIntoGrid(obstacleGrid, monolith, 16);
    }
  }

  function overlapsExistingObstacle(x, y, radius, extraGap) {
    var gap = extraGap || 28;
    var c0 = clamp(Math.floor((x - radius - gap) / CELL_SIZE), 0, gridCols - 1);
    var c1 = clamp(Math.floor((x + radius + gap) / CELL_SIZE), 0, gridCols - 1);
    var r0 = clamp(Math.floor((y - radius - gap) / CELL_SIZE), 0, gridRows - 1);
    var r1 = clamp(Math.floor((y + radius + gap) / CELL_SIZE), 0, gridRows - 1);

    for (var row = r0; row <= r1; row++) {
      for (var col = c0; col <= c1; col++) {
        var bucket = obstacleGrid[cellIndex(col, row)];
        for (var i = 0; i < bucket.length; i++) {
          var o = bucket[i];
          var minDist = radius + o.radius + gap;
          var dx = x - o.x;
          var dy = y - o.y;
          if (dx * dx + dy * dy < minDist * minDist) return true;
        }
      }
    }
    return false;
  }

  function reset() {
    createPools();
    clearPools();

    var cfg = getCfg();
    var wCfg = cfg.WORLD || {};
    worldWidth = wCfg.width || 6000;
    worldHeight = wCfg.height || 6000;
    TILE_SIZE = (wCfg.grassTileSize != null && wCfg.grassTileSize > 0) ? wCfg.grassTileSize : 160;
    if (global.NaiwaWorld) {
      global.NaiwaWorld.TILE_SIZE = TILE_SIZE;
    }
    gridCols = Math.ceil(worldWidth / CELL_SIZE);
    gridRows = Math.ceil(worldHeight / CELL_SIZE);

    trees = [];
    rocks = [];
    obstacles = [];
    grassList = [];
    chests = [];
    milkCandies = [];
    bossTerritory = null;
    initGrid(obstacleGrid);
    initGrid(grassGrid);

    var cCfg = cfg.CHESTS || wCfg.chests || {};
    var medSettings = getMedkitSpawnSettings();
    grassRespawnTimer = 0;
    grassShatteredMode = false;
    globalMagnetTimer = 0;
    wasFinalBossActive = false;
    earlyMilkCandySpawned = 0;
    lateMilkCandyTimer = 2.0;
    wasLateCandyStage = false;
    nextCandySeq = 1;
    medkitSpawnTimer = randRange(medSettings.intervalMin, medSettings.intervalMax);
    chestSpawnTimer = cCfg.spawnInterval || 22;
    nextChestId = 1;
    lastChestTierId = 'bronze';
    stats.grassCut = 0;
    stats.coinsCollected = 0;
    stats.medkitsSpawned = 0;
    stats.chestsOpened = 0;
    stats.milkCandiesSpawned = 0;
    stats.milkCandiesCollected = 0;

    // 0) 优先生成「大笑奶蛙领地」与外围巨石阵
    setNeBurrowState('closed');
    initBossTerritory(cfg);
    var terrClearPad = bossTerritory
      ? Math.max(120, (bossTerritory.clearObstacleRadius || 620) - (bossTerritory.radius || 560) + 65)
      : 0;

    var cx = worldWidth * 0.5;
    var cy = worldHeight * 0.5;
    var safeR = wCfg.safeSpawnRadius || 280;
    var safeR2 = safeR * safeR;
    var margin = 120;

    // 1) 生成苍翠针叶树（避开出生点与奶蛙领地内部/巨石阵外沿）
    var treeCount = wCfg.treeCount || 150;
    var attempts = 0;
    while (trees.length < treeCount && attempts < treeCount * 10) {
      attempts++;
      var tx = randRange(margin, worldWidth - margin);
      var ty = randRange(margin, worldHeight - margin);
      var tdx = tx - cx;
      var tdy = ty - cy;
      if (tdx * tdx + tdy * tdy < safeR2) continue;
      if (isInsideBossTerritory(tx, ty, terrClearPad)) continue;

      var tr = randRange(28, 40);
      if (overlapsExistingObstacle(tx, ty, tr, 54)) continue;

      var tree = {
        id: obstacles.length,
        kind: 'tree',
        x: tx,
        y: ty,
        radius: tr,
        colliderRadius: tr * 0.44,
        phase: Math.random() * TWO_PI
      };
      trees.push(tree);
      obstacles.push(tree);
      insertIntoGrid(obstacleGrid, tree, 16);
    }

    // 2) 生成青苔岩石（避开出生点与奶蛙领地内部）
    var rockCount = wCfg.rockCount || 95;
    var initialRocks = rocks.length;
    attempts = 0;
    while (rocks.length - initialRocks < rockCount && attempts < rockCount * 10) {
      attempts++;
      var rx = randRange(margin, worldWidth - margin);
      var ry = randRange(margin, worldHeight - margin);
      var rdx = rx - cx;
      var rdy = ry - cy;
      if (rdx * rdx + rdy * rdy < safeR2) continue;
      if (isInsideBossTerritory(rx, ry, terrClearPad - 10)) continue;

      var rr = randRange(20, 33);
      if (overlapsExistingObstacle(rx, ry, rr, 36)) continue;

      var rock = {
        id: obstacles.length,
        kind: 'rock',
        x: rx,
        y: ry,
        radius: rr,
        colliderRadius: rr * 0.74,
        moss: Math.random() < 0.62
      };
      rocks.push(rock);
      obstacles.push(rock);
      insertIntoGrid(obstacleGrid, rock, 10);
    }

    // 3) 生成大量可破坏高草丛（奶蛙领地内严禁刷高草丛）
    var grassCount = wCfg.grassCount || 620;
    var grassTerrPad = bossTerritory
      ? Math.max(95, (bossTerritory.clearObstacleRadius || 620) - (bossTerritory.radius || 560) + 30)
      : 0;
    var clusterCenters = [];
    for (var c = 0; c < 48; c++) {
      var ccx = randRange(160, worldWidth - 160);
      var ccy = randRange(160, worldHeight - 160);
      if (isInsideBossTerritory(ccx, ccy, grassTerrPad)) continue;
      clusterCenters.push({ x: ccx, y: ccy });
    }

    attempts = 0;
    while (grassList.length < grassCount && attempts < grassCount * 6) {
      attempts++;
      var gx, gy;
      if (clusterCenters.length > 0 && Math.random() < 0.62) {
        var cl = clusterCenters[Math.floor(Math.random() * clusterCenters.length)];
        var ang = Math.random() * TWO_PI;
        var dist = Math.random() * 240;
        gx = clamp(cl.x + Math.cos(ang) * dist, 70, worldWidth - 70);
        gy = clamp(cl.y + Math.sin(ang) * dist, 70, worldHeight - 70);
      } else {
        gx = randRange(70, worldWidth - 70);
        gy = randRange(70, worldHeight - 70);
      }

      // 玩家出生正中心留一小块空地，奶蛙领地内绝不刷高草丛
      var gdx = gx - cx;
      var gdy = gy - cy;
      if (gdx * gdx + gdy * gdy < 95 * 95) continue;
      if (isInsideBossTerritory(gx, gy, grassTerrPad)) continue;
      if (overlapsExistingObstacle(gx, gy, 16, 4)) continue;

      var isLarge = Math.random() < 0.22;
      var grass = {
        id: grassList.length,
        x: gx,
        y: gy,
        radius: isLarge ? randRange(29, 35) : randRange(19, 24),
        isLarge: isLarge,
        cut: false,
        respawnAt: 0,
        phase: Math.random() * TWO_PI
      };
      grassList.push(grass);
      insertIntoGrid(grassGrid, grass, 6);
    }

    // 4) 开局在出生点周围刷出前期青铜宝箱，鼓励玩家开局探索割草与破箱发育
    var initChests = cCfg.initialSpawnCount != null ? cCfg.initialSpawnCount : 3;
    for (var ic = 0; ic < initChests; ic++) {
      spawnChest('bronze', cx, cy, {
        minDist: cCfg.minPlayerDist || 380,
        maxDist: Math.min(cCfg.maxPlayerDist || 1250, 1080)
      });
    }
  }

  /* ========================================================================
     3. 碰撞检测、边界限制与安全刷新点查询
     ======================================================================== */
  function clampToBounds(entity) {
    var pad = (entity.radius || 16) + 12;
    if (entity.x < pad) entity.x = pad;
    else if (entity.x > worldWidth - pad) entity.x = worldWidth - pad;
    if (entity.y < pad) entity.y = pad;
    else if (entity.y > worldHeight - pad) entity.y = worldHeight - pad;
  }

  function resolveObstacleCollision(entity, customRadius) {
    var er = customRadius || entity.radius || 15;
    var c0 = clamp(Math.floor((entity.x - er - 46) / CELL_SIZE), 0, gridCols - 1);
    var c1 = clamp(Math.floor((entity.x + er + 46) / CELL_SIZE), 0, gridCols - 1);
    var r0 = clamp(Math.floor((entity.y - er - 46) / CELL_SIZE), 0, gridRows - 1);
    var r1 = clamp(Math.floor((entity.y + er + 46) / CELL_SIZE), 0, gridRows - 1);

    var hit = false;
    for (var row = r0; row <= r1; row++) {
      for (var col = c0; col <= c1; col++) {
        var bucket = obstacleGrid[cellIndex(col, row)];
        for (var i = 0; i < bucket.length; i++) {
          var o = bucket[i];
          var minDist = er + o.colliderRadius;
          var dx = entity.x - o.x;
          var dy = entity.y - o.y;
          var d2 = dx * dx + dy * dy;
          if (d2 < minDist * minDist) {
            var d = Math.sqrt(d2);
            if (d < 0.001) {
              entity.x += minDist;
            } else {
              var push = minDist - d;
              entity.x += (dx / d) * push;
              entity.y += (dy / d) * push;
            }
            hit = true;
          }
        }
      }
    }
    clampToBounds(entity);
    return hit;
  }

  function isBlockedByObstacle(x, y, radius) {
    var r = radius || 18;
    if (x < r + 20 || x > worldWidth - r - 20 || y < r + 20 || y > worldHeight - r - 20) {
      return true;
    }
    var c0 = clamp(Math.floor((x - r - 45) / CELL_SIZE), 0, gridCols - 1);
    var c1 = clamp(Math.floor((x + r + 45) / CELL_SIZE), 0, gridCols - 1);
    var r0 = clamp(Math.floor((y - r - 45) / CELL_SIZE), 0, gridRows - 1);
    var r1 = clamp(Math.floor((y + r + 45) / CELL_SIZE), 0, gridRows - 1);

    for (var row = r0; row <= r1; row++) {
      for (var col = c0; col <= c1; col++) {
        var bucket = obstacleGrid[cellIndex(col, row)];
        for (var i = 0; i < bucket.length; i++) {
          var o = bucket[i];
          var minDist = r + o.colliderRadius;
          var dx = x - o.x;
          var dy = y - o.y;
          if (dx * dx + dy * dy < minDist * minDist) return true;
        }
      }
    }
    return false;
  }

  function findSafeSpawnPos(originX, originY, minDist, maxDist, entityRadius) {
    var r = entityRadius || 18;
    for (var tries = 0; tries < 24; tries++) {
      var ang = Math.random() * TWO_PI;
      var dist = randRange(minDist, maxDist);
      var x = clamp(originX + Math.cos(ang) * dist, 80, worldWidth - 80);
      var y = clamp(originY + Math.sin(ang) * dist, 80, worldHeight - 80);
      if (!isBlockedByObstacle(x, y, r + 6)) {
        return { x: x, y: y };
      }
    }
    return {
      x: clamp(originX + minDist, 80, worldWidth - 80),
      y: clamp(originY, 80, worldHeight - 80)
    };
  }

  /* ========================================================================
     4. 高草丛减速检测与割草掉落逻辑
     ======================================================================== */
  function getPlayerSlowFactor(x, y, playerRadius) {
    if (grassShatteredMode) return 1.0;
    var pr = (playerRadius || 15) * 0.72;
    var c0 = clamp(Math.floor((x - pr - 36) / CELL_SIZE), 0, gridCols - 1);
    var c1 = clamp(Math.floor((x + pr + 36) / CELL_SIZE), 0, gridCols - 1);
    var r0 = clamp(Math.floor((y - pr - 36) / CELL_SIZE), 0, gridRows - 1);
    var r1 = clamp(Math.floor((y + pr + 36) / CELL_SIZE), 0, gridRows - 1);

    for (var row = r0; row <= r1; row++) {
      for (var col = c0; col <= c1; col++) {
        var bucket = grassGrid[cellIndex(col, row)];
        for (var i = 0; i < bucket.length; i++) {
          var g = bucket[i];
          if (g.cut) continue;
          var hitR = pr + g.radius * 0.78;
          var dx = x - g.x;
          var dy = y - g.y;
          if (dx * dx + dy * dy < hitR * hitR) {
            // 走进大草丛减速 18%，普通草丛减速 12%
            return g.isLarge ? 0.82 : 0.88;
          }
        }
      }
    }
    return 1.0;
  }

  function rollGrassLoot(g, elapsedSec) {
    var cfg = getCfg();
    var rates = (cfg.WORLD && cfg.WORLD.grassDropRates) || {};
    var expChance = rates.expOrbChance != null ? rates.expOrbChance : 0.36;
    var heartChance = rates.heartChance != null ? rates.heartChance : 0.032;
    var magnetChance = rates.magnetChance != null ? rates.magnetChance : 0.012;
    var bombChance = rates.bombChance != null ? rates.bombChance : 0.008;

    // 大草丛有小概率掉落全屏磁铁或清屏炸弹，且基础掉落更丰厚
    if (g.isLarge) {
      var specialRoll = Math.random();
      if (specialRoll < Math.max(0.045, magnetChance * 3.5)) {
        spawnPickup('magnet', g.x, g.y);
        return;
      }
      if (specialRoll < Math.max(0.045, magnetChance * 3.5) + Math.max(0.032, bombChance * 3.5)) {
        spawnPickup('bomb', g.x, g.y);
        return;
      }
    } else {
      // 普通草丛极小概率也可爆出稀缺道具
      var tinyRoll = Math.random();
      if (tinyRoll < magnetChance * 0.35) {
        spawnPickup('magnet', g.x, g.y);
        return;
      }
      if (tinyRoll < magnetChance * 0.35 + bombChance * 0.35) {
        spawnPickup('bomb', g.x, g.y);
        return;
      }
    }

    var roll = Math.random();
    var heartRate = g.isLarge ? heartChance * 1.9 : heartChance;
    var expRate = g.isLarge ? Math.min(0.55, expChance * 1.4) : expChance;
    var coinRate = g.isLarge ? 0.24 : 0.16;

    if (roll < heartRate) {
      spawnPickup('heart', g.x, g.y);
    } else if (roll < heartRate + expRate) {
      var blueProb = (elapsedSec || 0) > 240 ? (g.isLarge ? 0.36 : 0.18) : (g.isLarge ? 0.16 : 0.05);
      spawnExpOrb(g.x, g.y, Math.random() < blueProb ? 'blue' : 'green');
    } else if (roll < heartRate + expRate + coinRate) {
      spawnPickup('coin', g.x, g.y, { value: g.isLarge ? 8 : 4 });
    }
  }

  function cutGrassInCircle(x, y, radius, elapsedSec) {
    var cutCount = 0;
    var c0 = clamp(Math.floor((x - radius - 38) / CELL_SIZE), 0, gridCols - 1);
    var c1 = clamp(Math.floor((x + radius + 38) / CELL_SIZE), 0, gridCols - 1);
    var r0 = clamp(Math.floor((y - radius - 38) / CELL_SIZE), 0, gridRows - 1);
    var r1 = clamp(Math.floor((y + radius + 38) / CELL_SIZE), 0, gridRows - 1);

    for (var row = r0; row <= r1; row++) {
      for (var col = c0; col <= c1; col++) {
        var bucket = grassGrid[cellIndex(col, row)];
        for (var i = 0; i < bucket.length; i++) {
          var g = bucket[i];
          if (g.cut) continue;
          var hitR = radius + g.radius * 0.72;
          var dx = x - g.x;
          var dy = y - g.y;
          if (dx * dx + dy * dy <= hitR * hitR) {
            g.cut = true;
            g.respawnAt = (elapsedSec || 0) + randRange(22, 38);
            stats.grassCut++;
            cutCount++;

            // 爆出飞舞草屑粒子
            var leafCount = g.isLarge ? 9 : 5;
            for (var k = 0; k < leafCount; k++) {
              var a = Math.random() * TWO_PI;
              var spd = randRange(55, g.isLarge ? 165 : 130);
              spawnParticle({
                kind: 'leaf',
                x: g.x + randRange(-8, 8),
                y: g.y + randRange(-8, 8),
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd - randRange(15, 45),
                drag: 0.90,
                size: randRange(4.5, g.isLarge ? 8.5 : 6.8),
                rot: Math.random() * TWO_PI,
                vrot: randRange(-10, 10),
                color: k % 3 === 0 ? '#86EFAC' : (k % 2 === 0 ? '#4DA13B' : '#2E6B27'),
                life: randRange(0.32, 0.56)
              });
            }

            rollGrassLoot(g, elapsedSec);
          }
        }
      }
    }

    if (cutCount > 0 && global.NaiwaAudio && global.NaiwaAudio.playGrassCut) {
      global.NaiwaAudio.playGrassCut();
    }
    return cutCount;
  }

  /* ========================================================================
     5. 掉落物对象池（带智能经验球合并，确保后期满地经验球也不掉帧、不丢经验）
     ======================================================================== */
  function allocatePickupSlot(preferMergeForExp) {
    for (var i = 0; i < pickupPool.length; i++) {
      if (!pickupPool[i].active) return pickupPool[i];
    }

    // 池满时：优先把最老的 2 颗普通绿/蓝经验球合并，释放空位同时保留全部经验值
    var firstLow = null;
    var secondLow = null;
    for (var j = 0; j < pickupPool.length; j++) {
      var p = pickupPool[j];
      if (p.kind === 'exp' && (p.tier === 'green' || p.tier === 'blue') && !p.magnetized) {
        if (!firstLow || p.age > firstLow.age) {
          secondLow = firstLow;
          firstLow = p;
        } else if (!secondLow || p.age > secondLow.age) {
          secondLow = p;
        }
      }
    }

    if (firstLow && secondLow) {
      secondLow.value += firstLow.value;
      if (secondLow.value >= 45) secondLow.tier = 'purple';
      else if (secondLow.value >= 15) secondLow.tier = 'blue';
      firstLow.active = false;
      activePickupCount = Math.max(0, activePickupCount - 1);
      return firstLow;
    }

    // 极端情况回收最老的普通经验球
    if (firstLow) {
      firstLow.active = false;
      activePickupCount = Math.max(0, activePickupCount - 1);
      return firstLow;
    }

    // 若非关键道具且全屏满载，直接放弃防止覆盖神装或急救血包
    if (preferMergeForExp) return null;
    for (var k = 0; k < pickupPool.length; k++) {
      if (pickupPool[k].kind !== 'relic' && pickupPool[k].kind !== 'medkit') {
        return pickupPool[k];
      }
    }
    return pickupPool[0];
  }

  function countActiveMedkits() {
    var count = 0;
    for (var i = 0; i < pickupPool.length; i++) {
      if (pickupPool[i].active && pickupPool[i].kind === 'medkit') {
        count++;
      }
    }
    return count;
  }

  function getActiveMedkits() {
    var list = [];
    for (var i = 0; i < pickupPool.length; i++) {
      var p = pickupPool[i];
      if (p.active && p.kind === 'medkit') {
        list.push(p);
      }
    }
    return list;
  }

  function spawnMedkitNearPlayer(player) {
    if (!player) return null;
    var medSettings = getMedkitSpawnSettings();
    if (countActiveMedkits() >= medSettings.maxActive) return null;

    var pos = null;
    for (var tries = 0; tries < 24; tries++) {
      var ang = Math.random() * TWO_PI;
      var dist = randRange(300, 660);
      var x = clamp(player.x + Math.cos(ang) * dist, 110, worldWidth - 110);
      var y = clamp(player.y + Math.sin(ang) * dist, 110, worldHeight - 110);
      if (!isBlockedByObstacle(x, y, 26)) {
        pos = { x: x, y: y };
        break;
      }
    }
    if (!pos) {
      pos = findSafeSpawnPos(player.x, player.y, 260, 560, 22);
    }

    var item = spawnPickup('medkit', pos.x, pos.y, { value: 0 });
    if (item) {
      item.vx = 0;
      item.vy = 0;
      item.radius = 15;
      stats.medkitsSpawned++;
      spawnRing(pos.x, pos.y, 72, '#4ADE80', 3.5, 0.55);
      spawnBurst(pos.x, pos.y, 8, '#86EFAC', 90, 'dot');
    }
    return item;
  }

  function spawnArenaMedkits(player, count) {
    if (!player || !count || count <= 0) return 0;
    var medSettings = getMedkitSpawnSettings();
    var spawned = 0;
    var baseAng = Math.random() * TWO_PI;
    for (var i = 0; i < count; i++) {
      if (countActiveMedkits() >= medSettings.maxActive) break;
      var ang = baseAng + (TWO_PI / count) * i + randRange(-0.22, 0.22);
      var dist = randRange(230, 420);
      var x = clamp(player.x + Math.cos(ang) * dist, 110, worldWidth - 110);
      var y = clamp(player.y + Math.sin(ang) * dist, 110, worldHeight - 110);
      if (isBlockedByObstacle(x, y, 22)) {
        var safe = findSafeSpawnPos(player.x, player.y, 210, 440, 20);
        x = safe.x;
        y = safe.y;
      }
      var item = spawnPickup('medkit', x, y, { value: 0 });
      if (item) {
        item.vx = 0;
        item.vy = 0;
        item.radius = 15;
        stats.medkitsSpawned++;
        spawned++;
        spawnRing(x, y, 76, '#4ADE80', 4, 0.52);
      }
    }
    return spawned;
  }

  /* ========================================================================
     5.2 全阶段奶糖刷新与盟友豆奶回血联动系统
     - 前期（二阶段奶蛙登场前）：全局计数 earlyMilkCandySpawned 限刷 2 颗（01:40 / 04:20）
     - 后期（二阶段奶蛙 / 三阶段 / 奶虫）：计时器永不暂停，满 2 颗定时奶糖自动淘汰最远/最久那 1 颗并在主角周围 150~370px 立刻补新糖
     - 盟友豆奶回血联动：主角拾取或盟友豆奶触碰奶糖时调用 NaiwaEnemies.healAllyDounai(0.22)，不抢占主角奶糖收益
     ======================================================================== */
  function getTileSize() {
    return TILE_SIZE;
  }

  function getMilkCandyCfg() {
    var cfg = getCfg();
    var E = global.NaiwaEnemies;
    var isNaichong = !!(E && typeof E.isNaichongActive === 'function' && E.isNaichongActive());
    var ncCandy = cfg.NAICHONG && cfg.NAICHONG.candy;
    var fbCandy = cfg.FINAL_BOSS && cfg.FINAL_BOSS.candy;
    var src = (isNaichong && ncCandy) ? ncCandy : (fbCandy || {});
    var defaultInterval = isNaichong ? 7.0 : 7.5;
    return {
      interval: src.interval != null ? src.interval : defaultInterval,
      maxActive: src.maxActive != null ? src.maxActive : 2,
      minDist: src.minDist != null ? src.minDist : 150,
      maxDist: src.maxDist != null ? src.maxDist : 370,
      instantHeal: src.instantHeal != null ? src.instantHeal : 0.30,
      healPerSecond: src.healPerSecond != null ? src.healPerSecond : 0.08,
      speedBoost: src.speedBoost != null ? src.speedBoost : 0.45,
      buffDuration: src.buffDuration != null ? src.buffDuration : 4.5
    };
  }

  function isLateMilkCandyStage() {
    var E = global.NaiwaEnemies;
    if (!E) return false;
    if (typeof E.isNaichongActive === 'function' && E.isNaichongActive()) return true;
    if (typeof E.isTrueBattleActive === 'function' && E.isTrueBattleActive()) return true;
    if (typeof E.getFinalBoss === 'function') {
      var fb = E.getFinalBoss();
      if (fb && !fb.dead && ((fb.phase || 1) >= 2 || fb.trueForm)) return true;
    }
    if (typeof E.getFinalBossState === 'function') {
      var fbs = E.getFinalBossState();
      if (fbs && ((fbs.phase || 1) >= 2 || fbs.trueForm)) return true;
    }
    return false;
  }

  function getMilkCandies() {
    return milkCandies;
  }

  function clearMilkCandies() {
    milkCandies.length = 0;
  }

  function countTimedMilkCandies() {
    var n = 0;
    for (var i = 0; i < milkCandies.length; i++) {
      if (milkCandies[i] && milkCandies[i].isTimed) n++;
    }
    return n;
  }

  function evictFarthestOrOldestTimedCandy(player, preferTimedOnly) {
    if (milkCandies.length === 0) return null;
    var bestIdx = -1;
    var bestDist2 = -1;
    var bestAge = -1;
    var px = player ? player.x : worldWidth * 0.5;
    var py = player ? player.y : worldHeight * 0.5;

    for (var i = 0; i < milkCandies.length; i++) {
      var c = milkCandies[i];
      if (!c) continue;
      if (preferTimedOnly && !c.isTimed) continue;
      var dx = c.x - px;
      var dy = c.y - py;
      var d2 = dx * dx + dy * dy;
      var age = c.age || 0;
      // 优先销毁离主角最远的；距离接近时销毁存在最久（seq 更小 / age 更大）的那颗
      if (bestIdx < 0 || d2 > bestDist2 + 576 || (Math.abs(d2 - bestDist2) <= 576 && age > bestAge)) {
        bestIdx = i;
        bestDist2 = d2;
        bestAge = age;
      }
    }

    if (bestIdx < 0 && preferTimedOnly) {
      return evictFarthestOrOldestTimedCandy(player, false);
    }
    if (bestIdx < 0) return null;
    var removed = milkCandies.splice(bestIdx, 1)[0];
    if (removed) {
      spawnBurst(removed.x, removed.y, 6, '#FEF08A', 85, 'dot');
    }
    return removed;
  }

  function spawnMilkCandyNearPlayer(player, opts) {
    if (!player) return null;
    var o = opts || {};
    var cCfg = getMilkCandyCfg();
    var isTimed = o.isTimed !== false;
    var maxTimed = o.maxActive != null ? o.maxActive : (cCfg.maxActive || 2);

    if (isTimed && countTimedMilkCandies() >= maxTimed) {
      evictFarthestOrOldestTimedCandy(player, true);
    } else if (!isTimed && milkCandies.length >= 6) {
      evictFarthestOrOldestTimedCandy(player, false);
    }

    var minD = o.minDist != null ? o.minDist : (cCfg.minDist || 150);
    var maxD = o.maxDist != null ? o.maxDist : (cCfg.maxDist || 370);
    var pos = findSafeSpawnPos(player.x, player.y, minD, maxD, 22);
    var candy = {
      id: nextCandySeq++,
      x: pos.x,
      y: pos.y,
      radius: 16,
      phase: Math.random() * TWO_PI,
      age: 0,
      isTimed: isTimed,
      isEarly: !!o.isEarly,
      allyHealed: false
    };
    milkCandies.push(candy);
    stats.milkCandiesSpawned++;
    spawnRing(candy.x, candy.y, 78, '#FDE047', 4, 0.48);
    spawnBurst(candy.x, candy.y, 10, '#FEF08A', 110, 'dot');
    if (o.announceText) {
      spawnFloatingText(candy.x, candy.y - 20, o.announceText, '#FDE047', true);
    }
    return candy;
  }

  function spawnMilkCandy(xOrPlayer, yOrOpts, extraOpts) {
    if (xOrPlayer && typeof xOrPlayer === 'object' && typeof xOrPlayer.x === 'number') {
      return spawnMilkCandyNearPlayer(xOrPlayer, yOrOpts);
    }
    var x = clamp(Number(xOrPlayer) || worldWidth * 0.5, 48, worldWidth - 48);
    var y = clamp(Number(yOrOpts) || worldHeight * 0.5, 48, worldHeight - 48);
    var o = extraOpts || {};
    if (milkCandies.length >= 6) {
      milkCandies.shift();
    }
    var candy = {
      id: nextCandySeq++,
      x: x,
      y: y,
      radius: 16,
      phase: Math.random() * TWO_PI,
      age: 0,
      isTimed: !!o.isTimed,
      isEarly: !!o.isEarly,
      allyHealed: false
    };
    milkCandies.push(candy);
    stats.milkCandiesSpawned++;
    spawnRing(candy.x, candy.y, 72, '#FDE047', 3.5, 0.42);
    return candy;
  }

  function getAliveAllyDounai() {
    var E = global.NaiwaEnemies;
    if (!E) return null;
    if (typeof E.getAllyDounai === 'function') {
      var a = E.getAllyDounai();
      if (a && !a.dead && (a.hp == null || a.hp > 0)) return a;
    }
    if (E.allyDounai && !E.allyDounai.dead && (E.allyDounai.hp == null || E.allyDounai.hp > 0)) {
      return E.allyDounai;
    }
    return null;
  }

  function triggerAllyDounaiCandyHeal(allyRef) {
    var E = global.NaiwaEnemies;
    if (!E || typeof E.healAllyDounai !== 'function') return false;
    var healed = E.healAllyDounai(0.22);
    var ally = allyRef || getAliveAllyDounai();
    if (ally && healed !== false) {
      spawnRing(ally.x, ally.y, (ally.radius || 30) * 1.9, '#F9A8D4', 4, 0.42);
      spawnBurst(ally.x, ally.y, 8, '#FBCFE8', 110, 'dot');
    }
    return healed;
  }

  function updateMilkCandies(dt, player, elapsedSec) {
    if (!player || player.dead) return;
    var cCfg = getMilkCandyCfg();
    var lateStage = isLateMilkCandyStage();
    var tSec = Number(elapsedSec) || 0;

    if (!lateStage) {
      wasLateCandyStage = false;
      // 前期奶糖：二阶段奶蛙登场前，地图总共只刷 2 颗（约 01:40 与 04:20 各 1 颗）
      if (earlyMilkCandySpawned < MAX_EARLY_MILK_CANDIES) {
        var nextTriggerSec = EARLY_MILK_CANDY_TIMES[earlyMilkCandySpawned];
        if (nextTriggerSec != null && tSec >= nextTriggerSec) {
          var spawnedEarly = spawnMilkCandyNearPlayer(player, {
            isTimed: true,
            isEarly: true,
            minDist: 180,
            maxDist: 360,
            announceText: '🍬 奶糖补给！'
          });
          if (spawnedEarly) {
            earlyMilkCandySpawned++;
          }
        }
      }
    } else {
      // 后期奶糖（二阶段奶蛙 / 三阶段 / 奶虫）：计时器永不暂停，满 2 颗到点即销毁最远/最久那颗并立刻近身刷新
      if (!wasLateCandyStage) {
        wasLateCandyStage = true;
        lateMilkCandyTimer = Math.min(lateMilkCandyTimer, 1.5);
      }
      lateMilkCandyTimer -= dt;
      if (lateMilkCandyTimer <= 0) {
        lateMilkCandyTimer = cCfg.interval || 7.5;
        spawnMilkCandyNearPlayer(player, {
          isTimed: true,
          isEarly: false,
          maxActive: cCfg.maxActive || 2,
          minDist: cCfg.minDist || 150,
          maxDist: cCfg.maxDist || 370
        });
      }
    }

    var ally = getAliveAllyDounai();
    var pRadius = player.radius || 15;
    var pickupR = (player && player.pickupRadius) ? player.pickupRadius : 82;
    var baseSupplyR = 76;
    var extraPickup = Math.max(0, pickupR - baseSupplyR);
    var supplyR = baseSupplyR + extraPickup * 0.50;
    var canPullCandy = (player.hp < (player.maxHp || 110)) || (tSec > 0) || isFinalBossBattleActive();
    for (var i = milkCandies.length - 1; i >= 0; i--) {
      var candy = milkCandies[i];
      if (!candy) {
        milkCandies.splice(i, 1);
        continue;
      }
      candy.age = (candy.age || 0) + dt;

      // 盟友豆奶触碰奶糖：给她回复约 22% 最大生命，但不销毁奶糖、不抢占主角奶糖收益
      if (ally && !candy.allyHealed) {
        var allyTouchR = (candy.radius || 16) + (ally.radius || 28) + 8;
        if (Math.hypot(ally.x - candy.x, ally.y - candy.y) <= allyTouchR) {
          candy.allyHealed = true;
          triggerAllyDounaiCandyHeal(ally);
        }
      }

      // 主角拾取奶糖：主角吃满回血 + 狂飙加速，同时若场上存在存活盟友豆奶也同步给她回 22% 血
      var playerTouchR = (candy.radius || 16) + pRadius + 7;
      var cdx = player.x - candy.x;
      var cdy = player.y - candy.y;
      var cDist = Math.hypot(cdx, cdy);
      if (canPullCandy && cDist > playerTouchR && cDist < supplyR) {
        var pullStep = Math.min(cDist, 260 * dt);
        if (cDist > 0.0001) {
          candy.x += (cdx / cDist) * pullStep;
          candy.y += (cdy / cDist) * pullStep;
          cDist -= pullStep;
        }
      }
      if (cDist > playerTouchR) continue;

      milkCandies.splice(i, 1);
      stats.milkCandiesCollected++;

      var healAmt = Math.round((player.maxHp || 110) * (cCfg.instantHeal || 0.30));
      player.hp = Math.min(player.maxHp, player.hp + healAmt);
      player.candyTimer = cCfg.buffDuration || 4.5;
      player.candyHealRate = cCfg.healPerSecond || 0.08;
      player.candySpeedBoost = cCfg.speedBoost || 0.45;
      if (global.NaiwaSkills && typeof global.NaiwaSkills.grantMagnetCandyBlock === 'function') global.NaiwaSkills.grantMagnetCandyBlock();

      spawnBurst(candy.x, candy.y, 12, '#FEF08A', 160, 'dot');
      spawnRing(candy.x, candy.y, 110, '#FDE047', 4.5, 0.42);
      spawnFloatingText(candy.x, candy.y - 16, '🍬 奶糖狂飙！', '#FDE047', true);
      if (global.NaiwaAudio && global.NaiwaAudio.playCandyPickup) {
        global.NaiwaAudio.playCandyPickup();
      }

      if (ally && !candy.allyHealed) {
        triggerAllyDounaiCandyHeal(ally);
      }
    }
  }

  function getMilkCandyState() {
    return {
      earlyMilkCandySpawned: earlyMilkCandySpawned,
      maxEarlyMilkCandies: MAX_EARLY_MILK_CANDIES,
      lateMilkCandyTimer: lateMilkCandyTimer,
      isLateStage: isLateMilkCandyStage(),
      activeCount: milkCandies.length,
      timedActiveCount: countTimedMilkCandies()
    };
  }

  /* ========================================================================
     5.5 固定探索宝箱系统（前期铜箱 / 中期银箱 / 后期金箱，打破爆海量经验 + 急救血包）
     ======================================================================== */
  function getChestsCfg() {
    var cfg = getCfg();
    return cfg.CHESTS || (cfg.WORLD && cfg.WORLD.chests) || {};
  }

  function resolveChestTier(tierOrSec) {
    var cCfg = getChestsCfg();
    var tiers = cCfg.tiers || {};
    if (typeof tierOrSec === 'string' && tiers[tierOrSec]) {
      return tiers[tierOrSec];
    }
    if (typeof cCfg.getTierByTime === 'function') {
      return cCfg.getTierByTime(typeof tierOrSec === 'number' ? tierOrSec : 0);
    }
    var t = Number(tierOrSec) || 0;
    if (t < 100 && tiers.bronze) return tiers.bronze;
    if (t < 200 && tiers.silver) return tiers.silver;
    if (tiers.gold) return tiers.gold;
    return {
      id: 'bronze',
      name: '青铜宝箱',
      hp: 95,
      radius: 22,
      color: '#cd7f32',
      trimColor: '#fde68a',
      drops: { expOrbs: { green: 6, blue: 4 }, medkitCount: 1, magnetChance: 0.15 }
    };
  }

  function getActiveChests() {
    var list = [];
    for (var i = 0; i < chests.length; i++) {
      var ch = chests[i];
      if (ch && ch.active && !ch.opened && !ch.dead) {
        list.push(ch);
      }
    }
    return list;
  }

  function isTooCloseToChest(x, y, minSpacing) {
    var gap = minSpacing || 300;
    var gap2 = gap * gap;
    for (var i = 0; i < chests.length; i++) {
      var ch = chests[i];
      if (!ch || ch.opened || ch.dead || !ch.active) continue;
      var dx = x - ch.x;
      var dy = y - ch.y;
      if (dx * dx + dy * dy < gap2) return true;
    }
    return false;
  }

  function findChestSpawnPos(anchorX, anchorY, minDist, maxDist, radius, minSpacing) {
    var r = radius || 24;
    var minD = minDist || 380;
    var maxD = maxDist || 1250;
    for (var tries = 0; tries < 36; tries++) {
      var ang = Math.random() * TWO_PI;
      var dist = randRange(minD, maxD);
      var x = clamp(anchorX + Math.cos(ang) * dist, 150, worldWidth - 150);
      var y = clamp(anchorY + Math.sin(ang) * dist, 150, worldHeight - 150);
      if (isInsideBossTerritory(x, y, 130)) continue;
      if (isBlockedByObstacle(x, y, r + 14)) continue;
      if (isTooCloseToChest(x, y, minSpacing)) continue;
      return { x: x, y: y };
    }
    // 兜底：放宽宝箱间距重试一次
    for (var t2 = 0; t2 < 18; t2++) {
      var ang2 = Math.random() * TWO_PI;
      var dist2 = randRange(minD, maxD);
      var x2 = clamp(anchorX + Math.cos(ang2) * dist2, 150, worldWidth - 150);
      var y2 = clamp(anchorY + Math.sin(ang2) * dist2, 150, worldHeight - 150);
      if (isInsideBossTerritory(x2, y2, 110)) continue;
      if (!isBlockedByObstacle(x2, y2, r + 8)) {
        return { x: x2, y: y2 };
      }
    }
    return null;
  }

  function spawnChest(tierOrSec, anchorX, anchorY, opts) {
    var cCfg = getChestsCfg();
    var tierCfg = resolveChestTier(tierOrSec);
    var o = opts || {};
    var ax = anchorX != null ? anchorX : worldWidth * 0.5;
    var ay = anchorY != null ? anchorY : worldHeight * 0.5;
    var r = tierCfg.radius || 22;
    var pos = o.pos || findChestSpawnPos(
      ax,
      ay,
      o.minDist != null ? o.minDist : (cCfg.minPlayerDist || 380),
      o.maxDist != null ? o.maxDist : (cCfg.maxPlayerDist || 1250),
      r,
      cCfg.minSpacing || 320
    );
    if (!pos) return null;

    var cid = nextChestId++;
    var hpVal = tierCfg.hp || 95;
    var chest = {
      id: cid,
      uid: 'chest_' + cid,
      kind: 'chest',
      isChest: true,
      isBoss: false,
      peaceful: true,
      tierId: tierCfg.id || 'bronze',
      tier: tierCfg.id || 'bronze',
      name: tierCfg.name || '青铜宝箱',
      x: pos.x,
      y: pos.y,
      radius: r,
      hp: hpVal,
      maxHp: hpVal,
      color: tierCfg.color || '#cd7f32',
      trimColor: tierCfg.trimColor || '#fde68a',
      drops: tierCfg.drops || { expOrbs: { green: 6, blue: 4 }, medkitCount: 1 },
      phase: Math.random() * TWO_PI,
      hitFlash: 0,
      shakeTimer: 0,
      opened: false,
      dead: false,
      active: true
    };
    chests.push(chest);
    if (o.fx) {
      spawnRing(pos.x, pos.y, 76, chest.trimColor, 4, 0.5);
    }
    return chest;
  }

  function damageChest(chest, dmg, isCrit, elapsedSec) {
    if (!chest || chest.dead || chest.opened || !chest.active || dmg <= 0) return false;
    chest.hp = Math.max(0, chest.hp - dmg);
    chest.hitFlash = 0.14;
    chest.shakeTimer = 0.18;

    spawnBurst(chest.x, chest.y - 6, isCrit ? 6 : 3, chest.trimColor || '#FDE68A', 120, 'dot');

    if (chest.hp <= 0) {
      chest.dead = true;
      chest.opened = true;
      chest.active = false;
      stats.chestsOpened++;

      var A = global.NaiwaAudio;
      if (A && A.playPickup) A.playPickup('relic');
      spawnRing(chest.x, chest.y, 145, chest.trimColor || '#FACC15', 6, 0.48);
      spawnBurst(chest.x, chest.y, 18, chest.trimColor || '#FEF08A', 210, 'dot');
      spawnFloatingText(chest.x, chest.y - 26, '开启 ' + chest.name + '！', chest.trimColor || '#FDE047', true);

      // 爆出对应品阶的大量经验球
      var drops = chest.drops || {};
      var expMap = drops.expOrbs || { green: 6, blue: 4 };
      var tierKeys = ['green', 'blue', 'purple', 'gold'];
      for (var ti = 0; ti < tierKeys.length; ti++) {
        var tk = tierKeys[ti];
        var cnt = expMap[tk] || 0;
        for (var ci = 0; ci < cnt; ci++) {
          spawnExpOrb(
            chest.x + randRange(-26, 26),
            chest.y + randRange(-26, 26),
            tk
          );
        }
      }

      // 必定掉落高回血急救血包（按 1.5 倍 / 最终决战 3 倍补给倍率额外增掉）
      var cfg = getCfg();
      var mCfg = (cfg.WORLD && cfg.WORLD.medkit) || {};
      var bonusChance = isFinalBossBattleActive() ? 1.0 : (mCfg.chestBonusChance != null ? mCfg.chestBonusChance : 0.50);
      var medCount = Math.max(1, drops.medkitCount || 1);
      if (Math.random() < bonusChance) medCount += 1;
      if (isFinalBossBattleActive()) medCount += 1;
      for (var mi = 0; mi < medCount; mi++) {
        var mk = spawnPickup('medkit', chest.x + randRange(-26, 26), chest.y + randRange(-26, 26), { value: 0 });
        if (mk) {
          mk.radius = 15;
          stats.medkitsSpawned++;
        }
      }

      // 概率附加全屏磁铁，一举收割满地宝箱经验
      if (drops.magnetChance && Math.random() < drops.magnetChance) {
        spawnPickup('magnet', chest.x + randRange(-18, 18), chest.y + randRange(-18, 18));
      }

      return true;
    }
    return false;
  }

  function spawnExpOrb(x, y, tier, customValue) {
    var cfg = getCfg();
    var orbTable = (cfg.EXP && cfg.EXP.orbs) || {};
    var t = orbTable[tier] ? tier : 'green';
    var info = orbTable[t] || { value: 4, radius: 6.5 };

    var slot = allocatePickupSlot(t === 'green');
    if (!slot) return null;

    var ang = Math.random() * TWO_PI;
    var popSpd = randRange(35, 95);
    slot.active = true;
    slot.kind = 'exp';
    slot.tier = t;
    slot.x = clamp(x, 30, worldWidth - 30);
    slot.y = clamp(y, 30, worldHeight - 30);
    slot.vx = Math.cos(ang) * popSpd;
    slot.vy = Math.sin(ang) * popSpd;
    slot.value = customValue != null ? customValue : info.value;
    slot.radius = info.radius || 7;
    slot.phase = Math.random() * TWO_PI;
    slot.age = 0;
    slot.magnetized = globalMagnetTimer > 0;
    slot.pullSpeed = 160;
    slot.icon = '';
    slot.relic = null;

    activePickupCount++;
    return slot;
  }

  function spawnPickup(kind, x, y, extra) {
    if (kind === 'exp') {
      return spawnExpOrb(x, y, (extra && extra.tier) || 'green', extra && extra.value);
    }

    var slot = allocatePickupSlot(false);
    if (!slot) return null;

    var cfg = getCfg();
    var pCfg = (cfg.PICKUPS && cfg.PICKUPS[kind]) || {};
    var ang = Math.random() * TWO_PI;
    var popSpd = kind === 'relic' ? 75 : randRange(40, 100);

    slot.active = true;
    slot.kind = kind;
    slot.tier = 'gold';
    slot.x = clamp(x, 36, worldWidth - 36);
    slot.y = clamp(y, 36, worldHeight - 36);
    slot.vx = Math.cos(ang) * popSpd;
    slot.vy = Math.sin(ang) * popSpd;
    slot.value = (extra && extra.value != null) ? extra.value : 5;
    slot.radius = pCfg.radius || (kind === 'coin' ? 8.5 : 12);
    slot.phase = Math.random() * TWO_PI;
    slot.age = 0;
    slot.magnetized = (kind === 'coin' && globalMagnetTimer > 0);
    slot.pullSpeed = 180;
    slot.icon = (extra && extra.icon) || (extra && extra.relic && extra.relic.icon) || '';
    slot.relic = (extra && extra.relic) || null;

    activePickupCount++;
    return slot;
  }

  function spawnEnemyDrops(x, y, waveCfg, bossCfg, isEaster) {
    if (bossCfg) {
      var goldN = bossCfg.rewardGoldOrbs || 2;
      var purpleN = bossCfg.rewardPurpleOrbs || 5;
      var i;
      for (i = 0; i < goldN; i++) {
        spawnExpOrb(x + randRange(-36, 36), y + randRange(-36, 36), 'gold');
      }
      for (i = 0; i < purpleN; i++) {
        spawnExpOrb(x + randRange(-42, 42), y + randRange(-42, 42), 'purple');
      }
      // 生肖 Boss 额外必掉回血与金币簇
      if (!isEaster) {
        spawnPickup('heart', x + randRange(-20, 20), y + randRange(-20, 20));
        if (Math.random() < 0.50) {
          var smk = spawnPickup('medkit', x + randRange(-24, 24), y + randRange(-24, 24), { value: 0 });
          if (smk) { smk.radius = 15; stats.medkitsSpawned++; }
        }
        for (i = 0; i < 3; i++) {
          spawnPickup('coin', x + randRange(-30, 30), y + randRange(-30, 30), { value: 12 });
        }
      } else {
        // 中立彩蛋 Boss 丰厚击杀奖励：2~3 个大血包 + 专属永久圣物 Buff
        var medDrops = bossCfg.medkitDrops || 3;
        for (i = 0; i < medDrops; i++) {
          var emAng = (TWO_PI / medDrops) * i;
          var emk = spawnPickup(
            'medkit',
            x + Math.cos(emAng) * 34,
            y + Math.sin(emAng) * 34,
            { value: 0 }
          );
          if (emk) {
            emk.radius = 15;
            stats.medkitsSpawned++;
          }
        }
      }
      return;
    }

    // 35 秒主线 Boss 滞留防拖怪：滞留期间普通小怪经验球产出降至 bossStallMinionExpMult (20%)
    var shouldDropExp = true;
    if (global.NaiwaEnemies && typeof global.NaiwaEnemies.isMainBossStalling === 'function' && global.NaiwaEnemies.isMainBossStalling()) {
      var cfg = getCfg();
      var bossStallMinionExpMult =
        (cfg.BALANCE && typeof cfg.BALANCE.bossStallMinionExpMult === 'number') ? cfg.BALANCE.bossStallMinionExpMult :
        (cfg.SPAWN && typeof cfg.SPAWN.bossStallMinionExpMult === 'number') ? cfg.SPAWN.bossStallMinionExpMult :
        (cfg.GAME && typeof cfg.GAME.bossStallMinionExpMult === 'number') ? cfg.GAME.bossStallMinionExpMult :
        (cfg.ENEMIES && typeof cfg.ENEMIES.bossStallMinionExpMult === 'number') ? cfg.ENEMIES.bossStallMinionExpMult :
        (cfg.PICKUPS && typeof cfg.PICKUPS.bossStallMinionExpMult === 'number') ? cfg.PICKUPS.bossStallMinionExpMult :
        (cfg.WORLD && typeof cfg.WORLD.bossStallMinionExpMult === 'number') ? cfg.WORLD.bossStallMinionExpMult :
        (typeof cfg.bossStallMinionExpMult === 'number') ? cfg.bossStallMinionExpMult : 0.20;
      shouldDropExp = Math.random() < bossStallMinionExpMult;
    }

    if (shouldDropExp) {
      // 普通小兵按当前波次权重掉落绿/蓝/紫经验球
      var weights = (waveCfg && waveCfg.orbWeights) || { green: 0.9, blue: 0.1, purple: 0 };
      var r = Math.random();
      var tier = 'green';
      if (r < (weights.green || 0)) tier = 'green';
      else if (r < (weights.green || 0) + (weights.blue || 0)) tier = 'blue';
      else tier = 'purple';

      spawnExpOrb(x, y, tier);
    }

    // 小兵额外掉落金币或红心（回血概率按 1.5x / 终战 3x 提升）
    var bonus = Math.random();
    var heartRate = isFinalBossBattleActive() ? 0.014 : 0.007;
    if (bonus < 0.030) {
      spawnPickup('coin', x + randRange(-10, 10), y + randRange(-10, 10), { value: 5 });
    } else if (bonus < 0.030 + heartRate) {
      spawnPickup('heart', x, y);
    }
  }

  function triggerGlobalMagnet() {
    globalMagnetTimer = 1.6;
    for (var i = 0; i < pickupPool.length; i++) {
      var p = pickupPool[i];
      if (!p.active) continue;
      if (p.kind === 'exp' || p.kind === 'coin') {
        p.magnetized = true;
        p.pullSpeed = Math.max(p.pullSpeed, 320);
      }
    }
  }

  /* ========================================================================
     6. 粒子与伤害飘字对象池
     ======================================================================== */
  var particleCursor = 0;
  function spawnParticle(opts) {
    var slot = null;
    for (var n = 0; n < PARTICLE_POOL_SIZE; n++) {
      var idx = (particleCursor + n) % PARTICLE_POOL_SIZE;
      if (!particlePool[idx].active) {
        slot = particlePool[idx];
        particleCursor = (idx + 1) % PARTICLE_POOL_SIZE;
        activeParticleCount++;
        break;
      }
    }
    // 池满直接环形覆盖最旧槽位
    if (!slot) {
      slot = particlePool[particleCursor];
      particleCursor = (particleCursor + 1) % PARTICLE_POOL_SIZE;
    }

    slot.active = true;
    slot.kind = opts.kind || 'dot';
    slot.x = opts.x || 0;
    slot.y = opts.y || 0;
    slot.vx = opts.vx || 0;
    slot.vy = opts.vy || 0;
    slot.drag = opts.drag != null ? opts.drag : 0.92;
    slot.size = opts.size != null ? opts.size : 4;
    slot.radius = opts.radius != null ? opts.radius : 12;
    slot.maxRadius = opts.maxRadius != null ? opts.maxRadius : 90;
    slot.lineWidth = opts.lineWidth != null ? opts.lineWidth : 4;
    slot.rot = opts.rot || 0;
    slot.vrot = opts.vrot || 0;
    slot.color = opts.color || '#FFF3B0';
    slot.maxLife = opts.life != null ? opts.life : 0.45;
    slot.life = slot.maxLife;
    return slot;
  }

  function spawnBurst(x, y, count, color, speed, kind) {
    var n = count || 6;
    var spd = speed || 120;
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * TWO_PI;
      var v = randRange(spd * 0.4, spd);
      spawnParticle({
        kind: kind || 'dot',
        x: x,
        y: y,
        vx: Math.cos(ang) * v,
        vy: Math.sin(ang) * v,
        size: randRange(2.5, 5.2),
        color: color || '#FFF3B0',
        life: randRange(0.22, 0.46)
      });
    }
  }

  function spawnRing(x, y, maxRadius, color, lineWidth, life) {
    return spawnParticle({
      kind: 'ring',
      x: x,
      y: y,
      radius: 10,
      maxRadius: maxRadius || 160,
      color: color || '#FFD447',
      lineWidth: lineWidth || 5,
      life: life || 0.42
    });
  }

  var textCursor = 0;
  function spawnFloatingText(x, y, text, color, crit) {
    var slot = null;
    for (var n = 0; n < TEXT_POOL_SIZE; n++) {
      var idx = (textCursor + n) % TEXT_POOL_SIZE;
      if (!textPool[idx].active) {
        slot = textPool[idx];
        textCursor = (idx + 1) % TEXT_POOL_SIZE;
        activeTextCount++;
        break;
      }
    }
    if (!slot) {
      slot = textPool[textCursor];
      textCursor = (textCursor + 1) % TEXT_POOL_SIZE;
    }

    slot.active = true;
    slot.x = x + randRange(-10, 10);
    slot.y = y + randRange(-8, 4);
    slot.vx = randRange(-18, 18);
    slot.vy = crit ? -68 : -46;
    slot.text = String(text);
    slot.color = color || (crit ? '#FACC15' : '#FFFFFF');
    slot.crit = !!crit;
    slot.scale = crit ? 1.38 : 1.0;
    slot.maxLife = crit ? 0.88 : 0.66;
    slot.life = slot.maxLife;
    return slot;
  }

  /* ========================================================================
     7. 每帧更新（草丛再生、道具磁吸拾取、粒子与飘字动画）
     ======================================================================== */
  function shatterAllGrass(originX, originY) {
    if (grassShatteredMode) return 0;
    grassShatteredMode = true;
    var ox = originX != null ? originX : worldWidth * 0.5;
    var oy = originY != null ? originY : worldHeight * 0.5;
    var maxFly = 110;
    var spawned = 0;
    var cutCount = 0;
    for (var i = 0; i < grassList.length; i++) {
      var g = grassList[i];
      if (!g.cut) cutCount++;
      g.cut = true;
      g.respawnAt = Infinity;
      if (spawned < maxFly) {
        var dx = g.x - ox;
        var dy = g.y - oy;
        var d2 = dx * dx + dy * dy;
        if (d2 <= 940 * 940) {
          var d = Math.sqrt(d2) || 1;
          var spd = randRange(240, 520);
          spawnParticle({
            kind: 'leaf',
            x: g.x,
            y: g.y,
            vx: (dx / d) * spd + randRange(-70, 70),
            vy: (dy / d) * spd - randRange(50, 140),
            drag: 0.94,
            size: randRange(4.5, 7.5),
            rot: Math.random() * TWO_PI,
            vrot: randRange(-12, 12),
            color: (i % 3 === 0) ? '#A3E635' : ((i % 3 === 1) ? '#65C449' : '#D9F99D'),
            life: randRange(0.55, 0.80)
          });
          spawned++;
        }
      }
    }
    spawnRing(ox, oy, 540, '#FACC15', 10, 0.65);
    spawnRing(ox, oy, 380, '#FF2A5F', 8, 0.52);
    return cutCount;
  }

  function isGrassShattered() {
    return grassShatteredMode;
  }

  function update(dt, player, elapsedSec, callbacks) {
    var cb = callbacks || {};
    var cfg = getCfg();
    var wCfg = cfg.WORLD || {};

    if (globalMagnetTimer > 0) {
      globalMagnetTimer = Math.max(0, globalMagnetTimer - dt);
    }

    // 1) 被割除的高草丛分批缓慢再生（三阶段全图碎草后彻底停止刷新）
    if (!grassShatteredMode) {
      grassRespawnTimer += dt;
      var respawnInterval = wCfg.grassRespawnInterval || 2.6;
      if (grassRespawnTimer >= respawnInterval) {
        grassRespawnTimer = 0;
        var regrown = 0;
        for (var gi = 0; gi < grassList.length && regrown < 6; gi++) {
          var g = grassList[gi];
          if (!g.cut || (elapsedSec || 0) < g.respawnAt) continue;
          if (isInsideBossTerritory(g.x, g.y, 60)) continue;
          if (player) {
            var gdx = g.x - player.x;
            var gdy = g.y - player.y;
            if (gdx * gdx + gdy * gdy < 260 * 260) continue;
          }
          g.cut = false;
          regrown++;
        }
      }
    }

    // 1.5) 急救血包定时刷新：常规阶段 1.5 倍频率（20~30s，上限 6），终局决战 3 倍频率（10~15s，上限 12）
    if (player && !player.dead) {
      var medSettings = getMedkitSpawnSettings();
      if (medSettings.isFinal && !wasFinalBossActive) {
        wasFinalBossActive = true;
        medkitSpawnTimer = Math.min(medkitSpawnTimer, 3.5);
      } else if (!medSettings.isFinal) {
        wasFinalBossActive = false;
      }

      medkitSpawnTimer -= dt;
      if (medkitSpawnTimer <= 0) {
        medkitSpawnTimer = randRange(medSettings.intervalMin, medSettings.intervalMax);
        spawnMedkitNearPlayer(player);
      }

      // 1.6) 更新宝箱受击动画、阶段升级刷新（铜 -> 银 -> 金）与定时补充
      var cCfg = getChestsCfg();
      var maxChests = cCfg.maxActive != null ? cCfg.maxActive : 6;
      for (var chi = chests.length - 1; chi >= 0; chi--) {
        var ch = chests[chi];
        if (!ch || ch.dead || ch.opened || !ch.active) {
          chests.splice(chi, 1);
          continue;
        }
        if (ch.hitFlash > 0) ch.hitFlash = Math.max(0, ch.hitFlash - dt);
        if (ch.shakeTimer > 0) ch.shakeTimer = Math.max(0, ch.shakeTimer - dt);
      }

      var curTierCfg = resolveChestTier(elapsedSec || 0);
      var curTierId = curTierCfg.id || 'bronze';
      if (curTierId !== lastChestTierId) {
        lastChestTierId = curTierId;
        // 进入中期(银箱)或后期(金箱)时，立即在玩家周边生成 2 个新品阶宝箱
        for (var nci = 0; nci < 2; nci++) {
          if (chests.length >= maxChests) {
            // 优先替换离玩家最远且尚未受击的旧品阶宝箱
            var farthestIdx = -1;
            var farthestD2 = -1;
            for (var oi = 0; oi < chests.length; oi++) {
              var oldCh = chests[oi];
              if (oldCh.tierId !== curTierId && oldCh.hp >= oldCh.maxHp) {
                var od2 = (oldCh.x - player.x) * (oldCh.x - player.x) + (oldCh.y - player.y) * (oldCh.y - player.y);
                if (od2 > farthestD2) {
                  farthestD2 = od2;
                  farthestIdx = oi;
                }
              }
            }
            if (farthestIdx >= 0) {
              chests.splice(farthestIdx, 1);
            }
          }
          if (chests.length < maxChests) {
            spawnChest(curTierId, player.x, player.y, { fx: true });
          }
        }
        if (cb.onChestTierChange) {
          cb.onChestTierChange(curTierCfg);
        }
      }

      chestSpawnTimer -= dt;
      if (chestSpawnTimer <= 0) {
        chestSpawnTimer = cCfg.spawnInterval || 22;
        if (chests.length < maxChests) {
          spawnChest(curTierId, player.x, player.y, { fx: true });
        }
      }

      // 1.7) 全阶段奶糖刷新与拾取 / 盟友豆奶回血联动
      updateMilkCandies(dt, player, elapsedSec);
    }

    // 2) 更新掉落物磁吸与拾取判定
    var px = player ? player.x : worldWidth * 0.5;
    var py = player ? player.y : worldHeight * 0.5;
    var pickupR = (player && player.pickupRadius) ? player.pickupRadius : 82;
    var pickupR2 = pickupR * pickupR;
    var baseSupplyR = 76;
    var extraPickup = Math.max(0, pickupR - baseSupplyR);
    var supplyR = baseSupplyR + extraPickup * 0.50;
    var supplyR2 = supplyR * supplyR;
    var collectR = (player && player.radius ? player.radius : 15) + 14;
    var collectR2 = collectR * collectR;

    var i;
    for (i = 0; i < pickupPool.length; i++) {
      var item = pickupPool[i];
      if (!item.active) continue;
      item.age += dt;

      // 刚爆出时的弹跳减速
      if (Math.abs(item.vx) > 1 || Math.abs(item.vy) > 1) {
        item.x += item.vx * dt;
        item.y += item.vy * dt;
        var damp = Math.pow(0.06, dt);
        item.vx *= damp;
        item.vy *= damp;
        item.x = clamp(item.x, 26, worldWidth - 26);
        item.y = clamp(item.y, 26, worldHeight - 26);
      }

      var dx = px - item.x;
      var dy = py - item.y;
      var d2 = dx * dx + dy * dy;

      // 经验球、金币与神装支持强磁吸附；血包/红心/磁铁/炸弹享受基础 76px + 磁铁增量 50% 的平滑吸附
      var effectiveR2 = (item.kind === 'exp' || item.kind === 'coin' || item.kind === 'relic')
        ? pickupR2
        : supplyR2;

      if (!item.magnetized && d2 <= effectiveR2) {
        item.magnetized = true;
        item.pullSpeed = 240;
      }

      if (item.magnetized) {
        var dist = Math.sqrt(d2) || 1;
        item.pullSpeed = Math.min(820, item.pullSpeed + 980 * dt);
        var step = item.pullSpeed * dt;
        if (step >= dist || d2 <= collectR2) {
          collectPickup(item, player, cb);
          continue;
        }
        item.x += (dx / dist) * step;
        item.y += (dy / dist) * step;
      } else if (d2 <= collectR2) {
        collectPickup(item, player, cb);
      }
    }

    // 3) 更新粒子
    for (i = 0; i < particlePool.length; i++) {
      var pt = particlePool[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        activeParticleCount = Math.max(0, activeParticleCount - 1);
        continue;
      }
      if (pt.kind === 'ring') {
        var progress = 1 - pt.life / Math.max(0.01, pt.maxLife);
        pt.radius = 10 + (pt.maxRadius - 10) * (1 - Math.pow(1 - progress, 2));
      } else {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        var pDamp = Math.pow(pt.drag, dt * 60);
        pt.vx *= pDamp;
        pt.vy *= pDamp;
        if (pt.kind === 'leaf') {
          pt.vy += 45 * dt;
          pt.rot += pt.vrot * dt;
        }
      }
    }

    // 4) 更新伤害飘字（暴击首段放大弹跳）
    for (i = 0; i < textPool.length; i++) {
      var ft = textPool[i];
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        activeTextCount = Math.max(0, activeTextCount - 1);
        continue;
      }
      ft.x += ft.vx * dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.18, dt);
      if (ft.crit) {
        var ratio = ft.life / Math.max(0.01, ft.maxLife);
        ft.scale = ratio > 0.78 ? 1.55 : 1.18;
      }
    }
  }

  function collectPickup(item, player, cb) {
    item.active = false;
    activePickupCount = Math.max(0, activePickupCount - 1);

    var audio = global.NaiwaAudio;
    var cfg = getCfg();

    if (item.kind === 'exp') {
      if (audio && audio.playExpPickup) audio.playExpPickup(item.tier);
      if (cb.onCollectExp) cb.onCollectExp(item.value, item.tier);
    } else if (item.kind === 'coin') {
      stats.coinsCollected += item.value;
      if (audio && audio.playExpPickup) audio.playExpPickup('blue');
      spawnFloatingText(item.x, item.y - 8, '+' + item.value + ' 金币', '#FDE047', false);
      if (cb.onCollectCoin) cb.onCollectCoin(item.value);
    } else if (item.kind === 'heart') {
      var hCfg = (cfg.PICKUPS && cfg.PICKUPS.heart) || { healFlat: 24, healPct: 0.14 };
      var heal = Math.round(hCfg.healFlat + ((player && player.maxHp) || 100) * hCfg.healPct);
      if (audio && audio.playPickup) audio.playPickup('heart');
      spawnBurst(item.x, item.y, 8, '#4ADE80', 110, 'dot');
      spawnFloatingText(item.x, item.y - 10, '+' + heal + ' HP', '#4ADE80', true);
      if (cb.onCollectHeart) cb.onCollectHeart(heal);
    } else if (item.kind === 'medkit') {
      var maxHp = (player && player.maxHp) || 100;
      var mCfg = (cfg.PICKUPS && cfg.PICKUPS.medkit) || { healPctMin: 0.45, healPctMax: 0.50, minHeal: 45 };
      var pMin = mCfg.healPctMin != null ? mCfg.healPctMin : 0.45;
      var pMax = mCfg.healPctMax != null ? mCfg.healPctMax : 0.50;
      var healPct = randRange(pMin, pMax);
      var medHeal = Math.max(mCfg.minHeal || 45, Math.round(maxHp * healPct));
      if (audio && audio.playPickup) audio.playPickup('heart');
      spawnRing(item.x, item.y, 120, '#4ADE80', 5, 0.45);
      spawnBurst(item.x, item.y, 14, '#86EFAC', 145, 'dot');
      spawnFloatingText(item.x, item.y - 14, '急救 +' + medHeal + ' HP', '#4ADE80', true);
      if (cb.onCollectHeart) cb.onCollectHeart(medHeal);
    } else if (item.kind === 'magnet') {
      triggerGlobalMagnet();
      if (audio && audio.playPickup) audio.playPickup('magnet');
      spawnRing(item.x, item.y, 260, '#38BDF8', 5, 0.5);
      spawnFloatingText(item.x, item.y - 12, '全屏磁铁！', '#38BDF8', true);
      if (cb.onCollectMagnet) cb.onCollectMagnet();
    } else if (item.kind === 'bomb') {
      var bCfg = (cfg.PICKUPS && cfg.PICKUPS.bomb) || { bossDamage: 480 };
      if (audio && audio.playBomb) audio.playBomb();
      spawnRing(item.x, item.y, 520, '#FB923C', 10, 0.55);
      spawnBurst(item.x, item.y, 20, '#FEF08A', 260, 'dot');
      spawnFloatingText(item.x, item.y - 14, '清屏爆轰！', '#FB923C', true);
      if (cb.onCollectBomb) cb.onCollectBomb(bCfg.bossDamage);
    } else if (item.kind === 'relic') {
      if (audio && audio.playPickup) audio.playPickup('relic');
      spawnRing(item.x, item.y, 200, '#FFD447', 6, 0.55);
      spawnBurst(item.x, item.y, 16, '#FFF3B0', 180, 'dot');
      if (item.relic) {
        spawnFloatingText(item.x, item.y - 14, '获得神装：' + item.relic.name, '#FFE066', true);
      }
      if (cb.onCollectRelic) cb.onCollectRelic(item.relic);
    }
  }

  /* ========================================================================
     8. 分层渲染接口（视口裁剪 + 离屏金币贴图缓存，保证 6000×6000 大地图始终 60 FPS）
     ======================================================================== */
  var coinSpriteCanvas = null;
  function getCoinSprite() {
    if (coinSpriteCanvas) return coinSpriteCanvas;
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    var scale = 2;
    var size = 24;
    c.width = size * scale;
    c.height = size * scale;
    var gctx = c.getContext('2d');
    if (!gctx) return null;
    gctx.scale(scale, scale);
    gctx.translate(size * 0.5, size * 0.5);
    var g = gctx.createRadialGradient(-2, -3, 1, 0, 0, 8.5);
    g.addColorStop(0, '#FFFDF0');
    g.addColorStop(0.45, '#FDE047');
    g.addColorStop(1, '#D97706');
    gctx.fillStyle = g;
    gctx.beginPath();
    gctx.arc(0, 0, 8.2, 0, TWO_PI);
    gctx.fill();

    gctx.strokeStyle = 'rgba(146, 64, 14, 0.55)';
    gctx.lineWidth = 1.4;
    gctx.beginPath();
    gctx.arc(0, 0, 5.2, 0, TWO_PI);
    gctx.stroke();
    coinSpriteCanvas = c;
    return c;
  }

  function drawCoin(ctx, item, time) {
    var x = item.x;
    var y = item.y + Math.sin(time * 6 + item.phase) * 2.5;
    var spinW = 0.65 + Math.abs(Math.sin(time * 4.5 + item.phase)) * 0.35;

    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.34)';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, TWO_PI);
    ctx.fill();

    ctx.scale(spinW, 1);
    var spr = getCoinSprite();
    if (spr) {
      ctx.drawImage(spr, -12, -12, 24, 24);
    } else {
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(0, 0, 8.2, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderBackground(ctx, camX, camY, viewW, viewH, time) {
    var R = global.NaiwaRenderer;
    if (R && R.drawBackground) {
      R.drawBackground(ctx, camX, camY, viewW, viewH, worldWidth, worldHeight, time, grassShatteredMode);
    }
    if (R && R.drawBossTerritory && bossTerritory) {
      R.drawBossTerritory(ctx, bossTerritory, camX, camY, viewW, viewH, time, isFinalBossSleeping());
    }
  }

  function renderGrassAndPickups(ctx, camX, camY, viewW, viewH, time) {
    var R = global.NaiwaRenderer;
    var pad = 64;
    var minX = camX - pad;
    var maxX = camX + viewW + pad;
    var minY = camY - pad;
    var maxY = camY + viewH + pad;

    // 1) 三阶段全图碎草后彻底跳过地图高草丛遍历与绘制，最大化 60 帧性能
    if (!grassShatteredMode) {
      var c0 = clamp(Math.floor(minX / CELL_SIZE), 0, gridCols - 1);
      var c1 = clamp(Math.floor(maxX / CELL_SIZE), 0, gridCols - 1);
      var r0 = clamp(Math.floor(minY / CELL_SIZE), 0, gridRows - 1);
      var r1 = clamp(Math.floor(maxY / CELL_SIZE), 0, gridRows - 1);

      var drawnGrassIds = {};
      for (var row = r0; row <= r1; row++) {
        for (var col = c0; col <= c1; col++) {
          var bucket = grassGrid[cellIndex(col, row)];
          for (var i = 0; i < bucket.length; i++) {
            var g = bucket[i];
            if (g.cut || drawnGrassIds[g.id]) continue;
            drawnGrassIds[g.id] = true;
            if (g.x < minX || g.x > maxX || g.y < minY || g.y > maxY) continue;

            if (R && R.drawTallGrass) {
              R.drawTallGrass(ctx, g, time);
            }
            if (g.isLarge) {
              var pulse = 0.65 + Math.sin(time * 4 + g.phase) * 0.3;
              ctx.save();
              ctx.fillStyle = 'rgba(255, 240, 140, ' + pulse + ')';
              ctx.beginPath();
              ctx.arc(g.x, g.y - g.radius * 0.92, 3.8, 0, TWO_PI);
              ctx.fill();
              ctx.restore();
            }
          }
        }
      }
    }

    // 2) 绘制视野内掉落物（经验球、金币、红心、磁铁、炸弹、神装）
    for (var pi = 0; pi < pickupPool.length; pi++) {
      var item = pickupPool[pi];
      if (!item.active) continue;
      if (item.x < minX || item.x > maxX || item.y < minY || item.y > maxY) continue;
      if (item.kind === 'coin') {
        drawCoin(ctx, item, time);
      } else if (R && R.drawPickup) {
        R.drawPickup(ctx, item, time);
      }
    }

    // 3) 绘制视野内全阶段奶糖（复用 renderer.js 离屏奶糖贴图）
    if (R && R.drawCandy) {
      for (var ci = 0; ci < milkCandies.length; ci++) {
        var candy = milkCandies[ci];
        if (!candy) continue;
        if (candy.x < minX || candy.x > maxX || candy.y < minY || candy.y > maxY) continue;
        R.drawCandy(ctx, candy, time);
      }
    }
  }

  function renderObstacles(ctx, camX, camY, viewW, viewH, time) {
    var R = global.NaiwaRenderer;
    if (!R) return;

    var pad = 96;
    var minX = camX - pad;
    var maxX = camX + viewW + pad;
    var minY = camY - pad;
    var maxY = camY + viewH + pad;

    var c0 = clamp(Math.floor(minX / CELL_SIZE), 0, gridCols - 1);
    var c1 = clamp(Math.floor(maxX / CELL_SIZE), 0, gridCols - 1);
    var r0 = clamp(Math.floor(minY / CELL_SIZE), 0, gridRows - 1);
    var r1 = clamp(Math.floor(maxY / CELL_SIZE), 0, gridRows - 1);

    var visible = [];
    var seen = {};
    for (var row = r0; row <= r1; row++) {
      for (var col = c0; col <= c1; col++) {
        var bucket = obstacleGrid[cellIndex(col, row)];
        for (var i = 0; i < bucket.length; i++) {
          var o = bucket[i];
          if (seen[o.id]) continue;
          seen[o.id] = true;
          if (o.x < minX || o.x > maxX || o.y < minY || o.y > maxY) continue;
          visible.push(o);
        }
      }
    }

    // 05:00 之前若大笑奶蛙仍沉睡坐镇于领地中央，加入 Y 轴排序一并绘制
    if (bossTerritory && isFinalBossSleeping()) {
      var bx = bossTerritory.bossX;
      var by = bossTerritory.bossY;
      var br = (bossTerritory.bossRadius || 96) + 40;
      if (bx >= minX - br && bx <= maxX + br && by >= minY - br && by <= maxY + br) {
        visible.push({
          kind: 'sleeping_naiwa',
          x: bx,
          y: by,
          territory: bossTerritory
        });
      }
    }

    // 将视野内未开启的固定宝箱（铜/银/金）加入 Y 轴排序绘制
    for (var chi = 0; chi < chests.length; chi++) {
      var ch = chests[chi];
      if (!ch || !ch.active || ch.opened || ch.dead) continue;
      if (ch.x < minX || ch.x > maxX || ch.y < minY || ch.y > maxY) continue;
      visible.push(ch);
    }

    // 按 y 轴从上到下排序，俯视角遮挡更自然
    visible.sort(function (a, b) { return a.y - b.y; });

    for (var vi = 0; vi < visible.length; vi++) {
      var obj = visible[vi];
      if (obj.kind === 'sleeping_naiwa') {
        if (R.drawSleepingFinalBoss) R.drawSleepingFinalBoss(ctx, obj.territory, time);
      } else if (obj.kind === 'chest') {
        if (R.drawChest) R.drawChest(ctx, obj, time);
      } else if (obj.kind === 'tree') {
        R.drawTree(ctx, obj, time);
      } else if (obj.kind === 'monolith') {
        if (R.drawMonolith) R.drawMonolith(ctx, obj, time);
        else R.drawRock(ctx, obj);
      } else {
        R.drawRock(ctx, obj);
      }
    }
  }

  function renderEffects(ctx, camX, camY, viewW, viewH) {
    var R = global.NaiwaRenderer;
    var pad = 80;
    var minX = camX - pad;
    var maxX = camX + viewW + pad;
    var minY = camY - pad;
    var maxY = camY + viewH + pad;
    var i;

    for (i = 0; i < particlePool.length; i++) {
      var p = particlePool[i];
      if (!p.active) continue;
      if (p.kind !== 'ring' && (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY)) continue;
      if (R && R.drawParticle) R.drawParticle(ctx, p);
    }

    for (i = 0; i < textPool.length; i++) {
      var ft = textPool[i];
      if (!ft.active) continue;
      if (ft.x < minX || ft.x > maxX || ft.y < minY || ft.y > maxY) continue;
      ctx.save();
      if (ft.crit && ft.scale && ft.scale !== 1) {
        ctx.translate(ft.x, ft.y);
        ctx.scale(ft.scale, ft.scale);
        ctx.translate(-ft.x, -ft.y);
      }
      if (R && R.drawFloatingText) R.drawFloatingText(ctx, ft);
      ctx.restore();
    }
  }

  function getDimensions() {
    return { width: worldWidth, height: worldHeight };
  }

  function getStats() {
    return {
      grassCut: stats.grassCut,
      coinsCollected: stats.coinsCollected,
      medkitsSpawned: stats.medkitsSpawned,
      chestsOpened: stats.chestsOpened,
      milkCandiesSpawned: stats.milkCandiesSpawned,
      milkCandiesCollected: stats.milkCandiesCollected,
      earlyMilkCandySpawned: earlyMilkCandySpawned,
      activeMilkCandies: milkCandies.length,
      activeChests: getActiveChests().length,
      activeMedkits: countActiveMedkits(),
      activePickups: activePickupCount,
      activeParticles: activeParticleCount,
      activeTexts: activeTextCount
    };
  }

  global.NaiwaWorld = {
    TILE_SIZE: TILE_SIZE,
    getTileSize: getTileSize,
    handlesMilkCandies: true,
    reset: reset,
    getDimensions: getDimensions,
    getBossTerritory: getBossTerritory,
    neBurrow: neBurrow,
    neBurrowState: neBurrowState,
    getNeBurrow: getNeBurrow,
    getNeBurrowState: getNeBurrowState,
    setNeBurrowState: setNeBurrowState,
    isInsideBossTerritory: isInsideBossTerritory,
    isPointInBossTerritory: isPointInBossTerritory,
    isFinalBossSleeping: isFinalBossSleeping,
    setTerritoryAwakened: setTerritoryAwakened,
    getActiveMedkits: getActiveMedkits,
    spawnMedkitNearPlayer: spawnMedkitNearPlayer,
    spawnArenaMedkits: spawnArenaMedkits,
    getMedkitSpawnSettings: getMedkitSpawnSettings,
    getMilkCandies: getMilkCandies,
    getCandies: getMilkCandies,
    spawnMilkCandy: spawnMilkCandy,
    spawnMilkCandyNearPlayer: spawnMilkCandyNearPlayer,
    spawnCandyNearPlayer: spawnMilkCandyNearPlayer,
    clearMilkCandies: clearMilkCandies,
    getMilkCandyState: getMilkCandyState,
    getActiveChests: getActiveChests,
    getChests: getActiveChests,
    spawnChest: spawnChest,
    damageChest: damageChest,
    clampToBounds: clampToBounds,
    resolveObstacleCollision: resolveObstacleCollision,
    isBlockedByObstacle: isBlockedByObstacle,
    findSafeSpawnPos: findSafeSpawnPos,
    getPlayerSlowFactor: getPlayerSlowFactor,
    cutGrassInCircle: cutGrassInCircle,
    shatterAllGrass: shatterAllGrass,
    isGrassShattered: isGrassShattered,
    spawnExpOrb: spawnExpOrb,
    spawnPickup: spawnPickup,
    spawnEnemyDrops: spawnEnemyDrops,
    triggerGlobalMagnet: triggerGlobalMagnet,
    spawnParticle: spawnParticle,
    spawnBurst: spawnBurst,
    spawnRing: spawnRing,
    spawnFloatingText: spawnFloatingText,
    update: update,
    renderBackground: renderBackground,
    renderGrassAndPickups: renderGrassAndPickups,
    renderObstacles: renderObstacles,
    renderEffects: renderEffects,
    getStats: getStats
  };
})(window);
