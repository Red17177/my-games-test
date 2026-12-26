(function (global) {
    "use strict";

    var MODEL_ID = "enemy-stone";
    var CACHE_DPR = 2;
    var TWO_PI = Math.PI * 2;

    var PALETTE = {
        headLight: "#E8E3DC",
        headMid: "#D4CFC8",
        headShade: "#A6A099",
        headOutline: "#6E6861",
        stoneHi: "#BEB7AE",
        stoneMid: "#9E968D",
        stoneShade: "#736C65",
        stoneCrack: "#4A433D",
        stoneDeep: "#36312C",
        bellyLight: "#F2EFE9",
        bellyMid: "#E2DDD4",
        bellyShade: "#B9B1A6",
        eyeRing: "#C6D88C",
        eyeRingShade: "#97A866",
        eyePupil: "#1F221C",
        eyeShine: "#FFFFFF",
        smileStroke: "#5A544E",
        iceLight: "#E8F8FF",
        iceMid: "#8FD6F2",
        iceDeep: "#3F8CB8",
        burnCore: "#FFD06B",
        burnMid: "#F26E22",
        burnDark: "#A62C12"
    };

    var TIER_CONFIGS = {
        1: { baseScale: 0.86, torsoW: 56, torsoH: 48, headW: 48, headH: 30, shoulderW: 34, shoulderH: 22, armLen: 32, armW: 16, handR: 12, legW: 18, legH: 20, crackCount: 6, speckleCount: 80, eyeSize: 1.0, plump: 1.0, seed: 1041 },
        2: { baseScale: 1.00, torsoW: 64, torsoH: 52, headW: 52, headH: 31, shoulderW: 41, shoulderH: 25, armLen: 36, armW: 18, handR: 13.5, legW: 20, legH: 22, crackCount: 9, speckleCount: 110, eyeSize: 1.04, plump: 0.45, seed: 2083 },
        3: { baseScale: 1.15, torsoW: 72, torsoH: 58, headW: 56, headH: 33, shoulderW: 49, shoulderH: 30, armLen: 40, armW: 21, handR: 15.5, legW: 23, legH: 24, crackCount: 13, speckleCount: 140, eyeSize: 1.08, plump: 0.2, seed: 3167 },
        4: { baseScale: 1.32, torsoW: 82, torsoH: 64, headW: 60, headH: 35, shoulderW: 58, shoulderH: 35, armLen: 45, armW: 25, handR: 18, legW: 26, legH: 26, crackCount: 17, speckleCount: 175, eyeSize: 1.14, plump: 0.0, seed: 4219 }
    };

    var tierCache = {};

    function clamp(v, minV, maxV) {
        if (v < minV) { return minV; }
        if (v > maxV) { return maxV; }
        return v;
    }

    function resolveTier(tier) {
        var t = Math.round(Number(tier) || 1);
        if (t < 1) { return 1; }
        if (t > 4) { return 4; }
        return t;
    }

    function makeRng(seed) {
        var s = seed >>> 0;
        if (s === 0) { s = 1337; }
        return function () {
            s = (s * 1664525 + 1013904223) >>> 0;
            return s / 4294967296;
        };
    }

    function createOffscreen(w, h) {
        if (typeof document === "undefined" || !document.createElement) {
            return null;
        }
        var c = document.createElement("canvas");
        c.width = Math.max(2, Math.ceil(w * CACHE_DPR));
        c.height = Math.max(2, Math.ceil(h * CACHE_DPR));
        return c;
    }

    function drawNetCracks(ctx, cx, cy, rx, ry, count, seed, alpha) {
        var rng = makeRng(seed);
        var i, k, segs, x, y, ang, step, pts;
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (i = 0; i < count; i++) {
            x = cx + (rng() - 0.5) * rx * 1.4;
            y = cy + (rng() - 0.5) * ry * 1.35;
            ang = rng() * TWO_PI;
            segs = 2 + Math.floor(rng() * 3);
            step = (rx + ry) * (0.09 + rng() * 0.08);
            pts = [[x, y]];
            for (k = 0; k < segs; k++) {
                ang += (rng() - 0.5) * 1.15;
                x += Math.cos(ang) * step;
                y += Math.sin(ang) * step;
                pts.push([x, y]);
            }
            ctx.beginPath();
            ctx.moveTo(pts[0][0] + 0.7, pts[0][1] + 0.8);
            for (k = 1; k < pts.length; k++) {
                ctx.lineTo(pts[k][0] + 0.7, pts[k][1] + 0.8);
            }
            ctx.strokeStyle = "rgba(242, 239, 233, " + (alpha * 0.45) + ")";
            ctx.lineWidth = 1.0;
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (k = 1; k < pts.length; k++) {
                ctx.lineTo(pts[k][0], pts[k][1]);
            }
            ctx.strokeStyle = "rgba(74, 67, 61, " + alpha + ")";
            ctx.lineWidth = 1.15;
            ctx.stroke();

            if (rng() < 0.55 && pts.length >= 3) {
                var mid = pts[1];
                var bAng = ang + (rng() < 0.5 ? 1.05 : -1.05);
                var bLen = step * (0.7 + rng() * 0.6);
                ctx.beginPath();
                ctx.moveTo(mid[0], mid[1]);
                ctx.lineTo(mid[0] + Math.cos(bAng) * bLen, mid[1] + Math.sin(bAng) * bLen);
                ctx.strokeStyle = "rgba(74, 67, 61, " + (alpha * 0.75) + ")";
                ctx.lineWidth = 0.85;
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    function paintStoneSpeckles(ctx, cx, cy, rx, ry, count, seed, alphaScale) {
        var rng = makeRng(seed);
        var i, a, d, px, py, r, pick;
        ctx.save();
        for (i = 0; i < count; i++) {
            a = rng() * TWO_PI;
            d = Math.sqrt(rng());
            px = cx + Math.cos(a) * rx * d;
            py = cy + Math.sin(a) * ry * d;
            r = 0.6 + rng() * 1.45;
            pick = rng();
            if (pick < 0.5) {
                ctx.fillStyle = "rgba(74, 67, 61, " + ((0.16 + rng() * 0.2) * alphaScale) + ")";
            } else if (pick < 0.82) {
                ctx.fillStyle = "rgba(115, 108, 101, " + ((0.18 + rng() * 0.18) * alphaScale) + ")";
            } else {
                ctx.fillStyle = "rgba(232, 227, 220, " + ((0.22 + rng() * 0.2) * alphaScale) + ")";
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
        var topW = hw * (1.02 + (1 - cfg.plump) * 0.26);
        var waistW = hw * (0.76 + cfg.plump * 0.2);
        ctx.beginPath();
        ctx.moveTo(0, -hh * 1.04);
        ctx.bezierCurveTo(topW * 0.78, -hh * 1.05, topW * 1.08, -hh * 0.56, topW * 0.98, -hh * 0.08);
        ctx.bezierCurveTo(topW * 0.92, hh * 0.44, waistW * 1.06, hh * 0.88, waistW * 0.62, hh * 0.98);
        ctx.quadraticCurveTo(0, hh * 1.08, -waistW * 0.62, hh * 0.98);
        ctx.bezierCurveTo(-waistW * 1.06, hh * 0.88, -topW * 0.92, hh * 0.44, -topW * 0.98, -hh * 0.08);
        ctx.bezierCurveTo(-topW * 1.08, -hh * 0.56, -topW * 0.78, -hh * 1.05, 0, -hh * 1.04);
        ctx.closePath();
    }

    function buildTorsoSprite(cfg) {
        var w = Math.ceil((cfg.torsoW + cfg.shoulderW * 1.4) * 1.35);
        var h = Math.ceil((cfg.torsoH + cfg.headH) * 1.55);
        var c = createOffscreen(w, h);
        if (!c) { return null; }
        var ctx = c.getContext("2d");
        ctx.scale(CACHE_DPR, CACHE_DPR);
        ctx.translate(w * 0.5, h * 0.56);

        var hw = cfg.torsoW * 0.5;
        var hh = cfg.torsoH * 0.5;

        // Muscular cracked warm-gray stone torso
        traceTorsoPath(ctx, cfg);
        var bodyGrad = ctx.createRadialGradient(-hw * 0.26, -hh * 0.42, 4, 0, 0, Math.max(hw, hh) * 1.35);
        bodyGrad.addColorStop(0, PALETTE.stoneHi);
        bodyGrad.addColorStop(0.5, PALETTE.stoneMid);
        bodyGrad.addColorStop(0.88, PALETTE.stoneShade);
        bodyGrad.addColorStop(1, PALETTE.stoneCrack);
        ctx.fillStyle = bodyGrad;
        ctx.fill();

        ctx.save();
        traceTorsoPath(ctx, cfg);
        ctx.clip();
        paintStoneSpeckles(ctx, 0, 0, hw * 1.15, hh * 1.05, cfg.speckleCount, cfg.seed + 11, 1.0);
        drawNetCracks(ctx, 0, -hh * 0.08, hw * 1.05, hh * 0.95, cfg.crackCount, cfg.seed + 23, 0.78);

        // Broad pectoral contour shading for T2-T4
        if (cfg.plump < 0.7) {
            var pecAlpha = (1 - cfg.plump) * 0.38;
            ctx.strokeStyle = "rgba(74, 67, 61, " + pecAlpha + ")";
            ctx.lineWidth = 1.6;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(-hw * 0.84, -hh * 0.22);
            ctx.quadraticCurveTo(-hw * 0.42, -hh * 0.04, -hw * 0.06, -hh * 0.2);
            ctx.moveTo(hw * 0.84, -hh * 0.22);
            ctx.quadraticCurveTo(hw * 0.42, -hh * 0.04, hw * 0.06, -hh * 0.2);
            ctx.stroke();
        }
        ctx.restore();

        traceTorsoPath(ctx, cfg);
        ctx.strokeStyle = PALETTE.stoneCrack;
        ctx.lineWidth = 2.1;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Single convex limestone belly (no horizontal ab seams)
        var bellyRX = hw * (0.64 + cfg.plump * 0.12);
        var bellyRY = hh * (0.66 + cfg.plump * 0.06);
        var bellyY = hh * 0.2;
        ctx.beginPath();
        ctx.ellipse(0, bellyY, bellyRX, bellyRY, 0, 0, TWO_PI);
        var bellyGrad = ctx.createRadialGradient(-bellyRX * 0.25, bellyY - bellyRY * 0.35, 3, 0, bellyY, bellyRY * 1.25);
        bellyGrad.addColorStop(0, PALETTE.bellyLight);
        bellyGrad.addColorStop(0.62, PALETTE.bellyMid);
        bellyGrad.addColorStop(1, PALETTE.bellyShade);
        ctx.fillStyle = bellyGrad;
        ctx.fill();

        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, bellyY, bellyRX, bellyRY, 0, 0, TWO_PI);
        ctx.clip();
        paintStoneSpeckles(ctx, 0, bellyY, bellyRX * 0.95, bellyRY * 0.95, Math.round(cfg.speckleCount * 0.35), cfg.seed + 41, 0.55);
        drawNetCracks(ctx, 0, bellyY + 2, bellyRX * 0.85, bellyRY * 0.8, Math.max(2, Math.floor(cfg.crackCount * 0.35)), cfg.seed + 53, 0.32);
        ctx.restore();

        ctx.beginPath();
        ctx.ellipse(0, bellyY, bellyRX, bellyRY, 0, 0, TWO_PI);
        ctx.strokeStyle = "rgba(115, 108, 101, 0.65)";
        ctx.lineWidth = 1.35;
        ctx.stroke();

        // Smooth cream-white frog head + scalloped neck overlap onto stone torso
        var headW = cfg.headW;
        var headH = cfg.headH;
        var headY = -hh * 0.88;
        ctx.beginPath();
        ctx.moveTo(-headW * 0.52, headY + headH * 0.2);
        ctx.bezierCurveTo(-headW * 0.56, headY - headH * 0.45, -headW * 0.28, headY - headH * 0.72, 0, headY - headH * 0.66);
        ctx.bezierCurveTo(headW * 0.28, headY - headH * 0.72, headW * 0.56, headY - headH * 0.45, headW * 0.52, headY + headH * 0.2);
        // Scalloped soft neck overlap
        ctx.quadraticCurveTo(headW * 0.36, headY + headH * 0.56, headW * 0.16, headY + headH * 0.46);
        ctx.quadraticCurveTo(0, headY + headH * 0.62, -headW * 0.16, headY + headH * 0.46);
        ctx.quadraticCurveTo(-headW * 0.36, headY + headH * 0.56, -headW * 0.52, headY + headH * 0.2);
        ctx.closePath();

        var headGrad = ctx.createRadialGradient(-headW * 0.15, headY - headH * 0.28, 3, 0, headY, headW * 0.72);
        headGrad.addColorStop(0, PALETTE.headLight);
        headGrad.addColorStop(0.65, PALETTE.headMid);
        headGrad.addColorStop(1, PALETTE.headShade);
        ctx.fillStyle = headGrad;
        ctx.fill();
        ctx.strokeStyle = PALETTE.headOutline;
        ctx.lineWidth = 1.9;
        ctx.lineJoin = "round";
        ctx.stroke();

        return { canvas: c, logicalW: w, logicalH: h, ox: w * 0.5, oy: h * 0.56 };
    }

    function getTierCache(tier) {
        if (!tierCache[tier]) {
            var cfg = TIER_CONFIGS[tier];
            tierCache[tier] = { torso: buildTorsoSprite(cfg) };
        }
        return tierCache[tier];
    }

    function buildCache() {
        var t;
        for (t = 1; t <= 4; t++) {
            getTierCache(t);
        }
        return tierCache;
    }

    function drawMuscularLeg(ctx, side, cfg, walkPhase, seed) {
        var legW = cfg.legW;
        var legH = cfg.legH;
        var hipX = side * cfg.torsoW * 0.3;
        var hipY = cfg.torsoH * 0.34;
        var strideY = Math.max(0, -Math.sin(walkPhase)) * 5.2;
        var strideX = Math.cos(walkPhase) * 3.6;

        ctx.save();
        ctx.translate(hipX + strideX, hipY - strideY * 0.5);

        // Quad + knee + calf
        ctx.beginPath();
        ctx.moveTo(-legW * 0.5, -2);
        ctx.bezierCurveTo(-legW * 0.62, legH * 0.36, -legW * 0.46, legH * 0.78, -legW * 0.36, legH);
        ctx.lineTo(legW * 0.36, legH);
        ctx.bezierCurveTo(legW * 0.46, legH * 0.78, legW * 0.62, legH * 0.36, legW * 0.5, -2);
        ctx.closePath();

        var legGrad = ctx.createLinearGradient(-legW * 0.5, 0, legW * 0.5, legH);
        legGrad.addColorStop(0, PALETTE.stoneHi);
        legGrad.addColorStop(0.55, PALETTE.stoneMid);
        legGrad.addColorStop(1, PALETTE.stoneShade);
        ctx.fillStyle = legGrad;
        ctx.fill();
        ctx.strokeStyle = PALETTE.stoneCrack;
        ctx.lineWidth = 1.9;
        ctx.stroke();

        // Subtle knee crack
        drawNetCracks(ctx, 0, legH * 0.46, legW * 0.42, legH * 0.35, 2, seed + (side > 0 ? 7 : 19), 0.62);

        // 3-toed webbed stone frog foot
        var footY = legH + 1;
        var toeSpread = legW * 0.58;
        ctx.beginPath();
        ctx.moveTo(-legW * 0.38, footY - 2);
        ctx.quadraticCurveTo(-toeSpread * 1.15, footY + 4, -toeSpread * 0.9, footY + 7);
        ctx.quadraticCurveTo(-toeSpread * 0.45, footY + 3.5, 0, footY + 8.2);
        ctx.quadraticCurveTo(toeSpread * 0.45, footY + 3.5, toeSpread * 0.9, footY + 7);
        ctx.quadraticCurveTo(toeSpread * 1.15, footY + 4, legW * 0.38, footY - 2);
        ctx.closePath();
        ctx.fillStyle = PALETTE.stoneMid;
        ctx.fill();
        ctx.strokeStyle = PALETTE.stoneCrack;
        ctx.lineWidth = 1.75;
        ctx.lineJoin = "round";
        ctx.stroke();

        ctx.restore();
    }

    function drawMuscularArm(ctx, side, cfg, swingAngle, seed) {
        var shX = side * (cfg.torsoW * 0.44 + cfg.shoulderW * 0.14);
        var shY = -cfg.torsoH * 0.3;
        var deltoidR = cfg.shoulderH * 0.54;
        var armW = cfg.armW;
        var armLen = cfg.armLen;
        var fistR = cfg.handR;

        ctx.save();
        ctx.translate(shX, shY);
        ctx.rotate(swingAngle);

        // Round muscular stone deltoid (no sharp diamond pauldron)
        ctx.beginPath();
        ctx.ellipse(side * deltoidR * 0.22, 0, deltoidR * 1.02, deltoidR * 0.88, side * 0.2, 0, TWO_PI);
        var shGrad = ctx.createRadialGradient(-deltoidR * 0.2, -deltoidR * 0.3, 2, 0, 0, deltoidR * 1.2);
        shGrad.addColorStop(0, PALETTE.stoneHi);
        shGrad.addColorStop(0.55, PALETTE.stoneMid);
        shGrad.addColorStop(1, PALETTE.stoneShade);
        ctx.fillStyle = shGrad;
        ctx.fill();
        ctx.strokeStyle = PALETTE.stoneCrack;
        ctx.lineWidth = 1.9;
        ctx.stroke();

        // Bicep + Forearm
        var elbowX = side * armLen * 0.28;
        var elbowY = armLen * 0.48;
        var wristX = side * armLen * 0.16;
        var wristY = armLen * 0.96;

        ctx.beginPath();
        ctx.moveTo(-armW * 0.44, deltoidR * 0.25);
        ctx.quadraticCurveTo(elbowX - side * armW * 0.55, elbowY, wristX - armW * 0.42, wristY);
        ctx.lineTo(wristX + armW * 0.42, wristY);
        ctx.quadraticCurveTo(elbowX + side * armW * 0.62, elbowY, armW * 0.44, deltoidR * 0.25);
        ctx.closePath();
        var armGrad = ctx.createLinearGradient(-armW * 0.5, 0, armW * 0.5, armLen);
        armGrad.addColorStop(0, PALETTE.stoneHi);
        armGrad.addColorStop(0.58, PALETTE.stoneMid);
        armGrad.addColorStop(1, PALETTE.stoneShade);
        ctx.fillStyle = armGrad;
        ctx.fill();
        ctx.strokeStyle = PALETTE.stoneCrack;
        ctx.lineWidth = 1.85;
        ctx.stroke();

        drawNetCracks(ctx, elbowX * 0.5, elbowY * 0.85, armW * 0.6, armLen * 0.32, 3, seed + (side > 0 ? 31 : 47), 0.65);

        // Clenched stone fist (no bracers)
        ctx.beginPath();
        ctx.ellipse(wristX, wristY + fistR * 0.38, fistR * 0.95, fistR * 0.86, side * 0.12, 0, TWO_PI);
        var fistGrad = ctx.createRadialGradient(wristX - fistR * 0.25, wristY + fistR * 0.1, 2, wristX, wristY + fistR * 0.38, fistR * 1.15);
        fistGrad.addColorStop(0, PALETTE.stoneHi);
        fistGrad.addColorStop(0.6, PALETTE.stoneMid);
        fistGrad.addColorStop(1, PALETTE.stoneShade);
        ctx.fillStyle = fistGrad;
        ctx.fill();
        ctx.strokeStyle = PALETTE.stoneCrack;
        ctx.lineWidth = 1.9;
        ctx.stroke();

        // Knuckle crease hints
        ctx.strokeStyle = "rgba(74, 67, 61, 0.55)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(wristX - fistR * 0.45, wristY + fistR * 0.42);
        ctx.lineTo(wristX + fistR * 0.45, wristY + fistR * 0.42);
        ctx.stroke();

        ctx.restore();
    }

    function drawCuteFrogFace(ctx, cfg, isHurt, isAttack) {
        var hh = cfg.torsoH * 0.5;
        var headW = cfg.headW;
        var headH = cfg.headH;
        var headY = -hh * 0.88;
        var eyeDX = headW * 0.27;
        var eyeY = headY - headH * 0.1;
        var eyeR = 6.2 * cfg.eyeSize;
        var s, ex;

        for (s = -1; s <= 1; s += 2) {
            ex = s * eyeDX;
            // Cute yellow-green iris ring
            ctx.beginPath();
            ctx.arc(ex, eyeY, eyeR, 0, TWO_PI);
            var ringGrad = ctx.createRadialGradient(ex - eyeR * 0.2, eyeY - eyeR * 0.25, 1, ex, eyeY, eyeR);
            ringGrad.addColorStop(0, PALETTE.eyeRing);
            ringGrad.addColorStop(0.78, PALETTE.eyeRing);
            ringGrad.addColorStop(1, PALETTE.eyeRingShade);
            ctx.fillStyle = ringGrad;
            ctx.fill();
            ctx.strokeStyle = PALETTE.headOutline;
            ctx.lineWidth = 1.25;
            ctx.stroke();

            if (isHurt) {
                ctx.strokeStyle = PALETTE.eyePupil;
                ctx.lineWidth = 1.7;
                ctx.lineCap = "round";
                ctx.beginPath();
                ctx.moveTo(ex - eyeR * 0.45, eyeY - eyeR * 0.35);
                ctx.lineTo(ex + eyeR * 0.45, eyeY + eyeR * 0.35);
                ctx.moveTo(ex + eyeR * 0.45, eyeY - eyeR * 0.35);
                ctx.lineTo(ex - eyeR * 0.45, eyeY + eyeR * 0.35);
                ctx.stroke();
            } else {
                // Round dark pupil + white catchlight (no slit eyes)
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

        // Gentle smile (no nostrils, no jagged mouth)
        ctx.strokeStyle = PALETTE.smileStroke;
        ctx.lineWidth = 1.6;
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
            ctx.fillStyle = "rgba(143, 214, 242, 0.34)";
            ctx.strokeStyle = PALETTE.iceLight;
            ctx.lineWidth = 1.6;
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
                a = -Math.PI * 0.85 + i * 0.55 + Math.sin(time * 7 + i) * 0.08;
                fx = Math.cos(a) * r * 0.55;
                fy = -cfg.torsoH * 0.35 + Math.sin(a) * r * 0.4;
                fh = 9 + Math.sin(time * 11 + i * 1.7) * 3;
                ctx.beginPath();
                ctx.moveTo(fx - 4, fy);
                ctx.quadraticCurveTo(fx, fy - fh, fx + 4, fy);
                ctx.closePath();
                ctx.fillStyle = i % 2 === 0 ? PALETTE.burnMid : PALETTE.burnCore;
                ctx.fill();
            }
            ctx.restore();
        }
    }

    function draw(ctx, opts) {
        if (!ctx) { return; }
        var o = opts || {};
        var tier = resolveTier(o.tier);
        var cfg = TIER_CONFIGS[tier];
        var cached = getTierCache(tier);
        var x = typeof o.x === "number" ? o.x : 0;
        var y = typeof o.y === "number" ? o.y : 0;
        var scale = (typeof o.scale === "number" ? o.scale : 1) * cfg.baseScale;
        var time = typeof o.time === "number" ? o.time : 0;
        var state = o.state || "walk";
        var facing = o.facing === -1 ? -1 : 1;
        var isFrozen = state === "frozen" || o.frozen === true;
        var isHurt = state === "hurt" || o.hurt === true;
        var isAttack = state === "attack";
        var isBurning = o.burning === true;

        var walkCycle = isFrozen ? 0 : time * 5.2;
        var bobY = isFrozen ? 0 : Math.abs(Math.sin(walkCycle)) * -3.5;
        var bodyTilt = isFrozen ? 0 : Math.sin(walkCycle) * 0.045;
        var hurtShake = isHurt ? Math.sin(time * 42) * 3.2 : 0;

        var leftArmAng = isAttack ? -0.95 + Math.sin(time * 11) * 0.45 : Math.sin(walkCycle) * 0.24 - 0.14;
        var rightArmAng = isAttack ? 0.95 - Math.sin(time * 11) * 0.45 : -Math.sin(walkCycle) * 0.24 + 0.14;

        ctx.save();
        ctx.translate(x + hurtShake, y);
        ctx.scale(scale * facing, scale);

        // Ground shadow
        var shW = cfg.torsoW * 0.72;
        var shGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, shW);
        shGrad.addColorStop(0, "rgba(32, 28, 24, 0.36)");
        shGrad.addColorStop(1, "rgba(32, 28, 24, 0)");
        ctx.fillStyle = shGrad;
        ctx.beginPath();
        ctx.ellipse(0, 0, shW, 9, 0, 0, TWO_PI);
        ctx.fill();

        // Anchor at feet bottom (y = 0)
        var centerY = -(cfg.torsoH * 0.42 + cfg.legH + 7) + bobY;
        ctx.translate(0, centerY);
        ctx.rotate(bodyTilt);

        // Legs behind torso
        drawMuscularLeg(ctx, -1, cfg, walkCycle, cfg.seed + 101);
        drawMuscularLeg(ctx, 1, cfg, walkCycle + Math.PI, cfg.seed + 202);

        // Back arm
        drawMuscularArm(ctx, -1, cfg, leftArmAng, cfg.seed + 303);

        // Cached torso + smooth cream frog head
        if (cached && cached.torso) {
            ctx.drawImage(
                cached.torso.canvas,
                -cached.torso.ox,
                -cached.torso.oy,
                cached.torso.logicalW,
                cached.torso.logicalH
            );
        }

        // Cute eyes & smile
        drawCuteFrogFace(ctx, cfg, isHurt, isAttack);

        // Front arm
        drawMuscularArm(ctx, 1, cfg, rightArmAng, cfg.seed + 404);

        // Hurt flash tint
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
        var t = resolveTier(tier);
        var cfg = TIER_CONFIGS[t];
        var s = (typeof scale === "number" ? scale : 1) * cfg.baseScale;
        var w = (cfg.torsoW + cfg.shoulderW * 1.45 + cfg.armW) * s;
        var h = (cfg.torsoH + cfg.headH + cfg.legH + 14) * s;
        return { width: w, height: h };
    }

    var spec = {
        id: MODEL_ID,
        label: "M04 普通碎石蛙",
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
