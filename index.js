(function () {
  'use strict';

  var STUDIO_EMAIL = 'red1717717777@gmail.com';
  var Store = window.PlayroomStore || null;
  var rawGames = Array.isArray(window.GAMES)
    ? window.GAMES
    : (Array.isArray(window.GAMES_DATA) ? window.GAMES_DATA : []);
  var games = rawGames.slice();
  var gamesById = {};
  games.forEach(function (g) {
    if (g && g.id) gamesById[g.id] = g;
  });

  // ==================== DOM 引用 ====================
  var brandHomeLink = document.getElementById('brand-home-link');
  var tabCatalog = document.getElementById('tab-catalog');
  var tabLeaderboard = document.getElementById('tab-leaderboard');
  var btnHeaderRandom = document.getElementById('btn-header-random');

  var naigaiBalanceBtn = document.getElementById('naigaiBalanceBtn');
  var naigaiBalanceIcon = document.getElementById('naigaiBalanceIcon');
  var naigaiBalanceText = document.getElementById('naigaiBalanceText');

  var passportWrap = document.getElementById('passport-wrap');
  var passportTrigger = document.getElementById('passport-trigger');
  var passportPopover = document.getElementById('passport-popover');
  var passportClose = document.getElementById('passport-close');
  var passportNaigaiCard = document.getElementById('passport-naigai-card');
  var passportNaigaiBalanceWrap = document.getElementById('passport-naigai-balance-wrap');
  var passportNaigaiIcon = document.getElementById('passport-naigai-icon');
  var passportNaigaiVal = document.getElementById('passport-naigai-val');
  var passportGotoNaigaiLb = document.getElementById('passport-goto-naigai-lb');
  var passportNaigaiTodayLabel = document.getElementById('passport-naigai-today-label');
  var passportNaigaiTodayText = document.getElementById('passport-naigai-today-text');
  var passportNaigaiProgressBar = document.getElementById('passport-naigai-progressbar');
  var passportNaigaiBarFill = document.getElementById('passport-naigai-bar-fill');
  var nickValueEl = document.getElementById('player-nick-value');
  var rankedCountPillEl = document.getElementById('passport-ranked-count');
  var statRankedEl = document.getElementById('passport-stat-ranked');
  var statBestEl = document.getElementById('passport-stat-best');
  var nickForm = document.getElementById('passport-nick-form');
  var nickInput = document.getElementById('passport-nick-input');
  var nickFeedback = document.getElementById('passport-nick-feedback');
  var uidValueEl = document.getElementById('player-uid-value');
  var uidCopyBtn = document.getElementById('player-uid-pill');
  var passportCloudStatus = document.getElementById('passport-cloud-status');
  var passportGotoLb = document.getElementById('passport-goto-lb');

  var heroSection = document.getElementById('hero-section');
  var heroSpotlight = document.getElementById('hero-spotlight');
  var heroMediaViewport = document.getElementById('hero-media-viewport');
  var heroPickBadge = document.getElementById('hero-pick-badge');
  var heroTags = document.getElementById('hero-tags');
  var heroPrevBtn = document.getElementById('hero-prev');
  var heroNextBtn = document.getElementById('hero-next');
  var heroDots = document.getElementById('hero-dots');
  var heroTitle = document.getElementById('hero-title');
  var heroDesc = document.getElementById('hero-desc');
  var heroPlayBtn = document.getElementById('hero-play-btn');
  var heroLbBtn = document.getElementById('hero-lb-btn');
  var heroRecordPill = document.getElementById('hero-record-pill');
  var gameCountEl = document.getElementById('game-count');
  var studioCloudBadge = document.getElementById('studio-cloud-badge');

  var btnCopyEmail = document.getElementById('btn-copy-email');
  var btnFooterCopyEmail = document.getElementById('btn-footer-copy-email');

  var catalogView = document.getElementById('catalog-view');
  var leaderboardView = document.getElementById('leaderboard-view');
  var categoryPillsEl = document.getElementById('category-pills');
  var btnPickRandom = document.getElementById('btn-pick-random');
  var searchInput = document.getElementById('game-search-input');
  var btnSearchClear = document.getElementById('btn-search-clear');
  var sortDefaultBtn = document.getElementById('sort-default');
  var sortPlayedBtn = document.getElementById('sort-played');
  var shelfResultNote = document.getElementById('shelf-result-note');
  var randomPickBanner = document.getElementById('random-pick-banner');
  var randomPickTitle = document.getElementById('random-pick-title');
  var randomPickPlay = document.getElementById('random-pick-play');
  var randomPickAgain = document.getElementById('random-pick-again');
  var randomPickClose = document.getElementById('random-pick-close');
  var playedEmptyHint = document.getElementById('played-empty-hint');
  var grid = document.getElementById('game-grid');

  var sectionNote = document.getElementById('section-note');
  var lbHub = document.getElementById('lb-hub');
  var lbDetail = document.getElementById('lb-detail');
  var lbMyUidEl = document.getElementById('lb-my-uid');
  var lbGameList = document.getElementById('lb-game-list');
  var lbQuickTabs = document.getElementById('lb-quick-tabs');
  var btnLbRefreshAll = document.getElementById('btn-lb-refresh-all');
  var btnLbRefreshOne = document.getElementById('btn-lb-refresh-one');
  var btnBackCatalogFromHub = document.getElementById('btn-back-catalog-from-hub');
  var btnBackLbHub = document.getElementById('btn-back-lb-hub');
  var lbDetailTitle = document.getElementById('lb-detail-game-title');
  var lbDetailSubtitle = document.getElementById('lb-detail-subtitle');
  var lbDetailPlayLink = document.getElementById('lb-detail-play-link');
  var lbMySummary = document.getElementById('lb-my-summary');
  var lbTableWrap = document.getElementById('lb-table-wrap');

  // ==================== 状态管理 ====================
  var myUid = Store && Store.getUid ? Store.getUid() : '000000000000';
  var myNick = Store && Store.getNickname ? Store.getNickname() : '奶蛙玩家';
  var activeView = 'catalog';
  var activeCategory = 'all';
  var searchQuery = '';
  var activeSort = 'default';
  var pickedGameId = null;
  var activeBoardGameId = null;

  var heroGames = [];
  var heroIndex = 0;
  var heroTimer = null;
  var heroPaused = false;

  // ==================== 通用工具：双重兼容剪贴板复制 ====================
  function fallbackCopyText(text) {
    var textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);

    var selection = document.getSelection ? document.getSelection() : null;
    var savedRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
    textarea.focus();
    textarea.select();
    try {
      textarea.setSelectionRange(0, textarea.value.length);
    } catch (e) {}

    var copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (err) {
      copied = false;
    }

    document.body.removeChild(textarea);
    if (savedRange && selection) {
      try {
        selection.removeAllRanges();
        selection.addRange(savedRange);
      } catch (e2) {}
    }
    return copied;
  }

  function copyText(text, onDone) {
    var value = String(text || '');
    if (!value) {
      if (onDone) onDone(false);
      return;
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && window.isSecureContext !== false) {
      navigator.clipboard.writeText(value).then(
        function () {
          if (onDone) onDone(true);
        },
        function () {
          var ok = fallbackCopyText(value);
          if (onDone) onDone(ok);
        }
      );
      return;
    }
    var ok = fallbackCopyText(value);
    if (onDone) onDone(ok);
  }

  function bindCopyButton(btn, textGetter, defaultLabel, copiedLabel) {
    if (!btn) return;
    var resetTimer = null;
    btn.addEventListener('click', function () {
      var targetText = typeof textGetter === 'function' ? textGetter() : textGetter;
      copyText(targetText, function (ok) {
        if (resetTimer) clearTimeout(resetTimer);
        var labelSpan = btn.querySelector('span') || btn;
        if (ok) {
          btn.classList.add('is-copied');
          labelSpan.textContent = copiedLabel;
        } else {
          labelSpan.textContent = '请手动长按复制';
        }
        resetTimer = setTimeout(function () {
          btn.classList.remove('is-copied');
          labelSpan.textContent = defaultLabel;
        }, 2000);
      });
    });
  }

  // ==================== 题材分类系统（覆盖全站作品及未来新作） ====================
  var CATEGORIES = [
    { id: 'all', label: '全部' },
    { id: 'naiwa', label: '奶蛙宇宙' },
    { id: 'action', label: '动作割草' },
    { id: 'runner', label: '跑酷闯关' },
    { id: 'strategy', label: '策略射击' },
    { id: 'casual', label: '解压益智' }
  ];

  var CATEGORY_MAP = {};

  function classifyGame(game) {
    if (!game) return ['all'];
    var id = String(game.id || '').toLowerCase();
    var text = [
      game.title || '',
      game.description || '',
      Array.isArray(game.tags) ? game.tags.join(' ') : ''
    ].join(' ').toLowerCase();

    var cats = ['all'];
    var hasGenre = false;

    if (id.indexOf('naiwa') !== -1 || id.indexOf('naigua') !== -1 || text.indexOf('奶蛙') !== -1) {
      cats.push('naiwa');
    }

    if (
      /割草|乱斗|清版|试炼|动作|噩梦|摔车|布娃娃|格斗|混战|tank/.test(text) ||
      id === 'naiwa-trial' ||
      id === 'naiwa-trial-nightmare' ||
      id === 'naiwa-quest' ||
      id === 'naiwa-snake' ||
      id === 'tank-trouble' ||
      id === 'thunder-crash'
    ) {
      cats.push('action');
      hasGenre = true;
    }

    if (
      /跑酷|闯关|滑坡|大冒险|越野|横版|队列|平台/.test(text) ||
      id === 'naiwa-mario' ||
      id === 'naigua-run' ||
      id === 'naiwa-slope' ||
      id === 'naiwa-quest'
    ) {
      cats.push('runner');
      hasGenre = true;
    }

    if (
      /射击|枪战|弹幕|空战|坦克|策略|爆兵|守卫|兵种|迷宫/.test(text) ||
      id === 'tank-trouble' ||
      id === 'naiwa-shooter' ||
      id === 'naiwa-war' ||
      id === 'naiwa-crisis'
    ) {
      cats.push('strategy');
      hasGenre = true;
    }

    if (
      /解压|益智|拼图|互动|声控|喜剧|贪吃|休闲/.test(text) ||
      id === 'laughing-naiwa' ||
      id === 'naiwa-puzzle' ||
      id === 'naiwa-snake' ||
      id === 'thunder-crash'
    ) {
      cats.push('casual');
      hasGenre = true;
    }

    if (!hasGenre) {
      cats.push('casual');
    }

    return cats;
  }

  games.forEach(function (g) {
    if (g && g.id) {
      CATEGORY_MAP[g.id] = classifyGame(g);
    }
  });

  function gameMatchesCategory(game, catId) {
    if (catId === 'all') return true;
    var cats = game && game.id && CATEGORY_MAP[game.id] ? CATEGORY_MAP[game.id] : classifyGame(game);
    return cats.indexOf(catId) !== -1;
  }

  function findCatalogGame(gameId) {
    if (!gameId) return null;
    if (gamesById[gameId]) return gamesById[gameId];
    var liveGames = Array.isArray(window.GAMES) ? window.GAMES : games;
    for (var i = 0; i < liveGames.length; i++) {
      if (liveGames[i] && liveGames[i].id === gameId) return liveGames[i];
    }
    return null;
  }

  // ==================== 封面渲染工具（相纸内嵌画框，支持 SVG 与图片） ====================
  function renderCoverInto(container, game, options) {
    options = options || {};
    container.innerHTML = '';

    var fallbackEmoji = (game && game.coverEmoji) || options.coverEmoji || '🎮';
    var coverImage = (game && game.coverImage) || options.coverImage || '';
    var coverFallback = (game && game.coverFallback) || options.coverFallback || '';
    var coverSvg = (game && game.coverSvg) || '';
    var imgClass = options.imgClass || 'cover-art-img';
    var eager = !!options.eager;

    function mountEmoji() {
      var icon = document.createElement('span');
      icon.className = 'cover-emoji';
      icon.textContent = fallbackEmoji;
      container.appendChild(icon);
    }

    function mountInlineSvg() {
      var svgWrap = document.createElement('div');
      svgWrap.className = 'cover-art-svg';
      svgWrap.innerHTML = coverSvg;
      container.appendChild(svgWrap);
    }

    if (coverSvg) {
      mountInlineSvg();
      return;
    }

    if (coverImage) {
      var img = document.createElement('img');
      img.className = imgClass;
      img.src = coverImage;
      img.alt = options.alt || ((game && game.title) ? game.title + ' 封面' : '');
      img.decoding = 'async';
      if (eager) {
        img.loading = 'eager';
      } else {
        img.loading = 'lazy';
      }
      img.onerror = function () {
        if (coverFallback && img.getAttribute('src') !== coverFallback) {
          img.src = coverFallback;
          return;
        }
        if (img.parentNode) img.parentNode.removeChild(img);
        mountEmoji();
      };
      container.appendChild(img);
      return;
    }

    mountEmoji();
  }

  // ==================== 1. 奶盖钱包与玩家战绩护照 & 同步状态 ====================
  var lastKnownNaigaiBalance = null;
  var naigaiBumpTimer = null;
  var naigaiIconSourceMode = '';

  function getStore() {
    if (window.PlayroomStore) {
      Store = window.PlayroomStore;
      return Store;
    }
    return Store || null;
  }

  // 轻量兜底单字母换算（防加载时序问题，优先委托 PlayroomStore.formatCoins）
  function formatCoins(n) {
    var s = getStore();
    if (s && typeof s.formatCoins === 'function') {
      try {
        var formatted = s.formatCoins(n);
        if (formatted !== undefined && formatted !== null && formatted !== '') {
          return String(formatted);
        }
      } catch (e) {}
    }
    var num = Number(n);
    if (!isFinite(num) || num <= 0) return '0';
    var abs = Math.floor(num);
    if (abs < 1000) return String(abs);
    var units = [
      { v: 1e15, s: 'Q' },
      { v: 1e12, s: 'T' },
      { v: 1e9, s: 'B' },
      { v: 1e6, s: 'M' },
      { v: 1e3, s: 'K' }
    ];
    for (var i = 0; i < units.length; i++) {
      if (abs >= units[i].v) {
        var scaled = abs / units[i].v;
        var decimals = scaled >= 100 ? 0 : (scaled >= 10 ? 1 : 2);
        var rounded = Number(scaled.toFixed(decimals));
        if (rounded >= 1000 && i > 0) {
          return '1' + units[i - 1].s;
        }
        return rounded.toFixed(decimals).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1') + units[i].s;
      }
    }
    return String(abs);
  }

  function formatExactCoins(n) {
    var num = Math.max(0, Math.floor(Number(n) || 0));
    try {
      return num.toLocaleString('en-US');
    } catch (e) {
      return String(num);
    }
  }

  function buildFallbackNaigaiSvg(size, uidPrefix) {
    var sz = Math.max(14, Number(size) || 20);
    var p = String(uidPrefix || 'ng').replace(/[^a-zA-Z0-9_-]/g, '');
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + sz + '" height="' + sz + '" viewBox="0 0 32 32" fill="none" aria-hidden="true">' +
        '<defs>' +
          '<linearGradient id="' + p + '-cup" x1="6" y1="12" x2="26" y2="29" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0%" stop-color="#F6C56B"/>' +
            '<stop offset="55%" stop-color="#E39B35"/>' +
            '<stop offset="100%" stop-color="#BA6F16"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + '-foam" x1="7" y1="5" x2="25" y2="17" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0%" stop-color="#FFFFFF"/>' +
            '<stop offset="70%" stop-color="#FFF5DF"/>' +
            '<stop offset="100%" stop-color="#F5DFB3"/>' +
          '</linearGradient>' +
          '<radialGradient id="' + p + '-shine" cx="35%" cy="28%" r="48%">' +
            '<stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.95"/>' +
            '<stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>' +
          '</radialGradient>' +
        '</defs>' +
        '<ellipse cx="16" cy="28.2" rx="9" ry="2.2" fill="#8C5308" fill-opacity="0.22"/>' +
        '<path d="M7.5 13.5H24.5L22.6 25.5C22.3 27.1 20.9 28.2 19.3 28.2H12.7C11.1 28.2 9.7 27.1 9.4 25.5L7.5 13.5Z" fill="url(#' + p + '-cup)" stroke="#9A5B0B" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<path d="M5.5 12.8C5.5 8.8 8.7 5.8 12.6 5.8C13.7 4.7 15.2 4.1 16.8 4.2C19.2 4.3 21.2 5.7 22 7.8C24.7 8.1 26.7 10.2 26.5 12.8C26.4 14.9 24.6 16.4 22.5 16.4C21.3 16.4 20.5 15.8 19.6 16.5C18.6 17.3 17.4 17.8 16 17.8C14.5 17.8 13.4 17.1 12.4 16.4C11.5 15.8 10.5 16.4 9.3 16.4C7.2 16.4 5.5 14.9 5.5 12.8Z" fill="url(#' + p + '-foam)" stroke="#C6872B" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<ellipse cx="12.8" cy="9.4" rx="4.2" ry="2.4" fill="url(#' + p + '-shine)"/>' +
        '<circle cx="13.2" cy="20.4" r="1.35" fill="#6E3B07"/>' +
        '<circle cx="18.8" cy="20.4" r="1.35" fill="#6E3B07"/>' +
        '<path d="M14.3 22.7C15 23.5 17 23.5 17.7 22.7" stroke="#6E3B07" stroke-width="1.35" stroke-linecap="round"/>' +
      '</svg>'
    );
  }

  function getNaigaiIconSvgSafe(size, uidPrefix) {
    var s = getStore();
    if (s && typeof s.getNaigaiIconSvg === 'function') {
      try {
        var svg = s.getNaigaiIconSvg(size, uidPrefix);
        if (typeof svg === 'string' && svg.indexOf('<svg') !== -1) {
          return { svg: svg, mode: 'store' };
        }
      } catch (e) {}
    }
    return { svg: buildFallbackNaigaiSvg(size, uidPrefix), mode: 'fallback' };
  }

  function ensureNaigaiIcons() {
    var s = getStore();
    var targetMode = (s && typeof s.getNaigaiIconSvg === 'function') ? 'store' : 'fallback';
    if (naigaiIconSourceMode === targetMode && naigaiBalanceIcon && naigaiBalanceIcon.childNodes.length > 0) {
      return;
    }
    if (naigaiBalanceIcon) {
      var hdrRes = getNaigaiIconSvgSafe(20, 'hdr-naigai');
      naigaiBalanceIcon.innerHTML = hdrRes.svg;
      targetMode = hdrRes.mode;
    }
    if (passportNaigaiIcon) {
      var ppRes = getNaigaiIconSvgSafe(24, 'pp-naigai');
      passportNaigaiIcon.innerHTML = ppRes.svg;
    }
    naigaiIconSourceMode = targetMode;
  }

  function readWalletSafe(walletOverride) {
    var raw = walletOverride;
    if (!raw || typeof raw !== 'object') {
      var s = getStore();
      if (s && typeof s.getWallet === 'function') {
        try {
          raw = s.getWallet();
        } catch (e) {
          raw = null;
        }
      }
    }
    raw = (raw && typeof raw === 'object') ? raw : {};
    var balance = Math.max(0, Math.floor(Number(raw.balance) || 0));
    var totalEarned = Math.max(0, Math.floor(Number(raw.totalEarned) || 0));
    var todayEarned = Math.max(0, Math.floor(Number(raw.todayEarned) || 0));
    var dailyCap = Math.max(0, Math.floor(Number(raw.dailyCap) || 0));
    return {
      balance: balance,
      totalEarned: totalEarned,
      todayEarned: todayEarned,
      dailyCap: dailyCap
    };
  }

  function triggerNaigaiBump() {
    if (!naigaiBalanceBtn) return;
    naigaiBalanceBtn.classList.remove('is-bumped');
    void naigaiBalanceBtn.offsetWidth;
    naigaiBalanceBtn.classList.add('is-bumped');
    if (naigaiBumpTimer) clearTimeout(naigaiBumpTimer);
    naigaiBumpTimer = setTimeout(function () {
      if (naigaiBalanceBtn) naigaiBalanceBtn.classList.remove('is-bumped');
    }, 520);
  }

  function refreshNaigaiUI(walletOverride, options) {
    options = options || {};
    ensureNaigaiIcons();

    var wallet = readWalletSafe(walletOverride);
    var shortBalance = formatCoins(wallet.balance);
    var exactBalance = formatExactCoins(wallet.balance);
    var exactTotal = formatExactCoins(wallet.totalEarned);

    if (naigaiBalanceText) {
      naigaiBalanceText.textContent = shortBalance;
    }

    if (naigaiBalanceBtn) {
      naigaiBalanceBtn.setAttribute('title', '当前奶盖精确余额：' + exactBalance + ' · 点击查看奶盖排行榜');
      naigaiBalanceBtn.setAttribute('aria-label', '当前奶盖余额 ' + exactBalance + '，点击查看奶盖排行榜');
    }

    if (!options.silent && lastKnownNaigaiBalance !== null && wallet.balance > lastKnownNaigaiBalance) {
      triggerNaigaiBump();
    }
    lastKnownNaigaiBalance = wallet.balance;

    var balanceTip = '精确余额：' + exactBalance + ' 奶盖' + (wallet.totalEarned > 0 ? (' · 累计获得：' + exactTotal) : '');
    if (passportNaigaiVal) {
      passportNaigaiVal.textContent = shortBalance;
      passportNaigaiVal.setAttribute('title', balanceTip);
    }
    if (passportNaigaiBalanceWrap) {
      passportNaigaiBalanceWrap.setAttribute('title', balanceTip);
    }

    var pct = 0;
    var isCapped = false;
    if (wallet.dailyCap > 0) {
      pct = Math.max(0, Math.min(100, Math.round((wallet.todayEarned / wallet.dailyCap) * 100)));
      isCapped = wallet.todayEarned >= wallet.dailyCap;
      if (passportNaigaiTodayLabel) {
        passportNaigaiTodayLabel.textContent = isCapped ? '今日已赚（已满额）' : '今日已赚进度';
      }
      if (passportNaigaiTodayText) {
        passportNaigaiTodayText.textContent = formatCoins(wallet.todayEarned) + ' / ' + formatCoins(wallet.dailyCap);
        passportNaigaiTodayText.setAttribute(
          'title',
          '今日已赚 ' + formatExactCoins(wallet.todayEarned) + ' / 上限 ' + formatExactCoins(wallet.dailyCap) + ' 奶盖'
        );
      }
    } else {
      pct = wallet.todayEarned > 0 ? 100 : 0;
      if (passportNaigaiTodayLabel) {
        passportNaigaiTodayLabel.textContent = '今日已赚';
      }
      if (passportNaigaiTodayText) {
        passportNaigaiTodayText.textContent = formatCoins(wallet.todayEarned) + ' 奶盖';
        passportNaigaiTodayText.setAttribute('title', '今日已赚 ' + formatExactCoins(wallet.todayEarned) + ' 奶盖');
      }
    }

    if (passportNaigaiBarFill) {
      passportNaigaiBarFill.style.width = pct + '%';
    }
    if (passportNaigaiProgressBar) {
      passportNaigaiProgressBar.setAttribute('aria-valuenow', String(pct));
    }
    if (passportNaigaiCard) {
      passportNaigaiCard.classList.toggle('is-capped', isCapped);
    }
  }

  function openNaigaiLeaderboard() {
    setPassportOpen(false);
    var s = getStore();
    if (s && typeof s.openCoinLeaderboardModal === 'function') {
      try {
        s.openCoinLeaderboardModal();
        return true;
      } catch (e) {}
    }
    return false;
  }

  function getLeaderboardGameListExcludingCoins() {
    if (!Store || typeof Store.getLeaderboardGames !== 'function') return [];
    var coinId = Store.COIN_BOARD_ID || 'naiwa-coins';
    var rawList = Store.getLeaderboardGames();
    if (!Array.isArray(rawList)) return [];
    var filtered = [];
    for (var i = 0; i < rawList.length; i++) {
      var item = rawList[i];
      if (!item || item.id === coinId) continue;
      filtered.push(item);
    }
    return filtered;
  }

  function computePlayerSummary() {
    var totalBoards = games.length;
    var rankedCount = 0;
    var bestRank = Infinity;

    if (Store && typeof Store.getLeaderboardGames === 'function' && typeof Store.getPlayerBest === 'function') {
      var lbGames = getLeaderboardGameListExcludingCoins();
      totalBoards = lbGames.length || games.length;
      for (var i = 0; i < lbGames.length; i++) {
        var item = lbGames[i];
        if (!item || !item.enabled) continue;
        var best = Store.getPlayerBest(item.id);
        if (best && best.entry && best.rank > 0) {
          rankedCount++;
          if (best.rank < bestRank) bestRank = best.rank;
        }
      }
    }

    return {
      totalBoards: totalBoards,
      rankedCount: rankedCount,
      bestRank: isFinite(bestRank) ? bestRank : -1
    };
  }

  function updateCloudIndicators() {
    var status = Store && typeof Store.getCloudStatus === 'function'
      ? Store.getCloudStatus()
      : { online: true, syncing: false };

    if (studioCloudBadge) {
      studioCloudBadge.classList.toggle('is-offline', !status.online && !status.syncing);
      var txt = studioCloudBadge.querySelector('span:last-child');
      if (txt) {
        txt.textContent = status.syncing
          ? '同步榜单中'
          : (status.online ? '全服实时榜' : '离线缓存');
      }
    }

    if (passportCloudStatus) {
      passportCloudStatus.textContent = status.syncing
        ? '🌐 正在同步全服榜单...'
        : (status.online ? '🌐 全服实时榜已连接' : '📴 离线模式（本地缓存）');
    }

    if (sectionNote) {
      var syncText = status.syncing
        ? '🌐 正在同步全服榜单...'
        : (status.online ? '🌐 全服实时榜已连接' : '📴 离线缓存模式');
      var lbBoardCount = getLeaderboardGameListExcludingCoins().length || games.length;
      sectionNote.textContent = '全站 ' + lbBoardCount + ' 款作品 TOP 10 · ' + syncText;
    }
  }

  function refreshPassportUI() {
    myUid = Store && Store.getUid ? Store.getUid() : myUid;
    myNick = Store && Store.getNickname ? Store.getNickname() : myNick;

    var summary = computePlayerSummary();
    if (nickValueEl) nickValueEl.textContent = myNick;
    if (nickInput && document.activeElement !== nickInput) nickInput.value = myNick;
    if (uidValueEl) uidValueEl.textContent = myUid;
    if (lbMyUidEl) lbMyUidEl.textContent = myNick + ' (' + myUid + ')';
    if (rankedCountPillEl) rankedCountPillEl.textContent = String(summary.rankedCount);
    if (statRankedEl) statRankedEl.textContent = summary.rankedCount + ' / ' + summary.totalBoards;
    if (statBestEl) statBestEl.textContent = summary.bestRank > 0 ? ('全服第 ' + summary.bestRank + ' 名') : '待冲榜';

    refreshNaigaiUI();
    updateCloudIndicators();
  }

  function setPassportOpen(open) {
    if (!passportPopover || !passportTrigger) return;
    passportPopover.classList.toggle('hidden', !open);
    passportTrigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      refreshPassportUI();
      if (nickFeedback) nickFeedback.textContent = '';
    }
  }

  if (passportTrigger) {
    passportTrigger.addEventListener('click', function (e) {
      e.stopPropagation();
      var isOpen = passportPopover && !passportPopover.classList.contains('hidden');
      setPassportOpen(!isOpen);
    });
  }

  if (passportClose) {
    passportClose.addEventListener('click', function () {
      setPassportOpen(false);
    });
  }

  document.addEventListener('click', function (e) {
    if (!passportPopover || passportPopover.classList.contains('hidden')) return;
    if (passportWrap && !passportWrap.contains(e.target)) {
      setPassportOpen(false);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && passportPopover && !passportPopover.classList.contains('hidden')) {
      setPassportOpen(false);
    }
  });

  if (nickForm && Store && Store.setNickname) {
    nickForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var raw = nickInput ? nickInput.value : '';
      myNick = Store.setNickname(raw);
      if (nickInput) nickInput.value = myNick;
      refreshPassportUI();
      if (nickFeedback) {
        nickFeedback.textContent = '✓ 昵称已更新为「' + myNick + '」并同步至全站榜单';
      }
      if (activeView === 'leaderboard') {
        if (activeBoardGameId) {
          openGameLeaderboard(activeBoardGameId, true);
        } else {
          renderLeaderboardGameList();
        }
      }
    });
  }

  if (passportGotoLb) {
    passportGotoLb.addEventListener('click', function () {
      setPassportOpen(false);
      switchHallView('leaderboard');
    });
  }

  if (naigaiBalanceBtn) {
    naigaiBalanceBtn.addEventListener('click', function () {
      openNaigaiLeaderboard();
    });
  }

  if (passportGotoNaigaiLb) {
    passportGotoNaigaiLb.addEventListener('click', function () {
      openNaigaiLeaderboard();
    });
  }

  bindCopyButton(uidCopyBtn, function () { return myUid; }, '复制 UID', '✓ 已复制');
  bindCopyButton(btnCopyEmail, STUDIO_EMAIL, '一键复制邮箱', '✓ 已复制邮箱');
  bindCopyButton(btnFooterCopyEmail, STUDIO_EMAIL, '复制邮箱', '✓ 已复制');

  // ==================== 推荐顺序与精选配置（5款重点推荐） ====================
  var FEATURED_RECOMMENDED_ORDER = [
    'naiwa-trial',
    'naiwa-trial-nightmare',
    'tank-trouble',
    'thunder-crash',
    'naiwa-crisis'
  ];

  function getDefaultRecommendedOrder() {
    var rankMap = {};
    for (var i = 0; i < FEATURED_RECOMMENDED_ORDER.length; i++) {
      rankMap[FEATURED_RECOMMENDED_ORDER[i]] = i;
    }

    var featured = [];
    var others = [];

    for (var j = 0; j < games.length; j++) {
      var g = games[j];
      if (!g) continue;
      if (g.id && Object.prototype.hasOwnProperty.call(rankMap, g.id)) {
        featured.push(g);
      } else {
        others.push(g);
      }
    }

    featured.sort(function (a, b) {
      return rankMap[a.id] - rankMap[b.id];
    });

    return featured.concat(others);
  }

  function orderGamesByDefaultRecommendation(list) {
    if (!Array.isArray(list) || !list.length) return [];
    var recommended = getDefaultRecommendedOrder();
    var posMap = {};
    for (var i = 0; i < recommended.length; i++) {
      if (recommended[i] && recommended[i].id) {
        posMap[recommended[i].id] = i;
      }
    }

    var matched = [];
    var unmatched = [];
    for (var j = 0; j < list.length; j++) {
      var item = list[j];
      if (!item) continue;
      if (item.id && Object.prototype.hasOwnProperty.call(posMap, item.id)) {
        matched.push({ item: item, pos: posMap[item.id], idx: j });
      } else {
        unmatched.push(item);
      }
    }

    matched.sort(function (a, b) {
      if (a.pos !== b.pos) return a.pos - b.pos;
      return a.idx - b.idx;
    });

    var sorted = [];
    for (var k = 0; k < matched.length; k++) {
      sorted.push(matched[k].item);
    }
    return sorted.concat(unmatched);
  }

  function getOrderedLeaderboardGames() {
    if (!Store || typeof Store.getLeaderboardGames !== 'function') return [];
    return orderGamesByDefaultRecommendation(getLeaderboardGameListExcludingCoins());
  }
  function buildHeroGames() {
    var selected = [];
    var seen = {};

    for (var i = 0; i < FEATURED_RECOMMENDED_ORDER.length; i++) {
      var g = findCatalogGame(FEATURED_RECOMMENDED_ORDER[i]);
      if (g && !seen[g.id]) {
        selected.push(g);
        seen[g.id] = true;
      }
    }

    if (selected.length === 0) {
      selected = getDefaultRecommendedOrder().slice(0, 5);
    }
    return selected.slice(0, 5);
  }

  function renderHeroSlide(index) {
    if (!heroGames.length) return;
    heroIndex = ((index % heroGames.length) + heroGames.length) % heroGames.length;
    var game = heroGames[heroIndex];

    if (heroMediaViewport) {
      renderCoverInto(heroMediaViewport, game, {
        imgClass: 'hero-media-img',
        eager: true,
        alt: game.title + ' 精选封面'
      });
    }

    if (heroPickBadge) {
      heroPickBadge.textContent = heroIndex === 0 ? '当期主推' : ('精选推荐 · ' + (heroIndex + 1) + '/' + heroGames.length);
    }

    if (heroTags) {
      heroTags.innerHTML = '';
      var tags = Array.isArray(game.tags) ? game.tags.slice(0, 2) : [];
      tags.forEach(function (t) {
        var span = document.createElement('span');
        span.className = 'hero-tag';
        span.textContent = t;
        heroTags.appendChild(span);
      });
    }

    if (heroTitle) heroTitle.textContent = game.title || '原创作品';
    if (heroDesc) heroDesc.textContent = game.description || '';
    if (heroPlayBtn) heroPlayBtn.href = game.path || './index.html';

    if (heroLbBtn) {
      var lbCfg = Store && Store.getLeaderboardGameConfig ? Store.getLeaderboardGameConfig(game.id) : null;
      heroLbBtn.classList.toggle('hidden', !(lbCfg && lbCfg.enabled));
      heroLbBtn.setAttribute('data-game-id', game.id || '');
    }

    if (heroRecordPill) {
      var cfg = Store && Store.getLeaderboardGameConfig ? Store.getLeaderboardGameConfig(game.id) : null;
      var best = Store && Store.getPlayerBest ? Store.getPlayerBest(game.id) : null;
      if (cfg && best && best.entry && best.rank > 0) {
        heroRecordPill.textContent = '🏆 我的最佳：' + best.entry.score + cfg.unit + ' · 第 ' + best.rank + ' 名';
        heroRecordPill.classList.remove('hidden');
      } else {
        heroRecordPill.classList.add('hidden');
      }
    }

    if (heroDots) {
      var dots = heroDots.querySelectorAll('.carousel-dot');
      for (var d = 0; d < dots.length; d++) {
        var isActive = d === heroIndex;
        dots[d].classList.toggle('active', isActive);
        dots[d].setAttribute('aria-selected', isActive ? 'true' : 'false');
      }
    }
  }

  function renderHeroDots() {
    if (!heroDots) return;
    heroDots.innerHTML = '';
    heroGames.forEach(function (g, idx) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'carousel-dot' + (idx === heroIndex ? ' active' : '');
      dot.setAttribute('role', 'tab');
      dot.setAttribute('aria-selected', idx === heroIndex ? 'true' : 'false');
      dot.setAttribute('aria-label', '切换到 ' + (g.title || ('第 ' + (idx + 1) + ' 款')));
      dot.addEventListener('click', function () {
        renderHeroSlide(idx);
        restartHeroAutoplay();
      });
      heroDots.appendChild(dot);
    });
  }

  function stopHeroAutoplay() {
    if (heroTimer) {
      clearInterval(heroTimer);
      heroTimer = null;
    }
  }

  function restartHeroAutoplay() {
    stopHeroAutoplay();
    if (heroGames.length <= 1) return;
    heroTimer = setInterval(function () {
      if (heroPaused || document.hidden || activeView !== 'catalog') return;
      renderHeroSlide(heroIndex + 1);
    }, 6500);
  }

  function initHero() {
    if (gameCountEl) gameCountEl.textContent = String(games.length);
    heroGames = buildHeroGames();
    if (!heroGames.length) return;

    renderHeroDots();
    renderHeroSlide(0);
    restartHeroAutoplay();

    if (heroPrevBtn) {
      heroPrevBtn.addEventListener('click', function () {
        renderHeroSlide(heroIndex - 1);
        restartHeroAutoplay();
      });
    }
    if (heroNextBtn) {
      heroNextBtn.addEventListener('click', function () {
        renderHeroSlide(heroIndex + 1);
        restartHeroAutoplay();
      });
    }
    if (heroMediaViewport) {
      heroMediaViewport.addEventListener('click', function () {
        var current = heroGames[heroIndex];
        if (current && current.path) {
          window.location.href = current.path;
        }
      });

      // 触屏左右滑动切换精选作品
      var touchStartX = 0;
      var touchStartY = 0;
      heroMediaViewport.addEventListener('touchstart', function (e) {
        if (!e.touches || !e.touches.length) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        heroPaused = true;
      }, { passive: true });

      heroMediaViewport.addEventListener('touchend', function (e) {
        heroPaused = false;
        if (!e.changedTouches || !e.changedTouches.length) return;
        var dx = e.changedTouches[0].clientX - touchStartX;
        var dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
          renderHeroSlide(dx < 0 ? heroIndex + 1 : heroIndex - 1);
          restartHeroAutoplay();
        }
      }, { passive: true });
    }

    if (heroLbBtn) {
      heroLbBtn.addEventListener('click', function () {
        var gid = heroLbBtn.getAttribute('data-game-id');
        if (!gid) return;
        switchHallView('leaderboard', gid);
      });
    }

    if (heroSpotlight) {
      heroSpotlight.addEventListener('mouseenter', function () { heroPaused = true; });
      heroSpotlight.addEventListener('mouseleave', function () { heroPaused = false; });
      heroSpotlight.addEventListener('focusin', function () { heroPaused = true; });
      heroSpotlight.addEventListener('focusout', function () { heroPaused = false; });
    }
  }

  // ==================== 3. 智能货架：分类胶囊、搜索、排序与游戏卡片 ====================
  function renderCategoryPills() {
    if (!categoryPillsEl) return;
    categoryPillsEl.innerHTML = '';

    CATEGORIES.forEach(function (cat) {
      var matchCount = 0;
      for (var i = 0; i < games.length; i++) {
        if (gameMatchesCategory(games[i], cat.id)) matchCount++;
      }

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-pill' + (activeCategory === cat.id ? ' active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', activeCategory === cat.id ? 'true' : 'false');

      var labelSpan = document.createElement('span');
      labelSpan.textContent = cat.label;
      btn.appendChild(labelSpan);

      var countSpan = document.createElement('span');
      countSpan.className = 'cat-count';
      countSpan.textContent = String(matchCount);
      btn.appendChild(countSpan);

      btn.addEventListener('click', function () {
        activeCategory = cat.id;
        renderCategoryPills();
        renderCatalog();
        saveHubState();
      });

      categoryPillsEl.appendChild(btn);
    });
  }

  function getFilteredAndSortedGames() {
    var q = searchQuery.trim().toLowerCase();
    // 默认推荐：5款重点推荐优先且按指定顺序排列，其余保持最新上线优先
    var list = getDefaultRecommendedOrder();

    list = list.filter(function (game) {
      if (!gameMatchesCategory(game, activeCategory)) return false;
      if (!q) return true;
      var haystack = [
        game.id || '',
        game.title || '',
        game.description || '',
        Array.isArray(game.tags) ? game.tags.join(' ') : ''
      ].join(' ').toLowerCase();
      return haystack.indexOf(q) !== -1;
    });

    if (activeSort === 'played' && Store && typeof Store.getPlayerBest === 'function') {
      var scored = list.map(function (game, idx) {
        var best = Store.getPlayerBest(game.id);
        var hasRecord = !!(best && best.entry && best.rank > 0);
        return {
          game: game,
          hasRecord: hasRecord,
          rank: hasRecord ? best.rank : 9999,
          updatedAt: hasRecord && best.entry.updatedAt ? Number(best.entry.updatedAt) : 0,
          origIdx: idx
        };
      });

      scored.sort(function (a, b) {
        if (a.hasRecord !== b.hasRecord) return a.hasRecord ? -1 : 1;
        if (a.hasRecord && b.hasRecord) {
          if (a.rank !== b.rank) return a.rank - b.rank;
          if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt;
        }
        return a.origIdx - b.origIdx;
      });

      list = scored.map(function (item) { return item.game; });
    }

    return list;
  }

  function renderCatalog() {
    if (!grid) return;
    grid.innerHTML = '';

    var list = getFilteredAndSortedGames();

    if (shelfResultNote) {
      shelfResultNote.textContent = list.length === games.length
        ? ('共 ' + games.length + ' 款')
        : ('找到 ' + list.length + ' / ' + games.length + ' 款');
    }

    if (playedEmptyHint) {
      var summary = computePlayerSummary();
      var showHint = activeSort === 'played' && summary.rankedCount === 0 && list.length > 0;
      playedEmptyHint.classList.toggle('hidden', !showHint);
    }

    if (list.length === 0) {
      var emptyWrap = document.createElement('div');
      emptyWrap.className = 'empty-state';
      var emptyMsg = document.createElement('p');
      emptyMsg.textContent = '没有找到匹配的游戏，换个关键词或清空筛选试试吧。';
      emptyWrap.appendChild(emptyMsg);

      var resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'btn-oat-sm empty-state-btn';
      resetBtn.textContent = '显示全部 ' + games.length + ' 款游戏';
      resetBtn.addEventListener('click', function () {
        activeCategory = 'all';
        searchQuery = '';
        if (searchInput) searchInput.value = '';
        if (btnSearchClear) btnSearchClear.classList.add('hidden');
        renderCategoryPills();
        renderCatalog();
      });
      emptyWrap.appendChild(resetBtn);
      grid.appendChild(emptyWrap);
      return;
    }

    list.forEach(function (game) {
      var article = document.createElement('article');
      article.className = 'game-card' + (pickedGameId && pickedGameId === game.id ? ' is-picked' : '');
      if (game.id) article.setAttribute('data-game-id', game.id);

      // 相纸留白内嵌 16:9 画框（无 READY TO PLAY 贴纸）
      var artPad = document.createElement('div');
      artPad.className = 'card-art-pad';

      var artwork = document.createElement('div');
      artwork.className = 'card-art';
      artwork.setAttribute('aria-hidden', 'true');
      renderCoverInto(artwork, game, {
        imgClass: 'cover-art-img',
        eager: false,
        alt: ''
      });
      artPad.appendChild(artwork);

      var content = document.createElement('div');
      content.className = 'card-content';

      var heading = document.createElement('h3');
      heading.className = 'card-title';
      heading.textContent = game.title || '未命名游戏';
      heading.title = game.title || '';
      content.appendChild(heading);

      var description = document.createElement('p');
      description.className = 'card-description';
      description.textContent = game.description || '';
      content.appendChild(description);

      // 最多 2 个浅燕麦灰小标签
      var tags = document.createElement('div');
      tags.className = 'card-tags';
      var tagList = Array.isArray(game.tags) ? game.tags.slice(0, 2) : [];
      tagList.forEach(function (tag) {
        var chip = document.createElement('span');
        chip.className = 'tag';
        chip.textContent = tag;
        tags.appendChild(chip);
      });
      content.appendChild(tags);

      // 底部浅暖灰状态条：左战绩 / 右「开玩 →」
      var statusBar = document.createElement('div');
      statusBar.className = 'card-status-bar';

      var bestEl = document.createElement('span');
      bestEl.className = 'card-best-text';

      if (Store && Store.getLeaderboardGameConfig && Store.getPlayerBest) {
        var lbCfg = Store.getLeaderboardGameConfig(game.id);
        var bestInfo = Store.getPlayerBest(game.id);
        if (lbCfg && bestInfo && bestInfo.entry && bestInfo.rank > 0) {
          bestEl.classList.add('has-record');
          bestEl.textContent = '🏆 ' + bestInfo.entry.score + lbCfg.unit + ' · 第 ' + bestInfo.rank + ' 名';
        } else {
          bestEl.textContent = '暂无纪录 · 等你冲榜';
        }
      } else {
        bestEl.textContent = '点开即玩';
      }

      var playLink = document.createElement('a');
      playLink.className = 'card-play-link';
      playLink.href = game.path || './index.html';
      playLink.innerHTML = '<span>开玩</span><span class="play-arrow" aria-hidden="true">→</span>';

      statusBar.appendChild(bestEl);
      statusBar.appendChild(playLink);

      article.appendChild(artPad);
      article.appendChild(content);
      article.appendChild(statusBar);
      grid.appendChild(article);
    });
  }

  // ==================== 4. 随机挑一款（🎲 帮我挑一款 / 顶栏随机开玩） ====================
  function pickRandomGame() {
    if (!games.length) return;
    if (activeView !== 'catalog') {
      switchHallView('catalog');
    }

    var pool = getFilteredAndSortedGames();
    if (pool.length === 0) {
      activeCategory = 'all';
      searchQuery = '';
      if (searchInput) searchInput.value = '';
      if (btnSearchClear) btnSearchClear.classList.add('hidden');
      renderCategoryPills();
      pool = getFilteredAndSortedGames();
    }

    if (pool.length > 1 && pickedGameId) {
      var filteredPool = pool.filter(function (g) { return g.id !== pickedGameId; });
      if (filteredPool.length > 0) pool = filteredPool;
    }

    var chosen = pool[Math.floor(Math.random() * pool.length)];
    if (!chosen) return;
    pickedGameId = chosen.id;

    renderCatalog();

    if (randomPickBanner && randomPickTitle && randomPickPlay) {
      randomPickTitle.textContent = '就玩《' + chosen.title + '》！';
      randomPickPlay.href = chosen.path || './index.html';
      randomPickBanner.classList.remove('hidden');
    }

    var cardEl = grid ? grid.querySelector('[data-game-id="' + chosen.id + '"]') : null;
    if (cardEl && typeof cardEl.scrollIntoView === 'function') {
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  // ==================== 5. 大厅视图切换：全部游戏 <-> 全服排行榜 ====================
  function switchHallView(viewName, targetBoardGameId) {
    var isLb = viewName === 'leaderboard';
    activeView = isLb ? 'leaderboard' : 'catalog';

    if (tabCatalog) {
      tabCatalog.classList.toggle('active', !isLb);
      tabCatalog.setAttribute('aria-selected', !isLb ? 'true' : 'false');
    }
    if (tabLeaderboard) {
      tabLeaderboard.classList.toggle('active', isLb);
      tabLeaderboard.setAttribute('aria-selected', isLb ? 'true' : 'false');
    }
    if (heroSection) heroSection.classList.toggle('hidden', isLb);
    if (catalogView) catalogView.classList.toggle('hidden', isLb);
    if (leaderboardView) leaderboardView.classList.toggle('hidden', !isLb);

    if (isLb) {
      updateCloudIndicators();
      if (targetBoardGameId) {
        openGameLeaderboard(targetBoardGameId, false);
      } else {
        showLeaderboardHub();
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      activeBoardGameId = null;
      renderCatalog();
    }
  }

  // ==================== 6. 全服排行榜双层视图（100% 复用 PlayroomStore） ====================
  function formatDateTime(ts) {
    if (!ts) return '--';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '--';
    var pad = function (n) {
      return n < 10 ? '0' + n : String(n);
    };
    return (
      d.getFullYear() +
      '-' +
      pad(d.getMonth() + 1) +
      '-' +
      pad(d.getDate()) +
      ' ' +
      pad(d.getHours()) +
      ':' +
      pad(d.getMinutes())
    );
  }

  function showLeaderboardHub() {
    activeBoardGameId = null;
    if (lbHub) lbHub.classList.remove('hidden');
    if (lbDetail) lbDetail.classList.add('hidden');
    renderLeaderboardGameList();
    if (Store && typeof Store.syncAllLeaderboards === 'function') {
      Store.syncAllLeaderboards();
      updateCloudIndicators();
    }
  }

  function renderQuickTabs(selectedId) {
    if (!lbQuickTabs || !Store) return;
    lbQuickTabs.innerHTML = '';
    var lbGames = getOrderedLeaderboardGames();
    var activeBtn = null;

    lbGames.forEach(function (g) {
      var btn = document.createElement('button');
      btn.type = 'button';
      var isAct = g.id === selectedId;
      btn.className = 'lb-qtab' + (isAct ? ' active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      btn.textContent = g.title.replace(/（.*?）/g, '');
      btn.addEventListener('click', function () {
        openGameLeaderboard(g.id, false);
      });
      if (isAct) activeBtn = btn;
      lbQuickTabs.appendChild(btn);
    });

    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      try {
        activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      } catch (e) {}
    }
  }

  function renderLeaderboardGameList() {
    if (!lbGameList || !Store) return;
    lbGameList.innerHTML = '';

    var lbGames = getOrderedLeaderboardGames();
    lbGames.forEach(function (item) {
      var board = item.enabled ? Store.getLeaderboard(item.id) : [];
      var topEntry = board.length > 0 ? board[0] : null;
      var myBest = item.enabled && Store.getPlayerBest ? Store.getPlayerBest(item.id) : { rank: -1, entry: null };
      var catalogGame = findCatalogGame(item.id);

      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'lb-game-card' + (item.enabled ? '' : ' is-disabled');
      if (item.id) card.setAttribute('data-game-id', item.id);
      card.disabled = !item.enabled;

      var thumbPad = document.createElement('div');
      thumbPad.className = 'lb-thumb-pad';

      var thumb = document.createElement('div');
      thumb.className = 'lb-game-thumb';
      renderCoverInto(thumb, catalogGame, {
        coverImage: item.coverImage,
        coverFallback: item.coverFallback,
        coverEmoji: item.coverEmoji || '🎮',
        imgClass: 'lb-cover-img',
        eager: false,
        alt: ''
      });
      thumbPad.appendChild(thumb);

      var info = document.createElement('div');
      info.className = 'lb-game-info';

      var topRow = document.createElement('div');
      topRow.className = 'lb-game-top-row';

      var nameEl = document.createElement('h4');
      nameEl.textContent = item.title;
      topRow.appendChild(nameEl);

      var statusChip = document.createElement('span');
      statusChip.className = 'lb-status-chip' + (item.enabled ? ' is-open' : '');
      statusChip.textContent = item.enabled ? 'TOP 10' : '即将开放';
      topRow.appendChild(statusChip);
      info.appendChild(topRow);

      var descEl = document.createElement('p');
      descEl.textContent = item.description;
      info.appendChild(descEl);

      var metaRow = document.createElement('div');
      metaRow.className = 'lb-game-meta';

      if (item.enabled) {
        var champion = document.createElement('span');
        champion.className = 'lb-champion-line';
        champion.textContent = topEntry
          ? '👑 榜首：' + topEntry.nickname + ' · ' + topEntry.score + item.unit
          : '👑 榜首：虚位以待';
        metaRow.appendChild(champion);

        var myStat = document.createElement('span');
        myStat.className = 'lb-meta-me';
        myStat.textContent = myBest.rank > 0 && myBest.entry
          ? '我的最佳：全服第 ' + myBest.rank + ' 名 (' + myBest.entry.score + item.unit + ')'
          : '查看前 10 榜单 →';
        metaRow.appendChild(myStat);
      }

      info.appendChild(metaRow);
      card.appendChild(thumbPad);
      card.appendChild(info);

      if (item.enabled) {
        card.addEventListener('click', function () {
          openGameLeaderboard(item.id, false);
        });
      }

      lbGameList.appendChild(card);
    });
  }

  function openGameLeaderboard(gameId, skipFetch) {
    if (!Store) return;
    var cfg = Store.getLeaderboardGameConfig(gameId);
    if (!cfg || !cfg.enabled) return;

    activeBoardGameId = gameId;
    if (lbHub) lbHub.classList.add('hidden');
    if (lbDetail) lbDetail.classList.remove('hidden');

    renderQuickTabs(gameId);

    if (lbDetailTitle) lbDetailTitle.textContent = cfg.title;
    if (lbDetailSubtitle) {
      var st = Store.getCloudStatus ? Store.getCloudStatus() : { online: true, syncing: false };
      var stStr = st.syncing
        ? ' · 🌐 同步全服榜中...'
        : (st.online ? ' · 🌐 全服实时榜' : ' · 📴 离线缓存榜');
      lbDetailSubtitle.textContent = cfg.boardTitle + stStr;
    }
    if (lbDetailPlayLink) lbDetailPlayLink.href = cfg.playPath || './index.html';

    var board = Store.getLeaderboard(gameId);
    var myBest = Store.getPlayerBest ? Store.getPlayerBest(gameId) : Store.getPlayerRank(gameId);

    if (lbMySummary) {
      lbMySummary.innerHTML = '';
      var leftSpan = document.createElement('span');
      leftSpan.textContent = '我的护照：' + myNick + ' · UID ';
      var uidStrong = document.createElement('strong');
      uidStrong.textContent = myUid;
      leftSpan.appendChild(uidStrong);

      var rightSpan = document.createElement('span');
      if (myBest && myBest.rank > 0 && myBest.entry) {
        rightSpan.innerHTML =
          '个人最佳：<strong>全服第 ' +
          myBest.rank +
          ' 名</strong> · <strong>' +
          myBest.entry.score +
          cfg.unit +
          '</strong>';
      } else {
        rightSpan.textContent = '暂无上榜纪录，去玩一局冲击前 10 吧！';
      }
      lbMySummary.appendChild(leftSpan);
      lbMySummary.appendChild(rightSpan);
    }

    if (lbTableWrap) {
      lbTableWrap.innerHTML = '';

      var table = document.createElement('table');
      table.className = 'lb-table';

      var cols = Array.isArray(cfg.columns) ? cfg.columns : [];
      var thead = document.createElement('thead');
      var htr = document.createElement('tr');
      var headers = ['排名', '玩家昵称', cfg.metricLabel];
      for (var c = 0; c < cols.length; c++) headers.push(cols[c].label);
      headers.push('记录时间');
      headers.forEach(function (h) {
        var th = document.createElement('th');
        th.textContent = h;
        htr.appendChild(th);
      });
      thead.appendChild(htr);
      table.appendChild(thead);

      var tbody = document.createElement('tbody');
      var medals = ['🥇', '🥈', '🥉'];
      var topLimit = Store.TOP_LIMIT || 10;

      for (var i = 0; i < topLimit; i++) {
        var entry = board[i] || null;
        var tr = document.createElement('tr');
        var isMe = !!(entry && (entry.uid === myUid || entry.isMe));
        var isPersonalBest = !!(entry && myBest && myBest.entry && entry.runId === myBest.entry.runId);
        if (i === 0 && entry) tr.classList.add('is-rank-1');
        if (isPersonalBest) tr.classList.add('is-me');
        if (!entry) tr.classList.add('is-empty-slot');

        var rankTd = document.createElement('td');
        rankTd.className = 'col-rank';
        if (i < 3) {
          var rPill = document.createElement('span');
          rPill.className = 'rank-pill r' + (i + 1);
          rPill.textContent = medals[i] + ' #' + (i + 1);
          rankTd.appendChild(rPill);
        } else {
          rankTd.textContent = '#' + (i + 1);
        }
        tr.appendChild(rankTd);

        var uidTd = document.createElement('td');
        uidTd.className = 'col-uid';
        if (entry) {
          var displayName = entry.nickname || '奶蛙玩家';
          if (!entry.isCloud && entry.uid && displayName.indexOf('#') === -1) {
            displayName += ' (' + entry.uid.slice(-4) + ')';
          }
          uidTd.textContent = displayName;

          var entryBadge = String((entry.meta && entry.meta.badge) || entry.badge || '');
          if (gameId === 'naiwa-trial') {
            var isGodSlayer = !!(entry.meta && entry.meta.naichongDefeated) || entryBadge.indexOf('🐛弑神') !== -1;
            var isTrueEnd = !!(entry.meta && entry.meta.trueEnding) || entryBadge.indexOf('👑真结局') !== -1;
            if (isGodSlayer) {
              var gs = document.createElement('span');
              gs.className = 'badge-godslayer';
              gs.textContent = '🐛弑神';
              uidTd.appendChild(gs);
            } else if (isTrueEnd) {
              var te = document.createElement('span');
              te.className = 'badge-trueend';
              te.textContent = '👑真结局';
              uidTd.appendChild(te);
            }
          }

          if (isMe) {
            var meBadge = document.createElement('span');
            meBadge.className = 'me-chip';
            meBadge.textContent = isPersonalBest ? '个人最佳' : '我';
            uidTd.appendChild(meBadge);
          }
        } else {
          uidTd.textContent = '虚位以待';
        }
        tr.appendChild(uidTd);

        var scoreTd = document.createElement('td');
        scoreTd.className = 'col-score';
        scoreTd.textContent = entry ? entry.score + cfg.unit : '--';
        tr.appendChild(scoreTd);

        for (var ci = 0; ci < cols.length; ci++) {
          var colTd = document.createElement('td');
          colTd.textContent = entry ? cols[ci].render(entry) : '--';
          tr.appendChild(colTd);
        }

        var timeTd = document.createElement('td');
        timeTd.className = 'col-time';
        timeTd.textContent = entry ? formatDateTime(entry.updatedAt) : '--';
        tr.appendChild(timeTd);

        tbody.appendChild(tr);
      }

      table.appendChild(tbody);
      lbTableWrap.appendChild(table);
    }

    if (!skipFetch && Store && typeof Store.syncLeaderboard === 'function') {
      Store.syncLeaderboard(gameId);
      if (lbDetailSubtitle) {
        lbDetailSubtitle.textContent = cfg.boardTitle + ' · 🌐 同步全服榜中...';
      }
    }
  }

  // ==================== 6.5 大厅滚动位置与筛选状态记忆 ====================
  var HUB_STATE_KEY = 'playroom_hub_state_v1';
  var hubScrollSaveTimer = null;

  function saveHubState(overrideScrollY) {
    if (activeView !== 'catalog') return;
    try {
      var sy = typeof overrideScrollY === 'number'
        ? Math.max(0, Math.round(overrideScrollY))
        : Math.max(0, Math.round(window.scrollY || document.documentElement.scrollTop || 0));
      window.sessionStorage.setItem(HUB_STATE_KEY, JSON.stringify({
        scrollY: sy,
        category: activeCategory,
        sort: activeSort,
        query: searchQuery
      }));
    } catch (e) {}
  }

  function loadHubState() {
    try {
      var raw = window.sessionStorage.getItem(HUB_STATE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  window.addEventListener('scroll', function () {
    if (activeView !== 'catalog') return;
    if (hubScrollSaveTimer) clearTimeout(hubScrollSaveTimer);
    hubScrollSaveTimer = setTimeout(function () { saveHubState(); }, 120);
  }, { passive: true });

  document.addEventListener('click', function (e) {
    var link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (link && link.getAttribute('href') && link.getAttribute('href').indexOf('games/') !== -1) {
      saveHubState();
    }
  }, true);

  window.addEventListener('pagehide', function () { saveHubState(); });
  window.addEventListener('beforeunload', function () { saveHubState(); });

  // ==================== 7. 事件绑定与初始化 ====================
  if (brandHomeLink) {
    brandHomeLink.addEventListener('click', function (e) {
      e.preventDefault();
      switchHallView('catalog');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      saveHubState(0);
    });
  }

  if (tabCatalog) {
    tabCatalog.addEventListener('click', function () {
      switchHallView('catalog');
    });
  }

  if (tabLeaderboard) {
    tabLeaderboard.addEventListener('click', function () {
      switchHallView('leaderboard');
    });
  }

  if (btnHeaderRandom) {
    btnHeaderRandom.addEventListener('click', pickRandomGame);
  }

  if (btnPickRandom) {
    btnPickRandom.addEventListener('click', pickRandomGame);
  }

  if (randomPickAgain) {
    randomPickAgain.addEventListener('click', pickRandomGame);
  }

  if (randomPickClose) {
    randomPickClose.addEventListener('click', function () {
      pickedGameId = null;
      if (randomPickBanner) randomPickBanner.classList.add('hidden');
      renderCatalog();
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', function () {
      searchQuery = searchInput.value || '';
      if (btnSearchClear) btnSearchClear.classList.toggle('hidden', !searchQuery);
      renderCatalog();
      saveHubState();
    });
  }

  if (btnSearchClear) {
    btnSearchClear.addEventListener('click', function () {
      searchQuery = '';
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
      btnSearchClear.classList.add('hidden');
      renderCatalog();
      saveHubState();
    });
  }

  function setSortMode(mode) {
    activeSort = mode === 'played' ? 'played' : 'default';
    if (sortDefaultBtn) sortDefaultBtn.classList.toggle('active', activeSort === 'default');
    if (sortPlayedBtn) sortPlayedBtn.classList.toggle('active', activeSort === 'played');
    renderCatalog();
    saveHubState();
  }

  if (sortDefaultBtn) {
    sortDefaultBtn.addEventListener('click', function () { setSortMode('default'); });
  }
  if (sortPlayedBtn) {
    sortPlayedBtn.addEventListener('click', function () { setSortMode('played'); });
  }

  if (btnBackCatalogFromHub) {
    btnBackCatalogFromHub.addEventListener('click', function () {
      switchHallView('catalog');
    });
  }

  if (btnBackLbHub) {
    btnBackLbHub.addEventListener('click', function () {
      showLeaderboardHub();
    });
  }

  if (btnLbRefreshAll) {
    btnLbRefreshAll.addEventListener('click', function () {
      if (Store && typeof Store.syncAllLeaderboards === 'function') {
        Store.syncAllLeaderboards();
        updateCloudIndicators();
      }
    });
  }

  if (btnLbRefreshOne) {
    btnLbRefreshOne.addEventListener('click', function () {
      if (activeBoardGameId && Store && typeof Store.syncLeaderboard === 'function') {
        Store.syncLeaderboard(activeBoardGameId);
        openGameLeaderboard(activeBoardGameId, true);
      }
    });
  }

  // 奶盖钱包实时变动监听
  var liveStore = getStore();
  if (liveStore && typeof liveStore.onWalletUpdate === 'function') {
    liveStore.onWalletUpdate(function (wallet) {
      refreshNaigaiUI(wallet);
    });
  }

  // 云端排行榜更新自动刷新大厅数据
  if (Store && typeof Store.onLeaderboardUpdate === 'function') {
    Store.onLeaderboardUpdate(function (updatedGameId) {
      refreshPassportUI();
      renderHeroSlide(heroIndex);
      renderCatalog();
      if (activeView === 'leaderboard') {
        updateCloudIndicators();
        if (activeBoardGameId && (!updatedGameId || updatedGameId === activeBoardGameId)) {
          openGameLeaderboard(activeBoardGameId, true);
        } else if (!activeBoardGameId) {
          renderLeaderboardGameList();
        }
      }
    });
  }

  window.addEventListener('storage', function () {
    refreshNaigaiUI();
    refreshPassportUI();
    renderHeroSlide(heroIndex);
    renderCatalog();
    if (activeView === 'leaderboard') {
      if (activeBoardGameId) {
        openGameLeaderboard(activeBoardGameId, true);
      } else {
        renderLeaderboardGameList();
      }
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      refreshNaigaiUI();
      refreshPassportUI();
    }
  });

  window.addEventListener('focus', function () {
    refreshNaigaiUI();
  });

  window.addEventListener('pageshow', function () {
    refreshNaigaiUI();
  });

  // 恢复上次离开大厅时的筛选条件与滚动位置（退出游戏后不再弹回顶部）
  var restoredHub = loadHubState();
  if (restoredHub) {
    if (typeof restoredHub.category === 'string' && restoredHub.category) {
      activeCategory = restoredHub.category;
    }
    if (restoredHub.sort === 'played' || restoredHub.sort === 'default') {
      activeSort = restoredHub.sort;
      if (sortDefaultBtn) sortDefaultBtn.classList.toggle('active', activeSort === 'default');
      if (sortPlayedBtn) sortPlayedBtn.classList.toggle('active', activeSort === 'played');
    }
    if (typeof restoredHub.query === 'string' && restoredHub.query) {
      searchQuery = restoredHub.query;
      if (searchInput) searchInput.value = searchQuery;
      if (btnSearchClear) btnSearchClear.classList.remove('hidden');
    }
  }

  // 启动渲染（静默首帧初始化奶盖图标与数值）
  refreshNaigaiUI(null, { silent: true });
  refreshPassportUI();
  initHero();
  renderCategoryPills();
  renderCatalog();

  if (restoredHub && typeof restoredHub.scrollY === 'number' && restoredHub.scrollY > 0 && !(window.location && window.location.hash === '#leaderboard')) {
    try { if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'; } catch (e) {}
    var targetScrollY = restoredHub.scrollY;
    var applyRestoreScroll = function () {
      window.scrollTo(0, targetScrollY);
    };
    window.requestAnimationFrame(function () {
      applyRestoreScroll();
      setTimeout(applyRestoreScroll, 90);
    });
  }

  // 静默同步一次全服榜单，刷新首页卡片与战绩护照的实时排名
  if (Store && typeof Store.syncAllLeaderboards === 'function') {
    Store.syncAllLeaderboards();
  }

  if (window.location && window.location.hash === '#leaderboard') {
    switchHallView('leaderboard');
  }
})();
