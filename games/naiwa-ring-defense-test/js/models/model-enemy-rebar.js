(function (global) {
  "use strict";

  var ID = "enemy-rebar";
  var DPR = 2;
  var TIER_SCALE = [1, 1.0, 1.14, 1.28, 1.44];
  var CACHE = {};

  // 参考图校准：偏暖枪铁灰 + 轻度锈褐做旧 + 淡黄绿大圆萌眼
  var PAL = {
    hi: "#D1D3D6", headHi: "#8F9194", mid: "#5C5D60", dark: "#4A4846",
    seam: "#2B2826", deep: "#1E1B19", rust: "#7B5C43", rustDark: "#5F4838",
    bellyHi: "#E0E1E3", bellyMid: "#B8BAC0", bellyDark: "#898A8E", bellyRust: "#6E5A49",
    eyeSocket: "#4A4846", eyeIris: "#C8D69B", eyeIrisRim: "#92A366", eyePupil: "#1A1A1A",
    mouth: "#3D3B3A",
    iceHi: "#D6F4FF", iceMid: "#6ABCE0", iceDark: "#245B7A",
    burnA: "#FF7A24", burnB: "#FFD268"
  };

  function clampTier(tier) {
    var t = Math.round(Number(tier) || 1);
    return t < 1 ? 1 : (t > 4 ? 4 : t);
  }

  function makeCanvas(w, h) {
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function metalGrad(ctx, x0, y0, x1, y1) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0.0, PAL.hi);
    g.addColorStop(0.32, PAL.mid);
    g.addColorStop(0.75, PAL.dark);
    g.addColorStop(1.0, PAL.seam);
    return g;
  }

  function rimStroke(ctx, w, alpha) {
    ctx.strokeStyle = "rgba(30,27,25," + (alpha || 0.72) + ")";
    ctx.lineWidth = w || 1.15;
    ctx.stroke();
  }

  function drawRebarRod(ctx, x0, y0, x1, y1, radius, ribStep) {
    var dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1) return;
    var ang = Math.atan2(dy, dx);
    var step = ribStep || Math.max(3.6, radius * 1.45);
    ctx.save();
    ctx.translate(x0, y0);
    ctx.rotate(ang);
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(0, -radius, len, radius * 2, radius * 0.55); }
    else { ctx.rect(0, -radius, len, radius * 2); }
    ctx.fillStyle = metalGrad(ctx, 0, -radius, 0, radius);
    ctx.fill();
    rimStroke(ctx, 0.75, 0.72);
    for (var x = step * 0.5; x < len - step * 0.25; x += step) {
      ctx.beginPath(); ctx.moveTo(x - 1.0, -radius + 0.4); ctx.lineTo(x + 1.4, radius - 0.4);
      ctx.strokeStyle = "rgba(209,211,214,0.68)"; ctx.lineWidth = Math.max(0.85, radius * 0.32); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 0.4, -radius + 0.4); ctx.lineTo(x + 2.8, radius - 0.4);
      ctx.strokeStyle = "rgba(30,27,25,0.62)"; ctx.lineWidth = Math.max(0.8, radius * 0.28); ctx.stroke();
    }
    ctx.restore();
  }

  function traceTorsoPath(ctx, tier) {
    // T1 矮胖圆肚 -> T2~T4 逐阶倒三角宽肩健美重装体（无背刺/头顶外插钢筋）
    var shoulderW = 24 + (tier - 1) * 6.5;
    var waistW = tier === 1 ? 26 : (22 + (tier - 1) * 2.2);
    var topY = -20 - (tier - 1) * 2.2;
    var botY = 20 + (tier - 1) * 1.5;
    ctx.beginPath();
    ctx.moveTo(-shoulderW, topY + 7);
    ctx.bezierCurveTo(-shoulderW * 1.08, topY - 4, -shoulderW * 0.55, topY - 6, 0, topY - 4);
    ctx.bezierCurveTo(shoulderW * 0.55, topY - 6, shoulderW * 1.08, topY - 4, shoulderW, topY + 7);
    ctx.bezierCurveTo(shoulderW * 0.96, 4, waistW * 1.06, botY - 4, waistW * 0.72, botY);
    ctx.quadraticCurveTo(0, botY + 5, -waistW * 0.72, botY);
    ctx.bezierCurveTo(-waistW * 1.06, botY - 4, -shoulderW * 0.96, 4, -shoulderW, topY + 7);
    ctx.closePath();
    return { w: shoulderW, h: (botY - topY) * 0.5, topY: topY, botY: botY };
  }

  function drawRebarMuscleRibs(ctx, dim, tier) {
    ctx.save();
    traceTorsoPath(ctx, tier);
    ctx.clip();

    // 按胸肌走向编织的横向带肋螺纹钢筋束
    var rows = 6 + tier;
    for (var i = 0; i < rows; i++) {
      var y = dim.topY + 4 + (i / rows) * (dim.botY - dim.topY - 6);
      var span = dim.w * (0.85 + Math.sin((i / rows) * Math.PI) * 0.18);
      var arch = (tier >= 2 && y < 2) ? 3.2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(-span, y);
      ctx.quadraticCurveTo(0, y - arch, span, y);
      ctx.strokeStyle = PAL.deep; ctx.lineWidth = 3.0; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-span, y - 0.8);
      ctx.quadraticCurveTo(0, y - arch - 0.8, span, y - 0.8);
      ctx.strokeStyle = "rgba(199,201,203,0.46)"; ctx.lineWidth = 1.2; ctx.stroke();
      // 斜向筋肋刻痕
      for (var rx = -span + 5; rx < span - 4; rx += 5.4) {
        ctx.beginPath();
        ctx.moveTo(rx - 1.2, y - 2.0);
        ctx.lineTo(rx + 1.5, y + 1.2);
        ctx.strokeStyle = "rgba(209,211,214,0.34)"; ctx.lineWidth = 0.85; ctx.stroke();
      }
    }

    // T2~T4 胸大肌深槽分界（中缝 + 胸下沿）
    if (tier >= 2) {
      ctx.strokeStyle = PAL.deep;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, dim.topY + 2); ctx.lineTo(0, 1);
      ctx.moveTo(-dim.w * 0.72, -1); ctx.quadraticCurveTo(-dim.w * 0.34, 4.5, -1, 1);
      ctx.moveTo(dim.w * 0.72, -1); ctx.quadraticCurveTo(dim.w * 0.34, 4.5, 1, 1);
      ctx.stroke();
    }

    // 缝隙处轻度锈褐做旧
    var rustSpots = [[-dim.w * 0.65, -4, 9], [dim.w * 0.65, -2, 8], [0, 3, 12], [-dim.w * 0.4, 14, 8], [dim.w * 0.42, 13, 8]];
    for (var r = 0; r < rustSpots.length; r++) {
      var rs = rustSpots[r];
      var rg = ctx.createRadialGradient(rs[0], rs[1], 1, rs[0], rs[1], rs[2]);
      rg.addColorStop(0, "rgba(123,92,67,0.34)");
      rg.addColorStop(1, "rgba(123,92,67,0)");
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(rs[0], rs[1], rs[2], 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawBellyPlate(ctx, tier) {
    // T1 圆胖腹板；T2~T4 完整盾形斑驳灰白腹板（无横缝、无大铆钉）
    var bw = tier === 1 ? 19 : (16 + tier * 1.4);
    var bh = tier === 1 ? 15 : (13 + tier * 1.0);
    var topY = tier === 1 ? -2 : 2;
    var g = ctx.createRadialGradient(-bw * 0.25, topY + bh * 0.25, 2, 0, topY + bh * 0.55, bw * 1.2);
    g.addColorStop(0.0, PAL.bellyHi);
    g.addColorStop(0.55, PAL.bellyMid);
    g.addColorStop(1.0, PAL.bellyDark);

    ctx.beginPath();
    ctx.moveTo(-bw * 0.88, topY + 2);
    ctx.quadraticCurveTo(0, topY - 2, bw * 0.88, topY + 2);
    ctx.bezierCurveTo(bw * 1.02, topY + bh * 0.65, bw * 0.58, topY + bh * 1.12, 0, topY + bh * 1.15);
    ctx.bezierCurveTo(-bw * 0.58, topY + bh * 1.12, -bw * 1.02, topY + bh * 0.65, -bw * 0.88, topY + 2);
    ctx.closePath();
    ctx.fillStyle = g; ctx.fill();

    // 斑驳旧铁噪点与锈迹内描边
    ctx.save();
    ctx.clip();
    var spots = [[-7, topY + 6, 4.2], [6, topY + 9, 3.8], [-3, topY + 13, 4.8], [8, topY + 4, 3.0], [-9, topY + 11, 3.4]];
    for (var i = 0; i < spots.length; i++) {
      ctx.fillStyle = (i % 2 === 0) ? "rgba(110,90,73,0.18)" : "rgba(137,138,142,0.22)";
      ctx.beginPath(); ctx.ellipse(spots[i][0], spots[i][1], spots[i][2], spots[i][2] * 0.65, 0.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = PAL.bellyRust; ctx.lineWidth = 1.25; ctx.stroke();
  }

  function drawHeadAndCollar(ctx, dim, tier) {
    var headY = dim.topY - 9.5;
    var hw = 18.5 + (tier - 1) * 1.0;
    var hh = 13.0 + (tier - 1) * 0.5;

    // 标志性竖向密排钢筋高领颈铠
    var count = 9 + tier;
    var collarW = hw * 1.08;
    for (var i = 0; i < count; i++) {
      var frac = (i / (count - 1)) * 2 - 1;
      var rx = frac * collarW;
      var topCy = dim.topY - 4.5 + Math.abs(frac) * 2.4;
      var botCy = dim.topY + 4.5 - Math.abs(frac) * 1.2;
      drawRebarRod(ctx, rx, topCy, rx * 1.08, botCy, 1.85, 3.5);
    }
    // 颈铠底部暗环收口
    ctx.strokeStyle = PAL.deep; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(-collarW * 1.05, dim.topY + 4.0); ctx.quadraticCurveTo(0, dim.topY + 6.5, collarW * 1.05, dim.topY + 4.0); ctx.stroke();

    // 光滑金属小奶蛙头（独立圆润凸出）
    var hg = ctx.createRadialGradient(-hw * 0.3, headY - hh * 0.35, 2, 0, headY, hw * 1.15);
    hg.addColorStop(0, PAL.hi);
    hg.addColorStop(0.35, PAL.headHi);
    hg.addColorStop(0.8, PAL.mid);
    hg.addColorStop(1, PAL.dark);
    ctx.beginPath();
    ctx.ellipse(0, headY, hw, hh, 0, 0, Math.PI * 2);
    ctx.fillStyle = hg; ctx.fill();
    rimStroke(ctx, 1.1, 0.72);
  }

  function buildTorsoCache(tier) {
    var cw = 156, ch = 138;
    var c = makeCanvas(cw * DPR, ch * DPR);
    var ctx = c.getContext("2d");
    ctx.scale(DPR, DPR);
    ctx.translate(cw * 0.5, ch * 0.60);
    var dim = traceTorsoPath(ctx, tier);
    ctx.fillStyle = metalGrad(ctx, -dim.w, dim.topY, dim.w * 0.85, dim.botY);
    ctx.fill();
    drawRebarMuscleRibs(ctx, dim, tier);
    traceTorsoPath(ctx, tier); rimStroke(ctx, 1.35, 0.82);
    drawBellyPlate(ctx, tier);
    drawHeadAndCollar(ctx, dim, tier);
    return { canvas: c, w: cw, h: ch, ox: cw * 0.5, oy: ch * 0.60, topY: dim.topY };
  }

  function buildCache() {
    for (var t = 1; t <= 4; t++) CACHE[t] = buildTorsoCache(t);
    return CACHE;
  }

  function drawEyes(ctx, tier, state, time, hitFlash, topY) {
    var headY = topY - 9.5;
    var exOff = 9.8 + (tier - 1) * 0.5;
    var ey = headY - 2.6;
    var er = 4.9 + (tier - 1) * 0.22;

    for (var side = -1; side <= 1; side += 2) {
      var ex = side * exOff;
      ctx.save();
      ctx.translate(ex, ey);
      // 金属眼窝暗边
      ctx.fillStyle = PAL.eyeSocket;
      ctx.beginPath(); ctx.arc(0, 0.4, er + 1.2, 0, Math.PI * 2); ctx.fill();
      // 淡黄绿虹膜大圆眼
      if (hitFlash) {
        ctx.fillStyle = "#FFFFFF";
      } else if (state === "frozen") {
        ctx.fillStyle = "#B8ECFF";
      } else {
        var ig = ctx.createRadialGradient(-1.2, -1.2, 0.6, 0, 0, er);
        ig.addColorStop(0, "#DCE5B8");
        ig.addColorStop(0.68, PAL.eyeIris);
        ig.addColorStop(1, PAL.eyeIrisRim);
        ctx.fillStyle = ig;
      }
      ctx.beginPath(); ctx.arc(0, 0, er, 0, Math.PI * 2); ctx.fill();

      if (!hitFlash) {
        ctx.fillStyle = PAL.eyePupil;
        ctx.beginPath(); ctx.arc(0, 0.2, er * 0.54, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.arc(-er * 0.28, -er * 0.28, er * 0.22, 0, Math.PI * 2); ctx.fill();
        if (state === "attack") {
          ctx.fillStyle = PAL.dark;
          ctx.beginPath();
          ctx.moveTo(-er - 1, -er - 1); ctx.lineTo(er + 1, -er - 1);
          ctx.lineTo(er + 1, -er * 0.25); ctx.lineTo(-er - 1, -er * 0.45);
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
    }

    // 柔和微扬奶蛙微笑弧线
    if (!hitFlash) {
      ctx.strokeStyle = PAL.mouth;
      ctx.lineWidth = 1.35;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-5.8, headY + 4.4);
      ctx.quadraticCurveTo(0, headY + 6.6, 5.8, headY + 4.4);
      ctx.stroke();
    }
  }

  function drawLeg(ctx, side, tier, lift, kneeBend) {
    var hipX = side * (16 + tier * 1.8), hipY = 14;
    var kneeX = hipX + side * (7 + kneeBend * 2.2), kneeY = 6 - lift * 0.6;
    var footX = hipX + side * (8 + kneeBend * 1.5), footY = 23 - lift;
    // 纵向钢筋肌束大腿与小腿
    drawRebarRod(ctx, hipX, hipY, kneeX, kneeY, 4.4 + tier * 0.45, 4.6);
    drawRebarRod(ctx, kneeX, kneeY, footX, footY, 3.8 + tier * 0.35, 4.6);

    // 圆形凸起护膝
    var kr = 4.6 + tier * 0.55;
    var kg = ctx.createRadialGradient(kneeX - 1.5, kneeY - 1.5, 0.8, kneeX, kneeY, kr);
    kg.addColorStop(0, PAL.hi); kg.addColorStop(0.55, PAL.mid); kg.addColorStop(1, PAL.seam);
    ctx.fillStyle = kg;
    ctx.beginPath(); ctx.arc(kneeX, kneeY, kr, 0, Math.PI * 2); ctx.fill();
    rimStroke(ctx, 0.9, 0.78);

    // 外张三趾青蛙蹼脚
    ctx.save();
    ctx.translate(footX, footY + 1.5);
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(-6, -2);
    ctx.lineTo(10 + tier * 0.7, -1);
    ctx.quadraticCurveTo(14 + tier * 0.7, 2, 11 + tier * 0.6, 4.2);
    ctx.quadraticCurveTo(6, 5.4, 2, 4.0);
    ctx.quadraticCurveTo(-2, 5.4, -6, 3.5);
    ctx.closePath();
    ctx.fillStyle = metalGrad(ctx, -6, -2, 12, 5); ctx.fill();
    rimStroke(ctx, 1.0, 0.82);
    ctx.restore();
  }

  function drawArm(ctx, side, tier, swing, attackAmt) {
    var sx = side * (22 + tier * 4.5), sy = -11 - (tier - 1) * 1.2;
    var ex = sx + side * (10 + tier * 1.0 + attackAmt * 3.5), ey = 3 + swing * 5.5 - attackAmt * 13;
    var hx = ex + side * (4 - attackAmt * 2.5), hy = 18 + swing * 7.5 - attackAmt * 17;

    // 圆润钢筋三角肌肩头
    var sr = 6.2 + tier * 1.1;
    var sg = ctx.createRadialGradient(sx - side * 2, sy - 2, 1, sx, sy, sr);
    sg.addColorStop(0, PAL.hi); sg.addColorStop(0.55, PAL.mid); sg.addColorStop(1, PAL.seam);
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
    rimStroke(ctx, 1.0, 0.78);

    drawRebarRod(ctx, sx, sy, ex, ey, 4.2 + tier * 0.55, 4.5);
    drawRebarRod(ctx, ex, ey, hx, hy, 4.4 + tier * 0.55, 4.5);

    // 紧凑握拳分指手套
    var fr = 6.0 + tier * 0.7;
    ctx.save();
    ctx.translate(hx, hy + 1.5);
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.ellipse(0, 0, fr * 1.05, fr * 0.88, 0.15, 0, Math.PI * 2);
    ctx.fillStyle = metalGrad(ctx, -fr, -fr, fr, fr); ctx.fill();
    rimStroke(ctx, 1.1, 0.85);
    ctx.strokeStyle = PAL.deep; ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-2, 0); ctx.lineTo(-2, fr * 0.75);
    ctx.moveTo(2, 0); ctx.lineTo(2, fr * 0.75);
    ctx.stroke();
    ctx.restore();
  }

  function drawStatusOverlays(ctx, time, opts) {
    if (opts.frozen) {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(-42, 18); ctx.lineTo(-34, -26); ctx.lineTo(0, -44); ctx.lineTo(35, -24); ctx.lineTo(43, 18); ctx.lineTo(18, 28); ctx.lineTo(-18, 28); ctx.closePath();
      ctx.fillStyle = "rgba(106,188,224,0.34)"; ctx.fill();
      ctx.strokeStyle = PAL.iceHi; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore();
    } else if (opts.slowed) {
      ctx.save();
      ctx.beginPath(); ctx.ellipse(0, 22, 34, 8, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(72,200,255,0.68)"; ctx.lineWidth = 2.0; ctx.stroke();
      ctx.restore();
    }
    if (opts.burning) {
      for (var i = -2; i <= 2; i++) {
        var fx = i * 11 + Math.sin(time * 9 + i * 1.7) * 2.5;
        var fh = 12 + ((i * 7 + Math.round(time * 18)) % 9);
        var fy = -22 + Math.abs(i) * 3;
        ctx.beginPath(); ctx.moveTo(fx - 4.5, fy); ctx.quadraticCurveTo(fx, fy - fh, fx + 4.5, fy);
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,122,36,0.72)" : "rgba(255,210,104,0.66)"; ctx.fill();
      }
    }
    if (opts.hitFlash) {
      ctx.save(); ctx.globalAlpha = 0.42; ctx.fillStyle = "#FFFFFF";
      ctx.beginPath(); ctx.ellipse(0, -4, 38, 32, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }

  function getBounds(scale, tier) {
    var s = (Number(scale) || 1) * TIER_SCALE[clampTier(tier)];
    return { width: Math.round(92 * s), height: Math.round(82 * s), radius: Math.round(42 * s) };
  }

  function draw(ctx, opts) {
    opts = opts || {};
    var tier = clampTier(opts.tier);
    if (!CACHE[tier]) CACHE[tier] = buildTorsoCache(tier);
    var c = CACHE[tier];
    var scale = (Number(opts.scale) || 1) * TIER_SCALE[tier];
    var time = Number(opts.time) || 0;
    var state = opts.state || "walk";
    var hitFlash = Boolean(opts.hitFlash) || state === "hurt";
    var frozen = Boolean(opts.frozen) || state === "frozen";
    var bob = 0, lean = 0, lLift = 0, rLift = 0, armSwing = 0, attackAmt = 0;

    if (state === "walk") {
      bob = Math.abs(Math.sin(time * 5.2)) * -5.2;
      lLift = Math.max(0, Math.sin(time * 5.2)) * 8.5;
      rLift = Math.max(0, -Math.sin(time * 5.2)) * 8.5;
      armSwing = Math.sin(time * 5.2) * 0.7;
      lean = Math.sin(time * 5.2) * 0.04;
    } else if (state === "attack") {
      attackAmt = 0.55 + Math.max(0, Math.sin(time * 10.5)) * 0.65;
      bob = -attackAmt * 3.5; lean = -0.09 + attackAmt * 0.14; armSwing = -0.4;
    } else if (state === "hurt") {
      bob = 3.2; lean = -0.14 + Math.sin(time * 24) * 0.05; armSwing = 0.6;
    }

    ctx.save();
    ctx.translate(Number(opts.x) || 0, Number(opts.y) || 0);
    if (opts.facing === -1) ctx.scale(-scale, scale); else ctx.scale(scale, scale);
    ctx.beginPath(); ctx.ellipse(0, 0, 32 + tier * 2.5, 7.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(18,22,28,0.42)"; ctx.fill();
    ctx.translate(0, -25 + bob);
    ctx.rotate(lean);
    drawLeg(ctx, -1, tier, lLift, lLift * 0.12);
    drawLeg(ctx, 1, tier, rLift, rLift * 0.12);
    ctx.drawImage(c.canvas, -c.ox, -c.oy, c.w, c.h);
    drawEyes(ctx, tier, state, time, hitFlash, c.topY);
    drawArm(ctx, -1, tier, armSwing, attackAmt);
    drawArm(ctx, 1, tier, -armSwing, attackAmt);
    drawStatusOverlays(ctx, time, { frozen: frozen, slowed: Boolean(opts.slowed), burning: Boolean(opts.burning), hitFlash: hitFlash });
    ctx.restore();
  }

  var spec = {
    id: ID, label: "M06 螺纹钢蛙", anchor: { x: 0.5, y: 0.92 },
    previewStates: ["walk", "attack", "hurt", "frozen"], previewTiers: [1, 2, 3, 4],
    buildCache: buildCache, draw: draw, getBounds: getBounds
  };

  if (global.NaiwaRingDefenseModels && typeof global.NaiwaRingDefenseModels.register === "function") {
    global.NaiwaRingDefenseModels.register(ID, spec);
  }
})(window);
