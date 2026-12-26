(function (global) {
  "use strict";

  var NS = (global.NaiwaRingDefense = global.NaiwaRingDefense || {});
  var CONFIG = NS.CONFIG;

  var nextEnemyId = 1;
  var lastHitSoundTime = 0;

  function buildWaveQueue(wave) {
    var budget = CONFIG.getWaveBudget(wave);
    var queue = [];
    var types = ["stone"];
    if (wave >= 2) types.push("granite");
    if (wave >= 4) types.push("rebar");
    if (wave >= 6) types.push("lava");

    var maxTier = 1;
    if (wave >= 3) maxTier = 2;
    if (wave >= 6) maxTier = 3;
    if (wave >= 10) maxTier = 4;

    var remaining = budget;
    var guard = 0;
    while (remaining >= 4 && guard < 90) {
      guard++;
      var type = types[Math.floor(Math.random() * types.length)];
      var tier = 1;
      if (maxTier > 1) {
        var r = Math.random();
        if (maxTier >= 4 && r < 0.14) tier = 4;
        else if (maxTier >= 3 && r < 0.34) tier = 3;
        else if (r < 0.62) tier = 2;
      }
      var eCfg = CONFIG.ENEMIES[type];
      var tCfg = CONFIG.ENEMY_TIERS[tier - 1];
      var cost = Math.max(3, Math.round(eCfg.budgetCost * tCfg.budgetMult));
      if (cost > remaining && guard < 60) {
        tier = 1;
        type = "stone";
        cost = CONFIG.ENEMIES.stone.budgetCost;
      }
      remaining -= cost;
      queue.push({
        type: type,
        tier: tier,
        laneId: Math.floor(Math.random() * 3),
        isBoss: false
      });
    }

    // 每 5 波额外触发 1 只大 Boss（古岩巨蛙王），提前至队列第 2 位登场
    if (wave % CONFIG.BOSS.everyWaves === 0) {
      queue.splice(Math.min(1, queue.length), 0, {
        type: "lava",
        tier: 4,
        laneId: 1,
        isBoss: true
      });
    }

    return queue;
  }

  function spawnEnemy(state, spec) {
    var isBoss = !!spec.isBoss;
    var laneId = spec.laneId != null ? spec.laneId : 1;
    var lane = CONFIG.LANES.paths[laneId] || CONFIG.LANES.paths[1];
    var waveScale = 1 + Math.max(0, state.wave - 1) * 0.08;
    var enemy;

    if (isBoss) {
      var b = CONFIG.BOSS;
      var cycle = Math.max(1, Math.floor(state.wave / b.everyWaves));
      var bossHp = Math.round((b.baseHp + (cycle - 1) * b.hpPerCycle) * waveScale);
      enemy = {
        id: "boss_" + (nextEnemyId++),
        type: "lava",
        modelId: b.modelId,
        name: b.name,
        isBoss: true,
        tier: 4,
        scale: 1.0,
        x: lane.start.x + 28,
        y: lane.start.y,
        laneId: laneId,
        laneDist: 0,
        hp: bossHp,
        maxHp: bossHp,
        armor: b.armor,
        armorShred: 0,
        speed: b.speed,
        radius: b.radius,
        frogDmg: b.frogDmg,
        heroDmg: b.heroDmg,
        score: b.score + (cycle - 1) * 260 + (cycle - 1) * (cycle - 1) * 35,
        spiritDrop: b.spiritDrop,
        goldDrop: b.goldDrop,
        attackInterval: b.attackInterval,
        attackCd: 0.4,
        resist: { frost: 0.85, flame: 1.0, lightning: 1.0 },
        state: "walk",
        hitFlash: 0,
        slowTimer: 0,
        frostStacks: 0,
        freezeTimer: 0,
        burnTimer: 0,
        burnTickAcc: 0,
        burnDmgPerTick: 0,
        aggroTarget: null,
        passedConverge: false,
        facing: -1,
        animSeed: Math.random() * 6,
        dead: false
      };
      state.enemies.push(enemy);
      NS.audio.play("boss_warn");
      if (NS.game && NS.game.showBanner) {
        NS.game.showBanner("⚠ 巨岩来袭！" + b.name + "（第 " + state.wave + " 波）", "boss");
      }
      return enemy;
    }

    var eCfg = CONFIG.ENEMIES[spec.type] || CONFIG.ENEMIES.stone;
    var tier = Math.max(1, Math.min(4, spec.tier || 1));
    var tCfg = CONFIG.ENEMY_TIERS[tier - 1];
    var maxHp = Math.round(eCfg.hp * tCfg.hpMult * waveScale);
    var jitterY = (Math.random() - 0.5) * 26;

    enemy = {
      id: "en_" + (nextEnemyId++),
      type: eCfg.id,
      modelId: eCfg.modelId,
      name: eCfg.name,
      isBoss: false,
      tier: tier,
      scale: tCfg.scale,
      x: lane.start.x + Math.random() * 24,
      y: lane.start.y + jitterY,
      laneId: laneId,
      laneDist: 0,
      hp: maxHp,
      maxHp: maxHp,
      armor: eCfg.armor + tCfg.armorAdd,
      armorShred: 0,
      speed: eCfg.speed * tCfg.speedMult,
      radius: Math.round(eCfg.radius * tCfg.scale),
      frogDmg: Math.round(eCfg.frogDmg * (1 + (tier - 1) * 0.28)),
      heroDmg: Math.round(eCfg.heroDmg * (1 + (tier - 1) * 0.22)),
      score: Math.round(eCfg.score * tCfg.scoreMult * Math.min(2.6, 1 + 0.04 * Math.max(0, state.wave - 1))),
      spiritDrop: Math.round(eCfg.spiritDrop * (1 + (tier - 1) * 0.32)),
      goldDrop: Math.round(eCfg.goldDrop * (1 + (tier - 1) * 0.35)),
      attackInterval: eCfg.attackInterval,
      attackCd: 0.2,
      resist: eCfg.resist,
      state: "walk",
      hitFlash: 0,
      slowTimer: 0,
      frostStacks: 0,
      freezeTimer: 0,
      burnTimer: 0,
      burnTickAcc: 0,
      burnDmgPerTick: 0,
      aggroTarget: null,
      passedConverge: false,
      facing: -1,
      animSeed: Math.random() * 6,
      dead: false
    };
    state.enemies.push(enemy);
    return enemy;
  }

  function killEnemy(state, enemy) {
    if (enemy.dead) return;
    enemy.dead = true;
    state.kills += 1;
    state.score += enemy.score;
    state.spirit += enemy.spiritDrop;
    state.gold += enemy.goldDrop;

    NS.rings.spawnDebris(state, enemy.x, enemy.y - enemy.radius * 0.3, enemy.type, enemy.isBoss ? 14 : (4 + enemy.tier));
    NS.rings.addHitRing(state, enemy.x, enemy.y - enemy.radius * 0.3, enemy.isBoss ? "#FFD447" : "#D4C09F");
    NS.rings.addPopup(state, enemy.x, enemy.y - enemy.radius - 8, "+" + enemy.score, "#9A621A", enemy.isBoss ? 1.35 : 0.95);
    NS.audio.play("enemy_shatter");

    if (enemy.isBoss) {
      state.shake = Math.max(state.shake, 12);
      state.hitstop = Math.max(state.hitstop, 0.04);
      NS.rings.spawnRelic(state, "triple", Math.min(1060, Math.max(360, enemy.x)), Math.min(590, Math.max(130, enemy.y)), true);
      if (NS.game && NS.game.showBanner) {
        NS.game.showBanner("🏆 击碎 " + enemy.name + "！掉落三分法环圣物！", "upgrade");
      }
    } else if (enemy.tier >= 3) {
      state.shake = Math.max(state.shake, 5);
      state.hitstop = Math.max(state.hitstop, 0.02);
    }
  }

  function dealDamage(state, enemy, rawDmg, element, showPopupColor, isDot) {
    if (enemy.dead) return 0;
    var resistMult = (element && enemy.resist && enemy.resist[element]) ? enemy.resist[element] : 1.0;
    var finalDmg = CONFIG.calcArmorDamage(rawDmg * resistMult, enemy.armor, enemy.armorShred, !!isDot);
    enemy.hp -= finalDmg;
    enemy.hitFlash = 0.16;

    if (showPopupColor) {
      NS.rings.addPopup(state, enemy.x + (Math.random() - 0.5) * 18, enemy.y - enemy.radius, Math.max(1, Math.round(finalDmg)), showPopupColor, 0.85);
    }
    if (enemy.hp <= 0) {
      killEnemy(state, enemy);
    }
    return finalDmg;
  }

  function hitEnemyWithBullet(state, enemy, bullet) {
    if (enemy.dead) return;
    var elem = bullet.element;
    var popColor = elem === "frost" ? "#2E9AD6" : (elem === "flame" ? "#E0531A" : (elem === "lightning" ? "#7C4DFF" : "#6B4E2E"));

    dealDamage(state, enemy, bullet.damage, elem, popColor);
    NS.rings.addHitRing(state, bullet.x, bullet.y, popColor);

    if (state.time - lastHitSoundTime > 0.045) {
      lastHitSoundTime = state.time;
      NS.audio.play((enemy.type === "rebar" || enemy.type === "granite") ? "hit_metal" : "hit_stone");
    }

    // 元素附魔效果
    if (!enemy.dead && elem === "frost") {
      var fCfg = CONFIG.RINGS.frost;
      enemy.slowTimer = Math.max(enemy.slowTimer, fCfg.slowDuration);
      enemy.frostStacks += 1;
      if (enemy.frostStacks >= fCfg.freezeStacks) {
        enemy.frostStacks = 0;
        enemy.freezeTimer = Math.max(enemy.freezeTimer, enemy.isBoss ? 0.35 : fCfg.freezeDuration);
        NS.rings.addPopup(state, enemy.x, enemy.y - enemy.radius - 14, "冻结!", "#57C7FF", 0.95);
      }
    } else if (!enemy.dead && elem === "flame") {
      var flCfg = CONFIG.RINGS.flame;
      enemy.burnTimer = Math.max(enemy.burnTimer, flCfg.burnDuration);
      enemy.burnDmgPerTick = Math.max(enemy.burnDmgPerTick, bullet.damage * flCfg.burnTickRatio);
      enemy.armorShred = Math.min(flCfg.maxArmorShred, enemy.armorShred + flCfg.armorShredPerHit);
    } else if (elem === "lightning" && !bullet.lightningUsed) {
      bullet.lightningUsed = true;
      var lCfg = CONFIG.RINGS.lightning;
      var chains = 0;
      for (var i = 0; i < state.enemies.length && chains < lCfg.chainCount; i++) {
        var other = state.enemies[i];
        if (other.dead || other.id === enemy.id) continue;
        if (NS.world.dist(enemy.x, enemy.y, other.x, other.y) <= lCfg.chainRadius) {
          chains++;
          NS.rings.addLightningArc(state, enemy.x, enemy.y - enemy.radius * 0.4, other.x, other.y - other.radius * 0.4);
          dealDamage(state, other, bullet.damage * lCfg.chainDamageRatio, "lightning", "#9E77FF");
        }
      }
      if (chains === 0 && !enemy.dead && lCfg.soloBonusRatio) {
        dealDamage(state, enemy, bullet.damage * lCfg.soloBonusRatio, "lightning", "#B48CFF");
      }
    }

    // Lv.4+ 溅射
    if (bullet.splashRadius > 0) {
      for (var k = 0; k < state.enemies.length; k++) {
        var near = state.enemies[k];
        if (near.dead || near.id === enemy.id) continue;
        if (NS.world.dist(bullet.x, bullet.y, near.x, near.y - near.radius * 0.3) <= bullet.splashRadius + near.radius) {
          dealDamage(state, near, bullet.damage * 0.35, elem, null);
        }
      }
    }
  }

  function updateEnemies(state, dt) {
    var hero = state.hero;
    var prim = CONFIG.PRIMORDIAL;
    var heroAlive = hero.hp > 0 && state.mode === "PLAYING";
    var aggroCount = 0;
    var i, e;

    // 统计当前已拉取仇恨的敌人数，并执行脱离栓绳检测
    for (i = 0; i < state.enemies.length; i++) {
      e = state.enemies[i];
      if (e.dead) continue;
      if (e.aggroTarget === "hero") {
        if (!heroAlive || NS.world.dist(e.x, e.y, hero.x, hero.y) > CONFIG.HERO.leashRadius) {
          e.aggroTarget = null;
        } else {
          aggroCount++;
        }
      }
    }

    for (i = state.enemies.length - 1; i >= 0; i--) {
      e = state.enemies[i];
      if (e.dead) continue;

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.attackCd > 0) e.attackCd = Math.max(0, e.attackCd - dt);

      // 灼烧 DOT（标记死亡，循环末尾统一清理）
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTickAcc += dt;
        if (e.burnTickAcc >= CONFIG.RINGS.flame.burnTickInterval) {
          e.burnTickAcc -= CONFIG.RINGS.flame.burnTickInterval;
          dealDamage(state, e, e.burnDmgPerTick, "flame", "#FF7833", true);
          if (e.dead) continue;
        }
      }

      // 冻结定身
      if (e.freezeTimer > 0) {
        e.freezeTimer = Math.max(0, e.freezeTimer - dt);
        e.state = "frozen";
        continue;
      }

      // 尝试拉取主角仇恨
      if (heroAlive && e.aggroTarget !== "hero" && aggroCount < CONFIG.HERO.maxAggroEnemies) {
        if (NS.world.dist(e.x, e.y, hero.x, hero.y) <= CONFIG.HERO.aggroRadius) {
          e.aggroTarget = "hero";
          aggroCount++;
        }
      }

      var speedMult = e.slowTimer > 0 ? (1 - CONFIG.RINGS.frost.slowFactor) : 1.0;
      var enraged = e.isBoss && e.hp <= e.maxHp * 0.45;
      if (enraged) speedMult *= 1.25;
      var moveSpeed = e.speed * speedMult;

      var targetX, targetY, attackRange;
      if (e.aggroTarget === "hero" && heroAlive) {
        targetX = hero.x;
        targetY = hero.y;
        attackRange = e.radius + CONFIG.HERO.radius + 8;
      } else {
        var conv = CONFIG.LANES.converge;
        if (!e.passedConverge && e.x <= conv.x + 14) {
          e.passedConverge = true;
        }
        if (!e.passedConverge && e.x > conv.x + 14) {
          targetX = conv.x;
          targetY = conv.y;
        } else {
          targetX = prim.x;
          targetY = prim.y;
        }
        attackRange = e.radius + prim.radius + 6;
      }

      var dx = targetX - e.x;
      var dy = targetY - e.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (dx !== 0) e.facing = dx >= 0 ? 1 : -1;

      if (d <= attackRange && (e.aggroTarget === "hero" || targetX === prim.x)) {
        e.state = "attack";
        if (e.attackCd <= 0) {
          e.attackCd = e.attackInterval;
          if (e.aggroTarget === "hero") {
            if (NS.game && NS.game.damageHero) {
              NS.game.damageHero(e.heroDmg);
            }
          } else {
            if (NS.game && NS.game.damagePrimordial) {
              NS.game.damagePrimordial(e.frogDmg);
            }
          }
        }
      } else {
        e.state = enraged ? "enrage" : "walk";
        if (d > 0.001) {
          e.x += (dx / d) * moveSpeed * dt;
          e.y += (dy / d) * moveSpeed * dt;
        }
      }
    }

    // 统一清理已阵亡敌人，避免循环中 splice 错位
    for (i = state.enemies.length - 1; i >= 0; i--) {
      if (state.enemies[i].dead) {
        state.enemies.splice(i, 1);
      }
    }
  }

  function findNearestEnemyToPrimordial(state) {
    var prim = CONFIG.PRIMORDIAL;
    var best = null;
    var bestD = prim.aimRange;
    for (var i = 0; i < state.enemies.length; i++) {
      var e = state.enemies[i];
      if (e.dead) continue;
      var d = NS.world.dist(prim.x, prim.y, e.x, e.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  NS.enemies = {
    buildWaveQueue: buildWaveQueue,
    spawnEnemy: spawnEnemy,
    hitEnemyWithBullet: hitEnemyWithBullet,
    updateEnemies: updateEnemies,
    findNearestEnemyToPrimordial: findNearestEnemyToPrimordial
  };
})(window);
