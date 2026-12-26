(function (global) {
  "use strict";

  var NS = (global.NaiwaRingDefense = global.NaiwaRingDefense || {});
  var CONFIG = NS.CONFIG;

  var bgCanvas = null;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function dist(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function hash(n) {
    var s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  function buildBackgroundCache() {
    if (typeof document === "undefined" || !document.createElement) {
      return null;
    }
    var w = CONFIG.CANVAS_WIDTH;
    var h = CONFIG.CANVAS_HEIGHT;
    var cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    var ctx = cv.getContext("2d");
    var i, j, x, y, r;

    // 1. 暖瓷基底渐变（温和低饱和，突出发光能量环与角色轮廓）
    var bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, "#F6EFE2");
    bgGrad.addColorStop(0.5, "#EFE5D4");
    bgGrad.addColorStop(1, "#E5D8C3");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. 暖瓷方砖肌理网格
    ctx.strokeStyle = "rgba(155, 130, 98, 0.11)";
    ctx.lineWidth = 1;
    for (x = 0; x <= w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (y = 0; y <= h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // 3. 柔和地砖色块变化与自然砂砾点缀
    for (i = 0; i < 46; i++) {
      var tx = Math.floor(hash(i * 3 + 1) * 20) * 64;
      var ty = Math.floor(hash(i * 3 + 2) * 12) * 64;
      ctx.fillStyle = i % 2 === 0 ? "rgba(255, 250, 240, 0.24)" : "rgba(196, 174, 144, 0.14)";
      ctx.fillRect(tx + 2, ty + 2, 60, 60);
    }

    // 4. 法环构筑区淡金色界线
    var rz = CONFIG.RING_ZONE;
    ctx.save();
    ctx.strokeStyle = "rgba(194, 146, 68, 0.22)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(rz.minX, rz.minY, rz.maxX - rz.minX, rz.maxY - rz.minY);
    ctx.setLineDash([]);
    ctx.restore();

    // 5. 三条直路石板防线（汇聚于 (265, 360) 后直通始祖奶蛙祭坛）
    var lanes = CONFIG.LANES.paths;
    var conv = CONFIG.LANES.converge;
    var prim = CONFIG.PRIMORDIAL;
    var laneW = CONFIG.LANES.width;

    function strokeAllLanes(color, width) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (var k = 0; k < lanes.length; k++) {
        ctx.beginPath();
        ctx.moveTo(lanes[k].start.x, lanes[k].start.y);
        ctx.lineTo(conv.x, conv.y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(conv.x, conv.y);
      ctx.lineTo(prim.x, prim.y);
      ctx.stroke();
    }

    // 路缘石护边 -> 路面底色 -> 浅色石板中线
    strokeAllLanes("#BFA98B", laneW + 14);
    strokeAllLanes("#D9C8AE", laneW + 4);
    strokeAllLanes("#E8DAC4", laneW - 8);

    // 石板分缝纹理与方向箭头暗纹
    ctx.save();
    for (i = 0; i < lanes.length; i++) {
      var p = lanes[i];
      var dx = conv.x - p.start.x;
      var dy = conv.y - p.start.y;
      var len = Math.sqrt(dx * dx + dy * dy);
      var ang = Math.atan2(dy, dx);
      var steps = Math.floor(len / 58);

      ctx.save();
      ctx.translate(p.start.x, p.start.y);
      ctx.rotate(ang);
      for (j = 1; j < steps; j++) {
        var sx = j * 58;
        ctx.strokeStyle = "rgba(138, 114, 84, 0.22)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx, -laneW * 0.42);
        ctx.lineTo(sx, laneW * 0.42);
        ctx.stroke();

        // 微弱行军方向指引 V 形纹
        if (j % 3 === 1) {
          ctx.strokeStyle = "rgba(160, 128, 86, 0.26)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(sx + 10, -10);
          ctx.lineTo(sx + 20, 0);
          ctx.lineTo(sx + 10, 10);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    ctx.restore();

    // 6. 交汇圆环广场 (265, 360)
    ctx.fillStyle = "#C7B293";
    ctx.beginPath();
    ctx.arc(conv.x, conv.y, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#E5D6BF";
    ctx.beginPath();
    ctx.arc(conv.x, conv.y, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(155, 124, 84, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(conv.x, conv.y, 24, 0, Math.PI * 2);
    ctx.stroke();

    // 7. 始祖奶蛙圆形守护祭坛 (150, 360)
    var altarGrad = ctx.createRadialGradient(prim.x, prim.y, 20, prim.x, prim.y, prim.deliverRadius + 18);
    altarGrad.addColorStop(0, "rgba(255, 244, 210, 0.85)");
    altarGrad.addColorStop(0.65, "rgba(229, 208, 168, 0.65)");
    altarGrad.addColorStop(1, "rgba(229, 208, 168, 0)");
    ctx.fillStyle = altarGrad;
    ctx.beginPath();
    ctx.arc(prim.x, prim.y, prim.deliverRadius + 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#D4C09F";
    ctx.beginPath();
    ctx.arc(prim.x, prim.y, 92, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#EFE3CE";
    ctx.beginPath();
    ctx.arc(prim.x, prim.y, 82, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(196, 152, 76, 0.52)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(prim.x, prim.y, 76, 0, Math.PI * 2);
    ctx.stroke();

    // 祭坛 12 刻度符文点
    ctx.fillStyle = "rgba(186, 140, 66, 0.55)";
    for (i = 0; i < 12; i++) {
      var a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(prim.x + Math.cos(a) * 86, prim.y + Math.sin(a) * 86, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 8. 场地四周苔藓圆石点缀（纯装饰，不遮挡路径）
    var decorSpots = [
      [62, 74, 18], [94, 58, 12], [1188, 56, 16], [1226, 78, 12],
      [66, 650, 20], [108, 668, 13], [1192, 664, 17], [1232, 640, 12],
      [340, 48, 14], [760, 44, 16], [540, 682, 15], [960, 680, 14]
    ];
    for (i = 0; i < decorSpots.length; i++) {
      x = decorSpots[i][0];
      y = decorSpots[i][1];
      r = decorSpots[i][2];
      ctx.fillStyle = "rgba(142, 154, 108, 0.36)";
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 4, r * 1.15, r * 0.78, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#C9BEA9";
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.72, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 250, 240, 0.45)";
      ctx.beginPath();
      ctx.ellipse(x - r * 0.25, y - r * 0.2, r * 0.45, r * 0.28, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 9. 右侧入侵警示微红渐变边缘
    var edgeGrad = ctx.createLinearGradient(w - 64, 0, w, 0);
    edgeGrad.addColorStop(0, "rgba(196, 76, 52, 0)");
    edgeGrad.addColorStop(1, "rgba(196, 76, 52, 0.14)");
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(w - 64, 0, 64, h);

    bgCanvas = cv;
    return bgCanvas;
  }

  function drawBackground(ctx) {
    if (!bgCanvas) {
      buildBackgroundCache();
    }
    if (bgCanvas) {
      ctx.drawImage(bgCanvas, 0, 0);
    } else {
      ctx.fillStyle = "#EFE5D4";
      ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
    }
  }

  function getLaneSegments(laneId) {
    var paths = CONFIG.LANES.paths;
    var lane = paths[clamp(laneId | 0, 0, paths.length - 1)];
    var conv = CONFIG.LANES.converge;
    var prim = CONFIG.PRIMORDIAL;
    var len1 = dist(lane.start.x, lane.start.y, conv.x, conv.y);
    var len2 = dist(conv.x, conv.y, prim.x, prim.y);
    return {
      start: lane.start,
      converge: conv,
      end: { x: prim.x, y: prim.y },
      len1: len1,
      len2: len2,
      totalLen: len1 + len2
    };
  }

  function sampleLaneByDist(laneId, distance) {
    var seg = getLaneSegments(laneId);
    var d = clamp(distance, 0, seg.totalLen);
    if (d <= seg.len1) {
      var t1 = seg.len1 > 0 ? d / seg.len1 : 1;
      return {
        x: seg.start.x + (seg.converge.x - seg.start.x) * t1,
        y: seg.start.y + (seg.converge.y - seg.start.y) * t1
      };
    }
    var t2 = seg.len2 > 0 ? (d - seg.len1) / seg.len2 : 1;
    return {
      x: seg.converge.x + (seg.end.x - seg.converge.x) * t2,
      y: seg.converge.y + (seg.end.y - seg.converge.y) * t2
    };
  }

  function isInsideRingZone(x, y) {
    var rz = CONFIG.RING_ZONE;
    var prim = CONFIG.PRIMORDIAL;
    if (x < rz.minX || x > rz.maxX || y < rz.minY || y > rz.maxY) {
      return false;
    }
    if (dist(x, y, prim.x, prim.y) < prim.radius + 54) {
      return false;
    }
    return true;
  }

  function validateRingPlacement(x, y, placedRings) {
    var rz = CONFIG.RING_ZONE;
    if (!isInsideRingZone(x, y)) {
      return { valid: false, reason: "超出法环构筑区域" };
    }
    if (placedRings && placedRings.length) {
      for (var i = 0; i < placedRings.length; i++) {
        if (dist(x, y, placedRings[i].x, placedRings[i].y) < rz.minSpacing) {
          return { valid: false, reason: "距离已有法环过近" };
        }
      }
    }
    return { valid: true, reason: "" };
  }

  function clampHeroPos(x, y) {
    var b = CONFIG.HERO.bounds;
    var nx = clamp(x, b.minX, b.maxX);
    var ny = clamp(y, b.minY, b.maxY);
    var prim = CONFIG.PRIMORDIAL;
    var minD = prim.radius + 8;
    var dx = nx - prim.x;
    var dy = ny - prim.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d < minD) {
      if (d < 0.001) {
        nx = prim.x + minD;
        ny = prim.y;
      } else {
        nx = prim.x + (dx / d) * minD;
        ny = prim.y + (dy / d) * minD;
      }
    }
    return { x: nx, y: ny };
  }

  function randomBabyFrogPos(existingFrogs) {
    var bf = CONFIG.BABY_FROG;
    var best = { x: 760, y: 360 };
    for (var attempt = 0; attempt < 18; attempt++) {
      var x = bf.spawnMinX + Math.random() * (bf.spawnMaxX - bf.spawnMinX);
      var y = bf.spawnMinY + Math.random() * (bf.spawnMaxY - bf.spawnMinY);
      var ok = true;
      if (existingFrogs) {
        for (var i = 0; i < existingFrogs.length; i++) {
          if (dist(x, y, existingFrogs[i].x, existingFrogs[i].y) < 110) {
            ok = false;
            break;
          }
        }
      }
      best = { x: x, y: y };
      if (ok) return best;
    }
    return best;
  }

  function randomRelicPos(existingRelics, existingRings) {
    var rz = CONFIG.RING_ZONE;
    var best = { x: 640, y: 360 };
    for (var attempt = 0; attempt < 20; attempt++) {
      var x = rz.minX + 60 + Math.random() * (rz.maxX - rz.minX - 120);
      var y = rz.minY + 35 + Math.random() * (rz.maxY - rz.minY - 70);
      var ok = true;
      var i;
      if (existingRelics) {
        for (i = 0; i < existingRelics.length; i++) {
          if (dist(x, y, existingRelics[i].x, existingRelics[i].y) < 100) {
            ok = false;
            break;
          }
        }
      }
      if (ok && existingRings) {
        for (i = 0; i < existingRings.length; i++) {
          if (dist(x, y, existingRings[i].x, existingRings[i].y) < 88) {
            ok = false;
            break;
          }
        }
      }
      best = { x: x, y: y };
      if (ok) return best;
    }
    return best;
  }

  NS.world = {
    buildBackgroundCache: buildBackgroundCache,
    drawBackground: drawBackground,
    getLaneSegments: getLaneSegments,
    sampleLaneByDist: sampleLaneByDist,
    isInsideRingZone: isInsideRingZone,
    validateRingPlacement: validateRingPlacement,
    clampHeroPos: clampHeroPos,
    randomBabyFrogPos: randomBabyFrogPos,
    randomRelicPos: randomRelicPos,
    dist: dist
  };
})(window);
