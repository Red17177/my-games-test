(function (global) {
  "use strict";

  var BASE_R = 46;
  var CACHE_LOGICAL = 156;
  var DPR = 2;
  var TAU = Math.PI * 2;

  var PAL_CYAN = { core: "#E8FBFF", mid: "#6BE7FF", deep: "#1B8EC7", coreRgb: "232,251,255", midRgb: "107,231,255", deepRgb: "27,142,199", edgeRgb: "24,79,120" };
  var PAL_RED = { core: "#FFE8E8", mid: "#FF6B78", deep: "#C72A3E", coreRgb: "255,232,232", midRgb: "255,107,120", deepRgb: "199,42,62", edgeRgb: "110,18,32" };
  var cache = null;

  function rgba(rgb, a) { return "rgba(" + rgb + "," + a + ")"; }

  function makeCanvas() {
    if (typeof document === "undefined" || !document.createElement) return null;
    var c = document.createElement("canvas");
    c.width = CACHE_LOGICAL * DPR; c.height = CACHE_LOGICAL * DPR;
    var g = c.getContext("2d");
    g.scale(DPR, DPR);
    g.translate(CACHE_LOGICAL * 0.5, CACHE_LOGICAL * 0.5);
    return { canvas: c, ctx: g };
  }

  function strokeGlowCircle(g, r, w, p, a) {
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.lineWidth = w * 3.2; g.strokeStyle = rgba(p.deepRgb, a * 0.22); g.stroke();
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.lineWidth = w * 1.9; g.strokeStyle = rgba(p.midRgb, a * 0.45); g.stroke();
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.lineWidth = w; g.strokeStyle = rgba(p.coreRgb, a * 0.92); g.stroke();
  }

  function buildBaseLayer(p) {
    var obj = makeCanvas();
    if (!obj) return null;
    var g = obj.ctx;
    var aura = g.createRadialGradient(0, 0, BASE_R * 0.2, 0, 0, BASE_R * 1.62);
    aura.addColorStop(0, rgba(p.coreRgb, 0.22)); aura.addColorStop(0.45, rgba(p.midRgb, 0.16));
    aura.addColorStop(0.75, rgba(p.deepRgb, 0.08)); aura.addColorStop(1, rgba(p.deepRgb, 0));
    g.fillStyle = aura; g.beginPath(); g.arc(0, 0, BASE_R * 1.62, 0, TAU); g.fill();

    g.beginPath(); g.arc(0, 0, BASE_R * 1.04, 0, TAU); g.lineWidth = 7.5; g.strokeStyle = rgba(p.edgeRgb, 0.55); g.stroke();
    strokeGlowCircle(g, BASE_R * 1.04, 1.6, p, 0.96);
    strokeGlowCircle(g, BASE_R * 0.88, 1.2, p, 0.78);
    strokeGlowCircle(g, BASE_R * 0.62, 1.35, p, 0.88);
    g.beginPath(); g.arc(0, 0, BASE_R * 0.62, 0, TAU); g.lineWidth = 1.0; g.strokeStyle = rgba(p.coreRgb, 0.94); g.stroke();
    strokeGlowCircle(g, BASE_R * 0.36, 0.9, p, 0.58);

    for (var i = 0; i < 6; i++) {
      var a0 = (i * TAU) / 6 + 0.12, a1 = a0 + 0.72;
      g.beginPath(); g.arc(0, 0, BASE_R * 1.14, a0, a1); g.lineWidth = 4.4; g.strokeStyle = rgba(p.edgeRgb, 0.52); g.stroke();
      g.beginPath(); g.arc(0, 0, BASE_R * 1.14, a0, a1); g.lineWidth = 2.0; g.strokeStyle = rgba(p.midRgb, 0.86); g.stroke();
      g.beginPath(); g.arc(0, 0, BASE_R * 1.14, a0 + 0.04, a1 - 0.04); g.lineWidth = 0.9; g.strokeStyle = rgba(p.coreRgb, 0.92); g.stroke();
      g.beginPath(); g.arc(0, 0, BASE_R * 0.96, a0 + 0.08, a1 - 0.08); g.lineWidth = 1.8; g.strokeStyle = rgba(p.midRgb, 0.76); g.stroke();
    }
    return obj.canvas;
  }

  function drawRuneGlyph(g, kind, s, p) {
    g.beginPath();
    if (kind === 0) {
      g.moveTo(0, -s); g.lineTo(s * 0.62, 0); g.lineTo(0, s); g.lineTo(-s * 0.62, 0); g.closePath();
      g.moveTo(0, -s * 0.55); g.lineTo(0, s * 0.55);
    } else if (kind === 1) {
      g.moveTo(-s * 0.65, s * 0.75); g.lineTo(0, -s * 0.85); g.lineTo(s * 0.65, s * 0.75);
      g.moveTo(-s * 0.5, s * 0.15); g.lineTo(s * 0.5, s * 0.15);
    } else {
      g.moveTo(-s * 0.55, -s * 0.75); g.lineTo(0, 0); g.lineTo(s * 0.55, -s * 0.75);
      g.moveTo(-s * 0.55, s * 0.75); g.lineTo(0, 0); g.lineTo(s * 0.55, s * 0.75);
    }
    g.lineWidth = 2.6; g.strokeStyle = rgba(p.deepRgb, 0.36); g.stroke();
    g.lineWidth = 1.25; g.strokeStyle = rgba(p.coreRgb, 0.88); g.stroke();
  }

  function buildRuneLayer(p) {
    var obj = makeCanvas();
    if (!obj) return null;
    var g = obj.ctx, count = 12, r = BASE_R * 0.75;
    g.lineCap = "round"; g.lineJoin = "round";
    for (var i = 0; i < count; i++) {
      var ang = (i * TAU) / count;
      g.save(); g.rotate(ang); g.translate(0, -r); drawRuneGlyph(g, i % 3, 3.6, p); g.restore();
    }
    return obj.canvas;
  }

  function buildCache() {
    cache = { cyanBase: buildBaseLayer(PAL_CYAN), cyanRune: buildRuneLayer(PAL_CYAN), redBase: buildBaseLayer(PAL_RED), redRune: buildRuneLayer(PAL_RED) };
    return cache;
  }

  function drawGuideRail(ctx, angle, p, time, boost, isActive) {
    ctx.save();
    ctx.rotate(angle);
    var rStart = BASE_R * 0.24, rEnd = BASE_R * (1.28 + boost * 0.22), halfW = 6.2 + boost * 1.4;
    var channel = ctx.createLinearGradient(rStart, 0, rEnd, 0);
    channel.addColorStop(0, rgba(p.coreRgb, 0.14 + boost * 0.2));
    channel.addColorStop(0.55, rgba(p.midRgb, 0.34 + boost * 0.32));
    channel.addColorStop(1, rgba(p.coreRgb, 0.04));
    ctx.fillStyle = channel;
    ctx.beginPath(); ctx.moveTo(rStart, -halfW); ctx.lineTo(rEnd - 10, -halfW * 0.72); ctx.lineTo(rEnd, 0); ctx.lineTo(rEnd - 10, halfW * 0.72); ctx.lineTo(rStart, halfW); ctx.closePath(); ctx.fill();

    for (var s = -1; s <= 1; s += 2) {
      ctx.beginPath(); ctx.moveTo(rStart + 2, s * halfW); ctx.lineTo(rEnd - 12, s * halfW * 0.76);
      ctx.lineWidth = 3.0; ctx.strokeStyle = rgba(p.deepRgb, 0.28 + boost * 0.25); ctx.stroke();
      ctx.lineWidth = 1.25; ctx.strokeStyle = rgba(p.coreRgb, 0.78 + boost * 0.2); ctx.stroke();
    }

    var flow = (time * (isActive ? 2.6 : 1.15)) % 1;
    for (var k = 0; k < 2; k++) {
      var px = rStart + 8 + ((flow + k * 0.5) % 1) * (rEnd - rStart - 22);
      var pa = Math.sin(((flow + k * 0.5) % 1) * Math.PI) * (0.65 + boost * 0.35);
      ctx.beginPath(); ctx.moveTo(px - 5.5, -5.2); ctx.lineTo(px + 2.5, 0); ctx.lineTo(px - 5.5, 5.2);
      ctx.lineWidth = 2.0; ctx.strokeStyle = rgba(p.coreRgb, pa); ctx.stroke();
    }

    var tipX = rEnd + 6;
    ctx.beginPath(); ctx.moveTo(tipX - 15, -10.5); ctx.lineTo(tipX, 0); ctx.lineTo(tipX - 15, 10.5); ctx.lineTo(tipX - 10, 0); ctx.closePath();
    ctx.fillStyle = rgba(p.midRgb, 0.42 + boost * 0.38); ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(p.coreRgb, 0.96); ctx.stroke();
    ctx.restore();
  }

  function drawOuterOrb(ctx, orbAngle, p, boost) {
    var orbitR = BASE_R * 1.04, ox = Math.cos(orbAngle) * orbitR, oy = Math.sin(orbAngle) * orbitR;
    ctx.beginPath(); ctx.arc(0, 0, orbitR, orbAngle - 0.55, orbAngle); ctx.lineWidth = 3.8; ctx.strokeStyle = rgba(p.midRgb, 0.25 + boost * 0.25); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, orbitR, orbAngle - 0.32, orbAngle); ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(p.coreRgb, 0.72 + boost * 0.25); ctx.stroke();
    var rGlow = 13.5 + boost * 5.5;
    var g = ctx.createRadialGradient(ox, oy, 0.8, ox, oy, rGlow);
    g.addColorStop(0, rgba(p.coreRgb, 1)); g.addColorStop(0.28, rgba(p.midRgb, 0.86)); g.addColorStop(0.62, rgba(p.deepRgb, 0.32)); g.addColorStop(1, rgba(p.deepRgb, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ox, oy, rGlow, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(ox, oy, 4.2 + boost * 1.2, 0, TAU); ctx.fillStyle = p.core; ctx.fill();
  }

  function drawCenterPrism(ctx, angle, p, boost) {
    ctx.save(); ctx.rotate(angle);
    var rL = 13 + boost * 4.5, rS = 8.5 + boost * 2.5;
    var sOut = 16.5 + boost * 7.0, sIn = 2.6 + boost * 1.0;
    ctx.beginPath();
    ctx.moveTo(sOut, 0); ctx.lineTo(sIn, -sIn); ctx.lineTo(0, -sOut * 0.82); ctx.lineTo(-sIn, -sIn);
    ctx.lineTo(-sOut * 0.86, 0); ctx.lineTo(-sIn, sIn); ctx.lineTo(0, sOut * 0.82); ctx.lineTo(sIn, sIn);
    ctx.closePath();
    ctx.fillStyle = rgba(p.midRgb, 0.48 + boost * 0.32); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sOut * 0.68, 0); ctx.lineTo(sIn * 0.55, -sIn * 0.55); ctx.lineTo(0, -sOut * 0.56); ctx.lineTo(-sIn * 0.55, -sIn * 0.55);
    ctx.lineTo(-sOut * 0.58, 0); ctx.lineTo(-sIn * 0.55, sIn * 0.55); ctx.lineTo(0, sOut * 0.56); ctx.lineTo(sIn * 0.55, sIn * 0.55);
    ctx.closePath();
    ctx.fillStyle = rgba(p.coreRgb, 0.92); ctx.fill();
    ctx.beginPath(); ctx.moveTo(rL, 0); ctx.lineTo(0, -rS); ctx.lineTo(-rL * 0.8, 0); ctx.lineTo(0, rS); ctx.closePath();
    ctx.fillStyle = rgba(p.coreRgb, 0.34 + boost * 0.42); ctx.fill();
    ctx.lineWidth = 1.35; ctx.strokeStyle = rgba(p.coreRgb, 0.96); ctx.stroke();
    ctx.restore();
  }

  function draw(ctx, opts) {
    if (!ctx) return;
    var o = opts || {};
    var x = o.x || 0, y = o.y || 0, scale = o.scale == null ? 1 : o.scale, time = o.time || 0;
    var state = o.state || "idle", angle = o.angle || 0;
    var isGhost = state === "ghost", isRelic = state === "relic", isActive = state === "active";
    var isBad = isGhost && o.valid === false;
    var p = isBad ? PAL_RED : PAL_CYAN;
    var pulse = o.pulse == null ? 0 : Math.max(0, Math.min(1, o.pulse));
    if (isActive && pulse < 0.25) pulse = 0.55 + 0.45 * Math.sin(time * 9.0);
    var boost = isActive ? Math.max(0.35, pulse) : pulse * 0.65;

    if (!cache) buildCache();
    var effScale = isRelic ? scale * 0.62 : scale;
    var bobY = isRelic ? Math.sin(time * 3.1) * 5.0 : 0;

    ctx.save();
    ctx.translate(x, y + bobY);
    ctx.scale(effScale, effScale);
    ctx.globalAlpha = isGhost ? 0.58 : (isRelic ? 0.94 : 1);
    ctx.lineCap = "round"; ctx.lineJoin = "round";

    var baseImg = isBad ? cache.redBase : cache.cyanBase;
    var runeImg = isBad ? cache.redRune : cache.cyanRune;
    var half = CACHE_LOGICAL * 0.5;

    if (baseImg) { ctx.save(); ctx.rotate(time * (isActive ? 0.55 : 0.24)); ctx.drawImage(baseImg, -half, -half, CACHE_LOGICAL, CACHE_LOGICAL); ctx.restore(); }
    if (isActive || boost > 0.2) {
      ctx.beginPath(); ctx.arc(0, 0, BASE_R * (0.92 + boost * 0.54), 0, TAU);
      ctx.lineWidth = 5.0 * boost; ctx.strokeStyle = rgba(p.midRgb, 0.34 * boost); ctx.stroke();
      ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(p.coreRgb, 0.85 * boost); ctx.stroke();
    }
    if (runeImg) { ctx.save(); ctx.rotate(-time * (isActive ? 0.85 : 0.38)); ctx.drawImage(runeImg, -half, -half, CACHE_LOGICAL, CACHE_LOGICAL); ctx.restore(); }
    if (isGhost) {
      ctx.save(); ctx.setLineDash([7, 6]); ctx.beginPath(); ctx.arc(0, 0, BASE_R * 1.24, 0, TAU);
      ctx.lineWidth = 1.8; ctx.strokeStyle = rgba(p.midRgb, 0.9); ctx.stroke(); ctx.restore();
    }

    drawGuideRail(ctx, angle, p, time, boost, isActive);
    drawCenterPrism(ctx, angle, p, boost);
    drawOuterOrb(ctx, time * (isActive ? 2.15 : 1.05) + 0.6, p, boost);
    ctx.restore();
  }

  function getBounds(scale, tier) {
    var s = scale == null ? 1 : scale, t = tier === "relic" ? 0.62 : 1, r = BASE_R * 1.48 * s * t;
    return { width: r * 2, height: r * 2, radius: r };
  }

  var spec = {
    id: "ring-mirror", label: "M08 折射法环", anchor: { x: 0.5, y: 0.5 },
    previewStates: ["idle", "active", "relic", "ghost"],
    buildCache: buildCache, draw: draw, getBounds: getBounds
  };

  if (global && global.NaiwaRingDefenseModels && typeof global.NaiwaRingDefenseModels.register === "function") {
    global.NaiwaRingDefenseModels.register("ring-mirror", spec);
  }
})(window);
