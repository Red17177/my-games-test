(function (global) {
  "use strict";

  var NS = (global.NaiwaRingDefense = global.NaiwaRingDefense || {});
  var CONFIG = NS.CONFIG;
  var Models = global.NaiwaRingDefenseModels;

  var canvas = null;
  var ctx = null;
  var dpr = 1;
  var renderScale = 1;
  var offsetX = 0;
  var offsetY = 0;

  function init(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext("2d");
    fitCanvas();
  }

  function fitCanvas() {
    if (!canvas) return;
    var rect = canvas.parentElement ? canvas.parentElement.getBoundingClientRect() : { width: global.innerWidth, height: global.innerHeight };
    var cw = Math.max(320, rect.width || global.innerWidth);
    var ch = Math.max(200, rect.height || global.innerHeight);
    dpr = Math.min(2, global.devicePixelRatio || 1);

    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    canvas.style.width = cw + "px";
    canvas.style.height = ch + "px";

    var sx = cw / CONFIG.CANVAS_WIDTH;
    var sy = ch / CONFIG.CANVAS_HEIGHT;
    renderScale = Math.min(sx, sy);
    offsetX = (cw - CONFIG.CANVAS_WIDTH * renderScale) * 0.5;
    offsetY = (ch - CONFIG.CANVAS_HEIGHT * renderScale) * 0.5;
  }

  function clientToLogical(clientX, clientY) {
    if (!canvas) return { x: 0, y: 0 };
    var rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - offsetX) / renderScale,
      y: (clientY - rect.top - offsetY) / renderScale
    };
  }

  function drawGroundShadow(c, x, y, rx, ry, alpha) {
    c.save();
    c.fillStyle = "rgba(74, 54, 34, " + (alpha || 0.24) + ")";
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawHpBar(c, x, y, w, h, ratio, fillColor) {
    var r = Math.max(0, Math.min(1, ratio));
    c.save();
    c.fillStyle = "rgba(38, 28, 18, 0.72)";
    c.fillRect(x - w * 0.5 - 1, y - 1, w + 2, h + 2);
    c.fillStyle = fillColor || "#E4573E";
    c.fillRect(x - w * 0.5, y, w * r, h);
    c.restore();
  }

  function drawMirrorArrow(c, x, y, angleDeg, color, alpha) {
    var rad = (angleDeg || 0) * Math.PI / 180;
    c.save();
    c.translate(x, y);
    c.rotate(rad);
    c.globalAlpha = alpha != null ? alpha : 0.9;
    c.strokeStyle = color || "#E8FBFF";
    c.lineWidth = 3;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(-10, 0);
    c.lineTo(36, 0);
    c.stroke();

    c.fillStyle = color || "#E8FBFF";
    c.beginPath();
    c.moveTo(44, 0);
    c.lineTo(31, -7);
    c.lineTo(31, 7);
    c.closePath();
    c.fill();
    c.restore();
  }

  function drawChannelArc(c, x, y, progress, isDismantle) {
    var p = Math.max(0, Math.min(1, progress));
    c.save();
    c.beginPath();
    c.arc(x, y - 4, 34, 0, Math.PI * 2);
    c.strokeStyle = "rgba(40, 28, 16, 0.28)";
    c.lineWidth = 6;
    c.stroke();

    c.beginPath();
    c.arc(x, y - 4, 34, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * p);
    c.strokeStyle = isDismantle ? "#E5533D" : "#FFD447";
    c.lineWidth = 6;
    c.lineCap = "round";
    c.stroke();
    c.restore();
  }

  function drawBossBannerBar(c, boss) {
    var w = 440;
    var h = 16;
    var cx = CONFIG.CANVAS_WIDTH * 0.5;
    var topY = 76;
    var ratio = Math.max(0, Math.min(1, boss.hp / boss.maxHp));

    c.save();
    c.fillStyle = "rgba(46, 32, 22, 0.84)";
    c.fillRect(cx - w * 0.5 - 8, topY - 22, w + 16, 46);
    c.strokeStyle = "#FFD447";
    c.lineWidth = 2;
    c.strokeRect(cx - w * 0.5 - 8, topY - 22, w + 16, 46);

    c.fillStyle = "#FFF4D6";
    c.font = "bold 13px sans-serif";
    c.textAlign = "center";
    c.fillText(boss.name + "  " + Math.ceil(boss.hp) + " / " + boss.maxHp, cx, topY - 6);

    c.fillStyle = "rgba(255, 255, 255, 0.16)";
    c.fillRect(cx - w * 0.5, topY + 2, w, h);
    var grad = c.createLinearGradient(cx - w * 0.5, 0, cx + w * 0.5, 0);
    grad.addColorStop(0, "#E05A2B");
    grad.addColorStop(1, "#FFD447");
    c.fillStyle = grad;
    c.fillRect(cx - w * 0.5, topY + 2, w * ratio, h);
    c.restore();
  }

  function render(state) {
    if (!ctx || !canvas) return;
    var i, item;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#2A2118";
    ctx.fillRect(0, 0, canvas.width / dpr, canvas.height / dpr);

    // 逻辑 1280×720 居中适配 + 微震屏
    var shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    var shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    ctx.translate(offsetX + shakeX * renderScale, offsetY + shakeY * renderScale);
    ctx.scale(renderScale, renderScale);

    ctx.beginPath();
    ctx.rect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
    ctx.clip();

    // 1. 静态缓存背景
    NS.world.drawBackground(ctx);

    // 2. 携带小奶蛙时，高亮始祖奶蛙交付圈
    if (state.hero.carry.kind === "baby_frog") {
      var prim = CONFIG.PRIMORDIAL;
      var pulse = 0.5 + 0.5 * Math.sin(state.time * 6);
      ctx.save();
      ctx.strokeStyle = "rgba(255, 212, 71, " + (0.45 + pulse * 0.45) + ")";
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(prim.x, prim.y, prim.deliverRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3. 已布置法环
    for (i = 0; i < state.rings.length; i++) {
      var ring = state.rings[i];
      var rCfg = CONFIG.RINGS[ring.type];
      var nearHero = NS.world.dist(state.hero.x, state.hero.y, ring.x, ring.y) <= CONFIG.RING_ZONE.interactRadius;
      if (nearHero) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 245, 210, 0.72)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      Models.draw(rCfg.modelId, ctx, {
        x: ring.x,
        y: ring.y,
        scale: 0.62,
        time: state.time,
        state: ring.flash > 0 ? "active" : "idle",
        rotation: ring.type === "mirror" ? (ring.angleDeg || 0) * Math.PI / 180 : 0,
        angle: (ring.angleDeg || 0) * Math.PI / 180,
        pulse: ring.flash > 0 ? 1 : 0.4
      });
      if (ring.type === "mirror") {
        drawMirrorArrow(ctx, ring.x, ring.y, ring.angleDeg, "#E8FBFF", 0.85);
      }
    }

    // 4. 地上未拾取的法环圣物
    for (i = 0; i < state.relics.length; i++) {
      var relic = state.relics[i];
      var rc = CONFIG.RINGS[relic.type];
      var bobY = Math.sin(relic.bobPhase) * 4;
      drawGroundShadow(ctx, relic.x, relic.y + 22, 26, 9, 0.2);
      Models.draw(rc.modelId, ctx, {
        x: relic.x,
        y: relic.y + bobY,
        scale: 0.54,
        time: state.time,
        state: "relic"
      });
      // 灵力需求小标签
      var canAfford = state.spirit >= rc.spiritCost;
      ctx.save();
      ctx.fillStyle = canAfford ? "rgba(38, 62, 46, 0.85)" : "rgba(74, 48, 36, 0.82)";
      ctx.fillRect(relic.x - 32, relic.y + 26, 64, 18);
      ctx.strokeStyle = canAfford ? "#8CF2B5" : "#E0A978";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(relic.x - 32, relic.y + 26, 64, 18);
      ctx.fillStyle = canAfford ? "#E8FFF0" : "#FFE0C2";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(rc.shortName + " " + rc.spiritCost + "💧", relic.x, relic.y + 35);
      ctx.restore();
    }

    // 5. 手持法环时的放置虚影预览
    if (state.hero.carry.kind === "relic_ring" && state.mode === "PLAYING") {
      var cRing = CONFIG.RINGS[state.hero.carry.ringType];
      var check = NS.world.validateRingPlacement(state.hero.x, state.hero.y, state.rings);
      Models.draw(cRing.modelId, ctx, {
        x: state.hero.x,
        y: state.hero.y,
        scale: 0.62,
        time: state.time,
        state: "ghost",
        valid: check.valid,
        rotation: cRing.rotatable ? (state.hero.carry.angleDeg || 0) * Math.PI / 180 : 0,
        angle: (state.hero.carry.angleDeg || 0) * Math.PI / 180
      });
      if (cRing.rotatable) {
        drawMirrorArrow(ctx, state.hero.x, state.hero.y, state.hero.carry.angleDeg, check.valid ? "#E8FBFF" : "#FF7070", 0.75);
      }
    }

    // 6. Y 轴排序渲染所有角色（始祖奶蛙、主角火柴人、待救援小奶蛙、敌方石蛙与 Boss）
    var renderables = [];
    var activeBoss = null;

    renderables.push({ kind: "primordial", y: CONFIG.PRIMORDIAL.y + 42 });
    renderables.push({ kind: "hero", y: state.hero.y + 18 });

    for (i = 0; i < state.babyFrogs.length; i++) {
      renderables.push({ kind: "baby", ref: state.babyFrogs[i], y: state.babyFrogs[i].y + 12 });
    }
    for (i = 0; i < state.enemies.length; i++) {
      var en = state.enemies[i];
      if (!en.dead) {
        if (en.isBoss) activeBoss = en;
        renderables.push({ kind: "enemy", ref: en, y: en.y + en.radius * 0.4 });
      }
    }

    renderables.sort(function (a, b) { return a.y - b.y; });

    for (i = 0; i < renderables.length; i++) {
      item = renderables[i];
      if (item.kind === "primordial") {
        var p = CONFIG.PRIMORDIAL;
        var pState = state.primordial.hurtFlash > 0 ? "hurt" : (state.primordial.shootFlash > 0 ? "shoot" : (state.primordial.celebrateTimer > 0 ? "celebrate" : "idle"));
        drawGroundShadow(ctx, p.x, p.y + 46, 62, 20, 0.28);
        Models.draw("primordial-frog", ctx, {
          x: p.x,
          y: p.y + 46,
          scale: 0.92,
          time: state.time,
          state: pState,
          facing: 1,
          hitFlash: state.primordial.hurtFlash > 0 ? 0.8 : 0
        });
      } else if (item.kind === "baby") {
        var bf = item.ref;
        var urgent = bf.timer <= CONFIG.BABY_FROG.alertThreshold;
        drawGroundShadow(ctx, bf.x, bf.y + 12, 18, 7, 0.22);
        Models.draw("baby-frog", ctx, {
          x: bf.x,
          y: bf.y + 12,
          scale: 0.65,
          time: state.time,
          state: urgent ? "alert" : "idle",
          facing: -1
        });
        // 救援倒计时弧
        var bfRatio = Math.max(0, bf.timer / bf.maxTimer);
        ctx.save();
        ctx.strokeStyle = urgent ? "#E54836" : "#F5B82E";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(bf.x, bf.y - 4, 22, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * bfRatio);
        ctx.stroke();
        ctx.restore();
      } else if (item.kind === "hero") {
        var h = state.hero;
        var invBlink = (h.iFrames > 0 || h.reviveInvuln > 0) && Math.floor(state.time * 16) % 2 === 0;
        drawGroundShadow(ctx, h.x, h.y + 18, 18, 7, 0.26);
        ctx.save();
        if (invBlink) ctx.globalAlpha = 0.52;
        Models.draw("stickman", ctx, {
          x: h.x,
          y: h.y + 18,
          scale: 0.72,
          time: state.time,
          state: h.state,
          facing: h.facing,
          hitFlash: h.iFrames > 0.35 ? 0.7 : 0
        });
        ctx.restore();

        // 头顶显示当前携带物（小奶蛙或法环微缩光环）
        if (h.carry.kind === "baby_frog") {
          Models.draw("baby-frog", ctx, {
            x: h.x,
            y: h.y - 36,
            scale: 0.48,
            time: state.time,
            state: "carried",
            facing: h.facing
          });
        } else if (h.carry.kind === "relic_ring") {
          var heldCfg = CONFIG.RINGS[h.carry.ringType];
          Models.draw(heldCfg.modelId, ctx, {
            x: h.x,
            y: h.y - 44,
            scale: 0.26,
            time: state.time,
            state: "relic"
          });
        }

        // 读条圆弧（布置/拆除/长按重开）
        if (state.channel.active) {
          drawChannelArc(ctx, h.x, h.y - 6, state.channel.elapsed / state.channel.duration, state.channel.kind === "dismantle");
        }
      } else if (item.kind === "enemy") {
        var e = item.ref;
        drawGroundShadow(ctx, e.x, e.y + e.radius * 0.45, e.radius * 0.92, e.radius * 0.34, 0.26);
        Models.draw(e.modelId, ctx, {
          x: e.x,
          y: e.y + e.radius * 0.45,
          scale: e.isBoss ? 0.92 : (0.62 * e.scale),
          tier: e.tier,
          time: state.time + e.animSeed,
          state: e.hitFlash > 0 ? "hurt" : e.state,
          facing: e.facing,
          hitFlash: e.hitFlash > 0 ? 0.85 : 0
        });
        if (!e.isBoss && e.hp < e.maxHp) {
          drawHpBar(ctx, e.x, e.y - e.radius * 1.15, Math.max(30, e.radius * 1.5), 5, e.hp / e.maxHp, e.burnTimer > 0 ? "#FF7833" : "#E2553E");
        }
      }
    }

    // 7. 弹幕
    for (i = 0; i < state.bullets.length; i++) {
      var b = state.bullets[i];
      var bState = b.element ? ("bullet_" + b.element) : "bullet";
      Models.draw("vfx-debris", ctx, {
        x: b.x,
        y: b.y,
        rotation: b.angle,
        scale: b.sizeScale * 0.78,
        level: b.level,
        time: state.time,
        state: bState
      });
    }

    // 8. 特效层（碎石、命中波纹、雷电链、飘字）
    var vfxSpec = Models.get("vfx-debris");
    for (i = 0; i < state.vfx.debris.length; i++) {
      var d = state.vfx.debris[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, d.life / 0.35));
      Models.draw("vfx-debris", ctx, {
        x: d.x,
        y: d.y,
        rotation: d.rot,
        scale: d.scale,
        time: state.time,
        state: d.state
      });
      ctx.restore();
    }

    if (vfxSpec && typeof vfxSpec.drawHitRing === "function") {
      for (i = 0; i < state.vfx.hitRings.length; i++) {
        var hr = state.vfx.hitRings[i];
        vfxSpec.drawHitRing(ctx, hr.x, hr.y, hr.color, 1 - hr.life / hr.maxLife);
      }
    }

    if (vfxSpec && typeof vfxSpec.drawLightningArc === "function") {
      for (i = 0; i < state.vfx.lightningArcs.length; i++) {
        var arc = state.vfx.lightningArcs[i];
        vfxSpec.drawLightningArc(ctx, arc.x1, arc.y1, arc.x2, arc.y2, state.time);
      }
    }

    for (i = 0; i < state.vfx.popups.length; i++) {
      var pop = state.vfx.popups[i];
      var alpha = Math.max(0, Math.min(1, pop.life / 0.32));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = "bold " + Math.round(15 * pop.scale) + "px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "rgba(255, 250, 240, 0.92)";
      ctx.lineWidth = 3.5;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    // 9. Boss 顶部血条
    if (activeBoss) {
      drawBossBannerBar(ctx, activeBoss);
    }

    // 9.5 长按 R 快速重开进度条
    if (state.restartHold && state.restartHold > 0.05) {
      var rPct = Math.max(0, Math.min(1, state.restartHold / 0.8));
      var rw = 220;
      var rx = (CONFIG.CANVAS_WIDTH - rw) * 0.5;
      var ry = 104;
      ctx.save();
      ctx.fillStyle = "rgba(44, 30, 18, 0.84)";
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(rx, ry, rw, 26, 13) : ctx.rect(rx, ry, rw, 26);
      ctx.fill();
      ctx.fillStyle = "#F5A623";
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(rx + 3, ry + 3, (rw - 6) * rPct, 20, 10) : ctx.rect(rx + 3, ry + 3, (rw - 6) * rPct, 20);
      ctx.fill();
      ctx.fillStyle = "#FFF9EC";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("按住 R 重开中…", rx + rw * 0.5, ry + 13);
      ctx.restore();
    }

    // 10. 移动端动态浮现摇杆
    if (state.joystick && state.joystick.active) {
      var js = state.joystick;
      ctx.save();
      ctx.fillStyle = "rgba(59, 40, 24, 0.16)";
      ctx.strokeStyle = "rgba(255, 244, 214, 0.62)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(js.originX, js.originY, js.maxRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(255, 212, 71, 0.85)";
      ctx.beginPath();
      ctx.arc(js.knobX, js.knobY, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  NS.renderer = {
    init: init,
    fitCanvas: fitCanvas,
    clientToLogical: clientToLogical,
    render: render
  };
})(window);
