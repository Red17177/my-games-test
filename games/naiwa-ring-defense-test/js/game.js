(function (global) {
  "use strict";

  var NS = (global.NaiwaRingDefense = global.NaiwaRingDefense || {});
  var CONFIG = NS.CONFIG;
  var Models = global.NaiwaRingDefenseModels;

  var state = null;
  var dom = {};
  var keys = Object.create(null);
  var mobileHeld = { action: false, dismantle: false };
  var lastFrameTime = 0;
  var lastHudSync = 0;
  var bannerTimer = null;

  function loadBestLocal() {
    var score = 0;
    var wave = 0;
    try {
      if (global.localStorage) {
        score = parseInt(global.localStorage.getItem(CONFIG.STORAGE_KEYS.BEST_SCORE) || "0", 10) || 0;
        wave = parseInt(global.localStorage.getItem(CONFIG.STORAGE_KEYS.BEST_WAVE) || "0", 10) || 0;
      }
    } catch (e) {}
    return { score: score, wave: wave };
  }

  function saveBestLocal(score, wave) {
    var best = loadBestLocal();
    var nextScore = Math.max(best.score, score | 0);
    var nextWave = Math.max(best.wave, wave | 0);
    try {
      if (global.localStorage) {
        global.localStorage.setItem(CONFIG.STORAGE_KEYS.BEST_SCORE, String(nextScore));
        global.localStorage.setItem(CONFIG.STORAGE_KEYS.BEST_WAVE, String(nextWave));
      }
    } catch (e) {}
    return { score: nextScore, wave: nextWave };
  }

  function createFreshState() {
    return {
      mode: "TITLE",
      time: 0,
      wave: 1,
      waveTimer: CONFIG.WAVES.durationSec,
      spawnQueue: [],
      spawnCooldown: 1.0,
      waveSpawnInterval: 1.2,
      relicDropTimer: 5.5,
      babySpawnTimer: 6.5,
      passiveGoldAcc: 0,
      guarantee: { wave1Double: false, wave2Mirror: false },
      score: 0,
      kills: 0,
      frogsSaved: 0,
      spirit: 55,
      gold: 0,
      reviveCount: 0,
      placeBlockUntilRelease: false,
      finished: false,
      shake: 0,
      hitstop: 0,
      primordial: {
        hp: CONFIG.PRIMORDIAL.maxHp,
        maxHp: CONFIG.PRIMORDIAL.maxHp,
        fireCd: 0.4,
        shootFlash: 0,
        hurtFlash: 0,
        celebrateTimer: 0,
        aimAngle: 0
      },
      hero: {
        x: CONFIG.HERO.startX,
        y: CONFIG.HERO.startY,
        hp: CONFIG.HERO.maxHp,
        maxHp: CONFIG.HERO.maxHp,
        facing: 1,
        state: "idle",
        iFrames: 0,
        reviveInvuln: 0,
        carry: { kind: "none" }
      },
      channel: {
        active: false,
        kind: "",
        elapsed: 0,
        duration: 1.0,
        targetId: null
      },
      restartHold: 0,
      joystick: {
        active: false,
        touchId: null,
        originX: 0,
        originY: 0,
        knobX: 0,
        knobY: 0,
        dx: 0,
        dy: 0,
        maxRadius: 56
      },
      rings: [],
      relics: [],
      babyFrogs: [],
      enemies: [],
      bullets: [],
      vfx: {
        debris: [],
        hitRings: [],
        lightningArcs: [],
        popups: []
      }
    };
  }

  function showBanner(text, variant) {
    if (!dom.banner) return;
    dom.banner.textContent = text;
    dom.banner.className = "banner-toast " + (variant || "");
    if (bannerTimer) global.clearTimeout(bannerTimer);
    bannerTimer = global.setTimeout(function () {
      if (dom.banner) dom.banner.classList.add("hidden");
    }, 2600);
  }

  function cancelChannel() {
    if (state && state.channel.active) {
      state.channel.active = false;
      state.channel.kind = "";
      state.channel.elapsed = 0;
      state.channel.targetId = null;
      NS.audio.stopSustained();
    }
  }

  function clearAllInputs() {
    for (var k in keys) {
      keys[k] = false;
    }
    mobileHeld.action = false;
    mobileHeld.dismantle = false;
    if (state) {
      state.restartHold = 0;
      state.joystick.active = false;
      state.joystick.touchId = null;
      state.joystick.dx = 0;
      state.joystick.dy = 0;
    }
    cancelChannel();
  }

  function syncTouchUI() {
    if (!state || !dom.mobileControls) return;
    var isTouchUI = ("ontouchstart" in global) || (global.innerWidth <= 960);
    dom.mobileControls.classList.toggle("hidden", !(state.mode === "PLAYING" && isTouchUI));
  }

  function setMode(nextMode) {
    state.mode = nextMode;
    var playing = nextMode === "PLAYING";
    var inRun = playing || nextMode === "PAUSED" || nextMode === "REVIVE_WAIT";

    dom.hudTop.classList.toggle("hidden", !inRun);
    dom.hudBottom.classList.toggle("hidden", !inRun);
    dom.overlayTitle.classList.toggle("hidden", nextMode !== "TITLE");
    dom.overlayPause.classList.toggle("hidden", nextMode !== "PAUSED");
    dom.overlayRevive.classList.toggle("hidden", nextMode !== "REVIVE_WAIT");
    dom.overlayGameover.classList.toggle("hidden", nextMode !== "GAME_OVER");

    syncTouchUI();

    if (nextMode === "TITLE" || nextMode === "GAME_OVER") {
      if (bannerTimer) {
        global.clearTimeout(bannerTimer);
        bannerTimer = null;
      }
      if (dom.banner) dom.banner.classList.add("hidden");
    }

    if (!playing) {
      clearAllInputs();
      NS.audio.stopSustained();
    }
    syncHud(true);
  }

  function startWave(waveNum) {
    state.wave = waveNum;
    var isBossWave = (waveNum % CONFIG.BOSS.everyWaves === 0);
    var waveDur = isBossWave ? (CONFIG.WAVES.bossDurationSec || 36) : CONFIG.WAVES.durationSec;
    state.waveTimer = waveDur;
    state.waveDuration = waveDur;
    var nextSpawns = NS.enemies.buildWaveQueue(waveNum);
    state.spawnQueue = state.spawnQueue.concat(nextSpawns);
    state.waveSpawnInterval = Math.max(0.35, Math.min(1.8, (waveDur * 0.72) / Math.max(1, state.spawnQueue.length)));
    state.spawnCooldown = 0.7;

    // 第 1 波必掉双分环，第 2 波必掉折射环
    if (waveNum === 1 && !state.guarantee.wave1Double) {
      var t1 = NS.rings.chooseRelicTypeForWave(1, state.guarantee);
      NS.rings.spawnRelic(state, t1, 560, 360, true);
    } else if (waveNum === 2 && !state.guarantee.wave2Mirror) {
      var t2 = NS.rings.chooseRelicTypeForWave(2, state.guarantee);
      NS.rings.spawnRelic(state, t2, 620, 260, true);
    }

    if (waveNum > 1) {
      state.score += CONFIG.WAVES.scoreWaveClearBase + waveNum * (CONFIG.WAVES.scoreWaveClearStep || 22);
      var healAmt = CONFIG.WAVES.waveHealPrimordial || 0;
      if (healAmt > 0 && state.primordial.hp > 0 && state.primordial.hp < state.primordial.maxHp) {
        var beforeHp = state.primordial.hp;
        state.primordial.hp = Math.min(state.primordial.maxHp, state.primordial.hp + healAmt);
        var gained = Math.round(state.primordial.hp - beforeHp);
        if (gained > 0) {
          NS.rings.addPopup(state, CONFIG.PRIMORDIAL.x, CONFIG.PRIMORDIAL.y - 68, "+" + gained + "HP", "#2F9E44", 1.0);
        }
      }
      NS.audio.play("wave_clear");
      showBanner("第 " + waveNum + " 波来袭！", "wave");
    } else {
      showBanner("第 1 波开始 · 激活双分环并救援小奶蛙！", "wave");
    }
  }

  function startNewGame() {
    NS.audio.unlock();
    state = createFreshState();
    startWave(1);
    setMode("PLAYING");
  }

  function spawnBabyFrog() {
    if (state.babyFrogs.length >= CONFIG.BABY_FROG.maxOnField) return;
    var pos = NS.world.randomBabyFrogPos(state.babyFrogs);
    state.babyFrogs.push({
      id: "bf_" + Math.random().toString(36).slice(2, 8),
      x: pos.x,
      y: pos.y,
      timer: CONFIG.BABY_FROG.lifeTimer,
      maxTimer: CONFIG.BABY_FROG.lifeTimer
    });
  }

  function deliverBabyFrog() {
    var prevSpec = CONFIG.getBulletSpec(state.frogsSaved);
    var rescueMult = Math.min(2.0, 1 + 0.03 * Math.max(0, state.wave - 1));
    state.frogsSaved += 1;
    state.gold += CONFIG.BABY_FROG.deliverGold;
    state.score += Math.round(CONFIG.WAVES.scoreRescueFrog * rescueMult);
    state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + CONFIG.HERO.rescueHeal);
    state.hero.carry = { kind: "none" };
    state.primordial.celebrateTimer = 0.7;

    var nextSpec = CONFIG.getBulletSpec(state.frogsSaved);
    NS.audio.play("deliver_frog");
    NS.rings.addHitRing(state, CONFIG.PRIMORDIAL.x, CONFIG.PRIMORDIAL.y, "#FFD447");
    NS.rings.addPopup(state, CONFIG.PRIMORDIAL.x, CONFIG.PRIMORDIAL.y - 60, "+" + CONFIG.BABY_FROG.deliverGold + "🪙  +" + CONFIG.HERO.rescueHeal + "HP", "#D68910", 1.15);

    if (nextSpec.level > prevSpec.level) {
      showBanner("✨ 弹幕永久升级至 " + nextSpec.label + "！", "upgrade");
    }
  }

  function triggerInstantInteract() {
    if (state.mode !== "PLAYING") return;
    var h = state.hero;

    // 1. 携带小奶蛙时靠近始祖奶蛙交付
    if (h.carry.kind === "baby_frog") {
      if (NS.world.dist(h.x, h.y, CONFIG.PRIMORDIAL.x, CONFIG.PRIMORDIAL.y) <= CONFIG.PRIMORDIAL.deliverRadius) {
        deliverBabyFrog();
        return;
      }
      return;
    }

    // 2. 空手时优先拾取附近小奶蛙，其次激活附近法环圣物
    if (h.carry.kind === "none") {
      for (var i = 0; i < state.babyFrogs.length; i++) {
        var bf = state.babyFrogs[i];
        if (NS.world.dist(h.x, h.y, bf.x, bf.y) <= CONFIG.BABY_FROG.pickupRadius) {
          state.babyFrogs.splice(i, 1);
          h.carry = { kind: "baby_frog" };
          state.spirit += CONFIG.BABY_FROG.pickupSpirit;
          NS.rings.addPopup(state, bf.x, bf.y - 26, "抱起小奶蛙 +" + CONFIG.BABY_FROG.pickupSpirit + "💧", "#D68910", 1.0);
          NS.audio.play("pickup_frog");
          return;
        }
      }
      var relic = NS.rings.findNearestRelic(state, h.x, h.y, CONFIG.RING_ZONE.interactRadius);
      if (relic && NS.rings.tryActivateRelic(state, relic)) {
        state.placeBlockUntilRelease = true;
      }
    }
  }

  function damageHero(amount) {
    if (state.mode !== "PLAYING") return;
    var h = state.hero;
    if (h.iFrames > 0 || h.reviveInvuln > 0) return;

    h.hp = Math.max(0, h.hp - amount);
    h.iFrames = CONFIG.HERO.iFrames;
    state.shake = Math.max(state.shake, 7);
    NS.audio.play("hurt");
    NS.rings.addPopup(state, h.x, h.y - 34, "-" + Math.round(amount), "#D93829", 1.0);

    if (h.hp <= 0) {
      // 倒地时若背着小奶蛙，原地掉落并保留 8s 倒计时
      if (h.carry.kind === "baby_frog") {
        state.babyFrogs.push({
          id: "bf_drop_" + Math.random().toString(36).slice(2, 7),
          x: h.x,
          y: h.y,
          timer: CONFIG.BABY_FROG.droppedTimer,
          maxTimer: CONFIG.BABY_FROG.droppedTimer
        });
        h.carry = { kind: "none" };
      }
      openReviveModal();
    }
  }

  function damagePrimordial(amount) {
    if (state.mode !== "PLAYING") return;
    var p = state.primordial;
    p.hp = Math.max(0, p.hp - amount);
    p.hurtFlash = 0.25;
    state.shake = Math.max(state.shake, 9);
    NS.audio.play("hurt");
    NS.rings.addPopup(state, CONFIG.PRIMORDIAL.x, CONFIG.PRIMORDIAL.y - 52, "-" + Math.round(amount), "#C92A2A", 1.1);

    // 始祖奶蛙 HP=0 直接进入 GAME_OVER，严禁弹出复活窗口
    if (p.hp <= 0) {
      finishGame("始祖奶蛙力竭，防线失守");
    }
  }

  function openReviveModal() {
    var cost = CONFIG.getReviveCost(state.reviveCount + 1);
    dom.reviveGoldNow.textContent = String(state.gold);
    dom.reviveGoldCost.textContent = String(cost);
    dom.btnReviveConfirm.disabled = state.gold < cost;
    dom.btnReviveConfirm.textContent = state.gold >= cost ? ("消耗 " + cost + " 金币复活") : ("金币不足（需 " + cost + "）");
    setMode("REVIVE_WAIT");
  }

  function confirmRevive() {
    var cost = CONFIG.getReviveCost(state.reviveCount + 1);
    if (state.gold < cost) return;
    state.gold -= cost;
    state.reviveCount += 1;
    state.hero.hp = state.hero.maxHp;
    state.hero.reviveInvuln = CONFIG.HERO.reviveInvuln;
    state.hero.iFrames = 0;
    NS.audio.play("revive");
    NS.rings.addHitRing(state, state.hero.x, state.hero.y, "#FFD447");
    showBanner("✨ 主角原地复活！获得 2.5 秒无敌", "upgrade");
    setMode("PLAYING");
  }

  function finishGame(reasonText) {
    if (state.finished) return;
    state.finished = true;
    NS.audio.play("gameover");
    var best = saveBestLocal(state.score, state.wave);
    var bulletSpec = CONFIG.getBulletSpec(state.frogsSaved);
    var rank = CONFIG.getEndlessRank ? CONFIG.getEndlessRank(state.score, state.wave) : null;

    dom.goHeading.textContent = (reasonText || "防线失守") + (rank ? (" · " + rank.grade + " " + rank.title) : "");
    dom.goScore.textContent = String(state.score);
    dom.goWave.textContent = "第 " + state.wave + " 波";
    dom.goFrogs.textContent = String(state.frogsSaved);
    dom.goKills.textContent = String(state.kills);
    dom.goBest.textContent = String(best.score);
    dom.goBulletLv.textContent = bulletSpec.label;

    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === "function") {
      try {
        global.PlayroomStore.submitScore(CONFIG.GAME_ID, state.score, {
          wave: state.wave,
          frogsSaved: state.frogsSaved,
          kills: state.kills,
          bulletLevel: bulletSpec.level,
          revivesUsed: state.reviveCount,
          rank: rank ? rank.grade : "",
          version: CONFIG.VERSION
        });
      } catch (e) {}
    }

    setMode("GAME_OVER");
  }

  function updatePlaying(dt) {
    state.time += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 28);
    if (state.primordial.shootFlash > 0) state.primordial.shootFlash = Math.max(0, state.primordial.shootFlash - dt);
    if (state.primordial.hurtFlash > 0) state.primordial.hurtFlash = Math.max(0, state.primordial.hurtFlash - dt);
    if (state.primordial.celebrateTimer > 0) state.primordial.celebrateTimer = Math.max(0, state.primordial.celebrateTimer - dt);
    if (state.hero.iFrames > 0) state.hero.iFrames = Math.max(0, state.hero.iFrames - dt);
    if (state.hero.reviveInvuln > 0) state.hero.reviveInvuln = Math.max(0, state.hero.reviveInvuln - dt);

    // 1. 长按 R 0.8s 快速重开
    if (keys["KeyR"]) {
      state.restartHold += dt;
      if (state.restartHold >= 0.8) {
        startNewGame();
        return;
      }
    } else {
      state.restartHold = 0;
    }

    // 2. 主角移动（读条中降速移动或取消读条）
    var mx = 0;
    var my = 0;
    if (keys["KeyA"] || keys["ArrowLeft"]) mx -= 1;
    if (keys["KeyD"] || keys["ArrowRight"]) mx += 1;
    if (keys["KeyW"] || keys["ArrowUp"]) my -= 1;
    if (keys["KeyS"] || keys["ArrowDown"]) my += 1;
    if (state.joystick.active) {
      mx += state.joystick.dx;
      my += state.joystick.dy;
    }
    var mLen = Math.sqrt(mx * mx + my * my);
    var moving = mLen > 0.08;
    if (mLen > 1) {
      mx /= mLen;
      my /= mLen;
    }

    if (moving) {
      var clamped = NS.world.clampHeroPos(
        state.hero.x + mx * CONFIG.HERO.speed * dt,
        state.hero.y + my * CONFIG.HERO.speed * dt
      );
      state.hero.x = clamped.x;
      state.hero.y = clamped.y;
      if (Math.abs(mx) > 0.05) state.hero.facing = mx >= 0 ? 1 : -1;
    }

    // 自动交付：背着小奶蛙走到始祖奶蛙祭坛内自动完成交付，手感极佳
    if (state.hero.carry.kind === "baby_frog") {
      if (NS.world.dist(state.hero.x, state.hero.y, CONFIG.PRIMORDIAL.x, CONFIG.PRIMORDIAL.y) <= CONFIG.PRIMORDIAL.deliverRadius - 6) {
        deliverBabyFrog();
      }
    }

    // 3. 长按读条逻辑（布置法环 / 拆除法环）
    var holdPlace = keys["KeyE"] || keys["KeyJ"] || keys["Space"] || mobileHeld.action;
    var holdDismantle = keys["KeyQ"] || keys["KeyK"] || mobileHeld.dismantle;
    if (!holdPlace) {
      state.placeBlockUntilRelease = false;
    }

    if (holdDismantle) {
      var targetRing = NS.rings.findNearestRing(state, state.hero.x, state.hero.y, CONFIG.RING_ZONE.interactRadius, false);
      if (targetRing) {
        if (!state.channel.active || state.channel.kind !== "dismantle" || state.channel.targetId !== targetRing.id) {
          state.channel.active = true;
          state.channel.kind = "dismantle";
          state.channel.elapsed = 0;
          state.channel.duration = CONFIG.RINGS[targetRing.type].dismantleTime;
          state.channel.targetId = targetRing.id;
          NS.audio.startChannelHum(true);
        }
        state.channel.elapsed += dt;
        if (state.channel.elapsed >= state.channel.duration) {
          cancelChannel();
          NS.rings.dismantleRing(state, targetRing);
        }
      } else {
        cancelChannel();
      }
    } else if (holdPlace && !state.placeBlockUntilRelease && state.hero.carry.kind === "relic_ring") {
      var check = NS.world.validateRingPlacement(state.hero.x, state.hero.y, state.rings);
      if (check.valid) {
        if (!state.channel.active || state.channel.kind !== "place") {
          state.channel.active = true;
          state.channel.kind = "place";
          state.channel.elapsed = 0;
          state.channel.duration = CONFIG.RINGS[state.hero.carry.ringType].buildTime;
          state.channel.targetId = null;
          NS.audio.startChannelHum(false);
        }
        state.channel.elapsed += dt;
        if (state.channel.elapsed >= state.channel.duration) {
          cancelChannel();
          NS.rings.tryPlaceCarriedRing(state);
        }
      } else {
        cancelChannel();
      }
    } else {
      cancelChannel();
    }

    // 主角动画状态
    if (state.hero.iFrames > 0.35) state.hero.state = "hurt";
    else if (state.channel.active) state.hero.state = "channel";
    else if (state.hero.carry.kind !== "none") state.hero.state = moving ? "carry_run" : "carry_idle";
    else state.hero.state = moving ? "run" : "idle";

    // 4. 小奶蛙生成、倒计时与被动产金币
    state.babySpawnTimer -= dt;
    if (state.babySpawnTimer <= 0) {
      spawnBabyFrog();
      state.babySpawnTimer = Math.max(CONFIG.BABY_FROG.spawnIntervalMin, CONFIG.BABY_FROG.spawnIntervalBase - state.wave * 0.45);
    }
    for (var i = state.babyFrogs.length - 1; i >= 0; i--) {
      state.babyFrogs[i].timer -= dt;
      if (state.babyFrogs[i].timer <= 0) {
        state.babyFrogs.splice(i, 1);
      }
    }
    if (state.frogsSaved > 0) {
      state.passiveGoldAcc += dt;
      if (state.passiveGoldAcc >= CONFIG.BABY_FROG.passiveGoldInterval) {
        state.passiveGoldAcc -= CONFIG.BABY_FROG.passiveGoldInterval;
        var cappedFrogs = Math.min(state.frogsSaved, CONFIG.BABY_FROG.passiveFrogCap || 12);
        var passiveGain = cappedFrogs * CONFIG.BABY_FROG.passiveGoldAmount;
        state.gold += passiveGain;
        NS.rings.addPopup(state, CONFIG.PRIMORDIAL.x - 20, CONFIG.PRIMORDIAL.y - 72, "+" + passiveGain + "🪙", "#D68910", 0.9);
      }
    }

    // 5. 法环圣物定期空投
    state.relicDropTimer -= dt;
    if (state.relicDropTimer <= 0) {
      state.relicDropTimer = CONFIG.WAVES.relicDropInterval;
      var rType = NS.rings.chooseRelicTypeForWave(state.wave, state.guarantee);
      NS.rings.spawnRelic(state, rType);
    }

    // 6. 波次刷怪与波次推进（定长间隔，防调和级数漏怪）
    if (state.spawnQueue.length > 0) {
      state.spawnCooldown -= dt;
      if (state.spawnCooldown <= 0) {
        var nextSpec = state.spawnQueue.shift();
        NS.enemies.spawnEnemy(state, nextSpec);
        state.spawnCooldown = state.waveSpawnInterval || 0.9;
      }
    }
    state.waveTimer -= dt;
    var curWaveDur = state.waveDuration || CONFIG.WAVES.durationSec;
    if (state.waveTimer <= 0 || (state.spawnQueue.length === 0 && state.enemies.length === 0 && state.waveTimer < curWaveDur - 4)) {
      startWave(state.wave + 1);
    }

    // 7. 始祖奶蛙自动瞄准最近敌人发射
    state.primordial.fireCd -= dt;
    if (state.primordial.fireCd <= 0) {
      var target = NS.enemies.findNearestEnemyToPrimordial(state);
      if (target) {
        var bSpec = CONFIG.getBulletSpec(state.frogsSaved);
        NS.rings.firePrimordialBullet(state, target.x, target.y - target.radius * 0.35);
        state.primordial.fireCd = 1 / bSpec.fireRate;
      } else {
        state.primordial.fireCd = 0.15;
      }
    }

    // 8. 弹道、法环、敌人与特效推进
    NS.rings.updateBullets(state, dt);
    NS.enemies.updateEnemies(state, dt);
    NS.rings.updateRelicsAndVfx(state, dt);
  }

  function syncHud(force) {
    if (!state) return;
    if (!force && state.time - lastHudSync < 0.08) return;
    lastHudSync = state.time;

    var h = state.hero;
    var p = state.primordial;
    var bSpec = CONFIG.getBulletSpec(state.frogsSaved);

    dom.heroHpText.textContent = Math.ceil(h.hp) + " / " + h.maxHp;
    dom.heroHpFill.style.width = Math.max(0, Math.min(100, (h.hp / h.maxHp) * 100)) + "%";
    dom.frogHpText.textContent = Math.ceil(p.hp) + " / " + p.maxHp;
    dom.frogHpFill.style.width = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)) + "%";
    dom.frogsSaved.textContent = String(state.frogsSaved);
    dom.bulletLv.textContent = bSpec.label;
    dom.waveText.textContent = "第 " + state.wave + " 波";
    dom.waveTimer.textContent = Math.max(0, Math.ceil(state.waveTimer)) + "s";
    dom.score.textContent = String(state.score);
    dom.spirit.textContent = String(state.spirit);
    dom.gold.textContent = String(state.gold);

    if (h.carry.kind === "baby_frog") {
      dom.carryBadge.className = "carry-badge frog";
      dom.carryText.textContent = "背着小奶蛙 · 跑回始祖奶蛙身旁交付（+50🪙 永久升级弹幕）";
    } else if (h.carry.kind === "relic_ring") {
      var rc = CONFIG.RINGS[h.carry.ringType];
      dom.carryBadge.className = "carry-badge ring";
      dom.carryText.textContent = "持有 " + rc.name + (rc.rotatable ? (" (" + (h.carry.angleDeg || 0) + "° · C/右键旋转)") : "") + " · 长按 E/空格 布置";
    } else {
      dom.carryBadge.className = "carry-badge empty";
      dom.carryText.textContent = "空手 · 靠近小奶蛙或法环圣物按 E 拾取/激活";
    }
  }

  function updateMuteIcon() {
    if (dom.btnMute) {
      dom.btnMute.textContent = NS.audio.isMuted() ? "🔇" : "🔊";
    }
  }

  function openLeaderboard() {
    if (global.PlayroomStore && typeof global.PlayroomStore.openModal === "function") {
      try {
        global.PlayroomStore.openModal(CONFIG.GAME_ID);
        return;
      } catch (e) {}
    }
    var best = loadBestLocal();
    showBanner("本地最佳：" + best.score + " 分 · 最高第 " + best.wave + " 波", "wave");
  }

  function bindEvents() {
    dom.btnStart.addEventListener("click", startNewGame);
    dom.btnRetry.addEventListener("click", startNewGame);
    dom.btnPauseRestart.addEventListener("click", startNewGame);
    dom.btnResume.addEventListener("click", function () {
      if (state.mode === "PAUSED") setMode("PLAYING");
    });
    dom.btnPauseTitle.addEventListener("click", function () {
      var best = loadBestLocal();
      dom.titleBestScore.textContent = String(best.score);
      dom.titleBestWave.textContent = String(best.wave);
      setMode("TITLE");
    });
    dom.btnPause.addEventListener("click", function () {
      if (state.mode === "PLAYING") setMode("PAUSED");
      else if (state.mode === "PAUSED") setMode("PLAYING");
    });
    dom.btnMute.addEventListener("click", function () {
      NS.audio.toggleMute();
      updateMuteIcon();
    });
    dom.btnLeaderboard.addEventListener("click", openLeaderboard);
    dom.btnGoLeaderboard.addEventListener("click", openLeaderboard);
    dom.btnReviveConfirm.addEventListener("click", confirmRevive);
    dom.btnReviveGiveup.addEventListener("click", function () {
      finishGame("主角放弃复活，防线结算");
    });

    // PC 键盘事件
    global.addEventListener("keydown", function (e) {
      var code = e.code;
      if (code === "Space" || code === "ArrowUp" || code === "ArrowDown" || code === "ArrowLeft" || code === "ArrowRight") {
        e.preventDefault();
      }
      if (code === "KeyM") {
        NS.audio.toggleMute();
        updateMuteIcon();
        return;
      }
      if (code === "KeyP" || code === "Escape") {
        if (state.mode === "PLAYING") setMode("PAUSED");
        else if (state.mode === "PAUSED") setMode("PLAYING");
        return;
      }
      if (state.mode !== "PLAYING") return;

      if (!keys[code]) {
        if (code === "KeyE" || code === "KeyJ") {
          triggerInstantInteract();
        } else if (code === "KeyC") {
          NS.rings.tryRotateMirror(state, 1);
        }
      }
      keys[code] = true;
    });

    global.addEventListener("keyup", function (e) {
      keys[e.code] = false;
    });

    // 鼠标右键 / 滚轮旋转折射环
    dom.canvas.addEventListener("contextmenu", function (e) {
      e.preventDefault();
      if (state.mode === "PLAYING") {
        NS.rings.tryRotateMirror(state, 1);
      }
    });
    dom.canvas.addEventListener("wheel", function (e) {
      if (state.mode !== "PLAYING") return;
      e.preventDefault();
      NS.rings.tryRotateMirror(state, e.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    // 移动端动态浮现摇杆（触碰画布任意空白区）
    dom.canvas.addEventListener("touchstart", function (e) {
      if (state.mode !== "PLAYING") return;
      NS.audio.unlock();
      if (state.joystick.active) return;
      var t = e.changedTouches[0];
      if (!t) return;
      var pt = NS.renderer.clientToLogical(t.clientX, t.clientY);
      state.joystick.active = true;
      state.joystick.touchId = t.identifier;
      state.joystick.originX = pt.x;
      state.joystick.originY = pt.y;
      state.joystick.knobX = pt.x;
      state.joystick.knobY = pt.y;
      state.joystick.dx = 0;
      state.joystick.dy = 0;
      e.preventDefault();
    }, { passive: false });

    dom.canvas.addEventListener("touchmove", function (e) {
      if (!state.joystick.active) return;
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        if (t.identifier === state.joystick.touchId) {
          var pt = NS.renderer.clientToLogical(t.clientX, t.clientY);
          var dx = pt.x - state.joystick.originX;
          var dy = pt.y - state.joystick.originY;
          var d = Math.sqrt(dx * dx + dy * dy);
          var maxR = state.joystick.maxRadius;
          if (d > maxR) {
            dx = (dx / d) * maxR;
            dy = (dy / d) * maxR;
          }
          state.joystick.knobX = state.joystick.originX + dx;
          state.joystick.knobY = state.joystick.originY + dy;
          state.joystick.dx = dx / maxR;
          state.joystick.dy = dy / maxR;
          e.preventDefault();
          break;
        }
      }
    }, { passive: false });

    function endJoystick(e) {
      if (!state.joystick.active) return;
      for (var i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === state.joystick.touchId) {
          state.joystick.active = false;
          state.joystick.touchId = null;
          state.joystick.dx = 0;
          state.joystick.dy = 0;
          break;
        }
      }
    }
    dom.canvas.addEventListener("touchend", endJoystick);
    dom.canvas.addEventListener("touchcancel", endJoystick);

    // 移动端右下角动作按钮
    function bindHoldButton(btn, keyName, onPress) {
      if (!btn) return;
      btn.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        NS.audio.unlock();
        mobileHeld[keyName] = true;
        if (onPress) onPress();
      });
      var release = function () { mobileHeld[keyName] = false; };
      btn.addEventListener("pointerup", release);
      btn.addEventListener("pointercancel", release);
      btn.addEventListener("pointerleave", release);
    }

    bindHoldButton(dom.mbtnAction, "action", triggerInstantInteract);
    bindHoldButton(dom.mbtnDismantle, "dismantle", null);
    if (dom.mbtnRotate) {
      dom.mbtnRotate.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        NS.audio.unlock();
        if (state.mode === "PLAYING") NS.rings.tryRotateMirror(state, 1);
      });
    }

    // 切后台/失焦安全防护：清空按键、取消读条、停止持续音效、自动暂停
    global.addEventListener("blur", function () {
      clearAllInputs();
      NS.audio.stopSustained();
      if (state && state.mode === "PLAYING") {
        setMode("PAUSED");
      }
    });
    global.document.addEventListener("visibilitychange", function () {
      if (global.document.hidden) {
        clearAllInputs();
        NS.audio.stopSustained();
        if (state && state.mode === "PLAYING") {
          setMode("PAUSED");
        }
      }
    });

    global.addEventListener("resize", function () {
      NS.renderer.fitCanvas();
      syncTouchUI();
    });
  }

  function mainLoop(now) {
    var dt = Math.min(CONFIG.MAX_DT, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    if (state && state.mode === "PLAYING") {
      if (state.hitstop > 0) {
        state.hitstop = Math.max(0, state.hitstop - dt);
      } else {
        updatePlaying(dt);
        syncHud(false);
      }
    }

    if (state) {
      NS.renderer.render(state);
    }

    global.requestAnimationFrame(mainLoop);
  }

  function init() {
    // 优先检测 ?preview=models 模型检视模式
    if (Models && typeof Models.isPreviewMode === "function" && Models.isPreviewMode()) {
      Models.mountPreviewGallery();
      return;
    }

    var d = global.document;
    dom = {
      canvas: d.getElementById("game-canvas"),
      hudTop: d.getElementById("hud-top"),
      hudBottom: d.getElementById("hud-bottom"),
      mobileControls: d.getElementById("mobile-controls"),
      banner: d.getElementById("banner-toast"),
      overlayTitle: d.getElementById("overlay-title"),
      overlayPause: d.getElementById("overlay-pause"),
      overlayRevive: d.getElementById("overlay-revive"),
      overlayGameover: d.getElementById("overlay-gameover"),
      heroHpText: d.getElementById("hud-hero-hp-text"),
      heroHpFill: d.getElementById("hud-hero-hp-fill"),
      frogHpText: d.getElementById("hud-frog-hp-text"),
      frogHpFill: d.getElementById("hud-frog-hp-fill"),
      frogsSaved: d.getElementById("hud-frogs-saved"),
      bulletLv: d.getElementById("hud-bullet-lv"),
      waveText: d.getElementById("hud-wave-text"),
      waveTimer: d.getElementById("hud-wave-timer"),
      score: d.getElementById("hud-score"),
      spirit: d.getElementById("hud-spirit"),
      gold: d.getElementById("hud-gold"),
      carryBadge: d.getElementById("carry-badge"),
      carryText: d.getElementById("carry-text"),
      titleBestScore: d.getElementById("title-best-score"),
      titleBestWave: d.getElementById("title-best-wave"),
      reviveGoldNow: d.getElementById("revive-gold-now"),
      reviveGoldCost: d.getElementById("revive-gold-cost"),
      goHeading: d.getElementById("gameover-heading"),
      goScore: d.getElementById("go-score"),
      goWave: d.getElementById("go-wave"),
      goFrogs: d.getElementById("go-frogs"),
      goKills: d.getElementById("go-kills"),
      goBest: d.getElementById("go-best"),
      goBulletLv: d.getElementById("go-bullet-lv"),
      btnStart: d.getElementById("btn-start"),
      btnLeaderboard: d.getElementById("btn-leaderboard"),
      btnMute: d.getElementById("btn-mute"),
      btnPause: d.getElementById("btn-pause"),
      btnResume: d.getElementById("btn-resume"),
      btnPauseRestart: d.getElementById("btn-pause-restart"),
      btnPauseTitle: d.getElementById("btn-pause-title"),
      btnReviveConfirm: d.getElementById("btn-revive-confirm"),
      btnReviveGiveup: d.getElementById("btn-revive-giveup"),
      btnRetry: d.getElementById("btn-retry"),
      btnGoLeaderboard: d.getElementById("btn-go-leaderboard"),
      mbtnAction: d.getElementById("mbtn-action"),
      mbtnDismantle: d.getElementById("mbtn-dismantle"),
      mbtnRotate: d.getElementById("mbtn-rotate")
    };

    if (Models && typeof Models.buildAllCaches === "function") {
      Models.buildAllCaches();
    }
    NS.world.buildBackgroundCache();
    NS.renderer.init(dom.canvas);

    state = createFreshState();
    var best = loadBestLocal();
    dom.titleBestScore.textContent = String(best.score);
    dom.titleBestWave.textContent = String(best.wave);

    updateMuteIcon();
    bindEvents();
    setMode("TITLE");

    lastFrameTime = performance.now();
    global.requestAnimationFrame(mainLoop);
  }

  NS.game = {
    startNewGame: startNewGame,
    damageHero: damageHero,
    damagePrimordial: damagePrimordial,
    showBanner: showBanner
  };

  if (global.document.readyState === "loading") {
    global.document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
