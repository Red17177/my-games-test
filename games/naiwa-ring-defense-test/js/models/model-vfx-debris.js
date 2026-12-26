(function (global) {
  "use strict";

  var ID = "vfx-debris";
  var PREVIEW_STATES = [
    "bullet", "bullet_frost", "bullet_flame", "bullet_lightning",
    "debris_stone", "debris_granite", "debris_rebar", "debris_lava"
  ];

  var BULLET_PALETTES = {
    bullet: {
      core: "#fffbe6", mid: "#ffd452", edge: "#f59e0b",
      glow: "rgba(255, 206, 84, 0.42)", tail: "rgba(245, 158, 11, 0.52)",
      spark: "#fff3b0", ring: "rgba(255, 224, 128, 0.75)"
    },
    bullet_frost: {
      core: "#f0faff", mid: "#7dd3fc", edge: "#0284c7",
      glow: "rgba(96, 198, 255, 0.40)", tail: "rgba(56, 189, 248, 0.48)",
      spark: "#e0f2fe", ring: "rgba(186, 230, 253, 0.80)"
    },
    bullet_flame: {
      core: "#fff7d6", mid: "#fb923c", edge: "#dc2626",
      glow: "rgba(251, 113, 44, 0.45)", tail: "rgba(220, 38, 38, 0.54)",
      spark: "#fde047", ring: "rgba(253, 186, 116, 0.78)"
    },
    bullet_lightning: {
      core: "#ffffff", mid: "#93c5fd", edge: "#6366f1",
      glow: "rgba(129, 140, 248, 0.46)", tail: "rgba(99, 102, 241, 0.52)",
      spark: "#e0e7ff", ring: "rgba(165, 180, 252, 0.82)"
    }
  };

  var DEBRIS_POLY = {
    debris_stone: [
      [-13, -6], [-5, -13], [8, -11], [14, -2], [11, 10], [-1, 13], [-12, 8]
    ],
    debris_granite: [
      [-14, -4], [-8, -13], [4, -14], [14, -6], [12, 7], [3, 14], [-9, 11]
    ],
    debris_rebar: [
      [-13, -7], [-4, -12], [9, -10], [12, 2], [7, 11], [-6, 12], [-14, 5]
    ],
    debris_lava: [
      [-14, -5], [-6, -14], [7, -12], [15, -3], [11, 9], [1, 14], [-11, 9]
    ]
  };

  var cacheData = { ready: false, palettes: BULLET_PALETTES, polys: DEBRIS_POLY };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function hash(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function drawPoly(ctx, pts) {
    var i;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.closePath();
  }

  function drawRadialGlow(ctx, x, y, r, innerColor, outerColor) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, innerColor);
    g.addColorStop(1, outerColor);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBullet(ctx, state, level, time) {
    var pal = BULLET_PALETTES[state] || BULLET_PALETTES.bullet;
    var lvl = clamp(Math.round(level || 1), 1, 5);
    var scaleMul = 1 + (lvl - 1) * 0.14;
    var pulse = 1 + Math.sin(time * 9) * 0.06;
    var r = 8.5 * scaleMul * pulse;
    var tailLen = (20 + lvl * 5) + Math.sin(time * 16) * 3;
    var grad, i, ang, px, py, orbitR;

    drawRadialGlow(ctx, 0, 0, r * 2.55, pal.glow, "rgba(0,0,0,0)");

    grad = ctx.createLinearGradient(-tailLen, 0, r * 0.6, 0);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(0.55, pal.tail);
    grad.addColorStop(1, pal.mid);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(r * 0.25, -r * 0.78);
    ctx.quadraticCurveTo(-tailLen * 0.45, -r * 0.55, -tailLen, Math.sin(time * 18) * 1.8);
    ctx.quadraticCurveTo(-tailLen * 0.45, r * 0.55, r * 0.25, r * 0.78);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.core;
    ctx.globalAlpha = 0.62;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.34);
    ctx.lineTo(-tailLen * 0.68, Math.sin(time * 22) * 1.1);
    ctx.lineTo(0, r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    if (lvl >= 2) {
      orbitR = r * 1.48;
      ctx.save();
      ctx.rotate(time * 2.6);
      ctx.strokeStyle = pal.ring;
      ctx.lineWidth = lvl >= 4 ? 1.8 : 1.25;
      ctx.setLineDash([orbitR * 0.55, orbitR * 0.35]);
      ctx.beginPath();
      ctx.arc(0, 0, orbitR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
    grad.addColorStop(0, pal.core);
    grad.addColorStop(0.55, pal.mid);
    grad.addColorStop(1, pal.edge);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(-r * 0.28, -r * 0.28, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    if (state === "bullet_frost") {
      ctx.save();
      ctx.rotate(time * 1.9);
      ctx.strokeStyle = pal.spark;
      ctx.lineWidth = 1.2;
      for (i = 0; i < 6; i++) {
        ang = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r * 0.65, Math.sin(ang) * r * 0.65);
        ctx.lineTo(Math.cos(ang) * r * 1.38, Math.sin(ang) * r * 1.38);
        ctx.stroke();
      }
      ctx.restore();
    } else if (state === "bullet_flame") {
      ctx.fillStyle = pal.spark;
      for (i = 0; i < 3 + lvl; i++) {
        px = -r * 0.7 - hash(i + 1) * tailLen * 0.72;
        py = (hash(i + 9) - 0.5) * r * 1.8 + Math.sin(time * 14 + i) * 1.5;
        ctx.beginPath();
        ctx.arc(px, py, 1.1 + (i % 2) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (state === "bullet_lightning") {
      ctx.strokeStyle = pal.spark;
      ctx.lineWidth = 1.25;
      for (i = 0; i < 2 + Math.floor(lvl / 2); i++) {
        ang = time * 8 + i * 2.1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r * 0.4, Math.sin(ang) * r * 0.4);
        ctx.lineTo(
          Math.cos(ang + 0.35) * r * 1.15,
          Math.sin(ang + 0.35) * r * 1.15
        );
        ctx.lineTo(
          Math.cos(ang + 0.1) * r * 1.58,
          Math.sin(ang + 0.1) * r * 1.58
        );
        ctx.stroke();
      }
    }

    if (lvl >= 4) {
      orbitR = r * 1.78;
      ctx.fillStyle = pal.spark;
      for (i = 0; i < lvl - 1; i++) {
        ang = time * 4.2 + (i * Math.PI * 2) / (lvl - 1);
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * orbitR, Math.sin(ang) * orbitR, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawDebris(ctx, state, time) {
    var pts = DEBRIS_POLY[state] || DEBRIS_POLY.debris_stone;
    var i, baseA, baseB, hiColor, edgeColor, grad;

    if (state === "debris_granite") {
      baseA = "#94a3b8"; baseB = "#475569"; hiColor = "#cbd5e1"; edgeColor = "#1e293b";
    } else if (state === "debris_rebar") {
      baseA = "#9ca3af"; baseB = "#52525b"; hiColor = "#d4d4d8"; edgeColor = "#27272a";
    } else if (state === "debris_lava") {
      baseA = "#3b3532"; baseB = "#1c1917"; hiColor = "#57534e"; edgeColor = "#0c0a09";
      drawRadialGlow(ctx, 0, 0, 19, "rgba(249,115,22,0.34)", "rgba(0,0,0,0)");
    } else {
      baseA = "#a89f91"; baseB = "#6b6257"; hiColor = "#d6cfc2"; edgeColor = "#3f3932";
    }

    drawPoly(ctx, pts);
    grad = ctx.createLinearGradient(-12, -12, 12, 12);
    grad.addColorStop(0, baseA);
    grad.addColorStop(1, baseB);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.fillStyle = hiColor;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.lineTo(pts[1][0], pts[1][1]);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.lineTo(0, -1);
    ctx.lineTo(-4, 2);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.moveTo(pts[3][0], pts[3][1]);
    ctx.lineTo(pts[4][0], pts[4][1]);
    ctx.lineTo(pts[5][0], pts[5][1]);
    ctx.lineTo(0, 1);
    ctx.closePath();
    ctx.fill();

    drawPoly(ctx, pts);
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (state === "debris_stone") {
      ctx.fillStyle = "rgba(55,48,40,0.45)";
      for (i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc((hash(i + 3) - 0.5) * 16, (hash(i + 11) - 0.5) * 14, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (state === "debris_granite") {
      for (i = 0; i < 10; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#1e293b" : "#f1f5f9";
        ctx.fillRect((hash(i + 5) - 0.5) * 17, (hash(i + 17) - 0.5) * 16, 1.9, 1.9);
      }
    } else if (state === "debris_rebar") {
      ctx.save();
      ctx.rotate(-0.42);
      ctx.fillStyle = "#7c2d12";
      ctx.fillRect(2, -2.6, 15, 5.2);
      ctx.strokeStyle = "#b45309";
      ctx.lineWidth = 1.1;
      for (i = 4; i < 16; i += 3) {
        ctx.beginPath();
        ctx.moveTo(i, -2.6);
        ctx.lineTo(i + 1.2, 2.6);
        ctx.stroke();
      }
      ctx.restore();
    } else if (state === "debris_lava") {
      var glowAlpha = 0.72 + Math.sin(time * 7) * 0.25;
      ctx.strokeStyle = "rgba(249,115,22," + glowAlpha.toFixed(2) + ")";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-9, -4);
      ctx.lineTo(-1, 0);
      ctx.lineTo(8, -6);
      ctx.moveTo(-1, 0);
      ctx.lineTo(3, 9);
      ctx.stroke();
      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  }

  function drawLightningArc(ctx, x1, y1, x2, y2, time) {
    var dx = x2 - x1, dy = y2 - y1;
    var dist = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = -dy / dist, ny = dx / dist;
    var steps = clamp(Math.round(dist / 14), 5, 14);
    var seed = Math.floor((time || 0) * 16);
    var pts = [[x1, y1]], i, t, off;

    for (i = 1; i < steps; i++) {
      t = i / steps;
      off = (hash(seed + i * 7.3) - 0.5) * Math.min(20, dist * 0.24);
      pts.push([x1 + dx * t + nx * off, y1 + dy * t + ny * off]);
    }
    pts.push([x2, y2]);

    function strokePath(color, width) {
      var k;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (k = 1; k < pts.length; k++) {
        ctx.lineTo(pts[k][0], pts[k][1]);
      }
      ctx.stroke();
    }

    ctx.save();
    strokePath("rgba(99, 102, 241, 0.34)", 6.5);
    strokePath("rgba(125, 211, 252, 0.78)", 2.8);
    strokePath("#ffffff", 1.25);

    var bi = Math.floor(pts.length * 0.5);
    var bp = pts[bi];
    var fAng = Math.atan2(dy, dx) + (hash(seed + 41) > 0.5 ? 0.65 : -0.65);
    ctx.strokeStyle = "rgba(186, 230, 253, 0.85)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(bp[0], bp[1]);
    ctx.lineTo(bp[0] + Math.cos(fAng) * 14, bp[1] + Math.sin(fAng) * 14);
    ctx.stroke();
    ctx.restore();
  }

  function drawHitRing(ctx, x, y, color, progress) {
    var p = clamp(progress || 0, 0, 1);
    var ease = 1 - (1 - p) * (1 - p);
    var r = 6 + ease * 28;
    var alpha = 1 - p;
    var col = color || "#ffd452";
    var i, ang;

    ctx.save();
    if (p < 0.45) {
      ctx.globalAlpha = (1 - p / 0.45) * 0.42;
      drawRadialGlow(ctx, x, y, r * 0.9, "#ffffff", "rgba(0,0,0,0)");
    }
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(0.8, 3.6 * (1 - p));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.6;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(0.6, 1.6 * (1 - p));
    ctx.beginPath();
    ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = col;
    ctx.globalAlpha = alpha * 0.9;
    for (i = 0; i < 6; i++) {
      ang = (i / 6) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.arc(x + Math.cos(ang) * r * 1.12, y + Math.sin(ang) * r * 1.12, 1.6 * (1 - p) + 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  var spec = {
    id: ID,
    label: "M14 弹体与碎石特效",
    anchor: { x: 0.5, y: 0.5 },
    previewStates: PREVIEW_STATES,
    buildCache: function () {
      cacheData.ready = true;
      return cacheData;
    },
    draw: function (ctx, opts) {
      var o = opts || {};
      var state = o.state || "bullet";
      var scale = o.scale || 1;
      var time = o.time || 0;
      ctx.save();
      if (o.x || o.y) ctx.translate(o.x || 0, o.y || 0);
      if (o.rotation) ctx.rotate(o.rotation);
      if (scale !== 1) ctx.scale(scale, scale);
      if (state.indexOf("debris_") === 0) {
        drawDebris(ctx, state, time);
      } else {
        drawBullet(ctx, state, o.level || 1, time);
      }
      ctx.restore();
    },
    getBounds: function (scale, tier) {
      var s = scale || 1;
      var t = clamp(tier || 1, 1, 5);
      var r = (24 + (t - 1) * 4) * s;
      return { w: r * 2, h: r * 2, r: r };
    },
    drawLightningArc: drawLightningArc,
    drawHitRing: drawHitRing
  };

  if (global.NaiwaRingDefenseModels && typeof global.NaiwaRingDefenseModels.register === "function") {
    global.NaiwaRingDefenseModels.register(ID, spec);
  }
})(window);
