(function (global) {
  "use strict";

  var Models = (global.NaiwaRingDefenseModels = global.NaiwaRingDefenseModels || {});

  var registry = Object.create(null);
  var order = [];

  Models.register = function (id, spec) {
    if (!id || !spec) return;
    spec.id = id;
    if (!spec.anchor) {
      spec.anchor = { x: 0.5, y: 0.5 };
    }
    if (!registry[id]) {
      order.push(id);
    }
    registry[id] = spec;
  };

  Models.get = function (id) {
    return registry[id] || null;
  };

  Models.list = function () {
    return order.slice();
  };

  Models.buildAllCaches = function () {
    for (var i = 0; i < order.length; i++) {
      var spec = registry[order[i]];
      if (spec && typeof spec.buildCache === "function") {
        try {
          spec.buildCache();
        } catch (err) {
          if (global.console && global.console.warn) {
            global.console.warn("[ModelRegistry] buildCache failed for " + spec.id, err);
          }
        }
      }
    }
  };

  Models.draw = function (id, ctx, opts) {
    var spec = registry[id];
    if (spec && typeof spec.draw === "function") {
      spec.draw(ctx, opts || {});
      return true;
    }
    // 兜底占位（仅在模型尚未注册时显示清晰标识）
    var o = opts || {};
    var x = o.x || 0;
    var y = o.y || 0;
    var s = o.scale || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "rgba(180, 140, 90, 0.35)";
    ctx.beginPath();
    ctx.arc(0, 0, 22 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8C5D2B";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#3B2818";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(id || "?", 0, 0);
    ctx.restore();
    return false;
  };

  Models.getBounds = function (id, scale, tier) {
    var spec = registry[id];
    if (spec && typeof spec.getBounds === "function") {
      return spec.getBounds(scale || 1, tier || 1);
    }
    var r = 28 * (scale || 1);
    return { width: r * 2, height: r * 2, radius: r };
  };

  // ?preview=models 内置模型检视模式
  Models.isPreviewMode = function () {
    try {
      var params = new URLSearchParams(global.location.search || "");
      return params.get("preview") === "models";
    } catch (e) {
      return (global.location.search || "").indexOf("preview=models") !== -1;
    }
  };

  Models.mountPreviewGallery = function () {
    var doc = global.document;
    var stage = doc.getElementById("game-stage");
    var root = doc.getElementById("model-preview-root");
    var grid = doc.getElementById("preview-grid");
    var badge = doc.getElementById("preview-count-badge");
    if (!root || !grid) return;

    doc.body.classList.add("preview-mode");
    if (stage) stage.classList.add("hidden");
    root.classList.remove("hidden");

    Models.buildAllCaches();

    var ids = Models.list();
    if (badge) {
      badge.textContent = ids.length + " / 15 已注册";
    }

    var zoom = 1;
    var animPlaying = true;
    var cards = [];

    var btnZoom1 = doc.getElementById("preview-zoom-1");
    var btnZoom2 = doc.getElementById("preview-zoom-2");
    var btnAnim = doc.getElementById("preview-anim-toggle");

    function setZoom(z) {
      zoom = z;
      if (btnZoom1) {
        btnZoom1.className = "btn btn-small " + (z === 1 ? "btn-primary" : "btn-secondary");
      }
      if (btnZoom2) {
        btnZoom2.className = "btn btn-small " + (z === 2 ? "btn-primary" : "btn-secondary");
      }
    }

    if (btnZoom1) btnZoom1.addEventListener("click", function () { setZoom(1); });
    if (btnZoom2) btnZoom2.addEventListener("click", function () { setZoom(2); });
    if (btnAnim) {
      btnAnim.addEventListener("click", function () {
        animPlaying = !animPlaying;
        btnAnim.textContent = animPlaying ? "暂停动画" : "继续动画";
      });
    }

    grid.innerHTML = "";

    for (var i = 0; i < ids.length; i++) {
      (function (id) {
        var spec = registry[id];
        var states = (spec && spec.previewStates && spec.previewStates.length) ? spec.previewStates : ["idle"];
        var tiers = (spec && spec.previewTiers && spec.previewTiers.length) ? spec.previewTiers : null;

        var card = doc.createElement("div");
        card.className = "preview-card";

        var head = doc.createElement("div");
        head.className = "preview-card-head";
        head.innerHTML = '<span class="preview-card-title">' + (spec.label || id) + '</span>' +
          '<span class="preview-card-id">' + id + '</span>';

        var wrap = doc.createElement("div");
        wrap.className = "preview-canvas-wrap";

        var canvas = doc.createElement("canvas");
        canvas.width = 560;
        canvas.height = 360;
        wrap.appendChild(canvas);

        var ctrl = doc.createElement("div");
        ctrl.className = "preview-card-controls";

        var cardState = {
          id: id,
          spec: spec,
          canvas: canvas,
          ctx: canvas.getContext("2d"),
          state: states[0],
          tier: tiers ? tiers[0] : 1
        };

        states.forEach(function (st, idx) {
          var chip = doc.createElement("button");
          chip.type = "button";
          chip.className = "preview-chip" + (idx === 0 ? " active" : "");
          chip.textContent = st;
          chip.addEventListener("click", function () {
            cardState.state = st;
            var siblings = ctrl.querySelectorAll(".preview-chip[data-group='state']");
            for (var k = 0; k < siblings.length; k++) siblings[k].classList.remove("active");
            chip.classList.add("active");
          });
          chip.setAttribute("data-group", "state");
          ctrl.appendChild(chip);
        });

        if (tiers) {
          tiers.forEach(function (tr, idx) {
            var tchip = doc.createElement("button");
            tchip.type = "button";
            tchip.className = "preview-chip" + (idx === 0 ? " active" : "");
            tchip.textContent = "T" + tr;
            tchip.setAttribute("data-group", "tier");
            tchip.addEventListener("click", function () {
              cardState.tier = tr;
              var siblings = ctrl.querySelectorAll(".preview-chip[data-group='tier']");
              for (var k = 0; k < siblings.length; k++) siblings[k].classList.remove("active");
              tchip.classList.add("active");
            });
            ctrl.appendChild(tchip);
          });
        }

        card.appendChild(head);
        card.appendChild(wrap);
        card.appendChild(ctrl);
        grid.appendChild(card);
        cards.push(cardState);
      })(ids[i]);
    }

    var elapsed = 0;
    var lastTime = performance.now();

    function renderLoop(now) {
      var dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      if (animPlaying) elapsed += dt;

      for (var i = 0; i < cards.length; i++) {
        var c = cards[i];
        var ctx = c.ctx;
        var w = c.canvas.width;
        var h = c.canvas.height;
        ctx.clearRect(0, 0, w, h);

        // 脚底/中心参考十字线
        var anchorY = (c.spec && c.spec.anchor && c.spec.anchor.y >= 0.8) ? h * 0.74 : h * 0.5;
        ctx.save();
        ctx.strokeStyle = "rgba(122, 92, 67, 0.22)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(w * 0.5 - 32, anchorY);
        ctx.lineTo(w * 0.5 + 32, anchorY);
        ctx.moveTo(w * 0.5, anchorY - 22);
        ctx.lineTo(w * 0.5, anchorY + 22);
        ctx.stroke();
        ctx.restore();

        Models.draw(c.id, ctx, {
          x: w * 0.5,
          y: anchorY,
          scale: 1.15 * zoom,
          time: elapsed,
          state: c.state,
          tier: c.tier,
          angle: Math.sin(elapsed * 0.8) * 0.65,
          facing: 1,
          hitFlash: c.state === "hurt" ? (0.5 + 0.5 * Math.sin(elapsed * 16)) : 0,
          pulse: 0.5 + 0.5 * Math.sin(elapsed * 4)
        });
      }

      global.requestAnimationFrame(renderLoop);
    }

    global.requestAnimationFrame(renderLoop);
  };
})(window);
