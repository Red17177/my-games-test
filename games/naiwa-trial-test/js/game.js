/* ==========================================================================
   《奶蛙的试炼》主循环、镜头跟随、震屏、HUD 与胜负结算控制器 (js/game.js)
   - 固定步长主循环（60Hz 物理逻辑 + 丝滑帧渲染，切后台自动限流防穿模）
   - 摄像机平滑跟随 + 打击震屏 + 屏幕边缘红标生肖/金标彩蛋方向指示器
   - 顶部计时器/经验条、终极奶蛙双阶段血条、活跃 Boss 芯片、公告横幅与暂停/结算弹窗
   严禁 ES Module，统一挂载于 window.NaiwaGame
   ========================================================================== */

(function (global) {
  'use strict';

  var FIXED_DT = 1 / 60;
  var MAX_FRAME_DT = 0.08;
  var MIN_FRAME_INTERVAL = 1000 / 60;
  var IS_MOBILE = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  var RECORD_STORAGE_KEY = 'test_naiwa_trial_records_v1';

  var canvas = null;
  var ctx = null;
  var minimapCanvas = null;
  var minimapCtx = null;
  var viewW = 960;
  var viewH = 540;
  var camScale = 1;
  var dpr = 1;
  var virtualLandscape = false;
  var nativeLandscapeLocked = false;
  var resizeTimer1 = 0;
  var resizeTimer2 = 0;
  var landscapeTransitionUntil = 0;
  var lastStageRawW = 0;
  var lastStageRawH = 0;

  // 游戏状态：'menu' | 'playing' | 'levelup' | 'paused' | 'gameover' | 'victory'
  var state = 'menu';
  var elapsedSec = 0;
  var visualTime = 0;
  var accumulator = 0;
  var lastFrameTs = 0;
  var lastRenderTs = 0;
  var rafId = 0;
  var isPageHidden = false;

  // 摄像机与震屏
  var cam = {
    x: 2520,
    y: 2730,
    shake: 0,
    shakeX: 0,
    shakeY: 0
  };

  // 公告横幅与控制提示计时
  var alertTimer = 0;
  var redAlarmTimer = 0;
  var finalCountdownActive = false;
  var finalCountdownSec = 0;
  var controlHintTimer = 0;
  var hudSyncTimer = 0;
  var selectedStartWeapon = 'random';

  // 历史记录
  var records = {
    bestTime: 0,
    clears: 0,
    bestKills: 0
  };

  var dom = {};

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function formatTime(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    var mm = Math.floor(s / 60);
    var ss = s % 60;
    return (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ========================================================================
     1. 本地纪录读写与排行榜接入
     ======================================================================== */
  function loadRecords() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(RECORD_STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          records.bestTime = Math.max(0, Number(parsed.bestTime) || 0);
          records.clears = Math.max(0, Math.floor(Number(parsed.clears) || 0));
          records.bestKills = Math.max(0, Math.floor(Number(parsed.bestKills) || 0));
        }
      }
    } catch (e) {}
  }

  function saveRecords() {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(RECORD_STORAGE_KEY, JSON.stringify(records));
      }
    } catch (e) {}
  }

  function refreshStartRecordsUI() {
    if (dom.startBestTime) dom.startBestTime.textContent = formatTime(records.bestTime);
    if (dom.startClears) dom.startClears.textContent = records.clears + ' 次';
    if (dom.startBestKills) dom.startBestKills.textContent = String(records.bestKills);
  }

  /* ========================================================================
     2. DOM 缓存、画布自适应与事件绑定
     ======================================================================== */
  function cacheDom() {
    var ids = [
      'gameCanvas', 'minimapCanvas', 'rageVignette',
      'hudExpFill', 'hudExpText',
      'hudKills', 'hudZodiacDefeated',
      'hudLevelBadge', 'hudHpText', 'hudHpDelayed', 'hudHpFill',
      'hudTimer', 'hudWaveLabel', 'hudRelicBadges',
      'hudActiveSkills', 'hudPassiveSkills',
      'midBossBar', 'midBossPhaseBadge', 'midBossName',
      'midBossHpText', 'midBossHpDelayed', 'midBossHpFill', 'midBossMeta',
      'finalBossBar', 'finalBossPhaseBadge', 'finalBossName',
      'finalBossHpText', 'finalBossHpDelayed', 'finalBossHpFill',
      'finalBossRageWrap', 'finalBossRageFill', 'finalBossRageLabel',
      'triBrotherRow', 'brotherNiulaiBar', 'brotherNiulaiFill', 'brotherNiulaiHpText', 'brotherNiulaiFrenzy',
      'brotherDaishuBar', 'brotherDaishuFill', 'brotherDaishuHpText', 'brotherDaishuFrenzy',
      'activeBossChips',
      'btnLandscape', 'btnMute', 'btnPause',
      'alertBanner', 'alertBadge', 'alertTitle', 'alertSub',
      'controlHint',
      'startModal', 'weaponPickerGrid', 'startBestTime', 'startClears', 'startBestKills', 'btnStartGame', 'btnStartBoard',
      'pauseModal', 'pauseTimeVal', 'pauseKillsVal', 'pauseBuildSummary', 'btnResume', 'btnPauseRestart',
      'resultModal', 'resultBadge', 'resultTitle', 'killedByBanner', 'killedByText', 'resultSub',
      'victoryLaughStage', 'victoryLaughCanvas',
      'finalTimeVal', 'finalLevelVal', 'finalKillsVal', 'finalZodiacVal', 'finalEasterVal',
      'finalBestTimeVal', 'finalUidVal', 'finalRankVal', 'resultBuildTags',
      'btnRetry', 'btnResultMenu', 'btnLocalBoard'
    ];
    for (var i = 0; i < ids.length; i++) {
      dom[ids[i]] = document.getElementById(ids[i]);
    }
    dom.appShell = document.getElementById('app');
    var finalDivider = dom.finalBossBar && dom.finalBossBar.querySelector('.boss-phase-divider');
    if (finalDivider) {
      var finalCfg = global.NaiwaConfig.FINAL_BOSS;
      finalDivider.title = '半血或登场 ' + finalCfg.phase1.forcePhase2Time + ' 秒后进入狂暴二阶段';
    }
    canvas = dom.gameCanvas;
    if (canvas) {
      ctx = canvas.getContext('2d');
    }
    minimapCanvas = dom.minimapCanvas;
    if (minimapCanvas) {
      minimapCtx = minimapCanvas.getContext('2d');
    }
  }

  function isPhysicalPortrait() {
    var w = global.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 960;
    var h = global.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 540;
    return h > w;
  }

  function isFullscreenActive() {
    return Boolean(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement
    );
  }

  function getStageCssSize() {
    var vw = Math.max(320, Math.round(global.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 960));
    var vh = Math.max(240, Math.round(global.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 540));

    // 优先读取不受 CSS rotate(90deg) 影响的布局宽高 clientWidth / clientHeight
    var host = dom.appShell || canvas;
    var cw = host && host.clientWidth ? Math.round(host.clientWidth) : 0;
    var ch = host && host.clientHeight ? Math.round(host.clientHeight) : 0;
    if (cw >= 120 && ch >= 120) {
      return { width: cw, height: ch };
    }
    if (virtualLandscape) {
      return { width: Math.max(vw, vh), height: Math.min(vw, vh) };
    }
    return { width: vw, height: vh };
  }

  function resizeCanvas() {
    if (!canvas) return;
    var stageSize = getStageCssSize();
    var rawW = Math.max(320, stageSize.width);
    var rawH = Math.max(240, stageSize.height);
    var sizeShifted = lastStageRawW > 0 && lastStageRawH > 0 &&
      (Math.abs(rawW - lastStageRawW) > 36 || Math.abs(rawH - lastStageRawH) > 36);
    lastStageRawW = rawW;
    lastStageRawH = rawH;

    dpr = Math.min(global.devicePixelRatio || 1, IS_MOBILE ? 1.5 : 2);

    // 手机横屏（宽大于高且屏幕高度较小）微调摄像机缩放系数，视野更开阔、实体比例更舒服
    var isCompactLandscape = rawW > rawH && rawH <= 540;
    camScale = isCompactLandscape ? clamp(rawH / 620, 0.72, 0.90) : 1;
    viewW = rawW / camScale;
    viewH = rawH / camScale;

    canvas.width = Math.round(rawW * dpr);
    canvas.height = Math.round(rawH * dpr);
    canvas.style.width = rawW + 'px';
    canvas.style.height = rawH + 'px';

    if (ctx) {
      ctx.setTransform(dpr * camScale, 0, 0, dpr * camScale, 0, 0);
    }

    if (minimapCanvas && minimapCtx) {
      var rect = minimapCanvas.getBoundingClientRect();
      var rawMw = minimapCanvas.clientWidth || (virtualLandscape ? rect.height : rect.width) || 118;
      var rawMh = minimapCanvas.clientHeight || (virtualLandscape ? rect.width : rect.height) || 118;
      var mw = Math.max(48, Math.round(rawMw));
      var mh = Math.max(48, Math.round(rawMh));
      if (minimapCanvas.width !== Math.round(mw * dpr) || minimapCanvas.height !== Math.round(mh * dpr)) {
        minimapCanvas.width = Math.round(mw * dpr);
        minimapCanvas.height = Math.round(mh * dpr);
      }
      minimapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    if (sizeShifted && global.NaiwaSkills && global.NaiwaSkills.resetJoystick) {
      global.NaiwaSkills.resetJoystick();
    }

    // 尺寸/横竖屏切换后及时校正镜头边界，避免视口越界
    var dims = global.NaiwaWorld ? global.NaiwaWorld.getDimensions() : { width: 6000, height: 6000 };
    if (state === 'menu') {
      cam.x = Math.max(0, dims.width * 0.5 - viewW * 0.5);
      cam.y = Math.max(0, dims.height * 0.5 - viewH * 0.5);
    } else {
      cam.x = clamp(cam.x, 0, Math.max(0, dims.width - viewW));
      cam.y = clamp(cam.y, 0, Math.max(0, dims.height - viewH));
      renderMinimap();
    }
  }

  function syncMuteButton() {
    if (!dom.btnMute) return;
    var muted = global.NaiwaAudio && global.NaiwaAudio.isMuted ? global.NaiwaAudio.isMuted() : false;
    dom.btnMute.textContent = muted ? '🔇' : '🔊';
    dom.btnMute.title = muted ? '已静音（点击开启）' : '音效已开启（点击静音）';
  }

  function updateLandscapeButtonUI() {
    var portrait = isPhysicalPortrait();
    // 设备已真实旋转为横屏时，自动退出 CSS 90° 虚拟横屏，避免双重旋转
    if (!portrait && virtualLandscape) {
      virtualLandscape = false;
      if (dom.appShell) dom.appShell.classList.remove('is-virtual-landscape');
    }

    var active = Boolean(virtualLandscape || nativeLandscapeLocked || isFullscreenActive());
    if (dom.btnLandscape) {
      dom.btnLandscape.classList.toggle('is-active', active);
      dom.btnLandscape.setAttribute('aria-pressed', active ? 'true' : 'false');
      var tip = active ? '退出横屏' : '一键切换横屏';
      dom.btnLandscape.title = tip;
      dom.btnLandscape.setAttribute('aria-label', tip);
    }
  }

  function scheduleResizePass(resetTouch) {
    if (resetTouch && global.NaiwaSkills && global.NaiwaSkills.resetJoystick) {
      global.NaiwaSkills.resetJoystick();
    }
    updateLandscapeButtonUI();
    resizeCanvas();
    if (resizeTimer1) {
      global.clearTimeout(resizeTimer1);
      resizeTimer1 = 0;
    }
    if (resizeTimer2) {
      global.clearTimeout(resizeTimer2);
      resizeTimer2 = 0;
    }
    resizeTimer1 = global.setTimeout(function () {
      resizeTimer1 = 0;
      updateLandscapeButtonUI();
      resizeCanvas();
    }, 120);
    resizeTimer2 = global.setTimeout(function () {
      resizeTimer2 = 0;
      updateLandscapeButtonUI();
      resizeCanvas();
    }, 350);
  }

  function applyVirtualLandscape(enable) {
    virtualLandscape = Boolean(enable);
    if (dom.appShell) {
      dom.appShell.classList.toggle('is-virtual-landscape', virtualLandscape);
    }
    updateLandscapeButtonUI();
    scheduleResizePass(true);
  }

  function tryExitNativeLandscape() {
    try {
      if (global.screen && global.screen.orientation && typeof global.screen.orientation.unlock === 'function') {
        global.screen.orientation.unlock();
      }
    } catch (e1) {}
    try {
      if (isFullscreenActive()) {
        var exitFn = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen || document.msExitFullscreen;
        if (typeof exitFn === 'function') {
          var p = exitFn.call(document);
          if (p && typeof p.catch === 'function') p.catch(function () {});
        }
      }
    } catch (e2) {}
  }

  function lockLandscapeOrientation() {
    try {
      if (global.screen && global.screen.orientation && typeof global.screen.orientation.lock === 'function') {
        var lockPromise = global.screen.orientation.lock('landscape');
        if (lockPromise && typeof lockPromise.then === 'function') {
          lockPromise.then(function () {
            if (!isPhysicalPortrait()) nativeLandscapeLocked = true;
            scheduleResizePass(true);
          }).catch(function () {});
        }
      }
    } catch (e) {}
  }

  function tryEnterLandscapeFullscreen() {
    landscapeTransitionUntil = Date.now() + 900;
    var fsHandled = false;
    try {
      var docEl = document.documentElement;
      var reqFs = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.mozRequestFullScreen || docEl.msRequestFullscreen;
      if (reqFs && !isFullscreenActive()) {
        var fsPromise = reqFs.call(docEl);
        if (fsPromise && typeof fsPromise.then === 'function') {
          fsHandled = true;
          fsPromise.then(function () {
            lockLandscapeOrientation();
            scheduleResizePass(true);
          }, function () {
            lockLandscapeOrientation();
          });
        }
      }
    } catch (e) {}

    if (!fsHandled) {
      lockLandscapeOrientation();
    }
  }

  function toggleLandscapeMode() {
    landscapeTransitionUntil = Date.now() + 900;
    if (global.NaiwaSkills && global.NaiwaSkills.resetJoystick) {
      global.NaiwaSkills.resetJoystick();
    }

    if (virtualLandscape) {
      nativeLandscapeLocked = false;
      tryExitNativeLandscape();
      applyVirtualLandscape(false);
      return;
    }

    if (nativeLandscapeLocked || isFullscreenActive()) {
      nativeLandscapeLocked = false;
      tryExitNativeLandscape();
      scheduleResizePass(true);
      return;
    }

    // 已经处于真实横屏时，仅尝试进入全屏并锁定横屏，绝不误旋 90° 成竖屏
    if (!isPhysicalPortrait()) {
      try {
        var docEl0 = document.documentElement;
        var reqFs0 = docEl0 && (docEl0.requestFullscreen || docEl0.webkitRequestFullscreen || docEl0.mozRequestFullScreen || docEl0.msRequestFullscreen);
        if (typeof reqFs0 === 'function') {
          var p0 = reqFs0.call(docEl0);
          if (p0 && typeof p0.then === 'function') {
            p0.then(function () {
              nativeLandscapeLocked = true;
              lockLandscapeOrientation();
              scheduleResizePass(true);
            }).catch(function () {
              lockLandscapeOrientation();
              scheduleResizePass(true);
            });
            return;
          }
        }
      } catch (e0) {}
      lockLandscapeOrientation();
      scheduleResizePass(true);
      return;
    }

    // 竖屏状态：优先尝试全屏 + screen.orientation.lock('landscape')，不支持或被拒时安全降级为 CSS 90° 虚拟横屏
    var settledFallback = false;
    function fallbackToVirtual() {
      if (settledFallback) return;
      settledFallback = true;
      if (!isPhysicalPortrait()) {
        nativeLandscapeLocked = true;
        applyVirtualLandscape(false);
      } else {
        nativeLandscapeLocked = false;
        applyVirtualLandscape(true);
      }
    }

    var canLock = Boolean(
      global.screen &&
      global.screen.orientation &&
      typeof global.screen.orientation.lock === 'function'
    );

    if (!canLock) {
      fallbackToVirtual();
      return;
    }

    function attemptOrientationLock() {
      try {
        var lockPromise = global.screen.orientation.lock('landscape');
        if (lockPromise && typeof lockPromise.then === 'function') {
          lockPromise.then(function () {
            global.setTimeout(function () {
              if (!isPhysicalPortrait()) {
                settledFallback = true;
                nativeLandscapeLocked = true;
                scheduleResizePass(true);
              } else {
                fallbackToVirtual();
              }
            }, 160);
          }).catch(function () {
            fallbackToVirtual();
          });
        } else {
          global.setTimeout(fallbackToVirtual, 160);
        }
      } catch (errLock) {
        fallbackToVirtual();
      }
    }

    try {
      var docEl = document.documentElement;
      var reqFs = docEl && (docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.mozRequestFullScreen || docEl.msRequestFullscreen);
      if (typeof reqFs === 'function') {
        var fsRes = reqFs.call(docEl);
        if (fsRes && typeof fsRes.then === 'function') {
          fsRes.then(attemptOrientationLock).catch(attemptOrientationLock);
        } else {
          attemptOrientationLock();
        }
      } else {
        attemptOrientationLock();
      }
    } catch (errFs) {
      attemptOrientationLock();
    }
  }

  function initWeaponPicker() {
    var grid = dom.weaponPickerGrid;
    if (!grid) return;
    var cfg = global.NaiwaConfig || {};
    var actives = cfg.ACTIVE_SKILLS || [];
    var html = '<button type="button" class="weapon-pick-btn' + (selectedStartWeapon === 'random' ? ' active' : '') + '" data-weapon="random">' +
      '<span class="weapon-pick-ico">🎲</span>' +
      '<span class="weapon-pick-name">随机开局</span>' +
      '<span class="weapon-pick-tag">随机 1 件美食武器</span>' +
      '</button>';
    for (var i = 0; i < actives.length; i++) {
      var a = actives[i];
      var isAct = selectedStartWeapon === a.id;
      html += '<button type="button" class="weapon-pick-btn' + (isAct ? ' active' : '') + '" data-weapon="' + escapeHtml(a.id) + '">' +
        '<span class="weapon-pick-ico">' + escapeHtml(a.icon || '✨') + '</span>' +
        '<span class="weapon-pick-name">' + escapeHtml(a.name) + '</span>' +
        '<span class="weapon-pick-tag">' + escapeHtml(a.shortTag || a.kindLabel || '') + '</span>' +
        '</button>';
    }
    grid.innerHTML = html;

    var btns = grid.querySelectorAll('.weapon-pick-btn');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', function () {
        var wid = this.getAttribute('data-weapon') || 'random';
        selectedStartWeapon = wid;
        if (global.NaiwaAudio && global.NaiwaAudio.playUiClick) {
          global.NaiwaAudio.playUiClick();
        }
        var all = grid.querySelectorAll('.weapon-pick-btn');
        for (var k = 0; k < all.length; k++) {
          all[k].classList.toggle('active', all[k].getAttribute('data-weapon') === wid);
        }
      });
    }
  }

  function bindUIEvents() {
    initWeaponPicker();
    function onFullscreenChanged() {
      if (!isFullscreenActive() && nativeLandscapeLocked) {
        nativeLandscapeLocked = false;
        try {
          if (global.screen && global.screen.orientation && typeof global.screen.orientation.unlock === 'function') {
            global.screen.orientation.unlock();
          }
        } catch (e) {}
      }
      scheduleResizePass(true);
    }

    global.addEventListener('resize', function () {
      scheduleResizePass(false);
    });
    global.addEventListener('orientationchange', function () {
      scheduleResizePass(true);
    });
    if (global.visualViewport && typeof global.visualViewport.addEventListener === 'function') {
      global.visualViewport.addEventListener('resize', function () {
        scheduleResizePass(false);
      });
    }
    document.addEventListener('fullscreenchange', onFullscreenChanged);
    document.addEventListener('webkitfullscreenchange', onFullscreenChanged);
    try {
      if (global.screen && global.screen.orientation && typeof global.screen.orientation.addEventListener === 'function') {
        global.screen.orientation.addEventListener('change', function () {
          scheduleResizePass(true);
        });
      }
    } catch (e) {}

    if (dom.btnLandscape) {
      dom.btnLandscape.addEventListener('click', function (e) {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        if (global.NaiwaAudio) {
          if (global.NaiwaAudio.unlock) global.NaiwaAudio.unlock();
          if (global.NaiwaAudio.playUiClick) global.NaiwaAudio.playUiClick();
        }
        if (dom.btnLandscape.blur) dom.btnLandscape.blur();
        toggleLandscapeMode();
      });
    }

    if (dom.btnStartGame) {
      dom.btnStartGame.addEventListener('click', function () {
        if (global.NaiwaAudio) {
          global.NaiwaAudio.unlock();
          if (global.NaiwaAudio.preloadFinaleLaugh) global.NaiwaAudio.preloadFinaleLaugh();
          global.NaiwaAudio.playUiClick();
        }
        tryEnterLandscapeFullscreen();
        startNewRun();
      });
    }

    if (dom.btnStartBoard) {
      dom.btnStartBoard.addEventListener('click', function () {
        if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
          global.PlayroomStore.openModal('naiwa-trial');
        }
      });
    }

    if (dom.btnMute) {
      dom.btnMute.addEventListener('click', function () {
        if (global.NaiwaAudio) {
          global.NaiwaAudio.toggleMute();
          if (!global.NaiwaAudio.isMuted()) global.NaiwaAudio.playUiClick();
        }
        syncMuteButton();
      });
    }

    if (dom.btnPause) {
      dom.btnPause.addEventListener('click', function () {
        if (global.NaiwaAudio) global.NaiwaAudio.playUiClick();
        if (state === 'playing') pauseGame();
        else if (state === 'paused') resumeGame();
      });
    }

    if (dom.btnResume) {
      dom.btnResume.addEventListener('click', function () {
        if (global.NaiwaAudio) global.NaiwaAudio.playUiClick();
        resumeGame();
      });
    }

    if (dom.btnPauseRestart) {
      dom.btnPauseRestart.addEventListener('click', function () {
        if (global.NaiwaAudio) global.NaiwaAudio.playUiClick();
        startNewRun();
      });
    }

    if (dom.btnRetry) {
      dom.btnRetry.addEventListener('click', function () {
        if (global.NaiwaAudio) global.NaiwaAudio.playUiClick();
        startNewRun();
      });
    }

    if (dom.btnResultMenu) {
      dom.btnResultMenu.addEventListener('click', function () {
        if (global.NaiwaAudio) global.NaiwaAudio.playUiClick();
        backToMenu();
      });
    }

    if (dom.btnLocalBoard) {
      dom.btnLocalBoard.addEventListener('click', function () {
        if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
          global.PlayroomStore.openModal('naiwa-trial');
        }
      });
    }

    // 快捷键 P / Esc 暂停或恢复（全屏/横屏切换瞬间忽略 Esc 防止误触发暂停）
    global.addEventListener('keydown', function (e) {
      if (e.code === 'Escape' && Date.now() < landscapeTransitionUntil) return;
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (state === 'playing') {
          e.preventDefault();
          pauseGame();
        } else if (state === 'paused') {
          e.preventDefault();
          resumeGame();
        }
      }
    });

    // 切后台自动暂停渲染与音频，防止后台偷跑与回来暴毙
    document.addEventListener('visibilitychange', function () {
      isPageHidden = !!document.hidden;
      if (isPageHidden) {
        if (state === 'playing') {
          pauseGame();
        }
        if (rafId) {
          global.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (global.NaiwaAudio && global.NaiwaAudio.suspend) {
          global.NaiwaAudio.suspend();
        }
      } else {
        lastFrameTs = 0;
        lastRenderTs = 0;
        accumulator = 0;
        if (global.NaiwaAudio && global.NaiwaAudio.resume) {
          global.NaiwaAudio.resume();
        }
        if (!rafId) {
          rafId = global.requestAnimationFrame(mainLoop);
        }
      }
    });
  }

  /* ========================================================================
     3. 震屏、顶部公告横幅与状态切换
     ======================================================================== */
  function addScreenShake(intensity) {
    cam.shake = Math.min(26, Math.max(cam.shake, intensity || 5));
  }

  function showAlert(badge, title, sub, styleType) {
    if (!dom.alertBanner) return;
    // 04:45~05:00 终极倒计时预警进行期间，普通低优先级公告不顶掉红色倒计时横幅
    if (finalCountdownActive && styleType !== 'final' && styleType !== 'rage' && styleType !== 'countdown' && styleType !== 'phase2_crimson') {
      return;
    }
    if (dom.alertBadge) dom.alertBadge.textContent = badge || 'WARNING';
    if (dom.alertTitle) dom.alertTitle.textContent = title || '';
    if (dom.alertSub) dom.alertSub.textContent = sub || '';

    dom.alertBanner.classList.remove('hidden', 'easter', 'rage', 'phase2-crimson', 'fake-win', 'glitch-crack');
    if (styleType === 'easter') dom.alertBanner.classList.add('easter');
    else if (styleType === 'fake_win') dom.alertBanner.classList.add('fake-win');
    else if (styleType === 'glitch_crack') dom.alertBanner.classList.add('glitch-crack');
    else if (styleType === 'phase2_crimson') dom.alertBanner.classList.add('phase2-crimson');
    else if (styleType === 'rage' || styleType === 'final' || styleType === 'countdown') dom.alertBanner.classList.add('rage');

    // 重新触发入场动画（倒计时逐秒刷新不重置整条入场动画，避免闪烁）
    if (styleType !== 'countdown') {
      void dom.alertBanner.offsetWidth;
    }
    alertTimer = styleType === 'countdown'
      ? 1.8
      : (styleType === 'fake_win' ? 10.5 : 2.5);
  }

  function hideAllModals() {
    if (dom.startModal) dom.startModal.classList.add('hidden');
    if (dom.pauseModal) dom.pauseModal.classList.add('hidden');
    if (dom.resultModal) dom.resultModal.classList.add('hidden');
  }

  function resetCameraToPlayer() {
    var p = global.NaiwaSkills && global.NaiwaSkills.getPlayer();
    var dims = global.NaiwaWorld ? global.NaiwaWorld.getDimensions() : { width: 6000, height: 6000 };
    if (!p) return;
    cam.x = clamp(p.x - viewW * 0.5, 0, Math.max(0, dims.width - viewW));
    cam.y = clamp(p.y - viewH * 0.5, 0, Math.max(0, dims.height - viewH));
    cam.shake = 0;
    cam.shakeX = 0;
    cam.shakeY = 0;
  }

  var shownPinkRelicKeys = {};
  var lastLeftHudFrameSig = '';

  function showRelicBadge(relic) {
    var row = dom.hudRelicBadges;
    if (!row || !relic) return;
    var isPink = !!(relic.pinkFrame || relic.doubled);
    var badge = document.createElement('span');
    badge.className = isPink ? 'relic-badge-pill relic-pink' : 'relic-badge-pill';
    badge.title = relic.toastText || relic.desc || relic.name || '';
    if (isPink) {
      badge.textContent = relic.badgeText || relic.toastText || '💗 全伤+32% / 冷却-16%';
    } else {
      badge.textContent = relic.badgeText || ((relic.icon || '✨') + ' ' + relic.name);
    }
    row.replaceChildren(badge);
    var rawDur = getComputedStyle(badge).animationDuration || '5.8s';
    var duration = Number(rawDur.replace('s', '')) * 1000;
    if (!isFinite(duration) || duration <= 0) duration = 5800;
    var cleanup = setTimeout(function () { badge.remove(); }, duration + 100);
    badge.addEventListener('animationend', function () {
      clearTimeout(cleanup);
      badge.remove();
    }, { once: true });
  }

  function syncLeftHudSkillFrames(player) {
    if (!player) return;
    var cfg = global.NaiwaConfig || {};
    var aMap = cfg.ACTIVE_SKILL_MAP || {};
    var S = global.NaiwaSkills;

    var actOrder = player.activeOrder || [];
    var pasOrder = player.passiveOrder || [];
    var relics = player.relics || [];

    var sigParts = ['A'];
    for (var ai = 0; ai < actOrder.length; ai++) {
      var aid = actOrder[ai];
      sigParts.push(aid + ':' + (player.activeSkills ? (player.activeSkills[aid] || 0) : 0));
    }
    sigParts.push('P');
    for (var pi = 0; pi < pasOrder.length; pi++) {
      var pid = pasOrder[pi];
      sigParts.push(pid + ':' + (player.passiveSkills ? (player.passiveSkills[pid] || 0) : 0));
    }
    sigParts.push('R');
    for (var ri = 0; ri < relics.length; ri++) {
      var rl = relics[ri];
      sigParts.push((rl.id || ri) + ':' + (rl.pinkFrame ? '1' : '0') + ':' + (rl.doubled ? '1' : '0'));
    }

    var activeRow = dom.hudActiveSkills || document.getElementById('hudActiveSkills');
    var passiveRow = dom.hudPassiveSkills || document.getElementById('hudPassiveSkills');
    var curActDomCount = activeRow ? activeRow.children.length : 0;
    var curPasDomCount = passiveRow ? passiveRow.children.length : 0;
    var sig = sigParts.join('|') + '#' + curActDomCount + ':' + curPasDomCount;

    // 即使签名相同，也确认一下关键槽位 class 未被 skills.js 重绘冲掉
    var needPatch = (sig !== lastLeftHudFrameSig);
    if (!needPatch && activeRow) {
      for (var c1 = 0; c1 < actOrder.length; c1++) {
        var cid1 = actOrder[c1];
        var cLv1 = (player.activeSkills && player.activeSkills[cid1]) || 0;
        var cDef1 = aMap[cid1];
        var cMax1 = (cDef1 && typeof cDef1.maxLevel === 'number' && cDef1.maxLevel <= 13) ? cDef1.maxLevel : 13;
        var isM1 = cLv1 >= cMax1 || !!(S && S.isSkillMaxed && S.isSkillMaxed(cid1, 'active'));
        var slotEl1 = activeRow.children[c1];
        if (isM1 && slotEl1 && !slotEl1.classList.contains('skill-slot-max')) {
          needPatch = true;
          break;
        }
      }
    }
    if (!needPatch && passiveRow) {
      for (var c2 = 0; c2 < pasOrder.length; c2++) {
        var cid2 = pasOrder[c2];
        var isM2 = S && S.isSkillMaxed(cid2, 'passive');
        var slotEl2 = passiveRow.children[c2];
        if (isM2 && slotEl2 && !slotEl2.classList.contains('skill-slot-max')) {
          needPatch = true;
          break;
        }
      }
      if (!needPatch) {
        var relicSlotsCheck = passiveRow.querySelectorAll('.skill-slot.relic');
        for (var cr = 0; cr < relics.length; cr++) {
          if ((relics[cr].pinkFrame || relics[cr].doubled) && relicSlotsCheck[cr] && !relicSlotsCheck[cr].classList.contains('relic-pink')) {
            needPatch = true;
            break;
          }
        }
      }
    }
    if (!needPatch) return;
    lastLeftHudFrameSig = sig;

    // 1) 同步左侧主动技能满级黄框（Lv.13 或配置 maxLevel）
    if (activeRow) {
      for (var i = 0; i < actOrder.length; i++) {
        var id = actOrder[i];
        var slot = activeRow.children[i];
        if (!slot || slot.classList.contains('empty')) continue;
        var def = aMap[id];
        var lv = (player.activeSkills && player.activeSkills[id]) || 0;
        var maxLv = (def && typeof def.maxLevel === 'number' && def.maxLevel <= 13) ? def.maxLevel : 13;
        var maxed = lv >= maxLv || !!(S && S.isSkillMaxed && S.isSkillMaxed(id, 'active'));
        slot.classList.toggle('skill-slot-max', maxed);
        slot.classList.toggle('maxed', maxed);
        if (maxed) {
          var tag = slot.querySelector('.skill-lv-tag');
          if (tag) tag.textContent = 'MAX';
        }
      }
    }

    // 2) 按各被动技能的等级上限同步左侧金框与盟友豆奶阵亡粉色框
    if (passiveRow) {
      var pasSlots = passiveRow.querySelectorAll('.skill-slot.passive');
      for (var j = 0; j < pasOrder.length; j++) {
        var pid2 = pasOrder[j];
        var pSlot = pasSlots[j];
        if (!pSlot) continue;
        var pMaxed = !!(S && S.isSkillMaxed(pid2, 'passive'));
        pSlot.classList.toggle('skill-slot-max', pMaxed);
        pSlot.classList.toggle('maxed', pMaxed);
        if (pMaxed) {
          var pTag = pSlot.querySelector('.skill-lv-tag');
          if (pTag) pTag.textContent = 'MAX';
        }
      }

      var relicSlots = passiveRow.querySelectorAll('.skill-slot.relic');
      for (var r = 0; r < relics.length; r++) {
        var rel = relics[r];
        var rSlot = relicSlots[r];
        var isPinkRelic = !!(rel && (rel.pinkFrame || rel.doubled));
        if (rSlot) {
          rSlot.classList.toggle('relic-pink', isPinkRelic);
          if (isPinkRelic) {
            rSlot.title = (rel.name || '豆奶圣杯') + '：' + (rel.toastText || rel.desc || '全伤+32% / 冷却-16%');
          }
        }
        if (isPinkRelic) {
          var pinkKey = (rel.id || 'relic_dounai') + '_pink';
          if (!shownPinkRelicKeys[pinkKey]) {
            shownPinkRelicKeys[pinkKey] = true;
            showRelicBadge(rel);
          }
        }
      }
    }
  }

  function startNewRun() {
    hideAllModals();
    shownPinkRelicKeys = {};
    lastLeftHudFrameSig = '';
    if (dom.hudRelicBadges) dom.hudRelicBadges.replaceChildren();
    if (global.NaiwaAudio) {
      if (global.NaiwaAudio.stopFinaleLaugh) global.NaiwaAudio.stopFinaleLaugh();
      if (global.NaiwaAudio.stopNaigeJi) global.NaiwaAudio.stopNaigeJi();
      if (global.NaiwaAudio.stopKangarooVoice) global.NaiwaAudio.stopKangarooVoice();
      if (global.NaiwaAudio.preloadNaigeJi) global.NaiwaAudio.preloadNaigeJi();
      if (global.NaiwaAudio.preloadKangarooVoice) global.NaiwaAudio.preloadKangarooVoice();
    }
    elapsedSec = 0;
    accumulator = 0;
    alertTimer = 0;
    redAlarmTimer = 0;
    finalCountdownActive = false;
    finalCountdownSec = 0;
    controlHintTimer = 7.5;
    hudSyncTimer = 0;

    if (dom.alertBanner) dom.alertBanner.classList.remove('glitch-crack', 'fake-win');
    if (dom.alertBanner) dom.alertBanner.classList.add('hidden');
    if (dom.victoryLaughStage) dom.victoryLaughStage.classList.add('hidden');
    if (dom.killedByBanner) dom.killedByBanner.classList.add('hidden');
    if (global.NaiwaSkills && global.NaiwaSkills.resetDeathCause) {
      global.NaiwaSkills.resetDeathCause();
    }
    if (dom.midBossBar) {
      dom.midBossBar.classList.add('hidden');
      dom.midBossBar.classList.remove('phase-2');
    }
    if (dom.finalBossBar) {
      dom.finalBossBar.classList.add('hidden');
      dom.finalBossBar.classList.remove('phase-2', 'phase-3');
    }
    if (dom.finalBossName) dom.finalBossName.textContent = '终极 Boss：大笑奶蛙';
    if (dom.triBrotherRow) dom.triBrotherRow.classList.add('hidden');
    if (dom.rageVignette) dom.rageVignette.classList.remove('active');
    if (dom.controlHint) dom.controlHint.classList.remove('hidden');

    if (global.NaiwaWorld) global.NaiwaWorld.reset();

    if (global.NaiwaSkills) {
      global.NaiwaSkills.reset({
        startingSkill: selectedStartWeapon,
        onLevelUpOpen: function () {
          if (state === 'playing') {
            state = 'levelup';
          }
        },
        onLevelUpClose: function () {
          if (state === 'levelup') {
            state = 'playing';
            lastFrameTs = performance.now();
          }
        },
        onDamageShake: addScreenShake
      });
      var freshPlayer = global.NaiwaSkills.getPlayer();
      if (freshPlayer) {
        freshPlayer.invertControlTimer = 0;
        freshPlayer.milkWebSlowTimer = 0;
        freshPlayer.rootTimer = 0;
        freshPlayer.rootImmunityTimer = 0;
        freshPlayer.mudSlowTimer = 0;
        freshPlayer.dragonSlowTimer = 0;
        freshPlayer.daishuSlowTimer = 0;
        freshPlayer.naichongPoisonSlowTimer = 0;
        freshPlayer.vortexPullX = 0;
        freshPlayer.vortexPullY = 0;
      }
    }

    if (global.NaiwaEnemies) {
      if (typeof global.NaiwaEnemies.resetAllNaishuRageStates === "function") {
        global.NaiwaEnemies.resetAllNaishuRageStates();
      }
      global.NaiwaEnemies.reset({
        onAlert: showAlert,
        onScreenShake: addScreenShake,
        onWaveChange: function (waveCfg) {
          if (dom.hudWaveLabel && waveCfg && waveCfg.label) {
            dom.hudWaveLabel.textContent = waveCfg.label;
          }
        },
        onFinalBossCountdown: function (remSec) {
          finalCountdownActive = true;
          finalCountdownSec = remSec;
          if (remSec <= 5) {
            addScreenShake(3.2);
          }
          showAlert(
            '⚠️ 倒计时 ' + remSec + 's',
            '⚠️ 终极 Boss「大笑奶蛙」将在 ' + remSec + ' 秒后降临！',
            '抓紧最后 ' + remSec + ' 秒收割经验、打破宝箱并补满状态，准备迎战！',
            'countdown'
          );
        },
        onFinalBossSpawn: function () {
          finalCountdownActive = false;
          finalCountdownSec = 0;
          if (dom.midBossBar) {
      dom.midBossBar.classList.add('hidden');
      dom.midBossBar.classList.remove('phase-2');
    }
    if (dom.finalBossBar) {
            dom.finalBossBar.classList.remove('hidden', 'phase-2', 'phase-3');
          }
          if (dom.finalBossPhaseBadge) {
            dom.finalBossPhaseBadge.className = 'boss-phase-badge phase-1';
            dom.finalBossPhaseBadge.textContent = '一阶段 · 十二生肖合击';
          }
        },
        onFinalBossPhase2: function () {
          if (dom.finalBossBar) dom.finalBossBar.classList.add('phase-2');
          if (dom.finalBossPhaseBadge) {
            dom.finalBossPhaseBadge.className = 'boss-phase-badge phase-2';
            dom.finalBossPhaseBadge.textContent = '二阶段 · 生肖列队狂笑';
          }
          if (dom.rageVignette) dom.rageVignette.classList.add('active');
        },
        onFakeDeathStart: function () {
          if (dom.finalBossBar) dom.finalBossBar.classList.add('hidden');
          if (dom.triBrotherRow) dom.triBrotherRow.classList.add('hidden');
          if (dom.rageVignette) dom.rageVignette.classList.remove('active');
          showAlert('🎉 假胜利？！', '🎉 试炼通关？！', '所有危险已清空，趁机拾取战场血包与经验庆祝吧！', 'fake_win');
        },
        onFakeDeathGlitch: function () {
          addScreenShake(8);
          showAlert('⚠️ GLITCH', '⚠️ 通关……才怪！！', '地面开始震裂，倒地的大笑奶蛙手指抽动起来了！', 'glitch_crack');
        },
        onTrueReviveStance: function () {
          if (dom.finalBossBar) {
            dom.finalBossBar.classList.remove('hidden', 'phase-2');
            dom.finalBossBar.classList.add('phase-3');
          }
          if (dom.finalBossName) dom.finalBossName.textContent = '完全体·大笑奶蛙';
          if (dom.finalBossPhaseBadge) {
            dom.finalBossPhaseBadge.className = 'boss-phase-badge phase-2';
            dom.finalBossPhaseBadge.textContent = '完全体 · 招架起手';
          }
          showAlert('🔥 真·最终战', '🔥 笑了十秒够了吧？完全体「大笑奶蛙」参上！', '左右武术招架蓄势中，全状态补满迎战！', 'phase2_crimson');
        },
        onTrueBattleStart: function () {
          if (dom.finalBossPhaseBadge) {
            dom.finalBossPhaseBadge.className = 'boss-phase-badge phase-2';
            dom.finalBossPhaseBadge.textContent = '完全体 · 狂暴音波';
          }
          if (dom.triBrotherRow) dom.triBrotherRow.classList.remove('hidden');
          if (dom.rageVignette) dom.rageVignette.classList.add('active');
          showAlert('⚡ 三兄弟总攻', '🐂 牛来 & 🦘 袋鼠从屏幕外压境进场！', '击败大笑奶蛙三兄弟全部成员才算真正通关！', 'rage');
        },
        onTriBrothersCleared: function () {
          if (dom.finalBossBar) dom.finalBossBar.classList.add('hidden');
          if (dom.triBrotherRow) dom.triBrotherRow.classList.add('hidden');
          if (dom.rageVignette) dom.rageVignette.classList.remove('active');
        },
        onNaichongCrack: function () {
          addScreenShake(10);
        },
        onNaichongEmergeStart: function () {
          if (dom.midBossBar) dom.midBossBar.classList.add('hidden');
          if (dom.triBrotherRow) dom.triBrotherRow.classList.add('hidden');
          if (dom.finalBossBar) {
            dom.finalBossBar.classList.remove('hidden', 'phase-2');
            dom.finalBossBar.classList.add('phase-3');
          }
          if (dom.finalBossName) dom.finalBossName.textContent = '🐛 禁忌终极 Boss：奶虫';
          if (dom.rageVignette) dom.rageVignette.classList.add('active');
          addScreenShake(16);
        },
        onNaichongBattleStart: function () {
          if (dom.finalBossBar) {
            dom.finalBossBar.classList.remove('hidden', 'phase-2');
            dom.finalBossBar.classList.add('phase-3');
          }
          if (dom.triBrotherRow) dom.triBrotherRow.classList.add('hidden');
          if (dom.rageVignette) dom.rageVignette.classList.add('active');
          addScreenShake(18);
        },
        onNaichongFrenzy: function () {
          if (dom.finalBossName) dom.finalBossName.textContent = '🐛 禁忌狂乱：奶虫';
          addScreenShake(16);
        },
        onNaichongDefeated: function (boss) {
          finishRun(true, { trueEnding: true, naichongDefeated: true });
        },
        onMidBossSpawn: function () {
          if (dom.midBossBar) {
            dom.midBossBar.classList.remove('hidden', 'phase-2');
          }
          if (dom.midBossPhaseBadge) {
            dom.midBossPhaseBadge.className = 'boss-phase-badge phase-1';
            dom.midBossPhaseBadge.textContent = '一阶段 · 粘土胖鸽';
          }
        },
        onMidBossPhase2: function () {
          if (dom.midBossBar) dom.midBossBar.classList.add('phase-2');
          if (dom.midBossPhaseBadge) {
            dom.midBossPhaseBadge.className = 'boss-phase-badge phase-2';
            dom.midBossPhaseBadge.textContent = '二阶段 · 圣翼觉醒';
          }
        },
        onMidBossDefeated: function (boss) {
          if (dom.midBossBar) dom.midBossBar.classList.add('hidden');
          showRelicBadge(boss.cfg.relic);
        },
        onEasterBossKilled: function (boss, relicOverride) {
          var rel = relicOverride || (boss && boss.cfg && boss.cfg.relic);
          if (rel && rel.id && global.NaiwaSkills && global.NaiwaSkills.getPlayer) {
            var curP = global.NaiwaSkills.getPlayer();
            if (curP && curP.relics) {
              for (var ri = 0; ri < curP.relics.length; ri++) {
                if (curP.relics[ri].id === rel.id) {
                  rel = curP.relics[ri];
                  break;
                }
              }
            }
          }
          if (rel) {
            if (rel.pinkFrame || rel.doubled) {
              shownPinkRelicKeys[(rel.id || 'relic_dounai') + '_pink'] = true;
            }
            showRelicBadge(rel);
          }
        },
        onAllyDounaiDefeated: function (relic) {
          if (relic) {
            shownPinkRelicKeys[(relic.id || 'relic_dounai') + '_pink'] = true;
            showRelicBadge(relic);
          }
        },
        onRelicGranted: function (relic) {
          if (relic) {
            if (relic.pinkFrame || relic.doubled) {
              shownPinkRelicKeys[(relic.id || 'relic_dounai') + '_pink'] = true;
            }
            showRelicBadge(relic);
          }
        },
        onEarlyProvocation: function (boss, summonedZodiacCount, enragedEasterCount) {
          finalCountdownActive = false;
          finalCountdownSec = 0;
          redAlarmTimer = 3.6;
          addScreenShake(26);
          if (dom.rageVignette) dom.rageVignette.classList.add('active');
          if (dom.midBossBar) {
      dom.midBossBar.classList.add('hidden');
      dom.midBossBar.classList.remove('phase-2');
    }
    if (dom.finalBossBar) {
            dom.finalBossBar.classList.remove('hidden', 'phase-2', 'phase-3');
          }
          if (dom.finalBossPhaseBadge) {
            dom.finalBossPhaseBadge.className = 'boss-phase-badge phase-1';
            dom.finalBossPhaseBadge.textContent = '提前踢馆 · 暴走迎战';
          }
          showAlert(
            '⚠️ 禁地暴走',
            '提前惊醒大笑奶蛙！全图 Boss 总攻！',
            '剩余 ' + summonedZodiacCount + ' 位生肖 Boss 瞬间围攻，' +
            (enragedEasterCount > 0 ? enragedEasterCount + ' 位彩蛋 Boss 强制敌对追杀！' : '全图进入生死速通决战！'),
            'rage'
          );
        },
        onFinalBossDefeated: function (boss, opts) {
          finishRun(true, opts);
        }
      });
    }

    resetCameraToPlayer();
    state = 'playing';
    syncHud(true);

    // 提示本局开局随机/自选的唯一美食武器
    if (global.NaiwaSkills && global.NaiwaConfig) {
      var stP = global.NaiwaSkills.getPlayer();
      var stId = stP && stP.startingSkillId;
      var stDef = stId && global.NaiwaConfig.ACTIVE_SKILL_MAP && global.NaiwaConfig.ACTIVE_SKILL_MAP[stId];
      if (stDef) {
        showAlert(
          stP.startingWasRandom ? '🎲 随机开局' : '🎁 初始武器',
          '获得初始武器：' + (stDef.icon || '') + ' ' + stDef.name + ' (LV.1)',
          stDef.shortDesc || stDef.shortTag || '全自动释放，拾取经验球自由升级最高 Lv.13！',
          'easter'
        );
      }
    }
  }

  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    if (global.NaiwaSkills) global.NaiwaSkills.resetJoystick();
    if (global.NaiwaAudio && global.NaiwaAudio.pauseFinaleLaugh) {
      global.NaiwaAudio.pauseFinaleLaugh();
    }
    if (global.NaiwaAudio && global.NaiwaAudio.stopNaigeJi) {
      global.NaiwaAudio.stopNaigeJi();
    }
    if (global.NaiwaAudio && global.NaiwaAudio.stopKangarooVoice) {
      global.NaiwaAudio.stopKangarooVoice();
    }

    var eStats = global.NaiwaEnemies ? global.NaiwaEnemies.getStats() : { kills: 0 };
    if (dom.pauseTimeVal) dom.pauseTimeVal.textContent = formatTime(elapsedSec);
    if (dom.pauseKillsVal) dom.pauseKillsVal.textContent = String(eStats.kills);

    if (dom.pauseBuildSummary && global.NaiwaSkills) {
      var p = global.NaiwaSkills.getPlayer();
      var tags = global.NaiwaSkills.getBuildTagsHtml();
      dom.pauseBuildSummary.innerHTML =
        '<div>当前等级：<strong>LV.' + (p ? p.level : 1) + '</strong> · 伤害倍率：<strong>' +
        Math.round((p ? p.damageMult : 1) * 100) + '%</strong> · 暴击率：<strong>' +
        Math.round((p ? p.critChance : 0.08) * 100) + '%</strong></div>' +
        '<div class="build-tags-wrap">' + (tags || '<span class="build-tag">暂无额外强化</span>') + '</div>';
    }

    if (dom.pauseModal) dom.pauseModal.classList.remove('hidden');
  }

  function resumeGame() {
    if (state !== 'paused') return;
    if (dom.pauseModal) dom.pauseModal.classList.add('hidden');
    state = 'playing';
    lastFrameTs = performance.now();
    if (global.NaiwaAudio && global.NaiwaAudio.resumeFinaleLaugh) {
      global.NaiwaAudio.resumeFinaleLaugh();
    }
  }

  function backToMenu() {
    hideAllModals();
    shownPinkRelicKeys = {};
    lastLeftHudFrameSig = '';
    if (dom.hudRelicBadges) dom.hudRelicBadges.replaceChildren();
    state = 'menu';
    if (global.NaiwaAudio && global.NaiwaAudio.stopFinaleLaugh) {
      global.NaiwaAudio.stopFinaleLaugh();
    }
    if (global.NaiwaAudio && global.NaiwaAudio.stopNaigeJi) {
      global.NaiwaAudio.stopNaigeJi();
    }
    if (global.NaiwaAudio && global.NaiwaAudio.stopKangarooVoice) {
      global.NaiwaAudio.stopKangarooVoice();
    }
    if (dom.midBossBar) dom.midBossBar.classList.add('hidden');
    if (dom.triBrotherRow) dom.triBrotherRow.classList.add('hidden');
    if (dom.alertBanner) dom.alertBanner.classList.remove('glitch-crack', 'fake-win');
    var curP = global.NaiwaSkills ? global.NaiwaSkills.getPlayer() : null;
    if (curP) {
      curP.victoryLaugh = false;
      curP.fakeCelebrateTimer = 0;
    }
    if (dom.victoryLaughStage) dom.victoryLaughStage.classList.add('hidden');
    if (dom.killedByBanner) dom.killedByBanner.classList.add('hidden');
    if (global.NaiwaSkills && global.NaiwaSkills.resetDeathCause) {
      global.NaiwaSkills.resetDeathCause();
    }
    if (dom.rageVignette) dom.rageVignette.classList.remove('active');
    if (dom.controlHint) dom.controlHint.classList.add('hidden');
    if (minimapCanvas && minimapCtx) {
      minimapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      minimapCtx.clearRect(0, 0, minimapCanvas.width / dpr, minimapCanvas.height / dpr);
    }
    refreshStartRecordsUI();
    if (dom.startModal) dom.startModal.classList.remove('hidden');
  }

  function finishRun(isVictory, opts) {
    if (state === 'gameover' || state === 'victory') return;
    var eStats = global.NaiwaEnemies ? global.NaiwaEnemies.getStats() : {
      kills: 0, zodiacDefeated: 0, easterDefeated: 0
    };
    var triCleared = !!(eStats.triBrothersCleared || eStats.trueEndingAchieved);
    var isNaichongDefeated = !!(isVictory && ((opts && opts.naichongDefeated) || eStats.naichongDefeated));
    var isHonorableNaichongLoss = !!(!isVictory && triCleared);
    var effectiveVictory = !!(isVictory || isHonorableNaichongLoss);
    var isTrueEnding = !!(effectiveVictory && ((opts && opts.trueEnding) || triCleared || isNaichongDefeated));

    state = effectiveVictory ? 'victory' : 'gameover';
    if (global.NaiwaSkills) global.NaiwaSkills.resetJoystick();
    if (dom.rageVignette) dom.rageVignette.classList.remove('active');
    if (dom.controlHint) dom.controlHint.classList.add('hidden');
    if (dom.triBrotherRow) dom.triBrotherRow.classList.add('hidden');
    if (dom.alertBanner) dom.alertBanner.classList.remove('glitch-crack', 'fake-win');

    var p = global.NaiwaSkills ? global.NaiwaSkills.getPlayer() : null;
    if (p) {
      p.fakeCelebrateTimer = 0;
      p.milkWebSlowTimer = 0;
      p.rootTimer = 0;
      p.rootImmunityTimer = 0;
      p.mudSlowTimer = 0;
      p.dragonSlowTimer = 0;
      p.daishuSlowTimer = 0;
      p.naichongPoisonSlowTimer = 0;
      p.vortexPullX = 0;
      p.vortexPullY = 0;
    }
    if (global.NaiwaAudio && global.NaiwaAudio.stopNaigeJi) {
      global.NaiwaAudio.stopNaigeJi();
    }
    if (global.NaiwaAudio && global.NaiwaAudio.stopKangarooVoice) {
      global.NaiwaAudio.stopKangarooVoice();
    }
    if (dom.midBossBar) dom.midBossBar.classList.add('hidden');
    if (dom.finalBossBar) dom.finalBossBar.classList.add('hidden');
    if (effectiveVictory) {
      if (p) p.victoryLaugh = true;
      if (dom.victoryLaughStage) dom.victoryLaughStage.classList.remove('hidden');
      if (global.NaiwaAudio && global.NaiwaAudio.playFinaleLaugh) {
        if (!global.NaiwaAudio.isFinaleLaughPlaying || !global.NaiwaAudio.isFinaleLaughPlaying()) {
          global.NaiwaAudio.playFinaleLaugh({ loop: true });
        }
      }
    } else {
      if (p) p.victoryLaugh = false;
      if (dom.victoryLaughStage) dom.victoryLaughStage.classList.add('hidden');
      if (global.NaiwaAudio && global.NaiwaAudio.stopFinaleLaugh) {
        global.NaiwaAudio.stopFinaleLaugh();
      }
    }

    // 更新历史记录（死于奶虫但已击败三兄弟，仍计入通关纪录）
    var secInt = Math.floor(elapsedSec);
    if (secInt > records.bestTime) records.bestTime = secInt;
    if (eStats.kills > records.bestKills) records.bestKills = eStats.kills;
    if (effectiveVictory) records.clears += 1;
    saveRecords();
    refreshStartRecordsUI();

    if (global.NaiwaAudio && global.NaiwaAudio.playResult) {
      global.NaiwaAudio.playResult(effectiveVictory);
    }

    // 对接全站排行榜存储（分数 = 生存秒数 + 击杀 + 生肖/彩蛋 + 通关/三兄弟/弑神奖励）
    var scoreVal = secInt * 10 + eStats.kills * 2 + eStats.zodiacDefeated * 300 + eStats.easterDefeated * 500 + (effectiveVictory ? 5000 : 0) + (isTrueEnding ? 8000 : 0) + (isNaichongDefeated ? 20000 : 0);
    var uidText = '------------';
    var rankText = '未上榜';
    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      try {
        var submitMeta = {
          kills: eStats.kills,
          timeSec: secInt,
          victory: effectiveVictory
        };
        if (isNaichongDefeated) {
          submitMeta.trueEnding = true;
          submitMeta.naichongDefeated = true;
          submitMeta.badge = '🐛弑神';
        } else if (isTrueEnding) {
          submitMeta.trueEnding = true;
          submitMeta.badge = '👑真结局';
        }
        var res = global.PlayroomStore.submitScore('naiwa-trial', scoreVal, submitMeta);
        if (res && res.uid) uidText = res.uid;
        if (res && res.rank > 0) rankText = '第 ' + res.rank + ' 名 (' + scoreVal + '分)';
        else rankText = scoreVal + ' 分';
      } catch (e) {}
    } else {
      rankText = scoreVal + ' 分';
    }

    if (dom.resultBadge) {
      dom.resultBadge.className = 'brand-badge ' + (effectiveVictory ? 'win-badge' : 'over-badge');
      dom.resultBadge.textContent = isNaichongDefeated
        ? '🐛 弑神全通 · GODSLAYER'
        : (isHonorableNaichongLoss
          ? '👑 荣耀通关 · 三兄弟制霸（止步禁忌奶虫）'
          : (isTrueEnding
            ? '👑 真结局通关 · TRUE ENDING'
            : (effectiveVictory ? 'TRIAL CLEARED · 试炼通关' : 'TRIAL FAILED · 试炼失败')));
    }
    if (dom.resultTitle) {
      dom.resultTitle.textContent = isNaichongDefeated
        ? '🐛 弑神全通'
        : (isHonorableNaichongLoss
          ? '👑 三兄弟制霸（止步禁忌奶虫）'
          : (isTrueEnding
            ? '🏆 终极彩蛋制霸 · 击败大笑奶蛙三兄弟！'
            : (effectiveVictory ? '大笑奶蛙被你打服啦！' : '火柴人倒下了！')));
    }
    if (dom.resultSub) {
      dom.resultSub.textContent = isNaichongDefeated
        ? '不可思议的奇迹！你横扫三兄弟并正面击溃了从东北巨洞破土而出的超巨型多节禁忌存在「奶虫」，独占【🐛弑神】至高荣誉！'
        : (isHonorableNaichongLoss
          ? '你已完美击败完全体大笑奶蛙与「牛来」「袋鼠」三兄弟并直面禁忌隐藏 Boss「奶虫」，三兄弟通关成绩与排行榜荣誉完整保留！'
          : (isTrueEnding
            ? '你识破了奶蛙十秒诈死陷阱，硬刚完全体狂暴音波与「牛来」「袋鼠」三兄弟合围，成就传奇真结局！'
            : (effectiveVictory
              ? (eStats.earlyProvoked
                  ? '你在 ' + formatTime(elapsedSec) + ' 提前踢馆硬刚全图暴走并击溃了双阶段大笑奶蛙，堪称绝世猛蛙！'
                  : '你撑过了十二生肖奶黄围猎并击溃了双阶段狂暴大笑奶蛙，堪称草地传说！')
              : '大笑奶蛙正在屏幕外拍着肚皮狂笑，调整技能构筑与彩蛋路线再来复仇！')));
    }

    if (dom.killedByBanner) {
      if (effectiveVictory) {
        dom.killedByBanner.classList.add('hidden');
      } else {
        var killerLine = (global.NaiwaSkills && global.NaiwaSkills.formatKillerText)
          ? global.NaiwaSkills.formatKillerText()
          : '被【战场流弹】击败';
        if (dom.killedByText) {
          dom.killedByText.textContent = killerLine;
        } else {
          dom.killedByBanner.textContent = killerLine;
        }
        dom.killedByBanner.classList.remove('hidden');
      }
    }

    if (dom.finalTimeVal) dom.finalTimeVal.textContent = formatTime(elapsedSec);
    if (dom.finalLevelVal) dom.finalLevelVal.textContent = 'LV.' + (p ? p.level : 1);
    if (dom.finalKillsVal) dom.finalKillsVal.textContent = String(eStats.kills);
    if (dom.finalZodiacVal) dom.finalZodiacVal.textContent = eStats.zodiacDefeated + ' / 12';
    if (dom.finalEasterVal) dom.finalEasterVal.textContent = eStats.easterDefeated + ' / 5';
    if (dom.finalBestTimeVal) dom.finalBestTimeVal.textContent = formatTime(records.bestTime);
    if (dom.finalUidVal) dom.finalUidVal.textContent = uidText;
    if (dom.finalRankVal) dom.finalRankVal.textContent = rankText;
    if (dom.resultBuildTags && global.NaiwaSkills) {
      dom.resultBuildTags.innerHTML = global.NaiwaSkills.getBuildTagsHtml();
    }

    if (dom.resultModal) dom.resultModal.classList.remove('hidden');
  }

  /* ========================================================================
     4. 固定步长逻辑更新（60Hz）
     ======================================================================== */
  function stepSimulation(dt) {
    elapsedSec += dt;
    visualTime += dt;

    var S = global.NaiwaSkills;
    var W = global.NaiwaWorld;
    var E = global.NaiwaEnemies;
    var player = S ? S.getPlayer() : null;
    if (!player) return;

    var viewRect = { x: cam.x, y: cam.y, w: viewW, h: viewH };
    var allEnemies = E ? E.getAllEnemies() : [];
    var activeChests = (W && W.getActiveChests) ? W.getActiveChests() : [];
    var skillTargets = activeChests.length > 0 ? allEnemies.concat(activeChests) : allEnemies;

    // 1) 更新主角移动与自动技能
    var cfg = global.NaiwaConfig;
    var web = cfg.NAICHONG.skills.milk_web;
    var rooted = player.rootTimer > 0;
    var slowFactor = 1;
    if (player.milkWebSlowTimer > 0) slowFactor = web.slowFactor;
    if (player.mudSlowTimer > 0) slowFactor = Math.min(slowFactor, cfg.BROTHER_BOSSES.niulai.mudSlowFactor);
    if (player.dragonSlowTimer > 0) {
      var dragon = cfg.ZODIAC_BOSSES.find(function (boss) { return boss.id === 'dragon'; });
      slowFactor = Math.min(slowFactor, dragon.breath.slowFactor);
    }
    if (player.daishuSlowTimer > 0) slowFactor = Math.min(slowFactor, cfg.BROTHER_BOSSES.daishu.slowFactor);
    if (player.naichongPoisonSlowTimer > 0) slowFactor = Math.min(slowFactor, 0.60);

    S.update(dt, skillTargets, viewRect, elapsedSec, {
      rooted: rooted,
      invertMovement: player.invertControlTimer > 0,
      slowFactor: slowFactor,
      onDamageEnemy: function (enemy, dmg, isCrit, kbX, kbY, slowRatio, srcX, srcY, dmgOpts) {
        if (enemy && enemy.isChest) {
          if (W && W.damageChest) W.damageChest(enemy, dmg, isCrit, elapsedSec);
          return;
        }
        if (E) E.damageEnemy(enemy, dmg, isCrit, kbX, kbY, slowRatio, elapsedSec, srcX, srcY, dmgOpts);
      }
    });

    player.invertControlTimer = Math.max(0, (player.invertControlTimer || 0) - dt);
    player.milkWebSlowTimer = Math.max(0, (player.milkWebSlowTimer || 0) - dt);
    player.mudSlowTimer = Math.max(0, (player.mudSlowTimer || 0) - dt);
    player.dragonSlowTimer = Math.max(0, (player.dragonSlowTimer || 0) - dt);
    player.daishuSlowTimer = Math.max(0, (player.daishuSlowTimer || 0) - dt);
    player.naichongPoisonSlowTimer = Math.max(0, (player.naichongPoisonSlowTimer || 0) - dt);
    player.rootImmunityTimer = Math.max(0, (player.rootImmunityTimer || 0) - dt);
    // 2) 更新敌人与场地技能
    if (E) E.update(dt, elapsedSec, player, viewRect);

    if (rooted) {
      player.rootTimer = Math.max(0, player.rootTimer - dt);
      if (player.rootTimer <= 1e-9) {
        player.rootTimer = 0;
        player.rootImmunityTimer = Math.max(player.rootImmunityTimer, web.rootImmunity);
      }
    }

    // 2.5) 禁锢时丢弃外力，防止解禁后积累的推拉突然生效
    if (rooted || player.rootTimer > 0) {
      player.vx = 0;
      player.vy = 0;
      player.isMoving = false;
    } else if (player.vortexPullX || player.vortexPullY) {
      var pxVel = player.vortexPullX || 0;
      var pyVel = player.vortexPullY || 0;
      var pullMag = Math.hypot(pxVel, pyVel);
      var pullScale = Math.min(1, 360 / pullMag);
      player.x += pxVel * pullScale * dt;
      player.y += pyVel * pullScale * dt;
      if (W && W.resolveObstacleCollision) W.resolveObstacleCollision(player, player.radius);
    }
    player.vortexPullX = 0;
    player.vortexPullY = 0;

    // 3) 更新世界高草丛再生、固定宝箱阶段刷新、掉落物拾取、粒子与飘字对象池
    if (W) {
      W.update(dt, player, elapsedSec, {
        onCollectExp: function (val) {
          if (S) S.gainExp(val);
        },
        onCollectHeart: function (heal) {
          if (S) S.healPlayer(heal);
        },
        onCollectBomb: function (bossDamage) {
          if (E) E.triggerClearBomb(bossDamage, player.x, player.y, elapsedSec);
        },
        onCollectRelic: function (relic) {
          if (S) {
            S.applyRelic(relic, function (bombDmg) {
              if (E) E.triggerClearBomb(bombDmg, player.x, player.y, elapsedSec);
            });
          }
          if (relic) {
            showAlert('神装激活', '装备【' + relic.name + '】！', relic.desc, 'easter');
          }
        },
        onChestTierChange: function (tierCfg) {
          if (tierCfg && tierCfg.name && !finalCountdownActive) {
            showAlert('宝箱升级', tierCfg.name + ' 已现身地图！', '打破可爆出海量经验球与高回血急救血包，小地图已标出位置！', 'easter');
          }
        }
      });
    }

    if (redAlarmTimer > 0) {
      redAlarmTimer = Math.max(0, redAlarmTimer - dt);
    }

    // 4) 摄像机平滑跟随 + 震屏衰减
    var dims = W ? W.getDimensions() : { width: 6000, height: 6000 };
    var targetCamX = clamp(player.x - viewW * 0.5, 0, Math.max(0, dims.width - viewW));
    var targetCamY = clamp(player.y - viewH * 0.5, 0, Math.max(0, dims.height - viewH));
    var followLerp = 1 - Math.exp(-10 * dt);
    cam.x += (targetCamX - cam.x) * followLerp;
    cam.y += (targetCamY - cam.y) * followLerp;

    if (cam.shake > 0.1) {
      cam.shakeX = (Math.random() * 2 - 1) * cam.shake;
      cam.shakeY = (Math.random() * 2 - 1) * cam.shake;
      cam.shake *= Math.pow(0.015, dt);
    } else {
      cam.shake = 0;
      cam.shakeX = 0;
      cam.shakeY = 0;
    }

    // 5) 公告与控制提示倒计时
    if (alertTimer > 0) {
      alertTimer -= dt;
      if (alertTimer <= 0 && dom.alertBanner) {
        dom.alertBanner.classList.add('hidden');
      }
    }
    if (controlHintTimer > 0) {
      controlHintTimer -= dt;
      if (controlHintTimer <= 0 && dom.controlHint) {
        dom.controlHint.classList.add('hidden');
      }
    }

    // 6) 检测主角阵亡
    if (player.dead) {
      finishRun(false);
    }

    // 7) 节流刷新 DOM HUD（每 0.08s 同步一次，流畅零卡顿）
    hudSyncTimer += dt;
    if (hudSyncTimer >= 0.08) {
      hudSyncTimer = 0;
      syncHud(false);
    }
  }

  /* ========================================================================
     5. HUD 状态实时同步
     ======================================================================== */
  function syncHud(forceWave) {
    var S = global.NaiwaSkills;
    var E = global.NaiwaEnemies;
    var player = S ? S.getPlayer() : null;
    if (!player) return;

    // 计时器与波次文案
    if (dom.hudTimer) dom.hudTimer.textContent = formatTime(elapsedSec);
    if (forceWave && dom.hudWaveLabel && E) {
      var w = E.getCurrentWave(elapsedSec);
      if (w && w.label) dom.hudWaveLabel.textContent = w.label;
    }

    // 经验条
    var expPct = clamp((player.exp / Math.max(1, player.expToNext)) * 100, 0, 100);
    if (dom.hudExpFill) dom.hudExpFill.style.width = expPct.toFixed(1) + '%';
    if (dom.hudExpText) {
      dom.hudExpText.textContent = 'LV.' + player.level + ' · ' + Math.floor(player.exp) + ' / ' + Math.ceil(player.expToNext);
    }
    if (dom.hudLevelBadge) dom.hudLevelBadge.textContent = 'LV.' + player.level;

    // 玩家血条
    var hpPct = clamp((player.hp / Math.max(1, player.maxHp)) * 100, 0, 100);
    if (dom.hudHpText) dom.hudHpText.textContent = Math.ceil(player.hp) + ' / ' + player.maxHp;
    if (dom.hudHpFill) {
      dom.hudHpFill.style.width = hpPct.toFixed(1) + '%';
      dom.hudHpFill.classList.toggle('warn', hpPct <= 50 && hpPct > 25);
      dom.hudHpFill.classList.toggle('danger', hpPct <= 25);
    }
    if (dom.hudHpDelayed) dom.hudHpDelayed.style.width = hpPct.toFixed(1) + '%';

    // 同步左侧满级金框与盟友豆奶阵亡粉色框
    syncLeftHudSkillFrames(player);

    // 击杀与生肖击败统计
    var eStats = E ? E.getStats() : { kills: 0, zodiacDefeated: 0 };
    if (dom.hudKills) dom.hudKills.textContent = String(eStats.kills);
    if (dom.hudZodiacDefeated) dom.hudZodiacDefeated.textContent = eStats.zodiacDefeated + '/12';

    // 中期大 Boss「奶鸽」专属独立血条
    var mBoss = E && E.getMidBoss ? E.getMidBoss() : null;
    if (mBoss && dom.midBossBar) {
      dom.midBossBar.classList.remove('hidden');
      dom.midBossBar.classList.toggle('phase-2', (mBoss.phase || 1) >= 2);
      var mPct = clamp((mBoss.hp / Math.max(1, mBoss.maxHp)) * 100, 0, 100);
      if (dom.midBossHpFill) dom.midBossHpFill.style.width = mPct.toFixed(1) + '%';
      if (dom.midBossHpDelayed) dom.midBossHpDelayed.style.width = mPct.toFixed(1) + '%';
      if (dom.midBossHpText) dom.midBossHpText.textContent = Math.ceil(mPct) + '%';
      if (dom.midBossMeta && E.getMidBossMetaCounts) {
        var cnts = E.getMidBossMetaCounts();
        dom.midBossMeta.textContent = '🥚 场中奶蛋 ' + cnts.eggs + ' · 🐥 篮球鸡仔 ' + cnts.chicks;
      }
    } else if (dom.midBossBar && !mBoss) {
      dom.midBossBar.classList.add('hidden');
    }

    // 终极 Boss 双阶段大血条 + 真·完全体三联紧凑副血条 + 隐藏禁忌 Boss「奶虫」无框血条
    var fBoss = E ? E.getFinalBoss() : null;
    var ncBoss = (E && typeof E.getNaichong === 'function') ? E.getNaichong() : null;
    var tfState = E && E.getTrueFightState ? E.getTrueFightState() : null;
    var isFakeDeath = !!(tfState && tfState.state === 'fake_death');
    var isTrueBattleHud = !!(tfState && (tfState.state === 'true_battle' || tfState.state === 'revive_stance'));

    if (ncBoss && !ncBoss.dead && dom.finalBossBar) {
      if (global.NaiwaRenderer && typeof global.NaiwaRenderer.syncNaichongBossBar === 'function') {
        global.NaiwaRenderer.syncNaichongBossBar(ncBoss);
      } else {
        dom.finalBossBar.classList.remove('hidden', 'phase-2');
        dom.finalBossBar.classList.add('phase-3');
        if (dom.triBrotherRow) dom.triBrotherRow.classList.add('hidden');
        var ncPct = clamp((ncBoss.hp / Math.max(1, ncBoss.maxHp)) * 100, 0, 100);
        if (dom.finalBossHpFill) dom.finalBossHpFill.style.width = ncPct.toFixed(1) + '%';
        if (dom.finalBossHpDelayed) dom.finalBossHpDelayed.style.width = ncPct.toFixed(1) + '%';
        if (dom.finalBossHpText) dom.finalBossHpText.textContent = Math.ceil(ncPct) + '%';
      }
    } else if ((fBoss || isTrueBattleHud) && !isFakeDeath && dom.finalBossBar) {
      dom.finalBossBar.classList.remove('hidden');
      dom.finalBossBar.classList.toggle('phase-3', isTrueBattleHud);
      var fPct = fBoss ? clamp((fBoss.hp / Math.max(1, fBoss.maxHp)) * 100, 0, 100) : 0;
      if (dom.finalBossHpFill) dom.finalBossHpFill.style.width = fPct.toFixed(1) + '%';
      if (dom.finalBossHpDelayed) dom.finalBossHpDelayed.style.width = fPct.toFixed(1) + '%';
      if (dom.finalBossHpText) dom.finalBossHpText.textContent = fBoss ? (Math.ceil(fPct) + '%') : '已击败';

      if (dom.finalBossRageWrap && dom.finalBossRageFill && dom.finalBossRageLabel) {
        if (isTrueBattleHud) {
          dom.finalBossRageWrap.classList.remove('locked');
          dom.finalBossRageWrap.classList.add('crazy');
          dom.finalBossRageFill.style.width = '100%';
          dom.finalBossRageLabel.textContent = fBoss ? '😂 狂暴音波常驻' : '👑 兄弟残局收割';
        } else if (fBoss) {
          var locked = fBoss.phase < 2;
          var crazyActive = !locked && (fBoss.crazyLaughTimer || 0) > 0;
          dom.finalBossRageWrap.classList.toggle('locked', locked);
          dom.finalBossRageWrap.classList.toggle('crazy', crazyActive);
          var ragePct = locked ? 0 : clamp(fBoss.rage || 0, 0, 100);
          dom.finalBossRageFill.style.width = ragePct.toFixed(1) + '%';
          if (locked) {
            dom.finalBossRageLabel.textContent = '🔒 50%解锁狂笑';
          } else if (crazyActive) {
            dom.finalBossRageLabel.textContent = '😂 疯狂大笑 ' + fBoss.crazyLaughTimer.toFixed(1) + 's';
          } else {
            dom.finalBossRageLabel.textContent = '🔥 怒气 ' + Math.floor(ragePct) + '%';
          }
        }
      }

      if (dom.triBrotherRow && E && E.getBrotherBosses) {
        var bros = E.getBrotherBosses();
        var showBros = tfState && tfState.state === 'true_battle' && (bros.niulai || bros.daishu);
        dom.triBrotherRow.classList.toggle('hidden', !showBros);
        if (showBros) {
          var syncBro = function (bro, barEl, fillEl, txtEl, frEl) {
            if (!barEl) return;
            var alive = !!(bro && !bro.dead);
            var bp = alive ? clamp((bro.hp / Math.max(1, bro.maxHp)) * 100, 0, 100) : 0;
            barEl.classList.toggle('defeated', !alive);
            if (fillEl) fillEl.style.width = bp.toFixed(1) + '%';
            if (txtEl) txtEl.textContent = alive ? (Math.ceil(bp) + '%') : '已击败';
            if (frEl) frEl.classList.toggle('hidden', !(alive && (bro.frenzyTimer || 0) > 0));
          };
          syncBro(bros.niulai, dom.brotherNiulaiBar, dom.brotherNiulaiFill, dom.brotherNiulaiHpText, dom.brotherNiulaiFrenzy);
          syncBro(bros.daishu, dom.brotherDaishuBar, dom.brotherDaishuFill, dom.brotherDaishuHpText, dom.brotherDaishuFrenzy);
        }
      }
    } else if (dom.finalBossBar) {
      dom.finalBossBar.classList.add('hidden');
      if (dom.triBrotherRow) dom.triBrotherRow.classList.add('hidden');
    }

    // 活跃生肖与已激怒彩蛋 Boss 紧凑芯片栏（未激怒驻守彩蛋及三联兄弟不在额外芯片重复占格）
    if (dom.activeBossChips && E) {
      var bosses = E.getBossHudEntries();
      var html = '';
      var chipCount = 0;
      for (var i = 0; i < bosses.length && chipCount < 5; i++) {
        var b = bosses[i];
        if (b.bossCategory === 'final' || b.bossCategory === 'mid_naige' || b.bossCategory === 'brother' || b.bossCategory === 'naichong') continue;
        if (b.bossCategory === 'easter' && b.peaceful) continue;
        chipCount++;
        var bp = clamp((b.hp / Math.max(1, b.maxHp)) * 100, 0, 100);
        var isEaster = b.bossCategory === 'easter';
        html += '<div class="boss-chip' + (isEaster ? ' easter' : '') + '">' +
          '<div class="boss-chip-head"><span>' + escapeHtml(b.shortName || 'Boss') + '</span><span>' + Math.ceil(bp) + '%</span></div>' +
          '<div class="boss-chip-track"><div class="boss-chip-fill" style="width:' + bp.toFixed(1) + '%"></div></div>' +
          '</div>';
      }
      dom.activeBossChips.innerHTML = html;
    }

  }

  /* ========================================================================
     6. 实时小地图渲染（6000×6000 全图缩放：亮绿主角 / 红点生肖 / 金点彩蛋 / 闪烁大红点奶蛙）
     ======================================================================== */
  function renderMinimap() {
    if (!minimapCanvas || !minimapCtx) return;
    var mw = minimapCanvas.width / dpr;
    var mh = minimapCanvas.height / dpr;
    if (mw <= 0 || mh <= 0) return;

    var W = global.NaiwaWorld;
    var E = global.NaiwaEnemies;
    var S = global.NaiwaSkills;
    var dims = W ? W.getDimensions() : { width: 6000, height: 6000 };
    var worldW = dims.width || 6000;
    var worldH = dims.height || 6000;

    minimapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    minimapCtx.clearRect(0, 0, mw, mh);

    // 淡草地底色与当前摄像机视野框
    minimapCtx.fillStyle = 'rgba(42, 82, 34, 0.35)';
    minimapCtx.fillRect(0, 0, mw, mh);

    var camMx = (cam.x / worldW) * mw;
    var camMy = (cam.y / worldH) * mh;
    var camMw = Math.max(4, (viewW / worldW) * mw);
    var camMh = Math.max(4, (viewH / worldH) * mh);
    minimapCtx.strokeStyle = 'rgba(255, 255, 240, 0.35)';
    minimapCtx.lineWidth = 1;
    minimapCtx.strokeRect(camMx, camMy, camMw, camMh);

    // 0) 沉睡时标记东北领地，苏醒后只追踪真实实体。
    var terr = W && W.getBossTerritory ? W.getBossTerritory() : null;
    if (terr && W.isFinalBossSleeping()) {
      var tx = (terr.x / worldW) * mw;
      var ty = (terr.y / worldH) * mh;
      var tr = Math.max(5, ((terr.radius || 560) / worldW) * mw);
      minimapCtx.save();
      minimapCtx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      minimapCtx.lineWidth = 1.2;
      minimapCtx.setLineDash([2.5, 2]);
      minimapCtx.beginPath();
      minimapCtx.arc(tx, ty, tr, 0, Math.PI * 2);
      minimapCtx.stroke();
      minimapCtx.restore();
    }

    var chests = W && W.getActiveChests ? W.getActiveChests() : [];
    for (var ci = 0; ci < chests.length; ci++) {
      var ch = chests[ci];
      if (!ch || ch.dead || ch.opened) continue;
      var chx = clamp((ch.x / worldW) * mw, 3, mw - 3);
      var chy = clamp((ch.y / worldH) * mh, 3, mh - 3);
      minimapCtx.fillStyle = ch.color || '#cd7f32';
      minimapCtx.fillRect(chx - 2.3, chy - 2.3, 4.6, 4.6);
      minimapCtx.strokeStyle = ch.trimColor || '#fde68a';
      minimapCtx.lineWidth = 0.8;
      minimapCtx.strokeRect(chx - 2.3, chy - 2.3, 4.6, 4.6);
    }

    var bosses = E ? E.getActiveBosses() : [];
    var zodiacList = [];
    var easterList = [];
    var finalList = [];

    for (var i = 0; i < bosses.length; i++) {
      var b = bosses[i];
      if (!b || b.dead) continue;
      if (b.bossCategory === 'naichong') continue;
      if (b.bossCategory === 'final') finalList.push(b);
      else if (b.bossCategory === 'easter') easterList.push(b);
      else zodiacList.push(b);
    }

    // 1) 未击杀的生肖 Boss：红点
    for (var zi = 0; zi < zodiacList.length; zi++) {
      var zb = zodiacList[zi];
      var zbx = clamp((zb.x / worldW) * mw, 3, mw - 3);
      var zby = clamp((zb.y / worldH) * mh, 3, mh - 3);
      minimapCtx.fillStyle = '#FF4D4F';
      minimapCtx.beginPath();
      minimapCtx.arc(zbx, zby, 2.9, 0, Math.PI * 2);
      minimapCtx.fill();
    }

    // 2) 彩蛋 Boss：金点
    for (var ei = 0; ei < easterList.length; ei++) {
      var eb = easterList[ei];
      var ebx = clamp((eb.x / worldW) * mw, 3, mw - 3);
      var eby = clamp((eb.y / worldH) * mh, 3, mh - 3);
      minimapCtx.fillStyle = '#FFD447';
      minimapCtx.beginPath();
      minimapCtx.arc(ebx, eby, 3.3, 0, Math.PI * 2);
      minimapCtx.fill();
      minimapCtx.strokeStyle = 'rgba(120, 74, 6, 0.8)';
      minimapCtx.lineWidth = 0.9;
      minimapCtx.stroke();
    }

    // 3) 终极大笑奶蛙：闪烁大红点 + 外圈脉冲光环
    for (var fi = 0; fi < finalList.length; fi++) {
      var fb = finalList[fi];
      var fbx = clamp((fb.x / worldW) * mw, 4, mw - 4);
      var fby = clamp((fb.y / worldH) * mh, 4, mh - 4);
      var blink = 0.55 + 0.45 * Math.sin(visualTime * 14);
      var pulseR = 6.2 + Math.sin(visualTime * 10) * 1.5;

      minimapCtx.fillStyle = 'rgba(255, 42, 95, ' + (0.45 * blink) + ')';
      minimapCtx.beginPath();
      minimapCtx.arc(fbx, fby, pulseR + 2.5, 0, Math.PI * 2);
      minimapCtx.fill();

      minimapCtx.fillStyle = blink > 0.5 ? '#FF2A5F' : '#FF8FA3';
      minimapCtx.beginPath();
      minimapCtx.arc(fbx, fby, 4.8, 0, Math.PI * 2);
      minimapCtx.fill();
      minimapCtx.strokeStyle = '#FFF5F7';
      minimapCtx.lineWidth = 1.2;
      minimapCtx.stroke();
    }

    var eCandies = (E && E.getCandies) ? E.getCandies() : [];
    var wCandies = (W && W.getMilkCandies) ? W.getMilkCandies() : [];
    var candies = wCandies.length > 0 ? eCandies.concat(wCandies) : eCandies;
    for (var ci = 0; ci < candies.length; ci++) {
      var candy = candies[ci];
      var cx = clamp((candy.x / worldW) * mw, 5, mw - 5);
      var cy = clamp((candy.y / worldH) * mh, 5, mh - 5);
      minimapCtx.fillStyle = '#FB9DBB';
      minimapCtx.fillRect(cx - 4.5, cy - 1.5, 9, 3);
      minimapCtx.fillStyle = '#FFF2A3';
      minimapCtx.beginPath();
      minimapCtx.arc(cx, cy, 2.5, 0, Math.PI * 2);
      minimapCtx.fill();
    }

    // 4) 主角：亮绿点（置顶绘制确保始终清晰可见）
    var player = S ? S.getPlayer() : null;
    if (player && !player.dead) {
      var px = clamp((player.x / worldW) * mw, 3, mw - 3);
      var py = clamp((player.y / worldH) * mh, 3, mh - 3);
      minimapCtx.fillStyle = 'rgba(74, 222, 128, 0.36)';
      minimapCtx.beginPath();
      minimapCtx.arc(px, py, 5.4, 0, Math.PI * 2);
      minimapCtx.fill();

      minimapCtx.fillStyle = '#4ADE80';
      minimapCtx.beginPath();
      minimapCtx.arc(px, py, 3.1, 0, Math.PI * 2);
      minimapCtx.fill();
      minimapCtx.strokeStyle = '#ECFDF5';
      minimapCtx.lineWidth = 1.1;
      minimapCtx.stroke();
    }
  }

  /* ========================================================================
     7. 分层画面渲染（背景 → 草丛与掉落 → 地面危险 → 技能底层 → 实体 → 障碍物 → 特效 → 屏幕边缘指示器）
     ======================================================================== */
  function renderFrame() {
    if (!ctx) return;

    ctx.setTransform(dpr * camScale, 0, 0, dpr * camScale, 0, 0);

    var W = global.NaiwaWorld;
    var E = global.NaiwaEnemies;
    var S = global.NaiwaSkills;
    var R = global.NaiwaRenderer;

    var renderCamX = cam.x + cam.shakeX;
    var renderCamY = cam.y + cam.shakeY;

    // 1) 草地背景与地图警戒线
    if (W) W.renderBackground(ctx, renderCamX, renderCamY, viewW, viewH, visualTime);

    // 进入世界坐标系
    ctx.save();
    ctx.translate(-renderCamX, -renderCamY);

    // 2) 高草丛与掉落物
    if (W) W.renderGrassAndPickups(ctx, renderCamX, renderCamY, viewW, viewH, visualTime);

    // 3) 地面危险层（酸液池、二阶段大吸力漩涡、红圈/红线预警）
    if (E) E.renderGroundHazards(ctx, renderCamX, renderCamY, viewW, viewH, visualTime);

    // 4) 玩家技能底层（烈焰路径 & 声波反弹球）
    if (S) S.renderExtraEffects(ctx, visualTime);

    // 5) 玩家技能主层（炽焰光环、暴风雪、旋转飞剑、飞镖、战斧、天罚落雷）
    var player = S ? S.getPlayer() : null;
    if (R && S && player) {
      R.drawPlayerSkillEffects(ctx, player, S.getSkillVisualState(), visualTime);
    }

    // 6) 敌人（小兵、12 生肖 Boss、5 彩蛋 Boss、双阶段大笑奶蛙）
    if (E) E.renderEnemies(ctx, renderCamX, renderCamY, viewW, viewH, visualTime);

    // 7) 极简火柴人主角
    if (R && player && !player.dead) {
      R.drawPlayer(ctx, player, visualTime);
    }

    // 8) 树木与青苔岩石（轻微覆盖脚底，立体感更自然）
    if (W) W.renderObstacles(ctx, renderCamX, renderCamY, viewW, viewH, visualTime);

    // 9) 空中危险物（敌方弹幕、大笑环形声波）
    if (E) E.renderAirHazards(ctx, renderCamX, renderCamY, viewW, viewH);

    // 10) 粒子与伤害飘字（草屑、火花、暴击大字）
    if (W) W.renderEffects(ctx, renderCamX, renderCamY, viewW, viewH);

    ctx.restore();

    // 11) 屏幕边缘方向指示器（指向生肖/终极 Boss 与已激怒彩蛋；未激怒驻守彩蛋由小地图金点标示避免屏幕边缘遮挡）
    if (R && E && state !== 'menu') {
      var indicatorBosses = [];
      var allActiveBosses = E.getActiveBosses();
      for (var ib = 0; ib < allActiveBosses.length; ib++) {
        var ab = allActiveBosses[ib];
        if (ab.bossCategory === 'easter' && ab.peaceful) continue;
        indicatorBosses.push(ab);
      }
      var eIndCandies = (E && E.getCandies) ? E.getCandies() : [];
      var wIndCandies = (W && W.getMilkCandies) ? W.getMilkCandies() : [];
      var candies = wIndCandies.length > 0 ? eIndCandies.concat(wIndCandies) : eIndCandies;
      for (var ci = 0; ci < candies.length; ci++) {
        indicatorBosses.push({
          x: candies[ci].x,
          y: candies[ci].y,
          bossCategory: 'candy',
          shortName: '🍬奶糖'
        });
      }
      R.drawOffscreenIndicators(ctx, indicatorBosses, renderCamX, renderCamY, viewW, viewH, visualTime);
    }

    // 11.4) 终极 Boss 二阶段暗红/暗紫脉动压迫暗角 & 完全体金红暗角 & 奶虫禁忌暗紫金暗角（静态离屏缓存渐变，移动端防发烫）
    if (R && E && state !== 'menu') {
      var tfSt = E.getTrueFightState ? E.getTrueFightState() : null;
      if (E.isNaichongActive && E.isNaichongActive() && R.drawNaichongVignette) {
        R.drawNaichongVignette(ctx, viewW, viewH, visualTime);
      } else if (tfSt && (tfSt.state === 'true_battle' || tfSt.state === 'revive_stance') && R.drawTrueBattleVignette) {
        R.drawTrueBattleVignette(ctx, viewW, viewH, visualTime);
      } else if (R.drawPhase2Vignette && E.getFinalBossState) {
        var fState = E.getFinalBossState();
        if (fState && fState.active && fState.phase === 2) {
          R.drawPhase2Vignette(ctx, viewW, viewH, visualTime, 1.0);
        }
      }
    }

    // 11.5) 提前踢馆全屏红光警报脉冲 / 04:45~05:00 终极 Boss 15 秒降临红色预警边框
    if (redAlarmTimer > 0 && state !== 'menu') {
      var alarmFade = Math.min(1, redAlarmTimer / 1.0);
      var alarmPulse = 0.14 + 0.22 * (0.5 + 0.5 * Math.sin(visualTime * 18));
      ctx.save();
      ctx.fillStyle = 'rgba(255, 24, 64, ' + (alarmFade * alarmPulse).toFixed(3) + ')';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.strokeStyle = 'rgba(255, 42, 95, ' + (alarmFade * 0.85).toFixed(3) + ')';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, viewW - 10, viewH - 10);
      ctx.restore();
    } else if (finalCountdownActive && state === 'playing') {
      var urgent = finalCountdownSec <= 5 ? 1.0 : 0.55;
      var cdPulse = (0.30 + 0.45 * (0.5 + 0.5 * Math.sin(visualTime * (finalCountdownSec <= 5 ? 12 : 6)))) * urgent;
      ctx.save();
      ctx.strokeStyle = 'rgba(239, 68, 68, ' + cdPulse.toFixed(3) + ')';
      ctx.lineWidth = finalCountdownSec <= 5 ? 9 : 6;
      ctx.strokeRect(4, 4, viewW - 8, viewH - 8);
      ctx.restore();
    }

    // 12) 右上角实时小地图（菜单模式下绘制动态火柴人 + 生肖/奶黄军团追逐实景演出）
    if (state !== 'menu') {
      renderMinimap();
    } else if (R && R.drawPlayer && R.drawMinion) {
      var mcx = viewW * 0.5;
      var mcy = viewH * 0.49;
      var heroAng = visualTime * 1.4;
      var hx = mcx + Math.cos(heroAng) * 52;
      var hy = mcy + Math.sin(heroAng * 2) * 16;
      // 环绕护体小汤圆展示
      for (var oi = 0; oi < 4; oi++) {
        var oa = visualTime * 3.6 + oi * (Math.PI * 0.5);
        var ox = hx + Math.cos(oa) * 62;
        var oy = hy + Math.sin(oa) * 62;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(ox, oy, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ox - 3, oy - 3, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // 周围奔跑奶黄小怪环
      var demoMobIds = ['slime', 'milk_bean', 'biscuit_guard', 'milk_rat', 'horned_clay', 'cape_general'];
      for (var dmi = 0; dmi < demoMobIds.length; dmi++) {
        var ma = visualTime * 0.65 + (Math.PI * 2 / demoMobIds.length) * dmi;
        var mr = 148 + Math.sin(visualTime * 2 + dmi) * 14;
        R.drawMinion(ctx, {
          typeId: demoMobIds[dmi],
          kind: demoMobIds[dmi],
          x: mcx + Math.cos(ma) * mr,
          y: mcy + Math.sin(ma) * (mr * 0.60),
          radius: 17,
          hp: 10, maxHp: 10,
          animPhase: visualTime * 8 + dmi,
          facing: Math.cos(ma) > 0 ? -1 : 1,
          slowTimer: 0
        }, visualTime);
      }
      R.drawPlayer(ctx, {
        x: hx, y: hy, radius: 18,
        facing: -Math.sin(heroAng) >= 0 ? 1 : -1,
        animPhase: visualTime * 10, walkPhase: visualTime * 10,
        hp: 100, maxHp: 100, invulnTimer: 0, laughTimer: 0
      }, visualTime);
    }

    // 13) 通关胜利结算弹窗内的主角捧腹大笑舞台实时帧动画
    if (state === 'victory' && dom.victoryLaughCanvas && R && R.drawVictoryLaughingStickman) {
      var vc = dom.victoryLaughCanvas;
      var vCtx = vc.getContext && vc.getContext('2d');
      if (vCtx) {
        var vw = 220;
        var vh = 142;
        var vDpr = Math.min(2, dpr || 1);
        if (vc.width !== Math.round(vw * vDpr) || vc.height !== Math.round(vh * vDpr)) {
          vc.width = Math.round(vw * vDpr);
          vc.height = Math.round(vh * vDpr);
        }
        vCtx.save();
        vCtx.setTransform(vDpr, 0, 0, vDpr, 0, 0);
        var ampV = (global.NaiwaAudio && global.NaiwaAudio.getFinaleLaughAmplitude)
          ? global.NaiwaAudio.getFinaleLaughAmplitude()
          : 0.65;
        R.drawVictoryLaughingStickman(vCtx, vw, vh, visualTime, ampV);
        vCtx.restore();
      }
    }
  }

  /* ========================================================================
     7. 固定步长 RAF 主循环（锁定上限 60 FPS，防 120Hz 高刷空耗与发热）
     ======================================================================== */
  function mainLoop(ts) {
    if (isPageHidden || document.hidden) {
      rafId = 0;
      return;
    }
    rafId = global.requestAnimationFrame(mainLoop);

    if (lastRenderTs && (ts - lastRenderTs) < (MIN_FRAME_INTERVAL - 1.2)) {
      return;
    }
    lastRenderTs = ts;

    if (!lastFrameTs) lastFrameTs = ts;
    var frameDt = (ts - lastFrameTs) / 1000;
    lastFrameTs = ts;
    if (frameDt < 0) frameDt = 0;
    if (frameDt > MAX_FRAME_DT) frameDt = MAX_FRAME_DT;

    if (state === 'playing') {
      accumulator += frameDt;
      var subSteps = 0;
      while (accumulator >= FIXED_DT && subSteps < 5 && state === 'playing') {
        stepSimulation(FIXED_DT);
        accumulator -= FIXED_DT;
        subSteps++;
      }
      if (subSteps >= 5) accumulator = 0;
    } else if (state === 'menu' || state === 'victory') {
      // 封面草地摇曳 & 通关胜利时保持主角捧腹狂笑动画持续循环
      visualTime += frameDt;
    }

    renderFrame();
  }

  /* ========================================================================
     8. 启动引导
     ======================================================================== */
  function init() {
    cacheDom();
    loadRecords();
    resizeCanvas();
    syncMuteButton();
    updateLandscapeButtonUI();
    refreshStartRecordsUI();
    bindUIEvents();

    // 封面状态下先预生成一片生机勃勃的草地背景
    if (global.NaiwaWorld) {
      global.NaiwaWorld.reset();
      var dims = global.NaiwaWorld.getDimensions();
      cam.x = Math.max(0, dims.width * 0.5 - viewW * 0.5);
      cam.y = Math.max(0, dims.height * 0.5 - viewH * 0.5);
    }

    lastFrameTs = performance.now();
    rafId = global.requestAnimationFrame(mainLoop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.NaiwaGame = {
    startNewRun: startNewRun,
    pauseGame: pauseGame,
    resumeGame: resumeGame,
    backToMenu: backToMenu,
    toggleLandscape: toggleLandscapeMode,
    showRelicBadge: showRelicBadge,
    syncLeftHudSkillFrames: syncLeftHudSkillFrames,
    getState: function () { return state; },
    getElapsedSec: function () { return elapsedSec; }
  };
})(window);
