(function (global) {
    "use strict";

    var MODEL_ID = "enemy-granite";
    var CACHE_DPR = 2;
    var PI = Math.PI;
    var TWO_PI = PI * 2;

    var PALETTE = {
        granitePeak: "#F0EEEC",
        graniteLight: "#E4E0DC",
        graniteMid: "#D8D4D0",
        graniteShade: "#A9A4A0",
        graniteDeep: "#5B5653",
        micaDark: "#333231",
        micaMid: "#555351",
        micaSoft: "#7C7875",
        feldsparPink: "rgba(203, 184, 174, 0.13)",
        bellyLight: "#F4F2EE",
        bellyMid: "#E6E2DC",
        bellyShade: "#BEB8B1",
        eyeRing: "#C8D98E",
        eyeRingShade: "#99AA68",
        eyePupil: "#1E211C",
        eyeShine: "#FFFFFF",
        smileStroke: "#625E5A",
        iceLit: "#EBF9FF",
        iceMid: "#A2DCF4",
        emberCore: "#FFE4A3",
        emberMid: "#F58B3B"
    };

    var TIER_CONFIG = {
        1: { scale: 1.0, torsoW: 66, torsoH: 54, bellyW: 40, shoulderW: 16, shoulderH: 18, armLen: 34, armW: 18, legLen: 26, legW: 20, speckleDensity: 150, plump: 0.9, seed: 5101 },
        2: { scale: 1.12, torsoW: 74, torsoH: 60, bellyW: 45, shoulderW: 23, shoulderH: 25, armLen: 39, armW: 22, legLen: 29, legW: 23, speckleDensity: 210, plump: 0.45, seed: 6203 },
        3: { scale: 1.24, torsoW: 82, torsoH: 66, bellyW: 50, shoulderW: 31, shoulderH: 30, armLen: 46, armW: 27, legLen: 33, legW: 27, speckleDensity: 275, plump: 0.2, seed: 7307 },
        4: { scale: 1.38, torsoW: 92, torsoH: 74, bellyW: 56, shoulderW: 37, shoulderH: 36, armLen: 54, armW: 32, legLen: 37, legW: 31, speckleDensity: 350, plump: 0.0, seed: 8419 }
    };

    var CACHE = null;

    function clampTier(tier) {
        var t = Math.round(Number(tier) || 1);
        return t < 1 ? 1 : (t > 4 ? 4 : t);
    }

    function createRng(seed) {
        var s = seed >>> 0;
        return function () {
            s = (s + 0x6D2B79F5) >>> 0;
            var t = Math.imul ? Math.imul(s ^ (s >>> 15), 1 | s) : ((s ^ (s >>> 15)) * (1 | s)) >>> 0;
            t = (t + (Math.imul ? Math.imul(t ^ (t >>> 7), 61 | t) : ((t ^ (t >>> 7)) * (61 | t)))) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function createCanvas(w, h) {
        if (typeof document === "undefined" || !document.createElement) {
            return null;
        }
        var c = global.document.createElement("canvas");
        c.width = Math.max(2, Math.ceil(w * CACHE_DPR));
        c.height = Math.max(2, Math.ceil(h * CACHE_DPR));
        var ctx = c.getContext("2d");
        ctx.scale(CACHE_DPR, CACHE_DPR);
        return { canvas: c, ctx: ctx, logicalW: w, logicalH: h };
    }

    function paintGraniteSpeckles(ctx, cx, cy, rx, ry, count, seed, densityScale) {
        var rng = createRng(seed);
        var total = Math.max(12, Math.round(count * densityScale));
        var i, a, d, px, py, r, pick;
        ctx.save();
        // Subtle warm-pink feldspar undertone dots
        var pinkCount = Math.round(total * 0.22);
        ctx.fillStyle = PALETTE.feldsparPink;
        for (i = 0; i < pinkCount; i++) {
            a = rng() * TWO_PI;
            d = Math.sqrt(rng());
            px = cx + Math.cos(a) * rx * d;
            py = cy + Math.sin(a) * ry * d;
            r = 1.2 + rng() * 1.9;
            ctx.beginPath();
            ctx.arc(px, py, r, 0, TWO_PI);
            ctx.fill();
        }
        // High-frequency salt-and-pepper black mica speckles (0.55 - 1.35px)
        for (i = 0; i < total; i++) {
            a = rng() * TWO_PI;
            d = Math.sqrt(rng());
            px = cx + Math.cos(a) * rx * d;
            py = cy + Math.sin(a) * ry * d;
            r = 0.55 + rng() * 0.8;
            pick = rng();
            if (pick < 0.45) {
                ctx.fillStyle = PALETTE.micaDark;
                ctx.globalAlpha = 0.68 + rng() * 0.25;
            } else if (pick < 0.78) {
                ctx.fillStyle = PALETTE.micaMid;
                ctx.globalAlpha = 0.55 + rng() * 0.25;
            } else {
                ctx.fillStyle = PALETTE.micaSoft;
                ctx.globalAlpha = 0.42 + rng() * 0.24;
            }
            ctx.beginPath();
            ctx.arc(px, py, r, 0, TWO_PI);
            ctx.fill();
        }
        ctx.restore();
    }

    function traceTorsoPath(ctx, cfg) {
        var hw = cfg.torsoW * 0.5;
        var hh = cfg.torsoH * 0.5;
        var topW = hw * (1.02 + (1 - cfg.plump) * 0.24);
        var waistW = hw * (0.76 + cfg.plump * 0.18);
        ctx.beginPath();
        ctx.moveTo(0, -hh * 1.04);
        ctx.bezierCurveTo(topW * 0.8, -hh * 1.06, topW * 1.08, -hh * 0.54, topW * 0.98, -hh * 0.06);
        ctx.bezierCurveTo(topW * 0.9, hh * 0.44, waistW * 1.04, hh * 0.88, waistW * 0.62, hh * 0.98);
        ctx.quadraticCurveTo(0, hh * 1.08, -waistW * 0.62, hh * 0.98);
        ctx.bezierCurveTo(-waistW * 1.04, hh * 0.88, -topW * 0.9, hh * 0.44, -topW * 0.98, -hh * 0.06);
        ctx.bezierCurveTo(-topW * 1.08, -hh * 0.54, -topW * 0.8, -hh * 1.06, 0, -hh * 1.04);
        ctx.closePath();
    }

    function buildTierSprite(cfg) {
        var headW = cfg.torsoW * 0.78;
        var headH = cfg.torsoH * 0.56;
        var w = Math.ceil((cfg.torsoW + cfg.shoulderW * 1.2) * 1.45);
        var h = Math.ceil((cfg.torsoH + headH) * 1.6);
        var obj = createCanvas(w, h);
        if (!obj) { return null; }
        var ctx = obj.ctx;
        ctx.translate(w * 0.5, h * 0.57);

        var hw = cfg.torsoW * 0.5;
        var hh = cfg.torsoH * 0.5;

        // Muscular cool-white granite torso
        traceTorsoPath(ctx, cfg);
        var grad = ctx.createRadialGradient(-hw * 0.25, -hh * 0.42, 4, 0, 0, Math.max(hw, hh) * 1.35);
        grad.addColorStop(0, PALETTE.granitePeak);
        grad.addColorStop(0.42, PALETTE.graniteLight);
        grad.addColorStop(0.76, PALETTE.graniteMid);
        grad.addColorStop(1, PALETTE.graniteShade);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.save();
        traceTorsoPath(ctx, cfg);
        ctx.clip();
        paintGraniteSpeckles(ctx, 0, 0, hw * 1.15, hh * 1.05, cfg.speckleDensity, cfg.seed + 17, 1.0);
        // Subtle pectoral definition for higher tiers
        if (cfg.plump < 0.7) {
            ctx.strokeStyle = "rgba(91, 86, 83, " + ((1 - cfg.plump) * 0.34) + ")";
            ctx.lineWidth = 1.65;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(-hw * 0.82, -hh * 0.22);
            ctx.quadraticCurveTo(-hw * 0.4, -hh * 0.04, -hw * 0.06, -hh * 0.2);
            ctx.moveTo(hw * 0.82, -hh * 0.22);
            ctx.quadraticCurveTo(hw * 0.4, -hh * 0.04, hw * 0.06, -hh * 0.2);
            ctx.stroke();
        }
        ctx.restore();

        traceTorsoPath(ctx, cfg);
        ctx.strokeStyle = PALETTE.graniteDeep;
        ctx.lineWidth = 2.1;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Single foggy-white belly (35% speckle density, NO horizontal plate seams)
        var bellyRX = cfg.bellyW * 0.52;
        var bellyRY = hh * (0.64 + cfg.plump * 0.06);
        var bellyY = hh * 0.2;
        ctx.beginPath();
        ctx.ellipse(0, bellyY, bellyRX, bellyRY, 0, 0, TWO_PI);
        var bGrad = ctx.createRadialGradient(-bellyRX * 0.22, bellyY - bellyRY * 0.32, 2, 0, bellyY, bellyRY * 1.2);
        bGrad.addColorStop(0, PALETTE.bellyLight);
        bGrad.addColorStop(0.66, PALETTE.bellyMid);
        bGrad.addColorStop(1, PALETTE.bellyShade);
        ctx.fillStyle = bGrad;
        ctx.fill();

        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, bellyY, bellyRX, bellyRY, 0, 0, TWO_PI);
        ctx.clip();
        paintGraniteSpeckles(ctx, 0, bellyY, bellyRX * 0.94, bellyRY * 0.94, cfg.speckleDensity, cfg.seed + 43, 0.35);
        ctx.restore();

        ctx.beginPath();
        ctx.ellipse(0, bellyY, bellyRX, bellyRY, 0, 0, TWO_PI);
        ctx.strokeStyle = "rgba(169, 164, 160, 0.72)";
        ctx.lineWidth = 1.3;
        ctx.stroke();

        // Smooth frog head with light granite speckles + scalloped neck overlap
        var headY = -hh * 0.88;
        ctx.beginPath();
        ctx.moveTo(-headW * 0.52, headY + headH * 0.2);
        ctx.bezierCurveTo(-headW * 0.56, headY - headH * 0.46, -headW * 0.28, headY - headH * 0.72, 0, headY - headH * 0.66);
        ctx.bezierCurveTo(headW * 0.28, headY - headH * 0.72, headW * 0.56, headY - headH * 0.46, headW * 0.52, headY + headH * 0.2);
        ctx.quadraticCurveTo(headW * 0.36, headY + headH * 0.56, headW * 0.16, headY + headH * 0.46);
        ctx.quadraticCurveTo(0, headY + headH * 0.62, -headW * 0.16, headY + headH * 0.46);
        ctx.quadraticCurveTo(-headW * 0.36, headY + headH * 0.56, -headW * 0.52, headY + headH * 0.2);
        ctx.closePath();

        var hGrad = ctx.createRadialGradient(-headW * 0.15, headY - headH * 0.25, 3, 0, headY, headW * 0.72);
        hGrad.addColorStop(0, PALETTE.granitePeak);
        hGrad.addColorStop(0.65, PALETTE.graniteLight);
        hGrad.addColorStop(1, PALETTE.graniteShade);
        ctx.fillStyle = hGrad;
        ctx.fill();

        ctx.save();
        ctx.clip();
        paintGraniteSpeckles(ctx, 0, headY, headW * 0.55, headH * 0.6, cfg.speckleDensity, cfg.seed + 71, 0.24);
        ctx.restore();

        ctx.strokeStyle = PALETTE.graniteDeep;
        ctx.lineWidth = 1.95;
        ctx.lineJoin = "round";
        ctx.stroke();

        return { canvas: obj.canvas, logicalW: w, logicalH: h, ox: w * 0.5, oy: h * 0.57, headW: headW, headH: headH };
    }

    function buildCache() {
        CACHE = {};
        for (var t = 1; t <= 4; t++) {
            CACHE[t] = buildTierSprite(TIER_CONFIG[t]);
        }
        return CACHE;
    }

    function ensureCache() {
        if (!CACHE) { buildCache(); }
        return CACHE;
    }

    function drawMuscularLeg(ctx, side, cfg, walkPhase) {
        var legW = cfg.legW;
        var legH = cfg.legLen;
        var hipX = side * cfg.torsoW * 0.3;
        var hipY = cfg.torsoH * 0.32;
        var strideY = Math.max(0, -Math.sin(walkPhase)) * 5.2;
        var strideX = Math.cos(walkPhase) * 3.6;

        ctx.save();
        ctx.translate(hipX + strideX, hipY - strideY * 0.5);

        ctx.beginPath();
        ctx.moveTo(-legW * 0.5, -2);
        ctx.bezierCurveTo(-legW * 0.62, legH * 0.36, -legW * 0.46, legH * 0.78, -legW * 0.36, legH);
        ctx.lineTo(legW * 0.36, legH);
        ctx.bezierCurveTo(legW * 0.46, legH * 0.78, legW * 0.62, legH * 0.36, legW * 0.5, -2);
        ctx.closePath();

        var legGrad = ctx.createLinearGradient(-legW * 0.5, 0, legW * 0.5, legH);
        legGrad.addColorStop(0, PALETTE.granitePeak);
        legGrad.addColorStop(0.55, PALETTE.graniteMid);
        legGrad.addColorStop(1, PALETTE.graniteShade);
        ctx.fillStyle = legGrad;
        ctx.fill();

        ctx.save();
        ctx.clip();
        paintGraniteSpeckles(ctx, 0, legH * 0.48, legW * 0.6, legH * 0.55, Math.round(cfg.speckleDensity * 0.25), cfg.seed + (side > 0 ? 113 : 131), 0.75);
        ctx.restore();

        ctx.strokeStyle = PALETTE.graniteDeep;
        ctx.lineWidth = 1.9;
        ctx.stroke();

        // 3-toed webbed frog foot
        var footY = legH + 1;
        var toeSpread = legW * 0.58;
        ctx.beginPath();
        ctx.moveTo(-legW * 0.38, footY - 2);
        ctx.quadraticCurveTo(-toeSpread * 1.15, footY + 4, -toeSpread * 0.9, footY + 7);
        ctx.quadraticCurveTo(-toeSpread * 0.45, footY + 3.5, 0, footY + 8.4);
        ctx.quadraticCurveTo(toeSpread * 0.45, footY + 3.5, toeSpread * 0.9, footY + 7);
        ctx.quadraticCurveTo(toeSpread * 1.15, footY + 4, legW * 0.38, footY - 2);
        ctx.closePath();
        ctx.fillStyle = PALETTE.graniteMid;
        ctx.fill();
        ctx.strokeStyle = PALETTE.graniteDeep;
        ctx.lineWidth = 1.75;
        ctx.lineJoin = "round";
        ctx.stroke();

        ctx.restore();
    }

    function drawMuscularArm(ctx, side, cfg, swingAngle) {
        var shX = side * (cfg.torsoW * 0.46 + cfg.shoulderW * 0.16);
        var shY = -cfg.torsoH * 0.28;
        var deltoidR = cfg.shoulderH * 0.56;
        var armW = cfg.armW;
        var armLen = cfg.armLen;
        var fistR = armW * 0.66;

        ctx.save();
        ctx.translate(shX, shY);
        ctx.rotate(swingAngle);

        // Smooth muscular granite deltoid (no sharp diamond pauldron)
        ctx.beginPath();
        ctx.ellipse(side * deltoidR * 0.2, 0, deltoidR * 1.02, deltoidR * 0.88, side * 0.2, 0, TWO_PI);
        var shGrad = ctx.createRadialGradient(-deltoidR * 0.2, -deltoidR * 0.28, 2, 0, 0, deltoidR * 1.2);
        shGrad.addColorStop(0, PALETTE.granitePeak);
        shGrad.addColorStop(0.55, PALETTE.graniteLight);
        shGrad.addColorStop(1, PALETTE.graniteShade);
        ctx.fillStyle = shGrad;
        ctx.fill();
        ctx.save();
        ctx.clip();
        paintGraniteSpeckles(ctx, 0, 0, deltoidR, deltoidR, Math.round(cfg.speckleDensity * 0.2), cfg.seed + (side > 0 ? 151 : 167), 0.75);
        ctx.restore();
        ctx.strokeStyle = PALETTE.graniteDeep;
        ctx.lineWidth = 1.9;
        ctx.stroke();

        // Bicep + forearm
        var elbowX = side * armLen * 0.26;
        var elbowY = armLen * 0.48;
        var wristX = side * armLen * 0.14;
        var wristY = armLen * 0.94;

        ctx.beginPath();
        ctx.moveTo(-armW * 0.44, deltoidR * 0.25);
        ctx.quadraticCurveTo(elbowX - side * armW * 0.55, elbowY, wristX - armW * 0.42, wristY);
        ctx.lineTo(wristX + armW * 0.42, wristY);
        ctx.quadraticCurveTo(elbowX + side * armW * 0.62, elbowY, armW * 0.44, deltoidR * 0.25);
        ctx.closePath();
        var armGrad = ctx.createLinearGradient(-armW * 0.5, 0, armW * 0.5, armLen);
        armGrad.addColorStop(0, PALETTE.granitePeak);
        armGrad.addColorStop(0.58, PALETTE.graniteMid);
        armGrad.addColorStop(1, PALETTE.graniteShade);
        ctx.fillStyle = armGrad;
        ctx.fill();
        ctx.save();
        ctx.clip();
        paintGraniteSpeckles(ctx, elbowX * 0.5, elbowY, armW * 0.8, armLen * 0.5, Math.round(cfg.speckleDensity * 0.28), cfg.seed + (side > 0 ? 181 : 197), 0.8);
        ctx.restore();
        ctx.strokeStyle = PALETTE.graniteDeep;
        ctx.lineWidth = 1.85;
        ctx.stroke();

        // Clenched granite fist (no bracers)
        ctx.beginPath();
        ctx.ellipse(wristX, wristY + fistR * 0.36, fistR * 0.96, fistR * 0.86, side * 0.12, 0, TWO_PI);
        var fistGrad = ctx.createRadialGradient(wristX - fistR * 0.25, wristY + fistR * 0.08, 2, wristX, wristY + fistR * 0.36, fistR * 1.15);
        fistGrad.addColorStop(0, PALETTE.granitePeak);
        fistGrad.addColorStop(0.6, PALETTE.graniteMid);
        fistGrad.addColorStop(1, PALETTE.graniteShade);
        ctx.fillStyle = fistGrad;
        ctx.fill();
        ctx.strokeStyle = PALETTE.graniteDeep;
        ctx.lineWidth = 1.9;
        ctx.stroke();

        ctx.restore();
    }

    function drawCuteFrogFace(ctx, cfg, headW, headH, isHurt, isAttack) {
        var hh = cfg.torsoH * 0.5;
        var headY = -hh * 0.88;
        var eyeDX = headW * 0.27;
        var eyeY = headY - headH * 0.1;
        var eyeR = 6.2 + (cfg.scale - 1) * 3.2;
        var s, ex;

        for (s = -1; s <= 1; s += 2) {
            ex = s * eyeDX;
            // Cute round yellow-green eyes (no ice-blue slit eyes)
            ctx.beginPath();
            ctx.arc(ex, eyeY, eyeR, 0, TWO_PI);
            var ringGrad = ctx.createRadialGradient(ex - eyeR * 0.2, eyeY - eyeR * 0.25, 1, ex, eyeY, eyeR);
            ringGrad.addColorStop(0, PALETTE.eyeRing);
            ringGrad.addColorStop(0.78, PALETTE.eyeRing);
            ringGrad.addColorStop(1, PALETTE.eyeRingShade);
            ctx.fillStyle = ringGrad;
            ctx.fill();
            ctx.strokeStyle = PALETTE.graniteDeep;
            ctx.lineWidth = 1.25;
            ctx.stroke();

            if (isHurt) {
                ctx.strokeStyle = PALETTE.eyePupil;
                ctx.lineWidth = 1.75;
                ctx.lineCap = "round";
                ctx.beginPath();
                ctx.moveTo(ex - eyeR * 0.44, eyeY - eyeR * 0.34);
                ctx.lineTo(ex + eyeR * 0.44, eyeY + eyeR * 0.34);
                ctx.moveTo(ex + eyeR * 0.44, eyeY - eyeR * 0.34);
                ctx.lineTo(ex - eyeR * 0.44, eyeY + eyeR * 0.34);
                ctx.stroke();
            } else {
                ctx.beginPath();
                ctx.arc(ex, eyeY + (isAttack ? 0.4 : 0), eyeR * 0.58, 0, TWO_PI);
                ctx.fillStyle = PALETTE.eyePupil;
                ctx.fill();

                ctx.beginPath();
                ctx.arc(ex - eyeR * 0.22, eyeY - eyeR * 0.22, eyeR * 0.22, 0, TWO_PI);
                ctx.fillStyle = PALETTE.eyeShine;
                ctx.fill();
            }
        }

        // Gentle smile
        ctx.strokeStyle = PALETTE.smileStroke;
        ctx.lineWidth = 1.65;
        ctx.lineCap = "round";
        ctx.beginPath();
        if (isHurt) {
            ctx.moveTo(-headW * 0.13, headY + headH * 0.22);
            ctx.quadraticCurveTo(0, headY + headH * 0.1, headW * 0.13, headY + headH * 0.22);
        } else {
            ctx.moveTo(-headW * 0.16, headY + headH * 0.16);
            ctx.quadraticCurveTo(0, headY + headH * (isAttack ? 0.3 : 0.28), headW * 0.16, headY + headH * 0.16);
        }
        ctx.stroke();
    }

    function drawStatusEffects(ctx, cfg, isFrozen, isBurning, time) {
        var r = Math.max(cfg.torsoW, cfg.torsoH) * 0.72;
        if (isFrozen) {
            ctx.save();
            ctx.fillStyle = "rgba(162, 220, 244, 0.34)";
            ctx.strokeStyle = PALETTE.iceLit;
            ctx.lineWidth = 1.65;
            ctx.beginPath();
            ctx.moveTo(-r * 0.85, cfg.torsoH * 0.52);
            ctx.lineTo(-r * 0.95, -cfg.torsoH * 0.45);
            ctx.lineTo(-r * 0.25, -cfg.torsoH * 1.15);
            ctx.lineTo(r * 0.45, -cfg.torsoH * 1.05);
            ctx.lineTo(r * 0.95, -cfg.torsoH * 0.3);
            ctx.lineTo(r * 0.82, cfg.torsoH * 0.52);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }
        if (isBurning) {
            var i, a, fx, fy, fh;
            ctx.save();
            for (i = 0; i < 4; i++) {
                a = -PI * 0.85 + i * 0.55 + Math.sin(time * 7 + i) * 0.08;
                fx = Math.cos(a) * r * 0.55;
                fy = -cfg.torsoH * 0.35 + Math.sin(a) * r * 0.4;
                fh = 9 + Math.sin(time * 11 + i * 1.7) * 3;
                ctx.beginPath();
                ctx.moveTo(fx - 4, fy);
                ctx.quadraticCurveTo(fx, fy - fh, fx + 4, fy);
                ctx.closePath();
                ctx.fillStyle = i % 2 === 0 ? PALETTE.emberMid : PALETTE.emberCore;
                ctx.fill();
            }
            ctx.restore();
        }
    }

    function draw(ctx, opts) {
        if (!ctx) { return; }
        var o = opts || {};
        var tier = clampTier(o.tier);
        var cfg = TIER_CONFIG[tier];
        var sprite = ensureCache()[tier];
        var x = typeof o.x === "number" ? o.x : 0;
        var y = typeof o.y === "number" ? o.y : 0;
        var scale = (typeof o.scale === "number" ? o.scale : 1) * cfg.scale * 0.84;
        var time = typeof o.time === "number" ? o.time : 0;
        var state = o.state || "walk";
        var facing = o.facing === -1 ? -1 : 1;
        var isFrozen = state === "frozen" || o.frozen === true;
        var isHurt = state === "hurt" || o.hurt === true;
        var isAttack = state === "attack";
        var isBurning = o.burning === true;

        var walkCycle = isFrozen ? 0 : time * 4.8;
        var bobY = isFrozen ? 0 : Math.abs(Math.sin(walkCycle)) * -3.4;
        var bodyTilt = isFrozen ? 0 : Math.sin(walkCycle) * 0.04;
        var hurtShake = isHurt ? Math.sin(time * 42) * 3.2 : 0;

        var leftArmAng = isAttack ? -0.92 + Math.sin(time * 10.5) * 0.42 : Math.sin(walkCycle) * 0.22 - 0.14;
        var rightArmAng = isAttack ? 0.92 - Math.sin(time * 10.5) * 0.42 : -Math.sin(walkCycle) * 0.22 + 0.14;

        ctx.save();
        ctx.translate(x + hurtShake, y);
        ctx.scale(scale * facing, scale);

        var shW = cfg.torsoW * 0.72;
        var shGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, shW);
        shGrad.addColorStop(0, "rgba(38, 36, 34, 0.34)");
        shGrad.addColorStop(1, "rgba(38, 36, 34, 0)");
        ctx.fillStyle = shGrad;
        ctx.beginPath();
        ctx.ellipse(0, 0, shW, 9.5, 0, 0, TWO_PI);
        ctx.fill();

        var centerY = -(cfg.torsoH * 0.42 + cfg.legLen + 7) + bobY;
        ctx.translate(0, centerY);
        ctx.rotate(bodyTilt);

        drawMuscularLeg(ctx, -1, cfg, walkCycle);
        drawMuscularLeg(ctx, 1, cfg, walkCycle + PI);
        drawMuscularArm(ctx, -1, cfg, leftArmAng);

        if (sprite) {
            ctx.drawImage(sprite.canvas, -sprite.ox, -sprite.oy, sprite.logicalW, sprite.logicalH);
            drawCuteFrogFace(ctx, cfg, sprite.headW, sprite.headH, isHurt, isAttack);
        }

        drawMuscularArm(ctx, 1, cfg, rightArmAng);

        if (isHurt) {
            ctx.globalAlpha = 0.28;
            ctx.fillStyle = "#FFFFFF";
            traceTorsoPath(ctx, cfg);
            ctx.fill();
            ctx.globalAlpha = 1;
        }

        drawStatusEffects(ctx, cfg, isFrozen, isBurning, time);
        ctx.restore();
    }

    function getBounds(scale, tier) {
        var t = clampTier(tier);
        var cfg = TIER_CONFIG[t];
        var s = (typeof scale === "number" ? scale : 1) * cfg.scale;
        return {
            width: (cfg.torsoW + cfg.shoulderW * 2 + cfg.armW * 0.7) * s,
            height: (cfg.torsoH + 24) * s
        };
    }

    var spec = {
        id: MODEL_ID,
        label: "M05 白花岗岩蛙",
        anchor: { x: 0.5, y: 0.92 },
        previewStates: ["walk", "attack", "hurt", "frozen"],
        previewTiers: [1, 2, 3, 4],
        buildCache: buildCache,
        draw: draw,
        getBounds: getBounds
    };

    if (global && global.NaiwaRingDefenseModels && typeof global.NaiwaRingDefenseModels.register === "function") {
        global.NaiwaRingDefenseModels.register(MODEL_ID, spec);
    }
})(window);
