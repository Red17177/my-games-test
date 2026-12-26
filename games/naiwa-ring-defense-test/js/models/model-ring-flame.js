(function (global) {
  "use strict";

  var REGISTRY = global && global.NaiwaRingDefenseModels;
  if (!REGISTRY || typeof REGISTRY.register !== "function") {
    return;
  }

  var TAU = Math.PI * 2;
  var BASE_RADIUS = 56;
  var _cache = null;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function createGlowCanvas(size, innerHex, midHex, outerRgba) {
    if (typeof document === "undefined" || !document.createElement) {
      return null;
    }
    var c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    var g = c.getContext("2d");
    var half = size * 0.5;
    var grad = g.createRadialGradient(half, half, 1, half, half, half);
    grad.addColorStop(0.0, innerHex);
    grad.addColorStop(0.42, midHex);
    grad.addColorStop(0.76, outerRgba);
    grad.addColorStop(1.0, "rgba(198,40,20,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  function buildCache() {
    var i;
    var arcs = [];
    for (i = 0; i < 11; i++) {
      arcs.push({
        angle: (i / 11) * TAU,
        span: 0.26 + ((i % 3) * 0.07),
        height: 13 + ((i * 7) % 9),
        phase: i * 1.13
      });
    }

    var runes = [];
    for (i = 0; i < 12; i++) {
      runes.push({
        angle: (i / 12) * TAU,
        size: i % 2 === 0 ? 7.2 : 4.8,
        flip: i % 2 === 0 ? 1 : -1
      });
    }

    var embers = [];
    for (i = 0; i < 16; i++) {
      var seed = (i * 37 + 13) % 100;
      embers.push({
        angle: (i / 16) * TAU + (seed * 0.008),
        speed: 0.35 + (seed % 9) * 0.055,
        drift: 16 + (seed % 14),
        radius: 1.2 + (seed % 4) * 0.48,
        phase: (i * 0.29) % 1,
        sway: 0.14 + (seed % 5) * 0.04
      });
    }

    _cache = {
      arcs: arcs,
      runes: runes,
      embers: embers,
      glowWarm: createGlowCanvas(160, "rgba(255,230,199,0.52)", "rgba(255,120,51,0.34)", "rgba(198,40,20,0.12)"),
      glowRelic: createGlowCanvas(176, "rgba(255,244,218,0.68)", "rgba(255,152,58,0.42)", "rgba(198,40,20,0.18)"),
      glowWarn: createGlowCanvas(160, "rgba(255,190,190,0.48)", "rgba(235,54,54,0.32)", "rgba(150,14,24,0.12)")
    };
    return _cache;
  }

  function ensureCache() {
    return _cache || buildCache();
  }

  function getPalette(state, isInvalid) {
    if (isInvalid) {
      return {
        core: "#FFE0E0",
        bright: "#FF6B6B",
        mid: "#E02430",
        deep: "#7A0A14",
        ember: "#FF9B9B",
        tail: "rgba(224,36,48,0.48)",
        alpha: 0.92,
        glowKey: "glowWarn"
      };
    }
    if (state === "relic") {
      return {
        core: "#FFF6E0",
        bright: "#FFD27D",
        mid: "#FF6D24",
        deep: "#A81C0C",
        ember: "#FFE4A3",
        tail: "rgba(255,130,45,0.56)",
        alpha: 1.0,
        glowKey: "glowRelic"
      };
    }
    if (state === "ghost") {
      return {
        core: "#FFE6C7",
        bright: "#FFB173",
        mid: "#FF7833",
        deep: "#C62814",
        ember: "#FFE6C7",
        tail: "rgba(255,120,51,0.28)",
        alpha: 0.46,
        glowKey: "glowWarm"
      };
    }
    return {
      core: "#FFF7C2",
      bright: "#FFB833",
      mid: "#F2541B",
      deep: "#8C1D0E",
      ember: "#FFE28A",
      tail: "rgba(242,84,27,0.48)",
      alpha: 1.0,
      glowKey: "glowWarm"
    };
  }

  function strokeEnergyRing(ctx, r, width, pal, pulse) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.strokeStyle = pal.deep;
    ctx.lineWidth = width * 3.4;
    ctx.globalAlpha = 0.44 + pulse * 0.12;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.strokeStyle = pal.mid;
    ctx.lineWidth = width * 1.35;
    ctx.globalAlpha = 0.85;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.strokeStyle = pal.core;
    ctx.lineWidth = Math.max(1.0, width * 0.48);
    ctx.globalAlpha = 0.96;
    ctx.stroke();
  }

  function drawFlameArcs(ctx, cache, r, t, pal, energy) {
    var i, item, a0, a1, am, h, wave, topBoost, tipA, tipR;
    // Outer leaping crimson/orange flame tongues (top stretched 1.45x)
    for (i = 0; i < cache.arcs.length; i++) {
      item = cache.arcs[i];
      wave = Math.sin(t * 4.2 + item.phase);
      a0 = item.angle + t * 0.36;
      a1 = a0 + item.span * (0.9 + 0.16 * wave);
      am = (a0 + a1) * 0.5;
      topBoost = Math.sin(am) < -0.3 ? 1.45 : 1.0;
      h = item.height * energy * topBoost * (0.84 + 0.32 * (wave * 0.5 + 0.5));
      tipA = am + 0.08 * Math.sin(t * 5.2 + i);
      tipR = r + h * 1.18;

      ctx.beginPath();
      ctx.moveTo(Math.cos(a0) * (r - 2), Math.sin(a0) * (r - 2));
      ctx.quadraticCurveTo(
        Math.cos(a0 + item.span * 0.25) * (r + h * 0.65),
        Math.sin(a0 + item.span * 0.25) * (r + h * 0.65),
        Math.cos(tipA) * tipR,
        Math.sin(tipA) * tipR
      );
      ctx.quadraticCurveTo(
        Math.cos(a1 - item.span * 0.18) * (r + h * 0.52),
        Math.sin(a1 - item.span * 0.18) * (r + h * 0.52),
        Math.cos(a1) * (r - 1.5),
        Math.sin(a1) * (r - 1.5)
      );
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? pal.mid : pal.deep;
      ctx.globalAlpha = 0.62 + 0.24 * (wave * 0.5 + 0.5);
      ctx.fill();
    }
    // 8 inner golden-white licking flame tongues
    for (i = 0; i < 8; i++) {
      wave = Math.sin(t * 5.6 + i * 1.47);
      a0 = (i / 8) * TAU - t * 0.24;
      a1 = a0 + 0.22;
      am = (a0 + a1) * 0.5;
      topBoost = Math.sin(am) < -0.3 ? 1.35 : 0.95;
      h = (8.5 + (i % 3) * 2.8) * energy * topBoost * (0.85 + 0.25 * wave);
      tipA = am - 0.06 * Math.cos(t * 6.0 + i);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a0) * (r - 1), Math.sin(a0) * (r - 1));
      ctx.quadraticCurveTo(
        Math.cos(am - 0.04) * (r + h * 0.55),
        Math.sin(am - 0.04) * (r + h * 0.55),
        Math.cos(tipA) * (r + h),
        Math.sin(tipA) * (r + h)
      );
      ctx.quadraticCurveTo(
        Math.cos(am + 0.05) * (r + h * 0.42),
        Math.sin(am + 0.05) * (r + h * 0.42),
        Math.cos(a1) * (r - 1),
        Math.sin(a1) * (r - 1)
      );
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? pal.bright : pal.core;
      ctx.globalAlpha = 0.72 + 0.2 * (wave * 0.5 + 0.5);
      ctx.fill();
    }
  }

  function drawTriangleRunes(ctx, cache, r, rot, pal, tier, isRelic) {
    var i, item, ang, s;
    ctx.save();
    ctx.rotate(rot);
    for (i = 0; i < cache.runes.length; i++) {
      item = cache.runes[i];
      if (!isRelic && tier < 2 && i % 2 === 1) {
        continue;
      }
      ang = item.angle;
      s = item.size * 0.92;
      ctx.save();
      ctx.translate(Math.cos(ang) * r, Math.sin(ang) * r);
      ctx.rotate(ang + Math.PI * 0.5);

      ctx.beginPath();
      ctx.moveTo(0, -s * 1.15);
      ctx.lineTo(s * 0.42, 0);
      ctx.lineTo(0, s * 0.85);
      ctx.lineTo(-s * 0.42, 0);
      ctx.closePath();

      ctx.fillStyle = i % 2 === 0 ? pal.bright : pal.mid;
      ctx.globalAlpha = 0.56;
      ctx.fill();
      ctx.strokeStyle = pal.core;
      ctx.lineWidth = 0.95;
      ctx.globalAlpha = 0.72;
      ctx.stroke();

      ctx.restore();
    }
    ctx.restore();
  }

  function drawOrbitFireball(ctx, orbitR, t, pal, energy) {
    var angle = t * (energy > 1.1 ? 1.55 : 0.92) - Math.PI * 0.25;
    var tailSpan = 0.68 * clamp(energy, 0.8, 1.35);
    var fx = Math.cos(angle) * orbitR;
    var fy = Math.sin(angle) * orbitR;
    var r = 8.2 * (0.94 + 0.08 * Math.sin(t * 7.5));

    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, orbitR, angle - tailSpan, angle);
    ctx.strokeStyle = pal.deep;
    ctx.lineWidth = 8.4;
    ctx.globalAlpha = 0.36;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, orbitR, angle - tailSpan * 0.78, angle);
    ctx.strokeStyle = pal.mid;
    ctx.lineWidth = 4.8;
    ctx.globalAlpha = 0.72;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, orbitR, angle - tailSpan * 0.44, angle);
    ctx.strokeStyle = pal.core;
    ctx.lineWidth = 2.0;
    ctx.globalAlpha = 0.92;
    ctx.stroke();

    var halo = ctx.createRadialGradient(fx, fy, 1, fx, fy, r * 2.45);
    halo.addColorStop(0.0, pal.core);
    halo.addColorStop(0.35, pal.mid);
    halo.addColorStop(0.75, pal.tail);
    halo.addColorStop(1.0, "rgba(198,40,20,0)");
    ctx.fillStyle = halo;
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.arc(fx, fy, r * 2.45, 0, TAU);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(fx, fy, r * 0.68, 0, TAU);
    ctx.fillStyle = pal.core;
    ctx.globalAlpha = 1.0;
    ctx.fill();
  }

  function drawEmbers(ctx, cache, r, t, pal, energy) {
    var i, p, life, ang, dist, ex, ey;
    for (i = 0; i < cache.embers.length; i++) {
      p = cache.embers[i];
      life = (t * p.speed + p.phase) % 1;
      ang = p.angle + Math.sin(t * 2.2 + i) * p.sway;
      dist = r - 4 + life * p.drift * energy;
      ex = Math.cos(ang) * dist;
      ey = Math.sin(ang) * dist;

      ctx.beginPath();
      ctx.arc(ex, ey, p.radius * (1 - life * 0.55), 0, TAU);
      ctx.fillStyle = life < 0.35 ? pal.core : (life < 0.72 ? pal.ember : pal.mid);
      ctx.globalAlpha = Math.sin(life * Math.PI) * 0.88;
      ctx.fill();
    }
  }

  function draw(ctx, opts) {
    opts = opts || {};
    var cache = ensureCache();
    var x = opts.x || 0;
    var y = opts.y || 0;
    var scale = opts.scale || 1;
    var time = opts.time || 0;
    var state = opts.state || "idle";
    var tier = opts.tier || 1;
    var isInvalid = opts.valid === false;
    var isRelic = state === "relic";
    var isActive = state === "active" || isRelic;
    var energy = isRelic ? 1.24 : (isActive ? 1.12 : 0.86);
    var pulse = 0.5 + 0.5 * Math.sin(time * (isActive ? 4.2 : 2.1));
    var pal = getPalette(state, isInvalid);
    var tierScale = 1 + clamp(tier - 1, 0, 3) * 0.06;
    var r = BASE_RADIUS * tierScale;

    ctx.save();
    ctx.translate(x, y);
    if (opts.rotation) {
      ctx.rotate(opts.rotation);
    }
    ctx.scale(scale, scale);

    var baseAlpha = (opts.alpha === undefined ? 1 : opts.alpha) * pal.alpha;
    ctx.globalAlpha = baseAlpha;

    var glow = cache[pal.glowKey];
    var glowR = r * (1.42 + pulse * 0.14);
    if (glow) {
      ctx.globalAlpha = baseAlpha * (0.58 + pulse * 0.25);
      ctx.drawImage(glow, -glowR, -glowR, glowR * 2, glowR * 2);
    }

    if (state === "ghost" || isInvalid) {
      ctx.beginPath();
      ctx.arc(0, 0, r + 9, 0, TAU);
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = pal.bright;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = baseAlpha * 0.82;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.save();
    ctx.globalAlpha = baseAlpha;
    drawFlameArcs(ctx, cache, r + 2, time, pal, energy);
    ctx.restore();

    ctx.globalAlpha = baseAlpha;
    strokeEnergyRing(ctx, r, isRelic ? 3.2 : 2.5, pal, pulse);
    strokeEnergyRing(ctx, r * 0.72, isRelic ? 2.1 : 1.5, pal, pulse);

    drawTriangleRunes(ctx, cache, r * 0.86, time * (isActive ? 0.56 : 0.28), pal, tier, isRelic);

    var k, arcStart;
    ctx.lineCap = "round";
    for (k = 0; k < 3; k++) {
      arcStart = -time * 0.9 + (k * TAU) / 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.52, arcStart, arcStart + 1.05);
      ctx.strokeStyle = k === 0 ? pal.core : pal.mid;
      ctx.lineWidth = isRelic ? 2.2 : 1.6;
      ctx.globalAlpha = baseAlpha * (0.48 + pulse * 0.24);
      ctx.stroke();
    }

    ctx.globalAlpha = baseAlpha;
    drawOrbitFireball(ctx, r + 4, time, pal, energy);

    drawEmbers(ctx, cache, r, time, pal, energy);

    ctx.restore();
  }

  function getBounds(scale, tier) {
    var s = scale || 1;
    var tierScale = 1 + clamp((tier || 1) - 1, 0, 3) * 0.06;
    var radius = Math.ceil((BASE_RADIUS * tierScale + 26) * s);
    return {
      left: -radius,
      right: radius,
      top: -radius,
      bottom: radius,
      width: radius * 2,
      height: radius * 2,
      radius: radius
    };
  }

  REGISTRY.register("ring-flame", {
    id: "ring-flame",
    label: "M12 烈焰附魔环",
    anchor: { x: 0.5, y: 0.5 },
    previewStates: ["idle", "active", "relic", "ghost"],
    buildCache: buildCache,
    draw: draw,
    getBounds: getBounds
  });
})(window);
