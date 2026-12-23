/* ==========================================================================
   《奶蛙的试炼》独立 Canvas 绘制引擎 (js/renderer.js)
   美术规范：
   - 主角：极简黑色线条火柴人（奔跑动画 + 受击闪白 + 手持光刃）
   - 十二生肖 Boss / 5 彩蛋 Boss / 双阶段大笑奶蛙：无生硬黑边的柔和拟 3D 奶黄粘土质感
   严禁 ES Module，统一挂载于 window.NaiwaRenderer
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var trueBattleVignetteCanvas = null;
  var naichongVignetteCanvas = null;
  var smallPoopCanvas = null;
  var smallPoopAirCanvas = null;
  var candyCanvas = null;
  var naichongBarActive = false;

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    var x = Math.max(0, Math.min(1, t));
    var inv = 1 - x;
    return 1 - inv * inv * inv;
  }

  function easeInOutCubic(t) {
    var x = Math.max(0, Math.min(1, t));
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  function drawFrenzyOverlay(ctx, entity, time) {
    if (!entity || (entity.frenzyTimer || 0) <= 0) return;
    var r = entity.radius || 22;
    var pulse = 1 + Math.sin(time * 16 + (entity.uid || 0)) * 0.08;
    ctx.save();
    // 沸腾金红狂暴光环（无 shadowBlur）
    ctx.strokeStyle = 'rgba(255, 68, 40, 0.85)';
    ctx.lineWidth = entity.isBoss ? 3.2 : 2.0;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.72, r * 1.15 * pulse, r * 0.42 * pulse, 0, 0, TWO_PI);
    ctx.stroke();

    ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
    for (var fi = 0; fi < 3; fi++) {
      var ang = time * 4.5 + fi * (TWO_PI / 3);
      var fx = Math.cos(ang) * r * 0.96;
      var fy = -r * 0.1 + Math.sin(ang * 2) * r * 0.45 - ((time * 24 + fi * 11) % 14);
      ctx.beginPath();
      ctx.arc(fx, fy, entity.isBoss ? 3.5 : 2.2, 0, TWO_PI);
      ctx.fill();
    }

    // 头顶小巧「⚡狂暴」标识
    var tagY = -r * 1.24 - (entity.jumpHeight || 0);
    ctx.font = '800 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(24, 12, 14, 0.74)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-24, tagY - 8, 48, 16, 8);
    else ctx.rect(-24, tagY - 8, 48, 16);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.fillText('⚡狂暴', 0, tagY);
    ctx.restore();
  }

  function resolveNaishuRageVisual(entity) {
    if (!entity || entity.isAllyDounai) return null;
    var rage = entity._naishuRage;
    if (!rage || typeof rage !== 'object' || !rage.active) return null;

    var rawLevel = Number(rage.level);
    var dr = Math.max(0, Math.min(0.99, Number(rage.dr) || 0));
    var speedMult = Number(rage.speedMult);
    if (!Number.isFinite(speedMult) || speedMult < 1) speedMult = 1;

    var levelFromDr = dr > 0 ? Math.pow(dr / 0.99, 1 / 1.45) : 0;
    var levelFromSpd = speedMult > 1 ? Math.pow(Math.min(1, (speedMult - 1) / 4.2), 1 / 1.35) : 0;
    var level = Number.isFinite(rawLevel) && rawLevel > 0
      ? Math.max(0, Math.min(1, rawLevel))
      : Math.max(levelFromDr, levelFromSpd);

    var cdRatio = 0;
    if (typeof rage.cooldown === 'number' && Number.isFinite(rage.cooldown) && rage.cooldown > 0) {
      var maxCd = (typeof rage.maxCooldown === 'number' && Number.isFinite(rage.maxCooldown) && rage.maxCooldown > 0)
        ? rage.maxCooldown
        : 2.0;
      cdRatio = Math.max(0, Math.min(1, rage.cooldown / maxCd));
    }
    var accelFactor = Math.max(0, Math.min(1, (speedMult - 1) / 4.2));
    var intensity = Math.max(0, Math.min(1, level * 0.72 + dr * 0.18 + accelFactor * 0.10 - cdRatio * 0.35));
    if (intensity <= 0.01 && level <= 0.01 && dr <= 0.01) return null;

    return {
      level: level,
      dr: dr,
      speedMult: speedMult,
      intensity: intensity,
      cooldownFactor: 1 - cdRatio * 0.55
    };
  }

  function drawNaishuRageOverlay(ctx, entity, time) {
    var rageInfo = resolveNaishuRageVisual(entity);
    if (!rageInfo) return;
    var level = rageInfo.level;
    var dr = rageInfo.dr;
    var intensity = rageInfo.intensity;
    var cdScale = rageInfo.cooldownFactor;

    var r = entity.radius || 28;
    var t = typeof time === 'number' ? time : 0;
    var uid = entity.uid || 0;
    var jumpZ = entity.jumpHeight || 0;
    var vx = entity.vx || 0;
    var vy = entity.vy || 0;
    var moveAng = (vx * vx + vy * vy > 16)
      ? Math.atan2(vy, vx)
      : ((entity.facing || 1) < 0 ? Math.PI : 0);
    var freq = (level >= 0.90 ? 22 : (13 + intensity * 7)) * (0.75 + 0.25 * cdScale);
    var pulse = 0.5 + 0.5 * Math.sin(t * freq + uid * 0.9);
    var footY = r * 0.78;

    ctx.save();

    // 1) 低档（level < 0.35）：脚底淡淡的橙黄气旋圈（随减伤与强度微调光环浓度与气旋弧）
    if (level < 0.35) {
      var lowRatio = Math.max(0, Math.min(1, level / 0.35));
      var lowAlpha = Math.max(0.14, (0.30 + lowRatio * 0.22 + dr * 0.14) * cdScale);
      ctx.strokeStyle = 'rgba(251, 146, 60, ' + Math.min(0.85, lowAlpha).toFixed(2) + ')';
      ctx.lineWidth = 1.5 + lowRatio * 0.4 + dr * 0.4;
      ctx.beginPath();
      ctx.ellipse(0, footY, r * (1.05 + lowRatio * 0.04 + pulse * 0.04), r * (0.37 + lowRatio * 0.02), 0, 0, TWO_PI);
      ctx.stroke();

      ctx.lineCap = 'round';
      var arcCount = (level >= 0.18 || dr >= 0.08) ? 2 : 1;
      for (var li = 0; li < arcCount; li++) {
        var la = t * (4.8 + intensity * 2.2) + li * Math.PI + uid;
        ctx.strokeStyle = li === 0
          ? 'rgba(253, 186, 116, ' + Math.min(0.9, lowAlpha + 0.14).toFixed(2) + ')'
          : 'rgba(249, 115, 22, ' + Math.min(0.85, lowAlpha).toFixed(2) + ')';
        ctx.lineWidth = 1.45 + lowRatio * 0.35;
        ctx.beginPath();
        ctx.ellipse(0, footY, r * (1.15 + lowRatio * 0.05), r * (0.42 + lowRatio * 0.02), 0, la, la + 1.05 + lowRatio * 0.25);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // 2) 中高档（0.35 <= level < 0.90）：随减伤/冷却加快程度调整双层环与疾风残影强度
    if (level < 0.90) {
      var midT = (level - 0.35) / 0.55;
      var ringAlpha = Math.max(0.24, (0.56 + midT * 0.18 + dr * 0.12) * cdScale);
      // 脚底脉冲红环（双层呼吸环）
      ctx.strokeStyle = 'rgba(239, 68, 68, ' + Math.min(0.95, ringAlpha + pulse * 0.24 * cdScale).toFixed(2) + ')';
      ctx.lineWidth = 2.2 + midT * 0.5 + dr * 0.5;
      ctx.beginPath();
      ctx.ellipse(0, footY, r * (1.14 + midT * 0.06 + pulse * (0.08 + midT * 0.04)), r * (0.42 + pulse * 0.04), 0, 0, TWO_PI);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(251, 146, 60, ' + Math.min(0.9, (0.42 + midT * 0.26 + dr * 0.10) * cdScale).toFixed(2) + ')';
      ctx.lineWidth = 1.5 + midT * 0.35;
      ctx.beginPath();
      ctx.ellipse(0, footY, r * (1.28 + midT * 0.08 - pulse * 0.06), r * (0.48 + midT * 0.03), 0, 0, TWO_PI);
      ctx.stroke();

      // 周身橙红色高速疾风拖影残像
      ctx.save();
      ctx.translate(0, -jumpZ);
      ctx.rotate(moveAng);
      var ghostCount = (midT >= 0.45 || dr >= 0.35) ? 2 : 1;
      for (var gi = 1; gi <= ghostCount; gi++) {
        var offX = -gi * r * (0.30 + midT * 0.08);
        var gAlpha = Math.max(0.10, ((0.26 - gi * 0.07) + midT * 0.12 + dr * 0.06) * cdScale);
        ctx.fillStyle = 'rgba(249, 115, 22, ' + Math.min(0.75, gAlpha).toFixed(2) + ')';
        ctx.beginPath();
        ctx.ellipse(offX, 0, r * (0.92 - gi * 0.08), r * (0.80 - gi * 0.07), 0, 0, TWO_PI);
        ctx.fill();
      }
      ctx.lineCap = 'round';
      for (var wi = -1; wi <= 1; wi++) {
        var wy = wi * r * 0.56;
        var wLen = r * (1.25 + midT * 0.50 + dr * 0.15 - Math.abs(wi) * 0.22);
        var wakeAlpha = Math.max(0.22, (0.68 + midT * 0.16) * cdScale);
        ctx.strokeStyle = wi === 0
          ? 'rgba(254, 215, 170, ' + Math.min(0.95, wakeAlpha).toFixed(2) + ')'
          : 'rgba(239, 68, 68, ' + Math.min(0.9, wakeAlpha * 0.9).toFixed(2) + ')';
        ctx.lineWidth = (wi === 0 ? 2.2 : 1.7) + midT * 0.35;
        ctx.beginPath();
        ctx.moveTo(-r * 0.25, wy);
        ctx.lineTo(-r * 0.25 - wLen, wy + wi * 2);
        ctx.stroke();
      }
      ctx.restore();

      ctx.restore();
      return;
    }

    // 3) 满阶秒杀档（level >= 0.90）：深红暗紫狂暴电弧 + 3 层极速残影拖尾 + 头顶「⚡狂暴突袭」
    var peakScale = Math.max(0.45, cdScale) * (0.86 + 0.14 * Math.min(1, dr / 0.99));
    // 脚底深红暗紫双重爆发环
    ctx.strokeStyle = 'rgba(220, 38, 38, ' + Math.min(0.98, (0.78 + pulse * 0.16) * peakScale).toFixed(2) + ')';
    ctx.lineWidth = 2.6 + 0.4 * peakScale;
    ctx.beginPath();
    ctx.ellipse(0, footY, r * (1.24 + pulse * 0.12 * peakScale), r * (0.47 + pulse * 0.05), 0, 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(147, 51, 234, ' + Math.min(0.95, (0.68 + pulse * 0.20) * peakScale).toFixed(2) + ')';
    ctx.lineWidth = 1.8 + 0.3 * peakScale;
    ctx.beginPath();
    ctx.ellipse(0, footY, r * (1.42 - pulse * 0.08), r * 0.54, 0, 0, TWO_PI);
    ctx.stroke();

    ctx.save();
    ctx.translate(0, -jumpZ);

    // 3 层极速残影拖尾（逆速度方向层叠渐变椭圆 + 破风锐线）
    ctx.save();
    ctx.rotate(moveAng);
    var trailAlphas = [
      (0.34 * peakScale).toFixed(2),
      (0.26 * peakScale).toFixed(2),
      (0.18 * peakScale).toFixed(2)
    ];
    var trailColors = [
      'rgba(185, 28, 28, ' + trailAlphas[0] + ')',
      'rgba(126, 34, 206, ' + trailAlphas[1] + ')',
      'rgba(88, 28, 135, ' + trailAlphas[2] + ')'
    ];
    for (var ti = 0; ti < 3; ti++) {
      var dist = (ti + 1) * r * (0.34 + 0.03 * peakScale);
      var sc = 0.94 - ti * 0.10;
      ctx.fillStyle = trailColors[ti];
      ctx.beginPath();
      ctx.ellipse(-dist, 0, r * sc * 1.08, r * sc * 0.84, 0, 0, TWO_PI);
      ctx.fill();
    }
    ctx.lineCap = 'round';
    for (var si = -2; si <= 2; si++) {
      var sy = si * r * 0.36;
      var sLen = r * (1.85 + 0.25 * peakScale - Math.abs(si) * 0.24);
      var streakAlpha = Math.min(0.95, (si % 2 === 0 ? 0.82 : 0.76) * peakScale);
      ctx.strokeStyle = si % 2 === 0
        ? 'rgba(248, 113, 113, ' + streakAlpha.toFixed(2) + ')'
        : 'rgba(192, 132, 252, ' + streakAlpha.toFixed(2) + ')';
      ctx.lineWidth = (si === 0 ? 2.6 : 1.8) + 0.2 * peakScale;
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, sy);
      ctx.lineTo(-r * 0.2 - sLen, sy + si * 2.5);
      ctx.stroke();
    }
    ctx.restore();

    // 身躯裹上深红暗紫狂暴电弧（多层渐变光晕 + 锯齿折线电弧，零 shadowBlur）
    var arcGrad = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 1.38);
    arcGrad.addColorStop(0, 'rgba(127, 29, 29, 0.05)');
    arcGrad.addColorStop(0.62, 'rgba(185, 28, 28, ' + Math.min(0.6, (0.24 + pulse * 0.10) * peakScale).toFixed(2) + ')');
    arcGrad.addColorStop(0.88, 'rgba(126, 34, 206, ' + Math.min(0.65, (0.28 + pulse * 0.12) * peakScale).toFixed(2) + ')');
    arcGrad.addColorStop(1, 'rgba(88, 28, 135, 0)');
    ctx.fillStyle = arcGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.38, 0, TWO_PI);
    ctx.fill();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var boltTick = Math.floor(t * (20 + 6 * peakScale) + uid);
    for (var bi = 0; bi < 4; bi++) {
      var baseA = t * (5.5 + 1.5 * peakScale) + bi * (TWO_PI / 4) + uid * 0.6;
      var span = 1.05;
      var segs = 4;
      var isPurple = (bi % 2 === 1);
      var boltAlpha = Math.min(0.98, (isPurple ? 0.88 : 0.90) * peakScale);
      // 外层深红/暗紫电弧光带
      ctx.strokeStyle = isPurple
        ? 'rgba(168, 85, 247, ' + boltAlpha.toFixed(2) + ')'
        : 'rgba(239, 68, 68, ' + boltAlpha.toFixed(2) + ')';
      ctx.lineWidth = 2.8 + 0.4 * peakScale;
      ctx.beginPath();
      for (var k = 0; k <= segs; k++) {
        var frac = k / segs;
        var a = baseA + frac * span;
        var jitter = (k === 0 || k === segs)
          ? 0
          : Math.sin(boltTick * 3.7 + bi * 5.1 + k * 7.3) * r * (0.14 + 0.04 * peakScale);
        var rad = r * 1.06 + jitter;
        var px = Math.cos(a) * rad;
        var py = Math.sin(a) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 内层亮粉红/亮紫电芯
      ctx.strokeStyle = isPurple ? '#F3E8FF' : '#FECACA';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    ctx.restore();

    // 头顶紧凑醒目小标「⚡狂暴突袭」（置于血条上方避免遮挡）
    var tagY = -r * 1.36 - jumpZ - 14;
    ctx.font = '900 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(28, 7, 24, 0.88)';
    ctx.strokeStyle = '#F43F5E';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-34, tagY - 9, 68, 18, 9);
    else ctx.rect(-34, tagY - 9, 68, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FDE047';
    ctx.fillText('⚡狂暴突袭', 0, tagY + 0.5);

    ctx.restore();
  }

  function drawNaichaBuffOverlay(ctx, entity, time) {
    if (!entity || (entity.naichaBuffTimer || 0) <= 0 || entity.isAllyDounai) return;
    var r = entity.radius || 18;
    var t = time || 0;
    var uid = entity.uid || 0;
    var pulse = 0.5 + 0.5 * Math.sin(t * 11 + uid * 0.7);
    var jumpZ = entity.jumpHeight || 0;

    ctx.save();
    // 1) 体表淡淡焦糖红狂暴微光（零 shadowBlur、零每帧渐变分配）
    ctx.fillStyle = 'rgba(234, 88, 12, ' + (0.11 + pulse * 0.08).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(0, -jumpZ * 0.8, r * 1.12, 0, TWO_PI);
    ctx.fill();

    // 脚底淡淡焦糖橙红强化环
    ctx.strokeStyle = 'rgba(249, 115, 22, ' + (0.48 + pulse * 0.30).toFixed(2) + ')';
    ctx.lineWidth = entity.isBoss ? 2.6 : 1.6;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.74, r * (1.06 + pulse * 0.06), r * 0.38, 0, 0, TWO_PI);
    ctx.stroke();

    // 2) 头顶淡淡焦糖红香气微光弧与 2 颗上升暖焦糖小气泡
    ctx.strokeStyle = 'rgba(251, 146, 60, ' + (0.58 + pulse * 0.28).toFixed(2) + ')';
    ctx.lineWidth = entity.isBoss ? 2.4 : 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -jumpZ, r * 1.06, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.stroke();

    for (var bi = 0; bi < 2; bi++) {
      var lift = ((t * 22 + bi * 13 + uid * 3) % (r * 0.85 + 12));
      var bx = Math.sin(t * 4.5 + bi * 3.1 + uid) * r * 0.52;
      var by = -r * 0.55 - jumpZ - lift;
      var bAlpha = Math.max(0.15, 1 - lift / (r * 0.85 + 12));
      ctx.fillStyle = bi === 0
        ? 'rgba(253, 186, 116, ' + (bAlpha * 0.82).toFixed(2) + ')'
        : 'rgba(239, 68, 68, ' + (bAlpha * 0.65).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(bx, by, entity.isBoss ? 3.2 : 2.0, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSprintDrShield(ctx, entity, radius, time) {
    if (!entity || (entity.sprintDrTimer || 0) <= 0) return;
    var r = radius || entity.radius || 46;
    var t = time || 0;
    var jumpZ = entity.jumpHeight || 0;
    var pulse = 0.5 + 0.5 * Math.sin(t * 18);
    var vx = entity.vx || 0;
    var vy = entity.vy || 0;
    var moveAng = (vx * vx + vy * vy > 25)
      ? Math.atan2(vy, vx)
      : ((entity.facing || 1) < 0 ? Math.PI : 0);

    ctx.save();
    ctx.translate(0, -jumpZ);

    // 1) 淡青/金风盾流光底晕（无 shadowBlur）
    var shieldR = r * (1.36 + pulse * 0.06);
    var sg = ctx.createRadialGradient(0, 0, r * 0.32, 0, 0, shieldR);
    sg.addColorStop(0, 'rgba(224, 242, 254, 0.06)');
    sg.addColorStop(0.55, 'rgba(103, 232, 249, ' + (0.20 + pulse * 0.10).toFixed(2) + ')');
    sg.addColorStop(0.84, 'rgba(253, 224, 71, ' + (0.24 + pulse * 0.12).toFixed(2) + ')');
    sg.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, 0, shieldR, 0, TWO_PI);
    ctx.fill();

    // 2) 高速绕身淡青与亮金双层护风流光弧
    ctx.lineCap = 'round';
    var spin = t * 9.5;
    for (var wi = 0; wi < 3; wi++) {
      var wa = spin + wi * (TWO_PI / 3);
      ctx.strokeStyle = wi % 2 === 0
        ? 'rgba(103, 232, 249, ' + (0.78 + pulse * 0.20).toFixed(2) + ')'
        : 'rgba(253, 224, 71, ' + (0.76 + pulse * 0.20).toFixed(2) + ')';
      ctx.lineWidth = Math.max(3.0, r * 0.068);
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.14 + (wi % 2) * 0.09), wa, wa + 1.28);
      ctx.stroke();
    }

    // 3) 迎风破空淡青/金前护弧 + 拖尾风流线
    ctx.save();
    ctx.rotate(moveAng);
    ctx.strokeStyle = 'rgba(224, 249, 255, ' + (0.86 + pulse * 0.12).toFixed(2) + ')';
    ctx.lineWidth = Math.max(3.4, r * 0.075);
    ctx.beginPath();
    ctx.arc(r * 0.12, 0, r * 1.18, -0.82, 0.82);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
    ctx.lineWidth = Math.max(2.2, r * 0.045);
    ctx.beginPath();
    ctx.arc(r * 0.02, 0, r * 1.28, -0.64, 0.64);
    ctx.stroke();

    for (var si = -1; si <= 1; si++) {
      var sy = si * r * 0.62;
      var sLen = r * (1.55 - Math.abs(si) * 0.26);
      ctx.strokeStyle = si === 0 ? 'rgba(254, 240, 138, 0.72)' : 'rgba(103, 232, 249, 0.68)';
      ctx.lineWidth = si === 0 ? 2.8 : 2.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, sy);
      ctx.lineTo(-r * 0.45 - sLen, sy);
      ctx.stroke();
    }
    ctx.restore();

    // 4) 头顶醒目淡青金「🛡️减伤60%」胶囊标
    var tagY = -r * 1.32 - 12;
    ctx.font = '900 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(8, 32, 48, 0.86)';
    ctx.strokeStyle = '#67E8F9';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-34, tagY - 9, 68, 18, 9);
    else ctx.rect(-34, tagY - 9, 68, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FEF08A';
    ctx.fillText('🛡️减伤60%', 0, tagY + 0.5);

    ctx.restore();
  }

  function drawNaichaAromaAura(ctx, boss, time) {
    if (!boss || boss.dead || boss.isAllyDounai) return;
    var t = time || 0;
    var aromaCfg = (boss.cfg && boss.cfg.aromaAura) || {};
    var auraR = aromaCfg.radius || 250;
    var r = boss.radius || 36;
    var pulse = 0.5 + 0.5 * Math.sin(t * 3.8);

    ctx.save();
    // 1) 柔和暖奶白 / 焦糖色地面香气弥漫底晕（零 shadowBlur）
    var ag = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, auraR);
    ag.addColorStop(0, 'rgba(255, 250, 232, ' + (0.20 + pulse * 0.06).toFixed(2) + ')');
    ag.addColorStop(0.45, 'rgba(251, 211, 128, ' + (0.14 + pulse * 0.05).toFixed(2) + ')');
    ag.addColorStop(0.82, 'rgba(217, 119, 6, ' + (0.10 + pulse * 0.04).toFixed(2) + ')');
    ag.addColorStop(1, 'rgba(180, 83, 9, 0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, TWO_PI);
    ctx.fill();

    // 2) 外缘焦糖奶白虚线香气范围边界
    ctx.save();
    ctx.rotate(t * 0.28);
    ctx.strokeStyle = 'rgba(251, 191, 36, ' + (0.36 + pulse * 0.16).toFixed(2) + ')';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([14, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, auraR * 0.98, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 3) 2 层持续向外扩散的暖奶白/焦糖香气波纹圈
    for (var ri = 0; ri < 2; ri++) {
      var rp = (t * 0.46 + ri * 0.5) % 1;
      var rr = r * 0.8 + rp * (auraR - r * 0.8);
      var rAlpha = Math.sin(rp * Math.PI) * 0.54;
      ctx.strokeStyle = ri === 0
        ? 'rgba(255, 248, 220, ' + rAlpha.toFixed(2) + ')'
        : 'rgba(245, 158, 11, ' + (rAlpha * 0.92).toFixed(2) + ')';
      ctx.lineWidth = 2.8 - rp * 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, TWO_PI);
      ctx.stroke();
    }

    // 4) 香气圈内缓慢漂浮上升的暖奶白 & 焦糖小气泡
    for (var bi = 0; bi < 8; bi++) {
      var bp = (t * 0.55 + bi * 0.125) % 1;
      var ang = bi * 0.785 + t * 0.35 + Math.sin(t * 1.8 + bi) * 0.16;
      var dist = r * 1.05 + ((bi * 53) % 100) * 0.01 * (auraR - r * 1.35);
      var bx = Math.cos(ang) * dist;
      var by = Math.sin(ang) * dist - bp * 26;
      var bAlpha = Math.sin(bp * Math.PI) * 0.74;
      var br = 3.0 + (bi % 3) * 1.4;
      ctx.fillStyle = bi % 2 === 0
        ? 'rgba(255, 249, 230, ' + (bAlpha * 0.65).toFixed(2) + ')'
        : 'rgba(251, 191, 36, ' + (bAlpha * 0.55).toFixed(2) + ')';
      ctx.strokeStyle = 'rgba(255, 253, 242, ' + bAlpha.toFixed(2) + ')';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    }

    // 5) 杯口上方轻柔缭绕的暖奶白茶香波纹丝
    ctx.strokeStyle = 'rgba(255, 248, 224, ' + (0.48 + pulse * 0.22).toFixed(2) + ')';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (var si = -1; si <= 1; si += 2) {
      var sx = si * r * 0.28;
      var sy0 = -r * 0.78;
      var sway = Math.sin(t * 4.2 + si) * 5;
      ctx.beginPath();
      ctx.moveTo(sx, sy0);
      ctx.quadraticCurveTo(sx + sway, sy0 - r * 0.42, sx - sway * 0.6, sy0 - r * 0.85);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ========================================================================
     通用粘土渐变与基础形状工具（绝不画生硬黑边）
     ======================================================================== */

  function clayGrad(ctx, cx, cy, r, palette) {
    var p = palette || {
      hi: '#FFF8C9',
      mid: '#FFE169',
      warm: '#F2B232',
      deep: '#CE8116'
    };
    var g = ctx.createRadialGradient(
      cx - r * 0.3, cy - r * 0.32, r * 0.08,
      cx, cy, r
    );
    g.addColorStop(0, p.hi);
    g.addColorStop(0.45, p.mid);
    g.addColorStop(0.82, p.warm);
    g.addColorStop(1, p.deep);
    return g;
  }

  function bellyGrad(ctx, cx, cy, r) {
    var g = ctx.createRadialGradient(
      cx - r * 0.2, cy - r * 0.25, r * 0.08,
      cx, cy, r
    );
    g.addColorStop(0, '#FFFDF5');
    g.addColorStop(0.62, '#FFF1C8');
    g.addColorStop(1, '#EED192');
    return g;
  }

  function redClayGrad(ctx, cx, cy, r) {
    var g = ctx.createRadialGradient(
      cx - r * 0.25, cy - r * 0.25, r * 0.1,
      cx, cy, r
    );
    g.addColorStop(0, '#FF8080');
    g.addColorStop(0.45, '#E53935');
    g.addColorStop(1, '#9A1B1B');
    return g;
  }

  function rageClayGrad(ctx, cx, cy, r) {
    var g = ctx.createRadialGradient(
      cx - r * 0.28, cy - r * 0.3, r * 0.08,
      cx, cy, r
    );
    g.addColorStop(0, '#FFF2A6');
    g.addColorStop(0.42, '#FFC845');
    g.addColorStop(0.76, '#F26B2E');
    g.addColorStop(1, '#B81D38');
    return g;
  }

  function drawGroundShadow(ctx, x, y, rx, ry, alpha) {
    ctx.save();
    ctx.fillStyle = 'rgba(18, 36, 14, ' + (alpha == null ? 0.28 : alpha) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawClayGloss(ctx, x, y, rx, ry, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.fillStyle = 'rgba(255, 255, 240, ' + (alpha == null ? 0.36 : alpha) + ')';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  // 奶家族标志性大眼（柔和豆绿眼圈 + 亮黑瞳孔 + 小高光）
  function drawNaiEye(ctx, x, y, r, lookX, lookY) {
    var lx = (lookX || 0) * r * 0.18;
    var ly = (lookY || 0) * r * 0.18;

    ctx.fillStyle = '#89B07E';
    ctx.beginPath();
    ctx.arc(x, y, r * 1.18, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#181A18';
    ctx.beginPath();
    ctx.arc(x + lx, y + ly, r * 0.78, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.beginPath();
    ctx.arc(x + lx - r * 0.24, y + ly - r * 0.26, r * 0.26, 0, TWO_PI);
    ctx.fill();
  }

  function drawGentleSmile(ctx, x, y, width, depth, lw) {
    ctx.save();
    ctx.strokeStyle = '#7A5226';
    ctx.lineWidth = lw || 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - width * 0.5, y);
    ctx.quadraticCurveTo(x, y + (depth || width * 0.32), x + width * 0.5, y);
    ctx.stroke();
    ctx.restore();
  }

  function drawRoundedCapsule(ctx, x1, y1, x2, y2, radius, fill) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy) || 0.001;
    var angle = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(angle);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, radius, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(len, 0, radius, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function applyHitFlashOverlay(ctx, radius, alpha) {
    if (!alpha || alpha <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.85, alpha) + ')';
    ctx.fillRect(-radius * 2, -radius * 2, radius * 4, radius * 4);
    ctx.restore();
  }

  /* ========================================================================
     1. 草地世界背景与边界栅栏
     ======================================================================== */
  function drawBackground(ctx, camX, camY, viewW, viewH, worldW, worldH, time, scorchedMode) {
    ctx.fillStyle = scorchedMode ? '#4A2C1D' : '#538C3D';
    ctx.fillRect(0, 0, viewW, viewH);

    var tile = 160;
    var startCol = Math.floor(camX / tile) - 1;
    var endCol = Math.ceil((camX + viewW) / tile) + 1;
    var startRow = Math.floor(camY / tile) - 1;
    var endRow = Math.ceil((camY + viewH) / tile) + 1;

    for (var row = startRow; row <= endRow; row++) {
      for (var col = startCol; col <= endCol; col++) {
        var wx = col * tile;
        var wy = row * tile;
        var sx = wx - camX;
        var sy = wy - camY;

        var h = Math.abs((col * 73856093) ^ (row * 19349663)) % 1000;

        if ((row + col) % 2 === 0) {
          ctx.fillStyle = scorchedMode ? 'rgba(92, 52, 26, 0.28)' : 'rgba(98, 162, 68, 0.24)';
          ctx.fillRect(sx, sy, tile, tile);
        }

        if (scorchedMode) {
          // 三阶段焦土裂纹终极擂台（跳过全部细碎草叶与花朵绘制，拉满气场并大幅省帧）
          if (h < 420) {
            ctx.strokeStyle = h % 3 === 0 ? 'rgba(250, 204, 21, 0.20)' : 'rgba(28, 14, 10, 0.42)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            var cx0 = sx + (h % 95) + 25;
            var cy0 = sy + ((h * 7) % 95) + 25;
            ctx.moveTo(cx0, cy0);
            ctx.lineTo(cx0 + 26, cy0 + ((h % 2 === 0) ? 14 : -14));
            ctx.lineTo(cx0 + 48, cy0 + 4);
            ctx.stroke();
          }
        } else {
          if (h < 360) {
            ctx.fillStyle = 'rgba(62, 114, 44, 0.25)';
            ctx.beginPath();
            ctx.ellipse(
              sx + (h % 90) + 35,
              sy + ((h * 7) % 90) + 35,
              26 + (h % 18),
              16 + (h % 12),
              (h % 6) * 0.4,
              0,
              TWO_PI
            );
            ctx.fill();
          }

          // 细碎贴地小草叶
          var gx = sx + ((h * 13) % 120) + 20;
          var gy = sy + ((h * 29) % 120) + 20;
          var sway = Math.sin(time * 2.1 + col * 0.7 + row * 0.5) * 2.2;
          ctx.strokeStyle = 'rgba(34, 72, 26, 0.45)';
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx - 4 + sway, gy - 7);
          ctx.moveTo(gx + 3, gy);
          ctx.lineTo(gx + 6 + sway, gy - 8);
          ctx.stroke();

          // 偶尔点缀一朵迷你奶黄小花
          if (h % 19 === 0) {
            var fx = sx + ((h * 37) % 110) + 25;
            var fy = sy + ((h * 43) % 110) + 25;
            ctx.fillStyle = h % 38 === 0 ? '#FFF3A1' : '#FFFFFF';
            ctx.beginPath();
            ctx.arc(fx, fy, 2.6, 0, TWO_PI);
            ctx.fill();
          }
        }
      }
    }

    // 地图外围深色森林禁区遮罩与警戒边界线
    ctx.save();
    ctx.fillStyle = 'rgba(18, 36, 16, 0.62)';
    if (camX < 0) ctx.fillRect(0, 0, -camX, viewH);
    if (camY < 0) ctx.fillRect(0, 0, viewW, -camY);
    if (camX + viewW > worldW) ctx.fillRect(worldW - camX, 0, camX + viewW - worldW, viewH);
    if (camY + viewH > worldH) ctx.fillRect(0, worldH - camY, viewW, camY + viewH - worldH);

    ctx.strokeStyle = 'rgba(255, 224, 102, 0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 10]);
    ctx.strokeRect(-camX, -camY, worldW, worldH);
    ctx.restore();
  }

  /* ========================================================================
     1.5 终极 Boss 专属领地：「大笑奶蛙领地」（暗金警示地面 + 符文法阵 + 禁地文字）
     ======================================================================== */
  function drawBossTerritory(ctx, territory, camX, camY, viewW, viewH, time, isSleeping) {
    if (!territory) return;
    var tx = territory.x;
    var ty = territory.y;
    var r = territory.radius || 560;
    var outerPad = 140;

    // 视口裁剪：完全不可见时直接跳过
    if (tx + r + outerPad < camX || tx - r - outerPad > camX + viewW ||
        ty + r + outerPad < camY || ty - r - outerPad > camY + viewH) {
      return;
    }

    var sx = tx - camX;
    var sy = ty - camY;
    var pulse = 0.5 + 0.5 * Math.sin(time * 2.6);

    ctx.save();
    ctx.translate(sx, sy);

    // 1) 外围枯黄过渡阴影光环（与四周翠绿草地形成鲜明地貌反差）
    var outerG = ctx.createRadialGradient(0, 0, r * 0.72, 0, 0, r + 96);
    outerG.addColorStop(0, 'rgba(52, 34, 18, 0.92)');
    outerG.addColorStop(0.76, 'rgba(66, 46, 22, 0.72)');
    outerG.addColorStop(0.92, 'rgba(84, 62, 24, 0.30)');
    outerG.addColorStop(1, 'rgba(84, 62, 24, 0)');
    ctx.fillStyle = outerG;
    ctx.beginPath();
    ctx.arc(0, 0, r + 96, 0, TWO_PI);
    ctx.fill();

    // 2) 领地主体：暗金黑曜石祭坛地面
    var floorG = ctx.createRadialGradient(0, -30, r * 0.08, 0, 0, r);
    floorG.addColorStop(0, '#4A3519');
    floorG.addColorStop(0.45, '#382714');
    floorG.addColorStop(0.82, '#281C11');
    floorG.addColorStop(1, '#1E140D');
    ctx.fillStyle = floorG;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TWO_PI);
    ctx.fill();

    // 3) 放射状裂纹与暗金符文同心圆
    ctx.save();
    ctx.strokeStyle = 'rgba(217, 165, 42, 0.16)';
    ctx.lineWidth = 2;
    for (var ray = 0; ray < 12; ray++) {
      var ra = (TWO_PI / 12) * ray;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ra) * (r * 0.28), Math.sin(ra) * (r * 0.28));
      ctx.lineTo(Math.cos(ra) * (r * 0.88), Math.sin(ra) * (r * 0.88));
      ctx.stroke();
    }

    // 中圈慢速旋转暗金符文环
    ctx.save();
    ctx.rotate(time * 0.08);
    ctx.strokeStyle = isSleeping
      ? 'rgba(234, 179, 8, ' + (0.24 + pulse * 0.12) + ')'
      : 'rgba(239, 68, 68, ' + (0.34 + pulse * 0.22) + ')';
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 14, 6, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    // 中心石台（奶蛙王座底座）
    var throneX = territory.bossSpawnOffsetX || 0;
    var throneY = territory.bossSpawnOffsetY != null ? territory.bossSpawnOffsetY : -60;
    var trigR = territory.triggerRadius || 165;
    var throneG = ctx.createRadialGradient(throneX, throneY, 14, throneX, throneY, Math.max(155, trigR));
    throneG.addColorStop(0, 'rgba(250, 204, 21, 0.28)');
    throneG.addColorStop(0.55, 'rgba(180, 120, 20, 0.18)');
    throneG.addColorStop(1, 'rgba(40, 24, 10, 0)');
    ctx.fillStyle = throneG;
    ctx.beginPath();
    ctx.arc(throneX, throneY, Math.max(155, trigR), 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(throneX, throneY, 126, 0, TWO_PI);
    ctx.stroke();

    // 沉睡时在王座四周画出精确的近身唤醒警戒圈（对应 triggerRadius ≈ 165px）
    if (isSleeping) {
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 113, 113, ' + (0.45 + pulse * 0.35) + ')';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = -time * 24;
      ctx.beginPath();
      ctx.arc(throneX, throneY, trigR, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 4) 领地外沿：醒目的暗金/黑红警示斜纹环带
    var bandR = r - 12;
    ctx.save();
    ctx.strokeStyle = 'rgba(24, 16, 10, 0.82)';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.arc(0, 0, bandR, 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = isSleeping
      ? 'rgba(234, 179, 8, 0.72)'
      : 'rgba(239, 68, 68, 0.82)';
    ctx.lineWidth = 12;
    ctx.setLineDash([24, 22]);
    ctx.lineDashOffset = -time * 18;
    ctx.beginPath();
    ctx.arc(0, 0, bandR, 0, TWO_PI);
    ctx.stroke();

    // 外警戒暗红脉冲边框
    ctx.setLineDash([]);
    ctx.strokeStyle = isSleeping
      ? 'rgba(220, 38, 38, ' + (0.48 + pulse * 0.34) + ')'
      : 'rgba(255, 42, 95, ' + (0.68 + pulse * 0.3) + ')';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, r + 3, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    // 5) 领地边缘地面警示文字（西南面向出生点主门 + 正南缘双处清晰可见）
    var labelText = isSleeping ? '⚠️ 奶蛙禁地 · 勿扰' : '☠️ 奶蛙领地 · 终极决战';
    var subText = isSleeping ? '贴近或惊扰沉睡奶蛙将提前开战' : '退无可退 · 唯有死战';
    var signs = [
      { ang: Math.PI * 0.75, dist: r - 56, rot: -Math.PI * 0.25 }, // 西南正门（朝向出生点）
      { ang: Math.PI * 0.50, dist: r - 52, rot: 0 }                // 正南边缘
    ];

    for (var si = 0; si < signs.length; si++) {
      var sg = signs[si];
      ctx.save();
      ctx.translate(Math.cos(sg.ang) * sg.dist, Math.sin(sg.ang) * sg.dist);
      ctx.rotate(sg.rot);

      // 地面警示标牌底板
      ctx.fillStyle = 'rgba(22, 12, 10, 0.74)';
      ctx.strokeStyle = isSleeping
        ? 'rgba(250, 204, 21, ' + (0.65 + pulse * 0.3) + ')'
        : 'rgba(248, 113, 113, ' + (0.75 + pulse * 0.25) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-142, -26, 284, 52, 12);
      else ctx.rect(-142, -26, 284, 52);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillText(labelText, 1.5, -5.5);
      ctx.fillStyle = isSleeping ? '#FDE047' : '#FF6B81';
      ctx.fillText(labelText, 0, -7);

      ctx.font = '700 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgba(254, 226, 226, 0.88)';
      ctx.fillText(subText, 0, 14);
      ctx.restore();
    }

    ctx.restore();

    // 6) 若东北巨洞已进入开裂或开启状态，在领地王座区域叠画塌陷巨洞
    var W = global.NaiwaWorld;
    var burrowObj = (W && typeof W.getNeBurrow === 'function')
      ? W.getNeBurrow()
      : (W && W.neBurrow ? W.neBurrow : null);
    var burrowState = (W && typeof W.getNeBurrowState === 'function')
      ? W.getNeBurrowState()
      : ((burrowObj && burrowObj.state) || (W && W.neBurrowState) || territory.neBurrowState || 'closed');
    if (burrowState === 'cracking' || burrowState === 'open') {
      drawNeBurrow(ctx, {
        x: (burrowObj && burrowObj.x != null) ? burrowObj.x : (territory.bossX != null ? territory.bossX : tx),
        y: (burrowObj && burrowObj.y != null) ? burrowObj.y : (territory.bossY != null ? territory.bossY : ty - 60),
        radius: (burrowObj && burrowObj.radius) || 142,
        state: burrowState
      }, camX, camY, viewW, viewH, time);
    }
  }

  /* ------------------------------------------------------------------------
     1.5 东北角塌陷巨洞绘制（cracking 裂地征兆 / open 暗紫黑金深渊巨洞）
     - 兼容屏幕坐标系（传 camX/camY）与世界坐标系（省略 camX/camY）
     - 严禁 ctx.shadowBlur，全部采用多层渐变与硬朗裂纹路径保证 60 FPS
     ------------------------------------------------------------------------ */
  function drawNeBurrow(ctx, burrow, camX, camY, viewW, viewH, time) {
    if (!burrow) return;
    var bState = burrow.state || 'closed';
    if (bState !== 'cracking' && bState !== 'open') return;

    var bx = burrow.x != null ? burrow.x : 4950;
    var by = burrow.y != null ? burrow.y : 990;
    var r = burrow.radius || 142;
    var useScreen = (camX != null && camY != null);

    if (useScreen && viewW != null && viewH != null) {
      var pad = r + 110;
      if (bx + pad < camX || bx - pad > camX + viewW ||
          by + pad < camY || by - pad > camY + viewH) {
        return;
      }
    }

    var drawX = useScreen ? (bx - camX) : bx;
    var drawY = useScreen ? (by - camY) : by;
    var t = time || 0;
    var pulse = 0.5 + 0.5 * Math.sin(t * 4.4);
    var isOpen = (bState === 'open');

    ctx.save();
    ctx.translate(drawX, drawY);

    // 1) 外圈塌陷焦土与暗紫黑金压迫地气晕
    var auraR = isOpen ? (r * 1.52) : (r * 1.28);
    var auraG = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, auraR);
    if (isOpen) {
      auraG.addColorStop(0, 'rgba(24, 8, 38, 0.92)');
      auraG.addColorStop(0.56, 'rgba(68, 22, 92, 0.52)');
      auraG.addColorStop(0.80, 'rgba(180, 122, 24, ' + (0.24 + pulse * 0.14).toFixed(2) + ')');
      auraG.addColorStop(1, 'rgba(28, 12, 34, 0)');
    } else {
      auraG.addColorStop(0, 'rgba(72, 26, 98, ' + (0.34 + pulse * 0.18).toFixed(2) + ')');
      auraG.addColorStop(0.62, 'rgba(168, 112, 22, ' + (0.22 + pulse * 0.12).toFixed(2) + ')');
      auraG.addColorStop(1, 'rgba(40, 18, 20, 0)');
    }
    ctx.fillStyle = auraG;
    ctx.beginPath();
    ctx.ellipse(0, 0, auraR, auraR * 0.78, 0, 0, TWO_PI);
    ctx.fill();

    // 2) 放射状裂地缝隙（cracking 渗出金紫裂光，open 彻底撕裂扩张）
    var crackCount = isOpen ? 12 : 9;
    for (var ci = 0; ci < crackCount; ci++) {
      var ang = (TWO_PI / crackCount) * ci + ((ci % 2 === 0) ? 0.12 : -0.09);
      var cCos = Math.cos(ang);
      var cSin = Math.sin(ang);
      var innerD = isOpen ? (r * 0.78) : (r * 0.14);
      var midD = r * (isOpen ? (1.12 + (ci % 3) * 0.10) : (0.64 + (ci % 3) * 0.14));
      var outerD = r * (isOpen ? (1.42 + (ci % 2) * 0.16) : (0.98 + (ci % 2) * 0.16));
      var perpX = -cSin * ((ci % 2 === 0 ? 1 : -1) * 14);
      var perpY = cCos * ((ci % 2 === 0 ? 1 : -1) * 14);

      var x0 = cCos * innerD;
      var y0 = cSin * innerD * 0.76;
      var x1 = cCos * midD + perpX;
      var y1 = cSin * midD * 0.76 + perpY;
      var x2 = cCos * outerD - perpX * 0.35;
      var y2 = cSin * outerD * 0.76 - perpY * 0.35;

      // 底层暗裂谷
      ctx.strokeStyle = 'rgba(14, 6, 22, 0.88)';
      ctx.lineWidth = isOpen ? 7.5 : 5.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // 内芯暗金/亮紫渗光
      ctx.strokeStyle = (ci % 2 === 0)
        ? ('rgba(245, 188, 56, ' + (0.48 + pulse * 0.34).toFixed(2) + ')')
        : ('rgba(192, 132, 252, ' + (0.42 + pulse * 0.32).toFixed(2) + ')');
      ctx.lineWidth = isOpen ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    if (isOpen) {
      // 3) 洞口塌陷内壁（黑金石缘 + 深渊暗紫核心）
      var rimG = ctx.createRadialGradient(0, -r * 0.10, r * 0.22, 0, 0, r * 1.06);
      rimG.addColorStop(0, '#07030E');
      rimG.addColorStop(0.54, '#160924');
      rimG.addColorStop(0.78, '#3B1D52');
      rimG.addColorStop(0.91, '#784A1A');
      rimG.addColorStop(1, '#3D2614');
      ctx.fillStyle = rimG;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.04, r * 0.78, 0, 0, TWO_PI);
      ctx.fill();

      // 深邃黑洞内腔
      var pitG = ctx.createRadialGradient(0, r * 0.08, r * 0.06, 0, 0, r * 0.82);
      pitG.addColorStop(0, '#040108');
      pitG.addColorStop(0.68, '#10051C');
      pitG.addColorStop(1, '#26103A');
      ctx.fillStyle = pitG;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.04, r * 0.82, r * 0.58, 0, 0, TWO_PI);
      ctx.fill();

      // 洞口内侧两道缓缓上涌的脉冲地气环
      for (var ri = 0; ri < 2; ri++) {
        var ph = (t * 0.55 + ri * 0.5) % 1;
        var ringRx = r * (0.34 + ph * 0.62);
        var ringRy = ringRx * 0.72;
        var ringA = (1 - ph) * 0.48;
        ctx.strokeStyle = ri === 0
          ? ('rgba(234, 179, 8, ' + ringA.toFixed(2) + ')')
          : ('rgba(192, 132, 252, ' + ringA.toFixed(2) + ')');
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, r * (0.06 - ph * 0.14), ringRx, ringRy, 0, 0, TWO_PI);
        ctx.stroke();
      }
    } else {
      // cracking 状态：中央塌陷凹坑与剧烈颤动的暗金紫核心
      var shakeX = Math.sin(t * 36) * 2.5;
      var shakeY = Math.cos(t * 42) * 2.0;
      ctx.fillStyle = 'rgba(22, 8, 34, 0.74)';
      ctx.beginPath();
      ctx.ellipse(shakeX, shakeY, r * 0.44, r * 0.32, 0, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = 'rgba(250, 204, 21, ' + (0.55 + pulse * 0.38).toFixed(2) + ')';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.ellipse(shakeX, shakeY, r * (0.58 + pulse * 0.08), r * (0.43 + pulse * 0.06), 0, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 4) 洞缘翻起的碎石块（无黑边立体块面）
    var rockCount = isOpen ? 14 : 8;
    for (var rk = 0; rk < rockCount; rk++) {
      var ra = (TWO_PI / rockCount) * rk + 0.25;
      var distMult = isOpen ? (0.96 + (rk % 3) * 0.08) : (0.48 + (rk % 3) * 0.14);
      var rx = Math.cos(ra) * r * distMult;
      var ry = Math.sin(ra) * r * distMult * 0.76;
      var rw = isOpen ? (12 + (rk % 4) * 4) : (7 + (rk % 3) * 3);
      var rh = rw * 0.68;

      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(ra * 0.6);
      ctx.fillStyle = (rk % 3 === 0) ? '#3A2418' : ((rk % 3 === 1) ? '#4E311D' : '#2C1A2E');
      ctx.beginPath();
      ctx.ellipse(0, 0, rw, rh, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = 'rgba(245, 198, 92, 0.28)';
      ctx.beginPath();
      ctx.ellipse(-rw * 0.24, -rh * 0.26, rw * 0.42, rh * 0.30, -0.3, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  /* ========================================================================
     2. 场景物体：高草丛 / 树木 / 岩石
     ======================================================================== */
  function drawTallGrass(ctx, g, time) {
    if (g.cut) return;
    var x = g.x;
    var y = g.y;
    var r = g.radius || 22;
    var sway = Math.sin(time * 2.8 + g.phase) * 3.5;

    ctx.save();
    ctx.translate(x, y);

    // 底部草根阴影
    ctx.fillStyle = 'rgba(22, 52, 18, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.25, r * 0.95, r * 0.45, 0, 0, TWO_PI);
    ctx.fill();

    // 多簇摇曳高草叶片
    var blades = [
      { ox: -r * 0.55, h: r * 1.15, tilt: -0.45, c: '#2E6B27' },
      { ox: -r * 0.22, h: r * 1.42, tilt: -0.18, c: '#3C8530' },
      { ox:  r * 0.08, h: r * 1.50, tilt:  0.12, c: '#4DA13B' },
      { ox:  r * 0.38, h: r * 1.28, tilt:  0.34, c: '#35792B' },
      { ox:  r * 0.60, h: r * 1.02, tilt:  0.52, c: '#2C6525' }
    ];

    for (var i = 0; i < blades.length; i++) {
      var b = blades[i];
      var tipX = b.ox + b.tilt * r * 0.55 + sway;
      var tipY = -b.h;
      ctx.fillStyle = b.c;
      ctx.beginPath();
      ctx.moveTo(b.ox - 4.5, 4);
      ctx.quadraticCurveTo(b.ox + sway * 0.4 - 2, -b.h * 0.55, tipX, tipY);
      ctx.quadraticCurveTo(b.ox + sway * 0.4 + 4, -b.h * 0.5, b.ox + 4.5, 4);
      ctx.closePath();
      ctx.fill();
    }

    // 嫩绿草尖高光
    ctx.fillStyle = 'rgba(176, 240, 120, 0.42)';
    ctx.beginPath();
    ctx.arc(sway * 0.6, -r * 0.88, 3.2, 0, TWO_PI);
    ctx.fill();

    ctx.restore();
  }

  function drawTree(ctx, tree, time) {
    var x = tree.x;
    var y = tree.y;
    var r = tree.radius || 32;
    var sway = Math.sin(time * 1.4 + tree.phase) * 1.8;

    ctx.save();
    ctx.translate(x, y);

    // 树冠地面投射阴影
    drawGroundShadow(ctx, 6, r * 0.42, r * 1.15, r * 0.56, 0.34);

    // 树干
    ctx.fillStyle = '#5C3D24';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-r * 0.24, -r * 0.15, r * 0.48, r * 0.72, 5)
      : ctx.rect(-r * 0.24, -r * 0.15, r * 0.48, r * 0.72);
    ctx.fill();

    // 三层冷杉/松树冠（呼应玩法概念图四周苍翠树林）
    var layers = [
      { dy: -r * 0.12, w: r * 1.18, h: r * 0.92, c1: '#235927', c2: '#317532' },
      { dy: -r * 0.62, w: r * 0.95, h: r * 0.85, c1: '#2A6B2D', c2: '#3F8E3D' },
      { dy: -r * 1.12, w: r * 0.68, h: r * 0.76, c1: '#358035', c2: '#55AB4C' }
    ];

    for (var i = 0; i < layers.length; i++) {
      var l = layers[i];
      var g = ctx.createLinearGradient(-l.w * 0.5, l.dy - l.h, l.w * 0.5, l.dy);
      g.addColorStop(0, l.c2);
      g.addColorStop(1, l.c1);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sway * (i + 1) * 0.35, l.dy - l.h);
      ctx.quadraticCurveTo(l.w * 0.52, l.dy - l.h * 0.22, l.w, l.dy);
      ctx.quadraticCurveTo(0, l.dy + l.h * 0.22, -l.w, l.dy);
      ctx.quadraticCurveTo(-l.w * 0.52, l.dy - l.h * 0.22, sway * (i + 1) * 0.35, l.dy - l.h);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function drawRock(ctx, rock) {
    var x = rock.x;
    var y = rock.y;
    var r = rock.radius || 26;

    ctx.save();
    ctx.translate(x, y);

    drawGroundShadow(ctx, 4, r * 0.36, r * 1.05, r * 0.5, 0.32);

    var g = ctx.createRadialGradient(-r * 0.32, -r * 0.38, r * 0.1, 0, 0, r * 1.15);
    g.addColorStop(0, '#B5BCC2');
    g.addColorStop(0.55, '#7D8790');
    g.addColorStop(1, '#4C545C');

    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-r * 0.92, r * 0.25);
    ctx.lineTo(-r * 0.72, -r * 0.42);
    ctx.lineTo(-r * 0.12, -r * 0.74);
    ctx.lineTo(r * 0.62, -r * 0.52);
    ctx.lineTo(r * 0.96, r * 0.12);
    ctx.lineTo(r * 0.55, r * 0.52);
    ctx.lineTo(-r * 0.58, r * 0.54);
    ctx.closePath();
    ctx.fill();

    // 顶部受光切面
    ctx.fillStyle = 'rgba(235, 244, 250, 0.26)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, -r * 0.3);
    ctx.lineTo(-r * 0.1, -r * 0.66);
    ctx.lineTo(r * 0.44, -r * 0.42);
    ctx.lineTo(0, -r * 0.12);
    ctx.closePath();
    ctx.fill();

    // 青苔小斑点
    if (rock.moss) {
      ctx.fillStyle = 'rgba(104, 168, 72, 0.65)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.25, -r * 0.35, r * 0.26, r * 0.13, -0.3, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  // 奶蛙禁地外围古老巨石阵（深玄武岩高耸石柱 + 呼吸暗金/红符文）
  function drawMonolith(ctx, rock, time) {
    var x = rock.x;
    var y = rock.y;
    var r = rock.radius || 36;
    var hs = rock.heightScale || 1.15;
    var h = r * 1.85 * hs;
    var glow = 0.45 + 0.45 * Math.sin((time || 0) * 2.4 + (rock.runePhase || 0));

    ctx.save();
    ctx.translate(x, y);

    // 底部厚重投射阴影
    drawGroundShadow(ctx, 8, r * 0.34, r * 1.12, r * 0.52, 0.42);

    // 底座碎石环
    ctx.fillStyle = '#332C28';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.26, r * 0.92, r * 0.44, 0, 0, TWO_PI);
    ctx.fill();

    // 巨石主柱体（微倾斜古朴玄武岩方碑）
    var g = ctx.createLinearGradient(-r * 0.7, -h, r * 0.7, r * 0.3);
    g.addColorStop(0, '#6B6660');
    g.addColorStop(0.35, '#47423E');
    g.addColorStop(0.8, '#2C2826');
    g.addColorStop(1, '#1E1A18');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-r * 0.66, r * 0.28);
    ctx.lineTo(-r * 0.54, -h * 0.78);
    ctx.lineTo(-r * 0.14, -h);
    ctx.lineTo(r * 0.36, -h * 0.88);
    ctx.lineTo(r * 0.66, r * 0.24);
    ctx.lineTo(r * 0.22, r * 0.44);
    ctx.lineTo(-r * 0.38, r * 0.42);
    ctx.closePath();
    ctx.fill();

    // 左侧受光棱面
    ctx.fillStyle = 'rgba(255, 240, 200, 0.14)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, r * 0.22);
    ctx.lineTo(-r * 0.50, -h * 0.74);
    ctx.lineTo(-r * 0.12, -h * 0.96);
    ctx.lineTo(-r * 0.04, r * 0.34);
    ctx.closePath();
    ctx.fill();

    // 雕刻发光符文（正门两侧石柱泛警示红金双光）
    var runeCol = rock.isGatePillar
      ? 'rgba(248, 113, 113, ' + (0.52 + glow * 0.42) + ')'
      : 'rgba(250, 204, 21, ' + (0.38 + glow * 0.36) + ')';
    ctx.strokeStyle = runeCol;
    ctx.lineWidth = rock.isGatePillar ? 2.6 : 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.68);
    ctx.lineTo(0, -h * 0.12);
    ctx.moveTo(-r * 0.22, -h * 0.52);
    ctx.lineTo(0, -h * 0.68);
    ctx.lineTo(r * 0.22, -h * 0.52);
    ctx.moveTo(-r * 0.18, -h * 0.30);
    ctx.lineTo(r * 0.18, -h * 0.30);
    ctx.stroke();

    // 门柱顶端火焰/暗金警示晶核
    if (rock.isGatePillar) {
      var orbG = ctx.createRadialGradient(0, -h * 0.94, 1, 0, -h * 0.94, r * 0.38);
      orbG.addColorStop(0, 'rgba(254, 240, 138, ' + (0.75 + glow * 0.25) + ')');
      orbG.addColorStop(0.5, 'rgba(239, 68, 68, ' + (0.45 + glow * 0.3) + ')');
      orbG.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = orbG;
      ctx.beginPath();
      ctx.arc(0, -h * 0.94, r * 0.38, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  /* ========================================================================
     2.5 固定探索宝箱（青铜 / 白银 / 黄金三种光泽区分 + 受击晃动 + 血条）
     ======================================================================== */
  var CHEST_PALETTES = {
    bronze: {
      name: '青铜宝箱',
      woodTop: '#A16207',
      woodMid: '#78350F',
      woodDark: '#451A03',
      metalHi: '#FDBA74',
      metalMid: '#CD7F32',
      metalDark: '#7C2D12',
      aura: 'rgba(205, 127, 50, 0.32)',
      sparkle: '#FDE68A',
      barFill: '#F59E0B'
    },
    silver: {
      name: '白银宝箱',
      woodTop: '#64748B',
      woodMid: '#475569',
      woodDark: '#1E293B',
      metalHi: '#F8FAFC',
      metalMid: '#CBD5E1',
      metalDark: '#64748B',
      aura: 'rgba(186, 230, 253, 0.38)',
      sparkle: '#E0F2FE',
      barFill: '#38BDF8'
    },
    gold: {
      name: '黄金宝箱',
      woodTop: '#D97706',
      woodMid: '#B45309',
      woodDark: '#713F12',
      metalHi: '#FEF9C3',
      metalMid: '#FACC15',
      metalDark: '#CA8A04',
      aura: 'rgba(250, 204, 21, 0.46)',
      sparkle: '#FEF08A',
      barFill: '#FACC15'
    }
  };

  function drawChest(ctx, chest, time) {
    if (!chest || chest.opened || chest.dead || chest.active === false) return;
    var tierKey = chest.tierId || (typeof chest.tier === 'string' ? chest.tier : (chest.tier && chest.tier.id)) || 'bronze';
    var pal = CHEST_PALETTES[tierKey] || CHEST_PALETTES.bronze;
    var r = chest.radius || 22;
    var halfW = r * 1.05;
    var boxH = r * 1.18;

    // 受击高频左右晃动与微幅弹跳
    var hitShake = chest.shakeTimer > 0 ? chest.shakeTimer : (chest.hitFlash > 0 ? chest.hitFlash : 0);
    var shakeAmt = Math.min(1, hitShake / 0.16);
    var shakeX = shakeAmt > 0 ? Math.sin(time * 72 + (chest.id || 0)) * 5.2 * shakeAmt : 0;
    var shakeRot = shakeAmt > 0 ? Math.sin(time * 68 + (chest.id || 0)) * 0.14 * shakeAmt : 0;
    var breath = Math.sin(time * 3.0 + (chest.phase || chest.x * 0.01));

    ctx.save();
    ctx.translate(chest.x + shakeX, chest.y);

    // 柔和底层品级光晕
    var auraR = r * (1.58 + breath * 0.10);
    var ag = ctx.createRadialGradient(0, 2, r * 0.25, 0, 2, auraR);
    ag.addColorStop(0, pal.aura);
    ag.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(0, 2, auraR, 0, TWO_PI);
    ctx.fill();

    // 地面柔和投影
    drawGroundShadow(ctx, 0, r * 0.56, halfW * 1.12, r * 0.48, 0.38);

    ctx.save();
    ctx.rotate(shakeRot);
    var squash = 1 + shakeAmt * 0.08;
    ctx.scale(squash, 1 / squash);

    // 1) 箱体底座（带立体垂直渐变，无黑描边）
    var bodyTop = -boxH * 0.18;
    var bodyH = boxH * 0.72;
    var bodyG = ctx.createLinearGradient(0, bodyTop, 0, bodyTop + bodyH);
    bodyG.addColorStop(0, pal.woodTop);
    bodyG.addColorStop(0.55, pal.woodMid);
    bodyG.addColorStop(1, pal.woodDark);
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-halfW, bodyTop, halfW * 2, bodyH, [3, 3, 7, 7]);
    else ctx.rect(-halfW, bodyTop, halfW * 2, bodyH);
    ctx.fill();

    // 2) 圆拱箱盖（上沿高光饱满）
    var lidTop = -boxH * 0.68;
    var lidH = boxH * 0.56;
    var lidG = ctx.createLinearGradient(0, lidTop, 0, lidTop + lidH);
    lidG.addColorStop(0, pal.metalHi);
    lidG.addColorStop(0.24, pal.woodTop);
    lidG.addColorStop(0.82, pal.woodMid);
    lidG.addColorStop(1, pal.woodDark);
    ctx.fillStyle = lidG;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-halfW * 1.04, lidTop, halfW * 2.08, lidH, [10, 10, 4, 4]);
    else ctx.rect(-halfW * 1.04, lidTop, halfW * 2.08, lidH);
    ctx.fill();

    // 3) 金属纵横包边条（区分铜/银/金质感核心）
    var metalG = ctx.createLinearGradient(-halfW, lidTop, halfW, bodyTop + bodyH);
    metalG.addColorStop(0, pal.metalHi);
    metalG.addColorStop(0.48, pal.metalMid);
    metalG.addColorStop(1, pal.metalDark);
    ctx.fillStyle = metalG;

    // 两侧竖向金属束带
    var bandW = Math.max(4.5, r * 0.22);
    ctx.fillRect(-halfW * 0.72, lidTop + 1, bandW, boxH * 1.18);
    ctx.fillRect(halfW * 0.72 - bandW, lidTop + 1, bandW, boxH * 1.18);

    // 中缝横向金属压条
    ctx.fillRect(-halfW * 1.04, bodyTop - 3, halfW * 2.08, 5.5);

    // 4) 中心金属锁扣与钥匙孔
    ctx.fillStyle = pal.metalHi;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-5.8, bodyTop - 6.5, 11.6, 14.5, 3.5);
    else ctx.rect(-5.8, bodyTop - 6.5, 11.6, 14.5);
    ctx.fill();

    ctx.fillStyle = pal.metalDark;
    ctx.beginPath();
    ctx.arc(0, bodyTop - 0.5, 2.3, 0, TWO_PI);
    ctx.fill();
    ctx.fillRect(-1.1, bodyTop + 0.5, 2.2, 4.2);

    // 5) 顶部柔和哑光光泽 + 银/金宝箱动态流光星芒
    drawClayGloss(ctx, -halfW * 0.28, lidTop + lidH * 0.28, halfW * 0.42, lidH * 0.16, -0.06, tierKey === 'gold' ? 0.55 : 0.36);

    if (tierKey === 'gold' || tierKey === 'silver') {
      var spAlpha = Math.max(0, Math.sin(time * (tierKey === 'gold' ? 5.2 : 3.6) + chest.x * 0.03));
      if (spAlpha > 0.15) {
        var sx = halfW * 0.52;
        var sy = lidTop + 2;
        var spR = (tierKey === 'gold' ? 7.5 : 5.5) * spAlpha;
        ctx.save();
        ctx.globalAlpha = spAlpha * 0.92;
        ctx.fillStyle = pal.sparkle;
        ctx.beginPath();
        ctx.moveTo(sx, sy - spR);
        ctx.lineTo(sx + spR * 0.28, sy - spR * 0.28);
        ctx.lineTo(sx + spR, sy);
        ctx.lineTo(sx + spR * 0.28, sy + spR * 0.28);
        ctx.lineTo(sx, sy + spR);
        ctx.lineTo(sx - spR * 0.28, sy + spR * 0.28);
        ctx.lineTo(sx - spR, sy);
        ctx.lineTo(sx - spR * 0.28, sy - spR * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 受击纯白高光闪烁
    if (chest.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.68, chest.hitFlash * 4.5) + ')';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-halfW * 1.04, lidTop, halfW * 2.08, boxH * 1.24, 8);
      else ctx.rect(-halfW * 1.04, lidTop, halfW * 2.08, boxH * 1.24);
      ctx.fill();
    }
    ctx.restore();

    // 6) 头顶品级标签与血条
    var maxHp = Math.max(1, chest.maxHp || 100);
    var curHp = Math.max(0, chest.hp != null ? chest.hp : maxHp);
    var hpRatio = Math.min(1, curHp / maxHp);
    var barW = Math.max(42, r * 2.1);
    var barH = 5.5;
    var barY = -boxH * 0.98;

    // 标签（金/银始终微显，或受击/掉血时高亮）
    ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10, 14, 10, 0.82)';
    ctx.fillText(chest.name || pal.name, 1, barY - 4);
    ctx.fillStyle = pal.metalHi;
    ctx.fillText(chest.name || pal.name, 0, barY - 5);

    // 血条底框与进度
    ctx.fillStyle = 'rgba(10, 14, 12, 0.82)';
    ctx.fillRect(-barW * 0.5 - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = hpRatio > 0.35 ? pal.barFill : '#EF4444';
    ctx.fillRect(-barW * 0.5, barY, barW * hpRatio, barH);

    ctx.restore();
  }

  /* ========================================================================
     3. 极简黑色线条火柴人主角（缩小约 28% 更利落 + attackAnim 技能动作联动）
        支持 player.attackAnim = { type: 'slash'|'throw'|'cast'|'spin', timer, duration, angle, color, sweepDir }
     ======================================================================== */
  function drawPlayerGroundStatus(ctx, player, time) {
    if (player.mudSlowTimer > 0) {
      ctx.fillStyle = 'rgba(75, 39, 24, 0.86)';
      ctx.beginPath();
      ctx.ellipse(0, 14, 26, 9, 0, 0, TWO_PI);
      ctx.fill();
      for (var i = 0; i < 7; i++) {
        var x = (i - 3) * 7;
        var rise = (time * 1.55 + i * 0.37) % 1;
        ctx.fillStyle = i % 2 ? '#A06B48' : '#663D2B';
        ctx.beginPath();
        ctx.arc(x, 18 + Math.sin(i * 2.4) * 3 - rise * 8, 1 + rise * 2, 0, TWO_PI);
        ctx.fill();
      }
    }
    if (player.dragonSlowTimer > 0) {
      ctx.strokeStyle = 'rgba(255, 163, 59, 0.72)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 14, 25 + Math.sin(time * 12) * 2, 9, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.strokeStyle = '#FFE9A5';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    if ((player.naichongPoisonSlowTimer || 0) > 0) {
      var pPulse = 0.5 + 0.5 * Math.sin(time * 10);
      var pRx = 27 + pPulse * 2.4;
      var pRy = 9.5 + pPulse * 0.9;
      ctx.save();
      ctx.fillStyle = 'rgba(74, 222, 128, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 14, pRx, pRy, 0, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = 'rgba(134, 239, 172, ' + (0.68 + pPulse * 0.24).toFixed(2) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 14, pRx, pRy, 0, 0, TWO_PI);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(163, 230, 53, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -time * 18;
      ctx.beginPath();
      ctx.ellipse(0, 14, pRx * 0.78, pRy * 0.78, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);

      for (var pi = 0; pi < 6; pi++) {
        var bProg = (time * 1.35 + pi * 0.17) % 1;
        var bAng = pi * (TWO_PI / 6) + time * 1.1;
        var bx = Math.cos(bAng) * (pRx * 0.74);
        var by = 14 + Math.sin(bAng) * (pRy * 0.72) - bProg * 13;
        var br = (1.6 + (pi % 3) * 0.65) * (1 - bProg * 0.35);
        var bAlpha = Math.sin(bProg * Math.PI) * 0.88;
        ctx.fillStyle = pi % 2 === 0
          ? 'rgba(187, 247, 208, ' + bAlpha.toFixed(2) + ')'
          : 'rgba(74, 222, 128, ' + bAlpha.toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawPlayerControlStatus(ctx, player, time) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (player.mudSlowTimer > 0) {
      ctx.fillStyle = '#4A271B';
      ctx.fillRect(-23, 26, 46, 15);
      ctx.fillStyle = '#FFEDD5';
      ctx.fillText('🟤泥潭', 0, 34);
    }
    if ((player.naichongPoisonSlowTimer || 0) > 0) {
      var poisonTagY = player.mudSlowTimer > 0 ? 52 : 34;
      ctx.fillStyle = 'rgba(10, 40, 24, 0.88)';
      ctx.strokeStyle = '#4ADE80';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-25, poisonTagY - 8, 50, 16, 8);
      else ctx.rect(-25, poisonTagY - 8, 50, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#BBF7D0';
      ctx.fillText('☠️毒缓', 0, poisonTagY + 0.5);
    }
    if (player.rootTimer > 0) {
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (var i = 0; i < 5; i++) {
        var y = -16 + i * 7;
        var sway = Math.sin(time * 9 + i) * 2;
        ctx.moveTo(-17 + sway, y - 6);
        ctx.bezierCurveTo(-7, y + 12, 9, y - 8, 17 + sway, y + 4);
        ctx.moveTo(14 - sway, y - 9);
        ctx.quadraticCurveTo(8, y + 5, -15 - sway, y + 7);
      }
      ctx.strokeStyle = 'rgba(122, 96, 142, 0.72)';
      ctx.lineWidth = 4.4;
      ctx.stroke();
      ctx.strokeStyle = '#FFFCF3';
      ctx.lineWidth = 2.3;
      ctx.stroke();

      var tagY = player.invertControlTimer > 0 ? -71 : -45;
      ctx.fillStyle = '#30263C';
      ctx.fillRect(-24, tagY - 8, 48, 16);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('🕸️禁锢', 0, tagY);
    }
    ctx.restore();
  }

  function drawPlayerCandyBlock(ctx, player, time) {
    if (!player || !(player.candyBlockCharges > 0) || !((player.candyBlockTimer || 0) > 0)) return;
    var t = time || 0;
    var maxT = player.candyBlockMaxTimer || 1.0;
    var frac = Math.max(0, Math.min(1, player.candyBlockTimer / Math.max(0.05, maxT)));
    var isUrgent = player.candyBlockTimer <= 0.30;
    var pulse = isUrgent ? (0.55 + 0.45 * Math.sin(t * 42)) : (0.90 + 0.10 * Math.sin(t * 10));
    var cy = -7;
    var shieldR = 25.5 + (isUrgent ? Math.sin(t * 42) * 1.4 : Math.sin(t * 8) * 0.8);

    ctx.save();

    // 1) 角色脚下极淡的金色圆盘底光（与常规受击闪烁明确区分）
    var footG = ctx.createRadialGradient(0, 13, 2, 0, 13, 24);
    footG.addColorStop(0, 'rgba(254, 240, 138, ' + (0.34 * pulse).toFixed(3) + ')');
    footG.addColorStop(0.55, 'rgba(253, 230, 138, ' + (0.16 * pulse).toFixed(3) + ')');
    footG.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = footG;
    ctx.beginPath();
    ctx.ellipse(0, 13, 24, 9.5, 0, 0, TWO_PI);
    ctx.fill();

    // 2) 糖霜柔光罩径向渐变底晕（零 shadowBlur）
    var domeG = ctx.createRadialGradient(0, cy, shieldR * 0.25, 0, cy, shieldR * 1.16);
    domeG.addColorStop(0, 'rgba(255, 255, 255, ' + (0.04 * pulse).toFixed(3) + ')');
    domeG.addColorStop(0.68, 'rgba(254, 240, 138, ' + (0.14 * pulse).toFixed(3) + ')');
    domeG.addColorStop(0.90, 'rgba(253, 230, 138, ' + (0.32 * pulse).toFixed(3) + ')');
    domeG.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = domeG;
    ctx.beginPath();
    ctx.arc(0, cy, shieldR * 1.16, 0, TWO_PI);
    ctx.fill();

    // 3) 外层柔光糖霜护盾环（#FEF08A / #FDE68A 多层半透明描边）
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.32 * pulse).toFixed(3) + ')';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.arc(0, cy, shieldR, 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(253, 230, 138, ' + (0.86 * pulse).toFixed(3) + ')';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, cy, shieldR, 0, TWO_PI);
    ctx.stroke();

    // 剩余窗口进度金环（清晰反馈 1 秒弹反窗）
    ctx.strokeStyle = 'rgba(250, 204, 21, ' + (0.78 * pulse).toFixed(3) + ')';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, cy, shieldR + 3.2, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * frac);
    ctx.stroke();

    // 4) 内层高亮白金弧段（随 time * 6 旋转）
    var rot = t * 6;
    var innerR = shieldR - 4.0;
    for (var ai = 0; ai < 3; ai++) {
      var a0 = rot + ai * (TWO_PI / 3);
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.88 * pulse).toFixed(3) + ')';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, cy, innerR, a0, a0 + 0.72);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.55 * pulse).toFixed(3) + ')';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, cy, innerR, a0 + 0.06, a0 + 0.66);
      ctx.stroke();
    }

    // 5) 沿盾环均匀环绕旋转的 6 颗小菱形糖晶高光粒（#FFFFFF / #FDE047）
    var orbitRot = t * 3.2;
    for (var ci = 0; ci < 6; ci++) {
      var ca = orbitRot + ci * (TWO_PI / 6);
      var cx = Math.cos(ca) * (shieldR + 0.8);
      var cy2 = cy + Math.sin(ca) * (shieldR + 0.8);
      var cr = (ci % 2 === 0 ? 4.2 : 3.4) * (0.88 + 0.12 * Math.sin(t * 14 + ci));
      ctx.save();
      ctx.translate(cx, cy2);
      ctx.rotate(ca + Math.PI * 0.25);
      ctx.fillStyle = ci % 2 === 0
        ? ('rgba(255, 255, 255, ' + (0.95 * pulse).toFixed(3) + ')')
        : ('rgba(253, 224, 71, ' + (0.92 * pulse).toFixed(3) + ')');
      ctx.beginPath();
      ctx.moveTo(0, -cr);
      ctx.lineTo(cr * 0.62, 0);
      ctx.lineTo(0, cr);
      ctx.lineTo(-cr * 0.62, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawPlayer(ctx, player, time) {
    var x = player.x;
    var y = player.y;
    var moving = !!player.isMoving;
    var facing = player.facing || 1;
    var invuln = player.invulnTimer || 0;
    var hitFlash = player.hitFlash || 0;
    var walk = moving ? (player.walkPhase || time * 13) : 0;

    // 攻击联动动画状态解析
    var atk = player.attackAnim;
    var atkActive = !!(atk && atk.timer > 0);
    var atkType = atkActive ? (atk.type || 'slash') : '';
    var atkDur = atkActive ? Math.max(0.05, atk.duration || 0.24) : 0.24;
    var atkProgress = atkActive ? Math.max(0, Math.min(1, 1 - atk.timer / atkDur)) : 0;
    var atkIntensity = atkActive ? Math.sin(atkProgress * Math.PI) : 0; // 0 -> 1 -> 0 柔和包络
    var atkColor = (atkActive && atk.color) ? atk.color
      : (atkType === 'throw' ? '#F87171' : atkType === 'cast' ? '#FACC15' : '#38BDF8');

    // 若攻击带明确方向角，微调动作朝向
    var actionFacing = facing;
    if (atkActive && typeof atk.angle === 'number' && (atkType === 'throw' || atkType === 'slash')) {
      actionFacing = Math.cos(atk.angle) < -0.05 ? -1 : (Math.cos(atk.angle) > 0.05 ? 1 : facing);
    }

    ctx.save();
    ctx.translate(x, y);

    drawPlayerGroundStatus(ctx, player, time);

    // 奶鸽专属「圣羽庇护」每 7 秒柔和金白圣羽治疗光环
    if ((player.holyFeatherWaveTimer || 0) > 0) {
      var hfMax = player.holyFeatherWaveMax || 0.72;
      var hfProg = 1 - Math.max(0, Math.min(1, player.holyFeatherWaveTimer / hfMax));
      var hfRad = 18 + ((player.holyFeatherRadius || 90) - 18) * hfProg;
      ctx.save();
      ctx.globalAlpha = (1 - hfProg) * 0.78;
      ctx.strokeStyle = '#FEF9C3';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, hfRad, 0, TWO_PI);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      for (var hfi = 0; hfi < 6; hfi++) {
        var hfa = time * 2.4 + (TWO_PI / 6) * hfi;
        ctx.beginPath();
        ctx.ellipse(Math.cos(hfa) * hfRad * 0.85, Math.sin(hfa) * hfRad * 0.85, 5, 2.4, hfa, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 彩蛋 / 奶鸽祝福小徽记环绕微光点（绝不挡视野）
    if (player.candyTimer > 0) {
      ctx.save();
      ctx.fillStyle = '#FFF0B0';
      var direction = Math.atan2(player.vy || 0, player.vx || 0);
      for (var sparkle = 0; sparkle < 5; sparkle++) {
        var trail = (time * 4 + sparkle / 5) % 1;
        var tx = -Math.cos(direction) * trail * 38 + Math.sin(sparkle * 2) * 9;
        var ty = -Math.sin(direction) * trail * 38 - 10 + Math.cos(sparkle * 3) * 7;
        ctx.globalAlpha = 1 - trail;
        ctx.fillRect(tx - 4, ty - 1, 8, 2);
        ctx.fillRect(tx - 1, ty - 4, 2, 8);
      }
      ctx.restore();
    }
    if (player.relics && player.relics.length > 0) {
      ctx.save();
      var rDots = Math.min(6, player.relics.length);
      for (var rdi = 0; rdi < rDots; rdi++) {
        var rda = time * 2.2 + (TWO_PI / rDots) * rdi;
        ctx.fillStyle = rdi % 2 === 0 ? 'rgba(250, 204, 21, 0.82)' : 'rgba(255, 255, 255, 0.78)';
        ctx.beginPath();
        ctx.arc(Math.cos(rda) * 20, 12 + Math.sin(rda) * 7, 2.4, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 无敌帧半透明微闪
    if (invuln > 0 && Math.floor(time * 20) % 2 === 0 && hitFlash <= 0 && !player.victoryLaugh) {
      ctx.globalAlpha = 0.55;
    }

    // 通关胜利专用：主角火柴人丢下武器、原地捧腹仰天/弯腰狂笑动画
    if (player.victoryLaugh) {
      var A = global.NaiwaAudio;
      var amp = (A && A.getFinaleLaughAmplitude) ? A.getFinaleLaughAmplitude() : 0;
      var beat = Math.sin(time * 15);
      var leanBack = Math.sin(time * 5.2); // 正为仰天大笑，负为弯腰捧腹
      var shakeX = Math.sin(time * 28) * (1.8 + amp * 2.4);

      ctx.save();
      ctx.translate(shakeX, 0);
      drawGroundShadow(ctx, 0, 14, 15, 6, 0.36);

      // 脚下欢庆金光环
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 12, 20 + Math.sin(time * 8) * 3, 8, 0, 0, TWO_PI);
      ctx.stroke();

      ctx.save();
      ctx.scale(0.88, 0.88);
      var stomp = Math.abs(beat) * 3.2;
      ctx.strokeStyle = '#111115';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 外八跺脚双腿
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.lineTo(-6, 8);
      ctx.lineTo(-9, 14 - stomp * 0.5);
      ctx.moveTo(0, 1);
      ctx.lineTo(6, 8);
      ctx.lineTo(9, 14 - (3.2 - stomp) * 0.5);
      ctx.stroke();

      // 躯干随捧腹节奏大幅前俯后仰
      var spineTopX = leanBack < 0 ? facing * 5 : -facing * 4;
      var spineTopY = leanBack < 0 ? -10 : -14;
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.quadraticCurveTo(facing * 2.5, -5, spineTopX, spineTopY);
      ctx.stroke();

      // 双手死死抱住肚子高频揉拍
      var bellyX = spineTopX * 0.45 + facing * 3.5;
      var bellyY = -4 + beat * 1.6;
      ctx.beginPath();
      ctx.moveTo(spineTopX, spineTopY + 3);
      ctx.lineTo(spineTopX - facing * 5, -7);
      ctx.lineTo(bellyX - 2, bellyY);
      ctx.moveTo(spineTopX, spineTopY + 3);
      ctx.lineTo(spineTopX + facing * 6, -6);
      ctx.lineTo(bellyX + 3, bellyY + 1);
      ctx.stroke();

      // 笑到颤抖的头 + 月牙笑眼 + 大张哈哈笑嘴
      var headX = spineTopX + (leanBack < 0 ? facing * 2.5 : -facing * 1.5);
      var headY = spineTopY - 7.5;
      ctx.fillStyle = '#111115';
      ctx.beginPath();
      ctx.arc(headX, headY, 7.6, 0, TWO_PI);
      ctx.fill();

      // 弯弯月牙笑眼 & 暗红张开大嘴
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(headX - 4.2, headY - 2.2);
      ctx.quadraticCurveTo(headX - 2.5, headY - 4.0, headX - 1.0, headY - 2.2);
      ctx.moveTo(headX + 1.0, headY - 2.2);
      ctx.quadraticCurveTo(headX + 2.5, headY - 4.0, headX + 4.2, headY - 2.2);
      ctx.stroke();

      var mOpen = 2.6 + amp * 1.5 + Math.abs(beat) * 0.9;
      ctx.fillStyle = '#9E2A2B';
      ctx.beginPath();
      ctx.ellipse(headX + facing * 0.8, headY + 2.2, 4.0, mOpen, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(headX + facing * 0.8 - 2.8, headY + 0.3, 5.6, 1.3);

      ctx.restore();
      ctx.restore();
      ctx.restore();
      return;
    }

    // 整体缩放 0.72（缩小约 28%，手机竖屏观感更利落敏捷）
    ctx.save();
    ctx.scale(0.72, 0.72);

    // 施法 / 释放技能瞬间的脚下微光脉冲环
    if (atkActive) {
      ctx.save();
      var footR = (atkType === 'cast' ? 24 : 17) * (0.55 + atkProgress * 0.65);
      ctx.globalAlpha = Math.max(0, (1 - atkProgress) * 0.65);
      ctx.strokeStyle = atkColor;
      ctx.lineWidth = atkType === 'cast' ? 2.6 : 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 14, footR, footR * 0.45, 0, 0, TWO_PI);
      ctx.stroke();

      if (atkType === 'cast') {
        var fg = ctx.createRadialGradient(0, 14, 2, 0, 14, footR);
        fg.addColorStop(0, atkColor);
        fg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.ellipse(0, 14, footR, footR * 0.45, 0, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 奶蛋神装 / 重力护盾光环
    if (player.hasShield) {
      ctx.save();
      var pulse = 1 + Math.sin(time * 5) * 0.05;
      var sg = ctx.createRadialGradient(0, -7, 10, 0, -7, 30 * pulse);
      sg.addColorStop(0, 'rgba(255, 248, 196, 0.06)');
      sg.addColorStop(0.75, 'rgba(255, 224, 102, 0.22)');
      sg.addColorStop(1, 'rgba(255, 240, 140, 0.68)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, -7, 30 * pulse, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    drawGroundShadow(ctx, 0, 14, 12.5, 5.2, 0.34);

    var bob = moving ? Math.abs(Math.sin(walk)) * -3.4 : Math.sin(time * 3.5) * 1.0;
    if (atkActive && atkType === 'cast') bob -= atkIntensity * 2.5;
    var lean = moving ? facing * 0.14 : 0;
    if (atkActive && (atkType === 'throw' || atkType === 'slash')) {
      lean += actionFacing * atkIntensity * 0.16;
    }

    ctx.save();
    ctx.translate(0, bob);
    ctx.rotate(lean);

    var strokeColor = hitFlash > 0 ? '#FFFFFF' : '#111115';
    var headFill = hitFlash > 0 ? '#FFFFFF' : '#111115';

    // 奔跑四肢摆动角度
    var legSwing = moving ? Math.sin(walk) * 9.5 : 3.4;
    var armSwing = moving ? Math.sin(walk + Math.PI) * 7.2 : 2.2;

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 双腿
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(-legSwing * 0.65, 8);
    ctx.lineTo(-legSwing, 14);
    ctx.moveTo(0, 1);
    ctx.lineTo(legSwing * 0.65, 8);
    ctx.lineTo(legSwing, 14);
    ctx.stroke();

    // 躯干
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(0, 2);
    ctx.stroke();

    // 手臂姿态：根据 attackAnim 切换【常规 / 挥砍 / 投掷 / 举手施法】
    var shoulderY = -11;
    var backHandX = -facing * (8 + armSwing * 0.45);
    var backHandY = -4 + Math.abs(armSwing) * 0.25;
    var frontHandX = facing * (10 - armSwing * 0.4);
    var frontHandY = -6 + armSwing * 0.2;
    var swordTipX = frontHandX + facing * 11;
    var swordTipY = frontHandY - 9;

    if (atkActive) {
      if (atkType === 'throw') {
        // 投掷飞镖/镰刀：前臂沿发射角猛然甩出，后臂后拉保持平衡
        var aimA = (typeof atk.angle === 'number') ? atk.angle : (actionFacing < 0 ? Math.PI : 0);
        var thrust = 12 + atkIntensity * 5;
        frontHandX = Math.cos(aimA) * thrust;
        frontHandY = shoulderY + Math.sin(aimA) * thrust;
        backHandX = -Math.cos(aimA) * 9.5;
        backHandY = shoulderY - Math.sin(aimA) * 4 + 4;
        swordTipX = frontHandX + Math.cos(aimA - actionFacing * 0.45) * 11;
        swordTipY = frontHandY + Math.sin(aimA - actionFacing * 0.45) * 11;
      } else if (atkType === 'cast') {
        // 雷霆/暴风雪/烈焰施法：双手高举蓄能，头顶汇聚微光
        var lift = atkIntensity;
        frontHandX = actionFacing * (7 + (1 - lift) * 3);
        frontHandY = shoulderY - 9 - lift * 6;
        backHandX = -actionFacing * (7 + (1 - lift) * 3);
        backHandY = shoulderY - 7 - lift * 6;
        swordTipX = frontHandX + actionFacing * 4;
        swordTipY = frontHandY - 12;
      } else {
        // slash / spin：挥剑斩击（支持正反手大弧度连斩动作联动）
        var sweepDir = (atk && atk.sweepDir === -1) ? -1 : 1;
        var swingArc = sweepDir > 0
          ? (-1.45 + atkProgress * 2.95)   // 正手：高举斜劈
          : (1.45 - atkProgress * 2.95);   // 反手：低位上撩横扫
        var worldAng = actionFacing > 0 ? swingArc : (Math.PI - swingArc);
        frontHandX = Math.cos(worldAng) * 13;
        frontHandY = shoulderY + Math.sin(worldAng) * 11.5;
        backHandX = -actionFacing * 9.5;
        backHandY = shoulderY + (sweepDir > 0 ? 5 : 2);
        swordTipX = frontHandX + Math.cos(worldAng) * 15.5;
        swordTipY = frontHandY + Math.sin(worldAng) * 15.5;
      }
    }

    // 绘制双臂
    ctx.beginPath();
    ctx.moveTo(0, shoulderY);
    ctx.lineTo(backHandX, backHandY);
    ctx.moveTo(0, shoulderY);
    ctx.lineTo(frontHandX, frontHandY);
    ctx.stroke();

    // 极简青光手剑（挥砍时带瞬时斩击弧光）
    ctx.save();
    ctx.strokeStyle = hitFlash > 0 ? '#FFFFFF' : (atkActive && atkType !== 'throw' ? atkColor : '#38BDF8');
    ctx.lineWidth = atkActive ? 3.2 : 2.6;
    ctx.beginPath();
    ctx.moveTo(frontHandX, frontHandY);
    ctx.lineTo(swordTipX, swordTipY);
    ctx.stroke();

    ctx.strokeStyle = '#F0F9FF';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(frontHandX + (swordTipX - frontHandX) * 0.18, frontHandY + (swordTipY - frontHandY) * 0.18);
    ctx.lineTo(swordTipX, swordTipY);
    ctx.stroke();

    // 动作联动瞬时微光特效（斩击弧 / 投掷星芒 / 施法光球）
    if (atkActive) {
      ctx.globalAlpha = Math.max(0, (1 - atkProgress * 0.85) * 0.9);
      if (atkType === 'slash' || atkType === 'spin') {
        var sDir = (atk && atk.sweepDir === -1) ? -1 : 1;
        ctx.strokeStyle = atkColor;
        ctx.lineWidth = 4.5 * (1 - atkProgress * 0.45);
        ctx.beginPath();
        if (actionFacing > 0) {
          if (sDir > 0) {
            ctx.arc(0, shoulderY, 26, -1.5 + atkProgress * 1.15, -0.35 + atkProgress * 2.25);
          } else {
            ctx.arc(0, shoulderY, 26, 0.35 - atkProgress * 2.25, 1.5 - atkProgress * 1.15);
          }
        } else {
          if (sDir > 0) {
            ctx.arc(0, shoulderY, 26, Math.PI + 0.35 - atkProgress * 2.25, Math.PI + 1.5 - atkProgress * 1.15);
          } else {
            ctx.arc(0, shoulderY, 26, Math.PI - 1.5 + atkProgress * 1.15, Math.PI - 0.35 + atkProgress * 2.25);
          }
        }
        ctx.stroke();
      } else if (atkType === 'throw') {
        var sparkR = 5.5 + atkIntensity * 5;
        var tg = ctx.createRadialGradient(frontHandX, frontHandY, 1, frontHandX, frontHandY, sparkR);
        tg.addColorStop(0, '#FFFFFF');
        tg.addColorStop(0.5, atkColor);
        tg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(frontHandX, frontHandY, sparkR, 0, TWO_PI);
        ctx.fill();
      } else if (atkType === 'cast') {
        var orbY = shoulderY - 17;
        var orbR = 6 + atkIntensity * 6.5;
        var cg = ctx.createRadialGradient(0, orbY, 1, 0, orbY, orbR);
        cg.addColorStop(0, '#FFFFFF');
        cg.addColorStop(0.45, atkColor);
        cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, orbY, orbR, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();

    // 极简圆形头部
    ctx.fillStyle = headFill;
    ctx.beginPath();
    ctx.arc(0, -19.5, 6.4, 0, TWO_PI);
    ctx.fill();

    // 诈死彩蛋前 8 秒：主角自由走动同时头顶冒开心笑脸与「哈哈哈赢啦！」气泡
    if ((player.fakeCelebrateTimer || 0) > 0) {
      ctx.save();
      var celBob = -Math.abs(Math.sin(time * 12)) * 5;
      ctx.translate(0, celBob);
      ctx.fillStyle = '#FEF08A';
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -34, 9.5, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-3.5, -35.5, 1.8, Math.PI, TWO_PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(3.5, -35.5, 1.8, Math.PI, TWO_PI);
      ctx.stroke();
      ctx.fillStyle = '#B91C1C';
      ctx.beginPath();
      ctx.arc(0, -32.2, 4.2, 0, Math.PI);
      ctx.fill();

      ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(15, 15, 25, 0.78)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-42, -62, 84, 18, 9);
      else ctx.rect(-42, -62, 84, 18);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.fillText('哈哈哈赢啦！', 0, -52.5);
      ctx.restore();
    }

    // 受击闪白外光晕
    if (hitFlash > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -8, 19, 0, TWO_PI);
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();

    // 1 秒「糖衣格挡」专属糖霜护盾与旋转糖晶粒子（绘制在主角贴图之上）
    drawPlayerCandyBlock(ctx, player, time);

    // 角色上方迷你绿色生命条（随缩小后的火柴人等比紧凑排版）
    var hpRatio = Math.max(0, Math.min(1, player.hp / Math.max(1, player.maxHp)));
    var barW = 30;
    var barH = 4;
    var barY = -27;
    ctx.fillStyle = 'rgba(12, 18, 14, 0.72)';
    ctx.fillRect(-barW * 0.5 - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = hpRatio > 0.5 ? '#4ADE80' : hpRatio > 0.25 ? '#FACC15' : '#EF4444';
    ctx.fillRect(-barW * 0.5, barY, barW * hpRatio, barH);

    // 主角方向颠倒特效：头顶紫白旋转小星环 +「🌀反向」提示
    if ((player.invertControlTimer || 0) > 0) {
      ctx.save();
      var invRingY = -36;
      var invRx = 16;
      var invRy = 5.4;
      var invSpin = time * 5.6;

      // 紫白双层扁圆星轨环
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.88)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(0, invRingY, invRx, invRy, 0, 0, TWO_PI);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = -time * 28;
      ctx.beginPath();
      ctx.ellipse(0, invRingY, invRx - 2.2, invRy - 0.9, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);

      // 4 颗绕环高速公转的紫白四角小星
      for (var isi = 0; isi < 4; isi++) {
        var ia = invSpin + isi * (TWO_PI / 4);
        var isx = Math.cos(ia) * invRx;
        var isy = invRingY + Math.sin(ia) * invRy;
        var isr = isi % 2 === 0 ? 4.0 : 3.2;
        ctx.fillStyle = isi % 2 === 0 ? '#FFFFFF' : '#D8B4FE';
        ctx.beginPath();
        ctx.moveTo(isx, isy - isr);
        ctx.lineTo(isx + isr * 0.34, isy - isr * 0.34);
        ctx.lineTo(isx + isr, isy);
        ctx.lineTo(isx + isr * 0.34, isy + isr * 0.34);
        ctx.lineTo(isx, isy + isr);
        ctx.lineTo(isx - isr * 0.34, isy + isr * 0.34);
        ctx.lineTo(isx - isr, isy);
        ctx.lineTo(isx - isr * 0.34, isy - isr * 0.34);
        ctx.closePath();
        ctx.fill();
      }

      // 头顶紧凑「🌀反向」深紫胶囊提示
      var invTagY = -50;
      ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(34, 10, 56, 0.86)';
      ctx.strokeStyle = 'rgba(233, 213, 255, 0.9)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-26, invTagY - 8.5, 52, 17, 8.5);
      else ctx.rect(-26, invTagY - 8.5, 52, 17);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F5D0FE';
      ctx.fillText('🌀反向', 0, invTagY + 0.5);
      ctx.restore();
    }
    if (player.rootTimer > 0 || player.mudSlowTimer > 0 || (player.naichongPoisonSlowTimer || 0) > 0) drawPlayerControlStatus(ctx, player, time);

    ctx.restore();
  }

  /* ========================================================================
     3.5 胜利结算弹窗专属特写：火柴人捧腹仰天/弯腰狂笑舞台
     ======================================================================== */
  function drawVictoryLaughingStickman(ctx, w, h, time, amp) {
    if (!ctx || w <= 0 || h <= 0) return;
    ctx.clearRect(0, 0, w, h);

    var a = Math.max(0, Math.min(1, amp || 0));
    var laughCycle = Math.sin(time * 4.8); // +1 仰头后仰狂笑，-1 弯腰捂肚笑到直不起腰
    var shakeFreq = Math.sin(time * 22);
    var pat = Math.sin(time * 18) * (3.5 + a * 3.5);
    var cx = w * 0.5 + shakeFreq * (2.0 + a * 2.5);
    var baseY = h * 0.80;

    // 背景欢庆暖金聚光圆晕
    var bg = ctx.createRadialGradient(w * 0.5, h * 0.52, 8, w * 0.5, h * 0.52, h * 0.58);
    bg.addColorStop(0, 'rgba(254, 240, 138, 0.36)');
    bg.addColorStop(0.6, 'rgba(245, 158, 11, 0.14)');
    bg.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 地面投影
    drawGroundShadow(ctx, cx, baseY + 4, 34, 9, 0.38);

    ctx.save();
    ctx.translate(cx, baseY);

    // 双脚外八高频剁地
    var stompL = Math.max(0, Math.sin(time * 19)) * 7;
    var stompR = Math.max(0, Math.sin(time * 19 + Math.PI)) * 7;
    ctx.strokeStyle = '#FFFDF5';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 先画一层微暖白外衬保证深色弹窗背景内极高辨识度，再画实黑火柴人本体
    for (var pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? 'rgba(255, 243, 176, 0.42)' : '#141418';
      ctx.lineWidth = pass === 0 ? 9.5 : 5.4;

      var hipX = 0;
      var hipY = -28;
      // 弯腰驼背(-1) vs 仰头后仰(+1)
      var shoulderX = laughCycle < 0 ? 15 + (-laughCycle) * 10 : -10 - laughCycle * 7;
      var shoulderY = laughCycle < 0 ? -52 + (-laughCycle) * 6 : -64;
      var bellyX = (hipX + shoulderX) * 0.5 + 10;
      var bellyY = (hipY + shoulderY) * 0.5 + 6;

      // 双腿外八微蹲蹬地
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(-14, -14);
      ctx.lineTo(-21, -stompL);
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(15, -14);
      ctx.lineTo(22, -stompR);
      ctx.stroke();

      // 弯曲躯干
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.quadraticCurveTo(bellyX - 6, bellyY - 2, shoulderX, shoulderY);
      ctx.stroke();

      // 双手紧紧捂在肚皮上高频拍打
      ctx.beginPath();
      ctx.moveTo(shoulderX, shoulderY + 4);
      ctx.lineTo(shoulderX - 16, bellyY - 4);
      ctx.lineTo(bellyX - 3, bellyY + pat * 0.65);
      ctx.moveTo(shoulderX, shoulderY + 4);
      ctx.lineTo(shoulderX + 20, bellyY - 2);
      ctx.lineTo(bellyX + 5, bellyY - pat * 0.65);
      ctx.stroke();
    }

    // 捧腹时的头部坐标与角度
    var shX = laughCycle < 0 ? 15 + (-laughCycle) * 10 : -10 - laughCycle * 7;
    var shY = laughCycle < 0 ? -52 + (-laughCycle) * 6 : -64;
    var headX = shX + (laughCycle < 0 ? 8 : -6);
    var headY = shY - 19;
    var headTilt = laughCycle < 0 ? 0.38 : -0.45;

    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(headTilt);

    // 柔和金光头廓 + 纯黑圆头
    ctx.fillStyle = 'rgba(255, 243, 176, 0.38)';
    ctx.beginPath();
    ctx.arc(0, 0, 19.5, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#141418';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, TWO_PI);
    ctx.fill();

    // 眯成向上弯的月牙笑眼
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9.5, -5);
    ctx.quadraticCurveTo(-5.5, -10, -1.5, -5.5);
    ctx.moveTo(2.5, -5.5);
    ctx.quadraticCurveTo(6.5, -10, 10.5, -5);
    ctx.stroke();

    // 极致张开的大笑嘴巴 + 暗红口腔 + 洁白大牙 + 小舌头
    var mouthH = 7.8 + a * 3.8 + Math.abs(Math.sin(time * 20)) * 2.2;
    ctx.fillStyle = '#7F1D1D';
    ctx.beginPath();
    ctx.ellipse(2, 5.2, 8.8, mouthH * 0.72, 0, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#FFFDF5';
    ctx.fillRect(-5.2, 0.4, 14.4, 3.0);
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.ellipse(2, 7.2 + mouthH * 0.18, 4.6, 2.3, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // 飞溅的欢呼“哈！”弧纹与喜极而泣小星点
    ctx.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    for (var hi = 0; hi < 3; hi++) {
      var hp = ((time * 1.4 + hi * 0.33) % 1);
      var hx = cx - cx + (hi === 0 ? -48 : (hi === 1 ? 52 : 34)) + Math.sin(time * 5 + hi) * 6;
      var hy = -76 - hp * 32;
      ctx.globalAlpha = (1 - hp) * 0.92;
      ctx.fillStyle = hi === 1 ? '#FDE047' : '#FFFBEB';
      ctx.fillText(hi === 2 ? 'HAHA!' : '哈!', hx, hy);
    }

    ctx.restore();
  }

  /* ========================================================================
     4. 5 种小兵（黏液怪 / 多足虫 / 投掷怪 / 飞行甲虫 / 自爆蜂）
        统一奶黄家族色系（淡奶黄 / 焦糖黄 / 柠檬明黄 / 鹅黄琥珀金 / 香蕉黄），
        靠体型轮廓、不同深浅黄色与少量深色眼睛/翅膀/自爆红圈做区分
        同时完整映射 config.js 的 id：slime, ant, mantis, beetle, fly
     ======================================================================== */
  var minionSpriteCache = {};
  var naigeSpriteCache = {};
  var dounaiSpriteCache = {};
  var poisonWormCache = {};
  var naichongSpriteCache = {};
  var naichongVisScalesBuf = [];
  var fangOrbSpriteCache = {};
  var wormPoolSpriteCache = {};
  var phase2VignetteCanvas = null;
  var mochiSpriteCanvas = null;
  var tangyuanSpriteCanvas = null;
  var cloudSpriteCanvas = null;
  var basketballSpriteCanvas = null;

  function getCachedOffscreen(cacheObj, key, half, drawFn) {
    if (cacheObj[key]) return cacheObj[key];
    if (typeof document === 'undefined') return null;
    var scale = 2;
    var size = half * 2;
    var c = document.createElement('canvas');
    c.width = size * scale;
    c.height = size * scale;
    var gctx = c.getContext('2d');
    if (!gctx) return null;
    gctx.scale(scale, scale);
    gctx.translate(half, half);
    drawFn(gctx);
    cacheObj[key] = { canvas: c, half: half };
    return cacheObj[key];
  }

  function getMinionCacheSize() {
    return Object.keys(minionSpriteCache).length;
  }

  function renderMinionToOffscreen(gctx, type, r, slowed) {
    // 1) 前期：奶黄果冻史莱姆 (slime) —— 统一纳入奶蛙家族粉糯奶黄系
    if (type === 'slime') {
      var sg = gctx.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.1, 0, 0, r * 1.1);
      sg.addColorStop(0, slowed ? '#E0F2FE' : '#FFFDF2');
      sg.addColorStop(0.55, slowed ? '#7DD3FC' : '#FFE045');
      sg.addColorStop(1, slowed ? '#0284C7' : '#D98515');
      gctx.fillStyle = sg;
      gctx.beginPath();
      gctx.moveTo(-r, r * 0.45);
      gctx.quadraticCurveTo(-r * 1.05, -r * 0.82, 0, -r * 0.88);
      gctx.quadraticCurveTo(r * 1.05, -r * 0.82, r, r * 0.45);
      gctx.quadraticCurveTo(0, r * 0.72, -r, r * 0.45);
      gctx.closePath();
      gctx.fill();
      drawClayGloss(gctx, -r * 0.3, -r * 0.38, r * 0.32, r * 0.16, -0.4, 0.65);
      gctx.fillStyle = '#4A2B0A';
      gctx.beginPath();
      gctx.arc(-r * 0.28, -r * 0.06, 2.2, 0, TWO_PI);
      gctx.arc(r * 0.28, -r * 0.06, 2.2, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 2) 前期：圆滚滚小奶豆 (milk_bean / ant)
    if (type === 'milk_bean' || type === 'ant' || type === 'centipede') {
      var bg = gctx.createRadialGradient(-r * 0.26, -r * 0.32, r * 0.1, 0, 0, r * 1.1);
      bg.addColorStop(0, slowed ? '#E0F2FE' : '#FFFDF0');
      bg.addColorStop(0.52, slowed ? '#7DD3FC' : '#FFE45E');
      bg.addColorStop(1, slowed ? '#0284C7' : '#E59A1A');
      gctx.fillStyle = bg;
      gctx.beginPath();
      gctx.ellipse(0, 0, r * 0.98, r * 0.88, 0, 0, TWO_PI);
      gctx.fill();
      // 小短脚
      gctx.fillStyle = '#5A5036';
      gctx.beginPath();
      gctx.ellipse(-r * 0.36, r * 0.76, r * 0.22, r * 0.14, 0, 0, TWO_PI);
      gctx.ellipse(r * 0.36, r * 0.76, r * 0.22, r * 0.14, 0, 0, TWO_PI);
      gctx.fill();
      drawClayGloss(gctx, -r * 0.28, -r * 0.35, r * 0.30, r * 0.15, -0.4, 0.6);
      // 豆豆眼与害羞腮红
      gctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
      gctx.beginPath();
      gctx.ellipse(-r * 0.44, r * 0.08, r * 0.16, r * 0.10, 0, 0, TWO_PI);
      gctx.ellipse(r * 0.44, r * 0.08, r * 0.16, r * 0.10, 0, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#2B1806';
      gctx.beginPath();
      gctx.arc(-r * 0.28, -r * 0.06, 2.2, 0, TWO_PI);
      gctx.arc(r * 0.28, -r * 0.06, 2.2, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 3) 中期：戴小钢盔举饼干盾的护卫奶兵 (biscuit_guard / beetle)
    if (type === 'biscuit_guard' || type === 'beetle') {
      var cg = gctx.createRadialGradient(-r * 0.22, -r * 0.28, r * 0.1, 0, 0, r * 1.1);
      cg.addColorStop(0, slowed ? '#E0F2FE' : '#FFF7C2');
      cg.addColorStop(0.55, slowed ? '#7DD3FC' : '#F6C945');
      cg.addColorStop(1, slowed ? '#0284C7' : '#C67D14');
      gctx.fillStyle = cg;
      gctx.beginPath();
      gctx.arc(0, r * 0.08, r * 0.88, 0, TWO_PI);
      gctx.fill();
      // 小钢盔
      var hg = gctx.createLinearGradient(0, -r, 0, -r * 0.1);
      hg.addColorStop(0, '#CBD5E1');
      hg.addColorStop(1, '#475569');
      gctx.fillStyle = hg;
      gctx.beginPath();
      gctx.arc(0, -r * 0.15, r * 0.84, Math.PI, 0);
      gctx.closePath();
      gctx.fill();
      // 饼干盾牌
      gctx.fillStyle = '#D97706';
      gctx.beginPath();
      gctx.roundRect ? gctx.roundRect(r * 0.28, -r * 0.36, r * 0.72, r * 0.86, 4) : gctx.rect(r * 0.28, -r * 0.36, r * 0.72, r * 0.86);
      gctx.fill();
      gctx.fillStyle = '#FDE68A';
      gctx.fillRect(r * 0.42, -r * 0.18, r * 0.12, r * 0.12);
      gctx.fillRect(r * 0.68, -r * 0.18, r * 0.12, r * 0.12);
      gctx.fillRect(r * 0.42, r * 0.10, r * 0.12, r * 0.12);
      gctx.fillRect(r * 0.68, r * 0.10, r * 0.12, r * 0.12);
      // 眼睛
      gctx.fillStyle = '#1E293B';
      gctx.beginPath();
      gctx.arc(-r * 0.22, r * 0.04, 2.2, 0, TWO_PI);
      gctx.arc(r * 0.16, r * 0.04, 2.2, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 4) 中期：大耳高速冲刺小奶鼠 (milk_rat / fly)
    if (type === 'milk_rat' || type === 'fly') {
      var rg = gctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r * 1.1);
      rg.addColorStop(0, slowed ? '#E0F2FE' : '#FFFDF0');
      rg.addColorStop(0.6, slowed ? '#7DD3FC' : '#FDE067');
      rg.addColorStop(1, slowed ? '#0284C7' : '#D98E1B');
      // 两只大大圆耳朵
      gctx.fillStyle = rg;
      gctx.beginPath();
      gctx.arc(-r * 0.54, -r * 0.68, r * 0.42, 0, TWO_PI);
      gctx.arc(r * 0.54, -r * 0.68, r * 0.42, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#FCA5A5';
      gctx.beginPath();
      gctx.arc(-r * 0.54, -r * 0.68, r * 0.22, 0, TWO_PI);
      gctx.arc(r * 0.54, -r * 0.68, r * 0.22, 0, TWO_PI);
      gctx.fill();
      // 小鼠身躯
      gctx.fillStyle = rg;
      gctx.beginPath();
      gctx.ellipse(0, r * 0.06, r * 0.85, r * 0.78, 0, 0, TWO_PI);
      gctx.fill();
      // 细长尾巴
      gctx.strokeStyle = '#C98A1A';
      gctx.lineWidth = 2;
      gctx.beginPath();
      gctx.moveTo(-r * 0.7, r * 0.35);
      gctx.quadraticCurveTo(-r * 1.25, r * 0.1, -r * 1.15, -r * 0.32);
      gctx.stroke();
      gctx.fillStyle = '#2B1806';
      gctx.beginPath();
      gctx.arc(-r * 0.25, -r * 0.05, 2.2, 0, TWO_PI);
      gctx.arc(r * 0.34, -r * 0.05, 2.2, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 5) 中期：奶黄泡泡小奶鱼 (bubble_fish)
    if (type === 'bubble_fish') {
      var fg = gctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r * 1.1);
      fg.addColorStop(0, slowed ? '#E0F2FE' : '#FFFDF0');
      fg.addColorStop(0.52, slowed ? '#7DD3FC' : '#FFE045');
      fg.addColorStop(1, slowed ? '#0284C7' : '#D98515');
      // 尾鳍
      gctx.fillStyle = '#F2AE2E';
      gctx.beginPath();
      gctx.moveTo(-r * 0.6, 0);
      gctx.lineTo(-r * 1.25, -r * 0.45);
      gctx.lineTo(-r * 1.25, r * 0.45);
      gctx.closePath();
      gctx.fill();
      // 鱼身
      gctx.fillStyle = fg;
      gctx.beginPath();
      gctx.ellipse(0, 0, r * 0.95, r * 0.76, 0, 0, TWO_PI);
      gctx.fill();
      // 嘴边奶油小水泡
      gctx.strokeStyle = '#FEF08A';
      gctx.lineWidth = 1.6;
      gctx.beginPath();
      gctx.arc(r * 1.04, -r * 0.12, 3.2, 0, TWO_PI);
      gctx.stroke();
      gctx.fillStyle = '#2B1806';
      gctx.beginPath();
      gctx.arc(r * 0.42, -r * 0.18, 2.4, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 6) 后期：重装角盔粘土兽 (horned_clay)
    if (type === 'horned_clay') {
      var hcg = gctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r * 1.1);
      hcg.addColorStop(0, slowed ? '#BAE6FD' : '#FDE68A');
      hcg.addColorStop(0.55, slowed ? '#38BDF8' : '#EAB308');
      hcg.addColorStop(1, slowed ? '#0369A1' : '#854D0E');
      gctx.fillStyle = hcg;
      gctx.beginPath();
      gctx.ellipse(0, r * 0.08, r * 0.96, r * 0.88, 0, 0, TWO_PI);
      gctx.fill();
      // 重甲铁盔 + 双尖角
      gctx.fillStyle = '#334155';
      gctx.beginPath();
      gctx.arc(0, -r * 0.18, r * 0.9, Math.PI, 0);
      gctx.closePath();
      gctx.fill();
      gctx.fillStyle = '#F8FAFC';
      gctx.beginPath();
      gctx.moveTo(-r * 0.65, -r * 0.55);
      gctx.lineTo(-r * 1.1, -r * 1.05);
      gctx.lineTo(-r * 0.35, -r * 0.72);
      gctx.closePath();
      gctx.fill();
      gctx.beginPath();
      gctx.moveTo(r * 0.65, -r * 0.55);
      gctx.lineTo(r * 1.1, -r * 1.05);
      gctx.lineTo(r * 0.35, -r * 0.72);
      gctx.closePath();
      gctx.fill();
      // 发光红眼
      gctx.fillStyle = '#EF4444';
      gctx.beginPath();
      gctx.arc(-r * 0.28, -r * 0.02, 2.6, 0, TWO_PI);
      gctx.arc(r * 0.28, -r * 0.02, 2.6, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 7) 后期：披红披风的狂暴小奶将 (cape_general / mantis)
    if (type === 'cape_general' || type === 'mantis') {
      // 飘扬红披风
      gctx.fillStyle = '#DC2626';
      gctx.beginPath();
      gctx.moveTo(-r * 0.2, -r * 0.45);
      gctx.lineTo(-r * 1.25, r * 0.48);
      gctx.lineTo(-r * 0.35, r * 0.78);
      gctx.closePath();
      gctx.fill();
      var cgg = gctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r * 1.1);
      cgg.addColorStop(0, slowed ? '#E0F2FE' : '#FFF7C2');
      cgg.addColorStop(0.55, slowed ? '#7DD3FC' : '#FACC15');
      cgg.addColorStop(1, slowed ? '#0284C7' : '#B45309');
      gctx.fillStyle = cgg;
      gctx.beginPath();
      gctx.ellipse(0, 0, r * 0.88, r * 0.84, 0, 0, TWO_PI);
      gctx.fill();
      // 金色头带
      gctx.fillStyle = '#EF4444';
      gctx.fillRect(-r * 0.82, -r * 0.44, r * 1.64, r * 0.22);
      gctx.fillStyle = '#FACC15';
      gctx.beginPath();
      gctx.arc(0, -r * 0.33, 3.2, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#1E1B4B';
      gctx.beginPath();
      gctx.arc(-r * 0.24, -r * 0.06, 2.4, 0, TWO_PI);
      gctx.arc(r * 0.3, -r * 0.06, 2.4, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 8) 后期：戴尖帽的焦糖奶巫师 (shadow_mage) —— 奶黄本体 + 深棕法帽
    if (type === 'poison_worm') {
      // 小奶毒虫离屏静态兜底精灵（明黄哑光粘土圆润虫体 + 薄荷绿眼圈黑瞳 + 细微笑嘴）
      var pwg = gctx.createRadialGradient(-r * 0.22, -r * 0.34, r * 0.08, 0, r * 0.08, r * 1.12);
      pwg.addColorStop(0, slowed ? '#E0F2FE' : '#FFF7BC');
      pwg.addColorStop(0.46, slowed ? '#7DD3FC' : '#FFE14A');
      pwg.addColorStop(0.82, slowed ? '#38BDF8' : '#E7A220');
      pwg.addColorStop(1, slowed ? '#0284C7' : '#C67E12');
      gctx.fillStyle = pwg;
      gctx.beginPath();
      gctx.ellipse(0, 0, r * 1.15, r * 0.86, 0, 0, TWO_PI);
      gctx.fill();
      drawClayGloss(gctx, -r * 0.18, -r * 0.34, r * 0.45, r * 0.18, -0.18, 0.40);
      drawMintClayEye(gctx, r * 0.18, -r * 0.12, r * 0.22, 0.92);
      drawMintClayEye(gctx, r * 0.62, -r * 0.08, r * 0.20, 0.82);
      gctx.strokeStyle = '#4B3114';
      gctx.lineWidth = Math.max(1.5, r * 0.08);
      gctx.lineCap = 'round';
      gctx.beginPath();
      gctx.moveTo(r * 0.22, r * 0.22);
      gctx.quadraticCurveTo(r * 0.42, r * 0.34, r * 0.60, r * 0.22);
      gctx.stroke();
      return;
    }

    var smg = gctx.createRadialGradient(-r * 0.15, -r * 0.15, r * 0.1, 0, 0, r * 1.1);
    smg.addColorStop(0, slowed ? '#BAE6FD' : '#FFF7C2');
    smg.addColorStop(0.6, slowed ? '#38BDF8' : '#F6C945');
    smg.addColorStop(1, slowed ? '#0369A1' : '#B45309');
    gctx.fillStyle = smg;
    gctx.beginPath();
    gctx.ellipse(0, r * 0.18, r * 0.84, r * 0.78, 0, 0, TWO_PI);
    gctx.fill();
    // 焦糖尖顶巫师帽
    gctx.fillStyle = '#78350F';
    gctx.beginPath();
    gctx.ellipse(0, -r * 0.25, r * 1.12, r * 0.26, 0, 0, TWO_PI);
    gctx.fill();
    gctx.fillStyle = '#92400E';
    gctx.beginPath();
    gctx.moveTo(-r * 0.62, -r * 0.28);
    gctx.lineTo(0, -r * 1.38);
    gctx.lineTo(r * 0.62, -r * 0.28);
    gctx.closePath();
    gctx.fill();
    // 发光金眼
    gctx.fillStyle = '#FEF08A';
    gctx.beginPath();
    gctx.arc(-r * 0.24, r * 0.08, 2.6, 0, TWO_PI);
    gctx.arc(r * 0.24, r * 0.08, 2.6, 0, TWO_PI);
    gctx.fill();
  }

  function getMinionSprite(type, radius, slowed) {
    var r = Math.max(10, Math.round(radius || 13));
    var key = type + '_' + r + '_' + (slowed ? 1 : 0);
    if (minionSpriteCache[key]) return minionSpriteCache[key];
    if (typeof document === 'undefined') return null;

    var scale = 2;
    var half = Math.ceil(r * 1.8);
    var size = half * 2;
    var c = document.createElement('canvas');
    c.width = size * scale;
    c.height = size * scale;
    var gctx = c.getContext('2d');
    if (!gctx) return null;

    gctx.scale(scale, scale);
    gctx.translate(half, half);
    renderMinionToOffscreen(gctx, type, r, slowed);

    minionSpriteCache[key] = { canvas: c, half: half };
    return minionSpriteCache[key];
  }

  function renderNaigeEggToCtx(gctx, r) {
    var eg = gctx.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.1, 0, 0, r * 1.25);
    eg.addColorStop(0, '#FFFDF6');
    eg.addColorStop(0.45, '#FFEFA1');
    eg.addColorStop(0.85, '#F2C14E');
    eg.addColorStop(1, '#C98A1A');
    gctx.fillStyle = eg;
    gctx.beginPath();
    gctx.moveTo(0, -r * 1.15);
    gctx.bezierCurveTo(r * 0.72, -r * 1.12, r * 1.02, -r * 0.10, r * 0.88, r * 0.56);
    gctx.bezierCurveTo(r * 0.74, r * 1.04, -r * 0.74, r * 1.04, -r * 0.88, r * 0.56);
    gctx.bezierCurveTo(-r * 1.02, -r * 0.10, -r * 0.72, -r * 1.12, 0, -r * 1.15);
    gctx.closePath();
    gctx.fill();

    // 粉糯蛋壳柔光斑点
    drawClayGloss(gctx, -r * 0.28, -r * 0.45, r * 0.26, r * 0.14, -0.45, 0.72);
    gctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
    gctx.beginPath();
    gctx.arc(r * 0.32, r * 0.18, r * 0.12, 0, TWO_PI);
    gctx.arc(-r * 0.36, r * 0.35, r * 0.09, 0, TWO_PI);
    gctx.fill();
  }

  function renderBasketballToCtx(gctx, br) {
    var bg = gctx.createRadialGradient(-br * 0.28, -br * 0.28, br * 0.1, 0, 0, br * 1.05);
    bg.addColorStop(0, '#FB923C');
    bg.addColorStop(0.6, '#EA580C');
    bg.addColorStop(1, '#9A3412');
    gctx.fillStyle = bg;
    gctx.beginPath();
    gctx.arc(0, 0, br, 0, TWO_PI);
    gctx.fill();

    gctx.strokeStyle = '#1C1917';
    gctx.lineWidth = Math.max(1.5, br * 0.14);
    gctx.beginPath();
    gctx.arc(0, 0, br - gctx.lineWidth * 0.4, 0, TWO_PI);
    gctx.stroke();

    // 经典篮球横纵黑线与左右弧线
    gctx.beginPath();
    gctx.moveTo(-br * 0.92, 0);
    gctx.lineTo(br * 0.92, 0);
    gctx.moveTo(0, -br * 0.92);
    gctx.lineTo(0, br * 0.92);
    gctx.stroke();

    gctx.beginPath();
    gctx.arc(-br * 0.85, 0, br * 0.68, -0.88, 0.88);
    gctx.stroke();
    gctx.beginPath();
    gctx.arc(br * 0.85, 0, br * 0.68, Math.PI - 0.88, Math.PI + 0.88);
    gctx.stroke();
  }

  function getBasketballProjSprite(r) {
    var br = Math.max(8, Math.round(r || 10));
    var key = 'bball_proj_' + br;
    return getCachedOffscreen(naigeSpriteCache, key, Math.ceil(br * 1.4), function (gctx) {
      renderBasketballToCtx(gctx, br);
    });
  }

  function renderBasketballChickToCtx(gctx, r) {
    // 1) 右侧橙色黑纹经典篮球（严格还原图 1 右肩旁露出部分）
    gctx.save();
    gctx.translate(r * 0.78, r * 0.44);
    renderBasketballToCtx(gctx, r * 0.48);
    gctx.restore();

    // 2) 圆润明黄 Q 版小鸡仔头身
    var cg = gctx.createRadialGradient(-r * 0.22, -r * 0.25, r * 0.1, 0, -r * 0.05, r * 1.15);
    cg.addColorStop(0, '#FFF7A8');
    cg.addColorStop(0.55, '#FACC15');
    cg.addColorStop(1, '#CA8A04');
    gctx.fillStyle = cg;
    gctx.strokeStyle = '#3B2314';
    gctx.lineWidth = Math.max(1.5, r * 0.09);
    gctx.beginPath();
    gctx.ellipse(0, -r * 0.08, r * 0.94, r * 0.88, 0, 0, TWO_PI);
    gctx.fill();
    gctx.stroke();

    // 3) 黑色背带裤 + 白色背带与领口白边（图 1 经典款）
    gctx.fillStyle = '#18181B';
    gctx.beginPath();
    gctx.moveTo(-r * 0.82, r * 0.38);
    gctx.quadraticCurveTo(-r * 0.72, r * 0.30, 0, r * 0.44);
    gctx.quadraticCurveTo(r * 0.72, r * 0.30, r * 0.82, r * 0.38);
    gctx.lineTo(r * 0.88, r * 0.96);
    gctx.quadraticCurveTo(0, r * 1.06, -r * 0.88, r * 0.96);
    gctx.closePath();
    gctx.fill();

    // 两条清晰白色背带 + V 形白领边
    gctx.strokeStyle = '#F8FAFC';
    gctx.lineWidth = Math.max(2, r * 0.14);
    gctx.lineCap = 'round';
    gctx.beginPath();
    gctx.moveTo(-r * 0.48, r * 0.38);
    gctx.lineTo(-r * 0.38, r * 0.96);
    gctx.moveTo(r * 0.48, r * 0.38);
    gctx.lineTo(r * 0.38, r * 0.96);
    gctx.stroke();
    gctx.lineWidth = Math.max(1.4, r * 0.08);
    gctx.beginPath();
    gctx.moveTo(-r * 0.28, r * 0.48);
    gctx.lineTo(0, r * 0.68);
    gctx.lineTo(r * 0.28, r * 0.48);
    gctx.stroke();

    // 4) 对称大圆橘红腮红
    gctx.fillStyle = '#EA580C';
    gctx.beginPath();
    gctx.arc(-r * 0.56, r * 0.14, r * 0.24, 0, TWO_PI);
    gctx.arc(r * 0.56, r * 0.14, r * 0.24, 0, TWO_PI);
    gctx.fill();

    // 5) 紧靠在一起的大白圆眼 + 黑亮眼珠
    gctx.fillStyle = '#FFFFFF';
    gctx.strokeStyle = '#18181B';
    gctx.lineWidth = Math.max(1.4, r * 0.08);
    gctx.beginPath();
    gctx.arc(-r * 0.24, -r * 0.12, r * 0.27, 0, TWO_PI);
    gctx.fill();
    gctx.stroke();
    gctx.beginPath();
    gctx.arc(r * 0.24, -r * 0.12, r * 0.27, 0, TWO_PI);
    gctx.fill();
    gctx.stroke();

    gctx.fillStyle = '#111827';
    gctx.beginPath();
    gctx.arc(-r * 0.18, -r * 0.11, r * 0.10, 0, TWO_PI);
    gctx.arc(r * 0.20, -r * 0.11, r * 0.10, 0, TWO_PI);
    gctx.fill();
    gctx.fillStyle = '#FFFFFF';
    gctx.beginPath();
    gctx.arc(-r * 0.21, -r * 0.15, r * 0.035, 0, TWO_PI);
    gctx.arc(r * 0.17, -r * 0.15, r * 0.035, 0, TWO_PI);
    gctx.fill();

    // 6) 正中扁圆橙色微笑小鸡嘴
    gctx.fillStyle = '#FB923C';
    gctx.strokeStyle = '#431407';
    gctx.lineWidth = Math.max(1.4, r * 0.08);
    gctx.beginPath();
    gctx.ellipse(0, r * 0.15, r * 0.28, r * 0.17, 0, 0, TWO_PI);
    gctx.fill();
    gctx.stroke();
    gctx.beginPath();
    gctx.arc(0, r * 0.12, r * 0.18, 0.15, Math.PI - 0.15);
    gctx.stroke();

    // 7) 标志性深灰棕色蓬松中分头（对称向左右额头垂落）
    var hg = gctx.createLinearGradient(0, -r * 1.15, 0, -r * 0.25);
    hg.addColorStop(0, '#6B5E5B');
    hg.addColorStop(0.55, '#473E3C');
    hg.addColorStop(1, '#2D2726');
    gctx.fillStyle = hg;
    // 左分刘海
    gctx.beginPath();
    gctx.moveTo(0, -r * 0.72);
    gctx.bezierCurveTo(-r * 0.18, -r * 1.18, -r * 1.08, -r * 1.04, -r * 1.08, -r * 0.26);
    gctx.quadraticCurveTo(-r * 0.85, -r * 0.06, -r * 0.68, -r * 0.22);
    gctx.quadraticCurveTo(-r * 0.42, -r * 0.48, 0, -r * 0.72);
    gctx.closePath();
    gctx.fill();
    // 右分刘海
    gctx.beginPath();
    gctx.moveTo(0, -r * 0.72);
    gctx.bezierCurveTo(r * 0.18, -r * 1.18, r * 1.08, -r * 1.04, r * 1.08, -r * 0.26);
    gctx.quadraticCurveTo(r * 0.85, -r * 0.06, r * 0.68, -r * 0.22);
    gctx.quadraticCurveTo(r * 0.42, -r * 0.48, 0, -r * 0.72);
    gctx.closePath();
    gctx.fill();
  }

  /* ------------------------------------------------------------------------
     4.5 小奶毒虫 (poison_worm) 离屏缓存分段精灵与弹性蠕动/无敌冲刺渲染
     - 严格还原参考图：通体圆润修长明黄哑光粘土圆柱虫身（无腿、两端圆钝微胖、
       柔白顶光高光与暖黄底影）+ 头部一对微凸薄荷绿眼圈配黑亮圆瞳 + 细微笑小嘴
     - 全部静态体节与脸部贴图走离屏 Canvas 缓存，零每帧渐变分配 & 零 shadowBlur
     ------------------------------------------------------------------------ */
  function getPoisonWormSegSprite(radius, slowed) {
    var r = Math.max(7, Math.round(radius || 15));
    var key = 'seg_' + r + '_' + (slowed ? 1 : 0);
    return getCachedOffscreen(poisonWormCache, key, Math.ceil(r * 1.35), function (gctx) {
      // 暖黄底影微衬，令每段圆润无缝衔接
      gctx.fillStyle = slowed ? 'rgba(14, 116, 144, 0.26)' : 'rgba(186, 112, 16, 0.24)';
      gctx.beginPath();
      gctx.arc(0, r * 0.10, r * 0.98, 0, TWO_PI);
      gctx.fill();

      // 明黄哑光粘土圆柱体节球面渐变（柔和顶光高光 + 暖黄底影）
      var g = gctx.createRadialGradient(-r * 0.18, -r * 0.36, r * 0.08, 0, r * 0.06, r * 1.08);
      g.addColorStop(0, slowed ? '#E0F2FE' : '#FFF8C4');
      g.addColorStop(0.38, slowed ? '#7DD3FC' : '#FFE34D');
      g.addColorStop(0.76, slowed ? '#38BDF8' : '#E7A522');
      g.addColorStop(1, slowed ? '#0284C7' : '#C68012');
      gctx.fillStyle = g;
      gctx.beginPath();
      gctx.arc(0, 0, r, 0, TWO_PI);
      gctx.fill();

      // 顶部柔和哑光亮带
      drawClayGloss(gctx, -r * 0.14, -r * 0.38, r * 0.44, r * 0.20, -0.14, 0.36);
    });
  }

  function getPoisonWormFaceSprite(radius) {
    var r = Math.max(10, Math.round(radius || 17));
    var key = 'face_' + r;
    return getCachedOffscreen(poisonWormCache, key, Math.ceil(r * 1.4), function (gctx) {
      var eyeR = Math.max(3.2, r * 0.24);
      var spread = r * 0.36;
      var eyeY = -r * 0.10;

      // 一对微凸的薄荷绿眼圈配黑亮圆瞳（精准还原参考图）
      for (var es = -1; es <= 1; es += 2) {
        var ex = es * spread;
        // 眼圈微凸暖黄底托
        gctx.fillStyle = 'rgba(182, 112, 16, 0.32)';
        gctx.beginPath();
        gctx.arc(ex, eyeY + eyeR * 0.16, eyeR * 1.24, 0, TWO_PI);
        gctx.fill();

        // 薄荷绿立体眼圈
        var eg = gctx.createRadialGradient(ex - eyeR * 0.25, eyeY - eyeR * 0.28, eyeR * 0.10, ex, eyeY, eyeR * 1.18);
        eg.addColorStop(0, '#CBEAB0');
        eg.addColorStop(0.58, '#87BC6B');
        eg.addColorStop(1, '#588B44');
        gctx.fillStyle = eg;
        gctx.beginPath();
        gctx.arc(ex, eyeY, eyeR * 1.15, 0, TWO_PI);
        gctx.fill();

        // 黑亮圆瞳
        gctx.fillStyle = '#141714';
        gctx.beginPath();
        gctx.arc(ex + es * eyeR * 0.04, eyeY, eyeR * 0.72, 0, TWO_PI);
        gctx.fill();

        // 细腻白高光点
        gctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        gctx.beginPath();
        gctx.arc(ex - eyeR * 0.22, eyeY - eyeR * 0.25, eyeR * 0.25, 0, TWO_PI);
        gctx.fill();
      }

      // 下方可爱微弯细微笑小嘴
      gctx.strokeStyle = '#4A3114';
      gctx.lineWidth = Math.max(1.6, r * 0.085);
      gctx.lineCap = 'round';
      gctx.beginPath();
      gctx.moveTo(-r * 0.24, r * 0.24);
      gctx.quadraticCurveTo(0, r * 0.38, r * 0.24, r * 0.24);
      gctx.stroke();
    });
  }

  var wormNodesBufX = [0, 0, 0, 0, 0, 0];
  var wormNodesBufY = [0, 0, 0, 0, 0, 0];
  var wormNodesBufR = [0, 0, 0, 0, 0, 0];

  function drawPoisonWorm(ctx, e, time) {
    var x = e.x;
    var y = e.y;
    var r = e.radius || 17;
    var t = time || 0;
    var phase = (e.animPhase || 0) + t * 9.5;
    var slowed = (e.slowTimer || 0) > 0;
    var flash = e.hitFlash || 0;
    var vx = e.vx || 0;
    var vy = e.vy || 0;
    var moveAng = typeof e.angle === 'number'
      ? e.angle
      : ((vx * vx + vy * vy > 9) ? Math.atan2(vy, vx) : (e.facing < 0 ? Math.PI : 0));
    var cosA = Math.cos(moveAng);
    var sinA = Math.sin(moveAng);
    var perpX = -sinA;
    var perpY = cosA;

    var invulnTimer = e.wormInvulnTimer || e.invulnTimer || 0;
    var dashState = e.wormDashState || e.dashState || '';
    var isInvuln = invulnTimer > 0 || dashState === 'dash' || dashState === 'dashing' || !!e.dashInvuln;
    var isWindup = !isInvuln && (dashState === 'windup' || e.state === 'windup');

    // 计算 6 节光滑修长圆柱虫身节点（兼容 enemies.js 传入的 segments 或弹性波浪程序化推算）
    var count = 6;
    var hasExternalSegs = !!(e.segments && e.segments.length >= 2);
    if (hasExternalSegs) {
      count = Math.min(6, e.segments.length);
      for (var si = 0; si < count; si++) {
        var es = e.segments[si];
        var extWiggle = Math.sin(phase - si * 0.85) * r * (isInvuln ? 0.06 : 0.15);
        wormNodesBufX[si] = (es ? es.x : x) + perpX * extWiggle * (si > 0 ? 1 : 0.25);
        wormNodesBufY[si] = (es ? es.y : y) + perpY * extWiggle * (si > 0 ? 1 : 0.25);
        wormNodesBufR[si] = (es && es.radius) ? es.radius : r * (1 - si * 0.045);
      }
    } else {
      var stretch = isInvuln ? 1.16 : (isWindup ? 0.84 : (1 + Math.sin(phase) * 0.07));
      var step = r * 0.56 * stretch;
      var waveAmp = r * (isInvuln ? 0.09 : (isWindup ? 0.18 : 0.24));
      for (var ni = 0; ni < count; ni++) {
        var distBack = ni * step;
        var lat = ni === 0 ? 0 : Math.sin(phase - ni * 0.82) * waveAmp * (0.40 + ni * 0.14);
        wormNodesBufX[ni] = x - cosA * distBack + perpX * lat;
        wormNodesBufY[ni] = y - sinA * distBack + perpY * lat;
        // 两端圆钝微胖、头尾自然流畅过渡的哑光圆柱虫身比例（贴合参考图修长无腿黄虫）
        var taper = ni === 0 ? 0.98 : (ni === count - 1 ? 0.82 : (0.95 - (ni - 1) * 0.025));
        wormNodesBufR[ni] = r * taper;
      }
    }

    ctx.save();

    // 1) 冲刺蓄力微弱预警提示（短蓄力 0.5s）
    if (isWindup) {
      var wPulse = 0.5 + 0.5 * Math.sin(t * 28);
      ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.48 + wPulse * 0.36).toFixed(2) + ')';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + cosA * (r * 5.2), y + sinA * (r * 5.2));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2) 冲刺无敌（wormInvulnTimer > 0）高速速度拖尾与淡金白残影
    if (isInvuln) {
      var tailX = wormNodesBufX[count - 1];
      var tailY = wormNodesBufY[count - 1];
      for (var st = -1; st <= 1; st++) {
        var off = st * r * 0.56;
        var sx0 = x - cosA * r * 0.2 + perpX * off;
        var sy0 = y - sinA * r * 0.2 + perpY * off;
        var trailLen = r * (3.8 - Math.abs(st) * 0.9);
        ctx.strokeStyle = st === 0 ? 'rgba(255, 253, 232, 0.85)' : 'rgba(254, 240, 138, 0.58)';
        ctx.lineWidth = st === 0 ? 3.2 : 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(tailX - cosA * trailLen + perpX * off, tailY - sinA * trailLen + perpY * off);
        ctx.stroke();
      }
    }

    // 3) 柔和贴地投影（沿身体分段贴合，绝不脏化黄身）
    for (var sh = count - 1; sh >= 0; sh--) {
      var shr = wormNodesBufR[sh];
      drawGroundShadow(ctx, wormNodesBufX[sh], wormNodesBufY[sh] + shr * 0.62, shr * 0.96, shr * 0.44, 0.22);
    }

    // 4) 从尾到头叠画离屏缓存明黄粘土体节（形成光滑无腿圆润圆柱虫身）
    var hopY = isInvuln ? 0 : (-Math.abs(Math.sin(phase * 0.5)) * 1.8);
    for (var bi = count - 1; bi >= 0; bi--) {
      var br = wormNodesBufR[bi];
      var segSp = getPoisonWormSegSprite(br, slowed);
      if (segSp && segSp.canvas) {
        var shHalf = segSp.half;
        var scaleRatio = br / Math.max(7, Math.round(br));
        var drawHalf = shHalf * scaleRatio;
        ctx.drawImage(
          segSp.canvas,
          wormNodesBufX[bi] - drawHalf,
          wormNodesBufY[bi] + hopY - drawHalf,
          drawHalf * 2,
          drawHalf * 2
        );
      } else {
        ctx.fillStyle = slowed ? '#7DD3FC' : '#FFE34D';
        ctx.beginPath();
        ctx.arc(wormNodesBufX[bi], wormNodesBufY[bi] + hopY, br, 0, TWO_PI);
        ctx.fill();
      }
    }

    // 5) 头部正面薄荷绿微凸眼圈 + 黑亮圆瞳 + 细微笑小嘴（始终正向清晰可爱）
    var headX = wormNodesBufX[0];
    var headY = wormNodesBufY[0] + hopY;
    var headR = wormNodesBufR[0];
    var faceSp = getPoisonWormFaceSprite(headR);
    if (faceSp && faceSp.canvas) {
      var fOffX = cosA * headR * 0.24;
      var fOffY = sinA * headR * 0.16;
      var fh = faceSp.half;
      ctx.save();
      ctx.translate(headX + fOffX, headY + fOffY);
      // 随行进方向自然微倾，且保持嘴眼始终正向不倒立
      var faceTilt = Math.max(-0.22, Math.min(0.22, sinA * 0.20 * (cosA >= 0 ? 1 : -1)));
      ctx.rotate(faceTilt);
      ctx.drawImage(faceSp.canvas, -fh, -fh, fh * 2, fh * 2);
      ctx.restore();
    }

    // 6) 冲刺无敌态（wormInvulnTimer > 0）：醒目淡金白色无敌护膜包裹全身
    if (isInvuln) {
      var shieldPulse = 0.65 + 0.35 * Math.sin(t * 26);
      var hx = wormNodesBufX[0];
      var hy = wormNodesBufY[0] + hopY;
      var tx = wormNodesBufX[count - 1];
      var ty = wormNodesBufY[count - 1] + hopY;

      // 淡金白半透明护膜主体（沿虫身包络）
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255, 251, 224, ' + (0.34 + shieldPulse * 0.18).toFixed(2) + ')';
      ctx.lineWidth = headR * 2.55;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      for (var mi = count - 2; mi >= 0; mi--) {
        ctx.lineTo(wormNodesBufX[mi], wormNodesBufY[mi] + hopY);
      }
      ctx.stroke();

      // 锐利淡金白外护膜边环
      ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.78 + shieldPulse * 0.20).toFixed(2) + ')';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(hx, hy, headR * 1.32, moveAng - Math.PI * 0.62, moveAng + Math.PI * 0.62);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.82 + shieldPulse * 0.16).toFixed(2) + ')';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(hx + cosA * headR * 0.18, hy + sinA * headR * 0.18, headR * 1.15, moveAng - Math.PI * 0.45, moveAng + Math.PI * 0.45);
      ctx.stroke();
    } else if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.72, flash * 4.8).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(headX, headY, headR * 1.04, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawMinion(ctx, e, time) {
    var x = e.x;
    var y = e.y;
    var r = e.radius || 13;
    var phase = (e.animPhase || 0) + time * 8;
    var facing = (e.facing != null && e.isBasketballChick) ? e.facing : ((e.vx || 0) < -2 ? -1 : 1);
    var flash = e.hitFlash || 0;
    var slowed = (e.slowTimer || 0) > 0;
    var type = e.kind || e.typeId || 'slime';

    // 特例 1：奶鸽的高血量粘土大奶蛋（裂纹 + 二阶段倒计时进度环 + 摇晃）
    if (e.isNaigeEgg) {
      var wobble = 0;
      if (e.hatchTimer > 0 && e.hatchTimer <= 2.2) {
        wobble = Math.sin(time * 28 + e.uid) * 0.22 * (1 - e.hatchTimer / 2.2);
      } else {
        wobble = Math.sin(time * 5 + e.uid) * 0.04;
      }
      ctx.save();
      ctx.translate(x, y);
      drawGroundShadow(ctx, 0, r * 0.88, r * 0.92, r * 0.38, 0.30);
      ctx.save();
      ctx.rotate(wobble);
      var eggSp = getCachedOffscreen(naigeSpriteCache, 'egg_' + Math.round(r), Math.ceil(r * 1.5), function (gctx) {
        renderNaigeEggToCtx(gctx, r);
      });
      if (eggSp && eggSp.canvas) {
        ctx.drawImage(eggSp.canvas, -eggSp.half, -eggSp.half, eggSp.half * 2, eggSp.half * 2);
      }
      var hpRatio = Math.max(0, Math.min(1, (e.hp || 0) / Math.max(1, e.maxHp || 1)));
      if (hpRatio < 0.72) {
        ctx.strokeStyle = '#5C3A14';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.28, -r * 0.25);
        ctx.lineTo(0, -r * 0.02);
        ctx.lineTo(-r * 0.16, r * 0.25);
        if (hpRatio < 0.38) {
          ctx.moveTo(0, -r * 0.02);
          ctx.lineTo(r * 0.34, r * 0.16);
        }
        ctx.stroke();
      }
      if (flash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.9, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();

      // 二阶段孵化环形进度条
      if (e.hatchTimer > 0 && e.hatchMax > 0) {
        var hProg = Math.max(0, Math.min(1, 1 - e.hatchTimer / e.hatchMax));
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, r + 6, 0, TWO_PI);
        ctx.stroke();
        ctx.strokeStyle = hProg > 0.72 ? '#FB7185' : '#FACC15';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, r + 6, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * hProg);
        ctx.stroke();
      }

      // 奶蛋独立小血条
      var bw = r * 1.6;
      ctx.fillStyle = 'rgba(0,0,0,0.62)';
      ctx.fillRect(-bw * 0.5, -r * 1.48, bw, 4.5);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-bw * 0.5, -r * 1.48, bw * hpRatio, 4.5);
      ctx.restore();
      return;
    }

    // 特例 2：Q 版篮球鸡仔（严格还原中分头、大眼腮红、黑白背带裤与侧身篮球）
    if (e.isBasketballChick) {
      ctx.save();
      ctx.translate(x, y);
      drawGroundShadow(ctx, 0, r * 0.92, r * 0.95, r * 0.38, 0.30);
      var hop = -Math.abs(Math.sin(phase * 0.8)) * 5.2;
      var throwTilt = e.throwAnimTimer > 0 ? facing * 0.16 : 0;
      ctx.save();
      ctx.translate(0, hop);
      ctx.rotate(throwTilt);
      ctx.scale(facing, 1);
      var chkSp = getCachedOffscreen(naigeSpriteCache, 'chick_' + Math.round(r), Math.ceil(r * 1.65), function (gctx) {
        renderBasketballChickToCtx(gctx, r);
      });
      if (chkSp && chkSp.canvas) {
        ctx.drawImage(chkSp.canvas, -chkSp.half, -chkSp.half, chkSp.half * 2, chkSp.half * 2);
      }
      if (flash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.95, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();

      var cRatio = Math.max(0, Math.min(1, (e.hp || 0) / Math.max(1, e.maxHp || 1)));
      var cbw = r * 1.75;
      ctx.fillStyle = 'rgba(0,0,0,0.62)';
      ctx.fillRect(-cbw * 0.5, -r * 1.45, cbw, 4.5);
      ctx.fillStyle = '#FB923C';
      ctx.fillRect(-cbw * 0.5, -r * 1.45, cbw * cRatio, 4.5);
      ctx.restore();
      return;
    }

    // 特例 3：禁忌终局「小奶毒虫」(poison_worm) 离屏缓存弹性蠕动渲染
    if (type === 'poison_worm' || e.isPoisonWorm) {
      drawPoisonWorm(ctx, e, time);
      if ((e.naichaBuffTimer || 0) > 0) {
        ctx.save();
        ctx.translate(x, y);
        drawNaichaBuffOverlay(ctx, e, time);
        ctx.restore();
      }
      return;
    }

    ctx.save();
    ctx.translate(x, y);

    var frenzyScale = (e.frenzyTimer || 0) > 0 ? 1.12 : 1.0;
    if (frenzyScale > 1) ctx.scale(frenzyScale, frenzyScale);

    drawGroundShadow(ctx, 0, r * 0.72, r * 0.9, r * 0.42, 0.28);

    // 轻量化弹跳形变（直接叠合离屏缓存贴图，零每帧渐变分配 & 零模糊阴影特效）
    var bobY = -Math.abs(Math.sin(phase)) * (e.isLaughFrogling ? 4.5 : 2.6);
    var sqX = 1 + Math.sin(phase) * 0.08;
    var sqY = 1 - Math.sin(phase) * 0.08;
    ctx.translate(0, bobY);
    ctx.scale(facing * sqX, sqY);

    var cached = getMinionSprite(type, r, slowed);
    if (cached && cached.canvas) {
      var h = cached.half;
      ctx.drawImage(cached.canvas, -h, -h, h * 2, h * 2);
    } else {
      ctx.fillStyle = slowed ? '#7DD3FC' : '#FFE45E';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
    }

    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.75, flash * 5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.95, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
    if ((e.frenzyTimer || 0) > 0 || (e.naichaBuffTimer || 0) > 0 || (e.naishuRage && e.naishuRage.active) || (e._naishuRage && e._naishuRage.active)) {
      ctx.save();
      ctx.translate(x, y);
      if ((e.naichaBuffTimer || 0) > 0) drawNaichaBuffOverlay(ctx, e, time);
      if (e._naishuRage && e._naishuRage.active) drawNaishuRageOverlay(ctx, e, time);
      if ((e.frenzyTimer || 0) > 0) drawFrenzyOverlay(ctx, e, time);
      ctx.restore();
    }
  }

  // 奶龙/奶猴专用薄荷绿眼圈大黑瞳（严格还原图 1/图 2 哑光粘土质感）
  function drawMintClayEye(ctx, x, y, r, rxScale) {
    var sx = rxScale || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, 1);

    // 外层柔和淡薄荷绿凸起眼眶
    var rimG = ctx.createRadialGradient(-r * 0.22, -r * 0.28, r * 0.12, 0, 0, r * 1.28);
    rimG.addColorStop(0, '#D4E8BE');
    rimG.addColorStop(0.65, '#A9C88E');
    rimG.addColorStop(1, '#7D9E66');
    ctx.fillStyle = rimG;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.26, 0, TWO_PI);
    ctx.fill();

    // 亮黑圆瞳
    ctx.fillStyle = '#141514';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.80, 0, TWO_PI);
    ctx.fill();

    // 细腻小高光点
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.beginPath();
    ctx.arc(-r * 0.24, -r * 0.26, r * 0.22, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  /* ========================================================================
     5. 十二生肖奶黄 Boss 专属绘制（无生硬黑边，严格还原粘土十二生肖图）
     ======================================================================== */
  function drawZodiacShape(ctx, id, r, time, facing) {
    var bob = Math.sin(time * 5.2) * (r * 0.06);
    var bodyFill = clayGrad(ctx, 0, -r * 0.1, r * 1.15);

    ctx.save();
    ctx.translate(0, bob);
    if (facing < 0) ctx.scale(-1, 1);

    switch (id) {
      case 'cow': {
        // 奶牛：圆润直立奶黄身 + 醒目弯曲米白牛角 + 宽展牛耳 + 淡奶白鼻吻 + 胸前曲起小手
        ctx.fillStyle = bodyFill;
        // 双脚
        ctx.beginPath();
        ctx.ellipse(-r * 0.32, r * 0.82, r * 0.22, r * 0.16, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.32, r * 0.82, r * 0.22, r * 0.16, 0, 0, TWO_PI);
        ctx.fill();
        // 左右宽展牛耳
        ctx.beginPath();
        ctx.ellipse(-r * 0.72, -r * 0.56, r * 0.32, r * 0.14, -0.22, 0, TWO_PI);
        ctx.ellipse(r * 0.72, -r * 0.56, r * 0.32, r * 0.14, 0.22, 0, TWO_PI);
        ctx.fill();
        // 醒目大弯角（米白到灰褐渐变，一眼认出奶牛）
        var hornG = ctx.createLinearGradient(0, -r * 1.28, 0, -r * 0.62);
        hornG.addColorStop(0, '#FFFDF5');
        hornG.addColorStop(0.55, '#DDD5C5');
        hornG.addColorStop(1, '#8F8575');
        ctx.fillStyle = hornG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, -r * 0.64);
        ctx.quadraticCurveTo(-r * 0.74, -r * 1.06, -r * 0.38, -r * 1.28);
        ctx.quadraticCurveTo(-r * 0.34, -r * 0.96, -r * 0.22, -r * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(r * 0.5, -r * 0.64);
        ctx.quadraticCurveTo(r * 0.74, -r * 1.06, r * 0.38, -r * 1.28);
        ctx.quadraticCurveTo(r * 0.34, -r * 0.96, r * 0.22, -r * 0.7);
        ctx.closePath();
        ctx.fill();
        // 圆滚梨形主身
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.88);
        ctx.bezierCurveTo(r * 0.64, -r * 0.88, r * 0.9, -r * 0.04, r * 0.8, r * 0.54);
        ctx.bezierCurveTo(r * 0.68, r * 0.9, -r * 0.68, r * 0.9, -r * 0.8, r * 0.54);
        ctx.bezierCurveTo(-r * 0.9, -r * 0.04, -r * 0.64, -r * 0.88, 0, -r * 0.88);
        ctx.fill();
        // 柔和奶油口鼻区与淡鼻孔
        ctx.fillStyle = 'rgba(255, 248, 224, 0.72)';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.26, r * 0.34, r * 0.2, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(122, 82, 38, 0.55)';
        ctx.beginPath();
        ctx.arc(-r * 0.12, -r * 0.31, r * 0.04, 0, TWO_PI);
        ctx.arc(r * 0.12, -r * 0.31, r * 0.04, 0, TWO_PI);
        ctx.fill();
        // 左侧曲起小手臂 & 右侧垂臂
        drawRoundedCapsule(ctx, -r * 0.64, r * 0.04, -r * 0.22, -r * 0.06, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, r * 0.64, r * 0.02, r * 0.82, r * 0.34, r * 0.14, bodyFill);
        drawClayGloss(ctx, -r * 0.24, -r * 0.54, r * 0.24, r * 0.12, -0.35, 0.32);
        drawNaiEye(ctx, -r * 0.28, -r * 0.5, r * 0.12);
        drawNaiEye(ctx, r * 0.28, -r * 0.5, r * 0.12);
        drawGentleSmile(ctx, 0, -r * 0.2, r * 0.3, r * 0.09, 2);
        break;
      }

      case 'snake': {
        // 奶蛇：参考蛇.jpg 双层软陶盘身 + S形圆润蛇颈 + 微倾沉思萌头 + 焦糖尾巴化作软陶小手托腮思考
        var breath = Math.sin(time * 3.2) * r * 0.025;
        var thinkSway = Math.sin(time * 2.3) * r * 0.04;
        var headTilt = 0.14 + Math.sin(time * 2.2) * 0.035;
        var lookShiftX = 0.42 + Math.sin(time * 1.4) * 0.15;
        var lookShiftY = -0.36 + Math.cos(time * 1.7) * 0.1;

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // 1. 底部双层软陶盘身（奶油黄到琥珀金层次 + 立体暗缝 + 奶白腹纹）
        ctx.strokeStyle = '#B87418';
        ctx.lineWidth = r * 0.34;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.61, r * 0.70, r * 0.25, 0, 0, TWO_PI);
        ctx.stroke();

        ctx.strokeStyle = '#F7C948';
        ctx.lineWidth = r * 0.25;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.58, r * 0.68, r * 0.22, 0, 0, TWO_PI);
        ctx.stroke();

        ctx.strokeStyle = '#FFF4B8';
        ctx.lineWidth = r * 0.09;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.54, r * 0.65, r * 0.19, 0, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();

        ctx.strokeStyle = '#FFF2C8';
        ctx.lineWidth = r * 0.07;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.63, r * 0.62, r * 0.18, 0, Math.PI * 0.18, Math.PI * 0.82);
        ctx.stroke();

        // 上下盘圈衔接暗缝
        ctx.fillStyle = 'rgba(122, 68, 22, 0.32)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.03, r * 0.46, r * 0.50, r * 0.16, 0, 0, TWO_PI);
        ctx.fill();

        // 上层收束盘圈
        ctx.strokeStyle = '#C9861C';
        ctx.lineWidth = r * 0.27;
        ctx.beginPath();
        ctx.ellipse(-r * 0.04, r * 0.37, r * 0.46, r * 0.17, 0, 0, TWO_PI);
        ctx.stroke();

        ctx.strokeStyle = '#FFE068';
        ctx.lineWidth = r * 0.20;
        ctx.beginPath();
        ctx.ellipse(-r * 0.04, r * 0.34, r * 0.44, r * 0.145, 0, 0, TWO_PI);
        ctx.stroke();

        ctx.strokeStyle = '#FFF7C9';
        ctx.lineWidth = r * 0.07;
        ctx.beginPath();
        ctx.ellipse(-r * 0.05, r * 0.31, r * 0.41, r * 0.125, 0, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();

        // 2. S 形圆润蛇颈（微幅呼吸与思考轻晃）
        var hx = -r * 0.06 + thinkSway * 0.55;
        var hy = -r * 0.62 + breath * 0.5;

        ctx.strokeStyle = '#D4911E';
        ctx.lineWidth = r * 0.33;
        ctx.beginPath();
        ctx.moveTo(-r * 0.24, r * 0.34);
        ctx.bezierCurveTo(-r * 0.52, -r * 0.02, r * 0.12 + thinkSway * 0.5, -r * 0.26, hx - r * 0.04, hy + r * 0.22);
        ctx.stroke();

        ctx.strokeStyle = '#FFE16B';
        ctx.lineWidth = r * 0.25;
        ctx.beginPath();
        ctx.moveTo(-r * 0.24, r * 0.32);
        ctx.bezierCurveTo(-r * 0.50, -r * 0.02, r * 0.11 + thinkSway * 0.5, -r * 0.26, hx - r * 0.04, hy + r * 0.21);
        ctx.stroke();

        ctx.strokeStyle = '#FFF6C2';
        ctx.lineWidth = r * 0.095;
        ctx.beginPath();
        ctx.moveTo(-r * 0.27, r * 0.26);
        ctx.bezierCurveTo(-r * 0.51, -r * 0.04, r * 0.06 + thinkSway * 0.45, -r * 0.27, hx - r * 0.08, hy + r * 0.19);
        ctx.stroke();

        ctx.strokeStyle = '#FFF4CC';
        ctx.lineWidth = r * 0.06;
        ctx.beginPath();
        ctx.moveTo(-r * 0.16, r * 0.30);
        ctx.bezierCurveTo(-r * 0.34, r * 0.02, r * 0.14 + thinkSway * 0.45, -r * 0.20, hx + r * 0.02, hy + r * 0.23);
        ctx.stroke();

        // 3. 微倾沉思圆润蛇头（参考蛇.jpg 梨形饱满轮廓 + 招牌大薄荷豆绿眼）
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(headTilt);

        var headGrad = clayGrad(ctx, -r * 0.08, -r * 0.08, r * 0.56, {
          hi: '#FFFAD2',
          mid: '#FFE46E',
          warm: '#E8A930',
          deep: '#B87218'
        });
        ctx.fillStyle = headGrad;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.37);
        ctx.bezierCurveTo(r * 0.34, -r * 0.37, r * 0.47, -r * 0.12, r * 0.45, r * 0.08);
        ctx.bezierCurveTo(r * 0.43, r * 0.29, r * 0.24, r * 0.37, 0, r * 0.37);
        ctx.bezierCurveTo(-r * 0.24, r * 0.37, -r * 0.43, r * 0.29, -r * 0.45, r * 0.08);
        ctx.bezierCurveTo(-r * 0.47, -r * 0.12, -r * 0.34, -r * 0.37, 0, -r * 0.37);
        ctx.closePath();
        ctx.fill();

        // 下颌柔和立体暗影
        ctx.strokeStyle = 'rgba(153, 88, 42, 0.22)';
        ctx.lineWidth = r * 0.045;
        ctx.beginPath();
        ctx.arc(0, r * 0.04, r * 0.35, Math.PI * 0.2, Math.PI * 0.8);
        ctx.stroke();

        // 哑光软陶额顶高光
        drawClayGloss(ctx, -r * 0.15, -r * 0.19, r * 0.17, r * 0.085, -0.32, 0.36);

        // 淡淡奶橘腮红
        ctx.fillStyle = 'rgba(244, 152, 134, 0.34)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.28, r * 0.11, r * 0.085, r * 0.052, 0.08, 0, TWO_PI);
        ctx.ellipse(r * 0.26, r * 0.11, r * 0.085, r * 0.052, -0.08, 0, TWO_PI);
        ctx.fill();

        // 大豆绿软陶眼（若有所思微斜向上看）
        drawNaiEye(ctx, -r * 0.19, -r * 0.02, r * 0.13, lookShiftX, lookShiftY);
        drawNaiEye(ctx, r * 0.18, -r * 0.03, r * 0.125, lookShiftX, lookShiftY);

        // 一高一低思考小眉毛
        ctx.strokeStyle = '#7A5226';
        ctx.lineWidth = r * 0.036;
        ctx.beginPath();
        ctx.moveTo(-r * 0.27, -r * 0.18);
        ctx.quadraticCurveTo(-r * 0.19, -r * 0.24, -r * 0.11, -r * 0.19);
        ctx.moveTo(r * 0.11, -r * 0.17);
        ctx.quadraticCurveTo(r * 0.19, -r * 0.20, r * 0.27, -r * 0.16);
        ctx.stroke();

        // 迷你软陶鼻孔点
        ctx.fillStyle = '#8A5A28';
        ctx.beginPath();
        ctx.arc(-r * 0.045, r * 0.075, r * 0.017, 0, TWO_PI);
        ctx.arc(r * 0.035, r * 0.075, r * 0.017, 0, TWO_PI);
        ctx.fill();

        // 思索小抿嘴 + 偶尔俏皮吐出小粉舌尖
        drawGentleSmile(ctx, -r * 0.02, r * 0.165, r * 0.17, r * 0.042, r * 0.04);
        if (Math.sin(time * 3.1) > 0.72) {
          ctx.fillStyle = '#F48484';
          ctx.beginPath();
          ctx.ellipse(-r * 0.085, r * 0.205, r * 0.036, r * 0.024, 0.35, 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();

        // 4. 核心招牌：焦糖尾巴向上弯曲化作圆润软陶小手「托腮思考」
        var wristX = hx + r * 0.42 + thinkSway * 0.25;
        var wristY = hy + r * 0.33 + breath * 0.3;
        var palmX = hx + r * 0.28 + thinkSway * 0.22;
        var palmY = hy + r * 0.24 + breath * 0.3;

        // 4a. 尾巴手臂弧段（从右下盘身柔和弧出并向上托起，留出清晰剪影负空间）
        var tailArmGrad = ctx.createLinearGradient(r * 0.55, r * 0.52, wristX, wristY);
        tailArmGrad.addColorStop(0, '#F3B732');
        tailArmGrad.addColorStop(0.52, '#C87D28');
        tailArmGrad.addColorStop(1, '#9E5822');

        ctx.strokeStyle = '#6E3A17';
        ctx.lineWidth = r * 0.205;
        ctx.beginPath();
        ctx.moveTo(r * 0.56, r * 0.50);
        ctx.bezierCurveTo(r * 0.96, r * 0.34, r * 0.84, -r * 0.14, wristX, wristY);
        ctx.stroke();

        ctx.strokeStyle = tailArmGrad;
        ctx.lineWidth = r * 0.15;
        ctx.beginPath();
        ctx.moveTo(r * 0.56, r * 0.49);
        ctx.bezierCurveTo(r * 0.94, r * 0.33, r * 0.82, -r * 0.14, wristX, wristY);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 232, 178, 0.52)';
        ctx.lineWidth = r * 0.045;
        ctx.beginPath();
        ctx.moveTo(r * 0.62, r * 0.43);
        ctx.bezierCurveTo(r * 0.92, r * 0.27, r * 0.82, -r * 0.10, wristX + r * 0.03, wristY + r * 0.02);
        ctx.stroke();

        // 4b. 托腮承重软接触暗影（贴合右下颊，增强托举真实感）
        ctx.fillStyle = 'rgba(110, 58, 23, 0.26)';
        ctx.beginPath();
        ctx.ellipse(palmX - r * 0.03, palmY + r * 0.04, r * 0.16, r * 0.08, -0.35, 0, TWO_PI);
        ctx.fill();

        // 4c. 尾端自然过渡出的软陶小手掌与豆豆指（稳稳托住右颊下颌）
        ctx.save();
        ctx.translate(palmX, palmY);
        ctx.rotate(-0.34 + Math.sin(time * 2.2) * 0.03);

        var handGrad = clayGrad(ctx, -r * 0.03, -r * 0.04, r * 0.24, {
          hi: '#F7D294',
          mid: '#D48A3B',
          warm: '#A45B24',
          deep: '#6E3A17'
        });

        // 手腕平滑衔接块
        ctx.fillStyle = '#9E5822';
        ctx.beginPath();
        ctx.ellipse(r * 0.08, r * 0.08, r * 0.09, r * 0.075, 0.45, 0, TWO_PI);
        ctx.fill();

        // 三个贴合脸颊弧度的圆润豆豆手指（食指/中指/无名指）
        ctx.fillStyle = handGrad;
        ctx.strokeStyle = '#6E3A17';
        ctx.lineWidth = r * 0.022;

        ctx.beginPath();
        ctx.ellipse(-r * 0.03, -r * 0.105, r * 0.048, r * 0.064, -0.18, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(r * 0.042, -r * 0.11, r * 0.048, r * 0.068, 0.05, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(r * 0.106, -r * 0.072, r * 0.044, r * 0.058, 0.28, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();

        // 饱满软陶小手掌（覆盖指根，过渡自然圆润）
        ctx.fillStyle = handGrad;
        ctx.beginPath();
        ctx.ellipse(r * 0.02, r * 0.005, r * 0.135, r * 0.102, 0.08, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();

        // 内侧轻托下巴的圆润小拇指
        ctx.beginPath();
        ctx.ellipse(-r * 0.105, -r * 0.015, r * 0.064, r * 0.044, -0.45, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();

        // 手背哑光软陶小高光
        drawClayGloss(ctx, r * 0.02, -r * 0.015, r * 0.06, r * 0.032, -0.2, 0.34);
        ctx.restore();
        break;
      }

      case 'tiger': {
        // 奶虎：高举双爪单脚微踢 + 醒目深褐“王”字 + 颊纹/腰纹/腿纹
        var wave = Math.sin(time * 7) * 0.12;
        ctx.fillStyle = bodyFill;
        drawRoundedCapsule(ctx, -r * 0.54, -r * 0.08, -r * 0.94, -r * 0.48 + wave * r, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, r * 0.54, -r * 0.08, r * 0.96, -r * 0.4 - wave * r, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, -r * 0.34, r * 0.52, -r * 0.78, r * 0.34, r * 0.18, bodyFill);
        drawRoundedCapsule(ctx, r * 0.12, r * 0.52, r * 0.12, r * 0.88, r * 0.19, bodyFill);
        // 圆耳 + 棕耳背
        ctx.fillStyle = '#523414';
        ctx.beginPath();
        ctx.arc(-r * 0.46, -r * 0.78, r * 0.17, 0, TWO_PI);
        ctx.arc(r * 0.46, -r * 0.78, r * 0.17, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.arc(-r * 0.44, -r * 0.75, r * 0.12, 0, TWO_PI);
        ctx.arc(r * 0.44, -r * 0.75, r * 0.12, 0, TWO_PI);
        ctx.fill();
        // 胖身体
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.66, r * 0.78, 0, 0, TWO_PI);
        ctx.fill();
        // 粗深褐色“王”字与多处虎纹
        ctx.strokeStyle = '#432A0F';
        ctx.lineWidth = Math.max(2.3, r * 0.072);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.19, -r * 0.7); ctx.lineTo(r * 0.19, -r * 0.7);
        ctx.moveTo(-r * 0.15, -r * 0.59); ctx.lineTo(r * 0.15, -r * 0.59);
        ctx.moveTo(-r * 0.2, -r * 0.48); ctx.lineTo(r * 0.2, -r * 0.48);
        ctx.moveTo(0, -r * 0.7); ctx.lineTo(0, -r * 0.48);
        // 脸颊与身侧虎纹
        ctx.moveTo(-r * 0.6, -r * 0.36); ctx.lineTo(-r * 0.42, -r * 0.32);
        ctx.moveTo(-r * 0.62, -r * 0.22); ctx.lineTo(-r * 0.44, -r * 0.2);
        ctx.moveTo(r * 0.6, -r * 0.36); ctx.lineTo(r * 0.42, -r * 0.32);
        ctx.moveTo(r * 0.62, -r * 0.22); ctx.lineTo(r * 0.44, -r * 0.2);
        ctx.moveTo(-r * 0.58, r * 0.14); ctx.lineTo(-r * 0.36, r * 0.18);
        ctx.moveTo(r * 0.58, r * 0.14); ctx.lineTo(r * 0.36, r * 0.18);
        ctx.moveTo(-r * 0.04, r * 0.72); ctx.lineTo(r * 0.26, r * 0.72);
        ctx.stroke();
        drawNaiEye(ctx, -r * 0.25, -r * 0.34, r * 0.115);
        drawNaiEye(ctx, r * 0.25, -r * 0.34, r * 0.115);
        drawGentleSmile(ctx, 0, -r * 0.16, r * 0.28, r * 0.1, 1.9);
        break;
      }

      case 'rabbit': {
        // 奶兔：两只超高长竖耳（柔和淡粉耳窝）+ 双手捂颊 + 圆毛球尾
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.arc(-r * 0.58, r * 0.56, r * 0.18, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, r * 0.84, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.24, r * 0.84, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.fill();
        // 两只明显修长的兔耳
        ctx.save();
        ctx.translate(-r * 0.25, -r * 0.84);
        ctx.rotate(-0.22);
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.32, r * 0.19, r * 0.56, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(244, 174, 144, 0.6)';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.32, r * 0.09, r * 0.38, 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(r * 0.22, -r * 0.86);
        ctx.rotate(0.14);
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.32, r * 0.19, r * 0.56, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(244, 174, 144, 0.6)';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.32, r * 0.09, r * 0.38, 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.08, r * 0.62, r * 0.76, 0, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, -r * 0.56, r * 0.08, -r * 0.48, -r * 0.44, r * 0.15, bodyFill);
        drawRoundedCapsule(ctx, r * 0.56, r * 0.08, r * 0.46, -r * 0.44, r * 0.15, bodyFill);
        drawNaiEye(ctx, -r * 0.18, -r * 0.24, r * 0.11);
        drawNaiEye(ctx, r * 0.26, -r * 0.24, r * 0.11);
        drawGentleSmile(ctx, r * 0.04, -r * 0.06, r * 0.26, r * 0.08, 1.8);
        break;
      }

      case 'monkey': {
        // 精修奶猴（严格还原图 2）：哑光粘土明黄圆润小猴、大圆黄耳、薄荷绿眼圈+小鼻孔+微笑嘴、五趾小黄脚、长卷黄猴尾、抬手挠头
        var mkPal = { hi: '#FFF7BE', mid: '#FBE06E', warm: '#E5B640', deep: '#BE8820' };
        var mkShadePal = { hi: '#F6D76A', mid: '#DEAB34', warm: '#C18B1F', deep: '#966512' };
        var mkFill = clayGrad(ctx, -r * 0.06, -r * 0.14, r * 1.18, mkPal);
        var mkShadeFill = clayGrad(ctx, 0, r * 0.12, r * 1.05, mkShadePal);
        var tailSway = Math.sin(time * 5.2) * r * 0.05;
        var scratchBob = Math.sin(time * 8.0) * r * 0.03;

        // 1) 长卷黄猴尾（左侧拖地优雅回卷，深浅两层立体圆柱粘土感）
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#C48E1F';
        ctx.lineWidth = r * 0.175;
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, r * 0.64);
        ctx.bezierCurveTo(-r * 1.16, r * 0.72 + tailSway, -r * 1.26, r * 0.98 + tailSway, -r * 0.84, r * 0.96 + tailSway * 0.5);
        ctx.stroke();

        ctx.strokeStyle = '#F7D75C';
        ctx.lineWidth = r * 0.13;
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, r * 0.62);
        ctx.bezierCurveTo(-r * 1.14, r * 0.70 + tailSway, -r * 1.24, r * 0.95 + tailSway, -r * 0.84, r * 0.94 + tailSway * 0.5);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 250, 212, 0.52)';
        ctx.lineWidth = r * 0.045;
        ctx.beginPath();
        ctx.moveTo(-r * 0.52, r * 0.63);
        ctx.quadraticCurveTo(-r * 1.02, r * 0.70 + tailSway, -r * 1.10, r * 0.86 + tailSway);
        ctx.stroke();
        ctx.restore();

        // 2) 粗短小腿 + 正面舒展的五趾小黄脚
        drawRoundedCapsule(ctx, -r * 0.34, r * 0.44, -r * 0.36, r * 0.78, r * 0.175, mkFill);
        drawRoundedCapsule(ctx, r * 0.34, r * 0.44, r * 0.36, r * 0.78, r * 0.175, mkFill);

        // 左右脚掌底座与清晰 5 根圆润小黄脚趾
        for (var fSide = -1; fSide <= 1; fSide += 2) {
          var footCx = fSide * r * 0.38;
          var footCy = r * 0.83;
          ctx.fillStyle = mkShadeFill;
          ctx.beginPath();
          ctx.ellipse(footCx, footCy + r * 0.03, r * 0.27, r * 0.11, 0, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = mkFill;
          ctx.beginPath();
          ctx.ellipse(footCx, footCy, r * 0.24, r * 0.105, 0, 0, TWO_PI);
          ctx.fill();
          for (var toe = 0; toe < 5; toe++) {
            var toeSpread = (toe - 2) * r * 0.082;
            var toeOut = fSide * r * 0.02 + toeSpread;
            var toeLen = (toe === 2 ? 0.13 : (toe === 1 || toe === 3 ? 0.12 : 0.095)) * r;
            drawRoundedCapsule(
              ctx,
              footCx + toeOut * 0.72,
              footCy + r * 0.01,
              footCx + toeOut,
              footCy + toeLen,
              r * 0.044,
              mkFill
            );
          }
        }

        // 3) 左侧自然下垂小圆手（带可爱小手指）
        drawRoundedCapsule(ctx, -r * 0.52, -r * 0.24, -r * 0.78, r * 0.28, r * 0.15, mkFill);
        for (var lfi = 0; lfi < 4; lfi++) {
          var lfOff = (lfi - 1.5) * r * 0.048;
          drawRoundedCapsule(
            ctx,
            -r * 0.76 + lfOff * 0.5,
            r * 0.28,
            -r * 0.74 + lfOff + r * 0.04,
            r * 0.43 - Math.abs(lfi - 1.5) * r * 0.018,
            r * 0.036,
            mkFill
          );
        }

        // 4) 大圆黄耳（带柔和内耳廓凹陷）
        ctx.fillStyle = mkFill;
        ctx.beginPath();
        ctx.arc(-r * 0.52, -r * 0.56, r * 0.205, 0, TWO_PI);
        ctx.arc(r * 0.52, -r * 0.56, r * 0.205, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(176, 120, 22, 0.42)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.53, -r * 0.55, r * 0.12, r * 0.13, -0.18, 0, TWO_PI);
        ctx.ellipse(r * 0.53, -r * 0.55, r * 0.12, r * 0.13, 0.18, 0, TWO_PI);
        ctx.fill();

        // 5) 饱满梨形圆滚躯干与顺滑过渡的圆头（无硬描边）
        ctx.fillStyle = mkFill;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.90);
        ctx.bezierCurveTo(r * 0.44, -r * 0.90, r * 0.50, -r * 0.50, r * 0.56, -r * 0.28);
        ctx.bezierCurveTo(r * 0.78, r * 0.04, r * 0.74, r * 0.62, r * 0.44, r * 0.74);
        ctx.bezierCurveTo(r * 0.18, r * 0.82, -r * 0.18, r * 0.82, -r * 0.44, r * 0.74);
        ctx.bezierCurveTo(-r * 0.74, r * 0.62, -r * 0.78, r * 0.04, -r * 0.56, -r * 0.28);
        ctx.bezierCurveTo(-r * 0.50, -r * 0.50, -r * 0.44, -r * 0.90, 0, -r * 0.90);
        ctx.closePath();
        ctx.fill();

        // 圆润小肚腩柔和哑光提亮
        var mkBellyG = ctx.createRadialGradient(-r * 0.08, r * 0.08, r * 0.06, 0, r * 0.14, r * 0.56);
        mkBellyG.addColorStop(0, 'rgba(255, 252, 220, 0.36)');
        mkBellyG.addColorStop(0.7, 'rgba(255, 240, 170, 0.10)');
        mkBellyG.addColorStop(1, 'rgba(255, 240, 170, 0)');
        ctx.fillStyle = mkBellyG;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.14, r * 0.52, r * 0.48, 0, 0, TWO_PI);
        ctx.fill();

        // 6) 右侧手臂高举优雅挠头（图 2 经典姿态，带清晰小手指搭在头顶）
        drawRoundedCapsule(ctx, r * 0.48, -r * 0.22, r * 0.84, -r * 0.44 + scratchBob, r * 0.145, mkFill);
        drawRoundedCapsule(ctx, r * 0.84, -r * 0.44 + scratchBob, r * 0.42, -r * 0.86 + scratchBob, r * 0.125, mkFill);
        for (var rfi = 0; rfi < 4; rfi++) {
          drawRoundedCapsule(
            ctx,
            r * 0.42 - rfi * r * 0.032,
            -r * 0.88 + scratchBob + rfi * r * 0.022,
            r * 0.22 - rfi * r * 0.028,
            -r * 0.86 + scratchBob + rfi * r * 0.036,
            r * 0.034,
            mkFill
          );
        }

        // 7) 圆润隆起的猴脸微高光 + 薄荷绿眼圈配圆黑瞳 + 小鼻孔 + 温柔微笑嘴
        var mkMuzzleG = ctx.createRadialGradient(0, -r * 0.42, r * 0.05, 0, -r * 0.38, r * 0.34);
        mkMuzzleG.addColorStop(0, 'rgba(255, 250, 212, 0.38)');
        mkMuzzleG.addColorStop(1, 'rgba(210, 152, 34, 0.08)');
        ctx.fillStyle = mkMuzzleG;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.38, r * 0.34, r * 0.20, 0, 0, TWO_PI);
        ctx.fill();

        // 柔和下颌立体阴影弧
        ctx.fillStyle = 'rgba(170, 114, 22, 0.18)';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.22, r * 0.28, r * 0.075, 0, 0, TWO_PI);
        ctx.fill();

        // 薄荷绿眼圈 + 大圆黑瞳 + 小白高光
        for (var eSide = -1; eSide <= 1; eSide += 2) {
          var ex = eSide * r * 0.20;
          var ey = -r * 0.56;
          var er = r * 0.125;
          var eyeRingG = ctx.createRadialGradient(ex - er * 0.2, ey - er * 0.2, er * 0.2, ex, ey, er * 1.24);
          eyeRingG.addColorStop(0, '#CFE0B6');
          eyeRingG.addColorStop(0.68, '#A9C292');
          eyeRingG.addColorStop(1, '#849E71');
          ctx.fillStyle = eyeRingG;
          ctx.beginPath();
          ctx.arc(ex, ey, er * 1.22, 0, TWO_PI);
          ctx.fill();

          ctx.fillStyle = '#141614';
          ctx.beginPath();
          ctx.arc(ex, ey, er * 0.78, 0, TWO_PI);
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
          ctx.beginPath();
          ctx.arc(ex - er * 0.24, ey - er * 0.25, er * 0.23, 0, TWO_PI);
          ctx.fill();
        }

        // 一对小巧暖棕八字小鼻孔
        ctx.fillStyle = '#8A6024';
        ctx.beginPath();
        ctx.ellipse(-r * 0.042, -r * 0.455, r * 0.024, r * 0.015, -0.38, 0, TWO_PI);
        ctx.ellipse(r * 0.042, -r * 0.455, r * 0.024, r * 0.015, 0.38, 0, TWO_PI);
        ctx.fill();

        // 温柔微笑嘴
        drawGentleSmile(ctx, 0, -r * 0.365, r * 0.34, r * 0.075, Math.max(1.5, r * 0.045));
        drawClayGloss(ctx, -r * 0.14, -r * 0.78, r * 0.20, r * 0.09, -0.22, 0.32);
        break;
      }

      case 'dog': {
        // 奶狗：参考哑光软陶四足大笑奶狗——橄榄褐大折耳、奶黄厚颈圆身配米白胸腹、四足褐趾、翘起摇晃尾与标志性咧嘴大笑
        var wag = Math.sin(time * 11) * r * 0.095;
        var earBounce = Math.sin(time * 6.8) * 0.045;
        var laughOpen = (Math.sin(time * 7.6) * 0.5 + 0.5) * r * 0.022;

        // 奶狗专属柔和暖黄软陶与橄榄褐耳/爪色板
        var dogBodyGrad = clayGrad(ctx, -r * 0.10, -r * 0.16, r * 1.05, {
          hi: '#FFF29C', mid: '#EBD057', warm: '#CBA332', deep: '#9A741B'
        });
        var dogBackLegGrad = clayGrad(ctx, r * 0.15, r * 0.42, r * 0.65, {
          hi: '#DEC14A', mid: '#C59E2F', warm: '#A37D1E', deep: '#7D5C12'
        });
        var dogEarGrad = clayGrad(ctx, -r * 0.55, -r * 0.66, r * 0.55, {
          hi: '#9C8B63', mid: '#786846', warm: '#594C32', deep: '#3E3420'
        });
        var dogPawGrad = clayGrad(ctx, -r * 0.15, r * 0.80, r * 0.45, {
          hi: '#8E7D58', mid: '#6B5D3E', warm: '#4E432B', deep: '#362D1C'
        });

        // 1) 远侧后腿（稍暗体现前后景深）与褐灰圆爪
        ctx.fillStyle = dogBackLegGrad;
        ctx.beginPath();
        ctx.moveTo(r * 0.22, r * 0.22);
        ctx.quadraticCurveTo(r * 0.26, r * 0.50, r * 0.22, r * 0.72);
        ctx.quadraticCurveTo(r * 0.34, r * 0.78, r * 0.44, r * 0.72);
        ctx.quadraticCurveTo(r * 0.46, r * 0.48, r * 0.44, r * 0.20);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = dogPawGrad;
        ctx.beginPath();
        ctx.ellipse(r * 0.31, r * 0.73, r * 0.145, r * 0.072, 0, 0, TWO_PI);
        ctx.fill();

        // 2) 远侧前腿（左前腿）与褐灰圆爪
        ctx.fillStyle = dogBackLegGrad;
        ctx.beginPath();
        ctx.moveTo(-r * 0.54, r * 0.10);
        ctx.quadraticCurveTo(-r * 0.55, r * 0.46, -r * 0.56, r * 0.78);
        ctx.quadraticCurveTo(-r * 0.42, r * 0.86, -r * 0.28, r * 0.78);
        ctx.quadraticCurveTo(-r * 0.28, r * 0.48, -r * 0.26, r * 0.14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = dogPawGrad;
        ctx.beginPath();
        ctx.ellipse(-r * 0.44, r * 0.80, r * 0.165, r * 0.082, -0.04, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(42, 34, 19, 0.42)';
        ctx.lineWidth = Math.max(1.1, r * 0.022);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.51, r * 0.76);
        ctx.quadraticCurveTo(-r * 0.53, r * 0.82, -r * 0.51, r * 0.86);
        ctx.moveTo(-r * 0.42, r * 0.76);
        ctx.quadraticCurveTo(-r * 0.43, r * 0.83, -r * 0.41, r * 0.87);
        ctx.stroke();

        // 3) 上翘弯曲小黄尾（随 time 欢快摇摆）
        ctx.strokeStyle = '#DFBD46';
        ctx.lineWidth = r * 0.15;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.62, r * 0.06);
        ctx.quadraticCurveTo(r * 0.90 + wag * 0.55, -r * 0.04 + wag * 0.22, r * 0.80 + wag, -r * 0.40 + wag * 0.18);
        ctx.stroke();
        // 尾巴受光高光丝
        ctx.strokeStyle = 'rgba(255, 246, 178, 0.55)';
        ctx.lineWidth = r * 0.052;
        ctx.beginPath();
        ctx.moveTo(r * 0.65, r * 0.02);
        ctx.quadraticCurveTo(r * 0.86 + wag * 0.50, -r * 0.07 + wag * 0.20, r * 0.78 + wag * 0.92, -r * 0.35 + wag * 0.16);
        ctx.stroke();

        // 4) 软陶连体头颈与圆润横身（无明显颈收窄，还原参考图胖嘟嘟圆柱头颈）
        ctx.fillStyle = dogBodyGrad;
        ctx.beginPath();
        ctx.moveTo(-r * 0.24, -r * 0.88);
        // 头顶右侧 -> 颈背过渡 -> 圆润背部与臀部
        ctx.bezierCurveTo(r * 0.04, -r * 0.88, r * 0.18, -r * 0.66, r * 0.20, -r * 0.34);
        ctx.bezierCurveTo(r * 0.24, -r * 0.14, r * 0.42, -r * 0.12, r * 0.62, -r * 0.02);
        ctx.bezierCurveTo(r * 0.82, r * 0.08, r * 0.82, r * 0.44, r * 0.68, r * 0.78);
        // 近侧右后腿底部
        ctx.quadraticCurveTo(r * 0.56, r * 0.85, r * 0.44, r * 0.76);
        ctx.quadraticCurveTo(r * 0.44, r * 0.52, r * 0.40, r * 0.44);
        // 柔和弧形肚皮
        ctx.bezierCurveTo(r * 0.24, r * 0.54, -r * 0.02, r * 0.54, -r * 0.18, r * 0.46);
        // 左侧胸腹与脸颊外轮廓向上合拢至头顶
        ctx.bezierCurveTo(-r * 0.52, r * 0.38, -r * 0.66, r * 0.10, -r * 0.60, -r * 0.24);
        ctx.bezierCurveTo(-r * 0.62, -r * 0.58, -r * 0.50, -r * 0.88, -r * 0.24, -r * 0.88);
        ctx.closePath();
        ctx.fill();

        // 近侧后腿褐灰圆爪
        ctx.fillStyle = dogPawGrad;
        ctx.beginPath();
        ctx.ellipse(r * 0.56, r * 0.79, r * 0.15, r * 0.076, 0.04, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(42, 34, 19, 0.40)';
        ctx.lineWidth = Math.max(1.1, r * 0.022);
        ctx.beginPath();
        ctx.moveTo(r * 0.50, r * 0.75);
        ctx.quadraticCurveTo(r * 0.49, r * 0.81, r * 0.51, r * 0.85);
        ctx.moveTo(r * 0.59, r * 0.75);
        ctx.quadraticCurveTo(r * 0.59, r * 0.81, r * 0.61, r * 0.85);
        ctx.stroke();

        // 胸前与下腹米白柔和提亮层（还原参考图浅奶白胸毛过渡）
        var chestG = ctx.createRadialGradient(-r * 0.28, r * 0.24, r * 0.05, -r * 0.20, r * 0.28, r * 0.46);
        chestG.addColorStop(0, 'rgba(255, 248, 224, 0.70)');
        chestG.addColorStop(0.55, 'rgba(255, 242, 198, 0.28)');
        chestG.addColorStop(1, 'rgba(255, 240, 180, 0)');
        ctx.fillStyle = chestG;
        ctx.beginPath();
        ctx.ellipse(-r * 0.22, r * 0.26, r * 0.36, r * 0.26, 0.22, 0, TWO_PI);
        ctx.fill();

        // 5) 近侧前腿（右前腿，最前景立柱感）与褐灰圆爪
        ctx.fillStyle = dogBodyGrad;
        ctx.beginPath();
        ctx.moveTo(-r * 0.16, r * 0.20);
        ctx.quadraticCurveTo(-r * 0.17, r * 0.54, -r * 0.18, r * 0.84);
        ctx.quadraticCurveTo(-r * 0.02, r * 0.92, r * 0.12, r * 0.84);
        ctx.quadraticCurveTo(r * 0.14, r * 0.54, r * 0.14, r * 0.20);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = dogPawGrad;
        ctx.beginPath();
        ctx.ellipse(-r * 0.04, r * 0.86, r * 0.175, r * 0.086, -0.02, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(42, 34, 19, 0.45)';
        ctx.lineWidth = Math.max(1.2, r * 0.024);
        ctx.beginPath();
        ctx.moveTo(-r * 0.11, r * 0.81);
        ctx.quadraticCurveTo(-r * 0.13, r * 0.88, -r * 0.11, r * 0.93);
        ctx.moveTo(-r * 0.01, r * 0.81);
        ctx.quadraticCurveTo(-r * 0.02, r * 0.88, 0, r * 0.93);
        ctx.stroke();

        // 6) 一对高置橄榄褐大折耳（内侧深褐折痕 + 外翻圆角三角耳片）
        // 左折耳
        ctx.save();
        ctx.translate(-r * 0.52, -r * 0.78);
        ctx.rotate(earBounce);
        // 耳折内侧深影
        ctx.fillStyle = '#40311C';
        ctx.beginPath();
        ctx.moveTo(r * 0.14, -r * 0.08);
        ctx.quadraticCurveTo(0, -r * 0.18, -r * 0.12, -r * 0.02);
        ctx.lineTo(-r * 0.04, r * 0.16);
        ctx.closePath();
        ctx.fill();
        // 耳片主体
        ctx.fillStyle = dogEarGrad;
        ctx.beginPath();
        ctx.moveTo(r * 0.12, -r * 0.08);
        ctx.bezierCurveTo(r * 0.02, -r * 0.24, -r * 0.18, -r * 0.12, -r * 0.30, r * 0.04);
        ctx.bezierCurveTo(-r * 0.36, r * 0.14, -r * 0.26, r * 0.36, -r * 0.16, r * 0.34);
        ctx.bezierCurveTo(-r * 0.06, r * 0.30, r * 0.02, r * 0.12, r * 0.12, -r * 0.08);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // 右折耳
        ctx.save();
        ctx.translate(r * 0.04, -r * 0.78);
        ctx.rotate(-earBounce);
        // 耳折内侧深影
        ctx.fillStyle = '#40311C';
        ctx.beginPath();
        ctx.moveTo(-r * 0.14, -r * 0.08);
        ctx.quadraticCurveTo(0, -r * 0.18, r * 0.12, -r * 0.02);
        ctx.lineTo(r * 0.04, r * 0.16);
        ctx.closePath();
        ctx.fill();
        // 耳片主体
        ctx.fillStyle = dogEarGrad;
        ctx.beginPath();
        ctx.moveTo(-r * 0.12, -r * 0.08);
        ctx.bezierCurveTo(-r * 0.02, -r * 0.24, r * 0.18, -r * 0.12, r * 0.32, r * 0.04);
        ctx.bezierCurveTo(r * 0.38, r * 0.14, r * 0.28, r * 0.36, r * 0.18, r * 0.34);
        ctx.bezierCurveTo(r * 0.08, r * 0.30, -r * 0.02, r * 0.12, -r * 0.12, -r * 0.08);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // 7) 核心亮点：「奶狗的笑」—— 弯月眯眯笑眼 + 鼓起软萌苹果肌 + 超大露齿咧嘴笑
        var fx = -r * 0.23;

        // 鼓起的软萌笑脸颊高光（双颊苹果肌与眉间受光）
        var cheekHiL = ctx.createRadialGradient(fx - r * 0.22, -r * 0.45, r * 0.02, fx - r * 0.22, -r * 0.45, r * 0.14);
        cheekHiL.addColorStop(0, 'rgba(255, 250, 206, 0.52)');
        cheekHiL.addColorStop(1, 'rgba(255, 242, 172, 0)');
        ctx.fillStyle = cheekHiL;
        ctx.beginPath();
        ctx.ellipse(fx - r * 0.22, -r * 0.45, r * 0.13, r * 0.08, -0.12, 0, TWO_PI);
        ctx.fill();

        var cheekHiR = ctx.createRadialGradient(fx + r * 0.22, -r * 0.45, r * 0.02, fx + r * 0.22, -r * 0.45, r * 0.14);
        cheekHiR.addColorStop(0, 'rgba(255, 250, 206, 0.52)');
        cheekHiR.addColorStop(1, 'rgba(255, 242, 172, 0)');
        ctx.fillStyle = cheekHiR;
        ctx.beginPath();
        ctx.ellipse(fx + r * 0.22, -r * 0.45, r * 0.13, r * 0.08, 0.12, 0, TWO_PI);
        ctx.fill();

        // 下眼睑笑肌柔和暖影弧（让眯眼笑有立体挤压感）
        ctx.fillStyle = 'rgba(164, 118, 28, 0.20)';
        ctx.beginPath();
        ctx.ellipse(fx - r * 0.21, -r * 0.51, r * 0.115, r * 0.045, -0.06, 0, TWO_PI);
        ctx.ellipse(fx + r * 0.21, -r * 0.51, r * 0.115, r * 0.045, 0.06, 0, TWO_PI);
        ctx.fill();

        // 一对月牙形弯弯笑眼（中段略厚、两端尖收，还原参考图眯眼大笑神态）
        ctx.fillStyle = '#18120E';
        // 左笑眼
        ctx.beginPath();
        ctx.moveTo(fx - r * 0.32, -r * 0.545);
        ctx.quadraticCurveTo(fx - r * 0.22, -r * 0.625, fx - r * 0.11, -r * 0.552);
        ctx.quadraticCurveTo(fx - r * 0.22, -r * 0.582, fx - r * 0.32, -r * 0.545);
        ctx.closePath();
        ctx.fill();
        // 右笑眼
        ctx.beginPath();
        ctx.moveTo(fx + r * 0.11, -r * 0.552);
        ctx.quadraticCurveTo(fx + r * 0.22, -r * 0.625, fx + r * 0.32, -r * 0.545);
        ctx.quadraticCurveTo(fx + r * 0.22, -r * 0.582, fx + r * 0.11, -r * 0.552);
        ctx.closePath();
        ctx.fill();

        // 标志性大张咧嘴笑腔（上唇平直微弯、下颌深 U 弧度）
        var mouthTopY = -r * 0.38;
        var mouthBotY = -r * 0.03 + laughOpen;
        var mouthHalfW = r * 0.245;

        // 下巴底缘立体暗影（凸显大笑时鼓起的圆润下颌）
        ctx.fillStyle = 'rgba(154, 106, 22, 0.26)';
        ctx.beginPath();
        ctx.ellipse(fx, mouthBotY + r * 0.045, r * 0.19, r * 0.055, 0, 0, TWO_PI);
        ctx.fill();

        // 口腔内腔路径（先填充深棕黑口腔，再用 clip 绘制整齐上下白牙与暗红深喉）
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(fx - mouthHalfW, mouthTopY + r * 0.006);
        ctx.quadraticCurveTo(fx, mouthTopY + r * 0.022, fx + mouthHalfW, mouthTopY + r * 0.006);
        ctx.bezierCurveTo(
          fx + mouthHalfW * 0.96, mouthTopY + r * 0.18,
          fx + mouthHalfW * 0.56, mouthBotY,
          fx, mouthBotY
        );
        ctx.bezierCurveTo(
          fx - mouthHalfW * 0.56, mouthBotY,
          fx - mouthHalfW * 0.96, mouthTopY + r * 0.18,
          fx - mouthHalfW, mouthTopY + r * 0.006
        );
        ctx.closePath();

        var mouthCavG = ctx.createRadialGradient(fx, mouthTopY + r * 0.17, r * 0.02, fx, mouthTopY + r * 0.16, r * 0.27);
        mouthCavG.addColorStop(0, '#140908');
        mouthCavG.addColorStop(0.75, '#2A1412');
        mouthCavG.addColorStop(1, '#44201C');
        ctx.fillStyle = mouthCavG;
        ctx.fill();
        ctx.clip();

        // 深口腔内微露暗红舌影层次（克制不抢白牙对比）
        ctx.fillStyle = 'rgba(92, 38, 34, 0.58)';
        ctx.beginPath();
        ctx.ellipse(fx, mouthBotY - r * 0.035, r * 0.15, r * 0.075, 0, 0, TWO_PI);
        ctx.fill();

        // 上排整齐亮白大笑牙（带轻微圆润牙缘起伏与柔和灰白底影）
        var topTeethH = r * 0.068;
        var topTeethG = ctx.createLinearGradient(fx, mouthTopY, fx, mouthTopY + topTeethH);
        topTeethG.addColorStop(0, '#E3DBD0');
        topTeethG.addColorStop(0.28, '#FFFDF9');
        topTeethG.addColorStop(1, '#EFE8DD');
        ctx.fillStyle = topTeethG;
        ctx.beginPath();
        ctx.moveTo(fx - mouthHalfW * 0.88, mouthTopY - r * 0.01);
        ctx.lineTo(fx + mouthHalfW * 0.88, mouthTopY - r * 0.01);
        ctx.quadraticCurveTo(fx + mouthHalfW * 0.78, mouthTopY + topTeethH * 0.88, fx + mouthHalfW * 0.45, mouthTopY + topTeethH);
        ctx.quadraticCurveTo(fx, mouthTopY + topTeethH * 1.12, fx - mouthHalfW * 0.45, mouthTopY + topTeethH);
        ctx.quadraticCurveTo(fx - mouthHalfW * 0.78, mouthTopY + topTeethH * 0.88, fx - mouthHalfW * 0.88, mouthTopY - r * 0.01);
        ctx.closePath();
        ctx.fill();

        // 上牙轻微齿缝刻画（柔和淡灰褐，不脏乱）
        ctx.strokeStyle = 'rgba(130, 114, 98, 0.34)';
        ctx.lineWidth = Math.max(0.9, r * 0.016);
        ctx.beginPath();
        for (var ti = -2; ti <= 2; ti++) {
          var tx = fx + ti * r * 0.072;
          ctx.moveTo(tx, mouthTopY + r * 0.012);
          ctx.lineTo(tx, mouthTopY + topTeethH * 0.96);
        }
        ctx.stroke();

        // 下排 U 形弯白牙（内收于下唇内侧，还原参考图露下牙的魔性喜感）
        var botTeethG = ctx.createLinearGradient(fx, mouthBotY - r * 0.11, fx, mouthBotY - r * 0.01);
        botTeethG.addColorStop(0, '#FFFDF9');
        botTeethG.addColorStop(0.75, '#E8DFD3');
        botTeethG.addColorStop(1, '#CFC4B4');
        ctx.fillStyle = botTeethG;
        ctx.beginPath();
        ctx.moveTo(fx - r * 0.135, mouthBotY - r * 0.115);
        ctx.quadraticCurveTo(fx - r * 0.115, mouthBotY - r * 0.028, fx, mouthBotY - r * 0.022);
        ctx.quadraticCurveTo(fx + r * 0.115, mouthBotY - r * 0.028, fx + r * 0.135, mouthBotY - r * 0.115);
        ctx.quadraticCurveTo(fx + r * 0.095, mouthBotY - r * 0.068, fx, mouthBotY - r * 0.064);
        ctx.quadraticCurveTo(fx - r * 0.095, mouthBotY - r * 0.068, fx - r * 0.135, mouthBotY - r * 0.115);
        ctx.closePath();
        ctx.fill();

        // 下牙轻微齿缝
        ctx.strokeStyle = 'rgba(128, 112, 96, 0.34)';
        ctx.lineWidth = Math.max(0.85, r * 0.015);
        ctx.beginPath();
        ctx.moveTo(fx - r * 0.048, mouthBotY - r * 0.068);
        ctx.lineTo(fx - r * 0.042, mouthBotY - r * 0.028);
        ctx.moveTo(fx + r * 0.048, mouthBotY - r * 0.068);
        ctx.lineTo(fx + r * 0.042, mouthBotY - r * 0.028);
        ctx.stroke();

        ctx.restore();

        // 口腔外圈柔和唇缘描边（清晰利落，图鉴缩略下轮廓不糊）
        ctx.strokeStyle = '#3C2217';
        ctx.lineWidth = Math.max(1.2, r * 0.028);
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(fx - mouthHalfW, mouthTopY + r * 0.006);
        ctx.quadraticCurveTo(fx, mouthTopY + r * 0.022, fx + mouthHalfW, mouthTopY + r * 0.006);
        ctx.bezierCurveTo(
          fx + mouthHalfW * 0.96, mouthTopY + r * 0.18,
          fx + mouthHalfW * 0.56, mouthBotY,
          fx, mouthBotY
        );
        ctx.bezierCurveTo(
          fx - mouthHalfW * 0.56, mouthBotY,
          fx - mouthHalfW * 0.96, mouthTopY + r * 0.18,
          fx - mouthHalfW, mouthTopY + r * 0.006
        );
        ctx.closePath();
        ctx.stroke();

        // 8) 额头与背部哑光软陶柔和顶光
        drawClayGloss(ctx, -r * 0.26, -r * 0.74, r * 0.20, r * 0.095, -0.12, 0.34);
        drawClayGloss(ctx, r * 0.36, -r * 0.02, r * 0.22, r * 0.085, 0.22, 0.22);
        break;
      }

      case 'rooster': {
        // 奶鸡：大红波浪鸡冠 + 盛开五羽扇形尾羽 + 圆滚鸡肚 + 小巧橙黄尖喙
        ctx.fillStyle = clayGrad(ctx, -r * 0.72, -r * 0.1, r * 0.82);
        for (var fi = 0; fi < 5; fi++) {
          ctx.save();
          ctx.translate(-r * 0.42, r * 0.06);
          ctx.rotate(-0.92 + fi * 0.36);
          ctx.beginPath();
          ctx.ellipse(-r * 0.4, 0, r * 0.46, r * 0.17, 0, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }
        // 大红三瓣鸡冠
        ctx.fillStyle = redClayGrad(ctx, r * 0.05, -r * 0.96, r * 0.44);
        ctx.beginPath();
        ctx.arc(-r * 0.16, -r * 0.88, r * 0.16, 0, TWO_PI);
        ctx.arc(r * 0.02, -r * 1.0, r * 0.2, 0, TWO_PI);
        ctx.arc(r * 0.22, -r * 0.9, r * 0.16, 0, TWO_PI);
        ctx.fill();
        // 双脚
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(-r * 0.18, r * 0.82, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.26, r * 0.82, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.fill();
        // 圆滚鸡身 + 头
        ctx.beginPath();
        ctx.ellipse(r * 0.05, r * 0.2, r * 0.72, r * 0.62, 0, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 0.12, -r * 0.46, r * 0.42, 0, TWO_PI);
        ctx.fill();
        // 翅膀
        ctx.fillStyle = clayGrad(ctx, -r * 0.1, r * 0.12, r * 0.44);
        ctx.beginPath();
        ctx.ellipse(-r * 0.12, r * 0.22, r * 0.36, r * 0.25, 0.3, 0, TWO_PI);
        ctx.fill();
        // 微微翘起的小喙
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(r * 0.48, -r * 0.44);
        ctx.lineTo(r * 0.66, -r * 0.38);
        ctx.lineTo(r * 0.46, -r * 0.3);
        ctx.closePath();
        ctx.fill();
        drawNaiEye(ctx, r * 0.04, -r * 0.54, r * 0.11);
        drawNaiEye(ctx, r * 0.38, -r * 0.54, r * 0.1);
        drawGentleSmile(ctx, r * 0.26, -r * 0.34, r * 0.22, r * 0.06, 1.8);
        break;
      }

      case 'sheep': {
        // 奶羊（美术升级·统一奶黄色）：蓬松奶黄云朵绒团身躯 + 双螺旋鎏金大绵羊角 + 鎏金胸前围领 + 额前菱形金印
        drawRoundedCapsule(ctx, -r * 0.38, r * 0.38, -r * 0.84, r * 0.68, r * 0.15, bodyFill);
        drawRoundedCapsule(ctx, -r * 0.02, r * 0.46, -r * 0.20, r * 0.84, r * 0.15, bodyFill);
        drawRoundedCapsule(ctx, r * 0.54, r * 0.38, r * 0.80, r * 0.64, r * 0.14, bodyFill);
        ctx.fillStyle = '#5C503C';
        ctx.beginPath();
        ctx.ellipse(-r * 0.88, r * 0.70, r * 0.16, r * 0.11, -0.3, 0, TWO_PI);
        ctx.ellipse(-r * 0.22, r * 0.87, r * 0.16, r * 0.11, 0.1, 0, TWO_PI);
        ctx.ellipse(r * 0.84, r * 0.66, r * 0.14, r * 0.10, 0.25, 0, TWO_PI);
        ctx.fill();

        // 1) 蓬松奶黄云朵羊毛绒团身躯（基础奶黄躯干 + 7 团错落暖奶黄绒毛团 + 顶部柔光高光弧）
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(r * 0.14, r * 0.16, r * 0.76, r * 0.50, 0, 0, TWO_PI);
        ctx.fill();

        var woolPuffs = [
          { x: -r * 0.36, y: r * 0.14, rad: r * 0.31, col: '#F8CE52', hi: false },
          { x: -r * 0.08, y: r * 0.38, rad: r * 0.30, col: '#F4C13A', hi: false },
          { x: r * 0.34, y: r * 0.40, rad: r * 0.31, col: '#F6C846', hi: false },
          { x: r * 0.74, y: r * 0.18, rad: r * 0.32, col: '#FDDC6E', hi: true },
          { x: r * 0.56, y: -r * 0.18, rad: r * 0.33, col: '#FFE585', hi: true },
          { x: r * 0.16, y: -r * 0.26, rad: r * 0.35, col: '#FFEB99', hi: true },
          { x: -r * 0.18, y: -r * 0.12, rad: r * 0.30, col: '#FFE178', hi: true }
        ];
        for (var wpi = 0; wpi < woolPuffs.length; wpi++) {
          var wp = woolPuffs[wpi];
          ctx.fillStyle = wp.col;
          ctx.beginPath();
          ctx.arc(wp.x, wp.y, wp.rad, 0, TWO_PI);
          ctx.fill();
          ctx.strokeStyle = 'rgba(184, 126, 22, 0.42)';
          ctx.lineWidth = Math.max(1.2, r * 0.04);
          ctx.stroke();
          if (wp.hi) {
            ctx.strokeStyle = 'rgba(255, 251, 220, 0.74)';
            ctx.lineWidth = Math.max(1.4, r * 0.055);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(wp.x, wp.y, wp.rad * 0.76, -Math.PI * 0.82, -Math.PI * 0.22);
            ctx.stroke();
          }
        }

        // 2) 鎏金胸前围领与小圆徽
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#92400E';
        ctx.lineWidth = Math.max(4.4, r * 0.155);
        ctx.beginPath();
        ctx.arc(-r * 0.26, -r * 0.06, r * 0.34, 0.25, 2.05);
        ctx.stroke();
        ctx.strokeStyle = '#D97706';
        ctx.lineWidth = Math.max(3.2, r * 0.11);
        ctx.stroke();
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = Math.max(1.4, r * 0.048);
        ctx.beginPath();
        ctx.arc(-r * 0.26, -r * 0.06, r * 0.34, 0.38, 1.92);
        ctx.stroke();
        // 围领中央金色小圆徽
        var medX = -r * 0.36;
        var medY = r * 0.27;
        ctx.fillStyle = '#B45309';
        ctx.beginPath();
        ctx.arc(medX, medY, r * 0.115, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(medX, medY, r * 0.088, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#FEF9C3';
        ctx.beginPath();
        ctx.arc(medX - r * 0.024, medY - r * 0.024, r * 0.032, 0, TWO_PI);
        ctx.fill();
        ctx.restore();

        // 头部与垂耳
        var hx = -r * 0.32;
        var hy = -r * 0.36;
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(hx - r * 0.48, hy - r * 0.10, r * 0.23, r * 0.11, 0.35, 0, TWO_PI);
        ctx.ellipse(hx + r * 0.48, hy - r * 0.10, r * 0.23, r * 0.11, -0.35, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(hx, hy, r * 0.45, r * 0.42, 0, 0, TWO_PI);
        ctx.fill();
        // 头顶小团奶黄云朵绒毛
        ctx.fillStyle = '#FFE585';
        ctx.beginPath();
        ctx.arc(hx - r * 0.14, hy - r * 0.36, r * 0.16, 0, TWO_PI);
        ctx.arc(hx + r * 0.02, hy - r * 0.41, r * 0.18, 0, TWO_PI);
        ctx.arc(hx + r * 0.17, hy - r * 0.35, r * 0.15, 0, TWO_PI);
        ctx.fill();

        // 3) 双螺旋鎏金大绵羊角（向两侧外展再向下前卷曲 + #D97706->#FDE047 多层描边 + 3 道暗金角节横纹）
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (var hs = -1; hs <= 1; hs += 2) {
          var h0x = hx + hs * r * 0.20;
          var h0y = hy - r * 0.32;
          var c1x = hx + hs * r * 0.66;
          var c1y = hy - r * 0.68;
          var c2x = hx + hs * r * 0.96;
          var c2y = hy - r * 0.04;
          var h1x = hx + hs * r * 0.68;
          var h1y = hy + r * 0.18;
          var c3x = hx + hs * r * 0.52;
          var c3y = hy + r * 0.28;
          var c4x = hx + hs * r * 0.42;
          var c4y = hy + r * 0.05;
          var h2x = hx + hs * r * 0.56;
          var h2y = hy - r * 0.06;

          // 暗金外沿描边
          ctx.strokeStyle = '#92400E';
          ctx.lineWidth = Math.max(5.8, r * 0.21);
          ctx.beginPath();
          ctx.moveTo(h0x, h0y);
          ctx.bezierCurveTo(c1x, c1y, c2x, c2y, h1x, h1y);
          ctx.bezierCurveTo(c3x, c3y, c4x, c4y, h2x, h2y);
          ctx.stroke();

          // 鎏金中层 (#D97706)
          ctx.strokeStyle = '#D97706';
          ctx.lineWidth = Math.max(4.4, r * 0.16);
          ctx.stroke();

          // 暖金过渡 (#F59E0B)
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = Math.max(3.0, r * 0.11);
          ctx.stroke();

          // 亮金高光脊 (#FDE047)
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = Math.max(1.5, r * 0.055);
          ctx.beginPath();
          ctx.moveTo(h0x, h0y - r * 0.02);
          ctx.bezierCurveTo(c1x, c1y - r * 0.02, c2x - hs * r * 0.03, c2y - r * 0.02, h1x, h1y - r * 0.01);
          ctx.stroke();

          // 3 道暗金色角节横纹
          var ridges = [
            { x: hx + hs * r * 0.46, y: hy - r * 0.42, ang: hs * 0.55 },
            { x: hx + hs * r * 0.72, y: hy - r * 0.24, ang: hs * 1.18 },
            { x: hx + hs * r * 0.76, y: hy + r * 0.02, ang: hs * 1.85 }
          ];
          ctx.strokeStyle = '#78350F';
          ctx.lineWidth = Math.max(1.3, r * 0.045);
          for (var ri = 0; ri < ridges.length; ri++) {
            var rg = ridges[ri];
            var rLen = r * 0.085;
            var rdx = Math.cos(rg.ang) * rLen;
            var rdy = Math.sin(rg.ang) * rLen;
            ctx.beginPath();
            ctx.moveTo(rg.x - rdx, rg.y - rdy);
            ctx.lineTo(rg.x + rdx, rg.y + rdy);
            ctx.stroke();
          }
        }
        ctx.restore();

        // 4) 额前发光菱形金印（零 shadowBlur，径向渐变 + 亮金菱形）
        var gemX = hx;
        var gemY = hy - r * 0.18;
        var gemPulse = 0.82 + 0.18 * Math.sin((time || 0) * 6.5);
        var gemGlowR = r * 0.17;
        var gemG = ctx.createRadialGradient(gemX, gemY, gemGlowR * 0.1, gemX, gemY, gemGlowR);
        gemG.addColorStop(0, 'rgba(254, 249, 195, ' + (0.90 * gemPulse).toFixed(2) + ')');
        gemG.addColorStop(0.55, 'rgba(250, 204, 21, ' + (0.45 * gemPulse).toFixed(2) + ')');
        gemG.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = gemG;
        ctx.beginPath();
        ctx.arc(gemX, gemY, gemGlowR, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = '#FACC15';
        ctx.strokeStyle = '#92400E';
        ctx.lineWidth = Math.max(1.0, r * 0.032);
        ctx.beginPath();
        ctx.moveTo(gemX, gemY - r * 0.105);
        ctx.lineTo(gemX + r * 0.072, gemY);
        ctx.lineTo(gemX, gemY + r * 0.105);
        ctx.lineTo(gemX - r * 0.072, gemY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FEF9C3';
        ctx.beginPath();
        ctx.moveTo(gemX, gemY - r * 0.055);
        ctx.lineTo(gemX + r * 0.035, gemY);
        ctx.lineTo(gemX, gemY + r * 0.055);
        ctx.lineTo(gemX - r * 0.035, gemY);
        ctx.closePath();
        ctx.fill();

        drawNaiEye(ctx, -r * 0.5, -r * 0.34, r * 0.105);
        drawNaiEye(ctx, -r * 0.14, -r * 0.34, r * 0.105);
        drawGentleSmile(ctx, -r * 0.32, -r * 0.15, r * 0.26, r * 0.085, 1.8);
        break;
      }

      case 'rat': {
        // 奶鼠：超大标志性圆鼠耳（粉耳窝）+ 梨形胖身 + 细长翘鼠尾
        ctx.strokeStyle = '#C99B62';
        ctx.lineWidth = Math.max(2.2, r * 0.085);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.56, r * 0.64);
        ctx.quadraticCurveTo(r * 1.18, r * 0.8, r * 1.24, r * 0.4);
        ctx.stroke();

        var earPos = [[-r * 0.62, -r * 0.68], [r * 0.62, -r * 0.68]];
        for (var ei = 0; ei < 2; ei++) {
          ctx.fillStyle = clayGrad(ctx, earPos[ei][0], earPos[ei][1], r * 0.42);
          ctx.beginPath();
          ctx.arc(earPos[ei][0], earPos[ei][1], r * 0.39, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = 'rgba(236, 166, 134, 0.56)';
          ctx.beginPath();
          ctx.arc(earPos[ei][0], earPos[ei][1] + r * 0.03, r * 0.23, 0, TWO_PI);
          ctx.fill();
        }
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(-r * 0.28, r * 0.82, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.28, r * 0.82, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.78);
        ctx.bezierCurveTo(r * 0.54, -r * 0.74, r * 0.82, 0, r * 0.72, r * 0.55);
        ctx.bezierCurveTo(r * 0.58, r * 0.88, -r * 0.58, r * 0.88, -r * 0.72, r * 0.55);
        ctx.bezierCurveTo(-r * 0.82, 0, -r * 0.54, -r * 0.74, 0, -r * 0.78);
        ctx.fill();
        drawRoundedCapsule(ctx, -r * 0.58, 0, -r * 0.9, -r * 0.3, r * 0.14, bodyFill);
        drawRoundedCapsule(ctx, r * 0.58, r * 0.12, r * 0.84, r * 0.36, r * 0.12, bodyFill);
        drawNaiEye(ctx, -r * 0.22, -r * 0.36, r * 0.12);
        drawNaiEye(ctx, r * 0.24, -r * 0.36, r * 0.12);
        drawGentleSmile(ctx, 0, -r * 0.18, r * 0.3, r * 0.09, 1.8);
        break;
      }

      case 'pig': {
        // 奶猪：憨态侧躺胖身 + 折耳 + 醒目凸起双孔猪鼻
        var pigFill = clayGrad(ctx, 0, 0, r * 1.15, {
          hi: '#FFF5C4', mid: '#FFDA6B', warm: '#F2AE30', deep: '#CC7D18'
        });
        ctx.fillStyle = pigFill;
        ctx.beginPath();
        ctx.ellipse(r * 0.12, r * 0.24, r * 0.86, r * 0.58, -0.08, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, r * 0.32, r * 0.48, r * 0.74, r * 0.68, r * 0.2, pigFill);
        ctx.beginPath();
        ctx.arc(-r * 0.32, -r * 0.22, r * 0.52, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-r * 0.78, -r * 0.36, r * 0.17, r * 0.26, 0.55, 0, TWO_PI);
        ctx.ellipse(-r * 0.04, -r * 0.68, r * 0.26, r * 0.15, 0.3, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, -r * 0.66, r * 0.44, -r * 0.56, r * 0.06, r * 0.16, pigFill);
        // 立体凸起猪鼻与清晰双鼻孔
        ctx.fillStyle = clayGrad(ctx, -r * 0.26, -r * 0.14, r * 0.26, {
          hi: '#FFE5B4', mid: '#F4B956', warm: '#DA952E', deep: '#B06E18'
        });
        ctx.beginPath();
        ctx.ellipse(-r * 0.26, -r * 0.14, r * 0.22, r * 0.16, -0.18, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#4A2C0E';
        ctx.beginPath();
        ctx.ellipse(-r * 0.33, -r * 0.13, r * 0.045, r * 0.06, -0.2, 0, TWO_PI);
        ctx.ellipse(-r * 0.19, -r * 0.15, r * 0.045, r * 0.06, -0.2, 0, TWO_PI);
        ctx.fill();
        drawNaiEye(ctx, -r * 0.54, -r * 0.28, r * 0.1);
        drawNaiEye(ctx, -r * 0.14, -r * 0.42, r * 0.1);
        drawGentleSmile(ctx, -r * 0.2, r * 0.07, r * 0.26, r * 0.08, 1.8);
        break;
      }

      case 'horse': {
        // 奶马：丝滑圆筒长颈无缝衔接圆头 + 四腿奔腾姿势 + 飘逸奶黄马尾
        var gallop = Math.sin(time * 9) * r * 0.12;
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.moveTo(-r * 0.68, 0);
        ctx.quadraticCurveTo(-r * 1.1, r * 0.24, -r * 0.98, r * 0.68);
        ctx.quadraticCurveTo(-r * 0.74, r * 0.56, -r * 0.62, r * 0.16);
        ctx.closePath();
        ctx.fill();
        drawRoundedCapsule(ctx, -r * 0.56, r * 0.28, -r * 0.66 - gallop * 0.4, r * 0.88, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, -r * 0.26, r * 0.28, -r * 0.18 + gallop * 0.3, r * 0.84, r * 0.15, bodyFill);
        drawRoundedCapsule(ctx, r * 0.34, r * 0.28, r * 0.36 - gallop * 0.3, r * 0.88, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, r * 0.48, r * 0.18, r * 0.88, r * 0.44 + gallop * 0.35, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, r * 0.88, r * 0.44 + gallop * 0.35, r * 0.74, r * 0.78, r * 0.14, bodyFill);
        ctx.beginPath();
        ctx.ellipse(-r * 0.04, r * 0.14, r * 0.76, r * 0.39, 0, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, r * 0.34, r * 0.08, r * 0.52, -r * 0.8, r * 0.32, bodyFill);
        drawClayGloss(ctx, r * 0.42, -r * 0.86, r * 0.18, r * 0.1, -0.3, 0.35);
        drawNaiEye(ctx, r * 0.38, -r * 0.78, r * 0.1);
        drawNaiEye(ctx, r * 0.7, -r * 0.78, r * 0.1);
        drawGentleSmile(ctx, r * 0.54, -r * 0.6, r * 0.26, r * 0.07, 1.8);
        break;
      }

      case 'dragon':
      default: {
        // 精修奶龙（严格还原图 1）：哑光粘土明黄直立胖小龙、分叉小黄龙角与尖小耳、薄荷绿眼圈+圆黑瞳+微笑嘴、后颈至背脊一排小黄三角背刺、翘起弯尾、胸前一对小短手
        var drPal = { hi: '#FFF8BF', mid: '#FDE064', warm: '#E8B338', deep: '#C2871B' };
        var drBackPal = { hi: '#FCE274', mid: '#E8B63E', warm: '#CA9020', deep: '#9E6B12' };
        var drFill = clayGrad(ctx, r * 0.08, -r * 0.12, r * 1.20, drPal);
        var drBackFill = clayGrad(ctx, -r * 0.18, 0, r * 1.05, drBackPal);
        var drTailWag = Math.sin(time * 5.8) * r * 0.05;

        // 1) 翘起弯尾（从左后臀粗实向上翘起，尾尖优雅向外微弯）
        ctx.fillStyle = drFill;
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, r * 0.52);
        ctx.bezierCurveTo(-r * 0.88, r * 0.42, -r * 0.96, -r * 0.08, -r * 0.94, -r * 0.34 + drTailWag);
        ctx.bezierCurveTo(-r * 0.94, -r * 0.50 + drTailWag, -r * 1.12, -r * 0.54 + drTailWag, -r * 1.16, -r * 0.42 + drTailWag);
        ctx.bezierCurveTo(-r * 1.20, -r * 0.34 + drTailWag, -r * 1.06, -r * 0.36 + drTailWag, -r * 0.98, -r * 0.24 + drTailWag);
        ctx.bezierCurveTo(-r * 0.78, -r * 0.04, -r * 0.70, r * 0.14, -r * 0.52, r * 0.18);
        ctx.closePath();
        ctx.fill();

        // 2) 沿后颈到背脊一排小黄三角背刺（7 枚圆润明黄小三角刺）
        var spikes = [
          { x: -r * 0.22, y: -r * 0.54, ang: -2.86, sz: r * 0.115 },
          { x: -r * 0.26, y: -r * 0.40, ang: -2.92, sz: r * 0.125 },
          { x: -r * 0.30, y: -r * 0.26, ang: -2.86, sz: r * 0.130 },
          { x: -r * 0.34, y: -r * 0.12, ang: -2.72, sz: r * 0.130 },
          { x: -r * 0.42, y:  r * 0.00, ang: -2.42, sz: r * 0.125 },
          { x: -r * 0.54, y:  r * 0.08, ang: -2.14, sz: r * 0.118 },
          { x: -r * 0.66, y:  r * 0.12, ang: -1.92, sz: r * 0.105 }
        ];
        ctx.fillStyle = drBackFill;
        for (var spk = 0; spk < spikes.length; spk++) {
          var sp = spikes[spk];
          ctx.save();
          ctx.translate(sp.x, sp.y);
          ctx.rotate(sp.ang);
          ctx.beginPath();
          ctx.moveTo(0, -sp.sz * 0.58);
          ctx.quadraticCurveTo(sp.sz * 1.18, 0, 0, sp.sz * 0.58);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // 3) 后侧短腿 + 前侧敦实短腿与圆润扁平脚掌
        drawRoundedCapsule(ctx, r * 0.22, r * 0.44, r * 0.34, r * 0.80, r * 0.21, drBackFill);
        ctx.fillStyle = drBackFill;
        ctx.beginPath();
        ctx.ellipse(r * 0.40, r * 0.86, r * 0.23, r * 0.11, 0, 0, TWO_PI);
        ctx.fill();

        drawRoundedCapsule(ctx, -r * 0.26, r * 0.48, -r * 0.34, r * 0.84, r * 0.23, drFill);
        ctx.fillStyle = drFill;
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, r * 0.90, r * 0.25, r * 0.115, 0, 0, TWO_PI);
        ctx.fill();

        // 4) 远侧胸前小短手（微暗立体层次）
        drawRoundedCapsule(ctx, r * 0.38, -r * 0.02, r * 0.72, -r * 0.06, r * 0.145, drBackFill);
        drawRoundedCapsule(ctx, r * 0.70, -r * 0.06, r * 0.74, -r * 0.20, r * 0.115, drBackFill);

        // 5) 直立胖小龙躯干 + 粗颈 + 圆鼓胖脑袋（一体化柔和粘土曲线）
        ctx.fillStyle = drFill;
        ctx.beginPath();
        ctx.moveTo(r * 0.18, -r * 0.88);
        ctx.bezierCurveTo(r * 0.52, -r * 0.86, r * 0.62, -r * 0.56, r * 0.54, -r * 0.32);
        ctx.bezierCurveTo(r * 0.48, -r * 0.14, r * 0.62, r * 0.16, r * 0.52, r * 0.52);
        ctx.bezierCurveTo(r * 0.38, r * 0.78, -r * 0.32, r * 0.80, -r * 0.56, r * 0.54);
        ctx.bezierCurveTo(-r * 0.76, r * 0.32, -r * 0.66, -r * 0.04, -r * 0.36, -r * 0.16);
        ctx.bezierCurveTo(-r * 0.26, -r * 0.32, -r * 0.28, -r * 0.66, -r * 0.12, -r * 0.82);
        ctx.quadraticCurveTo(r * 0.02, -r * 0.90, r * 0.18, -r * 0.88);
        ctx.closePath();
        ctx.fill();

        // 胖肚腩哑光柔和提亮
        var drBellyG = ctx.createRadialGradient(r * 0.18, r * 0.22, r * 0.06, r * 0.12, r * 0.24, r * 0.50);
        drBellyG.addColorStop(0, 'rgba(255, 252, 218, 0.38)');
        drBellyG.addColorStop(1, 'rgba(255, 240, 160, 0)');
        ctx.fillStyle = drBellyG;
        ctx.beginPath();
        ctx.ellipse(r * 0.12, r * 0.24, r * 0.44, r * 0.40, 0.12, 0, TWO_PI);
        ctx.fill();

        // 6) 一对尖小耳 + 分叉小黄龙角（还原图 1 头顶细节）
        // 尖小耳（左右对称略向外斜翘）
        ctx.fillStyle = drBackFill;
        ctx.beginPath();
        ctx.moveTo(r * 0.38, -r * 0.74);
        ctx.quadraticCurveTo(r * 0.60, -r * 0.82, r * 0.58, -r * 0.66);
        ctx.quadraticCurveTo(r * 0.50, -r * 0.62, r * 0.36, -r * 0.64);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = drFill;
        ctx.beginPath();
        ctx.moveTo(-r * 0.14, -r * 0.72);
        ctx.quadraticCurveTo(-r * 0.38, -r * 0.82, -r * 0.34, -r * 0.62);
        ctx.quadraticCurveTo(-r * 0.24, -r * 0.58, -r * 0.12, -r * 0.62);
        ctx.closePath();
        ctx.fill();

        // 右/前侧分叉小黄龙角
        drawRoundedCapsule(ctx, r * 0.32, -r * 0.78, r * 0.48, -r * 1.08, r * 0.062, drBackFill);
        drawRoundedCapsule(ctx, r * 0.38, -r * 0.90, r * 0.56, -r * 0.96, r * 0.044, drBackFill);
        // 左/后侧分叉小黄龙角
        drawRoundedCapsule(ctx, -r * 0.04, -r * 0.78, -r * 0.20, -r * 1.10, r * 0.066, drFill);
        drawRoundedCapsule(ctx, -r * 0.10, -r * 0.92, -r * 0.28, -r * 0.98, r * 0.046, drFill);

        // 7) 薄荷绿眼圈配圆黑瞳 + 温柔微笑嘴
        var drEyes = [
          { x: r * 0.04, y: -r * 0.56, er: r * 0.122 },
          { x: r * 0.44, y: -r * 0.57, er: r * 0.114 }
        ];
        for (var dei = 0; dei < drEyes.length; dei++) {
          var de = drEyes[dei];
          var dEyeG = ctx.createRadialGradient(de.x - de.er * 0.2, de.y - de.er * 0.2, de.er * 0.18, de.x, de.y, de.er * 1.24);
          dEyeG.addColorStop(0, '#CFE2B5');
          dEyeG.addColorStop(0.68, '#A9C391');
          dEyeG.addColorStop(1, '#849E70');
          ctx.fillStyle = dEyeG;
          ctx.beginPath();
          ctx.arc(de.x, de.y, de.er * 1.22, 0, TWO_PI);
          ctx.fill();

          ctx.fillStyle = '#141614';
          ctx.beginPath();
          ctx.arc(de.x + de.er * 0.06, de.y, de.er * 0.78, 0, TWO_PI);
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
          ctx.beginPath();
          ctx.arc(de.x - de.er * 0.18, de.y - de.er * 0.26, de.er * 0.23, 0, TWO_PI);
          ctx.fill();
        }
        drawGentleSmile(ctx, r * 0.26, -r * 0.37, r * 0.28, r * 0.07, Math.max(1.5, r * 0.044));

        // 8) 近侧胸前小短手（向前上方圆润曲起，配柔和哑光高光）
        drawRoundedCapsule(ctx, -r * 0.12, r * 0.04, r * 0.26, r * 0.00, r * 0.155, drFill);
        drawRoundedCapsule(ctx, r * 0.24, r * 0.00, r * 0.30, -r * 0.14, r * 0.125, drFill);
        drawClayGloss(ctx, r * 0.14, -r * 0.74, r * 0.18, r * 0.08, -0.18, 0.34);
        drawClayGloss(ctx, r * 0.20, -r * 0.08, r * 0.10, r * 0.055, -0.3, 0.28);
        break;
      }
    }

    ctx.restore();
  }

  /* ========================================================================
     6. 5 位奶家族谱和平彩蛋 Boss（严格还原参考图：豆奶 / 奶蛋 / 奶茶 / 西格玛奶 / 奶屎）
     ======================================================================== */
  function drawNaidanEggCore(ctx, r, phase, isFused, time, isRolling) {
    // 1) 奶油粘土蛋壳主体（三阶段/融合色泽更暖更灼热，保留哑光粘土立体感）
    var eggPal = isFused
      ? { hi: '#FFFEEB', mid: '#FDE068', warm: '#EA9A28', deep: '#B85414' }
      : (phase >= 3
        ? { hi: '#FFFDE6', mid: '#F9D976', warm: '#E59D32', deep: '#B8621C' }
        : { hi: '#FFFDE4', mid: '#F6E195', warm: '#DFBC5A', deep: '#B38C34' });
    var eggG = clayGrad(ctx, 0, r * 0.05, r * 1.1, eggPal);
    ctx.fillStyle = eggG;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.88);
    ctx.bezierCurveTo(r * 0.6, -r * 0.88, r * 0.92, r * 0.1, r * 0.82, r * 0.66);
    ctx.bezierCurveTo(r * 0.72, r * 0.9, -r * 0.72, r * 0.9, -r * 0.82, r * 0.66);
    ctx.bezierCurveTo(-r * 0.92, r * 0.1, -r * 0.6, -r * 0.88, 0, -r * 0.88);
    ctx.fill();
    drawClayGloss(ctx, -r * 0.26, -r * 0.44, r * 0.26, r * 0.14, -0.45, 0.44);

    // 2) 二/三阶段与双蛋融合专属裂纹（内透金红灼热战意光芒）
    if (phase >= 2 || isFused) {
      var crackPulse = 0.62 + 0.38 * Math.sin(time * (phase >= 3 || isFused ? 14 : 8));
      // 裂纹底层暖金/炽红透光
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = (phase >= 3 || isFused)
        ? 'rgba(255, 92, 42, ' + (0.55 + crackPulse * 0.35).toFixed(2) + ')'
        : 'rgba(250, 204, 21, ' + (0.45 + crackPulse * 0.30).toFixed(2) + ')';
      ctx.lineWidth = Math.max(3.2, r * (phase >= 3 || isFused ? 0.09 : 0.065));
      ctx.beginPath();
      // 主顶部裂纹
      ctx.moveTo(-r * 0.14, -r * 0.82);
      ctx.lineTo(-r * 0.02, -r * 0.56);
      ctx.lineTo(r * 0.16, -r * 0.48);
      ctx.lineTo(r * 0.04, -r * 0.18);
      // 二阶段以上右腰裂纹
      ctx.moveTo(r * 0.72, r * 0.08);
      ctx.lineTo(r * 0.44, r * 0.16);
      ctx.lineTo(r * 0.30, r * 0.36);
      // 三阶段/融合深度对称暴裂纹
      if (phase >= 3 || isFused) {
        ctx.moveTo(-r * 0.74, r * 0.14);
        ctx.lineTo(-r * 0.46, r * 0.04);
        ctx.lineTo(-r * 0.32, r * 0.28);
        ctx.lineTo(-r * 0.12, r * 0.48);
        ctx.moveTo(r * 0.04, -r * 0.18);
        ctx.lineTo(r * 0.28, r * 0.02);
        ctx.lineTo(r * 0.14, r * 0.42);
      }
      ctx.stroke();

      // 裂纹深褐主线与炽亮金白缝芯
      ctx.strokeStyle = phase >= 3 ? '#5C190E' : '#5C3A14';
      ctx.lineWidth = Math.max(1.8, r * 0.042);
      ctx.stroke();

      if (phase >= 3 || isFused) {
        ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.72 + crackPulse * 0.26).toFixed(2) + ')';
        ctx.lineWidth = Math.max(1.0, r * 0.02);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3) 表情：一阶段呆萌黑豆眼；二阶段微怒挑眉；三阶段/融合炽红金战意眼神
    ctx.fillStyle = '#1C1B18';
    ctx.beginPath();
    ctx.arc(-r * 0.24, -r * 0.4, r * 0.092, 0, TWO_PI);
    ctx.arc(r * 0.24, -r * 0.4, r * 0.092, 0, TWO_PI);
    ctx.fill();

    if (phase >= 3 || isFused) {
      // 战意金红瞳芯微光
      ctx.fillStyle = isRolling ? '#FEF08A' : '#FF5733';
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.4, r * 0.044, 0, TWO_PI);
      ctx.arc(r * 0.24, -r * 0.4, r * 0.044, 0, TWO_PI);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(-r * 0.26, -r * 0.42, r * 0.028, 0, TWO_PI);
    ctx.arc(r * 0.22, -r * 0.42, r * 0.028, 0, TWO_PI);
    ctx.fill();

    // 二/三阶段微怒战意眉
    if (phase >= 2 || isFused) {
      ctx.strokeStyle = phase >= 3 ? '#7F1D1D' : '#5C3A14';
      ctx.lineWidth = Math.max(2.0, r * 0.055);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.36, -r * 0.53);
      ctx.lineTo(-r * 0.14, -r * 0.46);
      ctx.moveTo(r * 0.36, -r * 0.53);
      ctx.lineTo(r * 0.14, -r * 0.46);
      ctx.stroke();
    }

    if (phase >= 3 || isRolling) {
      // 三阶段/狂滚咬牙狂喜弧嘴
      ctx.strokeStyle = '#5A2210';
      ctx.lineWidth = Math.max(1.8, r * 0.048);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.14, -r * 0.20);
      ctx.quadraticCurveTo(0, -r * 0.27, r * 0.14, -r * 0.20);
      ctx.stroke();
    } else {
      drawGentleSmile(ctx, 0, -r * 0.24, r * 0.16, r * 0.05, 1.6);
    }
  }

  function renderDounaiSprite(ctx, r) {
    ctx.save();
    ctx.scale(r, r);

    var warmClay = { hi: '#FFF3AA', mid: '#FFE045', warm: '#EFB249', deep: '#B77830' };
    var faceClay = { hi: '#FFF2A7', mid: '#FFE045', warm: '#F1BC50', deep: '#D28A39' };
    var chocolate = { hi: '#816045', mid: '#593D2A', warm: '#3F291D', deep: '#271912' };

    // 沿用原本体坐标范围：横向 ±0.665r，纵向约 -0.98r 至 0.94r。
    for (var side = -1; side <= 1; side += 2) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.fillStyle = clayGrad(ctx, 0.23, 0.75, 0.26, warmClay);
      ctx.beginPath();
      ctx.moveTo(0.07, 0.58);
      ctx.bezierCurveTo(0.14, 0.51, 0.31, 0.54, 0.35, 0.65);
      ctx.bezierCurveTo(0.37, 0.73, 0.33, 0.79, 0.38, 0.84);
      ctx.bezierCurveTo(0.45, 0.94, 0.30, 0.94, 0.24, 0.94);
      ctx.bezierCurveTo(0.12, 0.94, 0.09, 0.91, 0.11, 0.83);
      ctx.quadraticCurveTo(0.12, 0.73, 0.07, 0.58);
      ctx.fill();
      ctx.restore();
    }

    var neck = ctx.createLinearGradient(0, -0.17, 0, 0.19);
    neck.addColorStop(0, '#BA792B');
    neck.addColorStop(0.55, '#E9B345');
    neck.addColorStop(1, '#FFE045');
    ctx.fillStyle = neck;
    ctx.beginPath();
    ctx.moveTo(-0.13, -0.17);
    ctx.bezierCurveTo(-0.12, -0.02, -0.12, 0.025, -0.24, 0.10);
    ctx.lineTo(0.24, 0.10);
    ctx.bezierCurveTo(0.12, 0.025, 0.12, -0.02, 0.13, -0.17);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = clayGrad(ctx, 0, 0.34, 0.63, warmClay);
    ctx.beginPath();
    ctx.moveTo(0, 0.02);
    ctx.bezierCurveTo(0.22, 0.01, 0.29, 0.08, 0.37, 0.20);
    ctx.bezierCurveTo(0.46, 0.34, 0.55, 0.57, 0.40, 0.70);
    ctx.bezierCurveTo(0.26, 0.82, -0.27, 0.82, -0.40, 0.70);
    ctx.bezierCurveTo(-0.55, 0.57, -0.46, 0.34, -0.37, 0.20);
    ctx.bezierCurveTo(-0.29, 0.08, -0.22, 0.01, 0, 0.02);
    ctx.fill();

    var belly = ctx.createRadialGradient(-0.10, 0.31, 0.02, 0, 0.43, 0.43);
    belly.addColorStop(0, '#FFFCED');
    belly.addColorStop(0.56, '#FFF6DE');
    belly.addColorStop(1, '#E9CC91');
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(0, 0.43, 0.34, 0.235, 0, 0, TWO_PI);
    ctx.fill();

    for (var arm = -1; arm <= 1; arm += 2) {
      ctx.save();
      ctx.scale(arm, 1);
      var wrist = ctx.createLinearGradient(0.35, 0.31, 0.56, 0.68);
      wrist.addColorStop(0, '#F0BB47');
      wrist.addColorStop(0.32, '#FFE368');
      wrist.addColorStop(0.59, '#E8B957');
      wrist.addColorStop(0.76, '#9A8060');
      wrist.addColorStop(0.90, '#66564B');
      wrist.addColorStop(1, '#45392F');
      ctx.fillStyle = wrist;
      ctx.beginPath();
      ctx.moveTo(0.28, 0.10);
      ctx.bezierCurveTo(0.39, 0.065, 0.56, 0.22, 0.61, 0.36);
      ctx.bezierCurveTo(0.665, 0.48, 0.649, 0.59, 0.57, 0.66);
      ctx.bezierCurveTo(0.50, 0.72, 0.425, 0.67, 0.462, 0.60);
      ctx.quadraticCurveTo(0.487, 0.56, 0.52, 0.55);
      ctx.quadraticCurveTo(0.45, 0.575, 0.446, 0.514);
      ctx.bezierCurveTo(0.45, 0.46, 0.35, 0.22, 0.28, 0.10);
      ctx.fill();
      ctx.restore();
    }

    // 后脑发片压在双耳与脸的下方，发尾顺着下颌内收。
    ctx.fillStyle = clayGrad(ctx, -0.015, -0.51, 0.67, chocolate);
    ctx.beginPath();
    ctx.moveTo(0.13, -0.91);
    ctx.bezierCurveTo(0.04, -1.02, -0.30, -1.005, -0.45, -0.81);
    ctx.bezierCurveTo(-0.62, -0.62, -0.59, -0.33, -0.58, -0.12);
    ctx.quadraticCurveTo(-0.58, -0.035, -0.46, -0.041);
    ctx.quadraticCurveTo(-0.02, -0.087, 0.40, -0.044);
    ctx.quadraticCurveTo(0.54, -0.025, 0.53, -0.12);
    ctx.bezierCurveTo(0.52, -0.31, 0.65, -0.54, 0.49, -0.77);
    ctx.bezierCurveTo(0.40, -0.90, 0.24, -0.97, 0.13, -0.91);
    ctx.fill();

    for (var ear = -1; ear <= 1; ear += 2) {
      var earX = ear < 0 ? -0.50 : 0.546;
      var earY = ear < 0 ? -0.394 : -0.393;
      var earWidth = ear < 0 ? 0.141 : 0.119;
      ctx.fillStyle = clayGrad(ctx, earX, earY, 0.16, faceClay);
      ctx.beginPath();
      ctx.ellipse(earX, earY, earWidth, 0.104, ear * -0.13, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = 'rgba(200, 126, 52, 0.21)';
      ctx.beginPath();
      ctx.ellipse(earX + ear * 0.018, earY + 0.01, 0.049, 0.055, ear * -0.18, 0, TWO_PI);
      ctx.fill();
    }

    ctx.fillStyle = clayGrad(ctx, 0.035, -0.43, 0.59, faceClay);
    ctx.beginPath();
    ctx.moveTo(0.016, -0.84);
    ctx.bezierCurveTo(0.30, -0.84, 0.53, -0.66, 0.54, -0.45);
    ctx.bezierCurveTo(0.57, -0.22, 0.35, -0.069, 0.057, -0.063);
    ctx.bezierCurveTo(-0.219, -0.055, -0.465, -0.172, -0.487, -0.40);
    ctx.bezierCurveTo(-0.52, -0.63, -0.26, -0.85, 0.016, -0.84);
    ctx.fill();

    // 左缕覆过脸颊，右缕在露出的耳朵上方收束。
    ctx.fillStyle = clayGrad(ctx, -0.25, -0.67, 0.68, chocolate);
    ctx.beginPath();
    ctx.moveTo(0.143, -0.905);
    ctx.bezierCurveTo(0.046, -1.02, -0.26, -1.012, -0.437, -0.815);
    ctx.bezierCurveTo(-0.61, -0.627, -0.624, -0.418, -0.579, -0.117);
    ctx.quadraticCurveTo(-0.565, -0.067, -0.437, -0.071);
    ctx.bezierCurveTo(-0.486, -0.243, -0.457, -0.47, -0.385, -0.578);
    ctx.bezierCurveTo(-0.25, -0.752, -0.056, -0.77, 0.109, -0.763);
    ctx.quadraticCurveTo(0.129, -0.824, 0.143, -0.905);
    ctx.fill();

    ctx.fillStyle = clayGrad(ctx, 0.31, -0.722, 0.40, chocolate);
    ctx.beginPath();
    ctx.moveTo(0.143, -0.905);
    ctx.bezierCurveTo(0.266, -0.967, 0.475, -0.862, 0.544, -0.68);
    ctx.bezierCurveTo(0.592, -0.551, 0.575, -0.439, 0.509, -0.391);
    ctx.bezierCurveTo(0.522, -0.553, 0.312, -0.677, 0.109, -0.763);
    ctx.quadraticCurveTo(0.129, -0.824, 0.143, -0.905);
    ctx.fill();

    ctx.strokeStyle = 'rgba(219, 171, 117, 0.21)';
    ctx.lineWidth = 0.013;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-0.494, -0.604);
    ctx.bezierCurveTo(-0.389, -0.828, -0.154, -0.939, 0.035, -0.914);
    ctx.moveTo(0.131, -0.771);
    ctx.quadraticCurveTo(0.157, -0.821, 0.167, -0.884);
    ctx.moveTo(0.197, -0.877);
    ctx.quadraticCurveTo(0.378, -0.886, 0.481, -0.716);
    ctx.stroke();

    for (var eyeSide = -1; eyeSide <= 1; eyeSide += 2) {
      ctx.save();
      ctx.translate(0.031 + eyeSide * 0.209, -0.432);
      ctx.scale(eyeSide, 1);

      var blush = ctx.createRadialGradient(0.082, 0.105, 0, 0.082, 0.105, 0.090);
      blush.addColorStop(0, 'rgba(238, 120, 91, 0.41)');
      blush.addColorStop(1, 'rgba(238, 120, 91, 0)');
      ctx.fillStyle = blush;
      ctx.fillRect(-0.008, 0.015, 0.18, 0.18);

      ctx.strokeStyle = '#664128';
      ctx.lineWidth = 0.021;
      ctx.beginPath();
      ctx.moveTo(-0.103, -0.114);
      ctx.quadraticCurveTo(-0.007, -0.16, 0.091, -0.104);
      ctx.stroke();

      ctx.fillStyle = clayGrad(ctx, 0, 0.005, 0.111, {
        hi: '#FFFEF9', mid: '#FFFCF1', warm: '#F4E5D4', deep: '#DABDA4'
      });
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.098, 0.079, 0.06, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = clayGrad(ctx, -eyeSide * 0.008, 0.007, 0.074, {
        hi: '#785335', mid: '#4D2D1F', warm: '#2A1C17', deep: '#1E1612'
      });
      ctx.beginPath();
      ctx.ellipse(-eyeSide * 0.008, 0.004, 0.063, 0.071, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#231814';
      ctx.beginPath();
      ctx.ellipse(-eyeSide * 0.008, 0, 0.043, 0.051, 0, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = '#493025';
      ctx.beginPath();
      ctx.moveTo(-0.101, 0.009);
      ctx.bezierCurveTo(-0.084, -0.095, 0.047, -0.107, 0.103, -0.051);
      ctx.quadraticCurveTo(0.118, -0.04, 0.138, -0.057);
      ctx.quadraticCurveTo(0.123, -0.021, 0.096, -0.025);
      ctx.bezierCurveTo(0.047, -0.088, -0.051, -0.08, -0.101, 0.009);
      ctx.fill();

      ctx.strokeStyle = '#573325';
      ctx.lineWidth = 0.009;
      ctx.beginPath();
      ctx.moveTo(0.086, -0.055);
      ctx.lineTo(0.099, -0.074);
      ctx.moveTo(0.053, 0.069);
      ctx.lineTo(0.066, 0.081);
      ctx.moveTo(0.078, 0.060);
      ctx.lineTo(0.087, 0.069);
      ctx.stroke();

      ctx.fillStyle = '#FFFEF6';
      ctx.beginPath();
      ctx.arc(-eyeSide * 0.024, -0.023, 0.017, 0, TWO_PI);
      ctx.moveTo(eyeSide * 0.025 + 0.008, 0.027);
      ctx.arc(eyeSide * 0.025, 0.027, 0.008, 0, TWO_PI);
      ctx.fill();

      ctx.restore();
    }

    var nose = ctx.createRadialGradient(0.027, -0.324, 0.006, 0.036, -0.308, 0.068);
    nose.addColorStop(0, 'rgba(255, 241, 150, 0.88)');
    nose.addColorStop(0.55, 'rgba(238, 163, 69, 0.29)');
    nose.addColorStop(1, 'rgba(189, 114, 46, 0)');
    ctx.fillStyle = nose;
    ctx.beginPath();
    ctx.ellipse(0.038, -0.303, 0.060, 0.043, 0, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = '#9A542C';
    ctx.lineWidth = 0.014;
    ctx.beginPath();
    ctx.moveTo(-0.056, -0.238);
    ctx.quadraticCurveTo(0.035, -0.194, 0.116, -0.237);
    ctx.stroke();

    ctx.restore();
  }

  function drawDounai(ctx, r) {
    var size = Math.max(4, Math.round(r / 2) * 2);
    var sprite = dounaiSpriteCache[size];
    if (!sprite) {
      sprite = getCachedOffscreen(dounaiSpriteCache, size, Math.ceil(size * 1.03) + 1, function (gctx) {
        renderDounaiSprite(gctx, size);
      });
    }
    if (sprite) {
      // 量化只用于缓存；屏幕上的尺寸仍使用实体原半径。
      var half = sprite.half * r / size;
      ctx.drawImage(sprite.canvas, -half, -half, half * 2, half * 2);
    } else {
      renderDounaiSprite(ctx, r);
    }
  }

  function drawEasterShape(ctx, id, r, time, facing, boss) {
    var isAlly = !!(boss && boss.isAllyDounai);
    var isRollingNaidan = !!(id === 'naidan' && boss && (boss.naidanRolling === true || boss.state === 'bull_roll' || boss.state === 'rolling'));
    var bob = isRollingNaidan || (boss && boss.roosterEggLocked) ? 0 : Math.sin(time * 6.5) * (r * 0.07);

    ctx.save();
    ctx.translate(0, bob);

    // 脚下光环：盟友豆奶切换为清透天蓝/冰蓝色友军光环；中立彩蛋保留梦幻金色虚线环
    if (isAlly) {
      ctx.save();
      var allyPulse = 0.5 + 0.5 * Math.sin(time * 5.2);
      var allyRingScale = 1 + allyPulse * 0.07;

      // 清透冰蓝地面柔光底晕（零 shadowBlur）
      var allyGrad = ctx.createRadialGradient(0, r * 0.78, r * 0.12, 0, r * 0.78, r * 1.48);
      allyGrad.addColorStop(0, 'rgba(186, 230, 253, 0.34)');
      allyGrad.addColorStop(0.58, 'rgba(56, 189, 248, 0.24)');
      allyGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = allyGrad;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.78, r * 1.48, r * 0.62, 0, 0, TWO_PI);
      ctx.fill();

      // 天蓝外实线 + 冰蓝旋转虚线内环
      ctx.strokeStyle = 'rgba(56, 189, 248, ' + (0.78 + allyPulse * 0.20).toFixed(2) + ')';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.80, r * 1.24 * allyRingScale, r * 0.50 * allyRingScale, 0, 0, TWO_PI);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(224, 242, 254, 0.90)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -time * 28;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.80, r * 1.04, r * 0.40, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);

      // 3 颗环绕上升的清透冰蓝星芒微粒
      for (var ai = 0; ai < 3; ai++) {
        var aa = time * 2.6 + ai * (TWO_PI / 3);
        var ax = Math.cos(aa) * r * 1.06;
        var ay = r * 0.42 + Math.sin(aa) * r * 0.24 - ((time * 26 + ai * 14) % (r * 0.95));
        ctx.fillStyle = ai % 2 === 0 ? 'rgba(186, 230, 253, 0.88)' : 'rgba(56, 189, 248, 0.82)';
        ctx.beginPath();
        ctx.arc(ax, ay, 2.6, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    } else if (!isRollingNaidan) {
      ctx.save();
      var auraPulse = 1 + Math.sin(time * 4) * 0.08;
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.82, r * 1.15 * auraPulse, r * 0.46 * auraPulse, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    if (facing < 0 && id !== 'naidan') ctx.scale(-1, 1);

    switch (id) {
      case 'dounai':
        drawDounai(ctx, r);
        break;

      case 'naidan': {
        // 奶蛋：一阶段呆萌平底蛋；二/三阶段放大 + 裂纹/金红战气；双蛋融合巨化双环；
        // 三阶段 naidanRolling === true 丝滑高速滚蛋旋转 + 车轮/蛋壳残影 + 地面尘浪（零 shadowBlur）
        var nPhase = (boss && (boss.naidanPhase || boss.awakeningPhase || boss.phase)) || 1;
        var isFused = !!(boss && (boss.isMergedNaidan || boss.isFusedNaidan || boss.naidanFused || boss.isFused || (boss.fusionCount || 0) >= 2));
        var isRolling = !!(boss && (boss.naidanRolling === true || boss.state === 'bull_roll' || boss.state === 'rolling'));
        var isRollWindup = !!(boss && !isRolling && (boss.naidanRollWindup || (boss.state === 'windup' && nPhase >= 3)));
        var nVx = (boss && typeof boss.vx === 'number') ? boss.vx : 0;
        var nVy = (boss && typeof boss.vy === 'number') ? boss.vy : 0;
        var velMagSq = nVx * nVx + nVy * nVy;
        var rollAng = velMagSq > 16
          ? Math.atan2(nVy, nVx)
          : ((boss && typeof boss.actionDirX === 'number' && typeof boss.actionDirY === 'number')
            ? Math.atan2(boss.actionDirY, boss.actionDirX)
            : (facing < 0 ? Math.PI : 0));

        // 1) 二/三阶段与双蛋融合的周身金红战气底晕（无 shadowBlur）
        if (nPhase >= 2 || isFused) {
          var qPulse = 0.5 + 0.5 * Math.sin(time * (nPhase >= 3 || isFused ? 15 : 8));
          var auraR = r * (isFused ? 1.56 : (nPhase >= 3 ? 1.46 : 1.32));
          var qiG = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, auraR);
          if (nPhase >= 3 || isFused) {
            qiG.addColorStop(0, 'rgba(254, 240, 138, 0.08)');
            qiG.addColorStop(0.55, 'rgba(249, 115, 22, ' + (0.24 + qPulse * 0.14).toFixed(2) + ')');
            qiG.addColorStop(0.84, 'rgba(239, 68, 68, ' + (0.28 + qPulse * 0.16).toFixed(2) + ')');
            qiG.addColorStop(1, 'rgba(239, 68, 68, 0)');
          } else {
            qiG.addColorStop(0, 'rgba(254, 240, 138, 0.06)');
            qiG.addColorStop(0.65, 'rgba(250, 204, 21, ' + (0.20 + qPulse * 0.12).toFixed(2) + ')');
            qiG.addColorStop(1, 'rgba(245, 158, 11, 0)');
          }
          ctx.fillStyle = qiG;
          ctx.beginPath();
          ctx.arc(0, 0, auraR, 0, TWO_PI);
          ctx.fill();

          // 升腾战气火弧环
          ctx.save();
          ctx.strokeStyle = (nPhase >= 3 || isFused)
            ? 'rgba(255, 92, 42, ' + (0.58 + qPulse * 0.30).toFixed(2) + ')'
            : 'rgba(250, 204, 21, ' + (0.48 + qPulse * 0.25).toFixed(2) + ')';
          ctx.lineWidth = isFused ? 4.0 : (nPhase >= 3 ? 3.2 : 2.2);
          ctx.beginPath();
          ctx.arc(0, 0, r * (1.14 + qPulse * 0.06), time * 3.2, time * 3.2 + Math.PI * 1.25);
          ctx.stroke();
          if (nPhase >= 3 || isFused) {
            ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.65 + qPulse * 0.25).toFixed(2) + ')';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(0, 0, r * (1.24 - qPulse * 0.04), -time * 4.4, -time * 4.4 + Math.PI * 1.15);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 2) 双蛋融合专属脚底双环能量光阵与融合标记
        if (isFused) {
          ctx.save();
          ctx.rotate(time * 2.2);
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.82)';
          ctx.lineWidth = 3.2;
          ctx.setLineDash([14, 9]);
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.32, 0, TWO_PI);
          ctx.stroke();
          ctx.rotate(-time * 4.6);
          ctx.strokeStyle = 'rgba(254, 240, 138, 0.88)';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([9, 10]);
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.18, 0, TWO_PI);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        // 3) 三阶段高速滚动冲撞 (naidanRolling === true)：地面尘浪 + 蛋壳/车轮残影 + 高速旋转滚蛋
        if (isRolling) {
          var backX = -Math.cos(rollAng);
          var backY = -Math.sin(rollAng);
          var perpX = -backY;
          var perpY = backX;

          // 3a) 地面翻涌尘浪（贴地滚动卷起奶油沙尘与弧形气浪）
          ctx.save();
          for (var di = 0; di < 5; di++) {
            var dProg = ((time * 7.5 + di * 0.2) % 1);
            var dDist = r * (0.55 + dProg * 1.55);
            var sideOff = Math.sin(di * 2.3 + time * 10) * r * 0.44;
            var puffR = r * (0.26 + dProg * 0.24) * (1 - dProg * 0.35);
            ctx.fillStyle = 'rgba(241, 224, 182, ' + ((1 - dProg) * 0.48).toFixed(2) + ')';
            ctx.beginPath();
            ctx.arc(backX * dDist + perpX * sideOff, backY * dDist + perpY * sideOff + r * 0.56, puffR, 0, TWO_PI);
            ctx.fill();
          }
          // 地面贴地冲击尘弧
          ctx.strokeStyle = 'rgba(254, 240, 138, 0.64)';
          ctx.lineWidth = Math.max(2.6, r * 0.065);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(backX * r * 0.25, backY * r * 0.25 + r * 0.36, r * 1.02, rollAng + Math.PI * 0.62, rollAng + Math.PI * 1.38);
          ctx.stroke();
          ctx.restore();

          // 3b) 蛋壳 / 车轮高速运动残影（3 层递增透明重影）
          ctx.save();
          for (var gi = 3; gi >= 1; gi--) {
            var gx = backX * r * (0.48 * gi);
            var gy = backY * r * (0.48 * gi);
            var gAlpha = 0.34 - gi * 0.08;
            ctx.save();
            ctx.translate(gx, gy);
            ctx.fillStyle = gi === 1
              ? 'rgba(253, 224, 71, ' + gAlpha.toFixed(2) + ')'
              : 'rgba(249, 115, 22, ' + gAlpha.toFixed(2) + ')';
            ctx.beginPath();
            ctx.ellipse(0, 0, r * (0.94 - gi * 0.05), r * (0.86 - gi * 0.05), rollAng, 0, TWO_PI);
            ctx.fill();
            ctx.restore();
          }
          ctx.restore();

          // 3c) 蛋体高速滚转（沿前进方向离心压扁 + 极速滚轮旋转）
          var spinDir = (Math.cos(rollAng) >= 0) ? 1 : -1;
          var spinAngle = (boss && typeof boss.naidanRollAngle === 'number')
            ? boss.naidanRollAngle
            : (time * 19.5 * spinDir);

          ctx.save();
          ctx.rotate(rollAng);
          ctx.scale(1.09, 0.91);
          ctx.rotate(-rollAng);
          ctx.rotate(spinAngle);
          drawNaidanEggCore(ctx, r, nPhase, isFused, time, true);
          ctx.restore();

          // 3d) 外圈车轮高速旋转动态模糊风环（白金/橙红速度弧）
          ctx.save();
          var wheelSpin = time * 24 * spinDir;
          ctx.lineCap = 'round';
          for (var wi = 0; wi < 4; wi++) {
            var wa = wheelSpin + wi * (Math.PI * 0.5);
            ctx.strokeStyle = wi % 2 === 0 ? 'rgba(255, 253, 232, 0.86)' : 'rgba(251, 146, 60, 0.76)';
            ctx.lineWidth = Math.max(2.8, r * 0.075);
            ctx.beginPath();
            ctx.arc(0, 0, r * (0.96 + (wi % 2) * 0.09), wa, wa + 1.05);
            ctx.stroke();
          }
          ctx.restore();
        } else {
          // 常态 / 蓄力态绘制
          ctx.save();
          if (facing < 0) ctx.scale(-1, 1);
          if (isRollWindup) {
            // 冲撞短蓄力：蓄劲下压微震 + 蓄力火花
            var wShake = Math.sin(time * 52) * r * 0.05;
            ctx.translate(wShake, r * 0.12);
            ctx.scale(1.12, 0.86);
          }
          drawNaidanEggCore(ctx, r, nPhase, isFused, time, false);
          ctx.restore();
        }

        // 4) 双蛋融合醒目标识胶囊（置于血条上方提示双倍巨爆危险）
        if (isFused) {
          ctx.save();
          var fTagY = -r * 1.34 - 8;
          ctx.font = '900 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = 'rgba(69, 10, 10, 0.88)';
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(-34, fTagY - 9, 68, 18, 9);
          else ctx.rect(-34, fTagY - 9, 68, 18);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FEF08A';
          ctx.fillText('🥚双蛋融合', 0, fTagY + 0.5);
          ctx.restore();
        }
        break;
      }

      case 'naicha': {
        // 奶茶：马克杯身 + 醒目右侧大 C 形杯柄 + 顶部茶汤 + 斜插珍珠奶茶吸管 + 笑眯眯眼与捧杯灰爪
        var cupG = clayGrad(ctx, 0, 0, r * 1.08, {
          hi: '#FFF7D6', mid: '#F2D68E', warm: '#D6AE5E', deep: '#A77D36'
        });
        // 小短脚
        ctx.fillStyle = '#5B5040';
        ctx.beginPath();
        ctx.ellipse(-r * 0.28, r * 0.84, r * 0.17, r * 0.11, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.28, r * 0.84, r * 0.17, r * 0.11, 0, 0, TWO_PI);
        ctx.fill();

        // 醒目右侧厚实 C 形杯柄（外深内暖立体感）
        ctx.strokeStyle = '#BA8F42';
        ctx.lineWidth = r * 0.25;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(r * 0.66, -r * 0.04, r * 0.36, -Math.PI * 0.48, Math.PI * 0.48);
        ctx.stroke();
        ctx.strokeStyle = '#F2D48A';
        ctx.lineWidth = r * 0.15;
        ctx.beginPath();
        ctx.arc(r * 0.66, -r * 0.04, r * 0.36, -Math.PI * 0.46, Math.PI * 0.46);
        ctx.stroke();

        // 马克杯身
        ctx.fillStyle = cupG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.68, -r * 0.54);
        ctx.lineTo(r * 0.68, -r * 0.54);
        ctx.quadraticCurveTo(r * 0.72, r * 0.74, r * 0.42, r * 0.78);
        ctx.lineTo(-r * 0.42, r * 0.78);
        ctx.quadraticCurveTo(-r * 0.72, r * 0.74, -r * 0.68, -r * 0.54);
        ctx.closePath();
        ctx.fill();

        // 杯口乳白杯沿与浓郁焦糖茶汤
        ctx.fillStyle = '#FAE7B8';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.54, r * 0.69, r * 0.21, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#4B311B';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.54, r * 0.56, r * 0.14, 0, 0, TWO_PI);
        ctx.fill();

        // 标志性斜插奶茶粗吸管（露在杯口外，一眼识别是奶茶！）
        ctx.save();
        ctx.translate(r * 0.18, -r * 0.56);
        ctx.rotate(0.28);
        var strawG = ctx.createLinearGradient(-r * 0.09, 0, r * 0.09, 0);
        strawG.addColorStop(0, '#FFF8E8');
        strawG.addColorStop(0.5, '#E2B466');
        strawG.addColorStop(1, '#7D5422');
        ctx.fillStyle = strawG;
        ctx.fillRect(-r * 0.085, -r * 0.62, r * 0.17, r * 0.64);
        // 吸管斜纹与管口
        ctx.fillStyle = '#5A3A18';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.62, r * 0.085, r * 0.032, 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();

        // 开心弯弯笑眼与大笑小嘴
        ctx.strokeStyle = '#2B1F14';
        ctx.lineWidth = 2.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-r * 0.26, -r * 0.14, r * 0.11, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r * 0.26, -r * 0.14, r * 0.11, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        ctx.fillStyle = '#381B18';
        ctx.beginPath();
        ctx.arc(0, r * 0.02, r * 0.18, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        // 胸前两只小灰爪
        ctx.fillStyle = '#5E5343';
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, r * 0.4, r * 0.18, r * 0.12, 0.2, 0, TWO_PI);
        ctx.ellipse(r * 0.24, r * 0.4, r * 0.18, r * 0.12, -0.2, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'sigma_nai':
      case 'sigmanai': {
        // 西格玛奶：宽阔健硕猛男倒三角肩胸 + 方下巴高冷小头 + 粗壮肌肉臂（严格按放大后半径 r 等比绘制）
        var sigG = clayGrad(ctx, 0, 0, r * 1.18, {
          hi: '#FFF4C2', mid: '#E8C574', warm: '#C99A49', deep: '#916524'
        });
        drawRoundedCapsule(ctx, -r * 0.74, -r * 0.08, -r * 0.9, r * 0.64, r * 0.26, sigG);
        drawRoundedCapsule(ctx, r * 0.74, -r * 0.08, r * 0.9, r * 0.64, r * 0.26, sigG);
        ctx.fillStyle = sigG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.78, -r * 0.18);
        ctx.quadraticCurveTo(0, -r * 0.44, r * 0.78, -r * 0.18);
        ctx.lineTo(r * 0.56, r * 0.8);
        ctx.lineTo(-r * 0.56, r * 0.8);
        ctx.closePath();
        ctx.fill();
        // 雕琢感胸肌线（随放大体型等比加粗）
        ctx.strokeStyle = 'rgba(104, 68, 18, 0.46)';
        ctx.lineWidth = Math.max(2.2, r * 0.048);
        ctx.beginPath();
        ctx.moveTo(-r * 0.44, r * 0.22);
        ctx.quadraticCurveTo(-r * 0.18, r * 0.36, 0, r * 0.2);
        ctx.quadraticCurveTo(r * 0.18, r * 0.36, r * 0.44, r * 0.22);
        ctx.stroke();
        // 西格玛刚毅方下巴头
        ctx.fillStyle = sigG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.33, -r * 0.78);
        ctx.quadraticCurveTo(0, -r * 0.96, r * 0.33, -r * 0.78);
        ctx.lineTo(r * 0.36, -r * 0.36);
        ctx.lineTo(r * 0.2, -r * 0.2);
        ctx.lineTo(-r * 0.2, -r * 0.2);
        ctx.lineTo(-r * 0.36, -r * 0.36);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#261B10';
        ctx.lineWidth = Math.max(2.5, r * 0.054);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.24, -r * 0.58); ctx.lineTo(-r * 0.06, -r * 0.54);
        ctx.moveTo(r * 0.24, -r * 0.58); ctx.lineTo(r * 0.06, -r * 0.54);
        ctx.moveTo(-r * 0.14, -r * 0.34); ctx.quadraticCurveTo(r * 0.06, -r * 0.32, r * 0.18, -r * 0.4);
        ctx.stroke();
        break;
      }

      case 'naishi':
      default: {
        // 奶屎：三层清晰饱满螺旋叠盘 + 层间焦糖暗缝 + 尖尖奶油漩涡顶 + 顶层呆萌宽距黑豆眼
        var pooPalette = {
          hi: '#FAF0B8', mid: '#DBC072', warm: '#B79245', deep: '#836224'
        };
        var tiers = [
          { y: r * 0.56, rx: r * 0.94, ry: r * 0.27 },
          { y: r * 0.2,  rx: r * 0.78, ry: r * 0.25 },
          { y: -r * 0.14, rx: r * 0.58, ry: r * 0.23 }
        ];
        for (var ti = 0; ti < tiers.length; ti++) {
          var t = tiers[ti];
          // 每一层底部柔和暗影槽，让螺旋层叠层次一目了然
          ctx.fillStyle = 'rgba(92, 66, 22, 0.45)';
          ctx.beginPath();
          ctx.ellipse(0, t.y + r * 0.06, t.rx * 0.96, t.ry * 0.9, 0, 0, TWO_PI);
          ctx.fill();

          ctx.fillStyle = clayGrad(ctx, 0, t.y - r * 0.04, t.rx * 1.1, pooPalette);
          ctx.beginPath();
          ctx.ellipse(0, t.y, t.rx, t.ry, 0, 0, TWO_PI);
          ctx.fill();

          // 每圈左上方一点奶油高光弧
          drawClayGloss(ctx, -t.rx * 0.34, t.y - t.ry * 0.32, t.rx * 0.26, t.ry * 0.24, -0.15, 0.28);
        }
        // 顶部柔和微弯漩涡尖峰
        ctx.fillStyle = clayGrad(ctx, 0, -r * 0.5, r * 0.52, pooPalette);
        ctx.beginPath();
        ctx.moveTo(-r * 0.38, -r * 0.2);
        ctx.bezierCurveTo(-r * 0.32, -r * 0.58, -r * 0.08, -r * 0.78, r * 0.06, -r * 0.92);
        ctx.bezierCurveTo(r * 0.14, -r * 0.72, r * 0.34, -r * 0.52, r * 0.38, -r * 0.2);
        ctx.closePath();
        ctx.fill();
        // 呆萌宽距黑豆眼（还原《奶家族谱》）
        ctx.fillStyle = '#18181B';
        ctx.beginPath();
        ctx.arc(-r * 0.14, -r * 0.44, r * 0.068, 0, TWO_PI);
        ctx.arc(r * 0.14, -r * 0.44, r * 0.068, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.beginPath();
        ctx.arc(-r * 0.155, -r * 0.455, r * 0.022, 0, TWO_PI);
        ctx.arc(r * 0.125, -r * 0.455, r * 0.022, 0, TWO_PI);
        ctx.fill();
        break;
      }
    }

    ctx.restore();
  }

  /* ========================================================================
     7. 终极 Boss：双阶段 + 真结局彩蛋形态「大笑奶蛙」（父子层级骨骼动画：图1招架 / 图2前倾 / 图3后仰）
     ======================================================================== */
  var NAIWA_TRUE_CLAY_PALETTE = {
    hi: '#FFF7BA',
    mid: '#FFD948',
    warm: '#EDA424',
    deep: '#C37414'
  };

  function drawNaiwaWebbedFoot(ctx, x, y, len, thick, angle, outDir) {
    var dir = outDir < 0 ? -1 : 1;
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    ctx.scale(dir, 1);

    var fg = ctx.createLinearGradient(-len * 0.35, -thick, len * 0.95, thick * 0.8);
    fg.addColorStop(0, '#6B5E44');
    fg.addColorStop(0.5, '#4C4330');
    fg.addColorStop(1, '#2D271B');
    ctx.fillStyle = fg;

    // 扁平稳扎脚掌与 3 根外展鸭蹼脚趾（深灰棕哑光粘土）
    ctx.beginPath();
    ctx.moveTo(-len * 0.36, -thick * 0.55);
    ctx.quadraticCurveTo(len * 0.25, -thick * 0.72, len * 0.88, -thick * 0.12);
    ctx.quadraticCurveTo(len * 0.98, thick * 0.36, len * 0.62, thick * 0.52);
    ctx.lineTo(-len * 0.30, thick * 0.54);
    ctx.quadraticCurveTo(-len * 0.52, thick * 0.22, -len * 0.36, -thick * 0.55);
    ctx.closePath();
    ctx.fill();

    // 3 根柔和分趾弧线阴影
    ctx.strokeStyle = 'rgba(26, 20, 12, 0.55)';
    ctx.lineWidth = Math.max(1.3, thick * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(len * 0.42, -thick * 0.10);
    ctx.lineTo(len * 0.80, -thick * 0.04);
    ctx.moveTo(len * 0.38, thick * 0.18);
    ctx.lineTo(len * 0.74, thick * 0.28);
    ctx.stroke();

    // 脚背柔和哑光受光面
    ctx.fillStyle = 'rgba(255, 245, 200, 0.14)';
    ctx.beginPath();
    ctx.ellipse(len * 0.12, -thick * 0.22, len * 0.32, thick * 0.22, -0.1, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawNaiwaClayHand(ctx, x, y, size, angle, mode, flipSign) {
    var fl = flipSign < 0 ? -1 : 1;
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    ctx.scale(fl, 1);

    var hg = ctx.createRadialGradient(-size * 0.22, -size * 0.25, size * 0.12, 0, 0, size * 1.25);
    hg.addColorStop(0, '#786A4D');
    hg.addColorStop(0.52, '#524834');
    hg.addColorStop(1, '#312A1E');
    ctx.fillStyle = hg;

    if (mode === 'open_palm') {
      // 图 1 斜前上方立掌格挡：深灰棕手掌 + 4 根并拢微张手指 + 侧展大拇指
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.72, size * 0.62, 0, 0, TWO_PI);
      ctx.fill();

      // 4 根立起手指（从食指到小指平滑排列）
      var fingerOffsets = [
        { ox: -size * 0.42, oy: -size * 0.40, tx: -size * 0.56, ty: -size * 1.18, rad: size * 0.18 },
        { ox: -size * 0.14, oy: -size * 0.48, tx: -size * 0.18, ty: -size * 1.32, rad: size * 0.185 },
        { ox:  size * 0.14, oy: -size * 0.46, tx:  size * 0.18, ty: -size * 1.26, rad: size * 0.18 },
        { ox:  size * 0.38, oy: -size * 0.36, tx:  size * 0.48, ty: -size * 1.04, rad: size * 0.165 }
      ];
      for (var fi = 0; fi < fingerOffsets.length; fi++) {
        var f = fingerOffsets[fi];
        drawRoundedCapsule(ctx, f.ox, f.oy, f.tx, f.ty, f.rad, hg);
      }
      // 内侧斜翘大拇指
      drawRoundedCapsule(ctx, size * 0.44, -size * 0.04, size * 0.94, -size * 0.44, size * 0.21, hg);

      // 指缝微影提升立体感
      ctx.strokeStyle = 'rgba(26, 20, 12, 0.42)';
      ctx.lineWidth = Math.max(1.2, size * 0.09);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-size * 0.32, -size * 0.58);
      ctx.lineTo(-size * 0.38, -size * 1.05);
      ctx.moveTo(0, -size * 0.62);
      ctx.lineTo(0, -size * 1.12);
      ctx.moveTo(size * 0.28, -size * 0.54);
      ctx.lineTo(size * 0.34, -size * 0.95);
      ctx.stroke();
    } else if (mode === 'fist') {
      // 图 1 腹前紧收握拳：圆润深灰棕拳头 + 紧握指节棱线 + 上扣大拇指
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.78, size * 0.68, 0, 0, TWO_PI);
      ctx.fill();

      // 左侧 3 枚紧握圆润指节
      for (var ki = -1; ki <= 1; ki++) {
        ctx.beginPath();
        ctx.ellipse(-size * 0.56, ki * size * 0.28, size * 0.24, size * 0.19, 0, 0, TWO_PI);
        ctx.fill();
      }
      // 上沿扣紧的大拇指
      drawRoundedCapsule(ctx, size * 0.22, -size * 0.44, -size * 0.38, -size * 0.50, size * 0.22, hg);

      // 拳缝柔和暗纹
      ctx.strokeStyle = 'rgba(24, 18, 12, 0.50)';
      ctx.lineWidth = Math.max(1.3, size * 0.10);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-size * 0.70, -size * 0.14);
      ctx.lineTo(-size * 0.22, -size * 0.12);
      ctx.moveTo(-size * 0.70, size * 0.15);
      ctx.lineTo(-size * 0.22, size * 0.16);
      ctx.stroke();
    } else {
      // 图 2 / 图 3 捧腹手掌：深灰棕手掌 + 4 根自然弯曲贴紧肚皮的手指 + 上沿大拇指
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.76, size * 0.62, 0, 0, TWO_PI);
      ctx.fill();

      var gripFingers = [
        { ox: size * 0.34, oy: -size * 0.42, tx: size * 0.96, ty: -size * 0.64, rad: size * 0.19 },
        { ox: size * 0.44, oy: -size * 0.14, tx: size * 1.18, ty: -size * 0.18, rad: size * 0.185 },
        { ox: size * 0.42, oy:  size * 0.16, tx: size * 1.14, ty:  size * 0.22, rad: size * 0.18 },
        { ox: size * 0.30, oy:  size * 0.40, tx: size * 0.92, ty:  size * 0.54, rad: size * 0.165 }
      ];
      for (var gi = 0; gi < gripFingers.length; gi++) {
        var gf = gripFingers[gi];
        drawRoundedCapsule(ctx, gf.ox, gf.oy, gf.tx, gf.ty, gf.rad, hg);
      }

      ctx.strokeStyle = 'rgba(24, 18, 12, 0.45)';
      ctx.lineWidth = Math.max(1.2, size * 0.095);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(size * 0.48, -size * 0.30);
      ctx.lineTo(size * 0.98, -size * 0.38);
      ctx.moveTo(size * 0.52, 0.02 * size);
      ctx.lineTo(size * 1.04, 0.04 * size);
      ctx.moveTo(size * 0.44, size * 0.30);
      ctx.lineTo(size * 0.90, size * 0.38);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawNaiwaDeadpanEyes(ctx, r, lookOffsetX, lookOffsetY, eyeScale) {
    var sc = eyeScale == null ? 1 : eyeScale;
    var lx = lookOffsetX || 0;
    var ly = lookOffsetY || 0;
    var eyeR = r * 0.132 * sc;
    var leftEx = -r * 0.25 + lx;
    var rightEx = r * 0.21 + lx;
    var eyeY = -r * 0.08 + ly;
    var eyes = [
      { x: leftEx, y: eyeY, rx: eyeR * 0.92, ry: eyeR * 1.06 },
      { x: rightEx, y: eyeY + r * 0.015, rx: eyeR * 1.08, ry: eyeR * 1.08 }
    ];

    for (var i = 0; i < eyes.length; i++) {
      var e = eyes[i];
      // 薄荷绿微凸眼圈（严格还原图 1 笃定死鱼眼）
      var eg = ctx.createRadialGradient(e.x - e.rx * 0.25, e.y - e.ry * 0.25, e.rx * 0.15, e.x, e.y, e.rx * 1.18);
      eg.addColorStop(0, '#C7EFB8');
      eg.addColorStop(0.58, '#7DC578');
      eg.addColorStop(1, '#4C8D4A');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, TWO_PI);
      ctx.fill();

      // 漆黑圆瞳
      ctx.fillStyle = '#111412';
      ctx.beginPath();
      ctx.ellipse(e.x + lx * 0.16, e.y + r * 0.008, e.rx * 0.66, e.ry * 0.70, 0, 0, TWO_PI);
      ctx.fill();

      // 细小白高光
      ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
      ctx.beginPath();
      ctx.arc(e.x + lx * 0.16 - e.rx * 0.22, e.y - e.ry * 0.24, e.rx * 0.19, 0, TWO_PI);
      ctx.fill();
    }

    // 笃定平静微抿一字嘴
    ctx.strokeStyle = '#2B1B0D';
    ctx.lineWidth = Math.max(2.0, r * 0.032);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.22 + lx * 1.1, r * 0.08 + ly);
    ctx.quadraticCurveTo(-r * 0.04 + lx * 1.1, r * 0.105 + ly, r * 0.14 + lx * 1.1, r * 0.075 + ly);
    ctx.stroke();
  }

  function drawNaiwaLaughMouthAndEyes(ctx, r, time, mp3Amp, laughWeight, backWeight) {
    var lw = Math.max(0, Math.min(1, laughWeight == null ? 1 : laughWeight));
    var bw = Math.max(0, Math.min(1, backWeight || 0));

    // 月牙笑眼（高弯深棕粗弧，紧眯狂笑）
    ctx.strokeStyle = '#241208';
    ctx.lineWidth = Math.max(3.0, r * 0.056);
    ctx.lineCap = 'round';
    var eyeArcLift = r * (0.14 + lw * 0.05);
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 0.07);
    ctx.quadraticCurveTo(-r * 0.20, -r * 0.07 - eyeArcLift, -r * 0.06, -r * 0.09);
    ctx.moveTo(r * 0.07, -r * 0.09);
    ctx.quadraticCurveTo(r * 0.21, -r * 0.07 - eyeArcLift, r * 0.35, -r * 0.06);
    ctx.stroke();

    // 巨张暗红口腔 + 清晰上下两排洁白牙齿（还原图 2 / 图 3）
    var mouthOpen = lerp(0.06, 1.18 + mp3Amp * 0.32 + Math.abs(Math.sin(time * 22)) * 0.12 + bw * 0.10, lw);
    var mouthW = r * (0.35 + bw * 0.03);
    var mouthH = r * 0.32 * mouthOpen;
    var mY = r * (0.10 - bw * 0.05);

    var mg = ctx.createRadialGradient(0, mY + mouthH * 0.08, mouthW * 0.08, 0, mY, mouthW * 1.25);
    mg.addColorStop(0, '#8A1C21');
    mg.addColorStop(0.55, '#460B10');
    mg.addColorStop(1, '#190305');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.moveTo(-mouthW, mY - mouthH * 0.34);
    ctx.quadraticCurveTo(0, mY - mouthH * 0.90, mouthW, mY - mouthH * 0.34);
    ctx.bezierCurveTo(mouthW * 1.06, mY + mouthH * 0.96, -mouthW * 1.06, mY + mouthH * 0.96, -mouthW, mY - mouthH * 0.34);
    ctx.closePath();
    ctx.fill();

    if (lw > 0.15) {
      // 粉红小舌头（微露口腔深处）
      ctx.fillStyle = '#B8333D';
      ctx.beginPath();
      ctx.ellipse(0, mY + mouthH * 0.32, mouthW * 0.44, mouthH * 0.24, 0, 0, TWO_PI);
      ctx.fill();

      // 清晰上排白牙（宽弧饱满亮白）
      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath();
      ctx.moveTo(-mouthW * 0.84, mY - mouthH * 0.32);
      ctx.quadraticCurveTo(0, mY - mouthH * 0.76, mouthW * 0.84, mY - mouthH * 0.32);
      ctx.lineTo(mouthW * 0.74, mY - mouthH * 0.02);
      ctx.quadraticCurveTo(0, mY - mouthH * 0.24, -mouthW * 0.74, mY - mouthH * 0.02);
      ctx.closePath();
      ctx.fill();

      // 清晰下排白牙（紧贴下颌内缘亮白弧）
      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath();
      ctx.moveTo(-mouthW * 0.70, mY + mouthH * 0.56);
      ctx.quadraticCurveTo(0, mY + mouthH * 0.86, mouthW * 0.70, mY + mouthH * 0.56);
      ctx.lineTo(mouthW * 0.60, mY + mouthH * 0.34);
      ctx.quadraticCurveTo(0, mY + mouthH * 0.56, -mouthW * 0.60, mY + mouthH * 0.34);
      ctx.closePath();
      ctx.fill();
    }
  }

  /* ========================================================================
     7.1 复活期专属父子骨骼武术招架（图 1：宽马步 + 斜前立掌 + 腹前收拳 + 镜像转胯 + 白色破风气浪）
     ======================================================================== */
  function drawTrueFormParrySkeleton(ctx, r, time, flash, parryCfg) {
    // dir = +1 为左招架（左手向画面左侧斜上立掌、右手握拳收于腹前，严格同图 1）
    // dir = -1 为右招架（右手向画面右侧斜上立掌、左手握拳收于腹前，丝滑镜像转胯）
    var dir = parryCfg.dir != null ? parryCfg.dir : 1;
    var stanceDepth = parryCfg.stanceDepth != null ? parryCfg.stanceDepth : 1;
    var whoosh = parryCfg.whoosh || 0;
    var whooshSide = parryCfg.whooshSide != null ? parryCfg.whooshSide : -1; // -1 左侧气浪, +1 右侧气浪
    var bellySlapT = parryCfg.bellySlapT || 0; // 0..1: 招架收势拍肚过渡到狂笑
    var hipTwistPop = Math.sin(Math.min(1, Math.abs(dir)) * Math.PI) * 0.04;

    var bodyFill = clayGrad(ctx, -dir * r * 0.10, -r * 0.14, r * 1.24, NAIWA_TRUE_CLAY_PALETTE);
    var legShadeFill = clayGrad(ctx, 0, r * 0.32, r * 1.15, {
      hi: '#FFE57A', mid: '#F4BE35', warm: '#D88D1A', deep: '#AA610E'
    });

    // 1) 骨盆根锚点（宽马步下沉重心 + 转胯微起落）
    var pelvisY = r * (0.24 + stanceDepth * 0.11 - bellySlapT * 0.08 - hipTwistPop);
    ctx.save();
    ctx.translate(0, pelvisY);

    // 2) 子骨骼 A：宽马步双腿（大腿横向舒展 + 小腿稳扎下垂 + 深灰棕三趾大鸭蹼脚）
    var hipSpreadX = r * (0.34 + stanceDepth * 0.08);
    var kneeSpreadX = r * (0.64 + stanceDepth * 0.24 - bellySlapT * 0.14);
    var kneeY = r * (0.14 - stanceDepth * 0.04);
    var ankleSpreadX = r * (0.58 + stanceDepth * 0.16 - bellySlapT * 0.12);
    var ankleY = r * (0.62 - stanceDepth * 0.05);

    // 左/右脚蹼先落底
    drawNaiwaWebbedFoot(ctx, -ankleSpreadX - r * 0.08, ankleY + r * 0.06, r * 0.42, r * 0.13, -0.04, -1);
    drawNaiwaWebbedFoot(ctx, ankleSpreadX + r * 0.08, ankleY + r * 0.06, r * 0.42, r * 0.13, 0.04, 1);

    // 左马步腿（大腿 -> 膝盖 -> 小腿）
    drawRoundedCapsule(ctx, -hipSpreadX, r * 0.04, -kneeSpreadX, kneeY, r * 0.20, legShadeFill);
    drawRoundedCapsule(ctx, -kneeSpreadX, kneeY, -ankleSpreadX, ankleY, r * 0.175, bodyFill);
    // 右马步腿（大腿 -> 膝盖 -> 小腿）
    drawRoundedCapsule(ctx, hipSpreadX, r * 0.04, kneeSpreadX, kneeY, r * 0.20, legShadeFill);
    drawRoundedCapsule(ctx, kneeSpreadX, kneeY, ankleSpreadX, ankleY, r * 0.175, bodyFill);

    // 3) 子骨骼 B：脊柱与一体化梨形躯干 + 颈部 + 圆润头部（与骨盆父子绑定，绝不头身脱节）
    ctx.save();
    var torsoLean = -dir * 0.075 * stanceDepth * (1 - bellySlapT);
    ctx.rotate(torsoLean);
    ctx.scale(1 + stanceDepth * 0.03, 1 - stanceDepth * 0.02);

    var headOffsetX = -dir * r * 0.08 * (1 - bellySlapT);
    var headTopY = -r * 1.18;

    // 梨形浑圆一体粘土躯干+颈+头（严格还原图 1 轮廓）
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(headOffsetX, headTopY);
    ctx.bezierCurveTo(
      headOffsetX + r * 0.36, headTopY,
      headOffsetX + r * 0.44, -r * 0.78,
      r * 0.56, -r * 0.50
    );
    ctx.bezierCurveTo(r * 0.88, -r * 0.24, r * 0.88, r * 0.24, r * 0.58, r * 0.40);
    ctx.bezierCurveTo(r * 0.28, r * 0.50, -r * 0.28, r * 0.50, -r * 0.58, r * 0.40);
    ctx.bezierCurveTo(-r * 0.88, r * 0.24, -r * 0.88, -r * 0.24, -r * 0.56, -r * 0.50);
    ctx.bezierCurveTo(
      headOffsetX - r * 0.44, -r * 0.78,
      headOffsetX - r * 0.36, headTopY,
      headOffsetX, headTopY
    );
    ctx.closePath();
    ctx.fill();

    // 奶白圆润大肚皮（锚定在躯干正面，随转胯微偏）
    var bellyCx = -dir * r * 0.06 * (1 - bellySlapT);
    var bellyCy = -r * 0.06;
    ctx.fillStyle = bellyGrad(ctx, bellyCx, bellyCy, r * 0.62);
    ctx.beginPath();
    ctx.ellipse(bellyCx, bellyCy, r * 0.57, r * 0.44, 0, 0, TWO_PI);
    ctx.fill();

    // 4) 子骨骼 C：头部面部（严格锚定在躯干头部穹顶内）
    ctx.save();
    ctx.translate(headOffsetX, -r * 0.86);
    if (bellySlapT > 0.35) {
      var laughBlend = easeOutCubic((bellySlapT - 0.35) / 0.65);
      drawNaiwaLaughMouthAndEyes(ctx, r * 0.92, time, 0.35, laughBlend, laughBlend * 0.5);
    } else {
      drawNaiwaDeadpanEyes(ctx, r, -dir * r * 0.06, 0, 1);
    }
    drawClayGloss(ctx, -dir * r * 0.10, -r * 0.22, r * 0.16, r * 0.07, -0.22, 0.32);
    ctx.restore();

    // 5) 子骨骼 D：双臂（左/右丝滑镜像切换：一手斜前上方伸直立掌格挡 + 另一手握拳紧收奶白肚皮前）
    // 格挡侧 = -dir；收拳侧 = +dir
    var blockSide = -dir;
    var fistSide = dir;

    // 格挡臂：肩 -> 肘 -> 腕（向斜前上方舒展立掌；bellySlapT 时拍回肚皮）
    var bShX = blockSide * r * 0.52;
    var bShY = -r * 0.46;
    var bElX = lerp(blockSide * r * 0.86, blockSide * r * 0.82, bellySlapT);
    var bElY = lerp(-r * 0.38, -r * 0.14, bellySlapT);
    var bWrX = lerp(blockSide * r * 1.24, blockSide * r * 0.32, bellySlapT);
    var bWrY = lerp(-r * 0.62, -r * 0.02, bellySlapT);

    // 收拳臂：肩 -> 外展肘 -> 腹前收拳（紧贴奶白肚皮）
    var fShX = fistSide * r * 0.54;
    var fShY = -r * 0.42;
    var fElX = lerp(fistSide * r * 0.86, fistSide * r * 0.82, bellySlapT);
    var fElY = lerp(-r * 0.08, -r * 0.12, bellySlapT);
    var fWrX = lerp(fistSide * r * 0.26, fistSide * r * 0.32, bellySlapT);
    var fWrY = lerp(-r * 0.10, -r * 0.02, bellySlapT);

    // 渲染格挡臂与深灰棕立掌
    drawRoundedCapsule(ctx, bShX, bShY, bElX, bElY, r * 0.185, bodyFill);
    drawRoundedCapsule(ctx, bElX, bElY, bWrX, bWrY, r * 0.16, bodyFill);
    if (bellySlapT > 0.45) {
      drawNaiwaClayHand(ctx, bWrX, bWrY, r * 0.21, blockSide < 0 ? 0.15 : -0.15, 'belly_grip', blockSide < 0 ? 1 : -1);
    } else {
      var palmTilt = blockSide < 0 ? -0.52 : 0.52;
      drawNaiwaClayHand(ctx, bWrX, bWrY, r * 0.22, palmTilt, 'open_palm', blockSide < 0 ? 1 : -1);
    }

    // 渲染收拳臂与深灰棕紧握拳头
    drawRoundedCapsule(ctx, fShX, fShY, fElX, fElY, r * 0.185, bodyFill);
    drawRoundedCapsule(ctx, fElX, fElY, fWrX, fWrY, r * 0.16, bodyFill);
    if (bellySlapT > 0.45) {
      drawNaiwaClayHand(ctx, fWrX, fWrY, r * 0.21, fistSide < 0 ? 0.15 : -0.15, 'belly_grip', fistSide < 0 ? 1 : -1);
    } else {
      drawNaiwaClayHand(ctx, fWrX, fWrY, r * 0.20, 0, 'fist', fistSide > 0 ? 1 : -1);
    }

    // 6) 白色破风气浪（左右招架切换瞬间凌厉爆发，无 shadowBlur）
    if (whoosh > 0.02) {
      ctx.save();
      var ws = whooshSide < 0 ? -1 : 1;
      var expand = 1 + (1 - whoosh) * 0.48;
      ctx.lineCap = 'round';

      // 立掌前锋三道锐利白色破风气浪弧
      var baseArcA = ws < 0 ? Math.PI : 0;
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (whoosh * 0.94).toFixed(2) + ')';
      ctx.lineWidth = Math.max(4.5, r * 0.075);
      ctx.beginPath();
      ctx.arc(ws * r * 0.42, -r * 0.44, r * 0.98 * expand, baseArcA - 0.62, baseArcA + 0.56);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(224, 247, 255, ' + (whoosh * 0.72).toFixed(2) + ')';
      ctx.lineWidth = Math.max(2.6, r * 0.044);
      ctx.beginPath();
      ctx.arc(ws * r * 0.46, -r * 0.44, r * 1.18 * expand, baseArcA - 0.46, baseArcA + 0.42);
      ctx.stroke();

      // 转胯横扫白色高速气旋丝带
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (whoosh * 0.76).toFixed(2) + ')';
      ctx.lineWidth = Math.max(2.8, r * 0.045);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.04, r * 1.24 * expand, r * 0.34, ws * -0.14, ws < 0 ? 0.25 : Math.PI + 0.25, ws < 0 ? Math.PI * 1.18 : Math.PI * 2.18);
      ctx.stroke();

      // 掌边破风速度短线条
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (whoosh * 0.85).toFixed(2) + ')';
      ctx.lineWidth = 2.2;
      for (var wi = -1; wi <= 1; wi++) {
        var wy = -r * 0.54 + wi * r * 0.20;
        var wx0 = ws * r * (1.16 + (1 - whoosh) * 0.22);
        ctx.beginPath();
        ctx.moveTo(wx0, wy);
        ctx.lineTo(wx0 + ws * r * 0.38, wy - r * 0.08 + wi * r * 0.05);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.65, flash * 4.5) + ')';
      ctx.beginPath();
      ctx.arc(0, -r * 0.26, r * 0.98, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore(); // end spine
    ctx.restore(); // end pelvis
  }

  /* ========================================================================
     7.2 三阶段招牌前仰后合捧腹狂笑骨骼（图 2 前倾弯腰捧腹 ↔ 图 3 后仰仰天捧腹）
     ======================================================================== */
  function drawTrueFormLaughSkeleton(ctx, r, time, mp3Amp, flash, pose) {
    // bend = -1 为图 2（大幅度前倾弓背 + 双手死死捂在奶白肚皮正前方）
    // bend = +1 为图 3（双脚外八蹬地 + 大幅后仰挺出奶白大肚皮 + 双手紧捂肚皮两侧 + 仰天露齿狂笑）
    var bend = Math.max(-1, Math.min(1, pose.bend || 0));
    var fwd = Math.max(0, -bend);
    var back = Math.max(0, bend);
    var laughW = pose.laugh != null ? pose.laugh : 1;

    var jiggle = Math.sin(time * 24) * (0.042 + mp3Amp * 0.045) * laughW;
    var patBeat = Math.sin(time * 20) * r * 0.032 * laughW;
    var bodyFill = clayGrad(ctx, -r * 0.08 + back * r * 0.08, -r * 0.14, r * 1.24, NAIWA_TRUE_CLAY_PALETTE);
    var legShadeFill = clayGrad(ctx, 0, r * 0.38, r * 1.05, {
      hi: '#FFE57A', mid: '#F4BE35', warm: '#D88D1A', deep: '#AA610E'
    });

    // 1) 骨盆锚点与双脚（图 3 后仰时双脚大幅外八蹬地稳住重心）
    var splayFoot = r * (0.40 + back * 0.20);
    var kneeOut = r * (0.40 + back * 0.16);
    var stompL = Math.max(0, Math.sin(time * 17)) * r * 0.065 * laughW;
    var stompR = Math.max(0, Math.sin(time * 17 + Math.PI)) * r * 0.065 * laughW;

    // 外八稳扎三趾深灰棕脚蹼
    drawNaiwaWebbedFoot(ctx, -splayFoot * 1.06, r * 0.94 - stompL, r * 0.40, r * 0.125, -0.08 - back * 0.10, -1);
    drawNaiwaWebbedFoot(ctx, splayFoot * 1.06, r * 0.94 - stompR, r * 0.40, r * 0.125, 0.08 + back * 0.10, 1);

    // 大腿 + 小腿（微屈膝缓冲，后仰时外展支撑挺腹）
    drawRoundedCapsule(ctx, -r * 0.30, r * 0.44, -kneeOut, r * 0.68 - stompL * 0.4, r * 0.20, legShadeFill);
    drawRoundedCapsule(ctx, -kneeOut, r * 0.68 - stompL * 0.4, -splayFoot * 0.94, r * 0.90 - stompL, r * 0.175, bodyFill);
    drawRoundedCapsule(ctx, r * 0.30, r * 0.44, kneeOut, r * 0.68 - stompR * 0.4, r * 0.20, legShadeFill);
    drawRoundedCapsule(ctx, kneeOut, r * 0.68 - stompR * 0.4, splayFoot * 0.94, r * 0.90 - stompR, r * 0.175, bodyFill);

    // 2) 子骨骼：脊柱（以骨盆 r * 0.38 为轴心大幅前倾弓背 ↔ 后仰挺腹）
    ctx.save();
    var pivotY = r * 0.38;
    ctx.translate(0, pivotY);
    var spineTilt = -fwd * 0.34 + back * 0.28;
    ctx.rotate(spineTilt);
    ctx.scale(1 + fwd * 0.07 + back * 0.04 + jiggle, 1 - fwd * 0.05 + back * 0.02 - jiggle * 0.45);
    ctx.translate(0, -pivotY);

    // 一体化梨形粘土身体 + 弓背/仰颈平滑形变（头身完全无缝相连）
    var headCx = -fwd * r * 0.28 + back * r * 0.22;
    var headCy = -r * 0.72 + fwd * r * 0.18 - back * r * 0.08;
    var backBulgeX = r * (0.98 + fwd * 0.26 - back * 0.14);
    var frontChestX = -r * (0.94 - fwd * 0.12 + back * 0.18);

    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(headCx, headCy - r * 0.30);
    // 右侧背脊（前倾时大幅弓起圆润驼背，后仰时收紧）
    ctx.bezierCurveTo(
      headCx + r * 0.42 + fwd * r * 0.18, headCy - r * 0.26,
      backBulgeX, -r * 0.26 + fwd * r * 0.06,
      r * 0.74, r * 0.56
    );
    // 圆润臀底
    ctx.bezierCurveTo(r * 0.40, r * 0.88, -r * 0.40, r * 0.88, -r * 0.74, r * 0.56);
    // 左侧胸腹（后仰时大幅前挺出奶白大肚皮）
    ctx.bezierCurveTo(
      frontChestX, r * 0.06 - back * r * 0.10,
      headCx - r * 0.44 - back * r * 0.06, headCy + r * 0.16,
      headCx, headCy - r * 0.30
    );
    ctx.closePath();
    ctx.fill();

    // 3) 奶白大肚皮（图 2 微收在下腹正前，图 3 大幅向前上方圆润挺出）
    var bellyCx = -r * (0.04 + fwd * 0.08 + back * 0.14);
    var bellyCy = r * (0.14 + fwd * 0.10 - back * 0.10);
    var bellyRx = r * (0.56 - fwd * 0.04 + back * 0.08);
    var bellyRy = r * (0.48 - fwd * 0.04 + back * 0.06);
    ctx.fillStyle = bellyGrad(ctx, bellyCx, bellyCy, Math.max(bellyRx, bellyRy) * 1.12);
    ctx.beginPath();
    ctx.ellipse(bellyCx, bellyCy, bellyRx, bellyRy, -fwd * 0.12 + back * 0.14, 0, TWO_PI);
    ctx.fill();

    // 4) 子骨骼：头部表情（紧密锚定在 headCx, headCy 穹顶内，前倾低头狂笑 ↔ 后仰仰天狂笑）
    ctx.save();
    ctx.translate(headCx, headCy);
    var headRot = -fwd * 0.24 + back * 0.46;
    ctx.rotate(headRot);
    drawNaiwaLaughMouthAndEyes(ctx, r * 0.96, time, mp3Amp, laughW, back);
    drawClayGloss(ctx, -r * 0.14, -r * 0.24, r * 0.17, r * 0.075, -0.22, 0.34);
    ctx.restore();

    // 5) 子骨骼：双臂与深灰棕捧腹手掌（全程牢牢锚定在奶白肚皮上！）
    // 图 2 (fwd): 双手紧捂并交叠在奶白肚皮正前方 (bellyCx ± 0.14r)
    // 图 3 (back): 双手紧捂在挺出肚皮的左右两侧 (bellyCx - 0.44r / bellyCx + 0.28r)
    var leftHandX = bellyCx - r * lerp(0.15, 0.44, back) + patBeat * 0.4;
    var leftHandY = bellyCy + r * lerp(0.14, -0.02, back) + patBeat;
    var rightHandX = bellyCx + r * lerp(0.17, 0.26, back) - patBeat * 0.4;
    var rightHandY = bellyCy + r * lerp(0.15, 0.04, back) - patBeat;

    var leftShX = -r * (0.58 + fwd * 0.04 - back * 0.04);
    var leftShY = -r * (0.18 - fwd * 0.08 + back * 0.04);
    var leftElX = -r * (0.86 + fwd * 0.06 - back * 0.06);
    var leftElY = r * (0.16 + fwd * 0.10 - back * 0.16);

    var rightShX = r * (0.58 + fwd * 0.10 - back * 0.04);
    var rightShY = -r * (0.18 - fwd * 0.06 + back * 0.02);
    var rightElX = r * (0.88 + fwd * 0.08 - back * 0.02);
    var rightElY = r * (0.16 + fwd * 0.08 - back * 0.12);

    // 左臂（肩 -> 肘 -> 紧贴肚皮左前/左侧的深灰棕手掌）
    drawRoundedCapsule(ctx, leftShX, leftShY, leftElX, leftElY, r * 0.19, bodyFill);
    drawRoundedCapsule(ctx, leftElX, leftElY, leftHandX, leftHandY, r * 0.17, bodyFill);
    drawNaiwaClayHand(ctx, leftHandX, leftHandY, r * 0.205, lerp(0.24, -0.18, back), 'belly_grip', 1);

    // 右臂（肩 -> 肘 -> 紧贴肚皮右前/右侧的深灰棕手掌）
    drawRoundedCapsule(ctx, rightShX, rightShY, rightElX, rightElY, r * 0.19, bodyFill);
    drawRoundedCapsule(ctx, rightElX, rightElY, rightHandX, rightHandY, r * 0.17, bodyFill);
    drawNaiwaClayHand(ctx, rightHandX, rightHandY, r * 0.205, lerp(-0.24, 0.16, back), 'belly_grip', -1);

    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.65, flash * 4.5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.98, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFullFusionAura(ctx, radius, stacks, time) {
    ctx.save();
    var spin = time * (1.5 + stacks * 0.75);
    for (var i = 0; i < stacks; i++) {
      var spread = radius * (1.04 + i * 0.095);
      var angle = spin + i * 1.28;
      ctx.beginPath();
      ctx.ellipse(0, radius * 0.76, spread, spread * 0.34, 0, angle, angle + 4.6);
      ctx.strokeStyle = '#9B243E';
      ctx.globalAlpha = 0.36 + stacks * 0.105;
      ctx.lineWidth = 4 + stacks * 0.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, radius * 0.76, spread + 2, spread * 0.34, 0, angle, angle + 2.2);
      ctx.strokeStyle = '#E4A347';
      ctx.lineWidth = 2.7;
      ctx.stroke();
    }
    for (var j = 0; j < stacks * 4; j++) {
      var rise = (time * (0.7 + stacks * 0.12) + j * 0.19) % 1;
      var sparkAngle = spin * 0.7 + j * 2.4;
      var x = Math.cos(sparkAngle) * radius * (1.02 + rise * 0.4);
      var y = radius * (0.77 + Math.sin(sparkAngle) * 0.34 - rise * 1.08);
      ctx.globalAlpha = 1 - rise;
      ctx.fillStyle = j % 2 ? '#FBC35B' : '#FF5D64';
      ctx.fillRect(x, y, 2 + stacks * 0.3, 3 + stacks * 0.9);
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     大笑奶蛙「吸魂里程碑 & 单魂质变」视觉辅助（无 shadowBlur）
     - zodiacAbsorbStacks >= 10：脚下缓慢旋转的金色「百兽共鸣」十二星点光环
     - zodiacEmpowered 存在 >0 的待发强化技：肩侧/周身 1~2 枚柔和脉冲金光残魂星芒
     ------------------------------------------------------------------------ */
  function drawZodiacResonanceHalo(ctx, r, time, alphaScale) {
    var aScale = (typeof alphaScale === 'number') ? alphaScale : 1;
    if (aScale <= 0.01) return;
    var t = time || 0;
    var cy = r * 0.80;
    var rx = r * 1.42;
    var ry = r * 0.56;
    var rot = t * 0.38;

    ctx.save();
    ctx.globalAlpha = aScale;

    // 脚下淡金柔光底盘
    ctx.save();
    ctx.translate(0, cy);
    ctx.scale(1, ry / rx);
    var rg = ctx.createRadialGradient(0, 0, rx * 0.45, 0, 0, rx * 1.14);
    rg.addColorStop(0, 'rgba(250, 204, 21, 0)');
    rg.addColorStop(0.68, 'rgba(250, 204, 21, 0.20)');
    rg.addColorStop(0.88, 'rgba(254, 240, 138, 0.30)');
    rg.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 1.14, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // 双层金色椭圆轨道环
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.46)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.ellipse(0, cy, rx, ry, 0, 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, cy, rx * 0.94, ry * 0.94, 0, 0, TWO_PI);
    ctx.stroke();

    // 缓慢旋转的十二星点
    for (var k = 0; k < 12; k++) {
      var ang = rot + (k / 12) * TWO_PI;
      var sx = Math.cos(ang) * rx;
      var sy = cy + Math.sin(ang) * ry;
      var pulse = 0.72 + 0.28 * Math.sin(t * 3.4 + k * 0.52);
      var depthScale = 0.80 + 0.25 * ((Math.sin(ang) + 1) * 0.5);
      var starR = (3.4 + (k % 3 === 0 ? 1.5 : 0)) * depthScale * pulse;

      // 星点柔和金晕
      ctx.fillStyle = 'rgba(250, 204, 21, ' + (0.34 * pulse).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(sx, sy, starR * 2.0, 0, TWO_PI);
      ctx.fill();

      // 四角金芒星点
      ctx.fillStyle = 'rgba(255, 253, 224, ' + (0.90 * pulse).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(sx, sy - starR * 1.45);
      ctx.lineTo(sx + starR * 0.42, sy - starR * 0.42);
      ctx.lineTo(sx + starR * 1.45, sy);
      ctx.lineTo(sx + starR * 0.42, sy + starR * 0.42);
      ctx.lineTo(sx, sy + starR * 1.45);
      ctx.lineTo(sx - starR * 0.42, sy + starR * 0.42);
      ctx.lineTo(sx - starR * 1.45, sy);
      ctx.lineTo(sx - starR * 0.42, sy - starR * 0.42);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function countZodiacEmpoweredPending(boss) {
    var ze = boss && boss.zodiacEmpowered;
    if (!ze) return 0;
    if (typeof ze === 'number') return ze > 0 ? Math.min(2, Math.ceil(ze)) : 0;
    var count = 0;
    if (Array.isArray(ze)) {
      for (var i = 0; i < ze.length; i++) {
        if (Number(ze[i]) > 0) count++;
      }
      return count;
    }
    if (typeof ze === 'object') {
      for (var key in ze) {
        if (Object.prototype.hasOwnProperty.call(ze, key) && Number(ze[key]) > 0) {
          count++;
        }
      }
    }
    return count;
  }

  function drawZodiacEmpoweredStars(ctx, boss, r, time) {
    var pending = countZodiacEmpoweredPending(boss);
    if (pending <= 0) return;
    var showCount = Math.min(2, pending);
    var t = time || 0;

    ctx.save();
    for (var s = 0; s < showCount; s++) {
      var side = (s === 0) ? -1 : 1;
      var bob = Math.sin(t * 3.4 + s * 2.2) * r * 0.12;
      var sway = Math.cos(t * 2.3 + s * 1.7) * r * 0.06;
      var sx = side * r * 1.06 + sway;
      var sy = -r * 0.38 + bob;
      var pulse = 0.78 + 0.22 * Math.sin(t * 5.6 + s * 1.9);
      var starR = r * 0.17 * pulse;

      // 柔和脉冲金光径向晕（无 shadowBlur）
      var sg = ctx.createRadialGradient(sx, sy, starR * 0.12, sx, sy, starR * 2.35);
      sg.addColorStop(0, 'rgba(255, 253, 232, ' + (0.72 * pulse).toFixed(3) + ')');
      sg.addColorStop(0.42, 'rgba(250, 204, 21, ' + (0.42 * pulse).toFixed(3) + ')');
      sg.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, starR * 2.35, 0, TWO_PI);
      ctx.fill();

      // 旋转八芒残魂金星（主四芒 + 斜四芒）
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(t * 1.15 * side);

      ctx.fillStyle = 'rgba(253, 224, 71, ' + (0.85 * pulse).toFixed(3) + ')';
      ctx.beginPath();
      for (var p = 0; p < 8; p++) {
        var pa = (p / 8) * TWO_PI;
        var pr = (p % 2 === 0) ? starR * 1.38 : starR * 0.42;
        var px = Math.cos(pa) * pr;
        var py = Math.sin(pa) * pr;
        if (p === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 254, 245, 0.96)';
      ctx.beginPath();
      ctx.arc(0, 0, starR * 0.34, 0, TWO_PI);
      ctx.fill();
      ctx.restore();

      // 伴随环绕微星粒
      var orbAng = t * 4.2 + s * Math.PI;
      ctx.fillStyle = 'rgba(254, 240, 138, 0.86)';
      ctx.beginPath();
      ctx.arc(sx + Math.cos(orbAng) * starR * 1.35, sy + Math.sin(orbAng) * starR * 0.78, Math.max(1.8, r * 0.032), 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFinalBoss(ctx, boss, time) {
    var x = boss.x;
    var y = boss.y;
    var r = Number.isFinite(boss.radius) && boss.radius > 0 ? boss.radius : 62;
    var phase = boss.phase || 1;
    var isPhase2 = (phase === 2);
    var isPhase3 = (phase >= 3);
    var laughing = (boss.laughTimer || 0) > 0;
    var flash = boss.hitFlash || 0;
    var facing = (boss.facing || 1);
    var tf = (boss.cfg && boss.cfg.trueForm) || {};
    var hasZodiacResonance = (boss.zodiacAbsorbStacks || 0) >= 10;

    var A = global.NaiwaAudio;
    var audioValue = A && A.getFinaleLaughAmplitude ? A.getFinaleLaughAmplitude() : 0;
    var mp3Amp = Number.isFinite(audioValue) ? Math.max(0, Math.min(1, audioValue)) : 0;

    // 【最高渲染优先级 1】：复活期招架状态（rise / parry_left / parry_right / belly_slap）
    // 确保 reviveSubState === 'parry_left' / 'parry_right' 绝不被普通站立或缝合技能分支提前拦截
    var reviveSub = boss.reviveSubState || '';
    var stancePose = boss.stancePose || '';
    var isReviveParryBranch = (
      reviveSub === 'parry_left' ||
      reviveSub === 'parry_right' ||
      reviveSub === 'rise' ||
      reviveSub === 'belly_slap' ||
      stancePose === 'parry_left' ||
      stancePose === 'parry_right' ||
      boss.state === 'revive_stance'
    );

    if (isReviveParryBranch) {
      var activeSub = (reviveSub && reviveSub !== 'none')
        ? reviveSub
        : ((stancePose && stancePose !== 'laugh_cycle') ? stancePose : 'rise');
      var subTimer = Number.isFinite(boss.reviveSubTimer)
        ? boss.reviveSubTimer
        : (Number.isFinite(boss.stancePoseTime) ? boss.stancePoseTime : (boss.stanceTime || 0));

      var riseDur = tf.stanceRiseDuration != null ? tf.stanceRiseDuration : 0.45;
      var leftDur = tf.stanceLeftDuration != null ? tf.stanceLeftDuration : 0.85;
      var rightDur = tf.stanceRightDuration != null ? tf.stanceRightDuration : 0.85;
      var bellyDur = tf.stanceBellyDuration != null ? tf.stanceBellyDuration : 0.50;

      var rTilt = 0;
      var rSquashY = 1;
      var rCrack = 0;
      var parryCfg = {
        dir: 1,
        stanceDepth: 1,
        whoosh: 0,
        whooshSide: -1,
        bellySlapT: 0
      };

      if (activeSub === 'rise') {
        var riseT = easeInOutCubic(subTimer / Math.max(0.1, riseDur));
        rTilt = lerp(1.43, 0, riseT);
        rSquashY = lerp(0.74, 1, riseT);
        rCrack = 1 - riseT;
        parryCfg.dir = 1;
        parryCfg.stanceDepth = easeOutCubic(riseT) * 0.72;
        parryCfg.whoosh = 0;
      } else if (activeSub === 'parry_left') {
        var lSnap = easeOutCubic(subTimer / Math.min(0.24, leftDur * 0.45));
        parryCfg.dir = 1; // 左立掌 + 右收拳（同图 1）
        parryCfg.stanceDepth = lerp(0.72, 1.0, lSnap);
        parryCfg.whooshSide = -1;
        parryCfg.whoosh = Math.max(0, 1 - subTimer / 0.52);
      } else if (activeSub === 'parry_right') {
        // 左右切换时丝滑镜像转胯（dir 从 +1 平滑旋至 -1）+ 右侧白色破风气浪
        var rTurn = easeInOutCubic(subTimer / Math.min(0.26, rightDur * 0.45));
        parryCfg.dir = lerp(1, -1, rTurn);
        parryCfg.stanceDepth = 1.0;
        parryCfg.whooshSide = 1;
        parryCfg.whoosh = Math.max(0, 1 - Math.max(0, subTimer - 0.04) / 0.54);
      } else {
        // belly_slap：收势拍肚，丝滑接入三阶段招牌狂笑
        var bT = easeInOutCubic(subTimer / Math.max(0.12, bellyDur));
        parryCfg.dir = -1;
        parryCfg.stanceDepth = lerp(1.0, 0.35, bT);
        parryCfg.bellySlapT = bT;
        parryCfg.whoosh = 0;
      }

      ctx.save();
      ctx.translate(x, y);
      drawGroundShadow(ctx, 0, r * 0.90, r * 1.12, r * 0.42, 0.40);
      if (hasZodiacResonance) drawZodiacResonanceHalo(ctx, r, time, 0.95);

      // 复活金红气场光晕（无 shadowBlur）
      var auraR = r * (1.58 + Math.sin(time * 9) * 0.08);
      var rWash = ctx.createRadialGradient(0, 0, r * 0.28, 0, 0, auraR);
      rWash.addColorStop(0, 'rgba(250, 204, 21, 0.34)');
      rWash.addColorStop(0.58, 'rgba(255, 42, 95, 0.22)');
      rWash.addColorStop(1, 'rgba(255, 42, 95, 0)');
      ctx.fillStyle = rWash;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, TWO_PI);
      ctx.fill();

      if (rCrack > 0.02) {
        ctx.strokeStyle = 'rgba(255, 64, 108, ' + (0.78 * rCrack).toFixed(2) + ')';
        ctx.lineWidth = 3;
        for (var rc = 0; rc < 6; rc++) {
          var rAng = rc * TWO_PI / 6;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(rAng) * r * 0.9, Math.sin(rAng) * r * 0.48);
          ctx.lineTo(Math.cos(rAng + 0.18) * r * 1.52, Math.sin(rAng + 0.18) * r * 0.68);
          ctx.stroke();
        }
      }

      ctx.save();
      ctx.rotate(rTilt);
      ctx.scale(1, rSquashY);
      drawTrueFormParrySkeleton(ctx, r, time, flash, parryCfg);
      ctx.restore();
      drawZodiacEmpoweredStars(ctx, boss, r, time);
      ctx.restore();
      return;
    }

    // 【优先级 2】：二阶段 / 三阶段完全体 / 诈死倒地
    if (isPhase2 || isPhase3 || boss.state === 'fake_death') {
      var pose = { bend: 0, laugh: 1 };
      var tilt = 0;
      var squashY = 1;
      var lift = Number.isFinite(boss.jumpHeight) ? Math.max(0, boss.jumpHeight) : 0;
      var crack = 0;

      if (boss.state === 'fake_death') {
        var down = boss.fakeDeathTime || 0;
        var fall = easeInOutCubic(down / 0.55);
        var glitchStart = tf.glitchStartSec != null ? tf.glitchStartSec : 6.0;
        var fakeDur = tf.fakeDeathDuration != null ? tf.fakeDeathDuration : 8.0;
        crack = easeInOutCubic((down - glitchStart) / 1.5);
        var jitter = crack * easeInOutCubic((fakeDur - down) / 0.25);
        var priorMove = boss.fallMovePose || 0;
        tilt = lerp(-(boss.fallDirection || 0) * priorMove * 0.11, 1.43, fall) + Math.sin(down * 42) * 0.026 * jitter;
        squashY = lerp(1, 0.74, fall);
        lift = Math.max(0, Number.isFinite(boss.fallHeight) ? boss.fallHeight : 0) * (1 - fall);
        pose.bend = lerp(boss.fallBend || 0, 0, fall);
        pose.laugh = (1 - priorMove * 0.35) * (1 - fall);
      } else if (isPhase3) {
        // 三阶段常态与释放音波/技能期间：严格依据 laughCycleTimer 用平滑正弦+三次缓动
        // 在图 2（弯腰弓背捂肚）与图 3（仰天挺肚捂腹）之间持续大幅度前仰后合狂笑，不被缝合技能覆盖回僵硬呆站
        var lcTimer = Number.isFinite(boss.laughCycleTimer)
          ? boss.laughCycleTimer
          : (Number.isFinite(boss.laughCyclePhase) ? boss.laughCyclePhase / 4.2 : time);
        var rawSin = Math.sin(lcTimer * 4.2);
        var halfWave = (rawSin + 1) * 0.5;
        pose.bend = easeInOutCubic(halfWave) * 2 - 1; // -1 (图2前倾弯腰) <-> +1 (图3后仰仰天)
        pose.laugh = 1;
        tilt = (boss.poseDirection || 0) * -0.045;
      } else {
        // 二阶段狂笑形态：同样保持顺滑前仰后合狂笑节奏
        var p2Phase = Number.isFinite(boss.laughCyclePhase) ? boss.laughCyclePhase : (time * 5.2);
        var p2Sin = Math.sin(p2Phase);
        pose.bend = easeInOutCubic((p2Sin + 1) * 0.5) * 2 - 1;
        pose.laugh = 1;
        tilt = -(boss.poseDirection || 0) * (boss.movePose || 0) * 0.08;
      }

      ctx.save();
      ctx.translate(x, y);
      drawGroundShadow(ctx, 0, r * 0.88, r * 1.04, r * 0.42, 0.39);
      if (hasZodiacResonance) drawZodiacResonanceHalo(ctx, r, time, boss.state === 'fake_death' ? 0.35 : 0.95);
      if (isPhase3 && boss.fullFusionStacks > 0) drawFullFusionAura(ctx, r, boss.fullFusionStacks, time);

      var aura = 1 - Math.min(1, Math.abs(tilt) / 1.43);
      var auraRadius = r * (1.56 + Math.sin(time * 8) * 0.09 + mp3Amp * 0.12);
      var wash = ctx.createRadialGradient(0, 0, r * 0.30, 0, 0, auraRadius);
      wash.addColorStop(0, 'rgba(250, 204, 21, ' + (0.31 * aura).toFixed(2) + ')');
      wash.addColorStop(0.58, 'rgba(255, 42, 95, ' + (0.23 * aura).toFixed(2) + ')');
      wash.addColorStop(1, 'rgba(255, 42, 95, 0)');
      ctx.fillStyle = wash;
      ctx.beginPath();
      ctx.arc(0, 0, auraRadius, 0, TWO_PI);
      ctx.fill();

      if (crack > 0) {
        ctx.strokeStyle = 'rgba(255, 64, 108, ' + (0.78 * crack).toFixed(2) + ')';
        ctx.lineWidth = 3;
        for (var c = 0; c < 6; c++) {
          var angle = c * TWO_PI / 6;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(angle) * r * 0.9, Math.sin(angle) * r * 0.48);
          ctx.lineTo(Math.cos(angle + 0.18) * r * 1.52, Math.sin(angle + 0.18) * r * 0.68);
          ctx.stroke();
        }
      }
      if (boss.trueRush > 0) {
        ctx.strokeStyle = 'rgba(255, 90, 121, 0.74)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.4, r * 1.13, r * 0.6, 0, 0, TWO_PI);
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(0, -lift);
      ctx.rotate(tilt);
      ctx.scale(1, squashY);
      drawTrueFormLaughSkeleton(ctx, r, time, mp3Amp, flash, pose);
      ctx.restore();
      if (boss.state !== 'fake_death') drawZodiacEmpoweredStars(ctx, boss, r, time);
      if ((boss.naichaBuffTimer || 0) > 0) drawNaichaBuffOverlay(ctx, boss, time);
      if ((boss.sprintDrTimer || 0) > 0) drawSprintDrShield(ctx, boss, r, time);
      ctx.restore();
      return;
    }

    // 第一阶段的原始粘土模型。
    var laughFreq = laughing ? 14 : 7;
    var shakeAmp = laughing ? 3.2 : 1.4;
    var shakeX = Math.sin(time * laughFreq * 1.3) * shakeAmp;
    var squash = 1 + Math.sin(time * laughFreq) * 0.055;
    var stretch = 1 / Math.sqrt(squash);

    ctx.save();
    ctx.translate(x + shakeX, y);

    // 地面厚重阴影
    drawGroundShadow(ctx, 0, r * 0.92, r * 0.92, r * 0.38, 0.38);
    if (hasZodiacResonance) drawZodiacResonanceHalo(ctx, r, time, 0.92);

    // 跳压腾空高度偏移
    var jumpZ = boss.jumpHeight || 0;
    ctx.save();
    ctx.translate(0, -jumpZ);
    ctx.scale(facing * squash, stretch);

    var bodyFill = clayGrad(ctx, 0, -r * 0.08, r * 1.18, {
      hi: '#FFF18A', mid: '#FFD444', warm: '#F2A318', deep: '#CE760E'
    });

    // 1) 双腿与深橄榄灰鸭蹼脚（二阶段剧烈双脚蹬地）
    var stompL = Math.sin(time * 6) * r * 0.04;
    var stompR = -Math.sin(time * 6) * r * 0.04;

    drawRoundedCapsule(ctx, -r * 0.34, r * 0.54, -r * 0.42, r * 0.92 - stompL, r * 0.18, bodyFill);
    drawRoundedCapsule(ctx, r * 0.34, r * 0.54, r * 0.42, r * 0.92 - stompR, r * 0.18, bodyFill);

    ctx.fillStyle = '#564E3D';
    ctx.beginPath();
    ctx.ellipse(-r * 0.48, r * 0.96 - stompL, r * 0.24, r * 0.1, -0.1, 0, TWO_PI);
    ctx.ellipse(r * 0.48, r * 0.96 - stompR, r * 0.24, r * 0.1, 0.1, 0, TWO_PI);
    ctx.fill();

    // 2) 标志性大葫芦/圆梨形奶蛙主躯干
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.96);
    ctx.bezierCurveTo(r * 0.38, -r * 0.96, r * 0.48, -r * 0.56, r * 0.58, -r * 0.32);
    ctx.bezierCurveTo(r * 0.98, -r * 0.06, r * 1.02, r * 0.58, r * 0.68, r * 0.8);
    ctx.bezierCurveTo(r * 0.34, r * 0.96, -r * 0.34, r * 0.96, -r * 0.68, r * 0.8);
    ctx.bezierCurveTo(-r * 1.02, r * 0.58, -r * 0.98, -r * 0.06, -r * 0.58, -r * 0.32);
    ctx.bezierCurveTo(-r * 0.48, -r * 0.56, -r * 0.38, -r * 0.96, 0, -r * 0.96);
    ctx.closePath();
    ctx.fill();

    // 3) 奶油大肚皮（捂肚狂笑时随 MP3 振幅剧烈震颤）
    var bellyJiggle = Math.sin(time * laughFreq * 1.5) * r * 0.025;
    ctx.fillStyle = bellyGrad(ctx, 0, r * 0.14 + bellyJiggle, r * 0.64);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.16 + bellyJiggle, r * 0.56, r * 0.5, 0, 0, TWO_PI);
    ctx.fill();

    // 4) 肥嘟嘟双臂环抱捂肚 + 标志性深灰手掌
    var pat = Math.sin(time * laughFreq) * r * 0.035;
    drawRoundedCapsule(ctx, -r * 0.66, -r * 0.16, -r * 0.84, r * 0.18 + pat, r * 0.2, bodyFill);
    drawRoundedCapsule(ctx, -r * 0.84, r * 0.18 + pat, -r * 0.34, r * 0.24 + pat, r * 0.18, bodyFill);
    drawRoundedCapsule(ctx, r * 0.66, -r * 0.16, r * 0.84, r * 0.18 - pat, r * 0.2, bodyFill);
    drawRoundedCapsule(ctx, r * 0.84, r * 0.18 - pat, r * 0.34, r * 0.24 - pat, r * 0.18, bodyFill);

    // 深橄榄灰小手掌按在肚皮上
    ctx.fillStyle = '#5F5642';
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, r * 0.24 + pat, r * 0.16, r * 0.11, 0.18, 0, TWO_PI);
    ctx.ellipse(r * 0.3, r * 0.24 - pat, r * 0.16, r * 0.11, -0.18, 0, TWO_PI);
    ctx.fill();

    // 5) 仰天狂笑表情（弯弯笑眼 + 巨张深红大嘴 + 白牙 + 颤动红舌）
    var mouthOpen = laughing ? 1.12 + Math.sin(time * 14) * 0.1 : 0.92 + Math.sin(time * 7) * 0.08;

    // 笑眯眯弯弯眼眉
    ctx.strokeStyle = '#4A2B0A';
    ctx.lineWidth = Math.max(2.6, r * 0.052);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.74);
    ctx.quadraticCurveTo(-r * 0.22, -r * 0.86, -r * 0.1, -r * 0.76);
    ctx.moveTo(r * 0.1, -r * 0.76);
    ctx.quadraticCurveTo(r * 0.22, -r * 0.86, r * 0.36, -r * 0.74);
    ctx.stroke();

    // 大张魔性口腔
    var mouthW = r * 0.33;
    var mouthH = r * 0.28 * mouthOpen;
    var mouthY = -r * 0.56;
    var mg = ctx.createRadialGradient(0, mouthY + mouthH * 0.2, mouthW * 0.1, 0, mouthY, mouthW * 1.2);
    mg.addColorStop(0, '#9E2A2B');
    mg.addColorStop(0.6, '#481014');
    mg.addColorStop(1, '#1E0507');

    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.moveTo(-mouthW, mouthY - mouthH * 0.35);
    ctx.quadraticCurveTo(0, mouthY - mouthH * 0.82, mouthW, mouthY - mouthH * 0.35);
    ctx.bezierCurveTo(mouthW * 1.04, mouthY + mouthH * 0.82, -mouthW * 1.04, mouthY + mouthH * 0.82, -mouthW, mouthY - mouthH * 0.35);
    ctx.closePath();
    ctx.fill();

    // 上排洁白牙齿
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.moveTo(-mouthW * 0.82, mouthY - mouthH * 0.32);
    ctx.quadraticCurveTo(0, mouthY - mouthH * 0.65, mouthW * 0.82, mouthY - mouthH * 0.32);
    ctx.lineTo(mouthW * 0.72, mouthY - mouthH * 0.04);
    ctx.quadraticCurveTo(0, mouthY - mouthH * 0.22, -mouthW * 0.72, mouthY - mouthH * 0.04);
    ctx.closePath();
    ctx.fill();

    // 颤动粉红舌头
    ctx.fillStyle = '#DF5656';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + mouthH * 0.44, mouthW * 0.56, mouthH * 0.26, 0, 0, TWO_PI);
    ctx.fill();

    // 头部柔和粘土高光
    drawClayGloss(ctx, -r * 0.18, -r * 0.86, r * 0.18, r * 0.08, -0.3, 0.36);

    // 受击闪白
    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.65, flash * 4.5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.95, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    drawZodiacEmpoweredStars(ctx, boss, r, time);
    if ((boss.naichaBuffTimer || 0) > 0) drawNaichaBuffOverlay(ctx, boss, time);
    if ((boss.sprintDrTimer || 0) > 0) drawSprintDrShield(ctx, boss, r, time);

    ctx.restore();
  }

  /* ========================================================================
     7.4 终极兄弟 Boss 高精度建模：「牛来」（图 4 & 5）与「袋鼠」（图 6 & 7）
     ======================================================================== */
  function drawBrotherNiulai(ctx, boss, time) {
    var r = boss.radius || 62;
    var facing = boss.facing || 1;
    var flash = boss.hitFlash || 0;
    var frenzy = (boss.frenzyTimer || 0) > 0;
    var isChargeWindup = boss.state === 'charge_windup';
    var isCharging = boss.state === 'charge';
    var isSlamWindup = boss.state === 'slam_windup';
    var isSlamRecover = boss.state === 'slam_recover';

    var stride = isCharging ? time * 24 : time * 8;
    var breath = Math.sin(time * 4.5) * r * 0.025;
    var sqX = isSlamWindup ? 0.92 : (isSlamRecover ? 1.16 : 1.0);
    var sqY = isSlamWindup ? 1.12 : (isSlamRecover ? 0.86 : 1.0);
    var bodyTilt = isCharging ? 0.24 : (isChargeWindup ? -0.14 : Math.sin(stride) * 0.04);

    ctx.save();
    ctx.translate(boss.x, boss.y);

    if (frenzy) {
      ctx.scale(1.12, 1.12);
    }

    drawGroundShadow(ctx, 0, r * 0.94, r * 1.04, r * 0.40, 0.36);

    ctx.save();
    ctx.scale(facing * sqX, sqY);
    ctx.rotate(bodyTilt);

    var furGrad = clayGrad(ctx, 0, -r * 0.08, r * 1.25, {
      hi: '#FDE047', mid: '#F5B727', warm: '#D98916', deep: '#9A540A'
    });
    var armFurGrad = clayGrad(ctx, 0, 0, r * 0.9, {
      hi: '#FCD34D', mid: '#E8A51E', warm: '#C97A10', deep: '#8B4908'
    });

    // 1) 厚实踩地双腿 + 深灰硬蹄
    var legL = Math.sin(stride) * r * 0.14;
    var legR = -legL;
    drawRoundedCapsule(ctx, -r * 0.32, r * 0.44, -r * 0.36 + legL, r * 0.88, r * 0.20, armFurGrad);
    drawRoundedCapsule(ctx, r * 0.32, r * 0.44, r * 0.36 + legR, r * 0.88, r * 0.20, armFurGrad);
    ctx.fillStyle = '#3F3F46';
    ctx.beginPath();
    ctx.ellipse(-r * 0.36 + legL, r * 0.92, r * 0.19, r * 0.10, 0, 0, TWO_PI);
    ctx.ellipse(r * 0.36 + legR, r * 0.92, r * 0.19, r * 0.10, 0, 0, TWO_PI);
    ctx.fill();

    // 2) 壮硕公牛身躯 + 蓬松金毛肩背绒毛锯齿
    ctx.fillStyle = furGrad;
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, -r * 0.22);
    ctx.quadraticCurveTo(0, -r * 0.46, r * 0.72, -r * 0.22);
    ctx.bezierCurveTo(r * 0.84, r * 0.22, r * 0.68, r * 0.68, r * 0.48, r * 0.74);
    ctx.lineTo(-r * 0.48, r * 0.74);
    ctx.bezierCurveTo(-r * 0.68, r * 0.68, -r * 0.84, r * 0.22, -r * 0.72, -r * 0.22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#F5B727';
    for (var fi = -3; fi <= 3; fi++) {
      var fx = fi * r * 0.20;
      var fy = -r * 0.32 + Math.abs(fi) * r * 0.04;
      ctx.beginPath();
      ctx.moveTo(fx - r * 0.10, fy + r * 0.06);
      ctx.lineTo(fx, fy - r * 0.10);
      ctx.lineTo(fx + r * 0.10, fy + r * 0.06);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(139, 73, 8, 0.42)';
    ctx.lineWidth = Math.max(2, r * 0.04);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.46, r * 0.12 + breath);
    ctx.quadraticCurveTo(-r * 0.18, r * 0.24 + breath, 0, r * 0.08 + breath);
    ctx.quadraticCurveTo(r * 0.18, r * 0.24 + breath, r * 0.46, r * 0.12 + breath);
    ctx.stroke();

    // 3) 强壮双臂 + 灰白色五指握拳手掌（图 5）
    var armLift = isSlamWindup ? -r * 0.85 : (isSlamRecover ? r * 0.25 : Math.sin(stride + Math.PI) * r * 0.10);
    drawRoundedCapsule(ctx, -r * 0.68, -r * 0.16, -r * 0.86, r * 0.32 + armLift, r * 0.21, armFurGrad);
    drawRoundedCapsule(ctx, r * 0.68, -r * 0.16, r * 0.86, r * 0.32 + armLift, r * 0.21, armFurGrad);

    var fistGrad = clayGrad(ctx, 0, 0, r * 0.28, {
      hi: '#E5E7EB', mid: '#D1D5DB', warm: '#9CA3AF', deep: '#6B7280'
    });
    ctx.fillStyle = fistGrad;
    ctx.beginPath();
    ctx.ellipse(-r * 0.88, r * 0.42 + armLift, r * 0.20, r * 0.18, 0.15, 0, TWO_PI);
    ctx.ellipse(r * 0.88, r * 0.42 + armLift, r * 0.20, r * 0.18, -0.15, 0, TWO_PI);
    ctx.fill();

    // 4) 霸气公牛头颅（图 4 & 5）
    var headY = -r * 0.66;
    for (var s = -1; s <= 1; s += 2) {
      ctx.fillStyle = '#E8A51E';
      ctx.beginPath();
      ctx.ellipse(s * r * 0.54, headY - r * 0.08, r * 0.24, r * 0.11, s * -0.35, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#E5B4AE';
      ctx.beginPath();
      ctx.ellipse(s * r * 0.54, headY - r * 0.06, r * 0.14, r * 0.06, s * -0.35, 0, TWO_PI);
      ctx.fill();
    }

    for (var hs = -1; hs <= 1; hs += 2) {
      ctx.fillStyle = '#27272A';
      ctx.beginPath();
      ctx.moveTo(hs * r * 0.28, headY - r * 0.26);
      ctx.quadraticCurveTo(hs * r * 0.66, headY - r * 0.36, hs * r * 0.56, headY - r * 0.74);
      ctx.quadraticCurveTo(hs * r * 0.46, headY - r * 0.44, hs * r * 0.16, headY - r * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(228, 228, 231, 0.45)';
      ctx.lineWidth = Math.max(1.5, r * 0.03);
      ctx.beginPath();
      ctx.moveTo(hs * r * 0.24, headY - r * 0.32);
      ctx.quadraticCurveTo(hs * r * 0.54, headY - r * 0.42, hs * r * 0.52, headY - r * 0.66);
      ctx.stroke();
    }

    ctx.fillStyle = furGrad;
    ctx.beginPath();
    ctx.ellipse(0, headY, r * 0.46, r * 0.42, 0, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#F5B727';
    ctx.beginPath();
    ctx.moveTo(-r * 0.18, headY - r * 0.38);
    ctx.lineTo(-r * 0.06, headY - r * 0.48);
    ctx.lineTo(r * 0.06, headY - r * 0.46);
    ctx.lineTo(r * 0.18, headY - r * 0.38);
    ctx.closePath();
    ctx.fill();

    for (var es = -1; es <= 1; es += 2) {
      var ex = es * r * 0.19;
      var ey = headY - r * 0.06;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(ex, ey, r * 0.10, r * 0.065, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#3B1E08';
      ctx.beginPath();
      ctx.arc(ex + r * 0.02, ey, r * 0.055, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex, ey - r * 0.02, r * 0.018, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = '#451A03';
      ctx.lineWidth = Math.max(2.6, r * 0.06);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(es * r * 0.05, ey - r * 0.08);
      ctx.quadraticCurveTo(es * r * 0.20, ey - r * 0.15, es * r * 0.34, ey - r * 0.18);
      ctx.stroke();
    }

    var snoutGrad = clayGrad(ctx, 0, headY + r * 0.18, r * 0.34, {
      hi: '#E7CFD4', mid: '#C8A8AE', warm: '#A8868E', deep: '#7D5E65'
    });
    ctx.fillStyle = snoutGrad;
    ctx.beginPath();
    ctx.ellipse(0, headY + r * 0.19, r * 0.32, r * 0.21, 0, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#3F272B';
    ctx.beginPath();
    ctx.ellipse(-r * 0.11, headY + r * 0.12, r * 0.055, r * 0.036, 0.25, 0, TWO_PI);
    ctx.ellipse(r * 0.11, headY + r * 0.12, r * 0.055, r * 0.036, -0.25, 0, TWO_PI);
    ctx.fill();

    if (isChargeWindup) {
      var stOff = (time * 6) % 1;
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.85 * (1 - stOff)).toFixed(2) + ')';
      for (var ns = -1; ns <= 1; ns += 2) {
        ctx.beginPath();
        ctx.arc(ns * (r * 0.14 + stOff * r * 0.32), headY + r * 0.14 + stOff * r * 0.18, r * (0.07 + stOff * 0.09), 0, TWO_PI);
        ctx.fill();
      }
    }

    ctx.strokeStyle = '#3F272B';
    ctx.lineWidth = Math.max(2, r * 0.038);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.20, headY + r * 0.25);
    ctx.quadraticCurveTo(0, headY + r * 0.32, r * 0.22, headY + r * 0.23);
    ctx.stroke();

    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.65, flash * 4.5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
    drawNaichaBuffOverlay(ctx, boss, time);
    drawFrenzyOverlay(ctx, boss, time);
    ctx.restore();
  }

  function drawGoldenRock(ctx, radius) {
    ctx.fillStyle = clayGrad(ctx, 0, 0, radius * 1.2, { hi: '#FFDF82', mid: '#EDBB52', warm: '#CA8A30', deep: '#805329' });
    ctx.beginPath();
    for (var i = 0; i < 7; i++) {
      var angle = i * TWO_PI / 7;
      var r = radius * (i % 2 ? 0.86 : 1.02);
      if (!i) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
      else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    ctx.closePath();
    ctx.fill();
    drawClayGloss(ctx, -radius * 0.24, -radius * 0.40, radius * 0.40, radius * 0.10, -0.22, 0.43);
  }

  function drawBrotherSoul(ctx, soul) {
    ctx.save();
    ctx.translate(soul.x, soul.y);
    var target = soul.target;
    ctx.rotate(Math.atan2(target.y - soul.y, target.x - soul.x));
    var trail = ctx.createLinearGradient(-110, 0, 10, 0);
    trail.addColorStop(0, 'rgba(255, 61, 55, 0)');
    trail.addColorStop(0.62, 'rgba(255, 128, 56, 0.72)');
    trail.addColorStop(1, '#FFF2A5');
    ctx.fillStyle = trail;
    ctx.beginPath();
    ctx.moveTo(-110, 0);
    ctx.quadraticCurveTo(-20, -22, 12, -8);
    ctx.quadraticCurveTo(25, 0, 12, 8);
    ctx.quadraticCurveTo(-20, 22, -110, 0);
    ctx.fill();
    ctx.restore();
  }

  function drawExplosiveWarning(ctx, guard, time) {
    ctx.save();
    ctx.fillStyle = 'rgba(248, 50, 37, ' + (0.3 + Math.sin(time * 32) * 0.22) + ')';
    ctx.beginPath();
    ctx.ellipse(guard.x, guard.y, guard.radius * 1.1, guard.radius * 1.14, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawBrotherDaishu(ctx, boss, time) {
    var r = boss.radius || 56;
    var facing = boss.facing || 1;
    var flash = boss.hitFlash || 0;
    var frenzy = (boss.frenzyTimer || 0) > 0;
    var jumpZ = boss.jumpHeight || 0;
    var isHopWindup = boss.state === 'hop_windup';
    var isHopping = boss.state === 'hop';
    var isTailSpin = boss.state === 'tail_spin';
    var isSlide = boss.state === 'slide' || boss.state === 'slide_wobble';

    var sqX = 1.0;
    var sqY = 1.0;
    if (isHopWindup) {
      sqX = 1.24;
      sqY = 0.74;
    } else if (isHopping && jumpZ > 15) {
      sqX = 0.86;
      sqY = 1.18;
    } else if ((boss.landingSquashTimer || 0) > 0) {
      var lOsc = Math.sin((boss.landingSquashTimer / 0.24) * Math.PI * 2) * (boss.landingSquashTimer / 0.24) * 0.22;
      sqX = 1 + lOsc;
      sqY = 1 - lOsc * 0.75;
    } else if (boss.state === 'slide_wobble') {
      var wob = Math.sin(time * 32) * 0.14;
      sqX = 1 + wob;
      sqY = 1 - wob * 0.7;
    }

    ctx.save();
    ctx.translate(boss.x, boss.y);
    if (frenzy) ctx.scale(1.12, 1.12);

    var shScale = Math.max(0.45, 1 - jumpZ / 260);
    drawGroundShadow(ctx, 0, r * 0.88, r * 0.96 * shScale, r * 0.36 * shScale, 0.32 * shScale);

    ctx.save();
    ctx.translate(0, -jumpZ);
    ctx.scale(facing * sqX, sqY);
    if (isTailSpin) ctx.rotate(time * 18);
    else if (isSlide) ctx.rotate(-0.22);

    var clayBody = clayGrad(ctx, 0, -r * 0.1, r * 1.18, {
      hi: '#FFF5A8', mid: '#FFE045', warm: '#F0AE24', deep: '#CA8412'
    });

    // 1) 身后粗壮上翘黄色袋鼠尾
    var tailCurl = isHopWindup ? 0.35 : Math.sin(time * 7) * 0.10;
    ctx.fillStyle = clayBody;
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, r * 0.42);
    ctx.quadraticCurveTo(-r * 1.10, r * (0.46 + tailCurl), -r * 1.16, -r * (0.18 - tailCurl));
    ctx.quadraticCurveTo(-r * 0.92, -r * (0.14 - tailCurl), -r * 0.86, r * 0.18);
    ctx.quadraticCurveTo(-r * 0.72, r * 0.28, -r * 0.48, r * 0.20);
    ctx.closePath();
    ctx.fill();

    if (isTailSpin) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 1.35);
      ctx.stroke();
    }

    // 2) 圆润小黄短脚
    ctx.fillStyle = clayBody;
    ctx.beginPath();
    ctx.ellipse(-r * 0.30, r * 0.82, r * 0.21, r * 0.13, 0, 0, TWO_PI);
    ctx.ellipse(r * 0.30, r * 0.82, r * 0.21, r * 0.13, 0, 0, TWO_PI);
    ctx.fill();

    // 3) 肥嘟嘟明黄色哑光粘土梨形身躯
    ctx.fillStyle = clayBody;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.82);
    ctx.bezierCurveTo(r * 0.42, -r * 0.82, r * 0.56, -r * 0.38, r * 0.72, -r * 0.04);
    ctx.bezierCurveTo(r * 0.98, r * 0.34, r * 0.84, r * 0.84, 0, r * 0.86);
    ctx.bezierCurveTo(-r * 0.84, r * 0.84, -r * 0.98, r * 0.34, -r * 0.72, -r * 0.04);
    ctx.bezierCurveTo(-r * 0.56, -r * 0.38, -r * 0.42, -r * 0.82, 0, -r * 0.82);
    ctx.closePath();
    ctx.fill();

    // 4) 大片柔和淡奶白椭圆肥肚皮
    ctx.fillStyle = bellyGrad(ctx, r * 0.04, r * 0.24, r * 0.62);
    ctx.beginPath();
    ctx.ellipse(r * 0.04, r * 0.28, r * 0.58, r * 0.48, 0, 0, TWO_PI);
    ctx.fill();

    // 育儿袋和投掷前的双手动作共用躯干坐标。
    ctx.fillStyle = '#D69429';
    ctx.beginPath();
    ctx.ellipse(r * 0.07, r * 0.43, r * 0.38, r * 0.22, -0.06, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#9A581D';
    ctx.lineWidth = 2.7;
    ctx.beginPath();
    ctx.ellipse(r * 0.07, r * 0.43, r * 0.37, r * 0.08, -0.06, 0, TWO_PI);
    ctx.stroke();
    var rockLift = boss.state === 'rock_windup' ? easeInOutCubic(1 - boss.stateTimer / boss.cfg.rockWindup) : 0;
    var handY = lerp(r * 0.34, -r * 1.20, rockLift);
    var gripX = lerp(0.52, 0.27, rockLift) * r;
    drawRoundedCapsule(ctx, -r * 0.60, r * 0.02, -gripX, handY, r * 0.14, clayBody);
    drawRoundedCapsule(ctx, r * 0.60, r * 0.02, gripX, handY, r * 0.14, clayBody);
    if (boss.state === 'rock_windup' && rockLift > 0.12) {
      ctx.save();
      ctx.translate(0, handY - 8);
      drawGoldenRock(ctx, boss.cfg.rockRadius * lerp(0.4, 1, rockLift));
      ctx.restore();
    }

    // 6) 一对高高竖起微向外撇的圆润黄袋鼠耳
    drawRoundedCapsule(ctx, -r * 0.22, -r * 0.66, -r * 0.34, -r * 1.18, r * 0.14, clayBody);
    drawRoundedCapsule(ctx, r * 0.22, -r * 0.66, r * 0.38, -r * 1.16, r * 0.14, clayBody);

    // 7) 靠得较近的呆萌圆眼（白眼仁 + 深棕圆瞳）
    var dEyeXs = [-r * 0.12, r * 0.22];
    for (var di = 0; di < 2; di++) {
      var dex = dEyeXs[di];
      var dey = -r * 0.54;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(dex, dey, r * 0.11, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#27170C';
      ctx.beginPath();
      ctx.arc(dex + r * 0.02, dey, r * 0.068, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(dex - r * 0.015, dey - r * 0.03, r * 0.024, 0, TWO_PI);
      ctx.fill();
    }

    // 8) 超大号深红棕色光滑椭圆大鼻子（图 6 & 图 7）
    var noseG = ctx.createRadialGradient(-r * 0.02, -r * 0.36, r * 0.03, r * 0.06, -r * 0.30, r * 0.24);
    noseG.addColorStop(0, '#A63A24');
    noseG.addColorStop(0.55, '#7E2414');
    noseG.addColorStop(1, '#4A120A');
    ctx.fillStyle = noseG;
    ctx.beginPath();
    ctx.ellipse(r * 0.06, -r * 0.30, r * 0.22, r * 0.15, 0, 0, TWO_PI);
    ctx.fill();
    drawClayGloss(ctx, -r * 0.01, -r * 0.36, r * 0.08, r * 0.038, -0.15, 0.32);

    drawClayGloss(ctx, -r * 0.16, -r * 0.72, r * 0.14, r * 0.07, -0.2, 0.30);

    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.65, flash * 4.5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
    drawNaichaBuffOverlay(ctx, boss, time);
    drawFrenzyOverlay(ctx, boss, time);
    ctx.restore();
  }

  /* ========================================================================
     7.5 05:00 之前领地中央坐镇的「沉睡 / 死鱼眼大笑奶蛙」
     ======================================================================== */
  function drawSleepingFinalBoss(ctx, territory, time) {
    if (!territory) return;
    var x = territory.bossX != null ? territory.bossX : territory.x;
    var y = territory.bossY != null ? territory.bossY : (territory.y - 60);
    var r = territory.bossRadius || 96;

    // 缓慢深呼吸节奏（沉稳压迫感）
    var breath = Math.sin(time * 1.65);
    var squash = 1 + breath * 0.032;
    var stretch = 1 - breath * 0.028;

    // 每隔 ~6.5 秒短暂半睁一次冷漠死鱼眼，极具挑衅与压迫感
    var peekCycle = time % 6.5;
    var isPeeking = peekCycle > 5.0 && peekCycle < 6.1;

    ctx.save();
    ctx.translate(x, y);

    // 沉睡王座暗金压迫气场
    var auraR = r * (1.36 + breath * 0.06);
    var auraG = ctx.createRadialGradient(0, r * 0.1, r * 0.35, 0, r * 0.1, auraR);
    auraG.addColorStop(0, 'rgba(250, 204, 21, 0.22)');
    auraG.addColorStop(0.65, 'rgba(180, 83, 9, 0.12)');
    auraG.addColorStop(1, 'rgba(180, 83, 9, 0)');
    ctx.fillStyle = auraG;
    ctx.beginPath();
    ctx.arc(0, r * 0.1, auraR, 0, TWO_PI);
    ctx.fill();

    // 地面厚重阴影
    drawGroundShadow(ctx, 0, r * 0.88, r * 1.02, r * 0.44, 0.44);

    ctx.save();
    ctx.scale(squash, stretch);

    var bodyFill = clayGrad(ctx, 0, -r * 0.08, r * 1.2, {
      hi: '#FFF29C', mid: '#F4C942', warm: '#DC951C', deep: '#AC6510'
    });

    // 1) 盘坐/放松展开的双腿与深橄榄灰鸭蹼脚
    drawRoundedCapsule(ctx, -r * 0.46, r * 0.54, -r * 0.72, r * 0.84, r * 0.2, bodyFill);
    drawRoundedCapsule(ctx, r * 0.46, r * 0.54, r * 0.72, r * 0.84, r * 0.2, bodyFill);
    ctx.fillStyle = '#564E3D';
    ctx.beginPath();
    ctx.ellipse(-r * 0.82, r * 0.86, r * 0.24, r * 0.12, 0.25, 0, TWO_PI);
    ctx.ellipse(r * 0.82, r * 0.86, r * 0.24, r * 0.12, -0.25, 0, TWO_PI);
    ctx.fill();

    // 2) 庞大圆梨形奶蛙躯干
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.94);
    ctx.bezierCurveTo(r * 0.39, -r * 0.94, r * 0.50, -r * 0.54, r * 0.60, -r * 0.30);
    ctx.bezierCurveTo(r * 1.02, -r * 0.04, r * 1.05, r * 0.60, r * 0.70, r * 0.82);
    ctx.bezierCurveTo(r * 0.36, r * 0.96, -r * 0.36, r * 0.96, -r * 0.70, r * 0.82);
    ctx.bezierCurveTo(-r * 1.05, r * 0.60, -r * 1.02, -r * 0.04, -r * 0.60, -r * 0.30);
    ctx.bezierCurveTo(-r * 0.50, -r * 0.54, -r * 0.39, -r * 0.94, 0, -r * 0.94);
    ctx.closePath();
    ctx.fill();

    // 3) 随呼吸起伏的奶油大肚皮
    var bellyRise = breath * r * 0.025;
    ctx.fillStyle = bellyGrad(ctx, 0, r * 0.18 + bellyRise, r * 0.64);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.20 + bellyRise, r * 0.58, r * 0.50, 0, 0, TWO_PI);
    ctx.fill();

    // 4) 慵懒交叠在肚皮上的肥嘟嘟双臂与深灰手掌
    drawRoundedCapsule(ctx, -r * 0.68, -r * 0.12, -r * 0.82, r * 0.22 + bellyRise, r * 0.20, bodyFill);
    drawRoundedCapsule(ctx, -r * 0.82, r * 0.22 + bellyRise, -r * 0.28, r * 0.30 + bellyRise, r * 0.18, bodyFill);
    drawRoundedCapsule(ctx, r * 0.68, -r * 0.12, r * 0.82, r * 0.22 + bellyRise, r * 0.20, bodyFill);
    drawRoundedCapsule(ctx, r * 0.82, r * 0.22 + bellyRise, r * 0.28, r * 0.30 + bellyRise, r * 0.18, bodyFill);

    ctx.fillStyle = '#5F5642';
    ctx.beginPath();
    ctx.ellipse(-r * 0.24, r * 0.30 + bellyRise, r * 0.16, r * 0.11, 0.14, 0, TWO_PI);
    ctx.ellipse(r * 0.24, r * 0.30 + bellyRise, r * 0.16, r * 0.11, -0.14, 0, TWO_PI);
    ctx.fill();

    // 5) 表情：闭目养神 / 偶尔半睁死鱼眼坐镇
    if (isPeeking) {
      // 半睁冷漠死鱼眼（上眼睑压住大半瞳孔）
      var eyeY = -r * 0.68;
      var eyeR = r * 0.135;
      var eyeXs = [-r * 0.24, r * 0.24];
      for (var ei = 0; ei < 2; ei++) {
        var ex = eyeXs[ei];
        ctx.fillStyle = '#E5E7EB';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, eyeR, eyeR * 0.62, 0, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = '#18181B';
        ctx.beginPath();
        ctx.arc(ex, eyeY + eyeR * 0.12, eyeR * 0.42, 0, TWO_PI);
        ctx.fill();

        // 厚重死鱼眼上眼皮
        ctx.fillStyle = '#E6B232';
        ctx.fillRect(ex - eyeR * 1.15, eyeY - eyeR * 0.9, eyeR * 2.3, eyeR * 0.82);
        ctx.strokeStyle = '#4A2B0A';
        ctx.lineWidth = Math.max(2.4, r * 0.032);
        ctx.beginPath();
        ctx.moveTo(ex - eyeR * 1.05, eyeY - eyeR * 0.08);
        ctx.lineTo(ex + eyeR * 1.05, eyeY - eyeR * 0.08);
        ctx.stroke();
      }
    } else {
      // 安详闭目养神弧线眼
      ctx.strokeStyle = '#4A2B0A';
      ctx.lineWidth = Math.max(2.8, r * 0.044);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.36, -r * 0.68);
      ctx.quadraticCurveTo(-r * 0.22, -r * 0.58, -r * 0.09, -r * 0.68);
      ctx.moveTo(r * 0.09, -r * 0.68);
      ctx.quadraticCurveTo(r * 0.22, -r * 0.58, r * 0.36, -r * 0.68);
      ctx.stroke();
    }

    // 淡定微咧的闭口/呼噜嘴
    ctx.strokeStyle = '#5C3310';
    ctx.lineWidth = Math.max(2.6, r * 0.036);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.22, -r * 0.46);
    ctx.quadraticCurveTo(0, -r * 0.40 + breath * 2.5, r * 0.22, -r * 0.46);
    ctx.stroke();

    // 呼噜鼻涕泡（仅在闭目沉睡时缓缓胀缩）
    if (!isPeeking) {
      var bubR = r * (0.09 + (breath * 0.5 + 0.5) * 0.055);
      ctx.fillStyle = 'rgba(224, 242, 254, 0.58)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(r * 0.14, -r * 0.52, bubR, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    }

    // 顶部柔和粘土高光
    drawClayGloss(ctx, -r * 0.18, -r * 0.84, r * 0.20, r * 0.085, -0.3, 0.34);

    ctx.restore();

    // 缓缓向上飘散的 Zzz 沉睡气泡（半透明气泡壳 + 醒目 Zzz 字样）
    if (!isPeeking) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var zLabels = ['z', 'Z', 'Zzz'];
      for (var zi = 0; zi < 3; zi++) {
        var zt = (time * 0.40 + zi * 0.33) % 1;
        var zx = r * 0.46 + zt * 44 + Math.sin(zt * 5.2 + zi) * 7;
        var zy = -r * 0.84 - zt * 68;
        var za = Math.sin(zt * Math.PI) * 0.92;
        var bubRad = 11 + zt * 10;
        ctx.globalAlpha = za;

        // 柔和气泡底
        ctx.fillStyle = 'rgba(20, 18, 12, 0.52)';
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(zx, zy, bubRad, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();

        ctx.font = '900 ' + Math.round(11 + zt * 7) + 'px "PingFang SC", sans-serif';
        ctx.fillStyle = '#FEF08A';
        ctx.fillText(zLabels[zi], zx, zy + 0.5);
      }
      ctx.restore();
    }

    // 头顶醒目警示标签（带半透明暗底牌，在大地图一眼可见）
    var tagY = -r * 1.18;
    var tagText = isPeeking ? '大笑奶蛙正在冷冷盯着你...' : '沉睡的大笑奶蛙 · 贴近或攻击将唤醒';
    ctx.font = '800 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var tw = Math.max(180, ctx.measureText(tagText).width + 22);
    ctx.fillStyle = 'rgba(12, 10, 8, 0.72)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-tw * 0.5, tagY - 12, tw, 24, 12);
    else ctx.rect(-tw * 0.5, tagY - 12, tw, 24);
    ctx.fill();
    ctx.fillStyle = isPeeking ? '#FCA5A5' : '#FDE047';
    ctx.fillText(tagText, 0, tagY);

    ctx.restore();
  }

  /* ========================================================================
     7.8 中期大 Boss「奶鸽」双阶段拟 3D 哑光粘土绘制（严格参考图 3 一阶段胖鸽 & 图 2 二阶段天使圣翼）
     ======================================================================== */
  function renderNaigePhase1ToCtx(gctx, r) {
    // 1) 尾部淡黄扇形尾羽（左后方翘起）
    var tfg = gctx.createLinearGradient(-r * 1.15, -r * 0.85, -r * 0.35, -r * 0.05);
    tfg.addColorStop(0, '#FFF5B8');
    tfg.addColorStop(1, '#E6B22A');
    gctx.fillStyle = tfg;
    for (var ti = 0; ti < 4; ti++) {
      gctx.save();
      gctx.translate(-r * 0.45, -r * 0.05);
      gctx.rotate(-0.88 + ti * 0.24);
      gctx.beginPath();
      gctx.ellipse(0, -r * 0.65, r * 0.16, r * 0.46, 0, 0, TWO_PI);
      gctx.fill();
      gctx.restore();
    }

    // 2) 两只三趾明黄小脚爪
    gctx.fillStyle = '#EAB308';
    for (var side = -1; side <= 1; side += 2) {
      var fx = side * r * 0.30;
      var fy = r * 0.82;
      gctx.beginPath();
      gctx.ellipse(fx, fy - r * 0.10, r * 0.11, r * 0.16, 0, 0, TWO_PI);
      gctx.fill();
      for (var t = -1; t <= 1; t++) {
        gctx.beginPath();
        gctx.ellipse(fx + t * r * 0.12, fy + r * 0.04, r * 0.07, r * 0.12, t * 0.35, 0, TWO_PI);
        gctx.fill();
      }
    }

    // 3) 圆滚滚明黄粘土肥嘟嘟鸽子身形（头胸一体，无硬黑线）
    var bg = gctx.createRadialGradient(-r * 0.24, -r * 0.36, r * 0.12, 0, r * 0.05, r * 1.18);
    bg.addColorStop(0, '#FFF7AC');
    bg.addColorStop(0.45, '#FFE045');
    bg.addColorStop(0.85, '#F2AE2E');
    bg.addColorStop(1, '#CC7E12');
    gctx.fillStyle = bg;
    gctx.beginPath();
    gctx.ellipse(r * 0.04, r * 0.14, r * 0.78, r * 0.68, -0.1, 0, TWO_PI);
    gctx.fill();
    gctx.beginPath();
    gctx.ellipse(r * 0.24, -r * 0.44, r * 0.46, r * 0.45, 0, 0, TWO_PI);
    gctx.fill();

    // 4) 胸腹处柔和奶白色大椭圆肚皮
    var bl = gctx.createRadialGradient(r * 0.16, r * 0.16, r * 0.05, r * 0.20, r * 0.24, r * 0.56);
    bl.addColorStop(0, '#FFFDF7');
    bl.addColorStop(0.7, '#F7EEDB');
    bl.addColorStop(1, '#E7D4B3');
    gctx.fillStyle = bl;
    gctx.beginPath();
    gctx.ellipse(r * 0.22, r * 0.24, r * 0.48, r * 0.42, 0.12, 0, TWO_PI);
    gctx.fill();

    // 5) 身侧贴身短圆小肉翅
    var wg = gctx.createRadialGradient(-r * 0.15, -r * 0.02, r * 0.05, -r * 0.22, r * 0.12, r * 0.52);
    wg.addColorStop(0, '#FFF49E');
    wg.addColorStop(0.7, '#F5C438');
    wg.addColorStop(1, '#CE8916');
    gctx.fillStyle = wg;
    gctx.beginPath();
    gctx.ellipse(-r * 0.24, r * 0.16, r * 0.34, r * 0.46, 0.28, 0, TWO_PI);
    gctx.fill();

    // 6) 微凸薄荷绿眼圈配圆亮黑瞳 + 正中娇小尖黄鸟嘴
    var eyeSpecs = [
      { ex: r * 0.04, ey: -r * 0.52, er: r * 0.14 },
      { ex: r * 0.50, ey: -r * 0.52, er: r * 0.135 }
    ];
    for (var ei = 0; ei < eyeSpecs.length; ei++) {
      var es = eyeSpecs[ei];
      gctx.fillStyle = '#9CD3A4';
      gctx.beginPath();
      gctx.arc(es.ex, es.ey, es.er, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#18181B';
      gctx.beginPath();
      gctx.arc(es.ex + r * 0.02, es.ey, es.er * 0.56, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#FFFFFF';
      gctx.beginPath();
      gctx.arc(es.ex - r * 0.01, es.ey - es.er * 0.22, es.er * 0.22, 0, TWO_PI);
      gctx.fill();
    }

    // 娇小尖黄立体鸟嘴
    gctx.fillStyle = '#FCD34D';
    gctx.beginPath();
    gctx.moveTo(r * 0.18, -r * 0.41);
    gctx.quadraticCurveTo(r * 0.30, -r * 0.47, r * 0.40, -r * 0.40);
    gctx.lineTo(r * 0.30, -r * 0.26);
    gctx.closePath();
    gctx.fill();
  }

  function renderNaigePhase2ToCtx(gctx, r) {
    // 1) 背后一对硕大、洁白、层次分明的多层羽毛天使翅膀（严格还原图 2）
    for (var wSide = -1; wSide <= 1; wSide += 2) {
      gctx.save();
      gctx.scale(wSide, 1);
      var wingG = gctx.createLinearGradient(0, -r * 0.9, r * 1.45, r * 0.1);
      wingG.addColorStop(0, '#FFFFFF');
      wingG.addColorStop(0.65, '#F1F5F9');
      wingG.addColorStop(1, '#CBD5E1');
      gctx.fillStyle = wingG;
      for (var f = 0; f < 5; f++) {
        gctx.save();
        gctx.translate(r * 0.26, -r * 0.24);
        gctx.rotate(-0.42 + f * 0.23);
        gctx.beginPath();
        gctx.ellipse(r * 0.66, 0, r * 0.64 - f * r * 0.07, r * 0.22, 0, 0, TWO_PI);
        gctx.fill();
        gctx.restore();
      }
      gctx.restore();
    }

    // 2) 左下伸出黄色尾羽
    gctx.fillStyle = '#F4C63D';
    gctx.beginPath();
    gctx.ellipse(-r * 0.54, r * 0.62, r * 0.36, r * 0.14, -0.52, 0, TWO_PI);
    gctx.fill();

    // 3) 深灰棕蹼脚
    gctx.fillStyle = '#5A5036';
    for (var fs = -1; fs <= 1; fs += 2) {
      gctx.beginPath();
      gctx.ellipse(fs * r * 0.24, r * 0.94, r * 0.16, r * 0.11, fs * 0.18, 0, TWO_PI);
      gctx.fill();
    }

    // 4) 经典梨形大奶蛙粘土体 + 右手高举施法 + 左臂斜展
    var armGradL = gctx.createLinearGradient(-r * 0.45, -r * 0.05, -r * 0.96, r * 0.35);
    armGradL.addColorStop(0, '#F5C438');
    armGradL.addColorStop(0.62, '#C8982A');
    armGradL.addColorStop(1, '#5A5036');
    gctx.fillStyle = armGradL;
    gctx.beginPath();
    gctx.ellipse(-r * 0.68, r * 0.14, r * 0.34, r * 0.14, -0.56, 0, TWO_PI);
    gctx.fill();

    var armGradR = gctx.createLinearGradient(r * 0.35, -r * 0.15, r * 0.85, -r * 1.12);
    armGradR.addColorStop(0, '#FFE045');
    armGradR.addColorStop(0.68, '#BA8E26');
    armGradR.addColorStop(1, '#5A5036');
    gctx.fillStyle = armGradR;
    gctx.beginPath();
    gctx.ellipse(r * 0.64, -r * 0.62, r * 0.16, r * 0.46, 0.36, 0, TWO_PI);
    gctx.fill();
    // 高举张开的深灰棕手掌
    gctx.fillStyle = '#5A5036';
    gctx.beginPath();
    gctx.ellipse(r * 0.82, -r * 1.04, r * 0.13, r * 0.16, 0.1, 0, TWO_PI);
    gctx.fill();

    // 梨形亮黄粘土身体
    var bodyG = gctx.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.1, 0, r * 0.1, r * 1.25);
    bodyG.addColorStop(0, '#FFF6A3');
    bodyG.addColorStop(0.42, '#FFE045');
    bodyG.addColorStop(0.84, '#F2AE2E');
    bodyG.addColorStop(1, '#CC7E12');
    gctx.fillStyle = bodyG;
    gctx.beginPath();
    gctx.moveTo(0, -r * 0.96);
    gctx.bezierCurveTo(r * 0.32, -r * 0.96, r * 0.40, -r * 0.56, r * 0.52, -r * 0.30);
    gctx.bezierCurveTo(r * 0.80, r * 0.04, r * 0.78, r * 0.82, 0, r * 0.86);
    gctx.bezierCurveTo(-r * 0.78, r * 0.82, -r * 0.80, r * 0.04, -r * 0.52, -r * 0.30);
    gctx.bezierCurveTo(-r * 0.40, -r * 0.56, -r * 0.32, -r * 0.96, 0, -r * 0.96);
    gctx.closePath();
    gctx.fill();

    // 柔和奶白圆润大肚皮
    var bl2 = gctx.createRadialGradient(r * 0.04, r * 0.22, r * 0.05, r * 0.06, r * 0.28, r * 0.58);
    bl2.addColorStop(0, '#FFFDF8');
    bl2.addColorStop(0.7, '#F5EBDA');
    bl2.addColorStop(1, '#E2CDA9');
    gctx.fillStyle = bl2;
    gctx.beginPath();
    gctx.ellipse(r * 0.08, r * 0.30, r * 0.48, r * 0.44, 0, 0, TWO_PI);
    gctx.fill();

    // 薄荷绿微凸眼圈 + 平嘴表情
    var ePos = [-r * 0.20, r * 0.22];
    for (var k = 0; k < 2; k++) {
      var ex = ePos[k];
      gctx.fillStyle = '#9CD3A4';
      gctx.beginPath();
      gctx.arc(ex, -r * 0.68, r * 0.13, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#18181B';
      gctx.beginPath();
      gctx.arc(ex, -r * 0.68, r * 0.075, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#FFFFFF';
      gctx.beginPath();
      gctx.arc(ex - r * 0.02, -r * 0.71, r * 0.025, 0, TWO_PI);
      gctx.fill();
    }
    gctx.strokeStyle = '#3E2712';
    gctx.lineWidth = Math.max(2, r * 0.045);
    gctx.lineCap = 'round';
    gctx.beginPath();
    gctx.moveTo(-r * 0.14, -r * 0.54);
    gctx.lineTo(r * 0.16, -r * 0.56);
    gctx.stroke();
  }

  function drawMidBossNaige(ctx, boss, time) {
    var r = boss.radius || 54;
    var isPhase2 = (boss.phase || 1) >= 2;
    var flash = boss.hitFlash || 0;
    var facing = boss.facing || 1;
    var bob = Math.sin(time * (isPhase2 ? 7 : 9)) * (r * 0.06);
    var waddle = Math.sin(time * (isPhase2 ? 5 : 9)) * (isPhase2 ? 0.04 : 0.08);

    ctx.save();
    ctx.translate(boss.x, boss.y);

    // 圣翼二阶段飘飞金白光环与转场冲击波
    if (isPhase2) {
      var auraR = r * (1.42 + Math.sin(time * 5) * 0.08);
      var ag = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, auraR);
      ag.addColorStop(0, 'rgba(255, 251, 235, 0.35)');
      ag.addColorStop(0.65, 'rgba(253, 224, 71, 0.18)');
      ag.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, TWO_PI);
      ctx.fill();
    }

    drawGroundShadow(ctx, 0, r * 0.90, r * 0.95, r * 0.36, 0.32);

    var dropZ = boss.jumpHeight || 0;
    ctx.save();
    ctx.translate(0, bob - dropZ);
    ctx.rotate(waddle);
    ctx.scale(facing, 1);

    var key = (isPhase2 ? 'naige_p2_' : 'naige_p1_') + Math.round(r);
    var sp = getCachedOffscreen(naigeSpriteCache, key, Math.ceil(r * 1.9), function (gctx) {
      if (isPhase2) renderNaigePhase2ToCtx(gctx, r);
      else renderNaigePhase1ToCtx(gctx, r);
    });
    if (sp && sp.canvas) {
      ctx.drawImage(sp.canvas, -sp.half, -sp.half, sp.half * 2, sp.half * 2);
    }

    // 二阶段施法白羽漂浮点缀
    if (isPhase2 && (boss.castPoseTimer > 0 || boss.state === 'ult_windup')) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      for (var pf = 0; pf < 4; pf++) {
        var ang = time * 2.4 + pf * 1.57;
        ctx.beginPath();
        ctx.ellipse(Math.cos(ang) * r * 1.15, Math.sin(ang) * r * 0.7 - r * 0.2, 6, 2.5, ang, 0, TWO_PI);
        ctx.fill();
      }
    }

    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.6, flash * 4.5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.0, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    drawNaichaBuffOverlay(ctx, boss, time);
    drawFrenzyOverlay(ctx, boss, time);
    ctx.restore();
  }

  /* ========================================================================
     统一 Boss 绘制入口（生肖 Boss / 彩蛋 Boss / 奶鸽 / 终极奶蛙 + 头顶名字与血条）
     ======================================================================== */
  function drawCandy(ctx, candy, time) {
    if (!candyCanvas) {
      candyCanvas = global.document.createElement('canvas');
      candyCanvas.width = 98;
      candyCanvas.height = 62;
      var sprite = candyCanvas.getContext('2d');
      sprite.translate(49, 31);
      for (var side = -1; side <= 1; side += 2) {
        sprite.save();
        sprite.scale(side, 1);
        var wrapper = sprite.createLinearGradient(22, -14, 44, 13);
        wrapper.addColorStop(0, '#FFD69ACC');
        wrapper.addColorStop(0.46, '#F9A5B9ED');
        wrapper.addColorStop(1, '#FFF7D6A0');
        sprite.fillStyle = wrapper;
        sprite.beginPath();
        sprite.moveTo(19, -5);
        sprite.bezierCurveTo(30, -6, 34, -17, 45, -15);
        sprite.quadraticCurveTo(40, 1, 45, 13);
        sprite.quadraticCurveTo(32, 16, 19, 6);
        sprite.closePath();
        sprite.fill();
        sprite.strokeStyle = '#FFF1DBAE';
        sprite.lineWidth = 1.8;
        for (var crease = -1; crease <= 1; crease++) {
          sprite.beginPath();
          sprite.moveTo(22, crease * 2);
          sprite.quadraticCurveTo(32, crease * 4 - 1, 41, crease * 10);
          sprite.stroke();
        }
        sprite.restore();
      }
      sprite.save();
      sprite.beginPath();
      sprite.ellipse(0, 0, 26, 16, 0, 0, TWO_PI);
      sprite.clip();
      sprite.fillStyle = clayGrad(sprite, 0, 0, 31, { hi: '#FFFDF3', mid: '#FFF3BF', warm: '#EBC274', deep: '#C98942' });
      sprite.fillRect(-27, -17, 54, 34);
      sprite.strokeStyle = '#D48B4F';
      sprite.lineWidth = 5;
      for (var stripe = -1; stripe <= 1; stripe++) {
        sprite.beginPath();
        sprite.moveTo(stripe * 16 - 8, 17);
        sprite.quadraticCurveTo(stripe * 16 + 6, 0, stripe * 16 + 11, -17);
        sprite.stroke();
      }
      drawClayGloss(sprite, -6, -8, 14, 3, -0.12, 0.60);
      sprite.restore();
    }
    var pulse = 1 + Math.sin(time * 4 + candy.phase) * 0.12;
    ctx.save();
    ctx.translate(candy.x, candy.y);
    ctx.fillStyle = 'rgba(255, 232, 162, 0.17)';
    ctx.strokeStyle = 'rgba(255, 239, 194, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 4, 25 * pulse, 15 * pulse, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.translate(0, -7 + Math.sin(time * 4 + candy.phase) * 2);
    ctx.rotate(-0.22);
    ctx.drawImage(candyCanvas, -32, -20, 64, 40);
    ctx.restore();
  }

  function drawStinkCloud(ctx, x, y, radius, time, alpha, isAura) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = isAura ? 'rgba(203, 162, 82, 0.20)' : 'rgba(245, 228, 120, 0.23)';
    ctx.strokeStyle = isAura ? 'rgba(235, 198, 111, 0.65)' : 'rgba(245, 228, 120, 0.40)';
    ctx.lineWidth = isAura ? 2.5 : 1.5;
    ctx.beginPath();
    for (var i = 0; i <= 28; i++) {
      var angle = i / 28 * TWO_PI;
      var edge = radius * (0.97 + Math.sin(angle * 7 + time * 3) * 0.03);
      if (i === 0) ctx.moveTo(Math.cos(angle) * edge, Math.sin(angle) * edge);
      else ctx.lineTo(Math.cos(angle) * edge, Math.sin(angle) * edge);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 243, 166, 0.51)';
    for (var b = 0; b < 4; b++) {
      var phase = (time * 0.6 + b * 0.39) % 1;
      ctx.beginPath();
      ctx.arc(Math.cos(b * 2.4 + time) * radius * 0.61, Math.sin(b * 2.4) * radius * 0.56 - phase * 9, 2 + phase * 3, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function getSmallPoopAirSprite() {
    if (!smallPoopAirCanvas) {
      smallPoopAirCanvas = global.document.createElement('canvas');
      smallPoopAirCanvas.width = smallPoopAirCanvas.height = 48;
      var sprite = smallPoopAirCanvas.getContext('2d');
      sprite.translate(24, 24);
      sprite.fillStyle = clayGrad(sprite, 0, 0, 21, { hi: '#F5D793', mid: '#C68947', warm: '#9B5729', deep: '#592D20' });
      for (var i = 0; i < 3; i++) {
        sprite.beginPath();
        sprite.ellipse(0, 8 - i * 8, 17 - i * 4.5, 6.8 - i, 0, 0, TWO_PI);
        sprite.fill();
      }
      sprite.fillStyle = '#432820';
      sprite.beginPath();
      sprite.arc(-5, 3, 1.6, 0, TWO_PI);
      sprite.arc(5, 3, 1.6, 0, TWO_PI);
      sprite.fill();
    }
    return smallPoopAirCanvas;
  }

  function drawSmallPoop(ctx, x, y) {
    if (!smallPoopCanvas) {
      smallPoopCanvas = global.document.createElement('canvas');
      smallPoopCanvas.width = smallPoopCanvas.height = 48;
      var sprite = smallPoopCanvas.getContext('2d');
      sprite.translate(24, 23);
      drawGroundShadow(sprite, 0, 15, 18, 6, 0.55);
      sprite.fillStyle = clayGrad(sprite, 0, 0, 21, { hi: '#F5D793', mid: '#C68947', warm: '#9B5729', deep: '#592D20' });
      for (var i = 0; i < 3; i++) {
        sprite.beginPath();
        sprite.ellipse(0, 8 - i * 8, 17 - i * 4.5, 6.8 - i, 0, 0, TWO_PI);
        sprite.fill();
      }
      sprite.fillStyle = '#432820';
      sprite.beginPath();
      sprite.arc(-5, 3, 1.6, 0, TWO_PI);
      sprite.arc(5, 3, 1.6, 0, TWO_PI);
      sprite.fill();
    }
    ctx.drawImage(smallPoopCanvas, x - 18, y - 19, 36, 36);
  }

  function drawMonkeyStaff(ctx, boss, time) {
    var t = typeof time === 'number' ? time : 0;
    var r = boss.radius || 32;
    var reach = r * 2.35;
    var backLen = r * 1.65;
    var baseAng = typeof boss.staffAngle === 'number' ? boss.staffAngle : 0;
    // 悟空式高速 360° 抡转：沿碰撞轴高速旋舞，兼具真实打击朝向与疾风轮转视觉
    var spinAng = boss.typeId === 'monkey' ? (baseAng + t * 14.5) : (baseAng + t * 10.5);
    var haloR = reach * 0.96;

    ctx.save();
    // 1) 周身半透明金红圆形残影光环（无 shadowBlur，纯径向渐变与多层速度弧）
    var ringG = ctx.createRadialGradient(0, 0, haloR * 0.56, 0, 0, haloR * 1.08);
    ringG.addColorStop(0, 'rgba(250, 204, 21, 0)');
    ringG.addColorStop(0.55, 'rgba(250, 204, 21, 0.14)');
    ringG.addColorStop(0.84, 'rgba(239, 68, 68, 0.24)');
    ringG.addColorStop(0.96, 'rgba(254, 240, 138, 0.30)');
    ringG.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = ringG;
    ctx.beginPath();
    ctx.arc(0, 0, haloR * 1.08, 0, TWO_PI);
    ctx.fill();

    // 双端高速 360° 旋转金红残影拖尾弧（主端与尾端对称扫掠）
    var sweeps = [
      { ang: spinAng, rad: reach - 2, span: 2.35, w: 7.5, col: 'rgba(250, 204, 21, 0.42)' },
      { ang: spinAng, rad: reach - 5, span: 1.45, w: 4.2, col: 'rgba(239, 68, 68, 0.52)' },
      { ang: spinAng, rad: reach - 1, span: 0.72, w: 2.4, col: 'rgba(255, 252, 224, 0.72)' },
      { ang: spinAng + Math.PI, rad: backLen - 2, span: 2.05, w: 6.0, col: 'rgba(250, 204, 21, 0.34)' },
      { ang: spinAng + Math.PI, rad: backLen - 5, span: 1.20, w: 3.4, col: 'rgba(239, 68, 68, 0.44)' }
    ];
    ctx.lineCap = 'round';
    for (var si = 0; si < sweeps.length; si++) {
      var sw = sweeps[si];
      ctx.strokeStyle = sw.col;
      ctx.lineWidth = sw.w;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(8, sw.rad), sw.ang - sw.span, sw.ang);
      ctx.stroke();
    }

    // 2) 实体金箍棒：明金棍身配两端红箍 + 金色金属端盖
    ctx.rotate(spinAng);
    var staffThick = Math.max(6.4, r * 0.21);
    var x0 = -backLen;
    var x1 = reach;
    var bandLen = Math.max(10, (x1 - x0) * 0.16);

    // 棒体微弱立体投影边（暖棕红底衬，非生硬黑边）
    ctx.strokeStyle = 'rgba(120, 28, 16, 0.55)';
    ctx.lineWidth = staffThick + 2.4;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x1, 0);
    ctx.stroke();

    // 明金棍身主轴（纵深高光渐变）
    var shaftG = ctx.createLinearGradient(0, -staffThick * 0.6, 0, staffThick * 0.6);
    shaftG.addColorStop(0, '#FFFBEB');
    shaftG.addColorStop(0.32, '#FDE047');
    shaftG.addColorStop(0.70, '#EAB308');
    shaftG.addColorStop(1, '#A16207');
    ctx.strokeStyle = shaftG;
    ctx.lineWidth = staffThick;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x1, 0);
    ctx.stroke();

    // 两端醒目朱红金箍（经典孙悟空红箍配金边）
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = staffThick * 1.12;
    ctx.beginPath();
    ctx.moveTo(x0 + 3, 0);
    ctx.lineTo(x0 + bandLen, 0);
    ctx.moveTo(x1 - bandLen, 0);
    ctx.lineTo(x1 - 3, 0);
    ctx.stroke();

    // 红箍内侧收口金环与两端亮金端盖
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = staffThick * 1.18;
    ctx.beginPath();
    ctx.moveTo(x0 + bandLen, 0);
    ctx.lineTo(x0 + bandLen + 2.6, 0);
    ctx.moveTo(x1 - bandLen - 2.6, 0);
    ctx.lineTo(x1 - bandLen, 0);
    ctx.stroke();

    // 棍身细亮高光流线
    ctx.strokeStyle = 'rgba(255, 255, 240, 0.78)';
    ctx.lineWidth = Math.max(1.5, staffThick * 0.24);
    ctx.beginPath();
    ctx.moveTo(x0 + bandLen + 4, -staffThick * 0.22);
    ctx.lineTo(x1 - bandLen - 4, -staffThick * 0.22);
    ctx.stroke();

    // 两端鎏金球形端头
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(x0, 0, staffThick * 0.56, 0, TWO_PI);
    ctx.arc(x1, 0, staffThick * 0.56, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#FFFDF0';
    ctx.beginPath();
    ctx.arc(x0 - 0.8, -staffThick * 0.16, staffThick * 0.22, 0, TWO_PI);
    ctx.arc(x1 - 0.8, -staffThick * 0.16, staffThick * 0.22, 0, TWO_PI);
    ctx.fill();

    ctx.restore();
  }

  function drawReflectFlash(ctx, x, y, radius, timer) {
    if (!(timer > 0)) return;
    var alpha = Math.min(1, timer / 0.25);
    var outer = radius * (1.55 + (1 - alpha) * 0.55);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    for (var i = 0; i < 32; i++) {
      var angle = i * TWO_PI / 32;
      var r = i % 2 ? outer * 0.72 : outer;
      var px = Math.cos(angle) * r;
      var py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#A855F7';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = '#FAF1FF';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  function drawSigmaReflectOverlay(ctx, boss, time) {
    if (!boss) return;
    var tele = boss.reflectTelegraphTimer || 0;
    var active = boss.reflectTimer || 0;
    if (tele <= 0 && active <= 0) return;

    var r = boss.radius || 36;
    var jumpZ = boss.jumpHeight || 0;
    var t = typeof time === 'number' ? time : 0;

    ctx.save();
    ctx.translate(0, -jumpZ);

    // 1) 反伤预警期：白紫聚能圈（向心收缩能量环 + 旋转紫白符文虚线）
    if (tele > 0 && active <= 0) {
      var teleDur = Math.max(0.25, boss.reflectTelegraphDuration || (boss.cfg && boss.cfg.reflectTelegraph) || 0.6);
      var prog = Math.max(0, Math.min(1, 1 - tele / teleDur));
      var pulse = 0.5 + 0.5 * Math.sin(t * 22);
      var outerR = r * (1.88 - prog * 0.54);
      var innerR = r * (1.12 + pulse * 0.06);

      // 白紫聚能柔光底晕
      var tg = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, outerR);
      tg.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      tg.addColorStop(0.65, 'rgba(192, 132, 252, ' + (0.20 + prog * 0.22).toFixed(2) + ')');
      tg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, TWO_PI);
      ctx.fill();

      // 收缩白紫聚能外圈
      ctx.strokeStyle = 'rgba(243, 232, 255, ' + (0.72 + pulse * 0.25).toFixed(2) + ')';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, TWO_PI);
      ctx.stroke();

      // 旋转紫白虚线聚能内圈
      ctx.save();
      ctx.rotate(-t * 3.8);
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.92)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();

      // 6 道向心聚能光束
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      for (var ri = 0; ri < 6; ri++) {
        var ra = t * 2.4 + ri * (TWO_PI / 6);
        ctx.beginPath();
        ctx.moveTo(Math.cos(ra) * (outerR + 5), Math.sin(ra) * (outerR + 5));
        ctx.lineTo(Math.cos(ra) * (innerR - 2), Math.sin(ra) * (innerR - 2));
        ctx.stroke();
      }
    }

    // 2) 反伤开启期：金紫尖刺护盾环 +「🛡️反伤」小标
    if (active > 0) {
      var actPulse = 1 + Math.sin(t * 14) * 0.045;
      var shieldR = r * 1.32 * actPulse;
      var spikeCount = 12;

      // 半透明紫金能量护盾膜
      var sg = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, shieldR * 1.08);
      sg.addColorStop(0, 'rgba(168, 85, 247, 0.06)');
      sg.addColorStop(0.72, 'rgba(168, 85, 247, 0.24)');
      sg.addColorStop(0.92, 'rgba(250, 204, 21, 0.36)');
      sg.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, shieldR * 1.08, 0, TWO_PI);
      ctx.fill();

      // 金紫双层护盾主环
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.92)';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.arc(0, 0, shieldR, 0, TWO_PI);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(253, 224, 71, 0.95)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, shieldR - 2.2, 0, TWO_PI);
      ctx.stroke();

      // 12 枚绕环高速旋转的金紫尖刺
      ctx.save();
      ctx.rotate(t * 2.8);
      var spikeLen = Math.max(10, r * 0.34);
      var halfBase = Math.max(4.5, r * 0.14);
      for (var spi = 0; spi < spikeCount; spi++) {
        var sa = (TWO_PI / spikeCount) * spi;
        ctx.save();
        ctx.rotate(sa);
        // 紫罗兰尖刺底体
        ctx.fillStyle = spi % 2 === 0 ? '#A855F7' : '#FACC15';
        ctx.beginPath();
        ctx.moveTo(shieldR - 2, -halfBase);
        ctx.lineTo(shieldR + spikeLen, 0);
        ctx.lineTo(shieldR - 2, halfBase);
        ctx.closePath();
        ctx.fill();
        // 金色/亮白锐利脊线
        ctx.strokeStyle = spi % 2 === 0 ? '#FEF08A' : '#F3E8FF';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // 头顶「🛡️反伤」醒目金紫小标（位于血条上方，避免遮挡）
      var tagY = -r * 1.38 - 10;
      ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(34, 12, 54, 0.88)';
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-29, tagY - 9, 58, 18, 9);
      else ctx.rect(-29, tagY - 9, 58, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.fillText('🛡️反伤', 0, tagY + 0.5);
    }

    ctx.restore();
  }

  /* ========================================================================
     7.5 隐藏禁忌终极 Boss「奶虫」多节拟 3D 哑光粘土绘制（严格还原三视图）
     - 明黄哑光粘土 (#FFE045 → #E89B1E + 柔白高光)，绝无生硬黑边与 ctx.shadowBlur
     - 头部：奶蛙风圆润长颈 + 薄荷绿微凸眼圈/黑亮圆瞳 + 呆萌平嘴微笑 + 暖橘腮红
       + 左右外弯焦橘棕尖触角（施法充能时触角尖绽放亮白/金光电弧）
     - 身躯：从尾到头叠加渲染 6 节饱满鼓胀体节 + 奶白分段肚皮 + 暖橘凹缝 + 钝圆尾
     - 十二足：6 对肥萌小黄腿渐变深灰棕爪掌，按波浪相位交替狂飙划动
     - 钻出 / 潜地：支持 emergeProgress 逐节破洞与 burrowState 翻土隆起表现
     ======================================================================== */
  var NAICHONG_CLAY_PALETTE = {
    hi: '#FFF7BE',
    mid: '#FFE045',
    warm: '#E89B1E',
    deep: '#C47310'
  };

  // 奶虫离屏静态粘土贴图缓存（体节 / 尾节 / 棕爪腿 / 金紫棱镜反伤光晕），
  // 将 14 节 × 24 足每帧数十次径向/线性渐变分配压降到零，稳住 60 FPS 不发烫
  function getNaichongCachedSprites() {
    if (naichongSpriteCache.ready) return naichongSpriteCache;
    if (typeof document === 'undefined') return null;

    var baseR = 96;
    var segHalf = 116;

    // 1) 标准体节离屏贴图（明黄哑光球体 + 背面暖橘凹缝 + 奶白分段肚皮 + 柔白顶光高光）
    naichongSpriteCache.body = getCachedOffscreen(naichongSpriteCache, 'nc_body_96', segHalf, function (gctx) {
      gctx.fillStyle = 'rgba(182, 98, 12, 0.34)';
      gctx.beginPath();
      gctx.arc(-baseR * 0.10, baseR * 0.08, baseR * 1.02, 0, TWO_PI);
      gctx.fill();

      gctx.fillStyle = clayGrad(gctx, 0, 0, baseR * 1.04, NAICHONG_CLAY_PALETTE);
      gctx.beginPath();
      gctx.arc(0, 0, baseR, 0, TWO_PI);
      gctx.fill();

      var bGrad = gctx.createRadialGradient(baseR * 0.16, baseR * 0.24, baseR * 0.08, baseR * 0.12, baseR * 0.34, baseR * 0.72);
      bGrad.addColorStop(0, 'rgba(255, 251, 236, 0.88)');
      bGrad.addColorStop(0.68, 'rgba(244, 230, 196, 0.62)');
      bGrad.addColorStop(1, 'rgba(232, 180, 74, 0)');
      gctx.fillStyle = bGrad;
      gctx.beginPath();
      gctx.ellipse(baseR * 0.18, baseR * 0.30, baseR * 0.56, baseR * 0.50, 0.12, 0, TWO_PI);
      gctx.fill();

      gctx.strokeStyle = 'rgba(184, 98, 14, 0.32)';
      gctx.lineWidth = baseR * 0.11;
      gctx.lineCap = 'round';
      gctx.beginPath();
      gctx.arc(-baseR * 0.18, 0, baseR * 0.84, Math.PI * 0.62, Math.PI * 1.38);
      gctx.stroke();

      drawClayGloss(gctx, -baseR * 0.18, -baseR * 0.34, baseR * 0.44, baseR * 0.24, -0.25, 0.38);
    });

    // 2) 钝圆尾节离屏贴图
    naichongSpriteCache.tail = getCachedOffscreen(naichongSpriteCache, 'nc_tail_96', segHalf + 14, function (gctx) {
      gctx.fillStyle = 'rgba(182, 98, 12, 0.34)';
      gctx.beginPath();
      gctx.ellipse(-baseR * 0.16, baseR * 0.08, baseR * 1.12, baseR * 0.98, 0, 0, TWO_PI);
      gctx.fill();

      gctx.fillStyle = clayGrad(gctx, 0, 0, baseR * 1.08, NAICHONG_CLAY_PALETTE);
      gctx.beginPath();
      gctx.ellipse(-baseR * 0.12, 0, baseR * 1.12, baseR * 0.96, 0, 0, TWO_PI);
      gctx.fill();

      gctx.strokeStyle = 'rgba(184, 98, 14, 0.32)';
      gctx.lineWidth = baseR * 0.11;
      gctx.lineCap = 'round';
      gctx.beginPath();
      gctx.arc(-baseR * 0.18, 0, baseR * 0.84, Math.PI * 0.62, Math.PI * 1.38);
      gctx.stroke();

      drawClayGloss(gctx, -baseR * 0.18, -baseR * 0.34, baseR * 0.44, baseR * 0.24, -0.25, 0.38);
    });

    // 3) 肥萌棕爪单腿离屏贴图（沿 +X 伸展，使用时旋转/镜像即可零渐变绘制 24 条腿）
    var legLenC = 64;
    var legThickC = 20;
    naichongSpriteCache.leg = getCachedOffscreen(naichongSpriteCache, 'nc_leg_64', 96, function (gctx) {
      var lg = gctx.createLinearGradient(0, 0, legLenC, 0);
      lg.addColorStop(0, '#FFE045');
      lg.addColorStop(0.42, '#EAA322');
      lg.addColorStop(0.72, '#735742');
      lg.addColorStop(1, '#3D2E25');

      gctx.strokeStyle = lg;
      gctx.lineWidth = legThickC * 1.44;
      gctx.lineCap = 'round';
      gctx.beginPath();
      gctx.moveTo(0, 0);
      gctx.quadraticCurveTo(legLenC * 0.52, legThickC * 0.16, legLenC, 0);
      gctx.stroke();

      gctx.strokeStyle = 'rgba(255, 248, 198, 0.36)';
      gctx.lineWidth = legThickC * 0.46;
      gctx.beginPath();
      gctx.moveTo(2, -legThickC * 0.24);
      gctx.quadraticCurveTo(legLenC * 0.48, -legThickC * 0.18, legLenC * 0.72, -legThickC * 0.16);
      gctx.stroke();

      var pawG = gctx.createRadialGradient(legLenC - legThickC * 0.15, -legThickC * 0.18, 2, legLenC, 0, legThickC * 0.94);
      pawG.addColorStop(0, '#6B5343');
      pawG.addColorStop(0.55, '#46352B');
      pawG.addColorStop(1, '#2C2019');
      gctx.fillStyle = pawG;
      gctx.beginPath();
      gctx.ellipse(legLenC + legThickC * 0.10, 0, legThickC * 0.88, legThickC * 0.72, 0, 0, TWO_PI);
      gctx.fill();

      gctx.fillStyle = '#2B1F18';
      for (var ti = -1; ti <= 1; ti++) {
        gctx.beginPath();
        gctx.ellipse(legLenC + legThickC * 0.72, ti * legThickC * 0.36, legThickC * 0.34, legThickC * 0.22, ti * 0.22, 0, TWO_PI);
        gctx.fill();
      }
    });

    // 4) 无敌反伤冲锋金紫棱镜装甲光膜离屏贴图（零每帧渐变分配覆盖 14 节巨躯）
    naichongSpriteCache.prismAura = getCachedOffscreen(naichongSpriteCache, 'nc_prism_96', 142, function (gctx) {
      var pg = gctx.createRadialGradient(0, 0, baseR * 0.48, 0, 0, baseR * 1.38);
      pg.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      pg.addColorStop(0.58, 'rgba(168, 85, 247, 0.34)');
      pg.addColorStop(0.82, 'rgba(253, 224, 71, 0.44)');
      pg.addColorStop(0.94, 'rgba(192, 132, 252, 0.28)');
      pg.addColorStop(1, 'rgba(168, 85, 247, 0)');
      gctx.fillStyle = pg;
      gctx.beginPath();
      gctx.arc(0, 0, baseR * 1.38, 0, TWO_PI);
      gctx.fill();

      // 棱镜六边形金紫折射装甲线框
      gctx.strokeStyle = 'rgba(253, 224, 71, 0.88)';
      gctx.lineWidth = 4.2;
      gctx.beginPath();
      for (var hi = 0; hi < 6; hi++) {
        var ha = (TWO_PI / 6) * hi;
        var hx = Math.cos(ha) * (baseR * 1.12);
        var hy = Math.sin(ha) * (baseR * 1.12);
        if (hi === 0) gctx.moveTo(hx, hy);
        else gctx.lineTo(hx, hy);
      }
      gctx.closePath();
      gctx.stroke();

      gctx.strokeStyle = 'rgba(216, 180, 254, 0.82)';
      gctx.lineWidth = 2.6;
      gctx.beginPath();
      gctx.arc(0, 0, baseR * 1.22, 0, TWO_PI);
      gctx.stroke();
    });

    naichongSpriteCache.baseR = baseR;
    naichongSpriteCache.legLenC = legLenC;
    naichongSpriteCache.ready = true;
    return naichongSpriteCache;
  }

  function buildNaichongFallbackSegments(boss) {
    var baseR = boss.headRadius || boss.radius || 102;
    var factors = [1.0, 0.96, 0.92, 0.88, 0.84, 0.80, 0.76, 0.73, 0.69, 0.65, 0.60, 0.55, 0.50, 0.44];
    var ang = typeof boss.angle === 'number' ? boss.angle : (boss.facing < 0 ? Math.PI : 0);
    var backX = -Math.cos(ang);
    var backY = -Math.sin(ang);
    var list = [];
    var cx = boss.x || 0;
    var cy = boss.y || 0;
    for (var i = 0; i < factors.length; i++) {
      var curR = baseR * factors[i];
      if (i > 0) {
        var gap = (baseR * factors[i - 1] + curR) * 0.47;
        cx += backX * gap;
        cy += backY * gap;
      }
      list.push({
        x: cx,
        y: cy,
        angle: ang,
        radius: curR,
        legPhase: (boss.animPhase || 0) - i * 0.62,
        hitFlash: 0
      });
    }
    return list;
  }

  function drawNaichongClayLeg(ctx, side, r, swing, scale, ncCache) {
    var s = scale == null ? 1 : scale;
    var legLen = r * (0.64 + 0.09 * Math.cos(swing)) * s;
    var legThick = Math.max(5.5, r * 0.22 * s);
    var baseX = r * 0.06;
    var baseY = side * r * 0.72;
    var outAngle = side * (Math.PI * 0.52 + 0.28 * Math.sin(swing));
    var tipX = baseX + Math.cos(outAngle) * legLen + Math.sin(swing) * r * 0.24;
    var tipY = baseY + Math.sin(outAngle) * legLen;

    // 1) 脚掌贴地微影
    ctx.fillStyle = 'rgba(20, 14, 10, 0.24)';
    ctx.beginPath();
    ctx.ellipse(tipX + 2, tipY + legThick * 0.44, legThick * 0.90, legThick * 0.44, outAngle * 0.25, 0, TWO_PI);
    ctx.fill();

    // 2) 优先使用离屏缓存棕爪腿贴图（零每帧渐变分配，12 对狂奔稳 60 帧）
    var cache = ncCache || getNaichongCachedSprites();
    if (cache && cache.leg && cache.leg.canvas) {
      var dx = tipX - baseX;
      var dy = tipY - baseY;
      var actualLen = Math.hypot(dx, dy);
      var rot = Math.atan2(dy, dx);
      var scaleX = actualLen / cache.legLenC;
      var scaleY = (r * s) / cache.baseR;
      var lh = cache.leg.half;
      ctx.save();
      ctx.translate(baseX, baseY);
      ctx.rotate(rot);
      ctx.scale(scaleX, side < 0 ? -scaleY : scaleY);
      ctx.drawImage(cache.leg.canvas, -lh, -lh, lh * 2, lh * 2);
      ctx.restore();
      return;
    }

    // 兜底矢量绘制（无 document 环境）
    ctx.save();
    ctx.strokeStyle = '#6B5343';
    ctx.lineWidth = legThick * 1.38;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.fillStyle = '#3D2E25';
    ctx.beginPath();
    ctx.arc(tipX, tipY, legThick * 0.78, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawNaichongDashTrack(ctx, ox, oy, ang, length, width, progress, time) {
    var len = length || 980;
    var w = width || 210;
    var p = Math.max(0, Math.min(1, progress != null ? progress : (0.5 + 0.5 * Math.sin(time * 20))));
    var pulse = 0.5 + 0.5 * Math.sin(time * 24);

    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(ang);

    // 1) 金紫宽轨道底带
    ctx.fillStyle = 'rgba(126, 34, 206, ' + (0.14 + pulse * 0.08).toFixed(2) + ')';
    ctx.fillRect(0, -w * 0.5, len, w);

    // 2) 随蓄力推进的炽亮金紫充能推进带
    ctx.fillStyle = 'rgba(250, 204, 21, ' + (0.20 + p * 0.24).toFixed(2) + ')';
    ctx.fillRect(0, -w * 0.44, len * p, w * 0.88);

    // 3) 轨道中心炽亮金紫光轴
    ctx.fillStyle = 'rgba(243, 232, 255, ' + (0.22 + pulse * 0.18).toFixed(2) + ')';
    ctx.fillRect(0, -w * 0.08, len, w * 0.16);

    // 4) 极醒目外紫内金双轨边框
    ctx.strokeStyle = 'rgba(192, 132, 252, ' + (0.85 + pulse * 0.15).toFixed(2) + ')';
    ctx.lineWidth = 5.5;
    ctx.strokeRect(0, -w * 0.5, len, w);

    ctx.strokeStyle = 'rgba(253, 224, 71, 0.96)';
    ctx.lineWidth = 3.0;
    ctx.setLineDash([18, 12]);
    ctx.lineDashOffset = -time * 160;
    ctx.strokeRect(4, -w * 0.5 + 4, len - 8, w - 8);
    ctx.setLineDash([]);

    // 5) 沿轨道高速滚动的金紫预警箭头 (>>>)
    var step = 110;
    var scroll = (time * 340) % step;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var cx = scroll; cx < len - 36; cx += step) {
      var fade = Math.max(0.25, 1 - cx / len);
      ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.85 * fade).toFixed(2) + ')';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(cx - 18, -w * 0.26);
      ctx.lineTo(cx + 16, 0);
      ctx.lineTo(cx - 18, w * 0.26);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawNaichongDashArmorSegment(ctx, seg, idx, totalSegs, time, visScale, dashAng, ncCache) {
    var r = (seg.radius || 72) * visScale;
    if (r <= 4) return;
    var pulse = 0.5 + 0.5 * Math.sin(time * 26 - idx * 0.55);
    var cache = ncCache || getNaichongCachedSprites();

    ctx.save();
    ctx.translate(seg.x, seg.y);
    ctx.rotate(seg.angle || dashAng || 0);

    // 1) 离屏缓存金紫棱镜反伤装甲光膜（零每帧渐变）
    if (cache && cache.prismAura && cache.prismAura.canvas) {
      var sc = (r / cache.baseR) * (1.03 + pulse * 0.05);
      var ph = cache.prismAura.half * sc;
      ctx.save();
      ctx.rotate(time * (idx % 2 === 0 ? 3.2 : -3.2) + idx * 0.45);
      ctx.drawImage(cache.prismAura.canvas, -ph, -ph, ph * 2, ph * 2);
      ctx.restore();
    } else {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.15, 0, TWO_PI);
      ctx.stroke();
    }

    // 2) 两侧锐利金紫反伤棱镜尖刺（呼应无敌反伤装甲）
    var spikeLen = Math.max(14, r * 0.34);
    var spikeW = Math.max(8, r * 0.16);
    for (var sSide = -1; sSide <= 1; sSide += 2) {
      ctx.fillStyle = (idx % 2 === 0) ? 'rgba(168, 85, 247, 0.88)' : 'rgba(250, 204, 21, 0.90)';
      ctx.beginPath();
      ctx.moveTo(spikeW, sSide * r * 0.96);
      ctx.lineTo(-spikeW * 0.35, sSide * (r * 0.96 + spikeLen));
      ctx.lineTo(-spikeW, sSide * r * 0.96);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.72 + pulse * 0.25).toFixed(2) + ')';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawNaichongInvulnBadge(ctx, x, y, headR, time) {
    var pulse = 1 + Math.sin(time * 16) * 0.05;
    var tagY = y - headR * 1.48 - 18;
    ctx.save();
    ctx.translate(x, tagY);
    ctx.scale(pulse, pulse);

    // 高辨识度金紫描边胶囊标签
    ctx.fillStyle = 'rgba(34, 8, 58, 0.92)';
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-52, -14, 104, 28, 14);
    else ctx.rect(-52, -14, 104, 28);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-55, -17, 110, 34, 17);
    else ctx.rect(-55, -17, 110, 34);
    ctx.stroke();

    ctx.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FEF08A';
    ctx.fillText('🛡️无敌反伤', 0, 0.5);
    ctx.restore();
  }

  function drawNaichongBodySegment(ctx, seg, idx, totalSegs, time, visScale, isFrenzy, tailCharge, globalFlash, ncCache, isDashing, isDashWindup) {
    var r = (seg.radius || 72) * visScale;
    if (r <= 2) return;
    var ang = seg.angle || 0;
    var isTail = (idx === totalSegs - 1);
    var breathe = 1 + Math.sin(time * 8.5 - idx * 0.58) * 0.032;
    var squashX = (isTail ? 1.08 : 0.94) * breathe;
    var squashY = (isTail ? 0.92 : 1.07) / breathe;
    var legSpeed = isDashing ? 24 : (isFrenzy ? 17.5 : 14.5);
    var legPhase = seg.legPhase != null ? seg.legPhase : (time * legSpeed - idx * 0.58);

    ctx.save();
    ctx.translate(seg.x, seg.y);
    ctx.rotate(ang);

    // 1) 适配 13~14 节超巨型身躯的 12 对（或按节数均匀分布）肥萌棕爪脚按相位波浪狂奔
    var maxLegIdx = Math.min(12, Math.max(1, totalSegs - 1));
    if (idx >= 1 && idx <= maxLegIdx) {
      var legScale = isTail ? 0.78 : (idx >= maxLegIdx - 1 ? 0.92 : 1.0);
      drawNaichongClayLeg(ctx, -1, r, legPhase, legScale, ncCache);
      drawNaichongClayLeg(ctx, 1, r, legPhase + Math.PI * 0.88, legScale, ncCache);
    }

    // 2) 巨尾横扫预警/充能时的尾节金白风弧微光（零 shadowBlur）
    if (isTail && tailCharge > 0.05) {
      ctx.save();
      ctx.strokeStyle = 'rgba(254, 240, 138, ' + Math.min(0.85, tailCharge * 0.85).toFixed(2) + ')';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.arc(-r * 0.15, 0, r * (1.28 + tailCharge * 0.18), Math.PI * 0.45, Math.PI * 1.55);
      ctx.stroke();
      ctx.restore();
    }

    // 3) 饱满鼓胀的明黄环形粘土体节（优先命中离屏缓存贴图，彻底消除每帧 26+ 次径向渐变分配）
    ctx.save();
    ctx.scale(squashX, squashY);

    var cache = ncCache || getNaichongCachedSprites();
    var sp = cache ? (isTail ? cache.tail : cache.body) : null;
    if (sp && sp.canvas) {
      var sc = r / cache.baseR;
      var dh = sp.half * sc;
      ctx.drawImage(sp.canvas, -dh, -dh, dh * 2, dh * 2);
    } else {
      ctx.fillStyle = '#FFE045';
      ctx.beginPath();
      if (isTail) ctx.ellipse(-r * 0.12, 0, r * 1.12, r * 0.96, 0, 0, TWO_PI);
      else ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
    }

    // 狂乱态（<50% HP）体节脊线淡淡金紫脉动流纹
    if (isFrenzy) {
      ctx.fillStyle = 'rgba(254, 240, 138, ' + (0.20 + 0.14 * Math.sin(time * 14 - idx * 0.7)).toFixed(2) + ')';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.22, r * 0.32, r * 0.16, 0, 0, TWO_PI);
      ctx.fill();
    }

    // 无敌反伤冲锋蓄力期：浑身蓄能金紫亮光脉动
    if (isDashWindup) {
      var cPulse = 0.5 + 0.5 * Math.sin(time * 28 - idx * 0.5);
      ctx.fillStyle = 'rgba(253, 224, 71, ' + (0.24 + cPulse * 0.28).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.98, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(192, 132, 252, ' + (0.72 + cPulse * 0.26).toFixed(2) + ')';
      ctx.lineWidth = Math.max(3, r * 0.08);
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.06 + cPulse * 0.10), 0, TWO_PI);
      ctx.stroke();
    }

    // 受击闪白
    var segFlash = Math.max(seg.hitFlash || 0, globalFlash || 0);
    if (segFlash > 0 && !isDashing) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.62, segFlash * 4.5).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.02, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  function drawNaichongHead(ctx, head, neckSeg, time, visScale, antennaCharge, isFrenzy, globalFlash, isDashing, isDashWindup) {
    var r = (head.radius || 68) * visScale;
    if (r <= 4) return;
    var ang = head.angle || 0;
    var lookX = Math.cos(ang);
    var lookY = Math.sin(ang);
    var bob = Math.sin(time * 9.5) * r * 0.045;
    var tilt = Math.max(-0.24, Math.min(0.24, lookX * 0.18));

    // 1) 颈部衔接柱（平滑连接第 1 节身躯与长颈头部，转弯绝不断裂露缝）
    if (neckSeg) {
      var ndx = head.x - neckSeg.x;
      var ndy = head.y - neckSeg.y;
      var nDist = Math.hypot(ndx, ndy);
      if (nDist > 2 && nDist < r * 2.8) {
        var nAng = Math.atan2(ndy, ndx);
        ctx.save();
        ctx.translate(neckSeg.x, neckSeg.y);
        ctx.rotate(nAng);
        var nGrad = ctx.createLinearGradient(0, -r * 0.72, 0, r * 0.72);
        nGrad.addColorStop(0, '#FFF5B8');
        nGrad.addColorStop(0.45, '#FFE045');
        nGrad.addColorStop(1, '#DC8816');
        ctx.fillStyle = nGrad;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.80);
        ctx.quadraticCurveTo(nDist * 0.5, -r * 0.74, nDist, -r * 0.62);
        ctx.lineTo(nDist, r * 0.62);
        ctx.quadraticCurveTo(nDist * 0.5, r * 0.76, 0, r * 0.82);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(head.x, head.y + bob);
    ctx.rotate(tilt);

    // 2) 圆润长颈奶蛙风头部主体（上圆下宽的立体粘土梨形轮廓）
    var headGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.42, r * 0.10, 0, -r * 0.05, r * 1.18);
    headGrad.addColorStop(0, '#FFF8C4');
    headGrad.addColorStop(0.42, '#FFE045');
    headGrad.addColorStop(0.80, '#E89B1E');
    headGrad.addColorStop(1, '#C47310');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.moveTo(-r * 0.90, r * 0.42);
    ctx.bezierCurveTo(-r * 0.94, -r * 0.08, -r * 0.78, -r * 0.96, 0, -r * 1.00);
    ctx.bezierCurveTo(r * 0.78, -r * 0.96, r * 0.94, -r * 0.08, r * 0.90, r * 0.42);
    ctx.bezierCurveTo(r * 0.84, r * 0.86, r * 0.46, r * 0.98, 0, r * 0.98);
    ctx.bezierCurveTo(-r * 0.46, r * 0.98, -r * 0.84, r * 0.86, -r * 0.90, r * 0.42);
    ctx.closePath();
    ctx.fill();

    // 3) 颈部正下方奶白色圆润胸肚（还原正面三视图）
    var chestGrad = ctx.createRadialGradient(-r * 0.08, r * 0.36, r * 0.08, 0, r * 0.52, r * 0.68);
    chestGrad.addColorStop(0, '#FFFDF5');
    chestGrad.addColorStop(0.62, '#F7ECD4');
    chestGrad.addColorStop(1, 'rgba(232, 186, 98, 0)');
    ctx.fillStyle = chestGrad;
    ctx.beginPath();
    ctx.ellipse(lookX * r * 0.08, r * 0.54, r * 0.60, r * 0.46, 0, 0, TWO_PI);
    ctx.fill();

    // 额头柔白粘土高光
    drawClayGloss(ctx, -r * 0.16, -r * 0.68, r * 0.34, r * 0.17, -0.22, 0.42);

    // 4) 头顶一对左右自然外弯的明黄触角（尖端渐变焦橘棕，施法充能时发白金电光）
    var sway = Math.sin(time * 7.5) * r * 0.08;
    var tipPositions = [];
    for (var side = -1; side <= 1; side += 2) {
      var bx = side * r * 0.25;
      var by = -r * 0.90;
      var cp1x = side * r * 0.34;
      var cp1y = -r * 1.48 + sway * side * 0.4;
      var cp2x = side * r * 0.92;
      var cp2y = -r * 1.56 - sway * side * 0.3;
      var tx = side * r * 1.06 + sway * 0.35;
      var ty = -r * 1.18 + Math.cos(time * 6 + side) * r * 0.05;
      tipPositions.push({ x: tx, y: ty });

      var antG = ctx.createLinearGradient(bx, by, tx, ty);
      antG.addColorStop(0, '#FFE045');
      antG.addColorStop(0.45, '#F5B526');
      antG.addColorStop(0.78, '#E0751E');
      antG.addColorStop(1, '#A64610');

      ctx.strokeStyle = antG;
      ctx.lineWidth = Math.max(5, r * 0.145);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, tx, ty);
      ctx.stroke();

      // 触角顶光细亮线
      ctx.strokeStyle = 'rgba(255, 250, 210, 0.42)';
      ctx.lineWidth = Math.max(2, r * 0.045);
      ctx.beginPath();
      ctx.moveTo(bx, by - 2);
      ctx.bezierCurveTo(cp1x, cp1y - 2, cp2x * 0.82, cp2y - 2, (cp2x + tx) * 0.5, (cp2y + ty) * 0.5 - 2);
      ctx.stroke();

      // 触角圆润焦橘棕尖端球
      ctx.fillStyle = '#B54F14';
      ctx.beginPath();
      ctx.arc(tx, ty, Math.max(4.5, r * 0.095), 0, TWO_PI);
      ctx.fill();

      // 施法放电/漩涡充能时触角尖绽放亮白/金光（多层渐变替代 shadowBlur）
      var charge = Math.max(antennaCharge || 0, isFrenzy ? 0.32 : 0);
      if (charge > 0.05) {
        var glowR = r * (0.28 + charge * 0.34);
        var cg = ctx.createRadialGradient(tx, ty, 1, tx, ty, glowR);
        cg.addColorStop(0, 'rgba(255, 255, 255, ' + Math.min(0.95, 0.55 + charge * 0.45).toFixed(2) + ')');
        cg.addColorStop(0.42, 'rgba(253, 224, 71, ' + (charge * 0.72).toFixed(2) + ')');
        cg.addColorStop(0.75, 'rgba(56, 189, 248, ' + (charge * 0.38).toFixed(2) + ')');
        cg.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(tx, ty, glowR, 0, TWO_PI);
        ctx.fill();
      }
    }

    // 触角高充能时双尖之间噼啪跳动细电弧
    if ((antennaCharge || 0) > 0.25 && tipPositions.length === 2) {
      var p0 = tipPositions[0];
      var p1 = tipPositions[1];
      ctx.strokeStyle = 'rgba(255, 253, 232, ' + Math.min(0.95, antennaCharge).toFixed(2) + ')';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      for (var k = 1; k <= 5; k++) {
        var frac = k / 6;
        var jx = lerp(p0.x, p1.x, frac);
        var jy = lerp(p0.y, p1.y, frac) - r * 0.14 + Math.sin(time * 42 + k * 2.7) * r * 0.11;
        ctx.lineTo(jx, jy);
      }
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }

    // 5) 脸部五官（按移动方向微偏，保证正/侧面特征始终清晰呆萌）
    var faceX = lookX * r * 0.14;
    var faceY = -r * 0.34 + lookY * r * 0.08;

    // 两颊淡淡暖橘腮红
    ctx.fillStyle = 'rgba(244, 134, 48, 0.30)';
    ctx.beginPath();
    ctx.ellipse(faceX - r * 0.42, faceY + r * 0.18, r * 0.20, r * 0.12, 0.12, 0, TWO_PI);
    ctx.ellipse(faceX + r * 0.42, faceY + r * 0.18, r * 0.20, r * 0.12, -0.12, 0, TWO_PI);
    ctx.fill();

    // 一对微凸的薄荷绿眼圈配黑亮圆瞳（精准对齐参考图奶蛙风大眼）
    var eyeSpread = r * 0.36;
    var eyeR = r * 0.185;
    for (var es = -1; es <= 1; es += 2) {
      var ex = faceX + es * eyeSpread;
      var ey = faceY - r * 0.08;

      // 微凸眼眶阴影底托
      ctx.fillStyle = 'rgba(196, 118, 16, 0.38)';
      ctx.beginPath();
      ctx.arc(ex, ey + eyeR * 0.16, eyeR * 1.18, 0, TWO_PI);
      ctx.fill();

      // 薄荷绿眼圈渐变
      var eg = ctx.createRadialGradient(ex - eyeR * 0.25, ey - eyeR * 0.25, eyeR * 0.1, ex, ey, eyeR * 1.12);
      eg.addColorStop(0, '#B9EA9B');
      eg.addColorStop(0.55, '#82C366');
      eg.addColorStop(1, '#589641');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(ex, ey, eyeR * 1.10, 0, TWO_PI);
      ctx.fill();

      // 黑亮圆瞳（微微追随运动方向）
      var px = ex + lookX * eyeR * 0.22;
      var py = ey + lookY * eyeR * 0.18;
      ctx.fillStyle = '#141714';
      ctx.beginPath();
      ctx.arc(px, py, eyeR * 0.72, 0, TWO_PI);
      ctx.fill();

      // 瞳孔双高光点
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(px - eyeR * 0.24, py - eyeR * 0.26, eyeR * 0.26, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(px + eyeR * 0.22, py + eyeR * 0.22, eyeR * 0.11, 0, TWO_PI);
      ctx.fill();
    }

    // 呆萌微笑小平嘴
    ctx.strokeStyle = '#5A3A14';
    ctx.lineWidth = Math.max(2.6, r * 0.055);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(faceX - r * 0.24, faceY + r * 0.22);
    ctx.quadraticCurveTo(faceX, faceY + r * 0.32, faceX + r * 0.24, faceY + r * 0.22);
    ctx.stroke();

    // 无敌反伤冲锋蓄力期：头部同步爆发金紫蓄能脉动光晕（零 shadowBlur）
    if (isDashWindup) {
      var hcPulse = 0.5 + 0.5 * Math.sin(time * 28);
      ctx.fillStyle = 'rgba(253, 224, 71, ' + (0.24 + hcPulse * 0.28).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(0, -r * 0.04, r * 1.04, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(192, 132, 252, ' + (0.78 + hcPulse * 0.22).toFixed(2) + ')';
      ctx.lineWidth = Math.max(3.5, r * 0.08);
      ctx.beginPath();
      ctx.arc(0, -r * 0.04, r * (1.10 + hcPulse * 0.10), 0, TWO_PI);
      ctx.stroke();
    }

    // 受击闪白（无敌冲锋期间不闪白，凸显彻底无敌）
    var headFlash = Math.max(head.hitFlash || 0, globalFlash || 0);
    if (headFlash > 0 && !isDashing) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.62, headFlash * 4.5).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(0, -r * 0.04, r * 0.98, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawNaichongUndergroundMound(ctx, x, y, radius, time, angle) {
    var r = radius || 74;
    var pulse = 0.5 + 0.5 * Math.sin(time * 16);
    ctx.save();
    ctx.translate(x, y);

    // 剧烈翻涌的地面震荡警戒圈
    ctx.fillStyle = 'rgba(180, 68, 22, ' + (0.18 + pulse * 0.14).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.28, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 146, 60, ' + (0.65 + pulse * 0.30).toFixed(2) + ')';
    ctx.lineWidth = 3.2;
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -time * 36;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.24, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);

    // 隆起翻涌的泥土堆
    ctx.rotate(angle || 0);
    var moundG = ctx.createRadialGradient(-r * 0.15, -r * 0.15, r * 0.08, 0, 0, r * 0.95);
    moundG.addColorStop(0, '#784824');
    moundG.addColorStop(0.62, '#4E2C15');
    moundG.addColorStop(1, '#2A170B');
    ctx.fillStyle = moundG;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.96, r * 0.76, 0, 0, TWO_PI);
    ctx.fill();

    // 飞溅翻滚土块
    for (var ci = 0; ci < 7; ci++) {
      var ca = (TWO_PI / 7) * ci + time * 4.5;
      var cd = r * (0.45 + ((ci * 37) % 10) * 0.045);
      var lift = Math.abs(Math.sin(time * 12 + ci * 1.4)) * 18;
      ctx.fillStyle = (ci % 2 === 0) ? '#5C351A' : '#3B2110';
      ctx.beginPath();
      ctx.ellipse(Math.cos(ca) * cd, Math.sin(ca) * cd * 0.72 - lift, 9 + (ci % 3) * 3, 6 + (ci % 2) * 2, ca, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawNaichongDirtCollar(ctx, x, y, r, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(26, 12, 30, 0.62)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.18, r * 1.16, r * 0.72, 0, 0, TWO_PI);
    ctx.fill();

    for (var i = 0; i < 9; i++) {
      var a = (TWO_PI / 9) * i + time * 2.2;
      var dist = r * (0.85 + Math.sin(time * 9 + i) * 0.16);
      var lift = Math.abs(Math.sin(time * 11 + i * 1.7)) * 22;
      ctx.fillStyle = (i % 2 === 0) ? '#59341B' : '#3B2214';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist * 0.65 - lift, 7 + (i % 3) * 3, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawNaichong(ctx, boss, time) {
    if (!boss || boss.dead) return;
    var t = time || 0;
    syncNaichongBossBar(boss);

    var segs = (boss.segments && boss.segments.length > 0)
      ? boss.segments
      : buildNaichongFallbackSegments(boss);
    var total = segs.length;
    var emergeProg = boss.emergeProgress != null ? Math.max(0, Math.min(1, boss.emergeProgress)) : 1;
    var bState = boss.burrowState || 'surface';
    var bProg = boss.burrowProgress != null ? Math.max(0, Math.min(1, boss.burrowProgress)) : 0.5;
    var antennaCharge = boss.antennaCharge || 0;
    var tailCharge = boss.tailCharge || boss.tailSweepWarn || 0;
    var isFrenzy = !!(boss.isFrenzy || boss.frenzy || (boss.hp / Math.max(1, boss.maxHp) <= 0.5));
    var globalFlash = boss.hitFlash || 0;

    // 无敌反伤冲锋状态解析（兼容 naichongDashState / naichongInvulnReflect 及同类状态字段）
    var dashState = boss.naichongDashState || boss.dashState || '';
    var isDashWindup = !!(dashState === 'windup' || dashState === 'charge' || dashState === 'charging' || boss.naichongDashWindup);
    var isDashing = !!(boss.naichongInvulnReflect || dashState === 'dash' || dashState === 'dashing' || dashState === 'active' || boss.isInvulnDash);
    var dashAng = typeof boss.naichongDashAngle === 'number'
      ? boss.naichongDashAngle
      : (typeof boss.dashAngle === 'number'
        ? boss.dashAngle
        : ((segs[0] && typeof segs[0].angle === 'number') ? segs[0].angle : (boss.angle || 0)));

    // 1) 钻地完全潜行态：隐藏肉身，绘制地面剧烈翻涌泥土隆起预警
    if (bState === 'underground') {
      drawNaichongUndergroundMound(ctx, boss.x, boss.y, (boss.headRadius || boss.radius || 102) * 1.05, t, boss.angle || 0);
      return;
    }

    // 复用模块级 naichongVisScalesBuf（零每帧数组分配，稳 60 FPS）
    naichongVisScalesBuf.length = total;
    for (var si = 0; si < total; si++) {
      var vs = 1.0;
      if (emergeProg < 1) {
        var revealStart = (si / Math.max(1, total)) * 0.80;
        var localP = (emergeProg - revealStart) / 0.24;
        vs = localP <= 0 ? 0 : (0.28 + 0.72 * easeOutCubic(Math.min(1, localP)));
      }
      if (bState === 'diving') {
        var diveStart = (si / Math.max(1, total)) * 0.65;
        var dLocal = (bProg - diveStart) / 0.35;
        vs *= dLocal >= 1 ? 0 : (1 - easeInOutCubic(Math.max(0, dLocal)));
      } else if (bState === 'emerging') {
        var emStart = (si / Math.max(1, total)) * 0.65;
        var eLocal = (bProg - emStart) / 0.35;
        vs *= eLocal <= 0 ? 0 : easeOutCubic(Math.min(1, eLocal));
      }
      naichongVisScalesBuf[si] = vs;
    }

    var ncCache = getNaichongCachedSprites();

    // 1.5) 无敌反伤冲锋蓄力期：地面金紫宽轨道预警线（若未由独立 telegraph 抑制则直接绘于最底层）
    if (isDashWindup && !boss.skipBuiltInDashTrack && segs[0] && naichongVisScalesBuf[0] > 0.1) {
      var trackProg = boss.naichongDashWindupProgress != null
        ? boss.naichongDashWindupProgress
        : (boss.naichongDashTimer != null && boss.naichongDashWindupDuration
          ? (1 - boss.naichongDashTimer / Math.max(0.01, boss.naichongDashWindupDuration))
          : (0.5 + 0.5 * Math.sin(t * 16)));
      var trackW = boss.naichongDashWidth || Math.max(185, (segs[0].radius || boss.headRadius || 102) * 2.15);
      var trackLen = boss.naichongDashLength || 980;
      drawNaichongDashTrack(ctx, segs[0].x, segs[0].y, dashAng, trackLen, trackW, trackProg, t);
    }

    // 2) 若处于洞口钻出或破土/钻地瞬间，先在洞口下方补一层翻土环
    if (emergeProg < 0.99 || bState === 'diving' || bState === 'emerging') {
      var collarAnchor = segs[0];
      if (emergeProg < 0.99 && boss.burrowOriginX != null && boss.burrowOriginY != null) {
        drawNaichongDirtCollar(ctx, boss.burrowOriginX, boss.burrowOriginY, (boss.headRadius || 102) * 1.12, t);
      } else if (collarAnchor) {
        drawNaichongDirtCollar(ctx, collarAnchor.x, collarAnchor.y, (collarAnchor.radius || 102) * 1.08, t);
      }
    }

    // 3) Pass 1：统一先画所有可见体节的柔和地面阴影（绝不叠脏亮黄身体）
    for (var sh = total - 1; sh >= 0; sh--) {
      var sScale = naichongVisScalesBuf[sh];
      if (sScale <= 0.05) continue;
      var shSeg = segs[sh];
      var shR = (shSeg.radius || 64) * sScale;
      drawGroundShadow(ctx, shSeg.x, shSeg.y + shR * 0.56, shR * 1.04, shR * 0.52, 0.28);
    }

    // 3.5) 无敌反伤冲锋期：整条超长虫身两侧与尾部的高速金紫残影风线（零 shadowBlur）
    if (isDashing && total > 0 && naichongVisScalesBuf[0] > 0.1) {
      var head0 = segs[0];
      var hR0 = (head0.radius || boss.headRadius || 102) * naichongVisScalesBuf[0];
      var dCos = Math.cos(dashAng);
      var dSin = Math.sin(dashAng);
      var pCos = -dSin;
      var pSin = dCos;

      ctx.save();
      ctx.lineCap = 'round';
      // 沿虫身拉出的 6 条炽亮金紫/亮白高速速度风线
      for (var fl = 0; fl < 6; fl++) {
        var sideSign = (fl % 2 === 0 ? 1 : -1);
        var lane = Math.floor(fl / 2);
        var latOff = sideSign * hR0 * (0.68 + lane * 0.34);
        var backShift = ((t * 520 + fl * 95) % 240);
        var lineLen = 220 + lane * 85;
        var sx0 = head0.x - dCos * (backShift - hR0 * 0.3) + pCos * latOff;
        var sy0 = head0.y - dSin * (backShift - hR0 * 0.3) + pSin * latOff;
        ctx.strokeStyle = lane === 0
          ? 'rgba(255, 253, 232, 0.82)'
          : (lane === 1 ? 'rgba(253, 224, 71, 0.72)' : 'rgba(192, 132, 252, 0.66)');
        ctx.lineWidth = lane === 0 ? 4.8 : (lane === 1 ? 3.6 : 2.8);
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx0 - dCos * lineLen, sy0 - dSin * lineLen);
        ctx.stroke();
      }

      // 头部正前方金紫破空锥形冲击风弧
      ctx.translate(head0.x, head0.y);
      ctx.rotate(dashAng);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.90)';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(hR0 * 0.12, 0, hR0 * 1.24, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.82)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(hR0 * 0.24, 0, hR0 * 1.40, -Math.PI * 0.34, Math.PI * 0.34);
      ctx.stroke();
      ctx.restore();
    }

    // 4) Pass 2：按 segments 从尾到头顺序渲染 13~14 节超长体节（离屏缓存体节 + 12 对棕爪脚）
    for (var bi = total - 1; bi >= 1; bi--) {
      if (naichongVisScalesBuf[bi] <= 0.05) continue;
      drawNaichongBodySegment(ctx, segs[bi], bi, total, t, naichongVisScalesBuf[bi], isFrenzy, tailCharge, globalFlash, ncCache, isDashing, isDashWindup);
    }

    // 5) Pass 3：最后绘制长颈头部与双触角（置顶无穿帮）
    if (naichongVisScalesBuf[0] > 0.05) {
      var neckSeg = (total > 1 && naichongVisScalesBuf[1] > 0.15) ? segs[1] : null;
      drawNaichongHead(ctx, segs[0], neckSeg, t, naichongVisScalesBuf[0], antennaCharge, isFrenzy, globalFlash, isDashing, isDashWindup);
    }

    // 6) Pass 4：无敌反伤冲锋期，整条超长虫身（含头部）覆盖刺目金紫棱镜反伤装甲光膜 + 🛡️无敌反伤标签
    if (isDashing) {
      for (var ai = total - 1; ai >= 0; ai--) {
        if (naichongVisScalesBuf[ai] <= 0.05) continue;
        drawNaichongDashArmorSegment(ctx, segs[ai], ai, total, t, naichongVisScalesBuf[ai], dashAng, ncCache);
      }
      if (segs[0] && naichongVisScalesBuf[0] > 0.15) {
        drawNaichongInvulnBadge(ctx, segs[0].x, segs[0].y, (segs[0].radius || boss.headRadius || 102) * naichongVisScalesBuf[0], t);
      }
    }
    if (segs[0]) drawReflectFlash(ctx, segs[0].x, segs[0].y, segs[0].radius, boss.reflectFlashTimer);
  }

  function drawSheepFrontShield(ctx, boss, radius, time) {
    if (!boss || boss.typeId !== 'sheep') return;
    var r = radius || boss.radius || 34;
    var jumpZ = boss.jumpHeight || 0;
    var t = time || 0;
    var shieldAng = boss.shieldAngle || 0;
    var shieldR = r + 11;
    var arcHalf = 1.02;
    var chargeRatio = Math.max(0, Math.min(1, (boss.sheepShieldAbsorbed || 0) / 36000));
    var pulse = 0.84 + 0.16 * Math.sin(t * (4.5 + chargeRatio * 7.5));

    // 盾弧颜色随充能从银白 (#E2E8F0) -> 青金 (#67E8F9) -> 炽金 (#FACC15)
    var cr, cg, cb;
    if (chargeRatio < 0.5) {
      var k1 = chargeRatio * 2;
      cr = Math.round(226 + (103 - 226) * k1);
      cg = Math.round(232 + (232 - 232) * k1);
      cb = Math.round(240 + (249 - 240) * k1);
    } else {
      var k2 = (chargeRatio - 0.5) * 2;
      cr = Math.round(103 + (250 - 103) * k2);
      cg = Math.round(232 + (204 - 232) * k2);
      cb = Math.round(249 + (21 - 249) * k2);
    }
    var rgb = cr + ',' + cg + ',' + cb;

    ctx.save();
    ctx.translate(0, -jumpZ);
    ctx.lineCap = 'round';

    // 外层半透明光晕（随充能增粗并增强亮度，零 shadowBlur）
    ctx.strokeStyle = 'rgba(' + rgb + ',' + ((0.22 + chargeRatio * 0.24) * pulse).toFixed(3) + ')';
    ctx.lineWidth = Math.max(9.5, r * 0.24) + chargeRatio * Math.max(10, r * 0.24);
    ctx.beginPath();
    ctx.arc(0, 0, shieldR, shieldAng - arcHalf, shieldAng + arcHalf);
    ctx.stroke();

    // 主角盾能量弧
    ctx.strokeStyle = 'rgba(' + rgb + ',' + ((0.70 + chargeRatio * 0.24) * pulse).toFixed(3) + ')';
    ctx.lineWidth = Math.max(4.4, r * 0.115) + chargeRatio * Math.max(3.6, r * 0.09);
    ctx.beginPath();
    ctx.arc(0, 0, shieldR, shieldAng - arcHalf * 0.96, shieldAng + arcHalf * 0.96);
    ctx.stroke();

    // 内核白金锐光弧
    ctx.strokeStyle = 'rgba(255,255,255,' + ((0.62 + chargeRatio * 0.34) * pulse).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.8, r * 0.048) + chargeRatio * 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, shieldR, shieldAng - arcHalf * 0.88, shieldAng + arcHalf * 0.88);
    ctx.stroke();

    // 充能较高时盾弧两端点亮能量光珠
    if (chargeRatio > 0.12) {
      var tipR = 2.6 + chargeRatio * 3.4;
      for (var ti = -1; ti <= 1; ti += 2) {
        var ta = shieldAng + ti * arcHalf * 0.92;
        var tx = Math.cos(ta) * shieldR;
        var ty = Math.sin(ta) * shieldR;
        var tg = ctx.createRadialGradient(tx, ty, 0.5, tx, ty, tipR * 2.2);
        tg.addColorStop(0, 'rgba(255,255,255,' + (0.88 * pulse).toFixed(2) + ')');
        tg.addColorStop(0.5, 'rgba(' + rgb + ',' + (0.62 * pulse).toFixed(2) + ')');
        tg.addColorStop(1, 'rgba(' + rgb + ',0)');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(tx, ty, tipR * 2.2, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawSheepAbsorbFlash(ctx, boss, radius, time) {
    if (!boss || (boss.sheepAbsorbFlashTimer || 0) <= 0) return;
    var timer = boss.sheepAbsorbFlashTimer;
    var maxDur = 0.35;
    var norm = Math.max(0, Math.min(1, timer / maxDur));
    var prog = 1 - norm; // 0 -> 1 扩散与吸能进度
    var alpha = Math.max(0, Math.min(1, timer / 0.22));
    var r = radius || boss.radius || 34;
    var jumpZ = boss.jumpHeight || 0;
    var t = time || 0;
    var shieldAng = boss.shieldAngle || 0;
    var shieldR = r + 11;
    var arcHalf = 1.02;

    var cx = Math.cos(shieldAng) * shieldR;
    var cy = Math.sin(shieldAng) * shieldR;

    ctx.save();
    ctx.translate(0, -jumpZ);
    ctx.lineCap = 'round';

    // 1) 正面角盾弧青白/亮金色三层吞噬高光闪耀（零 shadowBlur）
    ctx.strokeStyle = 'rgba(103, 232, 249, ' + (alpha * 0.48).toFixed(2) + ')';
    ctx.lineWidth = Math.max(15, r * 0.36);
    ctx.beginPath();
    ctx.arc(0, 0, shieldR, shieldAng - arcHalf, shieldAng + arcHalf);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(253, 224, 71, ' + (alpha * 0.88).toFixed(2) + ')';
    ctx.lineWidth = Math.max(8, r * 0.18);
    ctx.beginPath();
    ctx.arc(0, 0, shieldR, shieldAng - arcHalf * 0.96, shieldAng + arcHalf * 0.96);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, ' + (alpha * 0.96).toFixed(2) + ')';
    ctx.lineWidth = Math.max(3.2, r * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, shieldR, shieldAng - arcHalf * 0.88, shieldAng + arcHalf * 0.88);
    ctx.stroke();

    // 2) 沿盾弧外扩的青白吞噬波纹弧
    var waveArcR = shieldR + r * (0.14 + prog * 0.56);
    ctx.strokeStyle = 'rgba(207, 250, 254, ' + (alpha * (1 - prog * 0.55) * 0.85).toFixed(2) + ')';
    ctx.lineWidth = Math.max(2.6, (1 - prog * 0.5) * 5.2);
    ctx.beginPath();
    ctx.arc(0, 0, waveArcR, shieldAng - (0.78 + prog * 0.32), shieldAng + (0.78 + prog * 0.32));
    ctx.stroke();

    // 3) 盾面撞击中心爆发双层青白/亮金吞噬涟漪波纹 + 中心耀斑
    var coreFlashR = r * (0.28 + prog * 0.36);
    var cg = ctx.createRadialGradient(cx, cy, coreFlashR * 0.08, cx, cy, coreFlashR);
    cg.addColorStop(0, 'rgba(255, 255, 255, ' + (alpha * 0.90).toFixed(2) + ')');
    cg.addColorStop(0.45, 'rgba(254, 240, 138, ' + (alpha * 0.65).toFixed(2) + ')');
    cg.addColorStop(0.82, 'rgba(103, 232, 249, ' + (alpha * 0.35).toFixed(2) + ')');
    cg.addColorStop(1, 'rgba(103, 232, 249, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, coreFlashR, 0, TWO_PI);
    ctx.fill();

    // 涟漪圈 1（亮金外圈）与涟漪圈 2（青白内圈）
    var ripR1 = r * (0.26 + prog * 0.78);
    ctx.strokeStyle = 'rgba(253, 224, 71, ' + (alpha * 0.92).toFixed(2) + ')';
    ctx.lineWidth = Math.max(2.2, (1 - prog * 0.6) * 4.8);
    ctx.beginPath();
    ctx.arc(cx, cy, ripR1, 0, TWO_PI);
    ctx.stroke();

    var ripR2 = r * (0.14 + prog * 0.48);
    ctx.strokeStyle = 'rgba(224, 249, 255, ' + (alpha * 0.94).toFixed(2) + ')';
    ctx.lineWidth = Math.max(1.8, (1 - prog * 0.5) * 3.4);
    ctx.beginPath();
    ctx.arc(cx, cy, ripR2, 0, TWO_PI);
    ctx.stroke();

    // 4) 8 颗向盾面中心收缩的青白/亮金吸能粒子与吸能流线
    var pullFrac = 1 - prog * 0.78;
    for (var pi = 0; pi < 8; pi++) {
      var spread = -1.25 + (pi / 7) * 2.50;
      var pAng = shieldAng + spread + Math.sin(t * 16 + pi * 1.9) * 0.08;
      var distOut = r * (0.42 + (pi % 3) * 0.24) * pullFrac;
      var px = cx + Math.cos(pAng) * distOut;
      var py = cy + Math.sin(pAng) * distOut;
      var tailX = cx + Math.cos(pAng) * (distOut + r * 0.22 * pullFrac);
      var tailY = cy + Math.sin(pAng) * (distOut + r * 0.22 * pullFrac);
      var isGold = (pi % 2 === 0);

      ctx.strokeStyle = isGold
        ? 'rgba(254, 240, 138, ' + (alpha * 0.85).toFixed(2) + ')'
        : 'rgba(165, 243, 252, ' + (alpha * 0.88).toFixed(2) + ')';
      ctx.lineWidth = isGold ? 2.4 : 2.0;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = isGold
        ? 'rgba(253, 224, 71, ' + alpha.toFixed(2) + ')'
        : 'rgba(224, 249, 255, ' + alpha.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2.2, (isGold ? 3.8 : 3.2) * (0.65 + norm * 0.35)), 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawBoss(ctx, boss, time) {
    if (boss.bossCategory === 'naichong' || boss.typeId === 'naichong' || boss.kind === 'naichong') {
      drawNaichong(ctx, boss, time);
      return;
    }
    if (boss.isSleepingFinal || boss.bossCategory === 'sleeping_final') {
      drawSleepingFinalBoss(ctx, {
        bossX: boss.x,
        bossY: boss.y,
        bossRadius: boss.radius || 96
      }, time);
      return;
    }
    if (boss.bossCategory === 'final' || boss.typeId === 'naiwa') {
      drawFinalBoss(ctx, boss, time);
      return;
    }
    if (boss.bossCategory === 'brother') {
      if (boss.brotherId === 'niulai' || boss.typeId === 'niulai') drawBrotherNiulai(ctx, boss, time);
      else drawBrotherDaishu(ctx, boss, time);
      return;
    }
    if (boss.bossCategory === 'mid_naige' || boss.typeId === 'naige') {
      drawMidBossNaige(ctx, boss, time);
      return;
    }

    var x = boss.x;
    var y = boss.y;
    var r = boss.radius || 32;
    var facing = boss.facing || 1;
    var isEaster = (boss.bossCategory === 'easter');
    var isAlly = !!boss.isAllyDounai;
    var flash = boss.hitFlash || 0;

    ctx.save();
    ctx.translate(x, y);

    // 奶茶专属暖奶白/焦糖扩散香气光环（绘制在地面底层，不遮挡角色与弹幕）
    if (isEaster && boss.typeId === 'naicha' && !isAlly) {
      drawNaichaAromaAura(ctx, boss, time);
    }

    // 生肖冲锋/飞扑蓄力红光圈（盟友豆奶绝不显示敌方红圈）
    if (!isAlly && boss.state === 'windup') {
      ctx.save();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.32, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    drawGroundShadow(ctx, 0, r * 0.82, r * 0.92, r * 0.4, 0.34);
    if (!isAlly && boss.panicTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 56, 78, ' + (0.60 + Math.sin(time * 23) * 0.29) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.22, r * 1.24, r * 0.69, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.beginPath();
      for (var streak = 0; streak < 3; streak++) {
        var sy = (streak - 1) * r * 0.55;
        ctx.moveTo(-facing * r * 0.70, sy);
        ctx.lineTo(-facing * r * 1.78, sy + 3);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 腾空偏移（例如奶虎飞扑 / 奶兔连跳）
    var jumpZ = boss.jumpHeight || 0;
    ctx.save();
    ctx.translate(0, -jumpZ);

    if (isEaster) {
      drawEasterShape(ctx, boss.typeId, r, time, facing, boss);
    } else {
      drawZodiacShape(ctx, boss.typeId, r, time, facing);
    }

    if (boss.typeId === 'monkey') drawMonkeyStaff(ctx, boss, time);

    if (flash > 0) {
      ctx.fillStyle = isAlly
        ? 'rgba(186, 230, 253, ' + Math.min(0.65, flash * 4.5) + ')'
        : 'rgba(255, 255, 255, ' + Math.min(0.6, flash * 4.5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    drawSigmaReflectOverlay(ctx, boss, time);
    drawReflectFlash(ctx, 0, -jumpZ, r, boss.reflectFlashTimer);
    if (boss.typeId === 'sheep') drawSheepFrontShield(ctx, boss, r, time);
    if (boss.sheepAbsorbFlashTimer > 0) drawSheepAbsorbFlash(ctx, boss, r, time);
    if (!isAlly && (boss.naichaBuffTimer || 0) > 0) drawNaichaBuffOverlay(ctx, boss, time);
    if (!isAlly && boss._naishuRage && boss._naishuRage.active) drawNaishuRageOverlay(ctx, boss, time);
    if ((boss.sprintDrTimer || 0) > 0) drawSprintDrShield(ctx, boss, r, time);
    drawFrenzyOverlay(ctx, boss, time);

    // 血条：盟友豆奶独立紧凑亮蓝色 HP 条（清晰显示 500 血量及回血变化，绝不与敌方混淆）
    var hpRatio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
    if (isAlly) {
      var aBarW = Math.max(54, r * 1.65);
      var aBarH = 6;
      var aBarY = -r * 1.24 - jumpZ;
      ctx.save();
      ctx.fillStyle = 'rgba(8, 28, 48, 0.78)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-aBarW * 0.5 - 1, aBarY - 1, aBarW + 2, aBarH + 2, 4);
      else ctx.rect(-aBarW * 0.5 - 1, aBarY - 1, aBarW + 2, aBarH + 2);
      ctx.fill();

      var aFillW = aBarW * hpRatio;
      if (aFillW > 0.5) {
        var hpG = ctx.createLinearGradient(-aBarW * 0.5, aBarY, aBarW * 0.5, aBarY);
        hpG.addColorStop(0, '#0EA5E9');
        hpG.addColorStop(0.55, '#38BDF8');
        hpG.addColorStop(1, '#BAE6FD');
        ctx.fillStyle = hpG;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-aBarW * 0.5, aBarY, aFillW, aBarH, 3);
        else ctx.rect(-aBarW * 0.5, aBarY, aFillW, aBarH);
        ctx.fill();
      }

      ctx.strokeStyle = 'rgba(186, 230, 253, 0.92)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-aBarW * 0.5 - 0.5, aBarY - 0.5, aBarW + 1, aBarH + 1, 3.5);
      else ctx.rect(-aBarW * 0.5 - 0.5, aBarY - 0.5, aBarW + 1, aBarH + 1);
      ctx.stroke();

      // 紧凑友军血量数字（如 500/500），吃奶糖回血一目了然
      var curHpText = Math.max(0, Math.ceil(boss.hp || 0)) + '/' + Math.max(1, Math.round(boss.maxHp || 500));
      ctx.font = '800 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(7, 24, 42, 0.85)';
      ctx.fillText(curHpText, 0.8, aBarY - 2.2);
      ctx.fillStyle = '#BAE6FD';
      ctx.fillText(curHpText, 0, aBarY - 3);
      ctx.restore();
    } else {
      // 精简头顶细血条（不挂大标签与厚框，保持战斗视野干净）
      var barW = Math.max(46, r * 1.55);
      var barH = 4;
      var barY = -r * 1.12 - jumpZ;
      ctx.fillStyle = 'rgba(12, 16, 14, 0.56)';
      ctx.fillRect(-barW * 0.5, barY, barW, barH);
      ctx.fillStyle = isEaster ? '#FACC15' : '#EF4444';
      ctx.fillRect(-barW * 0.5, barY, barW * hpRatio, barH);
      if (boss.roosterEggLocked) {
        ctx.font = '700 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = '#FEF08A';
        ctx.fillText('沉睡', 0, barY - 3);
      }
    }

    ctx.restore();
  }

  /* ========================================================================
     8. 掉落物（绿/蓝/紫/金经验球、红心、磁铁、清屏炸弹、彩蛋神装球）
     ======================================================================== */
  function drawPickup(ctx, item, time) {
    var x = item.x;
    var y = item.y + Math.sin(time * 5 + (item.phase || 0)) * 2.5;
    var kind = item.kind;

    ctx.save();
    ctx.translate(x, y);

    if (kind === 'exp') {
      var cfg = (global.NaiwaConfig && global.NaiwaConfig.EXP.orbs[item.tier]) || {
        radius: 7, color: '#4ade80', glow: '#86efac'
      };
      var r = cfg.radius;
      var g = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 1.35);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.35, cfg.glow);
      g.addColorStop(0.75, cfg.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.35, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      return;
    }

    // 道具底部光晕
    var glowCol = kind === 'heart' ? 'rgba(248, 113, 113, 0.4)'
      : kind === 'medkit' ? 'rgba(74, 222, 128, 0.46)'
      : kind === 'magnet' ? 'rgba(56, 189, 248, 0.42)'
      : kind === 'bomb' ? 'rgba(251, 146, 60, 0.45)'
      : 'rgba(255, 224, 102, 0.55)';
    ctx.fillStyle = glowCol;
    ctx.beginPath();
    ctx.arc(0, 0, (kind === 'medkit' ? 22 : 17) + Math.sin(time * 6) * 2, 0, TWO_PI);
    ctx.fill();

    if (kind === 'medkit') {
      // 醒目红十字急救血包：外圈浅绿呼吸环 + 立体白色急救箱 + 鲜红饱满十字
      var medPulse = 0.55 + 0.45 * Math.sin(time * 5.2 + (item.phase || 0));
      ctx.strokeStyle = 'rgba(134, 239, 172, ' + (0.55 + medPulse * 0.4) + ')';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 1, 20 + medPulse * 3.5, 0, TWO_PI);
      ctx.stroke();

      // 顶部金属提手
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-5.5, -13.5, 11, 6, 2.5);
      else ctx.rect(-5.5, -13.5, 11, 6);
      ctx.stroke();

      // 白色圆角急救箱主体
      var boxG = ctx.createLinearGradient(-13, -10, 13, 12);
      boxG.addColorStop(0, '#FFFFFF');
      boxG.addColorStop(0.65, '#F1F5F9');
      boxG.addColorStop(1, '#CBD5E1');
      ctx.fillStyle = boxG;
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-13.5, -9.5, 27, 21, 5);
      else ctx.rect(-13.5, -9.5, 27, 21);
      ctx.fill();
      ctx.stroke();

      // 鲜红饱满急救红十字
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-3.2, -5.8, 6.4, 13.6);
      ctx.fillRect(-6.8, -2.2, 13.6, 6.4);

      // 盒面高光
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillRect(-10.5, -7.2, 7.5, 2.2);
    } else if (kind === 'heart') {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.moveTo(0, 9);
      ctx.bezierCurveTo(-13, 0, -12, -11, -5, -10);
      ctx.bezierCurveTo(-1, -10, 0, -6, 0, -5);
      ctx.bezierCurveTo(0, -6, 1, -10, 5, -10);
      ctx.bezierCurveTo(12, -11, 13, 0, 0, 9);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(-4.5, -5.5, 2.2, 0, TWO_PI);
      ctx.fill();
    } else if (kind === 'magnet') {
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(0, -1, 8, Math.PI, 0, false);
      ctx.lineTo(8, 7);
      ctx.moveTo(-8, -1);
      ctx.lineTo(-8, 7);
      ctx.stroke();
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(-10.5, 5, 5, 4);
      ctx.fillRect(5.5, 5, 5, 4);
    } else if (kind === 'bomb') {
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(0, 2, 10, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#FDBA74';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(3, -7);
      ctx.quadraticCurveTo(9, -13, 12, -9);
      ctx.stroke();
      ctx.fillStyle = Math.sin(time * 24) > 0 ? '#FEF08A' : '#EF4444';
      ctx.beginPath();
      ctx.arc(12, -9, 3.6, 0, TWO_PI);
      ctx.fill();
    } else if (kind === 'relic') {
      // 彩蛋专属神装黄金光球
      var rg = ctx.createRadialGradient(-3, -3, 2, 0, 0, 15);
      rg.addColorStop(0, '#FFFDF0');
      rg.addColorStop(0.55, '#FFD447');
      rg.addColorStop(1, '#D97706');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, TWO_PI);
      ctx.fill();
      ctx.font = '15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.icon || '✨', 0, 1);
    }

    ctx.restore();
  }

  /* ========================================================================
     9. Boss 专属特效：奶蛋巨爆 / 环形声波 / 红圈预警(落石&酸液&跳压) / 酸液池 / 敌方弹幕
     ======================================================================== */
  function drawNaidanExplosion(ctx, exp, time) {
    if (!exp) return;
    var maxR = Math.max(40, exp.maxRadius || exp.blastRadius || 260);
    var curR = exp.radius != null ? exp.radius : (maxR * Math.max(0.05, Math.min(1, exp.progress || 0.5)));
    var progress = exp.progress != null
      ? Math.max(0, Math.min(1, exp.progress))
      : ((exp.maxLife && exp.life != null)
        ? Math.max(0, Math.min(1, 1 - exp.life / Math.max(0.01, exp.maxLife)))
        : Math.max(0, Math.min(1, curR / maxR)));
    var isFused = !!(exp.fused || exp.isFused || exp.isFusedNaidan || maxR >= 420 || exp.color === '#EF4444');
    var alpha = Math.max(0, Math.min(1, (1 - progress * 0.88) * (isFused ? 0.98 : 0.92)));
    if (alpha <= 0.01) return;

    var baseW = exp.lineWidth || exp.thickness || (isFused ? 15 : 11);
    var seed = exp.seed != null ? exp.seed : (((exp.x || 0) * 0.13 + (exp.y || 0) * 0.29) % 6.283);

    ctx.save();
    ctx.translate(exp.x || 0, exp.y || 0);

    // 1) 爆炸中心炽热红橙闪光核（仅前 68% 扩散期绘制，零 shadowBlur）
    if (progress < 0.68 && curR > 8) {
      var coreAlpha = (1 - progress / 0.68) * (isFused ? 0.54 : 0.42);
      var coreR = Math.max(12, curR * 0.96);
      var cg = ctx.createRadialGradient(0, 0, coreR * 0.08, 0, 0, coreR);
      cg.addColorStop(0, 'rgba(255, 251, 224, ' + (coreAlpha * 0.95).toFixed(2) + ')');
      cg.addColorStop(0.36, 'rgba(253, 224, 71, ' + (coreAlpha * 0.72).toFixed(2) + ')');
      cg.addColorStop(0.72, (isFused ? 'rgba(239, 68, 68, ' : 'rgba(249, 115, 22, ') + (coreAlpha * 0.56).toFixed(2) + ')');
      cg.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, coreR, 0, TWO_PI);
      ctx.fill();
    }

    // 2) 外层炽红扩散气浪光带（标记普通 50% / 融合翻倍 80% 真实杀伤范围边界）
    ctx.strokeStyle = (isFused ? 'rgba(220, 38, 38, ' : 'rgba(234, 88, 12, ') + (alpha * 0.44).toFixed(2) + ')';
    ctx.lineWidth = baseW * 1.9;
    ctx.beginPath();
    ctx.arc(0, 0, curR, 0, TWO_PI);
    ctx.stroke();

    // 3) 主层红橙高能冲击环
    ctx.strokeStyle = (isFused ? 'rgba(239, 68, 68, ' : 'rgba(249, 115, 22, ') + alpha.toFixed(2) + ')';
    ctx.lineWidth = baseW;
    ctx.beginPath();
    ctx.arc(0, 0, curR, 0, TWO_PI);
    ctx.stroke();

    // 4) 内层熔金高热核环
    if (curR > 12) {
      ctx.strokeStyle = 'rgba(253, 224, 71, ' + (alpha * 0.92).toFixed(2) + ')';
      ctx.lineWidth = Math.max(3, baseW * 0.46);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, curR - baseW * 0.65), 0, TWO_PI);
      ctx.stroke();
    }

    // 5) 第三层内沿白金余波环 + 融合巨爆专属虚线裂空外环
    if (curR > 28) {
      ctx.strokeStyle = 'rgba(255, 247, 214, ' + (alpha * 0.62).toFixed(2) + ')';
      ctx.lineWidth = Math.max(2, baseW * 0.24);
      ctx.beginPath();
      ctx.arc(0, 0, curR * 0.78, 0, TWO_PI);
      ctx.stroke();
    }
    if (isFused && curR > 36) {
      ctx.save();
      ctx.rotate(progress * 1.4);
      ctx.strokeStyle = 'rgba(254, 240, 138, ' + (alpha * 0.78).toFixed(2) + ')';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([18, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, curR * 0.92, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 6) 四散崩飞的奶油蛋壳碎片（随冲击波同步向外翻滚飞溅，零每帧数组分配）
    var shardCount = isFused ? 16 : 10;
    var shardAlpha = Math.max(0, (1 - progress * 0.92) * 0.96);
    if (shardAlpha > 0.04) {
      for (var si = 0; si < shardCount; si++) {
        var baseAng = seed + (TWO_PI / shardCount) * si + ((si % 3) - 1) * 0.09;
        var radialRatio = 0.62 + (si % 4) * 0.11;
        var dist = curR * radialRatio;
        var sx = Math.cos(baseAng) * dist;
        var sy = Math.sin(baseAng) * dist;
        var shSize = (isFused ? 10.5 : 8.0) * (0.78 + (si % 3) * 0.22) * (1 - progress * 0.32);
        var spin = baseAng + progress * (si % 2 === 0 ? 7.5 : -6.8);

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(spin);
        ctx.fillStyle = si % 3 === 0
          ? 'rgba(255, 253, 228, ' + shardAlpha.toFixed(2) + ')'
          : 'rgba(246, 225, 149, ' + shardAlpha.toFixed(2) + ')';
        ctx.strokeStyle = 'rgba(180, 108, 28, ' + (shardAlpha * 0.85).toFixed(2) + ')';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -shSize);
        ctx.lineTo(shSize * 0.85, shSize * 0.25);
        ctx.lineTo(shSize * 0.18, shSize * 0.78);
        ctx.lineTo(-shSize * 0.76, shSize * 0.32);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  function drawSonicWave(ctx, wave) {
    if (wave && (wave.isAlly || wave.isAllyDounai || wave.team === 'ally')) {
      var aProg = Math.max(0, Math.min(1, wave.radius / Math.max(1, wave.maxRadius || 120)));
      var aAlpha = (1 - aProg) * 0.90;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, ' + (aAlpha * 0.60).toFixed(2) + ')';
      ctx.lineWidth = (wave.thickness || 8) + 4;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, TWO_PI);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(125, 211, 252, ' + aAlpha.toFixed(2) + ')';
      ctx.lineWidth = wave.thickness || 6;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, TWO_PI);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(224, 242, 254, ' + (aAlpha * 0.92).toFixed(2) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, Math.max(2, wave.radius - 6), 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (wave && (wave.isNaidanExplosion || wave.type === 'naidan_explosion' || wave.style === 'naidan_blast' || wave.style === 'naidan_explosion')) {
      drawNaidanExplosion(ctx, wave);
      return;
    }
    if (wave && (wave.isNaichongStomp || wave.style === 'naichong_stomp')) {
      drawStompWave(ctx, wave, 0);
      return;
    }
    var progress = Math.max(0, Math.min(1, wave.radius / Math.max(1, wave.maxRadius)));
    if (wave && (wave.type === 'kangaroo_sonic' || wave.style === 'kangaroo_sonic')) {
      // 袋鼠高速扩散音波：极其显眼的亮白色多层扩散圈 + 淡青白外沿与残影
      var ka = Math.max(0, (1 - progress * 0.85) * 0.96);
      ctx.save();
      // 淡青白高速外沿光环
      ctx.strokeStyle = 'rgba(186, 244, 255, ' + (ka * 0.72).toFixed(2) + ')';
      ctx.lineWidth = (wave.thickness || 13) + 7;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, TWO_PI);
      ctx.stroke();
      // 极亮纯白主音波环
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + ka.toFixed(2) + ')';
      ctx.lineWidth = wave.thickness || 11;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, TWO_PI);
      ctx.stroke();
      // 双层速度回声残影圈
      if (wave.radius > 16) {
        ctx.strokeStyle = 'rgba(224, 249, 255, ' + (ka * 0.68).toFixed(2) + ')';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, wave.radius - 13, 0, TWO_PI);
        ctx.stroke();
      }
      if (wave.radius > 34) {
        ctx.strokeStyle = 'rgba(165, 243, 252, ' + (ka * 0.36).toFixed(2) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, wave.radius - 26, 0, TWO_PI);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    var isFrenzy = !!wave.isFrenzyWave;
    var alpha = (1 - progress) * (isFrenzy ? 0.95 : (wave.isPhase2 ? 0.9 : 0.78));
    var mainCol = isFrenzy ? '255, 72, 32' : (wave.isPhase2 ? '255, 56, 96' : '255, 206, 72');
    var innerCol = isFrenzy ? '253, 224, 71' : (wave.isPhase2 ? '255, 212, 71' : '255, 248, 196');

    ctx.save();
    // 主冲击环（三层同心柔和声波，狂暴音波边缘更金红锐利）
    ctx.strokeStyle = 'rgba(' + mainCol + ', ' + alpha + ')';
    ctx.lineWidth = wave.thickness || (wave.isPhase2 ? 12 : 9);
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, wave.radius, 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(' + innerCol + ', ' + (alpha * 0.92) + ')';
    ctx.lineWidth = isFrenzy ? 4 : 3;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, Math.max(2, wave.radius - 7), 0, TWO_PI);
    ctx.stroke();

    if (wave.radius > 24) {
      ctx.strokeStyle = 'rgba(' + mainCol + ', ' + (alpha * 0.40) + ')';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius - 18, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDragonBeam(ctx, beam, time) {
    var ownerLen = beam && beam.owner && typeof beam.owner._nailongBeamLength === 'number'
      ? beam.owner._nailongBeamLength
      : 0;
    var length = (typeof beam.length === 'number' && beam.length > 0)
      ? beam.length
      : (ownerLen > 0 ? ownerLen : (1080 * 4 / 3));
    var width = beam.width;
    ctx.save();
    ctx.translate(beam.x, beam.y);
    if (beam.warnTimer > 0) {
      var first = Math.min(beam.startAngle, beam.endAngle);
      var end = first + beam.arc;
      var warn = 1 - beam.warnTimer / beam.warnTotal;
      ctx.fillStyle = 'rgba(244, 74, 27, ' + (0.14 + warn * 0.16) + ')';
      ctx.strokeStyle = '#F69C51';
      ctx.lineWidth = Math.max(2, width * 0.09);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, length, first, end);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#FFCE85';
      ctx.lineWidth = Math.max(1, width * 0.045);
      ctx.beginPath();
      ctx.arc(0, 0, length + width * 0.5, first, end);
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.rotate(beam.curAngle);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(length, 0);
    ctx.strokeStyle = 'rgba(211, 30, 37, 0.55)';
    ctx.lineWidth = width * 1.30;
    ctx.stroke();
    ctx.strokeStyle = '#F04723';
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.strokeStyle = '#FFC150';
    ctx.lineWidth = width * 0.72;
    ctx.stroke();
    ctx.strokeStyle = '#FFF7D1';
    ctx.lineWidth = width * (0.32 + Math.sin(time * 29) * 0.05);
    ctx.stroke();

    var mouth = beam.owner.radius * 0.8;
    var pulse = 0.9 + Math.sin(time * 23) * 0.1;
    ctx.lineWidth = width * 0.11;
    ctx.strokeStyle = '#FB923C';
    ctx.beginPath();
    ctx.ellipse(mouth, 0, width * 0.39, width * 0.71 * pulse, 0, 0, TWO_PI);
    ctx.stroke();
    ctx.lineWidth = width * 0.055;
    ctx.strokeStyle = '#FFF4B9';
    ctx.stroke();

    ctx.fillStyle = '#FFE182';
    for (var i = 0; i < 16; i++) {
      var progress = (time * (0.85 + (i % 4) * 0.14) + i * 0.13) % 1;
      var sparkY = Math.sin(i * 2.6 + progress * 6) * width * (0.37 + progress * 0.55);
      ctx.globalAlpha = 1 - progress * 0.79;
      ctx.fillRect(length * progress, sparkY, 5 + width * 0.14, 2 + width * 0.028);
    }
    ctx.restore();
  }

  function drawTelegraph(ctx, t) {
    var progress = Math.max(0, Math.min(1, 1 - t.timer / Math.max(0.01, t.duration)));
    // 奶虫「无敌反伤冲锋」金紫宽轨道预警线（零 shadowBlur）
    if (
      t.shape === 'naichong_dash' ||
      t.style === 'naichong_dash' ||
      t.isNaichongDash ||
      t.naichongDash ||
      t.invulnReflect ||
      t.purpleGold
    ) {
      var animT = t.time != null
        ? t.time
        : ((typeof performance !== 'undefined' && performance.now) ? (performance.now() * 0.001) : (progress * 2.5));
      drawNaichongDashTrack(ctx, t.x, t.y, t.angle || 0, t.length || 980, t.width || 210, progress, animT);
      return;
    }

    ctx.save();

    if (t.shape === 'holy_pillar') {
      var hr = t.radius || 75;
      var colG = ctx.createLinearGradient(t.x - hr * 0.7, 0, t.x + hr * 0.7, 0);
      colG.addColorStop(0, 'rgba(254, 240, 138, 0)');
      colG.addColorStop(0.5, 'rgba(255, 253, 232, ' + (0.28 + progress * 0.35).toFixed(2) + ')');
      colG.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = colG;
      ctx.fillRect(t.x - hr * 0.7, t.y - 680, hr * 1.4, 680);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.beginPath();
      ctx.arc(t.x, t.y, hr, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 249, 195, 0.92)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(t.x, t.y, hr * (1 - progress * 0.35), 0, TWO_PI);
      ctx.stroke();
    } else if (t.shape === 'line') {
      // 生肖冲锋红色矩形路径预警
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle || 0);
      var len = t.length || 260;
      var w = (t.width || 44);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
      ctx.fillRect(0, -w * 0.5, len, w);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
      ctx.fillRect(0, -w * 0.5, len * progress, w);
      ctx.strokeStyle = t.goldTrim ? '#FFD268' : 'rgba(255, 110, 110, 0.88)';
      ctx.lineWidth = t.goldTrim ? 3 : 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(0, -w * 0.5, len, w);
    } else {
      // 红圈落石 / 酸液雨 / 跳压预警（外虚线警戒圈 + 由中心向外填满的倒计时内圈）
      var r = t.radius || 60;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
      ctx.beginPath();
      ctx.arc(t.x, t.y, r, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = 'rgba(239, 68, 68, 0.36)';
      ctx.beginPath();
      ctx.arc(t.x, t.y, r * progress, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 90, 90, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(t.x, t.y, r, 0, TWO_PI);
      ctx.stroke();

      // 中心准星
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255, 224, 160, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(t.x - 6, t.y); ctx.lineTo(t.x + 6, t.y);
      ctx.moveTo(t.x, t.y - 6); ctx.lineTo(t.x, t.y + 6);
      ctx.stroke();
    }

    ctx.restore();
  }

  function getWormSlowPoolSprite(radius) {
    var r = Math.max(24, Math.round((radius || 68) / 4) * 4);
    var key = 'wp_' + r;
    return getCachedOffscreen(wormPoolSpriteCache, key, Math.ceil(r * 1.24), function (gctx) {
      // 小奶毒虫死亡减速毒滩：清晰淡黄绿半透明粘液圈（离屏缓存零每帧渐变分配，零 shadowBlur）
      var g = gctx.createRadialGradient(-r * 0.14, -r * 0.14, r * 0.08, 0, 0, r);
      g.addColorStop(0, 'rgba(232, 250, 152, 0.56)');
      g.addColorStop(0.58, 'rgba(182, 232, 94, 0.46)');
      g.addColorStop(0.88, 'rgba(138, 202, 62, 0.34)');
      g.addColorStop(1, 'rgba(101, 163, 13, 0)');
      gctx.fillStyle = g;
      gctx.beginPath();
      gctx.arc(0, 0, r, 0, TWO_PI);
      gctx.fill();

      // 清晰淡黄绿粘液边缘圈（让玩家一眼辨识减速范围边界）
      gctx.strokeStyle = 'rgba(217, 249, 157, 0.72)';
      gctx.lineWidth = Math.max(2.0, r * 0.036);
      gctx.beginPath();
      gctx.arc(0, 0, r * 0.90, 0, TWO_PI);
      gctx.stroke();

      // 粘液表面柔润高光弧
      drawClayGloss(gctx, -r * 0.24, -r * 0.26, r * 0.34, r * 0.14, -0.35, 0.28);

      // 边缘 5 颗细小淡黄绿粘液溅滴
      gctx.fillStyle = 'rgba(190, 242, 100, 0.50)';
      for (var di = 0; di < 5; di++) {
        var da = di * (TWO_PI / 5) + 0.42;
        var dr = r * (0.95 + (di % 2) * 0.09);
        var dropR = Math.max(3.2, r * (0.075 + (di % 3) * 0.018));
        gctx.beginPath();
        gctx.arc(Math.cos(da) * dr, Math.sin(da) * dr, dropR, 0, TWO_PI);
        gctx.fill();
      }
    });
  }

  function drawAcidPool(ctx, pool, time) {
    var r = pool.radius || 54;
    var isVenomSwamp = !!pool.isVenomSwamp;
    var isWormSlow = !isVenomSwamp && !!(
      pool.isWormPool ||
      pool.isSlowPool ||
      pool.isPoisonWormPool ||
      pool.kind === 'poison_worm' ||
      pool.kind === 'worm_slow' ||
      pool.type === 'worm_slow' ||
      pool.source === 'poison_worm' ||
      (pool.slowFactor > 0 && pool.slowFactor < 1) ||
      (pool.slow > 0)
    );

    if (isWormSlow) {
      var wAlpha = Math.max(0, Math.min(1, (pool.timer != null ? pool.timer : 1) / 0.55));
      var t = time || 0;
      var seed = pool.seed || 0;
      ctx.save();
      ctx.globalAlpha = wAlpha;
      ctx.translate(pool.x, pool.y);

      var sp = getWormSlowPoolSprite(r);
      if (sp && sp.canvas) {
        var baseR = Math.max(24, Math.round(r / 4) * 4);
        var drawHalf = sp.half * (r / baseR);
        ctx.drawImage(sp.canvas, -drawHalf, -drawHalf, drawHalf * 2, drawHalf * 2);
      } else {
        ctx.fillStyle = 'rgba(190, 242, 100, 0.44)';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TWO_PI);
        ctx.fill();
      }

      // 轻微扩散的粘液减速波纹与 3 颗小气泡
      var ripple = (t * 0.9 + seed) % 1;
      ctx.strokeStyle = 'rgba(236, 252, 203, ' + ((1 - ripple) * 0.55).toFixed(2) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.28 + ripple * 0.58), 0, TWO_PI);
      ctx.stroke();

      for (var bi = 0; bi < 3; bi++) {
        var bt = (t * 1.25 + bi * 0.34 + seed) % 1;
        var bang = bi * 2.1 + seed;
        var bdist = r * (0.20 + (bi % 3) * 0.21);
        ctx.fillStyle = 'rgba(236, 252, 203, ' + ((1 - bt) * 0.42).toFixed(2) + ')';
        ctx.strokeStyle = 'rgba(247, 254, 231, ' + ((1 - bt) * 0.78).toFixed(2) + ')';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(Math.cos(bang) * bdist, Math.sin(bang) * bdist, 2.2 + bt * 4.5, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
      return;
    }

    var alpha = Math.min(1, pool.timer / 0.8);
    var tNow = time || 0;
    var pSeed = pool.seed || 0;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(pool.x, pool.y);

    var g = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
    g.addColorStop(0, pool.venomMist ? 'rgba(202, 246, 142, 0.44)' : 'rgba(190, 242, 100, 0.72)');
    g.addColorStop(0.68, pool.venomMist ? 'rgba(128, 200, 81, 0.39)' : 'rgba(101, 163, 13, 0.56)');
    g.addColorStop(1, 'rgba(63, 98, 18, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TWO_PI);
    ctx.fill();

    // 沸腾毒泡动画
    for (var i = 0; i < 4; i++) {
      var bt2 = (tNow * 1.4 + i * 0.75 + pSeed) % 1;
      var ang = i * 1.6 + pSeed;
      var dist = r * (0.22 + (i % 3) * 0.2);
      ctx.strokeStyle = 'rgba(236, 252, 203, ' + (1 - bt2) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, 3 + bt2 * 7, 0, TWO_PI);
      ctx.stroke();
    }

    // 挂载型「奶蛇毒气沼泽」视觉升级：深绿/毒黄双层冒泡沼泽纹理 + 缓慢旋转蛇纹毒环
    if (isVenomSwamp) {
      var sg = ctx.createRadialGradient(0, 0, r * 0.10, 0, 0, r * 0.96);
      sg.addColorStop(0, 'rgba(21, 128, 61, 0.46)');
      sg.addColorStop(0.45, 'rgba(54, 83, 20, 0.42)');
      sg.addColorStop(0.78, 'rgba(190, 242, 100, 0.30)');
      sg.addColorStop(1, 'rgba(20, 83, 45, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, TWO_PI);
      ctx.fill();

      // 深绿/毒黄双层冒泡纹理
      for (var si = 0; si < 6; si++) {
        var sbt = (tNow * 1.15 + si * 0.19 + pSeed) % 1;
        var sang = si * 1.05 + pSeed * 1.3 + tNow * 0.12;
        var sdist = r * (0.18 + (si % 3) * 0.22);
        var sbx = Math.cos(sang) * sdist;
        var sby = Math.sin(sang) * sdist;
        var sbr = 3.2 + sbt * (r * 0.11);
        var sbAlpha = 1 - sbt;

        ctx.fillStyle = 'rgba(20, 83, 45, ' + (sbAlpha * 0.45).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(sbx, sby, sbr, 0, TWO_PI);
        ctx.fill();

        ctx.strokeStyle = (si % 2 === 0)
          ? ('rgba(217, 249, 157, ' + (sbAlpha * 0.84).toFixed(3) + ')')
          : ('rgba(234, 179, 8, ' + (sbAlpha * 0.72).toFixed(3) + ')');
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(sbx, sby, sbr * 0.88, 0, TWO_PI);
        ctx.stroke();

        // 毒泡顶部毒黄高光点
        ctx.fillStyle = 'rgba(254, 240, 138, ' + (sbAlpha * 0.72).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(sbx - sbr * 0.28, sby - sbr * 0.28, Math.max(1.2, sbr * 0.22), 0, TWO_PI);
        ctx.fill();
      }

      // 缓慢旋转的蛇纹毒环（菱形蛇鳞节段）
      var snakeRot = tNow * 0.42 + pSeed;
      var ringR = r * 0.78;
      ctx.save();
      ctx.rotate(snakeRot);
      ctx.strokeStyle = 'rgba(22, 101, 52, 0.68)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);

      var scaleCount = 12;
      for (var k = 0; k < scaleCount; k++) {
        var ka = (k / scaleCount) * TWO_PI;
        var kx = Math.cos(ka) * ringR;
        var ky = Math.sin(ka) * ringR;
        ctx.save();
        ctx.translate(kx, ky);
        ctx.rotate(ka + Math.PI * 0.5);
        ctx.fillStyle = (k % 2 === 0) ? 'rgba(190, 242, 100, 0.76)' : 'rgba(22, 101, 52, 0.80)';
        ctx.beginPath();
        ctx.moveTo(0, -4.2);
        ctx.lineTo(5.8, 0);
        ctx.lineTo(0, 4.2);
        ctx.lineTo(-5.8, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // 若带有 isEmpoweredSwamp，额外绘制淡金色外圈螺旋预警纹
      if (pool.isEmpoweredSwamp) {
        var empRot = -tNow * 0.68 + pSeed;
        var empPulse = 0.74 + 0.26 * Math.sin(tNow * 5.2);
        ctx.save();
        ctx.rotate(empRot);
        ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.64 * empPulse).toFixed(3) + ')';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.06, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);

        // 双臂淡金色外圈螺旋预警纹
        for (var arm = 0; arm < 2; arm++) {
          var armBase = arm * Math.PI;
          ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.82 * empPulse).toFixed(3) + ')';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          for (var spIdx = 0; spIdx <= 18; spIdx++) {
            var frac = spIdx / 18;
            var spAng = armBase + frac * Math.PI * 1.15;
            var spRad = r * (0.84 + frac * 0.28);
            var spx = Math.cos(spAng) * spRad;
            var spy = Math.sin(spAng) * spRad;
            if (spIdx === 0) ctx.moveTo(spx, spy);
            else ctx.lineTo(spx, spy);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    ctx.restore();
  }

  function drawHealZone(ctx, hz, time) {
    var r = hz.radius || 280;
    var fade = Math.max(0, Math.min(1, (hz.timer || 0) / 0.5));
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(hz.x, hz.y);

    var hg = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r);
    hg.addColorStop(0, 'rgba(74, 222, 128, 0.14)');
    hg.addColorStop(0.72, 'rgba(250, 204, 21, 0.20)');
    hg.addColorStop(1, 'rgba(74, 222, 128, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TWO_PI);
    ctx.fill();

    // 旋转圣洁符文外圈
    ctx.save();
    ctx.rotate(time * 1.1);
    ctx.strokeStyle = 'rgba(134, 239, 172, 0.82)';
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    // 上升 + 治疗十字粒子
    ctx.fillStyle = '#86EFAC';
    ctx.font = '900 16px sans-serif';
    ctx.textAlign = 'center';
    for (var i = 0; i < 6; i++) {
      var ang = time * 0.8 + i * (TWO_PI / 6);
      var rad = r * (0.42 + (i % 2) * 0.28);
      var lift = ((time * 28 + i * 19) % 30);
      ctx.fillText('+', Math.cos(ang) * rad, Math.sin(ang) * rad - lift);
    }
    ctx.restore();
  }

  function drawAllyProjectile(ctx, proj) {
    if (!proj) return;
    var r = proj.radius || 9;
    var ang = typeof proj.angle === 'number'
      ? proj.angle
      : Math.atan2(proj.vy || 0, proj.vx || 1);

    ctx.save();
    ctx.translate(proj.x || 0, proj.y || 0);
    ctx.rotate(ang);

    // 1) 清亮天蓝/冰蓝流光尾迹（零 shadowBlur）
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = r * 1.15;
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, 0);
    ctx.lineTo(-r * 2.6, 0);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.78)';
    ctx.lineWidth = r * 0.52;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-r * 1.9, 0);
    ctx.stroke();

    // 2) 清亮天蓝能量球外晕 + 冰白核心
    var ag = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.12, 0, 0, r * 1.55);
    ag.addColorStop(0, '#FFFFFF');
    ag.addColorStop(0.38, '#7DD3FC');
    ag.addColorStop(0.76, 'rgba(56, 189, 248, 0.72)');
    ag.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.55, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#E0F2FE';
    ctx.beginPath();
    ctx.arc(r * 0.12, 0, r * 0.68, 0, TWO_PI);
    ctx.fill();

    // 3) 友军清亮冰蓝前锋星芒弧
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.94)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.04, -0.78, 0.78);
    ctx.stroke();

    ctx.restore();
  }

  function drawEnemyProjectile(ctx, proj) {
    if (proj && (proj.isAlly || proj.isAllyDounai || proj.team === 'ally' || proj.kind === 'ally_dounai')) {
      drawAllyProjectile(ctx, proj);
      return;
    }
    ctx.save();
    ctx.translate(proj.x, proj.y);
    var r = proj.radius || 7;
    var pKind = proj.type || proj.projKind || '';
    if (proj.arcDuration) {
      drawGroundShadow(ctx, 0, 0, r, r * 0.45, 0.42 - Math.min(0.27, proj.height * 0.003));
      ctx.translate(0, -proj.height);
    }
    if (pKind === 'spiral_feather') {
      // 奶鸽「圣翼回旋·螺旋羽幕」发光金羽弹幕（雷霆战机式高辨识度弯曲拖尾光羽）
      var sfAng = Math.atan2(proj.vy || 0, proj.vx || 1);
      var sfLen = Math.max(22, r * 2.35);
      var sfW = Math.max(8, r * 0.85);
      ctx.rotate(sfAng);
      var trailG = ctx.createLinearGradient(sfLen * 0.3, 0, -sfLen * 2.1, 0);
      trailG.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
      trailG.addColorStop(0.55, 'rgba(250, 204, 21, 0.34)');
      trailG.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = trailG;
      ctx.beginPath();
      ctx.moveTo(sfLen * 0.25, 0);
      ctx.lineTo(-sfLen * 2.0, -sfW * 0.58);
      ctx.lineTo(-sfLen * 1.65, 0);
      ctx.lineTo(-sfLen * 2.0, sfW * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.36)';
      ctx.beginPath();
      ctx.ellipse(0, 0, sfLen * 0.78, sfW * 0.95, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#FFFBEB';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sfLen * 0.72, 0);
      ctx.quadraticCurveTo(sfLen * 0.12, -sfW * 0.82, -sfLen * 0.70, -sfW * 0.18);
      ctx.lineTo(-sfLen * 0.42, 0);
      ctx.lineTo(-sfLen * 0.70, sfW * 0.18);
      ctx.quadraticCurveTo(sfLen * 0.12, sfW * 0.82, sfLen * 0.72, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(sfLen * 0.12, 0, sfLen * 0.34, sfW * 0.24, 0, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (pKind === 'kangaroo_sonic') {
      // 袋鼠高速音波：极其显眼的亮白色多层月牙/扩散高速音波（追踪态叠加白蓝定向箭头尾迹，无 shadowBlur）
      var kAng = typeof proj.angle === 'number' ? proj.angle : Math.atan2(proj.vy || 0, proj.vx || 1);
      var arcR = Math.max(18, r * 1.75);
      var isHoming = !!(proj.homing || proj.sonicHoming);
      ctx.rotate(kAng);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 0) 三阶段追踪音波专属：清晰锐利的白蓝定向箭头尾迹（方便玩家看清转向弧度闪避）
      if (isHoming) {
        // 渐隐天蓝导向尾带
        var tailG = ctx.createLinearGradient(arcR * 0.6, 0, -arcR * 2.95, 0);
        tailG.addColorStop(0, 'rgba(186, 230, 253, 0.62)');
        tailG.addColorStop(0.5, 'rgba(56, 189, 248, 0.36)');
        tailG.addColorStop(1, 'rgba(14, 165, 233, 0)');
        ctx.fillStyle = tailG;
        ctx.beginPath();
        ctx.moveTo(arcR * 0.42, 0);
        ctx.lineTo(-arcR * 2.85, -arcR * 0.52);
        ctx.lineTo(-arcR * 2.35, 0);
        ctx.lineTo(-arcR * 2.85, arcR * 0.52);
        ctx.closePath();
        ctx.fill();

        // 3 枚由大到小的锐利白蓝定向箭头（>>> 直观指示当前转向矢量）
        for (var hi = 0; hi < 3; hi++) {
          var hx = -arcR * (0.68 + hi * 0.62);
          var hw = arcR * (0.58 - hi * 0.11);
          var hLen = arcR * (0.42 - hi * 0.06);
          var hAlpha = 0.92 - hi * 0.24;

          ctx.strokeStyle = 'rgba(56, 189, 248, ' + (hAlpha * 0.88).toFixed(2) + ')';
          ctx.lineWidth = Math.max(4.4, r * (0.40 - hi * 0.06));
          ctx.beginPath();
          ctx.moveTo(hx - hLen, -hw);
          ctx.lineTo(hx, 0);
          ctx.lineTo(hx - hLen, hw);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(240, 249, 255, ' + hAlpha.toFixed(2) + ')';
          ctx.lineWidth = Math.max(2.0, r * (0.18 - hi * 0.02));
          ctx.beginPath();
          ctx.moveTo(hx - hLen * 0.92, -hw * 0.90);
          ctx.lineTo(hx, 0);
          ctx.lineTo(hx - hLen * 0.92, hw * 0.90);
          ctx.stroke();
        }
      }

      // 1) 后方 2 层高速速度残影月牙
      ctx.strokeStyle = isHoming ? 'rgba(56, 189, 248, 0.34)' : 'rgba(165, 243, 252, 0.28)';
      ctx.lineWidth = Math.max(4, r * 0.36);
      ctx.beginPath();
      ctx.arc(-arcR * 0.92, 0, arcR * 0.86, -0.92, 0.92);
      ctx.stroke();

      ctx.strokeStyle = isHoming ? 'rgba(125, 211, 252, 0.58)' : 'rgba(207, 250, 254, 0.50)';
      ctx.lineWidth = Math.max(5.5, r * 0.46);
      ctx.beginPath();
      ctx.arc(-arcR * 0.54, 0, arcR * 0.96, -1.02, 1.02);
      ctx.stroke();

      // 2) 淡青白/天蓝加宽外沿柔光带
      ctx.strokeStyle = isHoming ? 'rgba(125, 211, 252, 0.88)' : 'rgba(186, 244, 255, 0.82)';
      ctx.lineWidth = Math.max(11, r * 0.95);
      ctx.beginPath();
      ctx.arc(-arcR * 0.24, 0, arcR, -1.12, 1.12);
      ctx.stroke();

      // 3) 极其显眼的纯白主月牙音波体（填充尖月牙 + 亮白前锋锋线）
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-arcR * 0.24, 0, arcR + Math.max(3.5, r * 0.28), -1.10, 1.10);
      ctx.arc(-arcR * 0.52, 0, arcR * 0.88, 1.04, -1.04, true);
      ctx.closePath();
      ctx.fill();

      // 3.5) 追踪音波正前方锐利白蓝定向箭尖（一眼辨识锁定转向方向）
      if (isHoming) {
        var tipX = arcR * 0.78;
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(tipX + arcR * 0.46, 0);
        ctx.lineTo(tipX - arcR * 0.14, -arcR * 0.34);
        ctx.lineTo(tipX + arcR * 0.04, 0);
        ctx.lineTo(tipX - arcR * 0.14, arcR * 0.34);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(tipX + arcR * 0.34, 0);
        ctx.lineTo(tipX - arcR * 0.04, -arcR * 0.18);
        ctx.lineTo(tipX + arcR * 0.06, 0);
        ctx.lineTo(tipX - arcR * 0.04, arcR * 0.18);
        ctx.closePath();
        ctx.fill();
      }

      // 4) 内层回声细白月牙 + 破风速度线
      ctx.strokeStyle = 'rgba(240, 253, 255, 0.95)';
      ctx.lineWidth = Math.max(2.4, r * 0.22);
      ctx.beginPath();
      ctx.arc(-arcR * 0.62, 0, arcR * 0.72, -0.82, 0.82);
      ctx.stroke();

      ctx.strokeStyle = isHoming ? 'rgba(186, 230, 253, 0.82)' : 'rgba(224, 249, 255, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-arcR * 0.20, -arcR * 0.56);
      ctx.lineTo(-arcR * 1.15, -arcR * 0.62);
      ctx.moveTo(-arcR * 0.14, 0);
      ctx.lineTo(-arcR * 1.32, 0);
      ctx.moveTo(-arcR * 0.20, arcR * 0.56);
      ctx.lineTo(-arcR * 1.15, arcR * 0.62);
      ctx.stroke();

      ctx.restore();
      return;
    }
    if (pKind === 'spinning_cudgel') {
      // 大笑奶蛙发射的飞行高速自转红金金箍棒弹道
      var halfLen = Math.max(22, r * 1.95);
      var cThick = Math.max(6.2, r * 0.44);
      var cSpin = typeof proj.spinAngle === 'number'
        ? proj.spinAngle
        : (typeof proj.age === 'number'
          ? proj.age * 24
          : (typeof proj.life === 'number' ? -proj.life * 24 : ((proj.x || 0) + (proj.y || 0)) * 0.08));

      // 1) 高速自转形成的半透明金红风轮圆环残影
      var cHaloG = ctx.createRadialGradient(0, 0, halfLen * 0.32, 0, 0, halfLen * 1.12);
      cHaloG.addColorStop(0, 'rgba(250, 204, 21, 0.06)');
      cHaloG.addColorStop(0.65, 'rgba(250, 204, 21, 0.26)');
      cHaloG.addColorStop(0.88, 'rgba(239, 68, 68, 0.36)');
      cHaloG.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = cHaloG;
      ctx.beginPath();
      ctx.arc(0, 0, halfLen * 1.12, 0, TWO_PI);
      ctx.fill();

      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.74)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, halfLen * 0.94, cSpin - 1.9, cSpin);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.68)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, halfLen * 0.94, cSpin + Math.PI - 1.9, cSpin + Math.PI);
      ctx.stroke();

      // 2) 自转红金金箍棒本体
      ctx.rotate(cSpin);
      var bandW = Math.max(7, halfLen * 0.34);

      // 暖红深底衬
      ctx.strokeStyle = 'rgba(127, 29, 29, 0.65)';
      ctx.lineWidth = cThick + 2.2;
      ctx.beginPath();
      ctx.moveTo(-halfLen, 0);
      ctx.lineTo(halfLen, 0);
      ctx.stroke();

      // 明金中段棍身
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = cThick;
      ctx.beginPath();
      ctx.moveTo(-halfLen, 0);
      ctx.lineTo(halfLen, 0);
      ctx.stroke();

      // 两端朱红金箍
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = cThick * 1.12;
      ctx.beginPath();
      ctx.moveTo(-halfLen + 2, 0);
      ctx.lineTo(-halfLen + bandW, 0);
      ctx.moveTo(halfLen - bandW, 0);
      ctx.lineTo(halfLen - 2, 0);
      ctx.stroke();

      // 红箍收口亮金细环与中心高光
      ctx.strokeStyle = '#FEF9C3';
      ctx.lineWidth = cThick * 1.16;
      ctx.beginPath();
      ctx.moveTo(-halfLen + bandW, 0);
      ctx.lineTo(-halfLen + bandW + 2.2, 0);
      ctx.moveTo(halfLen - bandW - 2.2, 0);
      ctx.lineTo(halfLen - bandW, 0);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 240, 0.85)';
      ctx.lineWidth = Math.max(1.5, cThick * 0.26);
      ctx.beginPath();
      ctx.moveTo(-halfLen + bandW + 3, -cThick * 0.22);
      ctx.lineTo(halfLen - bandW - 3, -cThick * 0.22);
      ctx.stroke();

      // 两端亮金端帽
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(-halfLen, 0, cThick * 0.56, 0, TWO_PI);
      ctx.arc(halfLen, 0, cThick * 0.56, 0, TWO_PI);
      ctx.fill();

      ctx.restore();
      return;
    }
    if (pKind === 'dog_poop_bomb' || proj.isDogPoopBomb) {
      var poopSpin = (typeof proj.spinAngle === 'number' && proj.spinSpeed)
        ? proj.spinAngle
        : (typeof proj.life === 'number' ? -proj.life * 11 : ((proj.x || 0) + (proj.y || 0)) * 0.06);
      if (!proj.arcDuration) {
        drawGroundShadow(ctx, 0, 12, 13, 4.5, 0.36);
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(217, 154, 72, 0.42)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 16, poopSpin - 1.35, poopSpin - 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 16, poopSpin + Math.PI - 1.35, poopSpin + Math.PI - 0.15);
      ctx.stroke();
      ctx.rotate(poopSpin);
      ctx.drawImage(getSmallPoopAirSprite(), -18, -18, 36, 36);
      ctx.restore();
      return;
    }
    if (pKind === 'daishu_rock') {
      ctx.rotate((proj.arcDuration - proj.life) * 8);
      drawGoldenRock(ctx, r);
      ctx.restore();
      return;
    }
    if (proj.projKind === 'basketball') {
      var bSp = getBasketballProjSprite(r);
      var spin = ((proj.x + proj.y) * 0.04) % TWO_PI;
      ctx.rotate(spin);
      if (bSp && bSp.canvas) {
        ctx.drawImage(bSp.canvas, -bSp.half, -bSp.half, bSp.half * 2, bSp.half * 2);
      } else {
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
      return;
    }
    if (proj.projKind === 'feather') {
      var ang = Math.atan2(proj.vy || 0, proj.vx || 1);
      ctx.rotate(ang);
      ctx.fillStyle = '#FFFDF0';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.45, r * 0.48, 0, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 1.2, 0);
      ctx.lineTo(r * 1.2, 0);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (proj.projKind === 'rock_wave') {
      ctx.rotate(((proj.x + proj.y) * 0.03) % TWO_PI);
      ctx.fillStyle = '#92400E';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(-r * 0.25, -r * 0.25, r * 0.45, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (pKind === 'little_naiwa_wave') {
      var lwAng = Math.atan2(proj.vy || 0, proj.vx || 1);
      var lwR = Math.max(10, r * 1.45);
      ctx.rotate(lwAng);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
      ctx.lineWidth = Math.max(5.5, r * 0.72);
      ctx.beginPath();
      ctx.arc(-lwR * 0.24, 0, lwR, -1.05, 1.05);
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(-lwR * 0.22, 0, lwR + Math.max(2.2, r * 0.22), -1.02, 1.02);
      ctx.arc(-lwR * 0.46, 0, lwR * 0.84, 0.96, -0.96, true);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FEF9C3';
      ctx.lineWidth = Math.max(1.8, r * 0.20);
      ctx.beginPath();
      ctx.arc(-lwR * 0.20, 0, lwR * 1.02, -0.82, 0.82);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (pKind === 'spiral_venom') {
      var svSpin = ((proj.x + proj.y) * 0.05) % TWO_PI;
      ctx.rotate(svSpin);
      ctx.fillStyle = 'rgba(132, 204, 22, 0.34)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.38, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#65A30D';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#A3E635';
      for (var sv = 0; sv < 3; sv++) {
        var sa = sv * (TWO_PI / 3);
        ctx.beginPath();
        ctx.ellipse(Math.cos(sa) * r * 0.42, Math.sin(sa) * r * 0.42, r * 0.42, r * 0.24, sa + 0.65, 0, TWO_PI);
        ctx.fill();
      }
      ctx.fillStyle = '#ECFCCB';
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.24, r * 0.28, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (proj.projKind === 'naichong_crescent' || proj.projKind === 'naichong_tail_blade' || proj.projKind === 'crescent_blade') {
      ctx.restore();
      drawTailBlade(ctx, proj);
      return;
    }
    if (proj.projKind === 'naichong_rock' || proj.projKind === 'burrow_rock') {
      ctx.rotate(((proj.x + proj.y) * 0.045) % TWO_PI);
      ctx.fillStyle = '#5C3A1E';
      ctx.beginPath();
      ctx.moveTo(-r * 1.05, -r * 0.25);
      ctx.lineTo(-r * 0.20, -r * 1.02);
      ctx.lineTo(r * 0.96, -r * 0.42);
      ctx.lineTo(r * 0.82, r * 0.74);
      ctx.lineTo(-r * 0.45, r * 0.92);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(-r * 0.22, -r * 0.26, r * 0.36, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (proj.projKind === 'milk_web_glob' || proj.projKind === 'naichong_web') {
      var wAng = Math.atan2(proj.vy || 0, proj.vx || 1);
      ctx.rotate(wAng);
      ctx.fillStyle = 'rgba(255, 252, 238, 0.92)';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.32, r * 0.86, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = 'rgba(254, 240, 138, 0.52)';
      ctx.beginPath();
      ctx.arc(-r * 0.45, 0, r * 0.56, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(r * 0.22, -r * 0.26, r * 0.42, r * 0.22, -0.2, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (proj.projKind === 'tail_blade') {
      var tAng = Math.atan2(proj.vy || 0, proj.vx || 1);
      ctx.rotate(tAng);
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-r * 0.3, 0, r * 1.15, -0.95, 0.95);
      ctx.stroke();
      ctx.strokeStyle = '#FFFBEB';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (proj.projKind === 'air_puff') {
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.28, r * 0.35, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      return;
    }
    var col = proj.color || '#A3E635';
    var g = ctx.createRadialGradient(-r * 0.2, -r * 0.2, 1, 0, 0, r * 1.4);
    g.addColorStop(0, '#FFFDF0');
    g.addColorStop(0.45, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.4, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  /* ========================================================================
     9.5 隐藏禁忌 Boss「奶虫」7 大原创技能清晰特效渲染 + 无框血条同步
     - 严禁使用 ctx.shadowBlur，全部采用纯矢量路径与轻渐变保证 60 FPS
     ======================================================================== */
  function drawStompWave(ctx, wave, time) {
    if (!wave) return;
    var r = wave.radius || 24;
    var maxR = Math.max(1, wave.maxRadius || 160);
    var progress = Math.max(0, Math.min(1, r / maxR));
    var alpha = (1 - progress) * 0.90;
    if (alpha <= 0.02) return;

    ctx.save();
    // 淡淡暖橘内波晕（不遮挡地面其他危险）
    ctx.fillStyle = 'rgba(251, 146, 60, ' + (alpha * 0.14).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, r, 0, TWO_PI);
    ctx.fill();

    // 外圈暖橘强辨识冲击环
    ctx.strokeStyle = 'rgba(249, 115, 22, ' + alpha.toFixed(3) + ')';
    ctx.lineWidth = wave.thickness || 10;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, r, 0, TWO_PI);
    ctx.stroke();

    // 内圈亮金黄锐利波峰
    ctx.strokeStyle = 'rgba(254, 240, 138, ' + (alpha * 0.96).toFixed(3) + ')';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, Math.max(4, r - 5), 0, TWO_PI);
    ctx.stroke();

    if (r > 26) {
      ctx.strokeStyle = 'rgba(251, 191, 36, ' + (alpha * 0.42).toFixed(3) + ')';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, r - 14, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTailBlade(ctx, proj) {
    if (!proj) return;
    var r = proj.radius || 16;
    var ang = typeof proj.angle === 'number'
      ? proj.angle
      : Math.atan2(proj.vy || 0, proj.vx || 1);

    ctx.save();
    ctx.translate(proj.x, proj.y);
    ctx.rotate(ang);

    // 外层淡金风压拖影
    ctx.fillStyle = 'rgba(250, 204, 21, 0.34)';
    ctx.beginPath();
    ctx.moveTo(r * 1.15, 0);
    ctx.quadraticCurveTo(r * 0.15, -r * 1.85, -r * 1.45, -r * 1.35);
    ctx.quadraticCurveTo(-r * 0.45, 0, -r * 1.45, r * 1.35);
    ctx.quadraticCurveTo(r * 0.15, r * 1.85, r * 1.15, 0);
    ctx.closePath();
    ctx.fill();

    // 主体醒目淡金白色高速月牙气刃
    var bladeG = ctx.createLinearGradient(-r * 1.1, 0, r * 1.1, 0);
    bladeG.addColorStop(0, 'rgba(251, 191, 36, 0.72)');
    bladeG.addColorStop(0.55, '#FEF9C3');
    bladeG.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = bladeG;
    ctx.beginPath();
    ctx.moveTo(r * 1.05, 0);
    ctx.quadraticCurveTo(r * 0.22, -r * 1.52, -r * 1.08, -r * 1.18);
    ctx.quadraticCurveTo(r * 0.10, 0, -r * 1.08, r * 1.18);
    ctx.quadraticCurveTo(r * 0.22, r * 1.52, r * 1.05, 0);
    ctx.closePath();
    ctx.fill();

    // 前缘亮白锋线
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -r * 1.05);
    ctx.quadraticCurveTo(r * 0.38, -r * 0.75, r * 1.02, 0);
    ctx.quadraticCurveTo(r * 0.38, r * 0.75, -r * 0.85, r * 1.05);
    ctx.stroke();

    ctx.restore();
  }

  function drawElectricBeam(ctx, beam, time) {
    if (!beam) return;
    var t = time || 0;
    var bx = beam.x || 0;
    var by = beam.y || 0;
    var ang = beam.angle || 0;
    var len = beam.length || 1080;
    var width = beam.width || 22;
    var isWarn = (beam.warnTimer != null && beam.warnTimer > 0) || beam.state === 'warn';
    var seed = beam.seed || beam.id || 0;

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ang);

    if (isWarn) {
      var warnDur = Math.max(0.05, beam.warnDuration || beam.maxWarn || 0.75);
      var wp = Math.max(0, Math.min(1, 1 - (beam.warnTimer || 0) / warnDur));
      var flash = 0.55 + 0.45 * Math.sin(t * 28 + seed);

      // 预警淡青金通道底色
      ctx.fillStyle = 'rgba(250, 204, 21, ' + (0.08 + wp * 0.14).toFixed(3) + ')';
      ctx.fillRect(0, -width * 0.45, len, width * 0.90);

      // 预警中心高可见虚线
      ctx.strokeStyle = 'rgba(224, 242, 254, ' + (0.55 + flash * 0.38).toFixed(3) + ')';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([16, 12]);
      ctx.lineDashOffset = -t * 95;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len, 0);
      ctx.stroke();

      // 上下细警戒边线
      ctx.strokeStyle = 'rgba(250, 204, 21, ' + (0.45 + wp * 0.40).toFixed(3) + ')';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(0, -width * 0.45);
      ctx.lineTo(len, -width * 0.45);
      ctx.moveTo(0, width * 0.45);
      ctx.lineTo(len, width * 0.45);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }

    // 正式发射：外层淡青金电弧光晕 + 锯齿折线电弧 + 亮白核心激光
    var fade = beam.activeTimer != null
      ? Math.min(1, beam.activeTimer / 0.22)
      : (beam.timer != null ? Math.min(1, beam.timer / 0.22) : 1);
    var flicker = 0.86 + 0.14 * Math.sin(t * 48 + seed * 3);
    var isEmp = !!beam.empowered;

    // 1) 外层半透明能量带（深渊噬魂强化态呈紫金爆裂光晕）
    ctx.strokeStyle = isEmp
      ? ('rgba(192, 132, 252, ' + (0.42 * fade).toFixed(3) + ')')
      : ('rgba(103, 232, 249, ' + (0.28 * fade).toFixed(3) + ')');
    ctx.lineWidth = width * (isEmp ? 1.48 : 1.24) * flicker;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();

    // 2) 中层暖金电束
    ctx.strokeStyle = isEmp
      ? ('rgba(250, 204, 21, ' + (0.82 * fade).toFixed(3) + ')')
      : ('rgba(253, 224, 71, ' + (0.68 * fade).toFixed(3) + ')');
    ctx.lineWidth = width * (isEmp ? 0.66 : 0.56) * flicker;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();

    // 3) 锯齿折线高压电弧（双道交错，零随机分配）
    var steps = Math.max(10, Math.min(24, Math.floor(len / 52)));
    for (var arcIdx = 0; arcIdx < 2; arcIdx++) {
      ctx.strokeStyle = isEmp
        ? (arcIdx === 0 ? ('rgba(232, 121, 249, ' + (0.95 * fade).toFixed(3) + ')') : ('rgba(255, 251, 235, ' + (0.92 * fade).toFixed(3) + ')'))
        : (arcIdx === 0 ? ('rgba(186, 230, 253, ' + (0.90 * fade).toFixed(3) + ')') : ('rgba(254, 240, 138, ' + (0.85 * fade).toFixed(3) + ')'));
      ctx.lineWidth = isEmp ? (arcIdx === 0 ? 3.2 : 2.4) : (arcIdx === 0 ? 2.6 : 2.0);
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (var s = 1; s < steps; s++) {
        var sx = (len / steps) * s;
        var waveA = Math.sin(t * 56 + s * 2.1 + seed * 4.3 + arcIdx * 3.1);
        var waveB = Math.cos(t * 37 - s * 1.4 + arcIdx * 2.0);
        var sy = (waveA * 0.65 + waveB * 0.35) * width * 0.62;
        ctx.lineTo(sx, sy);
      }
      ctx.lineTo(len, 0);
      ctx.stroke();
    }

    // 4) 高亮纯白激光内芯
    ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.96 * fade).toFixed(3) + ')';
    ctx.lineWidth = Math.max(4, width * 0.26);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();

    // 发射起点高压电球
    var og = ctx.createRadialGradient(0, 0, 2, 0, 0, width * 0.95);
    og.addColorStop(0, 'rgba(255, 255, 255, ' + (0.95 * fade).toFixed(3) + ')');
    og.addColorStop(0.5, 'rgba(254, 240, 138, ' + (0.68 * fade).toFixed(3) + ')');
    og.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(0, 0, width * 0.95, 0, TWO_PI);
    ctx.fill();

    ctx.restore();
  }

  function drawMilkWeb(ctx, web, time) {
    if (!web) return;
    var t = time || 0;
    var r = web.radius || 96;

    // 若仍处于飞行抛射阶段，绘制空中粘稠奶丝团
    if (web.state === 'flying') {
      ctx.save();
      ctx.translate(web.x, web.y);
      drawGroundShadow(ctx, 0, 0, 14, 7, 0.25);
      var lift = web.height || 26;
      ctx.translate(0, -lift);
      ctx.fillStyle = 'rgba(255, 252, 240, 0.92)';
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-3.5, -3.5, 4.5, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      return;
    }

    var fade = web.timer != null ? Math.max(0, Math.min(1, web.timer / 0.7)) : 1;
    var rot = web.rot || web.seed || 0;

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(web.x, web.y);
    ctx.rotate(rot);

    // 1) 半透明乳白粘液底垫（视野通透不遮怪，但一眼识别危险区域）
    var wg = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r);
    wg.addColorStop(0, 'rgba(255, 253, 245, 0.42)');
    wg.addColorStop(0.72, 'rgba(254, 249, 224, 0.28)');
    wg.addColorStop(0.94, 'rgba(253, 230, 138, 0.22)');
    wg.addColorStop(1, 'rgba(255, 253, 245, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TWO_PI);
    ctx.fill();

    // 2) 清晰外边界环（精准界定可踩与不可踩减速边界）
    ctx.strokeStyle = 'rgba(255, 251, 232, 0.86)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([12, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);

    // 3) 8 条放射状粘稠乳白蛛丝主干
    var spokes = 8;
    ctx.strokeStyle = 'rgba(255, 253, 246, 0.78)';
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    for (var i = 0; i < spokes; i++) {
      var a = (TWO_PI / spokes) * i;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
      ctx.stroke();
    }

    // 4) 3 圈内凹弧形粘丝环网
    var rings = [0.34, 0.62, 0.86];
    ctx.strokeStyle = 'rgba(255, 250, 230, 0.68)';
    ctx.lineWidth = 1.65;
    for (var ri = 0; ri < rings.length; ri++) {
      var rr = r * rings[ri];
      ctx.beginPath();
      for (var s = 0; s < spokes; s++) {
        var a0 = (TWO_PI / spokes) * s;
        var a1 = (TWO_PI / spokes) * ((s + 1) % spokes);
        var aMid = (a0 + a1) * 0.5;
        var x0 = Math.cos(a0) * rr;
        var y0 = Math.sin(a0) * rr;
        var x1 = Math.cos(a1) * rr;
        var y1 = Math.sin(a1) * rr;
        var cx = Math.cos(aMid) * rr * 0.80;
        var cy = Math.sin(aMid) * rr * 0.80;
        if (s === 0) ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cx, cy, x1, y1);
      }
      ctx.closePath();
      ctx.stroke();
    }

    // 5) 节点处微小晶莹奶滴反光
    var shimmer = 0.65 + 0.30 * Math.sin(t * 4.2 + rot);
    ctx.fillStyle = 'rgba(255, 255, 255, ' + shimmer.toFixed(2) + ')';
    for (var di = 0; di < spokes; di += 2) {
      var da = (TWO_PI / spokes) * di;
      ctx.beginPath();
      ctx.arc(Math.cos(da) * r * 0.62, Math.sin(da) * r * 0.62, 3.2, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBurrowTrail(ctx, trail, time) {
    if (!trail) return;
    var maxL = Math.max(0.05, trail.maxLife || trail.duration || 0.95);
    var curL = trail.life != null ? trail.life : (trail.timer != null ? trail.timer : maxL);
    var alpha = Math.max(0, Math.min(1, curL / (maxL * 0.55)));
    var r = trail.radius || 44;

    ctx.save();
    ctx.globalAlpha = alpha * 0.86;
    ctx.translate(trail.x, trail.y);

    // 翻土预警微暖橙尘缘
    ctx.fillStyle = 'rgba(217, 119, 6, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.18, r * 0.86, trail.angle || 0, 0, TWO_PI);
    ctx.fill();

    // 隆起破碎泥土块
    var mg = ctx.createRadialGradient(-r * 0.15, -r * 0.15, r * 0.1, 0, 0, r * 0.92);
    mg.addColorStop(0, '#784824');
    mg.addColorStop(0.65, '#4A2B14');
    mg.addColorStop(1, '#2B170A');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.88, r * 0.64, trail.angle || 0, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#5E381B';
    ctx.beginPath();
    ctx.arc(-r * 0.42, -r * 0.16, r * 0.24, 0, TWO_PI);
    ctx.arc(r * 0.38, r * 0.14, r * 0.22, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawMoltCrossBlast(ctx, blast, time) {
    if (!blast) return;
    var maxD = Math.max(0.05, blast.maxTimer || blast.duration || 0.45);
    var curT = blast.timer != null ? blast.timer : (blast.crossTimer != null ? blast.crossTimer : maxD);
    var progress = Math.max(0, Math.min(1, curT / maxD));
    var len = blast.crossLength || blast.length || 235;
    var w = (blast.crossWidth || blast.width || 44) * (0.55 + 0.45 * progress);

    ctx.save();
    ctx.globalAlpha = Math.min(1, progress * 1.35);
    ctx.translate(blast.x, blast.y);
    if (blast.angle) ctx.rotate(blast.angle);

    // 十字金红冲击光束（横竖两道，外红金 + 内纯白金芯）
    for (var axis = 0; axis < 2; axis++) {
      ctx.save();
      if (axis === 1) ctx.rotate(Math.PI * 0.5);

      ctx.fillStyle = 'rgba(239, 68, 68, 0.52)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-len, -w * 0.52, len * 2, w * 1.04, w * 0.5);
      else ctx.rect(-len, -w * 0.52, len * 2, w * 1.04);
      ctx.fill();

      ctx.fillStyle = 'rgba(250, 204, 21, 0.84)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-len * 0.96, -w * 0.30, len * 1.92, w * 0.60, w * 0.3);
      else ctx.rect(-len * 0.96, -w * 0.30, len * 1.92, w * 0.60);
      ctx.fill();

      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-len * 0.90, -w * 0.13, len * 1.80, w * 0.26, w * 0.13);
      else ctx.rect(-len * 0.90, -w * 0.13, len * 1.80, w * 0.26);
      ctx.fill();
      ctx.restore();
    }

    // 交汇爆心闪光
    var coreG = ctx.createRadialGradient(0, 0, 2, 0, 0, w * 1.15);
    coreG.addColorStop(0, '#FFFFFF');
    coreG.addColorStop(0.45, 'rgba(254, 240, 138, 0.85)');
    coreG.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = coreG;
    ctx.beginPath();
    ctx.arc(0, 0, w * 1.15, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawMoltMine(ctx, mine, time) {
    if (!mine) return;
    // 若 mine 本身带有正在播放的十字爆裂计时器，直接渲染十字光束
    if (mine.crossTimer != null && mine.crossTimer > 0) {
      drawMoltCrossBlast(ctx, mine, time);
      return;
    }

    var t = time || 0;
    var r = mine.radius || 24;
    var maxFuse = Math.max(0.1, mine.maxFuse || mine.fuseDuration || 3.2);
    var curFuse = mine.fuseTimer != null ? mine.fuseTimer : (mine.timer != null ? mine.timer : maxFuse);
    var prog = Math.max(0, Math.min(1, 1 - curFuse / maxFuse));
    var urgent = !!(mine.triggered || prog >= 0.62);
    var blinkFreq = urgent ? 22 : 7;
    var pulse = 0.5 + 0.5 * Math.sin(t * blinkFreq + (mine.seed || 0));
    var crossLen = mine.crossLength || 235;

    ctx.save();
    ctx.translate(mine.x, mine.y);

    // 1) 引爆前隐约展示十字冲击预警细虚线（清晰可读但不挡视野）
    if (prog > 0.35 || urgent) {
      var warnAlpha = urgent ? (0.34 + pulse * 0.42) : ((prog - 0.35) * 0.42);
      ctx.strokeStyle = urgent
        ? ('rgba(248, 113, 113, ' + warnAlpha.toFixed(3) + ')')
        : ('rgba(250, 204, 21, ' + warnAlpha.toFixed(3) + ')');
      ctx.lineWidth = urgent ? 2.4 : 1.6;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(-crossLen, 0);
      ctx.lineTo(crossLen, 0);
      ctx.moveTo(0, -crossLen);
      ctx.lineTo(0, crossLen);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2) 地面触发警戒圆与柔和阴影
    drawGroundShadow(ctx, 0, r * 0.52, r * 1.05, r * 0.52, 0.28);
    ctx.strokeStyle = urgent
      ? ('rgba(239, 68, 68, ' + (0.52 + pulse * 0.44).toFixed(3) + ')')
      : 'rgba(250, 204, 21, 0.44)';
    ctx.lineWidth = urgent ? 2.6 : 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.28 + (urgent ? pulse * 0.22 : 0)), 0, TWO_PI);
    ctx.stroke();

    // 3) 发光小黄粘土蜕壳本体（三瓣节段空壳轮廓 + 内部暖光）
    var scalePulse = 1 + (urgent ? pulse * 0.14 : Math.sin(t * 5) * 0.04);
    ctx.scale(scalePulse, scalePulse);

    var haloG = ctx.createRadialGradient(0, 0, r * 0.18, 0, 0, r * 1.45);
    haloG.addColorStop(0, urgent ? 'rgba(254, 202, 202, 0.58)' : 'rgba(254, 240, 138, 0.50)');
    haloG.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = haloG;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.45, 0, TWO_PI);
    ctx.fill();

    // 粘土空壳外壳
    var shellG = ctx.createRadialGradient(-r * 0.25, -r * 0.30, r * 0.08, 0, 0, r);
    if (urgent && pulse > 0.55) {
      shellG.addColorStop(0, '#FFF1F2');
      shellG.addColorStop(0.45, '#FCA5A5');
      shellG.addColorStop(0.82, '#EF4444');
      shellG.addColorStop(1, '#991B1B');
    } else {
      shellG.addColorStop(0, '#FFF9CC');
      shellG.addColorStop(0.48, '#FDE047');
      shellG.addColorStop(0.84, '#E89B1E');
      shellG.addColorStop(1, '#B4690E');
    }
    ctx.fillStyle = shellG;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.04, r * 0.86, 0, 0, TWO_PI);
    ctx.fill();

    // 蜕壳脊背节纹与中空裂口
    ctx.strokeStyle = 'rgba(138, 72, 12, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.65);
    ctx.quadraticCurveTo(-r * 0.30, 0, -r * 0.42, r * 0.65);
    ctx.moveTo(r * 0.42, -r * 0.65);
    ctx.quadraticCurveTo(r * 0.30, 0, r * 0.42, r * 0.65);
    ctx.stroke();

    // 中央发光能源缝
    ctx.fillStyle = urgent ? '#FF2A5F' : '#FFFBEB';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.24, r * 0.46, 0, 0, TWO_PI);
    ctx.fill();

    ctx.restore();
  }

  function drawChaosVortex(ctx, vortex, time) {
    if (!vortex) return;
    var t = time || 0;
    var r = vortex.radius || 265;
    var curT = vortex.timer != null ? vortex.timer : 2.0;
    var fade = Math.max(0, Math.min(1, curT / 0.55));
    var isRepel = (vortex.polarity != null && vortex.polarity < 0) || vortex.mode === 'repel';
    var dirSign = isRepel ? 1 : -1;

    // 吸引=冷紫青 (#A855F7 / #38BDF8)，排斥=暖金橙 (#F59E0B / #FDE047)
    var outerRgb = isRepel ? '245, 158, 11' : '168, 85, 247';
    var innerRgb = isRepel ? '254, 240, 138' : '56, 189, 248';
    var coreHex = isRepel ? '#FEF08A' : '#E0F2FE';

    ctx.save();
    ctx.globalAlpha = fade * 0.84;
    ctx.translate(vortex.x, vortex.y);

    // 1) 轻柔径向旋涡场底色（高通透度不挡弹幕）
    var vg = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
    vg.addColorStop(0, 'rgba(' + innerRgb + ', 0.32)');
    vg.addColorStop(0.42, 'rgba(' + outerRgb + ', 0.16)');
    vg.addColorStop(0.84, 'rgba(' + outerRgb + ', 0.09)');
    vg.addColorStop(1, 'rgba(' + outerRgb + ', 0)');
    ctx.fillStyle = vg;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TWO_PI);
    ctx.fill();

    // 2) 外圈柔和风场边界虚环
    ctx.strokeStyle = 'rgba(' + innerRgb + ', 0.52)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([16, 12]);
    ctx.lineDashOffset = dirSign * t * 42;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);

    // 3) 4 道旋转螺旋风纹（吸引逆旋内卷，排斥顺旋外推）
    ctx.save();
    ctx.rotate(dirSign * t * 3.8);
    ctx.strokeStyle = 'rgba(' + innerRgb + ', 0.72)';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    for (var arm = 0; arm < 4; arm++) {
      ctx.rotate(TWO_PI / 4);
      ctx.beginPath();
      for (var s = 0; s <= 12; s++) {
        var f = s / 12;
        var rad = r * (0.14 + f * 0.80);
        var ang = dirSign * f * 2.25;
        var sx = Math.cos(ang) * rad;
        var sy = Math.sin(ang) * rad;
        if (s === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 4) 4 向清晰推/拉方向箭头脉冲（让玩家一眼分辨吸引 vs 排斥）
    var waveOffset = (t * 1.4) % 1;
    var arrowDist = isRepel ? r * (0.34 + waveOffset * 0.50) : r * (0.84 - waveOffset * 0.50);
    var arrowAlpha = Math.sin(waveOffset * Math.PI) * 0.86;
    ctx.strokeStyle = 'rgba(' + innerRgb + ', ' + arrowAlpha.toFixed(3) + ')';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var ai = 0; ai < 4; ai++) {
      ctx.save();
      ctx.rotate((TWO_PI / 4) * ai + (isRepel ? 0 : Math.PI * 0.25));
      var tipX = isRepel ? (arrowDist + 9) : (arrowDist - 9);
      var backX = isRepel ? (arrowDist - 4) : (arrowDist + 4);
      ctx.beginPath();
      ctx.moveTo(backX, -7);
      ctx.lineTo(tipX, 0);
      ctx.lineTo(backX, 7);
      ctx.stroke();
      ctx.restore();
    }

    // 5) 漩涡核心眼与极性标记
    ctx.fillStyle = 'rgba(' + outerRgb + ', 0.42)';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(16, (vortex.coreRadius || 48) * 0.62), 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = coreHex;
    ctx.beginPath();
    ctx.arc(0, 0, 8.5, 0, TWO_PI);
    ctx.fill();

    ctx.restore();
  }

  function getFangOrbSprite(radius, isWarn) {
    var r = Math.max(8, Math.round(radius || 13));
    var key = 'fo_' + r + '_' + (isWarn ? 1 : 0);
    return getCachedOffscreen(fangOrbSpriteCache, key, Math.ceil(r * 2.0), function (gctx) {
      // 1) 外层亮紫毒雾光晕（离屏一次性创建渐变，零每帧分配 & 零 shadowBlur）
      var og = gctx.createRadialGradient(0, 0, r * 0.28, 0, 0, r * 1.82);
      og.addColorStop(0, isWarn ? 'rgba(250, 204, 21, 0.56)' : 'rgba(253, 224, 71, 0.85)');
      og.addColorStop(0.45, isWarn ? 'rgba(192, 132, 252, 0.44)' : 'rgba(168, 85, 247, 0.70)');
      og.addColorStop(0.82, isWarn ? 'rgba(126, 34, 206, 0.16)' : 'rgba(107, 33, 168, 0.30)');
      og.addColorStop(1, 'rgba(88, 28, 135, 0)');
      gctx.fillStyle = og;
      gctx.beginPath();
      gctx.arc(0, 0, r * 1.82, 0, TWO_PI);
      gctx.fill();

      // 2) 朝向 +X（合围时旋转指向圆心）的一对尖锐微弯淡黄白毒牙尖刺
      gctx.fillStyle = isWarn ? 'rgba(254, 240, 138, 0.78)' : '#FEF9C3';
      gctx.strokeStyle = '#7E22CE';
      gctx.lineWidth = Math.max(1.2, r * 0.11);
      for (var fs = -1; fs <= 1; fs += 2) {
        gctx.beginPath();
        gctx.moveTo(r * 0.24, fs * r * 0.52);
        gctx.quadraticCurveTo(r * 1.02, fs * r * 0.62, r * 1.48, fs * r * 0.14);
        gctx.quadraticCurveTo(r * 0.92, fs * r * 0.20, r * 0.44, fs * r * 0.08);
        gctx.closePath();
        gctx.fill();
        gctx.stroke();
      }

      // 3) 亮紫黄毒液核心光球
      var cg = gctx.createRadialGradient(-r * 0.22, -r * 0.24, r * 0.10, 0, 0, r);
      cg.addColorStop(0, '#FFFDF0');
      cg.addColorStop(0.36, '#FDE047');
      cg.addColorStop(0.72, '#A855F7');
      cg.addColorStop(1, '#581C87');
      gctx.fillStyle = cg;
      gctx.beginPath();
      gctx.arc(0, 0, r * 0.94, 0, TWO_PI);
      gctx.fill();

      // 4) 核心紫金描边与柔白高光点
      gctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
      gctx.lineWidth = Math.max(1.3, r * 0.12);
      gctx.beginPath();
      gctx.arc(0, 0, r * 0.94, 0, TWO_PI);
      gctx.stroke();

      gctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      gctx.beginPath();
      gctx.arc(-r * 0.28, -r * 0.28, r * 0.26, 0, TWO_PI);
      gctx.fill();
    });
  }

  function normCageAngle(a) {
    var v = a % TWO_PI;
    return v < 0 ? v + TWO_PI : v;
  }

  function drawShrinkingCage(ctx, cage, time) {
    if (!cage) return;
    var r = Math.max(12, cage.radius != null ? cage.radius : (cage.currentRadius != null ? cage.currentRadius : (cage.startRadius || 430)));
    var t = time || 0;
    var isWarn = !!(cage.warnTimer > 0 || cage.state === 'warn' || cage.isWarning);
    var rot = cage.rot != null ? cage.rot : (cage.rotation != null ? cage.rotation : (cage.angle || 0));
    var defaultGapW = cage.gapWidthRad != null
      ? cage.gapWidthRad
      : (cage.gapWidth != null
        ? (cage.gapWidth > 3.2 ? (cage.gapWidth * Math.PI / 180) : cage.gapWidth)
        : ((cage.gapWidthDeg != null ? cage.gapWidthDeg : 26) * Math.PI / 180));
    var fade = cage.timer != null ? Math.max(0, Math.min(1, cage.timer / 0.30)) : 1;
    var pulse = 0.5 + 0.5 * Math.sin(t * (isWarn ? 22 : 14));

    // 解析 2 个（或任意数量）逃生缺口，统一归一化到 [0, TWO_PI)
    var gapList = [];
    var rawGaps = cage.gaps || cage.gapAngles || null;
    if (rawGaps && rawGaps.length > 0) {
      for (var gi = 0; gi < rawGaps.length; gi++) {
        var item = rawGaps[gi];
        var gCenter = 0;
        var gHalf = defaultGapW * 0.5;
        if (typeof item === 'number') {
          gCenter = item + (cage.gapsRelativeToRot ? rot : 0);
        } else if (item) {
          if (item.startAngle != null && item.endAngle != null) {
            var span = item.endAngle - item.startAngle;
            if (span < 0) span += TWO_PI;
            gCenter = item.startAngle + span * 0.5;
            gHalf = Math.max(0.08, span * 0.5);
          } else {
            gCenter = (item.angle != null ? item.angle : (item.center != null ? item.center : 0))
              + (item.relative ? rot : 0);
            if (item.halfWidth != null) gHalf = item.halfWidth;
            else if (item.width != null) gHalf = (item.width > 3.2 ? (item.width * Math.PI / 180) : item.width) * 0.5;
          }
        }
        gapList.push({ center: normCageAngle(gCenter), half: Math.min(Math.PI * 0.45, Math.max(0.08, gHalf)) });
      }
    } else {
      var gCount = Math.max(1, cage.gapCount || 2);
      for (var dg = 0; dg < gCount; dg++) {
        gapList.push({
          center: normCageAngle(rot + (TWO_PI / gCount) * dg),
          half: Math.max(0.10, defaultGapW * 0.5)
        });
      }
    }
    gapList.sort(function (a, b) { return a.center - b.center; });

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(cage.x || 0, cage.y || 0);

    // 1) 断开逃生缺口的淡红收缩警戒虚线圆环 + 紫红危险内沿弧（零 shadowBlur）
    ctx.save();
    for (var si = 0; si < gapList.length; si++) {
      var curGap = gapList[si];
      var nextGap = gapList[(si + 1) % gapList.length];
      var arcStart = curGap.center + curGap.half;
      var arcEnd = nextGap.center - nextGap.half;
      if (si === gapList.length - 1) arcEnd += TWO_PI;
      if (arcEnd <= arcStart + 0.02) continue;

      // 外圈淡红收缩虚线
      ctx.strokeStyle = isWarn
        ? ('rgba(248, 113, 113, ' + (0.48 + pulse * 0.34).toFixed(2) + ')')
        : ('rgba(239, 68, 68, ' + (0.62 + pulse * 0.24).toFixed(2) + ')');
      ctx.lineWidth = isWarn ? 3.2 : 4.0;
      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = -t * 72;
      ctx.beginPath();
      ctx.arc(0, 0, r, arcStart, arcEnd);
      ctx.stroke();

      // 内沿紫金向心收紧细虚线
      if (r > 24) {
        ctx.strokeStyle = 'rgba(192, 132, 252, ' + (0.34 + pulse * 0.22).toFixed(2) + ')';
        ctx.lineWidth = 2.0;
        ctx.setLineDash([8, 10]);
        ctx.lineDashOffset = t * 56;
        ctx.beginPath();
        ctx.arc(0, 0, r - 11, arcStart, arcEnd);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();

    // 2) 醒目绿青微光标出 2 个逃生缺口（柔和绿青逃生通道扇带 + 双层弧标 + 外指逃生箭头）
    var bandThick = Math.max(26, Math.min(54, r * 0.16));
    for (var ei = 0; ei < gapList.length; ei++) {
      var gap = gapList[ei];
      var gs = gap.center - gap.half;
      var ge = gap.center + gap.half;
      var rIn = Math.max(6, r - bandThick * 0.55);
      var rOut = r + bandThick * 0.85;

      // 绿青微光逃生通道扇形带
      ctx.fillStyle = 'rgba(45, 212, 191, ' + (0.20 + pulse * 0.14).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, rOut, gs, ge);
      ctx.arc(0, 0, rIn, ge, gs, true);
      ctx.closePath();
      ctx.fill();

      // 高辨识度绿青安全弧线（让玩家一眼看清可穿行缺口）
      ctx.strokeStyle = 'rgba(52, 211, 153, ' + (0.82 + pulse * 0.18).toFixed(2) + ')';
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r, gs + 0.02, ge - 0.02);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(204, 251, 241, ' + (0.78 + pulse * 0.20).toFixed(2) + ')';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, gs + 0.04, ge - 0.04);
      ctx.stroke();

      // 缺口两端绿青小门柱圆点
      ctx.fillStyle = '#A7F3D0';
      ctx.beginPath();
      ctx.arc(Math.cos(gs) * r, Math.sin(gs) * r, 4.2, 0, TWO_PI);
      ctx.arc(Math.cos(ge) * r, Math.sin(ge) * r, 4.2, 0, TWO_PI);
      ctx.fill();

      // 沿缺口中轴线向外脉动滑动的双层绿青逃生箭头（>> 指向安全外围）
      var arrowShift = (t * 28) % 14;
      ctx.save();
      ctx.rotate(gap.center);
      ctx.strokeStyle = 'rgba(167, 243, 208, ' + (0.86 + pulse * 0.14).toFixed(2) + ')';
      ctx.lineWidth = 3.0;
      ctx.lineJoin = 'round';
      for (var ai = 0; ai < 2; ai++) {
        var ax = r - 6 + ai * 13 + arrowShift;
        ctx.beginPath();
        ctx.moveTo(ax - 7, -8);
        ctx.lineTo(ax + 4, 0);
        ctx.lineTo(ax - 7, 8);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3) 离屏缓存绘制收缩中的亮紫黄毒牙光球环（毒牙朝圆心合围）
    var orbR = cage.orbRadius || 13;
    var sp = getFangOrbSprite(orbR, isWarn);
    var baseOrbR = Math.max(8, Math.round(orbR));
    var orbScale = orbR / baseOrbR;
    var orbAlpha = isWarn ? (0.58 + pulse * 0.30) : 0.98;

    ctx.save();
    ctx.globalAlpha = fade * orbAlpha;
    if (cage.orbs && cage.orbs.length > 0) {
      for (var oi = 0; oi < cage.orbs.length; oi++) {
        var ob = cage.orbs[oi];
        if (!ob || ob.dead) continue;
        var ox = ob.x != null ? (ob.x - (cage.x || 0)) : Math.cos(ob.angle || 0) * r;
        var oy = ob.y != null ? (ob.y - (cage.y || 0)) : Math.sin(ob.angle || 0) * r;
        var inwardAng = Math.atan2(-oy, -ox);
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(inwardAng);
        if (sp && sp.canvas) {
          var dh = sp.half * orbScale;
          ctx.drawImage(sp.canvas, -dh, -dh, dh * 2, dh * 2);
        } else {
          ctx.fillStyle = '#A855F7';
          ctx.beginPath();
          ctx.arc(0, 0, orbR, 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      }
    } else {
      var orbCount = Math.max(8, cage.orbCount || 28);
      for (var k = 0; k < orbCount; k++) {
        var ang = normCageAngle(rot + (TWO_PI / orbCount) * k);
        var inGap = false;
        for (var gk = 0; gk < gapList.length; gk++) {
          var diff = Math.abs(ang - gapList[gk].center);
          if (diff > Math.PI) diff = TWO_PI - diff;
          if (diff <= gapList[gk].half) {
            inGap = true;
            break;
          }
        }
        if (inGap) continue;
        var kx = Math.cos(ang) * r;
        var ky = Math.sin(ang) * r;
        ctx.save();
        ctx.translate(kx, ky);
        ctx.rotate(ang + Math.PI); // 毒牙尖端朝向圆心合围
        if (sp && sp.canvas) {
          var dh2 = sp.half * orbScale;
          ctx.drawImage(sp.canvas, -dh2, -dh2, dh2 * 2, dh2 * 2);
        } else {
          ctx.fillStyle = '#A855F7';
          ctx.beginPath();
          ctx.arc(0, 0, orbR, 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      }
    }
    ctx.restore();

    ctx.restore();
  }

  function drawBossHazardPuddles(ctx, camX, camY, viewW, viewH, time) {
    var E = global.NaiwaEnemies;
    var puddles = (E && typeof E.getBossHazardPuddles === 'function') ? E.getBossHazardPuddles() : null;
    if (!puddles || !puddles.length) return;

    var t = (typeof time === 'number' && isFinite(time)) ? time : 0;
    var pad = 120;
    var cull = (camX != null && camY != null && viewW != null && viewH != null);
    var minX = cull ? (camX - pad) : -Infinity;
    var maxX = cull ? (camX + viewW + pad) : Infinity;
    var minY = cull ? (camY - pad) : -Infinity;
    var maxY = cull ? (camY + viewH + pad) : Infinity;

    for (var i = 0; i < puddles.length; i++) {
      var p = puddles[i];
      if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') continue;
      var r = Math.max(24, p.radius || 90);
      if (p.x + r < minX || p.x - r > maxX || p.y + r < minY || p.y - r > maxY) continue;

      var age = (typeof p.age === 'number' && isFinite(p.age)) ? p.age : 1;
      var appear = Math.min(1, Math.max(0.22, age / 0.45));
      var drawR = r * (0.86 + 0.14 * appear);
      var seed = (p.x * 0.013 + p.y * 0.017) + i * 1.37;
      var pulse = 0.5 + 0.5 * Math.sin(t * 2.6 + seed);

      ctx.save();
      ctx.globalAlpha = appear;
      ctx.translate(p.x, p.y);

      if (p.kind === 'naiwa_fart') {
        // 大笑奶蛙 3 分钟永久毒屁：黄绿色半透明沼气圆云 + 虚线毒环描边 + 缓慢翻滚黄绿毒泡
        ctx.fillStyle = 'rgba(163, 230, 53, 0.24)';
        ctx.beginPath();
        ctx.arc(0, 0, drawR, 0, TWO_PI);
        ctx.fill();

        // 外缘缓慢旋转的云团凸瓣，强化沼气云辨识度
        ctx.fillStyle = 'rgba(163, 230, 53, 0.13)';
        for (var li = 0; li < 6; li++) {
          var la = t * 0.24 + seed + li * (TWO_PI / 6);
          var lx = Math.cos(la) * (drawR * 0.64);
          var ly = Math.sin(la) * (drawR * 0.64);
          ctx.beginPath();
          ctx.arc(lx, ly, drawR * 0.36, 0, TWO_PI);
          ctx.fill();
        }

        // 内层淡黄绿沼气云芯与缓慢涡流弧
        ctx.fillStyle = 'rgba(217, 249, 157, ' + (0.14 + pulse * 0.06).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(0, 0, drawR * 0.56, 0, TWO_PI);
        ctx.fill();

        ctx.strokeStyle = 'rgba(236, 252, 203, 0.26)';
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        var swirlA = t * 0.55 + seed;
        ctx.beginPath();
        ctx.arc(0, 0, drawR * 0.44, swirlA, swirlA + 1.85);
        ctx.stroke();

        // 暗橄榄外对比细边 + 亮黄绿旋转虚线毒环描边（在草地上清晰锐利）
        ctx.strokeStyle = 'rgba(54, 83, 20, 0.44)';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(0, 0, drawR, 0, TWO_PI);
        ctx.stroke();

        ctx.save();
        ctx.rotate(t * 0.32 + seed * 0.2);
        ctx.strokeStyle = 'rgba(190, 242, 100, ' + (0.72 + pulse * 0.18).toFixed(2) + ')';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, drawR, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // 缓慢翻滚的黄绿毒泡（5 颗轻量循环）
        for (var bi = 0; bi < 5; bi++) {
          var bProg = (t * 0.42 + bi * 0.2 + seed * 0.13) % 1;
          var bAng = seed + bi * 1.26 + Math.sin(t * 0.9 + bi) * 0.28;
          var bDist = drawR * (0.18 + ((bi * 29) % 58) * 0.01);
          var bx = Math.cos(bAng) * bDist;
          var by = Math.sin(bAng) * bDist - bProg * 14;
          var br = (3.4 + (bi % 3) * 1.8) * (0.55 + Math.sin(bProg * Math.PI) * 0.55);
          var bAlpha = Math.sin(bProg * Math.PI) * 0.78;
          ctx.fillStyle = 'rgba(217, 249, 157, ' + (bAlpha * 0.55).toFixed(2) + ')';
          ctx.strokeStyle = 'rgba(163, 230, 53, ' + bAlpha.toFixed(2) + ')';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, TWO_PI);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(247, 254, 231, ' + (bAlpha * 0.85).toFixed(2) + ')';
          ctx.beginPath();
          ctx.arc(bx - br * 0.3, by - br * 0.3, Math.max(1, br * 0.26), 0, TWO_PI);
          ctx.fill();
        }
      } else if (p.kind === 'naichong_slime') {
        // 奶虫 3 分钟永久腐蚀毒液：暗紫黑绿腐蚀粘液池 + 暗绿毒芯 + 高亮腐蚀边缘环 + 粘稠气泡
        var slimeG = ctx.createRadialGradient(0, 0, drawR * 0.08, 0, 0, drawR);
        slimeG.addColorStop(0, 'rgba(14, 58, 34, 0.52)');
        slimeG.addColorStop(0.36, 'rgba(22, 101, 52, 0.38)');
        slimeG.addColorStop(0.68, 'rgba(126, 34, 206, 0.28)');
        slimeG.addColorStop(1, 'rgba(59, 7, 100, 0.38)');
        ctx.fillStyle = slimeG;
        ctx.beginPath();
        ctx.arc(0, 0, drawR, 0, TWO_PI);
        ctx.fill();

        // 边缘 5 颗粘稠腐蚀液滴，强化粘液形态与草地反差
        ctx.fillStyle = 'rgba(126, 34, 206, 0.34)';
        for (var di = 0; di < 5; di++) {
          var da = seed * 0.7 + di * (TWO_PI / 5);
          var dDist = drawR * (0.94 + (di % 2) * 0.07);
          var dRad = Math.max(4.5, drawR * (0.085 + (di % 3) * 0.015));
          ctx.beginPath();
          ctx.arc(Math.cos(da) * dDist, Math.sin(da) * dDist, dRad, 0, TWO_PI);
          ctx.fill();
        }

        // 暗绿毒芯微脉动圆核
        ctx.fillStyle = 'rgba(74, 222, 128, ' + (0.16 + pulse * 0.08).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(0, 0, drawR * (0.34 + pulse * 0.04), 0, TWO_PI);
        ctx.fill();

        // 高亮腐蚀双层边缘环（暗紫底衬 + 亮紫高光 + 酸绿旋转腐蚀虚线内环）
        ctx.strokeStyle = 'rgba(46, 16, 101, 0.66)';
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.arc(0, 0, drawR, 0, TWO_PI);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(192, 132, 252, ' + (0.76 + pulse * 0.18).toFixed(2) + ')';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.arc(0, 0, drawR - 1, 0, TWO_PI);
        ctx.stroke();

        ctx.save();
        ctx.rotate(-t * 0.38 + seed * 0.25);
        ctx.strokeStyle = 'rgba(74, 222, 128, ' + (0.56 + pulse * 0.18).toFixed(2) + ')';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([10, 9]);
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(12, drawR - 7), 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // 粘稠沸腾毒液气泡（5 颗）
        for (var si = 0; si < 5; si++) {
          var sProg = (t * 0.54 + si * 0.21 + seed * 0.19) % 1;
          var sAng = seed * 1.1 + si * 1.257;
          var sDist = drawR * (0.16 + ((si * 37) % 60) * 0.01);
          var sx = Math.cos(sAng) * sDist;
          var sy = Math.sin(sAng) * sDist;
          var sr = (3.8 + (si % 3) * 2.0) * Math.sin(sProg * Math.PI);
          if (sr < 0.8) continue;
          var sAlpha = Math.sin(sProg * Math.PI) * 0.85;
          ctx.fillStyle = si % 2 === 0
            ? 'rgba(88, 28, 135, ' + (sAlpha * 0.78).toFixed(2) + ')'
            : 'rgba(20, 83, 45, ' + (sAlpha * 0.82).toFixed(2) + ')';
          ctx.strokeStyle = si % 2 === 0
            ? 'rgba(216, 180, 254, ' + sAlpha.toFixed(2) + ')'
            : 'rgba(134, 239, 172, ' + sAlpha.toFixed(2) + ')';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, TWO_PI);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(236, 253, 245, ' + (sAlpha * 0.88).toFixed(2) + ')';
          ctx.beginPath();
          ctx.arc(sx - sr * 0.3, sy - sr * 0.32, Math.max(1, sr * 0.25), 0, TWO_PI);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  function drawNaichongPoisonClouds(ctx, camX, camY, viewW, viewH, time) {
    var E = global.NaiwaEnemies;
    var clouds = (E && typeof E.getNaichongPoisonClouds === 'function') ? E.getNaichongPoisonClouds() : null;
    if (!clouds || !clouds.length) return;

    var t = (typeof time === 'number' && isFinite(time)) ? time : 0;
    var pad = 80;
    var cull = (camX != null && camY != null && viewW != null && viewH != null);
    var minX = cull ? (camX - pad) : -Infinity;
    var maxX = cull ? (camX + viewW + pad) : Infinity;
    var minY = cull ? (camY - pad) : -Infinity;
    var maxY = cull ? (camY + viewH + pad) : Infinity;

    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      if (!c || typeof c.x !== 'number' || typeof c.y !== 'number') continue;
      var r = Math.max(24, c.radius || 84);
      if (c.x + r < minX || c.x - r > maxX || c.y + r < minY || c.y - r > maxY) continue;

      var maxT = Math.max(0.05, c.maxTimer || 0.85);
      var rem = Math.max(0, typeof c.timer === 'number' ? c.timer : maxT * 0.5);
      var prog = Math.max(0, Math.min(1, 1 - rem / maxT));
      var fade = Math.max(0, Math.min(1, (1 - prog) * 1.25));
      var curR = r * (0.32 + 0.68 * easeOutCubic(Math.min(1, prog * 1.45)));
      var lethal = !!c.lethal;
      var seed = (c.x * 0.017 + c.y * 0.011) + i * 1.1;

      ctx.save();
      ctx.translate(c.x, c.y);

      // 1) 半透明扩散毒雾体
      var cg = ctx.createRadialGradient(0, 0, curR * 0.1, 0, 0, curR);
      if (lethal) {
        cg.addColorStop(0, 'rgba(244, 63, 94, ' + (0.42 * fade).toFixed(3) + ')');
        cg.addColorStop(0.55, 'rgba(126, 34, 206, ' + (0.30 * fade).toFixed(3) + ')');
        cg.addColorStop(1, 'rgba(59, 7, 100, 0)');
      } else {
        cg.addColorStop(0, 'rgba(134, 239, 172, ' + (0.38 * fade).toFixed(3) + ')');
        cg.addColorStop(0.55, 'rgba(74, 222, 128, ' + (0.24 * fade).toFixed(3) + ')');
        cg.addColorStop(1, 'rgba(192, 132, 252, 0)');
      }
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, TWO_PI);
      ctx.fill();

      // 2) 外扩毒气冲击环 + 内层虚线震荡环
      ctx.strokeStyle = lethal
        ? 'rgba(244, 63, 94, ' + (0.90 * fade).toFixed(3) + ')'
        : 'rgba(74, 222, 128, ' + (0.86 * fade).toFixed(3) + ')';
      ctx.lineWidth = (lethal ? 4.2 : 3.2) * (1 - prog * 0.45);
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, TWO_PI);
      ctx.stroke();

      ctx.strokeStyle = lethal
        ? 'rgba(216, 180, 254, ' + (0.72 * fade).toFixed(3) + ')'
        : 'rgba(192, 132, 252, ' + (0.68 * fade).toFixed(3) + ')';
      ctx.lineWidth = 2.0 * (1 - prog * 0.4);
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, curR * 0.72, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);

      // 3) 瞬爆飞散毒泡（7 颗）
      for (var bi = 0; bi < 7; bi++) {
        var ang = seed + bi * (TWO_PI / 7) + prog * 0.35;
        var dist = r * (0.24 + prog * (0.58 + (bi % 3) * 0.11));
        var bx = Math.cos(ang) * dist;
        var by = Math.sin(ang) * dist - prog * 10;
        var br = (4.8 + (bi % 3) * 1.9) * (1 - prog * 0.55);
        if (br < 0.8) continue;
        ctx.fillStyle = lethal
          ? (bi % 2 === 0 ? 'rgba(244, 63, 94, ' + (0.75 * fade).toFixed(2) + ')' : 'rgba(147, 51, 234, ' + (0.72 * fade).toFixed(2) + ')')
          : (bi % 2 === 0 ? 'rgba(74, 222, 128, ' + (0.75 * fade).toFixed(2) + ')' : 'rgba(192, 132, 252, ' + (0.68 * fade).toFixed(2) + ')');
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.75 * fade).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(bx - br * 0.28, by - br * 0.28, Math.max(0.9, br * 0.28), 0, TWO_PI);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawNaichongPoisonOrbs(ctx, camX, camY, viewW, viewH, time) {
    var E = global.NaiwaEnemies;
    var orbs = (E && typeof E.getNaichongPoisonOrbs === 'function') ? E.getNaichongPoisonOrbs() : null;
    if (!orbs || !orbs.length) return;

    var t = (typeof time === 'number' && isFinite(time)) ? time : 0;
    var pad = 110;
    var cull = (camX != null && camY != null && viewW != null && viewH != null);
    var minX = cull ? (camX - pad) : -Infinity;
    var maxX = cull ? (camX + viewW + pad) : Infinity;
    var minY = cull ? (camY - pad) : -Infinity;
    var maxY = cull ? (camY + viewH + pad) : Infinity;

    for (var i = 0; i < orbs.length; i++) {
      var orb = orbs[i];
      if (!orb || typeof orb.x !== 'number' || typeof orb.y !== 'number') continue;
      var r = Math.max(10, orb.radius || 18);
      if (orb.x + r < minX || orb.x - r > maxX || orb.y + r < minY || orb.y - r > maxY) continue;

      var hpRatio = (typeof orb.hpRatio === 'number' && isFinite(orb.hpRatio)) ? orb.hpRatio : 0;
      var tier = hpRatio >= 0.95 ? 2 : (hpRatio >= 0.45 ? 1 : 0);
      var vx = orb.vx || 0;
      var vy = orb.vy || 0;
      var hasVel = (vx * vx + vy * vy > 4);
      var backAng = hasVel ? (Math.atan2(vy, vx) + Math.PI) : (t * 2.2 + i);
      var pulse = 0.5 + 0.5 * Math.sin(t * (tier === 2 ? 22 : tier === 1 ? 10 : 7) + i * 1.3);

      ctx.save();
      ctx.translate(orb.x, orb.y);

      // 1) 气泡拖尾（沿速度反方向拉出 5 颗渐隐毒泡）
      var cosB = Math.cos(backAng);
      var sinB = Math.sin(backAng);
      var perpX = -sinB;
      var perpY = cosB;
      for (var ti = 1; ti <= 5; ti++) {
        var frac = ti / 5;
        var dist = r * (0.78 + frac * 1.95);
        var wobble = Math.sin(t * 11 + i * 1.9 + ti * 1.4) * (r * 0.24 * frac);
        var tx = cosB * dist + perpX * wobble;
        var ty = sinB * dist + perpY * wobble;
        var tr = Math.max(2.2, r * (0.34 - frac * 0.20));
        var tAlpha = (1 - frac * 0.78) * 0.78;
        if (tier === 2) {
          ctx.fillStyle = ti % 2 === 0
            ? 'rgba(59, 7, 100, ' + tAlpha.toFixed(2) + ')'
            : 'rgba(244, 63, 94, ' + tAlpha.toFixed(2) + ')';
        } else if (tier === 1) {
          ctx.fillStyle = ti % 2 === 0
            ? 'rgba(233, 213, 255, ' + tAlpha.toFixed(2) + ')'
            : 'rgba(192, 132, 252, ' + tAlpha.toFixed(2) + ')';
        } else {
          ctx.fillStyle = ti % 2 === 0
            ? 'rgba(187, 247, 208, ' + tAlpha.toFixed(2) + ')'
            : 'rgba(74, 222, 128, ' + tAlpha.toFixed(2) + ')';
        }
        ctx.beginPath();
        ctx.arc(tx, ty, tr, 0, TWO_PI);
        ctx.fill();
      }

      // 2) 外层发光毒晕（多层径向渐变替代阴影模糊）
      var haloR = r * (tier === 2 ? 1.95 + pulse * 0.22 : tier === 1 ? 1.72 + pulse * 0.16 : 1.55);
      var hg = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, haloR);
      if (tier === 2) {
        hg.addColorStop(0, 'rgba(244, 63, 94, ' + (0.48 + pulse * 0.22).toFixed(2) + ')');
        hg.addColorStop(0.55, 'rgba(59, 7, 100, ' + (0.42 + pulse * 0.14).toFixed(2) + ')');
        hg.addColorStop(1, 'rgba(59, 7, 100, 0)');
      } else if (tier === 1) {
        hg.addColorStop(0, 'rgba(192, 132, 252, ' + (0.42 + pulse * 0.16).toFixed(2) + ')');
        hg.addColorStop(0.6, 'rgba(147, 51, 234, 0.22)');
        hg.addColorStop(1, 'rgba(147, 51, 234, 0)');
      } else {
        hg.addColorStop(0, 'rgba(74, 222, 128, 0.36)');
        hg.addColorStop(0.6, 'rgba(34, 197, 94, 0.16)');
        hg.addColorStop(1, 'rgba(34, 197, 94, 0)');
      }
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, TWO_PI);
      ctx.fill();

      // 3) 脉冲警戒环（tier 1 剧毒亮紫警戒环 / tier 2 高频深渊红脉冲环）
      if (tier === 1) {
        var wR1 = r * (1.36 + pulse * 0.26);
        ctx.strokeStyle = 'rgba(216, 180, 254, ' + (0.45 + pulse * 0.45).toFixed(2) + ')';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, wR1, 0, TWO_PI);
        ctx.stroke();
      } else if (tier === 2) {
        var wR2 = r * (1.32 + pulse * 0.36);
        ctx.strokeStyle = 'rgba(244, 63, 94, ' + (0.62 + pulse * 0.36).toFixed(2) + ')';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(0, 0, wR2, 0, TWO_PI);
        ctx.stroke();

        var shockProg = (t * 2.4 + i * 0.33) % 1;
        ctx.strokeStyle = 'rgba(251, 113, 133, ' + ((1 - shockProg) * 0.78).toFixed(2) + ')';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, r * (1.15 + shockProg * 0.95), 0, TWO_PI);
        ctx.stroke();
      }

      // 4) 多层渐变发光毒气球主体
      var og = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.1, 0, 0, r);
      if (tier === 2) {
        og.addColorStop(0, '#FFE4E6');
        og.addColorStop(0.28, '#F43F5E');
        og.addColorStop(0.68, '#581C87');
        og.addColorStop(1, '#3B0764');
      } else if (tier === 1) {
        og.addColorStop(0, '#FAF5FF');
        og.addColorStop(0.38, '#C084FC');
        og.addColorStop(0.78, '#9333EA');
        og.addColorStop(1, '#581C87');
      } else {
        og.addColorStop(0, '#ECFDF5');
        og.addColorStop(0.38, '#4ADE80');
        og.addColorStop(0.78, '#16A34A');
        og.addColorStop(1, '#14532D');
      }
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();

      // 深渊核爆球暗核裂纹光斑
      if (tier === 2) {
        ctx.fillStyle = 'rgba(59, 7, 100, 0.72)';
        ctx.beginPath();
        ctx.arc(r * 0.08, r * 0.08, r * 0.42, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 228, 230, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.56, t * 5, t * 5 + 1.5);
        ctx.stroke();
      }

      // 球体柔润高光
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.30, -r * 0.32, r * 0.26, r * 0.14, -0.55, 0, TWO_PI);
      ctx.fill();

      // 5) 旋转外毒环 + 3 颗环绕毒珠
      ctx.save();
      ctx.rotate(t * (tier === 2 ? 6.2 : tier === 1 ? 4.4 : 3.2) + i);
      ctx.strokeStyle = tier === 2 ? '#F43F5E' : (tier === 1 ? '#C084FC' : '#4ADE80');
      ctx.lineWidth = tier === 2 ? 2.4 : 2.0;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.24, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);

      for (var oi = 0; oi < 3; oi++) {
        var oa = oi * (TWO_PI / 3);
        ctx.fillStyle = tier === 2 ? '#FFE4E6' : (tier === 1 ? '#F3E8FF' : '#DCFCE7');
        ctx.beginPath();
        ctx.arc(Math.cos(oa) * r * 1.24, Math.sin(oa) * r * 1.24, tier === 2 ? 2.8 : 2.2, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();

      // 6) 秒杀期紧凑小标「☠️秒杀」
      if (tier === 2) {
        var tagY = -r - 16;
        ctx.font = '900 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(42, 6, 24, 0.90)';
        ctx.strokeStyle = '#F43F5E';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-24, tagY - 7.5, 48, 15, 7.5);
        else ctx.rect(-24, tagY - 7.5, 48, 15);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFE4E6';
        ctx.fillText('☠️秒杀', 0, tagY + 0.5);
      }

      ctx.restore();
    }
  }

  function drawNaichongHazards(ctx, hazards, camX, camY, viewW, viewH, time) {
    // 0) 3 分钟永久毒屁 / 腐蚀毒液地面封锁区（最底层地面渲染，绝不遮挡角色与预警）
    drawBossHazardPuddles(ctx, camX, camY, viewW, viewH, time);

    if (!hazards) return;
    var pad = 120;
    var cull = (camX != null && camY != null && viewW != null && viewH != null);
    var minX = cull ? (camX - pad) : -Infinity;
    var maxX = cull ? (camX + viewW + pad) : Infinity;
    var minY = cull ? (camY - pad) : -Infinity;
    var maxY = cull ? (camY + viewH + pad) : Infinity;
    var i;

    // 1) 钻地翻土轨迹
    var trails = hazards.burrowTrails || [];
    for (i = 0; i < trails.length; i++) {
      var tr = trails[i];
      if (!tr) continue;
      if (tr.x + 80 < minX || tr.x - 80 > maxX || tr.y + 80 < minY || tr.y - 80 > maxY) continue;
      drawBurrowTrail(ctx, tr, time);
    }

    // 2) 奶丝粘液网
    var webs = hazards.milkWebs || [];
    for (i = 0; i < webs.length; i++) {
      var w = webs[i];
      if (!w) continue;
      var wr = (w.radius || 96) + 20;
      if (w.x + wr < minX || w.x - wr > maxX || w.y + wr < minY || w.y - wr > maxY) continue;
      drawMilkWeb(ctx, w, time);
    }

    // 3) 触角乱流漩涡
    var vortices = hazards.chaosVortices || [];
    for (i = 0; i < vortices.length; i++) {
      var v = vortices[i];
      if (!v) continue;
      var vr = (v.radius || 265) + 20;
      if (v.x + vr < minX || v.x - vr > maxX || v.y + vr < minY || v.y - vr > maxY) continue;
      drawChaosVortex(ctx, v, time);
    }

    // 4) 蜕壳延迟地雷 & 十字爆裂光束
    var mines = hazards.moltMines || [];
    for (i = 0; i < mines.length; i++) {
      var m = mines[i];
      if (!m) continue;
      var mr = (m.crossLength || 240);
      if (m.x + mr < minX || m.x - mr > maxX || m.y + mr < minY || m.y - mr > maxY) continue;
      drawMoltMine(ctx, m, time);
    }

    var blasts = hazards.moltCrossBlasts || [];
    for (i = 0; i < blasts.length; i++) {
      var bl = blasts[i];
      if (!bl) continue;
      var br = (bl.crossLength || 240);
      if (bl.x + br < minX || bl.x - br > maxX || bl.y + br < minY || bl.y - br > maxY) continue;
      drawMoltCrossBlast(ctx, bl, time);
    }

    // 5) 十二足踏地波（若独立数组传入）
    var stomps = hazards.stompWaves || [];
    for (i = 0; i < stomps.length; i++) {
      var sw = stomps[i];
      if (!sw) continue;
      var sr = (sw.maxRadius || 160) + 20;
      if (sw.x + sr < minX || sw.x - sr > maxX || sw.y + sr < minY || sw.y - sr > maxY) continue;
      drawStompWave(ctx, sw, time);
    }

    // 6) 绝境缩圈·毒牙合围（shrinkingCages：亮紫黄毒牙光球环 + 2 个绿青微光逃生缺口）
    var cages = hazards.shrinkingCages || hazards.fangCages || [];
    for (i = 0; i < cages.length; i++) {
      var cg = cages[i];
      if (!cg) continue;
      var cr = (cg.radius || cg.currentRadius || cg.startRadius || 430) + 60;
      if (cg.x + cr < minX || cg.x - cr > maxX || cg.y + cr < minY || cg.y - cr > maxY) continue;
      drawShrinkingCage(ctx, cg, time);
    }
  }

  var lastSheepMirrorsFrameTime = -1;

  function drawSheepPhantomSilhouette(ctx, r, highPower, alpha, time) {
    var bodyCol = highPower ? 'rgba(254, 240, 138, ' : 'rgba(207, 250, 254, ';
    var edgeCol = highPower ? 'rgba(251, 113, 133, ' : 'rgba(103, 232, 249, ';
    var hornMain = highPower ? 'rgba(250, 204, 21, ' : 'rgba(253, 224, 71, ';
    var hornDark = highPower ? 'rgba(217, 119, 6, ' : 'rgba(56, 189, 248, ';

    ctx.save();
    // 柔光外晕（径向渐变替代 shadowBlur）
    var auraG = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.48);
    auraG.addColorStop(0, bodyCol + (alpha * 0.42).toFixed(3) + ')');
    auraG.addColorStop(0.62, edgeCol + (alpha * 0.26).toFixed(3) + ')');
    auraG.addColorStop(1, edgeCol + '0)');
    ctx.fillStyle = auraG;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.48, 0, TWO_PI);
    ctx.fill();

    // 蓬松云朵绒身（6 团云朵圆弧叠加）
    var puffs = [
      { x: -r * 0.42, y: r * 0.08, rad: r * 0.34 },
      { x: -r * 0.12, y: r * 0.34, rad: r * 0.32 },
      { x: r * 0.26, y: r * 0.26, rad: r * 0.30 },
      { x: r * 0.24, y: -r * 0.26, rad: r * 0.30 },
      { x: -r * 0.14, y: -r * 0.34, rad: r * 0.32 },
      { x: -r * 0.04, y: 0, rad: r * 0.44 }
    ];
    ctx.fillStyle = bodyCol + (alpha * 0.78).toFixed(3) + ')';
    ctx.strokeStyle = edgeCol + (alpha * 0.92).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.6, r * 0.055);
    for (var pi = 0; pi < puffs.length; pi++) {
      ctx.beginPath();
      ctx.arc(puffs[pi].x, puffs[pi].y, puffs[pi].rad, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    }

    // 朝前头部（沿局部 +X 方向冲锋）
    var hx = r * 0.44;
    var hy = 0;
    ctx.fillStyle = bodyCol + (alpha * 0.90).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(hx, hy, r * 0.36, r * 0.32, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // 卷曲鎏金大羊角（对称向后外展再前卷）
    ctx.lineCap = 'round';
    for (var s = -1; s <= 1; s += 2) {
      ctx.strokeStyle = hornDark + (alpha * 0.92).toFixed(3) + ')';
      ctx.lineWidth = Math.max(4.4, r * 0.16);
      ctx.beginPath();
      ctx.moveTo(hx - r * 0.05, hy + s * r * 0.22);
      ctx.bezierCurveTo(hx - r * 0.38, hy + s * r * 0.68, hx + r * 0.22, hy + s * r * 0.88, hx + r * 0.38, hy + s * r * 0.46);
      ctx.stroke();

      ctx.strokeStyle = hornMain + (alpha * 0.98).toFixed(3) + ')';
      ctx.lineWidth = Math.max(2.2, r * 0.08);
      ctx.stroke();
    }

    // 发光双眼
    var eyePulse = 0.82 + 0.18 * Math.sin((time || 0) * 16);
    ctx.fillStyle = 'rgba(255, 255, 255, ' + (alpha * eyePulse).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(hx + r * 0.16, hy - r * 0.11, Math.max(2.6, r * 0.088), 0, TWO_PI);
    ctx.arc(hx + r * 0.16, hy + r * 0.11, Math.max(2.6, r * 0.088), 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawNaiwaMirrorSilhouette(ctx, r, alpha, time, highPower, isDash) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    // 冲锋前倾缩放，增强高速飞扑张力
    var stretchX = isDash ? 1.14 : 1.02;
    var stretchY = isDash ? 0.90 : 0.98;
    ctx.scale(stretchX, stretchY);

    // 外部柔和金黄残影光晕（无 shadowBlur）
    var haloR = r * (isDash ? 1.48 : 1.32);
    var haloG = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, haloR);
    if (highPower) {
      haloG.addColorStop(0, 'rgba(255, 251, 235, 0.50)');
      haloG.addColorStop(0.52, 'rgba(250, 204, 21, 0.34)');
      haloG.addColorStop(1, 'rgba(245, 158, 11, 0)');
    } else {
      haloG.addColorStop(0, 'rgba(254, 249, 195, 0.44)');
      haloG.addColorStop(0.55, 'rgba(250, 204, 21, 0.28)');
      haloG.addColorStop(1, 'rgba(234, 179, 8, 0)');
    }
    ctx.fillStyle = haloG;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, TWO_PI);
    ctx.fill();

    // 大笑奶蛙招牌葫芦/圆梨轮廓（局部坐标系：+X 为冲锋前方，微前倾）
    ctx.save();
    ctx.rotate(isDash ? 0.22 : 0.08);
    var bodyG = ctx.createRadialGradient(-r * 0.16, -r * 0.34, r * 0.12, 0, 0, r * 1.12);
    bodyG.addColorStop(0, 'rgba(255, 251, 214, 0.92)');
    bodyG.addColorStop(0.48, 'rgba(253, 224, 71, 0.80)');
    bodyG.addColorStop(0.84, 'rgba(245, 158, 11, 0.68)');
    bodyG.addColorStop(1, 'rgba(217, 119, 6, 0.56)');

    // 简笔双短腿（冲锋后蹬姿态）
    ctx.fillStyle = 'rgba(217, 119, 6, 0.62)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, r * 0.82, r * 0.22, r * 0.12, -0.35, 0, TWO_PI);
    ctx.ellipse(r * 0.24, r * 0.84, r * 0.22, r * 0.12, 0.25, 0, TWO_PI);
    ctx.fill();

    // 主体大葫芦身形
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.94);
    ctx.bezierCurveTo(r * 0.42, -r * 0.94, r * 0.52, -r * 0.52, r * 0.62, -r * 0.28);
    ctx.bezierCurveTo(r * 0.96, -r * 0.02, r * 0.98, r * 0.56, r * 0.64, r * 0.78);
    ctx.bezierCurveTo(r * 0.30, r * 0.92, -r * 0.30, r * 0.92, -r * 0.64, r * 0.78);
    ctx.bezierCurveTo(-r * 0.98, r * 0.56, -r * 0.96, -r * 0.02, -r * 0.62, -r * 0.28);
    ctx.bezierCurveTo(-r * 0.52, -r * 0.52, -r * 0.42, -r * 0.94, 0, -r * 0.94);
    ctx.closePath();
    ctx.fill();

    // 双层半透明金边描边替代发光
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
    ctx.lineWidth = Math.max(3.2, r * 0.13);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 253, 232, 0.88)';
    ctx.lineWidth = Math.max(1.5, r * 0.055);
    ctx.stroke();

    // 淡金奶油大肚皮
    ctx.fillStyle = 'rgba(255, 253, 235, 0.52)';
    ctx.beginPath();
    ctx.ellipse(r * 0.08, r * 0.18, r * 0.50, r * 0.44, 0, 0, TWO_PI);
    ctx.fill();

    // 环抱捂肚/前扑双臂
    var armSwing = Math.sin((time || 0) * 16) * r * 0.05;
    drawRoundedCapsule(ctx, -r * 0.58, -r * 0.08, -r * 0.76, r * 0.22 + armSwing, r * 0.17, 'rgba(253, 224, 71, 0.78)');
    drawRoundedCapsule(ctx, r * 0.56, -r * 0.10, r * 0.82, r * 0.16 - armSwing, r * 0.17, 'rgba(253, 224, 71, 0.82)');

    // 招牌弯弯笑眼
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.90)';
    ctx.lineWidth = Math.max(2.0, r * 0.062);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.26, -r * 0.66);
    ctx.quadraticCurveTo(-r * 0.13, -r * 0.78, -r * 0.02, -r * 0.67);
    ctx.moveTo(r * 0.14, -r * 0.67);
    ctx.quadraticCurveTo(r * 0.26, -r * 0.78, r * 0.38, -r * 0.65);
    ctx.stroke();

    // 巨张狂笑大嘴 + 白牙 + 舌头
    var mOpen = isDash ? 1.15 : (0.94 + Math.sin((time || 0) * 14) * 0.10);
    var mW = r * 0.34;
    var mH = r * 0.28 * mOpen;
    var mX = r * 0.08;
    var mY = -r * 0.46;
    ctx.fillStyle = 'rgba(124, 24, 18, 0.88)';
    ctx.beginPath();
    ctx.moveTo(mX - mW, mY - mH * 0.32);
    ctx.quadraticCurveTo(mX, mY - mH * 0.78, mX + mW, mY - mH * 0.32);
    ctx.bezierCurveTo(mX + mW * 1.05, mY + mH * 0.84, mX - mW * 1.05, mY + mH * 0.84, mX - mW, mY - mH * 0.32);
    ctx.closePath();
    ctx.fill();

    // 上排白牙
    ctx.fillStyle = 'rgba(255, 253, 240, 0.92)';
    ctx.beginPath();
    ctx.moveTo(mX - mW * 0.78, mY - mH * 0.30);
    ctx.quadraticCurveTo(mX, mY - mH * 0.60, mX + mW * 0.78, mY - mH * 0.30);
    ctx.lineTo(mX + mW * 0.68, mY - mH * 0.04);
    ctx.quadraticCurveTo(mX, mY - mH * 0.20, mX - mW * 0.68, mY - mH * 0.04);
    ctx.closePath();
    ctx.fill();

    // 亮红金舌头
    ctx.fillStyle = 'rgba(248, 113, 113, 0.86)';
    ctx.beginPath();
    ctx.ellipse(mX, mY + mH * 0.42, mW * 0.52, mH * 0.25, 0, 0, TWO_PI);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  function drawSheepMirrors(ctx, timeOrMirrors, viewRectOrTime) {
    var explicitMirrors = Array.isArray(timeOrMirrors);
    var mirrors;
    var t;
    var viewRect;
    if (explicitMirrors) {
      mirrors = timeOrMirrors;
      t = (typeof viewRectOrTime === 'number' && isFinite(viewRectOrTime)) ? viewRectOrTime : 0;
      viewRect = null;
    } else {
      var E = global.NaiwaEnemies;
      mirrors = (E && typeof E.getSheepMirrors === 'function') ? E.getSheepMirrors() : null;
      t = (typeof timeOrMirrors === 'number' && isFinite(timeOrMirrors)) ? timeOrMirrors : 0;
      viewRect = viewRectOrTime || null;
    }
    if (!mirrors || !mirrors.length) return;
    if (!explicitMirrors) {
      if (lastSheepMirrorsFrameTime === t) return;
      lastSheepMirrorsFrameTime = t;
    }

    var hasView = !!(viewRect && viewRect.w > 0 && viewRect.h > 0);
    var pad = 960;
    var minX = hasView ? (viewRect.x - pad) : -Infinity;
    var maxX = hasView ? (viewRect.x + viewRect.w + pad) : Infinity;
    var minY = hasView ? (viewRect.y - pad) : -Infinity;
    var maxY = hasView ? (viewRect.y + viewRect.h + pad) : Infinity;

    for (var i = 0; i < mirrors.length; i++) {
      var m = mirrors[i];
      if (!m || typeof m.x !== 'number' || typeof m.y !== 'number') continue;
      if (m.x < minX || m.x > maxX || m.y < minY || m.y > maxY) continue;

      var r = Math.max(20, m.radius || 30);
      var ang = m.angle || 0;
      var powerRatio = Math.max(0, Math.min(1, m.powerRatio != null ? m.powerRatio : 0));
      var highPower = powerRatio >= 0.45;
      var dashDist = m.maxDashDist || 860;
      var state = m.state || m.phase || 'windup';
      var isNaiwaMirror = (m.mirrorKind === 'naiwa_mirror');
      var flipUprightY = Math.cos(ang) < 0 ? -1 : 1;

      if (state === 'windup') {
        var prog = 0;
        if (typeof m.windupProgress === 'number') {
          prog = Math.max(0, Math.min(1, m.windupProgress));
        } else if (typeof m.windupTimer === 'number' && (m.windupDuration || m.maxWindup)) {
          prog = Math.max(0, Math.min(1, 1 - m.windupTimer / Math.max(0.05, m.windupDuration || m.maxWindup)));
        } else if (typeof m.timer === 'number' && m.duration) {
          prog = Math.max(0, Math.min(1, 1 - m.timer / Math.max(0.05, m.duration)));
        }
        var pulse = 0.78 + 0.22 * Math.sin(t * 22 + i);
        var laneW = r * (isNaiwaMirror ? 1.62 : 1.45);

        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(ang);

        // 1) 860px 半透明冲锋预警轨迹带 + 虚线中心轴
        var laneG = ctx.createLinearGradient(0, 0, dashDist, 0);
        if (isNaiwaMirror) {
          laneG.addColorStop(0, 'rgba(250, 204, 21, ' + (0.30 * pulse).toFixed(3) + ')');
          laneG.addColorStop(0.55, 'rgba(245, 158, 11, ' + (0.16 * pulse).toFixed(3) + ')');
          laneG.addColorStop(1, 'rgba(250, 204, 21, 0.02)');
        } else if (highPower) {
          laneG.addColorStop(0, 'rgba(251, 113, 133, ' + (0.28 * pulse).toFixed(3) + ')');
          laneG.addColorStop(0.55, 'rgba(253, 224, 71, ' + (0.16 * pulse).toFixed(3) + ')');
          laneG.addColorStop(1, 'rgba(251, 113, 133, 0.02)');
        } else {
          laneG.addColorStop(0, 'rgba(103, 232, 249, ' + (0.24 * pulse).toFixed(3) + ')');
          laneG.addColorStop(0.6, 'rgba(103, 232, 249, ' + (0.12 * pulse).toFixed(3) + ')');
          laneG.addColorStop(1, 'rgba(103, 232, 249, 0.02)');
        }
        ctx.fillStyle = laneG;
        ctx.fillRect(0, -laneW * 0.5, dashDist, laneW);

        ctx.strokeStyle = isNaiwaMirror
          ? ('rgba(254, 240, 138, ' + (0.86 * pulse).toFixed(3) + ')')
          : (highPower
            ? ('rgba(253, 224, 71, ' + (0.82 * pulse).toFixed(3) + ')')
            : ('rgba(103, 232, 249, ' + (0.78 * pulse).toFixed(3) + ')'));
        ctx.lineWidth = (isNaiwaMirror || highPower) ? 3.0 : 2.4;
        ctx.setLineDash([16, 12]);
        ctx.lineDashOffset = -t * 95;
        ctx.beginPath();
        ctx.moveTo(r * 0.6, 0);
        ctx.lineTo(dashDist, 0);
        ctx.stroke();
        ctx.setLineDash([]);

        // 两侧细警戒边线
        ctx.strokeStyle = isNaiwaMirror
          ? ('rgba(245, 158, 11, ' + (0.58 * pulse).toFixed(3) + ')')
          : (highPower
            ? ('rgba(251, 113, 133, ' + (0.52 * pulse).toFixed(3) + ')')
            : ('rgba(103, 232, 249, ' + (0.44 * pulse).toFixed(3) + ')'));
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -laneW * 0.5);
        ctx.lineTo(dashDist, -laneW * 0.5);
        ctx.moveTo(0, laneW * 0.5);
        ctx.lineTo(dashDist, laneW * 0.5);
        ctx.stroke();

        // 2) 脚下收缩蓄力环
        var shrinkR = r * (2.15 - prog * 1.15);
        ctx.strokeStyle = isNaiwaMirror
          ? ('rgba(245, 158, 11, ' + (0.42 + prog * 0.48).toFixed(3) + ')')
          : (highPower
            ? ('rgba(251, 113, 133, ' + (0.38 + prog * 0.48).toFixed(3) + ')')
            : ('rgba(103, 232, 249, ' + (0.36 + prog * 0.46).toFixed(3) + ')'));
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.arc(0, 0, shrinkR, 0, TWO_PI);
        ctx.stroke();

        ctx.strokeStyle = isNaiwaMirror
          ? 'rgba(255, 251, 214, 0.92)'
          : (highPower ? 'rgba(253, 224, 71, 0.90)' : 'rgba(224, 249, 255, 0.88)');
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, shrinkR, 0, TWO_PI);
        ctx.stroke();

        // 3) 幻影本体：镜像大笑奶蛙 vs 普通奶羊镜像
        var ghostAlpha = 0.35 + prog * 0.53;
        if (isNaiwaMirror) {
          ctx.save();
          ctx.scale(1, flipUprightY);
          drawNaiwaMirrorSilhouette(ctx, r * 1.04, ghostAlpha, t, highPower, false);
          ctx.restore();
        } else {
          drawSheepPhantomSilhouette(ctx, r, highPower, ghostAlpha, t);
        }
        ctx.restore();
      } else if (isNaiwaMirror) {
        // 镜像大笑奶蛙高速冲锋期：前后金黄残影拖尾 + 高速风压线 + 半透明金黄大笑奶蛙
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(ang);

        // 1) 后方 3 层递减透明度大笑奶蛙残影拖尾 + 金色风压拖痕
        ctx.lineCap = 'round';
        for (var ni = 3; ni >= 1; ni--) {
          var backOffset = -ni * r * 0.68;
          var trailAlpha = 0.44 - ni * 0.10;
          ctx.save();
          ctx.translate(backOffset, 0);
          ctx.scale(1, flipUprightY);
          drawNaiwaMirrorSilhouette(ctx, r * (1.02 - ni * 0.08), trailAlpha, t - ni * 0.05, highPower, true);
          ctx.restore();

          // 两侧高速风压线
          var wyOff = (ni === 2 ? 0 : (ni === 1 ? -1 : 1)) * r * 0.62;
          ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.62 - ni * 0.14).toFixed(3) + ')';
          ctx.lineWidth = Math.max(1.5, 3.6 - ni * 0.7);
          ctx.beginPath();
          ctx.moveTo(r * 0.65 - ni * r * 0.25, wyOff);
          ctx.lineTo(backOffset - r * 1.35, wyOff);
          ctx.stroke();
        }

        // 2) 前方超前残影微光（制造极速冲锋前后残影感）
        ctx.save();
        ctx.translate(r * 0.34, 0);
        ctx.scale(1, flipUprightY);
        drawNaiwaMirrorSilhouette(ctx, r * 0.96, 0.24, t + 0.04, highPower, true);
        ctx.restore();

        // 3) 主体半透明金黄大笑奶蛙
        ctx.save();
        ctx.scale(1, flipUprightY);
        drawNaiwaMirrorSilhouette(ctx, r * 1.08, 0.88, t, highPower, true);
        ctx.restore();

        // 4) 前方金白破风锥与高频风压弧线
        var nTipX = r * 2.18;
        var nBaseX = -r * 0.28;
        var nHalfH = r * 1.08;
        var nConeG = ctx.createLinearGradient(nTipX, 0, nBaseX, 0);
        nConeG.addColorStop(0, 'rgba(255, 253, 232, 0.86)');
        nConeG.addColorStop(0.38, 'rgba(253, 224, 71, 0.44)');
        nConeG.addColorStop(0.76, 'rgba(245, 158, 11, 0.18)');
        nConeG.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = nConeG;
        ctx.beginPath();
        ctx.moveTo(nTipX, 0);
        ctx.quadraticCurveTo(r * 0.72, -nHalfH * 0.94, nBaseX, -nHalfH);
        ctx.lineTo(nBaseX + r * 0.36, 0);
        ctx.lineTo(nBaseX, nHalfH);
        ctx.quadraticCurveTo(r * 0.72, nHalfH * 0.94, nTipX, 0);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 251, 214, 0.90)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(nBaseX + r * 0.22, -nHalfH * 0.84);
        ctx.quadraticCurveTo(r * 0.78, -nHalfH * 0.68, nTipX, 0);
        ctx.quadraticCurveTo(r * 0.78, nHalfH * 0.68, nBaseX + r * 0.22, nHalfH * 0.84);
        ctx.stroke();

        ctx.restore();
      } else {
        // dash：860px 高速冲锋期（3 层递减透明度速度残影弧 + 前方尖锐破风锥形光罩 + 亮眼冲锋剪影）
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(ang);

        // 1) 沿冲锋反方向 3 层递减透明度速度残影弧
        ctx.lineCap = 'round';
        for (var ai = 1; ai <= 3; ai++) {
          var aAlpha = 0.54 - ai * 0.14;
          var backX = -ai * r * 0.85;
          var arcR = r * (1.12 - ai * 0.14);
          ctx.strokeStyle = highPower
            ? ('rgba(251, 113, 133, ' + aAlpha.toFixed(3) + ')')
            : ('rgba(103, 232, 249, ' + aAlpha.toFixed(3) + ')');
          ctx.lineWidth = Math.max(2.2, 6.2 - ai * 1.4);
          ctx.beginPath();
          ctx.arc(backX, 0, arcR, Math.PI * 0.62, Math.PI * 1.38);
          ctx.stroke();

          // 伴随高速风线
          ctx.strokeStyle = highPower
            ? ('rgba(253, 224, 71, ' + (aAlpha * 0.85).toFixed(3) + ')')
            : ('rgba(224, 249, 255, ' + (aAlpha * 0.85).toFixed(3) + ')');
          ctx.lineWidth = 1.6;
          var wy = (ai - 2) * r * 0.42;
          ctx.beginPath();
          ctx.moveTo(backX + r * 0.3, wy);
          ctx.lineTo(backX - r * 1.35, wy);
          ctx.stroke();
        }

        // 2) 亮眼半透明青金/炽金绵羊冲锋剪影（面朝 m.angle 方向）
        drawSheepPhantomSilhouette(ctx, r * 1.04, highPower, 0.90, t);

        // 3) 前方尖锐破风锥形光罩
        var tipX = r * 2.15;
        var baseX = -r * 0.35;
        var halfH = r * 1.02;
        var coneG = ctx.createLinearGradient(tipX, 0, baseX, 0);
        if (highPower) {
          coneG.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
          coneG.addColorStop(0.32, 'rgba(253, 224, 71, 0.48)');
          coneG.addColorStop(0.72, 'rgba(251, 113, 133, 0.22)');
          coneG.addColorStop(1, 'rgba(251, 113, 133, 0)');
        } else {
          coneG.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
          coneG.addColorStop(0.35, 'rgba(103, 232, 249, 0.48)');
          coneG.addColorStop(0.75, 'rgba(56, 189, 248, 0.18)');
          coneG.addColorStop(1, 'rgba(56, 189, 248, 0)');
        }
        ctx.fillStyle = coneG;
        ctx.beginPath();
        ctx.moveTo(tipX, 0);
        ctx.quadraticCurveTo(r * 0.65, -halfH * 0.95, baseX, -halfH);
        ctx.lineTo(baseX + r * 0.32, 0);
        ctx.lineTo(baseX, halfH);
        ctx.quadraticCurveTo(r * 0.65, halfH * 0.95, tipX, 0);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = highPower ? 'rgba(254, 240, 138, 0.92)' : 'rgba(224, 249, 255, 0.92)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(baseX + r * 0.18, -halfH * 0.86);
        ctx.quadraticCurveTo(r * 0.72, -halfH * 0.72, tipX, 0);
        ctx.quadraticCurveTo(r * 0.72, halfH * 0.72, baseX + r * 0.18, halfH * 0.86);
        ctx.stroke();

        ctx.restore();
      }
    }
  }

  /* ========================================================================
     「小奶娃」专属 Canvas 2D 哑光软陶建模与合击笑波渲染
     - 严格参考 小奶娃.jpg：圆润胖葫芦身形、奶黄哑光软陶渐变、大圆黑眼+浅灰绿眼圈、
       温柔小嘴/蓄力张嘴笑、短胖小手与微八字焦糖金小脚，无金箍棒
     - 严禁使用 ctx.shadowBlur，发光效果均由径向渐变与多层半透明描边完成
     ======================================================================== */
  function traceLittleNaiwaBodyPath(ctx, r) {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.95);
    ctx.bezierCurveTo(r * 0.48, -r * 0.95, r * 0.64, -r * 0.64, r * 0.62, -r * 0.28);
    ctx.bezierCurveTo(r * 0.74, -r * 0.04, r * 0.84, r * 0.36, r * 0.66, r * 0.64);
    ctx.bezierCurveTo(r * 0.44, r * 0.84, -r * 0.44, r * 0.84, -r * 0.66, r * 0.64);
    ctx.bezierCurveTo(-r * 0.84, r * 0.36, -r * 0.74, -r * 0.04, -r * 0.62, -r * 0.28);
    ctx.bezierCurveTo(-r * 0.64, -r * 0.64, -r * 0.48, -r * 0.95, 0, -r * 0.95);
    ctx.closePath();
  }

  function drawLittleNaiwas(ctx, list, time) {
    if (!list || !list.length) return;
    var t = (typeof time === 'number' && isFinite(time)) ? time : 0;

    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item || typeof item.x !== 'number' || typeof item.y !== 'number') continue;

      var r = Math.max(10, item.radius || 22);
      var life = (typeof item.life === 'number' && isFinite(item.life)) ? item.life : 1;
      var maxLife = (typeof item.maxLife === 'number' && item.maxLife > 0) ? item.maxLife : Math.max(1, life);
      var facing = (item.facing === -1 || item.facing < 0) ? -1 : 1;
      var bouncePhase = (typeof item.bouncePhase === 'number' && isFinite(item.bouncePhase))
        ? item.bouncePhase
        : (t * 6.5 + i * 1.15);
      var waveCharge = Math.max(0, Math.min(1, Number(item.waveCharge) || 0));
      var empowered = !!item.empowered;
      var isFrenzied = !!item.isFrenzied;

      // 临近消散（life < 0.6）平滑淡出并轻微放大
      var fadeT = life < 0.6 ? Math.max(0, Math.min(1, life / 0.6)) : 1;
      if (fadeT <= 0.005) continue;
      var lifeRatio = Math.max(0, Math.min(1, life / maxLife));
      var vanishScale = life < 0.6 ? (1 + (1 - fadeT) * 0.28) : 1;

      // 蹦跳位移与弹性压缩拉伸
      var hopSin = Math.sin(bouncePhase);
      var hopWave = Math.abs(hopSin);
      var hopY = hopWave * r * 0.34;
      var stretchY = 0.90 + hopWave * 0.18 + waveCharge * 0.06;
      var squashX = 1 / Math.sqrt(stretchY);
      var tilt = hopSin * 0.075 * facing;

      ctx.save();
      ctx.globalAlpha = fadeT;
      ctx.translate(item.x, item.y);

      // 1) 贴地柔和阴影（随蹦跳高度缩放）
      drawGroundShadow(
        ctx,
        0,
        r * 0.96,
        r * (0.84 - hopWave * 0.16) * vanishScale,
        r * (0.30 - hopWave * 0.05) * vanishScale,
        0.30 * fadeT
      );

      // 2) empowered / isFrenzied 底层柔光光晕（无 shadowBlur）
      if (empowered || isFrenzied) {
        var auraPulse = 1 + Math.sin(t * 7.5 + i) * 0.07;
        var auraR = r * (isFrenzied ? 1.66 : 1.50) * vanishScale * auraPulse;
        var auraG = ctx.createRadialGradient(0, -hopY, r * 0.22, 0, -hopY, auraR);
        if (isFrenzied) {
          auraG.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
          auraG.addColorStop(0.54, 'rgba(244, 63, 94, 0.28)');
          auraG.addColorStop(1, 'rgba(244, 63, 94, 0)');
        } else {
          auraG.addColorStop(0, 'rgba(255, 251, 214, 0.42)');
          auraG.addColorStop(0.56, 'rgba(250, 204, 21, 0.26)');
          auraG.addColorStop(1, 'rgba(245, 158, 11, 0)');
        }
        ctx.fillStyle = auraG;
        ctx.beginPath();
        ctx.arc(0, -hopY, auraR, 0, TWO_PI);
        ctx.fill();
      }

      // 3) 小奶娃主体（弹性缩放 + 面向翻转）
      ctx.save();
      ctx.translate(0, -hopY);
      ctx.rotate(tilt);
      ctx.scale(facing * squashX * vanishScale, stretchY * vanishScale);

      // 若强化或狂暴，先在本体后方描出双层轮廓光晕
      if (empowered || isFrenzied) {
        traceLittleNaiwaBodyPath(ctx, r);
        ctx.strokeStyle = isFrenzied ? 'rgba(244, 63, 94, 0.42)' : 'rgba(245, 158, 11, 0.40)';
        ctx.lineWidth = Math.max(4.5, r * 0.24);
        ctx.stroke();
        ctx.strokeStyle = isFrenzied ? 'rgba(253, 224, 71, 0.78)' : 'rgba(254, 240, 138, 0.80)';
        ctx.lineWidth = Math.max(2.0, r * 0.10);
        ctx.stroke();
      }

      // 3a) 短胖焦糖金小腿与微八字小脚（严格对照参考图底部焦糖阴影色）
      var stepL = hopSin * r * 0.06;
      var stepR = -stepL;
      var footFill = clayGrad(ctx, 0, r * 0.78, r * 0.46, {
        hi: '#E8BC66', mid: '#D49E48', warm: '#C08A3C', deep: '#9F6D2A'
      });
      drawRoundedCapsule(ctx, -r * 0.28, r * 0.56, -r * 0.34, r * 0.86 + stepL, r * 0.17, footFill);
      drawRoundedCapsule(ctx, r * 0.28, r * 0.56, r * 0.34, r * 0.86 + stepR, r * 0.17, footFill);
      ctx.fillStyle = '#B88238';
      ctx.beginPath();
      ctx.ellipse(-r * 0.38, r * 0.90 + stepL, r * 0.21, r * 0.11, -0.14, 0, TWO_PI);
      ctx.ellipse(r * 0.38, r * 0.90 + stepR, r * 0.21, r * 0.11, 0.14, 0, TWO_PI);
      ctx.fill();

      // 3b) 短胖奶黄小手臂（自然微张，纯空手萌娃特征，严禁画金箍棒）
      var armFill = clayGrad(ctx, 0, r * 0.10, r * 0.52, {
        hi: '#F6E189', mid: '#E6BD5C', warm: '#D49F44', deep: '#BA8332'
      });
      var armLift = hopWave * r * 0.10 + waveCharge * r * 0.14;
      drawRoundedCapsule(ctx, -r * 0.56, -r * 0.02, -r * 0.84, r * 0.24 - armLift, r * 0.16, armFill);
      drawRoundedCapsule(ctx, r * 0.56, -r * 0.02, r * 0.84, r * 0.24 - armLift, r * 0.16, armFill);

      // 3c) 哑光奶黄软陶葫芦主躯干（精确取色自小奶娃.jpg）
      var bodyFill = clayGrad(ctx, -r * 0.06, -r * 0.26, r * 1.12, {
        hi: '#FCF59B', mid: '#F4DF82', warm: '#E5BE5C', deep: '#C99238'
      });
      traceLittleNaiwaBodyPath(ctx, r);
      ctx.fillStyle = bodyFill;
      ctx.fill();
      ctx.strokeStyle = 'rgba(156, 108, 38, 0.34)';
      ctx.lineWidth = Math.max(1.1, r * 0.045);
      ctx.stroke();

      // 3d) 肉嘟嘟下巴暖金过渡与柔和奶油肚皮
      ctx.fillStyle = 'rgba(216, 170, 86, 0.26)';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.06, r * 0.46, r * 0.16, 0, 0, TWO_PI);
      ctx.fill();

      ctx.save();
      ctx.globalAlpha = 0.50;
      ctx.fillStyle = bellyGrad(ctx, 0, r * 0.26, r * 0.54);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.28, r * 0.48, r * 0.36, 0, 0, TWO_PI);
      ctx.fill();
      ctx.restore();

      // 3e) 宽距大圆黑眼 + 柔绿奶圈（复用 drawNaiEye）
      var eyeY = -r * 0.44;
      var eyeX = r * 0.28;
      var eyeR = r * 0.148;
      drawNaiEye(ctx, -eyeX, eyeY, eyeR, 0.16, -0.04);
      drawNaiEye(ctx, eyeX, eyeY, eyeR, 0.16, -0.04);

      // 软萌淡桃腮红
      ctx.fillStyle = 'rgba(244, 158, 118, 0.28)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.42, -r * 0.28, r * 0.12, r * 0.075, -0.1, 0, TWO_PI);
      ctx.ellipse(r * 0.42, -r * 0.28, r * 0.12, r * 0.075, 0.1, 0, TWO_PI);
      ctx.fill();

      // 3f) 神态嘴部：蓄力时张嘴欢笑，常态温柔小笑
      if (waveCharge > 0.10) {
        var mouthR = r * (0.11 + waveCharge * 0.11);
        ctx.fillStyle = '#7A2E22';
        ctx.beginPath();
        ctx.ellipse(r * 0.03, -r * 0.22, mouthR * 1.15, mouthR * 0.92, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#F27D7D';
        ctx.beginPath();
        ctx.ellipse(r * 0.03, -r * 0.22 + mouthR * 0.32, mouthR * 0.62, mouthR * 0.36, 0, 0, TWO_PI);
        ctx.fill();
      } else {
        drawGentleSmile(ctx, r * 0.02, -r * 0.24, r * 0.22, r * 0.085, Math.max(1.3, r * 0.062));
      }

      // 3g) 头顶哑光软陶高光
      drawClayGloss(ctx, -r * 0.20, -r * 0.74, r * 0.22, r * 0.09, -0.35, 0.40);

      // 消散尾声淡淡的乳白升腾微粒（仅 lifeRatio 较低时）
      if (lifeRatio < 0.25) {
        ctx.fillStyle = 'rgba(255, 253, 232, ' + ((1 - fadeT) * 0.55).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(-r * 0.28, -r * (0.85 + (1 - fadeT) * 0.45), r * 0.08, 0, TWO_PI);
        ctx.arc(r * 0.24, -r * (0.78 + (1 - fadeT) * 0.55), r * 0.06, 0, TWO_PI);
        ctx.fill();
      }

      ctx.restore();

      // 4) 合击笑波蓄力金色光环（waveCharge > 0，位于身前/嘴部）
      if (waveCharge > 0) {
        var chargeX = facing * r * 0.34 * vanishScale;
        var chargeY = (-r * 0.22 - hopY) * vanishScale;
        var pulseC = 0.88 + 0.12 * Math.sin(t * 24 + i * 1.7);
        var coreR = r * (0.38 + waveCharge * 0.62) * vanishScale * pulseC;

        ctx.save();
        ctx.translate(chargeX, chargeY);

        // 明亮金色径向光核
        var cg = ctx.createRadialGradient(0, 0, coreR * 0.08, 0, 0, coreR);
        cg.addColorStop(0, 'rgba(255, 254, 240, ' + (0.55 + waveCharge * 0.40).toFixed(3) + ')');
        cg.addColorStop(0.42, 'rgba(253, 224, 71, ' + (0.42 + waveCharge * 0.38).toFixed(3) + ')');
        cg.addColorStop(0.78, 'rgba(245, 158, 11, ' + (0.18 + waveCharge * 0.24).toFixed(3) + ')');
        cg.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, coreR, 0, TWO_PI);
        ctx.fill();

        // 双层收缩蓄力金环
        var ring1 = coreR * (1.08 - (t * 2.4 % 0.45));
        ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.45 + waveCharge * 0.50).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.8, r * 0.09);
        ctx.beginPath();
        ctx.arc(0, 0, ring1, 0, TWO_PI);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 253, 232, ' + (0.55 + waveCharge * 0.42).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.2, r * 0.05);
        ctx.beginPath();
        ctx.arc(0, 0, coreR * 0.58, 0, TWO_PI);
        ctx.stroke();

        // 朝向身前的两道金色合击笑波弧纹
        var baseAng = facing < 0 ? Math.PI : 0;
        ctx.lineCap = 'round';
        for (var wi = 0; wi < 2; wi++) {
          var arcDist = coreR * (0.78 + wi * 0.36);
          ctx.strokeStyle = wi === 0
            ? ('rgba(255, 253, 235, ' + (0.62 + waveCharge * 0.35).toFixed(3) + ')')
            : ('rgba(250, 204, 21, ' + (0.46 + waveCharge * 0.38).toFixed(3) + ')');
          ctx.lineWidth = Math.max(1.5, (2.8 - wi * 0.8) * (0.7 + waveCharge * 0.5));
          ctx.beginPath();
          ctx.arc(0, 0, arcDist, baseAng - 0.68, baseAng + 0.68);
          ctx.stroke();
        }

        // 4 颗汇聚金芒星点
        ctx.fillStyle = 'rgba(255, 253, 224, ' + (0.65 + waveCharge * 0.32).toFixed(3) + ')';
        for (var si = 0; si < 4; si++) {
          var sAng = t * 5.2 + si * (TWO_PI / 4);
          var sDist = coreR * (0.55 + (1 - waveCharge) * 0.45);
          ctx.beginPath();
          ctx.arc(Math.cos(sAng) * sDist, Math.sin(sAng) * sDist, Math.max(1.5, r * 0.065), 0, TWO_PI);
          ctx.fill();
        }

        ctx.restore();
      }

      ctx.restore();
    }
  }

  function drawNaichongAirHazards(ctx, hazards, camX, camY, viewW, viewH, time) {
    if (hazards) {
      var beams = hazards.electricBeams || [];
      for (var i = 0; i < beams.length; i++) {
        if (beams[i]) drawElectricBeam(ctx, beams[i], time);
      }
    }
    // 命中瞬爆毒雾 + 半图追踪毒气弹
    drawNaichongPoisonClouds(ctx, camX, camY, viewW, viewH, time);
    drawNaichongPoisonOrbs(ctx, camX, camY, viewW, viewH, time);
    // 奶羊角盾镜像冲锋实体（敌方实体/弹幕层之上、HUD 之下）
    drawSheepMirrors(ctx, time, (camX != null && camY != null && viewW != null && viewH != null) ? { x: camX, y: camY, w: viewW, h: viewH } : null);
  }

  /* ------------------------------------------------------------------------
     顶部极简无框奶虫血条同步（复用右上角小地图正左侧 #finalBossBar）
     - 启用 phase-3 类自动隐藏 50% 中间竖杠，沿用无黑底厚框极简样式
     ------------------------------------------------------------------------ */
  function syncNaichongBossBar(boss) {
    if (typeof document === 'undefined') return;
    var bar = document.getElementById('finalBossBar');
    if (!bar) return;

    if (!boss || boss.dead) {
      if (naichongBarActive) {
        naichongBarActive = false;
        var E = global.NaiwaEnemies;
        var hasFinal = !!(E && typeof E.getFinalBoss === 'function' && E.getFinalBoss());
        if (!hasFinal) {
          bar.classList.add('hidden');
          bar.classList.remove('phase-3');
        }
      }
      return;
    }

    naichongBarActive = true;
    var hpPct = Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100));
    var isFrenzy = !!(boss.isFrenzy || boss.frenzy || hpPct <= 50);
    var emergeProg = boss.emergeProgress != null ? Math.max(0, Math.min(1, boss.emergeProgress)) : 1;

    bar.classList.remove('hidden', 'phase-2');
    bar.classList.add('phase-3');

    var nameEl = document.getElementById('finalBossName');
    var badgeEl = document.getElementById('finalBossPhaseBadge');
    var hpTextEl = document.getElementById('finalBossHpText');
    var hpFillEl = document.getElementById('finalBossHpFill');
    var hpDelEl = document.getElementById('finalBossHpDelayed');
    var rageWrap = document.getElementById('finalBossRageWrap');
    var rageFill = document.getElementById('finalBossRageFill');
    var rageLabel = document.getElementById('finalBossRageLabel');
    var triRow = document.getElementById('triBrotherRow');
    var midBar = document.getElementById('midBossBar');

    if (triRow) triRow.classList.add('hidden');
    if (midBar) midBar.classList.add('hidden');
    if (nameEl) nameEl.textContent = isFrenzy ? '🐛 禁忌狂乱：奶虫' : '🐛 禁忌终极 Boss：奶虫';
    if (badgeEl) {
      badgeEl.className = 'boss-phase-badge phase-2';
      badgeEl.textContent = isFrenzy ? '狂乱暴走 · 触角超载' : '禁忌降临 · 遮天巨虫';
    }
    if (hpFillEl) hpFillEl.style.width = hpPct.toFixed(1) + '%';
    if (hpDelEl) hpDelEl.style.width = hpPct.toFixed(1) + '%';
    if (hpTextEl) hpTextEl.textContent = Math.ceil(hpPct) + '%';

    if (rageWrap && rageFill && rageLabel) {
      rageWrap.classList.remove('locked');
      rageWrap.classList.toggle('crazy', isFrenzy);
      if (emergeProg < 1) {
        rageFill.style.width = Math.round(emergeProg * 100) + '%';
        rageLabel.textContent = '🕳️ 破土钻出中';
      } else {
        rageFill.style.width = isFrenzy ? '100%' : '65%';
        rageLabel.textContent = isFrenzy ? '⚡ 3~4技能狂乱并发' : '🐛 遮天巨虫禁忌压制';
      }
    }
  }

  /* ========================================================================
     10. 玩家技能与战斗粒子 / 飘字 / 屏幕边缘指示器
     ======================================================================== */
  function getTangyuanSprite() {
    if (tangyuanSpriteCanvas) return tangyuanSpriteCanvas;
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var gctx = c.getContext('2d');
    if (!gctx) return null;
    gctx.translate(32, 32);
    var tg = gctx.createRadialGradient(-7, -8, 3, 0, 0, 22);
    tg.addColorStop(0, '#FFFFFF');
    tg.addColorStop(0.65, '#FFFBEB');
    tg.addColorStop(1, '#FDE68A');
    gctx.fillStyle = tg;
    gctx.beginPath();
    gctx.arc(0, 0, 21, 0, TWO_PI);
    gctx.fill();
    // 软萌腮红与弯眼
    gctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
    gctx.beginPath();
    gctx.ellipse(-10, 4, 4.2, 2.4, 0, 0, TWO_PI);
    gctx.ellipse(10, 4, 4.2, 2.4, 0, 0, TWO_PI);
    gctx.fill();
    gctx.fillStyle = '#3A240B';
    gctx.beginPath();
    gctx.arc(-6, -2, 2.4, 0, TWO_PI);
    gctx.arc(6, -2, 2.4, 0, TWO_PI);
    gctx.fill();
    gctx.fillStyle = 'rgba(255,255,255,0.9)';
    gctx.beginPath();
    gctx.arc(-7, -3, 0.9, 0, TWO_PI);
    gctx.arc(5, -3, 0.9, 0, TWO_PI);
    gctx.fill();
    tangyuanSpriteCanvas = c;
    return c;
  }

  function getMochiSprite() {
    if (mochiSpriteCanvas) return mochiSpriteCanvas;
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var gctx = c.getContext('2d');
    if (!gctx) return null;
    gctx.translate(32, 32);
    var mg = gctx.createRadialGradient(-6, -8, 4, 0, 0, 26);
    mg.addColorStop(0, '#FFFFFF');
    mg.addColorStop(0.68, '#FEF9C3');
    mg.addColorStop(1, '#FDE047');
    gctx.fillStyle = mg;
    gctx.beginPath();
    if (gctx.roundRect) {
      gctx.roundRect(-22, -16, 44, 32, 11);
    } else {
      gctx.rect(-22, -16, 44, 32);
    }
    gctx.fill();
    // 两条微焦烤痕
    gctx.fillStyle = 'rgba(180, 83, 9, 0.55)';
    gctx.fillRect(-12, -14, 5, 28);
    gctx.fillRect(7, -14, 5, 28);
    // 可爱高光点
    gctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    gctx.beginPath();
    gctx.ellipse(-10, -8, 5, 2.6, -0.3, 0, TWO_PI);
    gctx.fill();
    mochiSpriteCanvas = c;
    return c;
  }

  function getCloudSprite() {
    if (cloudSpriteCanvas) return cloudSpriteCanvas;
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = 80;
    c.height = 52;
    var gctx = c.getContext('2d');
    if (!gctx) return null;
    gctx.translate(40, 28);
    var cg = gctx.createLinearGradient(0, -18, 0, 14);
    cg.addColorStop(0, '#E0F2FE');
    cg.addColorStop(1, '#64748B');
    gctx.fillStyle = cg;
    gctx.beginPath();
    gctx.arc(-16, 2, 12, 0, TWO_PI);
    gctx.arc(0, -4, 15, 0, TWO_PI);
    gctx.arc(16, 2, 12, 0, TWO_PI);
    gctx.fill();
    // 软萌鼓脸表情
    gctx.fillStyle = '#0F172A';
    gctx.beginPath();
    gctx.arc(-6, 1, 2.1, 0, TWO_PI);
    gctx.arc(6, 1, 2.1, 0, TWO_PI);
    gctx.fill();
    gctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
    gctx.beginPath();
    gctx.arc(-11, 5, 2.8, 0, TWO_PI);
    gctx.arc(11, 5, 2.8, 0, TWO_PI);
    gctx.fill();
    cloudSpriteCanvas = c;
    return c;
  }

  function drawTrueBattleVignette(ctx, viewW, viewH, time) {
    if (!trueBattleVignetteCanvas && typeof document !== 'undefined') {
      var tc = document.createElement('canvas');
      tc.width = 256;
      tc.height = 256;
      var tctx = tc.getContext('2d');
      if (tctx) {
        var tg = tctx.createRadialGradient(128, 128, 78, 128, 128, 148);
        tg.addColorStop(0, 'rgba(0, 0, 0, 0)');
        tg.addColorStop(0.72, 'rgba(180, 35, 24, 0.24)');
        tg.addColorStop(0.90, 'rgba(217, 119, 6, 0.42)');
        tg.addColorStop(1, 'rgba(153, 27, 27, 0.62)');
        tctx.fillStyle = tg;
        tctx.fillRect(0, 0, 256, 256);
        trueBattleVignetteCanvas = tc;
      }
    }
    if (!trueBattleVignetteCanvas) return;
    var pulse = 0.55 + Math.sin(time * 5.2) * 0.25;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.drawImage(trueBattleVignetteCanvas, 0, 0, viewW, viewH);
    ctx.restore();
  }

  function drawNaichongVignette(ctx, viewW, viewH, time) {
    if (!naichongVignetteCanvas && typeof document !== 'undefined') {
      var nc = document.createElement('canvas');
      nc.width = 256;
      nc.height = 256;
      var nctx = nc.getContext('2d');
      if (nctx) {
        var ng = nctx.createRadialGradient(128, 128, 72, 128, 128, 148);
        ng.addColorStop(0, 'rgba(0, 0, 0, 0)');
        ng.addColorStop(0.68, 'rgba(76, 29, 149, 0.24)');
        ng.addColorStop(0.88, 'rgba(161, 98, 7, 0.42)');
        ng.addColorStop(1, 'rgba(30, 10, 48, 0.68)');
        nctx.fillStyle = ng;
        nctx.fillRect(0, 0, 256, 256);
        naichongVignetteCanvas = nc;
      }
    }
    if (!naichongVignetteCanvas) return;
    var pulse = 0.56 + Math.sin((time || 0) * 4.8) * 0.24;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.drawImage(naichongVignetteCanvas, 0, 0, viewW, viewH);
    ctx.restore();
  }

  function drawPhase2Vignette(ctx, viewW, viewH, time, intensity) {
    if (!phase2VignetteCanvas && typeof document !== 'undefined') {
      var vc = document.createElement('canvas');
      vc.width = 256;
      vc.height = 256;
      var vctx = vc.getContext('2d');
      if (vctx) {
        var vg = vctx.createRadialGradient(128, 128, 56, 128, 128, 146);
        vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vg.addColorStop(0.58, 'rgba(136, 19, 55, 0.36)');
        vg.addColorStop(0.84, 'rgba(88, 28, 135, 0.72)');
        vg.addColorStop(1, 'rgba(69, 10, 10, 0.92)');
        vctx.fillStyle = vg;
        vctx.fillRect(0, 0, 256, 256);
        phase2VignetteCanvas = vc;
      }
    }
    if (!phase2VignetteCanvas) return;
    var pulse = 0.62 + Math.sin(time * 4.5) * 0.22;
    ctx.save();
    ctx.globalAlpha = Math.max(0.25, Math.min(0.95, (intensity || 1) * pulse));
    ctx.drawImage(phase2VignetteCanvas, 0, 0, viewW, viewH);
    ctx.restore();
  }

  function drawPlayerSkillEffects(ctx, player, skillState, time) {
    if (!skillState) return;

    // 1) 滚烫芝士泡 (flame_ring)：拉丝暖橘芝士熔岩环 + 起伏 Q 弹芝士泡泡
    if (skillState.flameRing && skillState.flameRing.active) {
      var fr = skillState.flameRing;
      ctx.save();
      ctx.translate(player.x, player.y);
      var fg = ctx.createRadialGradient(0, 0, fr.radius * 0.42, 0, 0, fr.radius);
      fg.addColorStop(0, 'rgba(253, 224, 71, 0)');
      fg.addColorStop(0.68, 'rgba(251, 146, 60, 0.22)');
      fg.addColorStop(0.92, 'rgba(245, 158, 11, 0.52)');
      fg.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, fr.radius, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = 'rgba(254, 240, 138, 0.82)';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([12, 10]);
      ctx.rotate(time * 2.1);
      ctx.beginPath();
      ctx.arc(0, 0, fr.radius - 3, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      // 环绕冒泡芝士点
      ctx.fillStyle = '#FEF08A';
      for (var fb = 0; fb < 6; fb++) {
        var bAng = (TWO_PI / 6) * fb + time * 1.4;
        var br = 4.2 + Math.sin(time * 8 + fb) * 1.8;
        ctx.beginPath();
        ctx.arc(Math.cos(bAng) * (fr.radius - 6), Math.sin(bAng) * (fr.radius - 6), Math.max(2, br), 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2) QQ 弹力珍珠 · 冰沙奶茶减速涡流 (blizzard)
    var blizzards = skillState.blizzards || [];
    for (var bi = 0; bi < blizzards.length; bi++) {
      var bz = blizzards[bi];
      var ba = Math.min(1, bz.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = ba;
      ctx.translate(bz.x, bz.y);
      var bg = ctx.createRadialGradient(0, 0, 8, 0, 0, bz.radius);
      bg.addColorStop(0, 'rgba(254, 243, 199, 0.48)');
      bg.addColorStop(0.65, 'rgba(217, 119, 6, 0.25)');
      bg.addColorStop(1, 'rgba(180, 83, 9, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, bz.radius, 0, TWO_PI);
      ctx.fill();

      ctx.rotate(time * 3.8 + bi);
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.78)';
      ctx.lineWidth = 2.4;
      for (var arm = 0; arm < 3; arm++) {
        ctx.rotate(TWO_PI / 3);
        ctx.beginPath();
        ctx.arc(0, 0, bz.radius * 0.54, 0, Math.PI * 0.72);
        ctx.stroke();
      }
      // 奶茶冰沙内浮游黑糖珍珠与小冰块
      ctx.fillStyle = '#451A03';
      ctx.beginPath();
      ctx.arc(bz.radius * 0.35, 0, 4.5, 0, TWO_PI);
      ctx.arc(-bz.radius * 0.25, bz.radius * 0.28, 4, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // 3) 护体小汤圆 (orbit_blade) — 软萌圆糯米球 + 奶油拖尾弧
    var blades = skillState.orbitBlades || [];
    var tySpr = getTangyuanSprite();
    for (var oi = 0; oi < blades.length; oi++) {
      var bl = blades[oi];
      ctx.save();
      // 奶油拖尾弧
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.42)';
      ctx.lineWidth = bl.size * 0.46;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(player.x, player.y, bl.orbitRadius, bl.angle - 0.58, bl.angle);
      ctx.stroke();

      ctx.translate(bl.x, bl.y);
      var sz = bl.size || 24;
      if (tySpr) {
        ctx.drawImage(tySpr, -sz * 0.78, -sz * 0.78, sz * 1.56, sz * 1.56);
      } else {
        ctx.fillStyle = '#FFFBEB';
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.55, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3.5) 巨无霸棒棒糖挥拍 (gale_slash) — 糖果色圆润扇面 + 星星碎屑
    var slashArcs = skillState.slashArcs || [];
    for (var si = 0; si < slashArcs.length; si++) {
      var sa = slashArcs[si];
      var maxT = Math.max(0.05, sa.maxTimer || 0.24);
      var prog = Math.max(0, Math.min(1, 1 - (sa.timer / maxT)));
      var fade = Math.pow(1 - prog, 1.35);
      var range = sa.range || 120;
      var arcRad = sa.arcRad || (Math.PI * 0.78);
      var halfArc = arcRad * 0.5;
      var sweepDir = sa.sweepDir === -1 ? -1 : 1;

      var leadFrac = Math.min(1, prog * 2.15);
      var trailFrac = Math.max(0, prog * 1.15 - 0.15);
      var aStart, aEnd;
      if (sweepDir > 0) {
        aStart = sa.angle - halfArc + trailFrac * arcRad;
        aEnd = sa.angle - halfArc + leadFrac * arcRad;
      } else {
        aEnd = sa.angle + halfArc - trailFrac * arcRad;
        aStart = sa.angle + halfArc - leadFrac * arcRad;
      }
      if (aEnd <= aStart + 0.02) continue;

      var innerR = range * (0.34 + prog * 0.18);
      var outerR = range * (0.94 + prog * 0.10);
      var midR = (innerR + outerR) * 0.52;

      ctx.save();
      ctx.translate(sa.x, sa.y);

      // (a) 糖果色圆润大扇面（草莓粉→柠檬黄→薄荷白）
      ctx.globalAlpha = fade * 0.48;
      var sg = ctx.createRadialGradient(0, 0, innerR * 0.82, 0, 0, outerR * 1.04);
      sg.addColorStop(0, 'rgba(255, 255, 255, 0)');
      sg.addColorStop(0.50, '#F472B6');
      sg.addColorStop(0.82, '#FDE047');
      sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, aStart, aEnd, false);
      ctx.arc(0, 0, innerR, aEnd, aStart, true);
      ctx.closePath();
      ctx.fill();

      // (b) 饱满圆角糖果挥拍弧刃
      var bladeSteps = 12;
      ctx.globalAlpha = fade * 0.92;
      ctx.fillStyle = sa.isFinisher ? '#FDE047' : '#F9A8D4';
      ctx.beginPath();
      for (var bs = 0; bs <= bladeSteps; bs++) {
        var f = bs / bladeSteps;
        var ang = aStart + (aEnd - aStart) * f;
        var taper = Math.sin(f * Math.PI);
        var radOut = outerR - (1 - taper) * (outerR - innerR) * 0.22;
        var ox = Math.cos(ang) * radOut;
        var oy = Math.sin(ang) * radOut;
        if (bs === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
      }
      for (var bs2 = bladeSteps; bs2 >= 0; bs2--) {
        var f2 = bs2 / bladeSteps;
        var ang2 = aStart + (aEnd - aStart) * f2;
        var taper2 = Math.sin(f2 * Math.PI);
        var thick = (outerR - innerR) * (sa.isFinisher ? 0.50 : 0.42) * Math.pow(taper2, 0.72);
        var radIn = Math.max(innerR * 0.7, outerR - thick);
        ctx.lineTo(Math.cos(ang2) * radIn, Math.sin(ang2) * radIn);
      }
      ctx.closePath();
      ctx.fill();

      // (c) 奶白高光糖霜弧线 + 前缘棒棒糖旋涡头
      ctx.globalAlpha = fade * 0.96;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = (sa.isFinisher ? 5.2 : 3.8) * (1 - prog * 0.42);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, outerR * 0.92, aStart + (aEnd - aStart) * 0.08, aEnd - (aEnd - aStart) * 0.04);
      ctx.stroke();

      var tipAng = sweepDir > 0 ? aEnd : aStart;
      var tipX = Math.cos(tipAng) * (midR * 1.15);
      var tipY = Math.sin(tipAng) * (midR * 1.15);
      ctx.fillStyle = '#EC4899';
      ctx.beginPath();
      ctx.arc(tipX, tipY, (sa.isFinisher ? 11 : 8.5) * (1 - prog * 0.3), 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#FFFDF5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tipX, tipY, (sa.isFinisher ? 6 : 4.5) * (1 - prog * 0.3), 0, Math.PI * 1.4);
      ctx.stroke();

      ctx.restore();
    }

    // 4) Q 弹爆打年糕 (boomerang) — 胖乎乎微焦烤年糕 + 弹性压扁形变
    var projs = skillState.projectiles || [];
    var mochiSpr = getMochiSprite();
    for (var pi = 0; pi < projs.length; pi++) {
      var p = projs[pi];
      if (p.kind !== 'boomerang') continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(time * 13 + pi);
      if (p.squashTimer > 0) {
        var sqM = Math.sin((p.squashTimer / 0.22) * Math.PI) * 0.32;
        ctx.scale(1 + sqM, 1 - sqM * 0.65);
      }
      var s = p.size || 22;
      if (mochiSpr) {
        ctx.drawImage(mochiSpr, -s * 0.95, -s * 0.95, s * 1.9, s * 1.9);
      } else {
        ctx.fillStyle = '#FEF9C3';
        ctx.fillRect(-s * 0.6, -s * 0.4, s * 1.2, s * 0.8);
      }
      ctx.restore();
    }

    // 5) 奶云小闪电 (thunder_strike) — Q 版小乌云 + 明黄可爱闪电
    var bolts = skillState.thunderBolts || [];
    var cloudSpr = getCloudSprite();
    for (var ti = 0; ti < bolts.length; ti++) {
      var bolt = bolts[ti];
      var bMax = bolt.maxTimer || 0.42;
      var alpha = Math.max(0, Math.min(1, bolt.timer / Math.max(0.1, bMax * 0.65)));
      ctx.save();
      ctx.globalAlpha = alpha;
      // 地面电流爆炸圈
      var tg = ctx.createRadialGradient(bolt.x, bolt.y, 4, bolt.x, bolt.y, bolt.radius);
      tg.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
      tg.addColorStop(0.55, 'rgba(250, 204, 21, 0.46)');
      tg.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(bolt.x, bolt.y, bolt.radius, 0, TWO_PI);
      ctx.fill();

      // 明黄卡通闪电柱（从 Q 版奶云劈下）
      var cloudY = bolt.y - 110;
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(bolt.x + 4, cloudY + 12);
      ctx.lineTo(bolt.x - 12, cloudY + 42);
      ctx.lineTo(bolt.x + 10, cloudY + 62);
      ctx.lineTo(bolt.x - 8, cloudY + 86);
      ctx.lineTo(bolt.x, bolt.y);
      ctx.stroke();

      ctx.strokeStyle = '#FFFDF5';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // 悬浮 Q 版小乌云
      if (cloudSpr) {
        ctx.drawImage(cloudSpr, bolt.x - 38, cloudY - 24, 76, 50);
      }
      ctx.restore();
    }
  }

  function drawParticle(ctx, p) {
    // 奶蛋死亡巨型爆炸冲击环（兼容 triggerNaidanDeathBlast 的普通 260px / 融合 520px 红橙 spawnRing）
    if (
      p.kind === 'ring' &&
      (p.isNaidanExplosion ||
        (p.maxRadius >= 240 && (p.color === '#EF4444' || p.color === '#F97316')))
    ) {
      drawNaidanExplosion(ctx, p);
      return;
    }

    var alpha = Math.max(0, Math.min(1, p.life / Math.max(0.01, p.maxLife)));
    var isAllyFx = !!(
      p.isAlly ||
      p.isAllyDounai ||
      p.team === 'ally' ||
      p.kind === 'ally_spark' ||
      p.color === '#38BDF8' ||
      p.color === '#7DD3FC' ||
      p.color === '#0EA5E9'
    );
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    if (p.kind === 'leaf') {
      ctx.rotate(p.rot || 0);
      ctx.fillStyle = p.color || '#65C449';
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size || 5, (p.size || 5) * 0.45, 0, 0, TWO_PI);
      ctx.fill();
    } else if (p.kind === 'eggshell' || p.kind === 'shell') {
      var sz = p.size || 6;
      ctx.rotate(p.rot || ((p.maxLife - p.life) * 9));
      ctx.fillStyle = p.color || '#FFFDE4';
      ctx.strokeStyle = '#B87424';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(sz * 0.82, sz * 0.2);
      ctx.lineTo(sz * 0.16, sz * 0.78);
      ctx.lineTo(-sz * 0.75, sz * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'ring') {
      var pr = p.radius || 20;
      if (isAllyFx) {
        // 盟友豆奶清亮天蓝/冰蓝双层友军光环（零 shadowBlur）
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.52)';
        ctx.lineWidth = (p.lineWidth || 3.5) + 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, pr, 0, TWO_PI);
        ctx.stroke();

        ctx.strokeStyle = '#7DD3FC';
        ctx.lineWidth = p.lineWidth || 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, pr, 0, TWO_PI);
        ctx.stroke();

        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(2, pr - 3), 0, TWO_PI);
        ctx.stroke();
      } else {
        ctx.strokeStyle = p.color || '#FFD447';
        ctx.lineWidth = p.lineWidth || 4;
        ctx.beginPath();
        ctx.arc(0, 0, pr, 0, TWO_PI);
        ctx.stroke();
      }
    } else if (isAllyFx) {
      // 盟友豆奶清亮天蓝粒子（外层冰蓝晕 + 亮白蓝芯）
      var asz = p.size || 3.8;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
      ctx.beginPath();
      ctx.arc(0, 0, asz * 1.65, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#BAE6FD';
      ctx.beginPath();
      ctx.arc(0, 0, asz, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, asz * 0.48, 0, TWO_PI);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color || '#FFF3B0';
      ctx.beginPath();
      ctx.arc(0, 0, p.size || 3.5, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFloatingText(ctx, ft) {
    var alpha = Math.max(0, Math.min(1, ft.life / Math.max(0.01, ft.maxLife * 0.45)));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = (ft.crit ? '900 18px ' : '800 14px ') + '"PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(12, 16, 12, 0.85)';
    ctx.fillText(ft.text, ft.x + 1.2, ft.y + 1.2);
    ctx.fillStyle = ft.color || '#FFFFFF';
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  /* ========================================================================
     11. 屏幕边缘方向指示器 & 右上角小地图专属标记叠加（奶蛙领地 + 急救血包）
     ======================================================================== */
  var minimapOverlayQueued = false;
  var minimapOverlayTime = 0;

  function drawMinimapSkull(mCtx, x, y) {
    mCtx.save();
    mCtx.translate(x, y);
    // 迷你骷髅颅骨与下颌
    mCtx.fillStyle = '#F5D0FE';
    mCtx.beginPath();
    mCtx.arc(0, -1.1, 3.3, 0, TWO_PI);
    mCtx.fill();
    mCtx.fillRect(-1.9, 1.3, 3.8, 2.2);

    // 暗红/紫黑描边
    mCtx.strokeStyle = '#581C87';
    mCtx.lineWidth = 0.8;
    mCtx.beginPath();
    mCtx.arc(0, -1.1, 3.3, 0, TWO_PI);
    mCtx.stroke();

    // 双黑眼窝与鼻孔
    mCtx.fillStyle = '#3B0764';
    mCtx.beginPath();
    mCtx.arc(-1.25, -1.1, 0.95, 0, TWO_PI);
    mCtx.arc(1.25, -1.1, 0.95, 0, TWO_PI);
    mCtx.fill();
    mCtx.fillRect(-0.4, 0.3, 0.8, 0.9);
    mCtx.restore();
  }

  function drawMinimapInsect(mCtx, x, y, pulse, isHead) {
    mCtx.save();
    mCtx.translate(x, y);
    var s = isHead ? 1.12 : 0.92;
    mCtx.scale(s, s);

    // 暗金脉冲底晕
    mCtx.fillStyle = isHead
      ? ('rgba(217, 119, 6, ' + (0.34 + (pulse || 0) * 0.28).toFixed(2) + ')')
      : ('rgba(161, 98, 7, ' + (0.28 + (pulse || 0) * 0.22).toFixed(2) + ')');
    mCtx.beginPath();
    mCtx.arc(0, 0, isHead ? 6.4 : 5.2, 0, TWO_PI);
    mCtx.fill();

    // 双外弯暗金触角
    mCtx.strokeStyle = '#F59E0B';
    mCtx.lineWidth = 1.1;
    mCtx.lineCap = 'round';
    mCtx.beginPath();
    mCtx.moveTo(-1.1, -2.5);
    mCtx.quadraticCurveTo(-2.8, -5.2, -4.2, -3.8);
    mCtx.moveTo(1.1, -2.5);
    mCtx.quadraticCurveTo(2.8, -5.2, 4.2, -3.8);
    mCtx.stroke();

    // 虫头与节段轮廓（暗金主体 + 深黑棕描边）
    mCtx.fillStyle = isHead ? '#FACC15' : '#D97706';
    mCtx.strokeStyle = '#3B1D08';
    mCtx.lineWidth = 0.9;
    mCtx.beginPath();
    mCtx.ellipse(0, 0.4, 3.2, 3.6, 0, 0, TWO_PI);
    mCtx.fill();
    mCtx.stroke();

    // 两颗微小亮绿/黑眼点
    mCtx.fillStyle = isHead ? '#14532D' : '#1E1008';
    mCtx.beginPath();
    mCtx.arc(-1.2, -0.5, 0.85, 0, TWO_PI);
    mCtx.arc(1.2, -0.5, 0.85, 0, TWO_PI);
    mCtx.fill();
    mCtx.restore();
  }

  function findActiveNaichong() {
    var E = global.NaiwaEnemies;
    if (!E) return null;
    if (typeof E.getNaichong === 'function') {
      var nc = E.getNaichong();
      if (nc && !nc.dead) return nc;
    }
    if (typeof E.getActiveBosses === 'function') {
      var list = E.getActiveBosses();
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        if (b && !b.dead && (b.bossCategory === 'naichong' || b.typeId === 'naichong')) {
          return b;
        }
      }
    }
    return null;
  }

  function drawMinimapExtras(mCtx, mw, mh, worldW, worldH, time) {
    if (!mCtx || mw <= 0 || mh <= 0) return;
    var W = global.NaiwaWorld;
    if (!W) return;

    var pulse = 0.5 + 0.5 * Math.sin((time || 0) * 4.2);

    // 1) 标出「大笑奶蛙领地」：仅在沉睡未唤醒时显示东北角固定沉睡 Boss 图标；
    //    一旦存在活跃的最终 Boss（一/二/三阶段）或领地已唤醒，立刻跳过绘制沉睡 Boss 图标（洞口开裂后仅保留东北巨洞暗金虫标）
    var E = global.NaiwaEnemies;
    var terr = W.getBossTerritory ? W.getBossTerritory() : null;
    var activeFinalBoss = E && E.getFinalBoss ? E.getFinalBoss() : null;
    var finalState = E && E.getFinalBossState ? E.getFinalBossState() : null;
    var eStats = E && E.getStats ? E.getStats() : null;
    var hasActiveFinal = !!(
      (activeFinalBoss && !activeFinalBoss.dead) ||
      (finalState && finalState.active) ||
      (E && E.isTrueBattleActive && E.isTrueBattleActive()) ||
      (eStats && eStats.finalBossSpawned && !eStats.finalBossDefeated)
    );
    var territoryAwakened = !!(
      (terr && terr.awakened) ||
      (W.isFinalBossSleeping && !W.isFinalBossSleeping())
    );
    var skipSleepingBossIcon = hasActiveFinal || territoryAwakened;

    var burrowObj = (typeof W.getNeBurrow === 'function')
      ? W.getNeBurrow()
      : (W.neBurrow || null);
    var burrowState = (typeof W.getNeBurrowState === 'function')
      ? W.getNeBurrowState()
      : ((burrowObj && burrowObj.state) || W.neBurrowState || 'closed');
    var burrowVisible = (burrowState === 'cracking' || burrowState === 'open');

    if (terr && (!skipSleepingBossIcon || burrowVisible)) {
      var tx = Math.max(8, Math.min(mw - 8, (terr.x / worldW) * mw));
      var ty = Math.max(8, Math.min(mh - 8, (terr.y / worldH) * mh));
      var tr = Math.max(9.5, (terr.radius / worldW) * mw);

      mCtx.save();
      // 领地紫红暗域底色
      mCtx.fillStyle = 'rgba(147, 51, 234, ' + (0.24 + pulse * 0.14) + ')';
      mCtx.beginPath();
      mCtx.arc(tx, ty, tr, 0, TWO_PI);
      mCtx.fill();

      // 外圈暗红/紫红双层警戒大圆环
      mCtx.strokeStyle = burrowVisible
        ? ('rgba(217, 119, 6, ' + (0.82 + pulse * 0.18) + ')')
        : ('rgba(192, 38, 211, ' + (0.78 + pulse * 0.22) + ')');
      mCtx.lineWidth = 2.0;
      mCtx.beginPath();
      mCtx.arc(tx, ty, tr, 0, TWO_PI);
      mCtx.stroke();

      mCtx.strokeStyle = 'rgba(220, 38, 38, ' + (0.55 + pulse * 0.35) + ')';
      mCtx.lineWidth = 1.2;
      mCtx.beginPath();
      mCtx.arc(tx, ty, tr + 2.2 + pulse * 1.4, 0, TWO_PI);
      mCtx.stroke();

      // 领地中心迷你骷髅图标（活跃最终 Boss / 领地已唤醒 / 洞口开裂后一律跳过）
      if (!skipSleepingBossIcon && !burrowVisible) {
        drawMinimapSkull(mCtx, tx, ty);
      }
      mCtx.restore();
    }

    // 1.5) 标出东北巨洞（cracking / open）：暗紫深坑 + 显眼暗金虫标
    if (burrowVisible) {
      var bwx = (burrowObj && burrowObj.x != null) ? burrowObj.x : ((terr && terr.bossX != null) ? terr.bossX : 4950);
      var bwy = (burrowObj && burrowObj.y != null) ? burrowObj.y : ((terr && terr.bossY != null) ? terr.bossY : 990);
      var bmx = Math.max(8, Math.min(mw - 8, (bwx / worldW) * mw));
      var bmy = Math.max(8, Math.min(mh - 8, (bwy / worldH) * mh));

      mCtx.save();
      mCtx.fillStyle = 'rgba(20, 6, 34, 0.85)';
      mCtx.strokeStyle = 'rgba(245, 158, 11, ' + (0.75 + pulse * 0.25) + ')';
      mCtx.lineWidth = 1.4;
      mCtx.beginPath();
      mCtx.arc(bmx, bmy, 5.4 + pulse * 0.9, 0, TWO_PI);
      mCtx.fill();
      mCtx.stroke();
      drawMinimapInsect(mCtx, bmx, bmy, pulse, false);
      mCtx.restore();
    }

    // 1.6) 标出隐藏禁忌 Boss「奶虫」身体轨迹与头部显眼暗金虫标
    var ncBoss = findActiveNaichong();
    if (ncBoss) {
      if (ncBoss.segments && ncBoss.segments.length > 1 && ncBoss.burrowState !== 'underground') {
        mCtx.save();
        mCtx.fillStyle = 'rgba(217, 119, 6, 0.82)';
        for (var nsi = ncBoss.segments.length - 1; nsi >= 1; nsi--) {
          var nseg = ncBoss.segments[nsi];
          if (!nseg) continue;
          var nsx = Math.max(4, Math.min(mw - 4, (nseg.x / worldW) * mw));
          var nsy = Math.max(4, Math.min(mh - 4, (nseg.y / worldH) * mh));
          mCtx.beginPath();
          mCtx.arc(nsx, nsy, Math.max(1.5, 2.8 - nsi * 0.22), 0, TWO_PI);
          mCtx.fill();
        }
        mCtx.restore();
      }
      var nhx = Math.max(6, Math.min(mw - 6, (ncBoss.x / worldW) * mw));
      var nhy = Math.max(6, Math.min(mh - 6, (ncBoss.y / worldH) * mh));
      drawMinimapInsect(mCtx, nhx, nhy, pulse, true);
    }

    // 2) 标出地图上随机刷新的急救血包：醒目浅绿十字
    var medkits = W.getActiveMedkits ? W.getActiveMedkits() : [];
    for (var mi = 0; mi < medkits.length; mi++) {
      var mk = medkits[mi];
      if (!mk || !mk.active) continue;
      var mx = Math.max(4, Math.min(mw - 4, (mk.x / worldW) * mw));
      var my = Math.max(4, Math.min(mh - 4, (mk.y / worldH) * mh));

      mCtx.save();
      // 柔和浅绿底晕
      mCtx.fillStyle = 'rgba(74, 222, 128, ' + (0.28 + pulse * 0.22) + ')';
      mCtx.beginPath();
      mCtx.arc(mx, my, 4.8, 0, TWO_PI);
      mCtx.fill();

      // 深绿底衬提升辨识度
      mCtx.fillStyle = '#064E3B';
      mCtx.fillRect(mx - 1.6, my - 3.9, 3.2, 7.8);
      mCtx.fillRect(mx - 3.9, my - 1.6, 7.8, 3.2);

      // 浅绿急救十字
      mCtx.fillStyle = '#86EFAC';
      mCtx.fillRect(mx - 1.0, my - 3.2, 2.0, 6.4);
      mCtx.fillRect(mx - 3.2, my - 1.0, 6.4, 2.0);
      mCtx.restore();
    }

    // 3) 标出未开启的铜/银/金宝箱：醒目带框宝箱小方块图标
    var chests = W.getActiveChests ? W.getActiveChests() : (W.getChests ? W.getChests() : []);
    for (var ci = 0; ci < chests.length; ci++) {
      var ch = chests[ci];
      if (!ch || ch.opened || ch.dead || ch.active === false) continue;
      var cx = Math.max(5, Math.min(mw - 5, (ch.x / worldW) * mw));
      var cy = Math.max(5, Math.min(mh - 5, (ch.y / worldH) * mh));
      var cTier = ch.tierId || (typeof ch.tier === 'string' ? ch.tier : (ch.tier && ch.tier.id)) || 'bronze';
      var fillC = cTier === 'gold' ? '#FACC15' : (cTier === 'silver' ? '#E2E8F0' : '#D97706');
      var strokeC = cTier === 'gold' ? '#713F12' : (cTier === 'silver' ? '#1E293B' : '#451A03');
      var haloC = cTier === 'gold'
        ? 'rgba(250, 204, 21, ' + (0.28 + pulse * 0.24) + ')'
        : (cTier === 'silver'
          ? 'rgba(226, 232, 240, ' + (0.24 + pulse * 0.20) + ')'
          : 'rgba(217, 119, 6, ' + (0.24 + pulse * 0.18) + ')');

      mCtx.save();
      // 底层微光晕便于扫图发现
      mCtx.fillStyle = haloC;
      mCtx.beginPath();
      mCtx.arc(cx, cy, 5.2, 0, TWO_PI);
      mCtx.fill();

      // 宝箱小方块本体
      mCtx.fillStyle = fillC;
      mCtx.strokeStyle = strokeC;
      mCtx.lineWidth = 1.15;
      mCtx.fillRect(cx - 3.3, cy - 2.6, 6.6, 5.2);
      mCtx.strokeRect(cx - 3.3, cy - 2.6, 6.6, 5.2);

      // 宝箱盖中缝线与中心亮扣
      mCtx.fillStyle = strokeC;
      mCtx.fillRect(cx - 3.0, cy - 0.5, 6.0, 1.0);
      mCtx.fillStyle = '#FFFFFF';
      mCtx.fillRect(cx - 0.9, cy - 1.1, 1.8, 2.2);
      mCtx.restore();
    }
  }

  function scheduleMinimapOverlay(time) {
    minimapOverlayTime = time || 0;
    if (minimapOverlayQueued) return;
    minimapOverlayQueued = true;
    var flush = function () {
      minimapOverlayQueued = false;
      if (!global.document) return;
      var mc = global.document.getElementById('minimapCanvas');
      if (!mc || !mc.getContext) return;
      var mCtx = mc.getContext('2d');
      if (!mCtx) return;

      var dpr = Math.min(2, global.devicePixelRatio || 1);
      var mw = mc.width / dpr;
      var mh = mc.height / dpr;
      if (mw <= 0 || mh <= 0) return;

      var W = global.NaiwaWorld;
      var dims = W && W.getDimensions ? W.getDimensions() : { width: 6000, height: 6000 };
      mCtx.save();
      mCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawMinimapExtras(mCtx, mw, mh, dims.width || 6000, dims.height || 6000, minimapOverlayTime);
      mCtx.restore();

      // 同步右上角极简无框奶虫血条（离屏、潜地或阵亡时也能精准更新/收起）
      syncNaichongBossBar(findActiveNaichong());
    };
    if (typeof global.queueMicrotask === 'function') {
      global.queueMicrotask(flush);
    } else if (typeof Promise === 'function') {
      Promise.resolve().then(flush);
    }
  }

  function drawNaichongPoisonOrbIndicators(ctx, camX, camY, viewW, viewH, time) {
    var E = global.NaiwaEnemies;
    var orbs = (E && typeof E.getNaichongPoisonOrbs === 'function') ? E.getNaichongPoisonOrbs() : null;
    if (!orbs || !orbs.length) return;

    var S = global.NaiwaSkills;
    var player = (S && typeof S.getPlayer === 'function') ? S.getPlayer() : null;
    var cx = viewW * 0.5;
    var cy = viewH * 0.5;
    var refX = (player && !player.dead && typeof player.x === 'number') ? player.x : (camX + cx);
    var refY = (player && !player.dead && typeof player.y === 'number') ? player.y : (camY + cy);
    var t = (typeof time === 'number' && isFinite(time)) ? time : 0;
    var padX = 28;
    var padY = 58;
    var maxHalfW = Math.max(16, cx - padX);
    var maxHalfH = Math.max(16, cy - padY);

    for (var i = 0; i < orbs.length; i++) {
      var orb = orbs[i];
      if (!orb || typeof orb.x !== 'number' || typeof orb.y !== 'number') continue;

      var sx = orb.x - camX;
      var sy = orb.y - camY;
      if (sx >= 18 && sx <= viewW - 18 && sy >= 18 && sy <= viewH - 18) continue;

      var distToPlayer = Math.hypot(orb.x - refX, orb.y - refY);
      if (distToPlayer > 2600) continue;

      var dx = sx - cx;
      var dy = sy - cy;
      var angle = Math.atan2(dy, dx);
      var scale = Math.min(
        Math.abs(maxHalfW / (dx || 0.001)),
        Math.abs(maxHalfH / (dy || 0.001))
      );
      var ix = cx + dx * scale;
      var iy = cy + dy * scale;

      var hpRatio = (typeof orb.hpRatio === 'number' && isFinite(orb.hpRatio)) ? orb.hpRatio : 0;
      var tier = hpRatio >= 0.95 ? 2 : (hpRatio >= 0.45 ? 1 : 0);
      var bounce = Math.sin(t * (tier === 2 ? 16 : tier === 1 ? 11 : 8) + i * 1.7) * 3.5;
      var pulse = 0.5 + 0.5 * Math.sin(t * (tier === 2 ? 18 : 10) + i * 1.1);

      var accent = tier === 2 ? '#F43F5E' : (tier === 1 ? '#C084FC' : '#4ADE80');
      var bgFill = tier === 2 ? 'rgba(59, 7, 100, 0.92)' : (tier === 1 ? 'rgba(42, 14, 68, 0.88)' : 'rgba(6, 44, 24, 0.86)');
      var coreFill = tier === 2 ? '#FFE4E6' : (tier === 1 ? '#F3E8FF' : '#DCFCE7');

      ctx.save();
      ctx.translate(ix + Math.cos(angle) * bounce, iy + Math.sin(angle) * bounce);

      // 外围脉冲警戒细圈（中/高危更醒目）
      if (tier >= 1) {
        ctx.strokeStyle = tier === 2
          ? 'rgba(244, 63, 94, ' + (0.45 + pulse * 0.45).toFixed(2) + ')'
          : 'rgba(192, 132, 252, ' + (0.35 + pulse * 0.35).toFixed(2) + ')';
        ctx.lineWidth = tier === 2 ? 2.2 : 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 12.5 + pulse * (tier === 2 ? 4.2 : 2.6), 0, TWO_PI);
        ctx.stroke();
      }

      // 指向屏幕外毒气弹的尖锐跳动箭头
      ctx.save();
      ctx.rotate(angle);
      ctx.fillStyle = accent;
      ctx.strokeStyle = 'rgba(15, 8, 20, 0.78)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(19, 0);
      ctx.lineTo(9, -6.2);
      ctx.lineTo(11.4, 0);
      ctx.lineTo(9, 6.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 小巧毒气圆标
      ctx.fillStyle = bgFill;
      ctx.strokeStyle = accent;
      ctx.lineWidth = tier === 2 ? 2.2 : 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();

      if (tier === 2) {
        ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = coreFill;
        ctx.fillText('☠', 0, 0.5);
      } else {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(0, 0, 4.4, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = coreFill;
        ctx.beginPath();
        ctx.arc(-1.4, -1.4, 1.5, 0, TWO_PI);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawOffscreenIndicators(ctx, bosses, camX, camY, viewW, viewH, time) {
    // 同帧同步叠画小地图上的「奶蛙领地」与「急救血包」标记（在 game.js renderMinimap 后立即执行）
    scheduleMinimapOverlay(time);

    if (bosses && bosses.length) {
      var padX = 42;
      var padY = 86;
      var cx = viewW * 0.5;
      var cy = viewH * 0.5;

      for (var i = 0; i < bosses.length; i++) {
        var b = bosses[i];
        if (!b || b.dead) continue;
        var sx = b.x - camX;
        var sy = b.y - camY;
        if (sx >= 24 && sx <= viewW - 24 && sy >= 24 && sy <= viewH - 24) continue;

        var dx = sx - cx;
        var dy = sy - cy;
        var angle = Math.atan2(dy, dx);
        var maxHalfW = cx - padX;
        var maxHalfH = cy - padY;
        var scale = Math.min(
          Math.abs(maxHalfW / (dx || 0.001)),
          Math.abs(maxHalfH / (dy || 0.001))
        );
        var ix = cx + dx * scale;
        var iy = cy + dy * scale;

        var isEaster = (b.bossCategory === 'easter');
        var isFinal = (b.bossCategory === 'final');
        var isNaichong = (b.bossCategory === 'naichong' || b.typeId === 'naichong');
        var isBrother = (b.bossCategory === 'brother');
        var isCandy = (b.bossCategory === 'candy');
        var pulse = 1 + Math.sin(time * (isFinal || isNaichong || isBrother ? 10 : 6)) * 0.08;
        var distM = Math.round(Math.hypot(dx, dy) / 28);

        ctx.save();
        ctx.translate(ix, iy);

        // 小巧半透明脉冲方向胶囊提示（绝不遮挡主视野）
        var labelPrefix = isCandy ? '🍬奶糖' : (isNaichong ? '🐛奶虫' : (isBrother ? ((b.brotherId === 'niulai' ? '🐂' : '🦘') + b.shortName + '来袭') : (b.shortName || 'Boss').slice(0, 4)));
        var pillW = isBrother ? 72 : (isCandy || isNaichong ? 58 : 52);
        var pillH = 22;

        ctx.fillStyle = isCandy ? 'rgba(66, 32, 6, 0.82)' : (isNaichong ? 'rgba(34, 14, 48, 0.84)' : (isEaster ? 'rgba(42, 30, 8, 0.72)' : (isBrother ? 'rgba(45, 20, 8, 0.78)' : 'rgba(24, 14, 18, 0.72)')));
        ctx.strokeStyle = isCandy ? '#FDE047' : (isNaichong ? '#F59E0B' : (isEaster ? '#FACC15' : (isBrother ? '#FB923C' : (isFinal ? '#FF2A5F' : '#F87171'))));
        ctx.lineWidth = isFinal || isNaichong || isBrother || isCandy ? 2 : 1.5;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-pillW * 0.5, -pillH * 0.5, pillW, pillH, 11);
        else ctx.rect(-pillW * 0.5, -pillH * 0.5, pillW, pillH);
        ctx.fill();
        ctx.stroke();

        // 外侧指向箭头
        ctx.save();
        ctx.rotate(angle);
        ctx.fillStyle = isCandy ? '#FDE047' : (isNaichong ? '#F59E0B' : (isEaster ? '#FDE047' : (isBrother ? '#FACC15' : (isFinal ? '#FF2A5F' : '#F87171'))));
        ctx.beginPath();
        ctx.moveTo((pillW * 0.5 + 9) * pulse, 0);
        ctx.lineTo((pillW * 0.5 + 1) * pulse, -5.5);
        ctx.lineTo((pillW * 0.5 + 1) * pulse, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.font = '800 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isCandy || isNaichong || isEaster || isBrother ? '#FEF08A' : '#FEE2E2';
        ctx.fillText(labelPrefix + ' ' + distM + 'm', 0, 0.5);

        ctx.restore();
      }
    }

    // 屏外追踪毒气弹方向预警箭头（距主角 <= 2600px）
    drawNaichongPoisonOrbIndicators(ctx, camX, camY, viewW, viewH, time);
  }

  global.NaiwaRenderer = {
    drawBackground: drawBackground,
    drawBossTerritory: drawBossTerritory,
    drawNeBurrow: drawNeBurrow,
    drawTallGrass: drawTallGrass,
    drawTree: drawTree,
    drawRock: drawRock,
    drawMonolith: drawMonolith,
    drawChest: drawChest,
    drawPlayer: drawPlayer,
    drawVictoryLaughingStickman: drawVictoryLaughingStickman,
    drawMinion: drawMinion,
    drawBoss: drawBoss,
    drawNaichong: drawNaichong,
    drawBrotherNiulai: drawBrotherNiulai,
    drawBrotherDaishu: drawBrotherDaishu,
    drawFinalBoss: drawFinalBoss,
    drawSleepingFinalBoss: drawSleepingFinalBoss,
    drawPickup: drawPickup,
    drawNaidanExplosion: drawNaidanExplosion,
    drawSonicWave: drawSonicWave,
    drawStompWave: drawStompWave,
    drawTelegraph: drawTelegraph,
    drawDragonBeam: drawDragonBeam,
    drawAcidPool: drawAcidPool,
    drawHealZone: drawHealZone,
    drawAllyProjectile: drawAllyProjectile,
    drawEnemyProjectile: drawEnemyProjectile,
    drawTailBlade: drawTailBlade,
    drawElectricBeam: drawElectricBeam,
    drawMilkWeb: drawMilkWeb,
    drawBurrowTrail: drawBurrowTrail,
    drawMoltMine: drawMoltMine,
    drawMoltCrossBlast: drawMoltCrossBlast,
    drawChaosVortex: drawChaosVortex,
    drawShrinkingCage: drawShrinkingCage,
    drawBossHazardPuddles: drawBossHazardPuddles,
    drawNaichongPoisonOrbs: drawNaichongPoisonOrbs,
    drawNaichongPoisonClouds: drawNaichongPoisonClouds,
    drawNaichongPoisonOrbIndicators: drawNaichongPoisonOrbIndicators,
    drawNaichongHazards: drawNaichongHazards,
    drawNaichongAirHazards: drawNaichongAirHazards,
    drawStinkCloud: drawStinkCloud,
    drawSmallPoop: drawSmallPoop,
    drawBrotherSoul: drawBrotherSoul,
    drawExplosiveWarning: drawExplosiveWarning,
    drawCandy: drawCandy,
    drawPlayerSkillEffects: drawPlayerSkillEffects,
    drawPhase2Vignette: drawPhase2Vignette,
    drawTrueBattleVignette: drawTrueBattleVignette,
    drawNaichongVignette: drawNaichongVignette,
    syncNaichongBossBar: syncNaichongBossBar,
    getMinionCacheSize: getMinionCacheSize,
    drawSheepMirrors: drawSheepMirrors,
    drawLittleNaiwas: drawLittleNaiwas,
    drawPlayerCandyBlock: drawPlayerCandyBlock,
    drawParticle: drawParticle,
    drawFloatingText: drawFloatingText,
    drawOffscreenIndicators: drawOffscreenIndicators
  };
})(window);
