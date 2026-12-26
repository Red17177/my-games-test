/* M11 冰霜附魔环 - 纯能量程序化 2D 模型 (ES5, 无离屏模糊) */
(function (global) {
  "use strict";

  var BASE_RADIUS = 56;
  var TWO_PI = Math.PI * 2;
  var HEX_STEP = TWO_PI / 6;

  var PALETTE_FROST = {
    core: "#F0FCFF",
    mid: "#8CE2FF",
    deep: "#1E5F94",
    mist: "rgba(240, 252, 255, ",
    glow: "rgba(140, 226, 255, ",
    edge: "rgba(30, 95, 148, "
  };

  var PALETTE_RELIC = {
    core: "#F2FCFF",
    mid: "#7CE0FF",
    deep: "#1E92D6",
    mist: "rgba(242, 252, 255, ",
    glow: "rgba(124, 224, 255, ",
    edge: "rgba(30, 146, 214, "
  };

  var PALETTE_INVALID = {
    core: "#FFE8EA",
    mid: "#FF5E6C",
    deep: "#A81E2B",
    mist: "rgba(255, 232, 234, ",
    glow: "rgba(255, 94, 108, ",
    edge: "rgba(168, 30, 43, "
  };

  var cacheStore = null;

  function createCanvas(size) {
    if (typeof document === "undefined" || !document.createElement) {
      return null;
    }
    var cv = document.createElement("canvas");
    cv.width = size;
    cv.height = size;
    return cv;
  }

  function getRadius(scale, tier) {
    var s = typeof scale === "number" && scale > 0 ? scale : 1;
    var t = typeof tier === "number" && tier >= 1 ? Math.min(tier, 5) : 1;
    return BASE_RADIUS * (1 + (t - 1) * 0.08) * s;
  }

  function pickPalette(state, valid) {
    if (valid === false) {
      return PALETTE_INVALID;
    }
    return state === "relic" ? PALETTE_RELIC : PALETTE_FROST;
  }

  function drawLayeredGlow(ctx, x, y, r, pal, alpha) {
    var grad = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
    grad.addColorStop(0, pal.mist + (alpha * 0.92) + ")");
    grad.addColorStop(0.32, pal.glow + (alpha * 0.56) + ")");
    grad.addColorStop(0.68, pal.edge + (alpha * 0.2) + ")");
    grad.addColorStop(1, pal.edge + "0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TWO_PI);
    ctx.fill();
  }

  function drawDiamond(ctx, x, y, rx, ry, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -ry);
    ctx.lineTo(rx, 0);
    ctx.lineTo(0, ry);
    ctx.lineTo(-rx, 0);
    ctx.closePath();
    ctx.restore();
  }

  function drawRingTrack(ctx, r, width, color, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }

  function drawSnowflakeCore(ctx, r, pal, angle, pulse) {
    var i, a, x1, y1, x2, y2, bx, by, arm;
    ctx.save();
    ctx.rotate(angle);
    ctx.lineCap = "round";

    // 六角内晶框
    ctx.beginPath();
    for (i = 0; i < 6; i++) {
      a = i * HEX_STEP;
      x1 = Math.cos(a) * r * 0.56;
      y1 = Math.sin(a) * r * 0.56;
      if (i === 0) {
        ctx.moveTo(x1, y1);
      } else {
        ctx.lineTo(x1, y1);
      }
    }
    ctx.closePath();
    ctx.strokeStyle = pal.glow + (0.45 + pulse * 0.2) + ")";
    ctx.lineWidth = r * 0.032;
    ctx.stroke();

    // 六向对称冰棱雪花枝
    for (i = 0; i < 6; i++) {
      a = i * HEX_STEP;
      arm = r * (0.64 + pulse * 0.03);
      x1 = Math.cos(a) * r * 0.12;
      y1 = Math.sin(a) * r * 0.12;
      x2 = Math.cos(a) * arm;
      y2 = Math.sin(a) * arm;

      ctx.strokeStyle = pal.deep;
      ctx.lineWidth = r * 0.045;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = pal.core;
      ctx.lineWidth = r * 0.018;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      bx = Math.cos(a) * r * 0.42;
      by = Math.sin(a) * r * 0.42;
      ctx.strokeStyle = pal.mid;
      ctx.lineWidth = r * 0.022;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a - 0.65) * r * 0.16, by + Math.sin(a - 0.65) * r * 0.16);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a + 0.65) * r * 0.16, by + Math.sin(a + 0.65) * r * 0.16);
      ctx.stroke();

      drawDiamond(ctx, x2, y2, r * 0.042, r * 0.078, a + Math.PI * 0.5);
      ctx.fillStyle = pal.core;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRuneArcs(ctx, r, pal, angle, arcCount, widthRatio, alpha) {
    var i, start, span;
    span = (TWO_PI / arcCount) * 0.52;
    ctx.save();
    ctx.rotate(angle);
    ctx.lineCap = "round";
    for (i = 0; i < arcCount; i++) {
      start = i * (TWO_PI / arcCount) - span * 0.5;
      ctx.strokeStyle = pal.glow + (alpha * 0.52) + ")";
      ctx.lineWidth = r * widthRatio * 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, start, start + span);
      ctx.stroke();

      ctx.strokeStyle = pal.mist + (alpha * 0.92) + ")";
      ctx.lineWidth = r * widthRatio;
      ctx.beginPath();
      ctx.arc(0, 0, r, start + 0.04, start + span - 0.04);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFrostMist(ctx, r, time, pal, intensity) {
    var i, phase, a, dist, px, py;
    for (i = 0; i < 9; i++) {
      phase = time * (0.5 + (i % 3) * 0.18) + i * 1.23;
      a = phase * 0.5 + i * (TWO_PI / 9);
      dist = r * (0.38 + 0.56 * ((Math.sin(phase * 0.9 + i) + 1) * 0.5));
      px = Math.cos(a) * dist;
      py = Math.sin(a) * dist;
      drawDiamond(ctx, px, py, r * 0.024, r * 0.044, a + phase * 0.9);
      ctx.fillStyle = pal.mist + (0.72 * intensity) + ")";
      ctx.fill();
    }
    for (i = 0; i < 3; i++) {
      a = time * 0.35 + i * (TWO_PI / 3) + 0.4;
      px = Math.cos(a) * r * 0.66;
      py = Math.sin(a) * r * 0.66;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.06, 0, TWO_PI);
      ctx.fillStyle = pal.glow + (0.18 * intensity) + ")";
      ctx.fill();
    }
  }

  function drawOuterIceOrb(ctx, r, time, pal, intensity, isRelic) {
    var speed = isRelic ? 1.18 : 0.72;
    var angle = -Math.PI * 0.5 + time * speed;
    var orbitR = r * 1.02;
    var ox = Math.cos(angle) * orbitR;
    var oy = Math.sin(angle) * orbitR;
    var orbR = r * (isRelic ? 0.155 : 0.13);

    // 尾迹弧光
    ctx.save();
    ctx.strokeStyle = pal.glow + (0.42 * intensity) + ")";
    ctx.lineWidth = r * 0.045;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, orbitR, angle - 0.85, angle);
    ctx.stroke();

    ctx.strokeStyle = pal.mist + (0.78 * intensity) + ")";
    ctx.lineWidth = r * 0.018;
    ctx.beginPath();
    ctx.arc(0, 0, orbitR, angle - 0.42, angle);
    ctx.stroke();
    ctx.restore();

    // 悬浮冰晶光球
    drawLayeredGlow(ctx, ox, oy, orbR * 2.1, pal, 0.65 * intensity);
    drawDiamond(ctx, ox, oy, orbR * 0.58, orbR * 0.86, angle + Math.PI * 0.5);
    ctx.fillStyle = pal.deep;
    ctx.fill();
    drawDiamond(ctx, ox, oy, orbR * 0.4, orbR * 0.62, angle + Math.PI * 0.5);
    ctx.fillStyle = pal.mid;
    ctx.fill();
    drawDiamond(ctx, ox, oy, orbR * 0.2, orbR * 0.34, angle + Math.PI * 0.5);
    ctx.fillStyle = pal.core;
    ctx.fill();
  }

  function buildAuraCanvas(pal) {
    var size = 256;
    var half = size * 0.5;
    var cv = createCanvas(size);
    var c;
    if (!cv) {
      return null;
    }
    c = cv.getContext("2d");
    drawLayeredGlow(c, half, half, half * 0.96, pal, 0.58);
    c.save();
    c.translate(half, half);
    drawRingTrack(c, half * 0.72, 3.6, pal.deep, 0.35);
    drawRingTrack(c, half * 0.72, 1.4, pal.core, 0.52);
    drawRingTrack(c, half * 0.56, 2.0, pal.mid, 0.32);
    c.restore();
    return cv;
  }

  function buildIceCrownCanvas(pal) {
    var size = 256;
    var half = size * 0.5;
    var ringR = half * 0.66;
    var cv = createCanvas(size);
    var c, i, ang, spikeLen, baseHalf, bx1, by1, bx2, by2, tx, ty, mx, my;
    if (!cv) { return null; }
    c = cv.getContext("2d");
    c.translate(half, half);
    // 10 irregular outward ice spikes around the crown
    var lens = [0.22, 0.16, 0.25, 0.14, 0.21, 0.18, 0.24, 0.15, 0.23, 0.17];
    for (i = 0; i < 10; i++) {
      ang = (i / 10) * TWO_PI - Math.PI * 0.48 + ((i % 2 === 0) ? 0.05 : -0.04);
      spikeLen = ringR * lens[i];
      baseHalf = 0.095 + (i % 3) * 0.02;
      bx1 = Math.cos(ang - baseHalf) * (ringR - 2);
      by1 = Math.sin(ang - baseHalf) * (ringR - 2);
      bx2 = Math.cos(ang + baseHalf) * (ringR - 2);
      by2 = Math.sin(ang + baseHalf) * (ringR - 2);
      tx = Math.cos(ang) * (ringR + spikeLen);
      ty = Math.sin(ang) * (ringR + spikeLen);
      mx = Math.cos(ang) * (ringR + spikeLen * 0.22);
      my = Math.sin(ang) * (ringR + spikeLen * 0.22);
      c.beginPath(); c.moveTo(bx1, by1); c.lineTo(tx, ty); c.lineTo(bx2, by2); c.closePath();
      c.fillStyle = pal.deep; c.fill();
      c.beginPath(); c.moveTo(bx1, by1); c.lineTo(tx, ty); c.lineTo(mx, my); c.closePath();
      c.fillStyle = pal.mid; c.fill();
      c.beginPath(); c.moveTo(bx1, by1); c.lineTo(tx, ty); c.strokeStyle = pal.core; c.lineWidth = 1.25; c.stroke();
    }
    // 3 longer hanging bottom icicles
    var icicleX = [-20, 0, 20];
    var icicleL = [24, 34, 22];
    for (i = 0; i < 3; i++) {
      var ix = icicleX[i], il = icicleL[i], iy = Math.sqrt(Math.max(1, ringR * ringR - ix * ix)) - 3;
      c.beginPath(); c.moveTo(ix - 5.2, iy); c.lineTo(ix, iy + il); c.lineTo(ix + 5.2, iy); c.closePath();
      c.fillStyle = pal.deep; c.fill();
      c.beginPath(); c.moveTo(ix - 5.2, iy); c.lineTo(ix, iy + il); c.lineTo(ix, iy + 2); c.closePath();
      c.fillStyle = pal.mid; c.fill();
      c.beginPath(); c.moveTo(ix - 4.8, iy); c.lineTo(ix, iy + il); c.strokeStyle = pal.core; c.lineWidth = 1.3; c.stroke();
    }
    return cv;
  }

  function buildCache() {
    cacheStore = {
      frost: buildAuraCanvas(PALETTE_FROST),
      relic: buildAuraCanvas(PALETTE_RELIC),
      invalid: buildAuraCanvas(PALETTE_INVALID),
      frostCrown: buildIceCrownCanvas(PALETTE_FROST),
      relicCrown: buildIceCrownCanvas(PALETTE_RELIC),
      invalidCrown: buildIceCrownCanvas(PALETTE_INVALID)
    };
    return cacheStore;
  }

  function draw(ctx, opts) {
    var cfg = opts || {};
    var state = cfg.state || "idle";
    var valid = cfg.valid !== false;
    var time = typeof cfg.time === "number" ? cfg.time : 0;
    var scale = typeof cfg.scale === "number" && cfg.scale > 0 ? cfg.scale : 1;
    var tier = typeof cfg.tier === "number" && cfg.tier >= 1 ? cfg.tier : 1;
    var r = getRadius(scale, tier);
    var pal = pickPalette(state, valid);
    var isRelic = state === "relic";
    var isActive = state === "active" || isRelic;
    var isGhost = state === "ghost";
    var pulse = (Math.sin(time * (isActive ? 4.2 : 2.1)) + 1) * 0.5;
    var intensity = isRelic ? 1.15 : (isActive ? 1.0 : (isGhost ? 0.58 : 0.85));
    var baseAlpha = typeof cfg.alpha === "number" ? cfg.alpha : 1;
    var aura;

    if (!cacheStore) {
      buildCache();
    }
    aura = !valid ? cacheStore.invalid : (isRelic ? cacheStore.relic : cacheStore.frost);
    var crown = !valid ? cacheStore.invalidCrown : (isRelic ? cacheStore.relicCrown : cacheStore.frostCrown);

    ctx.save();
    ctx.translate(cfg.x || 0, cfg.y || 0);
    if (typeof cfg.rotation === "number") {
      ctx.rotate(cfg.rotation);
    }
    ctx.globalAlpha = baseAlpha * (isGhost ? 0.56 : 1);

    // 底层能量光晕
    if (aura) {
      ctx.drawImage(aura, -r * 1.32, -r * 1.32, r * 2.64, r * 2.64);
    } else {
      drawLayeredGlow(ctx, 0, 0, r * 1.24, pal, 0.42 * intensity);
    }

    // 离屏预渲染冰棘皇冠与底部垂坠冰锥
    if (crown) {
      ctx.drawImage(crown, -r * 1.34, -r * 1.34, r * 2.68, r * 2.68);
    }

    // 双层反向旋转符文弧环
    drawRuneArcs(ctx, r * 0.96, pal, time * (isActive ? 0.48 : 0.24), 6, 0.022, 0.72 * intensity);
    drawRuneArcs(ctx, r * 0.78, pal, -time * (isActive ? 0.62 : 0.3), 6, 0.016, 0.65 * intensity);

    // 主能量环边
    drawRingTrack(ctx, r * 0.88, r * 0.068, pal.edge + "0.48)", intensity);
    drawRingTrack(ctx, r * 0.88, r * 0.032, pal.mid, 0.88 * intensity);
    drawRingTrack(ctx, r * 0.88, r * 0.014, pal.core, 0.95 * intensity);

    // 内置六角雪花/冰棱对称旋转符文
    drawSnowflakeCore(ctx, r * 0.84, pal, time * (isRelic ? 0.52 : 0.22), pulse);

    // 寒雾与悬浮微粒
    drawFrostMist(ctx, r * 0.92, time, pal, intensity);

    // 外环唯一冰晶悬浮光球
    drawOuterIceOrb(ctx, r * 0.94, time, pal, intensity, isRelic);

    // 中心凝霜亮点
    drawLayeredGlow(ctx, 0, 0, r * (0.24 + pulse * 0.06), pal, 0.78 * intensity);
    ctx.restore();
  }

  function getBounds(scale, tier) {
    var radius = getRadius(scale, tier) * 1.36;
    return {
      left: -radius,
      top: -radius,
      right: radius,
      bottom: radius,
      width: radius * 2,
      height: radius * 2,
      radius: radius
    };
  }

  var spec = {
    id: "ring-frost",
    label: "M11 冰霜附魔环",
    anchor: { x: 0.5, y: 0.5 },
    previewStates: ["idle", "active", "relic", "ghost"],
    buildCache: buildCache,
    draw: draw,
    getBounds: getBounds
  };

  if (global.NaiwaRingDefenseModels && typeof global.NaiwaRingDefenseModels.register === "function") {
    global.NaiwaRingDefenseModels.register("ring-frost", spec);
  }
})(window);
