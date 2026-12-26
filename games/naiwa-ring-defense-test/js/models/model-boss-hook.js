(function (global) {
  "use strict";
  var ID = "boss-hook";
  var BASE_W = 180, BASE_H = 260, DPR = 2, CW = 200, CH = 240, CX = 100, CY = 126;
  var P = {
    skinH: "#9DB56E", skin: "#829A55", skinS: "#667A40", skinAO: "#445428",
    hairH: "#545042", hair: "#3E3C31", hairD: "#27251E",
    bL: "#F2E7D2", bM: "#E3D3B7", bS: "#C8B596",
    shortsH: "#805E92", shorts: "#684978", shortsS: "#4B3458", shortsAO: "#311F3B",
    eyeRing: "#A8C97E", eyePupil: "#181915",
    ambC: "#FFCE4A", ambM: "#FF7B1A", ambD: "#7A3800", hot: "#FFF2B2"
  };
  var _cache = null;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function poly(ctx, a) {
    ctx.beginPath(); ctx.moveTo(a[0], a[1]);
    for (var i = 2; i < a.length; i += 2) { ctx.lineTo(a[i], a[i + 1]); }
    ctx.closePath();
  }
  function rad(ctx, x0, y0, r0, x1, y1, r1, stops) {
    var g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
    for (var i = 0; i < stops.length; i += 2) { g.addColorStop(stops[i], stops[i + 1]); }
    return g;
  }
  function lin(ctx, x0, y0, x1, y1, stops) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i += 2) { g.addColorStop(stops[i], stops[i + 1]); }
    return g;
  }
  function strokeCrease(ctx, x0, y0, cx, cy, x1, y1, w, aoCol, hiCol) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = aoCol || "rgba(68,84,40,0.62)";
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke();
    if (hiCol) {
      ctx.strokeStyle = hiCol;
      ctx.lineWidth = Math.max(1, w * 0.45);
      ctx.beginPath(); ctx.moveTo(x0, y0 + 1.6); ctx.quadraticCurveTo(cx, cy + 1.6, x1, y1 + 1.6); ctx.stroke();
    }
    ctx.restore();
  }
  function matteGrain(ctx, seed, n, cx, cy, rx, ry) {
    var s = seed;
    for (var i = 0; i < n; i++) {
      s = (s * 1664525 + 1013904223) % 4294967296;
      var ang = (s / 4294967296) * 6.283;
      s = (s * 1664525 + 1013904223) % 4294967296;
      var r = Math.sqrt(s / 4294967296);
      ctx.fillStyle = (i % 2 === 0) ? "rgba(220,235,180,0.06)" : "rgba(56,70,32,0.06)";
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * rx * r, cy + Math.sin(ang) * ry * r, 1.1, 0, 6.283);
      ctx.fill();
    }
  }

  function drawCrownAndHead(ctx) {
    // 厚耸斜方肌连体圆润蛙头
    ctx.beginPath();
    ctx.moveTo(-58, -22);
    ctx.bezierCurveTo(-50, -44, -44, -64, -36, -78);
    ctx.bezierCurveTo(-24, -92, 24, -92, 36, -78);
    ctx.bezierCurveTo(44, -64, 50, -44, 58, -22);
    ctx.bezierCurveTo(40, -14, -40, -14, -58, -22);
    ctx.closePath();
    ctx.fillStyle = rad(ctx, -16, -68, 8, 0, -48, 68, [
      0, P.skinH, 0.52, P.skin, 0.85, P.skinS, 1, P.skinAO
    ]);
    ctx.fill();

    // 下颌与胸肌衔接柔和 AO
    ctx.fillStyle = rad(ctx, 0, -22, 4, 0, -20, 44, [
      0, "rgba(68,84,40,0.42)", 0.7, "rgba(68,84,40,0.18)", 1, "rgba(68,84,40,0)"
    ]);
    ctx.beginPath(); ctx.ellipse(0, -20, 42, 10, 0, 0, 6.283); ctx.fill();

    // 宽平微弯呆萌闭唇笑线 + 短促下唇折痕
    strokeCrease(ctx, -24, -35, 0, -30, 24, -35, 2.3, "rgba(54,68,30,0.82)", "rgba(205,222,162,0.28)");
    strokeCrease(ctx, -10, -26, 0, -23.5, 10, -26, 1.6, "rgba(68,84,40,0.52)", null);

    // 浓密分层碎发刘海（后层暗影发簇）
    ctx.fillStyle = P.hairD;
    ctx.beginPath();
    ctx.moveTo(-42, -62);
    ctx.quadraticCurveTo(-48, -86, -26, -98);
    ctx.quadraticCurveTo(-8, -110, 14, -106);
    ctx.quadraticCurveTo(36, -100, 44, -78);
    ctx.quadraticCurveTo(46, -64, 38, -58);
    ctx.lineTo(28, -66); ctx.lineTo(18, -59); ctx.lineTo(6, -67);
    ctx.lineTo(-4, -58); ctx.lineTo(-16, -66); ctx.lineTo(-28, -59);
    ctx.closePath();
    ctx.fill();

    // 主体放射碎发簇
    var tufts = [
      [-40, -64, -46, -82, -26, -96, -18, -74],
      [-28, -76, -24, -104, -2, -108, 4, -76],
      [-6, -78, 10, -108, 30, -98, 22, -72],
      [18, -74, 40, -92, 46, -72, 34, -60]
    ];
    for (var i = 0; i < tufts.length; i++) {
      var tf = tufts[i];
      ctx.beginPath();
      ctx.moveTo(tf[0], tf[1]);
      ctx.quadraticCurveTo(tf[2], tf[3], tf[4], tf[5]);
      ctx.quadraticCurveTo(tf[4] + 4, (tf[5] + tf[7]) * 0.5, tf[6], tf[7]);
      ctx.closePath();
      ctx.fillStyle = lin(ctx, tf[2], tf[3], tf[6], tf[7], [0, P.hairH, 0.55, P.hair, 1, P.hairD]);
      ctx.fill();
    }

    // 前额参差刘海垂尖
    var bangs = [
      [-34, -72, -37, -58, -26, -65],
      [-24, -75, -18, -59, -10, -68],
      [-10, -76, -2, -57, 7, -69],
      [6, -75, 16, -59, 24, -68],
      [22, -73, 33, -59, 36, -67]
    ];
    ctx.fillStyle = P.hair;
    for (var b = 0; b < bangs.length; b++) {
      var bg = bangs[b];
      ctx.beginPath();
      ctx.moveTo(bg[0], bg[1]);
      ctx.quadraticCurveTo((bg[0] + bg[2]) * 0.5, bg[3] - 2, bg[2], bg[3]);
      ctx.quadraticCurveTo((bg[2] + bg[4]) * 0.5, bg[3] - 4, bg[4], bg[5]);
      ctx.closePath();
      ctx.fill();
    }
    // 发顶柔和受光笔触
    ctx.save();
    ctx.strokeStyle = "rgba(116,112,94,0.46)";
    ctx.lineWidth = 2.0; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-22, -92); ctx.quadraticCurveTo(-8, -100, 6, -94); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -93); ctx.quadraticCurveTo(22, -94, 30, -84); ctx.stroke();
    ctx.restore();
  }

  function drawTornPurpleShorts(ctx) {
    ctx.save();
    // 主体紫短裤（含左右参差撕边裤脚）
    ctx.beginPath();
    ctx.moveTo(-53, 46);
    ctx.quadraticCurveTo(0, 52, 53, 46);
    ctx.bezierCurveTo(56, 62, 55, 76, 52, 92);
    // 右裤脚锯齿撕边
    ctx.lineTo(44, 85); ctx.lineTo(37, 94); ctx.lineTo(28, 86);
    ctx.lineTo(20, 93); ctx.lineTo(13, 84);
    // 裆部收口
    ctx.quadraticCurveTo(0, 88, -13, 84);
    // 左裤脚锯齿撕边
    ctx.lineTo(-20, 93); ctx.lineTo(-28, 86); ctx.lineTo(-37, 94);
    ctx.lineTo(-44, 85); ctx.lineTo(-52, 92);
    ctx.bezierCurveTo(-55, 76, -56, 62, -53, 46);
    ctx.closePath();
    ctx.fillStyle = rad(ctx, -16, 58, 8, 0, 72, 64, [
      0, P.shortsH, 0.52, P.shorts, 0.88, P.shortsS, 1, P.shortsAO
    ]);
    ctx.fill();

    // 撕边外缘亮紫厚度切边
    ctx.strokeStyle = "rgba(164,132,184,0.42)";
    ctx.lineWidth = 1.2; ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(52, 92); ctx.lineTo(44, 85); ctx.lineTo(37, 94); ctx.lineTo(28, 86); ctx.lineTo(20, 93); ctx.lineTo(13, 84);
    ctx.moveTo(-13, 84); ctx.lineTo(-20, 93); ctx.lineTo(-28, 86); ctx.lineTo(-37, 94); ctx.lineTo(-44, 85); ctx.lineTo(-52, 92);
    ctx.stroke();

    // 宽腰头卷边
    ctx.beginPath();
    ctx.moveTo(-55, 44);
    ctx.quadraticCurveTo(0, 50, 55, 44);
    ctx.lineTo(54, 54);
    ctx.quadraticCurveTo(0, 60, -54, 54);
    ctx.closePath();
    ctx.fillStyle = lin(ctx, 0, 44, 0, 58, [0, P.shortsH, 0.65, P.shorts, 1, P.shortsAO]);
    ctx.fill();

    // 腰带下缘 AO 与腹股沟拉扯褶皱
    strokeCrease(ctx, -52, 54.5, 0, 60.5, 52, 54.5, 2.2, "rgba(49,31,59,0.72)", null);
    strokeCrease(ctx, -26, 63, -10, 71, -2, 82, 1.8, "rgba(49,31,59,0.58)", "rgba(150,118,172,0.22)");
    strokeCrease(ctx, 26, 63, 10, 71, 2, 82, 1.8, "rgba(49,31,59,0.58)", "rgba(150,118,172,0.22)");
    strokeCrease(ctx, -44, 68, -32, 74, -22, 80, 1.4, "rgba(49,31,59,0.45)", null);
    strokeCrease(ctx, 44, 68, 32, 74, 22, 80, 1.4, "rgba(49,31,59,0.45)", null);
    ctx.restore();
  }

  function drawTorsoAndBelly(ctx) {
    // 饱满宽肩微鼓腹侧的圆润绿色肌肉躯干
    ctx.beginPath();
    ctx.moveTo(-58, -22);
    ctx.bezierCurveTo(-68, -6, -70, 22, -56, 52);
    ctx.quadraticCurveTo(0, 62, 56, 52);
    ctx.bezierCurveTo(70, 22, 68, -6, 58, -22);
    ctx.quadraticCurveTo(0, -32, -58, -22);
    ctx.closePath();
    ctx.fillStyle = rad(ctx, -20, -4, 14, 0, 16, 86, [
      0, P.skinH, 0.5, P.skin, 0.84, P.skinS, 1, P.skinAO
    ]);
    ctx.fill();

    // 平滑卵形米白肚皮（无横向石缝！）
    ctx.beginPath();
    ctx.ellipse(0, 30, 35, 36, 0, 0, 6.283);
    ctx.fillStyle = rad(ctx, -10, 18, 6, 0, 32, 46, [
      0, P.bL, 0.58, P.bM, 1, P.bS
    ]);
    ctx.fill();
    ctx.strokeStyle = "rgba(68,84,40,0.30)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 左右饱满厚重胸大肌（略微覆盖肚皮上缘）
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.beginPath();
      ctx.moveTo(2, -16);
      ctx.bezierCurveTo(18, -22, 46, -18, 54, -2);
      ctx.bezierCurveTo(56, 12, 42, 20, 18, 19);
      ctx.bezierCurveTo(6, 18, 2, 10, 2, -16);
      ctx.closePath();
      ctx.fillStyle = rad(ctx, 18, -6, 4, 26, 4, 38, [
        0, P.skinH, 0.58, P.skin, 1, P.skinS
      ]);
      ctx.fill();
      // 胸肌下缘压迫肚皮的深沟 AO
      strokeCrease(ctx, 4, 16, 26, 22, 51, 8, 2.8, "rgba(68,84,40,0.68)", "rgba(210,226,168,0.22)");
      // 侧腹斜肌挤压肉褶
      strokeCrease(ctx, 42, 26, 48, 32, 44, 40, 1.8, "rgba(68,84,40,0.46)", null);
      strokeCrease(ctx, 38, 36, 44, 41, 40, 47, 1.5, "rgba(68,84,40,0.38)", null);
      ctx.restore();
    }
    // 胸骨垂直中缝
    strokeCrease(ctx, 0, -16, 0, 0, 0, 15, 2.4, "rgba(68,84,40,0.68)", null);

    // 紫色破洞撕边短裤
    drawTornPurpleShorts(ctx);
    matteGrain(ctx, 731, 24, 0, 12, 54, 62);
  }

  function buildCache() {
    if (_cache) { return _cache; }
    if (typeof document === "undefined" || !document.createElement) { return null; }
    var c = document.createElement("canvas"); c.width = CW * DPR; c.height = CH * DPR;
    var ctx = c.getContext("2d");
    ctx.scale(DPR, DPR); ctx.translate(CX, CY);
    drawTorsoAndBelly(ctx); drawCrownAndHead(ctx);
    return (_cache = c);
  }

  function drawPauldron(ctx, side, yOff) {
    // 有机圆润三束三角肌（无石甲、无苔藓）
    ctx.save(); ctx.translate(side * 60, -12 + yOff); ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(-14, -18);
    ctx.bezierCurveTo(6, -28, 30, -16, 30, 6);
    ctx.bezierCurveTo(28, 22, 12, 28, -8, 20);
    ctx.bezierCurveTo(-18, 12, -20, -6, -14, -18);
    ctx.closePath();
    ctx.fillStyle = rad(ctx, -2, -10, 4, 6, 4, 34, [
      0, P.skinH, 0.55, P.skin, 0.88, P.skinS, 1, P.skinAO
    ]);
    ctx.fill();
    // 三角肌下沿“袖口”肌沟
    strokeCrease(ctx, -10, 18, 6, 25, 24, 14, 2.2, "rgba(68,84,40,0.58)", "rgba(205,222,162,0.22)");
    ctx.restore();
  }

  function drawLeg(ctx, side, liftY, tilt) {
    ctx.save(); ctx.translate(side * 30, 74 - liftY); ctx.rotate(tilt); ctx.scale(side, 1);
    // 上粗下细、外弧饱满的肉感小腿
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(18, 0);
    ctx.bezierCurveTo(24, 16, 22, 32, 14, 42);
    ctx.lineTo(-10, 42);
    ctx.bezierCurveTo(-18, 30, -20, 14, -16, 0);
    ctx.closePath();
    ctx.fillStyle = lin(ctx, -18, 0, 22, 0, [
      0, P.skinAO, 0.35, P.skinS, 0.72, P.skinH, 1, P.skin
    ]);
    ctx.fill();
    // 裤脚投影 AO
    ctx.fillStyle = "rgba(49,31,59,0.34)";
    ctx.beginPath(); ctx.ellipse(1, 5, 17, 6, 0, 0, 6.283); ctx.fill();

    // 扁平宽大、外八展开的三趾绿色蛙足
    ctx.beginPath();
    ctx.moveTo(-12, 39);
    ctx.quadraticCurveTo(4, 36, 16, 40);
    ctx.bezierCurveTo(26, 41, 34, 46, 32, 51);
    ctx.quadraticCurveTo(24, 54, 16, 51);
    ctx.quadraticCurveTo(10, 55, 2, 52);
    ctx.quadraticCurveTo(-8, 55, -16, 51);
    ctx.quadraticCurveTo(-20, 45, -12, 39);
    ctx.closePath();
    ctx.fillStyle = rad(ctx, 4, 42, 4, 6, 48, 26, [
      0, P.skinH, 0.6, P.skin, 1, P.skinS
    ]);
    ctx.fill();
    // 三趾分界与脚底接触暗部
    strokeCrease(ctx, 14, 43, 18, 47, 16, 51, 1.5, "rgba(68,84,40,0.62)", null);
    strokeCrease(ctx, 1, 44, 3, 48, 2, 52, 1.5, "rgba(68,84,40,0.62)", null);
    ctx.fillStyle = "rgba(52,64,28,0.28)";
    ctx.beginPath(); ctx.ellipse(7, 52, 20, 3.2, 0, 0, 6.283); ctx.fill();
    ctx.restore();
  }

  function drawArm(ctx, side, rot, fScale) {
    ctx.save(); ctx.translate(side * 66, -4); ctx.rotate(rot); ctx.scale(side, 1);
    // 饱满弯曲二头肌 + 粗壮前臂
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.bezierCurveTo(-20, 18, -18, 36, -15, 58);
    ctx.lineTo(15, 58);
    ctx.bezierCurveTo(23, 38, 24, 18, 16, 0);
    ctx.closePath();
    ctx.fillStyle = lin(ctx, -18, 0, 22, 0, [
      0, P.skinAO, 0.35, P.skinS, 0.72, P.skinH, 1, P.skin
    ]);
    ctx.fill();
    // 肘窝/二头肌肌缝
    strokeCrease(ctx, -12, 28, 2, 33, 16, 27, 1.8, "rgba(68,84,40,0.52)", "rgba(205,222,162,0.2)");

    // 半握肉感绿手（掌背 + 内收拇指 + 3 弯曲短指）
    ctx.save(); ctx.translate(0, 62); ctx.scale(fScale, fScale);
    ctx.beginPath();
    ctx.moveTo(-16, -8);
    ctx.bezierCurveTo(-22, 2, -20, 18, -8, 22);
    ctx.bezierCurveTo(4, 25, 18, 22, 22, 10);
    ctx.bezierCurveTo(24, -2, 18, -10, 12, -10);
    ctx.closePath();
    ctx.fillStyle = rad(ctx, 4, -2, 4, 2, 6, 26, [
      0, P.skinH, 0.58, P.skin, 1, P.skinS
    ]);
    ctx.fill();
    // 内收拇指弧与指缝
    strokeCrease(ctx, -15, 2, -10, 12, -3, 16, 1.8, "rgba(68,84,40,0.65)", null);
    strokeCrease(ctx, -1, 10, 1, 17, 0, 22, 1.6, "rgba(68,84,40,0.6)", null);
    strokeCrease(ctx, 9, 9, 11, 16, 10, 21, 1.6, "rgba(68,84,40,0.6)", null);
    ctx.restore();
    ctx.restore();
  }

  function drawEyes(ctx, enraged, bobY) {
    var ey = -54 + bobY, xs = [-22, 22];
    for (var i = 0; i < 2; i++) {
      var ex = xs[i];
      if (enraged) {
        ctx.fillStyle = rad(ctx, ex, ey, 2, ex, ey, 22, [
          0, "rgba(255,242,178,0.88)", 0.48, "rgba(255,130,24,0.42)", 1, "rgba(255,100,0,0)"
        ]);
        ctx.beginPath(); ctx.arc(ex, ey, 22, 0, 6.283); ctx.fill();
      }
      // 浅绿圆鼓蛙眼眼圈 + 外缘柔和 AO
      ctx.fillStyle = "rgba(68,84,40,0.42)";
      ctx.beginPath(); ctx.ellipse(ex, ey + 0.8, 10.6, 11.0, 0, 0, 6.283); ctx.fill();

      ctx.fillStyle = rad(ctx, ex - 2, ey - 2.5, 1, ex, ey, 10.5, [
        0, "#C4DF9B", 0.65, P.eyeRing, 1, P.skin
      ]);
      ctx.beginPath(); ctx.ellipse(ex, ey, 9.6, 10.0, 0, 0, 6.283); ctx.fill();

      // 大圆黑瞳（狂暴态切换为同心琥珀炽白渐变）
      if (enraged) {
        ctx.fillStyle = rad(ctx, ex - 1, ey - 1, 1, ex, ey, 6.6, [
          0, P.hot, 0.55, P.ambC, 1, P.ambM
        ]);
      } else {
        ctx.fillStyle = P.eyePupil;
      }
      ctx.beginPath(); ctx.arc(ex, ey + 0.4, 6.2, 0, 6.283); ctx.fill();

      // 呆萌小白高光点
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath(); ctx.arc(ex - 2.2, ey - 2.0, 2.0, 0, 6.283); ctx.fill();
    }
  }

  function drawEnrageCracks(ctx, t, bobY) {
    var pulse = 0.65 + 0.35 * Math.sin(t * 7);
    var seams = [
      [0, -16, 0, 14],
      [-50, 8, -26, 21, -4, 16],
      [50, 8, 26, 21, 4, 16],
      [-52, 54, -22, 58, 0, 60, 22, 58, 52, 54]
    ];
    ctx.save(); ctx.translate(0, bobY); ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (var i = 0; i < seams.length; i++) {
      var c = seams[i];
      ctx.beginPath(); ctx.moveTo(c[0], c[1]);
      for (var j = 2; j < c.length; j += 2) { ctx.lineTo(c[j], c[j + 1]); }
      ctx.strokeStyle = "rgba(255,123,26," + (0.48 * pulse).toFixed(2) + ")"; ctx.lineWidth = 5.2; ctx.stroke();
      ctx.strokeStyle = "rgba(255,242,178," + (0.88 * pulse).toFixed(2) + ")"; ctx.lineWidth = 1.8; ctx.stroke();
    }
    ctx.restore();
  }

  function drawShockwave(ctx, p) {
    if (p <= 0 || p >= 1) { return; }
    var rx = 38 + p * 110, ry = 12 + p * 32;
    ctx.save();
    ctx.strokeStyle = "rgba(242,231,210," + ((1 - p) * 0.78).toFixed(2) + ")";
    ctx.lineWidth = 6 * (1 - p) + 1.5;
    ctx.beginPath(); ctx.ellipse(26, 118, rx, ry, 0, 0, 6.283); ctx.stroke();
    ctx.strokeStyle = "rgba(255,180,68," + ((1 - p) * 0.52).toFixed(2) + ")";
    ctx.lineWidth = 2.5 * (1 - p) + 1;
    ctx.beginPath(); ctx.ellipse(26, 118, rx * 0.72, ry * 0.72, 0, 0, 6.283); ctx.stroke();
    ctx.restore();
  }

  function drawFrozen(ctx) {
    ctx.save();
    poly(ctx, [-86, 108, -78, -28, -44, -112, 12, -128, 62, -92, 86, -18, 82, 108, 0, 124]);
    ctx.fillStyle = "rgba(155,224,250,0.44)"; ctx.fill();
    ctx.strokeStyle = "rgba(220,248,255,0.85)"; ctx.lineWidth = 2.2; ctx.stroke();
    poly(ctx, [-58, -78, -16, -98, 6, -34, -46, 12]);
    ctx.fillStyle = "rgba(235,252,255,0.28)"; ctx.fill();
    poly(ctx, [18, -82, 68, -20, 56, 76, 8, 22]);
    ctx.fillStyle = "rgba(86,152,198,0.42)"; ctx.fill();
    ctx.restore();
  }

  function draw(ctx, opts) {
    var o = opts || {};
    var ts = (typeof o.scale === "number" ? o.scale : 1) * (1 + clamp((o.tier || 1) - 1, 0, 4) * 0.06);
    var t = typeof o.time === "number" ? o.time : (typeof o.t === "number" ? o.t : 0);
    var st = o.state || "walk";
    var enraged = (st === "enrage") || !!o.enraged;
    var hurt = (st === "hurt") || !!o.hitFlash;
    var frozen = (st === "frozen") || !!o.frozen;
    var cache = _cache || buildCache();
    var bobY = 0, legL = 0, legR = 0, armL = 0.08, armR = -0.08, fistR = 1, slamP = 0, hurtShift = 0;
    if (st === "walk") {
      bobY = Math.abs(Math.sin(t * 2.8)) * -6;
      legL = Math.max(0, Math.sin(t * 2.8)) * 12;
      legR = Math.max(0, -Math.sin(t * 2.8)) * 12;
      armL = 0.12 + Math.sin(t * 2.8) * 0.22;
      armR = -0.12 - Math.sin(t * 2.8) * 0.22;
    } else if (st === "attack") {
      var cyc = (t * 0.95) % 1;
      if (cyc < 0.45) {
        var up = cyc / 0.45;
        bobY = -8 * up; armR = -2.25 * up; armL = 0.26 * up; fistR = 1 + 0.18 * up;
      } else {
        var dn = (cyc - 0.45) / 0.55;
        bobY = 10 * (1 - dn); armR = -2.25 + 2.65 * Math.min(1, dn * 2.4);
        armL = 0.26 * (1 - dn); fistR = 1.18 - 0.18 * dn; slamP = dn;
      }
    } else if (enraged) {
      bobY = Math.sin(t * 10) * 2.5 - 3;
      armL = 0.34 + Math.sin(t * 8) * 0.08; armR = -0.34 - Math.sin(t * 8) * 0.08;
    } else if (hurt) {
      bobY = 3; armL = 0.28; armR = -0.28; hurtShift = Math.sin(t * 42) * 2.2;
    }
    ctx.save();
    ctx.translate((o.x || 0) + hurtShift, o.y || 0);
    ctx.scale((o.facing === -1 ? -1 : 1) * ts, ts);
    ctx.translate(0, -116);
    if (typeof o.alpha === "number") { ctx.globalAlpha *= o.alpha; }
    if (hurt) { ctx.globalAlpha *= 0.85; }

    // 地面接触影（带克制哑光底座质感）
    ctx.fillStyle = "rgba(44,38,32,0.34)";
    ctx.beginPath(); ctx.ellipse(0, 121, 76, 18, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(196,189,178,0.16)";
    ctx.beginPath(); ctx.ellipse(0, 119, 64, 13, 0, 0, 6.283); ctx.fill();

    if (st === "attack" && slamP > 0) { drawShockwave(ctx, slamP); }
    drawLeg(ctx, -1, legL, legL * 0.008); drawLeg(ctx, 1, legR, -legR * 0.008);
    ctx.save(); ctx.translate(0, bobY - 4);
    if (cache) { ctx.drawImage(cache, -CX, -CY, CW, CH); }
    else { drawTorsoAndBelly(ctx); drawCrownAndHead(ctx); }
    ctx.restore();
    if (enraged) { drawEnrageCracks(ctx, t, bobY - 4); }
    drawEyes(ctx, enraged, bobY - 4);
    drawPauldron(ctx, -1, bobY - 4); drawPauldron(ctx, 1, bobY - 4);
    drawArm(ctx, -1, armL, 1); drawArm(ctx, 1, armR, fistR);
    if (hurt) {
      ctx.fillStyle = rad(ctx, 0, 4, 10, 0, 4, 96, [
        0, "rgba(255,248,232,0.55)", 0.65, "rgba(255,248,232,0.22)", 1, "rgba(255,248,232,0)"
      ]);
      ctx.beginPath(); ctx.ellipse(0, 4, 82, 106, 0, 0, 6.283); ctx.fill();
    }
    if (frozen) { drawFrozen(ctx); }
    ctx.restore();
  }

  function getBounds(scale, tier) {
    var s = ((typeof scale === "number") ? scale : 1) * (1 + clamp((tier || 1) - 1, 0, 4) * 0.06);
    var w = BASE_W * s, h = BASE_H * s;
    return { width: w, height: h, offsetX: -w * 0.5, offsetY: -h * 0.92, radius: w * 0.44 };
  }

  var spec = {
    id: ID, label: "M15 大Boss(古岩巨蛙王)", isBoss: true,
    anchor: { x: 0.5, y: 0.92 },
    previewStates: ["walk", "attack", "enrage", "hurt", "frozen"],
    buildCache: buildCache, draw: draw, getBounds: getBounds
  };
  if (global.NaiwaRingDefenseModels && typeof global.NaiwaRingDefenseModels.register === "function") {
    global.NaiwaRingDefenseModels.register(ID, spec);
  }
})(window);
