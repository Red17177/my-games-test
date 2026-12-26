(function (global) {
  "use strict";

  var REGISTRY = global.NaiwaRingDefenseModels;
  var PI2 = Math.PI * 2;
  var DPR = 2;

  var TIER_CFG = [
    null,
    { scale: 1.00, cw: 128, ch: 118, ax: 64, ay: 94, bw: 44, bh: 30, pores: 48 },
    { scale: 1.14, cw: 140, ch: 128, ax: 70, ay: 102, bw: 49, bh: 32, pores: 60 },
    { scale: 1.28, cw: 156, ch: 140, ax: 78, ay: 112, bw: 54, bh: 34, pores: 72 },
    { scale: 1.46, cw: 172, ch: 156, ax: 86, ay: 124, bw: 60, bh: 37, pores: 84 }
  ];

  // 参考图校准：多孔炭灰玄武岩 + 冷却暗红褐氧化岩 + 高对比亮白浮石肚皮 + 呆萌圆眼
  var PAL = {
    hi: "#575352", mid: "#3D3838", dark: "#241F1F", crevice: "#161212",
    oxHi: "#5C3432", oxMid: "#432424", oxDark: "#2D1717",
    bellyHi: "#EDEBE6", bellyMid: "#D9D4CC", bellyDark: "#ADA69D",
    eyeSocket: "#3D3838", eyeIris: "#C8D69B", eyeIrisRim: "#95A668", eyePupil: "#191919",
    mouth: "#332F2F"
  };

  var _cache = {};

  function clamp(v, min, max) { return v < min ? min : (v > max ? max : v); }

  function makeRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function traceBodyPath(ctx, cx, cy, w, h, tier) {
    // T1 圆墩墩 -> T2~T4 宽厚稳重肌肉巨兽（无尖锐背刺、无尖肩甲）
    var sw = tier === 1 ? 0.44 : (0.48 + (tier - 1) * 0.06);
    var ww = tier === 1 ? 0.44 : (0.38 + (tier - 1) * 0.02);
    ctx.beginPath();
    ctx.moveTo(cx - w * sw, cy - h * 0.16);
    ctx.bezierCurveTo(cx - w * (sw + 0.06), cy - h * 0.42, cx - w * 0.30, cy - h * 0.50, cx, cy - h * 0.46);
    ctx.bezierCurveTo(cx + w * 0.30, cy - h * 0.50, cx + w * (sw + 0.06), cy - h * 0.42, cx + w * sw, cy - h * 0.16);
    ctx.bezierCurveTo(cx + w * sw, cy + h * 0.14, cx + w * ww, cy + h * 0.40, cx, cy + h * 0.42);
    ctx.bezierCurveTo(cx - w * ww, cy + h * 0.40, cx - w * sw, cy + h * 0.14, cx - w * sw, cy - h * 0.16);
    ctx.closePath();
  }

  function drawOxidePatch(ctx, x, y, r, alpha) {
    var g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, "rgba(92,52,50," + alpha.toFixed(2) + ")");
    g.addColorStop(0.55, "rgba(67,36,36," + (alpha * 0.72).toFixed(2) + ")");
    g.addColorStop(1, "rgba(45,23,23,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, PI2); ctx.fill();
  }

  function drawBasaltPores(ctx, cx, cy, w, h, count, seed) {
    var rng = makeRng(seed);
    for (var i = 0; i < count; i++) {
      var px = cx + (rng() - 0.5) * w * 0.94;
      var py = cy + (rng() - 0.5) * h * 0.92;
      var pr = 0.65 + rng() * 1.25;
      ctx.fillStyle = "rgba(22,18,18,0.68)";
      ctx.beginPath(); ctx.ellipse(px, py, pr, pr * 0.78, rng() * 3, 0, PI2); ctx.fill();
      ctx.fillStyle = "rgba(110,104,102,0.34)";
      ctx.beginPath(); ctx.arc(px + 0.45, py + 0.45, pr * 0.52, 0, PI2); ctx.fill();
    }
  }

  function strokeBasaltCrevice(ctx, pts, width) {
    ctx.save();
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = PAL.crevice; ctx.lineWidth = width; ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pts[0][0] + 0.7, pts[0][1] + 0.7);
    for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0] + 0.7, pts[j][1] + 0.7);
    ctx.strokeStyle = "rgba(87,83,82,0.45)"; ctx.lineWidth = Math.max(0.7, width * 0.45); ctx.stroke();
    ctx.restore();
  }

  function drawEmberDot(ctx, x, y, r, alpha) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(255, 200, 110, " + alpha.toFixed(3) + ")");
    g.addColorStop(0.45, "rgba(224, 78, 36, " + (alpha * 0.55).toFixed(3) + ")");
    g.addColorStop(1, "rgba(120, 28, 16, 0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, PI2); ctx.fill();
  }

  function buildTierCanvas(tier) {
    var cfg = TIER_CFG[tier];
    var canvas = document.createElement("canvas");
    canvas.width = cfg.cw * DPR; canvas.height = cfg.ch * DPR;
    var ctx = canvas.getContext("2d");
    ctx.scale(DPR, DPR);
    var cx = cfg.ax, cy = cfg.ay - cfg.bh * 0.86, w = cfg.bw * 1.75, h = cfg.bh * 1.75;

    // 1. 多孔炭灰玄武岩肌肉躯干
    var bodyGrad = ctx.createRadialGradient(cx - w * 0.16, cy - h * 0.28, w * 0.06, cx, cy, w * 0.68);
    bodyGrad.addColorStop(0, PAL.hi);
    bodyGrad.addColorStop(0.38, PAL.mid);
    bodyGrad.addColorStop(0.8, PAL.dark);
    bodyGrad.addColorStop(1, PAL.crevice);

    traceBodyPath(ctx, cx, cy, w, h, tier);
    ctx.fillStyle = bodyGrad; ctx.fill();
    ctx.strokeStyle = PAL.crevice; ctx.lineWidth = 1.3; ctx.stroke();

    ctx.save();
    traceBodyPath(ctx, cx, cy, w, h, tier);
    ctx.clip();

    // 2. 局部冷却暗红褐氧化斑块（肩部、三角肌、胸肌下缘）
    drawOxidePatch(ctx, cx - w * 0.34, cy - h * 0.22, w * 0.26, 0.72);
    drawOxidePatch(ctx, cx + w * 0.34, cy - h * 0.20, w * 0.25, 0.68);
    drawOxidePatch(ctx, cx, cy - h * 0.02, w * 0.22, 0.45);
    if (tier >= 3) {
      drawOxidePatch(ctx, cx - w * 0.28, cy + h * 0.18, w * 0.18, 0.56);
      drawOxidePatch(ctx, cx + w * 0.28, cy + h * 0.18, w * 0.18, 0.56);
    }

    // 3. T2~T4 敦实玄武岩胸大肌分块深缝（暗缝，无亮橙自发光）
    if (tier >= 2) {
      strokeBasaltCrevice(ctx, [[cx, cy - h * 0.44], [cx, cy - h * 0.04]], 2.1);
      strokeBasaltCrevice(ctx, [[cx - w * 0.40, cy - h * 0.08], [cx - w * 0.18, cy + h * 0.01], [cx - 2, cy - h * 0.05]], 2.0);
      strokeBasaltCrevice(ctx, [[cx + w * 0.40, cy - h * 0.08], [cx + w * 0.18, cy + h * 0.01], [cx + 2, cy - h * 0.05]], 2.0);
    }
    strokeBasaltCrevice(ctx, [[cx - w * 0.36, cy - h * 0.34], [cx - w * 0.24, cy - h * 0.22], [cx - w * 0.30, cy - h * 0.10]], 1.25);
    strokeBasaltCrevice(ctx, [[cx + w * 0.36, cy - h * 0.32], [cx + w * 0.25, cy - h * 0.20], [cx + w * 0.32, cy - h * 0.08]], 1.25);

    // 4. 多孔火山渣气孔点阵
    drawBasaltPores(ctx, cx, cy, w, h, cfg.pores, 8000 + tier * 317);

    // 5. 高对比凹凸粗粝亮白浮石肚皮（不规则咬合边缘）
    var bw = tier === 1 ? w * 0.34 : w * 0.28;
    var bh = tier === 1 ? h * 0.36 : h * 0.33;
    var by = cy + h * 0.18;
    ctx.beginPath();
    ctx.moveTo(cx - bw * 0.84, by - bh * 0.55);
    ctx.lineTo(cx - bw * 0.30, by - bh * 0.72);
    ctx.lineTo(cx + bw * 0.32, by - bh * 0.70);
    ctx.lineTo(cx + bw * 0.86, by - bh * 0.50);
    ctx.lineTo(cx + bw * 0.96, by + bh * 0.08);
    ctx.lineTo(cx + bw * 0.56, by + bh * 0.64);
    ctx.lineTo(cx, by + bh * 0.74);
    ctx.lineTo(cx - bw * 0.58, by + bh * 0.62);
    ctx.lineTo(cx - bw * 0.94, by + bh * 0.06);
    ctx.closePath();
    var bellyGrad = ctx.createRadialGradient(cx - bw * 0.22, by - bh * 0.25, 2, cx, by, bw * 1.15);
    bellyGrad.addColorStop(0, PAL.bellyHi);
    bellyGrad.addColorStop(0.58, PAL.bellyMid);
    bellyGrad.addColorStop(1, PAL.bellyDark);
    ctx.fillStyle = bellyGrad; ctx.fill();
    ctx.strokeStyle = PAL.crevice; ctx.lineWidth = 1.6; ctx.stroke();

    // 浮石肚皮凹凸暗影与浅气孔
    ctx.save();
    ctx.clip();
    var bRng = makeRng(9100 + tier * 73);
    for (var k = 0; k < 6; k++) {
      ctx.fillStyle = "rgba(145,138,130,0.26)";
      ctx.beginPath();
      ctx.ellipse(cx + (bRng() - 0.5) * bw * 1.4, by + (bRng() - 0.5) * bh * 1.1, 3.2 + bRng() * 4.5, 2.0 + bRng() * 2.5, bRng() * 3, 0, PI2);
      ctx.fill();
    }
    for (var p = 0; p < 14; p++) {
      ctx.fillStyle = "rgba(92,86,80,0.34)";
      ctx.beginPath();
      ctx.arc(cx + (bRng() - 0.5) * bw * 1.5, by + (bRng() - 0.5) * bh * 1.1, 0.6 + bRng() * 0.8, 0, PI2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();

    // 6. 独立多孔玄武岩奶蛙头 + 颈部粗糙岩石褶皱环
    var headY = cy - h * 0.52;
    var hw = 18.5 + (tier - 1) * 1.4;
    var hh = 13.0 + (tier - 1) * 0.7;
    if (tier >= 3) {
      ctx.fillStyle = PAL.dark;
      ctx.beginPath(); ctx.ellipse(cx, cy - h * 0.42, hw * 1.16, 6.2, 0, 0, PI2); ctx.fill();
      ctx.strokeStyle = PAL.crevice; ctx.lineWidth = 1.2; ctx.stroke();
    }
    var hg = ctx.createRadialGradient(cx - hw * 0.25, headY - hh * 0.3, 2, cx, headY, hw * 1.2);
    hg.addColorStop(0, PAL.hi); hg.addColorStop(0.5, PAL.mid); hg.addColorStop(1, PAL.dark);
    ctx.beginPath(); ctx.ellipse(cx, headY, hw, hh, 0, 0, PI2);
    ctx.fillStyle = hg; ctx.fill();
    ctx.strokeStyle = PAL.crevice; ctx.lineWidth = 1.2; ctx.stroke();

    ctx.save();
    ctx.beginPath(); ctx.ellipse(cx, headY, hw, hh, 0, 0, PI2); ctx.clip();
    drawBasaltPores(ctx, cx, headY, hw * 2, hh * 2, 16, 7700 + tier * 53);
    ctx.restore();

    return { canvas: canvas, cfg: cfg, headY: headY - cy };
  }

  function buildCache() {
    if (typeof document === "undefined") return _cache;
    for (var t = 1; t <= 4; t++) _cache[t] = buildTierCanvas(t);
    return _cache;
  }

  function drawLimbs(ctx, cx, cy, w, h, t, state, frozen, tier) {
    var stride = (state === "walk" && !frozen) ? Math.sin(t * 7.2) : 0;
    var push = (state === "attack" && !frozen) ? 0.5 : 0;
    for (var side = 0; side < 2; side++) {
      var dir = side === 0 ? -1 : 1;

      // 粗壮玄武岩分节肌肉腿 + 三趾青蛙蹼脚
      var lx = cx + dir * (w * 0.28);
      var ly = cy + h * 0.34 + stride * dir * 3.8 + push * 2.0;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.scale(dir, 1);
      ctx.fillStyle = PAL.mid; ctx.strokeStyle = PAL.crevice; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(0, -3, 8.5 + tier * 0.9, 9.0 + tier * 0.6, 0.1, 0, PI2); ctx.fill(); ctx.stroke();
      drawOxidePatch(ctx, 2, -3, 6.5, 0.55);
      // 三趾蹼脚
      ctx.beginPath();
      ctx.moveTo(-6, 3); ctx.lineTo(10 + tier * 0.6, 3.5);
      ctx.quadraticCurveTo(14 + tier * 0.6, 6.5, 10 + tier * 0.5, 8.2);
      ctx.quadraticCurveTo(5, 9.4, 1, 8.0);
      ctx.quadraticCurveTo(-3, 9.2, -7, 7.2);
      ctx.closePath();
      ctx.fillStyle = PAL.dark; ctx.fill(); ctx.stroke();
      ctx.restore();

      // 圆厚三角肌肩块 + 肌肉前臂 + 握拳块
      var sx = cx + dir * (w * 0.45 + (tier - 1) * 1.5);
      var sy = cy - h * 0.14;
      var hx = cx + dir * (w * 0.48 + (tier - 1) * 2.2);
      var hy = cy + h * 0.18 - stride * dir * 3.5 - push * 6;
      ctx.save();
      ctx.fillStyle = PAL.mid; ctx.strokeStyle = PAL.crevice; ctx.lineWidth = 1.15;
      // 圆厚三角肌
      ctx.beginPath(); ctx.arc(sx, sy, 9.5 + tier * 1.4, 0, PI2); ctx.fill(); ctx.stroke();
      drawOxidePatch(ctx, sx + dir * 2, sy, 8.5 + tier, 0.68);
      // 前臂与握拳
      ctx.beginPath(); ctx.ellipse((sx + hx) * 0.5, (sy + hy) * 0.5, 7.5 + tier * 0.9, 10.5 + tier * 0.8, dir * 0.12, 0, PI2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(hx, hy, 7.8 + tier * 0.9, 6.8 + tier * 0.6, dir * 0.15, 0, PI2); ctx.fill(); ctx.stroke();
      drawOxidePatch(ctx, hx + dir * 1.5, hy - 1, 6.0, 0.58);
      ctx.restore();
    }
  }

  function drawEyes(ctx, cx, cy, w, h, headRelY, tier, state, frozen) {
    var headY = cy + headRelY;
    var exOff = 9.5 + (tier - 1) * 0.7;
    var ey = headY - 2.4;
    var er = 4.9 + (tier - 1) * 0.25;
    for (var side = -1; side <= 1; side += 2) {
      var ex = cx + side * exOff;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.fillStyle = PAL.eyeSocket;
      ctx.beginPath(); ctx.arc(0, 0.4, er + 1.2, 0, PI2); ctx.fill();
      if (frozen) {
        ctx.fillStyle = "#B8ECFF";
      } else {
        var ig = ctx.createRadialGradient(-1.2, -1.2, 0.6, 0, 0, er);
        ig.addColorStop(0, "#DCE5B8"); ig.addColorStop(0.68, PAL.eyeIris); ig.addColorStop(1, PAL.eyeIrisRim);
        ctx.fillStyle = ig;
      }
      ctx.beginPath(); ctx.arc(0, 0, er, 0, PI2); ctx.fill();
      ctx.fillStyle = PAL.eyePupil;
      ctx.beginPath(); ctx.arc(0, 0.2, er * 0.54, 0, PI2); ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath(); ctx.arc(-er * 0.28, -er * 0.28, er * 0.22, 0, PI2); ctx.fill();
      ctx.restore();
    }
    // 奶蛙微笑弧线
    ctx.strokeStyle = PAL.mouth; ctx.lineWidth = 1.35; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 5.8, headY + 4.4);
    ctx.quadraticCurveTo(cx, headY + 6.6, cx + 5.8, headY + 4.4);
    ctx.stroke();
  }

  function drawFrozenOverlay(ctx, cx, cy, w, h) {
    ctx.save();
    var iceGrad = ctx.createLinearGradient(cx - w * 0.4, cy - h * 0.5, cx + w * 0.4, cy + h * 0.45);
    iceGrad.addColorStop(0, "rgba(180, 236, 255, 0.48)");
    iceGrad.addColorStop(0.5, "rgba(104, 196, 235, 0.34)");
    iceGrad.addColorStop(1, "rgba(56, 132, 178, 0.44)");
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.48, cy + h * 0.26); ctx.lineTo(cx - w * 0.42, cy - h * 0.28);
    ctx.lineTo(cx - w * 0.08, cy - h * 0.64); ctx.lineTo(cx + w * 0.26, cy - h * 0.46);
    ctx.lineTo(cx + w * 0.48, cy + h * 0.10); ctx.lineTo(cx + w * 0.24, cy + h * 0.44);
    ctx.lineTo(cx - w * 0.22, cy + h * 0.44); ctx.closePath();
    ctx.fillStyle = iceGrad; ctx.fill();
    ctx.strokeStyle = "rgba(220, 248, 255, 0.78)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.restore();
  }

  function getBounds(scale, tier) {
    var s = scale || 1, cfg = TIER_CFG[clamp(tier || 1, 1, 4)];
    var w = Math.round(cfg.bw * 2.15 * s), h = Math.round(cfg.bh * 2.35 * s);
    return { width: w, height: h, radius: Math.round(Math.max(w, h) * 0.46) };
  }

  function draw(ctx, opts) {
    opts = opts || {};
    var tier = clamp(opts.tier || 1, 1, 4);
    if (!_cache[tier]) buildCache();
    var entry = _cache[tier];
    var cfg = entry ? entry.cfg : TIER_CFG[tier];
    var scale = opts.scale || 1, state = opts.state || "walk", time = opts.time || 0;
    var frozen = state === "frozen" || !!opts.frozen, hurt = state === "hurt", attack = state === "attack";
    var slowed = !!opts.slowed, burning = !!opts.burning, hitFlash = !!opts.hitFlash;
    var bobY = 0, lungeX = 0, sx = 1, sy = 1, tilt = 0;

    if (state === "walk" && !frozen) {
      bobY = -Math.abs(Math.sin(time * 7.2)) * 4.5;
      sy = 1 + Math.sin(time * 14.4) * 0.035; sx = 1 / sy;
    } else if (attack && !frozen) {
      var a = Math.sin(time * 9.0);
      lungeX = Math.max(0, a) * 10; bobY = -Math.max(0, a) * 3.5; sx = 1 + a * 0.08; sy = 1 - a * 0.06; tilt = a * 0.08;
    } else if (hurt) {
      lungeX = -4.5 * Math.abs(Math.sin(time * 18)); tilt = -0.14; sx = 1.07; sy = 0.92;
    }

    var w = cfg.bw * 1.75, h = cfg.bh * 1.75, cy = -cfg.bh * 0.86;
    ctx.save();
    ctx.translate(opts.x || 0, opts.y || 0);
    if (opts.facing === -1) ctx.scale(-scale, scale); else ctx.scale(scale, scale);

    ctx.fillStyle = "rgba(18, 12, 12, 0.36)";
    ctx.beginPath(); ctx.ellipse(0, 2, cfg.bw * 0.98, cfg.bh * 0.34, 0, 0, PI2); ctx.fill();

    ctx.translate(lungeX, bobY); ctx.rotate(tilt); ctx.scale(sx, sy);
    drawLimbs(ctx, 0, cy, w, h, time, state, frozen, tier);
    if (entry && entry.canvas) ctx.drawImage(entry.canvas, -cfg.ax, -cfg.ay, cfg.cw, cfg.ch);

    if (attack && !frozen) {
      drawEmberDot(ctx, 0, cy - h * 0.04, w * 0.22, 0.22);
    }
    drawEyes(ctx, 0, cy, w, h, entry ? entry.headY : -h * 0.52, tier, state, frozen);

    if (slowed && !frozen) {
      ctx.fillStyle = "rgba(110, 195, 240, 0.24)";
      traceBodyPath(ctx, 0, cy, w, h, tier);
      ctx.fill();
    }
    if (burning && !frozen) {
      for (var bi = 0; bi < 3; bi++) {
        drawEmberDot(ctx, (bi - 1) * (w * 0.22) + Math.sin(time * 9 + bi * 2.1) * 4, cy - h * 0.46 - ((time * 28 + bi * 13) % 20), 8.5, 0.72);
      }
    }
    if (frozen) drawFrozenOverlay(ctx, 0, cy, w, h);
    if (hitFlash || hurt) {
      ctx.save();
      traceBodyPath(ctx, 0, cy, w, h, tier);
      ctx.fillStyle = hitFlash ? "rgba(255, 244, 224, 0.62)" : "rgba(255, 120, 64, 0.28)";
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  var spec = {
    id: "enemy-lava", label: "M07 熔岩黑石蛙", anchor: { x: 0.5, y: 0.92 },
    previewStates: ["walk", "attack", "hurt", "frozen"], previewTiers: [1, 2, 3, 4],
    buildCache: buildCache, draw: draw, getBounds: getBounds
  };

  if (REGISTRY && typeof REGISTRY.register === "function") REGISTRY.register("enemy-lava", spec);
})(window);
