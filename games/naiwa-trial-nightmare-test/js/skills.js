/* ==========================================================================
   《奶蛙的试炼》主角控制、技能系统与三选一升级面板 (js/skills.js)
   - 火柴人全端移动控制（WASD / 方向键 + 手机/平板动态虚拟摇杆）
   - 无敌帧、受击减伤、周期护盾（奶蛋神装/重力护盾）与自然回血
   - 非线性经验曲线升级（window.NaiwaConfig.getExpToNextLevel）与三选一弹窗
   - 6 种全自动主动技能（全部支持顺便割草）与 6 种防御辅助被动 + 5 彩蛋神装
   严禁 ES Module，统一挂载于 window.NaiwaSkills
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var JOYSTICK_MAX_DIST = 46;

  // 输入状态（键盘 + 动态触屏摇杆）
  var keys = {};
  var joystick = {
    active: false,
    pointerId: null,
    originX: 0,
    originY: 0,
    dx: 0,
    dy: 0,
    vx: 0,
    vy: 0
  };

  var dom = {
    canvas: null,
    touchJoystick: null,
    joystickBase: null,
    joystickKnob: null,
    levelUpModal: null,
    levelUpBadge: null,
    upgradeCardsContainer: null,
    btnRerollUpgrade: null,
    rerollCountText: null,
    hudActiveSkills: null,
    hudPassiveSkills: null,
    damageVignette: null
  };

  var inputBound = false;
  var onLevelUpOpenCb = null;
  var onLevelUpCloseCb = null;
  var onDamageShakeCb = null;
  var runStats = null;

  // 火柴人主角运行时状态
  var player = null;
  var grantedRelicLocks = {};
  var nextSkillProjId = 1;
  var nextBoomerangWaveId = 1;
  var lastDamageSource = null;
  var killedBy = null;

  // 技能运行时实体与计时器
  var skillState = {
    orbitAngle: 0,
    orbitBlades: [],
    slashArcs: [],        // 狂风斩击近战弧形刀光特效
    slashQueue: [],       // 狂风斩击多段连斩队列
    projectiles: [],      // 回旋大镰刀/战斧(boomerang)
    blizzards: [],        // 极寒暴风雪漩涡
    thunderBolts: [],     // 天罚雷霆落雷视觉柱
    flameTrails: [],      // 烈焰路径余烬
    sonicOrbs: [],        // 声波反弹球（视野内弹射割草）
    flameRing: { active: false, radius: 0 },
    timers: {
      galeSlash: 0.25,
      flameTick: 0,
      flameTrailDrop: 0,
      blizzard: 1.2,
      sonicOrb: 1.8,
      thunder: 1.0,
      boomerang: 0.8,
      gravityPulse: 0
    },
    hitCooldowns: {},     // 防止旋转飞剑/回旋斧/芝士拖尾每帧重复判定同一敌人
    boomerangWaveHits: {} // 记录同一波回旋年糕去程/回程对同 Boss 的命中次数
  };

  // 三选一面板运行时状态
  var levelUpState = {
    open: false,
    pendingCount: 0,
    options: [],
    rerollsLeft: 2
  };

  function getCfg() {
    return global.NaiwaConfig || {};
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ========================================================================
     1. DOM 缓存与输入绑定（键盘 + 动态触屏摇杆）
     ======================================================================== */
  function cacheDom() {
    dom.appShell = document.getElementById('app');
    dom.canvas = document.getElementById('gameCanvas');
    dom.touchJoystick = document.getElementById('touchJoystick');
    dom.joystickBase = document.getElementById('joystickBase');
    dom.joystickKnob = document.getElementById('joystickKnob');
    dom.levelUpModal = document.getElementById('levelUpModal');
    dom.levelUpBadge = document.getElementById('levelUpBadge');
    dom.upgradeCardsContainer = document.getElementById('upgradeCardsContainer');
    dom.btnRerollUpgrade = document.getElementById('btnRerollUpgrade');
    dom.rerollCountText = document.getElementById('rerollCountText');
    dom.hudActiveSkills = document.getElementById('hudActiveSkills');
    dom.hudPassiveSkills = document.getElementById('hudPassiveSkills');
    dom.damageVignette = document.getElementById('damageVignette');
  }

  function showJoystickVisual() {
    if (!dom.touchJoystick || !dom.joystickBase || !dom.joystickKnob) return;
    dom.touchJoystick.classList.remove('hidden');
    dom.joystickBase.style.left = joystick.originX + 'px';
    dom.joystickBase.style.top = joystick.originY + 'px';
    dom.joystickKnob.style.transform = 'translate3d(' + joystick.dx + 'px, ' + joystick.dy + 'px, 0)';
  }

  function hideJoystickVisual() {
    if (!dom.touchJoystick || !dom.joystickKnob) return;
    dom.touchJoystick.classList.add('hidden');
    dom.joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
  }

  function resetJoystick() {
    joystick.active = false;
    joystick.pointerId = null;
    joystick.dx = 0;
    joystick.dy = 0;
    joystick.vx = 0;
    joystick.vy = 0;
    hideJoystickVisual();
  }

  function toStageCoords(clientX, clientY) {
    var shell = dom.appShell || document.getElementById('app');
    if (shell && shell.classList.contains('is-virtual-landscape')) {
      var rect = shell.getBoundingClientRect();
      var rw = Math.max(1, rect.width);
      var rh = Math.max(1, rect.height);
      var lw = shell.clientWidth || rh;
      var lh = shell.clientHeight || rw;
      return {
        x: ((clientY - rect.top) / rh) * lw,
        y: (1 - (clientX - rect.left) / rw) * lh
      };
    }
    return { x: clientX, y: clientY };
  }

  function isInteractiveTarget(el) {
    if (!el || !el.closest) return false;
    return !!el.closest('button, a, .modal-backdrop, .hud-icon-btn, .back-hall-btn');
  }

  function bindInputListeners() {
    if (inputBound) return;
    inputBound = true;
    cacheDom();

    global.addEventListener('keydown', function (e) {
      var code = e.code || '';
      var key = (e.key || '').toLowerCase();

      // 升级弹窗开启时支持数字键 1 / 2 / 3 快捷选卡
      if (levelUpState.open) {
        if (key === '1' || code === 'Digit1' || code === 'Numpad1') {
          e.preventDefault();
          chooseUpgrade(0);
          return;
        }
        if (key === '2' || code === 'Digit2' || code === 'Numpad2') {
          e.preventDefault();
          chooseUpgrade(1);
          return;
        }
        if (key === '3' || code === 'Digit3' || code === 'Numpad3') {
          e.preventDefault();
          chooseUpgrade(2);
          return;
        }
      }

      if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
        e.preventDefault();
      }
      keys[code] = true;
      keys[key] = true;
    }, { passive: false });

    global.addEventListener('keyup', function (e) {
      var code = e.code || '';
      var key = (e.key || '').toLowerCase();
      keys[code] = false;
      keys[key] = false;
    });

    global.addEventListener('blur', function () {
      keys = {};
      resetJoystick();
    });

    // 动态虚拟摇杆（Pointer Events 兼容手机/平板触屏，同时避免干扰鼠标点击按钮）
    var surface = dom.canvas || document.body;
    surface.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (isInteractiveTarget(e.target)) return;
      if (levelUpState.open) return;

      // 仅触屏/笔在屏幕任意位置（尤其左手区）按住浮现动态摇杆；鼠标拖拽也可测试
      if (e.pointerType === 'mouse') return;

      if (global.NaiwaAudio && global.NaiwaAudio.unlock) {
        global.NaiwaAudio.unlock();
      }

      if (!joystick.active) {
        var startPt = toStageCoords(e.clientX, e.clientY);
        joystick.active = true;
        joystick.pointerId = e.pointerId;
        joystick.originX = startPt.x;
        joystick.originY = startPt.y;
        joystick.dx = 0;
        joystick.dy = 0;
        joystick.vx = 0;
        joystick.vy = 0;
        showJoystickVisual();
      }
    }, { passive: true });

    global.addEventListener('pointermove', function (e) {
      if (!joystick.active || e.pointerId !== joystick.pointerId) return;
      var movePt = toStageCoords(e.clientX, e.clientY);
      var rawDx = movePt.x - joystick.originX;
      var rawDy = movePt.y - joystick.originY;
      var dist = Math.hypot(rawDx, rawDy);
      if (dist > JOYSTICK_MAX_DIST) {
        joystick.dx = (rawDx / dist) * JOYSTICK_MAX_DIST;
        joystick.dy = (rawDy / dist) * JOYSTICK_MAX_DIST;
      } else {
        joystick.dx = rawDx;
        joystick.dy = rawDy;
      }

      if (dist > 6) {
        var mag = Math.min(1, dist / JOYSTICK_MAX_DIST);
        joystick.vx = (rawDx / dist) * mag;
        joystick.vy = (rawDy / dist) * mag;
      } else {
        joystick.vx = 0;
        joystick.vy = 0;
      }
      showJoystickVisual();
    }, { passive: true });

    function onPointerEnd(e) {
      if (!joystick.active || e.pointerId !== joystick.pointerId) return;
      resetJoystick();
    }
    global.addEventListener('pointerup', onPointerEnd, { passive: true });
    global.addEventListener('pointercancel', onPointerEnd, { passive: true });

    // 刷新三选一按钮
    if (dom.btnRerollUpgrade) {
      dom.btnRerollUpgrade.addEventListener('click', function () {
        rerollUpgrades();
      });
    }
  }

  /* ========================================================================
     2. 初始化与属性重算
     ======================================================================== */
  function resolveStartingSkill(requestedId) {
    var cfg = getCfg();
    var aMap = cfg.ACTIVE_SKILL_MAP || {};
    var actives = cfg.ACTIVE_SKILLS || [];
    if (requestedId && requestedId !== 'random' && aMap[requestedId]) {
      return requestedId;
    }
    if (actives.length > 0) {
      return actives[Math.floor(Math.random() * actives.length)].id;
    }
    return 'orbit_blade';
  }

  function createFreshPlayer(startingSkillOpt) {
    var cfg = getCfg();
    var pCfg = cfg.PLAYER || {};
    var wCfg = cfg.WORLD || {};
    var startX = (wCfg.width || 6000) * 0.5;
    var startY = (wCfg.height || 6000) * 0.5;
    var startSkill = resolveStartingSkill(startingSkillOpt != null ? startingSkillOpt : pCfg.startingSkill);

    var p = {
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      radius: pCfg.radius || 15,
      facing: 1,
      aimAngle: 0,
      isMoving: false,
      walkPhase: 0,

      // 生命与生存属性
      hp: pCfg.maxHp || 110,
      maxHp: pCfg.maxHp || 110,
      baseMaxHp: pCfg.maxHp || 110,
      hpRegen: pCfg.hpRegenBase || 0.25,
      damageReduce: 0,
      invulnTimer: 0,
      invulnDuration: pCfg.invulnDuration || 0.58,
      hitFlash: 0,
      vignetteTimer: 0,

      // 周期免伤/重力护盾（已移除周期奶盾机制，恒为 false）
      hasShield: false,
      shieldReady: false,
      shieldCooldown: 0,
      shieldInterval: 0,

      // 成长与经验
      level: 1,
      exp: 0,
      expToNext: cfg.getExpToNextLevel ? cfg.getExpToNextLevel(1) : 42,
      totalExp: 0,

      // 全局派生倍率
      moveSpeed: pCfg.moveSpeed || 222,
      pickupRadius: pCfg.pickupRadius || 82,
      candyBlockCharges: 0,
      candyBlockTimer: 0,
      candyBlockMaxTimer: 1.0,
      damageMult: 1.0,
      cooldownMult: 1.0,
      areaMult: 1.0,
      expMult: 1.0,
      critChance: 0.08,
      critMult: 1.8,
      poisonResist: 0,
      holyFeatherHalo: false,
      holyFeatherInterval: 7.0,
      holyFeatherHealPct: 0.038,
      holyFeatherRadius: 90,
      holyFeatherTimer: 7.0,
      holyFeatherWaveTimer: 0,
      holyFeatherWaveMax: 0.72,
      pigFartStacks: 0,
      pigFartTickTimer: 0,
      pigFartDecayTimer: 0,
      slowPitTimer: 0,
      slowPitFactor: 1.0,
      rootTimer: 0,
      rootImmunityTimer: 0,
      mudSlowTimer: 0,
      dragonSlowTimer: 0,
      daishuSlowTimer: 0,
      naichongPoisonSlowTimer: 0,

      // 技能释放动作联动计时器
      attackAnim: null,

      // 技能与神装记录
      startingSkillId: startSkill,
      startingWasRandom: (!startingSkillOpt || startingSkillOpt === 'random'),
      activeSkills: {},
      activeOrder: [],
      passiveSkills: {},
      passiveOrder: [],
      maxedActiveSkills: {},
      maxedPassiveSkills: {},
      maxedSkills: {},
      skillMaxStates: { active: [], passive: [] },
      grantedRelicLocks: grantedRelicLocks,
      relics: [],
      overflowBonus: {
        maxHpAdd: 0,
        damageMultAdd: 0,
        speedMultAdd: 0,
        areaMultAdd: 0
      },
      dead: false
    };

    p.activeSkills[startSkill] = 1;
    p.activeOrder.push(startSkill);

    return p;
  }

  /* ========================================================================
     2.5 技能上限（主动 Lv.13 / 被动 Lv.7 兼容配置）与满级破格微增查表
     ======================================================================== */
  function getSkillMaxLevel(def, isPassive) {
    if (def && typeof def.maxLevel === 'number' && def.maxLevel > 0) {
      return def.maxLevel;
    }
    if (def && def.levels && def.levels.length > 0) {
      return def.levels.length;
    }
    return isPassive ? 7 : 13;
  }

  function cloneLevelData(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var out = {};
    for (var k in raw) {
      if (Object.prototype.hasOwnProperty.call(raw, k)) {
        out[k] = raw[k];
      }
    }
    return out;
  }

  function applyActiveMaxLevelBonus(skillId, raw) {
    var out = cloneLevelData(raw);
    if (!out) return null;
    if (out.maxBonusApplied || out.isMaxLevelBonus || out.capstoneApplied) {
      out.isMaxLevel = true;
      return out;
    }
    if (typeof out.damage === 'number') {
      out.damage = Math.max(out.damage + 6, Math.round(out.damage * 1.08));
    }
    if (typeof out.orbDamage === 'number') {
      out.orbDamage = Math.max(out.orbDamage + 6, Math.round(out.orbDamage * 1.08));
    }
    if (typeof out.cooldown === 'number') {
      out.cooldown = Number(Math.max(0.32, out.cooldown * 0.95).toFixed(2));
    }
    if (typeof out.tick === 'number') {
      out.tick = Number(Math.max(0.12, out.tick * 0.94).toFixed(2));
    }
    if (typeof out.radius === 'number') {
      out.radius = Math.round(out.radius * 1.05);
    }
    if (typeof out.range === 'number') {
      out.range = Math.round(out.range * 1.06);
    }
    if (typeof out.aoeRadius === 'number') {
      out.aoeRadius = Math.round(out.aoeRadius * 1.07);
    }
    if (typeof out.rotSpeed === 'number') {
      out.rotSpeed = Number((out.rotSpeed + 0.25).toFixed(2));
    }
    if (typeof out.knockback === 'number') {
      out.knockback = Math.round(out.knockback * 1.08);
    }
    if (typeof out.desc === 'string') {
      if (skillId === 'orbit_blade' || skillId === 'gale_slash' ||
          skillId === 'flame_ring' || skillId === 'thunder_strike' ||
          skillId === 'boomerang') {
        if (typeof raw.damage === 'number' && typeof out.damage === 'number') {
          out.desc = out.desc.replace(String(raw.damage), String(out.damage));
        }
      } else if (skillId === 'blizzard') {
        if (typeof raw.orbDamage === 'number' && typeof out.orbDamage === 'number') {
          out.desc = out.desc.replace(String(raw.orbDamage), String(out.orbDamage));
        }
        if (typeof raw.damage === 'number' && typeof out.damage === 'number') {
          out.desc = out.desc.replace(String(raw.damage), String(out.damage));
        }
      }
    }
    out.isMaxLevel = true;
    out.maxBonusApplied = true;
    return out;
  }

  function applyPassiveMaxLevelBonus(skillId, raw) {
    var out = cloneLevelData(raw);
    if (!out) return null;
    // 严禁恢复 vitality 周期奶盾：无论配置如何均强制无护盾
    if (skillId === 'vitality') {
      out.shieldInterval = 0;
      out.hasShield = false;
    }
    if (out.maxBonusApplied || out.isMaxLevelBonus || out.capstoneApplied) {
      out.isMaxLevel = true;
      return out;
    }
    if (typeof out.maxHpAdd === 'number') {
      out.maxHpAdd = Math.round(out.maxHpAdd + 22);
    }
    if (typeof out.regenAdd === 'number') {
      out.regenAdd = Number((out.regenAdd + 0.6).toFixed(1));
    }
    if (typeof out.instantHeal === 'number') {
      out.instantHeal = Math.round(out.instantHeal + 18);
    }
    if (typeof out.speedMult === 'number') {
      out.speedMult = Number((out.speedMult + 0.03).toFixed(2));
    }
    if (typeof out.damageMult === 'number') {
      out.damageMult = Number((out.damageMult + 0.07).toFixed(2));
    }
    if (typeof out.cooldownReduce === 'number') {
      out.cooldownReduce = Number(Math.min(0.64, out.cooldownReduce + 0.02).toFixed(2));
    }
    if (typeof out.pickupMult === 'number') {
      out.pickupMult = Number((out.pickupMult + 0.15).toFixed(2));
    }
    if (typeof out.expMult === 'number') {
      out.expMult = Number((out.expMult + 0.06).toFixed(2));
    }
    if (typeof out.desc === 'string') {
      if (skillId === 'vitality') {
        if (typeof raw.maxHpAdd === 'number' && typeof out.maxHpAdd === 'number') {
          out.desc = out.desc.replace('+' + raw.maxHpAdd, '+' + out.maxHpAdd);
        }
        if (typeof raw.regenAdd === 'number' && typeof out.regenAdd === 'number') {
          out.desc = out.desc.replace(String(raw.regenAdd), String(out.regenAdd));
        }
        if (typeof raw.instantHeal === 'number' && typeof out.instantHeal === 'number') {
          out.desc = out.desc.replace(String(raw.instantHeal), String(out.instantHeal));
        }
      } else if (skillId === 'swiftness' && typeof raw.speedMult === 'number' && typeof out.speedMult === 'number') {
        out.desc = out.desc.replace(Math.round(raw.speedMult * 100) + '%', Math.round(out.speedMult * 100) + '%');
      } else if (skillId === 'might' && typeof raw.damageMult === 'number' && typeof out.damageMult === 'number') {
        out.desc = out.desc.replace(Math.round(raw.damageMult * 100) + '%', Math.round(out.damageMult * 100) + '%');
      } else if (skillId === 'haste' && typeof raw.cooldownReduce === 'number' && typeof out.cooldownReduce === 'number') {
        out.desc = out.desc.replace(Math.round(raw.cooldownReduce * 100) + '%', Math.round(out.cooldownReduce * 100) + '%');
      } else if (skillId === 'magnet' && typeof raw.pickupMult === 'number' && typeof out.pickupMult === 'number') {
        out.desc = out.desc.replace(Math.round(raw.pickupMult * 100) + '%', Math.round(out.pickupMult * 100) + '%');
      } else if (skillId === 'wisdom' && typeof raw.expMult === 'number' && typeof out.expMult === 'number') {
        out.desc = out.desc.replace(Math.round(raw.expMult * 100) + '%', Math.round(out.expMult * 100) + '%');
      }
    }
    out.isMaxLevel = true;
    out.maxBonusApplied = true;
    return out;
  }

  function getActiveSkillStats(skillId, level) {
    var cfg = getCfg();
    var map = cfg.ACTIVE_SKILL_MAP || {};
    var def = map[skillId];
    var lv = Math.floor(level || 0);
    if (!def || lv <= 0) return null;
    var maxLv = getSkillMaxLevel(def, false);
    var clampedLv = clamp(lv, 1, maxLv);
    var raw = cfg.getActiveSkillLevelStats
      ? cfg.getActiveSkillLevelStats(skillId, clampedLv)
      : (def.levels && def.levels[Math.min(clampedLv, def.levels.length) - 1]);
    if (!raw) return null;
    if (clampedLv >= maxLv) {
      return applyActiveMaxLevelBonus(skillId, raw);
    }
    return raw;
  }

  function getPassiveSkillStats(skillId, level) {
    var cfg = getCfg();
    var map = cfg.PASSIVE_SKILL_MAP || {};
    var def = map[skillId];
    var lv = Math.floor(level || 0);
    if (!def || lv <= 0) return null;
    var maxLv = getSkillMaxLevel(def, true);
    var clampedLv = clamp(lv, 1, maxLv);
    var raw = cfg.getPassiveSkillLevelStats
      ? cfg.getPassiveSkillLevelStats(skillId, clampedLv)
      : (def.levels && def.levels[Math.min(clampedLv, def.levels.length) - 1]);
    if (!raw) return null;
    if (clampedLv >= maxLv) {
      return applyPassiveMaxLevelBonus(skillId, raw);
    }
    return raw;
  }

  function isSkillMaxed(skillId, sourceType) {
    if (!player || !skillId) return false;
    var cfg = getCfg();
    var aMap = cfg.ACTIVE_SKILL_MAP || {};
    var pMap = cfg.PASSIVE_SKILL_MAP || {};
    if (sourceType !== 'passive' && aMap[skillId]) {
      var aLv = player.activeSkills[skillId] || 0;
      return aLv > 0 && aLv >= getSkillMaxLevel(aMap[skillId], false);
    }
    if (sourceType !== 'active' && pMap[skillId]) {
      var pLv = player.passiveSkills[skillId] || 0;
      return pLv > 0 && pLv >= getSkillMaxLevel(pMap[skillId], true);
    }
    return false;
  }

  function syncMaxedSkillFlags() {
    if (!player) return;
    var cfg = getCfg();
    var aMap = cfg.ACTIVE_SKILL_MAP || {};
    var pMap = cfg.PASSIVE_SKILL_MAP || {};
    var maxActMap = {};
    var maxPasMap = {};
    var maxAllMap = {};
    var actStates = [];
    var pasStates = [];

    for (var i = 0; i < player.activeOrder.length; i++) {
      var aid = player.activeOrder[i];
      var aDef = aMap[aid];
      if (!aDef) continue;
      var aLv = player.activeSkills[aid] || 0;
      var aMax = getSkillMaxLevel(aDef, false);
      var aMaxed = aLv >= aMax;
      if (aMaxed) {
        maxActMap[aid] = true;
        maxAllMap[aid] = true;
      }
      actStates.push({
        id: aid,
        name: aDef.name,
        icon: aDef.icon,
        level: aLv,
        maxLevel: aMax,
        isMaxed: aMaxed,
        isMaxLevel: aMaxed
      });
    }

    for (var j = 0; j < player.passiveOrder.length; j++) {
      var pid = player.passiveOrder[j];
      var pDef = pMap[pid];
      if (!pDef) continue;
      var pLv = player.passiveSkills[pid] || 0;
      var pMax = getSkillMaxLevel(pDef, true);
      var pMaxed = pLv >= pMax;
      if (pMaxed) {
        maxPasMap[pid] = true;
        maxAllMap[pid] = true;
      }
      pasStates.push({
        id: pid,
        name: pDef.name,
        icon: pDef.icon,
        level: pLv,
        maxLevel: pMax,
        isMaxed: pMaxed,
        isMaxLevel: pMaxed
      });
    }

    player.maxedActiveSkills = maxActMap;
    player.maxedPassiveSkills = maxPasMap;
    player.maxedSkills = maxAllMap;
    player.skillMaxStates = {
      active: actStates,
      passive: pasStates
    };
  }

  function getSkillSlotStates() {
    if (!player) return { active: [], passive: [], relics: [] };
    syncMaxedSkillFlags();
    var relList = [];
    for (var r = 0; r < player.relics.length; r++) {
      var rel = player.relics[r];
      relList.push({
        id: rel.id,
        sourceId: rel.sourceId || rel.id,
        name: rel.name,
        icon: rel.icon || '✨',
        desc: rel.desc || '',
        badgeText: rel.badgeText || '',
        doubled: !!rel.doubled,
        pinkFrame: !!rel.pinkFrame
      });
    }
    return {
      active: player.skillMaxStates.active.slice(),
      passive: player.skillMaxStates.passive.slice(),
      relics: relList
    };
  }

  function recalcStats(keepHpRatio) {
    if (!player) return;
    var cfg = getCfg();
    var pCfg = cfg.PLAYER || {};
    var prevMaxHp = player.maxHp;

    var maxHpAdd = player.overflowBonus.maxHpAdd;
    var maxHpMultAdd = 0;
    var regenAdd = 0;
    var speedMultAdd = player.overflowBonus.speedMultAdd;
    var damageMultAdd = player.overflowBonus.damageMultAdd;
    var cooldownReduce = 0;
    var pickupMultAdd = 0;
    var expMultAdd = 0;
    var damageReduce = 0;
    var critChanceAdd = 0;
    var critDamageAdd = 0;
    var poisonResistAdd = 0;
    var holyFeatherHalo = false;
    var holyFeatherInterval = 7.0;
    var holyFeatherHealPct = 0.038;
    var holyFeatherRadius = 90;
    var areaMultAdd = player.overflowBonus.areaMultAdd;

    // 1) 汇总所有被动技能（按配置 maxLevel 查表，满级触发破格微增）
    var pMap = cfg.PASSIVE_SKILL_MAP || {};
    for (var i = 0; i < player.passiveOrder.length; i++) {
      var pid = player.passiveOrder[i];
      var lv = player.passiveSkills[pid] || 0;
      var def = pMap[pid];
      if (!def || lv <= 0) continue;
      var lvData = getPassiveSkillStats(pid, lv);
      if (!lvData) continue;
      if (lvData.maxHpAdd) maxHpAdd += lvData.maxHpAdd;
      if (lvData.regenAdd) regenAdd += lvData.regenAdd;
      if (lvData.speedMult) speedMultAdd += lvData.speedMult;
      if (lvData.damageMult) damageMultAdd += lvData.damageMult;
      if (lvData.cooldownReduce) cooldownReduce += lvData.cooldownReduce;
      if (lvData.pickupMult) pickupMultAdd += lvData.pickupMult;
      if (lvData.expMult) expMultAdd += lvData.expMult;
    }

    // 2) 汇总彩蛋 Boss 专属永久圣物（支持 maxHpMultAdd 等精准加成）
    for (var r = 0; r < player.relics.length; r++) {
      var fx = player.relics[r].effects || {};
      if (fx.maxHpAdd) maxHpAdd += fx.maxHpAdd;
      if (fx.maxHpMultAdd) maxHpMultAdd += fx.maxHpMultAdd;
      if (fx.damageReduceAdd) damageReduce += fx.damageReduceAdd;
      if (fx.speedMultAdd) speedMultAdd += fx.speedMultAdd;
      if (fx.damageMultAdd) damageMultAdd += fx.damageMultAdd;
      if (fx.cooldownReduceAdd) cooldownReduce += fx.cooldownReduceAdd;
      if (fx.pickupMultAdd) pickupMultAdd += fx.pickupMultAdd;
      if (fx.expMultAdd) expMultAdd += fx.expMultAdd;
      if (fx.critChanceAdd) critChanceAdd += fx.critChanceAdd;
      if (fx.critDamageAdd) critDamageAdd += fx.critDamageAdd;
      if (fx.poisonResistAdd) poisonResistAdd += fx.poisonResistAdd;
      if (fx.areaMultAdd) areaMultAdd += fx.areaMultAdd;
      if (fx.holyFeatherHalo) {
        holyFeatherHalo = true;
        if (fx.holyFeatherInterval) holyFeatherInterval = fx.holyFeatherInterval;
        if (fx.holyFeatherHealPct) holyFeatherHealPct = fx.holyFeatherHealPct;
        if (fx.holyFeatherRadius) holyFeatherRadius = fx.holyFeatherRadius;
      }
    }

    player.maxHp = Math.round(((pCfg.maxHp || 110) + maxHpAdd) * (1 + maxHpMultAdd));
    if (!keepHpRatio && player.maxHp > prevMaxHp) {
      player.hp = Math.min(player.maxHp, player.hp + (player.maxHp - prevMaxHp));
    } else {
      player.hp = Math.min(player.maxHp, player.hp);
    }

    player.hpRegen = (pCfg.hpRegenBase || 0.25) + regenAdd;
    player.moveSpeed = (pCfg.moveSpeed || 222) * (1 + speedMultAdd);
    player.pickupRadius = (pCfg.pickupRadius || 82) * (1 + pickupMultAdd);
    player.damageMult = 1 + damageMultAdd;
    player.cooldownMult = Math.max(0.32, 1 - cooldownReduce);
    player.areaMult = 1 + areaMultAdd;
    player.expMult = 1 + expMultAdd;
    player.damageReduce = Math.min(0.55, damageReduce);
    player.critChance = Math.min(0.80, 0.08 + critChanceAdd);
    player.critMult = 1.8 + critDamageAdd;
    player.poisonResist = Math.min(0.60, poisonResistAdd);
    player.holyFeatherHalo = holyFeatherHalo;
    player.holyFeatherInterval = holyFeatherInterval;
    player.holyFeatherHealPct = holyFeatherHealPct;
    player.holyFeatherRadius = holyFeatherRadius;
    player.shieldInterval = 0;
    player.shieldCooldown = 0;
    player.hasShield = false;
    player.shieldReady = false;

    syncMaxedSkillFlags();
    updateHudSlots();
  }

  function reset(callbacks) {
    bindInputListeners();
    var cb = callbacks || {};
    onLevelUpOpenCb = cb.onLevelUpOpen || null;
    onLevelUpCloseCb = cb.onLevelUpClose || null;
    onDamageShakeCb = cb.onDamageShake || null;
    runStats = cb.runStats || null;

    keys = {};
    resetJoystick();
    grantedRelicLocks = {};
    nextSkillProjId = 1;
    nextBoomerangWaveId = 1;
    resetDeathCause();

    player = createFreshPlayer(cb.startingSkill);
    skillState.orbitAngle = 0;
    skillState.orbitBlades = [];
    skillState.slashArcs = [];
    skillState.slashQueue = [];
    skillState.projectiles = [];
    skillState.blizzards = [];
    skillState.thunderBolts = [];
    skillState.flameTrails = [];
    skillState.sonicOrbs = [];
    skillState.flameRing = { active: false, radius: 0 };
    skillState.timers = {
      galeSlash: 0.20,
      flameTick: 0,
      flameTrailDrop: 0,
      blizzard: 0.85,
      sonicOrb: 0.45,
      thunder: 0.55,
      boomerang: 0.45,
      gravityPulse: 0
    };
    skillState.hitCooldowns = {};
    skillState.boomerangWaveHits = {};
    skillState.simTime = 0;

    var cfg = getCfg();
    levelUpState.open = false;
    levelUpState.pendingCount = 0;
    levelUpState.options = [];
    levelUpState.rerollsLeft = (cfg.PLAYER && cfg.PLAYER.initialRerolls != null) ? cfg.PLAYER.initialRerolls : 2;
    if (dom.levelUpModal) dom.levelUpModal.classList.add('hidden');
    if (dom.damageVignette) dom.damageVignette.classList.remove('active');

    recalcStats(true);
    return player;
  }

  /* ========================================================================
     3. 玩家受击、治疗、神装与经验升级
     ======================================================================== */
  function sanitizeKillerPart(raw) {
    if (raw == null) return '';
    var s = String(raw).replace(/\s+/g, ' ').trim();
    if (!s) return '';
    var low = s.toLowerCase();
    if (low === 'undefined' || low === 'null' || low === 'nan') return '';
    s = s.replace(/^(?:阶段|中立|中期大|终极|禁忌终极|深渊终极|兄弟)?\s*(?:Boss|彩蛋)\s*[·：:]\s*/i, '').trim();
    if (!/[\u4e00-\u9fff]/.test(s)) return '';
    return s;
  }

  function normalizeDamageSource(source) {
    if (!source) return null;
    if (typeof source === 'string') {
      var onlyName = sanitizeKillerPart(source);
      return onlyName ? { name: onlyName, skill: '' } : null;
    }
    var name = sanitizeKillerPart(source.name || source.sourceName || source.ownerName);
    var skill = sanitizeKillerPart(source.skill || source.sourceSkill || source.skillName);
    if (!name) return null;
    if (skill && skill === name) skill = '';
    return { name: name, skill: skill };
  }

  function resetDeathCause() {
    lastDamageSource = null;
    killedBy = null;
  }

  function recordDamageSource(source, isFatal) {
    var norm = normalizeDamageSource(source);
    if (norm) {
      lastDamageSource = { name: norm.name, skill: norm.skill };
    }
    if (isFatal && !killedBy) {
      if (norm) {
        killedBy = { name: norm.name, skill: norm.skill };
      } else if (lastDamageSource) {
        killedBy = { name: lastDamageSource.name, skill: lastDamageSource.skill };
      } else {
        killedBy = { name: '战场流弹', skill: '' };
      }
    }
  }

  function getKilledBy() {
    return killedBy ? { name: killedBy.name, skill: killedBy.skill } : null;
  }

  function getLastDamageSource() {
    return lastDamageSource ? { name: lastDamageSource.name, skill: lastDamageSource.skill } : null;
  }

  function formatKillerText(source) {
    var src = normalizeDamageSource(source)
      || normalizeDamageSource(killedBy)
      || normalizeDamageSource(lastDamageSource);
    if (!src || !src.name) return '被【战场流弹】击败';
    if (src.skill) {
      var withSkill = '被【' + src.name + ' · ' + src.skill + '】击败';
      if (withSkill.length <= 16) return withSkill;
      var compact = '被【' + src.name + '·' + src.skill + '】击败';
      if (compact.length <= 16) return compact;
    }
    return '被【' + src.name + '】击败';
  }

  function healPlayer(amount) {
    if (!player || player.dead || amount <= 0) return;
    player.hp = Math.min(player.maxHp, player.hp + amount);
  }

  function damagePlayer(rawAmount, srcX, srcY, enemyList, opts) {
    if (!player || player.dead || !Number.isFinite(rawAmount) || rawAmount <= 0) return false;
    var isSkillTrack = !!(opts && (
      opts.isProjectile || opts.isBeam || opts.isSkillHit || opts.isPoisonOrb || opts.bypassInvuln
    ));
    if (player.invulnTimer > 0 && !isSkillTrack) return false;

    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;

    // 满级磁铁专属【糖衣格挡】：格挡远程弹幕、毒气弹及激光/龙息/光柱（无无敌帧），绝不挡接触撞击/反伤/必杀斩杀
    if (player.candyBlockCharges > 0 && opts && (opts.isProjectile || opts.isPoisonOrb || opts.isBeam) && !opts.bypassShield) {
      player.candyBlockCharges = 0;
      player.candyBlockTimer = 0;
      if (A) {
        if (A.playShieldBlock) A.playShieldBlock();
        else if (A.playPickup) A.playPickup('relic');
      }
      if (W) {
        if (W.spawnRing) W.spawnRing(player.x, player.y, 44, '#FDE68A', 4, 0.36);
        if (W.spawnBurst) W.spawnBurst(player.x, player.y, 12, '#FDE68A', 155, 'dot');
        if (W.spawnFloatingText) W.spawnFloatingText(player.x, player.y - 26, '🍬 糖衣格挡！', '#FDE68A', true);
      }
      return false;
    }

    var sourceInfo = opts ? (opts.source || {
      name: opts.sourceName || opts.ownerName || '',
      skill: opts.sourceSkill || opts.skill || opts.skillName || ''
    }) : null;
    var pierce = opts && opts.pierceDrRatio > 0 ? Math.min(1, opts.pierceDrRatio) : 0;
    var effectiveDr = player.damageReduce * (1 - pierce);
    var finalDmg = Math.max(1, Math.round(rawAmount * (1 - effectiveDr)));
    var isNonLethal = !!(opts && opts.nonLethal);
    if (isNonLethal) {
      if (player.hp <= 1) {
        finalDmg = 0;
        player.hp = Math.max(1, player.hp);
      } else {
        finalDmg = Math.min(finalDmg, Math.max(0, player.hp - 1));
        if (runStats) runStats.totalDamageTaken += finalDmg;
        player.hp = Math.max(1, player.hp - finalDmg);
      }
    } else {
      if (runStats) runStats.totalDamageTaken += Math.min(player.hp, finalDmg);
      player.hp = Math.max(0, player.hp - finalDmg);
    }
    recordDamageSource(sourceInfo, !isNonLethal && player.hp <= 0);
    if (!isSkillTrack) {
      var nextInvuln = finalDmg < player.maxHp * 0.08 ? 0.16 : player.invulnDuration;
      if (opts && typeof opts.invulnOverride === 'number' && opts.invulnOverride > 0) {
        var overrideInvuln = Math.min(player.invulnDuration, opts.invulnOverride);
        nextInvuln = Math.min(nextInvuln, overrideInvuln);
      }
      player.invulnTimer = nextInvuln;
    }
    player.hitFlash = 0.16;
    player.vignetteTimer = 0.24;

    if (dom.damageVignette) dom.damageVignette.classList.add('active');
    if (A && A.playPlayerHit) A.playPlayerHit();
    if (W) {
      W.spawnFloatingText(player.x, player.y - 22, '-' + finalDmg, '#FF5A5F', false);
      W.spawnBurst(player.x, player.y, 7, '#FCA5A5', 110, 'dot');
    }
    if (onDamageShakeCb) onDamageShakeCb(7.5);

    if (!isNonLethal && player.hp <= 0) {
      player.dead = true;
    }
    return true;
  }

  function normalizeRelicLockKey(relicOrId) {
    var raw = '';
    if (typeof relicOrId === 'string') {
      raw = relicOrId;
    } else if (relicOrId && typeof relicOrId === 'object') {
      raw = relicOrId.id || relicOrId.sourceId || relicOrId.name || '';
    }
    var low = String(raw || '').toLowerCase();
    if (!low) return '';
    if (low === 'naidan' || low === 'relic_naidan' || low === 'fused_naidan' || low === 'naidan_fusion' || low === 'naidan_twin' || low === 'relic_fused_naidan' || low.indexOf('naidan') !== -1) {
      return 'relic_naidan';
    }
    if (low === 'dounai' || low === 'ally_dounai' || low === 'relic_dounai' || low.indexOf('dounai') !== -1) {
      return 'relic_dounai';
    }
    if (low === 'naicha' || low === 'relic_naicha') return 'relic_naicha';
    if (low === 'naishi' || low === 'relic_naishi') return 'relic_naishi';
    if (low === 'sigma_nai' || low === 'sigmanai' || low === 'relic_sigmanai') return 'relic_sigmanai';
    if (low === 'naige' || low === 'mid_naige' || low === 'relic_naige_blessing') return 'relic_naige_blessing';
    return raw;
  }

  function cloneRelic(relic) {
    if (!relic || typeof relic !== 'object') return null;
    var copy = {};
    for (var k in relic) {
      if (Object.prototype.hasOwnProperty.call(relic, k)) {
        copy[k] = relic[k];
      }
    }
    var fxCopy = {};
    var srcFx = relic.effects || {};
    for (var fk in srcFx) {
      if (Object.prototype.hasOwnProperty.call(srcFx, fk)) {
        fxCopy[fk] = srcFx[fk];
      }
    }
    copy.effects = fxCopy;
    return copy;
  }

  function resolveBaseRelicTemplate(sourceOrRelic) {
    if (sourceOrRelic && typeof sourceOrRelic === 'object') {
      return cloneRelic(sourceOrRelic);
    }
    var key = normalizeRelicLockKey(sourceOrRelic);
    var cfg = getCfg();
    var easters = cfg.EASTER_BOSSES || [];
    for (var i = 0; i < easters.length; i++) {
      var eb = easters[i];
      if (!eb || !eb.relic) continue;
      if (eb.id === sourceOrRelic || normalizeRelicLockKey(eb.relic.id) === key || normalizeRelicLockKey(eb.id) === key) {
        var c = cloneRelic(eb.relic);
        c.sourceId = eb.id;
        return c;
      }
    }
    if (cfg.MID_BOSS_NAIGE && cfg.MID_BOSS_NAIGE.relic && key === 'relic_naige_blessing') {
      var nc = cloneRelic(cfg.MID_BOSS_NAIGE.relic);
      nc.sourceId = 'naige';
      return nc;
    }
    if (key === 'relic_dounai') {
      return {
        id: 'relic_dounai',
        sourceId: 'dounai',
        name: '豆奶圣杯',
        icon: '🥛',
        desc: '【豆奶永久祝福】全伤害 +16%，技能冷却 -8%',
        badgeText: '🥛 伤害+16%/冷却-8%',
        bannerSummary: '全伤害+16% / 冷却-8%',
        effects: { damageMultAdd: 0.16, cooldownReduceAdd: 0.08 }
      };
    }
    if (key === 'relic_naidan') {
      return {
        id: 'relic_naidan',
        sourceId: 'naidan',
        name: '不碎奶蛋壳',
        icon: '🥚',
        desc: '【奶蛋永久祝福】最大生命值 +22%，常驻受到伤害降低 12%',
        badgeText: '🥚 生命+22%/减伤12%',
        bannerSummary: '最大生命+22% / 常驻减伤12%',
        effects: { maxHpMultAdd: 0.22, damageReduceAdd: 0.12 }
      };
    }
    return null;
  }

  function hasRelic(relicOrId) {
    var key = normalizeRelicLockKey(relicOrId);
    if (!key) return false;
    if (grantedRelicLocks[key]) return true;
    if (!player || !player.relics) return false;
    for (var i = 0; i < player.relics.length; i++) {
      if (normalizeRelicLockKey(player.relics[i]) === key) return true;
    }
    return false;
  }

  function applyRelic(relic, onTriggerBomb, opts) {
    if (!player || !relic) return false;
    var o = opts || {};
    var lockKey = normalizeRelicLockKey(relic);
    var isDoubledDounai = (lockKey === 'relic_dounai') && !!(o.doubled || relic.doubled);

    // 奶蛋（含多只奶蛋/合体奶蛋）等圣物全局防重锁：一局限发一次永久圣物 Buff
    if (lockKey === 'relic_naidan') {
      if (grantedRelicLocks.relic_naidan) return false;
    } else if (isDoubledDounai) {
      if (grantedRelicLocks.relic_dounai_doubled) return false;
    } else if (lockKey && grantedRelicLocks[lockKey]) {
      return false;
    }

    var cloned = cloneRelic(relic);
    if (!cloned) return false;
    if (lockKey && !cloned.id) cloned.id = lockKey;

    var existingIdx = -1;
    for (var i = 0; i < player.relics.length; i++) {
      if (normalizeRelicLockKey(player.relics[i]) === lockKey) {
        existingIdx = i;
        break;
      }
    }

    if (existingIdx >= 0) {
      // 仅允许普通豆奶圣物在盟友豆奶陨落时升级为双倍粉框羁绊；其余一律防重拦截
      if (isDoubledDounai && !player.relics[existingIdx].doubled) {
        player.relics[existingIdx] = cloned;
      } else {
        if (lockKey) grantedRelicLocks[lockKey] = true;
        return false;
      }
    } else {
      player.relics.push(cloned);
    }

    if (lockKey) grantedRelicLocks[lockKey] = true;
    if (isDoubledDounai) grantedRelicLocks.relic_dounai_doubled = true;
    player.grantedRelicLocks = grantedRelicLocks;

    recalcStats(false);

    var fx = cloned.effects || {};
    if (fx.instantHealPct) {
      healPlayer(Math.round(player.maxHp * fx.instantHealPct));
    }
    if (fx.triggerBomb && typeof onTriggerBomb === 'function') {
      onTriggerBomb(560);
    }
    return cloned;
  }

  function grantRelic(sourceOrRelic, opts) {
    if (!player) return false;
    var o = opts || {};
    var lockKey = normalizeRelicLockKey(sourceOrRelic);
    var base = resolveBaseRelicTemplate(sourceOrRelic);
    if (!base) return false;

    if (lockKey === 'relic_dounai' && o.doubled) {
      var baseFx = base.effects || {};
      var dmgAdd = Number(((baseFx.damageMultAdd != null ? baseFx.damageMultAdd : 0.16) * 2).toFixed(4));
      var cdAdd = Number(((baseFx.cooldownReduceAdd != null ? baseFx.cooldownReduceAdd : 0.08) * 2).toFixed(4));
      var toastMsg = o.toastText || '全伤+32% / 冷却-16%';
      base.id = 'relic_dounai';
      base.sourceId = 'dounai';
      base.name = o.name || '豆奶圣杯';
      base.icon = o.icon || '💗';
      base.doubled = true;
      base.pinkFrame = o.pinkFrame !== false;
      base.desc = toastMsg;
      base.toastText = toastMsg;
      base.badgeText = o.badgeText || '💗 全伤+32%/冷却-16%';
      base.bannerSummary = o.bannerSummary || '全伤+32% / 冷却-16%';
      base.effects = {
        damageMultAdd: dmgAdd,
        cooldownReduceAdd: cdAdd
      };
    } else if (o.pinkFrame) {
      base.pinkFrame = true;
    }

    var applied = applyRelic(base, o.onTriggerBomb, o);
    if (!applied) return false;

    if (applied.doubled && applied.pinkFrame) {
      var W = global.NaiwaWorld;
      var A = global.NaiwaAudio;
      if (A && A.playPickup) A.playPickup('relic');
      if (W) {
        W.spawnRing(player.x, player.y, 195, '#F472B6', 7, 0.58);
        W.spawnBurst(player.x, player.y, 18, '#F9A8D4', 180, 'dot');
        W.spawnFloatingText(
          player.x,
          player.y - 34,
          applied.toastText || '全伤+32% / 冷却-16%',
          '#F9A8D4',
          true
        );
      }
      if (global.NaiwaGame && typeof global.NaiwaGame.showRelicBadge === 'function') {
        global.NaiwaGame.showRelicBadge(applied);
      }
    }
    return applied;
  }

  function gainExp(baseAmount) {
    if (!player || player.dead || baseAmount <= 0) return;
    var cfg = getCfg();
    var gained = baseAmount * player.expMult;
    player.exp += gained;
    player.totalExp += gained;

    var leveled = 0;
    var maxPlayerLv = (cfg.PLAYER && cfg.PLAYER.maxLevel) || 99;
    while (player.level < maxPlayerLv && player.exp >= player.expToNext) {
      player.exp -= player.expToNext;
      player.level += 1;
      player.expToNext = cfg.getExpToNextLevel ? cfg.getExpToNextLevel(player.level) : Math.round(player.expToNext * 1.25);
      leveled++;
    }
    if (player.level >= maxPlayerLv && player.exp > player.expToNext) {
      player.exp = player.expToNext;
    }

    if (leveled > 0) {
      // 升级自动回复配置比例的最大生命值（默认 14%）并飘出醒目绿色 +HP 数字
      var lvHealPct = (cfg.PLAYER && cfg.PLAYER.levelUpHealPct != null) ? cfg.PLAYER.levelUpHealPct : 0.14;
      var rawLvHeal = Math.max(1, Math.round(player.maxHp * lvHealPct * leveled));
      var hpBefore = player.hp;
      healPlayer(rawLvHeal);
      var actualLvHeal = Math.max(0, Math.round(player.hp - hpBefore));
      var displayHeal = actualLvHeal > 0 ? actualLvHeal : rawLvHeal;
      var W = global.NaiwaWorld;
      if (W) {
        W.spawnRing(player.x, player.y, 96, '#4ADE80', 4, 0.36);
        W.spawnBurst(player.x, player.y, 8, '#86EFAC', 120, 'dot');
        W.spawnFloatingText(
          player.x,
          player.y - 34,
          '+' + displayHeal + ' HP',
          '#4ADE80',
          true
        );
      }

      levelUpState.pendingCount += leveled;
      if (!levelUpState.open) {
        openLevelUpModal();
      }
    }
  }

  function grantFreeUpgrade(count) {
    if (!player || player.dead) return false;
    var n = Math.max(1, Math.floor(count || 1));
    levelUpState.pendingCount += n;
    if (!levelUpState.open) {
      openLevelUpModal();
    } else if (dom.levelUpBadge) {
      var remText = levelUpState.pendingCount > 1 ? (' (待选×' + levelUpState.pendingCount + ')') : '';
      dom.levelUpBadge.textContent = 'LEVEL UP · LV.' + player.level + remText;
    }
    return true;
  }

  /* ========================================================================
     4. 升级「三选一」卡片池生成与弹窗交互
     ======================================================================== */
  function buildUpgradePool() {
    var cfg = getCfg();
    var pCfg = cfg.PLAYER || {};
    var maxAct = pCfg.maxActiveSkills || 6;
    var maxPas = pCfg.maxPassiveSkills || 6;
    var pool = [];

    // 主动技能候选（读取配置 maxLevel，默认兼容 Lv.13）
    var actives = cfg.ACTIVE_SKILLS || [];
    for (var i = 0; i < actives.length; i++) {
      var a = actives[i];
      var curLv = player.activeSkills[a.id] || 0;
      var aMaxLv = getSkillMaxLevel(a, false);
      if (curLv >= aMaxLv) continue;
      if (curLv === 0 && player.activeOrder.length >= maxAct) continue;
      var nextLv = curLv + 1;
      var lvInfo = getActiveSkillStats(a.id, nextLv);
      var isMaxUp = nextLv >= aMaxLv;
      pool.push({
        source: 'active',
        id: a.id,
        name: a.name,
        icon: a.icon,
        category: a.category || 'active',
        kindLabel: a.kindLabel,
        nextLevel: nextLv,
        maxLevel: aMaxLv,
        isMaxUpgrade: isMaxUp,
        isNew: curLv === 0,
        desc: lvInfo ? (lvInfo.desc || '') : '',
        // 已装备技能稍微提高权重，帮助玩家自然成型 2~3 个满级主力技能
        weight: curLv > 0 ? 1.55 : 1.0
      });
    }

    // 被动技能候选使用各自的等级上限。
    var passives = cfg.PASSIVE_SKILLS || [];
    for (var j = 0; j < passives.length; j++) {
      var ps = passives[j];
      var pLv = player.passiveSkills[ps.id] || 0;
      var pMaxLv = getSkillMaxLevel(ps, true);
      if (pLv >= pMaxLv) continue;
      if (pLv === 0 && player.passiveOrder.length >= maxPas) continue;
      var pNext = pLv + 1;
      var pInfo = getPassiveSkillStats(ps.id, pNext);
      var pIsMaxUp = pNext >= pMaxLv;
      pool.push({
        source: 'passive',
        id: ps.id,
        name: ps.name,
        icon: ps.icon,
        category: ps.category || 'passive',
        kindLabel: ps.kindLabel,
        nextLevel: pNext,
        maxLevel: pMaxLv,
        isMaxUpgrade: pIsMaxUp,
        isNew: pLv === 0,
        desc: pInfo ? (pInfo.desc || '') : '',
        weight: pLv > 0 ? 1.35 : 0.95
      });
    }

    // 技能池耗尽后启用无限极限突破卡。
    if (pool.length === 0) {
      var overflows = cfg.OVERFLOW_UPGRADES || [];
      for (var k = 0; k < overflows.length; k++) {
        var ov = overflows[k];
        pool.push({
          source: 'overflow',
          id: ov.id,
          name: ov.name,
          icon: ov.icon,
          category: 'max',
          kindLabel: ov.kindLabel,
          nextLevel: 0,
          isNew: false,
          desc: ov.desc,
          effect: ov.effect,
          weight: 1.0
        });
      }
    }

    return pool;
  }

  function rollThreeOptions() {
    var pool = buildUpgradePool();
    var chosen = [];

    while (chosen.length < 3 && pool.length > 0) {
      var totalW = 0;
      for (var i = 0; i < pool.length; i++) totalW += pool[i].weight;
      var r = Math.random() * totalW;
      var acc = 0;
      var pickedIdx = 0;
      for (var j = 0; j < pool.length; j++) {
        acc += pool[j].weight;
        if (r <= acc) {
          pickedIdx = j;
          break;
        }
      }
      chosen.push(pool.splice(pickedIdx, 1)[0]);
    }

    return chosen;
  }

  function renderUpgradeCards() {
    if (!dom.upgradeCardsContainer) return;
    dom.upgradeCardsContainer.innerHTML = '';

    for (var i = 0; i < levelUpState.options.length; i++) {
      var opt = levelUpState.options[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      var typeClass = opt.category === 'max' ? 'type-max'
        : opt.category === 'utility' ? 'type-utility'
        : opt.category === 'passive' ? 'type-passive'
        : 'type-active';
      btn.className = 'upgrade-card ' + typeClass;
      btn.setAttribute('data-idx', String(i));

      var tagText = opt.source === 'overflow' ? '突破'
        : opt.isNew ? 'NEW'
        : opt.source === 'passive' ? ('LV.' + (opt.nextLevel - 1) + ' → LV.' + opt.nextLevel + (opt.isMaxUpgrade ? ' (MAX)' : ''))
        : opt.isMaxUpgrade ? ('MAX · LV.' + opt.nextLevel)
        : ('LV.' + opt.nextLevel);

      btn.innerHTML =
        '<span class="upgrade-hotkey">' + (i + 1) + '</span>' +
        '<span class="upgrade-tag' + (opt.isNew ? ' is-new' : (opt.isMaxUpgrade ? ' is-max' : '')) + '">' + escapeHtml(tagText) + '</span>' +
        '<div class="upgrade-icon-circle">' + escapeHtml(opt.icon) + '</div>' +
        '<div class="upgrade-name">' + escapeHtml(opt.name) + '</div>' +
        '<div class="upgrade-kind">' + escapeHtml(opt.kindLabel) + '</div>' +
        '<p class="upgrade-desc">' + escapeHtml(opt.desc) + '</p>';

      (function (idx) {
        btn.addEventListener('click', function () {
          chooseUpgrade(idx);
        });
      })(i);

      dom.upgradeCardsContainer.appendChild(btn);
    }

    if (dom.rerollCountText) {
      dom.rerollCountText.textContent = String(levelUpState.rerollsLeft);
    }
    if (dom.btnRerollUpgrade) {
      dom.btnRerollUpgrade.disabled = levelUpState.rerollsLeft <= 0;
    }
  }

  function openLevelUpModal() {
    if (!player || player.dead) return;
    levelUpState.open = true;
    levelUpState.options = rollThreeOptions();
    keys = {};
    resetJoystick();

    if (global.NaiwaAudio && global.NaiwaAudio.playLevelUp) {
      global.NaiwaAudio.playLevelUp();
    }

    if (dom.levelUpBadge) {
      var remText = levelUpState.pendingCount > 1 ? (' (待选×' + levelUpState.pendingCount + ')') : '';
      dom.levelUpBadge.textContent = 'LEVEL UP · LV.' + player.level + remText;
    }

    renderUpgradeCards();
    if (dom.levelUpModal) dom.levelUpModal.classList.remove('hidden');
    if (onLevelUpOpenCb) onLevelUpOpenCb(player.level);
  }

  function rerollUpgrades() {
    if (!levelUpState.open || levelUpState.rerollsLeft <= 0) return;
    levelUpState.rerollsLeft--;
    if (global.NaiwaAudio && global.NaiwaAudio.playUiClick) {
      global.NaiwaAudio.playUiClick();
    }
    levelUpState.options = rollThreeOptions();
    renderUpgradeCards();
  }

  function clearNearbyEnemyProjectiles(radius) {
    if (!player) return 0;
    var E = global.NaiwaEnemies;
    var clearR = radius != null ? radius : 520;
    if (E && typeof E.clearEnemyProjectiles === 'function') {
      return E.clearEnemyProjectiles(player.x, player.y, clearR);
    }
    if (E && typeof E.clearProjectiles === 'function') {
      return E.clearProjectiles(player.x, player.y, clearR);
    }
    if (E && typeof E.getHazardState === 'function') {
      var hz = E.getHazardState();
      var list = hz && (hz.enemyProjectiles || hz.projectiles);
      if (Array.isArray(list)) {
        var r2 = clearR * clearR;
        var removed = 0;
        for (var i = list.length - 1; i >= 0; i--) {
          var ep = list[i];
          if (!ep) continue;
          var dx = ep.x - player.x;
          var dy = ep.y - player.y;
          if (dx * dx + dy * dy <= r2) {
            list.splice(i, 1);
            removed++;
          }
        }
        return removed;
      }
    }
    return 0;
  }

  function chooseUpgrade(index) {
    if (!levelUpState.open) return;
    var opt = levelUpState.options[index];
    if (!opt) return;

    if (global.NaiwaAudio && global.NaiwaAudio.playUiClick) {
      global.NaiwaAudio.playUiClick();
    }

    var cfg = getCfg();
    var reachedMax = false;
    if (opt.source === 'active') {
      var aDef = cfg.ACTIVE_SKILL_MAP && cfg.ACTIVE_SKILL_MAP[opt.id];
      var aMax = getSkillMaxLevel(aDef, false);
      if (!player.activeSkills[opt.id]) {
        player.activeOrder.push(opt.id);
      }
      player.activeSkills[opt.id] = Math.min(aMax, opt.nextLevel);
      reachedMax = player.activeSkills[opt.id] >= aMax;
    } else if (opt.source === 'passive') {
      var pDef = cfg.PASSIVE_SKILL_MAP && cfg.PASSIVE_SKILL_MAP[opt.id];
      var pMax = getSkillMaxLevel(pDef, true);
      if (!player.passiveSkills[opt.id]) {
        player.passiveOrder.push(opt.id);
      }
      player.passiveSkills[opt.id] = Math.min(pMax, opt.nextLevel);
      reachedMax = player.passiveSkills[opt.id] >= pMax;
      // 生命恢复升级立刻回血（满级自动包含破格微增）
      var pLvData = getPassiveSkillStats(opt.id, player.passiveSkills[opt.id]);
      recalcStats(false);
      if (pLvData && pLvData.instantHeal) {
        healPlayer(pLvData.instantHeal);
      }
    } else if (opt.source === 'overflow' && opt.effect) {
      var ef = opt.effect;
      if (ef.maxHpAdd) player.overflowBonus.maxHpAdd += ef.maxHpAdd;
      if (ef.damageMultAdd) player.overflowBonus.damageMultAdd += ef.damageMultAdd;
      if (ef.speedMultAdd) player.overflowBonus.speedMultAdd += ef.speedMultAdd;
      if (ef.areaMultAdd) player.overflowBonus.areaMultAdd += ef.areaMultAdd;
      recalcStats(false);
      if (ef.healPct) healPlayer(Math.round(player.maxHp * ef.healPct));
      // 极速脉冲兜底卡（overflow_speed）：真实触发一次清理常规敌弹并给脉冲反馈
      if (opt.id === 'overflow_speed' || ef.clearProjectiles) {
        var clearRad = ef.clearRadius || 520;
        clearNearbyEnemyProjectiles(clearRad);
        if (global.NaiwaWorld) {
          global.NaiwaWorld.spawnRing(player.x, player.y, Math.min(460, clearRad), '#38BDF8', 7, 0.44);
          global.NaiwaWorld.spawnBurst(player.x, player.y, 14, '#7DD3FC', 210, 'dot');
          global.NaiwaWorld.spawnFloatingText(player.x, player.y - 46, '⚡ 极速清弹！', '#38BDF8', true);
        }
      }
    }

    if (opt.source === 'active') {
      recalcStats(true);
    }

    if (global.NaiwaWorld) {
      global.NaiwaWorld.spawnRing(player.x, player.y, reachedMax ? 165 : 130, reachedMax ? '#FACC15' : '#38BDF8', reachedMax ? 6 : 5, reachedMax ? 0.45 : 0.35);
      global.NaiwaWorld.spawnFloatingText(
        player.x,
        player.y - 26,
        reachedMax ? ('★ ' + opt.name + ' MAX!') : (opt.name + ' UP!'),
        reachedMax ? '#FDE047' : '#FFE066',
        true
      );
    }

    levelUpState.pendingCount = Math.max(0, levelUpState.pendingCount - 1);
    if (levelUpState.pendingCount > 0) {
      openLevelUpModal();
    } else {
      levelUpState.open = false;
      if (dom.levelUpModal) dom.levelUpModal.classList.add('hidden');
      if (onLevelUpCloseCb) onLevelUpCloseCb();
    }
  }

  /* ========================================================================
     5. HUD 技能槽与构筑总览同步
     ======================================================================== */
  function updateHudSlots() {
    if (!player) return;
    var cfg = getCfg();
    var aMap = cfg.ACTIVE_SKILL_MAP || {};
    var pMap = cfg.PASSIVE_SKILL_MAP || {};

    if (dom.hudActiveSkills) {
      var maxAct = (cfg.PLAYER && cfg.PLAYER.maxActiveSkills) || 6;
      var html = '';
      for (var i = 0; i < maxAct; i++) {
        var id = player.activeOrder[i];
        if (id && aMap[id]) {
          var def = aMap[id];
          var lv = player.activeSkills[id] || 1;
          var aMax = getSkillMaxLevel(def, false);
          var maxed = lv >= aMax;
          html += '<div class="skill-slot' + (maxed ? ' maxed skill-slot-max' : '') + '"' +
            (maxed ? ' data-maxed="true"' : '') +
            ' title="' + escapeHtml(def.name + ' LV.' + lv + (maxed ? ' (MAX)' : '')) + '">' +
            escapeHtml(def.icon) +
            '<span class="skill-lv-tag">' + (maxed ? 'MAX' : lv) + '</span></div>';
        } else {
          html += '<div class="skill-slot empty"></div>';
        }
      }
      dom.hudActiveSkills.innerHTML = html;
    }

    if (dom.hudPassiveSkills) {
      var pHtml = '';
      for (var j = 0; j < player.passiveOrder.length; j++) {
        var pid = player.passiveOrder[j];
        var pDef = pMap[pid];
        if (!pDef) continue;
        var pLv = player.passiveSkills[pid] || 1;
        var pMaxLv = getSkillMaxLevel(pDef, true);
        var pMax = pLv >= pMaxLv;
        pHtml += '<div class="skill-slot passive' + (pMax ? ' maxed skill-slot-max' : '') + '"' +
          (pMax ? ' data-maxed="true"' : '') +
          ' title="' + escapeHtml(pDef.name + ' LV.' + pLv + (pMax ? ' (MAX)' : '')) + '">' +
          escapeHtml(pDef.icon) +
          '<span class="skill-lv-tag">' + (pMax ? 'MAX' : pLv) + '</span></div>';
      }
      for (var r = 0; r < player.relics.length; r++) {
        var rel = player.relics[r];
        var isPink = !!(rel && (rel.pinkFrame || rel.doubled));
        pHtml += '<div class="skill-slot relic' + (isPink ? ' relic-pink' : '') + '"' +
          (isPink ? ' data-pink-frame="true"' : '') +
          ' title="' + escapeHtml(rel.name + '：' + (rel.toastText || rel.desc || '')) + '">' +
          escapeHtml(rel.icon || '✨') + '</div>';
      }
      dom.hudPassiveSkills.innerHTML = pHtml;
    }
  }

  function getBuildTagsHtml() {
    if (!player) return '';
    var cfg = getCfg();
    var aMap = cfg.ACTIVE_SKILL_MAP || {};
    var pMap = cfg.PASSIVE_SKILL_MAP || {};
    var out = '';

    for (var i = 0; i < player.activeOrder.length; i++) {
      var aid = player.activeOrder[i];
      var ad = aMap[aid];
      if (!ad) continue;
      var aLv = player.activeSkills[aid] || 1;
      var aMaxed = aLv >= getSkillMaxLevel(ad, false);
      out += '<span class="build-tag' + (aMaxed ? ' maxed' : '') + '">' + escapeHtml(ad.icon + ' ' + ad.name + ' ' + (aMaxed ? ('MAX(LV.' + aLv + ')') : ('LV.' + aLv))) + '</span>';
    }
    for (var j = 0; j < player.passiveOrder.length; j++) {
      var pid = player.passiveOrder[j];
      var pd = pMap[pid];
      if (!pd) continue;
      var pLv = player.passiveSkills[pid] || 1;
      var pMaxed = pLv >= getSkillMaxLevel(pd, true);
      out += '<span class="build-tag' + (pMaxed ? ' maxed' : '') + '">' + escapeHtml(pd.icon + ' ' + pd.name + ' ' + (pMaxed ? ('MAX(LV.' + pLv + ')') : ('LV.' + pLv))) + '</span>';
    }
    for (var r = 0; r < player.relics.length; r++) {
      var rel = player.relics[r];
      var isPink = !!(rel && (rel.pinkFrame || rel.doubled));
      out += '<span class="build-tag relic-tag' + (isPink ? ' relic-pink' : '') + '">' + escapeHtml((rel.icon || '✨') + ' ' + rel.name) + '</span>';
    }
    return out;
  }

  /* ========================================================================
     6. 战斗辅助：目标检索与伤害暴击结算
     ======================================================================== */
  function findNearestEnemy(enemies, x, y, maxDist, excludeSet) {
    var best = null;
    var bestD2 = (maxDist || 900) * (maxDist || 900);
    var peacefulMaxD2 = 220 * 220; // 未惊扰的沉睡终极 Boss 与和平驻守彩蛋仅在极近距离才允许自动锁敌，防止屏幕外误开怪
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead) continue;
      if (excludeSet && excludeSet[e.uid]) continue;
      var dx = e.x - x;
      var dy = e.y - y;
      var d2 = dx * dx + dy * dy;
      if ((e.isSleepingFinal || (e.bossCategory === 'easter' && e.peaceful)) && d2 > peacefulMaxD2) {
        continue;
      }
      if (d2 < bestD2) {
        bestD2 = d2;
        best = e;
      }
    }
    return best;
  }

  function isSheepEnemy(enemy) {
    if (!enemy) return false;
    return enemy.id === 'sheep' ||
      enemy.typeId === 'sheep' ||
      enemy.kind === 'sheep' ||
      (enemy.cfg && enemy.cfg.id === 'sheep');
  }

  function isSheepHornShieldFrontHit(enemy, srcX, srcY) {
    if (!enemy) return false;
    if (!(isSheepEnemy(enemy) || (enemy.bossCategory === 'final' && (enemy.hornShieldTimer || 0) > 0))) return false;
    if (!((enemy.hornShieldTimer || 0) > 0)) return false;
    var ax = srcX != null ? srcX : (player ? player.x : enemy.x);
    var ay = srcY != null ? srcY : (player ? player.y : enemy.y);
    var atkAngle = Math.atan2(ay - enemy.y, ax - enemy.x);
    var diff = Math.abs(Math.atan2(
      Math.sin(atkAngle - (enemy.shieldAngle || 0)),
      Math.cos(atkAngle - (enemy.shieldAngle || 0))
    ));
    return diff <= 1.047;
  }

  function triggerSheepAbsorbFeedback(enemy, srcX, srcY, W) {
    if (!enemy) return;
    enemy.sheepAbsorbFlashTimer = 0.24;
    if (!W) return;
    var ax = srcX != null ? srcX : enemy.x;
    var ay = srcY != null ? srcY : enemy.y;
    var impAng = Math.atan2(ay - enemy.y, ax - enemy.x);
    var rad = enemy.radius || 34;
    var impX = enemy.x + Math.cos(impAng) * rad;
    var impY = enemy.y + Math.sin(impAng) * rad;
    if (W.spawnBurst) W.spawnBurst(impX, impY, 6, '#BAE6FD', 165, 'dot');
    if (W.spawnRing) W.spawnRing(impX, impY, 26, '#E0F2FE', 2.5, 0.20);
    if (W.spawnFloatingText) W.spawnFloatingText(impX, impY - 12, '🛡️吸收', '#E0F2FE', false);
  }

  function estimateMitigatedDamage(target, baseDmg, srcX, srcY) {
    if (!target) return baseDmg;
    var est = baseDmg;
    if ((target.hornShieldTimer || 0) > 0) {
      var ax = srcX != null ? srcX : (player ? player.x : target.x);
      var ay = srcY != null ? srcY : (player ? player.y : target.y);
      var atkAngle = Math.atan2(ay - target.y, ax - target.x);
      var diff = Math.abs(Math.atan2(Math.sin(atkAngle - (target.shieldAngle || 0)), Math.cos(atkAngle - (target.shieldAngle || 0))));
      if (diff <= 1.047) {
        var red = (target.cfg && target.cfg.shieldReduction != null) ? target.cfg.shieldReduction : 0.92;
        est = Math.max(1, Math.round(est * (1 - red)));
      } else if (target.typeId === 'sheep') {
        est = Math.round(est * 1.20);
      }
    }
    var isDashMitigated = !!(
      (target.sprintDrTimer || 0) > 0 ||
      target.dashDamageReduce ||
      (target.typeId === 'horse' && ((target.horseSprintTimer || 0) > 0 || target.state === 'charge' || target.state === 'dash')) ||
      (target.bossCategory === 'final' && (target.state === 'palm_dash' || target.state === 'belly_bounce' || target.trueHorseDash))
    );
    if (isDashMitigated) {
      var dashRed = typeof target.sprintDamageReduction === 'number'
        ? target.sprintDamageReduction
        : (typeof target.dashDamageReduce === 'number'
          ? target.dashDamageReduce
          : ((target.cfg && typeof target.cfg.sprintDamageReduction === 'number') ? target.cfg.sprintDamageReduction : 0.90));
      est = Math.max(1, Math.round(est * (1 - dashRed)));
    }
    if (target.typeId === 'rat' && target._naishuRage && target._naishuRage.active && target._naishuRage.dr > 0) {
      var ratDr = Math.min(0.95, target._naishuRage.dr);
      est = Math.max(1, Math.round(est * (1 - ratDr)));
    }
    return est;
  }

  function dealDamage(enemy, rawDamage, opts, callbacks) {
    if (!enemy || enemy.dead) return;
    var hpTarget = ((enemy.isNaichongSegment || enemy.isNaichongSegmentProxy) && enemy.parentNaichong)
      ? enemy.parentNaichong
      : enemy;
    if (!hpTarget || hpTarget.dead) return;

    // 奶虫 14 节按技能分槽防多段保护：前置到暴击 Roll 之前去重（无敌反伤冲锋期放行以正常触发 0.32s ICD 反伤）
    var segSkillId = (opts && opts.skillId) ? String(opts.skillId) : 'generic';
    var segChecked = false;
    if (hpTarget.bossCategory === 'naichong') {
      if (hpTarget.burrowState === 'underground') return;
      if (!hpTarget.naichongInvulnReflect) {
        if (hpTarget.invulnerable) return;
        var segWin = (hpTarget.cfg && hpTarget.cfg.multiSegmentWindow != null) ? hpTarget.cfg.multiSegmentWindow : 0.075;
        var nowT = typeof skillState.simTime === 'number' ? skillState.simTime : 0;
        if (!hpTarget._segHitCooldowns) hpTarget._segHitCooldowns = {};
        var lastSegT = hpTarget._segHitCooldowns[segSkillId];
        if (lastSegT != null && (nowT - lastSegT) < segWin) {
          return;
        }
        hpTarget._segHitCooldowns[segSkillId] = nowT;
        segChecked = true;
      }
    }

    var isCrit = Math.random() < player.critChance;
    var dmg = Math.max(1, Math.round(rawDamage * player.damageMult * (isCrit ? player.critMult : 1)));

    var kbX = 0;
    var kbY = 0;
    var srcX = (opts && opts.originX != null) ? opts.originX : player.x;
    var srcY = (opts && opts.originY != null) ? opts.originY : player.y;
    if (opts && opts.knockback) {
      var dx = enemy.x - srcX;
      var dy = enemy.y - srcY;
      var d = Math.hypot(dx, dy) || 1;
      kbX = (dx / d) * opts.knockback;
      kbY = (dy / d) * opts.knockback;
    }

    // 先完成实际扣血（含奶羊正面角盾 92% 减伤 / 背面 120% 增伤、马/奶蛙冲刺 60% 减伤等），再弹出真实扣血飘字
    var hpBefore = (hpTarget && typeof hpTarget.hp === 'number') ? hpTarget.hp : null;
    var wasSleepingFinal = !!enemy.isSleepingFinal;
    if (hpTarget) hpTarget._lastActualDamage = undefined;

    var actualDmg = dmg;
    if (callbacks && callbacks.onDamageEnemy) {
      var cbRet = callbacks.onDamageEnemy(
        enemy,
        dmg,
        isCrit,
        kbX,
        kbY,
        opts && opts.slow ? opts.slow : 0,
        srcX,
        srcY,
        { skillId: segSkillId, segChecked: segChecked }
      );
      if (typeof cbRet === 'number' && isFinite(cbRet)) {
        actualDmg = Math.max(0, Math.round(cbRet));
      } else if (hpTarget && typeof hpTarget._lastActualDamage === 'number' && isFinite(hpTarget._lastActualDamage)) {
        actualDmg = Math.max(0, Math.round(hpTarget._lastActualDamage));
      } else if (hpBefore !== null && hpTarget && typeof hpTarget.hp === 'number') {
        var delta = Math.round(hpBefore - hpTarget.hp);
        if (enemy.isChest) {
          actualDmg = delta > 0 ? dmg : 0;
        } else if (delta > 0) {
          actualDmg = delta;
        } else if (wasSleepingFinal) {
          actualDmg = dmg;
        } else if (delta < 0) {
          // 命中瞬间触发阶段回满血（如二阶段/真形态转换），按减伤公式估算当次真实伤害
          actualDmg = estimateMitigatedDamage(hpTarget, dmg, srcX, srcY);
        } else {
          // delta === 0：目标无敌/钻地/多节短窗去重拦截，不弹假伤害飘字
          actualDmg = 0;
        }
      }
    }

    if (actualDmg <= 0) return;

    if (opts && !enemy.isChest && !hpTarget.dead) {
      var slowImmune = !!(global.NaiwaEnemies && global.NaiwaEnemies.isEnemySlowImmune && global.NaiwaEnemies.isEnemySlowImmune(hpTarget));
      if (!slowImmune) {
        if (typeof opts.thunderSlowFactor === 'number' && isFinite(opts.thunderSlowFactor) &&
            typeof opts.thunderSlowDuration === 'number' && isFinite(opts.thunderSlowDuration) &&
            opts.thunderSlowDuration > 0) {
          var thFactor = Math.max(0.1, Math.min(1, opts.thunderSlowFactor));
          var hasThSlow = (hpTarget.thunderSlowTimer || 0) > 0 &&
            typeof hpTarget.thunderSlowFactor === 'number' && isFinite(hpTarget.thunderSlowFactor);
          hpTarget.thunderSlowFactor = hasThSlow ? Math.min(hpTarget.thunderSlowFactor, thFactor) : thFactor;
          hpTarget.thunderSlowTimer = Math.max(hpTarget.thunderSlowTimer || 0, opts.thunderSlowDuration);
        }
        if (typeof opts.trailSlowFactor === 'number' && isFinite(opts.trailSlowFactor)) {
          var trFactor = Math.max(0.1, Math.min(1, opts.trailSlowFactor));
          var hasTrSlow = (hpTarget.cheeseTrailSlowTimer || 0) > 0 &&
            typeof hpTarget.cheeseTrailSlowFactor === 'number' && isFinite(hpTarget.cheeseTrailSlowFactor);
          hpTarget.cheeseTrailSlowFactor = hasTrSlow ? Math.min(hpTarget.cheeseTrailSlowFactor, trFactor) : trFactor;
          hpTarget.cheeseTrailSlowTimer = Math.max(hpTarget.cheeseTrailSlowTimer || 0, 0.6);
        }
      }
    }

    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;
    var floatColor = isCrit ? '#FACC15' : ((opts && opts.color) || '#FFFFFF');
    if (actualDmg < dmg * 0.55) {
      floatColor = '#CBD5E1';
    } else if (!isCrit && actualDmg > dmg * 1.12) {
      floatColor = '#FDE047';
    }

    if (W) {
      W.spawnFloatingText(
        enemy.x,
        enemy.y - (enemy.radius || 16),
        isCrit ? (actualDmg + '!') : String(actualDmg),
        floatColor,
        isCrit
      );
    }
    if (A) {
      if (isCrit && A.playCrit) A.playCrit();
      else if (A.playHit) A.playHit();
    }
  }

  function getActiveLvCfg(skillId) {
    var lv = player.activeSkills[skillId] || 0;
    if (lv <= 0) return null;
    return getActiveSkillStats(skillId, lv);
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= TWO_PI;
    while (a < -Math.PI) a += TWO_PI;
    return a;
  }

  function triggerAttackAnim(type, duration, angle, color, priority, sweepDir) {
    if (!player) return;
    var dur = duration || 0.24;
    var prio = priority || 1;
    var cur = player.attackAnim;
    if (cur && cur.timer > 0.04 && (cur.priority || 1) > prio) return;
    player.attackAnim = {
      type: type || 'slash',
      timer: dur,
      duration: dur,
      angle: typeof angle === 'number' ? angle : (player.facing < 0 ? Math.PI : 0),
      color: color || '#38BDF8',
      priority: prio,
      sweepDir: sweepDir === -1 ? -1 : 1
    };
  }

  /* ------------------------------------------------------------------------
     主动技能 2 核心执行器：狂风斩击 (gale_slash) 单段挥砍
     - 扇形/半圆近战大范围刀光 + 强力击退 + 自动割草 + 宝箱破坏钩子 + 火柴人挥砍联动
     ------------------------------------------------------------------------ */
  function executeGaleSlash(spec, enemies, elapsedSec, callbacks) {
    if (!player || player.dead) return;
    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;
    var area = player.areaMult;

    var range = spec.range * area;
    var arcRad = (spec.arcDeg * Math.PI) / 180;
    var halfArc = arcRad * 0.5;
    var angle = spec.angle;
    var sweepDir = spec.sweepDir || 1;
    var isFinisher = !!spec.isFinisher;
    var arcDuration = isFinisher ? 0.28 : 0.23;

    // 同步驱动火柴人挥砍联动动作
    triggerAttackAnim(
      'slash',
      Math.max(0.20, arcDuration * 0.95),
      angle,
      isFinisher ? '#FACC15' : '#F43F5E',
      3,
      sweepDir
    );

    // 播放凌厉挥砍破风音效
    if (A) {
      if (A.playSlash) A.playSlash(isFinisher);
      else if (A.playGrassCut) A.playGrassCut();
    }

    // 推入可视化刀光特效
    skillState.slashArcs.push({
      x: player.x,
      y: player.y,
      angle: angle,
      arcRad: arcRad,
      range: range,
      sweepDir: sweepDir,
      timer: arcDuration,
      maxTimer: arcDuration,
      comboIndex: spec.comboIndex || 0,
      isFinisher: isFinisher,
      color: isFinisher ? '#F59E0B' : '#F43F5E',
      edgeColor: isFinisher ? '#FEF08A' : '#FDA4AF',
      coreColor: '#FFFFFF'
    });
    if (skillState.slashArcs.length > 10) {
      skillState.slashArcs.shift();
    }

    // 扇形区域自动割草（沿刀光弧面多点采样，一刀割倒整片高草）
    if (W && spec.cutGrass !== false) {
      var sampleSteps = Math.max(4, Math.ceil(spec.arcDeg / 38));
      var cutR = Math.max(30, range * 0.34);
      W.cutGrassInCircle(
        player.x + Math.cos(angle) * (range * 0.36),
        player.y + Math.sin(angle) * (range * 0.36),
        cutR,
        elapsedSec
      );
      for (var gs = 0; gs <= sampleSteps; gs++) {
        var frac = sampleSteps > 0 ? (gs / sampleSteps) : 0.5;
        var ga = angle - halfArc + frac * arcRad;
        W.cutGrassInCircle(
          player.x + Math.cos(ga) * (range * 0.68),
          player.y + Math.sin(ga) * (range * 0.68),
          cutR * 0.95,
          elapsedSec
        );
      }

      // 预留宝箱近战扇形破坏接口（下一轮 world.js 实装宝箱时无缝联动）
      if (W.damageChestsInArc) {
        var chestDmg = Math.max(1, Math.round(spec.damage * player.damageMult));
        W.damageChestsInArc(player.x, player.y, range, angle, halfArc, chestDmg);
      }
    }

    // 扇形范围内敌人群体命中判定 + 强力击退 + 刀花溅射
    var hitCount = 0;
    for (var ei = 0; ei < enemies.length; ei++) {
      var en = enemies[ei];
      if (!en || en.dead) continue;
      var er = en.radius || 14;
      var dx = en.x - player.x;
      var dy = en.y - player.y;
      var dist = Math.hypot(dx, dy);
      if (dist > range + er) continue;

      var inArc = (dist <= 130 + er); // 近身防空挥保护，免受正反面切角漏判
      if (!inArc) {
        var angDiff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - angle));
        var angularPad = Math.asin(Math.min(1, er / Math.max(1, dist)));
        inArc = angDiff <= (halfArc + angularPad);
      }
      if (!inArc) continue;

      hitCount++;
      dealDamage(en, spec.damage, {
        skillId: 'gale_slash_' + (spec.comboIndex || 0),
        color: isFinisher ? '#FDE047' : '#FDA4AF',
        knockback: en.isBoss ? Math.round(spec.knockback * 0.14) : spec.knockback,
        originX: player.x,
        originY: player.y
      }, callbacks);

      if (W && hitCount <= 6) {
        W.spawnBurst(en.x, en.y, 4, isFinisher ? '#FEF08A' : '#FDA4AF', 165, 'dot');
      }
    }
  }

  /* ========================================================================
     7. 每帧更新：主角移动 + 6 大主动技能 + 重力护盾脉冲 + 自动割草
     ======================================================================== */
  function updatePlayerMovement(dt, movement) {
    var mx = 0;
    var my = 0;

    if (keys.KeyW || keys.ArrowUp || keys.w) my -= 1;
    if (keys.KeyS || keys.ArrowDown || keys.s) my += 1;
    if (keys.KeyA || keys.ArrowLeft || keys.a) mx -= 1;
    if (keys.KeyD || keys.ArrowRight || keys.d) mx += 1;

    if (mx !== 0 || my !== 0) {
      var len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
    } else if (joystick.active && (joystick.vx !== 0 || joystick.vy !== 0)) {
      mx = joystick.vx;
      my = joystick.vy;
    }

    var W = global.NaiwaWorld;
    var grassSlow = (W && W.getPlayerSlowFactor) ? W.getPlayerSlowFactor(player.x, player.y, player.radius) : 1.0;
    if (player.slowPitTimer > 0) {
      player.slowPitTimer = Math.max(0, player.slowPitTimer - dt);
    }
    var pitSlow = player.slowPitTimer > 0 ? (player.slowPitFactor || 0.65) : 1.0;
    var candyTime = Math.min(dt, player.candyTimer || 0);
    var candySpeed = 1;
    if (candyTime > 0) {
      candySpeed += player.candySpeedBoost;
      player.candyTimer = Math.max(0, player.candyTimer - dt);
      player.hp = Math.min(player.maxHp, player.hp + player.maxHp * player.candyHealRate * candyTime);
    }
    var rooted = movement && movement.rooted;
    var statusSlow = movement && movement.slowFactor != null ? movement.slowFactor : 1;
    var spd = rooted ? 0 : player.moveSpeed * Math.min(grassSlow, pitSlow, statusSlow) * candySpeed;
    if (movement && movement.invertMovement) {
      mx = -mx;
      my = -my;
    }

    player.vx = mx * spd;
    player.vy = my * spd;
    if (!rooted) {
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      if (W && W.resolveObstacleCollision) W.resolveObstacleCollision(player, player.radius);
    }

    var moving = Math.hypot(player.vx, player.vy) > 4;
    player.isMoving = moving;
    if (moving) {
      player.aimAngle = Math.atan2(player.vy, player.vx);
    }
    if (!rooted && Math.abs(mx) > 0.08) {
      player.facing = mx < 0 ? -1 : 1;
    }
    if (moving) {
      player.walkPhase += dt * (11.5 * (spd / 215));
    }

    // 状态计时器衰减
    if (player.attackAnim) {
      player.attackAnim.timer -= dt;
      if (player.attackAnim.timer <= 0) {
        player.attackAnim = null;
      }
    }
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.candyBlockTimer > 0) {
      player.candyBlockTimer = Math.max(0, player.candyBlockTimer - dt);
      if (player.candyBlockTimer <= 0) {
        player.candyBlockCharges = 0;
      }
    } else if (player.candyBlockCharges > 0) {
      player.candyBlockCharges = 0;
    }
    if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt);
    if (player.vignetteTimer > 0) {
      player.vignetteTimer = Math.max(0, player.vignetteTimer - dt);
      if (player.vignetteTimer <= 0 && dom.damageVignette) {
        dom.damageVignette.classList.remove('active');
      }
    }

    // 自然回血、奶鸽「圣羽庇护」每 7 秒自动治疗光环与周期免伤护盾充能
    if (player.hp > 0 && player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + player.hpRegen * dt);
    }
    if (player.holyFeatherWaveTimer > 0) {
      player.holyFeatherWaveTimer = Math.max(0, player.holyFeatherWaveTimer - dt);
    }
    if (player.holyFeatherHalo && player.hp > 0) {
      player.holyFeatherTimer -= dt;
      if (player.holyFeatherTimer <= 0) {
        player.holyFeatherTimer = player.holyFeatherInterval || 7.0;
        player.holyFeatherWaveMax = 0.72;
        player.holyFeatherWaveTimer = 0.72;
        var healAmt = Math.max(1, Math.round(player.maxHp * (player.holyFeatherHealPct || 0.038)));
        healPlayer(healAmt);
        if (W) {
          W.spawnRing(player.x, player.y, player.holyFeatherRadius || 90, '#FEF08A', 4, 0.48);
          W.spawnFloatingText(player.x, player.y - 26, '+' + healAmt + ' HP', '#4ADE80', false);
        }
      }
    }
    player.hasShield = false;
    player.shieldReady = false;
  }

  function update(dt, enemies, viewRect, elapsedSec, callbacks) {
    if (!player || player.dead) return;
    var W = global.NaiwaWorld;
    skillState.simTime = (typeof elapsedSec === 'number' && isFinite(elapsedSec))
      ? elapsedSec
      : ((skillState.simTime || 0) + dt);

    updatePlayerMovement(dt, callbacks);

    // 清理过期的单技能命中冷却
    for (var k in skillState.hitCooldowns) {
      if (Object.prototype.hasOwnProperty.call(skillState.hitCooldowns, k)) {
        skillState.hitCooldowns[k] -= dt;
        if (skillState.hitCooldowns[k] <= 0) {
          delete skillState.hitCooldowns[k];
        }
      }
    }

    var area = player.areaMult;
    var cdMult = player.cooldownMult;

    /* ----------------------------------------------------------------------
       主动技能 1：旋转飞剑 (orbit_blade) — 环绕斩击 + 持续割草
       ---------------------------------------------------------------------- */
    var bladeCfg = getActiveLvCfg('orbit_blade');
    skillState.orbitBlades.length = 0;
    if (bladeCfg) {
      var rotSpeed = bladeCfg.rotSpeed / Math.max(0.42, cdMult);
      skillState.orbitAngle = (skillState.orbitAngle + rotSpeed * dt) % TWO_PI;
      var orbitR = bladeCfg.radius * area;
      var bladeSize = bladeCfg.bladeSize * (0.88 + 0.12 * area);

      for (var bi = 0; bi < bladeCfg.count; bi++) {
        var ang = skillState.orbitAngle + (TWO_PI / bladeCfg.count) * bi;
        var bx = player.x + Math.cos(ang) * orbitR;
        var by = player.y + Math.sin(ang) * orbitR;
        skillState.orbitBlades.push({
          x: bx,
          y: by,
          angle: ang,
          orbitRadius: orbitR,
          size: bladeSize
        });

        // 顺便割除飞剑掠过的高草丛
        if (W) W.cutGrassInCircle(bx, by, bladeSize * 0.72, elapsedSec);

        // 敌人命中判定
        var hitR = bladeSize * 0.68;
        for (var ei = 0; ei < enemies.length; ei++) {
          var en = enemies[ei];
          if (!en || en.dead) continue;
          var enRootId = en.rootUid || en.uid;
          var key = 'ob_' + bi + '_' + enRootId;
          if (skillState.hitCooldowns[key]) continue;
          var rr = hitR + (en.radius || 14);
          var dx = en.x - bx;
          var dy = en.y - by;
          if (dx * dx + dy * dy <= rr * rr) {
            skillState.hitCooldowns[key] = 0.28;
            var hitAng = Math.atan2(en.y - player.y, en.x - player.x);
            triggerAttackAnim('slash', 0.20, hitAng, '#7DD3FC', 1);
            dealDamage(en, bladeCfg.damage, {
              skillId: 'orbit_blade_' + bi,
              color: '#7DD3FC',
              knockback: en.isBoss ? 8 : 26,
              originX: player.x,
              originY: player.y
            }, callbacks);
          }
        }
      }
    }

    /* ----------------------------------------------------------------------
       主动技能 2：狂风斩击 (gale_slash) — 大范围近战扇形/半圆连斩 + 强力击退 + 割草
       ---------------------------------------------------------------------- */
    var galeCfg = getActiveLvCfg('gale_slash');
    if (galeCfg) {
      skillState.timers.galeSlash -= dt;
      if (skillState.timers.galeSlash <= 0) {
        skillState.timers.galeSlash = Math.max(0.22, galeCfg.cooldown * cdMult);

        // 优先沿主角面朝方向挥砍；静止时若近身存在目标则自动顺势朝向最近目标
        var slashBaseAngle = typeof player.aimAngle === 'number'
          ? player.aimAngle
          : (player.facing < 0 ? Math.PI : 0);
        if (!player.isMoving) {
          var nearTarget = findNearestEnemy(enemies, player.x, player.y, (galeCfg.range || 120) * area * 1.45);
          if (nearTarget) {
            slashBaseAngle = Math.atan2(nearTarget.y - player.y, nearTarget.x - player.x);
          }
        }

        var totalSlashes = galeCfg.slashes || 1;
        var interval = (galeCfg.slashInterval || 0.12) * Math.max(0.55, cdMult);

        for (var si = 0; si < totalSlashes; si++) {
          var segAngle = slashBaseAngle;
          var segSweep = (si % 2 === 0) ? 1 : -1;
          var rangeScale = 1.0;
          var dmgScale = 1.0;
          var isFinisher = (totalSlashes >= 3 && si === totalSlashes - 1);

          if (totalSlashes === 3) {
            // 3 连斩：正面顺斩 -> 背后反斩 -> 正面强化重斩
            if (si === 1) segAngle = slashBaseAngle + Math.PI;
            if (si === 2) { rangeScale = 1.10; dmgScale = 1.15; }
          } else if (totalSlashes >= 4) {
            // 4~5 连斩：正面 -> 背后 -> 正面重斩 -> 背后巨斩 -> 正面终结巨斩，前后 360° 无死角横扫
            if (si === 1) segAngle = slashBaseAngle + Math.PI;
            if (si === 2) { rangeScale = 1.08; dmgScale = 1.10; }
            if (si === 3) { segAngle = slashBaseAngle + Math.PI; rangeScale = 1.16; dmgScale = 1.22; }
            if (si === 4) { rangeScale = 1.22; dmgScale = 1.30; }
          }

          var slashSpec = {
            delay: si * interval,
            angle: segAngle,
            sweepDir: segSweep,
            range: galeCfg.range * rangeScale,
            arcDeg: isFinisher ? Math.min(260, galeCfg.arcDeg + 24) : galeCfg.arcDeg,
            damage: galeCfg.damage * dmgScale,
            knockback: isFinisher ? galeCfg.knockback * 1.18 : galeCfg.knockback,
            cutGrass: galeCfg.cutGrass !== false,
            comboIndex: si,
            isFinisher: isFinisher
          };

          if (si === 0) {
            executeGaleSlash(slashSpec, enemies, elapsedSec, callbacks);
          } else {
            skillState.slashQueue.push(slashSpec);
          }
        }
      }
    }

    // 处理多段连斩延迟队列（保持紧随主角当前位置挥出）
    for (var sqi = skillState.slashQueue.length - 1; sqi >= 0; sqi--) {
      var queued = skillState.slashQueue[sqi];
      queued.delay -= dt;
      if (queued.delay <= 0) {
        skillState.slashQueue.splice(sqi, 1);
        executeGaleSlash(queued, enemies, elapsedSec, callbacks);
      }
    }

    // 更新近战刀光特效生命周期（微微跟随主角位移保持一体感）
    for (var sai = skillState.slashArcs.length - 1; sai >= 0; sai--) {
      var sa = skillState.slashArcs[sai];
      sa.timer -= dt;
      sa.x = player.x;
      sa.y = player.y;
      if (sa.timer <= 0) {
        skillState.slashArcs.splice(sai, 1);
      }
    }

    /* ----------------------------------------------------------------------
       主动技能 3：炽焰光环 & 烈焰路径 (flame_ring) — 光环灼烧 + 奔跑留火路 + 割草
       ---------------------------------------------------------------------- */
    var flameCfg = getActiveLvCfg('flame_ring');
    if (flameCfg) {
      var fRadius = flameCfg.radius * area;
      skillState.flameRing.active = true;
      skillState.flameRing.radius = fRadius;

      // 移动时脚下留下烈焰路径火团
      if (player.isMoving) {
        skillState.timers.flameTrailDrop -= dt;
        if (skillState.timers.flameTrailDrop <= 0) {
          skillState.timers.flameTrailDrop = 0.22;
          skillState.flameTrails.push({
            x: player.x,
            y: player.y + 6,
            radius: 28 * area,
            damage: flameCfg.damage * 0.85,
            slowFactor: flameCfg.trailSlowFactor,
            timer: 2.1,
            maxTimer: 2.1,
            tickTimer: 0.05
          });
          if (skillState.flameTrails.length > 18) skillState.flameTrails.shift();
        }
      }

      skillState.timers.flameTick -= dt;
      if (skillState.timers.flameTick <= 0) {
        skillState.timers.flameTick = flameCfg.tick * Math.max(0.45, cdMult);
        if (W) W.cutGrassInCircle(player.x, player.y, fRadius * 0.94, elapsedSec);

        var anyFlameHit = false;
        var flameHitAngle = -Math.PI * 0.5;
        for (var fi = 0; fi < enemies.length; fi++) {
          var fe = enemies[fi];
          if (!fe || fe.dead) continue;
          var frr = fRadius + (fe.radius || 14);
          var fdx = fe.x - player.x;
          var fdy = fe.y - player.y;
          if (fdx * fdx + fdy * fdy <= frr * frr) {
            if (!anyFlameHit) {
              flameHitAngle = Math.atan2(fdy, fdx);
            }
            anyFlameHit = true;
            dealDamage(fe, flameCfg.damage, {
              skillId: 'flame_ring',
              color: '#FB923C',
              knockback: fe.isBoss ? 4 : flameCfg.knockback,
              originX: player.x,
              originY: player.y
            }, callbacks);
          }
        }
        if (anyFlameHit) {
          triggerAttackAnim('cast', 0.22, flameHitAngle, '#FB923C', 1);
        }
      }
    } else {
      skillState.flameRing.active = false;
    }

    // 更新烈焰路径余烬
    for (var ti = skillState.flameTrails.length - 1; ti >= 0; ti--) {
      var tr = skillState.flameTrails[ti];
      tr.timer -= dt;
      if (tr.timer <= 0) {
        skillState.flameTrails.splice(ti, 1);
        continue;
      }
      tr.tickTimer -= dt;
      if (tr.tickTimer <= 0) {
        tr.tickTimer = 0.36;
        if (W) W.cutGrassInCircle(tr.x, tr.y, tr.radius, elapsedSec);
        for (var tei = 0; tei < enemies.length; tei++) {
          var ten = enemies[tei];
          if (!ten || ten.dead) continue;
          var ftHitKey = ten.rootUid || ten.uid;
          var ftCdKey = 'ft_' + ftHitKey;
          if (skillState.hitCooldowns[ftCdKey]) continue;
          var trr = tr.radius + (ten.radius || 14);
          var tdx = ten.x - tr.x;
          var tdy = ten.y - tr.y;
          if (tdx * tdx + tdy * tdy <= trr * trr) {
            skillState.hitCooldowns[ftCdKey] = 0.20;
            dealDamage(ten, tr.damage, {
              skillId: 'flame_trail',
              color: '#FDBA74',
              trailSlowFactor: tr.slowFactor
            }, callbacks);
          }
        }
      }
    }

    /* ----------------------------------------------------------------------
       主动技能 4：极寒暴风雪 & 声波反弹球 (blizzard) — 冰暴减速 + 视野弹射声波球 + 割草
       ---------------------------------------------------------------------- */
    var blizCfg = getActiveLvCfg('blizzard');
    if (blizCfg) {
      skillState.timers.blizzard -= dt;
      if (skillState.timers.blizzard <= 0) {
        skillState.timers.blizzard = blizCfg.cooldown * cdMult;
        var blizCastAngle = -Math.PI * 0.5;
        for (var bzi = 0; bzi < blizCfg.count; bzi++) {
          // 优先在视野内敌群附近释放暴风雪
          var targetE = null;
          if (enemies.length > 0) {
            var cand = enemies[Math.floor(Math.random() * enemies.length)];
            if (cand && !cand.dead && Math.hypot(cand.x - player.x, cand.y - player.y) < 520) {
              targetE = cand;
            }
          }
          var angB = Math.random() * TWO_PI;
          var distB = 110 + Math.random() * 140;
          var sx = targetE ? targetE.x : (player.x + Math.cos(angB) * distB);
          var sy = targetE ? targetE.y : (player.y + Math.sin(angB) * distB);
          if (bzi === 0) {
            blizCastAngle = Math.atan2(sy - player.y, sx - player.x);
          }
          skillState.blizzards.push({
            id: nextSkillProjId++,
            slotId: bzi,
            x: sx,
            y: sy,
            radius: blizCfg.radius * area,
            damage: blizCfg.damage,
            slow: blizCfg.slow,
            timer: blizCfg.duration,
            tickTimer: 0.08
          });
          if (skillState.blizzards.length > 12) skillState.blizzards.shift();
        }
        triggerAttackAnim('cast', 0.30, blizCastAngle, '#60A5FA', 2);
      }

      // 同步周期发射 QQ 弹力珍珠（在当前屏幕视野边界内高频弹射并挤压变形）
      skillState.timers.sonicOrb -= dt;
      if (skillState.timers.sonicOrb <= 0) {
        skillState.timers.sonicOrb = Math.max(0.45, blizCfg.cooldown * 0.68 * cdMult);
        var orbCount = Math.min(6, blizCfg.orbCount || Math.ceil(blizCfg.count * 0.85));
        var orbTarget = findNearestEnemy(enemies, player.x, player.y, 680);
        var firstOrbAng = orbTarget
          ? Math.atan2(orbTarget.y - player.y, orbTarget.x - player.x)
          : Math.random() * TWO_PI;
        triggerAttackAnim('throw', 0.22, firstOrbAng, '#D97706', 2);
        for (var oi = 0; oi < orbCount; oi++) {
          var oAng = oi === 0 ? firstOrbAng : (firstOrbAng + (oi * TWO_PI) / orbCount + (Math.random() - 0.5) * 0.35);
          var oSpd = 350 + oi * 22;
          skillState.sonicOrbs.push({
            id: nextSkillProjId++,
            slotId: oi,
            x: player.x,
            y: player.y,
            vx: Math.cos(oAng) * oSpd,
            vy: Math.sin(oAng) * oSpd,
            radius: 13.5 * area,
            damage: (blizCfg.orbDamage || blizCfg.damage * 1.2),
            slow: blizCfg.slow,
            life: 4.3,
            bounces: 6,
            squashTimer: 0,
            squashAngle: oAng,
            hitCd: {}
          });
          if (skillState.sonicOrbs.length > 14) skillState.sonicOrbs.shift();
        }
      }
    }

    // 更新暴风雪漩涡
    for (var bi2 = skillState.blizzards.length - 1; bi2 >= 0; bi2--) {
      var bz = skillState.blizzards[bi2];
      bz.timer -= dt;
      if (bz.timer <= 0) {
        skillState.blizzards.splice(bi2, 1);
        continue;
      }
      bz.tickTimer -= dt;
      if (bz.tickTimer <= 0) {
        bz.tickTimer = 0.42;
        if (W) W.cutGrassInCircle(bz.x, bz.y, bz.radius * 0.9, elapsedSec);
        for (var bei = 0; bei < enemies.length; bei++) {
          var ben = enemies[bei];
          if (!ben || ben.dead) continue;
          var brr = bz.radius + (ben.radius || 14);
          var bdx = ben.x - bz.x;
          var bdy = ben.y - bz.y;
          if (bdx * bdx + bdy * bdy <= brr * brr) {
            dealDamage(ben, bz.damage, { skillId: 'blizzard_vortex_' + (bz.id != null ? bz.id : bi2), color: '#93C5FD', slow: bz.slow }, callbacks);
          }
        }
      }
    }

    // 更新 QQ 弹力珍珠
    for (var si = skillState.sonicOrbs.length - 1; si >= 0; si--) {
      var orb = skillState.sonicOrbs[si];
      orb.life -= dt;
      if (orb.squashTimer > 0) orb.squashTimer = Math.max(0, orb.squashTimer - dt);
      if (orb.life <= 0) {
        skillState.sonicOrbs.splice(si, 1);
        continue;
      }
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;

      // 在当前镜头视野内壁反弹并触发 Q 弹挤压形变
      if (viewRect) {
        var minX = viewRect.x + orb.radius + 10;
        var maxX = viewRect.x + viewRect.w - orb.radius - 10;
        var minY = viewRect.y + orb.radius + 10;
        var maxY = viewRect.y + viewRect.h - orb.radius - 10;
        var bounced = false;
        if (orb.x < minX) { orb.x = minX; orb.vx = Math.abs(orb.vx); bounced = true; }
        else if (orb.x > maxX) { orb.x = maxX; orb.vx = -Math.abs(orb.vx); bounced = true; }
        if (orb.y < minY) { orb.y = minY; orb.vy = Math.abs(orb.vy); bounced = true; }
        else if (orb.y > maxY) { orb.y = maxY; orb.vy = -Math.abs(orb.vy); bounced = true; }
        if (bounced) {
          orb.bounces--;
          orb.squashTimer = 0.22;
          orb.squashAngle = Math.atan2(orb.vy, orb.vx);
          if (W) W.spawnRing(orb.x, orb.y, 44, '#FDE68A', 3, 0.22);
          if (orb.bounces < 0) {
            skillState.sonicOrbs.splice(si, 1);
            continue;
          }
        }
      }

      if (W) W.cutGrassInCircle(orb.x, orb.y, orb.radius * 1.15, elapsedSec);

      for (var hk in orb.hitCd) {
        if (Object.prototype.hasOwnProperty.call(orb.hitCd, hk)) {
          orb.hitCd[hk] -= dt;
          if (orb.hitCd[hk] <= 0) delete orb.hitCd[hk];
        }
      }

      for (var sei = 0; sei < enemies.length; sei++) {
        var sen = enemies[sei];
        if (!sen || sen.dead) continue;
        var senRootId = sen.rootUid || sen.uid;
        if (orb.hitCd[senRootId]) continue;
        var srr = orb.radius + (sen.radius || 14);
        var sdx = sen.x - orb.x;
        var sdy = sen.y - orb.y;
        if (sdx * sdx + sdy * sdy <= srr * srr) {
          var orbDistToEnemy = Math.hypot(orb.x - sen.x, orb.y - sen.y);
          var orbSrcX = orbDistToEnemy > 4 ? orb.x : (orb.x - orb.vx * dt);
          var orbSrcY = orbDistToEnemy > 4 ? orb.y : (orb.y - orb.vy * dt);
          var orbAbsorbedBySheep = isSheepHornShieldFrontHit(sen, orbSrcX, orbSrcY);
          orb.hitCd[senRootId] = 0.24;
          orb.squashTimer = 0.20;
          orb.squashAngle = Math.atan2(orb.vy, orb.vx);
          dealDamage(sen, orb.damage, {
            skillId: 'blizzard_orb_' + (orb.id != null ? orb.id : si),
            color: '#FDE68A',
            slow: orb.slow,
            knockback: sen.isBoss ? 4 : 22,
            originX: orbSrcX,
            originY: orbSrcY
          }, callbacks);
          if (orbAbsorbedBySheep) {
            triggerSheepAbsorbFeedback(sen, orbSrcX, orbSrcY, W);
            orb.dead = true;
            orb.life = 0;
            skillState.sonicOrbs.splice(si, 1);
            break;
          }
        }
      }
    }

    /* ----------------------------------------------------------------------
       主动技能 5：天罚雷霆 (thunder_strike) — 优先劈击视野内 Boss + 雷爆割草
       ---------------------------------------------------------------------- */
    var thCfg = getActiveLvCfg('thunder_strike');
    if (thCfg) {
      skillState.timers.thunder -= dt;
      if (skillState.timers.thunder <= 0) {
        var visibleBosses = [];
        var visibleBossSeen = {};
        var visibleMinions = [];
        for (var vi = 0; vi < enemies.length; vi++) {
          var ve = enemies[vi];
          if (!ve || ve.dead) continue;
          if (ve.isNaichongSegmentProxy || ve.isNaichongSegment) continue;
          var inRange = viewRect
            ? (ve.x >= viewRect.x - 40 && ve.x <= viewRect.x + viewRect.w + 40 &&
               ve.y >= viewRect.y - 40 && ve.y <= viewRect.y + viewRect.h + 40)
            : (Math.hypot(ve.x - player.x, ve.y - player.y) < 580);
          if (!inRange) continue;
          if (ve.isBoss) {
            var bossKey = ve.rootUid || ve.uid;
            if (!visibleBossSeen[bossKey]) {
              visibleBossSeen[bossKey] = true;
              visibleBosses.push(ve);
            }
          } else {
            visibleMinions.push(ve);
          }
        }

        if (visibleBosses.length > 0 || visibleMinions.length > 0) {
          skillState.timers.thunder = Math.max(0.28, thCfg.cooldown * cdMult);
          // 终极 Boss 优先级最高，其次生肖 Boss，再彩蛋 Boss
          visibleBosses.sort(function (a, b) {
            var pa = (a.bossCategory === 'final' || a.bossCategory === 'naichong') ? 3 : a.bossCategory === 'zodiac' ? 2 : 1;
            var pb = (b.bossCategory === 'final' || b.bossCategory === 'naichong') ? 3 : b.bossCategory === 'zodiac' ? 2 : 1;
            return pb - pa;
          });
          var primaryThTarget = visibleBosses[0] || visibleMinions[0];
          var thAngle = primaryThTarget
            ? Math.atan2(primaryThTarget.y - player.y, primaryThTarget.x - player.x)
            : -Math.PI * 0.5;
          triggerAttackAnim('cast', 0.30, thAngle, '#FACC15', 3);

          if (global.NaiwaAudio && global.NaiwaAudio.playThunder) {
            global.NaiwaAudio.playThunder();
          }

          var aoeR = thCfg.aoeRadius * area;
          for (var st = 0; st < thCfg.strikes; st++) {
            var target = null;
            if (visibleBosses.length > 0 && (st < visibleBosses.length || Math.random() < 0.55)) {
              target = visibleBosses[st % visibleBosses.length];
            } else if (visibleMinions.length > 0) {
              target = visibleMinions[Math.floor(Math.random() * visibleMinions.length)];
            } else {
              target = visibleBosses[0];
            }
            if (!target) continue;

            var lx = target.x + (Math.random() - 0.5) * 18;
            var ly = target.y + (Math.random() - 0.5) * 18;
            skillState.thunderBolts.push({ x: lx, y: ly, radius: aoeR, timer: 0.42, maxTimer: 0.42 });

            if (W) {
              W.cutGrassInCircle(lx, ly, aoeR, elapsedSec);
              W.spawnBurst(lx, ly, 6, '#FEF08A', 150, 'dot');
            }

            for (var te = 0; te < enemies.length; te++) {
              var ene = enemies[te];
              if (!ene || ene.dead) continue;
              var lrr = aoeR + (ene.radius || 14);
              var ldx = ene.x - lx;
              var ldy = ene.y - ly;
              if (ldx * ldx + ldy * ldy <= lrr * lrr) {
                dealDamage(ene, thCfg.damage, {
                  skillId: 'thunder_strike_' + st,
                  color: '#FEF08A',
                  thunderSlowFactor: thCfg.thunderSlowFactor,
                  thunderSlowDuration: thCfg.thunderSlowDuration
                }, callbacks);
              }
            }
          }
        } else {
          skillState.timers.thunder = 0.25;
        }
      }
    }

    for (var lbi = skillState.thunderBolts.length - 1; lbi >= 0; lbi--) {
      skillState.thunderBolts[lbi].timer -= dt;
      if (skillState.thunderBolts[lbi].timer <= 0) {
        skillState.thunderBolts.splice(lbi, 1);
      }
    }

    /* ----------------------------------------------------------------------
       主动技能 6：回旋战斧/大镰刀 (boomerang) — 穿透往返双段割草
       ---------------------------------------------------------------------- */
    var boomCfg = getActiveLvCfg('boomerang');
    if (boomCfg) {
      skillState.timers.boomerang -= dt;
      if (skillState.timers.boomerang <= 0) {
        var bTarget = findNearestEnemy(enemies, player.x, player.y, 700);
        skillState.timers.boomerang = Math.max(0.26, boomCfg.cooldown * cdMult);
        var boomWaveId = nextBoomerangWaveId++;
        if (skillState.projectiles.length === 0) {
          skillState.boomerangWaveHits = {};
        }
        var dirBase = bTarget
          ? Math.atan2(bTarget.y - player.y, bTarget.x - player.x)
          : (player.facing < 0 ? Math.PI : 0);
        triggerAttackAnim('throw', 0.26, dirBase, '#A3E635', 2);
        var bSpread = boomCfg.count > 1 ? 0.24 : 0;

        for (var bci = 0; bci < boomCfg.count; bci++) {
          var bAng = dirBase + (bci - (boomCfg.count - 1) * 0.5) * bSpread;
          skillState.projectiles.push({
            id: nextSkillProjId++,
            waveId: boomWaveId,
            kind: 'boomerang',
            slotId: bci,
            x: player.x,
            y: player.y,
            vx: Math.cos(bAng) * boomCfg.speed,
            vy: Math.sin(bAng) * boomCfg.speed,
            speed: boomCfg.speed,
            damage: boomCfg.damage,
            size: boomCfg.size * area,
            traveled: 0,
            maxDist: boomCfg.maxDist * area,
            returning: false,
            squashTimer: 0,
            life: 4.5,
            hitMap: {}
          });
        }
      }
    }

    /* ----------------------------------------------------------------------
       更新飞行投射物（Q 弹爆打年糕）
       ---------------------------------------------------------------------- */
    for (var pi = skillState.projectiles.length - 1; pi >= 0; pi--) {
      var pr = skillState.projectiles[pi];
      pr.life -= dt;
      if (pr.squashTimer > 0) pr.squashTimer = Math.max(0, pr.squashTimer - dt);
      if (pr.life <= 0) {
        skillState.projectiles.splice(pi, 1);
        continue;
      }

      if (pr.kind === 'boomerang') {
        if (!pr.returning) {
          var step = pr.speed * dt;
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
          pr.traveled += step;
          if (pr.traveled >= pr.maxDist) {
            pr.returning = true;
            pr.squashTimer = 0.16;
            pr.hitMap = {}; // 折返重置命中表，实现双段切割！
          }
        } else {
          var rdx = player.x - pr.x;
          var rdy = player.y - pr.y;
          var rDist = Math.hypot(rdx, rdy) || 1;
          var retSpd = pr.speed * 1.25;
          if (rDist <= retSpd * dt + player.radius + 8) {
            skillState.projectiles.splice(pi, 1);
            continue;
          }
          pr.vx = (rdx / rDist) * retSpd;
          pr.vy = (rdy / rDist) * retSpd;
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
        }

        // Q 弹年糕一路砸倒高草丛
        if (W) W.cutGrassInCircle(pr.x, pr.y, pr.size * 0.95, elapsedSec);

        for (var bei2 = 0; bei2 < enemies.length; bei2++) {
          var ben2 = enemies[bei2];
          if (!ben2 || ben2.dead) continue;
          var ben2RootId = ben2.rootUid || ben2.uid;
          if (pr.hitMap[ben2RootId]) continue;
          var brr2 = pr.size * 0.72 + (ben2.radius || 14);
          var bdx2 = ben2.x - pr.x;
          var bdy2 = ben2.y - pr.y;
          if (bdx2 * bdx2 + bdy2 * bdy2 <= brr2 * brr2) {
            var boomDistToEnemy = Math.hypot(pr.x - ben2.x, pr.y - ben2.y);
            var boomSrcX = boomDistToEnemy > 4 ? pr.x : (pr.x - pr.vx * dt);
            var boomSrcY = boomDistToEnemy > 4 ? pr.y : (pr.y - pr.vy * dt);
            var boomIsSheep = isSheepEnemy(ben2) || (ben2.bossCategory === 'final' && (ben2.hornShieldTimer || 0) > 0);
            var boomAbsorbedBySheep = isSheepHornShieldFrontHit(ben2, boomSrcX, boomSrcY);
            pr.hitMap[ben2RootId] = true;
            pr.squashTimer = 0.22;
            var boomDmg = pr.damage;
            if (ben2.isBoss && pr.waveId != null) {
              var waveHitKey = pr.waveId + '_' + (pr.returning ? 'r' : 'o') + '_' + ben2RootId;
              var curWaveHits = (skillState.boomerangWaveHits[waveHitKey] || 0) + 1;
              skillState.boomerangWaveHits[waveHitKey] = curWaveHits;
              if (curWaveHits >= 3) {
                boomDmg = pr.damage * 0.35;
              }
            }
            if (W && !boomAbsorbedBySheep) W.spawnBurst(ben2.x, ben2.y, 4, '#FEF08A', 135, 'dot');
            dealDamage(ben2, boomDmg, {
              skillId: 'boomerang_' + (pr.id != null ? pr.id : pi) + (pr.returning ? '_r' : '_o'),
              color: '#FEF9C3',
              knockback: ben2.isBoss ? 6 : 26,
              originX: boomIsSheep ? boomSrcX : player.x,
              originY: boomIsSheep ? boomSrcY : player.y
            }, callbacks);
            if (boomAbsorbedBySheep) {
              triggerSheepAbsorbFeedback(ben2, boomSrcX, boomSrcY, W);
              pr.dead = true;
              pr.life = 0;
              skillState.projectiles.splice(pi, 1);
              break;
            }
          }
        }
      }
    }
  }

  /* ========================================================================
     8. 补充技能特效渲染（离屏贴图缓存：滚烫芝士泡足迹 & QQ 弹力珍珠）
     ======================================================================== */
  var flameTrailSprite = null;
  var sonicOrbSprite = null;

  function getFlameTrailSprite() {
    if (flameTrailSprite) return flameTrailSprite;
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var gctx = c.getContext('2d');
    if (!gctx) return null;
    var g = gctx.createRadialGradient(32, 32, 4, 32, 32, 29);
    g.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
    g.addColorStop(0.48, 'rgba(251, 146, 60, 0.76)');
    g.addColorStop(0.84, 'rgba(234, 88, 12, 0.35)');
    g.addColorStop(1, 'rgba(234, 88, 12, 0)');
    gctx.fillStyle = g;
    gctx.beginPath();
    gctx.arc(32, 32, 29, 0, TWO_PI);
    gctx.fill();

    // 预绘 2 个奶黄芝士泡泡轮廓
    gctx.fillStyle = 'rgba(255, 251, 235, 0.78)';
    gctx.beginPath();
    gctx.arc(24, 25, 4.2, 0, TWO_PI);
    gctx.arc(40, 36, 3.0, 0, TWO_PI);
    gctx.fill();
    flameTrailSprite = c;
    return c;
  }

  function getSonicOrbSprite() {
    if (sonicOrbSprite) return sonicOrbSprite;
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var gctx = c.getContext('2d');
    if (!gctx) return null;

    // 外圈奶茶金糖浆晕光
    var aura = gctx.createRadialGradient(32, 32, 10, 32, 32, 30);
    aura.addColorStop(0, 'rgba(245, 158, 11, 0.52)');
    aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
    gctx.fillStyle = aura;
    gctx.beginPath();
    gctx.arc(32, 32, 30, 0, TWO_PI);
    gctx.fill();

    // 光泽 QQ 黑糖珍珠主体
    var bg = gctx.createRadialGradient(25, 24, 3, 32, 32, 20);
    bg.addColorStop(0, '#92400E');
    bg.addColorStop(0.45, '#451A03');
    bg.addColorStop(1, '#1C0A00');
    gctx.fillStyle = bg;
    gctx.beginPath();
    gctx.arc(32, 32, 19, 0, TWO_PI);
    gctx.fill();

    // 焦糖月牙高光
    gctx.fillStyle = 'rgba(255, 251, 235, 0.88)';
    gctx.beginPath();
    gctx.ellipse(25, 24, 5.2, 3.0, -0.55, 0, TWO_PI);
    gctx.fill();
    gctx.beginPath();
    gctx.arc(39, 39, 1.8, 0, TWO_PI);
    gctx.fill();

    sonicOrbSprite = c;
    return c;
  }

  function renderExtraEffects(ctx, time) {
    // 滚烫芝士泡足迹（复用离屏贴图）
    var flameSpr = getFlameTrailSprite();
    for (var i = 0; i < skillState.flameTrails.length; i++) {
      var tr = skillState.flameTrails[i];
      var alpha = Math.min(1, tr.timer / 0.55);
      var wobble = 0.90 + Math.sin(time * 12 + i * 2.1) * 0.10;
      var rad = tr.radius * wobble;
      ctx.save();
      ctx.globalAlpha = alpha * 0.88;
      if (flameSpr) {
        ctx.drawImage(flameSpr, tr.x - rad, tr.y - rad, rad * 2, rad * 2);
      } else {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.7)';
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, rad, 0, TWO_PI);
        ctx.fill();
      }
      // 冒起 Q 弹小芝士泡
      var bubY = tr.y - ((time * 24 + i * 7) % 14);
      var bubR = 3.2 + Math.sin(time * 10 + i) * 1.1;
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(tr.x + Math.sin(i * 1.9 + time * 4) * rad * 0.42, bubY, Math.max(1.5, bubR), 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // QQ 弹力珍珠（复用离屏贴图 + Q 弹挤压形变）
    var orbSpr = getSonicOrbSprite();
    for (var j = 0; j < skillState.sonicOrbs.length; j++) {
      var orb = skillState.sonicOrbs[j];
      var orbDrawR = orb.radius * 1.55;
      ctx.save();
      ctx.translate(orb.x, orb.y);
      if (orb.squashTimer > 0) {
        var sq = Math.sin((orb.squashTimer / 0.22) * Math.PI) * 0.34;
        ctx.rotate(orb.squashAngle || 0);
        ctx.scale(1 - sq * 0.75, 1 + sq);
        ctx.rotate(-(orb.squashAngle || 0));
      }
      if (orbSpr) {
        ctx.drawImage(orbSpr, -orbDrawR, -orbDrawR, orbDrawR * 2, orbDrawR * 2);
      } else {
        ctx.fillStyle = '#451A03';
        ctx.beginPath();
        ctx.arc(0, 0, orb.radius, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function getPlayer() {
    return player;
  }

  function getSkillVisualState() {
    return skillState;
  }

  function isLevelUpOpen() {
    return levelUpState.open;
  }

  function getAverageWeaponHitDamage() {
    if (!player) return 45;
    var total = 0;
    var count = 0;
    for (var i = 0; i < player.activeOrder.length; i++) {
      var sid = player.activeOrder[i];
      var lvCfg = getActiveLvCfg(sid);
      if (!lvCfg) continue;
      var baseD = lvCfg.orbDamage || lvCfg.damage || 30;
      total += baseD * (player.damageMult || 1);
      count++;
    }
    if (count === 0) return Math.round(45 * (player.damageMult || 1));
    return Math.max(30, Math.round(total / count));
  }

  function triggerMagnetPickupBoost() {
    return false;
  }

  function grantMagnetCandyBlock() {
    if (!player || player.dead) return false;
    var magnetLv = (player.passiveSkills && player.passiveSkills.magnet) || 0;
    var cfg = getCfg();
    var pMap = cfg.PASSIVE_SKILL_MAP || {};
    var maxLv = pMap.magnet ? getSkillMaxLevel(pMap.magnet, true) : 4;
    if (magnetLv >= maxLv && magnetLv >= 4) {
      player.candyBlockCharges = 1;
      player.candyBlockTimer = 1.0;
      player.candyBlockMaxTimer = 1.0;
      var W = global.NaiwaWorld;
      if (W && W.spawnFloatingText) {
        W.spawnFloatingText(player.x, player.y - 28, '🍬 糖衣格挡就绪', '#FDE68A', false);
      }
      return true;
    }
    return false;
  }

  global.NaiwaSkills = {
    reset: reset,
    getPlayer: getPlayer,
    getSkillVisualState: getSkillVisualState,
    isLevelUpOpen: isLevelUpOpen,
    getAverageWeaponHitDamage: getAverageWeaponHitDamage,
    triggerMagnetPickupBoost: triggerMagnetPickupBoost,
    grantMagnetCandyBlock: grantMagnetCandyBlock,
    getSkillMaxLevel: getSkillMaxLevel,
    getActiveSkillStats: getActiveSkillStats,
    getPassiveSkillStats: getPassiveSkillStats,
    isSkillMaxed: isSkillMaxed,
    getSkillSlotStates: getSkillSlotStates,
    healPlayer: healPlayer,
    damagePlayer: damagePlayer,
    takePlayerDamage: damagePlayer,
    recordDamageSource: recordDamageSource,
    resetDeathCause: resetDeathCause,
    getKilledBy: getKilledBy,
    getLastDamageSource: getLastDamageSource,
    formatKillerText: formatKillerText,
    applyRelic: applyRelic,
    grantRelic: grantRelic,
    hasRelic: hasRelic,
    gainExp: gainExp,
    grantFreeUpgrade: grantFreeUpgrade,
    chooseUpgrade: chooseUpgrade,
    rerollUpgrades: rerollUpgrades,
    update: update,
    renderExtraEffects: renderExtraEffects,
    updateHudSlots: updateHudSlots,
    getBuildTagsHtml: getBuildTagsHtml,
    resetJoystick: resetJoystick
  };
})(window);
