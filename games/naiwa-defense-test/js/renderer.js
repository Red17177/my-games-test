/* =====================================================================
   保卫奶蛙 (Naiwa Defense) — 盲盒手办级精细软陶 Canvas 2D 渲染层
   导出：window.NaiwaDefenseRenderer
   特性：
   - 零模糊投影开销：全多层立体软陶渐变、AO 接触暗部与高光塑形
   - 高清离屏精灵缓存（192×192）：12 星座萌系奶蛙 + 12 黄金圣斗士首次精绘缓存，
     战场 60FPS 零掉帧，同时叠加实时动态武器/水波/双鱼/佛光/技能特效
   - 精准还原奶蛙三视图梨形本体、Q 版盲盒手办比例，以及弯腰捂肚张嘴露牙捧腹大笑特写
   ===================================================================== */
(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var SPRITE_SIZE = 256;
  var SPRITE_HALF = SPRITE_SIZE * 0.5;
  var SPRITE_REF_R = 61; // 256px 高清离屏精灵标准半径（保持与原 192/46 一致的屏幕比例，像素密度 +78%）

  var spriteCache = {};
  var hitFlashCache = {};
  var enemySortBuf = []; // 复用排序缓冲数组，消除每帧 enemies.slice().sort() GC

  // ==================== 主题配色表 ====================
  var THEME_PALETTES = {
    meadow: {
      bgTop: '#8be060',
      bgBottom: '#57ad3c',
      tileA: '#82d85a',
      tileB: '#75cc4e',
      tileLine: 'rgba(255, 255, 255, 0.14)',
      roadBorder: '#c28f48',
      roadFill: '#f4daa2',
      roadDash: 'rgba(255, 249, 224, 0.72)',
      decorDot: '#fff6b8'
    },
    sandstone: {
      bgTop: '#f3cb7b',
      bgBottom: '#d79e4a',
      tileA: '#efca80',
      tileB: '#e5bc6d',
      tileLine: 'rgba(130, 82, 24, 0.12)',
      roadBorder: '#9e6226',
      roadFill: '#faebd0',
      roadDash: 'rgba(222, 166, 78, 0.65)',
      decorDot: '#fff0c2'
    },
    starlight: {
      bgTop: '#2b265c',
      bgBottom: '#161438',
      tileA: '#2c295c',
      tileB: '#23204e',
      tileLine: 'rgba(176, 174, 255, 0.14)',
      roadBorder: '#b58d35',
      roadFill: '#453e82',
      roadDash: 'rgba(255, 226, 128, 0.6)',
      decorDot: '#ffe88c'
    }
  };

  // ==================== 离屏精灵缓存工具 ====================
  function createOffscreenCanvas(size) {
    if (typeof document === 'undefined' || !document.createElement) return null;
    try {
      var c = document.createElement('canvas');
      if (!c || typeof c.getContext !== 'function') return null;
      c.width = size;
      c.height = size;
      var cctx = c.getContext('2d');
      if (!cctx) return null;
      return { canvas: c, ctx: cctx };
    } catch (_e) {
      return null;
    }
  }

  function getCachedSprite(key, painter) {
    if (spriteCache[key]) return spriteCache[key];
    var off = createOffscreenCanvas(SPRITE_SIZE);
    if (!off) return null;
    off.ctx.clearRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    painter(off.ctx, SPRITE_HALF, SPRITE_HALF + 11, SPRITE_REF_R);
    spriteCache[key] = off.canvas;
    return off.canvas;
  }

  // 生成与精灵轮廓严丝合缝的受击白模剪影缓存（零 shadowBlur）
  function getHitFlashSprite(key, sourceCanvas, tint) {
    var fKey = key + '_flash_' + (tint || '#fffaf0');
    if (hitFlashCache[fKey]) return hitFlashCache[fKey];
    if (!sourceCanvas) return null;
    var off = createOffscreenCanvas(SPRITE_SIZE);
    if (!off) return null;
    off.ctx.clearRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    off.ctx.drawImage(sourceCanvas, 0, 0);
    off.ctx.globalCompositeOperation = 'source-in';
    off.ctx.fillStyle = tint || '#fffaf0';
    off.ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    off.ctx.globalCompositeOperation = 'source-over';
    hitFlashCache[fKey] = off.canvas;
    return off.canvas;
  }

  // ==================== 布局与坐标换算 ====================
  function computeLayout(canvasW, canvasH, opts) {
    var cfg = global.NaiwaDefenseConfig || { GRID_COLS: 12, GRID_ROWS: 7 };
    var cols = cfg.GRID_COLS || 12;
    var rows = cfg.GRID_ROWS || 7;
    var hudTop = (opts && opts.hudTop != null) ? opts.hudTop : (canvasH < 460 ? 44 : 58);
    var hudBottom = (opts && opts.hudBottom != null) ? opts.hudBottom : (canvasH < 460 ? 34 : 46);
    var padX = Math.max(10, Math.min(28, canvasW * 0.02));

    var availW = Math.max(240, canvasW - padX * 2);
    var availH = Math.max(160, canvasH - hudTop - hudBottom);
    var cellSize = Math.floor(Math.min(availW / cols, availH / rows));
    if (cellSize < 24) cellSize = 24;

    var boardW = cellSize * cols;
    var boardH = cellSize * rows;
    var offsetX = Math.floor((canvasW - boardW) * 0.5);
    var offsetY = Math.floor(hudTop + (availH - boardH) * 0.5);

    return {
      canvasW: canvasW,
      canvasH: canvasH,
      cols: cols,
      rows: rows,
      cellSize: cellSize,
      boardW: boardW,
      boardH: boardH,
      offsetX: offsetX,
      offsetY: offsetY,
      hudTop: hudTop,
      hudBottom: hudBottom
    };
  }

  function gridToWorld(layout, col, row) {
    return {
      x: layout.offsetX + (col + 0.5) * layout.cellSize,
      y: layout.offsetY + (row + 0.5) * layout.cellSize
    };
  }

  function worldToGrid(layout, x, y) {
    var col = Math.floor((x - layout.offsetX) / layout.cellSize);
    var row = Math.floor((y - layout.offsetY) / layout.cellSize);
    if (col < 0 || col >= layout.cols || row < 0 || row >= layout.rows) return null;
    return { col: col, row: row };
  }

  // ==================== 通用几何与材质辅助 ====================
  function fillRoundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawStarShape(ctx, cx, cy, spikes, outerR, innerR) {
    var rot = -Math.PI * 0.5;
    var step = Math.PI / spikes;
    ctx.beginPath();
    for (var i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
  }

  function makeGoldMetalGrad(ctx, x0, y0, x1, y1) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, '#fffee3');
    g.addColorStop(0.18, '#ffe77a');
    g.addColorStop(0.42, '#eba91e');
    g.addColorStop(0.58, '#ffd954');
    g.addColorStop(0.80, '#b56e08');
    g.addColorStop(1, '#6f3e03');
    return g;
  }

  function makeClayYellowGrad(ctx, cx, cy, r) {
    var g = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.36, r * 0.06, cx, cy + r * 0.08, r * 1.22);
    g.addColorStop(0, '#fff9b8');
    g.addColorStop(0.30, '#ffde52');
    g.addColorStop(0.68, '#f7ae1f');
    g.addColorStop(0.90, '#e38d11');
    g.addColorStop(1, '#c9720a');
    return g;
  }

  function makeClayBellyGrad(ctx, cx, cy, r) {
    var g = ctx.createRadialGradient(cx - r * 0.16, cy - r * 0.22, r * 0.05, cx, cy + r * 0.14, r * 1.16);
    g.addColorStop(0, '#fffef9');
    g.addColorStop(0.54, '#fcf0d5');
    g.addColorStop(0.84, '#efd6a9');
    g.addColorStop(1, '#dfb984');
    return g;
  }

  // 立体橄榄棕渐变小手/小脚（自然锥形收窄 + 圆润小手指，精准对齐参考图三视图）
  function drawClayLimb(ctx, x0, y0, cx, cy, x1, y1, width, tipColor, noFingers) {
    var tip = tipColor || '#524224';
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, '#f9c234');
    g.addColorStop(0.52, '#eea21c');
    g.addColorStop(0.78, '#8d6e38');
    g.addColorStop(1, tip);
    ctx.strokeStyle = g;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();

    // 柔和顶部受光高光带
    ctx.strokeStyle = 'rgba(255, 252, 206, 0.42)';
    ctx.lineWidth = width * 0.26;
    ctx.beginPath();
    ctx.moveTo(x0, y0 - width * 0.13);
    ctx.quadraticCurveTo(cx, cy - width * 0.15, x0 + (x1 - x0) * 0.62, y0 + (y1 - y0) * 0.62 - width * 0.1);
    ctx.stroke();

    // 末端圆润小手指（仅当宽度足够时绘制，避免小图噪点）
    if (!noFingers && width >= 4.2) {
      var tx = x1 - cx;
      var ty = y1 - cy;
      var tLen = Math.sqrt(tx * tx + ty * ty) || 1;
      var dirAng = Math.atan2(ty / tLen, tx / tLen);
      ctx.save();
      ctx.translate(x1, y1);
      ctx.rotate(dirAng);
      ctx.fillStyle = tip;
      var fLen = width * 0.38;
      var fWid = Math.max(1.2, width * 0.17);
      var fAngles = [-0.46, -0.06, 0.38];
      for (var fi = 0; fi < fAngles.length; fi++) {
        ctx.save();
        ctx.rotate(fAngles[fi]);
        ctx.beginPath();
        ctx.ellipse(fLen * 0.72, 0, fLen * 0.68, fWid, 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
      }
      // 内侧小拇指
      ctx.beginPath();
      ctx.ellipse(fLen * 0.22, -width * 0.34, fLen * 0.42, fWid * 0.9, -0.95, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
  }

  // 绘制参考图标志性的嫩绿眼眶+漆黑大瞳孔+双高光圆眼
  function drawClayEyes(ctx, eyeX, eyeY, eyeR, mood) {
    if (mood === 'blink' || mood === 'serene') {
      ctx.strokeStyle = '#52300e';
      ctx.lineWidth = Math.max(1.8, eyeR * 0.42);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-eyeX - eyeR * 0.85, eyeY);
      ctx.quadraticCurveTo(-eyeX, eyeY + eyeR * 0.55, -eyeX + eyeR * 0.85, eyeY);
      ctx.moveTo(eyeX - eyeR * 0.85, eyeY);
      ctx.quadraticCurveTo(eyeX, eyeY + eyeR * 0.55, eyeX + eyeR * 0.85, eyeY);
      ctx.stroke();
      return;
    }

    if (mood === 'hurt') {
      ctx.strokeStyle = '#4a250d';
      ctx.lineWidth = Math.max(2, eyeR * 0.44);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-eyeX - eyeR * 0.72, eyeY - eyeR * 0.55);
      ctx.lineTo(-eyeX + eyeR * 0.45, eyeY);
      ctx.lineTo(-eyeX - eyeR * 0.72, eyeY + eyeR * 0.55);
      ctx.moveTo(eyeX + eyeR * 0.72, eyeY - eyeR * 0.55);
      ctx.lineTo(eyeX - eyeR * 0.45, eyeY);
      ctx.lineTo(eyeX + eyeR * 0.72, eyeY + eyeR * 0.55);
      ctx.stroke();
      // 委屈泪花
      ctx.fillStyle = '#72dcff';
      ctx.beginPath();
      ctx.arc(-eyeX - eyeR * 0.9, eyeY + eyeR * 0.8, eyeR * 0.46, 0, TWO_PI);
      ctx.arc(eyeX + eyeR * 0.9, eyeY + eyeR * 0.8, eyeR * 0.46, 0, TWO_PI);
      ctx.fill();
      return;
    }

    var sides = [-1, 1];
    for (var s = 0; s < 2; s++) {
      var ex = sides[s] * eyeX;
      // 眼窝微凹阴影
      ctx.fillStyle = 'rgba(176, 112, 16, 0.25)';
      ctx.beginPath();
      ctx.arc(ex, eyeY + eyeR * 0.14, eyeR * 1.12, 0, TWO_PI);
      ctx.fill();

      // 立体嫩绿虹膜渐变
      var irisG = ctx.createRadialGradient(ex - eyeR * 0.25, eyeY - eyeR * 0.25, eyeR * 0.1, ex, eyeY, eyeR);
      irisG.addColorStop(0, '#c6f59e');
      irisG.addColorStop(0.58, '#78c968');
      irisG.addColorStop(1, '#3d7d3a');
      ctx.fillStyle = irisG;
      ctx.beginPath();
      ctx.arc(ex, eyeY, eyeR, 0, TWO_PI);
      ctx.fill();

      // 漆黑圆润大瞳孔
      ctx.fillStyle = '#151c14';
      ctx.beginPath();
      ctx.arc(ex, eyeY + eyeR * 0.02, eyeR * 0.62, 0, TWO_PI);
      ctx.fill();

      // 左上主高光 + 右下微弱反光（盲盒手办神韵）
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - eyeR * 0.26, eyeY - eyeR * 0.28, eyeR * 0.26, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = 'rgba(218, 255, 206, 0.65)';
      ctx.beginPath();
      ctx.arc(ex + eyeR * 0.24, eyeY + eyeR * 0.26, eyeR * 0.12, 0, TWO_PI);
      ctx.fill();
    }
  }

  // 盲盒手办双层雕刻圆柱台座（Lv.1 米白陶土 / Lv.2 银瓷 / Lv.3 黄金圣殿，含独立铭牌区防星级遮挡）
  function drawFigurinePedestal(ctx, x, y, rx, ry, level, symbol, isGoldSaint) {
    ctx.save();
    ctx.translate(x, y);
    var isGold = Boolean(isGoldSaint || level >= 3);
    var isSilver = Boolean(!isGold && level === 2);

    // 地面柔和接触投影（AO）
    ctx.fillStyle = 'rgba(38, 22, 6, 0.3)';
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.88, rx * 1.18, ry * 0.94, 0, 0, TWO_PI);
    ctx.fill();

    // 下层底座裙边（略宽，还原盲盒阶梯感）
    var lowerRx = rx * 1.08;
    var lowerThick = ry * 0.42;
    var lowerSideG = ctx.createLinearGradient(-lowerRx, 0, lowerRx, 0);
    if (isGold) {
      lowerSideG.addColorStop(0, '#784404');
      lowerSideG.addColorStop(0.32, '#e6ae2c');
      lowerSideG.addColorStop(0.66, '#b8720c');
      lowerSideG.addColorStop(1, '#5c3102');
    } else if (isSilver) {
      lowerSideG.addColorStop(0, '#6a8096');
      lowerSideG.addColorStop(0.34, '#d9e7f5');
      lowerSideG.addColorStop(0.68, '#9cb5cc');
      lowerSideG.addColorStop(1, '#55697d');
    } else {
      lowerSideG.addColorStop(0, '#9c7b50');
      lowerSideG.addColorStop(0.35, '#eed7b0');
      lowerSideG.addColorStop(0.7, '#c7a474');
      lowerSideG.addColorStop(1, '#82633b');
    }
    ctx.fillStyle = lowerSideG;
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.46 + lowerThick, lowerRx, ry * 0.78, 0, 0, Math.PI);
    ctx.lineTo(-lowerRx, ry * 0.46);
    ctx.ellipse(0, ry * 0.46, lowerRx, ry * 0.78, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();

    // 阶梯凹槽暗影
    ctx.strokeStyle = 'rgba(64, 38, 12, 0.32)';
    ctx.lineWidth = Math.max(1.2, ry * 0.14);
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.44, rx * 1.01, ry * 0.74, 0, 0.08, Math.PI - 0.08);
    ctx.stroke();

    // 上层台座侧壁厚度
    var sideGrad = ctx.createLinearGradient(-rx, 0, rx, 0);
    if (isGold) {
      sideGrad.addColorStop(0, '#9c5d08');
      sideGrad.addColorStop(0.34, '#ffe168');
      sideGrad.addColorStop(0.68, '#d49014');
      sideGrad.addColorStop(1, '#7c4504');
    } else if (isSilver) {
      sideGrad.addColorStop(0, '#8ba3b8');
      sideGrad.addColorStop(0.35, '#f0f7fc');
      sideGrad.addColorStop(0.7, '#b5c8d9');
      sideGrad.addColorStop(1, '#6f8599');
    } else {
      sideGrad.addColorStop(0, '#b59264');
      sideGrad.addColorStop(0.35, '#f9ebd0');
      sideGrad.addColorStop(0.72, '#dbbf8f');
      sideGrad.addColorStop(1, '#987549');
    }
    var thick = ry * 0.56;
    ctx.fillStyle = sideGrad;
    ctx.beginPath();
    ctx.ellipse(0, thick, rx, ry * 0.82, 0, 0, Math.PI);
    ctx.lineTo(-rx, 0);
    ctx.ellipse(0, 0, rx, ry * 0.82, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();

    // 台座顶面
    var topGrad = ctx.createRadialGradient(-rx * 0.22, -ry * 0.24, rx * 0.06, 0, 0, rx * 1.08);
    if (isGold) {
      topGrad.addColorStop(0, '#fffce0');
      topGrad.addColorStop(0.60, '#f5c23b');
      topGrad.addColorStop(1, '#bc740a');
    } else if (isSilver) {
      topGrad.addColorStop(0, '#ffffff');
      topGrad.addColorStop(0.68, '#ddecf8');
      topGrad.addColorStop(1, '#9fb8cf');
    } else {
      topGrad.addColorStop(0, '#fffdf5');
      topGrad.addColorStop(0.68, '#f4e2c2');
      topGrad.addColorStop(1, '#cba775');
    }
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry * 0.82, 0, 0, TWO_PI);
    ctx.fill();

    // 顶面高光倒角环与内圈雕纹
    ctx.strokeStyle = isGold ? 'rgba(255, 253, 214, 0.85)' : (isSilver ? 'rgba(255,255,255,0.85)' : 'rgba(255, 250, 232, 0.72)');
    ctx.lineWidth = Math.max(1.1, rx * 0.042);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.96, ry * 0.77, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();

    ctx.strokeStyle = isGold ? 'rgba(138, 82, 8, 0.45)' : (isSilver ? 'rgba(98, 126, 152, 0.42)' : 'rgba(168, 128, 72, 0.45)');
    ctx.lineWidth = Math.max(1, rx * 0.032);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.82, ry * 0.64, 0, 0, TWO_PI);
    ctx.stroke();

    // 正前方圆形浮雕星座铭牌
    if (symbol && rx >= 18) {
      var medY = thick * 0.74;
      var medR = Math.max(6.2, Math.min(9.5, ry * 0.56));
      ctx.fillStyle = isGold ? '#fff2b2' : (isSilver ? '#f4f9ff' : '#fff8e8');
      ctx.strokeStyle = isGold ? '#8f5205' : (isSilver ? '#738ea6' : '#ab8452');
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, medY, medR * 1.15, medR * 0.82, 0, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.font = 'bold ' + Math.round(Math.max(8.5, medR * 1.22)) + 'px "Segoe UI Symbol", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isGold ? '#6b3b03' : (isSilver ? '#355068' : '#7a5426');
      ctx.fillText(symbol, 0, medY + 0.5);
    }

    ctx.restore();
  }

  // ==================== 模块 1：通用软陶奶蛙底座 ====================
  // 支持 style: 'chibi'（12 星座盲盒 Q 版比例）与 'classic'（原版三视图梨形比例）
  function drawClayNaiwaBody(ctx, x, y, r, opts) {
    var o = opts || {};
    var style = o.style || 'classic';
    var mood = o.mood || 'happy'; // happy | open | blink | sweat | hurt | laugh | serene | fierce
    var armPose = o.armPose || 'idle'; // idle | raise | hold | hip | wide | balance | none
    var hideFeet = Boolean(o.hideFeet);
    var scaleX = o.scaleX || 1;
    var scaleY = o.scaleY || 1;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scaleX, scaleY);

    if (!o.noShadow) {
      ctx.fillStyle = 'rgba(46, 30, 10, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.92, r * 0.78, r * 0.24, 0, 0, TWO_PI);
      ctx.fill();
    }

    if (style === 'chibi') {
      // ===== Q 版盲盒手办奶蛙比例（精准还原 image_70a552.png） =====
      // 1. 粗短圆润小短腿 + 深棕三趾小脚掌
      if (!hideFeet) {
        var legSides = [-1, 1];
        for (var ls = 0; ls < 2; ls++) {
          var sx = legSides[ls];
          var legG = ctx.createLinearGradient(sx * r * 0.3, r * 0.42, sx * r * 0.3, r * 0.9);
          legG.addColorStop(0, '#f5ae20');
          legG.addColorStop(0.7, '#e69412');
          legG.addColorStop(1, '#c9780a');
          ctx.fillStyle = legG;
          fillRoundRect(ctx, sx * r * 0.32 - r * 0.17, r * 0.48, r * 0.34, r * 0.38, r * 0.14);
          ctx.fill();

          // 三趾小棕脚掌
          ctx.fillStyle = '#6e5735';
          ctx.beginPath();
          ctx.ellipse(sx * r * 0.32, r * 0.87, r * 0.2, r * 0.085, 0, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = '#574325';
          ctx.beginPath();
          ctx.arc(sx * r * 0.22, r * 0.89, r * 0.055, 0, TWO_PI);
          ctx.arc(sx * r * 0.32, r * 0.9, r * 0.058, 0, TWO_PI);
          ctx.arc(sx * r * 0.42, r * 0.89, r * 0.055, 0, TWO_PI);
          ctx.fill();
        }
      }

      // 2. 手臂（根据姿势在身体两侧）
      if (armPose !== 'none') {
        if (armPose === 'raise') {
          drawClayLimb(ctx, -r * 0.56, r * 0.08, -r * 0.86, -r * 0.08, -r * 0.92, -r * 0.3, r * 0.26);
          drawClayLimb(ctx, r * 0.56, r * 0.08, r * 0.86, -r * 0.08, r * 0.92, -r * 0.3, r * 0.26);
        } else if (armPose === 'wide') {
          drawClayLimb(ctx, -r * 0.56, r * 0.08, -r * 0.88, r * 0.12, -r * 0.96, r * 0.18, r * 0.24);
          drawClayLimb(ctx, r * 0.56, r * 0.08, r * 0.88, r * 0.12, r * 0.96, r * 0.18, r * 0.24);
        } else if (armPose === 'balance') {
          drawClayLimb(ctx, -r * 0.56, r * 0.08, -r * 0.86, r * 0.18, -r * 1.0, r * 0.04, r * 0.23);
          drawClayLimb(ctx, r * 0.56, r * 0.08, r * 0.86, r * 0.18, r * 1.0, r * 0.04, r * 0.23);
        } else if (armPose === 'hip') {
          drawClayLimb(ctx, -r * 0.56, r * 0.08, -r * 0.92, r * 0.24, -r * 0.62, r * 0.4, r * 0.24);
          drawClayLimb(ctx, r * 0.56, r * 0.08, r * 0.88, r * 0.12, r * 0.86, r * 0.32, r * 0.24);
        } else if (armPose === 'hold') {
          drawClayLimb(ctx, -r * 0.54, r * 0.1, -r * 0.72, r * 0.32, -r * 0.36, r * 0.32, r * 0.24);
          drawClayLimb(ctx, r * 0.54, r * 0.1, r * 0.72, r * 0.32, r * 0.36, r * 0.32, r * 0.24);
        } else {
          drawClayLimb(ctx, -r * 0.56, r * 0.06, -r * 0.82, r * 0.26, -r * 0.74, r * 0.44, r * 0.24);
          drawClayLimb(ctx, r * 0.56, r * 0.06, r * 0.82, r * 0.26, r * 0.74, r * 0.44, r * 0.24);
        }
      }

      // 3. 圆滚身体（底部饱满微带暖橙 AO）
      ctx.fillStyle = makeClayYellowGrad(ctx, 0, r * 0.24, r * 0.72);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.26, r * 0.66, r * 0.54, 0, 0, TWO_PI);
      ctx.fill();

      // 奶油大肚皮
      ctx.fillStyle = makeClayBellyGrad(ctx, 0, r * 0.3, r * 0.46);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.32, r * 0.45, r * 0.37, 0, 0, TWO_PI);
      ctx.fill();

      // 颈部柔暗遮蔽（凸显大头立体层次）
      ctx.fillStyle = 'rgba(184, 108, 12, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.06, r * 0.48, r * 0.14, 0, 0, TWO_PI);
      ctx.fill();

      // 4. Q 版大圆头（微扁椭圆，额头圆润光泽）
      ctx.fillStyle = makeClayYellowGrad(ctx, 0, -r * 0.46, r * 0.66);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.44, r * 0.61, r * 0.52, 0, 0, TWO_PI);
      ctx.fill();

      // 额头软陶哑光高光
      ctx.fillStyle = 'rgba(255, 255, 224, 0.46)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.18, -r * 0.74, r * 0.24, r * 0.12, -0.25, 0, TWO_PI);
      ctx.fill();

      // 粉嫩软陶腮红
      ctx.fillStyle = 'rgba(255, 134, 108, 0.34)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.38, -r * 0.32, r * 0.12, r * 0.075, 0, 0, TWO_PI);
      ctx.ellipse(r * 0.38, -r * 0.32, r * 0.12, r * 0.075, 0, 0, TWO_PI);
      ctx.fill();

      // 五官
      drawClayEyes(ctx, r * 0.25, -r * 0.45, r * 0.145, mood);
      drawClayMouth(ctx, 0, -r * 0.27, r, mood);
    } else {
      // ===== 原版三视图梨形软陶奶蛙（精准还原参考图 3 三视图比例与三趾鸭蹼） =====
      // 1. 粗壮上腿微收至扁平外撇橄榄棕三趾鸭蹼脚
      if (!hideFeet) {
        var sides2 = [-1, 1];
        for (var s2 = 0; s2 < 2; s2++) {
          var sg = sides2[s2];
          var lg2 = ctx.createLinearGradient(sg * r * 0.3, r * 0.44, sg * r * 0.38, r * 0.94);
          lg2.addColorStop(0, '#f4a81a');
          lg2.addColorStop(0.68, '#d48d16');
          lg2.addColorStop(1, '#6f5c35');
          ctx.fillStyle = lg2;
          ctx.beginPath();
          ctx.moveTo(sg * r * 0.16, r * 0.5);
          ctx.lineTo(sg * r * 0.52, r * 0.46);
          ctx.lineTo(sg * r * 0.4, r * 0.88);
          ctx.lineTo(sg * r * 0.25, r * 0.88);
          ctx.closePath();
          ctx.fill();
          // 外撇扁平三趾鸭蹼脚掌
          ctx.fillStyle = '#5e4e2d';
          ctx.beginPath();
          ctx.ellipse(sg * r * 0.38, r * 0.9, r * 0.26, r * 0.08, sg * 0.12, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = '#4c3e22';
          ctx.beginPath();
          ctx.ellipse(sg * r * 0.24, r * 0.92, r * 0.075, r * 0.04, -sg * 0.12, 0, TWO_PI);
          ctx.ellipse(sg * r * 0.39, r * 0.93, r * 0.085, r * 0.042, sg * 0.08, 0, TWO_PI);
          ctx.ellipse(sg * r * 0.54, r * 0.91, r * 0.08, r * 0.038, sg * 0.25, 0, TWO_PI);
          ctx.fill();
        }
      }

      // 2. 标志性上窄下圆饱满梨形一体身躯（无颈线断层 + 暖色边缘反光）
      var pearG = ctx.createRadialGradient(-r * 0.22, -r * 0.44, r * 0.06, 0, r * 0.12, r * 1.24);
      pearG.addColorStop(0, '#fff9b2');
      pearG.addColorStop(0.38, '#ffdc4a');
      pearG.addColorStop(0.76, '#f4a51b');
      pearG.addColorStop(0.94, '#d9810e');
      pearG.addColorStop(1, '#c46c08');
      ctx.fillStyle = pearG;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.96);
      ctx.bezierCurveTo(r * 0.4, -r * 0.96, r * 0.44, -r * 0.52, r * 0.64, -r * 0.16);
      ctx.bezierCurveTo(r * 0.92, r * 0.26, r * 0.82, r * 0.74, 0, r * 0.76);
      ctx.bezierCurveTo(-r * 0.82, r * 0.74, -r * 0.92, r * 0.26, -r * 0.64, -r * 0.16);
      ctx.bezierCurveTo(-r * 0.44, -r * 0.52, -r * 0.4, -r * 0.96, 0, -r * 0.96);
      ctx.closePath();
      ctx.fill();

      // 右侧边缘柔和环境光 Rim Light
      ctx.strokeStyle = 'rgba(255, 250, 200, 0.36)';
      ctx.lineWidth = Math.max(1.4, r * 0.06);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.bezierCurveTo(r * 0.42, -r * 0.46, r * 0.62, -r * 0.12, r * 0.78, r * 0.22);
      ctx.stroke();

      // 梨形头顶柔和哑光高光
      ctx.fillStyle = 'rgba(255, 255, 224, 0.48)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.13, -r * 0.76, r * 0.17, r * 0.095, -0.35, 0, TWO_PI);
      ctx.fill();

      // 饱满低置超宽奶油大肚皮（对齐三视图比例）
      ctx.fillStyle = makeClayBellyGrad(ctx, 0, r * 0.2, r * 0.62);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.22, r * 0.58, r * 0.44, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 248, 0.38)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.16, r * 0.04, r * 0.24, r * 0.12, -0.18, 0, TWO_PI);
      ctx.fill();

      // 两侧略垂圆润小臂 + 渐变深橄榄棕五指小手
      if (armPose === 'raise') {
        drawClayLimb(ctx, -r * 0.54, -r * 0.16, -r * 0.84, -r * 0.28, -r * 0.86, -r * 0.54, r * 0.22);
        drawClayLimb(ctx, r * 0.54, -r * 0.16, r * 0.84, -r * 0.28, r * 0.86, -r * 0.54, r * 0.22);
      } else if (armPose !== 'none') {
        drawClayLimb(ctx, -r * 0.56, -r * 0.12, -r * 0.82, r * 0.18, -r * 0.7, r * 0.46, r * 0.22);
        drawClayLimb(ctx, r * 0.56, -r * 0.12, r * 0.82, r * 0.18, r * 0.7, r * 0.46, r * 0.22);
      }

      // 原版高位微凸嫩绿圆眼与淡淡温柔微笑
      drawClayEyes(ctx, r * 0.22, -r * 0.67, r * 0.145, mood);
      drawClayMouth(ctx, 0, -r * 0.49, r * 0.9, mood);
    }

    ctx.restore();
  }

  function drawClayMouth(ctx, cx, cy, r, mood) {
    ctx.save();
    ctx.translate(cx, cy);
    if (mood === 'open') {
      // 双子 / 双鱼等开心大笑红口
      ctx.fillStyle = '#a83328';
      ctx.beginPath();
      ctx.arc(0, -r * 0.02, r * 0.14, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff7d75';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.06, r * 0.085, r * 0.045, 0, 0, TWO_PI);
      ctx.fill();
    } else if (mood === 'roar') {
      // 狮子座威萌露小尖牙大笑
      ctx.fillStyle = '#5e1a18';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.03, r * 0.17, r * 0.12, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#e86868';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.09, r * 0.1, r * 0.055, 0, 0, TWO_PI);
      ctx.fill();
      // 左右小虎牙
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-r * 0.11, -r * 0.04); ctx.lineTo(-r * 0.06, r * 0.04); ctx.lineTo(-r * 0.02, -r * 0.04);
      ctx.moveTo(r * 0.11, -r * 0.04); ctx.lineTo(r * 0.06, r * 0.04); ctx.lineTo(r * 0.02, -r * 0.04);
      ctx.closePath();
      ctx.fill();
      // 小红粉狮鼻
      ctx.fillStyle = '#754121';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.1, r * 0.085, r * 0.055, 0, 0, TWO_PI);
      ctx.fill();
    } else if (mood === 'hurt') {
      ctx.strokeStyle = '#592d0e';
      ctx.lineWidth = Math.max(1.6, r * 0.055);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.14, r * 0.04);
      ctx.quadraticCurveTo(0, -r * 0.06, r * 0.14, r * 0.04);
      ctx.stroke();
    } else if (mood === 'sweat') {
      ctx.fillStyle = '#6c3e18';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.075, r * 0.06, 0, 0, TWO_PI);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#663c12';
      ctx.lineWidth = Math.max(1.5, r * 0.048);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.14, -r * 0.01);
      ctx.quadraticCurveTo(0, r * 0.08, r * 0.14, -r * 0.01);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ==================== 专属精绘：参考图 8 弯腰捧腹大笑姿势 ====================
  function drawLaughingNaiwaPose(ctx, x, y, r, laughOpen, time) {
    var open = Math.max(0.25, Math.min(1, laughOpen || 0.8));
    var tremble = Math.sin((time || 0) * 26) * r * 0.035;

    ctx.save();
    var sx = 1 + open * 0.055 * Math.sin((time || 0) * 18);
    var sy = 1 - open * 0.045 * Math.sin((time || 0) * 18);
    ctx.translate(x + tremble, y);
    ctx.scale(sx, sy);

    // 站稳微屈双腿（底部微暗暖黄渐变）
    var legG = ctx.createLinearGradient(0, r * 0.42, 0, r * 0.96);
    legG.addColorStop(0, '#ec9c18');
    legG.addColorStop(1, '#c7770c');
    ctx.fillStyle = legG;
    fillRoundRect(ctx, -r * 0.56, r * 0.45, r * 0.34, r * 0.48, r * 0.14);
    ctx.fill();
    fillRoundRect(ctx, r * 0.18, r * 0.45, r * 0.34, r * 0.48, r * 0.14);
    ctx.fill();
    ctx.fillStyle = '#6b5735';
    ctx.beginPath();
    ctx.ellipse(-r * 0.42, r * 0.94, r * 0.24, r * 0.08, -0.05, 0, TWO_PI);
    ctx.ellipse(r * 0.38, r * 0.94, r * 0.24, r * 0.08, 0.05, 0, TWO_PI);
    ctx.fill();

    // 高度还原参考图 8：上半身大幅前倾驼背、圆润鼓肚
    var bodyG = ctx.createRadialGradient(-r * 0.25, -r * 0.55, r * 0.1, r * 0.08, r * 0.05, r * 1.28);
    bodyG.addColorStop(0, '#fff7a8');
    bodyG.addColorStop(0.42, '#ffd642');
    bodyG.addColorStop(0.82, '#ee9b18');
    bodyG.addColorStop(1, '#c9720a');
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.moveTo(-r * 0.38, -r * 0.94);
    ctx.bezierCurveTo(r * 0.18, -r * 1.04, r * 0.84, -r * 0.58, r * 0.92, r * 0.08);
    ctx.bezierCurveTo(r * 0.96, r * 0.62, r * 0.52, r * 0.82, -r * 0.04, r * 0.8);
    ctx.bezierCurveTo(-r * 0.62, r * 0.78, -r * 0.88, r * 0.44, -r * 0.78, -r * 0.08);
    ctx.bezierCurveTo(-r * 0.72, -r * 0.46, -r * 0.72, -r * 0.84, -r * 0.38, -r * 0.94);
    ctx.closePath();
    ctx.fill();

    // 背部软陶大弧面柔光
    ctx.fillStyle = 'rgba(255, 255, 224, 0.36)';
    ctx.beginPath();
    ctx.ellipse(r * 0.14, -r * 0.52, r * 0.38, r * 0.18, 0.48, 0, TWO_PI);
    ctx.fill();

    // 奶油大圆肚皮（偏左前凸出）
    ctx.fillStyle = makeClayBellyGrad(ctx, -r * 0.14, r * 0.18, r * 0.62);
    ctx.beginPath();
    ctx.ellipse(-r * 0.12, r * 0.22, r * 0.58, r * 0.46, 0.08, 0, TWO_PI);
    ctx.fill();

    // 双臂从两侧厚实弯折环抱捂紧肚皮（关闭重复手指，由下方交叠精绘五指）
    drawClayLimb(ctx, -r * 0.64, -r * 0.14, -r * 0.88, r * 0.24, -r * 0.4, r * 0.36, r * 0.31, '#584829', true);
    drawClayLimb(ctx, r * 0.44, -r * 0.06, r * 0.58, r * 0.28, r * 0.08, r * 0.36, r * 0.32, '#584829', true);

    // 精细深橄榄棕五指小手交叠按压在奶油肚皮中央（补柔和掌背高光与指缝分离感）
    ctx.fillStyle = '#5c4c2f';
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, r * 0.36, r * 0.19, r * 0.125, 0.18, 0, TWO_PI);
    ctx.ellipse(r * 0.07, r * 0.37, r * 0.2, r * 0.125, -0.14, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = 'rgba(248, 210, 128, 0.24)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.38, r * 0.31, r * 0.1, r * 0.055, 0.18, 0, TWO_PI);
    ctx.ellipse(r * 0.11, r * 0.32, r * 0.1, r * 0.055, -0.14, 0, TWO_PI);
    ctx.fill();
    // 清晰分叉手指
    ctx.strokeStyle = '#3d311c';
    ctx.lineWidth = Math.max(1.8, r * 0.055);
    ctx.lineCap = 'round';
    ctx.beginPath();
    // 左手三指缝隙
    ctx.moveTo(-r * 0.23, r * 0.29); ctx.lineTo(-r * 0.09, r * 0.3);
    ctx.moveTo(-r * 0.21, r * 0.36); ctx.lineTo(-r * 0.06, r * 0.37);
    ctx.moveTo(-r * 0.22, r * 0.42); ctx.lineTo(-r * 0.1, r * 0.43);
    // 右手三指缝隙
    ctx.moveTo(-r * 0.03, r * 0.3); ctx.lineTo(-r * 0.16, r * 0.31);
    ctx.moveTo(-r * 0.04, r * 0.37); ctx.lineTo(-r * 0.19, r * 0.38);
    ctx.moveTo(-r * 0.03, r * 0.43); ctx.lineTo(-r * 0.16, r * 0.44);
    ctx.stroke();

    // 偏左前俯的眯眼弯弧（微内收贴合轮廓，还原笑到挤眼）
    ctx.strokeStyle = '#241408';
    ctx.lineWidth = Math.max(2.4, r * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    // 左眼（内收贴合额头曲线）
    ctx.moveTo(-r * 0.64, -r * 0.56);
    ctx.quadraticCurveTo(-r * 0.54, -r * 0.64, -r * 0.45, -r * 0.55);
    // 右眼（宽大开心弯月）
    ctx.moveTo(-r * 0.3, -r * 0.59);
    ctx.quadraticCurveTo(-r * 0.15, -r * 0.72, 0, -r * 0.6);
    ctx.stroke();

    // 经典倒梯形大张嘴露上下整齐白牙 + 深红口腔 + 小舌头
    var mH = r * (0.36 + 0.18 * open);
    ctx.save();
    ctx.translate(-r * 0.34, -r * 0.42);
    ctx.rotate(-0.14);

    ctx.fillStyle = '#2d0c0e';
    ctx.strokeStyle = '#6b3216';
    ctx.lineWidth = Math.max(1.5, r * 0.045);
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, -r * 0.04);
    ctx.quadraticCurveTo(0, -r * 0.1, r * 0.28, -r * 0.02);
    ctx.bezierCurveTo(r * 0.3, mH * 0.95, r * 0.1, mH * 1.05, -r * 0.02, mH);
    ctx.bezierCurveTo(-r * 0.2, mH * 0.96, -r * 0.32, mH * 0.45, -r * 0.28, -r * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 暗粉红舌头
    ctx.fillStyle = '#993a3f';
    ctx.beginPath();
    ctx.ellipse(0, mH * 0.64, r * 0.14, mH * 0.24, 0, 0, TWO_PI);
    ctx.fill();

    // 亮白上排牙（带微弱齿缝）
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-r * 0.24, -r * 0.03);
    ctx.quadraticCurveTo(0, -r * 0.08, r * 0.24, -r * 0.01);
    ctx.lineTo(r * 0.21, r * 0.09);
    ctx.quadraticCurveTo(0, r * 0.04, -r * 0.21, r * 0.08);
    ctx.closePath();
    ctx.fill();

    // 亮白下排牙
    ctx.beginPath();
    ctx.moveTo(-r * 0.16, mH * 0.74);
    ctx.quadraticCurveTo(0, mH * 0.88, r * 0.17, mH * 0.74);
    ctx.lineTo(r * 0.13, mH * 0.89);
    ctx.quadraticCurveTo(0, mH * 0.99, -r * 0.13, mH * 0.88);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  // ==================== 模块 2：全 12 座「十二星座萌系奶蛙」手办精绘 ====================
  function drawFluffyPuff(ctx, x, y, pr) {
    var pg = ctx.createRadialGradient(x - pr * 0.32, y - pr * 0.34, pr * 0.08, x, y, pr);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.58, '#fbf4e6');
    pg.addColorStop(0.88, '#e8d7bc');
    pg.addColorStop(1, '#cfb38c');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(x, y, pr, 0, TWO_PI);
    ctx.fill();
    // 软陶羊毛暖色细轮廓与底缘暗槽
    ctx.strokeStyle = 'rgba(176, 140, 96, 0.34)';
    ctx.lineWidth = Math.max(0.9, pr * 0.09);
    ctx.beginPath();
    ctx.arc(x, y, pr - Math.max(0.4, pr * 0.04), Math.PI * 0.15, Math.PI * 0.92);
    ctx.stroke();
  }

  function drawHeartLeaf(ctx, size, angle, litColor, midColor, darkColor) {
    ctx.save();
    ctx.rotate(angle);
    var lg = ctx.createRadialGradient(-size * 0.18, -size * 0.55, size * 0.08, 0, -size * 0.42, size * 0.95);
    lg.addColorStop(0, litColor);
    lg.addColorStop(0.55, midColor);
    lg.addColorStop(1, darkColor);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-size * 0.55, -size * 0.16, -size * 0.72, -size * 0.82, -size * 0.28, -size * 0.96);
    ctx.bezierCurveTo(-size * 0.08, -size * 1.02, -size * 0.02, -size * 0.86, 0, -size * 0.72);
    ctx.bezierCurveTo(size * 0.02, -size * 0.86, size * 0.08, -size * 1.02, size * 0.28, -size * 0.96);
    ctx.bezierCurveTo(size * 0.72, -size * 0.82, size * 0.55, -size * 0.16, 0, 0);
    ctx.closePath();
    ctx.fill();
    // 中心柔光叶脉与高光
    ctx.strokeStyle = 'rgba(235, 255, 195, 0.55)';
    ctx.lineWidth = Math.max(0.9, size * 0.07);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.08);
    ctx.lineTo(0, -size * 0.62);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 230, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-size * 0.22, -size * 0.64, size * 0.14, size * 0.08, -0.45, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawMiniFish(ctx, x, y, size, color, finColor, flipX) {
    ctx.save();
    ctx.translate(x, y);
    if (flipX) ctx.scale(-1, 1);
    // 轻盈扇形尾鳍与背鳍
    ctx.fillStyle = finColor;
    ctx.beginPath();
    ctx.moveTo(-size * 0.72, 0);
    ctx.quadraticCurveTo(-size * 1.4, -size * 0.75, -size * 1.55, -size * 0.42);
    ctx.quadraticCurveTo(-size * 1.25, 0, -size * 1.55, size * 0.42);
    ctx.quadraticCurveTo(-size * 1.4, size * 0.75, -size * 0.72, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-size * 0.08, -size * 0.52, size * 0.45, size * 0.22, -0.3, 0, TWO_PI);
    ctx.fill();

    // 立体渐变鱼身
    var fg = ctx.createRadialGradient(size * 0.15, -size * 0.18, size * 0.1, 0, 0, size * 1.05);
    fg.addColorStop(0, '#ffffff');
    fg.addColorStop(0.32, color);
    fg.addColorStop(1, finColor);
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(0, 0, size, size * 0.54, 0, 0, TWO_PI);
    ctx.fill();

    // 小圆眼
    ctx.fillStyle = '#1b2024';
    ctx.beginPath();
    ctx.arc(size * 0.48, -size * 0.08, size * 0.15, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(size * 0.44, -size * 0.13, size * 0.055, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  // 离屏精绘每个十二星座奶蛙主体（不含实时旋转的武器/动态水波环绕）
  function paintZodiacFigureBase(ctx, cx, cy, r, towerId) {
    ctx.save();
    ctx.translate(cx, cy);

    switch (towerId) {
      case 'aries': {
        // ===== 白羊座：立体云朵白羊毛头套+分簇毛绒肚兜+精细螺旋羊角+垂耳+挂环大金铃铛 =====
        // 背后两只粗壮带精细节纹的螺旋象牙白羊角
        var hSides = [-1, 1];
        for (var hs = 0; hs < 2; hs++) {
          var s = hSides[hs];
          ctx.save();
          ctx.scale(s, 1);
          // 外圈暗阴影轮廓
          ctx.strokeStyle = '#9c7d54';
          ctx.lineWidth = r * 0.32;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(-r * 0.66, -r * 0.72, r * 0.28, -0.18, Math.PI * 1.36);
          ctx.stroke();
          // 羊角底色
          ctx.strokeStyle = '#e0c7a1';
          ctx.lineWidth = r * 0.26;
          ctx.beginPath();
          ctx.arc(-r * 0.66, -r * 0.72, r * 0.28, -0.14, Math.PI * 1.32);
          ctx.stroke();
          // 羊角受光面象牙高光
          ctx.strokeStyle = '#fbf1de';
          ctx.lineWidth = r * 0.14;
          ctx.beginPath();
          ctx.arc(-r * 0.68, -r * 0.75, r * 0.28, -0.05, Math.PI * 1.12);
          ctx.stroke();
          // 精细环纹凹槽（6道螺旋棱线）
          ctx.strokeStyle = 'rgba(138, 102, 58, 0.72)';
          ctx.lineWidth = Math.max(1.1, r * 0.032);
          for (var rg = 0; rg < 6; rg++) {
            var ra = 0.08 + rg * 0.52;
            var rx1 = -r * 0.66 + Math.cos(ra) * r * 0.14;
            var ry1 = -r * 0.72 + Math.sin(ra) * r * 0.14;
            var rx2 = -r * 0.66 + Math.cos(ra) * r * 0.4;
            var ry2 = -r * 0.72 + Math.sin(ra) * r * 0.4;
            ctx.beginPath();
            ctx.moveTo(rx1, ry1);
            ctx.lineTo(rx2, ry2);
            ctx.stroke();
          }
          // 羊角末端圆润暖金点缀
          var hTipX = -r * 0.66 + Math.cos(Math.PI * 1.32) * r * 0.28;
          var hTipY = -r * 0.72 + Math.sin(Math.PI * 1.32) * r * 0.28;
          ctx.fillStyle = '#c4a170';
          ctx.beginPath();
          ctx.arc(hTipX, hTipY, r * 0.105, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }

        // 两侧下垂软萌黄羊耳（带浅粉棕耳窝）
        for (var ae = 0; ae < 2; ae++) {
          var es = ae === 0 ? -1 : 1;
          ctx.save();
          ctx.translate(es * r * 0.77, -r * 0.45);
          ctx.rotate(es * 0.36);
          ctx.fillStyle = '#f2aa1c';
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 0.25, r * 0.115, 0, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = '#d48224';
          ctx.beginPath();
          ctx.ellipse(es * r * 0.03, r * 0.015, r * 0.15, r * 0.055, 0, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }

        // Q 版奶蛙主体
        drawClayNaiwaBody(ctx, 0, 0, r, { style: 'chibi', noShadow: true, armPose: 'idle' });

        // 胸前毛茸茸白羊毛肚兜（底部轻柔投影落于小黄腿上）
        ctx.fillStyle = 'rgba(130, 80, 12, 0.2)';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.61, r * 0.38, r * 0.14, 0, 0, TWO_PI);
        ctx.fill();
        var bellyPuffs = [
          [-0.27, 0.23, 0.22], [0.27, 0.23, 0.22], [0, 0.18, 0.26],
          [-0.25, 0.43, 0.21], [0.25, 0.43, 0.21],
          [-0.12, 0.56, 0.19], [0.12, 0.56, 0.19],
          [0, 0.54, 0.22], [0, 0.35, 0.27]
        ];
        for (var bp = 0; bp < bellyPuffs.length; bp++) {
          drawFluffyPuff(ctx, bellyPuffs[bp][0] * r, bellyPuffs[bp][1] * r, bellyPuffs[bp][2] * r);
        }

        // 包裹整张小脸外圈的蓬松分簇羊毛头套（顶+两侧+下巴围脖）
        var hoodPuffs = [
          [-0.56, -0.58, 0.21], [-0.46, -0.82, 0.22], [-0.22, -0.96, 0.24], [0, -1.01, 0.255],
          [0.22, -0.96, 0.24], [0.46, -0.82, 0.22], [0.56, -0.58, 0.21],
          [-0.56, -0.32, 0.21], [0.56, -0.32, 0.21],
          [-0.4, -0.1, 0.195], [-0.16, -0.02, 0.205], [0.16, -0.02, 0.205], [0.4, -0.1, 0.195]
        ];
        for (var hp = 0; hp < hoodPuffs.length; hp++) {
          drawFluffyPuff(ctx, hoodPuffs[hp][0] * r, hoodPuffs[hp][1] * r, hoodPuffs[hp][2] * r);
        }

        // 脖颈细绒项圈与挂环投影
        ctx.strokeStyle = '#99641b';
        ctx.lineWidth = Math.max(1.4, r * 0.048);
        ctx.beginPath();
        ctx.arc(0, -r * 0.015, r * 0.075, 0, TWO_PI);
        ctx.stroke();
        ctx.fillStyle = 'rgba(110, 72, 20, 0.24)';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.26, r * 0.16, r * 0.06, 0, 0, TWO_PI);
        ctx.fill();

        // 胸口精致抛光金色金属大铃铛
        var bellG = ctx.createRadialGradient(-r * 0.07, r * 0.06, r * 0.025, 0, r * 0.14, r * 0.23);
        bellG.addColorStop(0, '#fffce0');
        bellG.addColorStop(0.32, '#ffe066');
        bellG.addColorStop(0.7, '#d99616');
        bellG.addColorStop(1, '#7a4604');
        ctx.fillStyle = bellG;
        ctx.beginPath();
        ctx.arc(0, r * 0.14, r * 0.19, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = '#6e4004';
        ctx.lineWidth = Math.max(1.3, r * 0.036);
        ctx.beginPath();
        ctx.moveTo(-r * 0.165, r * 0.16);
        ctx.quadraticCurveTo(0, r * 0.22, r * 0.165, r * 0.16);
        ctx.stroke();
        // 底部铃舌暗缝 + 金属圆高光
        ctx.strokeStyle = '#3b1f02';
        ctx.lineWidth = Math.max(1.4, r * 0.038);
        ctx.beginPath();
        ctx.moveTo(0, r * 0.2);
        ctx.lineTo(0, r * 0.28);
        ctx.stroke();
        ctx.fillStyle = '#3b1f02';
        ctx.beginPath();
        ctx.arc(0, r * 0.19, r * 0.048, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 238, 0.85)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.075, r * 0.075, r * 0.055, r * 0.035, -0.5, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'taurus': {
        // ===== 金牛座：双弯象牙暗尖牛角+横牛耳+毛簇牛尾+立体金鼻环+左手叉腰+右手心形四叶草 =====
        // 身后伸出的俏皮小牛尾（略向右外舒展，避免与四叶草绿茎重叠）
        ctx.strokeStyle = '#c47910';
        ctx.lineWidth = r * 0.11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.56, r * 0.58);
        ctx.quadraticCurveTo(r * 1.02, r * 0.62, r * 1.12, r * 0.38);
        ctx.stroke();
        ctx.strokeStyle = '#f5b833';
        ctx.lineWidth = r * 0.045;
        ctx.beginPath();
        ctx.moveTo(r * 0.58, r * 0.56);
        ctx.quadraticCurveTo(r * 0.99, r * 0.6, r * 1.09, r * 0.39);
        ctx.stroke();
        // 多簇蓬松尾毛
        ctx.fillStyle = '#5c3619';
        ctx.beginPath();
        ctx.ellipse(r * 1.15, r * 0.34, r * 0.135, r * 0.092, -0.55, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#7c4c26';
        ctx.beginPath();
        ctx.ellipse(r * 1.12, r * 0.29, r * 0.085, r * 0.055, -0.75, 0, TWO_PI);
        ctx.fill();

        // 横伸小黄牛耳（带暖粉棕内耳窝）
        for (var te = 0; te < 2; te++) {
          var tes = te === 0 ? -1 : 1;
          ctx.save();
          ctx.translate(tes * r * 0.69, -r * 0.6);
          ctx.rotate(-tes * 0.22);
          ctx.fillStyle = '#f5b324';
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 0.24, r * 0.11, 0, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = '#cf7f3a';
          ctx.beginPath();
          ctx.ellipse(tes * r * 0.02, r * 0.015, r * 0.14, r * 0.052, 0, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }

        // 渐变象牙白双弯厚实牛角（参考图1：宽底饱满渐收至圆钝深灰棕尖端，外扩避开头圆遮挡）
        var tSides = [-1, 1];
        for (var ts = 0; ts < 2; ts++) {
          var sgn = tSides[ts];
          var hornG = ctx.createLinearGradient(sgn * r * 0.36, -r * 0.66, sgn * r * 0.84, -r * 1.24);
          hornG.addColorStop(0, '#fff9eb');
          hornG.addColorStop(0.5, '#e8d4b4');
          hornG.addColorStop(0.8, '#9e886d');
          hornG.addColorStop(1, '#584636');
          // 柔和暗边轮廓增加立体体积
          ctx.fillStyle = '#735c44';
          ctx.beginPath();
          ctx.moveTo(sgn * r * 0.24, -r * 0.66);
          ctx.bezierCurveTo(sgn * r * 0.68, -r * 0.7, sgn * r * 0.94, -r * 0.88, sgn * r * 0.8, -r * 1.26);
          ctx.quadraticCurveTo(sgn * r * 0.74, -r * 1.31, sgn * r * 0.68, -r * 1.24);
          ctx.bezierCurveTo(sgn * r * 0.66, -r * 0.98, sgn * r * 0.56, -r * 0.88, sgn * r * 0.26, -r * 0.88);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = hornG;
          ctx.beginPath();
          ctx.moveTo(sgn * r * 0.27, -r * 0.69);
          ctx.bezierCurveTo(sgn * r * 0.66, -r * 0.72, sgn * r * 0.9, -r * 0.89, sgn * r * 0.77, -r * 1.23);
          ctx.quadraticCurveTo(sgn * r * 0.73, -r * 1.26, sgn * r * 0.7, -r * 1.21);
          ctx.bezierCurveTo(sgn * r * 0.67, -r * 0.97, sgn * r * 0.56, -r * 0.86, sgn * r * 0.28, -r * 0.86);
          ctx.closePath();
          ctx.fill();
          // 牛角前侧柔光高光脊线
          ctx.strokeStyle = 'rgba(255, 253, 244, 0.8)';
          ctx.lineWidth = Math.max(1.4, r * 0.048);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sgn * r * 0.44, -r * 0.78);
          ctx.quadraticCurveTo(sgn * r * 0.72, -r * 0.9, sgn * r * 0.73, -r * 1.12);
          ctx.stroke();
        }

        // Q 版本体（左手叉腰，右手举四叶草）
        drawClayNaiwaBody(ctx, 0, 0, r, { style: 'chibi', noShadow: true, armPose: 'hip' });

        // 微微鼓起的小吻部与可爱鼻孔（上移微调，露出下方温柔笑口）
        ctx.fillStyle = 'rgba(255, 232, 148, 0.45)';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.38, r * 0.22, r * 0.11, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#8c4f0d';
        ctx.beginPath();
        ctx.ellipse(-r * 0.085, -r * 0.4, r * 0.036, r * 0.025, 0.2, 0, TWO_PI);
        ctx.ellipse(r * 0.085, -r * 0.4, r * 0.036, r * 0.025, -0.2, 0, TWO_PI);
        ctx.fill();

        // 标志性粗壮立体金色鼻环 + 高光弧
        ctx.strokeStyle = '#995c06';
        ctx.lineWidth = r * 0.092;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, -r * 0.32, r * 0.125, -0.1, Math.PI + 0.1);
        ctx.stroke();
        ctx.strokeStyle = '#f5be36';
        ctx.lineWidth = r * 0.064;
        ctx.beginPath();
        ctx.arc(0, -r * 0.322, r * 0.125, -0.05, Math.PI + 0.05);
        ctx.stroke();
        ctx.strokeStyle = '#fff7ba';
        ctx.lineWidth = r * 0.026;
        ctx.beginPath();
        ctx.arc(-r * 0.015, -r * 0.336, r * 0.115, 0.25, Math.PI * 0.8);
        ctx.stroke();

        // 右手高举雕塑感四片心形四叶草（带弯曲茎与叶脉）
        ctx.save();
        ctx.translate(r * 0.88, -r * 0.18);
        ctx.strokeStyle = '#2d7a1d';
        ctx.lineWidth = Math.max(2.2, r * 0.068);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.02, r * 0.5);
        ctx.quadraticCurveTo(-r * 0.08, r * 0.24, 0, 0);
        ctx.stroke();
        ctx.strokeStyle = '#73d64f';
        ctx.lineWidth = Math.max(1, r * 0.024);
        ctx.beginPath();
        ctx.moveTo(-r * 0.03, r * 0.45);
        ctx.quadraticCurveTo(-r * 0.08, r * 0.22, -r * 0.01, r * 0.04);
        ctx.stroke();
        var leafAngles = [-0.72, 0.72, 2.38, -2.38];
        for (var cl = 0; cl < 4; cl++) {
          drawHeartLeaf(ctx, r * 0.29, leafAngles[cl], '#b9ff78', '#4eb835', '#256e17');
        }
        // 中心浅绿花蒂圆点
        ctx.fillStyle = '#d2ff99';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.045, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
        break;
      }

      case 'gemini': {
        // ===== 双子座：并肩俏皮外倾牵手双胞胎、张大红嘴大笑、外侧高举、头顶膨鼓金星+系结蓝发带 =====
        var twinSides = [-1, 1];
        for (var tw = 0; tw < 2; tw++) {
          var side = twinSides[tw];
          ctx.save();
          ctx.translate(side * r * 0.55, r * 0.08);
          ctx.rotate(side * 0.095);

          // 水蓝发带蝴蝶结 + 柔和飘尾
          ctx.strokeStyle = '#52b5ed';
          ctx.lineWidth = r * 0.095;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.72);
          ctx.quadraticCurveTo(side * r * 0.35, -r * 0.67, side * r * 0.45, -r * 0.35);
          ctx.stroke();
          ctx.strokeStyle = '#c2ecff';
          ctx.lineWidth = r * 0.036;
          ctx.beginPath();
          ctx.moveTo(side * r * 0.04, -r * 0.72);
          ctx.quadraticCurveTo(side * r * 0.33, -r * 0.65, side * r * 0.4, -r * 0.39);
          ctx.stroke();
          // 发带蝴蝶结
          ctx.fillStyle = '#6ecaf7';
          ctx.beginPath();
          ctx.ellipse(side * r * 0.2, -r * 0.7, r * 0.085, r * 0.05, side * 0.45, 0, TWO_PI);
          ctx.fill();

          // 外侧翘起小短腿 + 内侧稳固站立腿
          ctx.fillStyle = '#eb9b18';
          ctx.save();
          ctx.translate(side * r * 0.31, r * 0.46);
          ctx.rotate(-side * 0.52);
          fillRoundRect(ctx, -r * 0.115, 0, r * 0.23, r * 0.3, r * 0.095);
          ctx.fill();
          ctx.fillStyle = '#5c4a2b';
          ctx.beginPath();
          ctx.ellipse(0, r * 0.3, r * 0.15, r * 0.068, 0, 0, TWO_PI);
          ctx.fill();
          ctx.restore();

          ctx.fillStyle = '#eb9b18';
          fillRoundRect(ctx, -side * r * 0.25, r * 0.43, r * 0.23, r * 0.32, r * 0.095);
          ctx.fill();
          ctx.fillStyle = '#5c4a2b';
          ctx.beginPath();
          ctx.ellipse(-side * r * 0.14, r * 0.75, r * 0.15, r * 0.068, 0, 0, TWO_PI);
          ctx.fill();

          // 外侧欢呼高举小手
          drawClayLimb(ctx, side * r * 0.36, r * 0.04, side * r * 0.62, -r * 0.08, side * r * 0.68, -r * 0.29, r * 0.18);
          // 内侧牵手短臂（精准汇合于中线）
          drawClayLimb(ctx, -side * r * 0.32, r * 0.12, -side * r * 0.46, r * 0.22, -side * r * 0.55, r * 0.23, r * 0.17);

          // 迷你 Q 版奶蛙本体（开心张大红嘴）
          drawClayNaiwaBody(ctx, 0, 0, r * 0.73, { style: 'chibi', noShadow: true, hideFeet: true, armPose: 'none', mood: 'open' });

          // 头顶立体膨鼓小金星（暗金边缘 + 奶油高光）
          ctx.fillStyle = '#b36b0a';
          drawStarShape(ctx, 0, -r * 0.81, 5, r * 0.265, r * 0.135);
          ctx.fill();
          var stG = ctx.createRadialGradient(-r * 0.055, -r * 0.86, 1, 0, -r * 0.82, r * 0.25);
          stG.addColorStop(0, '#fffee6');
          stG.addColorStop(0.5, '#ffe052');
          stG.addColorStop(1, '#d98f12');
          ctx.fillStyle = stG;
          drawStarShape(ctx, 0, -r * 0.82, 5, r * 0.24, r * 0.12);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.beginPath();
          ctx.arc(-r * 0.055, -r * 0.865, r * 0.036, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }
        // 中央牵手重叠小手掌（统一压在交汇处，自然连接双臂）
        ctx.fillStyle = '#634f2f';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.255, r * 0.095, r * 0.068, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#d98a18';
        ctx.beginPath();
        ctx.ellipse(-r * 0.035, r * 0.22, r * 0.052, r * 0.036, 0.3, 0, TWO_PI);
        ctx.ellipse(r * 0.035, r * 0.22, r * 0.052, r * 0.036, -0.3, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'cancer': {
        // ===== 巨蟹座：亮釉珊瑚红蟹壳头套+顶双钳口大螯+6只分节红蟹腿+怀抱放射纹粉白扇贝虹彩夜明珠 =====
        // 两侧各 3 只分节弯曲小红蟹腿（深暗轮廓 + 高光节段）
        var legYs = [-0.56, -0.37, -0.18];
        var legExts = [0.96, 1.04, 0.92];
        for (var l = 0; l < 3; l++) {
          var ly = legYs[l] * r;
          var ext = legExts[l] * r;
          for (var lsgn = -1; lsgn <= 1; lsgn += 2) {
            ctx.strokeStyle = '#992014';
            ctx.lineWidth = r * 0.135;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(lsgn * r * 0.54, ly);
            ctx.lineTo(lsgn * (ext * 0.8), ly - r * 0.08);
            ctx.lineTo(lsgn * ext, ly + r * 0.14);
            ctx.stroke();

            ctx.strokeStyle = '#e84d38';
            ctx.lineWidth = r * 0.092;
            ctx.beginPath();
            ctx.moveTo(lsgn * r * 0.54, ly);
            ctx.lineTo(lsgn * (ext * 0.8), ly - r * 0.08);
            ctx.lineTo(lsgn * ext, ly + r * 0.14);
            ctx.stroke();

            // 关节高光点
            ctx.fillStyle = '#ffab96';
            ctx.beginPath();
            ctx.arc(lsgn * (ext * 0.8), ly - r * 0.09, r * 0.036, 0, TWO_PI);
            ctx.fill();
          }
        }

        // 头顶左右两只饱满大红蟹钳（含粗臂柄 + 双瓣钳口夹缝 + 亮釉高光）
        var clawSides = [-1, 1];
        for (var cs = 0; cs < 2; cs++) {
          var csg = clawSides[cs];
          // 连接头套的粗蟹螯臂
          ctx.strokeStyle = '#b52a1b';
          ctx.lineWidth = r * 0.15;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(csg * r * 0.36, -r * 0.78);
          ctx.lineTo(csg * r * 0.58, -r * 0.94);
          ctx.stroke();
          ctx.strokeStyle = '#ee533e';
          ctx.lineWidth = r * 0.1;
          ctx.beginPath();
          ctx.moveTo(csg * r * 0.36, -r * 0.78);
          ctx.lineTo(csg * r * 0.58, -r * 0.94);
          ctx.stroke();

          ctx.save();
          ctx.translate(csg * r * 0.65, -r * 0.99);
          ctx.rotate(csg * 0.35);
          // 钳体暗边
          ctx.fillStyle = '#9e2114';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.31, 0.32, Math.PI * 1.72);
          ctx.lineTo(r * 0.03, r * 0.02);
          ctx.closePath();
          ctx.fill();
          // 亮釉珊瑚红大螯
          var clawG = ctx.createRadialGradient(-r * 0.09, -r * 0.1, 2, 0, 0, r * 0.34);
          clawG.addColorStop(0, '#ffa591');
          clawG.addColorStop(0.5, '#ea4b37');
          clawG.addColorStop(1, '#ab2416');
          ctx.fillStyle = clawG;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.285, 0.36, Math.PI * 1.68);
          ctx.lineTo(r * 0.02, r * 0.02);
          ctx.closePath();
          ctx.fill();
          // 瓷釉高光
          ctx.fillStyle = 'rgba(255, 232, 224, 0.62)';
          ctx.beginPath();
          ctx.ellipse(-r * 0.1, -r * 0.14, r * 0.09, r * 0.048, -0.45, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }

        // 红蟹壳外头套背面（釉面红渐变 + 圆润高光）
        var shellG = ctx.createRadialGradient(-r * 0.2, -r * 0.74, r * 0.1, 0, -r * 0.48, r * 0.86);
        shellG.addColorStop(0, '#ff9a85');
        shellG.addColorStop(0.5, '#e84935');
        shellG.addColorStop(1, '#991e12');
        ctx.fillStyle = shellG;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.5, r * 0.75, r * 0.63, 0, 0, TWO_PI);
        ctx.fill();

        // Q 版奶蛙本体
        drawClayNaiwaBody(ctx, 0, 0, r, { style: 'chibi', noShadow: true, armPose: 'hold' });

        // 红头套前额覆帽 + 亮釉双高光 + 颈部红领圈
        ctx.fillStyle = shellG;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.62, r * 0.67, r * 0.45, 0, Math.PI * 1.04, Math.PI * 1.96);
        ctx.quadraticCurveTo(0, -r * 0.74, -r * 0.65, -r * 0.62);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 228, 220, 0.55)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, -r * 0.88, r * 0.15, r * 0.06, -0.25, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = '#c42e1d';
        ctx.lineWidth = r * 0.105;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.52, -r * 0.05);
        ctx.quadraticCurveTo(0, r * 0.08, r * 0.52, -r * 0.05);
        ctx.stroke();

        // 胸前双手捧着放射肋纹粉白开合扇贝与虹彩夜明珠
        ctx.save();
        ctx.translate(r * 0.25, r * 0.24);
        // 上扇贝背壳（扇形放射纹）
        var scG = ctx.createRadialGradient(-r * 0.06, -r * 0.18, r * 0.04, 0, -r * 0.06, r * 0.34);
        scG.addColorStop(0, '#ffeef5');
        scG.addColorStop(0.65, '#f7b2cb');
        scG.addColorStop(1, '#d6789c');
        ctx.fillStyle = scG;
        ctx.beginPath();
        ctx.arc(0, r * 0.04, r * 0.3, Math.PI * 1.06, Math.PI * 1.94);
        ctx.quadraticCurveTo(0, r * 0.14, -r * 0.29, -r * 0.02);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(186, 86, 122, 0.45)';
        ctx.lineWidth = Math.max(0.9, r * 0.026);
        for (var sr = -2; sr <= 2; sr++) {
          ctx.beginPath();
          ctx.moveTo(sr * r * 0.03, r * 0.04);
          ctx.lineTo(sr * r * 0.11, -r * 0.23 + Math.abs(sr) * r * 0.03);
          ctx.stroke();
        }
        // 下扇贝底壳
        ctx.fillStyle = '#ffdfec';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.08, r * 0.31, r * 0.14, 0.06, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(204, 114, 148, 0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
        // 虹彩发光夜明珠
        var pearlG = ctx.createRadialGradient(-r * 0.05, -r * 0.05, 1, 0, 0, r * 0.16);
        pearlG.addColorStop(0, '#ffffff');
        pearlG.addColorStop(0.55, '#fff5fc');
        pearlG.addColorStop(0.84, '#f0d6ea');
        pearlG.addColorStop(1, '#cfa4c7');
        ctx.fillStyle = pearlG;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.15, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        ctx.arc(-r * 0.05, -r * 0.055, r * 0.045, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
        break;
      }

      case 'leo': {
        // ===== 狮子座：双层14束焦糖棕蓬松狮鬃+内耳圆耳+镶彩宝三尖金王冠+招手肉垫掌+露牙威萌大笑+双簇狮尾 =====
        // 背后小狮尾与双簇棕毛球
        ctx.strokeStyle = '#d48212';
        ctx.lineWidth = r * 0.11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.54, r * 0.58);
        ctx.quadraticCurveTo(-r * 0.98, r * 0.62, -r * 1.02, r * 0.36);
        ctx.stroke();
        ctx.fillStyle = '#6e3b14';
        ctx.beginPath();
        ctx.ellipse(-r * 1.02, r * 0.32, r * 0.15, r * 0.11, 0.5, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#995826';
        ctx.beginPath();
        ctx.ellipse(-r * 1.0, r * 0.27, r * 0.09, r * 0.065, 0.7, 0, TWO_PI);
        ctx.fill();

        // Q 版身体（左垂右高举招手肉垫爪）
        drawClayNaiwaBody(ctx, 0, 0, r, { style: 'chibi', noShadow: true, armPose: 'none' });
        drawClayLimb(ctx, -r * 0.56, r * 0.08, -r * 0.82, r * 0.28, -r * 0.72, r * 0.45, r * 0.24);
        drawClayLimb(ctx, r * 0.56, r * 0.06, r * 0.86, -r * 0.08, r * 0.96, -r * 0.28, r * 0.25, null, true);
        // 举起的萌系狮子肉垫掌（主掌垫 + 3颗趾垫）
        ctx.fillStyle = '#f2bf85';
        ctx.beginPath();
        ctx.ellipse(r * 0.95, -r * 0.26, r * 0.068, r * 0.052, 0.2, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 0.88, -r * 0.34, r * 0.028, 0, TWO_PI);
        ctx.arc(r * 0.95, -r * 0.36, r * 0.03, 0, TWO_PI);
        ctx.arc(r * 1.02, -r * 0.33, r * 0.028, 0, TWO_PI);
        ctx.fill();

        // 双层 14 束焦糖棕立体狮鬃（外层深栗 + 内层暖焦糖，明暗交替饱满绒感）
        var maneCount = 14;
        for (var mo = 0; mo < maneCount; mo++) {
          var mao = (mo / maneCount) * TWO_PI - Math.PI * 0.5;
          var mxo = Math.cos(mao) * r * 0.71;
          var myo = -r * 0.4 + Math.sin(mao) * r * 0.65;
          ctx.fillStyle = mo % 2 === 0 ? '#7d4012' : '#964e18';
          ctx.beginPath();
          ctx.ellipse(mxo, myo, r * 0.26, r * 0.19, mao, 0, TWO_PI);
          ctx.fill();
        }
        for (var m = 0; m < maneCount; m++) {
          var ma = (m / maneCount) * TWO_PI - Math.PI * 0.5 + 0.11;
          var mx = Math.cos(ma) * r * 0.63;
          var my = -r * 0.4 + Math.sin(ma) * r * 0.57;
          var mg = ctx.createRadialGradient(mx - r * 0.06, my - r * 0.06, 2, mx, my, r * 0.27);
          if (m % 2 === 0) {
            mg.addColorStop(0, '#eaa65e');
            mg.addColorStop(0.55, '#b86c2b');
            mg.addColorStop(1, '#733b10');
          } else {
            mg.addColorStop(0, '#d98f46');
            mg.addColorStop(0.55, '#a1581f');
            mg.addColorStop(1, '#66310b');
          }
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.ellipse(mx, my, r * 0.24, r * 0.19, ma, 0, TWO_PI);
          ctx.fill();
        }

        // 左右毛茸茸圆狮耳
        for (var le = 0; le < 2; le++) {
          var les = le === 0 ? -1 : 1;
          ctx.fillStyle = '#a85d22';
          ctx.beginPath();
          ctx.arc(les * r * 0.55, -r * 0.89, r * 0.165, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = '#f2bc82';
          ctx.beginPath();
          ctx.arc(les * r * 0.55, -r * 0.89, r * 0.088, 0, TWO_PI);
          ctx.fill();
        }

        // 狮鬃内侧威萌露牙大笑奶蛙脸
        ctx.fillStyle = makeClayYellowGrad(ctx, 0, -r * 0.42, r * 0.58);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.42, r * 0.54, r * 0.46, 0, 0, TWO_PI);
        ctx.fill();
        drawClayEyes(ctx, r * 0.22, -r * 0.46, r * 0.135, 'happy');
        drawClayMouth(ctx, 0, -r * 0.24, r, 'roar');

        // 头顶三尖镶彩宝立体黄金小王冠（暗边 + 额带宝石）
        ctx.fillStyle = '#874f06';
        ctx.beginPath();
        ctx.moveTo(-r * 0.34, -r * 0.87);
        ctx.lineTo(-r * 0.4, -r * 1.24);
        ctx.lineTo(-r * 0.14, -r * 1.04);
        ctx.lineTo(0, -r * 1.31);
        ctx.lineTo(r * 0.14, -r * 1.04);
        ctx.lineTo(r * 0.4, -r * 1.24);
        ctx.lineTo(r * 0.34, -r * 0.87);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = makeGoldMetalGrad(ctx, -r * 0.34, -r * 1.24, r * 0.34, -r * 0.86);
        ctx.beginPath();
        ctx.moveTo(-r * 0.31, -r * 0.89);
        ctx.lineTo(-r * 0.37, -r * 1.21);
        ctx.lineTo(-r * 0.13, -r * 1.01);
        ctx.lineTo(0, -r * 1.27);
        ctx.lineTo(r * 0.13, -r * 1.01);
        ctx.lineTo(r * 0.37, -r * 1.21);
        ctx.lineTo(r * 0.31, -r * 0.89);
        ctx.closePath();
        ctx.fill();
        // 王冠额带红绿蓝三颗小彩宝
        ctx.fillStyle = '#ff4d6d';
        ctx.beginPath(); ctx.arc(0, -r * 0.96, r * 0.044, 0, TWO_PI); ctx.fill();
        ctx.fillStyle = '#52e0ff';
        ctx.beginPath(); ctx.arc(-r * 0.16, -r * 0.95, r * 0.036, 0, TWO_PI); ctx.fill();
        ctx.fillStyle = '#6be86b';
        ctx.beginPath(); ctx.arc(r * 0.16, -r * 0.95, r * 0.036, 0, TWO_PI); ctx.fill();
        // 王冠顶珠
        ctx.fillStyle = '#fff6c2';
        ctx.beginPath();
        ctx.arc(-r * 0.37, -r * 1.24, r * 0.056, 0, TWO_PI);
        ctx.arc(0, -r * 1.3, r * 0.068, 0, TWO_PI);
        ctx.arc(r * 0.37, -r * 1.24, r * 0.056, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'virgo': {
        // ===== 处女座：分层白天使羽翼(含羽片分叉)+7朵立体双叶花环+褶皱珍珠薄纱绶带+粒粒分明金黄麦穗 =====
        // 背后双层立体白天使羽翼（带柔蓝灰底影与羽毛分叉线）
        var wSides = [-1, 1];
        for (var ws = 0; ws < 2; ws++) {
          var wg = wSides[ws];
          ctx.save();
          ctx.scale(wg, 1);
          var feathers = [
            { x: 0.94, y: -0.26, rx: 0.36, ry: 0.14, rot: -0.52 },
            { x: 0.98, y: -0.06, rx: 0.32, ry: 0.13, rot: -0.24 },
            { x: 0.88, y: 0.12, rx: 0.27, ry: 0.115, rot: 0.04 },
            { x: 0.72, y: 0.24, rx: 0.21, ry: 0.095, rot: 0.28 }
          ];
          for (var fe = 0; fe < feathers.length; fe++) {
            var ft = feathers[fe];
            ctx.save();
            ctx.translate(ft.x * r, ft.y * r);
            ctx.rotate(ft.rot);
            // 羽翼底层柔蓝阴影
            ctx.fillStyle = '#c5d7e8';
            ctx.beginPath();
            ctx.ellipse(0, r * 0.025, ft.rx * r, ft.ry * r, 0, 0, TWO_PI);
            ctx.fill();
            // 洁白羽毛主体
            var wingGrad = ctx.createLinearGradient(-ft.rx * r, 0, ft.rx * r, 0);
            wingGrad.addColorStop(0, '#eef4fa');
            wingGrad.addColorStop(0.55, '#ffffff');
            wingGrad.addColorStop(1, '#dce8f5');
            ctx.fillStyle = wingGrad;
            ctx.beginPath();
            ctx.ellipse(0, 0, ft.rx * r, ft.ry * r, 0, 0, TWO_PI);
            ctx.fill();
            // 羽毛中轴与分叉刻线
            ctx.strokeStyle = 'rgba(148, 174, 204, 0.5)';
            ctx.lineWidth = Math.max(0.8, r * 0.022);
            ctx.beginPath();
            ctx.moveTo(-ft.rx * r * 0.65, 0);
            ctx.lineTo(ft.rx * r * 0.78, 0);
            ctx.stroke();
            ctx.restore();
          }
          ctx.restore();
        }

        // Q 版本体
        drawClayNaiwaBody(ctx, 0, 0, r, { style: 'chibi', noShadow: true, armPose: 'idle' });

        // 标志性斜披珍珠光泽半透明薄纱绶带（含柔纱褶皱高光与底边投影）
        ctx.fillStyle = 'rgba(156, 128, 92, 0.18)';
        ctx.beginPath();
        ctx.moveTo(r * 0.44, -r * 0.02);
        ctx.quadraticCurveTo(r * 0.12, r * 0.27, -r * 0.62, r * 0.37);
        ctx.lineTo(-r * 0.56, r * 0.6);
        ctx.quadraticCurveTo(r * 0.22, r * 0.5, r * 0.58, r * 0.2);
        ctx.closePath();
        ctx.fill();
        var sashG = ctx.createLinearGradient(-r * 0.56, r * 0.45, r * 0.58, -r * 0.06);
        sashG.addColorStop(0, 'rgba(228, 242, 255, 0.88)');
        sashG.addColorStop(0.5, 'rgba(255, 255, 255, 0.82)');
        sashG.addColorStop(1, 'rgba(255, 222, 240, 0.86)');
        ctx.fillStyle = sashG;
        ctx.beginPath();
        ctx.moveTo(r * 0.44, -r * 0.06);
        ctx.quadraticCurveTo(r * 0.12, r * 0.22, -r * 0.62, r * 0.32);
        ctx.lineTo(-r * 0.56, r * 0.56);
        ctx.quadraticCurveTo(r * 0.22, r * 0.46, r * 0.58, r * 0.16);
        ctx.closePath();
        ctx.fill();
        // 薄纱内部两道珍珠褶皱高光丝线
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.lineWidth = Math.max(1, r * 0.03);
        ctx.beginPath();
        ctx.moveTo(r * 0.48, r * 0.03);
        ctx.quadraticCurveTo(r * 0.14, r * 0.3, -r * 0.58, r * 0.4);
        ctx.moveTo(r * 0.52, r * 0.11);
        ctx.quadraticCurveTo(r * 0.18, r * 0.38, -r * 0.56, r * 0.48);
        ctx.stroke();

        // 头顶精致鲜花花环（双层绿叶 + 7 朵粉白黄立体五瓣小花）
        var fls = [
          [-0.51, -0.78, '#ff9ec2'], [-0.34, -0.89, '#ffffff'], [-0.17, -0.95, '#ffe066'],
          [0, -0.97, '#ffffff'], [0.17, -0.95, '#ff9ec2'], [0.34, -0.89, '#ffe066'], [0.51, -0.78, '#ff9ec2']
        ];
        for (var fi = 0; fi < fls.length; fi++) {
          var fx = fls[fi][0] * r;
          var fy = fls[fi][1] * r;
          ctx.fillStyle = '#5bb842';
          ctx.beginPath();
          ctx.ellipse(fx - r * 0.06, fy + r * 0.07, r * 0.11, r * 0.055, -0.45, 0, TWO_PI);
          ctx.ellipse(fx + r * 0.06, fy + r * 0.07, r * 0.11, r * 0.055, 0.45, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = 'rgba(130, 92, 62, 0.22)';
          ctx.beginPath();
          ctx.arc(fx, fy + r * 0.02, r * 0.112, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = fls[fi][2];
          ctx.beginPath();
          ctx.arc(fx, fy, r * 0.11, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = '#ffd94a';
          ctx.beginPath();
          ctx.arc(fx, fy, r * 0.044, 0, TWO_PI);
          ctx.fill();
        }

        // 右手捧着的粒粒分明金黄麦穗（含麦芒细须）
        ctx.save();
        ctx.translate(r * 0.68, r * 0.12);
        ctx.rotate(0.32);
        ctx.strokeStyle = '#c47d0e';
        ctx.lineWidth = Math.max(2, r * 0.062);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, r * 0.46);
        ctx.lineTo(0, -r * 0.58);
        ctx.stroke();
        // 纤细麦芒
        ctx.strokeStyle = '#f2c144';
        ctx.lineWidth = Math.max(0.9, r * 0.02);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.56); ctx.lineTo(-r * 0.09, -r * 0.74);
        ctx.moveTo(0, -r * 0.56); ctx.lineTo(r * 0.09, -r * 0.74);
        ctx.moveTo(0, -r * 0.58); ctx.lineTo(0, -r * 0.78);
        ctx.stroke();
        for (var g = 0; g < 6; g++) {
          var gy = -r * 0.02 - g * r * 0.105;
          for (var gs = -1; gs <= 1; gs += 2) {
            ctx.save();
            ctx.translate(gs * r * 0.095, gy);
            ctx.rotate(gs * 0.55);
            var grG = ctx.createRadialGradient(-r * 0.02, -r * 0.015, 1, 0, 0, r * 0.11);
            grG.addColorStop(0, '#fff7b5');
            grG.addColorStop(0.65, '#f5c233');
            grG.addColorStop(1, '#ba7809');
            ctx.fillStyle = grG;
            ctx.beginPath();
            ctx.ellipse(0, 0, r * 0.105, r * 0.052, 0, 0, TWO_PI);
            ctx.fill();
            ctx.restore();
          }
        }
        ctx.restore();
        break;
      }

      case 'libra': {
        // ===== 天秤座：双手平举平衡托起双秤盘 + 卷纹弧形金横梁 + 顶部金球与五角星冠 =====
        drawClayNaiwaBody(ctx, 0, 0, r, { style: 'chibi', noShadow: true, armPose: 'balance' });

        // 头顶金色平衡天秤横梁（暗金描边 + 弧形横梁 + 卷纹端球）
        ctx.strokeStyle = '#874f06';
        ctx.lineWidth = r * 0.15;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.98, -r * 0.88);
        ctx.quadraticCurveTo(-r * 0.46, -r * 1.1, 0, -r * 0.98);
        ctx.quadraticCurveTo(r * 0.46, -r * 1.1, r * 0.98, -r * 0.88);
        ctx.stroke();
        ctx.strokeStyle = makeGoldMetalGrad(ctx, -r * 1.0, -r * 1.1, r * 1.0, -r * 0.75);
        ctx.lineWidth = r * 0.105;
        ctx.beginPath();
        ctx.moveTo(-r * 0.98, -r * 0.88);
        ctx.quadraticCurveTo(-r * 0.46, -r * 1.1, 0, -r * 0.98);
        ctx.quadraticCurveTo(r * 0.46, -r * 1.1, r * 0.98, -r * 0.88);
        ctx.stroke();
        // 横梁受光亮线
        ctx.strokeStyle = 'rgba(255, 252, 206, 0.72)';
        ctx.lineWidth = Math.max(1.2, r * 0.032);
        ctx.beginPath();
        ctx.moveTo(-r * 0.86, -r * 0.92);
        ctx.quadraticCurveTo(-r * 0.44, -r * 1.11, -r * 0.08, -r * 1.01);
        ctx.stroke();

        // 顶部立柱金球与中央立体五角星
        ctx.strokeStyle = '#a86408';
        ctx.lineWidth = r * 0.07;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.96);
        ctx.lineTo(0, -r * 1.16);
        ctx.stroke();
        ctx.fillStyle = makeGoldMetalGrad(ctx, -r * 0.14, -r * 1.28, r * 0.14, -r * 1.06);
        ctx.beginPath();
        ctx.arc(0, -r * 1.19, r * 0.095, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#fffce0';
        ctx.beginPath();
        ctx.arc(-r * 0.03, -r * 1.22, r * 0.032, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = '#8f5205';
        drawStarShape(ctx, 0, -r * 0.91, 5, r * 0.22, r * 0.105);
        ctx.fill();
        ctx.fillStyle = makeGoldMetalGrad(ctx, -r * 0.2, -r * 1.1, r * 0.2, -r * 0.72);
        drawStarShape(ctx, 0, -r * 0.91, 5, r * 0.195, r * 0.09);
        ctx.fill();
        ctx.fillStyle = '#fffce0';
        ctx.beginPath();
        ctx.arc(-r * 0.04, -r * 0.95, r * 0.032, 0, TWO_PI);
        ctx.fill();

        // 左右两端金卷圆球 + 三股细链 + 弧面高光黄金圆秤盘
        var panSides = [-1, 1];
        for (var ps = 0; ps < 2; ps++) {
          var sgnP = panSides[ps];
          var px = sgnP * r * 0.96;
          var py = -r * 0.2;
          ctx.fillStyle = '#ffe168';
          ctx.strokeStyle = '#8f5205';
          ctx.lineWidth = Math.max(1, r * 0.025);
          ctx.beginPath();
          ctx.arc(px, -r * 0.88, r * 0.072, 0, TWO_PI);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = '#b8760b';
          ctx.lineWidth = Math.max(1.2, r * 0.032);
          ctx.beginPath();
          ctx.moveTo(px, -r * 0.83); ctx.lineTo(px - r * 0.26, py);
          ctx.moveTo(px, -r * 0.83); ctx.lineTo(px, py);
          ctx.moveTo(px, -r * 0.83); ctx.lineTo(px + r * 0.26, py);
          ctx.stroke();

          var panG = makeGoldMetalGrad(ctx, px - r * 0.3, py, px + r * 0.3, py + r * 0.24);
          ctx.fillStyle = '#874f06';
          ctx.beginPath();
          ctx.arc(px, py + r * 0.015, r * 0.3, 0, Math.PI);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = panG;
          ctx.beginPath();
          ctx.arc(px, py, r * 0.285, 0, Math.PI);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fff5bd';
          ctx.beginPath();
          ctx.ellipse(px, py, r * 0.285, r * 0.058, 0, 0, TWO_PI);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 252, 218, 0.72)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(px - r * 0.05, py + r * 0.06, r * 0.16, Math.PI * 0.45, Math.PI * 0.88);
          ctx.stroke();
        }
        break;
      }

      case 'scorpio': {
        // ===== 天蝎座：光泽深紫红蝎头盔(额头V尖)+6节渐缩节甲蝎尾荧光毒刺+大号双紫螯手套 =====
        // 6 节渐缩立体深紫蝎尾（关节暗环 + 釉面背光圆点）
        var tailNodes = [
          [0.34, -0.84, 0.165], [0.56, -0.96, 0.155], [0.63, -1.14, 0.145],
          [0.47, -1.3, 0.135], [0.24, -1.35, 0.125], [0.02, -1.27, 0.115]
        ];
        for (var tn = 0; tn < tailNodes.length; tn++) {
          var tnx = tailNodes[tn][0] * r;
          var tny = tailNodes[tn][1] * r;
          var tnr = tailNodes[tn][2] * r;
          ctx.fillStyle = '#2d0c29';
          ctx.beginPath();
          ctx.arc(tnx, tny, tnr + r * 0.02, 0, TWO_PI);
          ctx.fill();
          var tg = ctx.createRadialGradient(tnx - tnr * 0.3, tny - tnr * 0.32, 1, tnx, tny, tnr);
          tg.addColorStop(0, '#c978bc');
          tg.addColorStop(0.55, '#73306a');
          tg.addColorStop(1, '#3e153a');
          ctx.fillStyle = tg;
          ctx.beginPath();
          ctx.arc(tnx, tny, tnr, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 212, 250, 0.48)';
          ctx.beginPath();
          ctx.arc(tnx - tnr * 0.3, tny - tnr * 0.32, tnr * 0.25, 0, TWO_PI);
          ctx.fill();
        }
        // 锐利荧光紫蝎尾毒刺（双层内亮芯）
        ctx.fillStyle = '#b328c9';
        ctx.beginPath();
        ctx.moveTo(-r * 0.02, -r * 1.28);
        ctx.lineTo(-r * 0.26, -r * 1.12);
        ctx.lineTo(r * 0.06, -r * 1.16);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ff8cf7';
        ctx.beginPath();
        ctx.moveTo(-r * 0.03, -r * 1.25);
        ctx.lineTo(-r * 0.21, -r * 1.14);
        ctx.lineTo(r * 0.03, -r * 1.18);
        ctx.closePath();
        ctx.fill();

        // 头套背壳
        var scG = ctx.createRadialGradient(-r * 0.22, -r * 0.74, r * 0.08, 0, -r * 0.46, r * 0.82);
        scG.addColorStop(0, '#c76eb8');
        scG.addColorStop(0.52, '#6d2c64');
        scG.addColorStop(1, '#381033');
        ctx.fillStyle = scG;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.48, r * 0.73, r * 0.62, 0, 0, TWO_PI);
        ctx.fill();

        // Q 版奶蛙本体
        drawClayNaiwaBody(ctx, 0, 0, r, { style: 'chibi', noShadow: true, armPose: 'none' });

        // 额头标志性 V 形尖角釉面头罩前沿 + 高光斑
        ctx.fillStyle = scG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.66, -r * 0.46);
        ctx.quadraticCurveTo(-r * 0.64, -r * 1.03, 0, -r * 1.07);
        ctx.quadraticCurveTo(r * 0.64, -r * 1.03, r * 0.66, -r * 0.46);
        ctx.lineTo(r * 0.56, -r * 0.54);
        ctx.quadraticCurveTo(r * 0.26, -r * 0.78, 0, -r * 0.62);
        ctx.quadraticCurveTo(-r * 0.26, -r * 0.78, -r * 0.56, -r * 0.54);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 210, 248, 0.46)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.26, -r * 0.88, r * 0.16, r * 0.055, -0.26, 0, TWO_PI);
        ctx.fill();

        // 双手粗紫臂节 + 大号饱满深紫蝎螯手套（左手高举、右手前扣）
        ctx.strokeStyle = '#521f4c';
        ctx.lineWidth = r * 0.18;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.52, r * 0.12); ctx.lineTo(-r * 0.78, -r * 0.02);
        ctx.moveTo(r * 0.5, r * 0.14); ctx.lineTo(r * 0.64, r * 0.24);
        ctx.stroke();

        // 左举大紫钳
        ctx.save();
        ctx.translate(-r * 0.84, -r * 0.05);
        ctx.rotate(-0.42);
        ctx.fillStyle = '#330e2f';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.3, 0.32, Math.PI * 1.78);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = scG;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.275, 0.36, Math.PI * 1.74);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 206, 245, 0.45)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.09, -r * 0.12, r * 0.09, r * 0.045, -0.5, 0, TWO_PI);
        ctx.fill();
        ctx.restore();

        // 右前扣大紫钳
        ctx.save();
        ctx.translate(r * 0.66, r * 0.26);
        ctx.rotate(0.45);
        ctx.fillStyle = '#330e2f';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.31, -Math.PI * 0.78, Math.PI * 0.72);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = scG;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.285, -Math.PI * 0.74, Math.PI * 0.68);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 206, 245, 0.45)';
        ctx.beginPath();
        ctx.ellipse(r * 0.06, -r * 0.12, r * 0.09, r * 0.045, 0.4, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
        break;
      }

      case 'sagittarius': {
        // ===== 射手座：民族菱纹羽毛头带+背带皮箭筒3支羽箭（长弓作为动态层实时旋转） =====
        // 背后斜背装满羽箭的棕色木纹皮箭筒
        ctx.save();
        ctx.translate(-r * 0.58, -r * 0.08);
        ctx.rotate(-0.48);
        var qvG = ctx.createLinearGradient(-r * 0.16, 0, r * 0.16, 0);
        qvG.addColorStop(0, '#c9884f');
        qvG.addColorStop(0.55, '#8f5221');
        qvG.addColorStop(1, '#542c0c');
        ctx.fillStyle = qvG;
        fillRoundRect(ctx, -r * 0.17, -r * 0.32, r * 0.34, r * 0.68, r * 0.08);
        ctx.fill();
        // 箭筒口革环与绑带
        ctx.fillStyle = '#5c310e';
        fillRoundRect(ctx, -r * 0.18, -r * 0.33, r * 0.36, r * 0.1, r * 0.04);
        ctx.fill();
        ctx.fillStyle = '#e0b86c';
        ctx.fillRect(-r * 0.16, r * 0.04, r * 0.32, r * 0.07);
        // 露出 3 支羽箭尾羽（含羽轴细线）
        var arrowX = [-0.095, 0, 0.095];
        var vaneCols = ['#fff6de', '#ff7854', '#7ed0fa'];
        for (var ax = 0; ax < 3; ax++) {
          ctx.strokeStyle = '#e6c592';
          ctx.lineWidth = Math.max(1.6, r * 0.046);
          ctx.beginPath();
          ctx.moveTo(arrowX[ax] * r, -r * 0.3);
          ctx.lineTo(arrowX[ax] * r, -r * 0.56);
          ctx.stroke();
          ctx.fillStyle = vaneCols[ax];
          ctx.beginPath();
          ctx.ellipse(arrowX[ax] * r, -r * 0.53, r * 0.058, r * 0.115, 0, 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();

        // Q 版奶蛙本体
        drawClayNaiwaBody(ctx, 0, 0, r, { style: 'chibi', noShadow: true, armPose: 'idle' });

        // 斜跨胸前的小皮箭带
        ctx.strokeStyle = '#874c1d';
        ctx.lineWidth = r * 0.095;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, -r * 0.04);
        ctx.quadraticCurveTo(0, r * 0.18, r * 0.5, r * 0.44);
        ctx.stroke();
        ctx.fillStyle = '#e6be6a';
        ctx.beginPath();
        ctx.arc(-r * 0.04, r * 0.16, r * 0.052, 0, TWO_PI);
        ctx.fill();

        // 左侧斜插红白+蓝白两根精致大羽毛（带中心白色羽轴）
        ctx.save();
        ctx.translate(-r * 0.48, -r * 0.8);
        // 红白羽
        ctx.save();
        ctx.rotate(-0.58);
        ctx.fillStyle = '#ff6e4d';
        ctx.beginPath();
        ctx.ellipse(-r * 0.04, -r * 0.24, r * 0.12, r * 0.32, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#fff5db';
        ctx.beginPath();
        ctx.ellipse(-r * 0.04, -r * 0.38, r * 0.075, r * 0.15, 0, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, r * 0.024);
        ctx.beginPath();
        ctx.moveTo(-r * 0.04, 0); ctx.lineTo(-r * 0.04, -r * 0.52);
        ctx.stroke();
        ctx.restore();
        // 蓝白羽
        ctx.save();
        ctx.rotate(-0.22);
        ctx.fillStyle = '#5ec2f7';
        ctx.beginPath();
        ctx.ellipse(r * 0.08, -r * 0.24, r * 0.11, r * 0.29, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#eff9ff';
        ctx.beginPath();
        ctx.ellipse(r * 0.08, -r * 0.37, r * 0.068, r * 0.13, 0, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, r * 0.022);
        ctx.beginPath();
        ctx.moveTo(r * 0.08, 0); ctx.lineTo(r * 0.08, -r * 0.49);
        ctx.stroke();
        ctx.restore();
        ctx.restore();

        // 米白民族菱纹编织头带（上下暖棕镶边 + 菱形绣纹）
        ctx.strokeStyle = '#99642b';
        ctx.lineWidth = r * 0.22;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, -r * 0.68);
        ctx.quadraticCurveTo(0, -r * 0.89, r * 0.55, -r * 0.68);
        ctx.stroke();
        ctx.strokeStyle = '#f0d29c';
        ctx.lineWidth = r * 0.165;
        ctx.beginPath();
        ctx.moveTo(-r * 0.54, -r * 0.68);
        ctx.quadraticCurveTo(0, -r * 0.88, r * 0.54, -r * 0.68);
        ctx.stroke();
        // 5 枚民族菱形刺绣
        for (var dm = -2; dm <= 2; dm++) {
          var dx = dm * r * 0.2;
          var dy = -r * (0.78 - Math.abs(dm) * 0.042);
          ctx.fillStyle = dm % 2 === 0 ? '#c44d2b' : '#4a9ec7';
          ctx.beginPath();
          ctx.moveTo(dx, dy - r * 0.048);
          ctx.lineTo(dx + r * 0.052, dy);
          ctx.lineTo(dx, dy + r * 0.048);
          ctx.lineTo(dx - r * 0.052, dy);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }

      case 'capricorn': {
        // ===== 摩羯座：横纹深棕弯山羊角+垂耳+蒂芙尼青绿鱼鳞人鱼尾(鳍纹+珍珠浪花)+粉白放射纹大扇贝 =====
        // 下垂小黄山羊耳（带暖棕内耳窝）
        for (var ce = 0; ce < 2; ce++) {
          var ces = ce === 0 ? -1 : 1;
          ctx.save();
          ctx.translate(ces * r * 0.67, -r * 0.55);
          ctx.rotate(ces * 0.25);
          ctx.fillStyle = '#f5b122';
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 0.22, r * 0.105, 0, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = '#cf7f3a';
          ctx.beginPath();
          ctx.ellipse(ces * r * 0.02, r * 0.015, r * 0.13, r * 0.05, 0, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }

        // 深棕带横棱纹的对称弯曲山羊角
        var cSides = [-1, 1];
        for (var cs2 = 0; cs2 < 2; cs2++) {
          var sg2 = cSides[cs2];
          ctx.strokeStyle = '#472a15';
          ctx.lineWidth = r * 0.235;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sg2 * r * 0.26, -r * 0.84);
          ctx.quadraticCurveTo(sg2 * r * 0.64, -r * 1.3, sg2 * r * 0.8, -r * 0.86);
          ctx.stroke();
          ctx.strokeStyle = '#734828';
          ctx.lineWidth = r * 0.18;
          ctx.beginPath();
          ctx.moveTo(sg2 * r * 0.26, -r * 0.84);
          ctx.quadraticCurveTo(sg2 * r * 0.64, -r * 1.3, sg2 * r * 0.8, -r * 0.86);
          ctx.stroke();
          ctx.strokeStyle = '#ba8556';
          ctx.lineWidth = r * 0.068;
          ctx.beginPath();
          ctx.moveTo(sg2 * r * 0.28, -r * 0.88);
          ctx.quadraticCurveTo(sg2 * r * 0.61, -r * 1.24, sg2 * r * 0.74, -r * 0.9);
          ctx.stroke();
          // 羊角 4 道横节棱纹
          ctx.strokeStyle = 'rgba(54, 30, 14, 0.72)';
          ctx.lineWidth = Math.max(1.1, r * 0.03);
          for (var hr = 1; hr <= 4; hr++) {
            var ht = hr / 5;
            var hx = (1 - ht) * (1 - ht) * (sg2 * r * 0.26) + 2 * (1 - ht) * ht * (sg2 * r * 0.64) + ht * ht * (sg2 * r * 0.8);
            var hy = (1 - ht) * (1 - ht) * (-r * 0.84) + 2 * (1 - ht) * ht * (-r * 1.3) + ht * ht * (-r * 0.86);
            ctx.beginPath();
            ctx.moveTo(hx - sg2 * r * 0.075, hy - r * 0.04);
            ctx.lineTo(hx + sg2 * r * 0.075, hy + r * 0.04);
            ctx.stroke();
          }
        }

        // Q 版奶蛙上半身（隐藏双脚）
        drawClayNaiwaBody(ctx, 0, -r * 0.06, r * 0.96, { style: 'chibi', noShadow: true, hideFeet: true, armPose: 'hold' });

        // 蒂芙尼青绿渐变人鱼尾（主体+优雅翘起分叉尾鳍+鳍脉）
        var tailG = ctx.createLinearGradient(-r * 0.6, r * 0.28, r * 0.9, r * 0.92);
        tailG.addColorStop(0, '#b0f7ee');
        tailG.addColorStop(0.45, '#59bfb8');
        tailG.addColorStop(1, '#266d73');
        ctx.fillStyle = '#1f5a5e';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.59, r * 0.74, r * 0.37, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = tailG;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.58, r * 0.72, r * 0.35, 0, 0, TWO_PI);
        ctx.fill();

        // 分叉鱼尾鳍 + 鳍脉高光
        ctx.fillStyle = tailG;
        ctx.strokeStyle = '#1f5a5e';
        ctx.lineWidth = Math.max(1.1, r * 0.03);
        ctx.beginPath();
        ctx.moveTo(r * 0.54, r * 0.54);
        ctx.quadraticCurveTo(r * 1.1, r * 0.2, r * 1.2, r * 0.36);
        ctx.quadraticCurveTo(r * 1.0, r * 0.56, r * 1.16, r * 0.74);
        ctx.quadraticCurveTo(r * 0.92, r * 0.84, r * 0.52, r * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(222, 255, 252, 0.58)';
        ctx.lineWidth = Math.max(0.9, r * 0.024);
        ctx.beginPath();
        ctx.moveTo(r * 0.66, r * 0.58); ctx.lineTo(r * 1.1, r * 0.38);
        ctx.moveTo(r * 0.66, r * 0.64); ctx.lineTo(r * 1.08, r * 0.71);
        ctx.stroke();

        // 细腻分层鱼鳞弧纹（4层）
        ctx.strokeStyle = 'rgba(232, 255, 252, 0.6)';
        ctx.lineWidth = Math.max(1.1, r * 0.03);
        for (var sr = 0; sr < 4; sr++) {
          var sy = r * (0.41 + sr * 0.115);
          var cols2 = sr === 3 ? 3 : (5 - sr);
          for (var sc = 0; sc < cols2; sc++) {
            var sx = (sc - (cols2 - 1) * 0.5) * r * 0.23;
            ctx.beginPath();
            ctx.arc(sx, sy, r * 0.1, 0.15, Math.PI - 0.15);
            ctx.stroke();
          }
        }
        // 腰间珍珠白浪花边（底部柔影 + 珍珠高光球）
        for (var fr = -2; fr <= 2; fr++) {
          ctx.fillStyle = 'rgba(38, 108, 114, 0.22)';
          ctx.beginPath();
          ctx.arc(fr * r * 0.22, r * 0.365, r * 0.11, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = '#f2ffff';
          ctx.beginPath();
          ctx.arc(fr * r * 0.22, r * 0.34, r * 0.105, 0, TWO_PI);
          ctx.fill();
        }

        // 双手紧抱放射肋纹粉白大扇贝
        var shG = ctx.createRadialGradient(-r * 0.05, r * 0.1, 2, 0, r * 0.18, r * 0.3);
        shG.addColorStop(0, '#fff7fa');
        shG.addColorStop(0.62, '#f5c2cf');
        shG.addColorStop(1, '#c47b8e');
        ctx.fillStyle = shG;
        ctx.beginPath();
        ctx.arc(0, r * 0.22, r * 0.285, Math.PI * 1.05, Math.PI * 1.95);
        ctx.lineTo(r * 0.1, r * 0.35);
        ctx.lineTo(-r * 0.1, r * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(168, 92, 114, 0.58)';
        ctx.lineWidth = 1.1;
        for (var rib = -2; rib <= 2; rib++) {
          ctx.beginPath();
          ctx.moveTo(0, r * 0.33);
          ctx.lineTo(rib * r * 0.115, r * 0.02);
          ctx.stroke();
        }
        break;
      }

      case 'aquarius': {
        // ===== 水瓶座：天蓝针织流苏围巾+古希腊波浪纹双耳彩陶水瓶+倾泻清澈水流与泡沫水池 =====
        // 脚下波纹水花池（双层涟漪）
        ctx.fillStyle = 'rgba(116, 218, 255, 0.56)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.18, r * 0.82, r * 0.68, r * 0.21, 0, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(-r * 0.2, r * 0.82, r * 0.44, r * 0.11, 0, 0, TWO_PI);
        ctx.stroke();

        // Q 版本体（微偏右）
        drawClayNaiwaBody(ctx, r * 0.1, 0, r, { style: 'chibi', noShadow: true, armPose: 'none' });

        // 天蓝色针织软糯围巾与流苏双飘尾
        ctx.fillStyle = 'rgba(92, 58, 12, 0.2)';
        fillRoundRect(ctx, -r * 0.44, -r * 0.08, r * 1.06, r * 0.24, r * 0.11);
        ctx.fill();
        var scfG = ctx.createLinearGradient(-r * 0.5, -r * 0.05, r * 0.72, r * 0.15);
        scfG.addColorStop(0, '#aaeaff');
        scfG.addColorStop(0.55, '#52b8ec');
        scfG.addColorStop(1, '#2678b5');
        ctx.fillStyle = scfG;
        fillRoundRect(ctx, -r * 0.44, -r * 0.12, r * 1.06, r * 0.24, r * 0.11);
        ctx.fill();
        // 针织斜罗纹肌理
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.lineWidth = Math.max(1, r * 0.028);
        for (var kn = -2; kn <= 3; kn++) {
          var kx = kn * r * 0.16;
          ctx.beginPath();
          ctx.moveTo(kx, -r * 0.1);
          ctx.lineTo(kx - r * 0.06, r * 0.1);
          ctx.stroke();
        }
        // 右侧飘动围巾尾 + 小流苏须
        ctx.fillStyle = scfG;
        ctx.beginPath();
        ctx.moveTo(r * 0.54, -r * 0.04);
        ctx.quadraticCurveTo(r * 0.96, r * 0.06, r * 1.04, r * 0.33);
        ctx.quadraticCurveTo(r * 0.82, r * 0.37, r * 0.54, r * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#9be4ff';
        ctx.lineWidth = Math.max(1.2, r * 0.032);
        ctx.beginPath();
        ctx.moveTo(r * 0.88, r * 0.32); ctx.lineTo(r * 0.92, r * 0.42);
        ctx.moveTo(r * 0.96, r * 0.32); ctx.lineTo(r * 1.01, r * 0.42);
        ctx.moveTo(r * 1.03, r * 0.31); ctx.lineTo(r * 1.09, r * 0.4);
        ctx.stroke();

        // 双手伸向左侧怀抱陶罐
        drawClayLimb(ctx, -r * 0.4, r * 0.1, -r * 0.62, r * 0.02, -r * 0.72, -r * 0.12, r * 0.22);
        drawClayLimb(ctx, r * 0.56, r * 0.14, r * 0.28, r * 0.34, -r * 0.28, r * 0.2, r * 0.22);

        // 古希腊双耳彩陶水瓶（带双瓶耳、暗口内壁与蓝折线波浪纹）
        ctx.save();
        ctx.translate(-r * 0.56, r * 0.04);
        ctx.rotate(-0.55);
        // 双耳陶把
        ctx.strokeStyle = '#b5905c';
        ctx.lineWidth = r * 0.075;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-r * 0.34, -r * 0.18, r * 0.12, Math.PI * 0.55, Math.PI * 1.65);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r * 0.34, -r * 0.18, r * 0.12, -Math.PI * 0.65, Math.PI * 0.45);
        ctx.stroke();
        var urnG = ctx.createLinearGradient(-r * 0.34, 0, r * 0.34, 0);
        urnG.addColorStop(0, '#fff9eb');
        urnG.addColorStop(0.55, '#dec59b');
        urnG.addColorStop(1, '#9c7847');
        ctx.fillStyle = urnG;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.35, r * 0.42, 0, 0, TWO_PI);
        ctx.fill();
        // 瓶口与暗色内壁
        ctx.fillStyle = '#c9a977';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.42, r * 0.23, r * 0.095, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#6e4e2a';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.42, r * 0.16, r * 0.055, 0, 0, TWO_PI);
        ctx.fill();
        // 蓝色希腊折线波浪花纹
        ctx.strokeStyle = '#2d93db';
        ctx.lineWidth = Math.max(1.8, r * 0.055);
        ctx.beginPath();
        ctx.moveTo(-r * 0.31, -r * 0.08);
        ctx.lineTo(-r * 0.155, r * 0.02);
        ctx.lineTo(0, -r * 0.08);
        ctx.lineTo(r * 0.155, r * 0.02);
        ctx.lineTo(r * 0.31, -r * 0.08);
        ctx.stroke();
        ctx.restore();

        // 晶莹倾泻水流瀑布 + 高光水丝 + 白色飞溅水花
        var wfG = ctx.createLinearGradient(-r * 0.32, r * 0.14, -r * 0.16, r * 0.85);
        wfG.addColorStop(0, 'rgba(235, 253, 255, 0.96)');
        wfG.addColorStop(0.5, 'rgba(116, 224, 255, 0.84)');
        wfG.addColorStop(1, 'rgba(218, 248, 255, 0.92)');
        ctx.fillStyle = wfG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.4, r * 0.22);
        ctx.quadraticCurveTo(-r * 0.24, r * 0.5, -r * 0.32, r * 0.84);
        ctx.lineTo(-r * 0.04, r * 0.84);
        ctx.quadraticCurveTo(-r * 0.08, r * 0.5, -r * 0.26, r * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.lineWidth = Math.max(1, r * 0.03);
        ctx.beginPath();
        ctx.moveTo(-r * 0.32, r * 0.26);
        ctx.quadraticCurveTo(-r * 0.2, r * 0.52, -r * 0.24, r * 0.78);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.beginPath();
        ctx.arc(-r * 0.34, r * 0.8, r * 0.09, 0, TWO_PI);
        ctx.arc(-r * 0.16, r * 0.82, r * 0.1, 0, TWO_PI);
        ctx.arc(r * 0.02, r * 0.78, r * 0.075, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'pisces': {
        // ===== 双鱼座：头顶分叉丝理粉橘鱼尾发揪+开心大笑+透明双层浪花水盘（双鱼环绕在动态层叠加） =====
        // 脚下泛起透明水花的双层浅蓝浪花圈
        var poolG = ctx.createRadialGradient(0, r * 0.78, r * 0.1, 0, r * 0.82, r * 0.94);
        poolG.addColorStop(0, 'rgba(228, 250, 255, 0.92)');
        poolG.addColorStop(0.62, 'rgba(118, 212, 255, 0.78)');
        poolG.addColorStop(1, 'rgba(72, 178, 240, 0.24)');
        ctx.fillStyle = poolG;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.82, r * 0.9, r * 0.25, 0, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.82, r * 0.62, r * 0.14, 0, 0, TWO_PI);
        ctx.stroke();

        // Q 版开心张嘴大笑+张开双臂本体
        drawClayNaiwaBody(ctx, 0, 0, r, { style: 'chibi', noShadow: true, armPose: 'wide', mood: 'open' });

        // 头顶粉橘色鱼尾小揪揪发结（含鳍脉丝理与发圈）
        var finG = ctx.createLinearGradient(0, -r * 1.28, 0, -r * 0.86);
        finG.addColorStop(0, '#ff8aa8');
        finG.addColorStop(0.65, '#ffab9c');
        finG.addColorStop(1, '#ffd0b3');
        ctx.fillStyle = finG;
        ctx.strokeStyle = '#d96c87';
        ctx.lineWidth = Math.max(1, r * 0.024);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.9);
        ctx.quadraticCurveTo(-r * 0.3, -r * 1.18, -r * 0.19, -r * 1.32);
        ctx.quadraticCurveTo(-r * 0.02, -r * 1.18, 0, -r * 1.06);
        ctx.quadraticCurveTo(r * 0.02, -r * 1.18, r * 0.19, -r * 1.32);
        ctx.quadraticCurveTo(r * 0.3, -r * 1.18, 0, -r * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 鳍脉丝理与珍珠发圈
        ctx.strokeStyle = 'rgba(255, 240, 232, 0.72)';
        ctx.lineWidth = Math.max(0.9, r * 0.022);
        ctx.beginPath();
        ctx.moveTo(-r * 0.02, -r * 0.96); ctx.lineTo(-r * 0.14, -r * 1.22);
        ctx.moveTo(r * 0.02, -r * 0.96); ctx.lineTo(r * 0.14, -r * 1.22);
        ctx.stroke();
        ctx.fillStyle = '#fff5f8';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.91, r * 0.1, r * 0.045, 0, 0, TWO_PI);
        ctx.fill();

        // 脚畔飞溅透明小浪尖与晶莹水珠
        ctx.fillStyle = 'rgba(232, 252, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(-r * 0.68, r * 0.72, r * 0.1, 0, TWO_PI);
        ctx.arc(r * 0.7, r * 0.7, r * 0.11, 0, TWO_PI);
        ctx.arc(-r * 0.56, r * 0.6, r * 0.045, 0, TWO_PI);
        ctx.arc(r * 0.58, r * 0.58, r * 0.05, 0, TWO_PI);
        ctx.fill();
        break;
      }
    }

    ctx.restore();
  }

  // ==================== 模块 3：全 12 位「黄金圣斗士」Boss 盲盒级手办精绘 ====================
  function drawSaintArmorCore(ctx, r, opts) {
    var o = opts || {};
    var capeColor = o.capeColor || '#f5f2e8';
    var gemColor = o.gemColor || '#56dcff';
    var gold = makeGoldMetalGrad(ctx, -r * 0.8, -r * 0.8, r * 0.85, r * 0.95);
    var goldDark = '#7d4706';

    // 1. 背后厚实飘逸披风
    if (!o.noCape) {
      var capeG = ctx.createLinearGradient(0, -r * 0.15, 0, r * 0.88);
      capeG.addColorStop(0, capeColor);
      capeG.addColorStop(1, o.capeShadow || 'rgba(130, 120, 110, 0.85)');
      ctx.fillStyle = capeG;
      ctx.beginPath();
      ctx.moveTo(-r * 0.52, -r * 0.14);
      ctx.quadraticCurveTo(-r * 1.02, r * 0.34, -r * 0.92, r * 0.84);
      ctx.quadraticCurveTo(0, r * 0.74, r * 0.92, r * 0.84);
      ctx.quadraticCurveTo(r * 1.02, r * 0.34, r * 0.52, -r * 0.14);
      ctx.closePath();
      ctx.fill();
    }

    // 2. 黄金护腿与战靴（沙加盘坐莲台则隐藏双腿）
    if (!o.hideLegs) {
      var lSides = [-1, 1];
      for (var ls = 0; ls < 2; ls++) {
        var s = lSides[ls];
        ctx.fillStyle = o.underSuitColor || '#4d3a24';
        fillRoundRect(ctx, s * r * 0.3 - r * 0.17, r * 0.42, r * 0.34, r * 0.44, r * 0.1);
        ctx.fill();
        // 黄金膝甲与靴甲
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = Math.max(1.1, r * 0.032);
        fillRoundRect(ctx, s * r * 0.3 - r * 0.18, r * 0.52, r * 0.36, r * 0.34, r * 0.12);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 3. 雕花黄金胸甲 + 分瓣腰裙甲
    ctx.fillStyle = gold;
    ctx.strokeStyle = goldDark;
    ctx.lineWidth = Math.max(1.2, r * 0.034);
    ctx.beginPath();
    ctx.moveTo(-r * 0.56, -r * 0.12);
    ctx.lineTo(r * 0.56, -r * 0.12);
    ctx.lineTo(r * 0.68, r * 0.54);
    ctx.quadraticCurveTo(0, r * 0.68, -r * 0.68, r * 0.54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 胸甲立体浮雕纹路（V 字圣衣甲片线 + 高光细线）
    ctx.strokeStyle = '#995c09';
    ctx.lineWidth = Math.max(1.1, r * 0.03);
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, r * 0.02);
    ctx.lineTo(0, r * 0.24);
    ctx.lineTo(r * 0.42, r * 0.02);
    ctx.moveTo(-r * 0.54, r * 0.32);
    ctx.quadraticCurveTo(0, r * 0.44, r * 0.54, r * 0.32);
    ctx.stroke();

    // 腰带中央菱形扣与宝石
    ctx.fillStyle = gemColor;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.14);
    ctx.lineTo(r * 0.12, r * 0.25);
    ctx.lineTo(0, r * 0.36);
    ctx.lineTo(-r * 0.12, r * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.arc(-r * 0.03, r * 0.21, r * 0.035, 0, TWO_PI);
    ctx.fill();

    // 4. 霸气弧形尖肩甲（双层叠加更有厚重感）
    if (!o.customShoulders) {
      var shSides = [-1, 1];
      for (var sh = 0; sh < 2; sh++) {
        var sg = shSides[sh];
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = Math.max(1.2, r * 0.034);
        ctx.beginPath();
        ctx.moveTo(sg * r * 0.4, -r * 0.12);
        ctx.quadraticCurveTo(sg * r * 0.86, -r * 0.22, sg * r * 0.94, r * 0.06);
        ctx.quadraticCurveTo(sg * r * 0.72, r * 0.18, sg * r * 0.46, r * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // 5. 头盔内萌系软陶奶蛙脸
    ctx.fillStyle = makeClayYellowGrad(ctx, 0, -r * 0.44, r * 0.56);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.44, r * 0.52, r * 0.46, 0, 0, TWO_PI);
    ctx.fill();
    drawClayEyes(ctx, r * 0.21, -r * 0.44, r * 0.12, o.eyesMood || 'happy');
    drawClayMouth(ctx, 0, -r * 0.25, r * 0.9, o.mouthMood || 'happy');

    // 黄金头盔护颊 + 顶罩基础轮廓
    ctx.fillStyle = gold;
    ctx.strokeStyle = goldDark;
    ctx.lineWidth = Math.max(1.2, r * 0.034);
    ctx.beginPath();
    ctx.arc(0, -r * 0.48, r * 0.56, Math.PI * 1.04, Math.PI * 1.96);
    ctx.lineTo(r * 0.48, -r * 0.52);
    ctx.quadraticCurveTo(0, -r * 0.72, -r * 0.48, -r * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 左右金色护颊
    ctx.beginPath();
    ctx.moveTo(-r * 0.56, -r * 0.46);
    ctx.quadraticCurveTo(-r * 0.62, -r * 0.24, -r * 0.36, -r * 0.18);
    ctx.lineTo(-r * 0.44, -r * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.56, -r * 0.46);
    ctx.quadraticCurveTo(r * 0.62, -r * 0.24, r * 0.36, -r * 0.18);
    ctx.lineTo(r * 0.44, -r * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    return gold;
  }

  // 离屏精绘全部 12 位黄金圣斗士手办（精准还原 image_70a557.png）
  function paintGoldSaintSprite(ctx, cx, cy, r, bossId) {
    ctx.save();
    ctx.translate(cx, cy);
    var gold = makeGoldMetalGrad(ctx, -r * 0.8, -r * 1.0, r * 0.85, r * 0.9);
    var goldDark = '#7d4706';

    switch (bossId) {
      case 'aries': {
        // ===== 白羊座·穆（严格对齐参考图 2）：硕大环纹黄金卷羊角+额心两点朱砂红+深绿衬裙+白披风+星晶权杖 =====
        drawSaintArmorCore(ctx, r, { capeColor: '#f7f4ec', capeShadow: '#cfc9bc', gemColor: '#78e678', underSuitColor: '#2d5c2b' });

        // 深绿百褶衬裙下摆增强配色辨识度
        ctx.fillStyle = '#2f632e';
        ctx.strokeStyle = '#1b3d1a';
        ctx.lineWidth = Math.max(1, r * 0.025);
        ctx.beginPath();
        ctx.moveTo(-r * 0.44, r * 0.42);
        ctx.lineTo(r * 0.44, r * 0.42);
        ctx.lineTo(r * 0.56, r * 0.64);
        ctx.quadraticCurveTo(0, r * 0.72, -r * 0.56, r * 0.64);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 眉心标志性两点朱砂红圆点
        ctx.fillStyle = '#c93434';
        ctx.beginPath();
        ctx.arc(-r * 0.125, -r * 0.59, r * 0.048, 0, TWO_PI);
        ctx.arc(r * 0.125, -r * 0.59, r * 0.048, 0, TWO_PI);
        ctx.fill();

        // 左右硕大卷曲带螺旋刻槽的黄金大羊角
        var aSides = [-1, 1];
        for (var as = 0; as < 2; as++) {
          ctx.save();
          ctx.scale(aSides[as], 1);
          ctx.strokeStyle = '#754105';
          ctx.lineWidth = r * 0.34;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(-r * 0.66, -r * 0.76, r * 0.3, -0.22, Math.PI * 1.36);
          ctx.stroke();
          ctx.strokeStyle = '#f2b82e';
          ctx.lineWidth = r * 0.25;
          ctx.beginPath();
          ctx.arc(-r * 0.66, -r * 0.77, r * 0.3, -0.14, Math.PI * 1.28);
          ctx.stroke();
          ctx.strokeStyle = '#fff3ad';
          ctx.lineWidth = r * 0.1;
          ctx.beginPath();
          ctx.arc(-r * 0.68, -r * 0.8, r * 0.3, -0.05, Math.PI * 1.05);
          ctx.stroke();
          // 4 道雕花暗金节纹
          ctx.strokeStyle = 'rgba(110, 62, 6, 0.78)';
          ctx.lineWidth = Math.max(1.2, r * 0.036);
          for (var mg = 0; mg < 4; mg++) {
            var ma = 0.25 + mg * 0.72;
            ctx.beginPath();
            ctx.moveTo(-r * 0.66 + Math.cos(ma) * r * 0.16, -r * 0.76 + Math.sin(ma) * r * 0.16);
            ctx.lineTo(-r * 0.66 + Math.cos(ma) * r * 0.44, -r * 0.76 + Math.sin(ma) * r * 0.44);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 头顶雕花黄金尖冠与翡翠额宝
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.3); ctx.lineTo(r * 0.19, -r * 0.8); ctx.lineTo(0, -r * 0.72); ctx.lineTo(-r * 0.19, -r * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#a64dff';
        ctx.beginPath();
        ctx.arc(0, -r * 0.86, r * 0.068, 0, TWO_PI);
        ctx.fill();

        // 左手持发光星晶权杖（带微尘光星）
        ctx.strokeStyle = '#99640b';
        ctx.lineWidth = Math.max(3, r * 0.095);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.62, r * 0.34);
        ctx.lineTo(r * 0.99, -r * 0.18);
        ctx.stroke();
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = Math.max(1.8, r * 0.048);
        ctx.beginPath();
        ctx.moveTo(r * 0.62, r * 0.34);
        ctx.lineTo(r * 0.99, -r * 0.18);
        ctx.stroke();
        var wG = ctx.createRadialGradient(r * 1.0, -r * 0.22, 1, r * 1.0, -r * 0.22, r * 0.28);
        wG.addColorStop(0, '#ffffff');
        wG.addColorStop(0.5, '#9cf5ff');
        wG.addColorStop(1, 'rgba(110, 224, 255, 0)');
        ctx.fillStyle = wG;
        ctx.beginPath(); ctx.arc(r * 1.0, -r * 0.22, r * 0.28, 0, TWO_PI); ctx.fill();
        ctx.fillStyle = '#e8fbff';
        drawStarShape(ctx, r * 1.0, -r * 0.22, 4, r * 0.2, r * 0.075);
        ctx.fill();
        break;
      }

      case 'taurus': {
        // ===== 金牛座·阿鲁迪巴（严格对齐参考图 2）：尖刺双层巨肩甲+霸气黄金牛角+重甲双臂交叉抱胸 =====
        drawSaintArmorCore(ctx, r, { noCape: true, customShoulders: true, gemColor: '#ffbf3f', underSuitColor: '#3b2b1a' });

        // 巨型尖刺双层黄金肩甲（重甲泰坦剪影）
        var tS = [-1, 1];
        for (var sp = 0; sp < 2; sp++) {
          var sps = tS[sp];
          ctx.fillStyle = gold;
          ctx.strokeStyle = goldDark;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sps * r * 0.38, -r * 0.16);
          ctx.quadraticCurveTo(sps * r * 0.88, -r * 0.34, sps * r * 1.04, r * 0.08);
          ctx.quadraticCurveTo(sps * r * 0.78, r * 0.24, sps * r * 0.44, r * 0.16);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          // 肩甲外侧标志性金锥尖刺
          ctx.beginPath();
          ctx.moveTo(sps * r * 0.82, -r * 0.16);
          ctx.lineTo(sps * r * 1.14, -r * 0.3);
          ctx.lineTo(sps * r * 0.96, 0);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        }

        // 霸气宽底上翘黄金大牛角 + 高光脊线 + 额头三棱尖刺（严格对齐参考图 2）
        for (var ti = 0; ti < 2; ti++) {
          var sg = tS[ti];
          ctx.fillStyle = gold;
          ctx.strokeStyle = goldDark;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sg * r * 0.42, -r * 0.52);
          ctx.bezierCurveTo(sg * r * 0.96, -r * 0.62, sg * r * 1.12, -r * 0.98, sg * r * 0.84, -r * 1.38);
          ctx.quadraticCurveTo(sg * r * 0.78, -r * 1.38, sg * r * 0.74, -r * 1.28);
          ctx.bezierCurveTo(sg * r * 0.82, -r * 0.98, sg * r * 0.68, -r * 0.8, sg * r * 0.36, -r * 0.78);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 252, 206, 0.76)';
          ctx.lineWidth = Math.max(1.3, r * 0.045);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sg * r * 0.5, -r * 0.66);
          ctx.quadraticCurveTo(sg * r * 0.88, -r * 0.88, sg * r * 0.8, -r * 1.22);
          ctx.stroke();
        }
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.24); ctx.lineTo(r * 0.16, -r * 0.76); ctx.lineTo(-r * 0.16, -r * 0.76);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 标志性厚重双臂交叉抱胸（底臂投影 + 雕花护臂缝线 + 护手铆钉）
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.6;
        // 下层右臂
        ctx.save();
        ctx.rotate(0.2);
        fillRoundRect(ctx, -r * 0.64, r * 0.03, r * 1.22, r * 0.25, r * 0.11);
        ctx.fill(); ctx.stroke();
        ctx.restore();
        // 交叠投影
        ctx.fillStyle = 'rgba(84, 46, 4, 0.34)';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.15, r * 0.4, r * 0.16, -0.1, 0, TWO_PI);
        ctx.fill();
        // 上层左臂
        ctx.save();
        ctx.rotate(-0.18);
        ctx.fillStyle = gold;
        fillRoundRect(ctx, -r * 0.58, r * 0.05, r * 1.22, r * 0.26, r * 0.11);
        ctx.fill(); ctx.stroke();
        // 护臂刻线与肘部亮边
        ctx.strokeStyle = '#9e5d06';
        ctx.lineWidth = Math.max(1.1, r * 0.03);
        ctx.beginPath();
        ctx.moveTo(-r * 0.36, r * 0.08); ctx.lineTo(-r * 0.36, r * 0.28);
        ctx.moveTo(r * 0.36, r * 0.08); ctx.lineTo(r * 0.36, r * 0.28);
        ctx.stroke();
        ctx.restore();
        break;
      }

      case 'gemini': {
        // ===== 双子座·撒加（严格对齐参考图 2）：双小人并肩高冠+外飘蓝灰披风+正中双手共托银河星云 =====
        var gSides = [-1, 1];
        for (var gs = 0; gs < 2; gs++) {
          var gsg = gSides[gs];
          ctx.save();
          ctx.translate(gsg * r * 0.56, r * 0.06);
          ctx.scale(0.68, 0.68);
          // 向外翻飞的蓝灰圣衣披风
          ctx.fillStyle = '#4c5f82';
          ctx.strokeStyle = '#2d3a54';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(gsg * r * 0.2, -r * 0.14);
          ctx.quadraticCurveTo(gsg * r * 1.1, r * 0.22, gsg * r * 1.24, r * 0.72);
          ctx.quadraticCurveTo(gsg * r * 0.65, r * 0.68, gsg * r * 0.22, r * 0.58);
          ctx.closePath();
          ctx.fill(); ctx.stroke();

          drawSaintArmorCore(ctx, r, { noCape: true, gemColor: '#ff4242', mouthMood: 'open' });

          // 高耸雕花方形双面黄金战盔 + 弧顶冠沿 + 额头红宝石
          ctx.fillStyle = gold;
          ctx.strokeStyle = goldDark;
          ctx.lineWidth = 1.8;
          fillRoundRect(ctx, -r * 0.6, -r * 1.28, r * 1.2, r * 0.68, r * 0.12);
          ctx.fill(); ctx.stroke();
          // 盔冠内嵌浮雕框
          ctx.strokeStyle = '#995c09';
          ctx.lineWidth = 1.2;
          fillRoundRect(ctx, -r * 0.44, -r * 1.16, r * 0.88, r * 0.42, r * 0.08);
          ctx.stroke();
          ctx.fillStyle = '#e62e3d';
          ctx.beginPath();
          ctx.moveTo(0, -r * 1.09); ctx.lineTo(r * 0.15, -r * 0.9); ctx.lineTo(0, -r * 0.72); ctx.lineTo(-r * 0.15, -r * 0.9);
          ctx.closePath();
          ctx.fill();
          // 外侧高举小金臂
          ctx.fillStyle = gold;
          ctx.strokeStyle = goldDark;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(gsg * r * 0.84, -r * 0.22, r * 0.28, r * 0.16, -gsg * 0.65, 0, TWO_PI);
          ctx.fill(); ctx.stroke();
          ctx.restore();
        }
        // 中央银河星爆异次元星云球（静态基底，旋转星臂在动态层叠加）
        var galG = ctx.createRadialGradient(0, r * 0.2, 2, 0, r * 0.2, r * 0.42);
        galG.addColorStop(0, '#ffffff');
        galG.addColorStop(0.28, '#a6bdff');
        galG.addColorStop(0.62, '#5a3ec4');
        galG.addColorStop(1, 'rgba(30, 16, 82, 0)');
        ctx.fillStyle = galG;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.2, r * 0.42, r * 0.27, -0.28, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'cancer': {
        // ===== 巨蟹座·迪斯马斯克（严格对齐参考图 2）：六根弧形尖刺蟹盔+蓝金圣纹胸甲+幽蓝积尸气冥火 =====
        drawSaintArmorCore(ctx, r, { noCape: true, gemColor: '#56c2ff', underSuitColor: '#2d3f63' });
        // 胸甲标志性蓝金圣纹（上下交汇菱翼）
        ctx.fillStyle = '#3362ad';
        ctx.strokeStyle = '#1e3c6e';
        ctx.lineWidth = Math.max(1, r * 0.025);
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, 0); ctx.lineTo(0, r * 0.18); ctx.lineTo(r * 0.42, 0);
        ctx.lineTo(r * 0.24, r * 0.26); ctx.lineTo(0, r * 0.4); ctx.lineTo(-r * 0.24, r * 0.26);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 六根优雅上弧锋利巨蟹战盔棘刺
        var spikes = [
          [-0.4, -0.82, -0.6, -1.36, -0.36, -1.16],
          [0.4, -0.82, 0.6, -1.36, 0.36, -1.16],
          [-0.54, -0.66, -1.04, -1.04, -0.78, -0.76],
          [0.54, -0.66, 1.04, -1.04, 0.78, -0.76],
          [-0.56, -0.46, -1.06, -0.64, -0.78, -0.46],
          [0.56, -0.46, 1.06, -0.64, 0.78, -0.46]
        ];
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.4;
        for (var sp = 0; sp < spikes.length; sp++) {
          var s = spikes[sp];
          ctx.beginPath();
          ctx.moveTo(s[0] * r, s[1] * r - r * 0.08);
          ctx.quadraticCurveTo(s[4] * r, s[5] * r - r * 0.06, s[2] * r, s[3] * r);
          ctx.quadraticCurveTo(s[4] * r, s[5] * r + r * 0.08, s[0] * r, s[1] * r + r * 0.08);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        }
        // 额心鲜红椭圆宝石
        ctx.fillStyle = '#ff3648';
        ctx.strokeStyle = '#7d121c';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.84, r * 0.11, r * 0.145, 0, 0, TWO_PI);
        ctx.fill(); ctx.stroke();
        // 左手托起幽蓝+金白积尸气冥火（基底）
        var mfG = ctx.createRadialGradient(r * 0.74, r * 0.02, 2, r * 0.74, r * 0.02, r * 0.36);
        mfG.addColorStop(0, '#ffffff');
        mfG.addColorStop(0.38, '#ffe87a');
        mfG.addColorStop(0.7, '#5ccfff');
        mfG.addColorStop(1, 'rgba(40, 120, 255, 0)');
        ctx.fillStyle = mfG;
        ctx.beginPath();
        ctx.arc(r * 0.74, r * 0.02, r * 0.36, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'leo': {
        // ===== 狮子座·艾欧里亚（严格对齐参考图 2）：双层火焰狮鬃金盔+青蓝菱宝+鲜红大披风+闪电光速拳 =====
        drawSaintArmorCore(ctx, r, { capeColor: '#d92424', capeShadow: '#730c0c', gemColor: '#48dcff' });
        // 披风翻飞亮红褶皱高光
        ctx.strokeStyle = 'rgba(255, 118, 102, 0.42)';
        ctx.lineWidth = Math.max(1.8, r * 0.06);
        ctx.beginPath();
        ctx.moveTo(-r * 0.62, r * 0.18); ctx.quadraticCurveTo(-r * 0.8, r * 0.48, -r * 0.78, r * 0.76);
        ctx.moveTo(r * 0.62, r * 0.18); ctx.quadraticCurveTo(r * 0.8, r * 0.48, r * 0.78, r * 0.76);
        ctx.stroke();

        // 双层狮鬃火焰金盔冠
        ctx.fillStyle = '#cf8912';
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-r * 0.68, -r * 0.48);
        ctx.lineTo(-r * 0.84, -r * 0.94);
        ctx.lineTo(-r * 0.48, -r * 0.86);
        ctx.lineTo(-r * 0.38, -r * 1.24);
        ctx.lineTo(0, -r * 1.02);
        ctx.lineTo(r * 0.38, -r * 1.24);
        ctx.lineTo(r * 0.48, -r * 0.86);
        ctx.lineTo(r * 0.84, -r * 0.94);
        ctx.lineTo(r * 0.68, -r * 0.48);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        ctx.fillStyle = gold;
        ctx.beginPath();
        ctx.moveTo(-r * 0.6, -r * 0.56);
        ctx.lineTo(-r * 0.74, -r * 0.94);
        ctx.lineTo(-r * 0.42, -r * 0.88);
        ctx.lineTo(-r * 0.32, -r * 1.16);
        ctx.lineTo(0, -r * 0.98);
        ctx.lineTo(r * 0.32, -r * 1.16);
        ctx.lineTo(r * 0.42, -r * 0.88);
        ctx.lineTo(r * 0.74, -r * 0.94);
        ctx.lineTo(r * 0.6, -r * 0.56);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 大型青蓝菱形额头宝石（带高光切面）
        ctx.fillStyle = '#4be3ff';
        ctx.strokeStyle = '#186a8c';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.14); ctx.lineTo(r * 0.165, -r * 0.9); ctx.lineTo(0, -r * 0.66); ctx.lineTo(-r * 0.165, -r * 0.9);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.08); ctx.lineTo(r * 0.08, -r * 0.92); ctx.lineTo(0, -r * 0.88); ctx.lineTo(-r * 0.08, -r * 0.92);
        ctx.closePath();
        ctx.fill();

        // 闪电光速拳右拳金甲与电光基底
        var lG = ctx.createRadialGradient(-r * 0.86, r * 0.14, 2, -r * 0.86, r * 0.14, r * 0.48);
        lG.addColorStop(0, '#ffffff');
        lG.addColorStop(0.45, '#ffe559');
        lG.addColorStop(1, 'rgba(255, 168, 0, 0)');
        ctx.fillStyle = lG;
        ctx.beginPath();
        ctx.arc(-r * 0.86, r * 0.14, r * 0.48, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.beginPath();
        ctx.arc(-r * 0.8, r * 0.16, r * 0.21, 0, TWO_PI);
        ctx.fill(); ctx.stroke();
        break;
      }

      case 'virgo': {
        // ===== 处女座·沙加（严格对齐参考图 2）：佛光圆轮+双翘火焰莲冠+闭目微笑+黄金佛珠+双层盛开金莲座 =====
        var haloG = ctx.createRadialGradient(0, -r * 0.48, r * 0.38, 0, -r * 0.48, r * 1.12);
        haloG.addColorStop(0, 'rgba(255, 250, 206, 0.88)');
        haloG.addColorStop(0.62, 'rgba(255, 224, 118, 0.42)');
        haloG.addColorStop(1, 'rgba(255, 212, 74, 0)');
        ctx.fillStyle = haloG;
        ctx.beginPath();
        ctx.arc(0, -r * 0.48, r * 1.12, 0, TWO_PI);
        ctx.fill();

        drawSaintArmorCore(ctx, r, { noCape: true, hideLegs: true, eyesMood: 'serene', gemColor: '#ff4f6a' });

        // 盛开双层立体黄金莲花宝座（后层 5 瓣 + 前层 7 瓣带中脊刻线）
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.3;
        var backPetals = [-0.62, -0.32, 0, 0.32, 0.62];
        for (var bp = 0; bp < backPetals.length; bp++) {
          ctx.fillStyle = '#d99514';
          ctx.beginPath();
          ctx.ellipse(backPetals[bp] * r, r * 0.64, r * 0.24, r * 0.16, backPetals[bp] * 0.5, 0, TWO_PI);
          ctx.fill(); ctx.stroke();
        }
        var petals = [-0.74, -0.49, -0.25, 0, 0.25, 0.49, 0.74];
        for (var p = 0; p < petals.length; p++) {
          var px = petals[p] * r;
          var py = r * (0.76 - Math.abs(petals[p]) * 0.12);
          ctx.fillStyle = gold;
          ctx.beginPath();
          ctx.ellipse(px, py, r * 0.25, r * 0.175, petals[p] * 0.44, 0, TWO_PI);
          ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 252, 206, 0.55)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px, py - r * 0.1); ctx.lineTo(px, py + r * 0.1);
          ctx.stroke();
          ctx.strokeStyle = goldDark;
          ctx.lineWidth = 1.3;
        }

        // 胸前双手合十 + 垂挂黄金佛珠念珠
        for (var b = 0; b < 9; b++) {
          var ba = 0.2 + (b / 8) * (Math.PI - 0.4);
          var bx = Math.cos(ba) * r * 0.23;
          var by = r * 0.08 + Math.sin(ba) * r * 0.34;
          ctx.fillStyle = b % 2 === 0 ? '#ffeb78' : '#e09314';
          ctx.strokeStyle = '#7d4706';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(bx, by, r * 0.062, 0, TWO_PI);
          ctx.fill(); ctx.stroke();
        }

        // 优雅上扬双侧火焰莲冠 + 红宝石
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-r * 0.56, -r * 0.56);
        ctx.quadraticCurveTo(-r * 0.82, -r * 1.08, -r * 0.44, -r * 1.28);
        ctx.quadraticCurveTo(-r * 0.42, -r * 0.88, 0, -r * 0.94);
        ctx.quadraticCurveTo(r * 0.42, -r * 0.88, r * 0.44, -r * 1.28);
        ctx.quadraticCurveTo(r * 0.82, -r * 1.08, r * 0.56, -r * 0.56);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e62e4c';
        ctx.strokeStyle = '#751020';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.82, r * 0.095, r * 0.14, 0, 0, TWO_PI);
        ctx.fill(); ctx.stroke();
        break;
      }

      case 'libra': {
        // ===== 天秤座·童虎（严格对齐参考图 2）：背后交叉黄金双枪+龙角金盔+黄金圣剑+同心圆盾 =====
        // 背后交叉黄金双枪（深金暗边 + 亮白枪尖）
        ctx.strokeStyle = '#874f06';
        ctx.lineWidth = Math.max(3.6, r * 0.115);
        ctx.beginPath();
        ctx.moveTo(-r * 0.94, -r * 0.9); ctx.lineTo(r * 0.72, r * 0.56);
        ctx.moveTo(r * 0.94, -r * 0.9); ctx.lineTo(-r * 0.72, r * 0.56);
        ctx.stroke();
        ctx.strokeStyle = '#f5bd32';
        ctx.lineWidth = Math.max(2.2, r * 0.068);
        ctx.beginPath();
        ctx.moveTo(-r * 0.94, -r * 0.9); ctx.lineTo(r * 0.72, r * 0.56);
        ctx.moveTo(r * 0.94, -r * 0.9); ctx.lineTo(-r * 0.72, r * 0.56);
        ctx.stroke();
        ctx.fillStyle = '#fff5b8';
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-r * 1.1, -r * 1.06); ctx.lineTo(-r * 0.82, -r * 0.9); ctx.lineTo(-r * 0.96, -r * 0.76);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r * 1.1, -r * 1.06); ctx.lineTo(r * 0.82, -r * 0.9); ctx.lineTo(r * 0.96, -r * 0.76);
        ctx.closePath(); ctx.fill(); ctx.stroke();

        drawSaintArmorCore(ctx, r, { noCape: true, gemColor: '#ffe04d' });

        // 威严龙角黄金战盔（双角描边 + 高光弧）
        ctx.strokeStyle = '#754105';
        ctx.lineWidth = r * 0.165;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, -r * 0.82); ctx.quadraticCurveTo(-r * 0.68, -r * 1.2, -r * 0.28, -r * 1.26);
        ctx.moveTo(r * 0.42, -r * 0.82); ctx.quadraticCurveTo(r * 0.68, -r * 1.2, r * 0.28, -r * 1.26);
        ctx.stroke();
        ctx.strokeStyle = '#f7c43e';
        ctx.lineWidth = r * 0.11;
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, -r * 0.82); ctx.quadraticCurveTo(-r * 0.68, -r * 1.2, -r * 0.28, -r * 1.26);
        ctx.moveTo(r * 0.42, -r * 0.82); ctx.quadraticCurveTo(r * 0.68, -r * 1.2, r * 0.28, -r * 1.26);
        ctx.stroke();

        // 右手斜持精致黄金圣剑（剑脊血槽 + 雕花护手）
        ctx.save();
        ctx.translate(-r * 0.8, r * 0.22);
        ctx.rotate(-0.72);
        ctx.fillStyle = makeGoldMetalGrad(ctx, -r * 0.12, -r * 0.9, r * 0.12, r * 0.1);
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.92); ctx.lineTo(r * 0.13, -r * 0.16); ctx.lineTo(-r * 0.13, -r * 0.16);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 230, 0.72)';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(0, -r * 0.84); ctx.lineTo(0, -r * 0.2); ctx.stroke();
        ctx.fillStyle = '#ffe052';
        ctx.strokeStyle = goldDark;
        fillRoundRect(ctx, -r * 0.24, -r * 0.2, r * 0.48, r * 0.1, r * 0.04);
        ctx.fill(); ctx.stroke();
        ctx.restore();

        // 左手浮雕同心圆黄金盾（中心宝石盾脐）
        var shG = makeGoldMetalGrad(ctx, r * 0.56, -r * 0.08, r * 1.18, r * 0.54);
        ctx.fillStyle = shG;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(r * 0.86, r * 0.24, r * 0.31, r * 0.39, -0.18, 0, TWO_PI);
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#995c09';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(r * 0.86, r * 0.24, r * 0.18, r * 0.24, -0.18, 0, TWO_PI);
        ctx.stroke();
        ctx.fillStyle = '#fff5b8';
        ctx.beginPath();
        ctx.ellipse(r * 0.86, r * 0.24, r * 0.07, r * 0.09, -0.18, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'scorpio': {
        // ===== 天蝎座·米罗（严格对齐参考图 2）：流线尖翼金盔+5节渐缩金蝎尾毒刺+暗红披风+猩红毒针 =====
        var stN = [[0.28, -0.92, 0.138], [0.54, -1.08, 0.128], [0.46, -1.32, 0.118], [0.18, -1.42, 0.108], [-0.04, -1.34, 0.098]];
        for (var k = 0; k < stN.length; k++) {
          ctx.fillStyle = gold;
          ctx.strokeStyle = goldDark;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(stN[k][0] * r, stN[k][1] * r, stN[k][2] * r, 0, TWO_PI);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(255, 252, 210, 0.65)';
          ctx.beginPath();
          ctx.arc(stN[k][0] * r - stN[k][2] * r * 0.28, stN[k][1] * r - stN[k][2] * r * 0.28, stN[k][2] * r * 0.26, 0, TWO_PI);
          ctx.fill();
        }
        // 锐利黄金蝎尾毒针尖
        ctx.fillStyle = '#ffe56b';
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-r * 0.06, -r * 1.4); ctx.lineTo(-r * 0.24, -r * 1.26); ctx.lineTo(r * 0.02, -r * 1.26);
        ctx.closePath(); ctx.fill(); ctx.stroke();

        drawSaintArmorCore(ctx, r, { capeColor: '#bd1e24', capeShadow: '#63080c', gemColor: '#ff364f' });
        // 暗红披风亮褶
        ctx.strokeStyle = 'rgba(255, 98, 108, 0.38)';
        ctx.lineWidth = Math.max(1.6, r * 0.055);
        ctx.beginPath();
        ctx.moveTo(-r * 0.6, r * 0.16); ctx.quadraticCurveTo(-r * 0.78, r * 0.48, -r * 0.76, r * 0.76);
        ctx.moveTo(r * 0.6, r * 0.16); ctx.quadraticCurveTo(r * 0.78, r * 0.48, r * 0.76, r * 0.76);
        ctx.stroke();

        // 流线尖翼头盔额饰
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-r * 0.64, -r * 0.58);
        ctx.lineTo(-r * 0.74, -r * 1.0);
        ctx.lineTo(-r * 0.26, -r * 0.76);
        ctx.lineTo(0, -r * 1.08);
        ctx.lineTo(r * 0.26, -r * 0.76);
        ctx.lineTo(r * 0.74, -r * 1.0);
        ctx.lineTo(r * 0.64, -r * 0.58);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        // 额心绯红宝石
        ctx.fillStyle = '#ff364f';
        ctx.beginPath();
        ctx.arc(0, -r * 0.84, r * 0.07, 0, TWO_PI);
        ctx.fill();
        // 猩红毒针闪耀指尖基底
        var scGlow = ctx.createRadialGradient(-r * 0.9, -r * 0.04, 1, -r * 0.9, -r * 0.04, r * 0.38);
        scGlow.addColorStop(0, '#ffffff');
        scGlow.addColorStop(0.35, '#ff3b5c');
        scGlow.addColorStop(1, 'rgba(255, 24, 60, 0)');
        ctx.fillStyle = scGlow;
        ctx.beginPath();
        ctx.arc(-r * 0.9, -r * 0.04, r * 0.38, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'sagittarius': {
        // ===== 射手座·艾俄洛斯（严格对齐参考图 2）：巨型五羽分层黄金天使双翼+翼盔+白披风+拉满黄金神弓 =====
        var swSides = [-1, 1];
        for (var sw = 0; sw < 2; sw++) {
          ctx.save();
          ctx.scale(swSides[sw], 1);
          var plumes = [
            [-0.46, -0.32, -1.62, -0.92, -1.36, -0.34],
            [-0.48, -0.14, -1.58, -0.44, -1.32, 0.02],
            [-0.48, 0.04, -1.48, 0.02, -1.2, 0.36],
            [-0.46, 0.2, -1.32, 0.36, -1.0, 0.58],
            [-0.44, 0.32, -1.08, 0.58, -0.78, 0.72]
          ];
          for (var pl = 0; pl < plumes.length; pl++) {
            var pm = plumes[pl];
            ctx.fillStyle = pl % 2 === 0 ? gold : '#e8ac28';
            ctx.strokeStyle = goldDark;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(pm[0] * r, pm[1] * r);
            ctx.quadraticCurveTo(pm[2] * r, pm[3] * r, pm[4] * r, pm[5] * r);
            ctx.lineTo(pm[0] * r, pm[1] * r + r * 0.2);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            // 羽片高光刻线
            ctx.strokeStyle = 'rgba(255, 252, 206, 0.58)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(pm[0] * r - r * 0.08, pm[1] * r + r * 0.06);
            ctx.lineTo(pm[4] * r + r * 0.14, pm[5] * r - r * 0.06);
            ctx.stroke();
          }
          ctx.restore();
        }
        drawSaintArmorCore(ctx, r, { capeColor: '#faf6ec', capeShadow: '#d4cab6', gemColor: '#6be5ff' });

        // 黄金翼盔双侧耳翼 + 额冠中央菱刺
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-r * 0.56, -r * 0.62); ctx.lineTo(-r * 0.92, -r * 1.12); ctx.lineTo(-r * 0.42, -r * 0.84);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r * 0.56, -r * 0.62); ctx.lineTo(r * 0.92, -r * 1.12); ctx.lineTo(r * 0.42, -r * 0.84);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.16); ctx.lineTo(r * 0.16, -r * 0.78); ctx.lineTo(-r * 0.16, -r * 0.78);
        ctx.closePath(); ctx.fill(); ctx.stroke();

        // 手持拉满雕花黄金神弓与发光神箭
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = Math.max(4, r * 0.13);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(r * 0.42, r * 0.04, r * 0.66, -1.04, 1.04);
        ctx.stroke();
        ctx.strokeStyle = '#ffdb59';
        ctx.lineWidth = Math.max(2.6, r * 0.082);
        ctx.beginPath();
        ctx.arc(r * 0.42, r * 0.04, r * 0.66, -1.02, 1.02);
        ctx.stroke();
        ctx.strokeStyle = '#fff9d6';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(r * 0.76, -r * 0.52); ctx.lineTo(r * 0.1, r * 0.04); ctx.lineTo(r * 0.76, r * 0.6);
        ctx.stroke();
        ctx.strokeStyle = '#ffe55c';
        ctx.lineWidth = Math.max(2.4, r * 0.075);
        ctx.beginPath();
        ctx.moveTo(r * 0.1, r * 0.04); ctx.lineTo(r * 1.24, -r * 0.08);
        ctx.stroke();
        ctx.fillStyle = '#fffef0';
        ctx.strokeStyle = '#d48d0f';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(r * 1.38, -r * 0.1); ctx.lineTo(r * 1.12, -r * 0.2); ctx.lineTo(r * 1.14, r * 0.05);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      }

      case 'capricorn': {
        // ===== 摩羯座·修拉（严格对齐参考图 2）：高耸内弯双角全罩战盔+修长金甲+炽热黄金圣剑 Excalibur =====
        drawSaintArmorCore(ctx, r, { noCape: true, gemColor: '#ffd44d' });
        // 全罩高角头盔额棱 + 标志性双内弯粗壮长角
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.06); ctx.lineTo(r * 0.18, -r * 0.76); ctx.lineTo(-r * 0.18, -r * 0.76);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        var capS = [-1, 1];
        for (var ci = 0; ci < 2; ci++) {
          var cg = capS[ci];
          ctx.fillStyle = gold;
          ctx.beginPath();
          ctx.moveTo(cg * r * 0.44, -r * 0.68);
          ctx.bezierCurveTo(cg * r * 0.78, -r * 1.02, cg * r * 0.68, -r * 1.36, cg * r * 0.34, -r * 1.4);
          ctx.quadraticCurveTo(cg * r * 0.48, -r * 1.08, cg * r * 0.24, -r * 0.8);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 252, 206, 0.72)';
          ctx.lineWidth = Math.max(1.1, r * 0.036);
          ctx.beginPath();
          ctx.moveTo(cg * r * 0.42, -r * 0.84);
          ctx.quadraticCurveTo(cg * r * 0.56, -r * 1.12, cg * r * 0.4, -r * 1.3);
          ctx.stroke();
          ctx.strokeStyle = goldDark;
          ctx.lineWidth = 1.5;
        }
        // 右臂炽热黄金圣剑 Excalibur 双层白芯光刃
        var exG = ctx.createLinearGradient(-r * 0.58, r * 0.16, -r * 1.78, r * 0.22);
        exG.addColorStop(0, '#ffffff');
        exG.addColorStop(0.42, '#ffe55c');
        exG.addColorStop(0.82, 'rgba(255, 176, 0, 0.72)');
        exG.addColorStop(1, 'rgba(255, 140, 0, 0)');
        ctx.fillStyle = exG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.58, r * 0.0);
        ctx.lineTo(-r * 1.78, r * 0.22);
        ctx.lineTo(-r * 0.58, r * 0.36);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fffef0';
        ctx.beginPath();
        ctx.moveTo(-r * 0.6, r * 0.1);
        ctx.lineTo(-r * 1.48, r * 0.21);
        ctx.lineTo(-r * 0.6, r * 0.27);
        ctx.closePath();
        ctx.fill();
        // 圣剑金拳护手
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.beginPath();
        ctx.arc(-r * 0.64, r * 0.18, r * 0.18, 0, TWO_PI);
        ctx.fill(); ctx.stroke();
        break;
      }

      case 'aquarius': {
        // ===== 水瓶座·卡妙（严格对齐参考图 2）：V型双翅高冠+水蓝菱宝+深湛蓝披风+胸前合掌曙光女神起手式 =====
        drawSaintArmorCore(ctx, r, { capeColor: '#2963b5', capeShadow: '#123166', gemColor: '#66ecff' });
        // 湛蓝披风亮褶
        ctx.strokeStyle = 'rgba(130, 198, 255, 0.42)';
        ctx.lineWidth = Math.max(1.6, r * 0.055);
        ctx.beginPath();
        ctx.moveTo(-r * 0.62, r * 0.14); ctx.quadraticCurveTo(-r * 0.8, r * 0.46, -r * 0.78, r * 0.76);
        ctx.moveTo(r * 0.62, r * 0.14); ctx.quadraticCurveTo(r * 0.8, r * 0.46, r * 0.78, r * 0.76);
        ctx.stroke();

        // V 型双翅高冠与切面水蓝菱形额宝
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-r * 0.56, -r * 0.54);
        ctx.lineTo(-r * 0.7, -r * 1.2);
        ctx.lineTo(-r * 0.18, -r * 0.86);
        ctx.lineTo(0, -r * 1.1);
        ctx.lineTo(r * 0.18, -r * 0.86);
        ctx.lineTo(r * 0.7, -r * 1.2);
        ctx.lineTo(r * 0.56, -r * 0.54);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#5ceeff';
        ctx.strokeStyle = '#186a8c';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.04); ctx.lineTo(r * 0.14, -r * 0.84); ctx.lineTo(0, -r * 0.66); ctx.lineTo(-r * 0.14, -r * 0.84);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.98); ctx.lineTo(r * 0.06, -r * 0.85); ctx.lineTo(0, -r * 0.8); ctx.lineTo(-r * 0.06, -r * 0.85);
        ctx.closePath(); ctx.fill();

        // 胸前双手合掌曙光女神起手式（带护臂缝线）
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, r * 0.13, r * 0.25, r * 0.13, 0.38, 0, TWO_PI);
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(r * 0.24, r * 0.13, r * 0.25, r * 0.13, -0.38, 0, TWO_PI);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffd54a';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.04, r * 0.125, r * 0.165, 0, 0, TWO_PI);
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#995c09';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(0, -r * 0.08); ctx.lineTo(0, r * 0.14); ctx.stroke();
        break;
      }

      case 'pisces': {
        // ===== 双鱼座·阿布罗狄（严格对齐参考图 2）：海鳍尖冠+纯白披风+双臂微张+口叼多层红玫瑰 =====
        drawSaintArmorCore(ctx, r, { capeColor: '#fff8f9', capeShadow: '#d9c6cc', gemColor: '#ff476f' });
        // 侧耳海鳍 + 高耸海鳍顶冠
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-r * 0.56, -r * 0.56); ctx.quadraticCurveTo(-r * 0.88, -r * 0.82, -r * 0.66, -r * 1.04); ctx.lineTo(-r * 0.44, -r * 0.72);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r * 0.56, -r * 0.56); ctx.quadraticCurveTo(r * 0.88, -r * 0.82, r * 0.66, -r * 1.04); ctx.lineTo(r * 0.44, -r * 0.72);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.38); ctx.quadraticCurveTo(r * 0.14, -r * 1.06, r * 0.2, -r * 0.8); ctx.lineTo(-r * 0.2, -r * 0.8); ctx.quadraticCurveTo(-r * 0.14, -r * 1.06, 0, -r * 1.38);
        ctx.closePath(); ctx.fill(); ctx.stroke();

        // 双臂优雅微张
        ctx.fillStyle = gold;
        ctx.beginPath();
        ctx.ellipse(-r * 0.78, r * 0.18, r * 0.29, r * 0.12, -0.45, 0, TWO_PI);
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(r * 0.78, r * 0.18, r * 0.29, r * 0.12, 0.45, 0, TWO_PI);
        ctx.fill(); ctx.stroke();

        // 口中横叼带双绿叶的多层卷瓣鲜红玫瑰
        ctx.strokeStyle = '#2b8527';
        ctx.lineWidth = Math.max(2.2, r * 0.068);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.48, -r * 0.22);
        ctx.lineTo(r * 0.48, -r * 0.26);
        ctx.stroke();
        ctx.fillStyle = '#4bb83f';
        ctx.beginPath();
        ctx.ellipse(r * 0.14, -r * 0.18, r * 0.12, r * 0.055, 0.42, 0, TWO_PI);
        ctx.ellipse(r * 0.28, -r * 0.29, r * 0.1, r * 0.048, -0.5, 0, TWO_PI);
        ctx.fill();
        var roseG = ctx.createRadialGradient(-r * 0.46, -r * 0.28, 1, -r * 0.42, -r * 0.24, r * 0.21);
        roseG.addColorStop(0, '#ff809a');
        roseG.addColorStop(0.55, '#db1839');
        roseG.addColorStop(1, '#7a081b');
        ctx.fillStyle = roseG;
        ctx.strokeStyle = '#6e081a';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(-r * 0.43, -r * 0.24, r * 0.19, 0, TWO_PI);
        ctx.fill(); ctx.stroke();
        // 玫瑰多层花瓣漩涡纹理
        ctx.strokeStyle = '#ffa6b8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(-r * 0.43, -r * 0.24, r * 0.11, 0.1, Math.PI * 1.4);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-r * 0.43, -r * 0.24, r * 0.055, Math.PI * 0.4, Math.PI * 2.0);
        ctx.stroke();
        break;
      }
    }

    ctx.restore();
  }

  // 对外保留 drawGoldSaintBody 兼容接口（含受击白模剪影闪光）
  function drawGoldSaintBody(ctx, x, y, r, bossDef, enemy, time) {
    var id = (bossDef && bossDef.id) || 'aries';
    var key = 'saint_' + id;
    var sp = getCachedSprite(key, function (sctx, cx, cy, sr) {
      paintGoldSaintSprite(sctx, cx, cy, sr, id);
    });
    if (sp) {
      var drawSize = (SPRITE_SIZE / SPRITE_REF_R) * r;
      ctx.drawImage(sp, x - drawSize * 0.5, y - drawSize * 0.54, drawSize, drawSize);
      if (enemy && enemy.hitFlash > 0) {
        var flashSp = getHitFlashSprite(key, sp, '#fff9e6');
        if (flashSp) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.82, enemy.hitFlash * 5.2);
          ctx.drawImage(flashSp, x - drawSize * 0.5, y - drawSize * 0.54, drawSize, drawSize);
          ctx.restore();
        }
      }
    } else {
      paintGoldSaintSprite(ctx, x, y, r, id);
    }
  }

  // ==================== 模块 4：炮塔动态叠层（攻击闪光 / 等级进化 / 瞄准长弓 / 环绕双鱼 / 圣光） ====================
  function drawTowerDynamicOverlay(ctx, towerId, r, level, angle, attackAnim, time) {
    var recoil = attackAnim ? Math.sin(attackAnim * Math.PI) : 0;
    var t = time || 0;

    if (towerId === 'aries') {
      // Lv.2 银铃项圈闪辉；Lv.3 黄金头顶圣纹光环与金角闪烁
      if (level >= 2) {
        ctx.save();
        ctx.strokeStyle = level >= 3 ? 'rgba(255, 224, 96, 0.92)' : 'rgba(220, 240, 255, 0.85)';
        ctx.lineWidth = Math.max(1.4, r * 0.055);
        ctx.beginPath();
        ctx.arc(0, r * 0.14, r * (0.215 + recoil * 0.03), 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      if (level >= 3) {
        var aPulse = 0.65 + 0.25 * Math.sin(t * 4.2);
        ctx.save();
        ctx.strokeStyle = 'rgba(242, 182, 24, ' + aPulse.toFixed(2) + ')';
        ctx.lineWidth = Math.max(1.8, r * 0.062);
        ctx.beginPath();
        ctx.ellipse(0, -r * 1.18, r * 0.44, r * 0.115, 0, 0, TWO_PI);
        ctx.stroke();
        ctx.fillStyle = '#fff5b0';
        ctx.strokeStyle = '#d48d0f';
        ctx.lineWidth = 1;
        drawStarShape(ctx, -r * 0.84, -r * 0.96, 4, r * 0.135, r * 0.048);
        ctx.fill();
        ctx.stroke();
        drawStarShape(ctx, r * 0.84, -r * 0.96, 4, r * 0.135, r * 0.048);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // 开火瞬间：朝目标方向的蓬松毛球枪口闪光 + 铃铛震波
      if (recoil > 0.08) {
        var aAng = angle || 0;
        var mx = Math.cos(aAng) * r * 0.78;
        var my = -r * 0.18 + Math.sin(aAng) * r * 0.44;
        ctx.save();
        ctx.globalAlpha = recoil * 0.92;
        ctx.fillStyle = '#fff9e6';
        ctx.strokeStyle = '#f2b82e';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(mx, my, r * (0.15 + recoil * 0.15), 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#ffd659';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, r * 0.14, r * (0.24 + recoil * 0.15), 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
    } else if (towerId === 'taurus') {
      // Lv.2 翠绿银光幸运环；Lv.3 黄金牛角火星与漂浮四叶光辉
      if (level >= 2) {
        ctx.save();
        ctx.strokeStyle = level >= 3 ? 'rgba(255, 224, 96, 0.88)' : 'rgba(130, 238, 92, 0.78)';
        ctx.lineWidth = Math.max(1.4, r * 0.05);
        ctx.beginPath();
        ctx.arc(r * 0.88, -r * 0.18, r * (0.36 + Math.sin(t * 3.6) * 0.04), 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      if (level >= 3) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 238, 128, ' + (0.6 + 0.32 * Math.sin(t * 4.8)).toFixed(2) + ')';
        drawStarShape(ctx, -r * 0.7, -r * 1.24, 4, r * 0.15, r * 0.05);
        ctx.fill();
        drawStarShape(ctx, r * 0.7, -r * 1.24, 4, r * 0.15, r * 0.05);
        ctx.fill();
        ctx.restore();
      }
      // 投掷重锤瞬间：四叶草翡翠金色挥击弧光
      if (recoil > 0.08) {
        ctx.save();
        ctx.translate(r * 0.88, -r * 0.18);
        ctx.globalAlpha = recoil * 0.9;
        ctx.strokeStyle = '#d9ff8f';
        ctx.lineWidth = Math.max(2, r * 0.09);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.36 + recoil * 0.24), -1.1, 0.85);
        ctx.stroke();
        ctx.restore();
      }
    } else if (towerId === 'gemini') {
      // Lv.2 2颗环绕星辰微粒；Lv.3 4颗星辰微粒 + 双星拱光弧
      var moteCnt = level >= 3 ? 4 : (level >= 2 ? 2 : 0);
      if (moteCnt > 0) {
        ctx.save();
        if (level >= 3) {
          ctx.strokeStyle = 'rgba(130, 224, 255, ' + (0.48 + 0.22 * Math.sin(t * 3.8)).toFixed(2) + ')';
          ctx.lineWidth = Math.max(1.4, r * 0.048);
          ctx.beginPath();
          ctx.arc(0, -r * 0.42, r * 0.74, -Math.PI * 0.82, -Math.PI * 0.18);
          ctx.stroke();
        }
        for (var gm = 0; gm < moteCnt; gm++) {
          var ma = t * (level >= 3 ? 2.6 : 1.9) + (gm / moteCnt) * TWO_PI;
          var mxG = Math.cos(ma) * r * 1.12;
          var myG = -r * 0.12 + Math.sin(ma) * r * 0.46;
          ctx.fillStyle = gm % 2 === 0 ? '#ffe66b' : '#8ce2ff';
          drawStarShape(ctx, mxG, myG, 4, r * 0.12, r * 0.042);
          ctx.fill();
        }
        ctx.restore();
      }
      // 齐射瞬间：两侧外手双星闪光同步爆发
      if (recoil > 0.08) {
        ctx.save();
        ctx.globalAlpha = recoil * 0.92;
        ctx.fillStyle = '#fff9be';
        drawStarShape(ctx, -r * 1.12, -r * 0.28, 4, r * (0.2 + recoil * 0.16), r * 0.075);
        ctx.fill();
        ctx.fillStyle = '#9be4ff';
        drawStarShape(ctx, r * 1.12, -r * 0.28, 4, r * (0.2 + recoil * 0.16), r * 0.075);
        ctx.fill();
        ctx.restore();
      }
    } else if (towerId === 'libra') {
      // Lv.2 秤盘悬浮宝石；Lv.3 中央圣星辉环 + 激光预热蓄能闪光
      if (level >= 2) {
        var gemBob = Math.sin(t * 3.4) * r * 0.04;
        ctx.save();
        ctx.fillStyle = level >= 3 ? '#fff3a1' : '#8ae8ff';
        ctx.strokeStyle = level >= 3 ? '#d48d0f' : '#2c82bd';
        ctx.lineWidth = 1.1;
        for (var lgs = -1; lgs <= 1; lgs += 2) {
          var gx = lgs * r * 0.96;
          var gy = -r * 0.34 + gemBob * lgs;
          ctx.beginPath();
          ctx.moveTo(gx, gy - r * 0.11);
          ctx.lineTo(gx + r * 0.075, gy);
          ctx.lineTo(gx, gy + r * 0.11);
          ctx.lineTo(gx - r * 0.075, gy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
      if (level >= 3) {
        ctx.save();
        ctx.strokeStyle = 'rgba(245, 198, 42, ' + (0.55 + 0.3 * Math.sin(t * 4.2)).toFixed(2) + ')';
        ctx.lineWidth = Math.max(1.5, r * 0.05);
        ctx.beginPath();
        ctx.arc(0, -r * 0.91, r * 0.28, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      if (recoil > 0.08) {
        ctx.save();
        ctx.globalAlpha = recoil * 0.92;
        ctx.fillStyle = '#fffce0';
        drawStarShape(ctx, 0, -r * 0.91, 4, r * (0.26 + recoil * 0.22), r * 0.08);
        ctx.fill();
        ctx.restore();
      }
    } else if (towerId === 'scorpio') {
      // Lv.2 毒刺电紫闪烁；Lv.3 毒环光晕与双螯微光；开火甩尾毒鞭弧光
      if (level >= 2) {
        ctx.save();
        ctx.strokeStyle = level >= 3 ? 'rgba(232, 92, 255, 0.92)' : 'rgba(196, 102, 255, 0.72)';
        ctx.lineWidth = Math.max(1.4, r * 0.048);
        ctx.beginPath();
        ctx.arc(-r * 0.18, -r * 1.18, r * (0.17 + Math.sin(t * 5.2) * 0.03), 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      if (level >= 3) {
        ctx.save();
        ctx.fillStyle = '#ff9eff';
        drawStarShape(ctx, -r * 0.22, -r * 1.18, 4, r * 0.14, r * 0.048);
        ctx.fill();
        ctx.restore();
      }
      if (recoil > 0.08) {
        ctx.save();
        ctx.translate(-r * 0.2, -r * 1.16);
        ctx.rotate(angle || 0);
        ctx.globalAlpha = recoil * 0.9;
        ctx.strokeStyle = '#e066ff';
        ctx.lineWidth = Math.max(2, r * 0.085);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.24 + recoil * 0.26), -0.9, 0.9);
        ctx.stroke();
        ctx.restore();
      }
    } else if (towerId === 'sagittarius') {
      // 射手座：随目标角度实时旋转的精致双曲反曲木弓与发光金箭（Lv.3 黄金圣弓翼饰）
      ctx.save();
      ctx.translate(0, r * 0.1);
      ctx.rotate(angle || 0);
      var pull = r * (0.14 + recoil * 0.24);
      // 弓臂阴影边
      ctx.strokeStyle = level >= 3 ? '#995e06' : '#52290a';
      ctx.lineWidth = Math.max(3.4, r * 0.155);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(r * 0.26, 0, r * 0.72, -1.04, 1.04);
      ctx.stroke();
      ctx.strokeStyle = level >= 3 ? '#ffd84d' : (level >= 2 ? '#c47b2b' : '#8f4f1c');
      ctx.lineWidth = Math.max(2.6, r * 0.11);
      ctx.beginPath();
      ctx.arc(r * 0.26, 0, r * 0.72, -1.04, 1.04);
      ctx.stroke();
      // Lv.2+ 弓梢翼饰
      if (level >= 2) {
        ctx.fillStyle = level >= 3 ? '#fff3a1' : '#e8c488';
        ctx.beginPath();
        ctx.arc(r * 0.62, -r * 0.62, r * 0.075, 0, TWO_PI);
        ctx.arc(r * 0.62, r * 0.62, r * 0.075, 0, TWO_PI);
        ctx.fill();
      }
      ctx.strokeStyle = '#fff8dc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(r * 0.62, -r * 0.62);
      ctx.lineTo(r * 0.2 - pull, 0);
      ctx.lineTo(r * 0.62, r * 0.62);
      ctx.stroke();
      ctx.strokeStyle = '#ffe55c';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(r * 0.2 - pull, 0);
      ctx.lineTo(r * 1.14, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(r * 1.32, 0);
      ctx.lineTo(r * 1.02, -r * 0.14);
      ctx.lineTo(r * 1.02, r * 0.14);
      ctx.closePath();
      ctx.fill();
      if (recoil > 0.12) {
        ctx.globalAlpha = recoil * 0.9;
        ctx.fillStyle = '#fff5b0';
        drawStarShape(ctx, r * 1.24, 0, 4, r * (0.2 + recoil * 0.18), r * 0.068);
        ctx.fill();
      }
      ctx.restore();
    } else if (towerId === 'capricorn') {
      // Lv.2 青绿潮汐尾光环；Lv.3 尾鳍金边光辉 + 扇贝珍珠星芒；开火潮汐涌浪弧
      if (level >= 2) {
        ctx.save();
        ctx.strokeStyle = level >= 3 ? 'rgba(255, 224, 96, 0.88)' : 'rgba(110, 232, 224, 0.76)';
        ctx.lineWidth = Math.max(1.5, r * 0.05);
        ctx.beginPath();
        ctx.ellipse(r * 0.96, r * 0.56, r * 0.34, r * (0.28 + Math.sin(t * 3.6) * 0.03), -0.25, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      if (level >= 3) {
        ctx.save();
        ctx.fillStyle = '#fff5b8';
        drawStarShape(ctx, r * 1.16, r * 0.38, 4, r * 0.14, r * 0.048);
        ctx.fill();
        ctx.fillStyle = '#e8ffff';
        drawStarShape(ctx, 0, r * 0.18, 4, r * 0.12, r * 0.04);
        ctx.fill();
        ctx.restore();
      }
      if (recoil > 0.08) {
        ctx.save();
        ctx.rotate(angle || 0);
        ctx.globalAlpha = recoil * 0.92;
        ctx.strokeStyle = '#68e8df';
        ctx.lineWidth = Math.max(2.2, r * 0.095);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(r * 0.36, 0, r * (0.36 + recoil * 0.32), -0.95, 0.95);
        ctx.stroke();
        ctx.restore();
      }
    } else if (towerId === 'aquarius') {
      // Lv.2 陶瓶冰雾微滴；Lv.3 冰晶雪花星与釉光环；开火寒雾浪扇
      if (level >= 2) {
        for (var aq = 0; aq < (level >= 3 ? 3 : 2); aq++) {
          var aqt = (t * 1.8 + aq * 0.65) % 1;
          ctx.save();
          ctx.globalAlpha = 1 - aqt;
          ctx.fillStyle = aq % 2 === 0 ? '#a8ecff' : '#ffffff';
          ctx.beginPath();
          ctx.arc(-r * 0.72 + Math.sin(t * 3 + aq) * r * 0.12, -r * 0.25 - aqt * r * 0.42, r * 0.065, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }
      }
      if (level >= 3) {
        ctx.save();
        ctx.fillStyle = '#e6fbff';
        ctx.strokeStyle = '#48b8f0';
        ctx.lineWidth = 1;
        drawStarShape(ctx, -r * 0.62, -r * 0.68, 6, r * 0.15, r * 0.065);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      if (recoil > 0.08) {
        ctx.save();
        ctx.translate(-r * 0.56, r * 0.04);
        ctx.rotate(angle || 0);
        ctx.globalAlpha = recoil * 0.9;
        ctx.strokeStyle = '#75e4ff';
        ctx.lineWidth = Math.max(2.2, r * 0.09);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(r * 0.24, 0, r * (0.3 + recoil * 0.3), -0.85, 0.85);
        ctx.stroke();
        ctx.restore();
      }
    } else if (towerId === 'pisces') {
      // 双鱼座：一左一右跃出摆尾游动的粉红锦鲤与天蓝小鱼 + Lv.2 水纹环 + Lv.3 金尾光辉
      var orbit = t * 2.6;
      var bob1 = Math.sin(orbit) * r * 0.16;
      var bob2 = Math.cos(orbit) * r * 0.16;
      var f1x = -r * 1.02;
      var f1y = -r * 0.26 + bob1;
      var f2x = r * 1.02;
      var f2y = r * 0.18 + bob2;
      if (level >= 2) {
        ctx.save();
        ctx.strokeStyle = level >= 3 ? 'rgba(255, 224, 96, 0.72)' : 'rgba(130, 224, 255, 0.62)';
        ctx.lineWidth = Math.max(1.3, r * 0.042);
        ctx.beginPath();
        ctx.arc(f1x, f1y, r * (0.38 + Math.sin(t * 4) * 0.04), 0, TWO_PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(f2x, f2y, r * (0.38 + Math.cos(t * 4) * 0.04), 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(f1x, f1y);
      ctx.rotate(Math.sin(orbit * 1.5) * 0.18);
      drawMiniFish(ctx, 0, 0, r * 0.34, '#ff8eb6', level >= 3 ? '#ffe082' : '#ffd2e4', false);
      ctx.restore();
      ctx.save();
      ctx.translate(f2x, f2y);
      ctx.rotate(Math.cos(orbit * 1.5) * 0.18);
      drawMiniFish(ctx, 0, 0, r * 0.34, '#5ec2ff', level >= 3 ? '#ffe082' : '#d6f2ff', true);
      ctx.restore();
      if (recoil > 0.08) {
        ctx.save();
        ctx.globalAlpha = recoil * 0.88;
        ctx.strokeStyle = '#ff9ec2';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f1x, f1y, r * (0.42 + recoil * 0.24), 0, TWO_PI);
        ctx.stroke();
        ctx.strokeStyle = '#75d4ff';
        ctx.beginPath();
        ctx.arc(f2x, f2y, r * (0.42 + recoil * 0.24), 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
    } else if (towerId === 'cancer') {
      // Lv.2 珍珠柔和微光环；Lv.3 虹彩光圈与双螯星辉
      if (level >= 2) {
        ctx.save();
        ctx.strokeStyle = level >= 3 ? 'rgba(255, 212, 236, 0.92)' : 'rgba(255, 198, 224, 0.72)';
        ctx.lineWidth = Math.max(1.4, r * 0.048);
        ctx.beginPath();
        ctx.arc(r * 0.25, r * 0.24, r * (0.24 + Math.sin(t * 3.8) * 0.03), 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      if (level >= 3) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 138, 194, ' + (0.55 + 0.28 * Math.sin(t * 3.4)).toFixed(2) + ')';
        ctx.lineWidth = Math.max(1.8, r * 0.056);
        ctx.beginPath();
        ctx.arc(0, -r * 0.45, r * 1.18, -Math.PI * 0.85, -Math.PI * 0.15);
        ctx.stroke();
        ctx.fillStyle = '#fff5fc';
        drawStarShape(ctx, r * 0.25, r * 0.24, 4, r * 0.14, r * 0.045);
        ctx.fill();
        ctx.restore();
      }
      // 抛贝瞬间：朝目标方向的粉白珍珠折返弧光
      if (recoil > 0.08) {
        ctx.save();
        ctx.translate(r * 0.25, r * 0.24);
        ctx.rotate(angle || 0);
        ctx.globalAlpha = recoil * 0.92;
        ctx.strokeStyle = '#ff8eb8';
        ctx.lineWidth = Math.max(2.2, r * 0.09);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.34 + recoil * 0.28), -0.9, 0.9);
        ctx.stroke();
        ctx.restore();
      }
    } else if (towerId === 'leo') {
      // Lv.2 狮鬃暖金外环；Lv.3 王冠圣芒与鬃外光环（不遮挡王冠与双耳）
      if (level >= 2) {
        ctx.save();
        ctx.strokeStyle = level >= 3 ? 'rgba(245, 190, 32, 0.62)' : 'rgba(245, 178, 52, 0.48)';
        ctx.lineWidth = Math.max(1.6, r * 0.05);
        ctx.beginPath();
        ctx.arc(0, -r * 0.42, r * (1.14 + Math.sin(t * 3.5) * 0.03), -Math.PI * 0.92, -Math.PI * 0.08);
        ctx.stroke();
        ctx.restore();
      }
      if (level >= 3) {
        var lp = 0.55 + 0.35 * Math.sin(t * 4.5);
        ctx.save();
        ctx.fillStyle = 'rgba(255, 238, 128, ' + lp.toFixed(2) + ')';
        ctx.strokeStyle = '#d4860b';
        ctx.lineWidth = 0.9;
        drawStarShape(ctx, 0, -r * 1.48, 4, r * 0.16, r * 0.052);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // 狮吼爆发瞬间：360° 双层黄金声浪扩散环
      if (recoil > 0.08) {
        ctx.save();
        ctx.globalAlpha = recoil * 0.88;
        ctx.strokeStyle = '#ffd64d';
        ctx.lineWidth = Math.max(2.2, r * 0.09);
        ctx.beginPath();
        ctx.arc(0, -r * 0.24, r * (0.62 + (1 - recoil * 0.4) * 0.62), 0, TWO_PI);
        ctx.stroke();
        ctx.strokeStyle = '#fff8c4';
        ctx.lineWidth = Math.max(1.4, r * 0.05);
        ctx.beginPath();
        ctx.arc(0, -r * 0.24, r * (0.36 + (1 - recoil * 0.35) * 0.38), 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
    } else if (towerId === 'virgo') {
      // 处女座：温柔脉动圣光星辉 + Lv.2 花瓣微粒 + Lv.3 圣光头环 + 开火麦穗金尘
      var glow = 0.35 + 0.25 * Math.sin(t * 3.8);
      ctx.save();
      ctx.fillStyle = 'rgba(255, 245, 176, ' + glow.toFixed(2) + ')';
      drawStarShape(ctx, -r * 0.78, -r * 0.76, 4, r * 0.18, r * 0.06);
      ctx.fill();
      drawStarShape(ctx, r * 0.8, -r * 0.62, 4, r * 0.16, r * 0.052);
      ctx.fill();
      if (level >= 2) {
        for (var vp = 0; vp < (level >= 3 ? 3 : 2); vp++) {
          var va = t * 1.7 + (vp / (level >= 3 ? 3 : 2)) * TWO_PI;
          ctx.fillStyle = vp % 2 === 0 ? 'rgba(255, 174, 212, 0.86)' : 'rgba(255, 238, 138, 0.86)';
          ctx.beginPath();
          ctx.ellipse(Math.cos(va) * r * 1.05, -r * 0.18 + Math.sin(va) * r * 0.38, r * 0.075, r * 0.042, va, 0, TWO_PI);
          ctx.fill();
        }
      }
      if (level >= 3) {
        ctx.strokeStyle = 'rgba(255, 224, 96, ' + (0.62 + 0.26 * Math.sin(t * 4.0)).toFixed(2) + ')';
        ctx.lineWidth = Math.max(1.8, r * 0.058);
        ctx.beginPath();
        ctx.ellipse(0, -r * 1.18, r * 0.5, r * 0.12, 0, 0, TWO_PI);
        ctx.stroke();
      }
      if (recoil > 0.08) {
        ctx.globalAlpha = recoil * 0.85;
        ctx.strokeStyle = '#ffe56b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(r * 0.68, r * 0.12, r * (0.28 + recoil * 0.28), 0, TWO_PI);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawBossDynamicOverlay(ctx, bossDef, r, enemy, time) {
    var pulse = Math.sin((time || 0) * 6.5);
    var t = time || 0;
    if (bossDef.id === 'gemini') {
      // 双子·撒加：动态旋转银河星暴星云臂
      ctx.save();
      ctx.translate(0, r * 0.2);
      ctx.rotate(t * 2.4);
      ctx.strokeStyle = 'rgba(182, 204, 255, 0.82)';
      ctx.lineWidth = Math.max(1.6, r * 0.055);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.44, r * 0.18, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.rotate(1.1);
      ctx.strokeStyle = 'rgba(255, 168, 255, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.36, r * 0.14, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    } else if (bossDef.id === 'cancer') {
      // 巨蟹·迪斯马斯克：掌心摇曳幽蓝积尸气冥火
      ctx.save();
      var fBob = Math.sin(t * 10) * r * 0.06;
      ctx.fillStyle = 'rgba(102, 224, 255, 0.78)';
      ctx.beginPath();
      ctx.moveTo(r * 0.62, r * 0.02);
      ctx.quadraticCurveTo(r * 0.74, -r * 0.38 + fBob, r * 0.86, r * 0.02);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff9cc';
      ctx.beginPath();
      ctx.arc(r * 0.74, -r * 0.06 + fBob * 0.5, r * 0.08, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    } else if (bossDef.id === 'leo') {
      // 狮子·艾欧里亚：右拳闪电光速拳跳跃电弧
      ctx.save();
      ctx.translate(-r * 0.84, r * 0.14);
      ctx.strokeStyle = '#fff8b8';
      ctx.lineWidth = Math.max(1.4, r * 0.048);
      for (var lb = 0; lb < 3; lb++) {
        var la = t * 14 + (lb * TWO_PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(la) * r * 0.12, Math.sin(la) * r * 0.12);
        ctx.lineTo(Math.cos(la + 0.35) * r * 0.3, Math.sin(la + 0.35) * r * 0.3);
        ctx.lineTo(Math.cos(la - 0.1) * r * 0.48, Math.sin(la - 0.1) * r * 0.48);
        ctx.stroke();
      }
      ctx.restore();
    } else if (bossDef.id === 'pisces') {
      // 双鱼·阿布罗狄：飘舞红玫瑰花瓣
      for (var rp = 0; rp < 5; rp++) {
        var ang = (time || 0) * 2.2 + (rp / 5) * TWO_PI;
        ctx.fillStyle = rp % 2 === 0 ? '#e62244' : '#ff6b88';
        ctx.beginPath();
        ctx.ellipse(Math.cos(ang) * r * 1.12, Math.sin(ang) * r * 0.72, r * 0.12, r * 0.07, ang, 0, TWO_PI);
        ctx.fill();
      }
    } else if (bossDef.id === 'virgo') {
      // 处女·沙加：缓缓旋转的神圣佛光法轮
      ctx.save();
      ctx.translate(0, -r * 0.46);
      ctx.rotate(t * 1.2);
      ctx.strokeStyle = 'rgba(255, 236, 130, 0.8)';
      ctx.lineWidth = Math.max(2, r * 0.068);
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.96 + pulse * 0.04), 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([4, 7]);
      ctx.strokeStyle = 'rgba(255, 248, 200, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.1, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (bossDef.id === 'scorpio') {
      // 天蝎·米罗：指尖脉动猩红毒针星芒
      ctx.save();
      ctx.translate(-r * 0.9, -r * 0.04);
      ctx.rotate(t * 4.5);
      ctx.fillStyle = (enemy && enemy.enraged) ? '#ff2448' : '#ff6b86';
      drawStarShape(ctx, 0, 0, 4, r * (0.24 + pulse * 0.05), r * 0.075);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      drawStarShape(ctx, 0, 0, 4, r * 0.11, r * 0.036);
      ctx.fill();
      ctx.restore();
    } else if (bossDef.id === 'sagittarius') {
      // 射手·艾俄洛斯：神箭星辉与疾风翼环
      ctx.save();
      ctx.fillStyle = '#fffce0';
      drawStarShape(ctx, r * 1.26, -r * 0.09, 4, r * (0.16 + pulse * 0.04), r * 0.052);
      ctx.fill();
      if (enemy && enemy.skillActiveTimer > 0) {
        ctx.strokeStyle = 'rgba(142, 240, 255, 0.78)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.36, -Math.PI * 0.7, -Math.PI * 0.15);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.36, Math.PI * 0.25, Math.PI * 0.8);
        ctx.stroke();
      }
      ctx.restore();
    } else if (bossDef.id === 'capricorn') {
      // 摩羯·修拉：圣剑 Excalibur 吞吐流光
      ctx.save();
      ctx.fillStyle = 'rgba(255, 246, 168, ' + (0.65 + pulse * 0.28).toFixed(2) + ')';
      drawStarShape(ctx, -r * 1.38, r * 0.2, 4, r * (0.2 + pulse * 0.05), r * 0.065);
      ctx.fill();
      if (enemy && enemy.skillActiveTimer > 0) {
        ctx.strokeStyle = '#ffe55c';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(-r * 0.7, r * 0.18, r * (0.58 + pulse * 0.12), Math.PI * 0.65, Math.PI * 1.35);
        ctx.stroke();
      }
      ctx.restore();
    } else if (bossDef.id === 'aquarius') {
      // 水瓶·卡妙：旋转冰霜六角法阵光晕
      ctx.save();
      ctx.translate(0, r * 0.04);
      ctx.rotate(t * 0.9);
      ctx.strokeStyle = 'rgba(116, 236, 255, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      var frR = r * (1.06 + pulse * 0.06);
      for (var fi = 0; fi < 6; fi++) {
        var fa = (fi / 6) * TWO_PI;
        if (fi === 0) ctx.moveTo(Math.cos(fa) * frR, Math.sin(fa) * frR);
        else ctx.lineTo(Math.cos(fa) * frR, Math.sin(fa) * frR);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // 通用 Boss 技能蓄力前摇预警环（适配全部 12 位黄金圣斗士）
    if (enemy && enemy.skillTelegraph > 0) {
      var tCol = bossDef.skill ? (bossDef.skill.telegraphColor || '#ffe159') : '#ffe159';
      var tR = r * (1.05 + enemy.skillTelegraph * 0.45);
      ctx.save();
      ctx.strokeStyle = tCol;
      ctx.globalAlpha = 0.45 + enemy.skillTelegraph * 0.48;
      ctx.lineWidth = 2.8;
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -(time || 0) * 32;
      ctx.beginPath();
      ctx.arc(0, 0, tR, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    if (enemy && enemy.skillActiveTimer > 0) {
      ctx.strokeStyle = bossDef.gemColor || '#ffe159';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.24 + pulse * 0.08), 0, TWO_PI);
      ctx.stroke();
    }
  }

  // ==================== 模块 5：地图背景、草地网格与圆润路径 ====================
  function drawBackgroundAndMap(ctx, layout, stage, state, time) {
    var palette = THEME_PALETTES[stage.theme] || THEME_PALETTES.meadow;
    var cs = layout.cellSize;

    var bgGrad = ctx.createLinearGradient(0, -16, 0, layout.canvasH + 16);
    bgGrad.addColorStop(0, palette.bgTop);
    bgGrad.addColorStop(1, palette.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(-18, -18, layout.canvasW + 36, layout.canvasH + 36);

    if (stage.theme === 'starlight') {
      // 星穹神殿：渐变星云雾团 + 星座连线 + 闪烁星辰
      var neb1 = ctx.createRadialGradient(layout.canvasW * 0.2, layout.canvasH * 0.22, 12, layout.canvasW * 0.2, layout.canvasH * 0.22, layout.canvasW * 0.36);
      neb1.addColorStop(0, 'rgba(130, 102, 255, 0.28)');
      neb1.addColorStop(1, 'rgba(70, 50, 160, 0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(-18, -18, layout.canvasW + 36, layout.canvasH + 36);
      var neb2 = ctx.createRadialGradient(layout.canvasW * 0.82, layout.canvasH * 0.78, 12, layout.canvasW * 0.82, layout.canvasH * 0.78, layout.canvasW * 0.34);
      neb2.addColorStop(0, 'rgba(76, 186, 255, 0.22)');
      neb2.addColorStop(1, 'rgba(40, 80, 180, 0)');
      ctx.fillStyle = neb2;
      ctx.fillRect(-18, -18, layout.canvasW + 36, layout.canvasH + 36);

      // 微弱星座连线
      ctx.strokeStyle = 'rgba(255, 232, 156, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var csL = 0; csL < 12; csL++) {
        var sx1 = (csL * 197) % layout.canvasW;
        var sy1 = (csL * 113) % layout.canvasH;
        var sx2 = ((csL + 1) * 197) % layout.canvasW;
        var sy2 = ((csL + 1) * 113) % layout.canvasH;
        if (Math.hypot(sx2 - sx1, sy2 - sy1) < 280) {
          ctx.moveTo(sx1, sy1); ctx.lineTo(sx2, sy2);
        }
      }
      ctx.stroke();

      for (var st = 0; st < 32; st++) {
        var sx = ((st * 197) % layout.canvasW);
        var sy = ((st * 113) % layout.canvasH);
        var tw = 0.35 + 0.55 * Math.abs(Math.sin((time || 0) * 1.6 + st));
        ctx.fillStyle = 'rgba(255, 243, 186, ' + tw.toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(sx, sy, (st % 3) * 0.8 + 1, 0, TWO_PI);
        ctx.fill();
      }
    } else if (stage.theme === 'sandstone') {
      // 黄金砂岩：飘浮暖金光尘
      for (var dm = 0; dm < 18; dm++) {
        var dmx = ((dm * 163 + (time || 0) * (10 + (dm % 5) * 3)) % layout.canvasW);
        var dmy = ((dm * 97 + Math.sin((time || 0) * 0.8 + dm) * 14) % layout.canvasH);
        ctx.fillStyle = 'rgba(255, 232, 152, ' + (0.22 + 0.18 * Math.sin((time || 0) * 2 + dm)).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(dmx, dmy, 1.8 + (dm % 3) * 0.7, 0, TWO_PI);
        ctx.fill();
      }
    } else {
      // 晨曦草坪：斜洒暖金晨光光束
      ctx.save();
      ctx.fillStyle = 'rgba(255, 252, 212, 0.11)';
      for (var sun = 0; sun < 3; sun++) {
        var sunX = layout.canvasW * (0.12 + sun * 0.32);
        ctx.beginPath();
        ctx.moveTo(sunX, -20);
        ctx.lineTo(sunX + 95, -20);
        ctx.lineTo(sunX - 85, layout.canvasH + 20);
        ctx.lineTo(sunX - 180, layout.canvasH + 20);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    var pad = Math.max(6, cs * 0.1);
    ctx.fillStyle = 'rgba(42, 26, 8, 0.24)';
    fillRoundRect(ctx, layout.offsetX - pad, layout.offsetY - pad + 5, layout.boardW + pad * 2, layout.boardH + pad * 2, 18);
    ctx.fill();
    ctx.fillStyle = stage.theme === 'starlight' ? '#463f8c' : (stage.theme === 'sandstone' ? '#f5dca8' : '#fff5d8');
    fillRoundRect(ctx, layout.offsetX - pad, layout.offsetY - pad, layout.boardW + pad * 2, layout.boardH + pad * 2, 18);
    ctx.fill();
    ctx.strokeStyle = stage.theme === 'starlight' ? 'rgba(255, 224, 128, 0.48)' : 'rgba(168, 122, 42, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.save();
    fillRoundRect(ctx, layout.offsetX, layout.offsetY, layout.boardW, layout.boardH, 13);
    ctx.clip();

    for (var r = 0; r < layout.rows; r++) {
      for (var c = 0; c < layout.cols; c++) {
        var tx = layout.offsetX + c * cs;
        var ty = layout.offsetY + r * cs;
        ctx.fillStyle = ((r + c) % 2 === 0) ? palette.tileA : palette.tileB;
        ctx.fillRect(tx, ty, cs + 0.5, cs + 0.5);

        var seed = (c * 31 + r * 17) % 13;
        var isRoad = Boolean(stage.roadMap && stage.roadMap[c + ',' + r] != null);
        if (!isRoad) {
          if (stage.theme === 'meadow') {
            if (seed === 0 || seed === 5) {
              // 精致草丛叶簇
              ctx.strokeStyle = 'rgba(54, 130, 42, 0.45)';
              ctx.lineWidth = 1.4;
              ctx.lineCap = 'round';
              var gx = tx + cs * (seed === 0 ? 0.22 : 0.78);
              var gy = ty + cs * (seed === 0 ? 0.78 : 0.26);
              ctx.beginPath();
              ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 6);
              ctx.moveTo(gx, gy); ctx.lineTo(gx + 1, gy - 7);
              ctx.moveTo(gx, gy); ctx.lineTo(gx + 4, gy - 5);
              ctx.stroke();
            } else if (seed === 3) {
              // 迷你粉白小雏菊
              var fx = tx + cs * 0.26, fy = ty + cs * 0.74;
              ctx.fillStyle = (c + r) % 2 === 0 ? '#fff9e6' : '#ffd2e4';
              ctx.beginPath();
              ctx.arc(fx - 2.6, fy, 2.2, 0, TWO_PI);
              ctx.arc(fx + 2.6, fy, 2.2, 0, TWO_PI);
              ctx.arc(fx, fy - 2.6, 2.2, 0, TWO_PI);
              ctx.arc(fx, fy + 2.6, 2.2, 0, TWO_PI);
              ctx.fill();
              ctx.fillStyle = '#ffd54f';
              ctx.beginPath(); ctx.arc(fx, fy, 1.8, 0, TWO_PI); ctx.fill();
            }
          } else if (stage.theme === 'sandstone') {
            if (seed === 0 || seed === 6) {
              // 砂岩方砖内嵌刻纹与细微裂纹
              ctx.strokeStyle = 'rgba(156, 108, 42, 0.24)';
              ctx.lineWidth = 1;
              ctx.strokeRect(tx + cs * 0.14, ty + cs * 0.14, cs * 0.72, cs * 0.72);
            } else if (seed === 4) {
              ctx.strokeStyle = 'rgba(128, 86, 32, 0.26)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(tx + cs * 0.18, ty + cs * 0.72);
              ctx.lineTo(tx + cs * 0.34, ty + cs * 0.64);
              ctx.lineTo(tx + cs * 0.44, ty + cs * 0.78);
              ctx.stroke();
            }
          } else {
            // 星穹神殿：嵌金大理石四角星纹菱标
            if (seed === 0 || seed === 7) {
              ctx.fillStyle = 'rgba(255, 224, 128, 0.32)';
              drawStarShape(ctx, tx + cs * 0.24, ty + cs * 0.24, 4, Math.max(3, cs * 0.065), Math.max(1.2, cs * 0.025));
              ctx.fill();
            }
          }
        }
      }
    }

    ctx.strokeStyle = palette.tileLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var c2 = 1; c2 < layout.cols; c2++) {
      var lx = layout.offsetX + c2 * cs;
      ctx.moveTo(lx, layout.offsetY);
      ctx.lineTo(lx, layout.offsetY + layout.boardH);
    }
    for (var r2 = 1; r2 < layout.rows; r2++) {
      var ly = layout.offsetY + r2 * cs;
      ctx.moveTo(layout.offsetX, ly);
      ctx.lineTo(layout.offsetX + layout.boardW, ly);
    }
    ctx.stroke();

    var wps = stage.waypoints || [];
    if (wps.length >= 2) {
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      var tracePath = function () {
        ctx.beginPath();
        for (var i = 0; i < wps.length; i++) {
          var p = gridToWorld(layout, wps[i][0], wps[i][1]);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
      };

      // 路缘立体投影
      ctx.save();
      ctx.translate(0, 3);
      tracePath();
      ctx.strokeStyle = 'rgba(32, 18, 6, 0.2)';
      ctx.lineWidth = cs * 0.86;
      ctx.stroke();
      ctx.restore();

      tracePath();
      ctx.strokeStyle = palette.roadBorder;
      ctx.lineWidth = cs * 0.84;
      ctx.stroke();

      tracePath();
      ctx.strokeStyle = palette.roadFill;
      ctx.lineWidth = cs * 0.72;
      ctx.stroke();

      // 路面装饰鹅卵石 / 砖缝点缀
      ctx.save();
      tracePath();
      ctx.strokeStyle = stage.theme === 'starlight' ? 'rgba(255, 224, 128, 0.28)' : 'rgba(255, 248, 224, 0.28)';
      ctx.lineWidth = cs * 0.56;
      ctx.setLineDash([2, cs * 0.38]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      tracePath();
      ctx.strokeStyle = palette.roadDash;
      ctx.lineWidth = Math.max(2, cs * 0.055);
      ctx.setLineDash([cs * 0.16, cs * 0.24]);
      ctx.lineDashOffset = -(time || 0) * cs * 0.45;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (stage.startCell) {
      var sp = gridToWorld(layout, stage.startCell.col, stage.startCell.row);
      var gateR = cs * 0.36;
      // 主题专属传送门外石柱拱环
      ctx.fillStyle = stage.theme === 'starlight' ? '#5d4ec4' : (stage.theme === 'sandstone' ? '#d4a359' : '#f2ead6');
      ctx.strokeStyle = stage.theme === 'starlight' ? '#ffe082' : '#9c6e2c';
      ctx.lineWidth = 1.6;
      fillRoundRect(ctx, sp.x - gateR * 1.18, sp.y - gateR * 0.92, gateR * 0.3, gateR * 1.5, 4); ctx.fill(); ctx.stroke();
      fillRoundRect(ctx, sp.x + gateR * 0.88, sp.y - gateR * 0.92, gateR * 0.3, gateR * 1.5, 4); ctx.fill(); ctx.stroke();

      var gateG = ctx.createRadialGradient(sp.x, sp.y, 2, sp.x, sp.y, gateR);
      if (stage.theme === 'starlight') {
        gateG.addColorStop(0, '#f0f7ff');
        gateG.addColorStop(0.5, '#6e8cff');
        gateG.addColorStop(1, '#2b1b75');
      } else {
        gateG.addColorStop(0, '#fff7bd');
        gateG.addColorStop(0.55, '#ff8e3c');
        gateG.addColorStop(1, '#a82314');
      }
      ctx.fillStyle = gateG;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, gateR, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = stage.theme === 'starlight' ? '#9ceeff' : '#ffd54f';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate((time || 0) * 1.4);
      ctx.strokeStyle = 'rgba(255, 250, 212, 0.88)';
      ctx.lineWidth = 1.7;
      drawStarShape(ctx, 0, 0, 4, gateR * 0.72, gateR * 0.28);
      ctx.stroke();
      ctx.restore();
    }

    if (state && state.selectedCell) {
      var sc = state.selectedCell;
      var sx2 = layout.offsetX + sc.col * cs;
      var sy2 = layout.offsetY + sc.row * cs;
      ctx.fillStyle = 'rgba(255, 245, 168, 0.28)';
      fillRoundRect(ctx, sx2 + 3, sy2 + 3, cs - 6, cs - 6, 10);
      ctx.fill();
      ctx.strokeStyle = '#fff3a1';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    ctx.restore();
  }

  // ==================== 模块 6：可击碎场景障碍物与集火红准星 ====================
  function drawObstacle(ctx, layout, obs, time, isFocused) {
    if (!obs || obs.hp <= 0) return;
    var p = gridToWorld(layout, obs.col, obs.row);
    var cs = layout.cellSize;
    var cfg = global.NaiwaDefenseConfig;
    var obsRadiusNorm = obs.radius != null
      ? obs.radius
      : ((cfg && cfg.getObstacleConfig) ? cfg.getObstacleConfig(obs.type).radius : 0.36);
    var r = cs * obsRadiusNorm;
    var hitShake = obs.hitFlash > 0 ? Math.sin(obs.hitFlash * 55) * 3.5 : 0;

    ctx.save();
    ctx.translate(p.x + hitShake, p.y);

    ctx.fillStyle = 'rgba(42, 28, 10, 0.26)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.84, r * 0.92, r * 0.28, 0, 0, TWO_PI);
    ctx.fill();

    switch (obs.type) {
      case 'biscuit': {
        // ===== F-01 黄油小饼干：立体烘焙厚度侧边 + 焦香圆角高光 + 凹陷气孔投影 =====
        // 底部烘焙焦糖厚边
        ctx.fillStyle = '#a86414';
        ctx.strokeStyle = '#6e3d08';
        ctx.lineWidth = 1.6;
        fillRoundRect(ctx, -r * 0.86, -r * 0.36, r * 1.72, r * 1.12, r * 0.32);
        ctx.fill(); ctx.stroke();

        // 上层酥脆黄油饼面
        var bg = ctx.createRadialGradient(-r * 0.28, -r * 0.26, r * 0.1, 0, r * 0.04, r * 1.18);
        bg.addColorStop(0, '#fff3c4');
        bg.addColorStop(0.55, '#ffd978');
        bg.addColorStop(1, '#d9912b');
        ctx.fillStyle = bg;
        ctx.strokeStyle = '#874c0c';
        ctx.lineWidth = 1.6;
        fillRoundRect(ctx, -r * 0.84, -r * 0.56, r * 1.68, r * 1.12, r * 0.32);
        ctx.fill(); ctx.stroke();

        // 内圈虚线压花边
        ctx.strokeStyle = 'rgba(166, 98, 18, 0.38)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        fillRoundRect(ctx, -r * 0.66, -r * 0.4, r * 1.32, r * 0.8, r * 0.22);
        ctx.stroke();
        ctx.setLineDash([]);

        // 顶部柔和烤酥高光带
        ctx.fillStyle = 'rgba(255, 253, 232, 0.56)';
        fillRoundRect(ctx, -r * 0.56, -r * 0.46, r * 0.72, r * 0.16, r * 0.08);
        ctx.fill();

        // 6 个立体凹陷烘焙气孔（暗顶弧 + 亮底边）
        var dots = [[-0.4, -0.14], [0, -0.18], [0.4, -0.14], [-0.3, 0.2], [0.08, 0.22], [0.42, 0.18]];
        for (var i = 0; i < dots.length; i++) {
          var dx = dots[i][0] * r, dy = dots[i][1] * r;
          ctx.fillStyle = '#8f520e';
          ctx.beginPath(); ctx.arc(dx, dy, r * 0.088, 0, TWO_PI); ctx.fill();
          ctx.strokeStyle = 'rgba(255, 240, 178, 0.7)';
          ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.arc(dx, dy, r * 0.088, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
        }
        break;
      }

      case 'cheese': {
        // ===== F-02 黄金奶酪堆：3D 切角三角斜面 + 深浅孔洞阴影 + 油润软陶高光 =====
        // 顶面奶香斜切面
        var chTop = ctx.createLinearGradient(-r * 0.86, -r * 0.68, r * 0.82, 0);
        chTop.addColorStop(0, '#fff5a8');
        chTop.addColorStop(1, '#ffe052');
        ctx.fillStyle = chTop;
        ctx.strokeStyle = '#a8690a';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(-r * 0.88, -r * 0.12);
        ctx.lineTo(r * 0.36, -r * 0.68);
        ctx.lineTo(r * 0.9, -r * 0.1);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 前侧厚切金黄奶酪壁
        var chSide = ctx.createLinearGradient(-r * 0.88, -r * 0.1, r * 0.9, r * 0.68);
        chSide.addColorStop(0, '#ffdf4d');
        chSide.addColorStop(0.55, '#f2b824');
        chSide.addColorStop(1, '#cc840e');
        ctx.fillStyle = chSide;
        ctx.beginPath();
        ctx.moveTo(-r * 0.88, -r * 0.12);
        ctx.lineTo(r * 0.9, -r * 0.1);
        ctx.lineTo(r * 0.9, r * 0.56);
        ctx.quadraticCurveTo(0, r * 0.72, -r * 0.88, r * 0.56);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 顶面油润高光条
        ctx.fillStyle = 'rgba(255, 255, 232, 0.58)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.14, -r * 0.34, r * 0.28, r * 0.08, -0.35, 0, TWO_PI);
        ctx.fill();

        // 5 个立体深浅瑞式奶酪圆洞
        var holes = [
          [-0.44, 0.22, 0.19], [0.16, 0.14, 0.16], [0.58, 0.32, 0.12],
          [-0.08, 0.44, 0.125], [0.24, -0.32, 0.11]
        ];
        for (var h = 0; h < holes.length; h++) {
          var hx = holes[h][0] * r, hy = holes[h][1] * r, hr = holes[h][2] * r;
          ctx.fillStyle = '#c47b0e';
          ctx.beginPath(); ctx.ellipse(hx, hy, hr, h === 4 ? hr * 0.56 : hr * 0.84, 0, 0, TWO_PI); ctx.fill();
          ctx.fillStyle = '#e89d1c';
          ctx.beginPath(); ctx.ellipse(hx + hr * 0.14, hy + hr * 0.16, hr * 0.7, h === 4 ? hr * 0.36 : hr * 0.58, 0, 0, TWO_PI); ctx.fill();
          ctx.strokeStyle = 'rgba(255, 245, 168, 0.65)';
          ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.arc(hx, hy, hr * 0.85, Math.PI * 0.18, Math.PI * 0.82); ctx.stroke();
        }
        break;
      }

      case 'pine': {
        // ===== F-03 奶油小松树：木纹树干 + 双层松针齿轮廓 + 厚涂融化奶油雪顶 + 彩糖珠 =====
        // 锥形木纹树干
        var trG = ctx.createLinearGradient(-r * 0.24, r * 0.28, r * 0.24, r * 0.82);
        trG.addColorStop(0, '#a86934');
        trG.addColorStop(1, '#633716');
        ctx.fillStyle = trG;
        ctx.strokeStyle = '#47250c';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-r * 0.16, r * 0.32);
        ctx.lineTo(r * 0.16, r * 0.32);
        ctx.lineTo(r * 0.26, r * 0.8);
        ctx.quadraticCurveTo(0, r * 0.86, -r * 0.26, r * 0.8);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 下层锯齿松针冠
        var p1G = ctx.createLinearGradient(0, -r * 0.1, 0, r * 0.56);
        p1G.addColorStop(0, '#5ec454');
        p1G.addColorStop(1, '#2d7a2c');
        ctx.fillStyle = p1G;
        ctx.strokeStyle = '#1f591f';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.24);
        ctx.lineTo(r * 0.84, r * 0.36);
        ctx.quadraticCurveTo(r * 0.5, r * 0.54, r * 0.28, r * 0.42);
        ctx.quadraticCurveTo(0, r * 0.62, -r * 0.28, r * 0.42);
        ctx.quadraticCurveTo(-r * 0.5, r * 0.54, -r * 0.84, r * 0.36);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 上层明亮松针冠
        var p2G = ctx.createLinearGradient(0, -r * 0.66, 0, r * 0.18);
        p2G.addColorStop(0, '#85e06b');
        p2G.addColorStop(1, '#3d9938');
        ctx.fillStyle = p2G;
        ctx.strokeStyle = '#246622';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.72);
        ctx.lineTo(r * 0.68, r * 0.04);
        ctx.quadraticCurveTo(r * 0.36, r * 0.2, r * 0.18, r * 0.1);
        ctx.quadraticCurveTo(0, r * 0.26, -r * 0.18, r * 0.1);
        ctx.quadraticCurveTo(-r * 0.36, r * 0.2, -r * 0.68, r * 0.04);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 厚涂融化奶油雪顶
        var crG = ctx.createRadialGradient(-r * 0.14, -r * 0.58, 2, 0, -r * 0.42, r * 0.56);
        crG.addColorStop(0, '#ffffff');
        crG.addColorStop(0.7, '#fff6e3');
        crG.addColorStop(1, '#e6d3b8');
        ctx.fillStyle = crG;
        ctx.strokeStyle = 'rgba(186, 156, 118, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.84);
        ctx.bezierCurveTo(r * 0.34, -r * 0.68, r * 0.52, -r * 0.36, r * 0.36, -r * 0.24);
        ctx.quadraticCurveTo(r * 0.22, -r * 0.12, r * 0.12, -r * 0.3);
        ctx.quadraticCurveTo(0, -r * 0.14, -r * 0.12, -r * 0.3);
        ctx.quadraticCurveTo(-r * 0.22, -r * 0.12, -r * 0.36, -r * 0.24);
        ctx.bezierCurveTo(-r * 0.52, -r * 0.36, -r * 0.34, -r * 0.68, 0, -r * 0.84);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 彩色糖珠点缀
        var pearls = [
          [-0.22, -0.44, '#ff7ca8'], [0.18, -0.46, '#ffe052'], [0.02, -0.62, '#6ed8ff'],
          [-0.38, 0.22, '#ffe052'], [0.36, 0.24, '#ff7ca8'], [0.02, 0.28, '#9cf5ff']
        ];
        for (var pr = 0; pr < pearls.length; pr++) {
          ctx.fillStyle = pearls[pr][2];
          ctx.beginPath(); ctx.arc(pearls[pr][0] * r, pearls[pr][1] * r, r * 0.068, 0, TWO_PI); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.beginPath(); ctx.arc(pearls[pr][0] * r - r * 0.02, pearls[pr][1] * r - r * 0.02, r * 0.024, 0, TWO_PI); ctx.fill();
        }
        break;
      }

      case 'chest': {
        // ===== F-04 巨型珍珠宝箱：弧顶木箱金属包角 + 浮雕金带锁扣 + 闪耀珍珠与金星 =====
        // 下半箱体
        var boxG = ctx.createLinearGradient(-r * 0.88, -r * 0.1, r * 0.88, r * 0.72);
        boxG.addColorStop(0, '#c77a32');
        boxG.addColorStop(0.55, '#99541a');
        boxG.addColorStop(1, '#61300b');
        ctx.fillStyle = boxG;
        ctx.strokeStyle = '#4f2606';
        ctx.lineWidth = 1.8;
        fillRoundRect(ctx, -r * 0.86, -r * 0.06, r * 1.72, r * 0.82, r * 0.18);
        ctx.fill(); ctx.stroke();

        // 弧顶箱盖
        var lidG = ctx.createLinearGradient(-r * 0.86, -r * 0.72, r * 0.86, 0);
        lidG.addColorStop(0, '#e39644');
        lidG.addColorStop(0.5, '#b56621');
        lidG.addColorStop(1, '#75390c');
        ctx.fillStyle = lidG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.88, -r * 0.02);
        ctx.bezierCurveTo(-r * 0.86, -r * 0.74, r * 0.86, -r * 0.74, r * 0.88, -r * 0.02);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 木板横缝
        ctx.strokeStyle = 'rgba(72, 32, 6, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.82, r * 0.34); ctx.lineTo(r * 0.82, r * 0.34);
        ctx.moveTo(-r * 0.72, -r * 0.34); ctx.lineTo(r * 0.72, -r * 0.34);
        ctx.stroke();

        // 黄金包边竖带与腰带
        var bandG = makeGoldMetalGrad(ctx, -r * 0.9, -r * 0.5, r * 0.9, r * 0.6);
        ctx.fillStyle = bandG;
        ctx.strokeStyle = '#7d4706';
        ctx.lineWidth = 1.3;
        fillRoundRect(ctx, -r * 0.66, -r * 0.46, r * 0.18, r * 1.18, r * 0.05); ctx.fill(); ctx.stroke();
        fillRoundRect(ctx, r * 0.48, -r * 0.46, r * 0.18, r * 1.18, r * 0.05); ctx.fill(); ctx.stroke();
        fillRoundRect(ctx, -r * 0.9, -r * 0.1, r * 1.8, r * 0.2, r * 0.06); ctx.fill(); ctx.stroke();

        // 浮雕中央黄金锁扣与珍珠镶嵌
        ctx.fillStyle = bandG;
        fillRoundRect(ctx, -r * 0.22, -r * 0.2, r * 0.44, r * 0.48, r * 0.1);
        ctx.fill(); ctx.stroke();
        var prlG = ctx.createRadialGradient(-r * 0.04, -r * 0.02, 1, 0, r * 0.04, r * 0.13);
        prlG.addColorStop(0, '#ffffff');
        prlG.addColorStop(0.65, '#ffe8f2');
        prlG.addColorStop(1, '#d6adc2');
        ctx.fillStyle = prlG;
        ctx.beginPath(); ctx.arc(0, r * 0.04, r * 0.125, 0, TWO_PI); ctx.fill();

        // 闪耀双金星高光
        var spk = 0.62 + 0.38 * Math.sin((time || 0) * 5.2);
        ctx.fillStyle = 'rgba(255, 250, 184, ' + spk.toFixed(2) + ')';
        drawStarShape(ctx, r * 0.6, -r * 0.54, 4, r * 0.24, r * 0.085); ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 232, ' + (1.1 - spk * 0.5).toFixed(2) + ')';
        drawStarShape(ctx, -r * 0.58, -r * 0.42, 4, r * 0.14, r * 0.05); ctx.fill();
        break;
      }
    }

    if (obs.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255, 252, 235, ' + Math.min(0.42, obs.hitFlash * 2.4).toFixed(2) + ')';
      if (obs.type === 'pine') {
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.82); ctx.lineTo(r * 0.84, r * 0.44); ctx.lineTo(-r * 0.84, r * 0.44);
        ctx.closePath(); ctx.fill();
      } else if (obs.type === 'cheese') {
        ctx.beginPath();
        ctx.moveTo(-r * 0.88, -r * 0.12);
        ctx.lineTo(r * 0.36, -r * 0.68);
        ctx.lineTo(r * 0.9, -r * 0.1);
        ctx.lineTo(r * 0.9, r * 0.56);
        ctx.quadraticCurveTo(0, r * 0.72, -r * 0.88, r * 0.56);
        ctx.closePath(); ctx.fill();
      } else if (obs.type === 'chest') {
        ctx.beginPath();
        ctx.moveTo(-r * 0.88, -r * 0.02);
        ctx.bezierCurveTo(-r * 0.86, -r * 0.74, r * 0.86, -r * 0.74, r * 0.88, -r * 0.02);
        ctx.lineTo(r * 0.86, r * 0.74);
        ctx.quadraticCurveTo(0, r * 0.78, -r * 0.86, r * 0.74);
        ctx.closePath(); ctx.fill();
      } else {
        fillRoundRect(ctx, -r * 0.86, -r * 0.56, r * 1.72, r * 1.32, r * 0.32);
        ctx.fill();
      }
    }

    if (obs.hp < obs.maxHp || isFocused) {
      drawMiniHpBar(ctx, 0, -r * 1.04, cs * 0.68, 6, obs.hp / obs.maxHp, 0, '#ffae33');
    }

    if (isFocused) {
      drawFocusReticle(ctx, 0, 0, cs * 0.44, time);
    }

    ctx.restore();
  }

  function drawFocusReticle(ctx, x, y, r, time) {
    var pulse = 1 + 0.08 * Math.sin((time || 0) * 8);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pulse, pulse);
    ctx.strokeStyle = '#ff3b30';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TWO_PI);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-r * 1.25, 0); ctx.lineTo(-r * 0.68, 0);
    ctx.moveTo(r * 0.68, 0); ctx.lineTo(r * 1.25, 0);
    ctx.moveTo(0, -r * 1.25); ctx.lineTo(0, -r * 0.68);
    ctx.moveTo(0, r * 0.68); ctx.lineTo(0, r * 1.25);
    ctx.stroke();

    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.28);
    ctx.lineTo(-6, -r * 1.52);
    ctx.lineTo(6, -r * 1.52);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ==================== 模块 7：炮塔与盲盒手办头像绘制 ====================
  function drawTower(ctx, layout, tower, time, isSelected) {
    var p = gridToWorld(layout, tower.col, tower.row);
    var cs = layout.cellSize;
    var level = tower.level || 1;
    var r = cs * (0.31 + (level - 1) * 0.024);
    var cfg = global.NaiwaDefenseConfig;
    var def = cfg && cfg.TOWERS && cfg.TOWERS[tower.type];
    var lvCfg = cfg && cfg.getTowerLevelConfig ? cfg.getTowerLevelConfig(tower.type, level) : null;

    if (isSelected && lvCfg) {
      var rangePx = lvCfg.range * cs;
      var nextLvCfg = def && def.levels && def.levels[level];
      ctx.save();
      if (nextLvCfg && nextLvCfg.range > lvCfg.range + 0.01) {
        ctx.strokeStyle = 'rgba(255, 224, 96, 0.52)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, nextLvCfg.range * cs, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = 'rgba(255, 244, 170, 0.16)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, rangePx, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 232, 118, 0.88)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    if (tower.type === 'virgo' && lvCfg && lvCfg.auraRange) {
      var auraPx = lvCfg.auraRange * cs;
      var auraPulse = 0.22 + 0.12 * Math.sin((time || 0) * 3.2);
      ctx.save();
      ctx.fillStyle = 'rgba(255, 240, 168, ' + (auraPulse * 0.24).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, auraPx, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 224, 110, ' + (auraPulse + 0.18).toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -(time || 0) * 18;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);

    // 盲盒立体双层圆柱手办台座（带对应星座符号）
    if (level >= 3) {
      ctx.strokeStyle = 'rgba(255, 224, 96, 0.8)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, cs * 0.27, cs * 0.48, cs * 0.22, 0, 0, TWO_PI);
      ctx.stroke();
    }
    drawFigurinePedestal(ctx, 0, cs * 0.24, cs * 0.41, cs * 0.2, level, def ? def.symbol : '', false);

    // 攻击弹跳与柔和呼吸
    var bounce = tower.attackAnim > 0 ? Math.sin(tower.attackAnim * Math.PI) : 0;
    var bob = Math.sin((time || 0) * 3.2 + tower.col + tower.row) * 1.4;
    ctx.translate(0, -cs * 0.04 + bob);
    ctx.scale(1 + bounce * 0.09, 1 - bounce * 0.07);

    if (tower.chilledTimer > 0) {
      ctx.strokeStyle = 'rgba(116, 232, 255, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, cs * 0.43, 0, TWO_PI);
      ctx.stroke();
    }

    // 绘制离屏高清手办精灵
    var sp = getCachedSprite('zodiac_' + tower.type, function (sctx, cx, cy, sr) {
      paintZodiacFigureBase(sctx, cx, cy, sr, tower.type);
    });
    if (sp) {
      var drawSize = (SPRITE_SIZE / SPRITE_REF_R) * r;
      ctx.drawImage(sp, -drawSize * 0.5, -drawSize * 0.54, drawSize, drawSize);
    } else {
      paintZodiacFigureBase(ctx, 0, 0, r, tower.type);
    }

    // 叠加动态武器/双鱼/圣光
    drawTowerDynamicOverlay(ctx, tower.type, r, level, tower.angle || 0, tower.attackAnim || 0, time);

    ctx.restore();

    // 等级金星徽章（置于台座底缘下方，避开正面星座铭牌）
    var starY = p.y + cs * 0.455;
    for (var s = 0; s < level; s++) {
      var sx = p.x + (s - (level - 1) * 0.5) * 9.5;
      ctx.fillStyle = '#ffe04d';
      ctx.strokeStyle = '#8f5205';
      ctx.lineWidth = 1.2;
      drawStarShape(ctx, sx, starY, 5, 4.3, 2.0);
      ctx.fill();
      ctx.stroke();
    }

    if (tower.hasteBonus > 0) {
      ctx.fillStyle = '#7dff6b';
      ctx.beginPath();
      ctx.moveTo(p.x + cs * 0.34, p.y - cs * 0.34);
      ctx.lineTo(p.x + cs * 0.42, p.y - cs * 0.22);
      ctx.lineTo(p.x + cs * 0.26, p.y - cs * 0.22);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 供选塔轮盘与图鉴直接渲染高清星座手办缩略图
  function drawTowerIcon(ctx, towerId, cx, cy, radius, time) {
    var cfg = global.NaiwaDefenseConfig;
    var def = cfg && cfg.TOWERS && cfg.TOWERS[towerId];
    ctx.save();
    ctx.translate(cx, cy + radius * 0.08);
    var r = radius * 0.64;
    drawFigurinePedestal(ctx, 0, r * 0.88, r * 0.84, r * 0.34, 1, def ? def.symbol : '', false);
    var sp = getCachedSprite('zodiac_' + towerId, function (sctx, sx, sy, sr) {
      paintZodiacFigureBase(sctx, sx, sy, sr, towerId);
    });
    if (sp) {
      var drawSize = (SPRITE_SIZE / SPRITE_REF_R) * r;
      ctx.drawImage(sp, -drawSize * 0.5, -drawSize * 0.54, drawSize, drawSize);
    } else {
      paintZodiacFigureBase(ctx, 0, 0, r, towerId);
    }
    drawTowerDynamicOverlay(ctx, towerId, r, 1, -0.32, 0, time || 0);
    ctx.restore();
  }

  // 供图鉴直接渲染高清黄金圣斗士手办缩略图
  function drawBossIcon(ctx, bossId, cx, cy, radius, time) {
    var cfg = global.NaiwaDefenseConfig;
    var def = cfg && cfg.BOSSES && cfg.BOSSES[bossId];
    ctx.save();
    ctx.translate(cx, cy + radius * 0.1);
    var r = radius * 0.62;
    drawFigurinePedestal(ctx, 0, r * 0.88, r * 0.88, r * 0.34, 3, def ? def.symbol : '', true);
    drawGoldSaintBody(ctx, 0, 0, r, def || { id: bossId }, null, time || 0);
    drawBossDynamicOverlay(ctx, def || { id: bossId }, r, null, time || 0);
    ctx.restore();
  }

  // ==================== 模块 8：小怪与 12 黄金圣斗士 Boss ====================
  function drawEnemy(ctx, layout, enemy, time, isFocused) {
    if (!enemy || enemy.hp <= 0) return;
    var cs = layout.cellSize;
    var x = layout.offsetX + enemy.x * cs;
    var y = layout.offsetY + enemy.y * cs;
    var bob = Math.sin((time || 0) * 8.5 + (enemy.animSeed || 0)) * (enemy.isBoss ? 2.4 : 2.0);
    var cfg = global.NaiwaDefenseConfig;

    ctx.save();
    ctx.translate(x, y + bob);

    var r;
    if (enemy.isBoss) {
      var bossDef = (cfg && cfg.BOSSES && cfg.BOSSES[enemy.type]) || { id: enemy.type, name: enemy.name || '黄金圣斗士', radius: 0.44 };
      r = cs * (bossDef.radius || 0.44) * 0.96;

      // 脚下黄金圣殿光环与立体金台影
      ctx.fillStyle = 'rgba(255, 214, 74, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.9, r * 1.12, r * 0.36, 0, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.78)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      drawGoldSaintBody(ctx, 0, 0, r, bossDef, enemy, time);
      drawBossDynamicOverlay(ctx, bossDef, r, enemy, time);
    } else {
      var eDef = (cfg && cfg.ENEMIES && cfg.ENEMIES[enemy.type]) || { radius: 0.27, color: '#8fd968', accentColor: '#4c9430' };
      r = cs * (eDef.radius || 0.27);
      drawRegularMinion(ctx, enemy, eDef, r, time);
    }

    if (enemy.healTelegraph > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 232, 118, ' + (0.42 + enemy.healTelegraph * 0.5).toFixed(2) + ')';
      ctx.fillStyle = 'rgba(152, 255, 138, ' + (0.08 + enemy.healTelegraph * 0.14).toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.05 + enemy.healTelegraph * 0.55), 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    if (enemy.slowTimer > 0) {
      ctx.fillStyle = 'rgba(116, 224, 255, 0.32)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.04, 0, TWO_PI);
      ctx.fill();
    }
    if (enemy.poisonTimer > 0) {
      var py = -r * 0.4 - ((time * 28) % (r * 0.8));
      ctx.fillStyle = '#c56bff';
      ctx.beginPath();
      ctx.arc(-r * 0.35, py, 3.2, 0, TWO_PI);
      ctx.arc(r * 0.3, py * 0.7, 2.6, 0, TWO_PI);
      ctx.fill();
    }
    if (enemy.shield > 0) {
      // 水晶墙六边形结晶护盾网罩
      ctx.save();
      ctx.fillStyle = 'rgba(128, 244, 255, 0.16)';
      ctx.strokeStyle = 'rgba(150, 248, 255, 0.94)';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      var hexR = r * 1.28;
      for (var hx = 0; hx < 6; hx++) {
        var ha = (hx / 6) * TWO_PI + (time || 0) * 0.65;
        var hpx = Math.cos(ha) * hexR;
        var hpy = Math.sin(ha) * hexR;
        if (hx === 0) ctx.moveTo(hpx, hpy);
        else ctx.lineTo(hpx, hpy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, hexR * 0.8, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }
    if (enemy.enraged) {
      ctx.strokeStyle = 'rgba(255, 56, 86, 0.9)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.18, 0, TWO_PI);
      ctx.stroke();
    }
    if (enemy.stunTimer > 0) {
      for (var st = 0; st < 3; st++) {
        var sa = (time || 0) * 6 + (st * TWO_PI) / 3;
        ctx.fillStyle = '#ffe55c';
        drawStarShape(ctx, Math.cos(sa) * r * 0.55, -r * 1.15 + Math.sin(sa) * 4, 4, 4.5, 2);
        ctx.fill();
      }
    }

    if (enemy.hitFlash > 0 && !enemy.isBoss) {
      var minArmored = !enemy.isBoss && enemy.armor >= 0.2;
      ctx.fillStyle = minArmored
        ? ('rgba(255, 240, 170, ' + Math.min(0.68, enemy.hitFlash * 4.5).toFixed(2) + ')')
        : ('rgba(255, 252, 235, ' + Math.min(0.62, enemy.hitFlash * 4.0).toFixed(2) + ')');
      ctx.beginPath();
      ctx.ellipse(0, r * 0.02, r * 0.96, r * 0.84, 0, 0, TWO_PI);
      ctx.fill();
      if (minArmored) {
        ctx.strokeStyle = 'rgba(255, 224, 96, ' + Math.min(0.85, enemy.hitFlash * 5.2).toFixed(2) + ')';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }

    var barW = enemy.isBoss ? cs * 0.94 : cs * 0.56;
    var barH = enemy.isBoss ? 7 : 5;
    var barY = enemy.isBoss ? ((enemy.type === 'scorpio' || enemy.type === 'capricorn' || enemy.type === 'pisces') ? (-r * 1.6) : (-r * 1.48)) : ((enemy.type === 'slime_grunt' || enemy.type === 'guard_golem' || enemy.type === 'twin_imp' || enemy.type === 'healer_moth') ? (-r * 1.54) : (-r * 1.38));
    var safeTop = Math.max(8, (layout.hudTop != null ? layout.hudTop : 8) + 2);
    var shieldRatio = (enemy.maxShield && enemy.shield > 0) ? (enemy.shield / enemy.maxShield) : 0;

    if (enemy.isBoss) {
      // Boss 血条与名称牌防顶栏/左右边界裁切避让钳制
      var badgeH = 15;
      var badgeTopWorld = y + bob + barY - badgeH - 2;
      if (badgeTopWorld < safeTop) {
        barY = r * 1.06;
      }
      var bLabel = enemy.shortName || enemy.name || 'BOSS';
      ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      var tw = ctx.measureText(bLabel).width + 12;
      var edgePad = 6;
      var barCxWorld = Math.max(edgePad + barW * 0.5, Math.min(layout.canvasW - edgePad - barW * 0.5, x));
      var badgeCxWorld = Math.max(edgePad + tw * 0.5, Math.min(layout.canvasW - edgePad - tw * 0.5, x));
      var trailRatio = enemy.hpBarTrail != null ? enemy.hpBarTrail : (enemy.hp / enemy.maxHp);
      drawMiniHpBar(ctx, barCxWorld - x, barY, barW, barH, enemy.hp / enemy.maxHp, shieldRatio, '#ff5252', trailRatio);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(54, 28, 6, 0.88)';
      var bTagY = barY >= 0 ? (barY + barH + 3) : (barY - 17);
      fillRoundRect(ctx, (badgeCxWorld - x) - tw * 0.5, bTagY, tw, badgeH, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 224, 118, 0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#ffe57a';
      ctx.fillText(bLabel, badgeCxWorld - x, bTagY + badgeH - 2);
    } else {
      var trailRatioMin = enemy.hpBarTrail != null ? enemy.hpBarTrail : (enemy.hp / enemy.maxHp);
      drawMiniHpBar(ctx, 0, barY, barW, barH, enemy.hp / enemy.maxHp, shieldRatio, '#6be04c', trailRatioMin);
    }

    if (isFocused) {
      drawFocusReticle(ctx, 0, 0, r * 1.15, time);
    }

    ctx.restore();
  }

  function drawRegularMinion(ctx, enemy, eDef, r, time) {
    var t = time || 0;
    var seed = enemy.animSeed || 0;
    var freq = eDef.strideFreq || 8.0;
    var sqAmp = eDef.squashAmp || 0.08;
    var phase = t * freq + seed;
    var sq = Math.sin(phase) * sqAmp;

    // 接触阴影随弹跳缩放
    ctx.fillStyle = 'rgba(42, 28, 10, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.86, r * (0.86 + sq * 0.6), r * (0.28 + sq * 0.2), 0, 0, TWO_PI);
    ctx.fill();

    if (eDef.isIllusion) {
      ctx.globalAlpha = 0.72;
    }

    ctx.save();
    ctx.translate(0, r * 0.82);
    ctx.scale(1 + sq, 1 - sq);
    ctx.translate(0, -r * 0.82);

    switch (enemy.type) {
      case 'slime_grunt': {
        // ===== D-01 贪吃泥团兵：半透明果冻软陶泥团 + 内部气泡 + 嫩芽 + 贪吃大嘴 =====
        // 头顶轻轻摇摆的小嫩芽
        var sway = Math.sin(phase * 0.6) * 0.14;
        ctx.save();
        ctx.translate(0, -r * 0.72);
        ctx.rotate(sway);
        ctx.strokeStyle = '#3b8022';
        ctx.lineWidth = Math.max(1.8, r * 0.1);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, r * 0.04);
        ctx.quadraticCurveTo(r * 0.06, -r * 0.24, r * 0.02, -r * 0.36);
        ctx.stroke();
        ctx.fillStyle = '#8ef056';
        ctx.strokeStyle = '#3b8022';
        ctx.lineWidth = Math.max(1, r * 0.045);
        ctx.beginPath();
        ctx.ellipse(-r * 0.22, -r * 0.34, r * 0.22, r * 0.11, -0.45, 0, TWO_PI);
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(r * 0.2, -r * 0.32, r * 0.2, r * 0.1, 0.5, 0, TWO_PI);
        ctx.fill(); ctx.stroke();
        ctx.restore();

        // 果冻底边软塌波浪轮廓
        var slG = ctx.createRadialGradient(-r * 0.24, -r * 0.32, r * 0.08, 0, r * 0.12, r * 1.18);
        slG.addColorStop(0, '#dcffb0');
        slG.addColorStop(0.38, '#8be05a');
        slG.addColorStop(0.78, '#4ea82c');
        slG.addColorStop(1, '#316e1b');
        ctx.fillStyle = slG;
        ctx.strokeStyle = '#2c6618';
        ctx.lineWidth = Math.max(1.2, r * 0.06);
        ctx.beginPath();
        ctx.moveTo(-r * 0.92, r * 0.58);
        ctx.bezierCurveTo(-r * 0.96, -r * 0.44, -r * 0.56, -r * 0.82, 0, -r * 0.82);
        ctx.bezierCurveTo(r * 0.56, -r * 0.82, r * 0.96, -r * 0.44, r * 0.92, r * 0.58);
        ctx.quadraticCurveTo(r * 0.68, r * 0.86, r * 0.32, r * 0.72);
        ctx.quadraticCurveTo(0, r * 0.9, -r * 0.32, r * 0.72);
        ctx.quadraticCurveTo(-r * 0.68, r * 0.86, -r * 0.92, r * 0.58);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 内部悬浮果冻气泡
        ctx.fillStyle = 'rgba(236, 255, 198, 0.55)';
        ctx.beginPath();
        ctx.arc(-r * 0.46, r * 0.32 + Math.sin(phase) * r * 0.05, r * 0.12, 0, TWO_PI);
        ctx.arc(r * 0.5, r * 0.22 - Math.cos(phase) * r * 0.04, r * 0.09, 0, TWO_PI);
        ctx.arc(r * 0.34, r * 0.5, r * 0.065, 0, TWO_PI);
        ctx.fill();

        // 果冻左上亮窗高光
        ctx.fillStyle = 'rgba(255, 255, 240, 0.68)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.36, -r * 0.38, r * 0.24, r * 0.12, -0.52, 0, TWO_PI);
        ctx.fill();

        // 腮红与圆溜溜黑亮眼
        ctx.fillStyle = 'rgba(255, 148, 168, 0.48)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.5, r * 0.12, r * 0.16, r * 0.09, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.5, r * 0.12, r * 0.16, r * 0.09, 0, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = '#1b2615';
        ctx.beginPath();
        ctx.arc(-r * 0.32, -r * 0.06, r * 0.14, 0, TWO_PI);
        ctx.arc(r * 0.32, -r * 0.06, r * 0.14, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-r * 0.36, -r * 0.11, r * 0.055, 0, TWO_PI);
        ctx.arc(r * 0.28, -r * 0.11, r * 0.055, 0, TWO_PI);
        ctx.fill();

        // 贪吃张开小大嘴 + 粉舌 + 晶莹口水珠
        ctx.fillStyle = '#5c1f24';
        ctx.beginPath();
        ctx.arc(0, r * 0.16, r * 0.22, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ff8598';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.31, r * 0.12, r * 0.065, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#d4f6ff';
        ctx.beginPath();
        ctx.arc(r * 0.18, r * 0.24, r * 0.055, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'dash_beetle': {
        // ===== D-02 疾风小甲虫：亮橙漆釉鞘翅 + 六足疾跑交替 + 双弯大颚 + 速度风痕 =====
        // 后方疾风速度线
        ctx.strokeStyle = 'rgba(255, 240, 186, 0.72)';
        ctx.lineWidth = Math.max(1.2, r * 0.075);
        ctx.lineCap = 'round';
        var wk = (t * 14 + seed) % 1;
        ctx.beginPath();
        ctx.moveTo(-r * (0.95 + wk * 0.22), -r * 0.2); ctx.lineTo(-r * (1.32 + wk * 0.2), -r * 0.2);
        ctx.moveTo(-r * (0.9 + ((wk + 0.5) % 1) * 0.24), r * 0.18); ctx.lineTo(-r * (1.28 + ((wk + 0.5) % 1) * 0.2), r * 0.18);
        ctx.stroke();

        // 六足疾跑交替（三脚架步态）
        ctx.strokeStyle = '#592909';
        ctx.lineWidth = Math.max(1.8, r * 0.11);
        ctx.lineCap = 'round';
        for (var bl = 0; bl < 3; bl++) {
          var bx = (bl - 1) * r * 0.42;
          var gait = Math.sin(phase + bl * 2.1) * r * 0.16;
          ctx.beginPath();
          ctx.moveTo(bx, r * 0.34); ctx.lineTo(bx + gait, r * 0.78);
          ctx.moveTo(bx, r * 0.34); ctx.lineTo(bx - gait, r * 0.84);
          ctx.stroke();
        }

        // 双弯深棕大颚与挥动触角
        ctx.strokeStyle = '#632908';
        ctx.lineWidth = Math.max(1.6, r * 0.1);
        ctx.beginPath();
        ctx.moveTo(r * 0.72, -r * 0.02); ctx.quadraticCurveTo(r * 1.12, -r * 0.18, r * 1.04, -r * 0.36);
        ctx.moveTo(r * 0.72, r * 0.16); ctx.quadraticCurveTo(r * 1.14, r * 0.28, r * 1.02, r * 0.42);
        ctx.stroke();
        ctx.strokeStyle = '#85390d';
        ctx.lineWidth = Math.max(1.2, r * 0.065);
        var antWob = Math.sin(phase * 1.2) * r * 0.1;
        ctx.beginPath();
        ctx.moveTo(r * 0.56, -r * 0.46); ctx.quadraticCurveTo(r * 0.76, -r * 0.86, r * 0.96, -r * 0.78 + antWob);
        ctx.moveTo(r * 0.42, -r * 0.52); ctx.quadraticCurveTo(r * 0.52, -r * 0.9, r * 0.74, -r * 0.94 - antWob);
        ctx.stroke();

        // 亮橙漆釉鞘翅圆背壳
        var btG = ctx.createRadialGradient(-r * 0.18, -r * 0.38, r * 0.08, 0, r * 0.05, r * 1.12);
        btG.addColorStop(0, '#ffe399');
        btG.addColorStop(0.32, '#ff9f43');
        btG.addColorStop(0.76, '#d95c0c');
        btG.addColorStop(1, '#852e04');
        ctx.fillStyle = btG;
        ctx.strokeStyle = '#6e2504';
        ctx.lineWidth = Math.max(1.2, r * 0.06);
        ctx.beginPath();
        ctx.ellipse(-r * 0.06, r * 0.06, r * 0.92, r * 0.68, -0.05, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();

        // 鞘翅中缝与斑点
        ctx.strokeStyle = '#802d05';
        ctx.lineWidth = Math.max(1.2, r * 0.055);
        ctx.beginPath();
        ctx.moveTo(-r * 0.92, r * 0.08);
        ctx.quadraticCurveTo(-r * 0.1, -r * 0.06, r * 0.56, r * 0.08);
        ctx.stroke();
        ctx.fillStyle = 'rgba(110, 38, 6, 0.55)';
        ctx.beginPath();
        ctx.arc(-r * 0.36, -r * 0.24, r * 0.11, 0, TWO_PI);
        ctx.arc(-r * 0.54, r * 0.32, r * 0.09, 0, TWO_PI);
        ctx.fill();

        // 深栗色前胸头甲 + 犀利亮眼
        ctx.fillStyle = '#5e2b0d';
        ctx.beginPath();
        ctx.ellipse(r * 0.56, r * 0.02, r * 0.36, r * 0.44, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#fff5b8';
        ctx.beginPath();
        ctx.arc(r * 0.66, -r * 0.12, r * 0.125, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#1b1410';
        ctx.beginPath();
        ctx.arc(r * 0.7, -r * 0.12, r * 0.068, 0, TWO_PI);
        ctx.fill();

        // 漆釉弧形高光
        ctx.fillStyle = 'rgba(255, 250, 224, 0.66)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, -r * 0.34, r * 0.32, r * 0.11, -0.22, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'armored_crab': {
        // ===== D-03 铁壳重甲兵：钢灰铆钉铁甲背壳 + 双重铁螯 + 厚重铁靴足 + 琥珀面甲眼 =====
        // 4 只重型铁甲靴足（慢步沉稳迈进）
        ctx.fillStyle = '#404e5e';
        ctx.strokeStyle = '#242e38';
        ctx.lineWidth = Math.max(1.2, r * 0.055);
        for (var fl = 0; fl < 4; fl++) {
          var fx = (fl - 1.5) * r * 0.44;
          var stepY = Math.sin(phase + fl * Math.PI * 0.5) * r * 0.09;
          fillRoundRect(ctx, fx - r * 0.13, r * 0.48 + stepY, r * 0.26, r * 0.34, r * 0.09);
          ctx.fill(); ctx.stroke();
        }

        // 两侧伸出的厚重钢灰铁螯
        for (var clS = -1; clS <= 1; clS += 2) {
          ctx.save();
          ctx.translate(clS * r * 0.96, r * 0.04 + Math.sin(phase * 0.5) * clS * r * 0.05);
          ctx.rotate(clS * 0.32);
          ctx.fillStyle = '#53657a';
          ctx.strokeStyle = '#28323d';
          ctx.lineWidth = Math.max(1.2, r * 0.055);
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.3, clS > 0 ? 0.35 : (Math.PI + 0.35), clS > 0 ? (Math.PI * 1.72) : (Math.PI * 2.72));
          ctx.lineTo(0, 0);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(220, 236, 252, 0.5)';
          ctx.beginPath();
          ctx.arc(-clS * r * 0.08, -r * 0.11, r * 0.075, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }

        // 主体深钢灰甲腹
        ctx.fillStyle = '#5a6e82';
        ctx.strokeStyle = '#2a3440';
        ctx.lineWidth = Math.max(1.4, r * 0.06);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.14, r * 0.88, r * 0.62, 0, 0, TWO_PI);
        ctx.fill(); ctx.stroke();

        // 多层铆钉钢灰重甲拱背
        var arG = ctx.createLinearGradient(-r * 0.8, -r * 0.78, r * 0.8, r * 0.12);
        arG.addColorStop(0, '#eef5fc');
        arG.addColorStop(0.35, '#a8bbd0');
        arG.addColorStop(0.75, '#5e738a');
        arG.addColorStop(1, '#364454');
        ctx.fillStyle = arG;
        ctx.strokeStyle = '#2a3542';
        ctx.lineWidth = Math.max(1.4, r * 0.06);
        ctx.beginPath();
        ctx.moveTo(-r * 0.96, r * 0.02);
        ctx.bezierCurveTo(-r * 0.92, -r * 0.84, r * 0.92, -r * 0.84, r * 0.96, r * 0.02);
        ctx.quadraticCurveTo(0, r * 0.24, -r * 0.96, r * 0.02);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 中央重甲脊棱与 4 颗精钢铆钉
        ctx.strokeStyle = 'rgba(42, 53, 66, 0.55)';
        ctx.lineWidth = Math.max(1.2, r * 0.05);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.64); ctx.lineTo(0, r * 0.12);
        ctx.stroke();
        var rivets = [[-0.58, -0.14], [-0.26, -0.36], [0.26, -0.36], [0.58, -0.14]];
        for (var rv = 0; rv < rivets.length; rv++) {
          ctx.fillStyle = '#d4e2f0';
          ctx.strokeStyle = '#2f3d4c';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(rivets[rv][0] * r, rivets[rv][1] * r, r * 0.068, 0, TWO_PI);
          ctx.fill(); ctx.stroke();
        }

        // 重甲檐下发光琥珀战眼（暗面罩缝隙）
        ctx.fillStyle = '#1a2026';
        fillRoundRect(ctx, -r * 0.52, r * 0.12, r * 1.04, r * 0.24, r * 0.1);
        ctx.fill();
        ctx.fillStyle = '#ffbe3d';
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, r * 0.24, r * 0.12, r * 0.065, -0.12, 0, TWO_PI);
        ctx.ellipse(r * 0.24, r * 0.24, r * 0.12, r * 0.065, 0.12, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#fff8c4';
        ctx.beginPath();
        ctx.arc(-r * 0.27, r * 0.22, r * 0.032, 0, TWO_PI);
        ctx.arc(r * 0.21, r * 0.22, r * 0.032, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'twin_imp': {
        // ===== D-04 淘气双生怪：紫晶小恶魔双弯角 + 蝠翼小耳 + 卷曲尖尾 + 鬼脸坏笑 =====
        // 背后卷曲桃心尖尾
        ctx.strokeStyle = '#602ba8';
        ctx.lineWidth = Math.max(2, r * 0.12);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.54, r * 0.32);
        ctx.bezierCurveTo(r * 1.12, r * 0.3, r * 1.14, -r * 0.28, r * 0.86, -r * 0.38);
        ctx.stroke();
        ctx.fillStyle = '#471a85';
        ctx.beginPath();
        ctx.moveTo(r * 0.86, -r * 0.38);
        ctx.lineTo(r * 0.68, -r * 0.5);
        ctx.lineTo(r * 0.96, -r * 0.56);
        ctx.closePath();
        ctx.fill();

        // 两侧小蝠翼耳
        for (var iw = -1; iw <= 1; iw += 2) {
          ctx.fillStyle = '#7340bd';
          ctx.strokeStyle = '#3c1670';
          ctx.lineWidth = Math.max(1.1, r * 0.05);
          ctx.beginPath();
          ctx.moveTo(iw * r * 0.52, -r * 0.26);
          ctx.quadraticCurveTo(iw * r * 1.08, -r * 0.66, iw * r * 1.06, -r * 0.12);
          ctx.quadraticCurveTo(iw * r * 0.88, -r * 0.02, iw * r * 0.72, r * 0.06);
          ctx.quadraticCurveTo(iw * r * 0.62, -r * 0.06, iw * r * 0.5, -r * 0.1);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        }

        // 蹦跳小紫短腿
        ctx.fillStyle = '#602ba8';
        ctx.beginPath();
        ctx.ellipse(-r * 0.34, r * 0.76 + Math.max(0, Math.sin(phase) * r * 0.1), r * 0.18, r * 0.12, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.34, r * 0.76 + Math.max(0, -Math.sin(phase) * r * 0.1), r * 0.18, r * 0.12, 0, 0, TWO_PI);
        ctx.fill();

        // 紫晶软陶圆身
        var imG = ctx.createRadialGradient(-r * 0.26, -r * 0.36, r * 0.08, 0, r * 0.04, r * 1.12);
        imG.addColorStop(0, '#f0d9ff');
        imG.addColorStop(0.35, '#b87cff');
        imG.addColorStop(0.8, '#6e3ab8');
        imG.addColorStop(1, '#3b1870');
        ctx.fillStyle = imG;
        ctx.strokeStyle = '#3b1870';
        ctx.lineWidth = Math.max(1.2, r * 0.055);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.04, r * 0.8, r * 0.74, 0, 0, TWO_PI);
        ctx.fill(); ctx.stroke();

        // 双弯深紫小恶魔角
        for (var ih = -1; ih <= 1; ih += 2) {
          ctx.fillStyle = '#33125c';
          ctx.beginPath();
          ctx.moveTo(ih * r * 0.22, -r * 0.62);
          ctx.quadraticCurveTo(ih * r * 0.46, -r * 1.12, ih * r * 0.66, -r * 0.96);
          ctx.quadraticCurveTo(ih * r * 0.56, -r * 0.68, ih * r * 0.48, -r * 0.48);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = 'rgba(220, 178, 255, 0.45)';
          ctx.beginPath();
          ctx.arc(ih * r * 0.42, -r * 0.78, r * 0.06, 0, TWO_PI);
          ctx.fill();
        }

        // 坏笑发光黄眼 + 倾斜小眉
        ctx.fillStyle = '#ffe96b';
        ctx.beginPath();
        ctx.ellipse(-r * 0.28, -r * 0.06, r * 0.16, r * 0.14, -0.15, 0, TWO_PI);
        ctx.ellipse(r * 0.28, -r * 0.06, r * 0.16, r * 0.14, 0.15, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#240c45';
        ctx.beginPath();
        ctx.arc(-r * 0.24, -r * 0.05, r * 0.075, 0, TWO_PI);
        ctx.arc(r * 0.24, -r * 0.05, r * 0.075, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = '#30105c';
        ctx.lineWidth = Math.max(1.5, r * 0.08);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.46, -r * 0.26); ctx.lineTo(-r * 0.16, -r * 0.16);
        ctx.moveTo(r * 0.46, -r * 0.26); ctx.lineTo(r * 0.16, -r * 0.16);
        ctx.stroke();

        // 淘气咧嘴坏笑 + 一颗小白尖牙
        ctx.strokeStyle = '#2b0d52';
        ctx.lineWidth = Math.max(1.5, r * 0.075);
        ctx.beginPath();
        ctx.moveTo(-r * 0.34, r * 0.26);
        ctx.quadraticCurveTo(0, r * 0.46, r * 0.34, r * 0.24);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(r * 0.14, r * 0.3); ctx.lineTo(r * 0.2, r * 0.44); ctx.lineTo(r * 0.26, r * 0.28);
        ctx.closePath();
        ctx.fill();
        break;
      }

      case 'healer_moth': {
        // ===== D-05 星尘治愈蛾：柔粉渐变双翅星点 + 羽毛触角 + 绒毛领圈 =====
        var flap = Math.sin(t * 16 + seed) * 0.26;
        // 双层扇动柔粉星尘翅（上大翅 + 下小翅）
        for (var mw = -1; mw <= 1; mw += 2) {
          ctx.save();
          ctx.scale(mw, 1);
          ctx.rotate(flap);
          var wG = ctx.createRadialGradient(r * 0.56, -r * 0.14, r * 0.08, r * 0.72, -r * 0.04, r * 0.85);
          wG.addColorStop(0, '#fff7dc');
          wG.addColorStop(0.5, '#ffb8d4');
          wG.addColorStop(1, '#e8689b');
          ctx.fillStyle = wG;
          ctx.strokeStyle = '#b04270';
          ctx.lineWidth = Math.max(1, r * 0.04);
          // 上大翅
          ctx.beginPath();
          ctx.ellipse(r * 0.86, -r * 0.22, r * 0.58, r * 0.34, -0.35, 0, TWO_PI);
          ctx.fill(); ctx.stroke();
          // 下小翅
          ctx.beginPath();
          ctx.ellipse(r * 0.68, r * 0.22, r * 0.38, r * 0.24, 0.32, 0, TWO_PI);
          ctx.fill(); ctx.stroke();
          // 翅面星点金辉斑纹
          ctx.fillStyle = '#fff5b0';
          ctx.beginPath();
          ctx.arc(r * 0.96, -r * 0.28, r * 0.11, 0, TWO_PI);
          ctx.arc(r * 0.72, -r * 0.14, r * 0.06, 0, TWO_PI);
          ctx.arc(r * 0.76, r * 0.24, r * 0.065, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }

        // 羽毛金触角
        ctx.strokeStyle = '#d48d1e';
        ctx.lineWidth = Math.max(1.4, r * 0.07);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.2, -r * 0.62); ctx.quadraticCurveTo(-r * 0.44, -r * 1.04, -r * 0.6, -r * 0.96);
        ctx.moveTo(r * 0.2, -r * 0.62); ctx.quadraticCurveTo(r * 0.44, -r * 1.04, r * 0.6, -r * 0.96);
        ctx.stroke();
        ctx.fillStyle = '#ffe56b';
        ctx.beginPath();
        ctx.arc(-r * 0.6, -r * 0.96, r * 0.08, 0, TWO_PI);
        ctx.arc(r * 0.6, -r * 0.96, r * 0.08, 0, TWO_PI);
        ctx.fill();

        // 柔粉圆滚蛾身
        var moG = ctx.createRadialGradient(-r * 0.2, -r * 0.28, r * 0.08, 0, r * 0.1, r * 0.98);
        moG.addColorStop(0, '#fff5f9');
        moG.addColorStop(0.5, '#ff9ec2');
        moG.addColorStop(1, '#c94c7e');
        ctx.fillStyle = moG;
        ctx.strokeStyle = '#99305b';
        ctx.lineWidth = Math.max(1.2, r * 0.05);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.08, r * 0.62, r * 0.68, 0, 0, TWO_PI);
        ctx.fill(); ctx.stroke();

        // 蓬松奶油绒毛领圈
        ctx.fillStyle = '#fff8e8';
        for (var rf = -2; rf <= 2; rf++) {
          ctx.beginPath();
          ctx.arc(rf * r * 0.19, r * 0.04 + Math.abs(rf) * r * 0.03, r * 0.16, 0, TWO_PI);
          ctx.fill();
        }

        // 温柔闭目微笑 + 额头星芒治愈印记
        ctx.strokeStyle = '#5c2038';
        ctx.lineWidth = Math.max(1.4, r * 0.075);
        ctx.beginPath();
        ctx.moveTo(-r * 0.34, -r * 0.18); ctx.quadraticCurveTo(-r * 0.2, -r * 0.08, -r * 0.08, -r * 0.18);
        ctx.moveTo(r * 0.08, -r * 0.18); ctx.quadraticCurveTo(r * 0.2, -r * 0.08, r * 0.34, -r * 0.18);
        ctx.stroke();
        ctx.fillStyle = '#98ff8a';
        drawStarShape(ctx, 0, -r * 0.42, 4, r * 0.16, r * 0.06);
        ctx.fill();
        break;
      }

      case 'guard_golem': {
        // ===== D-06 神殿青铜卫：羽冠青铜盔 + 希腊回纹圆盾 + 短矛 + 厚重青铜甲 =====
        // 右手斜握短矛
        ctx.save();
        ctx.translate(r * 0.86, r * 0.02);
        ctx.rotate(0.28);
        ctx.strokeStyle = '#6e451b';
        ctx.lineWidth = Math.max(2.2, r * 0.12);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, r * 0.72); ctx.lineTo(0, -r * 0.96); ctx.stroke();
        ctx.fillStyle = '#ffe59c';
        ctx.strokeStyle = '#7a5219';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.18); ctx.lineTo(-r * 0.14, -r * 0.86); ctx.lineTo(r * 0.14, -r * 0.86);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();

        // 沉重青铜护胫靴
        ctx.fillStyle = '#78521b';
        ctx.strokeStyle = '#3d270a';
        ctx.lineWidth = Math.max(1.2, r * 0.05);
        for (var gl = -1; gl <= 1; gl += 2) {
          var gStep = Math.sin(phase + (gl < 0 ? 0 : Math.PI)) * r * 0.08;
          fillRoundRect(ctx, gl * r * 0.36 - r * 0.18, r * 0.46 + gStep, r * 0.36, r * 0.38, r * 0.1);
          ctx.fill(); ctx.stroke();
        }

        // 厚重方肩青铜甲身
        var ggG = ctx.createLinearGradient(-r * 0.76, -r * 0.62, r * 0.76, r * 0.64);
        ggG.addColorStop(0, '#ffe099');
        ggG.addColorStop(0.42, '#c99642');
        ggG.addColorStop(0.82, '#875b1c');
        ggG.addColorStop(1, '#52340b');
        ctx.fillStyle = ggG;
        ctx.strokeStyle = '#402808';
        ctx.lineWidth = Math.max(1.4, r * 0.055);
        fillRoundRect(ctx, -r * 0.72, -r * 0.24, r * 1.44, r * 0.8, r * 0.18);
        ctx.fill(); ctx.stroke();

        // 双侧厚重方肩甲
        fillRoundRect(ctx, -r * 0.9, -r * 0.28, r * 0.32, r * 0.38, r * 0.1);
        ctx.fill(); ctx.stroke();
        fillRoundRect(ctx, r * 0.58, -r * 0.28, r * 0.32, r * 0.38, r * 0.1);
        ctx.fill(); ctx.stroke();

        // 红色希腊马鬃羽冠
        ctx.fillStyle = '#d9382b';
        ctx.strokeStyle = '#6e160f';
        ctx.lineWidth = Math.max(1.1, r * 0.045);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.74);
        ctx.quadraticCurveTo(-r * 0.26, -r * 1.24, 0, -r * 1.22);
        ctx.quadraticCurveTo(r * 0.26, -r * 1.24, 0, -r * 0.74);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 科林斯青铜圆盔 + T 字暗槽面罩与发光战眼
        ctx.fillStyle = ggG;
        ctx.strokeStyle = '#402808';
        ctx.lineWidth = Math.max(1.4, r * 0.055);
        ctx.beginPath();
        ctx.arc(0, -r * 0.38, r * 0.52, 0, TWO_PI);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#241808';
        ctx.fillRect(-r * 0.34, -r * 0.42, r * 0.68, r * 0.13);
        ctx.fillRect(-r * 0.08, -r * 0.34, r * 0.16, r * 0.28);
        ctx.fillStyle = '#ffdf6b';
        ctx.beginPath();
        ctx.arc(-r * 0.2, -r * 0.355, r * 0.055, 0, TWO_PI);
        ctx.arc(r * 0.2, -r * 0.355, r * 0.055, 0, TWO_PI);
        ctx.fill();

        // 左手希腊同心回纹圆盾
        ctx.save();
        ctx.translate(-r * 0.72, r * 0.16);
        var shG = ctx.createRadialGradient(-r * 0.1, -r * 0.1, 2, 0, 0, r * 0.48);
        shG.addColorStop(0, '#fff0b3');
        shG.addColorStop(0.55, '#c79540');
        shG.addColorStop(1, '#6e4710');
        ctx.fillStyle = shG;
        ctx.strokeStyle = '#402808';
        ctx.lineWidth = Math.max(1.3, r * 0.055);
        ctx.beginPath(); ctx.arc(0, 0, r * 0.44, 0, TWO_PI); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#6e440e';
        ctx.lineWidth = Math.max(1.1, r * 0.04);
        ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, TWO_PI); ctx.stroke();
        ctx.fillStyle = '#ffe59c';
        ctx.beginPath(); ctx.arc(0, 0, r * 0.11, 0, TWO_PI); ctx.fill();
        ctx.restore();
        break;
      }

      case 'gemini_clone': {
        // ===== D-07 双子星幻影：呼应撒加高冠剪影的星云半透明投射 + 环绕星屑 =====
        var nebG = ctx.createRadialGradient(0, r * 0.56, r * 0.08, 0, r * 0.56, r * 0.96);
        nebG.addColorStop(0, 'rgba(176, 156, 255, 0.82)');
        nebG.addColorStop(0.55, 'rgba(92, 74, 210, 0.55)');
        nebG.addColorStop(1, 'rgba(42, 24, 112, 0)');
        ctx.fillStyle = nebG;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.58, r * 0.92, r * 0.34, 0, 0, TWO_PI);
        ctx.fill();

        // 流动蓝紫能量外轮廓身躯（呼应双子高冠披风）
        var clG = ctx.createLinearGradient(-r * 0.68, -r * 0.92, r * 0.68, r * 0.7);
        clG.addColorStop(0, 'rgba(196, 208, 255, 0.92)');
        clG.addColorStop(0.48, 'rgba(116, 122, 255, 0.82)');
        clG.addColorStop(1, 'rgba(54, 42, 148, 0.88)');
        ctx.fillStyle = clG;
        ctx.strokeStyle = '#d4e2ff';
        ctx.lineWidth = Math.max(1.4, r * 0.06);
        ctx.beginPath();
        ctx.moveTo(-r * 0.62, r * 0.56);
        ctx.quadraticCurveTo(-r * 0.84, r * 0.02, -r * 0.56, -r * 0.36);
        ctx.lineTo(-r * 0.58, -r * 0.92);
        ctx.lineTo(r * 0.58, -r * 0.92);
        ctx.lineTo(r * 0.56, -r * 0.36);
        ctx.quadraticCurveTo(r * 0.84, r * 0.02, r * 0.62, r * 0.56);
        ctx.quadraticCurveTo(0, r * 0.72, -r * 0.62, r * 0.56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 额心洋红菱形星 gem + 发光白眸
        ctx.fillStyle = '#ff6ec7';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.84); ctx.lineTo(r * 0.14, -r * 0.66);
        ctx.lineTo(0, -r * 0.5); ctx.lineTo(-r * 0.14, -r * 0.66);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f2f7ff';
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, -r * 0.2, r * 0.14, r * 0.08, 0.18, 0, TWO_PI);
        ctx.ellipse(r * 0.24, -r * 0.2, r * 0.14, r * 0.08, -0.18, 0, TWO_PI);
        ctx.fill();

        // 环绕星屑微粒
        for (var gc = 0; gc < 3; gc++) {
          var ga = t * 3.8 + (gc / 3) * TWO_PI + seed;
          ctx.fillStyle = gc % 2 === 0 ? '#ffffff' : '#9ee8ff';
          drawStarShape(ctx, Math.cos(ga) * r * 0.98, Math.sin(ga) * r * 0.38 - r * 0.12, 4, r * 0.14, r * 0.05);
          ctx.fill();
        }
        break;
      }

      default: {
        var grad = ctx.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.1, 0, 0, r * 1.15);
        grad.addColorStop(0, '#fff9e6');
        grad.addColorStop(0.28, eDef.color);
        grad.addColorStop(1, eDef.accentColor);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.08, r * 0.92, r * 0.82, 0, 0, TWO_PI);
        ctx.fill();
        break;
      }
    }

    ctx.restore();
  }

  function drawMiniHpBar(ctx, cx, y, w, h, hpRatio, shieldRatio, fillColor, trailRatio) {
    var clamped = Math.max(0, Math.min(1, hpRatio || 0));
    var trail = Math.max(clamped, Math.min(1, trailRatio != null ? trailRatio : clamped));
    var x = cx - w * 0.5;
    ctx.fillStyle = 'rgba(34, 22, 10, 0.78)';
    fillRoundRect(ctx, x - 1, y - 1, w + 2, h + 2, h * 0.6);
    ctx.fill();

    // 受击延迟白条缓降
    if (trail > clamped + 0.005) {
      ctx.fillStyle = 'rgba(255, 248, 220, 0.88)';
      fillRoundRect(ctx, x, y, w * trail, h, h * 0.5);
      ctx.fill();
    }

    if (clamped > 0) {
      ctx.fillStyle = fillColor || '#6be04c';
      fillRoundRect(ctx, x, y, w * clamped, h, h * 0.5);
      ctx.fill();
    }
    if (shieldRatio > 0) {
      ctx.fillStyle = '#70eeff';
      fillRoundRect(ctx, x, y, w * Math.min(1, shieldRatio), h * 0.45, h * 0.3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  }

  // ==================== 模块 9：终点原版软陶奶蛙四态演出（含图 8 捧腹大笑特写） ====================
  function drawEndNaiwa(ctx, layout, endCell, naiwaState, time) {
    if (!endCell) return;
    var p = gridToWorld(layout, endCell.col, endCell.row);
    var cs = layout.cellSize;
    var st = naiwaState || { hp: 10, maxHp: 10, mood: 'idle', hurtTimer: 0, laughTimer: 0, laughLevel: 0 };
    var mood = st.mood || 'idle';
    if (st.hurtTimer > 0 && mood !== 'victory') mood = 'hurt';

    var r = cs * 0.42;
    ctx.save();
    ctx.translate(p.x, p.y);

    // 终点奶油软垫
    ctx.fillStyle = 'rgba(54, 34, 10, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, cs * 0.36, cs * 0.46, cs * 0.2, 0, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#fff5d1';
    ctx.strokeStyle = '#e6b249';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, cs * 0.32, cs * 0.44, cs * 0.18, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    if (mood === 'victory') {
      // ===== 胜利捧腹大笑聚光特写（精准还原 image_70a58f.png） =====
      var env = st.laughLevel > 0 ? st.laughLevel : (0.5 + 0.5 * Math.abs(Math.sin((time || 0) * 11)));
      var jumpY = -Math.abs(Math.sin((time || 0) * 9.5)) * cs * 0.12;
      var bigR = r * (1.44 + env * 0.14);

      var auraG = ctx.createRadialGradient(0, -cs * 0.14, cs * 0.1, 0, -cs * 0.14, cs * 1.24);
      auraG.addColorStop(0, 'rgba(255, 250, 176, 0.94)');
      auraG.addColorStop(0.55, 'rgba(255, 212, 66, 0.45)');
      auraG.addColorStop(1, 'rgba(255, 212, 66, 0)');
      ctx.fillStyle = auraG;
      ctx.beginPath();
      ctx.arc(0, -cs * 0.14, cs * 1.24, 0, TWO_PI);
      ctx.fill();

      ctx.save();
      ctx.translate(0, -cs * 0.14);
      ctx.rotate((time || 0) * 1.15);
      ctx.fillStyle = 'rgba(255, 245, 166, 0.34)';
      for (var ray = 0; ray < 8; ray++) {
        ctx.rotate(TWO_PI / 8);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-cs * 0.12, -cs * 1.08);
        ctx.lineTo(cs * 0.12, -cs * 1.08);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      drawLaughingNaiwaPose(ctx, 0, -cs * 0.14 + jumpY, bigR, env, time);

      ctx.font = '900 15px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      var laughs = ['哈！', '哈哈！', '哈哈哈！'];
      for (var lf = 0; lf < 3; lf++) {
        var phase = ((time || 0) * 1.4 + lf * 0.33) % 1;
        var lx = (lf - 1) * cs * 0.56 + Math.sin(phase * 6) * 6;
        var ly = -cs * 0.62 - phase * cs * 0.68;
        ctx.fillStyle = 'rgba(255, 250, 210, ' + (1 - phase).toFixed(2) + ')';
        ctx.strokeStyle = 'rgba(156, 78, 8, ' + (1 - phase).toFixed(2) + ')';
        ctx.lineWidth = 3;
        ctx.strokeText(laughs[lf], lx, ly);
        ctx.fillText(laughs[lf], lx, ly);
      }
    } else if (mood === 'hurt') {
      var hurtWobble = Math.sin((time || 0) * 38) * 3.5;
      drawClayNaiwaBody(ctx, hurtWobble, -cs * 0.04, r, {
        style: 'classic',
        mood: 'hurt',
        armPose: 'raise',
        scaleX: 1.14,
        scaleY: 0.88
      });
    } else if (mood === 'nervous') {
      var jit = Math.sin((time || 0) * 28) * 1.8;
      drawClayNaiwaBody(ctx, jit, -cs * 0.04, r, { style: 'classic', mood: 'sweat', armPose: 'idle' });
      var sweatDrop = ((time || 0) * 18) % (r * 0.42);
      ctx.fillStyle = '#6fe2ff';
      ctx.beginPath();
      ctx.moveTo(r * 0.46, -r * 0.82 + sweatDrop);
      ctx.quadraticCurveTo(r * 0.58, -r * 0.62 + sweatDrop, r * 0.46, -r * 0.56 + sweatDrop);
      ctx.quadraticCurveTo(r * 0.34, -r * 0.62 + sweatDrop, r * 0.46, -r * 0.82 + sweatDrop);
      ctx.fill();
    } else {
      var breathe = Math.sin((time || 0) * 3.1) * 0.038;
      var blinking = ((time || 0) % 3.8) > 3.64;
      drawClayNaiwaBody(ctx, 0, -cs * 0.04, r, {
        style: 'classic',
        mood: blinking ? 'blink' : 'happy',
        armPose: 'idle',
        scaleX: 1 + breathe,
        scaleY: 1 - breathe
      });
    }

    if (mood !== 'victory') {
      var hpVal = Math.max(0, st.hp | 0);
      var hpTxt = '❤ ' + hpVal;
      var fontSize = Math.round(Math.max(10, Math.min(11.5, cs * 0.24)));
      var bh = Math.round(Math.max(15, Math.min(18, cs * 0.35)));
      ctx.font = '900 ' + fontSize + 'px "Trebuchet MS", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var textW = ctx.measureText(hpTxt).width;
      var bw = Math.max(Math.round(bh * 2.05), Math.ceil(textW + 10));

      // 原版梨形奶蛙绘制原点在 y = -cs * 0.04，头顶上沿约在 -r * 0.95（含呼吸余量取 -r * 1.04）
      var headTopLocal = -cs * 0.04 - r * 1.04;
      var headGap = Math.max(6, Math.round(cs * 0.15));
      var bx = 0;
      var by = headTopLocal - headGap - bh * 0.5;

      // 若终点格紧贴画布顶边或顶栏，自动避让至底座正下方；若下方同样贴边则避让至左侧
      var safeTop = Math.max(6, (layout.hudTop != null ? layout.hudTop : 8) + 2);
      var safeBottom = layout.canvasH - Math.max(6, (layout.hudBottom != null ? layout.hudBottom : 8) + 2);
      if (p.y + by - bh * 0.5 < safeTop) {
        var pedestalBottomLocal = cs * 0.52;
        var belowGap = Math.max(4, Math.round(cs * 0.1));
        var belowBy = pedestalBottomLocal + belowGap + bh * 0.5;
        if (p.y + belowBy + bh * 0.5 <= safeBottom) {
          bx = 0;
          by = belowBy;
        } else {
          var sideGap = Math.max(5, Math.round(cs * 0.12));
          bx = -(r * 0.88 + sideGap + bw * 0.5);
          by = -cs * 0.04;
        }
      }

      // 画布边界防裁切钳制
      var edgePad = 6;
      var clampedWorldX = Math.max(edgePad + bw * 0.5, Math.min(layout.canvasW - edgePad - bw * 0.5, p.x + bx));
      var clampedWorldY = Math.max(edgePad + bh * 0.5, Math.min(layout.canvasH - edgePad - bh * 0.5, p.y + by));
      bx = clampedWorldX - p.x;
      by = clampedWorldY - p.y;

      var br = bh * 0.5;
      ctx.fillStyle = hpVal <= 3 ? '#ff4d42' : '#fffdf4';
      ctx.strokeStyle = hpVal <= 3 ? '#9e1c14' : '#e6a52c';
      ctx.lineWidth = 1.8;
      fillRoundRect(ctx, bx - bw * 0.5, by - bh * 0.5, bw, bh, br);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = hpVal <= 3 ? '#ffffff' : '#b84226';
      ctx.fillText(hpTxt, bx, by + 0.5);
    }

    ctx.restore();
  }

  // ==================== 模块 10：弹道、激光、特效、飞金币、聚光与彩带 ====================
  function drawProjectiles(ctx, layout, projectiles, time) {
    if (!projectiles || !projectiles.length) return;
    var cs = layout.cellSize;

    for (var i = 0; i < projectiles.length; i++) {
      var pr = projectiles[i];
      var x = layout.offsetX + pr.x * cs;
      var y = layout.offsetY + pr.y * cs;
      ctx.save();
      ctx.translate(x, y);
      if (pr.angle != null) ctx.rotate(pr.angle);

      switch (pr.type) {
        case 'gold_arrow':
          // 三层金光穿云箭 + 尾羽
          ctx.strokeStyle = pr.crit ? 'rgba(255, 200, 32, 0.52)' : 'rgba(255, 224, 96, 0.4)';
          ctx.lineWidth = pr.crit ? 8 : 5.5;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(-28, 0); ctx.lineTo(6, 0); ctx.stroke();
          ctx.strokeStyle = '#fff9d2';
          ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(12, 0); ctx.stroke();
          ctx.fillStyle = pr.crit ? '#ff6f59' : '#fff5b8';
          ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-20, -4.5); ctx.lineTo(-10, -2.2); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-20, 4.5); ctx.lineTo(-10, 2.2); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pr.crit ? '#fff5b0' : '#ffd54f';
          ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(6, -5.5); ctx.lineTo(6, 5.5); ctx.closePath(); ctx.fill();
          break;

        case 'frost_wave':
          // 冰雾拖尾 + 棱光冰水球
          ctx.fillStyle = 'rgba(130, 232, 255, 0.34)';
          ctx.beginPath(); ctx.ellipse(-10, 0, 12, 6, 0, 0, TWO_PI); ctx.fill();
          ctx.fillStyle = 'rgba(88, 214, 255, 0.9)';
          ctx.strokeStyle = '#e0faff';
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, TWO_PI); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(2.5, -2.5, 3.2, 0, TWO_PI); ctx.fill();
          break;

        case 'tidal_shell':
          // 浪花尾迹 + 粉青扇贝弹
          ctx.strokeStyle = 'rgba(123, 232, 224, 0.55)';
          ctx.lineWidth = 4.5;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-2, 0); ctx.stroke();
          ctx.fillStyle = '#ffd0e0';
          ctx.strokeStyle = '#38a8b5';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(0, 0, 8.8, 0, TWO_PI); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(180, 96, 128, 0.55)';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.moveTo(-3, -4); ctx.lineTo(5, -2); ctx.moveTo(-3, 4); ctx.lineTo(5, 2); ctx.stroke();
          break;

        case 'venom_orb':
          // 紫毒液滴落尾迹 + 荧光毒球
          ctx.fillStyle = 'rgba(180, 84, 232, 0.45)';
          ctx.beginPath(); ctx.arc(-11, 2, 4.2, 0, TWO_PI); ctx.arc(-18, -1.5, 2.5, 0, TWO_PI); ctx.fill();
          ctx.fillStyle = '#a842e0';
          ctx.strokeStyle = '#5e148a';
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(0, 0, 7.8, 0, TWO_PI); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#f5c2ff';
          ctx.beginPath(); ctx.arc(-2.2, -2.2, 2.8, 0, TWO_PI); ctx.fill();
          break;

        case 'twin_star':
          // 彗星金蓝尾迹 + 旋转倒角金星
          ctx.strokeStyle = 'rgba(128, 216, 255, 0.48)';
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(-2, 0); ctx.stroke();
          ctx.rotate((time || 0) * 10);
          ctx.fillStyle = '#ffe559';
          ctx.strokeStyle = '#d48208';
          ctx.lineWidth = 1.3;
          drawStarShape(ctx, 0, 0, 5, 8.6, 4.0);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fffef0';
          ctx.beginPath(); ctx.arc(-1.5, -1.8, 2, 0, TWO_PI); ctx.fill();
          break;

        case 'pearl_disc':
          // 双弧回旋光痕 + 虹彩珍珠圆盘
          ctx.rotate((time || 0) * 14);
          ctx.strokeStyle = 'rgba(255, 168, 204, 0.65)';
          ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 0.72); ctx.stroke();
          ctx.beginPath(); ctx.arc(0, 0, 12, Math.PI, Math.PI * 1.72); ctx.stroke();
          ctx.fillStyle = '#fff6fc';
          ctx.strokeStyle = '#ff7eb0';
          ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, TWO_PI); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(-2.5, -2.5, 2.8, 0, TWO_PI); ctx.fill();
          break;

        case 'clover_heavy':
          // 旋风绿光圈 + 真实心形四叶草重锤
          ctx.strokeStyle = 'rgba(130, 232, 86, 0.45)';
          ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(0, 0, 12.5, 0, TWO_PI); ctx.stroke();
          ctx.rotate((time || 0) * 9);
          for (var c = 0; c < 4; c++) {
            drawHeartLeaf(ctx, 8.2, c * Math.PI * 0.5, '#c2ff7d', '#4eb835', '#256e17');
          }
          break;

        case 'holy_wheat':
          // 金尘拖尾 + 饱满金麦穗粒
          ctx.fillStyle = 'rgba(255, 232, 128, 0.36)';
          ctx.beginPath(); ctx.ellipse(-10, 0, 10, 3.8, 0, 0, TWO_PI); ctx.fill();
          ctx.fillStyle = '#fff29c';
          ctx.strokeStyle = '#cc840e';
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.ellipse(0, 0, 9.5, 4.8, 0, 0, TWO_PI); ctx.fill(); ctx.stroke();
          break;

        case 'twin_fish':
          // 水波尾迹 + 立体小锦鲤
          ctx.strokeStyle = pr.color === '#62c4ff' ? 'rgba(98, 196, 255, 0.45)' : 'rgba(255, 142, 182, 0.45)';
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(-6, 0); ctx.stroke();
          drawMiniFish(ctx, 0, 0, 8.8, pr.color || '#ff8eb6', '#ffffff', false);
          break;

        default:
          // 白羊绒毛球：柔和奶油绒毛拖尾
          ctx.fillStyle = 'rgba(255, 250, 232, 0.45)';
          ctx.beginPath(); ctx.ellipse(-9, 0, 9, 4.5, 0, 0, TWO_PI); ctx.fill();
          ctx.fillStyle = '#fffdf5';
          ctx.strokeStyle = '#d9bc89';
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(0, 0, 6.4, 0, TWO_PI); ctx.fill(); ctx.stroke();
          break;
      }

      ctx.restore();
    }
  }

  function drawBeams(ctx, layout, beams, time) {
    if (!beams || !beams.length) return;
    var cs = layout.cellSize;
    var flicker = 1 + 0.16 * Math.sin((time || 0) * 28);

    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < beams.length; i++) {
      var b = beams[i];
      var x1 = layout.offsetX + b.x1 * cs;
      var y1 = layout.offsetY + b.y1 * cs;
      var x2 = layout.offsetX + b.x2 * cs;
      var y2 = layout.offsetY + b.y2 * cs;
      var w = (b.width || 6) * flicker;

      ctx.strokeStyle = b.outerColor || 'rgba(255, 214, 70, 0.42)';
      ctx.lineWidth = w * 2.1;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = b.coreColor || '#fffbe0';
      ctx.lineWidth = w * 0.72;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // 锁定预热过载电弧（ramp > 1.7 时叠加白芯锯齿电弧）
      if ((b.ramp || 1) > 1.7) {
        var bdx = x2 - x1;
        var bdy = y2 - y1;
        var blen = Math.sqrt(bdx * bdx + bdy * bdy) || 1;
        var bnx = -bdy / blen;
        var bny = bdx / blen;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        var segs = Math.max(4, Math.min(10, Math.round(blen / 24)));
        for (var sg = 1; sg < segs; sg++) {
          var st = sg / segs;
          var jitter = Math.sin((time || 0) * 42 + sg * 2.7 + i) * 5.2;
          ctx.lineTo(x1 + bdx * st + bnx * jitter, y1 + bdy * st + bny * jitter);
        }
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      ctx.fillStyle = '#fff8b8';
      ctx.beginPath();
      ctx.arc(x2, y2, w * 1.15, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawEffects(ctx, layout, effects) {
    if (!effects || !effects.length) return;
    var cs = layout.cellSize;

    for (var i = 0; i < effects.length; i++) {
      var ef = effects[i];
      var p = Math.max(0, Math.min(1, ef.progress != null ? ef.progress : (1 - ef.life / (ef.maxLife || 1))));
      var alpha = Math.max(0, 1 - p);
      var x = layout.offsetX + ef.x * cs;
      var y = layout.offsetY + ef.y * cs;
      var maxR = (ef.radius || 0.8) * cs;

      ctx.save();
      ctx.globalAlpha = alpha;
      if (ef.type === 'ring' || ef.type === 'sonic' || ef.type === 'frost' || ef.type === 'poison') {
        var curR = maxR * (0.25 + 0.75 * p);
        ctx.fillStyle = ef.fillColor || (
          ef.type === 'frost' ? 'rgba(116, 230, 255, 0.35)' :
          ef.type === 'poison' ? 'rgba(180, 90, 240, 0.32)' :
          'rgba(255, 218, 92, 0.28)'
        );
        ctx.beginPath();
        ctx.arc(x, y, curR, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = ef.color || '#ffe46b';
        ctx.lineWidth = Math.max(1.5, 4 * (1 - p));
        ctx.stroke();
      } else {
        ctx.fillStyle = ef.color || '#ffe46b';
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.5, (ef.size || 5) * (1 - p * 0.6)), 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawCoinFlies(ctx, layout, coinFlies) {
    if (!coinFlies || !coinFlies.length) return;
    var cs = layout.cellSize;
    for (var i = 0; i < coinFlies.length; i++) {
      var cf = coinFlies[i];
      var t = Math.max(0, Math.min(1, cf.t || 0));
      var sx = layout.offsetX + cf.startX * cs;
      var sy = layout.offsetY + cf.startY * cs;
      var tx = cf.targetPxX != null ? cf.targetPxX : (layout.offsetX + cs * 1.4);
      var ty = cf.targetPxY != null ? cf.targetPxY : 26;
      var inv = 1 - t;
      var mx = (sx + tx) * 0.5;
      var my = Math.min(sy, ty) - 48;
      var cx = inv * inv * sx + 2 * inv * t * mx + t * t * tx;
      var cy = inv * inv * sy + 2 * inv * t * my + t * t * ty;

      var spinScale = Math.max(0.24, Math.abs(Math.cos(t * 14 + (cf.spin || 0))));
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(spinScale, 1);
      ctx.fillStyle = '#ffd53d';
      ctx.strokeStyle = '#a86408';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 8.2, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 245, 168, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, 5.2, 0, TWO_PI);
      ctx.stroke();
      ctx.fillStyle = '#fff9c4';
      ctx.beginPath();
      ctx.arc(-2, -2, 2.8, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawFloatingTexts(ctx, layout, floatingTexts) {
    if (!floatingTexts || !floatingTexts.length) return;
    var cs = layout.cellSize;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (var i = 0; i < floatingTexts.length; i++) {
      var ft = floatingTexts[i];
      var maxL = ft.maxLife || 0.8;
      var prog = Math.max(0, Math.min(1, 1 - ft.life / maxL));
      var alpha = Math.max(0, Math.min(1, ft.life / (maxL * 0.45)));
      // 弹性跳字缩放曲线（初帧放大回弹至 1.0）
      var popScale = 1.0;
      if (prog < 0.22) {
        var sp = prog / 0.22;
        popScale = ft.crit ? (0.75 + Math.sin(sp * Math.PI * 0.72) * 0.72) : (0.86 + Math.sin(sp * Math.PI * 0.68) * 0.34);
      }
      var x = layout.offsetX + ft.x * cs;
      var y = layout.offsetY + ft.y * cs;
      var size = Math.round((ft.crit ? 17 : (ft.size || 13)) * popScale);

      ctx.globalAlpha = alpha;
      ctx.font = '900 ' + size + 'px "Trebuchet MS", "PingFang SC", sans-serif';
      ctx.strokeStyle = 'rgba(48, 24, 6, 0.88)';
      ctx.lineWidth = ft.crit ? 3.8 : 3.0;
      ctx.strokeText(ft.text, x, y);
      ctx.fillStyle = ft.color || (ft.crit ? '#ffea66' : '#ffffff');
      ctx.fillText(ft.text, x, y);
    }
    ctx.restore();
  }

  function drawVictorySpotlight(ctx, layout, endCell, time) {
    if (!endCell) return;
    var p = gridToWorld(layout, endCell.col, endCell.row);
    var cs = layout.cellSize;
    var rInner = cs * 1.15;
    var rOuter = Math.max(layout.canvasW, layout.canvasH) * 0.72;
    var pulse = 1 + 0.05 * Math.sin((time || 0) * 6);

    ctx.save();
    // 聚光柔化暗角
    var spot = ctx.createRadialGradient(p.x, p.y - cs * 0.1, rInner * 0.45 * pulse, p.x, p.y - cs * 0.1, rOuter);
    spot.addColorStop(0, 'rgba(255, 250, 196, 0.0)');
    spot.addColorStop(0.24, 'rgba(255, 234, 128, 0.1)');
    spot.addColorStop(0.55, 'rgba(28, 18, 6, 0.34)');
    spot.addColorStop(1, 'rgba(18, 12, 4, 0.56)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, layout.canvasW, layout.canvasH);

    // 舞台顶光金色尘埃光柱
    var beamG = ctx.createLinearGradient(p.x, 0, p.x, p.y + cs * 0.5);
    beamG.addColorStop(0, 'rgba(255, 248, 190, 0.24)');
    beamG.addColorStop(1, 'rgba(255, 232, 128, 0)');
    ctx.fillStyle = beamG;
    ctx.beginPath();
    ctx.moveTo(p.x - cs * 0.55, 0);
    ctx.lineTo(p.x + cs * 0.55, 0);
    ctx.lineTo(p.x + cs * 1.35, p.y + cs * 0.55);
    ctx.lineTo(p.x - cs * 1.35, p.y + cs * 0.55);
    ctx.closePath();
    ctx.fill();
    for (var sd = 0; sd < 8; sd++) {
      var sdx = p.x + Math.sin((time || 0) * 1.4 + sd * 1.7) * cs * 0.8;
      var sdy = ((time || 0) * 28 + sd * 48) % Math.max(120, p.y + cs * 0.3);
      ctx.fillStyle = 'rgba(255, 250, 200, 0.65)';
      ctx.beginPath(); ctx.arc(sdx, sdy, 2.2, 0, TWO_PI); ctx.fill();
    }
    ctx.restore();
  }

  function drawConfetti(ctx, confetti) {
    if (!confetti || !confetti.length) return;
    ctx.save();
    for (var i = 0; i < confetti.length; i++) {
      var c = confetti[i];
      var alpha = Math.max(0, Math.min(1, c.life != null ? (c.life / (c.maxLife || 1)) * 1.6 : 1));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot || 0);
      var flip = Math.cos((c.spinPhase || 0) + (c.rot || 0) * 1.8);
      ctx.scale(1, Math.max(0.22, Math.abs(flip)));
      ctx.fillStyle = c.color || '#ffd23f';
      var w = c.w || 9;
      var h = c.h || 5;
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
      ctx.restore();
    }
    ctx.restore();
  }

  // ==================== 主帧绘制总入口 ====================
  function renderFrame(ctx, canvasW, canvasH, state) {
    var cfg = global.NaiwaDefenseConfig;
    var stage = (state && state.stage) || (cfg && cfg.STAGES && cfg.STAGES[0]);
    if (!stage) return null;

    var layout = computeLayout(canvasW, canvasH, state && state.layoutOpts);
    var time = (state && state.time) || 0;
    var focus = state && state.focusTarget;
    var shakeX = (state && state.shakeX) || 0;
    var shakeY = (state && state.shakeY) || 0;
    var hasShake = Math.abs(shakeX) > 0.02 || Math.abs(shakeY) > 0.02;

    if (hasShake) {
      ctx.save();
      ctx.translate(shakeX, shakeY);
    }

    drawBackgroundAndMap(ctx, layout, stage, state, time);

    var obstacles = (state && state.obstacles) || [];
    for (var o = 0; o < obstacles.length; o++) {
      var ob = obstacles[o];
      var isObsFocused = Boolean(focus && focus.kind === 'obstacle' && focus.ref === ob);
      drawObstacle(ctx, layout, ob, time, isObsFocused);
    }

    var towers = (state && state.towers) || [];
    var selTower = state && state.selectedTower;
    for (var t = 0; t < towers.length; t++) {
      drawTower(ctx, layout, towers[t], time, selTower === towers[t]);
    }

    var naiwaState = state && state.naiwaState;
    var isVictoryLaugh = Boolean(naiwaState && naiwaState.mood === 'victory');
    if (!isVictoryLaugh) {
      drawEndNaiwa(ctx, layout, stage.endCell, naiwaState, time);
    }

    var enemies = (state && state.enemies) || [];
    if (enemies.length > 0) {
      enemySortBuf.length = enemies.length;
      for (var ei = 0; ei < enemies.length; ei++) {
        enemySortBuf[ei] = enemies[ei];
      }
      enemySortBuf.sort(function (a, b) { return a.y - b.y; });
      for (var e = 0; e < enemySortBuf.length; e++) {
        var en = enemySortBuf[e];
        var isEnFocused = Boolean(focus && focus.kind === 'enemy' && focus.ref === en);
        drawEnemy(ctx, layout, en, time, isEnFocused);
      }
    }

    drawBeams(ctx, layout, state && state.beams, time);
    drawProjectiles(ctx, layout, state && state.projectiles, time);
    drawEffects(ctx, layout, state && state.effects);
    drawCoinFlies(ctx, layout, state && state.coinFlies);
    drawFloatingTexts(ctx, layout, state && state.floatingTexts);

    if (hasShake) {
      ctx.restore();
    }

    if (isVictoryLaugh) {
      drawVictorySpotlight(ctx, layout, stage.endCell, time);
      drawEndNaiwa(ctx, layout, stage.endCell, naiwaState, time);
    } else if (state && state.phase === 'defeat') {
      // 失败冷灰暗角氛围
      var defG = ctx.createRadialGradient(canvasW * 0.5, canvasH * 0.5, Math.min(canvasW, canvasH) * 0.25, canvasW * 0.5, canvasH * 0.5, Math.max(canvasW, canvasH) * 0.75);
      defG.addColorStop(0, 'rgba(32, 44, 62, 0.08)');
      defG.addColorStop(1, 'rgba(14, 20, 34, 0.52)');
      ctx.fillStyle = defG;
      ctx.fillRect(0, 0, canvasW, canvasH);
    }
    if (state && state.confetti && state.confetti.length) {
      drawConfetti(ctx, state.confetti);
    }

    return layout;
  }

  global.NaiwaDefenseRenderer = {
    SPRITE_SIZE: SPRITE_SIZE,
    SPRITE_REF_R: SPRITE_REF_R,
    THEME_PALETTES: THEME_PALETTES,
    getHitFlashSprite: getHitFlashSprite,
    computeLayout: computeLayout,
    gridToWorld: gridToWorld,
    worldToGrid: worldToGrid,
    drawClayNaiwaBody: drawClayNaiwaBody,
    drawLaughingNaiwaPose: drawLaughingNaiwaPose,
    drawGoldSaintBody: drawGoldSaintBody,
    drawTower: drawTower,
    drawTowerIcon: drawTowerIcon,
    drawBossIcon: drawBossIcon,
    drawObstacle: drawObstacle,
    drawEnemy: drawEnemy,
    drawEndNaiwa: drawEndNaiwa,
    drawProjectiles: drawProjectiles,
    drawBeams: drawBeams,
    drawEffects: drawEffects,
    drawCoinFlies: drawCoinFlies,
    drawFloatingTexts: drawFloatingTexts,
    drawVictorySpotlight: drawVictorySpotlight,
    drawConfetti: drawConfetti,
    renderFrame: renderFrame
  };
})(typeof window !== 'undefined' ? window : globalThis);
