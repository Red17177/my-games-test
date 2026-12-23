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
        // ===== 白羊座·穆：硕大环纹黄金卷羊角+额心两点红眉纹+深绿下摆+白披风+星晶权杖 =====
        drawSaintArmorCore(ctx, r, { capeColor: '#f7f4ec', capeShadow: '#d4cfc2', gemColor: '#78e678', underSuitColor: '#2d5c2b' });
        // 眉心标志性两点朱砂红圆点
        ctx.fillStyle = '#c93838';
        ctx.beginPath();
        ctx.arc(-r * 0.12, -r * 0.6, r * 0.048, 0, TWO_PI);
        ctx.arc(r * 0.12, -r * 0.6, r * 0.048, 0, TWO_PI);
        ctx.fill();
        // 左右硕大卷曲黄金羊角 + 肩角
        var aSides = [-1, 1];
        for (var as = 0; as < 2; as++) {
          ctx.save();
          ctx.scale(aSides[as], 1);
          ctx.strokeStyle = '#995c09';
          ctx.lineWidth = r * 0.3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(-r * 0.66, -r * 0.78, r * 0.3, -0.2, Math.PI * 1.32);
          ctx.stroke();
          ctx.strokeStyle = '#ffd954';
          ctx.lineWidth = r * 0.22;
          ctx.beginPath();
          ctx.arc(-r * 0.66, -r * 0.79, r * 0.3, -0.1, Math.PI * 1.24);
          ctx.stroke();
          // 头顶向上尖冠
          ctx.restore();
        }
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.28); ctx.lineTo(r * 0.16, -r * 0.82); ctx.lineTo(-r * 0.16, -r * 0.82);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 左手持星晶权杖
        ctx.strokeStyle = '#c99738';
        ctx.lineWidth = Math.max(2.2, r * 0.07);
        ctx.beginPath();
        ctx.moveTo(r * 0.64, r * 0.28);
        ctx.lineTo(r * 0.98, -r * 0.16);
        ctx.stroke();
        ctx.fillStyle = '#c8f8ff';
        drawStarShape(ctx, r * 1.0, -r * 0.2, 4, r * 0.22, r * 0.09);
        ctx.fill();
        break;
      }

      case 'taurus': {
        // ===== 金牛座·阿鲁迪巴：巨型上翘黄金牛角+尖刺巨肩甲+标志性双臂交叉抱胸 =====
        drawSaintArmorCore(ctx, r, { noCape: true, gemColor: '#ffbf3f', underSuitColor: '#3b2b1a' });
        // 霸气上翘黄金大牛角 + 额头三棱尖刺
        var tS = [-1, 1];
        for (var ti = 0; ti < 2; ti++) {
          var sg = tS[ti];
          ctx.fillStyle = gold;
          ctx.strokeStyle = goldDark;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(sg * r * 0.44, -r * 0.72);
          ctx.quadraticCurveTo(sg * r * 1.02, -r * 0.88, sg * r * 0.84, -r * 1.32);
          ctx.quadraticCurveTo(sg * r * 0.74, -r * 0.98, sg * r * 0.48, -r * 0.56);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = gold;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.18); ctx.lineTo(r * 0.14, -r * 0.78); ctx.lineTo(-r * 0.14, -r * 0.78);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 标志性厚重双臂交叉抱胸（高度还原图 6 阿鲁迪巴！）
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.6;
        ctx.save();
        ctx.rotate(0.18);
        fillRoundRect(ctx, -r * 0.62, r * 0.04, r * 1.16, r * 0.24, r * 0.1);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.save();
        ctx.rotate(-0.18);
        fillRoundRect(ctx, -r * 0.54, r * 0.06, r * 1.16, r * 0.24, r * 0.1);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        break;
      }

      case 'gemini': {
        // ===== 双子座·撒加：双子双小人并肩高冠+蓝灰披风+正中双手共托蓝紫银河星云 =====
        var gSides = [-1, 1];
        for (var gs = 0; gs < 2; gs++) {
          var gsg = gSides[gs];
          ctx.save();
          ctx.translate(gsg * r * 0.56, r * 0.06);
          ctx.scale(0.68, 0.68);
          drawSaintArmorCore(ctx, r, { capeColor: '#6f82a3', capeShadow: '#425270', gemColor: '#ff4242', mouthMood: 'open' });
          // 高耸方形双面黄金战盔与额头红宝石
          ctx.fillStyle = gold;
          ctx.strokeStyle = goldDark;
          ctx.lineWidth = 1.8;
          fillRoundRect(ctx, -r * 0.58, -r * 1.24, r * 1.16, r * 0.64, r * 0.14);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#e62e3d';
          ctx.beginPath();
          ctx.moveTo(0, -r * 1.06); ctx.lineTo(r * 0.14, -r * 0.88); ctx.lineTo(0, -r * 0.72); ctx.lineTo(-r * 0.14, -r * 0.88);
          ctx.closePath();
          ctx.fill();
          // 外侧高举小金臂
          ctx.fillStyle = gold;
          ctx.beginPath();
          ctx.ellipse(gsg * r * 0.84, -r * 0.22, r * 0.28, r * 0.16, -gsg * 0.65, 0, TWO_PI);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        // 中央旋转蓝紫银河异次元星云球
        var galG = ctx.createRadialGradient(0, r * 0.2, 2, 0, r * 0.2, r * 0.36);
        galG.addColorStop(0, '#ffffff');
        galG.addColorStop(0.32, '#9eb5ff');
        galG.addColorStop(0.68, '#5f46bd');
        galG.addColorStop(1, 'rgba(34, 20, 88, 0)');
        ctx.fillStyle = galG;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.2, r * 0.36, r * 0.24, -0.3, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'cancer': {
        // ===== 巨蟹座·迪斯马斯克：六刺尖锐黄金蟹盔+蓝金交叉胸纹+手中幽蓝积尸气冥火 =====
        drawSaintArmorCore(ctx, r, { noCape: true, gemColor: '#56c2ff', underSuitColor: '#2d3f63' });
        // 胸甲标志性蓝金圣纹
        ctx.fillStyle = '#3b6db8';
        ctx.beginPath();
        ctx.moveTo(-r * 0.34, r * 0.04); ctx.lineTo(0, r * 0.22); ctx.lineTo(r * 0.34, r * 0.04);
        ctx.lineTo(0, r * 0.36);
        ctx.closePath();
        ctx.fill();
        // 六根锋利向外放射的巨蟹战盔棘刺
        var spikes = [
          [-0.45, -0.82, -0.58, -1.32], [0.45, -0.82, 0.58, -1.32],
          [-0.56, -0.66, -0.98, -1.04], [0.56, -0.66, 0.98, -1.04],
          [-0.58, -0.48, -1.02, -0.68], [0.58, -0.48, 1.02, -0.68]
        ];
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.4;
        for (var sp = 0; sp < spikes.length; sp++) {
          ctx.beginPath();
          ctx.moveTo(spikes[sp][0] * r, spikes[sp][1] * r - r * 0.07);
          ctx.lineTo(spikes[sp][2] * r, spikes[sp][3] * r);
          ctx.lineTo(spikes[sp][0] * r, spikes[sp][1] * r + r * 0.07);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        // 额心鲜红宝石
        ctx.fillStyle = '#ff3648';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.84, r * 0.11, r * 0.14, 0, 0, TWO_PI);
        ctx.fill();
        // 左手托起幽蓝+金白积尸气冥火
        var mfG = ctx.createRadialGradient(r * 0.72, r * 0.02, 2, r * 0.72, r * 0.02, r * 0.34);
        mfG.addColorStop(0, '#ffffff');
        mfG.addColorStop(0.4, '#ffe87a');
        mfG.addColorStop(0.72, '#5ccfff');
        mfG.addColorStop(1, 'rgba(40, 120, 255, 0)');
        ctx.fillStyle = mfG;
        ctx.beginPath();
        ctx.arc(r * 0.72, r * 0.02, r * 0.34, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'leo': {
        // ===== 狮子座·艾欧里亚：狮鬃火焰金盔+青蓝菱形额宝/胸宝+鲜红披风+光速拳闪电 =====
        drawSaintArmorCore(ctx, r, { capeColor: '#d92626', capeShadow: '#7d1010', gemColor: '#48dcff' });
        // 狮鬃火焰多层金盔冠
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-r * 0.62, -r * 0.56);
        ctx.lineTo(-r * 0.76, -r * 0.96);
        ctx.lineTo(-r * 0.42, -r * 0.88);
        ctx.lineTo(-r * 0.34, -r * 1.18);
        ctx.lineTo(0, -r * 1.0);
        ctx.lineTo(r * 0.34, -r * 1.18);
        ctx.lineTo(r * 0.42, -r * 0.88);
        ctx.lineTo(r * 0.76, -r * 0.96);
        ctx.lineTo(r * 0.62, -r * 0.56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 大型青蓝菱形额头宝石
        ctx.fillStyle = '#4be3ff';
        ctx.strokeStyle = '#186a8c';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.12); ctx.lineTo(r * 0.16, -r * 0.9); ctx.lineTo(0, -r * 0.68); ctx.lineTo(-r * 0.16, -r * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 闪电光速拳右拳金甲与电弧
        var lG = ctx.createRadialGradient(-r * 0.86, r * 0.14, 2, -r * 0.86, r * 0.14, r * 0.46);
        lG.addColorStop(0, '#ffffff');
        lG.addColorStop(0.45, '#ffe559');
        lG.addColorStop(1, 'rgba(255, 168, 0, 0)');
        ctx.fillStyle = lG;
        ctx.beginPath();
        ctx.arc(-r * 0.86, r * 0.14, r * 0.46, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.beginPath();
        ctx.arc(-r * 0.8, r * 0.16, r * 0.2, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'virgo': {
        // ===== 处女座·沙加：脑后佛光柔金圆轮+双翘火焰莲冠+闭目微笑+黄金念珠+盘坐盛开莲台 =====
        // 背后柔和佛光轮
        var haloG = ctx.createRadialGradient(0, -r * 0.48, r * 0.42, 0, -r * 0.48, r * 1.08);
        haloG.addColorStop(0, 'rgba(255, 248, 196, 0.82)');
        haloG.addColorStop(0.65, 'rgba(255, 224, 118, 0.36)');
        haloG.addColorStop(1, 'rgba(255, 212, 74, 0)');
        ctx.fillStyle = haloG;
        ctx.beginPath();
        ctx.arc(0, -r * 0.48, r * 1.08, 0, TWO_PI);
        ctx.fill();

        drawSaintArmorCore(ctx, r, { noCape: true, hideLegs: true, eyesMood: 'serene', gemColor: '#ff4f6a' });

        // 盛开多层立体黄金莲花宝座（7 瓣立体花瓣）
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.4;
        var petals = [-0.72, -0.48, -0.24, 0, 0.24, 0.48, 0.72];
        for (var p = 0; p < petals.length; p++) {
          var px = petals[p] * r;
          var py = r * (0.76 - Math.abs(petals[p]) * 0.12);
          ctx.beginPath();
          ctx.ellipse(px, py, r * 0.25, r * 0.17, petals[p] * 0.45, 0, TWO_PI);
          ctx.fill();
          ctx.stroke();
        }

        // 胸前双手合十 + 垂挂黄金佛珠念珠
        ctx.strokeStyle = '#c47b0e';
        ctx.lineWidth = 1.6;
        for (var b = 0; b < 9; b++) {
          var ba = 0.2 + (b / 8) * (Math.PI - 0.4);
          var bx = Math.cos(ba) * r * 0.22;
          var by = r * 0.08 + Math.sin(ba) * r * 0.34;
          ctx.fillStyle = b % 2 === 0 ? '#ffe56b' : '#e69b1a';
          ctx.beginPath();
          ctx.arc(bx, by, r * 0.06, 0, TWO_PI);
          ctx.fill();
          ctx.stroke();
        }

        // 优雅上扬双侧火焰莲冠 + 红宝石
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.beginPath();
        ctx.moveTo(-r * 0.56, -r * 0.56);
        ctx.quadraticCurveTo(-r * 0.78, -r * 1.06, -r * 0.44, -r * 1.24);
        ctx.quadraticCurveTo(-r * 0.42, -r * 0.88, 0, -r * 0.94);
        ctx.quadraticCurveTo(r * 0.42, -r * 0.88, r * 0.44, -r * 1.24);
        ctx.quadraticCurveTo(r * 0.78, -r * 1.06, r * 0.56, -r * 0.56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e62e4c';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.82, r * 0.09, r * 0.14, 0, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'libra': {
        // ===== 天秤座·童虎：背后交叉黄金双枪+龙纹双角金盔+右手黄金圣剑+左手浮雕圆盾 =====
        // 背后交叉黄金双枪
        ctx.strokeStyle = '#d99818';
        ctx.lineWidth = Math.max(2.6, r * 0.085);
        ctx.beginPath();
        ctx.moveTo(-r * 0.92, -r * 0.88); ctx.lineTo(r * 0.72, r * 0.56);
        ctx.moveTo(r * 0.92, -r * 0.88); ctx.lineTo(-r * 0.72, r * 0.56);
        ctx.stroke();
        ctx.fillStyle = '#fff3a8';
        ctx.beginPath();
        ctx.moveTo(-r * 1.04, -r * 1.0); ctx.lineTo(-r * 0.8, -r * 0.88); ctx.lineTo(-r * 0.92, -r * 0.76);
        ctx.moveTo(r * 1.04, -r * 1.0); ctx.lineTo(r * 0.8, -r * 0.88); ctx.lineTo(r * 0.92, -r * 0.76);
        ctx.closePath();
        ctx.fill();

        drawSaintArmorCore(ctx, r, { noCape: true, gemColor: '#ffe04d' });

        // 威严龙角黄金战盔
        ctx.strokeStyle = '#e6aa22';
        ctx.lineWidth = r * 0.13;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, -r * 0.82); ctx.quadraticCurveTo(-r * 0.66, -r * 1.18, -r * 0.28, -r * 1.24);
        ctx.moveTo(r * 0.42, -r * 0.82); ctx.quadraticCurveTo(r * 0.66, -r * 1.18, r * 0.28, -r * 1.24);
        ctx.stroke();

        // 右手斜持黄金圣剑
        ctx.save();
        ctx.translate(-r * 0.8, r * 0.22);
        ctx.rotate(-0.72);
        ctx.fillStyle = makeGoldMetalGrad(ctx, -r * 0.1, -r * 0.8, r * 0.1, r * 0.1);
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.88); ctx.lineTo(r * 0.12, -r * 0.16); ctx.lineTo(-r * 0.12, -r * 0.16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillRect(-r * 0.22, -r * 0.18, r * 0.44, r * 0.09);
        ctx.restore();

        // 左手浮雕黄金圆盾
        var shG = makeGoldMetalGrad(ctx, r * 0.56, -r * 0.08, r * 1.18, r * 0.54);
        ctx.fillStyle = shG;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(r * 0.86, r * 0.24, r * 0.3, r * 0.38, -0.18, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(r * 0.86, r * 0.24, r * 0.16, r * 0.22, -0.18, 0, TWO_PI);
        ctx.stroke();
        break;
      }

      case 'scorpio': {
        // ===== 天蝎座·米罗：流线尖锐金盔+高翘分节黄金蝎尾+暗红披风+猩红毒针星芒 =====
        // 分节黄金蝎尾高翘头顶
        var stN = [[0.28, -0.92, 0.13], [0.54, -1.08, 0.125], [0.46, -1.32, 0.12], [0.18, -1.42, 0.115], [-0.04, -1.34, 0.105]];
        for (var k = 0; k < stN.length; k++) {
          ctx.fillStyle = gold;
          ctx.strokeStyle = goldDark;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(stN[k][0] * r, stN[k][1] * r, stN[k][2] * r, 0, TWO_PI);
          ctx.fill();
          ctx.stroke();
        }
        drawSaintArmorCore(ctx, r, { capeColor: '#bd1e24', capeShadow: '#6b0b0f', gemColor: '#ff364f' });
        // 流线尖翼头盔额饰
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-r * 0.64, -r * 0.58);
        ctx.lineTo(-r * 0.72, -r * 0.98);
        ctx.lineTo(-r * 0.26, -r * 0.76);
        ctx.lineTo(0, -r * 1.06);
        ctx.lineTo(r * 0.26, -r * 0.76);
        ctx.lineTo(r * 0.72, -r * 0.98);
        ctx.lineTo(r * 0.64, -r * 0.58);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 猩红毒针闪耀指尖
        var scGlow = ctx.createRadialGradient(-r * 0.9, -r * 0.04, 1, -r * 0.9, -r * 0.04, r * 0.36);
        scGlow.addColorStop(0, '#ffffff');
        scGlow.addColorStop(0.35, '#ff3b5c');
        scGlow.addColorStop(1, 'rgba(255, 24, 60, 0)');
        ctx.fillStyle = scGlow;
        ctx.beginPath();
        ctx.arc(-r * 0.9, -r * 0.04, r * 0.36, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'sagittarius': {
        // ===== 射手座·艾俄洛斯：巨型羽毛分层黄金天使双翼+白披风+拉满黄金神弓与箭 =====
        // 背后硕大羽毛分层黄金双翼
        var swSides = [-1, 1];
        for (var sw = 0; sw < 2; sw++) {
          ctx.save();
          ctx.scale(swSides[sw], 1);
          ctx.fillStyle = gold;
          ctx.strokeStyle = goldDark;
          ctx.lineWidth = 1.3;
          var plumes = [
            [-0.5, -0.22, -1.56, -0.78, -1.32, -0.26],
            [-0.5, -0.06, -1.52, -0.28, -1.26, 0.14],
            [-0.5, 0.12, -1.42, 0.16, -1.1, 0.48],
            [-0.48, 0.26, -1.2, 0.52, -0.84, 0.66]
          ];
          for (var pl = 0; pl < plumes.length; pl++) {
            ctx.beginPath();
            ctx.moveTo(plumes[pl][0] * r, plumes[pl][1] * r);
            ctx.quadraticCurveTo(plumes[pl][2] * r, plumes[pl][3] * r, plumes[pl][4] * r, plumes[pl][5] * r);
            ctx.lineTo(plumes[pl][0] * r, plumes[pl][1] * r + r * 0.22);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }
        drawSaintArmorCore(ctx, r, { capeColor: '#faf6ec', capeShadow: '#d9d0be', gemColor: '#6be5ff' });
        // 黄金翼盔侧翼
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.beginPath();
        ctx.moveTo(-r * 0.56, -r * 0.64); ctx.lineTo(-r * 0.88, -r * 1.06); ctx.lineTo(-r * 0.42, -r * 0.84);
        ctx.moveTo(r * 0.56, -r * 0.64); ctx.lineTo(r * 0.88, -r * 1.06); ctx.lineTo(r * 0.42, -r * 0.84);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 手持拉满雕花黄金神弓与箭
        ctx.strokeStyle = '#ffd54a';
        ctx.lineWidth = Math.max(2.8, r * 0.095);
        ctx.beginPath();
        ctx.arc(r * 0.42, r * 0.04, r * 0.66, -1.02, 1.02);
        ctx.stroke();
        ctx.strokeStyle = '#fff5c4';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(r * 0.76, -r * 0.52); ctx.lineTo(r * 0.12, r * 0.04); ctx.lineTo(r * 0.76, r * 0.6);
        ctx.stroke();
        ctx.strokeStyle = '#ffe55c';
        ctx.lineWidth = Math.max(2.4, r * 0.075);
        ctx.beginPath();
        ctx.moveTo(r * 0.12, r * 0.04); ctx.lineTo(r * 1.24, -r * 0.08);
        ctx.stroke();
        break;
      }

      case 'capricorn': {
        // ===== 摩羯座·修拉：高耸内弯双角全罩战盔+修长金甲+右臂炽热圣剑 Excalibur 光刃 =====
        drawSaintArmorCore(ctx, r, { noCape: true, gemColor: '#ffd44d' });
        // 全罩高角头盔（标志性双内弯长角）
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.5;
        var capS = [-1, 1];
        for (var ci = 0; ci < 2; ci++) {
          var cg = capS[ci];
          ctx.beginPath();
          ctx.moveTo(cg * r * 0.4, -r * 0.78);
          ctx.quadraticCurveTo(cg * r * 0.68, -r * 1.26, cg * r * 0.34, -r * 1.38);
          ctx.quadraticCurveTo(cg * r * 0.46, -r * 1.06, cg * r * 0.24, -r * 0.84);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        // 右臂炽热黄金圣剑光刃
        var exG = ctx.createLinearGradient(-r * 0.62, r * 0.14, -r * 1.72, r * 0.24);
        exG.addColorStop(0, '#ffffff');
        exG.addColorStop(0.45, '#ffe55c');
        exG.addColorStop(1, 'rgba(255, 176, 0, 0)');
        ctx.fillStyle = exG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.62, r * 0.02);
        ctx.lineTo(-r * 1.72, r * 0.22);
        ctx.lineTo(-r * 0.62, r * 0.34);
        ctx.closePath();
        ctx.fill();
        break;
      }

      case 'aquarius': {
        // ===== 水瓶座·卡妙：V型双翅金冠+水蓝额宝+深湛蓝披风+胸前合掌曙光女神起手式 =====
        drawSaintArmorCore(ctx, r, { capeColor: '#2c68b8', capeShadow: '#163970', gemColor: '#66ecff' });
        // V 型双翅高冠与水蓝菱形额宝
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-r * 0.54, -r * 0.56);
        ctx.lineTo(-r * 0.68, -r * 1.18);
        ctx.lineTo(-r * 0.18, -r * 0.86);
        ctx.lineTo(0, -r * 1.08);
        ctx.lineTo(r * 0.18, -r * 0.86);
        ctx.lineTo(r * 0.68, -r * 1.18);
        ctx.lineTo(r * 0.54, -r * 0.56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#5ceeff';
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.02); ctx.lineTo(r * 0.13, -r * 0.84); ctx.lineTo(0, -r * 0.68); ctx.lineTo(-r * 0.13, -r * 0.84);
        ctx.closePath();
        ctx.fill();
        // 胸前双手合掌起手式
        ctx.fillStyle = gold;
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, r * 0.12, r * 0.24, r * 0.13, 0.38, 0, TWO_PI);
        ctx.ellipse(r * 0.24, r * 0.12, r * 0.24, r * 0.13, -0.38, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffd54a';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.04, r * 0.12, r * 0.16, 0, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'pisces': {
        // ===== 双鱼座·阿布罗狄：尖顶海鳍金盔+纯白披风+双臂微张+口叼鲜红玫瑰+飘舞花瓣 =====
        drawSaintArmorCore(ctx, r, { capeColor: '#fff7f8', capeShadow: '#d9ccd0', gemColor: '#ff476f' });
        // 高耸海鳍顶冠与侧耳鳍
        ctx.fillStyle = gold;
        ctx.strokeStyle = goldDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.32);
        ctx.lineTo(r * 0.18, -r * 0.82);
        ctx.lineTo(-r * 0.18, -r * 0.82);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 双臂优雅微张
        ctx.fillStyle = gold;
        ctx.beginPath();
        ctx.ellipse(-r * 0.78, r * 0.18, r * 0.28, r * 0.12, -0.45, 0, TWO_PI);
        ctx.ellipse(r * 0.78, r * 0.18, r * 0.28, r * 0.12, 0.45, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        // 口中横叼带绿叶的鲜艳红玫瑰（高还原图 6 阿布罗狄！）
        ctx.strokeStyle = '#2e8c2a';
        ctx.lineWidth = Math.max(2.2, r * 0.068);
        ctx.beginPath();
        ctx.moveTo(-r * 0.46, -r * 0.22);
        ctx.lineTo(r * 0.46, -r * 0.26);
        ctx.stroke();
        ctx.fillStyle = '#48b03c';
        ctx.beginPath();
        ctx.ellipse(r * 0.16, -r * 0.18, r * 0.12, r * 0.055, 0.4, 0, TWO_PI);
        ctx.fill();
        var roseG = ctx.createRadialGradient(-r * 0.46, -r * 0.28, 1, -r * 0.42, -r * 0.24, r * 0.2);
        roseG.addColorStop(0, '#ff738f');
        roseG.addColorStop(0.55, '#db1a3b');
        roseG.addColorStop(1, '#850b20');
        ctx.fillStyle = roseG;
        ctx.beginPath();
        ctx.arc(-r * 0.42, -r * 0.24, r * 0.18, 0, TWO_PI);
        ctx.fill();
        // 玫瑰花瓣漩涡纹理
        ctx.strokeStyle = '#ff9eb0';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(-r * 0.42, -r * 0.24, r * 0.09, 0.2, Math.PI * 1.5);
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
    if (bossDef.id === 'pisces') {
      // 双鱼·阿布罗狄：飘舞红玫瑰花瓣
      for (var rp = 0; rp < 5; rp++) {
        var ang = (time || 0) * 2.2 + (rp / 5) * TWO_PI;
        ctx.fillStyle = rp % 2 === 0 ? '#e62244' : '#ff6b88';
        ctx.beginPath();
        ctx.ellipse(Math.cos(ang) * r * 1.12, Math.sin(ang) * r * 0.72, r * 0.12, r * 0.07, ang, 0, TWO_PI);
        ctx.fill();
      }
    } else if (bossDef.id === 'virgo') {
      ctx.strokeStyle = 'rgba(255, 236, 130, 0.72)';
      ctx.lineWidth = Math.max(2, r * 0.07);
      ctx.beginPath();
      ctx.arc(0, -r * 0.46, r * (0.94 + pulse * 0.05), 0, TWO_PI);
      ctx.stroke();
    } else if (bossDef.id === 'aquarius') {
      ctx.strokeStyle = 'rgba(116, 236, 255, 0.68)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, r * 0.06, r * (1.02 + pulse * 0.06), 0, TWO_PI);
      ctx.stroke();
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
      for (var st = 0; st < 28; st++) {
        var sx = ((st * 197) % layout.canvasW);
        var sy = ((st * 113) % layout.canvasH);
        var tw = 0.35 + 0.55 * Math.abs(Math.sin((time || 0) * 1.6 + st));
        ctx.fillStyle = 'rgba(255, 243, 186, ' + tw.toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(sx, sy, (st % 3) * 0.8 + 1, 0, TWO_PI);
        ctx.fill();
      }
    }

    var pad = Math.max(6, cs * 0.1);
    ctx.fillStyle = 'rgba(42, 26, 8, 0.22)';
    fillRoundRect(ctx, layout.offsetX - pad, layout.offsetY - pad + 5, layout.boardW + pad * 2, layout.boardH + pad * 2, 18);
    ctx.fill();
    ctx.fillStyle = stage.theme === 'starlight' ? '#3d3778' : '#fff5d8';
    fillRoundRect(ctx, layout.offsetX - pad, layout.offsetY - pad, layout.boardW + pad * 2, layout.boardH + pad * 2, 18);
    ctx.fill();

    ctx.save();
    fillRoundRect(ctx, layout.offsetX, layout.offsetY, layout.boardW, layout.boardH, 13);
    ctx.clip();

    for (var r = 0; r < layout.rows; r++) {
      for (var c = 0; c < layout.cols; c++) {
        var tx = layout.offsetX + c * cs;
        var ty = layout.offsetY + r * cs;
        ctx.fillStyle = ((r + c) % 2 === 0) ? palette.tileA : palette.tileB;
        ctx.fillRect(tx, ty, cs + 0.5, cs + 0.5);

        var seed = (c * 31 + r * 17) % 11;
        if (seed === 0 && (!stage.roadMap || stage.roadMap[c + ',' + r] == null)) {
          ctx.fillStyle = palette.decorDot;
          ctx.beginPath();
          ctx.arc(tx + cs * 0.25, ty + cs * 0.72, Math.max(1.8, cs * 0.045), 0, TWO_PI);
          ctx.fill();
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

      tracePath();
      ctx.strokeStyle = palette.roadBorder;
      ctx.lineWidth = cs * 0.84;
      ctx.stroke();

      tracePath();
      ctx.strokeStyle = palette.roadFill;
      ctx.lineWidth = cs * 0.72;
      ctx.stroke();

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
      var gateG = ctx.createRadialGradient(sp.x, sp.y, 2, sp.x, sp.y, gateR);
      gateG.addColorStop(0, '#fff7bd');
      gateG.addColorStop(0.55, '#ff8e3c');
      gateG.addColorStop(1, '#a82314');
      ctx.fillStyle = gateG;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, gateR, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate((time || 0) * 1.4);
      ctx.strokeStyle = 'rgba(255, 250, 212, 0.85)';
      ctx.lineWidth = 1.6;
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
        var bg = ctx.createLinearGradient(-r, -r * 0.5, r, r * 0.8);
        bg.addColorStop(0, '#ffe29c');
        bg.addColorStop(1, '#d9912b');
        ctx.fillStyle = bg;
        ctx.strokeStyle = '#995c10';
        ctx.lineWidth = 1.8;
        fillRoundRect(ctx, -r * 0.84, -r * 0.54, r * 1.68, r * 1.24, r * 0.32);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#9e6214';
        var dots = [[-0.4, -0.1], [0, -0.15], [0.4, -0.1], [-0.24, 0.28], [0.24, 0.28]];
        for (var i = 0; i < dots.length; i++) {
          ctx.beginPath();
          ctx.arc(dots[i][0] * r, dots[i][1] * r, r * 0.085, 0, TWO_PI);
          ctx.fill();
        }
        break;
      }

      case 'cheese': {
        ctx.fillStyle = '#ffe159';
        ctx.strokeStyle = '#c47f10';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-r * 0.86, r * 0.62);
        ctx.lineTo(-r * 0.72, -r * 0.36);
        ctx.lineTo(r * 0.76, -r * 0.66);
        ctx.lineTo(r * 0.88, r * 0.62);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e09a19';
        ctx.beginPath();
        ctx.arc(-r * 0.28, r * 0.14, r * 0.18, 0, TWO_PI);
        ctx.arc(r * 0.3, -r * 0.08, r * 0.14, 0, TWO_PI);
        ctx.arc(r * 0.16, r * 0.36, r * 0.11, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'pine': {
        ctx.fillStyle = '#945b2b';
        fillRoundRect(ctx, -r * 0.22, r * 0.36, r * 0.44, r * 0.48, 4);
        ctx.fill();
        ctx.fillStyle = '#47ab42';
        ctx.strokeStyle = '#2d7529';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.26, r * 0.82, r * 0.42, 0, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#68cc58';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.18, r * 0.64, r * 0.38, 0, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff9e8';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.54, r * 0.44, r * 0.28, 0, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'chest': {
        var cg = ctx.createLinearGradient(-r, -r * 0.6, r, r * 0.7);
        cg.addColorStop(0, '#c77c32');
        cg.addColorStop(1, '#7d4414');
        ctx.fillStyle = cg;
        ctx.strokeStyle = '#ffd54f';
        ctx.lineWidth = 2.4;
        fillRoundRect(ctx, -r * 0.88, -r * 0.56, r * 1.76, r * 1.32, r * 0.24);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffd54f';
        ctx.fillRect(-r * 0.88, -r * 0.04, r * 1.76, r * 0.18);
        ctx.fillStyle = '#fff6c4';
        ctx.beginPath();
        ctx.arc(0, r * 0.06, r * 0.2, 0, TWO_PI);
        ctx.fill();
        var spk = 0.65 + 0.35 * Math.sin((time || 0) * 5);
        ctx.fillStyle = 'rgba(255, 248, 184, ' + spk.toFixed(2) + ')';
        drawStarShape(ctx, r * 0.56, -r * 0.54, 4, r * 0.22, r * 0.08);
        ctx.fill();
        break;
      }
    }

    if (obs.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.45, obs.hitFlash * 2.5).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.86, 0, TWO_PI);
      ctx.fill();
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
      ctx.save();
      ctx.fillStyle = 'rgba(255, 244, 170, 0.16)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, rangePx, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 232, 118, 0.85)';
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
      ctx.strokeStyle = 'rgba(128, 244, 255, 0.92)';
      ctx.fillStyle = 'rgba(128, 244, 255, 0.16)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.24, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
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
      ctx.fillStyle = 'rgba(255, 252, 235, ' + Math.min(0.65, enemy.hitFlash * 4.2).toFixed(2) + ')';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.06, r * 0.9, r * 0.8, 0, 0, TWO_PI);
      ctx.fill();
    }

    var barW = enemy.isBoss ? cs * 0.94 : cs * 0.56;
    var barH = enemy.isBoss ? 7 : 5;
    var barY = enemy.isBoss ? (-r * 1.48) : (-r * 1.28);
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
      drawMiniHpBar(ctx, barCxWorld - x, barY, barW, barH, enemy.hp / enemy.maxHp, shieldRatio, '#ff5252');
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
      drawMiniHpBar(ctx, 0, barY, barW, barH, enemy.hp / enemy.maxHp, shieldRatio, '#6be04c');
    }

    if (isFocused) {
      drawFocusReticle(ctx, 0, 0, r * 1.15, time);
    }

    ctx.restore();
  }

  function drawRegularMinion(ctx, enemy, eDef, r, time) {
    ctx.fillStyle = 'rgba(42, 28, 10, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.86, r * 0.84, r * 0.28, 0, 0, TWO_PI);
    ctx.fill();

    if (eDef.isIllusion) {
      ctx.globalAlpha = 0.72;
    }

    var grad = ctx.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.1, 0, 0, r * 1.15);
    grad.addColorStop(0, '#fff9e6');
    grad.addColorStop(0.28, eDef.color);
    grad.addColorStop(1, eDef.accentColor);

    if (enemy.type === 'healer_moth') {
      var flap = Math.sin((time || 0) * 18) * 0.25;
      ctx.fillStyle = 'rgba(255, 224, 156, 0.85)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.9, -r * 0.1, r * 0.52, r * 0.34, -0.3 + flap, 0, TWO_PI);
      ctx.ellipse(r * 0.9, -r * 0.1, r * 0.52, r * 0.34, 0.3 - flap, 0, TWO_PI);
      ctx.fill();
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.08, r * 0.92, r * 0.82, 0, 0, TWO_PI);
    ctx.fill();

    if (enemy.type === 'armored_crab' || enemy.type === 'guard_golem') {
      ctx.fillStyle = '#dce6f2';
      ctx.strokeStyle = '#5f738a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -r * 0.18, r * 0.78, Math.PI, TWO_PI);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.02, r * 0.22, 0, TWO_PI);
    ctx.arc(r * 0.3, -r * 0.02, r * 0.22, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#1f2326';
    ctx.beginPath();
    ctx.arc(-r * 0.26, -r * 0.02, r * 0.11, 0, TWO_PI);
    ctx.arc(r * 0.34, -r * 0.02, r * 0.11, 0, TWO_PI);
    ctx.fill();
  }

  function drawMiniHpBar(ctx, cx, y, w, h, hpRatio, shieldRatio, fillColor) {
    var clamped = Math.max(0, Math.min(1, hpRatio || 0));
    var x = cx - w * 0.5;
    ctx.fillStyle = 'rgba(34, 22, 10, 0.76)';
    fillRoundRect(ctx, x - 1, y - 1, w + 2, h + 2, h * 0.6);
    ctx.fill();

    if (clamped > 0) {
      ctx.fillStyle = fillColor || '#6be04c';
      fillRoundRect(ctx, x, y, w * clamped, h, h * 0.5);
      ctx.fill();
    }
    if (shieldRatio > 0) {
      ctx.fillStyle = '#70eeff';
      fillRoundRect(ctx, x, y, w * Math.min(1, shieldRatio), h * 0.45, h * 0.3);
      ctx.fill();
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
          ctx.strokeStyle = 'rgba(255, 224, 96, 0.45)';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(-22, 0); ctx.lineTo(6, 0);
          ctx.stroke();
          ctx.strokeStyle = '#fff5b8';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(-14, 0); ctx.lineTo(12, 0);
          ctx.stroke();
          ctx.fillStyle = '#ffd54f';
          ctx.beginPath();
          ctx.moveTo(16, 0); ctx.lineTo(6, -5); ctx.lineTo(6, 5);
          ctx.closePath();
          ctx.fill();
          break;

        case 'frost_wave':
          ctx.fillStyle = 'rgba(102, 224, 255, 0.85)';
          ctx.beginPath();
          ctx.arc(0, 0, 8.5, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(2.5, -2.5, 3.2, 0, TWO_PI);
          ctx.fill();
          break;

        case 'tidal_shell':
          ctx.fillStyle = '#ffc7d9';
          ctx.strokeStyle = '#48b8c4';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 8.5, 0, TWO_PI);
          ctx.fill();
          ctx.stroke();
          break;

        case 'venom_orb':
          ctx.fillStyle = '#b454e8';
          ctx.beginPath();
          ctx.arc(0, 0, 7.5, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = '#f2b8ff';
          ctx.beginPath();
          ctx.arc(-2, -2, 2.6, 0, TWO_PI);
          ctx.fill();
          break;

        case 'twin_star':
          ctx.rotate((time || 0) * 10);
          ctx.fillStyle = '#ffe559';
          ctx.strokeStyle = '#d98a0b';
          ctx.lineWidth = 1.2;
          drawStarShape(ctx, 0, 0, 5, 8, 3.8);
          ctx.fill();
          ctx.stroke();
          break;

        case 'pearl_disc':
          ctx.rotate((time || 0) * 14);
          ctx.fillStyle = '#fff5fb';
          ctx.strokeStyle = '#ff8eb8';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, 8.5, 0, TWO_PI);
          ctx.fill();
          ctx.stroke();
          break;

        case 'clover_heavy':
          ctx.rotate((time || 0) * 9);
          ctx.fillStyle = '#56c73c';
          for (var c = 0; c < 4; c++) {
            var a = (c * Math.PI) * 0.5;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * 4.5, Math.sin(a) * 4.5, 4.5, 0, TWO_PI);
            ctx.fill();
          }
          break;

        case 'holy_wheat':
          ctx.fillStyle = '#fff29c';
          ctx.beginPath();
          ctx.ellipse(0, 0, 9, 4.5, 0, 0, TWO_PI);
          ctx.fill();
          break;

        case 'twin_fish':
          drawMiniFish(ctx, 0, 0, 8.5, pr.color || '#ff8eb6', '#ffffff', false);
          break;

        default:
          ctx.fillStyle = '#fffdf5';
          ctx.strokeStyle = '#e0c694';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, 6.2, 0, TWO_PI);
          ctx.fill();
          ctx.stroke();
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

      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#ffd53d';
      ctx.strokeStyle = '#b36b09';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff5ad';
      ctx.beginPath();
      ctx.arc(-2, -2, 3, 0, TWO_PI);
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
      var alpha = Math.max(0, Math.min(1, ft.life / (ft.maxLife || 0.8)));
      var x = layout.offsetX + ft.x * cs;
      var y = layout.offsetY + ft.y * cs;
      var size = ft.crit ? 17 : (ft.size || 13);

      ctx.globalAlpha = alpha;
      ctx.font = '900 ' + size + 'px "Trebuchet MS", "PingFang SC", sans-serif';
      ctx.strokeStyle = 'rgba(48, 24, 6, 0.85)';
      ctx.lineWidth = 3.2;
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
    var spot = ctx.createRadialGradient(p.x, p.y - cs * 0.1, rInner * 0.45 * pulse, p.x, p.y - cs * 0.1, rOuter);
    spot.addColorStop(0, 'rgba(255, 250, 196, 0.0)');
    spot.addColorStop(0.24, 'rgba(255, 234, 128, 0.08)');
    spot.addColorStop(0.55, 'rgba(28, 18, 6, 0.34)');
    spot.addColorStop(1, 'rgba(18, 12, 4, 0.56)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, layout.canvasW, layout.canvasH);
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
