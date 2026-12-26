(function (global) {
  "use strict";

  var MODEL_ID = "stickman";
  var MODEL_LABEL = "M03 火柴人主角";
  var PREVIEW_STATES = ["idle", "run", "carry", "channel", "hurt", "down"];

  var COLORS = {
    bodyCore: "#171A1E",
    bodyHighlight: "#4E5866",
    bodyDeep: "#0B0D10",
    bandMain: "#2B82BD",
    bandHighlight: "#5BC0F8",
    bandShade: "#174B73",
    bandOutline: "#0E1621",
    packMain: "#356B8C",
    packShade: "#1F4156",
    packHighlight: "#5C96B8",
    packStitch: "#8BBCE0",
    packPocket: "#28526D",
    packOutline: "#0F2230",
    buckleGold: "#FFD447",
    buckleLight: "#FFF2A6",
    buckleDark: "#B87E14",
    eyeLight: "#F5F8FC",
    eyeHurt: "#FFFFFF",
    energyOuter: "rgba(255, 212, 71, 0.24)",
    energyMid: "rgba(255, 224, 125, 0.48)",
    energyCore: "rgba(255, 248, 214, 0.92)",
    flashWhite: "#FFFFFF",
    starFill: "#FFD447",
    starLight: "#FFF6C2",
    starStroke: "#B37412"
  };

  var BASE_WIDTH = 48;
  var BASE_HEIGHT = 68;
  var BASE_RADIUS = 20;
  var HEAD_RADIUS = 9.2;
  var CACHE_DPR = 2;

  var cacheStore = null;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function createOffscreen(logicalW, logicalH, dpr) {
    if (typeof document === "undefined" || !document.createElement) {
      return null;
    }
    var canvas = document.createElement("canvas");
    canvas.width = Math.ceil(logicalW * dpr);
    canvas.height = Math.ceil(logicalH * dpr);
    var ctx = canvas.getContext("2d");
    if (!ctx) {
      return null;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { canvas: canvas, ctx: ctx, w: logicalW, h: logicalH, dpr: dpr };
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function renderHeadCanvas(isFlash) {
    var size = 32;
    var cx = size * 0.5;
    var cy = size * 0.5;
    var off = createOffscreen(size, size, CACHE_DPR);
    if (!off) return null;
    var ctx = off.ctx;
    var r = HEAD_RADIUS;

    if (isFlash) {
      ctx.fillStyle = COLORS.flashWhite;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, cy - r * 0.34, r + 1.1, 3.3, -0.05, 0, Math.PI * 2);
      ctx.fill();
      return off;
    }

    ctx.fillStyle = COLORS.bodyCore;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
    ctx.clip();

    ctx.strokeStyle = COLORS.bodyHighlight;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx - 1.2, cy - 1.4, r - 1.0, Math.PI * 0.92, Math.PI * 1.88);
    ctx.stroke();

    ctx.fillStyle = "rgba(130, 118, 112, 0.24)";
    ctx.beginPath();
    ctx.ellipse(cx - 3.2, cy - 4.2, 3.2, 1.8, -0.55, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = COLORS.bodyDeep;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cx + 0.8, cy + 1.0, r - 0.6, Math.PI * 0.08, Math.PI * 0.85);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy - r * 0.34);
    ctx.rotate(-0.06);

    ctx.fillStyle = COLORS.bandMain;
    drawRoundedRect(ctx, -r - 0.8, -2.6, (r + 0.8) * 2, 5.0, 2.3);
    ctx.fill();

    ctx.fillStyle = COLORS.bandShade;
    ctx.beginPath();
    ctx.moveTo(-r - 0.1, 1.0);
    ctx.quadraticCurveTo(0, 2.6, r + 0.1, 0.9);
    ctx.lineTo(r - 0.1, 2.2);
    ctx.quadraticCurveTo(0, 3.1, -r + 0.1, 2.2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = COLORS.bandHighlight;
    ctx.lineWidth = 1.45;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-r + 1.2, -1.3);
    ctx.quadraticCurveTo(-0.5, -2.3, r - 2.0, -1.2);
    ctx.stroke();

    ctx.strokeStyle = COLORS.bandOutline;
    ctx.lineWidth = 1.15;
    drawRoundedRect(ctx, -r - 0.8, -2.6, (r + 0.8) * 2, 5.0, 2.3);
    ctx.stroke();

    ctx.fillStyle = COLORS.bandShade;
    ctx.beginPath();
    ctx.arc(-r - 0.3, 0.2, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.bandOutline;
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.fillStyle = COLORS.bandMain;
    ctx.beginPath();
    ctx.arc(-r - 0.5, -0.1, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.bandHighlight;
    ctx.beginPath();
    ctx.arc(-r - 0.9, -0.6, 0.85, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    return off;
  }

  function renderBackpackCanvas(isFlash) {
    var w = 24;
    var h = 28;
    var off = createOffscreen(w, h, CACHE_DPR);
    if (!off) return null;
    var ctx = off.ctx;
    var bx = 5;
    var by = 5;
    var bw = 13;
    var bh = 16.5;

    if (isFlash) {
      ctx.fillStyle = COLORS.flashWhite;
      drawRoundedRect(ctx, bx - 0.5, by - 0.5, bw + 1, bh + 1, 4.2);
      ctx.fill();
      return off;
    }

    ctx.strokeStyle = COLORS.packShade;
    ctx.lineWidth = 2.0;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(bx + bw * 0.52, by + 0.5, 2.5, Math.PI, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = COLORS.packMain;
    drawRoundedRect(ctx, bx, by, bw, bh, 4.0);
    ctx.fill();

    ctx.fillStyle = COLORS.packShade;
    drawRoundedRect(ctx, bx, by + bh * 0.52, bw, bh * 0.48, 3.6);
    ctx.fill();

    ctx.strokeStyle = COLORS.packHighlight;
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(bx + 2.5, by + 1.0);
    ctx.quadraticCurveTo(bx + bw * 0.5, by + 0.2, bx + bw - 2.0, by + 1.3);
    ctx.stroke();

    ctx.fillStyle = COLORS.packMain;
    drawRoundedRect(ctx, bx - 0.4, by + 0.2, bw + 0.6, 8.2, 3.4);
    ctx.fill();

    ctx.strokeStyle = COLORS.packStitch;
    ctx.lineWidth = 0.9;
    ctx.setLineDash([1.6, 1.4]);
    ctx.beginPath();
    ctx.moveTo(bx + 1.6, by + 6.9);
    ctx.lineTo(bx + bw - 1.6, by + 6.9);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = COLORS.packPocket;
    drawRoundedRect(ctx, bx + 1.4, by + 9.4, bw - 3.6, 5.2, 1.8);
    ctx.fill();
    ctx.strokeStyle = COLORS.packShade;
    ctx.lineWidth = 0.9;
    drawRoundedRect(ctx, bx + 1.4, by + 9.4, bw - 3.6, 5.2, 1.8);
    ctx.stroke();

    ctx.fillStyle = COLORS.packShade;
    drawRoundedRect(ctx, bx + 3.2, by + 5.2, 2.8, 5.6, 0.9);
    ctx.fill();

    ctx.fillStyle = COLORS.buckleDark;
    drawRoundedRect(ctx, bx + 2.8, by + 6.8, 3.6, 3.4, 0.9);
    ctx.fill();
    ctx.fillStyle = COLORS.buckleGold;
    drawRoundedRect(ctx, bx + 3.0, by + 6.7, 3.2, 3.0, 0.8);
    ctx.fill();
    ctx.fillStyle = COLORS.buckleLight;
    ctx.fillRect(bx + 3.6, by + 7.2, 1.8, 0.9);

    ctx.strokeStyle = COLORS.packOutline;
    ctx.lineWidth = 1.3;
    drawRoundedRect(ctx, bx, by, bw, bh, 4.0);
    ctx.stroke();

    return off;
  }

  function buildCache() {
    cacheStore = {
      dpr: CACHE_DPR,
      head: renderHeadCanvas(false),
      headFlash: renderHeadCanvas(true),
      backpack: renderBackpackCanvas(false),
      backpackFlash: renderBackpackCanvas(true)
    };
    return cacheStore;
  }

  function ensureCache() {
    if (!cacheStore) buildCache();
    return cacheStore;
  }

  function computeJoint(ax, ay, bx, by, bend) {
    var mx = (ax + bx) * 0.5;
    var my = (ay + by) * 0.5;
    var dx = bx - ax;
    var dy = by - ay;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = -dy / len;
    var ny = dx / len;
    return { x: mx + nx * bend, y: my + ny * bend };
  }

  function drawCurvedLimb(ctx, ax, ay, bx, by, bend, width, isFlash, depthTint) {
    var j = computeJoint(ax, ay, bx, by, bend);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (isFlash) {
      ctx.strokeStyle = COLORS.flashWhite;
      ctx.lineWidth = width + 0.8;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(j.x, j.y, bx, by);
      ctx.stroke();
      return;
    }

    ctx.strokeStyle = depthTint ? "#383230" : COLORS.bodyHighlight;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(ax - 0.85, ay - 0.75);
    ctx.quadraticCurveTo(j.x - 0.85, j.y - 0.75, bx - 0.65, by - 0.65);
    ctx.stroke();

    ctx.strokeStyle = depthTint ? "#141110" : COLORS.bodyCore;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(j.x, j.y, bx, by);
    ctx.stroke();
  }

  function drawFoot(ctx, x, y, angle, isFlash, isBack) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = isFlash ? COLORS.flashWhite : (isBack ? "#141110" : COLORS.bodyCore);
    ctx.beginPath();
    ctx.ellipse(2.2, -0.4, 4.0, 2.0, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!isFlash && !isBack) {
      ctx.strokeStyle = COLORS.bodyHighlight;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(2.0, -0.9, 3.0, Math.PI * 1.1, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHand(ctx, x, y, radius, isFlash, isBack) {
    ctx.fillStyle = isFlash ? COLORS.flashWhite : (isBack ? "#151211" : COLORS.bodyCore);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    if (!isFlash && !isBack) {
      ctx.strokeStyle = COLORS.bodyHighlight;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(x - 0.3, y - 0.3, radius - 0.5, Math.PI * 0.9, Math.PI * 1.85);
      ctx.stroke();
    }
  }

  function drawContactShadow(ctx, offsetX, rx, ry, alpha) {
    ctx.save();
    ctx.translate(offsetX, 0.5);
    ctx.fillStyle = "rgba(24, 18, 16, " + (alpha * 0.42).toFixed(3) + ")";
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 1.18, ry * 1.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(24, 18, 16, " + (alpha * 0.65).toFixed(3) + ")";
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.86, ry * 0.84, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(18, 12, 10, " + (alpha * 0.85).toFixed(3) + ")";
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.56, ry * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHeadbandTails(ctx, kx, ky, time, state, isFlash) {
    var wave1, wave2, len1, len2, droop, lift;
    if (state === "run") {
      len1 = 18.5; len2 = 13.5; droop = 1.6; lift = -1.8;
      wave1 = Math.sin(time * 16.0) * 3.8;
      wave2 = Math.sin(time * 16.0 - 1.2) * 3.0;
    } else if (state === "carry") {
      len1 = 14.5; len2 = 10.5; droop = 3.2; lift = 0.2;
      wave1 = Math.sin(time * 8.5) * 2.2;
      wave2 = Math.sin(time * 8.5 - 1.0) * 1.8;
    } else if (state === "channel") {
      len1 = 16.0; len2 = 11.8; droop = 0.6; lift = -2.2;
      wave1 = Math.sin(time * 10.5) * 2.6;
      wave2 = Math.cos(time * 9.5) * 2.1;
    } else if (state === "hurt") {
      len1 = 15.0; len2 = 11.0; droop = -3.8; lift = -4.2;
      wave1 = Math.sin(time * 22.0) * 2.8;
      wave2 = Math.cos(time * 22.0) * 2.2;
    } else if (state === "down") {
      len1 = 11.5; len2 = 8.5; droop = 4.6; lift = 2.0;
      wave1 = Math.sin(time * 2.4) * 0.6;
      wave2 = Math.sin(time * 2.4 - 0.8) * 0.5;
    } else {
      len1 = 13.5; len2 = 9.5; droop = 3.6; lift = 0.6;
      wave1 = Math.sin(time * 4.2) * 1.9;
      wave2 = Math.sin(time * 4.2 - 1.1) * 1.5;
    }

    var drawOneTail = function (length, startOffY, wBase, wTip, phaseWave, isBack) {
      var x0 = kx;
      var y0 = ky + startOffY;
      var cx1 = x0 - length * 0.42;
      var cy1 = y0 + lift + phaseWave * 0.55;
      var x1 = x0 - length;
      var y1 = y0 + droop + phaseWave;

      ctx.fillStyle = isFlash ? COLORS.flashWhite : (isBack ? COLORS.bandShade : COLORS.bandMain);
      ctx.beginPath();
      ctx.moveTo(x0, y0 - wBase * 0.5);
      ctx.quadraticCurveTo(cx1, cy1 - wBase * 0.55, x1, y1 - wTip * 0.5);
      ctx.lineTo(x1 - 1.2, y1 + wTip * 0.5);
      ctx.quadraticCurveTo(cx1, cy1 + wBase * 0.48, x0, y0 + wBase * 0.5);
      ctx.closePath();
      ctx.fill();
      if (!isFlash) {
        ctx.strokeStyle = COLORS.bandOutline;
        ctx.lineWidth = 1.0;
        ctx.lineJoin = "round";
        ctx.stroke();
      }

      if (!isFlash && !isBack) {
        ctx.strokeStyle = COLORS.bandHighlight;
        ctx.lineWidth = 1.05;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x0 - 1.0, y0 - wBase * 0.25);
        ctx.quadraticCurveTo(cx1, cy1 - wBase * 0.35, x1 + 1.5, y1 - wTip * 0.2);
        ctx.stroke();
      }
    };

    drawOneTail(len2, 1.3, 2.8, 1.1, wave2, true);
    drawOneTail(len1, -0.3, 3.6, 1.4, wave1, false);
  }

  function drawFace(ctx, hx, hy, state, isFlash) {
    if (isFlash) return;
    ctx.save();
    ctx.translate(hx, hy);
    if (state === "down") {
      ctx.strokeStyle = COLORS.eyeLight;
      ctx.lineWidth = 1.35;
      ctx.lineCap = "round";
      var drawX = function (ex, ey, s) {
        ctx.beginPath();
        ctx.moveTo(ex - s, ey - s);
        ctx.lineTo(ex + s, ey + s);
        ctx.moveTo(ex + s, ey - s);
        ctx.lineTo(ex - s, ey + s);
        ctx.stroke();
      };
      drawX(2.0, 0.8, 1.6);
      drawX(6.1, 0.9, 1.4);
    } else if (state === "hurt") {
      ctx.strokeStyle = COLORS.eyeHurt;
      ctx.lineWidth = 1.45;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(1.2, -0.4);
      ctx.lineTo(3.4, 0.9);
      ctx.lineTo(1.2, 2.2);
      ctx.moveTo(7.1, -0.3);
      ctx.lineTo(5.1, 0.9);
      ctx.lineTo(7.1, 2.1);
      ctx.stroke();
    } else if (state === "channel") {
      ctx.fillStyle = COLORS.buckleLight;
      ctx.beginPath();
      ctx.ellipse(2.8, 0.8, 1.7, 2.05, 0.06, 0, Math.PI * 2);
      ctx.ellipse(6.4, 0.9, 1.4, 1.85, 0.06, 0, Math.PI * 2);
      ctx.fill();
    } else if (state === "carry") {
      ctx.fillStyle = COLORS.eyeLight;
      ctx.beginPath();
      ctx.ellipse(2.8, 0.55, 1.75, 2.0, 0, 0, Math.PI * 2);
      ctx.ellipse(6.4, 0.65, 1.45, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = COLORS.eyeLight;
      ctx.beginPath();
      ctx.ellipse(2.8, 0.9, 1.7, 2.1, 0.04, 0, Math.PI * 2);
      ctx.ellipse(6.4, 0.95, 1.4, 1.9, 0.04, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawChannelGlow(ctx, x, y, time, pulsePhase) {
    var pulse = 0.82 + Math.sin(time * 9.0 + pulsePhase) * 0.22;
    var rOuter = 11.0 * pulse;
    var rMid = 6.8 * pulse;
    var rCore = 3.2 * pulse;

    ctx.save();
    ctx.translate(x, y);

    var grad = ctx.createRadialGradient(0, 0, 0.5, 0, 0, rOuter);
    grad.addColorStop(0, COLORS.energyCore);
    grad.addColorStop(0.35, COLORS.energyMid);
    grad.addColorStop(0.75, COLORS.energyOuter);
    grad.addColorStop(1, "rgba(255, 212, 71, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 232, 140, 0.78)";
    ctx.lineWidth = 1.25;
    ctx.rotate(time * 3.8 + pulsePhase);
    ctx.beginPath();
    ctx.arc(0, 0, rMid, 0.2, Math.PI * 1.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, rMid * 0.82, Math.PI * 1.25, Math.PI * 1.95);
    ctx.stroke();

    ctx.fillStyle = COLORS.energyCore;
    ctx.beginPath();
    ctx.arc(0, 0, rCore, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStar(ctx, x, y, outerR, rot) {
    var innerR = outerR * 0.46;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var angle = (Math.PI / 5) * i - Math.PI * 0.5;
      var rad = (i % 2 === 0) ? outerR : innerR;
      var sx = Math.cos(angle) * rad;
      var sy = Math.sin(angle) * rad;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fillStyle = COLORS.starFill;
    ctx.fill();
    ctx.strokeStyle = COLORS.starStroke;
    ctx.lineWidth = 0.85;
    ctx.stroke();
    ctx.fillStyle = COLORS.starLight;
    ctx.beginPath();
    ctx.arc(-outerR * 0.16, -outerR * 0.18, outerR * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function computePose(state, time) {
    var p = {
      shadowRx: 14, shadowRy: 4.5, shadowOx: 0, shadowAlpha: 0.46,
      hipX: 0, hipY: -20, shoulderX: 1, shoulderY: -36,
      headX: 2, headY: -47, headRot: 0,
      packX: -8, packY: -30, packRot: 0.06,
      lFootX: -5, lFootY: -1, lKneeBend: -4.2, lFootRot: -0.05,
      rFootX: 5, rFootY: -1, rKneeBend: -4.0, rFootRot: 0.08,
      lHandX: -7, lHandY: -23, lElbowBend: 3.5,
      rHandX: 9, rHandY: -24, rElbowBend: 3.8,
      showChannelGlow: false, showStars: false
    };

    var s, c, bob, sway;
    if (state === "run") {
      var phase = time * 12.5;
      s = Math.sin(phase); c = Math.cos(phase); bob = Math.abs(s) * 3.6;
      p.shadowRx = 13.5 + (1 - Math.abs(s)) * 2.2; p.shadowRy = 4.2; p.shadowOx = 1;
      p.shadowAlpha = 0.44 - Math.abs(s) * 0.08;
      p.hipX = 0.5; p.hipY = -19.5 - bob;
      p.shoulderX = 7.2; p.shoulderY = -34.2 - bob;
      p.headX = 10.6; p.headY = -44.2 - bob; p.headRot = 0.24 + c * 0.04;
      p.packX = -3.8; p.packY = -28.4 - bob; p.packRot = 0.34;
      p.rFootX = s * 13.0 + 1.5; p.rFootY = -1.2 - Math.max(0, c) * 6.5; p.rKneeBend = -5.4; p.rFootRot = s * 0.36;
      p.lFootX = -s * 13.0 + 1.0; p.lFootY = -1.2 - Math.max(0, -c) * 6.5; p.lKneeBend = -5.4; p.lFootRot = -s * 0.36;
      p.rHandX = p.shoulderX - s * 11.5 + 2.0; p.rHandY = p.shoulderY + 9.0 - Math.max(0, -s) * 4.5; p.rElbowBend = 5.0;
      p.lHandX = p.shoulderX + s * 11.5 + 1.5; p.lHandY = p.shoulderY + 9.0 - Math.max(0, s) * 4.5; p.lElbowBend = 5.0;
    } else if (state === "carry") {
      var cPhase = time * 6.4;
      s = Math.sin(cPhase); c = Math.cos(cPhase); bob = Math.abs(s) * 1.8;
      p.shadowRx = 15.8; p.shadowRy = 4.9; p.shadowAlpha = 0.50;
      p.hipX = 0; p.hipY = -18.2 - bob;
      p.shoulderX = -0.8; p.shoulderY = -33.6 - bob;
      p.headX = 0.6; p.headY = -44.2 - bob; p.headRot = -0.04 + s * 0.03;
      p.packX = -9.6; p.packY = -28.0 - bob; p.packRot = -0.02;
      p.rFootX = s * 7.2 + 2.0; p.rFootY = -1.0 - Math.max(0, c) * 2.2; p.rKneeBend = -4.6; p.rFootRot = s * 0.14;
      p.lFootX = -s * 7.2 - 1.6; p.lFootY = -1.0 - Math.max(0, -c) * 2.2; p.lKneeBend = -4.6; p.lFootRot = -s * 0.14;
      p.lHandX = -6.5; p.lHandY = -57.2 - bob * 0.7; p.lElbowBend = -5.2;
      p.rHandX = 8.2; p.rHandY = -56.8 - bob * 0.7; p.rElbowBend = 5.2;
    } else if (state === "channel") {
      var chPhase = time * 4.2;
      bob = Math.sin(chPhase) * 1.4; sway = Math.cos(chPhase * 1.5) * 0.9;
      p.shadowRx = 15.6; p.shadowRy = 4.8; p.shadowOx = 1.5; p.shadowAlpha = 0.48;
      p.hipX = -1.0; p.hipY = -15.8 - bob * 0.6;
      p.shoulderX = 4.8; p.shoulderY = -30.8 - bob * 0.8;
      p.headX = 7.4; p.headY = -41.2 - bob * 0.9; p.headRot = 0.14;
      p.packX = -5.2; p.packY = -25.4 - bob * 0.8; p.packRot = 0.25;
      p.lFootX = -9.5; p.lFootY = -0.8; p.lKneeBend = -6.4; p.lFootRot = 0.22;
      p.rFootX = 8.8; p.rFootY = -0.8; p.rKneeBend = -4.2; p.rFootRot = 0.04;
      p.lHandX = 18.2 + sway; p.lHandY = -33.2 - bob; p.lElbowBend = 2.8;
      p.rHandX = 20.6 - sway * 0.7; p.rHandY = -26.8 - bob; p.rElbowBend = 3.2;
      p.showChannelGlow = true;
    } else if (state === "hurt") {
      var jitter = Math.sin(time * 38.0) * 1.2;
      p.shadowRx = 15.0; p.shadowRy = 4.6; p.shadowOx = -3.0; p.shadowAlpha = 0.42;
      p.hipX = -2.2 + jitter * 0.4; p.hipY = -19.2;
      p.shoulderX = -9.4 + jitter * 0.6; p.shoulderY = -33.2;
      p.headX = -13.6 + jitter; p.headY = -42.8; p.headRot = -0.42;
      p.packX = -17.6 + jitter * 0.5; p.packY = -27.2; p.packRot = -0.34;
      p.lFootX = -6.8; p.lFootY = -0.8; p.lKneeBend = -3.2; p.lFootRot = -0.18;
      p.rFootX = 6.2; p.rFootY = -3.6; p.rKneeBend = -4.4; p.rFootRot = 0.28;
      p.lHandX = -18.5; p.lHandY = -36.5 + jitter; p.lElbowBend = 3.0;
      p.rHandX = 4.5; p.rHandY = -41.5 - jitter; p.rElbowBend = 4.2;
    } else if (state === "down") {
      var breath = Math.sin(time * 2.2) * 0.55;
      p.shadowRx = 22.0; p.shadowRy = 5.4; p.shadowOx = -1.5; p.shadowAlpha = 0.44;
      p.hipX = -2.5; p.hipY = -5.6 + breath * 0.4;
      p.shoulderX = -13.5; p.shoulderY = -8.2 + breath;
      p.headX = -20.8; p.headY = -11.2 + breath * 0.7; p.headRot = -1.32;
      p.packX = -14.8; p.packY = -14.2 + breath; p.packRot = -0.95;
      p.lFootX = 12.2; p.lFootY = -2.4; p.lKneeBend = -2.4; p.lFootRot = 0.85;
      p.rFootX = 15.6; p.rFootY = -1.2; p.rKneeBend = -3.2; p.rFootRot = 1.05;
      p.lHandX = -21.2; p.lHandY = -1.8; p.lElbowBend = -2.2;
      p.rHandX = -6.0; p.rHandY = -2.2; p.rElbowBend = 2.8;
      p.showStars = true;
    } else {
      var iPhase = time * 3.2;
      var breathe = Math.sin(iPhase); var micro = Math.sin(iPhase * 0.5); bob = breathe * 1.9;
      p.shadowRx = 14.2 - breathe * 0.6; p.shadowRy = 4.4; p.shadowAlpha = 0.46 + breathe * 0.03;
      p.hipX = micro * 0.6; p.hipY = -18.8 - bob * 0.65;
      p.shoulderX = 1.6 + micro * 0.8; p.shoulderY = -34.2 - bob;
      p.headX = 2.8 + micro * 0.9; p.headY = -44.8 - bob * 1.05; p.headRot = 0.04 + breathe * 0.03;
      p.packX = -7.6 + micro * 0.6; p.packY = -28.8 - bob; p.packRot = 0.08 + breathe * 0.02;
      p.lFootX = -6.2; p.lFootY = -0.8; p.lKneeBend = -4.2; p.lFootRot = -0.06;
      p.rFootX = 6.2; p.rFootY = -0.8; p.rKneeBend = -4.2; p.rFootRot = 0.08;
      p.lHandX = -6.8 + breathe * 0.8; p.lHandY = -22.2 - bob * 0.4; p.lElbowBend = 3.8;
      p.rHandX = 9.4 - breathe * 0.7; p.rHandY = -23.0 - bob * 0.5; p.rElbowBend = 4.0;
    }
    return p;
  }

  function drawCachedSprite(ctx, sprite, cx, cy, rot) {
    if (!sprite || !sprite.canvas) return false;
    ctx.save();
    ctx.translate(cx, cy);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(sprite.canvas, -sprite.w * 0.5, -sprite.h * 0.5, sprite.w, sprite.h);
    ctx.restore();
    return true;
  }

  function drawStickmanLayer(ctx, pose, state, time, isFlash) {
    var cache = ensureCache();

    drawCurvedLimb(ctx, pose.shoulderX - 1.2, pose.shoulderY + 0.8, pose.lHandX, pose.lHandY, pose.lElbowBend, 4.3, isFlash, true);
    drawHand(ctx, pose.lHandX, pose.lHandY, 2.5, isFlash, true);

    drawCurvedLimb(ctx, pose.hipX - 1.2, pose.hipY + 0.4, pose.lFootX, pose.lFootY - 1.0, pose.lKneeBend, 4.9, isFlash, true);
    drawFoot(ctx, pose.lFootX, pose.lFootY, pose.lFootRot, isFlash, true);

    var packSprite = isFlash ? cache.backpackFlash : cache.backpack;
    if (!drawCachedSprite(ctx, packSprite, pose.packX, pose.packY, pose.packRot)) {
      ctx.fillStyle = isFlash ? COLORS.flashWhite : COLORS.packMain;
      drawRoundedRect(ctx, pose.packX - 6.5, pose.packY - 8.2, 13, 16.5, 4);
      ctx.fill();
    }

    var knotLocalX = -HEAD_RADIUS - 0.5;
    var knotLocalY = -HEAD_RADIUS * 0.34 + 0.2;
    var cosH = Math.cos(pose.headRot);
    var sinH = Math.sin(pose.headRot);
    var kx = pose.headX + knotLocalX * cosH - knotLocalY * sinH;
    var ky = pose.headY + knotLocalX * sinH + knotLocalY * cosH;
    drawHeadbandTails(ctx, kx, ky, time, state, isFlash);

    var torsoBend = (state === "run") ? 1.8 : ((state === "hurt") ? -2.2 : 1.0);
    drawCurvedLimb(ctx, pose.hipX, pose.hipY, pose.shoulderX, pose.shoulderY, torsoBend, 5.8, isFlash, false);

    if (!isFlash) {
      ctx.strokeStyle = COLORS.packShade;
      ctx.lineWidth = 1.65;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(pose.shoulderX - 1.6, pose.shoulderY + 1.0);
      ctx.quadraticCurveTo(pose.hipX + 1.0, (pose.shoulderY + pose.hipY) * 0.5 + 1.0, pose.hipX - 2.6, pose.hipY - 1.8);
      ctx.stroke();
    }

    drawCurvedLimb(ctx, pose.hipX + 0.8, pose.hipY + 0.5, pose.rFootX, pose.rFootY - 1.0, pose.rKneeBend, 5.1, isFlash, false);
    drawFoot(ctx, pose.rFootX, pose.rFootY, pose.rFootRot, isFlash, false);

    var headSprite = isFlash ? cache.headFlash : cache.head;
    if (!drawCachedSprite(ctx, headSprite, pose.headX, pose.headY, pose.headRot)) {
      ctx.fillStyle = isFlash ? COLORS.flashWhite : COLORS.bodyCore;
      ctx.beginPath();
      ctx.arc(pose.headX, pose.headY, HEAD_RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(pose.headX, pose.headY);
    ctx.rotate(pose.headRot);
    drawFace(ctx, 0, 0, state, isFlash);
    ctx.restore();

    drawCurvedLimb(ctx, pose.shoulderX + 0.8, pose.shoulderY + 1.0, pose.rHandX, pose.rHandY, pose.rElbowBend, 4.5, isFlash, false);
    drawHand(ctx, pose.rHandX, pose.rHandY, 2.65, isFlash, false);
  }

  function draw(ctx, opts) {
    if (!ctx) return;
    var o = opts || {};
    var x = typeof o.x === "number" ? o.x : 0;
    var y = typeof o.y === "number" ? o.y : 0;
    var scale = (typeof o.scale === "number" && o.scale > 0) ? o.scale : 1;
    var time = typeof o.time === "number" ? o.time : 0;
    var state = typeof o.state === "string" ? o.state : "idle";
    var facing = (typeof o.facing === "number" && o.facing < 0) ? -1 : 1;
    var rawFlash = o.hitFlash;
    var hitFlash = 0;
    if (typeof rawFlash === "boolean") hitFlash = rawFlash ? 1 : 0;
    else if (typeof rawFlash === "number") hitFlash = clamp(rawFlash, 0, 1);

    var invulnAlpha = 1;
    if (o.invuln) {
      invulnAlpha = (Math.floor(time * 16) % 2 === 0) ? 0.42 : 0.96;
    }

    if (state === "hurt" && hitFlash < 0.01) {
      hitFlash = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(time * 28.0));
    }

    var pose = computePose(state, time);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    drawContactShadow(ctx, pose.shadowOx * facing, pose.shadowRx, pose.shadowRy, pose.shadowAlpha * invulnAlpha);

    ctx.globalAlpha = invulnAlpha;
    ctx.scale(facing, 1);

    drawStickmanLayer(ctx, pose, state, time, false);

    if (hitFlash > 0.02) {
      ctx.save();
      ctx.globalAlpha = invulnAlpha * hitFlash * 0.88;
      drawStickmanLayer(ctx, pose, state, time, true);
      ctx.restore();
    }

    if (pose.showChannelGlow) {
      drawChannelGlow(ctx, pose.lHandX + 1.0, pose.lHandY, time, 0);
      drawChannelGlow(ctx, pose.rHandX + 1.2, pose.rHandY, time, 1.8);
    }

    if (pose.showStars) {
      var orbitCx = pose.headX + 1.5;
      var orbitCy = pose.headY - 12.0;
      for (var i = 0; i < 3; i++) {
        var ang = time * 3.4 + (i * Math.PI * 2) / 3;
        var sx = orbitCx + Math.cos(ang) * 11.2;
        var sy = orbitCy + Math.sin(ang) * 3.8;
        var starScale = 0.85 + 0.22 * Math.sin(ang);
        drawStar(ctx, sx, sy, 3.6 * starScale, ang * 1.4);
      }
    }

    ctx.restore();
  }

  function getBounds(scale, tier) {
    var s = (typeof scale === "number" && scale > 0) ? scale : 1;
    var tierMul = (typeof tier === "number" && tier > 1) ? (1 + (tier - 1) * 0.08) : 1;
    var factor = s * tierMul;
    return {
      width: Math.round(BASE_WIDTH * factor * 100) / 100,
      height: Math.round(BASE_HEIGHT * factor * 100) / 100,
      radius: Math.round(BASE_RADIUS * factor * 100) / 100
    };
  }

  var spec = {
    id: MODEL_ID,
    label: MODEL_LABEL,
    anchor: { x: 0.5, y: 0.92 },
    previewStates: PREVIEW_STATES.slice(),
    buildCache: buildCache,
    draw: draw,
    getBounds: getBounds
  };

  if (global.NaiwaRingDefenseModels && typeof global.NaiwaRingDefenseModels.register === "function") {
    global.NaiwaRingDefenseModels.register(MODEL_ID, spec);
  }
})(window);
