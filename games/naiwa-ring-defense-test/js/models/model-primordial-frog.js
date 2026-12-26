(function (global) {
    "use strict";

    var Models = (global.NaiwaRingDefenseModels = global.NaiwaRingDefenseModels || {});

    var BASE_W = 160;
    var BASE_H = 180;
    var BASE_RADIUS = 62;
    var CACHE_DPR = 2;

    var PREVIEW_STATES = ["idle", "charge", "shoot", "hurt", "laugh"];

    var cacheState = {
        ready: false,
        pedestal: null,
        body: null,
        bodyFlash: null
    };

    var PED_W = 168;
    var PED_H = 72;
    var PED_CX = 84;
    var PED_CY = 36;

    var BODY_W = 168;
    var BODY_H = 164;
    var BODY_CX = 84;
    var BODY_CY = 122;

    function clamp(v, min, max) {
        if (v < min) { return min; }
        if (v > max) { return max; }
        return v;
    }

    function safeRound(v) {
        return Math.round(v * 1000) / 1000;
    }

    function createOffscreen(w, h) {
        if (typeof document === "undefined" || !document.createElement) {
            return null;
        }
        var c = document.createElement("canvas");
        c.width = Math.round(w * CACHE_DPR);
        c.height = Math.round(h * CACHE_DPR);
        return c;
    }

    function pathEllipse(ctx, cx, cy, rx, ry, rot) {
        ctx.save();
        ctx.translate(cx, cy);
        if (rot) { ctx.rotate(rot); }
        ctx.scale(rx, ry);
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2, false);
        ctx.restore();
    }

    function fillRadialEllipse(ctx, cx, cy, rx, ry, innerColor, outerColor, rot, ox, oy) {
        ctx.save();
        ctx.translate(cx, cy);
        if (rot) { ctx.rotate(rot); }
        ctx.scale(rx, ry);
        var gx = ox || 0;
        var gy = oy || 0;
        var grad = ctx.createRadialGradient(gx, gy, 0.02, 0, 0, 1);
        grad.addColorStop(0, innerColor);
        grad.addColorStop(1, outerColor);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2, false);
        ctx.fill();
        ctx.restore();
    }

    function tracePearBody(ctx, cx, baseY) {
        // 细头溜肩长肚保龄球剪影
        ctx.beginPath();
        ctx.moveTo(cx, baseY - 106);
        ctx.bezierCurveTo(cx + 22, baseY - 106, cx + 28, baseY - 88, cx + 31, baseY - 68);
        ctx.bezierCurveTo(cx + 42, baseY - 46, cx + 47, baseY - 16, cx + 35, baseY + 2);
        ctx.bezierCurveTo(cx + 24, baseY + 12, cx - 24, baseY + 12, cx - 35, baseY + 2);
        ctx.bezierCurveTo(cx - 47, baseY - 16, cx - 42, baseY - 46, cx - 31, baseY - 68);
        ctx.bezierCurveTo(cx - 28, baseY - 88, cx - 22, baseY - 106, cx, baseY - 106);
        ctx.closePath();
    }

    function traceFrontArm(ctx, cx, cy, side) {
        // 溜肩自然长垂、肘部微外弓、手掌微内扣
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.bezierCurveTo(cx + side * 12, cy + 8, cx + side * 16, cy + 28, cx + side * 9, cy + 44);
        ctx.bezierCurveTo(cx + side * 5, cy + 52, cx - side * 4, cy + 50, cx - side * 5, cy + 40);
        ctx.bezierCurveTo(cx - side * 6, cy + 28, cx - side * 7, cy + 12, cx, cy);
        ctx.closePath();
    }

    function traceSideFoot(ctx, cx, cy, side) {
        // 细长锥形腿 + 骤然铺开的扁平三趾蹼足
        ctx.beginPath();
        ctx.moveTo(cx - side * 8, cy - 14);
        ctx.lineTo(cx + side * 9, cy - 14);
        ctx.bezierCurveTo(cx + side * 10, cy - 2, cx + side * 8, cy + 5, cx + side * 10, cy + 10);
        ctx.bezierCurveTo(cx + side * 20, cy + 11, cx + side * 26, cy + 15, cx + side * 23, cy + 19);
        ctx.quadraticCurveTo(cx + side * 16, cy + 21, cx + side * 11, cy + 19);
        ctx.quadraticCurveTo(cx + side * 6, cy + 22, cx + side * 1, cy + 19);
        ctx.quadraticCurveTo(cx - side * 5, cy + 21, cx - side * 10, cy + 17);
        ctx.bezierCurveTo(cx - side * 11, cy + 12, cx - side * 6, cy + 4, cx - side * 8, cy - 14);
        ctx.closePath();
    }

    function pseudoRandom(seed) {
        var x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
        return x - Math.floor(x);
    }

    function drawMatteSpeckles(ctx, cx, cy, rx, ry, count, lightColor, darkColor) {
        var i;
        ctx.save();
        for (i = 0; i < count; i += 1) {
            var a = pseudoRandom(i * 3.17) * Math.PI * 2;
            var d = Math.sqrt(pseudoRandom(i * 7.41));
            var px = cx + Math.cos(a) * rx * d;
            var py = cy + Math.sin(a) * ry * d;
            var r = 0.65 + pseudoRandom(i * 11.3) * 1.15;
            ctx.fillStyle = (i % 3 === 0) ? lightColor : darkColor;
            ctx.beginPath();
            ctx.arc(px, py, r, 0, Math.PI * 2, false);
            ctx.fill();
        }
        ctx.restore();
    }

    function drawMossPatch(ctx, x, y, r, angle) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle || 0);
        fillRadialEllipse(ctx, 0, 1.2, r * 1.08, r * 0.54, "rgba(69, 102, 48, 0.72)", "rgba(52, 78, 36, 0.0)");
        var lobes = [
            { ox: -r * 0.45, oy: 0.2, lr: r * 0.52, c: "#6E9E47" },
            { ox: r * 0.05, oy: -0.9, lr: r * 0.62, c: "#82B652" },
            { ox: r * 0.52, oy: 0.4, lr: r * 0.44, c: "#669440" },
            { ox: -r * 0.12, oy: 1.0, lr: r * 0.36, c: "#96C75E" }
        ];
        var i;
        for (i = 0; i < lobes.length; i += 1) {
            var lb = lobes[i];
            fillRadialEllipse(ctx, lb.ox, lb.oy, lb.lr, lb.lr * 0.62, lb.c, "rgba(74, 109, 46, 0.0)");
        }
        ctx.fillStyle = "rgba(218, 240, 152, 0.55)";
        ctx.beginPath();
        ctx.arc(-r * 0.15, -r * 0.18, Math.max(0.7, r * 0.12), 0, Math.PI * 2, false);
        ctx.arc(r * 0.25, -r * 0.06, Math.max(0.6, r * 0.09), 0, Math.PI * 2, false);
        ctx.fill();
        ctx.restore();
    }

    function renderPedestalCache() {
        var canvas = createOffscreen(PED_W, PED_H);
        if (!canvas) { return null; }
        var ctx = canvas.getContext("2d");
        ctx.scale(CACHE_DPR, CACHE_DPR);

        var cx = PED_CX;
        var cy = PED_CY;

        fillRadialEllipse(ctx, cx, cy + 16, 76, 20, "rgba(64, 42, 16, 0.42)", "rgba(64, 42, 16, 0.0)");
        fillRadialEllipse(ctx, cx, cy + 14, 65, 16, "rgba(48, 30, 10, 0.34)", "rgba(48, 30, 10, 0.0)");

        var lowTopY = cy + 3;
        var lowBotY = cy + 14;
        var lowRx = 68;
        var lowRy = 18.5;

        ctx.beginPath();
        ctx.moveTo(cx - lowRx, lowTopY);
        ctx.lineTo(cx - lowRx, lowBotY);
        ctx.bezierCurveTo(cx - lowRx, lowBotY + lowRy * 1.15, cx + lowRx, lowBotY + lowRy * 1.15, cx + lowRx, lowBotY);
        ctx.lineTo(cx + lowRx, lowTopY);
        ctx.closePath();
        var lowSideGrad = ctx.createLinearGradient(cx - lowRx, lowTopY, cx + lowRx, lowTopY);
        lowSideGrad.addColorStop(0, "#8B7558");
        lowSideGrad.addColorStop(0.24, "#B8A280");
        lowSideGrad.addColorStop(0.54, "#CBB692");
        lowSideGrad.addColorStop(0.82, "#9B8463");
        lowSideGrad.addColorStop(1, "#705C44");
        ctx.fillStyle = lowSideGrad;
        ctx.fill();

        pathEllipse(ctx, cx, lowTopY, lowRx, lowRy);
        var lowTopGrad = ctx.createRadialGradient(cx - 14, lowTopY - 6, 4, cx, lowTopY, lowRx);
        lowTopGrad.addColorStop(0, "#E4D4B4");
        lowTopGrad.addColorStop(0.65, "#C7B28E");
        lowTopGrad.addColorStop(1, "#9B8361");
        ctx.fillStyle = lowTopGrad;
        ctx.fill();

        fillRadialEllipse(ctx, cx, cy + 2, 60, 15.8, "rgba(66, 46, 22, 0.38)", "rgba(66, 46, 22, 0.0)");

        var upTopY = cy - 7;
        var upBotY = cy + 2;
        var upRx = 58;
        var upRy = 15.5;

        ctx.beginPath();
        ctx.moveTo(cx - upRx, upTopY);
        ctx.lineTo(cx - upRx, upBotY);
        ctx.bezierCurveTo(cx - upRx, upBotY + upRy * 1.15, cx + upRx, upBotY + upRy * 1.15, cx + upRx, upBotY);
        ctx.lineTo(cx + upRx, upTopY);
        ctx.closePath();
        var upSideGrad = ctx.createLinearGradient(cx - upRx, upTopY, cx + upRx, upTopY);
        upSideGrad.addColorStop(0, "#978061");
        upSideGrad.addColorStop(0.22, "#CEBA98");
        upSideGrad.addColorStop(0.50, "#DECBA8");
        upSideGrad.addColorStop(0.78, "#AE9672");
        upSideGrad.addColorStop(1, "#7F694D");
        ctx.fillStyle = upSideGrad;
        ctx.fill();

        ctx.strokeStyle = "rgba(92, 72, 46, 0.28)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(cx - 28, upTopY + 11);
        ctx.lineTo(cx - 27, upBotY + 13);
        ctx.moveTo(cx + 18, upTopY + 12);
        ctx.lineTo(cx + 20, upBotY + 14);
        ctx.moveTo(cx + 42, upTopY + 8);
        ctx.lineTo(cx + 41, upBotY + 9);
        ctx.stroke();

        pathEllipse(ctx, cx, upTopY, upRx, upRy);
        var upTopGrad = ctx.createRadialGradient(cx - 12, upTopY - 5, 4, cx, upTopY, upRx);
        upTopGrad.addColorStop(0, "#F6EBD4");
        upTopGrad.addColorStop(0.45, "#E6D5B4");
        upTopGrad.addColorStop(0.84, "#CAB38D");
        upTopGrad.addColorStop(1, "#AA926C");
        ctx.fillStyle = upTopGrad;
        ctx.fill();

        ctx.save();
        ctx.translate(cx, upTopY);
        ctx.scale(upRx * 0.84, upRy * 0.84);
        ctx.strokeStyle = "rgba(219, 174, 68, 0.55)";
        ctx.lineWidth = 0.04;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2, false);
        ctx.stroke();
        ctx.restore();

        drawMatteSpeckles(ctx, cx, upTopY + 1, upRx * 0.86, upRy * 0.86, 46, "rgba(255, 248, 224, 0.42)", "rgba(104, 82, 54, 0.16)");
        drawMatteSpeckles(ctx, cx, lowBotY + 2, lowRx * 0.85, 8, 24, "rgba(246, 234, 204, 0.25)", "rgba(78, 58, 36, 0.22)");

        ctx.save();
        ctx.translate(cx, upTopY);
        ctx.scale(upRx * 0.96, upRy * 0.96);
        ctx.strokeStyle = "rgba(255, 250, 228, 0.48)";
        ctx.lineWidth = 0.045;
        ctx.beginPath();
        ctx.arc(0, 0, 1, Math.PI * 1.08, Math.PI * 1.66, false);
        ctx.stroke();
        ctx.restore();

        drawMossPatch(ctx, cx - 44, upTopY + 9, 11, -0.22);
        drawMossPatch(ctx, cx + 41, upTopY + 8, 9.5, 0.28);
        drawMossPatch(ctx, cx - 54, lowTopY + 8, 8.5, -0.15);
        drawMossPatch(ctx, cx + 29, lowTopY + 13, 8, 0.12);
        drawMossPatch(ctx, cx - 14, lowTopY + 16, 6.5, -0.08);

        fillRadialEllipse(ctx, cx, upTopY + 1.5, 44, 11.5, "rgba(122, 74, 16, 0.34)", "rgba(122, 74, 16, 0.0)");

        return canvas;
    }

    function renderClayBodyCache() {
        var canvas = createOffscreen(BODY_W, BODY_H);
        if (!canvas) { return null; }
        var ctx = canvas.getContext("2d");
        ctx.scale(CACHE_DPR, CACHE_DPR);

        var cx = BODY_CX;
        var baseY = BODY_CY;

        var sides = [-1, 1];
        var s;
        for (s = 0; s < sides.length; s += 1) {
            var side = sides[s];
            var fx = cx + side * 19;
            var fy = baseY + 3;
            ctx.save();
            traceSideFoot(ctx, fx, fy, side);
            var footGrad = ctx.createLinearGradient(fx, fy - 14, fx + side * 10, fy + 21);
            footGrad.addColorStop(0, "#F9B816");
            footGrad.addColorStop(0.42, "#F09E12");
            footGrad.addColorStop(0.72, "#7C6335");
            footGrad.addColorStop(0.88, "#5A4424");
            footGrad.addColorStop(1, "#3C2D18");
            ctx.fillStyle = footGrad;
            ctx.fill();

            fillRadialEllipse(ctx, fx + side * 8, fy + 19, 14, 3.2, "rgba(42, 30, 14, 0.34)", "rgba(42, 30, 14, 0.0)");
            ctx.restore();
        }

        ctx.save();
        tracePearBody(ctx, cx, baseY);
        var bodyGrad = ctx.createRadialGradient(cx - 14, baseY - 84, 6, cx + 4, baseY - 40, 88);
        bodyGrad.addColorStop(0, "#FFF05C");
        bodyGrad.addColorStop(0.28, "#FDE54A");
        bodyGrad.addColorStop(0.62, "#FFCB1F");
        bodyGrad.addColorStop(0.86, "#F09E12");
        bodyGrad.addColorStop(1, "#D97E0A");
        ctx.fillStyle = bodyGrad;
        ctx.fill();

        ctx.clip();

        fillRadialEllipse(ctx, cx, baseY + 14, 48, 18, "rgba(182, 98, 12, 0.36)", "rgba(182, 98, 12, 0.0)");
        fillRadialEllipse(ctx, cx - 14, baseY - 82, 24, 16, "rgba(255, 253, 214, 0.46)", "rgba(255, 253, 214, 0.0)", -0.35);
        fillRadialEllipse(ctx, cx + 38, baseY - 34, 24, 52, "rgba(196, 112, 16, 0.28)", "rgba(196, 112, 16, 0.0)", 0.12);

        ctx.save();
        pathEllipse(ctx, cx, baseY - 30, 31, 30);
        var bellyGrad = ctx.createRadialGradient(cx - 6, baseY - 40, 4, cx, baseY - 28, 34);
        bellyGrad.addColorStop(0, "#F5E8CE");
        bellyGrad.addColorStop(0.62, "#E6D3B3");
        bellyGrad.addColorStop(0.88, "rgba(216, 188, 148, 0.78)");
        bellyGrad.addColorStop(1, "rgba(216, 188, 148, 0.0)");
        ctx.fillStyle = bellyGrad;
        ctx.fill();
        ctx.restore();

        drawMatteSpeckles(ctx, cx, baseY - 40, 38, 50, 14, "rgba(255, 252, 224, 0.10)", "rgba(192, 116, 20, 0.05)");
        ctx.restore();

        for (s = 0; s < sides.length; s += 1) {
            var aSide = sides[s];
            var ax = cx + aSide * 30;
            var ay = baseY - 58;
            ctx.save();
            traceFrontArm(ctx, ax, ay, aSide);
            var armGrad = ctx.createLinearGradient(ax, ay, ax + aSide * 4, ay + 52);
            armGrad.addColorStop(0, "#F9B816");
            armGrad.addColorStop(0.56, "#EB9B14");
            armGrad.addColorStop(0.78, "#6E5128");
            armGrad.addColorStop(1, "#3C2D18");
            ctx.fillStyle = armGrad;
            ctx.fill();

            ctx.strokeStyle = "rgba(38, 28, 14, 0.42)";
            ctx.lineWidth = 1.1;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(ax + aSide * 2, ay + 42);
            ctx.lineTo(ax + aSide * 0.5, ay + 48);
            ctx.moveTo(ax + aSide * 5.5, ay + 41);
            ctx.lineTo(ax + aSide * 4.5, ay + 47);
            ctx.stroke();
            ctx.restore();
        }

        return canvas;
    }

    function renderBodyFlashCache(bodyCanvas) {
        if (!bodyCanvas) { return null; }
        var canvas = createOffscreen(BODY_W, BODY_H);
        if (!canvas) { return null; }
        var ctx = canvas.getContext("2d");
        ctx.drawImage(bodyCanvas, 0, 0);
        ctx.globalCompositeOperation = "source-in";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = "source-over";
        return canvas;
    }

    function buildCache() {
        cacheState.pedestal = renderPedestalCache();
        cacheState.body = renderClayBodyCache();
        cacheState.bodyFlash = renderBodyFlashCache(cacheState.body);
        cacheState.ready = true;
        return cacheState;
    }

    function drawSacredAura(ctx, time, state, pulse) {
        var glowBoost = 0.28 + 0.08 * Math.sin(time * 2.4);
        var radiusScale = 1 + 0.05 * Math.sin(time * 2.2);

        if (state === "charge") {
            glowBoost = 0.56 + 0.22 * Math.sin(time * 9.0) + pulse * 0.22;
            radiusScale = 1.08 + 0.1 * Math.sin(time * 8.5);
        } else if (state === "shoot") {
            glowBoost = 0.44 + 0.14 * Math.sin(time * 12.0) + pulse * 0.18;
            radiusScale = 1.06 + 0.08 * pulse;
        } else if (state === "laugh") {
            glowBoost = 0.4 + 0.12 * Math.sin(time * 6.5);
            radiusScale = 1.04 + 0.04 * Math.sin(time * 7.5);
        } else if (state === "hurt") {
            glowBoost = 0.16;
            radiusScale = 0.96;
        }

        fillRadialEllipse(
            ctx, 0, -6, 68 * radiusScale, 20 * radiusScale,
            "rgba(255, 240, 148, " + safeRound(clamp(glowBoost * 0.85, 0, 0.95)) + ")",
            "rgba(255, 212, 59, 0.0)"
        );

        ctx.save();
        ctx.translate(0, -7);
        ctx.scale(52 * radiusScale, 14 * radiusScale);
        var ringGrad = ctx.createRadialGradient(0, 0, 0.72, 0, 0, 1.02);
        ringGrad.addColorStop(0, "rgba(255, 248, 196, 0.0)");
        ringGrad.addColorStop(0.55, "rgba(255, 224, 96, " + safeRound(clamp(glowBoost, 0, 0.85)) + ")");
        ringGrad.addColorStop(1, "rgba(255, 212, 59, 0.0)");
        ctx.fillStyle = ringGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 1.04, 0, Math.PI * 2, false);
        ctx.fill();
        ctx.restore();
    }

    function drawLeaf(ctx, length, width, angle, tintGold) {
        ctx.save();
        ctx.rotate(angle);

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-width * 0.78, -length * 0.28, -width * 0.62, -length * 0.82, 0, -length);
        ctx.bezierCurveTo(width * 0.62, -length * 0.82, width * 0.78, -length * 0.28, 0, 0);
        ctx.closePath();

        var leafGrad = ctx.createLinearGradient(0, 0, 0, -length);
        if (tintGold) {
            leafGrad.addColorStop(0, "#A6C93A");
            leafGrad.addColorStop(0.45, "#C7E048");
            leafGrad.addColorStop(0.85, "#F6E26A");
            leafGrad.addColorStop(1, "#FFF5B2");
        } else {
            leafGrad.addColorStop(0, "#5F9C37");
            leafGrad.addColorStop(0.42, "#86C44D");
            leafGrad.addColorStop(0.82, "#B4E268");
            leafGrad.addColorStop(1, "#DCF490");
        }
        ctx.fillStyle = leafGrad;
        ctx.fill();

        fillRadialEllipse(ctx, -width * 0.14, -length * 0.56, width * 0.26, length * 0.24, "rgba(255, 253, 210, 0.36)", "rgba(255, 253, 210, 0.0)", -0.25);

        ctx.strokeStyle = tintGold ? "rgba(255, 249, 198, 0.75)" : "rgba(222, 246, 166, 0.65)";
        ctx.lineWidth = 1.05;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0, -1.5);
        ctx.quadraticCurveTo(0.8, -length * 0.5, 0, -length * 0.88);
        ctx.stroke();

        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(0, -length * 0.34);
        ctx.lineTo(-width * 0.28, -length * 0.48);
        ctx.moveTo(0, -length * 0.38);
        ctx.lineTo(width * 0.28, -length * 0.52);
        ctx.moveTo(0, -length * 0.58);
        ctx.lineTo(-width * 0.22, -length * 0.70);
        ctx.moveTo(0, -length * 0.62);
        ctx.lineTo(width * 0.22, -length * 0.74);
        ctx.stroke();

        ctx.restore();
    }

    function drawCrown(ctx, x, y, time, state, pulse) {
        var sway = Math.sin(time * 2.8) * 0.055;
        var tremble = 0;
        var glowAlpha = 0.18 + 0.08 * Math.sin(time * 3.0);

        if (state === "charge") {
            tremble = Math.sin(time * 22) * 0.03;
            glowAlpha = 0.42 + 0.18 * Math.sin(time * 10) + pulse * 0.2;
        } else if (state === "shoot") {
            sway = -0.14;
            glowAlpha = 0.36 + 0.16 * pulse;
        } else if (state === "laugh") {
            sway = Math.sin(time * 14) * 0.1;
            glowAlpha = 0.3 + 0.12 * Math.sin(time * 8);
        } else if (state === "hurt") {
            sway = -0.22 + Math.sin(time * 30) * 0.06;
            glowAlpha = 0.08;
        }

        ctx.save();
        ctx.translate(x, y);

        fillRadialEllipse(ctx, 0, -14, 28, 20, "rgba(255, 245, 168, " + safeRound(clamp(glowAlpha, 0, 0.8)) + ")", "rgba(255, 212, 59, 0.0)");
        fillRadialEllipse(ctx, 0, 2, 10, 4.2, "rgba(182, 106, 14, 0.36)", "rgba(182, 106, 14, 0.0)");

        ctx.save();
        fillRadialEllipse(ctx, 0, 0, 8.8, 3.8, "#FFF4A3", "#E2A61E");
        ctx.restore();

        ctx.save();
        ctx.rotate(sway + tremble);

        ctx.strokeStyle = "#6CA83C";
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0, 1);
        ctx.quadraticCurveTo(0.8, -5, 0, -10);
        ctx.stroke();

        ctx.save();
        ctx.translate(0, -9);
        drawLeaf(ctx, 25, 15, -0.78 + Math.sin(time * 3.1) * 0.04, false);
        drawLeaf(ctx, 24, 14.5, 0.76 - Math.sin(time * 2.9 + 0.6) * 0.04, false);
        drawLeaf(ctx, 18, 9.5, Math.sin(time * 2.6) * 0.03, true);
        ctx.restore();

        fillRadialEllipse(ctx, 0, -9, 3.2, 3.2, "#FFFDF0", "#E8AE22", 0, -0.25, -0.3);
        ctx.restore();

        ctx.restore();
    }

    function drawPuffedCheek(ctx, cx, cy, side, puffAmount) {
        var rx = 14 + puffAmount * 7.5;
        var ry = 11 + puffAmount * 5.2;
        ctx.save();
        fillRadialEllipse(ctx, cx + side * (2 + puffAmount * 3.5), cy + puffAmount * 0.6, rx, ry, "#FFE97A", "rgba(245, 184, 36, 0.0)", side * 0.14, -side * 0.18, -0.22);
        fillRadialEllipse(ctx, cx + side * (2 + puffAmount * 3.5), cy + puffAmount * 0.6, rx * 0.85, ry * 0.85, "rgba(255, 244, 168, 0.62)", "rgba(255, 200, 62, 0.0)", side * 0.12);
        ctx.restore();
    }

    function drawBlush(ctx, cx, cy, side, alphaBoost) {
        var a = clamp(alphaBoost || 0, 0, 0.58);
        if (a <= 0.02) { return; }
        fillRadialEllipse(ctx, cx, cy, 10.5, 6.2, "rgba(255, 134, 112, " + safeRound(a) + ")", "rgba(255, 152, 128, 0.0)", side * 0.08);
    }

    function drawBeanEye(ctx, cx, cy, side, time, state, pulse) {
        ctx.save();
        ctx.translate(cx, cy);

        if (state === "laugh") {
            ctx.strokeStyle = "#4A5A28";
            ctx.lineWidth = 3.8;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.arc(0, 4.0, 9.2, Math.PI * 1.15, Math.PI * 1.85, false);
            ctx.stroke();
            ctx.restore();
            return;
        }

        if (state === "hurt") {
            ctx.strokeStyle = "#524622";
            ctx.lineWidth = 3.6;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.beginPath();
            ctx.moveTo(side * -5.5, -5.5);
            ctx.lineTo(side * 5.5, 0);
            ctx.lineTo(side * -5.5, 5.5);
            ctx.stroke();
            ctx.restore();
            return;
        }

        var ry = (state === "charge") ? 11.6 : ((state === "shoot") ? 11.2 : 10.8);
        var rx = ry * (side > 0 ? 0.74 : 0.84);

        fillRadialEllipse(ctx, 0, 1.2, rx + 2.2, ry + 2.0, "rgba(186, 112, 16, 0.22)", "rgba(186, 112, 16, 0.0)");

        var irisGrad = ctx.createRadialGradient(-rx * 0.25, -ry * 0.28, 1.0, 0, 0, ry);
        if (state === "charge") {
            irisGrad.addColorStop(0, "#C4F57A");
            irisGrad.addColorStop(0.55, "#6CC44A");
            irisGrad.addColorStop(1, "#4BA133");
        } else {
            irisGrad.addColorStop(0, "#7CD45A");
            irisGrad.addColorStop(0.55, "#6CC44A");
            irisGrad.addColorStop(1, "#4BA133");
        }
        ctx.fillStyle = irisGrad;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2, false);
        ctx.fill();

        ctx.fillStyle = "#0F120E";
        ctx.beginPath();
        ctx.ellipse(0, 0.3, rx * 0.62, ry * 0.62, 0, 0, Math.PI * 2, false);
        ctx.fill();

        if (state === "charge") {
            var glowA = 0.42 + 0.28 * Math.sin(time * 11) + pulse * 0.2;
            fillRadialEllipse(ctx, 0, 0, rx * 0.9, ry * 0.9, "rgba(255, 250, 178, " + safeRound(clamp(glowA, 0, 0.82)) + ")", "rgba(182, 240, 102, 0.0)");
        }

        ctx.fillStyle = "rgba(255, 255, 245, 0.32)";
        ctx.beginPath();
        ctx.arc(-rx * 0.26, -ry * 0.28, 1.5, 0, Math.PI * 2, false);
        ctx.fill();

        ctx.restore();
    }

    function drawMouthAndEnergy(ctx, cx, cy, time, state, pulse) {
        ctx.save();
        ctx.translate(cx, cy);

        if (state === "shoot") {
            var openRx = 9.5 + 1.5 * Math.sin(time * 16);
            var openRy = 8.2 + 1.4 * Math.sin(time * 16);

            fillRadialEllipse(ctx, 0, 1, 24 + pulse * 8, 22 + pulse * 7, "rgba(255, 244, 152, 0.72)", "rgba(255, 198, 46, 0.0)");

            pathEllipse(ctx, 0, 1, openRx, openRy);
            var mGrad = ctx.createRadialGradient(0, 0, 1.2, 0, 1, openRx);
            mGrad.addColorStop(0, "#FFFBE0");
            mGrad.addColorStop(0.55, "#FFB942");
            mGrad.addColorStop(1, "#C45D28");
            ctx.fillStyle = mGrad;
            ctx.fill();

            fillRadialEllipse(ctx, 0, 1.5, openRx * 0.65, openRy * 0.62, "rgba(255, 255, 242, 0.96)", "rgba(255, 220, 74, 0.0)");

            ctx.strokeStyle = "rgba(255, 248, 192, " + safeRound(clamp(0.55 + 0.3 * pulse, 0, 0.9)) + ")";
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(0, 1.5, 13.5 + pulse * 6, 0, Math.PI * 2, false);
            ctx.stroke();

            ctx.restore();
            return;
        }

        if (state === "laugh") {
            ctx.beginPath();
            ctx.moveTo(-12, -2);
            ctx.quadraticCurveTo(0, -1, 12, -2);
            ctx.bezierCurveTo(13, 10, -13, 10, -12, -2);
            ctx.closePath();
            var laughGrad = ctx.createLinearGradient(0, -2, 0, 10);
            laughGrad.addColorStop(0, "#B85638");
            laughGrad.addColorStop(1, "#8A3622");
            ctx.fillStyle = laughGrad;
            ctx.fill();

            fillRadialEllipse(ctx, 0, 6.2, 7.2, 4.0, "#FF9E8A", "#DE6B58");
            ctx.restore();
            return;
        }

        if (state === "charge") {
            fillRadialEllipse(ctx, 0, 1, 5.2, 4.0, "#B85B38", "#E38B44");
            fillRadialEllipse(ctx, 0, 0.2, 2.6, 1.8, "rgba(255, 232, 148, 0.55)", "rgba(255, 232, 148, 0.0)");
            ctx.restore();
            return;
        }

        if (state === "hurt") {
            ctx.strokeStyle = "#8C4D1E";
            ctx.lineWidth = 2.6;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(-8, 2.5);
            ctx.quadraticCurveTo(-4, -1.5, 0, 2.5);
            ctx.quadraticCurveTo(4, -1.5, 8, 2.5);
            ctx.stroke();
            ctx.restore();
            return;
        }

        ctx.strokeStyle = "#4A3B1E";
        ctx.lineWidth = 1.65;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-7.0, 0);
        ctx.quadraticCurveTo(0, 2.0, 7.0, 0);
        ctx.stroke();

        ctx.restore();
    }

    function drawLaughSparkles(ctx, time) {
        var motes = [
            { bx: -48, by: -72, r: 3.4, phase: 0.2 },
            { bx: 50, by: -78, r: 3.8, phase: 1.5 },
            { bx: -58, by: -44, r: 2.6, phase: 2.8 },
            { bx: 56, by: -48, r: 2.9, phase: 4.1 },
            { bx: 0, by: -138, r: 3.0, phase: 5.0 }
        ];
        var i;
        for (i = 0; i < motes.length; i += 1) {
            var m = motes[i];
            var cyc = (time * 1.4 + m.phase) % 1;
            var my = m.by - cyc * 14;
            var mx = m.bx + Math.sin(time * 4 + m.phase) * 4;
            var alpha = Math.sin(cyc * Math.PI) * 0.92;
            var sr = m.r * (0.7 + 0.5 * Math.sin(cyc * Math.PI));

            fillRadialEllipse(ctx, mx, my, sr * 2.1, sr * 2.1, "rgba(255, 248, 176, " + safeRound(alpha * 0.7) + ")", "rgba(255, 212, 59, 0.0)");
            ctx.fillStyle = "rgba(255, 255, 240, " + safeRound(alpha) + ")";
            ctx.beginPath();
            ctx.arc(mx, my, sr * 0.65, 0, Math.PI * 2, false);
            ctx.fill();
        }
    }

    function draw(ctx, opts) {
        if (!ctx) { return; }
        if (!cacheState.ready) {
            buildCache();
        }

        var o = opts || {};
        var x = o.x || 0;
        var y = o.y || 0;
        var scale = (o.scale === undefined || o.scale === null) ? 1 : o.scale;
        var time = o.time || 0;
        var state = o.state || "idle";
        var angle = o.angle || 0;
        var hitFlash = clamp(o.hitFlash || 0, 0, 1);
        var pulse = clamp(o.pulse || 0, 0, 1);

        var breath = Math.sin(time * 2.7);
        var bodyScaleX = 1 - breath * 0.024;
        var bodyScaleY = 1 + breath * 0.028;
        var bodyOffsetX = 0;
        var bodyOffsetY = -breath * 1.4;
        var tilt = 0;
        var cheekPuff = 0;
        var blushBoost = 0;
        var bellyBounce = 0;

        if (state === "charge") {
            var cp = 0.5 + 0.5 * Math.sin(time * 10);
            bodyScaleX = 1.07 + cp * 0.03 + pulse * 0.04;
            bodyScaleY = 0.93 - cp * 0.02;
            bodyOffsetY = 2.6;
            cheekPuff = 0.75 + cp * 0.25;
            blushBoost = 0.16;
        } else if (state === "shoot") {
            var recoil = 0.5 + 0.5 * Math.sin(time * 14);
            bodyScaleX = 0.96 - pulse * 0.03;
            bodyScaleY = 1.06 + pulse * 0.04;
            bodyOffsetY = -2.2 - recoil * 1.5;
            tilt = -0.05;
            cheekPuff = 0.18;
            blushBoost = 0.12;
        } else if (state === "hurt") {
            var jitter = Math.sin(time * 42) * 3.2;
            bodyScaleX = 1.05;
            bodyScaleY = 0.94;
            bodyOffsetX = jitter;
            bodyOffsetY = 1.2;
            tilt = -0.11 + Math.sin(time * 36) * 0.03;
            hitFlash = Math.max(hitFlash, 0.36 + 0.26 * Math.sin(time * 28));
        } else if (state === "laugh") {
            var lb = Math.abs(Math.sin(time * 8.2));
            bodyScaleX = 1.03 + lb * 0.05;
            bodyScaleY = 0.97 - lb * 0.05 + 0.04;
            bodyOffsetY = -lb * 7.5;
            tilt = Math.sin(time * 4.1) * 0.06;
            blushBoost = 0.24;
            bellyBounce = lb;
        }

        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);

        if (cacheState.pedestal) {
            ctx.drawImage(cacheState.pedestal, -PED_CX, -PED_CY, PED_W, PED_H);
        }

        drawSacredAura(ctx, time, state, pulse);

        ctx.save();
        ctx.translate(bodyOffsetX, -8 + bodyOffsetY);
        if (angle) { ctx.rotate(angle * 0.18); }
        if (tilt) { ctx.rotate(tilt); }
        ctx.scale(bodyScaleX, bodyScaleY);

        if (cacheState.body) {
            ctx.drawImage(cacheState.body, -BODY_CX, -BODY_CY, BODY_W, BODY_H);
        }

        if (state === "laugh" && bellyBounce > 0.02) {
            fillRadialEllipse(ctx, 0, -14 - bellyBounce * 2, 30 + bellyBounce * 4, 24 + bellyBounce * 3, "rgba(255, 253, 244, " + safeRound(0.45 * bellyBounce) + ")", "rgba(255, 246, 212, 0.0)");
        }

        if (cheekPuff > 0.02) {
            drawPuffedCheek(ctx, -22, -62, -1, cheekPuff);
            drawPuffedCheek(ctx, 22, -62, 1, cheekPuff);
        }

        drawBlush(ctx, -20, -64, -1, blushBoost);
        drawBlush(ctx, 20, -64, 1, blushBoost);

        drawBeanEye(ctx, -16, -77, -1, time, state, pulse);
        drawBeanEye(ctx, 15, -77, 1, time, state, pulse);

        drawMouthAndEnergy(ctx, 0, -61, time, state, pulse);
        ctx.save();
        ctx.translate(0, -105);
        ctx.scale(0.76, 0.76);
        drawCrown(ctx, 0, 0, time, state, pulse);
        ctx.restore();

        if (hitFlash > 0.01 && cacheState.bodyFlash) {
            ctx.save();
            ctx.globalAlpha = clamp(hitFlash * 0.72, 0, 0.85);
            ctx.drawImage(cacheState.bodyFlash, -BODY_CX, -BODY_CY, BODY_W, BODY_H);
            ctx.restore();
        }

        ctx.restore();

        if (state === "laugh") {
            drawLaughSparkles(ctx, time);
        }

        ctx.restore();
    }

    function getBounds(scale, tier) {
        var s = (scale === undefined || scale === null) ? 1 : scale;
        var t = tier || 1;
        var tierMul = 1 + Math.max(0, t - 1) * 0.08;
        var k = s * tierMul;
        return {
            width: Math.round(BASE_W * k * 100) / 100,
            height: Math.round(BASE_H * k * 100) / 100,
            radius: Math.round(BASE_RADIUS * k * 100) / 100
        };
    }

    var spec = {
        id: "primordial-frog",
        label: "M01 始祖奶蛙",
        anchor: { x: 0.5, y: 0.88 },
        previewStates: PREVIEW_STATES.slice(0),
        buildCache: buildCache,
        draw: draw,
        getBounds: getBounds
    };

    if (typeof Models.register === "function") {
        Models.register("primordial-frog", spec);
    } else {
        Models["primordial-frog"] = spec;
    }
})(window);
