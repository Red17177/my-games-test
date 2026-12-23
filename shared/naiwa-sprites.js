(function (global) {
  'use strict';

  /**
   * 奶家族全图鉴拟 3D 哑光粘土精灵库（无黑线描边 + 离屏贴图缓存）
   * 覆盖：主角「捧腹大笑奶蛙」4 大动态姿态 + 16 奶家族 + 12 生肖（共 28 角色）
   * 挂载到全局 window.NaiwaSprites
   */

  var CHARACTER_META = {
    // 奶家族谱（16 位）
    naiwa: { id: 'naiwa', name: '奶蛙', group: 'family', accent: '#FFE045' },
    naidan: { id: 'naidan', name: '奶蛋', group: 'family', accent: '#FCE374' },
    mini_naiwa: { id: 'mini_naiwa', name: '小奶蛙', group: 'family', accent: '#FFE66D' },
    naishu: { id: 'naishu', name: '奶鼠', group: 'family', accent: '#F8DA69' },
    naidou: { id: 'naidou', name: '奶豆', group: 'family', accent: '#FFF066' },
    naigou: { id: 'naigou', name: '奶狗', group: 'family', accent: '#F5D56A' },
    naifen: { id: 'naifen', name: '奶粉', group: 'family', accent: '#F8B6C4' },
    naiji: { id: 'naiji', name: '奶鸡', group: 'family', accent: '#F4CE52' },
    naimao: { id: 'naimao', name: '奶猫', group: 'family', accent: '#F9DF7A' },
    naishi: { id: 'naishi', name: '奶屎', group: 'family', accent: '#E5B23A' },
    dounai: { id: 'dounai', name: '豆奶', group: 'family', accent: '#EBD39D' },
    naitu: { id: 'naitu', name: '奶兔', group: 'family', accent: '#F7DF80' },
    naiyu: { id: 'naiyu', name: '奶鱼', group: 'family', accent: '#F2D46A' },
    naicha: { id: 'naicha', name: '奶茶', group: 'family', accent: '#DFB354' },
    naiping: { id: 'naiping', name: '奶瓶', group: 'family', accent: '#FBE8A6' },
    sigma_nai: { id: 'sigma_nai', name: '西格玛奶', group: 'family', accent: '#F6CC46' },

    // 十二生肖（12 位）
    zodiac_dragon: { id: 'zodiac_dragon', name: '奶龙', group: 'zodiac', accent: '#FFE159' },
    zodiac_snake: { id: 'zodiac_snake', name: '奶蛇', group: 'zodiac', accent: '#FAD961' },
    zodiac_rooster: { id: 'zodiac_rooster', name: '奶公鸡', group: 'zodiac', accent: '#F5CF4B' },
    zodiac_tiger: { id: 'zodiac_tiger', name: '奶虎', group: 'zodiac', accent: '#F9C93A' },
    zodiac_rat: { id: 'zodiac_rat', name: '生肖奶鼠', group: 'zodiac', accent: '#F7DB74' },
    zodiac_monkey: { id: 'zodiac_monkey', name: '奶猴', group: 'zodiac', accent: '#F4D05A' },
    zodiac_rabbit: { id: 'zodiac_rabbit', name: '生肖奶兔', group: 'zodiac', accent: '#F8DF83' },
    zodiac_dog: { id: 'zodiac_dog', name: '生肖奶狗', group: 'zodiac', accent: '#F5D56D' },
    zodiac_goat: { id: 'zodiac_goat', name: '奶羊', group: 'zodiac', accent: '#F7DD7D' },
    zodiac_ox: { id: 'zodiac_ox', name: '奶牛', group: 'family', accent: '#F4CE5C' },
    zodiac_pig: { id: 'zodiac_pig', name: '奶猪', group: 'zodiac', accent: '#F6D160' },
    zodiac_horse: { id: 'zodiac_horse', name: '奶马', group: 'zodiac', accent: '#F8D96C' }
  };
  CHARACTER_META.zodiac_ox.group = 'zodiac';

  var CHARACTER_IDS = Object.keys(CHARACTER_META);

  var PAL = {
    yellowHi: '#FFF59E',
    yellowTop: '#FFE045',
    yellowMid: '#F5B824',
    yellowShadow: '#D98515',
    yellowDeep: '#B5660A',
    bellyCenter: '#FFFDF7',
    bellyMid: '#FFF7DF',
    bellyEdge: '#E8D5B0',
    mintHi: '#B8EBCA',
    mint: '#89CCA0',
    mintDark: '#5CA476',
    taupeHi: '#786846',
    taupe: '#5A5036',
    taupeDark: '#362E1F',
    mouthDark: '#26080D',
    mouthMid: '#561520',
    tongue: '#EA7E88',
    teeth: '#FAF9F4',
    pinkHi: '#FFE1E7',
    pinkTop: '#F9B9C7',
    pinkMid: '#EA8BA0',
    pinkDark: '#C4647B'
  };

  var SPRITE_CACHE = Object.create(null);
  var CACHE_KEYS = [];
  var MAX_CACHE_ENTRIES = 240;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function quantizeSize(size) {
    var s = Math.round((Number(size) || 64) / 16) * 16;
    return clamp(s, 32, 256);
  }

  function createClayGrad(ctx, cx, cy, r, scheme) {
    var g = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.34, r * 0.06, cx, cy + r * 0.12, r * 1.12);
    if (scheme === 'pink') {
      g.addColorStop(0, PAL.pinkHi);
      g.addColorStop(0.28, PAL.pinkTop);
      g.addColorStop(0.72, PAL.pinkMid);
      g.addColorStop(1, PAL.pinkDark);
    } else if (scheme === 'hybrid') {
      g.addColorStop(0, '#FFF8EB');
      g.addColorStop(0.32, '#F8E3C0');
      g.addColorStop(0.74, '#DFBA87');
      g.addColorStop(1, '#B68A55');
    } else if (scheme === 'poop') {
      g.addColorStop(0, '#FFF39F');
      g.addColorStop(0.28, '#F2C548');
      g.addColorStop(0.74, '#C8891E');
      g.addColorStop(1, '#945B0E');
    } else {
      g.addColorStop(0, PAL.yellowHi);
      g.addColorStop(0.24, PAL.yellowTop);
      g.addColorStop(0.66, '#F2AE2E');
      g.addColorStop(0.90, PAL.yellowShadow);
      g.addColorStop(1, PAL.yellowDeep);
    }
    return g;
  }

  function drawBottomAO(ctx, x, y, rx, ry, alpha) {
    ctx.save();
    ctx.translate(x, y);
    var ao = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, Math.max(rx, ry));
    ao.addColorStop(0, 'rgba(138, 76, 8, ' + (alpha || 0.28) + ')');
    ao.addColorStop(1, 'rgba(138, 76, 8, 0)');
    ctx.fillStyle = ao;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRimArc(ctx, x, y, rx, ry, startA, endA, alpha) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 252, 224, ' + (alpha || 0.48) + ')';
    ctx.lineWidth = Math.max(1.5, Math.min(rx, ry) * 0.12);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, startA, endA);
    ctx.stroke();
    ctx.restore();
  }

  function drawBellyPatch(ctx, x, y, rx, ry, rot) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    var halo = ctx.createRadialGradient(0, -ry * 0.12, rx * 0.15, 0, 0, Math.max(rx, ry) * 1.15);
    halo.addColorStop(0, PAL.bellyCenter);
    halo.addColorStop(0.58, PAL.bellyMid);
    halo.addColorStop(0.86, 'rgba(232, 213, 176, 0.72)');
    halo.addColorStop(1, 'rgba(232, 213, 176, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 1.14, ry * 1.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawClayHighlight(ctx, x, y, rx, ry, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    var g = ctx.createRadialGradient(0, 0, 1, 0, 0, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(255, 252, 215, ' + (alpha || 0.45) + ')');
    g.addColorStop(1, 'rgba(255, 252, 215, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMintEye(ctx, x, y, r, lookX, lookY, battleTilt) {
    ctx.save();
    ctx.translate(x, y);

    // 微凸薄荷绿眼圈（外围柔阴影 + 立体薄荷凸缘）
    ctx.fillStyle = 'rgba(130, 82, 12, 0.22)';
    ctx.beginPath();
    ctx.arc(0, r * 0.12, r * 1.06, 0, Math.PI * 2);
    ctx.fill();

    var ring = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
    ring.addColorStop(0, PAL.mintHi);
    ring.addColorStop(0.65, PAL.mint);
    ring.addColorStop(1, PAL.mintDark);
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // 黑瞳孔
    var px = (lookX || 0) * r * 0.18;
    var py = (lookY || 0) * r * 0.16;
    ctx.fillStyle = '#141210';
    ctx.beginPath();
    ctx.arc(px, py, r * 0.56, 0, Math.PI * 2);
    ctx.fill();

    // 眼神双高光点（主光 + 次反光，显著提升精致粘土感）
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(px - r * 0.20, py - r * 0.22, r * 0.20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.arc(px + r * 0.18, py + r * 0.18, r * 0.09, 0, Math.PI * 2);
    ctx.fill();

    // 可选战意皱眉
    if (battleTilt) {
      ctx.strokeStyle = '#4B3214';
      ctx.lineWidth = Math.max(1.4, r * 0.28);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, -r * 0.95 - battleTilt * r * 0.25);
      ctx.lineTo(r * 0.85, -r * 0.95 + battleTilt * r * 0.25);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawSquintLaughEye(ctx, x, y, r, flip) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#332214';
    ctx.lineWidth = Math.max(2, r * 0.42);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, r * 0.25);
    ctx.quadraticCurveTo(0, -r * 0.72, r * 0.95, r * 0.20);
    ctx.stroke();

    // 笑纹
    ctx.strokeStyle = 'rgba(165, 96, 16, 0.55)';
    ctx.lineWidth = Math.max(1.2, r * 0.2);
    ctx.beginPath();
    ctx.moveTo(flip * r * 0.95, r * 0.15);
    ctx.lineTo(flip * r * 1.38, -r * 0.1);
    ctx.moveTo(flip * r * 0.95, r * 0.42);
    ctx.lineTo(flip * r * 1.35, r * 0.45);
    ctx.stroke();
    ctx.restore();
  }

  function drawLaughMouth(ctx, x, y, mw, mh, skyward) {
    ctx.save();
    ctx.translate(x, y);

    ctx.beginPath();
    if (skyward) {
      ctx.moveTo(-mw, mh * 0.25);
      ctx.bezierCurveTo(-mw * 0.95, -mh * 0.8, mw * 0.95, -mh * 0.8, mw, mh * 0.25);
      ctx.bezierCurveTo(mw * 0.76, mh * 0.82, -mw * 0.76, mh * 0.82, -mw, mh * 0.25);
    } else {
      ctx.moveTo(-mw, -mh * 0.22);
      ctx.quadraticCurveTo(0, -mh * 0.52, mw, -mh * 0.22);
      ctx.bezierCurveTo(mw * 0.9, mh * 0.9, -mw * 0.9, mh * 0.9, -mw, -mh * 0.22);
    }
    ctx.closePath();

    var cav = ctx.createRadialGradient(0, mh * 0.1, mw * 0.08, 0, mh * 0.1, mw * 1.05);
    cav.addColorStop(0, PAL.mouthDark);
    cav.addColorStop(0.75, PAL.mouthMid);
    cav.addColorStop(1, '#6E1E28');
    ctx.fillStyle = cav;
    ctx.fill();

    ctx.save();
    ctx.clip();

    // 舌头
    ctx.fillStyle = PAL.tongue;
    ctx.beginPath();
    ctx.ellipse(0, mh * 0.52, mw * 0.65, mh * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 上排大白牙
    var topY = skyward ? -mh * 0.56 : -mh * 0.42;
    var th = mh * 0.28;
    ctx.fillStyle = PAL.teeth;
    ctx.beginPath();
    ctx.moveTo(-mw * 0.88, topY + th * 0.65);
    ctx.quadraticCurveTo(0, topY - th * 0.35, mw * 0.88, topY + th * 0.65);
    ctx.lineTo(mw * 0.8, topY + th * 1.4);
    ctx.quadraticCurveTo(0, topY + th * 0.65, -mw * 0.8, topY + th * 1.4);
    ctx.closePath();
    ctx.fill();

    // 下排白牙
    var botY = mh * 0.44;
    ctx.fillStyle = '#F2EFE6';
    ctx.beginPath();
    ctx.moveTo(-mw * 0.72, botY);
    ctx.quadraticCurveTo(0, botY + th * 0.42, mw * 0.72, botY);
    ctx.lineTo(mw * 0.78, botY + th * 1.08);
    ctx.quadraticCurveTo(0, botY + th * 1.38, -mw * 0.78, botY + th * 1.08);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  function drawDeadpanMouth(ctx, x, y, w, smileAmt) {
    ctx.save();
    ctx.strokeStyle = '#4B341C';
    ctx.lineWidth = Math.max(1.6, w * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5, y);
    ctx.quadraticCurveTo(x, y + (smileAmt || 0.08) * w, x + w * 0.5, y);
    ctx.stroke();
    ctx.restore();
  }

  function drawTaupePaw(ctx, x, y, r, angle, fingers) {
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    var g = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r * 1.2);
    g.addColorStop(0, PAL.taupeHi);
    g.addColorStop(0.6, PAL.taupe);
    g.addColorStop(1, PAL.taupeDark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.1, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    if (fingers) {
      for (var i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.ellipse(r * 0.92, i * r * 0.34, r * 0.48, r * 0.18, i * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawOrganicLimb(ctx, x1, y1, x2, y2, thickness, tipTaupe, grad) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = grad || PAL.yellowMid;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    if (tipTaupe) {
      var ang = Math.atan2(y2 - y1, x2 - x1);
      drawTaupePaw(ctx, x2, y2, thickness * 0.58, ang, true);
    }
    ctx.restore();
  }

  /**
   * 主角「捧腹大笑奶蛙」动态绘制接口
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x 中心 X
   * @param {number} y 中心 Y
   * @param {number} size 基准尺寸（高度约为 size）
   * @param {'idle'|'run'|'laugh_back'|'laugh_bent'} state
   * @param {number} time 秒级动画时间
   * @param {number} facing 1=朝右, -1=朝左
   */
  function drawProtagonist(ctx, x, y, size, state, time, facing) {
    var s = size || 64;
    var u = s * 0.46;
    var t = time || 0;
    var dir = facing === -1 ? -1 : 1;
    var st = state || 'idle';

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);

    // 地面投影
    ctx.fillStyle = 'rgba(72, 52, 22, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, u * 0.96, u * 0.58, u * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();

    var isRun = st === 'run';
    var isBack = st === 'laugh_back';
    var isBent = st === 'laugh_bent';
    var isLaugh = isBack || isBent;

    var stride = isRun ? Math.sin(t * 14) : 0;
    var runBob = isRun ? Math.abs(Math.cos(t * 14)) * -u * 0.08 : 0;
    var laughShakeX = isLaugh ? Math.sin(t * 48) * u * 0.024 : 0;
    var laughShakeY = isLaugh ? Math.cos(t * 42) * u * 0.018 : 0;
    var slapY = isLaugh ? Math.sin(t * 28) * u * 0.045 : 0;

    ctx.translate(laughShakeX, runBob + laughShakeY);

    var bodyTilt = isRun ? 0.14 : (isBack ? -0.22 : (isBent ? 0.40 : 0));
    var headOffsetX = isRun ? u * 0.10 : (isBack ? -u * 0.14 : (isBent ? u * 0.28 : 0));
    var headOffsetY = isBent ? -u * 0.46 : -u * 0.72;
    var bellyCx = isBent ? u * 0.06 : (isBack ? u * 0.10 : u * 0.04);
    var bellyCy = u * 0.16;
    var clayGrad = createClayGrad(ctx, u * 0.04, -u * 0.05, u * 0.95);

    // 1. 远侧腿
    var leg1X = isRun ? -stride * u * 0.28 : -u * (isLaugh ? 0.28 : 0.22);
    var leg1Y = isRun ? u * (0.86 - Math.max(0, stride) * 0.16) : u * 0.88;
    drawOrganicLimb(ctx, -u * 0.16, u * 0.48, leg1X, leg1Y, u * 0.22, false, PAL.yellowShadow);
    drawTaupePaw(ctx, leg1X + u * 0.05, leg1Y + u * 0.04, u * 0.15, isLaugh ? -0.18 : 0, true);

    // 2. 远侧手臂（背景层）
    if (isRun) {
      var armBackX = -u * 0.10 - stride * u * 0.44;
      var armBackY = -u * 0.06 + Math.abs(stride) * u * 0.14;
      drawOrganicLimb(ctx, -u * 0.18, -u * 0.16, armBackX, armBackY, u * 0.19, true, PAL.yellowShadow);
    }

    // 3. 统一无黑边梨形躯干 + 头部
    ctx.save();
    ctx.translate(0, u * 0.62);
    ctx.rotate(bodyTilt);
    ctx.translate(0, -u * 0.62);

    ctx.fillStyle = clayGrad;
    ctx.beginPath();
    ctx.moveTo(headOffsetX, headOffsetY - u * 0.25);
    ctx.bezierCurveTo(
      headOffsetX + u * 0.28, headOffsetY - u * 0.24,
      headOffsetX + u * 0.30, headOffsetY + u * 0.12,
      bellyCx + u * 0.44, bellyCy - u * 0.14
    );
    ctx.bezierCurveTo(
      bellyCx + u * 0.58, bellyCy + u * 0.14,
      bellyCx + u * 0.46, u * 0.56,
      u * 0.20, u * 0.62
    );
    ctx.quadraticCurveTo(0, u * 0.66, -u * 0.22, u * 0.60);
    ctx.bezierCurveTo(
      -u * 0.50, u * 0.50,
      -u * 0.50, bellyCy - u * 0.02,
      headOffsetX - u * 0.25, headOffsetY + u * 0.12
    );
    ctx.bezierCurveTo(
      headOffsetX - u * 0.28, headOffsetY - u * 0.18,
      headOffsetX - u * 0.22, headOffsetY - u * 0.25,
      headOffsetX, headOffsetY - u * 0.25
    );
    ctx.closePath();
    ctx.fill();

    // 粉糯粘土高光
    drawClayHighlight(ctx, headOffsetX - u * 0.06, headOffsetY - u * 0.12, u * 0.14, u * 0.08, -0.3, 0.5);
    drawClayHighlight(ctx, -u * 0.15, u * 0.05, u * 0.22, u * 0.16, -0.4, 0.28);

    // 奶白大肚皮
    drawBellyPatch(ctx, bellyCx + u * 0.05, bellyCy + u * 0.04, u * 0.36, u * 0.34, isBack ? -0.1 : 0.08);

    // 五官
    if (isLaugh) {
      var eyeY = headOffsetY - u * 0.05;
      drawSquintLaughEye(ctx, headOffsetX - u * 0.08, eyeY, u * 0.075, -1);
      drawSquintLaughEye(ctx, headOffsetX + u * 0.14, eyeY - (isBack ? u * 0.02 : 0), u * 0.075, 1);
      drawLaughMouth(
        ctx,
        headOffsetX + u * 0.06,
        headOffsetY + u * 0.09,
        u * 0.18,
        u * (0.14 + Math.abs(Math.sin(t * 24)) * 0.03),
        isBack
      );
    } else {
      drawMintEye(ctx, headOffsetX - u * 0.05, headOffsetY - u * 0.05, u * 0.085, 0.25, 0);
      drawMintEye(ctx, headOffsetX + u * 0.16, headOffsetY - u * 0.06, u * 0.078, 0.25, 0);
      drawDeadpanMouth(ctx, headOffsetX + u * 0.07, headOffsetY + u * 0.08, u * 0.14, 0.04);
    }

    ctx.restore();

    // 4. 近侧腿
    var leg2X = isRun ? stride * u * 0.30 : u * (isLaugh ? 0.28 : 0.22);
    var leg2Y = isRun ? u * (0.86 - Math.max(0, -stride) * 0.16) : u * 0.89;
    drawOrganicLimb(ctx, u * 0.14, u * 0.48, leg2X, leg2Y, u * 0.22, false, PAL.yellowMid);
    drawTaupePaw(ctx, leg2X + u * 0.07, leg2Y + u * 0.04, u * 0.15, isLaugh ? 0.18 : 0, true);

    // 5. 近侧手臂与捂肚动作
    if (isLaugh) {
      // 双手牢牢捂住奶白大肚皮并随节奏高频拍打
      var bHandY = bellyCy + u * 0.04 + slapY;
      drawOrganicLimb(ctx, u * 0.32, -u * 0.10, bellyCx + u * 0.18, bHandY, u * 0.19, true, PAL.yellowMid);
      drawOrganicLimb(ctx, -u * 0.30, -u * 0.08, bellyCx - u * 0.06, bHandY - slapY * 0.6, u * 0.18, true, PAL.yellowShadow);
    } else if (isRun) {
      var armFwdX = u * 0.18 + stride * u * 0.42;
      var armFwdY = u * 0.02 - Math.abs(stride) * u * 0.12;
      drawOrganicLimb(ctx, u * 0.22, -u * 0.12, armFwdX, armFwdY, u * 0.20, true, PAL.yellowMid);
    } else {
      drawOrganicLimb(ctx, -u * 0.28, -u * 0.08, -u * 0.34, u * 0.28, u * 0.18, true, PAL.yellowShadow);
      drawOrganicLimb(ctx, u * 0.28, -u * 0.08, u * 0.32, u * 0.28, u * 0.18, true, PAL.yellowMid);
    }

    ctx.restore();
  }

  // ==================== 28 个角色静态高精细粘土立绘绘制 ====================

  function drawBasicPear(ctx, u, scheme, bellyRx, bellyRy) {
    var grad = createClayGrad(ctx, 0, 0, u * 0.95, scheme);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -u * 0.86);
    ctx.bezierCurveTo(u * 0.34, -u * 0.86, u * 0.38, -u * 0.44, u * 0.46, -u * 0.24);
    ctx.bezierCurveTo(u * 0.66, -u * 0.02, u * 0.66, u * 0.56, u * 0.26, u * 0.68);
    ctx.quadraticCurveTo(0, u * 0.74, -u * 0.26, u * 0.68);
    ctx.bezierCurveTo(-u * 0.66, u * 0.56, -u * 0.66, -u * 0.02, -u * 0.46, -u * 0.24);
    ctx.bezierCurveTo(-u * 0.38, -u * 0.44, -u * 0.34, -u * 0.86, 0, -u * 0.86);
    ctx.closePath();
    ctx.fill();
    drawClayHighlight(ctx, -u * 0.12, -u * 0.70, u * 0.14, u * 0.08, -0.3, 0.52);
    drawClayHighlight(ctx, -u * 0.22, -u * 0.04, u * 0.18, u * 0.12, -0.45, 0.25);
    drawRimArc(ctx, 0, u * 0.16, u * 0.50, u * 0.44, -0.65, 0.45, 0.36);
    drawBottomAO(ctx, 0, u * 0.58, u * 0.38, u * 0.12, 0.26);
    if (bellyRx > 0) {
      drawBellyPatch(ctx, 0, u * 0.18, bellyRx, bellyRy, 0);
    }
  }

  function drawCharacterToCanvas(ctx, id, size, centerX, centerY) {
    var u = size * 0.42;
    ctx.save();
    ctx.translate(centerX != null ? centerX : size * 0.8, centerY != null ? centerY : size * 0.832);

    var yellowGrad = createClayGrad(ctx, 0, 0, u * 0.95, 'yellow');

    switch (id) {
      case 'naiwa': {
        drawOrganicLimb(ctx, -u * 0.22, u * 0.54, -u * 0.28, u * 0.86, u * 0.22, false, PAL.yellowShadow);
        drawOrganicLimb(ctx, u * 0.22, u * 0.54, u * 0.28, u * 0.86, u * 0.22, false, PAL.yellowMid);
        drawTaupePaw(ctx, -u * 0.32, u * 0.90, u * 0.15, -0.1, true);
        drawTaupePaw(ctx, u * 0.32, u * 0.90, u * 0.15, 0.1, true);
        drawBasicPear(ctx, u, 'yellow', u * 0.42, u * 0.38);
        drawOrganicLimb(ctx, -u * 0.42, -u * 0.12, -u * 0.48, u * 0.28, u * 0.18, true, PAL.yellowShadow);
        drawOrganicLimb(ctx, u * 0.42, -u * 0.12, u * 0.48, u * 0.28, u * 0.18, true, PAL.yellowMid);
        drawMintEye(ctx, -u * 0.15, -u * 0.58, u * 0.085, 0.1, 0);
        drawMintEye(ctx, u * 0.15, -u * 0.58, u * 0.085, 0.1, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.44, u * 0.16, 0.05);
        break;
      }

      case 'naidan': {
        // 蛋形胖墩：轮椅金属轮框 + 圆形蛋盾配饰 + 呆萌奶蛋本体
        // 后侧金属轮椅双轮轮廓
        for (var ws = -1; ws <= 1; ws += 2) {
          ctx.save();
          ctx.translate(ws * u * 0.54, u * 0.36);
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = Math.max(2.2, u * 0.08);
          ctx.beginPath();
          ctx.ellipse(0, 0, u * 0.16, u * 0.34, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = Math.max(1.2, u * 0.03);
          ctx.beginPath();
          ctx.moveTo(-u * 0.12, 0); ctx.lineTo(u * 0.12, 0);
          ctx.moveTo(0, -u * 0.28); ctx.lineTo(0, u * 0.28);
          ctx.stroke();
          ctx.restore();
        }
        drawTaupePaw(ctx, -u * 0.28, u * 0.78, u * 0.13, 0, false);
        drawTaupePaw(ctx, u * 0.28, u * 0.78, u * 0.13, 0, false);
        ctx.fillStyle = yellowGrad;
        ctx.beginPath();
        ctx.ellipse(0, u * 0.08, u * 0.60, u * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
        drawClayHighlight(ctx, -u * 0.20, -u * 0.30, u * 0.20, u * 0.12, -0.5, 0.56);
        drawBottomAO(ctx, 0, u * 0.62, u * 0.38, u * 0.11, 0.24);
        drawBellyPatch(ctx, 0, u * 0.22, u * 0.42, u * 0.36, 0);
        // 胸前迷你白金蛋壳盾牌徽章
        ctx.strokeStyle = 'rgba(255, 253, 240, 0.72)';
        ctx.lineWidth = Math.max(1.6, u * 0.04);
        ctx.beginPath();
        ctx.ellipse(0, u * 0.26, u * 0.26, u * 0.22, 0, 0, Math.PI * 2);
        ctx.stroke();
        drawMintEye(ctx, -u * 0.18, -u * 0.22, u * 0.082, 0, 0);
        drawMintEye(ctx, u * 0.18, -u * 0.22, u * 0.082, 0, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.06, u * 0.14, 0.08);
        break;
      }

      case 'mini_naiwa': {
        // 可爱 Q 版展开双臂抬脚小奶蛙
        drawOrganicLimb(ctx, -u * 0.20, u * 0.45, -u * 0.26, u * 0.80, u * 0.22, false, PAL.yellowMid);
        drawOrganicLimb(ctx, u * 0.20, u * 0.45, u * 0.40, u * 0.62, u * 0.22, false, PAL.yellowMid);
        drawOrganicLimb(ctx, -u * 0.36, -u * 0.04, -u * 0.68, -u * 0.14, u * 0.20, false, PAL.yellowMid);
        drawOrganicLimb(ctx, u * 0.36, -u * 0.04, u * 0.68, -u * 0.14, u * 0.20, false, PAL.yellowMid);
        ctx.fillStyle = yellowGrad;
        ctx.beginPath();
        ctx.ellipse(0, u * 0.06, u * 0.48, u * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();
        drawClayHighlight(ctx, -u * 0.14, -u * 0.28, u * 0.15, u * 0.09, -0.4, 0.5);
        drawBellyPatch(ctx, 0, u * 0.18, u * 0.30, u * 0.26, 0);
        drawMintEye(ctx, -u * 0.16, -u * 0.22, u * 0.08, 0, 0);
        drawMintEye(ctx, u * 0.16, -u * 0.22, u * 0.08, 0, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.08, u * 0.14, 0.22);
        break;
      }

      case 'naishu':
      case 'zodiac_rat': {
        // 细长弯曲鼠尾 + 大圆耳 + 锐利亮银匕首刺客感
        ctx.strokeStyle = '#DFBA78';
        ctx.lineWidth = u * 0.055;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-u * 0.34, u * 0.56);
        ctx.bezierCurveTo(-u * 0.80, u * 0.66, -u * 0.94, u * 0.28, -u * 0.76, u * 0.08);
        ctx.stroke();

        // 大圆鼠耳
        for (var es = -1; es <= 1; es += 2) {
          ctx.fillStyle = yellowGrad;
          ctx.beginPath();
          ctx.arc(es * u * 0.38, -u * 0.62, u * 0.24, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(232, 165, 115, 0.48)';
          ctx.beginPath();
          ctx.arc(es * u * 0.38, -u * 0.61, u * 0.15, 0, Math.PI * 2);
          ctx.fill();
        }
        drawOrganicLimb(ctx, -u * 0.22, u * 0.55, -u * 0.24, u * 0.85, u * 0.22, false, PAL.yellowShadow);
        drawOrganicLimb(ctx, u * 0.22, u * 0.55, u * 0.24, u * 0.85, u * 0.22, false, PAL.yellowMid);
        drawBasicPear(ctx, u, 'yellow', u * 0.38, u * 0.34);
        // 左手挥摆，右手持亮银短匕首
        drawOrganicLimb(ctx, -u * 0.40, -u * 0.06, -u * 0.58, u * 0.16, u * 0.16, true, PAL.yellowShadow);
        drawOrganicLimb(ctx, u * 0.40, -u * 0.04, u * 0.58, u * 0.12, u * 0.17, true, PAL.yellowMid);
        ctx.save();
        ctx.translate(u * 0.62, u * 0.08);
        ctx.rotate(-0.45);
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.moveTo(0, -u * 0.04);
        ctx.lineTo(u * 0.36, 0);
        ctx.lineTo(0, u * 0.04);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#92400E';
        ctx.fillRect(-u * 0.08, -u * 0.05, u * 0.09, u * 0.10);
        ctx.restore();
        drawMintEye(ctx, -u * 0.16, -u * 0.50, u * 0.082, 0.2, 0, -0.35);
        drawMintEye(ctx, u * 0.16, -u * 0.50, u * 0.082, 0.2, 0, 0.35);
        drawDeadpanMouth(ctx, 0, -u * 0.36, u * 0.16, 0.18);
        break;
      }

      case 'naidou': {
        // 超迷你圆豆：大圆球配迷你小短腿
        drawTaupePaw(ctx, -u * 0.22, u * 0.52, u * 0.11, 0, false);
        drawTaupePaw(ctx, u * 0.22, u * 0.52, u * 0.11, 0, false);
        ctx.fillStyle = yellowGrad;
        ctx.beginPath();
        ctx.arc(0, u * 0.04, u * 0.52, 0, Math.PI * 2);
        ctx.fill();
        drawClayHighlight(ctx, -u * 0.16, -u * 0.22, u * 0.18, u * 0.11, -0.4, 0.55);
        drawMintEye(ctx, -u * 0.24, -u * 0.06, u * 0.085, 0, 0);
        drawMintEye(ctx, u * 0.24, -u * 0.06, u * 0.085, 0, 0);
        drawDeadpanMouth(ctx, 0, u * 0.14, u * 0.18, 0.12);
        break;
      }

      case 'naigou': {
        // 快乐开口大笑奶狗 + 黑塌耳 + 四只灰爪 + 翘尾巴
        drawOrganicLimb(ctx, u * 0.44, u * 0.26, u * 0.72, -u * 0.06, u * 0.12, false, PAL.yellowMid);
        drawOrganicLimb(ctx, -u * 0.32, u * 0.36, -u * 0.36, u * 0.80, u * 0.18, true, PAL.yellowShadow);
        drawOrganicLimb(ctx, u * 0.24, u * 0.36, u * 0.28, u * 0.80, u * 0.18, true, PAL.yellowMid);
        ctx.fillStyle = yellowGrad;
        ctx.beginPath();
        ctx.ellipse(0, u * 0.22, u * 0.48, u * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        // 狗头
        ctx.beginPath();
        ctx.ellipse(-u * 0.04, -u * 0.32, u * 0.38, u * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        // 黑塌耳
        for (var ds = -1; ds <= 1; ds += 2) {
          ctx.fillStyle = PAL.taupeDark;
          ctx.beginPath();
          ctx.ellipse(-u * 0.04 + ds * u * 0.36, -u * 0.32, u * 0.12, u * 0.22, ds * -0.34, 0, Math.PI * 2);
          ctx.fill();
        }
        drawBellyPatch(ctx, 0, u * 0.28, u * 0.30, u * 0.22, 0);
        drawMintEye(ctx, -u * 0.20, -u * 0.40, u * 0.072, 0, 0);
        drawMintEye(ctx, u * 0.12, -u * 0.40, u * 0.072, 0, 0);
        drawLaughMouth(ctx, -u * 0.04, -u * 0.22, u * 0.18, u * 0.12, false);
        break;
      }

      case 'naifen': {
        // 粉红色奶蛙
        var pinkGrad = createClayGrad(ctx, 0, 0, u * 0.95, 'pink');
        drawOrganicLimb(ctx, -u * 0.22, u * 0.54, -u * 0.26, u * 0.86, u * 0.22, false, PAL.pinkDark);
        drawOrganicLimb(ctx, u * 0.22, u * 0.54, u * 0.26, u * 0.86, u * 0.22, false, PAL.pinkMid);
        drawTaupePaw(ctx, -u * 0.30, u * 0.90, u * 0.15, -0.1, true);
        drawTaupePaw(ctx, u * 0.30, u * 0.90, u * 0.15, 0.1, true);
        drawBasicPear(ctx, u, 'pink', u * 0.38, u * 0.34);
        drawOrganicLimb(ctx, -u * 0.42, -u * 0.10, -u * 0.46, u * 0.28, u * 0.17, true, PAL.pinkDark);
        drawOrganicLimb(ctx, u * 0.42, -u * 0.10, u * 0.46, u * 0.28, u * 0.17, true, pinkGrad);
        drawMintEye(ctx, -u * 0.14, -u * 0.58, u * 0.082, 0, 0);
        drawMintEye(ctx, u * 0.14, -u * 0.58, u * 0.082, 0, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.43, u * 0.15, 0.04);
        break;
      }

      case 'naiji':
      case 'zodiac_rooster': {
        // 红冠 + 扇形大尾羽 + 胖鸡身 + 小喙
        var isRooster = id === 'zodiac_rooster';
        var featherCount = isRooster ? 5 : 4;
        for (var fi = 0; fi < featherCount; fi++) {
          ctx.save();
          ctx.translate(-u * 0.34, u * 0.14);
          ctx.rotate(-0.9 + fi * 0.28);
          ctx.fillStyle = fi % 2 === 0 ? PAL.yellowMid : PAL.yellowShadow;
          ctx.beginPath();
          ctx.ellipse(-u * 0.28, 0, u * 0.32, u * 0.11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        // 红冠
        ctx.fillStyle = '#D9342B';
        ctx.beginPath();
        ctx.arc(u * 0.08, -u * 0.78, u * 0.10, 0, Math.PI * 2);
        ctx.arc(u * 0.20, -u * 0.76, u * 0.09, 0, Math.PI * 2);
        ctx.arc(u * 0.30, -u * 0.68, u * 0.075, 0, Math.PI * 2);
        ctx.fill();

        drawOrganicLimb(ctx, -u * 0.12, u * 0.52, -u * 0.12, u * 0.86, u * 0.18, false, PAL.yellowShadow);
        drawOrganicLimb(ctx, u * 0.20, u * 0.52, u * 0.20, u * 0.86, u * 0.18, false, PAL.yellowMid);
        // 胖鸡体
        ctx.fillStyle = yellowGrad;
        ctx.beginPath();
        ctx.ellipse(u * 0.04, u * 0.16, u * 0.50, u * 0.48, 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(u * 0.18, -u * 0.42, u * 0.28, u * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        drawClayHighlight(ctx, u * 0.02, -u * 0.10, u * 0.20, u * 0.14, -0.3, 0.42);
        // 小翅膀凸起
        drawBellyPatch(ctx, u * 0.04, u * 0.16, u * 0.24, u * 0.22, 0.1);
        drawMintEye(ctx, u * 0.08, -u * 0.46, u * 0.07, 0.2, 0);
        drawMintEye(ctx, u * 0.30, -u * 0.46, u * 0.07, 0.2, 0);
        // 鸡喙
        ctx.fillStyle = '#E58E26';
        ctx.beginPath();
        ctx.moveTo(u * 0.42, -u * 0.38);
        ctx.lineTo(u * 0.56, -u * 0.34);
        ctx.lineTo(u * 0.42, -u * 0.29);
        ctx.closePath();
        ctx.fill();
        break;
      }

      case 'naimao': {
        // 趴姿尖耳奶猫
        ctx.fillStyle = yellowGrad;
        // 猫耳
        for (var cs = -1; cs <= 1; cs += 2) {
          ctx.beginPath();
          ctx.moveTo(-u * 0.14 + cs * u * 0.24, -u * 0.46);
          ctx.lineTo(-u * 0.14 + cs * u * 0.32, -u * 0.78);
          ctx.lineTo(-u * 0.14 + cs * u * 0.04, -u * 0.54);
          ctx.closePath();
          ctx.fill();
        }
        // 趴卧躯干
        ctx.beginPath();
        ctx.ellipse(u * 0.08, u * 0.28, u * 0.62, u * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        // 头部
        ctx.beginPath();
        ctx.ellipse(-u * 0.14, -u * 0.24, u * 0.36, u * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        drawClayHighlight(ctx, -u * 0.24, -u * 0.40, u * 0.16, u * 0.10, -0.3, 0.46);
        // 猫尾
        drawOrganicLimb(ctx, u * 0.62, u * 0.32, u * 0.84, u * 0.04, u * 0.14, false, PAL.yellowMid);
        drawMintEye(ctx, -u * 0.28, -u * 0.26, u * 0.076, 0, 0);
        drawMintEye(ctx, 0, -u * 0.26, u * 0.076, 0, 0);
        drawDeadpanMouth(ctx, -u * 0.14, -u * 0.12, u * 0.12, 0.18);
        break;
      }

      case 'naishi': {
        // 盘旋 3 层黄金便便带萌眼
        var poopGrad = createClayGrad(ctx, 0, 0, u * 0.9, 'poop');
        ctx.fillStyle = poopGrad;
        var tiers = [
          { y: u * 0.48, rx: u * 0.62, ry: u * 0.22 },
          { y: u * 0.18, rx: u * 0.50, ry: u * 0.20 },
          { y: -u * 0.12, rx: u * 0.38, ry: u * 0.19 }
        ];
        for (var ti = 0; ti < tiers.length; ti++) {
          ctx.beginPath();
          ctx.ellipse(0, tiers[ti].y, tiers[ti].rx, tiers[ti].ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // 尖顶
        ctx.beginPath();
        ctx.moveTo(-u * 0.24, -u * 0.24);
        ctx.quadraticCurveTo(0, -u * 0.72, u * 0.12, -u * 0.64);
        ctx.quadraticCurveTo(u * 0.26, -u * 0.40, u * 0.24, -u * 0.24);
        ctx.closePath();
        ctx.fill();
        drawClayHighlight(ctx, -u * 0.10, -u * 0.36, u * 0.12, u * 0.08, -0.4, 0.5);
        drawMintEye(ctx, -u * 0.12, -u * 0.16, u * 0.068, 0, 0);
        drawMintEye(ctx, u * 0.12, -u * 0.16, u * 0.068, 0, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.03, u * 0.11, 0.16);
        break;
      }

      case 'dounai': {
        // 混血豆奶：齐刘海黑色波波头 + 奶肤躯干
        var hybGrad = createClayGrad(ctx, 0, 0, u * 0.9, 'hybrid');
        drawOrganicLimb(ctx, -u * 0.16, u * 0.52, -u * 0.18, u * 0.86, u * 0.16, false, '#CFA571');
        drawOrganicLimb(ctx, u * 0.16, u * 0.52, u * 0.18, u * 0.86, u * 0.16, false, '#E5BC87');
        drawOrganicLimb(ctx, -u * 0.28, -u * 0.06, -u * 0.38, u * 0.26, u * 0.14, false, '#CFA571');
        drawOrganicLimb(ctx, u * 0.28, -u * 0.06, u * 0.38, u * 0.26, u * 0.14, false, '#E5BC87');
        ctx.fillStyle = hybGrad;
        ctx.beginPath();
        ctx.ellipse(0, u * 0.22, u * 0.32, u * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        drawBellyPatch(ctx, 0, u * 0.24, u * 0.22, u * 0.22, 0);
        // 黑色波波头后发
        ctx.fillStyle = '#25211E';
        ctx.beginPath();
        ctx.ellipse(0, -u * 0.36, u * 0.38, u * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        // 脸部
        ctx.fillStyle = hybGrad;
        ctx.beginPath();
        ctx.ellipse(0, -u * 0.32, u * 0.28, u * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        // 齐刘海
        ctx.fillStyle = '#25211E';
        ctx.beginPath();
        ctx.ellipse(0, -u * 0.52, u * 0.30, u * 0.16, 0, Math.PI, Math.PI * 2);
        ctx.fillRect(-u * 0.28, -u * 0.52, u * 0.56, u * 0.12);
        ctx.fill();
        drawMintEye(ctx, -u * 0.12, -u * 0.32, u * 0.065, 0, 0);
        drawMintEye(ctx, u * 0.12, -u * 0.32, u * 0.065, 0, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.18, u * 0.11, 0.1);
        break;
      }

      case 'naitu':
      case 'zodiac_rabbit': {
        // 长兔耳 + 圆尾巴 + 精致木弓羽箭（射手担当）
        for (var rs = -1; rs <= 1; rs += 2) {
          ctx.fillStyle = yellowGrad;
          ctx.beginPath();
          ctx.ellipse(rs * u * 0.16, -u * 0.72, u * 0.11, u * 0.34, rs * 0.14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(244, 165, 165, 0.45)';
          ctx.beginPath();
          ctx.ellipse(rs * u * 0.16, -u * 0.72, u * 0.055, u * 0.22, rs * 0.14, 0, Math.PI * 2);
          ctx.fill();
        }
        // 小尾巴
        ctx.fillStyle = PAL.bellyMid;
        ctx.beginPath();
        ctx.arc(-u * 0.42, u * 0.54, u * 0.12, 0, Math.PI * 2);
        ctx.fill();

        drawOrganicLimb(ctx, -u * 0.16, u * 0.55, -u * 0.18, u * 0.86, u * 0.20, false, PAL.yellowShadow);
        drawOrganicLimb(ctx, u * 0.16, u * 0.55, u * 0.18, u * 0.86, u * 0.20, false, PAL.yellowMid);
        ctx.fillStyle = yellowGrad;
        ctx.beginPath();
        ctx.ellipse(0, u * 0.22, u * 0.42, u * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, -u * 0.28, u * 0.32, u * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        drawBellyPatch(ctx, 0, u * 0.26, u * 0.28, u * 0.28, 0);
        if (id === 'zodiac_rabbit') {
          drawOrganicLimb(ctx, -u * 0.30, -u * 0.06, -u * 0.30, -u * 0.38, u * 0.15, false, PAL.yellowMid);
          drawOrganicLimb(ctx, u * 0.30, -u * 0.06, u * 0.30, -u * 0.38, u * 0.15, false, PAL.yellowMid);
        } else {
          drawOrganicLimb(ctx, -u * 0.34, -u * 0.02, -u * 0.42, u * 0.18, u * 0.14, true, PAL.yellowShadow);
          drawOrganicLimb(ctx, u * 0.34, -u * 0.02, u * 0.48, u * 0.10, u * 0.14, true, PAL.yellowMid);
          // 弯弓搭箭
          ctx.save();
          ctx.translate(u * 0.50, u * 0.04);
          ctx.strokeStyle = '#92400E';
          ctx.lineWidth = Math.max(2, u * 0.06);
          ctx.beginPath();
          ctx.arc(-u * 0.12, 0, u * 0.34, -1.05, 1.05);
          ctx.stroke();
          ctx.strokeStyle = '#F8FAFC';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(u * 0.05, -u * 0.28);
          ctx.lineTo(u * 0.05, u * 0.28);
          ctx.stroke();
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = Math.max(1.5, u * 0.04);
          ctx.beginPath();
          ctx.moveTo(-u * 0.08, 0);
          ctx.lineTo(u * 0.34, 0);
          ctx.stroke();
          ctx.restore();
        }
        drawMintEye(ctx, -u * 0.13, -u * 0.32, u * 0.072, 0.15, 0);
        drawMintEye(ctx, u * 0.13, -u * 0.32, u * 0.072, 0.15, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.19, u * 0.12, 0.14);
        break;
      }

      case 'naiyu': {
        // 海豹流线型奶鱼 + 鳍肢 + 鱼尾
        ctx.fillStyle = yellowGrad;
        // 鱼尾鳍
        ctx.beginPath();
        ctx.moveTo(-u * 0.26, u * 0.44);
        ctx.lineTo(-u * 0.72, u * 0.44);
        ctx.lineTo(-u * 0.54, u * 0.66);
        ctx.lineTo(-u * 0.72, u * 0.86);
        ctx.lineTo(-u * 0.18, u * 0.68);
        ctx.closePath();
        ctx.fill();
        // 流线躯干
        ctx.beginPath();
        ctx.ellipse(u * 0.04, u * 0.04, u * 0.36, u * 0.66, 0.24, 0, Math.PI * 2);
        ctx.fill();
        // 侧鳍
        ctx.beginPath();
        ctx.ellipse(-u * 0.34, -u * 0.02, u * 0.22, u * 0.10, -0.45, 0, Math.PI * 2);
        ctx.ellipse(u * 0.36, u * 0.08, u * 0.22, u * 0.10, 0.45, 0, Math.PI * 2);
        ctx.fill();
        drawClayHighlight(ctx, u * 0.08, -u * 0.38, u * 0.14, u * 0.09, -0.2, 0.48);
        drawBellyPatch(ctx, u * 0.08, u * 0.14, u * 0.24, u * 0.30, 0.2);
        drawMintEye(ctx, u * 0.04, -u * 0.42, u * 0.074, 0, 0);
        drawMintEye(ctx, u * 0.28, -u * 0.42, u * 0.070, 0, 0);
        drawDeadpanMouth(ctx, u * 0.16, -u * 0.28, u * 0.12, 0.1);
        break;
      }

      case 'naicha': {
        // 立体马克杯奶茶（双层把手 + 深茶挂壁珍珠 + 吸管 + 捧腹大笑表情 + 小脚）
        drawTaupePaw(ctx, -u * 0.22, u * 0.80, u * 0.13, 0, true);
        drawTaupePaw(ctx, u * 0.22, u * 0.80, u * 0.13, 0, true);
        // 立体双色把手
        ctx.strokeStyle = PAL.yellowShadow;
        ctx.lineWidth = u * 0.15;
        ctx.beginPath();
        ctx.arc(u * 0.56, u * 0.02, u * 0.23, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.stroke();
        ctx.strokeStyle = PAL.yellowTop;
        ctx.lineWidth = u * 0.08;
        ctx.beginPath();
        ctx.arc(u * 0.55, u * 0.0, u * 0.22, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
        // 粗吸管
        ctx.save();
        ctx.strokeStyle = '#92400E';
        ctx.lineWidth = u * 0.11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(u * 0.16, -u * 0.46);
        ctx.lineTo(u * 0.34, -u * 0.86);
        ctx.stroke();
        ctx.restore();
        // 杯身
        ctx.fillStyle = yellowGrad;
        ctx.beginPath();
        ctx.moveTo(-u * 0.52, -u * 0.46);
        ctx.lineTo(u * 0.52, -u * 0.46);
        ctx.bezierCurveTo(u * 0.50, u * 0.44, u * 0.38, u * 0.68, 0, u * 0.68);
        ctx.bezierCurveTo(-u * 0.38, u * 0.68, -u * 0.50, u * 0.44, -u * 0.52, -u * 0.46);
        ctx.closePath();
        ctx.fill();
        drawClayHighlight(ctx, -u * 0.28, -u * 0.06, u * 0.10, u * 0.28, 0.1, 0.44);
        // 挂壁焦糖珍珠纹理
        ctx.fillStyle = '#3E1C04';
        ctx.beginPath();
        ctx.arc(-u * 0.34, u * 0.42, u * 0.075, 0, Math.PI * 2);
        ctx.arc(-u * 0.14, u * 0.50, u * 0.085, 0, Math.PI * 2);
        ctx.arc(u * 0.12, u * 0.48, u * 0.08, 0, Math.PI * 2);
        ctx.arc(u * 0.32, u * 0.40, u * 0.07, 0, Math.PI * 2);
        ctx.fill();
        // 杯口奶盖 & 浓郁黑茶
        ctx.fillStyle = '#FFF3B0';
        ctx.beginPath();
        ctx.ellipse(0, -u * 0.46, u * 0.52, u * 0.15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4B3624';
        ctx.beginPath();
        ctx.ellipse(0, -u * 0.46, u * 0.42, u * 0.10, 0, 0, Math.PI * 2);
        ctx.fill();
        // 表情与小手
        drawSquintLaughEye(ctx, -u * 0.18, -u * 0.14, u * 0.072, -1);
        drawSquintLaughEye(ctx, u * 0.18, -u * 0.14, u * 0.072, 1);
        drawLaughMouth(ctx, 0, u * 0.08, u * 0.20, u * 0.14, false);
        drawTaupePaw(ctx, -u * 0.20, u * 0.34, u * 0.12, 0.2, true);
        drawTaupePaw(ctx, u * 0.20, u * 0.34, u * 0.12, Math.PI - 0.2, true);
        break;
      }

      case 'naiping': {
        // 细长水滴/奶瓶状 + 底部乳白奶液渐变 + 顶嘴
        var bottleGrad = ctx.createLinearGradient(0, -u * 0.84, 0, u * 0.80);
        bottleGrad.addColorStop(0, PAL.yellowTop);
        bottleGrad.addColorStop(0.45, PAL.yellowMid);
        bottleGrad.addColorStop(0.75, '#F5E7C4');
        bottleGrad.addColorStop(1, '#FFFDF7');
        ctx.fillStyle = bottleGrad;
        ctx.beginPath();
        ctx.moveTo(0, -u * 0.86);
        ctx.bezierCurveTo(u * 0.16, -u * 0.86, u * 0.24, -u * 0.45, u * 0.46, u * 0.12);
        ctx.bezierCurveTo(u * 0.56, u * 0.52, u * 0.34, u * 0.78, 0, u * 0.78);
        ctx.bezierCurveTo(-u * 0.34, u * 0.78, -u * 0.56, u * 0.52, -u * 0.46, u * 0.12);
        ctx.bezierCurveTo(-u * 0.24, -u * 0.45, -u * 0.16, -u * 0.86, 0, -u * 0.86);
        ctx.closePath();
        ctx.fill();
        drawClayHighlight(ctx, -u * 0.16, -u * 0.16, u * 0.10, u * 0.28, 0.25, 0.46);
        drawMintEye(ctx, -u * 0.11, -u * 0.56, u * 0.068, 0, 0);
        drawMintEye(ctx, u * 0.11, -u * 0.56, u * 0.068, 0, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.44, u * 0.11, 0.05);
        break;
      }

      case 'sigma_nai': {
        // 西格玛奶：宽阔倒三角肌肉猛男 + 棱角方下巴 + 高冷粗眉眯眼 + 胸腹肌线条 + 歪嘴邪笑
        drawOrganicLimb(ctx, -u * 0.26, u * 0.50, -u * 0.28, u * 0.86, u * 0.26, false, PAL.yellowShadow);
        drawOrganicLimb(ctx, u * 0.26, u * 0.50, u * 0.28, u * 0.86, u * 0.26, false, PAL.yellowMid);
        drawTaupePaw(ctx, -u * 0.30, u * 0.88, u * 0.15, -0.08, true);
        drawTaupePaw(ctx, u * 0.30, u * 0.88, u * 0.15, 0.08, true);
        drawOrganicLimb(ctx, -u * 0.56, -u * 0.16, -u * 0.64, u * 0.34, u * 0.26, true, PAL.yellowShadow);
        drawOrganicLimb(ctx, u * 0.56, -u * 0.16, u * 0.64, u * 0.34, u * 0.26, true, PAL.yellowMid);

        // 倒三角肌肉躯干 + 立体胸肌轮廓
        ctx.fillStyle = yellowGrad;
        ctx.beginPath();
        ctx.moveTo(-u * 0.60, -u * 0.26);
        ctx.quadraticCurveTo(0, -u * 0.38, u * 0.60, -u * 0.26);
        ctx.lineTo(u * 0.42, u * 0.56);
        ctx.quadraticCurveTo(0, u * 0.68, -u * 0.42, u * 0.56);
        ctx.closePath();
        ctx.fill();
        drawClayHighlight(ctx, -u * 0.24, -u * 0.14, u * 0.18, u * 0.10, -0.2, 0.42);
        drawClayHighlight(ctx, u * 0.20, -u * 0.14, u * 0.16, u * 0.09, 0.2, 0.32);
        drawBellyPatch(ctx, 0, u * 0.20, u * 0.30, u * 0.28, 0);
        // 胸腹肌粘土雕线
        ctx.strokeStyle = 'rgba(181, 102, 10, 0.38)';
        ctx.lineWidth = Math.max(1.4, u * 0.032);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-u * 0.36, -u * 0.02);
        ctx.quadraticCurveTo(-u * 0.16, u * 0.04, 0, -u * 0.02);
        ctx.quadraticCurveTo(u * 0.16, u * 0.04, u * 0.36, -u * 0.02);
        ctx.moveTo(0, -u * 0.02);
        ctx.lineTo(0, u * 0.42);
        ctx.stroke();

        // 棱角分明方下巴冷峻脸
        ctx.fillStyle = yellowGrad;
        ctx.beginPath();
        ctx.moveTo(-u * 0.27, -u * 0.78);
        ctx.quadraticCurveTo(0, -u * 0.90, u * 0.27, -u * 0.78);
        ctx.lineTo(u * 0.30, -u * 0.35);
        ctx.lineTo(u * 0.15, -u * 0.20);
        ctx.lineTo(-u * 0.15, -u * 0.20);
        ctx.lineTo(-u * 0.30, -u * 0.35);
        ctx.closePath();
        ctx.fill();
        drawClayHighlight(ctx, -u * 0.10, -u * 0.74, u * 0.12, u * 0.06, -0.2, 0.5);

        // 高冷浓眉与眯眼
        ctx.strokeStyle = '#1E1610';
        ctx.lineWidth = Math.max(2.2, u * 0.06);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-u * 0.22, -u * 0.62);
        ctx.lineTo(-u * 0.05, -u * 0.57);
        ctx.moveTo(u * 0.05, -u * 0.57);
        ctx.lineTo(u * 0.22, -u * 0.62);
        ctx.stroke();
        ctx.lineWidth = Math.max(1.5, u * 0.038);
        ctx.beginPath();
        ctx.moveTo(-u * 0.19, -u * 0.52);
        ctx.lineTo(-u * 0.07, -u * 0.50);
        ctx.moveTo(u * 0.07, -u * 0.50);
        ctx.lineTo(u * 0.19, -u * 0.52);
        ctx.stroke();
        // 自信邪魅歪嘴
        ctx.lineWidth = Math.max(1.6, u * 0.042);
        ctx.beginPath();
        ctx.moveTo(-u * 0.09, -u * 0.35);
        ctx.quadraticCurveTo(u * 0.05, -u * 0.31, u * 0.16, -u * 0.40);
        ctx.stroke();
        break;
      }

      case 'zodiac_dragon': {
        // 立体分叉龙角 + 金橙背刺 + 飘逸龙须 + 弯曲龙尾
        ctx.fillStyle = PAL.yellowMid;
        // 龙尾 + 尖刺
        drawOrganicLimb(ctx, -u * 0.34, u * 0.44, -u * 0.80, u * 0.08, u * 0.18, false, PAL.yellowShadow);
        for (var sp = 0; sp < 4; sp++) {
          var sy = -u * 0.24 + sp * u * 0.16;
          ctx.fillStyle = sp % 2 === 0 ? '#F59E0B' : '#EA580C';
          ctx.beginPath();
          ctx.moveTo(-u * 0.30, sy);
          ctx.lineTo(-u * 0.56, sy - u * 0.07);
          ctx.lineTo(-u * 0.35, sy + u * 0.11);
          ctx.closePath();
          ctx.fill();
        }
        // 立体双分叉龙角
        for (var hs = -1; hs <= 1; hs += 2) {
          drawOrganicLimb(ctx, hs * u * 0.16, -u * 0.74, hs * u * 0.30, -u * 1.02, u * 0.095, false, '#F5C442');
          drawOrganicLimb(ctx, hs * u * 0.23, -u * 0.88, hs * u * 0.38, -u * 0.92, u * 0.06, false, '#FEF08A');
        }
        drawOrganicLimb(ctx, -u * 0.18, u * 0.54, -u * 0.22, u * 0.86, u * 0.22, false, PAL.yellowShadow);
        drawOrganicLimb(ctx, u * 0.18, u * 0.54, u * 0.22, u * 0.86, u * 0.22, false, PAL.yellowMid);
        drawTaupePaw(ctx, -u * 0.25, u * 0.88, u * 0.14, -0.08, true);
        drawTaupePaw(ctx, u * 0.25, u * 0.88, u * 0.14, 0.08, true);
        drawBasicPear(ctx, u, 'yellow', u * 0.36, u * 0.32);
        drawOrganicLimb(ctx, u * 0.28, -u * 0.04, u * 0.54, u * 0.14, u * 0.17, true, PAL.yellowMid);
        drawOrganicLimb(ctx, -u * 0.28, -u * 0.04, -u * 0.48, u * 0.18, u * 0.17, true, PAL.yellowShadow);
        // 飘逸金色龙须
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = Math.max(1.5, u * 0.04);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-u * 0.24, -u * 0.42);
        ctx.quadraticCurveTo(-u * 0.48, -u * 0.36, -u * 0.56, -u * 0.48);
        ctx.moveTo(u * 0.24, -u * 0.42);
        ctx.quadraticCurveTo(u * 0.48, -u * 0.36, u * 0.56, -u * 0.48);
        ctx.stroke();
        drawMintEye(ctx, -u * 0.14, -u * 0.54, u * 0.082, 0.15, 0, -0.2);
        drawMintEye(ctx, u * 0.16, -u * 0.54, u * 0.082, 0.15, 0, 0.2);
        drawDeadpanMouth(ctx, u * 0.02, -u * 0.40, u * 0.16, 0.15);
        break;
      }

      case 'zodiac_snake': {
        // 盘绕蛇身 + 焦橙色尾尖
        ctx.fillStyle = PAL.yellowMid;
        ctx.beginPath();
        ctx.ellipse(0, u * 0.68, u * 0.58, u * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(182, 118, 22, 0.35)';
        ctx.beginPath();
        ctx.ellipse(0, u * 0.66, u * 0.32, u * 0.10, 0, 0, Math.PI * 2);
        ctx.fill();

        // 焦橙尾尖
        ctx.strokeStyle = '#A84214';
        ctx.lineWidth = u * 0.12;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(u * 0.46, u * 0.64);
        ctx.quadraticCurveTo(u * 0.72, u * 0.46, u * 0.74, u * 0.16);
        ctx.stroke();

        // S 型蛇身
        ctx.strokeStyle = PAL.yellowTop;
        ctx.lineWidth = u * 0.24;
        ctx.beginPath();
        ctx.moveTo(-u * 0.16, u * 0.62);
        ctx.bezierCurveTo(-u * 0.46, u * 0.24, u * 0.36, -u * 0.04, 0, -u * 0.50);
        ctx.stroke();

        // 蛇头
        ctx.fillStyle = yellowGrad;
        ctx.beginPath();
        ctx.ellipse(0, -u * 0.62, u * 0.34, u * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        drawMintEye(ctx, -u * 0.16, -u * 0.64, u * 0.075, 0, 0);
        drawMintEye(ctx, u * 0.16, -u * 0.64, u * 0.075, 0, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.50, u * 0.16, 0.15);
        break;
      }

      case 'zodiac_tiger': {
        // 虎纹 + 额头“王”字 + 欢脱单脚踢姿
        drawOrganicLimb(ctx, -u * 0.18, u * 0.52, -u * 0.44, u * 0.42, u * 0.20, false, PAL.yellowMid);
        drawOrganicLimb(ctx, u * 0.18, u * 0.52, u * 0.20, u * 0.86, u * 0.20, false, PAL.yellowMid);
        drawOrganicLimb(ctx, -u * 0.38, -u * 0.08, -u * 0.66, -u * 0.34, u * 0.18, false, PAL.yellowMid);
        drawOrganicLimb(ctx, u * 0.38, -u * 0.08, u * 0.66, -u * 0.34, u * 0.18, false, PAL.yellowMid);

        // 圆虎耳
        for (var ts = -1; ts <= 1; ts += 2) {
          ctx.fillStyle = PAL.yellowMid;
          ctx.beginPath();
          ctx.arc(ts * u * 0.24, -u * 0.72, u * 0.11, 0, Math.PI * 2);
          ctx.fill();
        }
        drawBasicPear(ctx, u, 'yellow', u * 0.34, u * 0.30);

        // 黑色虎纹 & 王字
        ctx.strokeStyle = '#2B2014';
        ctx.lineWidth = Math.max(2, u * 0.045);
        ctx.lineCap = 'round';
        // 额头“王”
        ctx.beginPath();
        ctx.moveTo(-u * 0.10, -u * 0.78); ctx.lineTo(u * 0.10, -u * 0.78);
        ctx.moveTo(-u * 0.08, -u * 0.72); ctx.lineTo(u * 0.08, -u * 0.72);
        ctx.moveTo(-u * 0.12, -u * 0.66); ctx.lineTo(u * 0.12, -u * 0.66);
        ctx.moveTo(0, -u * 0.78); ctx.lineTo(0, -u * 0.66);
        ctx.stroke();
        // 脸侧虎纹
        for (var k = -1; k <= 1; k += 2) {
          ctx.beginPath();
          ctx.moveTo(k * u * 0.28, -u * 0.54); ctx.lineTo(k * u * 0.18, -u * 0.52);
          ctx.moveTo(k * u * 0.30, -u * 0.45); ctx.lineTo(k * u * 0.20, -u * 0.45);
          ctx.stroke();
        }
        drawMintEye(ctx, -u * 0.14, -u * 0.52, u * 0.075, 0, 0);
        drawMintEye(ctx, u * 0.14, -u * 0.52, u * 0.075, 0, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.38, u * 0.15, 0.2);
        break;
      }

      case 'zodiac_monkey': {
        // 挠头长尾猴
        ctx.strokeStyle = PAL.yellowMid;
        ctx.lineWidth = u * 0.10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-u * 0.24, u * 0.62);
        ctx.quadraticCurveTo(-u * 0.78, u * 0.72, -u * 0.64, u * 0.42);
        ctx.stroke();
        // 圆猴耳
        for (var ms = -1; ms <= 1; ms += 2) {
          ctx.fillStyle = PAL.yellowMid;
          ctx.beginPath();
          ctx.arc(ms * u * 0.34, -u * 0.48, u * 0.13, 0, Math.PI * 2);
          ctx.fill();
        }
        drawOrganicLimb(ctx, -u * 0.22, u * 0.54, -u * 0.22, u * 0.85, u * 0.20, false, PAL.yellowShadow);
        drawOrganicLimb(ctx, u * 0.22, u * 0.54, u * 0.22, u * 0.85, u * 0.20, false, PAL.yellowMid);
        drawBasicPear(ctx, u, 'yellow', u * 0.38, u * 0.34);
        // 右手抬起挠头
        drawOrganicLimb(ctx, u * 0.40, -u * 0.08, u * 0.58, -u * 0.48, u * 0.17, false, PAL.yellowMid);
        drawOrganicLimb(ctx, u * 0.58, -u * 0.48, u * 0.26, -u * 0.76, u * 0.16, false, PAL.yellowMid);
        drawOrganicLimb(ctx, -u * 0.40, -u * 0.04, -u * 0.52, u * 0.30, u * 0.17, false, PAL.yellowShadow);
        drawMintEye(ctx, -u * 0.13, -u * 0.52, u * 0.075, 0, 0);
        drawMintEye(ctx, u * 0.13, -u * 0.52, u * 0.075, 0, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.38, u * 0.15, 0.22);
        break;
      }

      case 'zodiac_dog': {
        // 坐姿垂耳小狗 + 翘尾
        drawOrganicLimb(ctx, u * 0.38, u * 0.46, u * 0.64, u * 0.24, u * 0.12, false, PAL.yellowMid);
        drawBasicPear(ctx, u, 'yellow', u * 0.36, u * 0.34);
        for (var dgs = -1; dgs <= 1; dgs += 2) {
          ctx.fillStyle = '#E6B232';
          ctx.beginPath();
          ctx.ellipse(dgs * u * 0.30, -u * 0.46, u * 0.11, u * 0.22, dgs * -0.24, 0, Math.PI * 2);
          ctx.fill();
        }
        drawOrganicLimb(ctx, -u * 0.34, 0, -u * 0.22, u * 0.32, u * 0.16, false, PAL.yellowShadow);
        drawOrganicLimb(ctx, u * 0.34, 0, u * 0.22, u * 0.32, u * 0.16, false, PAL.yellowMid);
        drawTaupePaw(ctx, -u * 0.24, u * 0.78, u * 0.14, 0, false);
        drawTaupePaw(ctx, u * 0.24, u * 0.78, u * 0.14, 0, false);
        drawMintEye(ctx, -u * 0.14, -u * 0.56, u * 0.078, 0, 0);
        drawMintEye(ctx, u * 0.14, -u * 0.56, u * 0.078, 0, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.42, u * 0.14, 0.12);
        break;
      }

      case 'zodiac_goat': {
        // 双小角 + 卧姿 + 灰蹄
        ctx.fillStyle = yellowGrad;
        ctx.beginPath();
        ctx.ellipse(u * 0.12, u * 0.26, u * 0.58, u * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        drawOrganicLimb(ctx, -u * 0.24, u * 0.40, -u * 0.56, u * 0.62, u * 0.16, false, PAL.yellowMid);
        drawOrganicLimb(ctx, 0, u * 0.42, -u * 0.24, u * 0.66, u * 0.16, false, PAL.yellowMid);
        drawTaupePaw(ctx, -u * 0.58, u * 0.64, u * 0.10, 0, false);
        drawTaupePaw(ctx, -u * 0.26, u * 0.68, u * 0.10, 0, false);
        // 头 + 小羊角 + 耳
        ctx.fillStyle = yellowGrad;
        ctx.beginPath();
        ctx.ellipse(-u * 0.22, -u * 0.24, u * 0.32, u * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        for (var gs = -1; gs <= 1; gs += 2) {
          drawOrganicLimb(ctx, -u * 0.22 + gs * u * 0.12, -u * 0.48, -u * 0.22 + gs * u * 0.20, -u * 0.68, u * 0.08, false, '#FFF3BE');
          ctx.fillStyle = PAL.yellowMid;
          ctx.beginPath();
          ctx.ellipse(-u * 0.22 + gs * u * 0.32, -u * 0.34, u * 0.14, u * 0.07, gs * -0.25, 0, Math.PI * 2);
          ctx.fill();
        }
        drawMintEye(ctx, -u * 0.34, -u * 0.26, u * 0.070, 0, 0);
        drawMintEye(ctx, -u * 0.10, -u * 0.26, u * 0.070, 0, 0);
        drawDeadpanMouth(ctx, -u * 0.22, -u * 0.12, u * 0.12, 0.15);
        break;
      }

      case 'zodiac_ox': {
        // 弯牛角 + 壮躯 + 灰蹄
        drawOrganicLimb(ctx, -u * 0.24, u * 0.54, -u * 0.26, u * 0.86, u * 0.22, false, PAL.yellowShadow);
        drawOrganicLimb(ctx, u * 0.24, u * 0.54, u * 0.26, u * 0.86, u * 0.22, false, PAL.yellowMid);
        drawTaupePaw(ctx, -u * 0.28, u * 0.88, u * 0.13, 0, false);
        drawTaupePaw(ctx, u * 0.28, u * 0.88, u * 0.13, 0, false);
        drawBasicPear(ctx, u, 'yellow', u * 0.44, u * 0.38);
        // 弯牛角 + 耳
        ctx.strokeStyle = '#CFC8BC';
        ctx.lineWidth = u * 0.10;
        ctx.lineCap = 'round';
        for (var os = -1; os <= 1; os += 2) {
          ctx.beginPath();
          ctx.moveTo(os * u * 0.22, -u * 0.72);
          ctx.quadraticCurveTo(os * u * 0.42, -u * 0.78, os * u * 0.36, -u * 0.98);
          ctx.stroke();
          ctx.fillStyle = PAL.yellowMid;
          ctx.beginPath();
          ctx.ellipse(os * u * 0.38, -u * 0.60, u * 0.14, u * 0.07, os * -0.2, 0, Math.PI * 2);
          ctx.fill();
        }
        drawOrganicLimb(ctx, -u * 0.44, -u * 0.04, -u * 0.18, u * 0.14, u * 0.19, false, PAL.yellowMid);
        drawOrganicLimb(ctx, u * 0.44, -u * 0.04, u * 0.54, u * 0.26, u * 0.19, false, PAL.yellowMid);
        drawMintEye(ctx, -u * 0.16, -u * 0.56, u * 0.078, 0, 0);
        drawMintEye(ctx, u * 0.16, -u * 0.56, u * 0.078, 0, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.42, u * 0.16, 0.16);
        break;
      }

      case 'zodiac_pig': {
        // 贵妃躺塌耳猪鼻圆润身
        ctx.fillStyle = yellowGrad;
        ctx.beginPath();
        ctx.ellipse(u * 0.14, u * 0.28, u * 0.58, u * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        drawOrganicLimb(ctx, -u * 0.38, u * 0.30, -u * 0.60, u * 0.08, u * 0.16, false, PAL.yellowMid);
        ctx.beginPath();
        ctx.ellipse(-u * 0.28, -u * 0.06, u * 0.34, u * 0.30, -0.2, 0, Math.PI * 2);
        ctx.fill();
        // 塌猪耳
        for (var ps = -1; ps <= 1; ps += 2) {
          ctx.fillStyle = '#E6B232';
          ctx.beginPath();
          ctx.ellipse(-u * 0.28 + ps * u * 0.26, -u * 0.24, u * 0.13, u * 0.09, ps * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        drawMintEye(ctx, -u * 0.40, -u * 0.10, u * 0.064, 0, 0);
        drawMintEye(ctx, -u * 0.16, -u * 0.10, u * 0.064, 0, 0);
        // 猪鼻
        ctx.fillStyle = '#E8AD38';
        ctx.beginPath();
        ctx.ellipse(-u * 0.28, u * 0.02, u * 0.11, u * 0.075, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4B321A';
        ctx.beginPath();
        ctx.arc(-u * 0.32, u * 0.02, u * 0.022, 0, Math.PI * 2);
        ctx.arc(-u * 0.24, u * 0.02, u * 0.022, 0, Math.PI * 2);
        ctx.fill();
        drawDeadpanMouth(ctx, -u * 0.28, u * 0.13, u * 0.10, 0.22);
        break;
      }

      case 'zodiac_horse': {
        // 四足马身接长颈奶蛙头
        drawOrganicLimb(ctx, -u * 0.44, u * 0.20, -u * 0.70, u * 0.56, u * 0.14, false, PAL.yellowShadow);
        drawOrganicLimb(ctx, -u * 0.34, u * 0.34, -u * 0.38, u * 0.84, u * 0.18, false, PAL.yellowShadow);
        drawOrganicLimb(ctx, -u * 0.14, u * 0.36, -u * 0.18, u * 0.84, u * 0.18, false, PAL.yellowMid);
        drawOrganicLimb(ctx, u * 0.28, u * 0.36, u * 0.32, u * 0.84, u * 0.18, false, PAL.yellowMid);
        drawOrganicLimb(ctx, u * 0.34, u * 0.32, u * 0.56, u * 0.62, u * 0.18, false, PAL.yellowTop);
        ctx.fillStyle = yellowGrad;
        // 马身
        ctx.beginPath();
        ctx.ellipse(0, u * 0.22, u * 0.50, u * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        // 长颈接奶蛙头
        ctx.beginPath();
        ctx.moveTo(u * 0.08, u * 0.12);
        ctx.quadraticCurveTo(u * 0.12, -u * 0.48, u * 0.28, -u * 0.66);
        ctx.arc(u * 0.32, -u * 0.52, u * 0.22, -Math.PI * 0.5, Math.PI * 0.4);
        ctx.quadraticCurveTo(u * 0.48, u * 0.04, u * 0.44, u * 0.26);
        ctx.closePath();
        ctx.fill();
        drawClayHighlight(ctx, u * 0.24, -u * 0.64, u * 0.11, u * 0.07, -0.3, 0.46);
        drawMintEye(ctx, u * 0.22, -u * 0.54, u * 0.068, 0.2, 0);
        drawMintEye(ctx, u * 0.44, -u * 0.54, u * 0.068, 0.2, 0);
        drawDeadpanMouth(ctx, u * 0.34, -u * 0.40, u * 0.12, 0.12);
        break;
      }

      default: {
        drawBasicPear(ctx, u, 'yellow', u * 0.38, u * 0.34);
        drawMintEye(ctx, -u * 0.14, -u * 0.56, u * 0.08, 0, 0);
        drawMintEye(ctx, u * 0.14, -u * 0.56, u * 0.08, 0, 0);
        drawDeadpanMouth(ctx, 0, -u * 0.42, u * 0.14, 0.08);
        break;
      }
    }

    ctx.restore();
  }

  /**
   * 获取指定角色的离屏贴图缓存（按 id + 量化尺寸缓存，绝不卡顿）
   * @param {string} id
   * @param {number} size
   * @returns {HTMLCanvasElement|null}
   */
  function getSprite(id, size) {
    var safeId = CHARACTER_META[id] ? id : 'naiwa';
    var qSize = quantizeSize(size);
    var dpr = (typeof global.devicePixelRatio === 'number' && global.devicePixelRatio > 1)
      ? Math.min(2, Math.round(global.devicePixelRatio * 2) / 2)
      : 1;
    var key = safeId + ':' + qSize + '@' + dpr;
    if (SPRITE_CACHE[key]) {
      return SPRITE_CACHE[key];
    }
    if (typeof document === 'undefined') return null;

    var logicalSize = Math.ceil(qSize * 1.6);
    var off = document.createElement('canvas');
    off.width = Math.ceil(logicalSize * dpr);
    off.height = Math.ceil(logicalSize * dpr);
    var octx = off.getContext('2d');
    if (octx) {
      octx.scale(dpr, dpr);
      drawCharacterToCanvas(octx, safeId, qSize, logicalSize * 0.5, logicalSize * 0.52);
    }

    if (CACHE_KEYS.length >= MAX_CACHE_ENTRIES) {
      var oldest = CACHE_KEYS.shift();
      delete SPRITE_CACHE[oldest];
    }
    SPRITE_CACHE[key] = off;
    CACHE_KEYS.push(key);
    return off;
  }

  function drawCharacter(ctx, id, x, y, size, opts) {
    return drawUnit(ctx, id, x, y, size, opts);
  }

  /**
   * 绘制缓存单位并叠加轻量挤压拉伸、弹跳、朝向翻转与受击闪白
   * @param {CanvasRenderingContext2D} ctx
   * @param {string} id
   * @param {number} x
   * @param {number} y
   * @param {number} size
   * @param {object} [opts]
   */
  function drawUnit(ctx, id, x, y, size, opts) {
    opts = opts || {};
    var s = size || 64;
    var facing = opts.facing === -1 ? -1 : 1;
    var squashX = opts.squashX || 1;
    var squashY = opts.squashY || 1;
    var rot = opts.rot || 0;
    var bob = opts.walkBob || 0;
    var alpha = typeof opts.alpha === 'number' ? opts.alpha : 1;

    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.translate(x, y);

    if (opts.shadow !== false) {
      ctx.fillStyle = 'rgba(65, 45, 16, 0.18)';
      ctx.beginPath();
      ctx.ellipse(0, s * 0.42, s * 0.34, s * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(0, bob);
    if (rot) ctx.rotate(rot);
    ctx.scale(facing * squashX, squashY);

    var sprite = getSprite(id, s);
    if (sprite) {
      var drawDim = s * 1.6;
      ctx.drawImage(sprite, -drawDim * 0.5, -drawDim * 0.52, drawDim, drawDim);
    } else {
      drawCharacterToCanvas(ctx, id, s);
    }

    if (opts.flashWhite) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * 辅助绘制金色「哈哈哈」笑声冲击波纹（零全局模糊特效高效渲染）
   */
  function drawLaughWave(ctx, x, y, radius, alpha, text) {
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.strokeStyle = '#FFD23F';
    ctx.lineWidth = Math.max(2, radius * 0.06);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(4, radius), 0, Math.PI * 2);
    ctx.stroke();

    if (text) {
      ctx.fillStyle = '#FFE875';
      ctx.font = '900 ' + Math.round(clamp(radius * 0.28, 12, 28)) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y - radius * 0.65);
    }
    ctx.restore();
  }

  function clearCache() {
    SPRITE_CACHE = Object.create(null);
    CACHE_KEYS = [];
  }

  global.NaiwaSprites = {
    CHARACTER_IDS: CHARACTER_IDS,
    CHARACTER_META: CHARACTER_META,
    drawProtagonist: drawProtagonist,
    drawCharacter: drawCharacter,
    getSprite: getSprite,
    drawUnit: drawUnit,
    drawLaughWave: drawLaughWave,
    clearCache: clearCache,
    getCacheSize: function () { return CACHE_KEYS.length; }
  };
})(window);
