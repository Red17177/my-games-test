(function (global) {
  "use strict";

  var DEG = Math.PI / 180;
  var TAU = Math.PI * 2;
  var WING_ANGLES = [-55 * DEG, 0, 55 * DEG];
  var ORB_BASE = [0, TAU / 3, TAU * 2 / 3];
  var BASE_R = 44;
  var CACHE_SZ = 168;
  var ORB_SZ = 48;

  var PAL_NORMAL = { hi: "#FFD6FA", mid: "#E066FF", deep: "#9B30FF", dark: "#4B127A", core: "#FFFFFF", glowHi: "rgba(255,214,250,0.72)", glowMid: "rgba(224,102,255,0.34)", glowOut: "rgba(155,48,255,0)" };
  var PAL_RELIC = { hi: "#FFF5DF", mid: "#D792FF", deep: "#8E33EA", dark: "#3B0D6B", core: "#FFFFFF", accent: "#F8D17E", glowHi: "rgba(255,238,196,0.72)", glowMid: "rgba(196,122,255,0.34)", glowOut: "rgba(117,40,200,0)" };
  var PAL_INVALID = { hi: "#FFE4E8", mid: "#FF5A6F", deep: "#B31B32", dark: "#470A16", core: "#FFF0F2", glowHi: "rgba(255,90,111,0.58)", glowMid: "rgba(179,27,50,0.24)", glowOut: "rgba(179,27,50,0)" };
  var cache = null;

  function makeCanvas(w, h) {
    if (typeof document === "undefined" || !document.createElement) return null;
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    return c;
  }

  function makeHalo(size, pal, outerBoost) {
    var c = makeCanvas(size, size); if (!c) return null;
    var g = c.getContext("2d"), half = size * 0.5;
    var grad = g.createRadialGradient(half, half, 4, half, half, half);
    grad.addColorStop(0, pal.glowHi); grad.addColorStop(0.32, pal.glowMid); grad.addColorStop(0.68, outerBoost); grad.addColorStop(1, pal.glowOut);
    g.fillStyle = grad; g.fillRect(0, 0, size, size);
    return c;
  }

  function makeOrbSprite(size, pal) {
    var c = makeCanvas(size, size); if (!c) return null;
    var g = c.getContext("2d"), h = size * 0.5;
    var grad = g.createRadialGradient(h, h, 1, h, h, h);
    grad.addColorStop(0, pal.core); grad.addColorStop(0.24, pal.hi); grad.addColorStop(0.52, pal.mid); grad.addColorStop(0.8, pal.glowMid); grad.addColorStop(1, pal.glowOut);
    g.fillStyle = grad; g.fillRect(0, 0, size, size);
    return c;
  }

  function buildCache() {
    cache = {
      haloNormal: makeHalo(CACHE_SZ, PAL_NORMAL, "rgba(155,48,255,0.14)"),
      haloRelic: makeHalo(CACHE_SZ, PAL_RELIC, "rgba(248,209,126,0.14)"),
      haloInvalid: makeHalo(CACHE_SZ, PAL_INVALID, "rgba(179,27,50,0.12)"),
      orbNormal: makeOrbSprite(ORB_SZ, PAL_NORMAL),
      orbRelic: makeOrbSprite(ORB_SZ, PAL_RELIC),
      orbInvalid: makeOrbSprite(ORB_SZ, PAL_INVALID),
      size: CACHE_SZ
    };
    return cache;
  }

  function tracePoly(ctx, r, sides, rot) {
    ctx.beginPath();
    for (var i = 0; i < sides; i++) {
      var a = rot + (i / sides) * TAU;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  }

  function traceStar(ctx, rOut, rIn, points, rot) {
    var total = points * 2;
    ctx.beginPath();
    for (var i = 0; i < total; i++) {
      var a = rot + (i / total) * TAU, r = (i % 2 === 0) ? rOut : rIn;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  }

  function drawRuneGlyph(ctx, r, ang, kind, color) {
    ctx.save(); ctx.rotate(ang); ctx.translate(r, 0);
    ctx.strokeStyle = color; ctx.lineWidth = 1.15; ctx.beginPath();
    if (kind === 0) { ctx.moveTo(-2.2, -3.2); ctx.lineTo(2.2, 0); ctx.lineTo(-2.2, 3.2); }
    else if (kind === 1) { ctx.moveTo(0, -3.4); ctx.lineTo(2.4, 0); ctx.lineTo(0, 3.4); ctx.lineTo(-2.4, 0); ctx.closePath(); }
    else { ctx.moveTo(-2.4, -2.8); ctx.lineTo(2.4, 2.8); ctx.moveTo(-2.4, 2.8); ctx.lineTo(2.4, -2.8); }
    ctx.stroke(); ctx.restore();
  }

  function drawSalvoWing(ctx, ang, pal, energy, invalid) {
    ctx.save(); ctx.rotate(ang);
    var tipX = 50.5 + energy * 3.2;
    ctx.beginPath();
    ctx.moveTo(21, -7.8); ctx.lineTo(39, -6.2); ctx.lineTo(tipX, -2.4); ctx.lineTo(44, 0);
    ctx.lineTo(tipX, 2.4); ctx.lineTo(39, 6.2); ctx.lineTo(21, 7.8); ctx.lineTo(26, 0); ctx.closePath();
    var grad = ctx.createLinearGradient(20, 0, tipX, 0);
    grad.addColorStop(0, pal.deep); grad.addColorStop(0.55, pal.mid); grad.addColorStop(1, pal.hi);
    ctx.fillStyle = invalid ? "rgba(179,27,50,0.48)" : "rgba(155,48,255,0.34)"; ctx.fill();
    ctx.lineWidth = 1.65; ctx.strokeStyle = grad; ctx.stroke();

    ctx.strokeStyle = pal.core; ctx.lineWidth = 1.35 + energy * 0.5;
    ctx.beginPath(); ctx.moveTo(27.5, 0); ctx.lineTo(46.5 + energy * 3.8, 0); ctx.stroke();
    ctx.restore();
  }

  function drawCore(ctx, r, pal, t, relic) {
    ctx.save(); ctx.rotate(Math.sin(t * 1.4) * 0.14);
    var hexR = r * 0.76;
    tracePoly(ctx, hexR, 6, -Math.PI * 0.5);
    var g = ctx.createLinearGradient(-hexR, -hexR, hexR, hexR);
    g.addColorStop(0, pal.hi); g.addColorStop(0.45, pal.mid); g.addColorStop(1, pal.deep);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 1.4; ctx.strokeStyle = relic ? pal.accent : pal.hi; ctx.stroke();
    traceStar(ctx, r * 1.15, r * 0.28, 8, t * 0.65);
    ctx.fillStyle = "#FFB8F5"; ctx.fill();
    traceStar(ctx, r * 0.78, r * 0.18, 8, t * 0.65 + Math.PI / 8);
    ctx.fillStyle = "#FFF8E6"; ctx.fill();
    ctx.restore();
  }

  function drawOrbs(ctx, orbitR, orbitRot, pal, sprite, energy, relic) {
    for (var i = 0; i < 3; i++) {
      var a = ORB_BASE[i] + orbitRot, x = Math.cos(a) * orbitR, y = Math.sin(a) * orbitR;
      ctx.beginPath(); ctx.arc(0, 0, orbitR, a - 0.34, a - 0.04);
      ctx.strokeStyle = pal.mid; ctx.lineWidth = 2.4; ctx.stroke();
      if (sprite) { var gs = 26 + energy * 6; ctx.drawImage(sprite, x - gs * 0.5, y - gs * 0.5, gs, gs); }
      var rOrb = 5.4 + energy * 1.1;
      ctx.beginPath(); ctx.arc(x, y, rOrb, 0, TAU);
      var og = ctx.createRadialGradient(x - 1.6, y - 1.8, 0.8, x, y, rOrb);
      og.addColorStop(0, pal.core); og.addColorStop(0.45, pal.hi); og.addColorStop(0.85, pal.mid); og.addColorStop(1, pal.deep);
      ctx.fillStyle = og; ctx.fill();
      ctx.lineWidth = 1.1; ctx.strokeStyle = relic ? pal.accent : pal.hi; ctx.stroke();
    }
  }

  function draw(ctx, opts) {
    if (!ctx) return;
    if (!cache) buildCache();
    opts = opts || {};
    var state = opts.state || "idle", invalid = opts.valid === false;
    var relic = !invalid && state === "relic", active = !invalid && (state === "active" || relic), ghost = state === "ghost";
    var scale = (typeof opts.scale === "number" ? opts.scale : 1) * (relic ? 0.64 : 1);
    var t = typeof opts.time === "number" ? opts.time : 0;
    var aim = typeof opts.angle === "number" ? opts.angle : 0;
    var x = opts.x || 0, y = (opts.y || 0) + (relic ? Math.sin(t * 3.1) * 5 : 0);

    var pal = invalid ? PAL_INVALID : (relic ? PAL_RELIC : PAL_NORMAL);
    var halo = invalid ? cache.haloInvalid : (relic ? cache.haloRelic : cache.haloNormal);
    var orbSprite = invalid ? cache.orbInvalid : (relic ? cache.orbRelic : cache.orbNormal);
    var pulse = 0.5 + 0.5 * Math.sin(t * (active ? 4.4 : 2.1));
    var energy = active ? (0.58 + pulse * 0.42) : (0.12 + pulse * 0.16);

    ctx.save();
    ctx.translate(x, y); ctx.scale(scale, scale);
    if (ghost) ctx.globalAlpha *= invalid ? 0.66 : 0.48;

    if (halo) { var hs = cache.size * (0.94 + energy * 0.08); ctx.drawImage(halo, -hs * 0.5, -hs * 0.5, hs, hs); }

    ctx.save(); ctx.rotate(t * 0.32);
    ctx.beginPath(); ctx.arc(0, 0, 41.5, 0, TAU); ctx.strokeStyle = pal.dark; ctx.lineWidth = 5.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 41.5, 0, TAU); ctx.strokeStyle = pal.mid; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 31.0, 0, TAU); ctx.strokeStyle = pal.hi; ctx.lineWidth = 1.25; ctx.stroke();
    for (var tIdx = 0; tIdx < 24; tIdx++) {
      var ta = (tIdx / 24) * TAU;
      ctx.beginPath(); ctx.moveTo(Math.cos(ta) * 34.8, Math.sin(ta) * 34.8); ctx.lineTo(Math.cos(ta) * 38.0, Math.sin(ta) * 38.0);
      ctx.strokeStyle = pal.mid; ctx.lineWidth = 0.85; ctx.stroke();
    }
    for (var m = 0; m < 6; m++) {
      var ma = (m / 6) * TAU, mx = Math.cos(ma) * 36.2, my = Math.sin(ma) * 36.2;
      ctx.save(); ctx.translate(mx, my); ctx.rotate(ma);
      ctx.beginPath(); ctx.arc(0, 0, 5.2, 0, TAU); ctx.fillStyle = pal.dark; ctx.fill();
      ctx.lineWidth = 2.0; ctx.strokeStyle = pal.mid; ctx.stroke();
      ctx.lineWidth = 0.9; ctx.strokeStyle = pal.hi; ctx.stroke();
      traceStar(ctx, 3.0, 1.1, 3, 0); ctx.fillStyle = pal.core; ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    ctx.save(); ctx.rotate(-t * 0.54);
    tracePoly(ctx, 30.5, 6, 0); ctx.strokeStyle = pal.mid; ctx.lineWidth = 1.35; ctx.stroke();
    tracePoly(ctx, 30.5, 6, Math.PI / 6); ctx.strokeStyle = pal.hi; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.restore();

    ctx.save(); ctx.rotate(aim);
    for (k = 0; k < 3; k++) drawSalvoWing(ctx, WING_ANGLES[k], pal, energy, invalid);
    ctx.restore();

    ctx.save(); ctx.rotate(t * 0.92);
    ctx.beginPath(); ctx.arc(0, 0, 20.5, 0, TAU); ctx.strokeStyle = relic ? pal.accent : pal.hi; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();

    drawCore(ctx, 13.2 + energy * 1.1, pal, t, relic);
    drawOrbs(ctx, BASE_R, aim + t * 0.44, pal, orbSprite, energy, relic);

    if (invalid) {
      ctx.strokeStyle = PAL_INVALID.hi; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-18, -18); ctx.lineTo(18, 18); ctx.moveTo(18, -18); ctx.lineTo(-18, 18); ctx.stroke();
    }
    ctx.restore();
  }

  function getBounds(scale) {
    var r = 60 * (typeof scale === "number" ? scale : 1);
    return { width: r * 2, height: r * 2, radius: r };
  }

  var spec = {
    id: "ring-triple", label: "M10 三分法环", anchor: { x: 0.5, y: 0.5 },
    previewStates: ["idle", "active", "relic", "ghost"],
    buildCache: buildCache, draw: draw, getBounds: getBounds
  };

  if (global && global.NaiwaRingDefenseModels && typeof global.NaiwaRingDefenseModels.register === "function") {
    global.NaiwaRingDefenseModels.register("ring-triple", spec);
  }
})(window);
