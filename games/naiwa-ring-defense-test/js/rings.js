(function (global) {
  "use strict";

  var NS = (global.NaiwaRingDefense = global.NaiwaRingDefense || {});
  var CONFIG = NS.CONFIG;

  var nextId = 1;

  function genId(prefix) {
    return (prefix || "id") + "_" + (nextId++);
  }

  function cloneMap(obj) {
    var out = Object.create(null);
    if (!obj) return out;
    for (var k in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, k)) {
        out[k] = obj[k];
      }
    }
    return out;
  }

  function addPopup(state, x, y, text, color, scale) {
    if (state.vfx.popups.length > 48) {
      state.vfx.popups.shift();
    }
    state.vfx.popups.push({
      x: x,
      y: y,
      vy: -42,
      text: String(text),
      color: color || "#3B2818",
      scale: scale || 1,
      life: 0.85,
      maxLife: 0.85
    });
  }

  function addHitRing(state, x, y, color) {
    if (state.vfx.hitRings.length > 42) {
      state.vfx.hitRings.shift();
    }
    state.vfx.hitRings.push({
      x: x,
      y: y,
      color: color || "#FFD447",
      life: 0.28,
      maxLife: 0.28
    });
  }

  function addLightningArc(state, x1, y1, x2, y2) {
    if (state.vfx.lightningArcs.length > 24) {
      state.vfx.lightningArcs.shift();
    }
    state.vfx.lightningArcs.push({
      x1: x1,
      y1: y1,
      x2: x2,
      y2: y2,
      life: 0.22,
      maxLife: 0.22
    });
  }

  function spawnDebris(state, x, y, enemyType, count) {
    var debrisState = "debris_stone";
    if (enemyType === "granite") debrisState = "debris_granite";
    else if (enemyType === "rebar") debrisState = "debris_rebar";
    else if (enemyType === "lava") debrisState = "debris_lava";

    var n = count || 5;
    for (var i = 0; i < n; i++) {
      if (state.vfx.debris.length > 72) {
        state.vfx.debris.shift();
      }
      var ang = Math.random() * Math.PI * 2;
      var spd = 75 + Math.random() * 145;
      state.vfx.debris.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 65,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        scale: 0.48 + Math.random() * 0.42,
        state: debrisState,
        life: 0.55 + Math.random() * 0.35,
        maxLife: 0.85
      });
    }
  }

  function chooseRelicTypeForWave(wave, guaranteeState) {
    if (wave === 1 && guaranteeState && !guaranteeState.wave1Double) {
      guaranteeState.wave1Double = true;
      return "double";
    }
    if (wave === 2 && guaranteeState && !guaranteeState.wave2Mirror) {
      guaranteeState.wave2Mirror = true;
      return "mirror";
    }
    var pool = ["mirror", "double", "frost", "flame"];
    if (wave >= 2) {
      pool.push("lightning");
    }
    if (wave >= 3) {
      pool.push("triple");
      pool.push("double");
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function spawnRelic(state, type, x, y, force) {
    if (!force && state.relics.length >= CONFIG.RING_ZONE.maxUnpickedDrops) {
      return null;
    }
    var ringCfg = CONFIG.RINGS[type] || CONFIG.RINGS.double;
    var pos = (typeof x === "number" && typeof y === "number")
      ? { x: x, y: y }
      : NS.world.randomRelicPos(state.relics, state.rings);

    var relic = {
      id: genId("relic"),
      type: ringCfg.id,
      x: pos.x,
      y: pos.y,
      life: 28,
      maxLife: 28,
      bobPhase: Math.random() * Math.PI * 2
    };
    state.relics.push(relic);
    return relic;
  }

  function findNearestRelic(state, x, y, maxDist) {
    var best = null;
    var bestD = maxDist || CONFIG.RING_ZONE.interactRadius;
    for (var i = 0; i < state.relics.length; i++) {
      var r = state.relics[i];
      var d = NS.world.dist(x, y, r.x, r.y);
      if (d <= bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  function findNearestRing(state, x, y, maxDist, onlyRotatable) {
    var best = null;
    var bestD = maxDist || CONFIG.RING_ZONE.interactRadius;
    for (var i = 0; i < state.rings.length; i++) {
      var r = state.rings[i];
      if (onlyRotatable && !CONFIG.RINGS[r.type].rotatable) continue;
      var d = NS.world.dist(x, y, r.x, r.y);
      if (d <= bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  function tryActivateRelic(state, relic) {
    if (!relic) return false;
    if (state.hero.carry.kind !== "none") {
      addPopup(state, state.hero.x, state.hero.y - 36, "双手已满", "#C44536", 0.95);
      return false;
    }
    var cfg = CONFIG.RINGS[relic.type];
    if (!cfg) return false;
    if (state.spirit < cfg.spiritCost) {
      addPopup(state, relic.x, relic.y - 30, "需 " + cfg.spiritCost + " 灵力", "#4A7CC7", 0.95);
      return false;
    }
    state.spirit -= cfg.spiritCost;
    for (var i = 0; i < state.relics.length; i++) {
      if (state.relics[i].id === relic.id) {
        state.relics.splice(i, 1);
        break;
      }
    }
    state.hero.carry = {
      kind: "relic_ring",
      ringType: cfg.id,
      angleDeg: 0
    };
    addHitRing(state, relic.x, relic.y, cfg.color);
    addPopup(state, relic.x, relic.y - 32, "已激活 " + cfg.name, cfg.color, 1.05);
    NS.audio.play("pickup_frog");
    return true;
  }

  function tryPlaceCarriedRing(state) {
    var carry = state.hero.carry;
    if (carry.kind !== "relic_ring") return false;
    var check = NS.world.validateRingPlacement(state.hero.x, state.hero.y, state.rings);
    if (!check.valid) {
      addPopup(state, state.hero.x, state.hero.y - 38, check.reason, "#D93829", 0.95);
      return false;
    }
    var cfg = CONFIG.RINGS[carry.ringType];
    var ring = {
      id: genId("ring"),
      type: carry.ringType,
      x: state.hero.x,
      y: state.hero.y,
      angleDeg: carry.angleDeg || 0,
      flash: 0.45,
      triggerCount: 0
    };
    state.rings.push(ring);
    state.hero.carry = { kind: "none" };
    addHitRing(state, ring.x, ring.y, cfg.color);
    addPopup(state, ring.x, ring.y - 36, "布置 " + cfg.name, cfg.color, 1.05);
    NS.audio.play("ring_place");
    return true;
  }

  function rotateAngleDeg(currentDeg, step) {
    var list = CONFIG.MIRROR_ANGLES_DEG;
    var idx = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i] === currentDeg) {
        idx = i;
        break;
      }
    }
    var nextIdx = (idx + (step || 1)) % list.length;
    if (nextIdx < 0) nextIdx += list.length;
    return list[nextIdx];
  }

  function tryRotateMirror(state, step) {
    var s = step || 1;
    // 1. 若手里正拿着折射环，直接旋转预览角
    if (state.hero.carry.kind === "relic_ring" && CONFIG.RINGS[state.hero.carry.ringType].rotatable) {
      state.hero.carry.angleDeg = rotateAngleDeg(state.hero.carry.angleDeg || 0, s);
      NS.audio.play("ring_rotate");
      addPopup(state, state.hero.x, state.hero.y - 44, state.hero.carry.angleDeg + "°", "#49BFE8", 0.9);
      return true;
    }
    // 2. 否则旋转主角身边最近的折射环
    var near = findNearestRing(state, state.hero.x, state.hero.y, CONFIG.RING_ZONE.interactRadius + 16, true);
    if (near) {
      near.angleDeg = rotateAngleDeg(near.angleDeg || 0, s);
      near.flash = 0.25;
      NS.audio.play("ring_rotate");
      addPopup(state, near.x, near.y - 38, "折射角 " + near.angleDeg + "°", "#49BFE8", 0.92);
      return true;
    }
    return false;
  }

  function dismantleRing(state, ring) {
    if (!ring) return false;
    var idx = -1;
    for (var i = 0; i < state.rings.length; i++) {
      if (state.rings[i].id === ring.id) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return false;
    state.rings.splice(idx, 1);

    var cfg = CONFIG.RINGS[ring.type];
    if (state.hero.carry.kind === "none") {
      state.hero.carry = {
        kind: "relic_ring",
        ringType: ring.type,
        angleDeg: ring.angleDeg || 0
      };
      addPopup(state, ring.x, ring.y - 34, "已收回 " + cfg.name, cfg.color, 1.0);
    } else {
      var refund = Math.round(cfg.spiritCost * 0.7);
      state.spirit += refund;
      addPopup(state, ring.x, ring.y - 34, "拆除返还 +" + refund + " 灵力", "#4A7CC7", 1.0);
    }
    addHitRing(state, ring.x, ring.y, cfg.color);
    NS.audio.play("ring_dismantle");
    return true;
  }

  function createBullet(opts) {
    return {
      id: genId("b"),
      x: opts.x,
      y: opts.y,
      angle: opts.angle,
      speed: opts.speed,
      vx: Math.cos(opts.angle) * opts.speed,
      vy: Math.sin(opts.angle) * opts.speed,
      damage: opts.damage,
      level: opts.level || 1,
      sizeScale: opts.sizeScale || 1,
      pierceLeft: opts.pierceLeft || 1,
      splashRadius: opts.splashRadius || 0,
      element: opts.element || null,
      enchanted: !!opts.enchanted,
      refracted: !!opts.refracted,
      lightningUsed: !!opts.lightningUsed,
      hitRingIds: opts.hitRingIds ? cloneMap(opts.hitRingIds) : Object.create(null),
      hitEnemyIds: opts.hitEnemyIds ? cloneMap(opts.hitEnemyIds) : Object.create(null),
      bounceCount: opts.bounceCount || 0,
      splitCount: opts.splitCount || 0,
      life: opts.life || 3.4,
      dead: false
    };
  }

  function firePrimordialBullet(state, targetX, targetY) {
    if (state.bullets.length >= CONFIG.RING_ZONE.maxActiveBullets) {
      return false;
    }
    var prim = CONFIG.PRIMORDIAL;
    var sx = prim.x + 36;
    var sy = prim.y - 6;
    var angle = Math.atan2(targetY - sy, targetX - sx);
    var spec = CONFIG.getBulletSpec(state.frogsSaved);

    state.bullets.push(createBullet({
      x: sx,
      y: sy,
      angle: angle,
      speed: spec.speed,
      damage: spec.damage,
      level: spec.level,
      sizeScale: spec.sizeScale,
      pierceLeft: spec.pierce,
      splashRadius: spec.splashRadius
    }));

    state.primordial.shootFlash = 0.24;
    state.primordial.aimAngle = angle;
    NS.audio.play("shoot");
    return true;
  }

  function applyRingToBullet(state, bullet, ring, spawned) {
    var cfg = CONFIG.RINGS[ring.type];
    if (!cfg) return;

    bullet.hitRingIds[ring.id] = true;
    bullet.bounceCount += 1;
    ring.flash = 0.36;
    ring.triggerCount += 1;

    var i, rad, childAngle;

    if (ring.type === "mirror") {
      rad = (ring.angleDeg || 0) * Math.PI / 180;
      bullet.angle = rad;
      bullet.vx = Math.cos(rad) * bullet.speed;
      bullet.vy = Math.sin(rad) * bullet.speed;
      bullet.x = ring.x + Math.cos(rad) * 6;
      bullet.y = ring.y + Math.sin(rad) * 6;
      if (!bullet.refracted && cfg.refractBonus) {
        bullet.refracted = true;
        bullet.damage = bullet.damage * cfg.refractBonus;
      }
      bullet.life = Math.min(3.8, bullet.life + 0.8);
      addHitRing(state, ring.x, ring.y, cfg.color);
      NS.audio.play("ring_refract");
      return;
    }

    if (ring.type === "double" || ring.type === "triple") {
      var maxSplits = CONFIG.RING_ZONE.maxBulletSplits || 3;
      if (bullet.splitCount >= maxSplits) {
        return;
      }
      var splits = cfg.splitAnglesDeg;
      var dmgMult = cfg.dmgMult || (ring.type === "double" ? 0.86 : 0.62);
      bullet.dead = true;
      for (i = 0; i < splits.length; i++) {
        if (state.bullets.length + spawned.length >= CONFIG.RING_ZONE.maxActiveBullets) {
          break;
        }
        childAngle = bullet.angle + (splits[i] * Math.PI / 180);
        spawned.push(createBullet({
          x: ring.x + Math.cos(childAngle) * 12,
          y: ring.y + Math.sin(childAngle) * 12,
          angle: childAngle,
          speed: bullet.speed,
          damage: Math.max(4, bullet.damage * dmgMult),
          level: bullet.level,
          sizeScale: Math.max(0.85, bullet.sizeScale * 0.94),
          pierceLeft: bullet.pierceLeft,
          splashRadius: bullet.splashRadius,
          element: bullet.element,
          enchanted: bullet.enchanted,
          refracted: bullet.refracted,
          lightningUsed: bullet.lightningUsed,
          hitRingIds: bullet.hitRingIds,
          hitEnemyIds: Object.create(null),
          bounceCount: bullet.bounceCount,
          splitCount: bullet.splitCount + 1,
          life: Math.min(3.9, bullet.life + 0.7)
        }));
      }
      addHitRing(state, ring.x, ring.y, cfg.color);
      NS.audio.play("ring_split");
      return;
    }

    // 冰 / 火 / 雷 附魔环（仅首次附魔享受 +10% 伤害增幅，防多环叠乘超标）
    if (cfg.element) {
      bullet.element = cfg.element;
      if (!bullet.enchanted) {
        bullet.enchanted = true;
        bullet.damage = bullet.damage * 1.1;
      }
      addHitRing(state, ring.x, ring.y, cfg.color);
      NS.audio.play("ring_" + cfg.element);
    }
  }

  function segmentCircleHit(x1, y1, x2, y2, cx, cy, r) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var lenSq = dx * dx + dy * dy;
    var t = 0;
    if (lenSq > 0.0001) {
      t = ((cx - x1) * dx + (cy - y1) * dy) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
    }
    var px = x1 + dx * t - cx;
    var py = y1 + dy * t - cy;
    return (px * px + py * py) <= r * r;
  }

  function updateBullets(state, dt) {
    var spawned = [];
    var rings = state.rings;
    var enemies = state.enemies;
    var hitR = CONFIG.RING_ZONE.hitRadius;
    var maxB = CONFIG.RING_ZONE.maxBulletBounces;
    var i, j, b, ring, e, prevX, prevY;

    for (i = 0; i < state.bullets.length; i++) {
      b = state.bullets[i];
      if (b.dead) continue;

      prevX = b.x;
      prevY = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (b.life <= 0 || b.x < -70 || b.x > CONFIG.CANVAS_WIDTH + 90 || b.y < -70 || b.y > CONFIG.CANVAS_HEIGHT + 70) {
        b.dead = true;
        continue;
      }

      // 1. 检测穿过法环（连续线段检测，防高速穿模）
      if (b.bounceCount < maxB) {
        for (j = 0; j < rings.length; j++) {
          ring = rings[j];
          if (b.hitRingIds[ring.id]) continue;
          if (segmentCircleHit(prevX, prevY, b.x, b.y, ring.x, ring.y, hitR)) {
            applyRingToBullet(state, b, ring, spawned);
            break;
          }
        }
      }
      if (b.dead) continue;

      // 2. 检测命中敌方石蛙（连续线段检测）
      for (j = 0; j < enemies.length; j++) {
        e = enemies[j];
        if (e.dead || b.hitEnemyIds[e.id]) continue;
        var hitDist = e.radius + 9 * b.sizeScale;
        if (segmentCircleHit(prevX, prevY, b.x, b.y, e.x, e.y - e.radius * 0.35, hitDist)) {
          b.hitEnemyIds[e.id] = true;
          NS.enemies.hitEnemyWithBullet(state, e, b);
          b.pierceLeft -= 1;
          if (b.pierceLeft <= 0) {
            b.dead = true;
            break;
          }
        }
      }
    }

    // 清理失效弹并合并分裂子弹出池
    var kept = [];
    for (i = 0; i < state.bullets.length; i++) {
      if (!state.bullets[i].dead) kept.push(state.bullets[i]);
    }
    for (i = 0; i < spawned.length && kept.length < CONFIG.RING_ZONE.maxActiveBullets; i++) {
      kept.push(spawned[i]);
    }
    state.bullets = kept;
  }

  function updateRelicsAndVfx(state, dt) {
    var i, item;

    for (i = state.rings.length - 1; i >= 0; i--) {
      if (state.rings[i].flash > 0) {
        state.rings[i].flash = Math.max(0, state.rings[i].flash - dt);
      }
    }

    for (i = state.relics.length - 1; i >= 0; i--) {
      item = state.relics[i];
      item.life -= dt;
      item.bobPhase += dt * 3.2;
      if (item.life <= 0) {
        state.relics.splice(i, 1);
      }
    }

    for (i = state.vfx.hitRings.length - 1; i >= 0; i--) {
      item = state.vfx.hitRings[i];
      item.life -= dt;
      if (item.life <= 0) state.vfx.hitRings.splice(i, 1);
    }

    for (i = state.vfx.lightningArcs.length - 1; i >= 0; i--) {
      item = state.vfx.lightningArcs[i];
      item.life -= dt;
      if (item.life <= 0) state.vfx.lightningArcs.splice(i, 1);
    }

    for (i = state.vfx.debris.length - 1; i >= 0; i--) {
      item = state.vfx.debris[i];
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.vy += 320 * dt;
      item.vx *= 0.96;
      item.rot += item.vrot * dt;
      item.life -= dt;
      if (item.life <= 0) state.vfx.debris.splice(i, 1);
    }

    for (i = state.vfx.popups.length - 1; i >= 0; i--) {
      item = state.vfx.popups[i];
      item.y += item.vy * dt;
      item.vy *= 0.94;
      item.life -= dt;
      if (item.life <= 0) state.vfx.popups.splice(i, 1);
    }
  }

  NS.rings = {
    chooseRelicTypeForWave: chooseRelicTypeForWave,
    spawnRelic: spawnRelic,
    findNearestRelic: findNearestRelic,
    findNearestRing: findNearestRing,
    tryActivateRelic: tryActivateRelic,
    tryPlaceCarriedRing: tryPlaceCarriedRing,
    tryRotateMirror: tryRotateMirror,
    dismantleRing: dismantleRing,
    firePrimordialBullet: firePrimordialBullet,
    updateBullets: updateBullets,
    updateRelicsAndVfx: updateRelicsAndVfx,
    addPopup: addPopup,
    addHitRing: addHitRing,
    addLightningArc: addLightningArc,
    spawnDebris: spawnDebris
  };
})(window);
