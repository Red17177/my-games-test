(function (global) {
  "use strict";

  var MODEL_ID = "baby-frog";
  var MODEL_LABEL = "M02 \u9ec4\u8272\u5c0f\u5976\u86d9";
  var PREVIEW_STATES = ["wait", "alert", "carried", "cheer"];
  var ANCHOR = { x: 0.5, y: 0.92 };

  // Logical coordinate system (origin at bottom anchor 0, 0 in draw space)
  var CACHE_DPR = 2;
  var CACHE_W = 96;
  var CACHE_H = 96;
  var CACHE_ORIGIN_X = 48;
  var CACHE_ORIGIN_Y = 82;

  var BASE_WIDTH = 88;
  var BASE_HEIGHT = 92;
  var BASE_RADIUS = 36;

  // Deterministic PRNG for matte soft-clay micro grain
  function createRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function clamp(value, min, max) {
    if (value < min) {
      return min;
    }
    if (value > max) {
      return max;
    }
    return value;
  }

  function normalizeState(state) {
    if (state === "alert" || state === "carried" || state === "cheer") {
      return state;
    }
    return "wait";
  }

  function createOffscreenCanvas(width, height) {
    var canvas = global.document.createElement("canvas");
    canvas.width = Math.round(width * CACHE_DPR);
    canvas.height = Math.round(height * CACHE_DPR);
    return canvas;
  }

  function drawBodyPath(ctx) {
    // 平顶圆筒奶酪/麻薯型软胶人偶（无凸起眼包）
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.bezierCurveTo(19, -58, 25, -46, 26, -30);
    ctx.bezierCurveTo(27, -16, 21, -8, 0, -8);
    ctx.bezierCurveTo(-21, -8, -27, -16, -26, -30);
    ctx.bezierCurveTo(-25, -46, -19, -58, 0, -58);
    ctx.closePath();
  }

  function renderBodyCache() {
    var canvas = createOffscreenCanvas(CACHE_W, CACHE_H);
    var ctx = canvas.getContext("2d");
    ctx.scale(CACHE_DPR, CACHE_DPR);
    ctx.translate(CACHE_ORIGIN_X, CACHE_ORIGIN_Y);

    // 低饱和浅黄油奶油色主体（无凸眼包、无硬边白肚皮）
    var bodyGrad = ctx.createRadialGradient(-8, -46, 4, 2, -28, 38);
    bodyGrad.addColorStop(0, "#FFF6B2");
    bodyGrad.addColorStop(0.35, "#FAF0A0");
    bodyGrad.addColorStop(0.72, "#F4DB7D");
    bodyGrad.addColorStop(1, "#D6AB4E");

    drawBodyPath(ctx);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    ctx.save();
    drawBodyPath(ctx);
    ctx.clip();

    // 下腹与右背光柔和暖麦阴影
    var bottomShadow = ctx.createRadialGradient(0, -2, 4, 0, -8, 34);
    bottomShadow.addColorStop(0, "rgba(188, 146, 62, 0.30)");
    bottomShadow.addColorStop(0.6, "rgba(196, 152, 66, 0.12)");
    bottomShadow.addColorStop(1, "rgba(196, 152, 66, 0)");
    ctx.fillStyle = bottomShadow;
    ctx.fillRect(-34, -64, 68, 66);

    var sideShadow = ctx.createRadialGradient(26, -26, 2, 24, -28, 26);
    sideShadow.addColorStop(0, "rgba(196, 152, 66, 0.22)");
    sideShadow.addColorStop(1, "rgba(196, 152, 66, 0)");
    ctx.fillStyle = sideShadow;
    ctx.fillRect(-34, -64, 68, 66);

    // 腹部同色系一体化柔光面（消除死白椭圆贴片）
    var bellyGrad = ctx.createRadialGradient(-2, -26, 2, 0, -22, 18);
    bellyGrad.addColorStop(0, "#FDF2B0");
    bellyGrad.addColorStop(0.65, "rgba(250, 234, 154, 0.55)");
    bellyGrad.addColorStop(1, "rgba(249, 229, 139, 0)");
    ctx.beginPath();
    ctx.ellipse(0, -22, 16, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = bellyGrad;
    ctx.fill();

    // 极细腻哑光微粒（大幅减量避免脏点）
    var rng = createRng(20260502);
    for (var i = 0; i < 18; i++) {
      var gx = (rng() - 0.5) * 48;
      var gy = -54 + rng() * 44;
      var gr = 0.5 + rng() * 0.85;
      ctx.fillStyle = (rng() > 0.5) ? "rgba(255, 253, 232, 0.03)" : "rgba(182, 136, 48, 0.025)";
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return canvas;
  }

  function drawBlush(ctx, x, y, rx, ry, alpha) {
    var grad = ctx.createRadialGradient(x, y, 0.5, x, y, rx);
    grad.addColorStop(0, "rgba(255, 138, 106, " + alpha + ")");
    grad.addColorStop(0.65, "rgba(255, 152, 118, " + (alpha * 0.45) + ")");
    grad.addColorStop(1, "rgba(255, 152, 118, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSingleOpenEye(ctx, cx, cy, r, pupilShiftX, pupilShiftY, blinkFactor) {
    ctx.save();
    ctx.translate(cx, cy);

    // 外缘细暗眼窝缝
    ctx.fillStyle = "rgba(120, 112, 66, 0.42)";
    ctx.beginPath();
    ctx.ellipse(0, 0.3, r * 1.19, r * 1.25, 0, 0, Math.PI * 2);
    ctx.fill();

    // 标志性淡橄榄灰绿外环
    var ringGrad = ctx.createRadialGradient(0, -r * 0.15, r * 0.45, 0, 0, r * 1.2);
    ringGrad.addColorStop(0, "#DDE0BA");
    ringGrad.addColorStop(0.7, "#D5D8B0");
    ringGrad.addColorStop(1, "#C7CAA0");
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.14, r * 1.20, 0, 0, Math.PI * 2);
    ctx.fillStyle = ringGrad;
    ctx.fill();

    var scaleY = clamp(1 - blinkFactor, 0.14, 1);
    ctx.scale(1, scaleY);

    // 大号纯深黑实心圆眼珠
    var px = pupilShiftX || 0;
    var py = pupilShiftY || 0;
    var eyeGrad = ctx.createRadialGradient(px - r * 0.2, py - r * 0.2, r * 0.08, px, py, r * 0.92);
    eyeGrad.addColorStop(0, "#1E201A");
    eyeGrad.addColorStop(0.6, "#12130F");
    eyeGrad.addColorStop(1, "#0F100D");
    ctx.beginPath();
    ctx.ellipse(px, py, r * 0.85, r * 0.90, 0, 0, Math.PI * 2);
    ctx.fillStyle = eyeGrad;
    ctx.fill();

    // 克制的单颗左上柔光微点
    if (scaleY > 0.38) {
      ctx.fillStyle = "rgba(255, 255, 250, 0.86)";
      ctx.beginPath();
      ctx.arc(px - r * 0.28, py - r * 0.28, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function renderBaseFaceCache() {
    var canvas = createOffscreenCanvas(CACHE_W, CACHE_H);
    var ctx = canvas.getContext("2d");
    ctx.scale(CACHE_DPR, CACHE_DPR);
    ctx.translate(CACHE_ORIGIN_X, CACHE_ORIGIN_Y);

    // 宽距略大竖微椭圆呆萌眼（无鼻孔）
    drawSingleOpenEye(ctx, -13.8, -43.0, 6.7, 0.15, 0, 0);
    drawSingleOpenEye(ctx, 13.8, -43.0, 6.7, -0.15, 0, 0);

    // 细长平缓微笑单线
    ctx.strokeStyle = "#524120";
    ctx.lineWidth = 1.45;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-7.2, -33.2);
    ctx.quadraticCurveTo(0, -30.8, 7.2, -33.2);
    ctx.stroke();

    return canvas;
  }

  function drawSquintingHappyEyes(ctx) {
    var sides = [-1, 1];
    for (var i = 0; i < sides.length; i++) {
      var sx = sides[i];
      var cx = sx * 13.6;
      var cy = -42.2;

      // Soft light cream under-eye cushion
      var cushion = ctx.createRadialGradient(cx, cy, 1, cx, cy, 8.2);
      cushion.addColorStop(0, "#FFF9D8");
      cushion.addColorStop(0.7, "rgba(255, 224, 112, 0.65)");
      cushion.addColorStop(1, "rgba(255, 214, 68, 0)");
      ctx.fillStyle = cushion;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 8.0, 6.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Happy upward arc eye
      ctx.strokeStyle = "#2E2018";
      ctx.lineWidth = 2.65;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 5.2, cy + 1.8);
      ctx.quadraticCurveTo(cx, cy - 4.4, cx + 5.2, cy + 1.8);
      ctx.stroke();
    }
  }

  function drawAlertFace(ctx, t, alertRatio) {
    var shake = Math.sin(t * 36) * (0.45 + alertRatio * 0.55);
    drawSingleOpenEye(ctx, -13.6, -42.4, 6.5, shake * 0.7, -0.5, 0);
    drawSingleOpenEye(ctx, 13.6, -42.4, 6.5, shake * 0.7, -0.5, 0);

    // Extra soft worried blush
    drawBlush(ctx, -17.2, -32.6, 6.4, 3.9, 0.44);
    drawBlush(ctx, 17.2, -32.6, 6.4, 3.9, 0.44);

    // Tiny nostrils
    ctx.fillStyle = "rgba(176, 108, 16, 0.45)";
    ctx.beginPath();
    ctx.arc(-2.6, -36.8, 0.9, 0, Math.PI * 2);
    ctx.arc(2.6, -36.8, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Small worried open "o" mouth
    ctx.fillStyle = "#8C4D14";
    ctx.beginPath();
    ctx.ellipse(0, -30.6, 3.3, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#E87A64";
    ctx.beginPath();
    ctx.ellipse(0, -29.2, 2.0, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCheerFace(ctx, t) {
    var bounceEye = Math.sin(t * 10.4) * 0.35;
    drawSingleOpenEye(ctx, -13.6, -42.6, 6.3, 0, -0.3 + bounceEye, 0);
    drawSingleOpenEye(ctx, 13.6, -42.6, 6.3, 0, -0.3 + bounceEye, 0);

    drawBlush(ctx, -17.2, -32.6, 6.6, 4.0, 0.48);
    drawBlush(ctx, 17.2, -32.6, 6.6, 4.0, 0.48);

    // Tiny nostrils
    ctx.fillStyle = "rgba(176, 108, 16, 0.4)";
    ctx.beginPath();
    ctx.arc(-2.6, -37.2, 0.9, 0, Math.PI * 2);
    ctx.arc(2.6, -37.2, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Joyful wide open smile
    ctx.fillStyle = "#8C4D14";
    ctx.beginPath();
    ctx.moveTo(-6.8, -32.6);
    ctx.quadraticCurveTo(0, -31.8, 6.8, -32.6);
    ctx.quadraticCurveTo(4.6, -24.8, 0, -24.8);
    ctx.quadraticCurveTo(-4.6, -24.8, -6.8, -32.6);
    ctx.closePath();
    ctx.fill();

    // Soft coral tongue highlight
    ctx.fillStyle = "#F0826D";
    ctx.beginPath();
    ctx.ellipse(0, -27.2, 3.2, 1.9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCarriedMouthAndBlush(ctx) {
    drawBlush(ctx, -17.2, -32.8, 6.4, 3.8, 0.45);
    drawBlush(ctx, 17.2, -32.8, 6.4, 3.8, 0.45);

    ctx.fillStyle = "rgba(176, 108, 16, 0.4)";
    ctx.beginPath();
    ctx.arc(-2.6, -37.2, 0.9, 0, Math.PI * 2);
    ctx.arc(2.6, -37.2, 0.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#8C4D14";
    ctx.lineWidth = 2.15;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-5.8, -32.4);
    ctx.quadraticCurveTo(0, -26.8, 5.8, -32.4);
    ctx.stroke();
  }

  function drawSoftClayLeg(ctx, x, y, angle, stretch) {
    // 平底敦实的直筒粗短圆筒腿（无趾坑）
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle * 0.45);
    var h = 12.5 * stretch;

    var legGrad = ctx.createLinearGradient(-6, 0, 6, 0);
    legGrad.addColorStop(0, "#D6AB4E");
    legGrad.addColorStop(0.32, "#FAF0A0");
    legGrad.addColorStop(0.68, "#F4DB7D");
    legGrad.addColorStop(1, "#C99C42");

    ctx.beginPath();
    ctx.moveTo(-5.6, -5);
    ctx.lineTo(5.6, -5);
    ctx.lineTo(5.1, h - 6.5);
    ctx.quadraticCurveTo(5.0, h - 4.0, 2.2, h - 4.0);
    ctx.lineTo(-2.2, h - 4.0);
    ctx.quadraticCurveTo(-5.0, h - 4.0, -5.1, h - 6.5);
    ctx.closePath();
    ctx.fillStyle = legGrad;
    ctx.fill();

    // 裆部衔接软阴影
    ctx.fillStyle = "rgba(186, 142, 56, 0.26)";
    ctx.beginPath();
    ctx.ellipse(0, -4.5, 5.5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawAkimboArm(ctx, side, sway) {
    // 标志性屈肘叉腰（手贴胯侧，腋下留出清晰三角负空间）
    ctx.save();
    ctx.scale(side, 1);
    var ex = 33.0 + sway * 0.8;
    var ey = -23.5 + sway * 0.6;

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#D6AB4E";
    ctx.lineWidth = 8.4;
    ctx.beginPath();
    ctx.moveTo(20.5, -34.5);
    ctx.quadraticCurveTo(ex + 2, ey - 2, ex, ey);
    ctx.quadraticCurveTo(ex - 2, ey + 6, 22.5, -14.5);
    ctx.stroke();

    var armGrad = ctx.createLinearGradient(20, -36, ex, -14);
    armGrad.addColorStop(0, "#FAF0A0");
    armGrad.addColorStop(0.55, "#F4DB7D");
    armGrad.addColorStop(1, "#E2BC5E");
    ctx.strokeStyle = armGrad;
    ctx.lineWidth = 7.0;
    ctx.beginPath();
    ctx.moveTo(20.5, -34.5);
    ctx.quadraticCurveTo(ex + 2, ey - 2, ex, ey);
    ctx.quadraticCurveTo(ex - 2, ey + 6, 22.5, -14.5);
    ctx.stroke();

    ctx.restore();
  }

  function drawSoftClayArm(ctx, shoulderX, shoulderY, angle, length, thickness) {
    ctx.save();
    ctx.translate(shoulderX, shoulderY);
    ctx.rotate(angle);

    var armGrad = ctx.createRadialGradient(length * 0.25, -thickness * 0.38, 1.2, length * 0.5, 0, length * 0.85);
    armGrad.addColorStop(0, "#FFF6B2");
    armGrad.addColorStop(0.55, "#F4DB7D");
    armGrad.addColorStop(1, "#D6AB4E");

    ctx.beginPath();
    ctx.moveTo(0, -thickness * 0.72);
    ctx.quadraticCurveTo(length * 0.55, -thickness * 0.86, length, -thickness * 0.58);
    ctx.arc(length, 0, thickness * 0.62, -Math.PI / 2, Math.PI / 2);
    ctx.quadraticCurveTo(length * 0.55, thickness * 0.86, 0, thickness * 0.72);
    ctx.arc(0, 0, thickness * 0.72, Math.PI / 2, Math.PI * 1.5);
    ctx.closePath();
    ctx.fillStyle = armGrad;
    ctx.fill();

    ctx.restore();
  }

  function drawGroundAO(ctx, width, height, alpha) {
    if (alpha <= 0.01) {
      return;
    }
    var grad = ctx.createRadialGradient(0, 2, 2, 0, 2, width);
    grad.addColorStop(0, "rgba(122, 68, 12, " + alpha + ")");
    grad.addColorStop(0.58, "rgba(138, 82, 18, " + (alpha * 0.48) + ")");
    grad.addColorStop(1, "rgba(138, 82, 18, 0)");

    ctx.save();
    ctx.scale(1, height / width);
    ctx.beginPath();
    ctx.arc(0, 2 * (width / height), width, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }

  function drawWaitHalo(ctx, t, yOffset) {
    var pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
    var cy = -74 + yOffset;
    var r = 16 + pulse * 3.5;

    var haloGrad = ctx.createRadialGradient(0, cy, 1.5, 0, cy, r);
    haloGrad.addColorStop(0, "rgba(255, 252, 214, " + (0.44 + pulse * 0.16) + ")");
    haloGrad.addColorStop(0.45, "rgba(255, 228, 118, " + (0.2 + pulse * 0.08) + ")");
    haloGrad.addColorStop(1, "rgba(255, 220, 96, 0)");

    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(0, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle delicate cream ring
    ctx.strokeStyle = "rgba(255, 248, 200, " + (0.36 + pulse * 0.2) + ")";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, cy, 8.5 + pulse * 1.4, 3.0 + pulse * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawAlertPulse(ctx, t, alertRatio, yOffset) {
    var ratio = clamp(alertRatio, 0, 1);
    var cy = -76 + yOffset;
    var speed = 2.8 + ratio * 2.2;
    var wave1 = (t * speed) % 1;
    var wave2 = (t * speed + 0.5) % 1;

    // Soft radial red warning backdrop (pure gradient, zero shadowBlur)
    var coreGlowR = 19 + ratio * 7 + Math.sin(t * 10) * 2.2;
    var glowGrad = ctx.createRadialGradient(0, cy, 2, 0, cy, coreGlowR);
    glowGrad.addColorStop(0, "rgba(255, 92, 72, " + (0.48 + ratio * 0.22) + ")");
    glowGrad.addColorStop(0.5, "rgba(232, 54, 42, " + (0.22 + ratio * 0.12) + ")");
    glowGrad.addColorStop(1, "rgba(232, 54, 42, 0)");
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(0, cy, coreGlowR, 0, Math.PI * 2);
    ctx.fill();

    // Two staggered expanding pulse rings
    var waves = [wave1, wave2];
    for (var i = 0; i < waves.length; i++) {
      var w = waves[i];
      var ringR = 8 + w * (18 + ratio * 8);
      var ringAlpha = (1 - w) * (0.72 + ratio * 0.2);
      ctx.strokeStyle = "rgba(236, 56, 44, " + ringAlpha + ")";
      ctx.lineWidth = 2.6 - w * 1.3;
      ctx.beginPath();
      ctx.ellipse(0, cy, ringR, ringR * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crisp matte red alert badge pill
    var badgeGrad = ctx.createRadialGradient(-2, cy - 2, 1, 0, cy, 8.5);
    badgeGrad.addColorStop(0, "#FF8A75");
    badgeGrad.addColorStop(0.6, "#EA4335");
    badgeGrad.addColorStop(1, "#B8251C");

    ctx.fillStyle = badgeGrad;
    ctx.beginPath();
    ctx.arc(0, cy, 7.6, 0, Math.PI * 2);
    ctx.fill();

    // Cream exclamation mark
    ctx.fillStyle = "#FFF8EE";
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-1.25, cy - 4.4, 2.5, 5.2, 1.25) : ctx.rect(-1.25, cy - 4.4, 2.5, 5.2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, cy + 2.9, 1.35, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFourPointStar(ctx, x, y, outerR, rotation, alpha) {
    if (alpha <= 0.02 || outerR <= 0.5) {
      return;
    }
    var innerR = outerR * 0.34;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    var starGrad = ctx.createRadialGradient(0, 0, 0.4, 0, 0, outerR);
    starGrad.addColorStop(0, "rgba(255, 254, 232, " + alpha + ")");
    starGrad.addColorStop(0.55, "rgba(255, 214, 72, " + (alpha * 0.92) + ")");
    starGrad.addColorStop(1, "rgba(244, 179, 32, " + (alpha * 0.35) + ")");

    ctx.fillStyle = starGrad;
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var r = (i % 2 === 0) ? outerR : innerR;
      var a = (i * Math.PI) / 4;
      var px = Math.cos(a) * r;
      var py = Math.sin(a) * r;
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCheerSparkles(ctx, t, yOffset) {
    var specs = [
      { bx: -26, by: -64, phase: 0.0, size: 7.4 },
      { bx: 27, by: -66, phase: 0.32, size: 6.8 },
      { bx: -10, by: -80, phase: 0.58, size: 6.0 },
      { bx: 14, by: -82, phase: 0.82, size: 5.4 },
      { bx: 34, by: -44, phase: 0.16, size: 4.8 }
    ];

    for (var i = 0; i < specs.length; i++) {
      var sp = specs[i];
      var life = (t * 1.45 + sp.phase) % 1;
      var fade = Math.sin(life * Math.PI);
      var rise = life * 12;
      var r = sp.size * (0.45 + fade * 0.68);
      drawFourPointStar(ctx, sp.bx, sp.by - rise + yOffset * 0.5, r, life * 0.75 + i, fade * 0.96);
    }
  }

  var cache = null;

  function buildCache() {
    if (!global.document || !global.document.createElement) {
      return null;
    }
    cache = {
      dpr: CACHE_DPR,
      width: CACHE_W,
      height: CACHE_H,
      originX: CACHE_ORIGIN_X,
      originY: CACHE_ORIGIN_Y,
      body: renderBodyCache(),
      faceOpen: renderBaseFaceCache()
    };
    return cache;
  }

  function ensureCache() {
    if (!cache) {
      buildCache();
    }
    return cache;
  }

  function drawCachedLayer(ctx, canvas) {
    ctx.drawImage(
      canvas,
      0, 0, canvas.width, canvas.height,
      -CACHE_ORIGIN_X, -CACHE_ORIGIN_Y, CACHE_W, CACHE_H
    );
  }

  function draw(ctx, opts) {
    if (!ctx) {
      return;
    }
    var options = opts || {};
    var x = (typeof options.x === "number") ? options.x : 0;
    var y = (typeof options.y === "number") ? options.y : 0;
    var scale = (typeof options.scale === "number" && options.scale > 0) ? options.scale : 1;
    var t = (typeof options.time === "number") ? options.time : 0;
    var state = normalizeState(options.state);
    var facing = (typeof options.facing === "number" && options.facing < 0) ? -1 : 1;
    var alertRatio = (typeof options.alertRatio === "number") ? clamp(options.alertRatio, 0, 1) : 0.78;

    var c = ensureCache();
    if (!c) {
      return;
    }

    var bodyOffsetX = 0;
    var bodyOffsetY = 0;
    var tilt = 0;
    var scaleX = 1;
    var scaleY = 1;
    var leftArmAngle = Math.PI - 0.52;
    var rightArmAngle = 0.52;
    var leftLegAngle = -0.14;
    var rightLegAngle = 0.14;
    var legStretch = 1;
    var aoWidth = 26;
    var aoAlpha = 0.3;

    if (state === "wait") {
      var bob = Math.sin(t * 2.8);
      bodyOffsetY = bob * 2.2;
      scaleX = 1 - bob * 0.026;
      scaleY = 1 + bob * 0.032;
      // Cozy akimbo/gentle sway pose
      leftArmAngle = Math.PI - 0.58 + Math.sin(t * 2.2) * 0.16;
      rightArmAngle = 0.58 - Math.sin(t * 2.2 + 0.6) * 0.16;
      aoWidth = 26 - bob * 1.4;
      aoAlpha = 0.31 - bob * 0.03;
    } else if (state === "alert") {
      var tremble = Math.sin(t * 42) * (1.2 + alertRatio * 1.4);
      var panicBob = Math.abs(Math.sin(t * 14)) * 2.2;
      bodyOffsetX = tremble;
      bodyOffsetY = -panicBob;
      tilt = Math.sin(t * 21) * (0.04 + alertRatio * 0.04);
      scaleX = 0.96 + Math.sin(t * 18) * 0.04;
      scaleY = 1.04 - Math.sin(t * 18) * 0.04;
      // Little arms raised high waving for rescue
      leftArmAngle = Math.PI + 0.98 + Math.sin(t * 18) * 0.24;
      rightArmAngle = -0.98 - Math.sin(t * 18 + 0.5) * 0.24;
      leftLegAngle = -0.18 + Math.sin(t * 22) * 0.06;
      rightLegAngle = 0.18 - Math.sin(t * 22) * 0.06;
      aoWidth = 25;
      aoAlpha = 0.29;
    } else if (state === "carried") {
      var sway = Math.sin(t * 4.2);
      bodyOffsetY = -2.5 + Math.sin(t * 8.4) * 1.4;
      tilt = sway * 0.085;
      scaleX = 1.02;
      scaleY = 0.98;
      // Arms lifted cheerfully out for balance
      leftArmAngle = Math.PI + 0.42 + sway * 0.18;
      rightArmAngle = -0.42 + sway * 0.18;
      // Feet gently dangling and swinging
      leftLegAngle = -0.16 + Math.sin(t * 6.8) * 0.26;
      rightLegAngle = 0.16 - Math.sin(t * 6.8) * 0.26;
      legStretch = 1.14;
      aoAlpha = 0;
    } else if (state === "cheer") {
      var hopPhase = Math.sin(t * 5.2);
      var hop = Math.abs(hopPhase);
      var squash = (hop < 0.22) ? (1 - hop / 0.22) : 0;
      bodyOffsetY = -hop * 16;
      scaleX = 1 + squash * 0.13 - hop * 0.04;
      scaleY = 1 - squash * 0.12 + hop * 0.06;
      tilt = Math.sin(t * 2.6) * 0.07;
      // Arms wide open celebrating
      leftArmAngle = Math.PI + 0.88 + Math.sin(t * 10.4) * 0.24;
      rightArmAngle = -0.88 - Math.sin(t * 10.4) * 0.24;
      leftLegAngle = -0.22 - hop * 0.18;
      rightLegAngle = 0.22 + hop * 0.18;
      legStretch = 1 + hop * 0.12;
      aoWidth = 26 - hop * 7.5;
      aoAlpha = 0.3 - hop * 0.15;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing * scale, scale);

    // 1. Grounded soft contact AO shadow (no shadowBlur)
    drawGroundAO(ctx, aoWidth, aoWidth * 0.31, aoAlpha);

    // 2. Transform for expressive baby frog body motion
    ctx.save();
    ctx.translate(bodyOffsetX, bodyOffsetY);
    ctx.rotate(tilt);
    ctx.scale(scaleX, scaleY);

    // 3. 直筒平底粗短腿（留出清晰的圆拱形两腿间距）
    var legY = (state === "carried") ? -4.5 : -6.5;
    drawSoftClayLeg(ctx, -11.5, legY, leftLegAngle, legStretch);
    drawSoftClayLeg(ctx, 11.5, legY, rightLegAngle, legStretch);

    // 4. 叉腰（wait）或挥舞（alert/carried/cheer）短臂
    if (state === "wait") {
      var akimboSway = Math.sin(t * 2.4);
      drawAkimboArm(ctx, -1, akimboSway);
      drawAkimboArm(ctx, 1, -akimboSway);
    } else {
      drawSoftClayArm(ctx, -22.5, -26.5, leftArmAngle, 13.5, 5.7);
      drawSoftClayArm(ctx, 22.5, -26.5, rightArmAngle, 13.5, 5.7);
    }

    // 5. Pre-rendered 2x DPR matte soft-clay torso
    drawCachedLayer(ctx, c.body);

    // 6. State-driven facial expression layer
    if (state === "wait") {
      var blinkCycle = t % 4.0;
      var blink = 0;
      if (blinkCycle > 3.74 && blinkCycle < 3.92) {
        blink = Math.sin(((blinkCycle - 3.74) / 0.18) * Math.PI);
      }
      if (blink > 0.04) {
        drawSingleOpenEye(ctx, -13.6, -42.4, 6.2, 0.2, 0, blink);
        drawSingleOpenEye(ctx, 13.6, -42.4, 6.2, -0.2, 0, blink);
        ctx.fillStyle = "rgba(176, 108, 16, 0.42)";
        ctx.beginPath();
        ctx.arc(-2.6, -37.2, 0.9, 0, Math.PI * 2);
        ctx.arc(2.6, -37.2, 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#8C4D14";
        ctx.lineWidth = 2.05;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-5.8, -32.2);
        ctx.quadraticCurveTo(0, -27.4, 5.8, -32.2);
        ctx.stroke();
      } else {
        drawCachedLayer(ctx, c.faceOpen);
      }
    } else if (state === "alert") {
      drawAlertFace(ctx, t, alertRatio);
    } else if (state === "carried") {
      drawSquintingHappyEyes(ctx);
      drawCarriedMouthAndBlush(ctx);
    } else if (state === "cheer") {
      drawCheerFace(ctx, t);
    }

    ctx.restore();

    // 7. Overhead state cue effects (un-squashed for crisp readability)
    if (state === "wait") {
      drawWaitHalo(ctx, t, bodyOffsetY);
    } else if (state === "alert") {
      drawAlertPulse(ctx, t, alertRatio, bodyOffsetY);
    } else if (state === "cheer") {
      drawCheerSparkles(ctx, t, bodyOffsetY);
    }

    ctx.restore();
  }

  function getBounds(scale, tier) {
    var s = (typeof scale === "number" && scale > 0) ? scale : 1;
    var tierMult = 1;
    if (typeof tier === "number" && tier > 1) {
      tierMult = 1 + (tier - 1) * 0.08;
    }
    var factor = s * tierMult;
    return {
      width: BASE_WIDTH * factor,
      height: BASE_HEIGHT * factor,
      radius: BASE_RADIUS * factor
    };
  }

  var spec = {
    id: MODEL_ID,
    label: MODEL_LABEL,
    anchor: ANCHOR,
    previewStates: PREVIEW_STATES,
    buildCache: buildCache,
    draw: draw,
    getBounds: getBounds
  };

  if (global.NaiwaRingDefenseModels && typeof global.NaiwaRingDefenseModels.register === "function") {
    global.NaiwaRingDefenseModels.register(MODEL_ID, spec);
  }
})(window);
