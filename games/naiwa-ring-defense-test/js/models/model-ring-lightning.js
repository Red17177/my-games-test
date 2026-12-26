(function (global) {
  "use strict";

  var ID = "ring-lightning";
  var LABEL = "M13 雷电附魔环";
  var PREVIEW_STATES = ["idle", "active", "relic", "ghost"];
  var BASE_RADIUS = 56;
  var CACHE_SIZE = 256;
  var CACHE_HALF = 128;
  var CACHE_RADIUS = 72;
  var TWO_PI = Math.PI * 2;

  var PALETTE_NORMAL = {
    core: "#EEF4FF",
    mid: "#7C8CFF",
    outer: "#4E54C8",
    deep: "#25276B",
    spark: "#FFFFFF",
    glowRgb: "124,140,255",
    outerRgb: "78,84,200",
    coreRgb: "238,244,255"
  };

  var PALETTE_INVALID = {
    core: "#FFEAEA",
    mid: "#FF6B6B",
    outer: "#C62828",
    deep: "#5C1010",
    spark: "#FFD6D6",
    glowRgb: "255,92,92",
    outerRgb: "198,40,40",
    coreRgb: "255,234,234"
  };

  var cache = {
    built: false,
    normal: null,
    invalid: null
  };

  function hash01(seed) {
    var s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  function createCanvas(w, h) {
    if (typeof document === "undefined" || !document.createElement) {
      return null;
    }
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function drawLayeredStroke(ctx, wOuter, wMid, wCore, alpha, pal) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.strokeStyle = "rgba(" + pal.outerRgb + "," + (0.28 * alpha) + ")";
    ctx.lineWidth = wOuter;
    ctx.stroke();

    ctx.strokeStyle = "rgba(" + pal.glowRgb + "," + (0.62 * alpha) + ")";
    ctx.lineWidth = wMid;
    ctx.stroke();

    ctx.strokeStyle = "rgba(" + pal.coreRgb + "," + (0.95 * alpha) + ")";
    ctx.lineWidth = wCore;
    ctx.stroke();
  }

  function drawHexPolygon(ctx, cx, cy, r, rot) {
    var i;
    var a;
    ctx.beginPath();
    for (i = 0; i < 6; i++) {
      a = rot + i * (Math.PI / 3);
      if (i === 0) {
        ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      } else {
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
    }
    ctx.closePath();
  }

  function renderBaseLayer(pal) {
    var c = createCanvas(CACHE_SIZE, CACHE_SIZE);
    if (!c) {
      return null;
    }
    var ctx = c.getContext("2d");
    var cx = CACHE_HALF;
    var cy = CACHE_HALF;
    var r = CACHE_RADIUS;
    var innerR = r * 0.68;
    var midR = r * 0.84;
    var i;
    var a;
    var grad;

    grad = ctx.createRadialGradient(cx, cy, r * 0.42, cx, cy, r * 1.48);
    grad.addColorStop(0.0, "rgba(" + pal.outerRgb + ",0.0)");
    grad.addColorStop(0.32, "rgba(" + pal.outerRgb + ",0.16)");
    grad.addColorStop(0.55, "rgba(" + pal.glowRgb + ",0.32)");
    grad.addColorStop(0.72, "rgba(" + pal.outerRgb + ",0.18)");
    grad.addColorStop(1.0, "rgba(" + pal.outerRgb + ",0.0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.48, 0, TWO_PI);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TWO_PI);
    drawLayeredStroke(ctx, 13, 6.2, 2.0, 0.95, pal);

    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, TWO_PI);
    drawLayeredStroke(ctx, 7, 3.2, 1.15, 0.8, pal);

    ctx.beginPath();
    ctx.arc(cx, cy, midR, 0, TWO_PI);
    ctx.strokeStyle = "rgba(" + pal.glowRgb + ",0.28)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    for (i = 0; i < 6; i++) {
      a = i * (Math.PI / 3);
      var hx = cx + Math.cos(a) * midR;
      var hy = cy + Math.sin(a) * midR;
      var mr = r * 0.145;
      ctx.save();
      ctx.translate(hx, hy);
      ctx.beginPath();
      ctx.arc(0, 0, mr, 0, TWO_PI);
      ctx.fillStyle = pal.deep;
      ctx.fill();
      ctx.strokeStyle = "rgba(" + pal.glowRgb + ",0.85)";
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.strokeStyle = "rgba(" + pal.coreRgb + ",0.92)";
      ctx.lineWidth = 0.95;
      ctx.stroke();

      // 6-point crisp lightning bolt icon inside medallion
      ctx.beginPath();
      ctx.moveTo(1.2, -mr * 0.62);
      ctx.lineTo(-mr * 0.36, mr * 0.06);
      ctx.lineTo(mr * 0.04, mr * 0.06);
      ctx.lineTo(-1.2, mr * 0.62);
      ctx.lineTo(mr * 0.38, -mr * 0.08);
      ctx.lineTo(-mr * 0.04, -mr * 0.08);
      ctx.closePath();
      ctx.fillStyle = pal.core;
      ctx.fill();
      ctx.restore();

      // Sleek broken inner arc segment & rune dot between medallions
      var arcA0 = a + 0.24;
      var arcA1 = a + (Math.PI / 3) - 0.24;
      ctx.beginPath();
      ctx.arc(cx, cy, innerR * 0.88, arcA0, arcA1);
      ctx.strokeStyle = "rgba(" + pal.glowRgb + ",0.58)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      var dotA = a + Math.PI / 6;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(dotA) * midR, cy + Math.sin(dotA) * midR, 2.0, 0, TWO_PI);
      ctx.fillStyle = "rgba(" + pal.coreRgb + ",0.82)";
      ctx.fill();
    }

    return c;
  }

  function buildCache() {
    cache.normal = renderBaseLayer(PALETTE_NORMAL);
    cache.invalid = renderBaseLayer(PALETTE_INVALID);
    cache.built = true;
    return cache;
  }

  function traceLightningArc(ctx, r, a0, a1, segs, amp, seed) {
    var i;
    var t;
    var a;
    var rr;
    var n;
    ctx.beginPath();
    for (i = 0; i <= segs; i++) {
      t = i / segs;
      a = a0 + (a1 - a0) * t;
      if (i === 0 || i === segs) {
        rr = r;
      } else {
        n = hash01(seed + i * 17.31) * 2 - 1;
        rr = r + n * amp * Math.sin(t * Math.PI);
      }
      if (i === 0) {
        ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      } else {
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
    }
  }

  function traceBoltBetween(ctx, x0, y0, x1, y1, segs, amp, seed) {
    var dx = x1 - x0;
    var dy = y1 - y0;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = -dy / len;
    var ny = dx / len;
    var i;
    var t;
    var off;
    ctx.beginPath();
    for (i = 0; i <= segs; i++) {
      t = i / segs;
      off = (i === 0 || i === segs)
        ? 0
        : (hash01(seed + i * 29.7) * 2 - 1) * amp * Math.sin(t * Math.PI);
      if (i === 0) {
        ctx.moveTo(x0, y0);
      } else {
        ctx.lineTo(x0 + dx * t + nx * off, y0 + dy * t + ny * off);
      }
    }
  }

  function drawHexMatrixOverlay(ctx, r, rot, pulse, alpha, pal) {
    var i;
    var a;
    var innerR = r * 0.68;
    var midR = r * 0.84;

    ctx.save();
    ctx.rotate(rot);

    drawHexPolygon(ctx, 0, 0, innerR, 0);
    ctx.strokeStyle = "rgba(" + pal.glowRgb + "," + (0.28 + 0.18 * pulse) * alpha + ")";
    ctx.lineWidth = 1.25;
    ctx.stroke();

    drawHexPolygon(ctx, 0, 0, innerR * 0.88, Math.PI / 6);
    ctx.strokeStyle = "rgba(" + pal.outerRgb + "," + (0.24 + 0.12 * pulse) * alpha + ")";
    ctx.lineWidth = 1.0;
    ctx.stroke();

    for (i = 0; i < 6; i++) {
      a = i * (Math.PI / 3);
      var nx = Math.cos(a) * midR;
      var ny = Math.sin(a) * midR;
      ctx.beginPath();
      ctx.arc(nx, ny, 2.2 + pulse * 0.8, 0, TWO_PI);
      ctx.fillStyle = "rgba(" + pal.coreRgb + "," + (0.65 + 0.3 * pulse) * alpha + ")";
      ctx.fill();
    }

    ctx.restore();
  }

  function drawHighVoltageOrb(ctx, r, angle, time, state, tier, alpha, pal) {
    var ox = Math.cos(angle) * r;
    var oy = Math.sin(angle) * r;
    var orbR = (state === "relic" ? 9.8 : state === "active" ? 8.6 : 7.4) + (tier - 1) * 0.55;
    var pulse = 0.86 + 0.14 * Math.sin(time * 9.5);
    var haloR = orbR * (2.6 + pulse * 0.55);
    var grad;
    var tIdx;
    var targetA;

    for (tIdx = 0; tIdx < 2; tIdx++) {
      targetA = angle + (tIdx === 0 ? -0.34 : 0.34);
      traceBoltBetween(
        ctx,
        ox,
        oy,
        Math.cos(targetA) * r,
        Math.sin(targetA) * r,
        5,
        orbR * 0.85,
        Math.floor(time * 18) + tIdx * 31
      );
      drawLayeredStroke(ctx, 4.6, 2.2, 0.9, alpha * 0.9, pal);
    }

    grad = ctx.createRadialGradient(ox, oy, 0.5, ox, oy, haloR);
    grad.addColorStop(0.0, "rgba(" + pal.coreRgb + "," + (0.95 * alpha) + ")");
    grad.addColorStop(0.28, "rgba(" + pal.glowRgb + "," + (0.72 * alpha) + ")");
    grad.addColorStop(0.62, "rgba(" + pal.outerRgb + "," + (0.28 * alpha) + ")");
    grad.addColorStop(1.0, "rgba(" + pal.outerRgb + ",0.0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ox, oy, haloR, 0, TWO_PI);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ox, oy, orbR * 0.95, time * 3.2, time * 3.2 + Math.PI * 1.15);
    ctx.strokeStyle = "rgba(" + pal.coreRgb + "," + (0.8 * alpha) + ")";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ox, oy, orbR * 0.58, 0, TWO_PI);
    ctx.fillStyle = pal.core;
    ctx.globalAlpha = alpha;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ox, oy, orbR * 0.3, 0, TWO_PI);
    ctx.fillStyle = pal.spark;
    ctx.fill();
  }

  function getBounds(scale, tier) {
    var s = (typeof scale === "number" && scale > 0) ? scale : 1;
    var t = (typeof tier === "number" && tier >= 1) ? tier : 1;
    var r = (BASE_RADIUS + (t - 1) * 5) * 1.46 * s;
    return {
      width: r * 2,
      height: r * 2,
      radius: r
    };
  }

  function draw(ctx, opts) {
    if (!ctx) {
      return;
    }
    if (!cache.built) {
      buildCache();
    }
    var o = opts || {};
    var x = o.x || 0;
    var y = o.y || 0;
    var scale = (typeof o.scale === "number") ? o.scale : 1;
    var tier = (typeof o.tier === "number" && o.tier >= 1) ? Math.min(4, o.tier) : 1;
    var state = o.state || "idle";
    var time = (typeof o.time === "number") ? o.time : 0;
    var rot = (typeof o.rotation === "number") ? o.rotation : 0;
    var baseAlpha = (typeof o.alpha === "number") ? o.alpha : 1;
    var isInvalid = o.valid === false;
    var pal = isInvalid ? PALETTE_INVALID : PALETTE_NORMAL;
    var isGhost = state === "ghost";
    var isActive = state === "active";
    var isRelic = state === "relic";
    var r = BASE_RADIUS + (tier - 1) * 5;
    var alpha = isGhost ? baseAlpha * 0.48 : baseAlpha;
    var pulse = 0.5 + 0.5 * Math.sin(time * (isActive ? 6.4 : isRelic ? 5.2 : 2.6));
    var speed = isActive ? 1.85 : isRelic ? 1.35 : isGhost ? 0.35 : 0.72;
    var orbAngle = time * speed - Math.PI * 0.25;
    var img = isInvalid ? cache.invalid : cache.normal;
    var i;
    var tick;
    var arcCount;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;

    if (img) {
      var drawSize = (CACHE_SIZE / CACHE_RADIUS) * r;
      ctx.drawImage(img, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      drawLayeredStroke(ctx, 10, 5, 1.8, 1, pal);
    }

    if (isGhost) {
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.12, 0, TWO_PI);
      ctx.strokeStyle = "rgba(" + pal.coreRgb + ",0.72)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (isRelic) {
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.14 + pulse * 0.03), 0, TWO_PI);
      drawLayeredStroke(ctx, 7.5, 3.0, 1.15, 0.85, pal);
    }

    drawHexMatrixOverlay(ctx, r, -time * (speed * 0.38), pulse, isGhost ? 0.7 : 1, pal);

    tick = Math.floor(time * (isActive ? 14 : isRelic ? 11 : 6));
    arcCount = isRelic ? 5 : isActive ? 4 : isGhost ? 1 : 2;
    for (i = 0; i < arcCount; i++) {
      var seed = tick * 13.7 + i * 53.3;
      var startA = hash01(seed) * TWO_PI + time * (i % 2 === 0 ? 0.5 : -0.4);
      var span = 0.55 + hash01(seed + 4.1) * (isActive ? 0.85 : 0.6);
      var amp = (isActive ? 9.5 : isRelic ? 8.5 : 5.8) + (tier - 1) * 0.8;
      traceLightningArc(ctx, r, startA, startA + span, 7, amp, seed);
      drawLayeredStroke(ctx, isActive ? 6.5 : 5.0, 2.5, 1.0, isGhost ? 0.55 : 0.95, pal);
    }

    // Pulsing dual-layer center electric cross starburst
    var starOut = r * (0.34 + pulse * 0.08);
    var starIn = r * 0.065;
    ctx.save();
    ctx.rotate(time * 0.45);
    ctx.beginPath();
    ctx.moveTo(0, -starOut); ctx.lineTo(starIn, -starIn); ctx.lineTo(starOut, 0); ctx.lineTo(starIn, starIn);
    ctx.lineTo(0, starOut); ctx.lineTo(-starIn, starIn); ctx.lineTo(-starOut, 0); ctx.lineTo(-starIn, -starIn);
    ctx.closePath();
    ctx.fillStyle = "rgba(" + pal.glowRgb + "," + (0.55 + pulse * 0.3) + ")";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -starOut * 0.64); ctx.lineTo(starIn * 0.55, -starIn * 0.55); ctx.lineTo(starOut * 0.64, 0); ctx.lineTo(starIn * 0.55, starIn * 0.55);
    ctx.lineTo(0, starOut * 0.64); ctx.lineTo(-starIn * 0.55, starIn * 0.55); ctx.lineTo(-starOut * 0.64, 0); ctx.lineTo(-starIn * 0.55, -starIn * 0.55);
    ctx.closePath();
    ctx.fillStyle = pal.core;
    ctx.fill();
    ctx.restore();

    drawHighVoltageOrb(ctx, r, orbAngle, time, state, tier, isGhost ? 0.65 : 1, pal);

    ctx.restore();
  }

  var spec = {
    id: ID,
    label: LABEL,
    anchor: { x: 0.5, y: 0.5 },
    previewStates: PREVIEW_STATES,
    buildCache: buildCache,
    draw: draw,
    getBounds: getBounds
  };

  if (global.NaiwaRingDefenseModels && typeof global.NaiwaRingDefenseModels.register === "function") {
    global.NaiwaRingDefenseModels.register(ID, spec);
  }
})(window);
