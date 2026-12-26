(function (global) {
  "use strict";

  var ID = "ring-double";
  var LABEL = "M09 双分法环";
  var PREVIEW_STATES = ["idle", "active", "relic", "ghost"];
  var ANCHOR = { x: 0.5, y: 0.5 };
  var WING_ANGLE = Math.PI / 3; // +/-60 deg => 120 deg split
  var BASE_RADIUS = 64;
  var PI2 = Math.PI * 2;

  var PAL_GOLD = { core: "#FFFDF0", mid: "#FFE066", deep: "#D97706", rim: "#8C4B00", glow0: "rgba(255, 253, 240, 0.76)", glow1: "rgba(255, 224, 102, 0.36)", glow2: "rgba(217, 119, 6, 0.14)", glow3: "rgba(217, 119, 6, 0)" };
  var PAL_RED = { core: "#FFE8E8", mid: "#FF5C5C", deep: "#B31B1B", rim: "#5E0909", glow0: "rgba(255, 224, 224, 0.68)", glow1: "rgba(255, 92, 92, 0.34)", glow2: "rgba(179, 27, 27, 0.14)", glow3: "rgba(179, 27, 27, 0)" };
  var cache = null;

  function makeCanvas(size) {
    if (typeof document === "undefined" || !document.createElement) return null;
    var c = document.createElement("canvas");
    c.width = size; c.height = size;
    return c;
  }

  function buildAura(size, pal) {
    var c = makeCanvas(size); if (!c) return null;
    var gctx = c.getContext("2d"), half = size * 0.5;
    var grad = gctx.createRadialGradient(half, half, size * 0.04, half, half, half);
    grad.addColorStop(0, pal.glow0); grad.addColorStop(0.32, pal.glow1); grad.addColorStop(0.68, pal.glow2); grad.addColorStop(1, pal.glow3);
    gctx.fillStyle = grad; gctx.fillRect(0, 0, size, size);
    return c;
  }

  function buildOrb(size, pal) {
    var c = makeCanvas(size); if (!c) return null;
    var octx = c.getContext("2d"), h = size * 0.5;
    var halo = octx.createRadialGradient(h, h, size * 0.04, h, h, h);
    halo.addColorStop(0, pal.core); halo.addColorStop(0.28, pal.mid); halo.addColorStop(0.55, pal.glow1); halo.addColorStop(1, pal.glow3);
    octx.fillStyle = halo; octx.fillRect(0, 0, size, size);
    var r = size * 0.21;
    var sphere = octx.createRadialGradient(h - r * 0.3, h - r * 0.3, r * 0.1, h, h, r);
    sphere.addColorStop(0, "#FFFFFF"); sphere.addColorStop(0.38, pal.core); sphere.addColorStop(0.75, pal.mid); sphere.addColorStop(1, pal.deep);
    octx.beginPath(); octx.arc(h, h, r, 0, PI2); octx.fillStyle = sphere; octx.fill();
    octx.lineWidth = 1.2; octx.strokeStyle = pal.core; octx.stroke();
    return c;
  }

  function buildOuterRuneRing(size, pal) {
    var c = makeCanvas(size); if (!c) return null;
    var rctx = c.getContext("2d"), h = size * 0.5;
    rctx.translate(h, h);
    rctx.beginPath(); rctx.arc(0, 0, 46, 0, PI2); rctx.lineWidth = 7.2; rctx.strokeStyle = pal.rim; rctx.globalAlpha = 0.48; rctx.stroke();
    rctx.beginPath(); rctx.arc(0, 0, 46, 0, PI2); rctx.lineWidth = 2.3; rctx.strokeStyle = pal.mid; rctx.globalAlpha = 0.92; rctx.stroke();
    rctx.beginPath(); rctx.arc(0, 0, 36.5, 0, PI2); rctx.lineWidth = 1.4; rctx.strokeStyle = pal.core; rctx.globalAlpha = 0.82; rctx.stroke();
    for (var i = 0; i < 6; i += 1) {
      var ma = (i / 6) * PI2;
      var mx = Math.cos(ma) * 41.2, my = Math.sin(ma) * 41.2;
      rctx.save(); rctx.translate(mx, my); rctx.rotate(ma);
      rctx.globalAlpha = 0.95;
      rctx.beginPath(); rctx.arc(0, 0, 5.2, 0, PI2); rctx.fillStyle = pal.rim; rctx.fill();
      rctx.lineWidth = 1.5; rctx.strokeStyle = pal.mid; rctx.stroke();
      rctx.beginPath(); rctx.moveTo(2.8, 0); rctx.lineTo(0, -2.4); rctx.lineTo(-2.8, 0); rctx.lineTo(0, 2.4); rctx.closePath();
      rctx.fillStyle = pal.core; rctx.fill();
      rctx.restore();
    }
    for (var j = 0; j < 12; j += 1) {
      var ta = ((j + 0.5) / 12) * PI2;
      rctx.save(); rctx.rotate(ta); rctx.strokeStyle = pal.mid; rctx.globalAlpha = 0.65; rctx.lineWidth = 1.1;
      rctx.beginPath(); rctx.moveTo(39, 0); rctx.lineTo(43.5, 0); rctx.stroke();
      rctx.restore();
    }
    return c;
  }

  function buildInnerRuneRing(size, pal) {
    var c = makeCanvas(size); if (!c) return null;
    var rctx = c.getContext("2d"), h = size * 0.5;
    rctx.translate(h, h);
    for (var i = 0; i < 6; i += 1) {
      var a0 = (i / 6) * PI2 + 0.14, a1 = ((i + 1) / 6) * PI2 - 0.14;
      rctx.beginPath(); rctx.arc(0, 0, 30, a0, a1); rctx.lineWidth = 3.2; rctx.strokeStyle = pal.deep; rctx.globalAlpha = 0.7; rctx.stroke();
      rctx.beginPath(); rctx.arc(0, 0, 30, a0 + 0.04, a1 - 0.04); rctx.lineWidth = 1.4; rctx.strokeStyle = pal.core; rctx.globalAlpha = 0.92; rctx.stroke();
    }
    return c;
  }

  function buildCache() {
    cache = {
      auraGold: buildAura(168, PAL_GOLD), auraRed: buildAura(168, PAL_RED),
      orbGold: buildOrb(52, PAL_GOLD), orbRed: buildOrb(52, PAL_RED),
      outerGold: buildOuterRuneRing(128, PAL_GOLD), outerRed: buildOuterRuneRing(128, PAL_RED),
      innerGold: buildInnerRuneRing(96, PAL_GOLD), innerRed: buildInnerRuneRing(96, PAL_RED)
    };
    return cache;
  }

  function drawSplitWing(ctx, angle, pal, time, isActive, isRelic, pulse) {
    ctx.save(); ctx.rotate(angle);
    var tipX = isRelic ? 54 : 58;
    ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(26, -9.5); ctx.lineTo(tipX, -4.6); ctx.lineTo(tipX + 6, 0); ctx.lineTo(tipX, 4.6); ctx.lineTo(26, 9.5); ctx.closePath();
    ctx.fillStyle = pal.glow1; ctx.fill();
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    // Dual side guide rails (no solid center straight beam)
    for (var s = -1; s <= 1; s += 2) {
      ctx.beginPath(); ctx.moveTo(15, s * 2.4); ctx.lineTo(26, s * 9.5); ctx.lineTo(tipX, s * 4.6);
      ctx.lineWidth = 3.2; ctx.strokeStyle = pal.deep; ctx.stroke();
      ctx.lineWidth = 1.4 + pulse * 0.4; ctx.strokeStyle = pal.core; ctx.stroke();
    }
    // Dual-layer traveling chevron pulses
    var uBase = (time * (isActive ? 1.85 : 1.45)) % 1;
    for (var k = 0; k < 2; k += 1) {
      var u = (uBase + k * 0.5) % 1;
      var cx = 20 + u * (tipX - 24);
      ctx.beginPath(); ctx.moveTo(cx - 5.6, -5.0); ctx.lineTo(cx + 3.2, 0); ctx.lineTo(cx - 5.6, 5.0);
      ctx.lineWidth = 3.4; ctx.strokeStyle = pal.mid; ctx.stroke();
      ctx.lineWidth = 1.65; ctx.strokeStyle = pal.core; ctx.stroke();
    }
    ctx.restore();
  }

  function drawCorePrism(ctx, pal, pulse, time) {
    ctx.save();
    var p = 1 + pulse * 0.08 + Math.sin(time * 3.6) * 0.03;
    ctx.scale(p, p);
    var r = 13.5;
    var facets = [
      [[0, 0], [r, 0], [0, -r], pal.core], [[0, 0], [0, -r], [-r, 0], pal.mid],
      [[0, 0], [-r, 0], [0, r], pal.deep], [[0, 0], [0, r], [r, 0], pal.mid]
    ];
    for (var i = 0; i < facets.length; i += 1) {
      var f = facets[i];
      ctx.beginPath(); ctx.moveTo(f[0][0], f[0][1]); ctx.lineTo(f[1][0], f[1][1]); ctx.lineTo(f[2][0], f[2][1]); ctx.closePath();
      ctx.fillStyle = f[3]; ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(0, -r); ctx.lineTo(-r, 0); ctx.lineTo(0, r); ctx.closePath();
    ctx.lineWidth = 1.4; ctx.strokeStyle = pal.core; ctx.stroke();
    ctx.restore();
  }

  function draw(ctx, opts) {
    if (!cache) buildCache();
    opts = opts || {};
    var x = typeof opts.x === "number" ? opts.x : 0, y = typeof opts.y === "number" ? opts.y : 0;
    var scale = typeof opts.scale === "number" ? opts.scale : 1;
    var time = typeof opts.time === "number" ? opts.time : 0;
    var rotation = typeof opts.angle === "number" ? opts.angle : 0;
    var state = opts.state || "idle";
    var valid = opts.valid !== false;
    var pulse = typeof opts.pulse === "number" ? opts.pulse : 0;

    var isGhost = state === "ghost", isActive = state === "active", isRelic = state === "relic";
    var pal = valid ? PAL_GOLD : PAL_RED;
    var effScale = isRelic ? scale * 0.64 : scale;
    var bobY = isRelic ? Math.sin(time * 3.2) * 5 : 0;
    var alpha = isGhost ? 0.54 : 1;

    ctx.save();
    ctx.translate(x, y + bobY);
    ctx.scale(effScale, effScale);
    ctx.rotate(rotation);
    ctx.globalAlpha = alpha;

    var auraImg = valid ? cache.auraGold : cache.auraRed;
    if (auraImg) {
      var auraSize = (isActive ? 156 : 144) * (1 + pulse * 0.08 + Math.sin(time * 2.4) * 0.025);
      ctx.save(); ctx.globalAlpha = alpha * 0.68;
      ctx.drawImage(auraImg, -auraSize * 0.5, -auraSize * 0.5, auraSize, auraSize);
      ctx.restore();
    }

    var outerImg = valid ? cache.outerGold : cache.outerRed;
    if (outerImg) { ctx.save(); ctx.rotate(time * (isActive ? 0.75 : 0.34)); ctx.drawImage(outerImg, -64, -64, 128, 128); ctx.restore(); }

    var innerImg = valid ? cache.innerGold : cache.innerRed;
    if (innerImg) { ctx.save(); ctx.rotate(-time * (isActive ? 1.25 : 0.55)); ctx.drawImage(innerImg, -48, -48, 96, 96); ctx.restore(); }

    // Dual 120-deg (+/-60 deg) split energy wings (strictly NO 0-deg slot)
    drawSplitWing(ctx, -WING_ANGLE, pal, time, isActive, isRelic, pulse);
    drawSplitWing(ctx, WING_ANGLE, pal, time, isActive, isRelic, pulse);

    drawCorePrism(ctx, pal, pulse, time);

    var orbImg = valid ? cache.orbGold : cache.orbRed;
    var orbOrbitR = 54.5, orbBase = Math.PI * 0.5 + time * (isActive ? 0.95 : 0.42), orbSize = 22;
    for (var j = 0; j < 2; j += 1) {
      var oa = orbBase + j * Math.PI, ox = Math.cos(oa) * orbOrbitR, oy = Math.sin(oa) * orbOrbitR;
      if (orbImg) ctx.drawImage(orbImg, ox - orbSize * 0.5, oy - orbSize * 0.5, orbSize, orbSize);
    }

    if (!valid) {
      ctx.save();
      if (ctx.setLineDash) ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.arc(0, 0, 62, 0, PI2); ctx.lineWidth = 2.4; ctx.strokeStyle = "#FF4D4D"; ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function getBounds(scale) {
    var r = BASE_RADIUS * (typeof scale === "number" ? scale : 1);
    return { width: r * 2, height: r * 2, radius: r };
  }

  var spec = {
    id: ID, label: LABEL, anchor: ANCHOR, previewStates: PREVIEW_STATES,
    buildCache: buildCache, draw: draw, getBounds: getBounds
  };

  if (global.NaiwaRingDefenseModels && typeof global.NaiwaRingDefenseModels.register === "function") {
    global.NaiwaRingDefenseModels.register(ID, spec);
  }
})(window);
