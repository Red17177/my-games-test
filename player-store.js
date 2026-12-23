(function (global) {
  'use strict';

  // 环境检测：仅 red17177.github.io/my-games/ 视为正式版，其余（测试站/本地预览）自动隔离本地存储并禁止写入正式云端榜
  var IS_PROD_ENV = (function () {
    if (typeof location === 'undefined') return true;
    var host = String(location.hostname || '').toLowerCase();
    var path = String(location.pathname || '').toLowerCase();
    return host === 'red17177.github.io' && (path === '/my-games' || path.indexOf('/my-games/') === 0);
  })();
  var STORAGE_PREFIX = IS_PROD_ENV ? '' : 'test_';

  var CURRENT_SYNC_EPOCH = '202612_v5';
  var UID_STORAGE_KEY = STORAGE_PREFIX + 'playroom_player_uid_v1';
  var UID_COOKIE_KEY = STORAGE_PREFIX + 'playroom_uid_v1';
  var NICK_STORAGE_KEY = STORAGE_PREFIX + 'playroom_player_nick_v1';
  // 升级为 v2 新赛季存储键：自动隔离旧版低难度本地高分，仅记录新赛季成绩（玩家 UID 与昵称保留）
  var BOARD_STORAGE_KEY = STORAGE_PREFIX + 'playroom_leaderboards_v2';
  var TOP_LIMIT = 10;

  // -------------------- 【奶盖】全站统一货币配置 --------------------
  var WALLET_STORAGE_KEY = STORAGE_PREFIX + 'playroom_wallet_v1';
  var COIN_BOARD_ID = 'naiwa-coins';
  var DAILY_COIN_CAP = 1500;
  var DAILY_BONUS_CAP = 80;
  var GAME_DAILY_SOFT_CAP = 600;
  var COIN_CLOUD_THROTTLE_MS = 15000;
  var WALLET_SIG_SALT = 'red17_naigai_v1_clay';

  var walletListeners = [];
  var naigaiSvgSeq = 0;
  var lastCoinCloudUploadAt = 0;
  var lastCoinCloudUploadedTot = -1;
  var coinCloudUploadTimer = null;
  var lastMarioScore = 0;
  var lastMarioStage = '';
  var lastLaughingSessionSec = 0;
  var naigaiToastTimer = null;

  // -------------------- Supabase 云端排行榜配置 --------------------
  var SUPABASE_REST_URL = 'https://gippgiqmwrhoeizcloow.supabase.co/rest/v1/leaderboard';
  var SUPABASE_KEY = 'sb_publishable_gmZq4XOMTVtM2QhmC54wDQ_jq0rZjDs';
  var CLOUD_TIMEOUT_MS = 4500;
  var CLOUD_BOARDS_STORAGE_KEY = STORAGE_PREFIX + 'playroom_cloud_boards_v2';
  var CLOUD_MY_IDS_STORAGE_KEY = STORAGE_PREFIX + 'playroom_cloud_my_ids_v2';
  var CLOUD_SYNCED_RUNS_KEY = STORAGE_PREFIX + 'playroom_cloud_synced_runs_v2';
  var PENDING_UPLOADS_KEY = STORAGE_PREFIX + 'playroom_pending_uploads_v2';

  var cloudStatus = {
    online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    syncing: false,
    lastSyncAt: 0
  };
  var boardListeners = [];
  var isFlushingQueue = false;
  var modalCurrentGameId = null;

  function safeStr(v, fallback) {
    if (v === null || v === undefined) return fallback || '--';
    var s = String(v).trim();
    if (!s || s === 'undefined' || s === 'null' || s === 'NaN') return fallback || '--';
    return s;
  }

  function safeNum(v, fallback) {
    var n = Number(v);
    if (!isFinite(n) || isNaN(n)) return fallback || 0;
    return n;
  }

  function formatDuration(sec) {
    var s = Math.max(0, Math.floor(safeNum(sec, 0)));
    if (s <= 0) return '--';
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m > 0 ? (m + '分' + (r < 10 ? '0' : '') + r + '秒') : (r + '秒');
  }

  function renderCloudColumn(e, colIdx, gameId) {
    var raw = safeStr(e && (e.badge || (e.meta && e.meta.badge)), '');
    if (!raw || raw === '--') {
      return '--';
    }
    var pipeIdx = raw.indexOf('|');
    if (pipeIdx !== -1) {
      var left = raw.slice(0, pipeIdx).trim();
      var right = raw.slice(pipeIdx + 1).trim();
      return colIdx === 0 ? (left || '--') : (right || '--');
    }
    var gid = gameId || (e && (e.gameId || e.game_id || (e.meta && e.meta.gameId))) || '';
    if (gid === 'naigua-run' || gid === 'laughing-naiwa') {
      var legacyParts = raw.split(' · ');
      if (legacyParts.length >= 2) {
        return colIdx === 0
          ? (legacyParts[0].trim() || '--')
          : (legacyParts.slice(1).join(' · ').trim() || '--');
      }
    }
    return colIdx === 0 ? raw : '--';
  }

  var LEADERBOARD_GAMES = [
    {
      id: 'naiwa-jump',
      title: '奶蛙跳一跳（Naiwa Jump）',
      boardTitle: '软陶跳一跳精准连击榜 · TOP 10',
      metricLabel: '跳一跳总分',
      unit: '分',
      coverImage: './games/naiwa-jump/cover.svg',
      playPath: './games/naiwa-jump/index.html',
      enabled: true,
      description: '统计跳一跳最高总分、累计跳跃步数与最高中心靶心连击数。',
      columns: [
        { label: '跳跃步数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-jump');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.jumps, 0))) + ' 步';
        } },
        { label: '最高中心连击', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-jump');
          var c = Math.max(0, Math.floor(safeNum(e.meta && e.meta.maxCenterCombo, 0)));
          return c > 0 ? (c + ' 连击') : '0 连击';
        } }
      ]
    },
    {
      id: 'naiwa-defense',
      title: '保卫奶蛙（Naiwa Defense）',
      boardTitle: '黄金圣殿塔防守卫榜 · TOP 10',
      metricLabel: '守卫积分',
      unit: '分',
      coverImage: './games/naiwa-defense/cover.svg',
      playPath: './games/naiwa-defense/index.html',
      enabled: true,
      description: '统计保卫奶蛙塔防守卫积分、章节星级评级与击破敌军总数。',
      columns: [
        { label: '章节/星级', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-defense');
          var meta = e.meta || {};
          var st = safeStr(meta.stage, '第一宫');
          var stars = Math.max(0, Math.min(3, Math.floor(safeNum(meta.stars, 0))));
          var waves = Math.max(0, Math.floor(safeNum(meta.wavesCleared, 0)));
          if (stars > 0) return st + ' · ' + stars + '★';
          if (waves > 0) return st + ' · ' + waves + '波';
          return st;
        } },
        { label: '击破敌数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-defense');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.kills, 0))) + ' 击破';
        } }
      ]
    },
    {
      id: 'tank-trouble',
      title: '坦克动荡（Tank Trouble）',
      boardTitle: '1v1 AI 单挑天梯榜 · TOP 10',
      metricLabel: '天梯战力',
      unit: '分',
      coverImage: './games/tank-trouble/cover.svg',
      playPath: './games/tank-trouble/index.html',
      enabled: true,
      description: '记录 1v1 人机单挑（九局五胜）击败最高 AI 难度（Doubao→DeepSeek→Grok→Gemini→Claude→GPT）及单挑比分用时。',
      columns: [
        { label: 'AI 难度', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'tank-trouble');
          var m = (e && e.meta) || {};
          if (m.aiName) {
            var prefix = m.duelWin ? '🏆 胜 ' : '⚔️ 战 ';
            return prefix + safeStr(m.aiName, 'Doubao');
          }
          return safeStr(m.modeLabel, '1v1 单挑');
        } },
        { label: '比分 / 用时', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'tank-trouble');
          var m = (e && e.meta) || {};
          var t = safeNum(m.clearTime, 0);
          if (m.scoreText) {
            return m.scoreText + (t > 0 ? (' · ' + formatDuration(t)) : '');
          }
          return t > 0 ? formatDuration(t) : ((safeNum(m.wins, 0) || 0) + ' 胜');
        } }
      ]
    },
    {
      id: 'naiwa-trial',
      title: '奶蛙的试炼',
      boardTitle: '无尽割草试炼榜 · TOP 10',
      metricLabel: '试炼积分',
      unit: '分',
      coverImage: './games/naiwa-trial/cover.svg',
      playPath: './games/naiwa-trial/index.html',
      enabled: true,
      description: '记录割草试炼积分、存活/速通耗时与击杀数。',
      columns: [
        { label: '存活/速通', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-trial');
          var t = safeNum((e.meta && e.meta.timeSec) || e.timeSec, 0);
          var base = t > 0 ? formatDuration(t) : '--';
          if (e.meta && (e.meta.naichongDefeated || e.meta.badge === '🐛弑神')) {
            return '🐛弑神 · ' + base;
          }
          if (e.meta && e.meta.trueEnding) {
            return '👑真结局 · ' + base;
          }
          return base;
        } },
        { label: '击杀数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-trial');
          return Math.max(0, Math.floor(safeNum((e.meta && e.meta.kills) || e.kills, 0))) + ' 只';
        } }
      ]
    },
    {
      id: 'naiwa-trial-nightmare',
      title: '奶蛙的试炼：噩梦难度',
      boardTitle: '噩梦试炼榜 · TOP 10',
      metricLabel: '试炼积分',
      unit: '分',
      coverImage: './games/naiwa-trial-nightmare/cover.svg',
      playPath: './games/naiwa-trial-nightmare/index.html',
      enabled: true,
      description: '记录噩梦试炼积分、存活时间、结局与击杀数。',
      columns: [
        { label: '存活 / 结局', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-trial-nightmare');
          var meta = e.meta || {};
          var time = safeNum(meta.timeSec || e.timeSec, 0);
          var badge = meta.naichongDefeated ? '🌌噩梦弑神' : (meta.trueEnding ? '🔥噩梦三兄弟' : '');
          return (badge ? badge + ' · ' : '') + (time > 0 ? formatDuration(time) : '--');
        } },
        { label: '击杀数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-trial-nightmare');
          return Math.max(0, Math.floor(safeNum((e.meta && e.meta.kills) || e.kills, 0))) + ' 只';
        } }
      ]
    },
    {
      id: 'naiwa-trial-2',
      title: '奶蛙的试炼 修仙版',
      boardTitle: '修仙版试炼榜 · TOP 10',
      metricLabel: '试炼积分',
      unit: '分',
      coverImage: './games/naiwa-trial-2/cover.svg?v=2',
      playPath: './games/naiwa-trial-2/index.html',
      enabled: true,
      description: '记录奶蛙的试炼 修仙版积分、修仙境界与斩妖数。',
      columns: [
        { label: '境界 / 飞升', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-trial-2');
          var meta = e.meta || {};
          var realm = safeStr(meta.realm, '炼气一层');
          if (meta.trueEnding) return '🌌鸿蒙弑神 · ' + realm;
          return meta.victory ? ('✨飞升 · ' + realm) : realm;
        } },
        { label: '斩妖数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-trial-2');
          return Math.max(0, Math.floor(safeNum((e.meta && e.meta.kills) || e.kills, 0))) + ' 斩';
        } }
      ]
    },
    {
      id: 'naiwa-mario',
      title: '超级奶蛙大冒险',
      boardTitle: '闯关综合得分榜 · TOP 10',
      metricLabel: '总得分',
      unit: '分',
      coverImage: './games/naiwa-mario/cover.svg',
      playPath: './games/naiwa-mario/index.html',
      enabled: true,
      description: '统计 7 大主题关卡最高闯关总分、到达进度与用时。',
      columns: [
        { label: '通关进度', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-mario');
          return safeStr(e.meta && e.meta.stage, '1-1 阳光草地');
        } },
        { label: '挑战用时', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-mario');
          return formatDuration(e.meta && e.meta.clearTime);
        } }
      ]
    },
    {
      id: 'naigua-run',
      title: '奔跑吧，奶蛙！（Naigua Run!）',
      boardTitle: '最远奔跑距离榜 · TOP 10',
      metricLabel: '最远距离',
      unit: 'm',
      coverImage: './games/naigua-run/cover.svg',
      playPath: './games/naigua-run/index.html',
      enabled: true,
      description: '统计前 10 次最远奔跑纪录，附最高奶蛙阵容数与珍珠收集数。',
      columns: [
        { label: '最高奶蛙数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naigua-run');
          return Math.max(1, Math.floor(safeNum(e.maxSwarm || (e.meta && e.meta.maxSwarm), 1))) + ' 只';
        } },
        { label: '收集珍珠', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naigua-run');
          return Math.max(0, Math.floor(safeNum(e.pearls || (e.meta && e.meta.pearls), 0))) + ' 颗';
        } }
      ]
    },
    {
      id: 'laughing-naiwa',
      title: '会大笑的奶蛙',
      boardTitle: '魔性爆笑综合榜 · TOP 10',
      metricLabel: '综合评分',
      unit: '分',
      coverImage: './games/laughing-naiwa/cover.svg',
      playPath: './games/laughing-naiwa/index.html',
      enabled: true,
      description: '记录互动爆笑最高分贝、持续狂笑时长与综合爆笑评分。',
      columns: [
        { label: '最高分贝', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'laughing-naiwa');
          var d = safeNum(e.meta && e.meta.maxDb, 0);
          return d > 0 ? (d + ' dB') : '--';
        } },
        { label: '狂笑时长', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'laughing-naiwa');
          var t = safeNum(e.meta && e.meta.laughSec, 0);
          return t > 0 ? (t.toFixed(1) + 's') : '--';
        } }
      ]
    },
    {
      id: 'naiwa-snake',
      title: '贪吃的奶蛙',
      boardTitle: '竞技场吞噬总榜 · TOP 10',
      metricLabel: '综合得分',
      unit: '分',
      coverImage: './games/naiwa-snake/cover.svg',
      playPath: './games/naiwa-snake/index.html',
      enabled: true,
      description: '统计 3 分钟争霸赛与无尽吞噬模式的最大长度、击杀数与总得分。',
      columns: [
        { label: '模式', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-snake');
          return safeStr(e.meta && e.meta.mode, '3分钟争霸');
        } },
        { label: '长度 / 击杀', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-snake');
          var len = Math.max(0, Math.floor(safeNum(e.meta && e.meta.maxLength, 0)));
          var k = Math.max(0, Math.floor(safeNum(e.meta && e.meta.kills, 0)));
          return len + ' 节 · ' + k + ' 杀';
        } }
      ]
    },
    {
      id: 'naiwa-shooter',
      title: '战斗的奶蛙',
      boardTitle: '雷霆空战王牌榜 · TOP 10',
      metricLabel: '最高得分',
      unit: '分',
      coverImage: './games/naiwa-shooter/cover.svg',
      playPath: './games/naiwa-shooter/index.html',
      enabled: true,
      description: '统计 4 大关卡及无尽周目的最高作战得分与击落数。',
      columns: [
        { label: '关卡/波次', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-shooter');
          return safeStr(e.meta && e.meta.stage, '1关');
        } },
        { label: '击落敌机', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-shooter');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.kills, 0))) + ' 架';
        } }
      ]
    },
    {
      id: 'naiwa-war',
      title: '对战吧奶蛙',
      boardTitle: '大元帅战役榜 · TOP 10',
      metricLabel: '统帅评分',
      unit: '分',
      coverImage: './games/naiwa-war/cover.svg',
      playPath: './games/naiwa-war/index.html',
      enabled: true,
      description: '统计战役星级、最快通关耗时与自由对战连胜纪录。',
      columns: [
        { label: '关卡/星级', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-war');
          var st = safeStr(e.meta && e.meta.stage, '战役');
          var stars = Math.max(0, Math.floor(safeNum(e.meta && e.meta.stars, 0)));
          var streak = Math.max(0, Math.floor(safeNum(e.meta && e.meta.streak, 0)));
          return st + (stars > 0 ? (' · ' + stars + '★') : '') + (streak > 0 ? (' · ' + streak + '连胜') : '');
        } },
        { label: '通关用时', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-war');
          return formatDuration(e.meta && e.meta.clearTime);
        } }
      ]
    },
    {
      id: 'naiwa-quest',
      title: '闯关吧奶蛙',
      boardTitle: '甜品街机大乱斗榜 · TOP 10',
      metricLabel: '巅峰评分',
      unit: '分',
      coverImage: './games/naiwa-quest/cover.svg',
      playPath: './games/naiwa-quest/index.html',
      enabled: true,
      description: '统计最高通关关卡、评级、最高连击数与总战力。',
      columns: [
        { label: '关卡 & 评级', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-quest');
          var st = safeStr(e.meta && e.meta.stage, '1关');
          var gr = safeStr(e.meta && e.meta.grade, 'A');
          return st + ' (' + gr + '级)';
        } },
        { label: '连击 / 战力', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-quest');
          var c = Math.max(0, Math.floor(safeNum(e.meta && e.meta.maxCombo, 0)));
          var p = Math.max(0, Math.floor(safeNum(e.meta && e.meta.power, 0)));
          return c + ' 连击 · 战力' + p;
        } }
      ]
    },
    {
      id: 'naiwa-crisis',
      title: '奶蛙危机（Naiwa Crisis）',
      boardTitle: '零食广场十轮守卫榜 · TOP 10',
      metricLabel: '守卫总分',
      unit: '分',
      coverImage: './games/naiwa-crisis/cover.svg',
      playPath: './games/naiwa-crisis/index.html',
      enabled: true,
      description: '统计 10 轮守卫战最高总分、通关轮数与击杀战绩。',
      columns: [
        { label: '通关轮数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-crisis');
          var meta = e.meta || {};
          if (meta.cleared) return '👑10/10 全通关';
          var w = Math.max(1, Math.min(10, Math.floor(safeNum(meta.wave, 1))));
          return '第 ' + w + ' / 10 轮';
        } },
        { label: '等级 / 击杀', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-crisis');
          var meta = e.meta || {};
          var lv = Math.max(1, Math.floor(safeNum(meta.level, 1)));
          var k = Math.max(0, Math.floor(safeNum(meta.kills, 0)));
          return 'LV.' + lv + ' · ' + k + ' 杀';
        } }
      ]
    },
    {
      id: 'naiwa-puzzle',
      title: '奶蛙急急拼（Naiwa Drift Puzzle）',
      boardTitle: '狂风飘移拼图大师榜 · TOP 10',
      metricLabel: '综合总分',
      unit: '分',
      coverImage: './games/naiwa-puzzle/cover.svg',
      playPath: './games/naiwa-puzzle/index.html',
      enabled: true,
      description: '统计 7 大关卡累计通关关数、总用时、星级与最高连击。',
      columns: [
        { label: '通关关数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-puzzle');
          var meta = e.meta || {};
          var cl = Math.max(0, Math.floor(safeNum(meta.clearedLevels || meta.level, 0)));
          var stars = Math.max(0, Math.floor(safeNum(meta.totalStars, 0)));
          var prefix = meta.allCleared || cl >= 7 ? '👑7/7全通' : (cl + ' / 7 关');
          return stars > 0 ? (prefix + ' · ' + stars + '★') : prefix;
        } },
        { label: '总用时 / 连击', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-puzzle');
          var meta = e.meta || {};
          var t = safeNum(meta.totalTimeSec || meta.clearTimeSec, 0);
          var c = Math.max(0, Math.floor(safeNum(meta.maxCombo, 0)));
          var tStr = t > 0 ? (t >= 60 ? formatDuration(t) : (t.toFixed(1) + 's')) : '--';
          return c > 0 ? (tStr + ' · ×' + c) : tStr;
        } }
      ]
    },
    {
      id: 'naiwa-slope',
      title: '奶蛙大滑坡',
      boardTitle: '奶蛙雪山逃亡大师榜 · TOP 10',
      metricLabel: '综合总分',
      unit: '分',
      coverImage: './games/naiwa-slope/cover.svg',
      playPath: './games/naiwa-slope/index.html',
      enabled: true,
      description: '统计雪山滑雪逃亡最高总分、最远距离、最高连击倍率与生态进度。',
      columns: [
        { label: '最远距离', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-slope');
          var meta = e.meta || {};
          var d = Math.max(0, Math.floor(safeNum(meta.distanceM || meta.distance || e.distanceM, 0)));
          var mult = Math.max(1, Math.floor(safeNum(meta.maxMultiplier || e.maxMultiplier, 1)));
          return d > 0 ? (d + 'm · x' + mult) : '--';
        } },
        { label: '生态 / 空翻', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-slope');
          var meta = e.meta || {};
          var bio = safeStr(meta.biome, '晨光松林');
          var fl = Math.max(0, Math.floor(safeNum(meta.flips || e.flips, 0)));
          return bio + (fl > 0 ? (' · ' + fl + '翻') : '');
        } }
      ]
    },
    {
      id: 'thunder-crash',
      title: '雷霆摔车王',
      boardTitle: '工业受难与连锁惨案榜 · TOP 10',
      metricLabel: '受难总分',
      unit: '分',
      coverImage: './games/thunder-crash/cover.svg',
      playPath: './games/thunder-crash/index.html',
      enabled: true,
      description: '统计双键弹射物理喜剧最高受难总分、事故地图、称号与连击撞击战绩。',
      columns: [
        { label: '地图 / 称号', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'thunder-crash');
          var meta = e.meta || {};
          var mapName = safeStr(meta.mapName || meta.mapId, '高楼工地天台');
          var title = safeStr(meta.title, '');
          return title ? (mapName + ' · ' + title) : mapName;
        } },
        { label: '最高连击 / 撞击', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'thunder-crash');
          var meta = e.meta || {};
          var combo = Math.max(1, Math.floor(safeNum(meta.maxCombo, 1)));
          var hits = Math.max(0, Math.floor(safeNum(meta.hitCount, 0)));
          return 'x' + combo + ' · ' + hits + ' 次';
        } }
      ]
    },
    {
      id: 'naiwa-run-3d',
      title: '奶蛙快跑',
      boardTitle: '雪地3D狂奔与暴走冲刺榜 · TOP 10',
      metricLabel: '奔跑积分',
      unit: '分',
      coverImage: './games/naiwa-run-3d/cover.svg',
      playPath: './games/naiwa-run-3d/index.html',
      enabled: true,
      description: '统计雪地 3D 跑酷最高奔跑积分、最远距离与皮肤、狂笑暴走与雪痕战绩。',
      columns: [
        { label: '最远距离 / 皮肤', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-run-3d');
          var meta = (e && e.meta) || {};
          var dist = Math.max(0, Math.floor(safeNum(meta.distance || meta.distanceM, 0)));
          var skin = safeStr(meta.skin, '');
          if (skin === '--') skin = '';
          if (dist > 0 && skin) return dist + 'm · ' + skin;
          if (dist > 0) return dist + 'm';
          if (skin) return skin;
          return renderCloudColumn(e, 0, 'naiwa-run-3d');
        } },
        { label: '狂笑暴走 / 雪痕', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-run-3d');
          var meta = (e && e.meta) || {};
          var hasLocal = meta.rages !== undefined || meta.footprints !== undefined;
          if (hasLocal) {
            var rages = Math.max(0, Math.floor(safeNum(meta.rages, 0)));
            var fp = Math.max(0, Math.floor(safeNum(meta.footprints, 0)));
            return rages + '暴 · ' + fp + '印';
          }
          return renderCloudColumn(e, 1, 'naiwa-run-3d');
        } }
      ]
    },
    {
      id: 'mochi-merge',
      title: '团子烘焙屋（Mochi Bakery Merge）',
      boardTitle: '团子烘焙屋合成大师榜 · TOP 10',
      metricLabel: '烘焙总分',
      unit: '分',
      coverImage: './games/mochi-merge/cover.svg',
      playPath: './games/mochi-merge/index.html',
      enabled: true,
      description: '统计团子烘焙屋最高烘焙总分、最高进化甜点阶位以及累计合成与连击数。',
      columns: [
        { label: '最高进化阶', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'mochi-merge');
          var meta = (e && e.meta) || {};
          var tier = Math.max(1, Math.min(9, Math.floor(safeNum(meta.maxTier, 1))));
          var name = safeStr(meta.maxTierName, '小鸡');
          return (tier >= 9 ? '👑' : tier + '阶·') + name;
        } },
        { label: '合成 / 连击', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'mochi-merge');
          var meta = (e && e.meta) || {};
          var mg = Math.max(0, Math.floor(safeNum(meta.merges, 0)));
          var mc = Math.max(0, Math.floor(safeNum(meta.maxCombo, 0)));
          return mg + '合 · ' + mc + '连';
        } }
      ]
    },
    {
      id: 'claw-machine',
      title: '星云盲盒抓机（Pastel Capsule Claw）',
      boardTitle: '星云盲盒收藏大师榜 · TOP 10',
      metricLabel: '盲盒积分',
      unit: '分',
      coverImage: './games/claw-machine/cover.svg',
      playPath: './games/claw-machine/index.html',
      enabled: true,
      description: '统计星云盲盒抓机单局最高积分、最稀有战利品以及抓获数与连抓数。',
      columns: [
        { label: '最稀有战利品', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'claw-machine');
          var meta = (e && e.meta) || {};
          return safeStr(meta.rarestName, '马卡龙扭蛋');
        } },
        { label: '抓获 / 连抓', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'claw-machine');
          var meta = (e && e.meta) || {};
          var c = Math.max(0, Math.floor(safeNum(meta.caught, 0)));
          var s = Math.max(0, Math.floor(safeNum(meta.bestStreak, 0)));
          return c + '只 · ' + s + '连';
        } }
      ]
    },
    {
      id: 'neon-pinball',
      title: '霓虹肉鸽弹珠台',
      shortTitle: '霓虹弹珠',
      emoji: '🔮',
      boardTitle: '霓虹肉鸽弹珠台大师榜 · TOP 10',
      metricLabel: '弹珠积分',
      unit: '分',
      coverImage: './games/neon-pinball/cover.svg',
      playPath: './games/neon-pinball/index.html',
      enabled: true,
      description: '统计霓虹肉鸽弹珠台单局最高分、突破波次、最高连击与肉鸽遗物数。',
      columns: [
        { label: '突破波次', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'neon-pinball');
          var meta = (e && e.meta) || {};
          return '第 ' + Math.max(1, Math.floor(safeNum(meta.wave, 1))) + ' 波';
        } },
        { label: '连击 / 遗物', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'neon-pinball');
          var meta = (e && e.meta) || {};
          var cb = Math.max(0, Math.floor(safeNum(meta.maxCombo, 0)));
          var rl = Math.max(0, Math.floor(safeNum(meta.relics, 0)));
          return cb + '连 · ' + rl + '遗物';
        } }
      ]
    },
    {
      id: 'piano-tiles',
      title: '星光别踩白块',
      shortTitle: '别踩白块',
      emoji: '🎹',
      boardTitle: '星光别踩白块手速榜 · TOP 10',
      metricLabel: '演奏积分',
      unit: '分',
      coverImage: './games/piano-tiles/cover.svg',
      playPath: './games/piano-tiles/index.html',
      enabled: true,
      description: '统计星光别踩白块单局最高积分、玩法模式、最高连击与平均手速。',
      columns: [
        { label: '模式', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'piano-tiles');
          var meta = (e && e.meta) || {};
          return safeStr(meta.modeLabel, '街机无尽');
        } },
        { label: '连击 / 手速', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'piano-tiles');
          var meta = (e && e.meta) || {};
          var cb = Math.max(0, Math.floor(safeNum(meta.maxCombo, 0)));
          var tps = safeNum(meta.tps, 0).toFixed(1);
          return cb + '连 · ' + tps + '/s';
        } }
      ]
    },
    {
      id: 'naiwa-hillclimb',
      title: '奶蛙越野登山车',
      shortTitle: '越野登山',
      emoji: '🚙',
      boardTitle: '奶蛙越野登山车里程榜 · TOP 10',
      metricLabel: '越野总分',
      unit: '分',
      coverImage: './games/naiwa-hillclimb/cover.svg',
      playPath: './games/naiwa-hillclimb/index.html',
      enabled: true,
      description: '统计奶蛙越野登山车最高总分、行驶距离、特技空翻次数与赛道地形。',
      columns: [
        { label: '赛道 / 里程', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-hillclimb');
          var m = (e && e.meta) || {};
          return safeStr(m.stageLabel, '草原') + ' · ' + Math.max(0, Math.floor(safeNum(m.distance, 0))) + 'm';
        } },
        { label: '特技空翻', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-hillclimb');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.flips, 0))) + ' 次';
        } }
      ]
    },
    {
      id: 'slingshot-naiwa',
      title: '奶蛙弹弓',
      shortTitle: '奶蛙弹弓',
      emoji: '🎯',
      boardTitle: '奶蛙弹弓战绩榜 · TOP 10',
      metricLabel: '弹弓总分',
      unit: '分',
      coverImage: './games/slingshot-naiwa/cover.svg',
      playPath: './games/slingshot-naiwa/index.html',
      enabled: true,
      description: '统计奶蛙弹弓累计总分、通关数与星级评定。',
      columns: [
        { label: '通关数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'slingshot-naiwa');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.cleared, 0))) + ' / 8 关';
        } },
        { label: '累计星数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'slingshot-naiwa');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.stars, 0))) + ' ★';
        } }
      ]
    },
    {
      id: 'naiwa-hook',
      title: '奶蛙飞索',
      shortTitle: '奶蛙飞索',
      emoji: '🪢',
      boardTitle: '奶蛙飞索连荡榜 · TOP 10',
      metricLabel: '飞索总分',
      unit: '分',
      coverImage: './games/naiwa-hook/cover.svg',
      playPath: './games/naiwa-hook/index.html',
      enabled: true,
      description: '统计奶蛙飞索最高积分、无尽飞跃距离与最高连荡倍率。',
      columns: [
        { label: '飞行距离', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-hook');
          var m = (e && e.meta) || {};
          if (typeof m.distance === 'number' && m.distance >= 0) {
            return Math.floor(safeNum(m.distance, 0)) + ' m';
          }
          return '第 ' + Math.max(1, Math.floor(safeNum(m.stage, 1))) + ' 关';
        } },
        { label: '最高连荡', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-hook');
          return 'x' + Math.max(1, Math.floor(safeNum(e.meta && e.meta.bestCombo, 1)));
        } }
      ]
    },
    {
      id: 'naiwa-brick',
      title: '奶蛙弹球破砖机',
      shortTitle: '弹球破砖',
      emoji: '⚡',
      boardTitle: '奶蛙弹球破砖机波次榜 · TOP 10',
      metricLabel: '破砖总分',
      unit: '分',
      coverImage: './games/naiwa-brick/cover.svg',
      playPath: './games/naiwa-brick/index.html',
      enabled: true,
      description: '统计奶蛙弹球破砖机最高得分、抵达波次、弹球数与单回合最高连击。',
      columns: [
        { label: '波次 / 球数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-brick');
          var m = (e && e.meta) || {};
          return '第' + Math.max(1, Math.floor(safeNum(m.wave, 1))) + '波 · ' + Math.max(1, Math.floor(safeNum(m.balls, 5))) + '球';
        } },
        { label: '最高连击', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-brick');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.maxCombo, 0))) + ' 连击';
        } }
      ]
    },
    {
      id: 'naiwa-pixel-smash',
      title: '霓虹碎砖风暴',
      shortTitle: '霓虹碎砖',
      emoji: '🧱',
      boardTitle: '霓虹碎砖风暴碎砖榜 · TOP 10',
      metricLabel: '碎砖总分',
      unit: '分',
      coverImage: './games/naiwa-pixel-smash/cover.svg?v=3',
      playPath: './games/naiwa-pixel-smash/index.html',
      enabled: true,
      description: '统计霓虹碎砖风暴最高得分、抵达关卡、击碎霓虹微砖数与最高连击。',
      columns: [
        { label: '关卡 / 碎砖', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-pixel-smash');
          var m = (e && e.meta) || {};
          return '第' + Math.max(1, Math.floor(safeNum(m.stage, 1))) + '关 · ' + Math.max(0, Math.floor(safeNum(m.bricks, 0))) + '砖';
        } },
        { label: '最高连击', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-pixel-smash');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.maxCombo, 0))) + ' 连击';
        } }
      ]
    },
    {
      id: 'burning-naiwa',
      title: '燃烧的奶蛙',
      shortTitle: '燃烧奶蛙',
      emoji: '🔥',
      boardTitle: '燃烧的奶蛙守城榜 · TOP 10',
      metricLabel: '守城总分',
      unit: '分',
      coverImage: './games/burning-naiwa/cover.svg?v=3',
      playPath: './games/burning-naiwa/index.html',
      enabled: true,
      description: '统计燃烧的奶蛙最高守城积分、防守波次、击退妖虫与燃烧弹命中数。',
      columns: [
        { label: '防守波次', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'burning-naiwa');
          var m = (e && e.meta) || {};
          return '第' + Math.max(1, Math.floor(safeNum(m.wave, 1))) + '波 · ' + Math.max(0, Math.floor(safeNum(m.bosses, 0))) + '王';
        } },
        { label: '击杀 / 燃弹', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'burning-naiwa');
          var m = (e && e.meta) || {};
          return Math.max(0, Math.floor(safeNum(m.kills, 0))) + '杀 · ' + Math.max(0, Math.floor(safeNum(m.burningShots, 0))) + '燃';
        } }
      ]
    },
    {
      id: 'naiwa-gate-rush',
      title: '奶蛙冲冲冲',
      shortTitle: '奶蛙冲冲',
      emoji: '🔫',
      boardTitle: '奶蛙冲冲冲战绩榜 · TOP 10',
      metricLabel: '冲关总分',
      unit: '分',
      coverImage: './games/naiwa-gate-rush/cover.svg?v=2',
      playPath: './games/naiwa-gate-rush/index.html',
      enabled: true,
      description: '统计奶蛙冲冲冲最高总分、推进关卡、巅峰兵力与击破 Boss 数。',
      columns: [
        { label: '关卡 / Boss', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-gate-rush');
          var m = (e && e.meta) || {};
          return '第' + Math.max(1, Math.floor(safeNum(m.stage, 1))) + '关 · ' + Math.max(0, Math.floor(safeNum(m.bosses, 0))) + 'Boss';
        } },
        { label: '巅峰兵力', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-gate-rush');
          return '×' + Math.max(1, Math.floor(safeNum(e.meta && e.meta.maxSquad, 1))) + ' 兵';
        } }
      ]
    },
    {
      id: 'save-naiwa',
      title: '救救奶蛙',
      shortTitle: '救救奶蛙',
      emoji: '🐝',
      boardTitle: '救救奶蛙护盾榜 · TOP 10',
      metricLabel: '营救总分',
      unit: '分',
      coverImage: './games/save-naiwa/cover.svg?v=2',
      playPath: './games/save-naiwa/index.html',
      enabled: true,
      description: '统计救救奶蛙累计总分、通过关卡数与三星收集总数。',
      columns: [
        { label: '通关进度', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'save-naiwa');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.cleared, 0))) + ' / 10 关';
        } },
        { label: '累计星数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'save-naiwa');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.stars, 0))) + ' ★';
        } }
      ]
    },
    {
      id: 'naiwa-tower-math',
      title: '奶蛙爬塔比大小',
      shortTitle: '爬塔算术',
      emoji: '⚔️',
      boardTitle: '奶蛙爬塔比大小战力榜 · TOP 10',
      metricLabel: '爬塔总分',
      unit: '分',
      coverImage: './games/naiwa-tower-math/cover.svg?v=2',
      playPath: './games/naiwa-tower-math/index.html',
      enabled: true,
      description: '统计奶蛙爬塔比大小累计总分、通关数与巅峰战力值。',
      columns: [
        { label: '通关进度', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-tower-math');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.cleared, 0))) + ' / 10 关';
        } },
        { label: '巅峰战力', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-tower-math');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.maxPower, 0))) + ' 战力';
        } }
      ]
    },
    {
      id: 'naiwa-black-hole',
      title: '黑洞大嘴奶蛙',
      shortTitle: '黑洞大嘴',
      emoji: '🌀',
      boardTitle: '黑洞大嘴奶蛙吞噬榜 · TOP 10',
      metricLabel: '吞噬总分',
      unit: '分',
      coverImage: './games/naiwa-black-hole/cover.svg?v=2',
      playPath: './games/naiwa-black-hole/index.html',
      enabled: true,
      description: '统计黑洞大嘴奶蛙 90 秒吞噬最高分、进化等级、吞噬件数与全场排名。',
      columns: [
        { label: '等级 / 排名', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-black-hole');
          var m = (e && e.meta) || {};
          return 'Lv.' + Math.max(1, Math.floor(safeNum(m.level, 1))) + ' · 第' + Math.max(1, Math.floor(safeNum(m.rank, 1))) + '名';
        } },
        { label: '吞噬总数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-black-hole');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.swallowed, 0))) + ' 件';
        } }
      ]
    },
    {
      id: 'naiwa-pull-pin',
      title: '拔针救奶蛙',
      shortTitle: '拔针救蛙',
      emoji: '📍',
      boardTitle: '拔针救奶蛙解谜榜 · TOP 10',
      metricLabel: '解谜总分',
      unit: '分',
      coverImage: './games/naiwa-pull-pin/cover.svg',
      playPath: './games/naiwa-pull-pin/index.html',
      enabled: true,
      description: '统计拔针救奶蛙累计总分、通过关卡数与三星收集总数。',
      columns: [
        { label: '通关进度', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-pull-pin');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.cleared, 0))) + ' / 10 关';
        } },
        { label: '累计星数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-pull-pin');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.stars, 0))) + ' ★';
        } }
      ]
    },
    {
      id: 'naiwa-tile-match',
      title: '奶了个蛙',
      shortTitle: '奶了个蛙',
      emoji: '🧩',
      boardTitle: '奶了个蛙三消闯关榜 · TOP 10',
      metricLabel: '三消总分',
      unit: '分',
      coverImage: './games/naiwa-tile-match/cover.svg',
      playPath: './games/naiwa-tile-match/index.html',
      enabled: true,
      description: '统计奶了个蛙累计总分、通关关卡数与最高连击数。',
      columns: [
        { label: '通关进度', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-tile-match');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.cleared, 0))) + ' / 5 关';
        } },
        { label: '最高连击', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-tile-match');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.combos, 0))) + ' 连';
        } }
      ]
    },
    {
      id: 'naiwa-parking-jam',
      title: '奶蛙停车大挪移',
      shortTitle: '停车挪移',
      emoji: '🚗',
      boardTitle: '奶蛙停车大挪移车神榜 · TOP 10',
      metricLabel: '挪车总分',
      unit: '分',
      coverImage: './games/naiwa-parking-jam/cover.svg',
      playPath: './games/naiwa-parking-jam/index.html',
      enabled: true,
      description: '统计奶蛙停车大挪移累计总分、通关关卡数、累计星数与出库车辆数。',
      columns: [
        { label: '通关 / 星数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-parking-jam');
          var m = (e && e.meta) || {};
          return Math.max(0, Math.floor(safeNum(m.cleared, 0))) + '/10关 · ' + Math.max(0, Math.floor(safeNum(m.stars, 0))) + '★';
        } },
        { label: '出库车蛙', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-parking-jam');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.carsOut, 0))) + ' 台';
        } }
      ]
    },
    {
      id: 'naiwa-ocean-eat',
      title: '奶蛙大鱼吃小鱼',
      shortTitle: '大鱼吃小鱼',
      emoji: '🐳',
      boardTitle: '奶蛙大鱼吃小鱼深海榜 · TOP 10',
      metricLabel: '深海总分',
      unit: '分',
      coverImage: './games/naiwa-ocean-eat/cover.svg',
      playPath: './games/naiwa-ocean-eat/index.html',
      enabled: true,
      description: '统计奶蛙大鱼吃小鱼最高积分、进化等级、吞食鱼数与最高连吃。',
      columns: [
        { label: '进化等级', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-ocean-eat');
          return 'Lv.' + Math.max(1, Math.floor(safeNum(e.meta && e.meta.level, 1)));
        } },
        { label: '吞食 / 连吃', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-ocean-eat');
          var m = (e && e.meta) || {};
          return Math.max(0, Math.floor(safeNum(m.eaten, 0))) + '条 · ' + Math.max(0, Math.floor(safeNum(m.maxCombo, 0))) + '连';
        } }
      ]
    },
    {
      id: 'naiwa-tower-bloxx',
      title: '奶蛙叠叠乐摩天塔',
      shortTitle: '叠叠摩天',
      emoji: '🏗️',
      boardTitle: '奶蛙叠叠乐摩天塔高度榜 · TOP 10',
      metricLabel: '摩天总分',
      unit: '分',
      coverImage: './games/naiwa-tower-bloxx/cover.svg',
      playPath: './games/naiwa-tower-bloxx/index.html',
      enabled: true,
      description: '统计奶蛙叠叠乐摩天塔最高积分、叠建层数、完美次数与最高连击。',
      columns: [
        { label: '塔高 / 完美', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-tower-bloxx');
          var m = (e && e.meta) || {};
          return Math.max(0, Math.floor(safeNum(m.floors, 0))) + '层 · ' + Math.max(0, Math.floor(safeNum(m.perfects, 0))) + '完';
        } },
        { label: '最高连击', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-tower-bloxx');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.maxCombo, 0))) + ' 连';
        } }
      ]
    }
  ];

  // -------------------- 持久化 Cookie / Storage 读写兜底 --------------------
  function readCookie(name) {
    try {
      if (typeof document === 'undefined' || !document.cookie) return null;
      var prefix = name + '=';
      var parts = document.cookie.split(';');
      for (var i = 0; i < parts.length; i++) {
        var c = parts[i].trim();
        if (c.indexOf(prefix) === 0) return decodeURIComponent(c.substring(prefix.length));
      }
    } catch (e) {}
    return null;
  }

  function writeCookie(name, val) {
    try {
      if (typeof document === 'undefined') return;
      document.cookie = name + '=' + encodeURIComponent(val) + '; path=/; max-age=315360000; SameSite=Lax';
    } catch (e) {}
  }

  function readStorage(key) {
    try {
      if (global.localStorage) return global.localStorage.getItem(key);
    } catch (e) {}
    return null;
  }

  function writeStorage(key, val) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(key, val);
        return true;
      }
    } catch (e) {}
    return false;
  }

  function readJsonStorage(key, fallback) {
    try {
      var raw = readStorage(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeJsonStorage(key, val) {
    try {
      writeStorage(key, JSON.stringify(val));
    } catch (e) {}
  }

  function generateUniqueUid() {
    var nowStr = String(Date.now());
    var timePart = nowStr.slice(-6, -1);
    var randNum = 0;
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      var arr = new Uint32Array(2);
      global.crypto.getRandomValues(arr);
      randNum = (arr[0] % 9000000) + 1000000;
    } else {
      randNum = Math.floor(1000000 + Math.random() * 9000000);
    }
    var randStr = String(randNum);
    var uid = randStr.charAt(0) + timePart + randStr.slice(1, 7);
    while (uid.length < 12) uid += String(Math.floor(Math.random() * 10));
    return uid.slice(0, 12);
  }

  function isValidUid(uid) {
    return typeof uid === 'string' && /^\d{10,16}$/.test(uid);
  }

  var cachedUid = null;

  function getUid() {
    if (isValidUid(cachedUid)) return cachedUid;
    var fromLs = readStorage(UID_STORAGE_KEY);
    if (isValidUid(fromLs)) {
      cachedUid = fromLs;
      writeCookie(UID_COOKIE_KEY, cachedUid);
      return cachedUid;
    }
    var fromCookie = readCookie(UID_COOKIE_KEY);
    if (isValidUid(fromCookie)) {
      cachedUid = fromCookie;
      writeStorage(UID_STORAGE_KEY, cachedUid);
      return cachedUid;
    }
    cachedUid = generateUniqueUid();
    writeStorage(UID_STORAGE_KEY, cachedUid);
    writeCookie(UID_COOKIE_KEY, cachedUid);
    return cachedUid;
  }

  function getNickname() {
    var saved = readStorage(NICK_STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim().slice(0, 14);
    return '奶蛙玩家#' + getUid().slice(-4);
  }

  function setNickname(name) {
    var clean = String(name || '').trim().slice(0, 14);
    if (!clean) clean = '奶蛙玩家#' + getUid().slice(-4);
    writeStorage(NICK_STORAGE_KEY, clean);
    return clean;
  }

  // -------------------- Supabase REST API 请求与数据同步 --------------------
  function buildSupabaseHeaders(extra) {
    var h = {
      'apikey': SUPABASE_KEY,
      'Content-Type': 'application/json'
    };
    if (SUPABASE_KEY.indexOf('eyJ') === 0) {
      h['Authorization'] = 'Bearer ' + SUPABASE_KEY;
    }
    if (extra) {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) {
          h[k] = extra[k];
        }
      }
    }
    return h;
  }

  function fetchWithTimeout(url, options) {
    if (typeof fetch !== 'function') {
      return Promise.reject(new Error('fetch unavailable'));
    }
    var opts = options || {};
    if (typeof AbortController === 'function') {
      var controller = new AbortController();
      var timer = setTimeout(function () {
        try { controller.abort(); } catch (e) {}
      }, CLOUD_TIMEOUT_MS);
      opts.signal = controller.signal;
      return fetch(url, opts).finally(function () {
        clearTimeout(timer);
      });
    }
    return fetch(url, opts);
  }

  function sliceSafe(str, maxLen) {
    var s = String(str == null ? '' : str);
    if (maxLen <= 0) return '';
    if (s.length <= maxLen) return s;
    var out = s.slice(0, maxLen);
    var lastCode = out.charCodeAt(out.length - 1);
    if (lastCode >= 0xD800 && lastCode <= 0xDBFF) {
      out = out.slice(0, -1);
    }
    return out.trim();
  }

  function packCloudBadge(col0, col1, maxLen) {
    var limit = maxLen || 20;
    var budget = Math.max(2, limit - 1);
    var c0 = String(col0 == null ? '' : col0).replace(/\|/g, '/').trim() || '--';
    var c1 = String(col1 == null ? '' : col1).replace(/\|/g, '/').trim() || '--';
    if (c0.length + c1.length <= budget) {
      return c0 + '|' + c1;
    }
    var half = Math.floor(budget / 2);
    if (c1.length <= half) {
      c0 = sliceSafe(c0, budget - c1.length) || '--';
    } else if (c0.length <= half) {
      c1 = sliceSafe(c1, budget - c0.length) || '--';
    } else {
      var b0 = Math.ceil(budget / 2);
      var b1 = budget - b0;
      c0 = sliceSafe(c0, b0) || '--';
      c1 = sliceSafe(c1, b1) || '--';
    }
    if (c0.length + c1.length > budget) {
      c0 = sliceSafe(c0, Math.max(1, budget - c1.length)) || '-';
    }
    return c0 + '|' + c1;
  }

  function shortenSlopeBiome(name) {
    var raw = safeStr(name, '');
    if (!raw || raw === '--') return '松林';
    if (raw.indexOf('松林') !== -1) return '松林';
    if (raw.indexOf('红枫') !== -1) return '红枫谷';
    if (raw.indexOf('古林') !== -1) return '古林';
    return sliceSafe(raw, 3) || '松林';
  }

  function shortenCrashMap(mapName, mapId) {
    var raw = safeStr(mapName || mapId, '');
    if (!raw || raw === '--') return '工地天台';
    if (raw.indexOf('天台') !== -1 || raw.indexOf('工地') !== -1 || raw === 'rooftop') return '工地天台';
    if (raw.indexOf('采石') !== -1 || raw === 'quarry') return '采石深谷';
    if (raw.indexOf('货场') !== -1 || raw === 'freight') return '立体货场';
    if (raw.indexOf('弹射') !== -1 || raw.indexOf('测试') !== -1 || raw === 'catapult') return '弹射测试场';
    if (raw.indexOf('巨石') !== -1 || raw.indexOf('碾压') !== -1 || raw === 'boulder') return '巨石峡谷';
    return sliceSafe(raw, 5) || '工地天台';
  }

  function shortenDefenseStage(name) {
    var raw = safeStr(name, '');
    if (!raw || raw === '--') return '第一宫';
    var dotIdx = raw.indexOf('·');
    if (dotIdx !== -1) {
      var prefix = raw.slice(0, dotIdx).trim();
      if (prefix) return sliceSafe(prefix, 6) || '第一宫';
    }
    return sliceSafe(raw, 6) || '第一宫';
  }

  function buildCloudBadge(gameId, metaOrScore, maybeMeta) {
    var m = (typeof metaOrScore === 'object' && metaOrScore !== null)
      ? metaOrScore
      : (maybeMeta && typeof maybeMeta === 'object' ? maybeMeta : {});
    var col0 = '';
    var col1 = '';

    if (gameId === 'naiwa-jump') {
      var njJumps = Math.max(0, Math.floor(safeNum(m.jumps, 0)));
      var njCombo = Math.max(0, Math.floor(safeNum(m.maxCenterCombo, 0)));
      col0 = njJumps + '步';
      col1 = njCombo + '连击';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-defense') {
      var ndStage = shortenDefenseStage(m.stage);
      var ndStars = Math.max(0, Math.min(3, Math.floor(safeNum(m.stars, 0))));
      var ndWaves = Math.max(0, Math.floor(safeNum(m.wavesCleared, 0)));
      var ndKills = Math.max(0, Math.floor(safeNum(m.kills, 0)));
      if (ndStars > 0) {
        col0 = ndStage + ' ' + ndStars + '★';
      } else if (ndWaves > 0) {
        col0 = ndStage + ' ' + ndWaves + '波';
      } else {
        col0 = ndStage;
      }
      col1 = ndKills + '击破';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'tank-trouble') {
      if (m.aiName) {
        col0 = (m.duelWin ? '胜' : '战') + safeStr(m.aiName, 'Doubao');
      } else {
        col0 = safeStr(m.modeLabel, '1v1单挑');
      }
      var tt = safeNum(m.clearTime, 0);
      if (m.scoreText) {
        col1 = m.scoreText;
      } else if (tt > 0) {
        col1 = formatDuration(tt);
      } else {
        col1 = Math.max(0, Math.floor(safeNum(m.wins, 0))) + '胜';
      }
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-trial') {
      var t1 = safeNum(m.timeSec, 0);
      var tStr1 = t1 > 0 ? formatDuration(t1) : '--';
      if (m.naichongDefeated || (m.badge && String(m.badge).indexOf('弑神') !== -1)) {
        col0 = '🐛弑神';
      } else if (m.trueEnding || (m.badge && String(m.badge).indexOf('真结局') !== -1)) {
        col0 = '👑真结局';
      } else {
        col0 = tStr1;
      }
      col1 = Math.max(0, Math.floor(safeNum(m.kills, 0))) + '杀';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-trial-nightmare') {
      var t2 = safeNum(m.timeSec, 0);
      var tStr2 = t2 > 0 ? formatDuration(t2) : '--';
      if (m.naichongDefeated || (m.badge && String(m.badge).indexOf('弑神') !== -1)) {
        col0 = '🌌弑神';
      } else if (m.trueEnding || (m.badge && String(m.badge).indexOf('三兄弟') !== -1)) {
        col0 = '🔥三兄弟';
      } else {
        col0 = tStr2;
      }
      col1 = Math.max(0, Math.floor(safeNum(m.kills, 0))) + '杀';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-trial-2') {
      var r2 = safeStr(m.realm, '炼气一层');
      col0 = m.trueEnding ? '🌌弑神' : (m.victory ? ('✨' + r2) : r2);
      col1 = Math.max(0, Math.floor(safeNum(m.kills, 0))) + '斩';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-mario') {
      col0 = safeStr(m.stage, '1-1');
      col1 = formatDuration(m.clearTime);
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naigua-run') {
      var sw = Math.max(1, Math.floor(safeNum(m.maxSwarm, 1)));
      var pe = Math.max(0, Math.floor(safeNum(m.pearls, 0)));
      return packCloudBadge(sw + '只', pe + '珠', 20);
    }

    if (gameId === 'laughing-naiwa') {
      var db = Math.round(safeNum(m.maxDb, 0));
      var ls = safeNum(m.laughSec, 0);
      col0 = db > 0 ? (db + 'dB') : '--';
      col1 = ls > 0 ? (ls.toFixed(1) + 's') : '--';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-snake') {
      var len = Math.max(0, Math.floor(safeNum(m.maxLength, 0)));
      var kl = Math.max(0, Math.floor(safeNum(m.kills, 0)));
      col0 = safeStr(m.mode, '3分钟争霸');
      col1 = len + '节·' + kl + '杀';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-shooter') {
      col0 = safeStr(m.stage, '1关');
      col1 = Math.max(0, Math.floor(safeNum(m.kills, 0))) + '杀';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-war') {
      var wst = safeStr(m.stage, '战役');
      var wStars = Math.max(0, Math.floor(safeNum(m.stars, 0)));
      col0 = wStars > 0 ? (wst + ' ' + wStars + '★') : wst;
      col1 = formatDuration(m.clearTime);
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-quest') {
      var qst = safeStr(m.stage, '1关');
      var qgr = safeStr(m.grade, '');
      col0 = (qgr && qgr !== '--') ? (qst + '(' + qgr + ')') : qst;
      col1 = Math.max(0, Math.floor(safeNum(m.maxCombo, 0))) + '连';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-crisis') {
      if (m.cleared) {
        col0 = '10/10全通';
      } else {
        var cw = Math.max(1, Math.min(10, Math.floor(safeNum(m.wave, 1))));
        col0 = '第' + cw + '/10轮';
      }
      var clv = Math.max(1, Math.floor(safeNum(m.level, 1)));
      var ck = Math.max(0, Math.floor(safeNum(m.kills, 0)));
      col1 = 'LV.' + clv + '·' + ck + '杀';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-puzzle') {
      var cl = Math.max(0, Math.floor(safeNum(m.clearedLevels || m.level, 0)));
      col0 = (m.allCleared || cl >= 7) ? '7/7全通' : (cl + '/7关');
      var pt = safeNum(m.totalTimeSec || m.clearTimeSec, 0);
      var pc = Math.max(0, Math.floor(safeNum(m.maxCombo, 0)));
      if (pt > 0) {
        col1 = pt >= 60 ? formatDuration(pt) : (pt.toFixed(1) + 's');
      } else if (pc > 0) {
        col1 = pc + '连';
      } else {
        col1 = '--';
      }
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-slope') {
      var sDist = Math.max(0, Math.floor(safeNum(m.distanceM || m.distance, 0)));
      var sMult = Math.max(1, Math.floor(safeNum(m.maxMultiplier, 1)));
      var sBio = shortenSlopeBiome(m.biome);
      var sFlips = Math.max(0, Math.floor(safeNum(m.flips, 0)));
      col0 = sDist + 'm x' + sMult;
      col1 = sBio + '·' + sFlips + '翻';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'thunder-crash') {
      var tcMap = shortenCrashMap(m.mapName, m.mapId);
      var tcCombo = Math.max(1, Math.floor(safeNum(m.maxCombo, 1)));
      var tcHits = Math.max(0, Math.floor(safeNum(m.hitCount, 0)));
      col0 = tcMap;
      col1 = tcCombo + '连·' + tcHits + '撞';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-run-3d') {
      var r3Dist = Math.max(0, Math.floor(safeNum(m.distance || m.distanceM, 0)));
      var r3Skin = safeStr(m.skin, '奶蛙');
      if (r3Skin === '--') r3Skin = '奶蛙';
      r3Skin = sliceSafe(r3Skin, 2) || '奶蛙';
      var r3Rages = Math.max(0, Math.floor(safeNum(m.rages, 0)));
      var r3Fp = Math.max(0, Math.floor(safeNum(m.footprints, 0)));
      col0 = r3Dist + 'm·' + r3Skin;
      col1 = r3Rages + '暴·' + r3Fp + '印';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'mochi-merge') {
      var mmTier = Math.max(1, Math.min(9, Math.floor(safeNum(m.maxTier, 1))));
      var mmName = sliceSafe(safeStr(m.maxTierName, '小鸡'), 4);
      var mmMerges = Math.max(0, Math.floor(safeNum(m.merges, 0)));
      var mmCombo = Math.max(0, Math.floor(safeNum(m.maxCombo, 0)));
      col0 = (mmTier >= 9 ? '👑' : mmTier + '阶') + mmName;
      col1 = mmMerges + '合·' + mmCombo + '连';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'claw-machine') {
      var cmRare = sliceSafe(safeStr(m.rarestName, '扭蛋'), 6);
      var cmCaught = Math.max(0, Math.floor(safeNum(m.caught, 0)));
      var cmStreak = Math.max(0, Math.floor(safeNum(m.bestStreak, 0)));
      col0 = cmRare;
      col1 = cmCaught + '只·' + cmStreak + '连';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'neon-pinball') {
      var npWave = Math.max(1, Math.floor(safeNum(m.wave, 1)));
      var npCombo = Math.max(0, Math.floor(safeNum(m.maxCombo, 0)));
      var npRelics = Math.max(0, Math.floor(safeNum(m.relics, 0)));
      col0 = '第' + npWave + '波';
      col1 = npCombo + '连·' + npRelics + '遗物';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'piano-tiles') {
      var ptMode = sliceSafe(safeStr(m.modeLabel, '街机无尽'), 6);
      var ptCombo = Math.max(0, Math.floor(safeNum(m.maxCombo, 0)));
      var ptTps = safeNum(m.tps, 0).toFixed(1);
      col0 = ptMode;
      col1 = ptCombo + '连·' + ptTps + '/s';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-hillclimb') {
      col0 = sliceSafe(safeStr(m.stageLabel, '草原'), 4) + '·' + Math.max(0, Math.floor(safeNum(m.distance, 0))) + 'm';
      col1 = Math.max(0, Math.floor(safeNum(m.flips, 0))) + '空翻';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'slingshot-naiwa') {
      col0 = Math.max(0, Math.floor(safeNum(m.cleared, 0))) + '/8关';
      col1 = Math.max(0, Math.floor(safeNum(m.stars, 0))) + '★';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-hook') {
      col0 = '第' + Math.max(1, Math.floor(safeNum(m.stage, 1))) + '关';
      col1 = 'x' + Math.max(1, Math.floor(safeNum(m.bestCombo, 1))) + '连荡';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-brick') {
      col0 = '第' + Math.max(1, Math.floor(safeNum(m.wave, 1))) + '波·' + Math.max(1, Math.floor(safeNum(m.balls, 5))) + '球';
      col1 = Math.max(0, Math.floor(safeNum(m.maxCombo, 0))) + '连';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-pixel-smash') {
      col0 = '第' + Math.max(1, Math.floor(safeNum(m.stage, 1))) + '关·' + Math.max(0, Math.floor(safeNum(m.bricks, 0))) + '砖';
      col1 = Math.max(0, Math.floor(safeNum(m.maxCombo, 0))) + '连';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'burning-naiwa') {
      col0 = '第' + Math.max(1, Math.floor(safeNum(m.wave, 1))) + '波·' + Math.max(0, Math.floor(safeNum(m.bosses, 0))) + '王';
      col1 = Math.max(0, Math.floor(safeNum(m.kills, 0))) + '杀·' + Math.max(0, Math.floor(safeNum(m.burningShots, 0))) + '燃';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-gate-rush') {
      col0 = '第' + Math.max(1, Math.floor(safeNum(m.stage, 1))) + '关·' + Math.max(0, Math.floor(safeNum(m.bosses, 0))) + '王';
      col1 = '×' + Math.max(1, Math.floor(safeNum(m.maxSquad, 1))) + '兵';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'save-naiwa') {
      col0 = Math.max(0, Math.floor(safeNum(m.cleared, 0))) + '/10关';
      col1 = Math.max(0, Math.floor(safeNum(m.stars, 0))) + '★';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-tower-math') {
      col0 = Math.max(0, Math.floor(safeNum(m.cleared, 0))) + '/10关';
      col1 = Math.max(0, Math.floor(safeNum(m.maxPower, 0))) + '战力';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-black-hole') {
      col0 = 'Lv.' + Math.max(1, Math.floor(safeNum(m.level, 1))) + '·#' + Math.max(1, Math.floor(safeNum(m.rank, 1)));
      col1 = Math.max(0, Math.floor(safeNum(m.swallowed, 0))) + '吞';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-pull-pin') {
      col0 = Math.max(0, Math.floor(safeNum(m.cleared, 0))) + '/10关';
      col1 = Math.max(0, Math.floor(safeNum(m.stars, 0))) + '★';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-tile-match') {
      col0 = Math.max(0, Math.floor(safeNum(m.cleared, 0))) + '/5关';
      col1 = Math.max(0, Math.floor(safeNum(m.combos, 0))) + '连';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-parking-jam') {
      col0 = Math.max(0, Math.floor(safeNum(m.cleared, 0))) + '/10关·' + Math.max(0, Math.floor(safeNum(m.stars, 0))) + '★';
      col1 = Math.max(0, Math.floor(safeNum(m.carsOut, 0))) + '台';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-ocean-eat') {
      col0 = 'Lv.' + Math.max(1, Math.floor(safeNum(m.level, 1)));
      col1 = Math.max(0, Math.floor(safeNum(m.eaten, 0))) + '条·' + Math.max(0, Math.floor(safeNum(m.maxCombo, 0))) + '连';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-tower-bloxx') {
      col0 = Math.max(0, Math.floor(safeNum(m.floors, 0))) + '层·' + Math.max(0, Math.floor(safeNum(m.perfects, 0))) + '完';
      col1 = Math.max(0, Math.floor(safeNum(m.maxCombo, 0))) + '连';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === COIN_BOARD_ID) {
      return buildCoinCloudBadge(safeNum(m.balance, 0), safeNum(m.totalEarned, 0));
    }

    var fallback = safeStr(m.badge, '');
    if (fallback === '--') fallback = '';
    if (fallback.indexOf('|') !== -1) {
      var idx = fallback.indexOf('|');
      return packCloudBadge(fallback.slice(0, idx), fallback.slice(idx + 1), 20);
    }
    return sliceSafe(fallback, 20);
  }

  function getMyCloudIdSet() {
    var arr = readJsonStorage(CLOUD_MY_IDS_STORAGE_KEY, []);
    var map = {};
    if (Array.isArray(arr)) {
      for (var i = 0; i < arr.length; i++) {
        map[String(arr[i])] = true;
      }
    }
    return map;
  }

  function recordMyCloudId(cloudId) {
    if (cloudId === null || cloudId === undefined) return;
    var idStr = String(cloudId);
    var arr = readJsonStorage(CLOUD_MY_IDS_STORAGE_KEY, []);
    if (!Array.isArray(arr)) arr = [];
    if (arr.indexOf(idStr) === -1) {
      arr.push(idStr);
      if (arr.length > 300) arr = arr.slice(-300);
      writeJsonStorage(CLOUD_MY_IDS_STORAGE_KEY, arr);
    }
  }

  function getSyncedRunSet() {
    var arr = readJsonStorage(CLOUD_SYNCED_RUNS_KEY, []);
    var map = {};
    if (Array.isArray(arr)) {
      for (var i = 0; i < arr.length; i++) {
        map[String(arr[i])] = true;
      }
    }
    return map;
  }

  function recordSyncedRunId(runId) {
    if (!runId) return;
    var rStr = String(runId);
    var arr = readJsonStorage(CLOUD_SYNCED_RUNS_KEY, []);
    if (!Array.isArray(arr)) arr = [];
    if (arr.indexOf(rStr) === -1) {
      arr.push(rStr);
      if (arr.length > 300) arr = arr.slice(-300);
      writeJsonStorage(CLOUD_SYNCED_RUNS_KEY, arr);
    }
  }

  function normalizeCloudRow(row, myCloudIds, myUid, fallbackGameId) {
    if (!row || typeof row !== 'object') return null;
    var cid = row.id !== undefined && row.id !== null ? String(row.id) : '';
    var score = Math.max(0, Math.floor(safeNum(row.score, 0)));
    if (score <= 0) return null;
    var isMine = !!(cid && myCloudIds[cid]);
    var badgeStr = safeStr(row.badge, '');
    if (badgeStr === '--') badgeStr = '';
    var gid = safeStr(row.game_id || fallbackGameId, '');
    if (gid === '--') gid = '';
    var ts = row.created_at ? new Date(row.created_at).getTime() : Date.now();
    if (!isFinite(ts) || isNaN(ts)) ts = Date.now();
    return {
      runId: cid ? ('cloud_' + cid) : ('cloud_' + score + '_' + ts),
      cloudId: cid,
      gameId: gid,
      uid: isMine ? myUid : (cid ? ('cloud_' + cid) : 'cloud_guest'),
      nickname: safeStr(row.nickname, '奶蛙玩家').slice(0, 16),
      score: score,
      badge: badgeStr,
      isCloud: true,
      isMe: isMine,
      meta: { badge: badgeStr, gameId: gid },
      updatedAt: ts
    };
  }

  function readCloudBoards() {
    var parsed = readJsonStorage(CLOUD_BOARDS_STORAGE_KEY, {});
    return parsed && typeof parsed === 'object' ? parsed : {};
  }

  function saveCloudBoards(boards) {
    writeJsonStorage(CLOUD_BOARDS_STORAGE_KEY, boards || {});
  }

  function notifyBoardListeners(gameId) {
    for (var i = 0; i < boardListeners.length; i++) {
      try {
        boardListeners[i](gameId, cloudStatus);
      } catch (e) {}
    }
    if (typeof document !== 'undefined') {
      if (modalCurrentGameId && (!gameId || gameId === modalCurrentGameId)) {
        var overlay = document.getElementById('playroomLbModalOverlay');
        if (overlay) {
          refreshOpenModal(modalCurrentGameId);
        }
      }
      if (!gameId || gameId === COIN_BOARD_ID) {
        var coinOverlay = document.getElementById('playroomCoinLbModalOverlay');
        if (coinOverlay) {
          refreshOpenCoinModal();
        }
      }
    }
  }

  function allowsCloudScore(gameId) {
    var gid = safeStr(gameId, '');
    if (!gid || gid === '--') return false;
    if (gid === COIN_BOARD_ID) return true;
    for (var i = 0; i < LEADERBOARD_GAMES.length; i++) {
      if (LEADERBOARD_GAMES[i].id === gid && LEADERBOARD_GAMES[i].enabled !== false) {
        return true;
      }
    }
    return false;
  }

  function isCurrentUpload(item) {
    if (!item || typeof item !== 'object') return false;
    var patchTag = item.clientPatch || item.syncEpoch;
    if (patchTag !== CURRENT_SYNC_EPOCH) return false;
    var body = item.body;
    return !!body && typeof body === 'object' && !Array.isArray(body) &&
      Object.keys(body).length === 4 &&
      typeof body.game_id === 'string' && !!body.game_id.trim() && body.game_id.length <= 40 &&
      allowsCloudScore(body.game_id) &&
      typeof body.nickname === 'string' && !!body.nickname && body.nickname.length <= 16 &&
      Number.isInteger(body.score) && body.score > 0 && body.score <= 99999999 &&
      typeof body.badge === 'string' && body.badge.length <= 20;
  }

  function readCurrentPendingUploads() {
    var raw = readStorage(PENDING_UPLOADS_KEY);
    if (raw === null) return [];
    var queue;
    try { queue = JSON.parse(raw); } catch (e) {}
    var currentQueue = Array.isArray(queue) ? queue.filter(isCurrentUpload) : [];
    if (!Array.isArray(queue) || currentQueue.length !== queue.length) {
      writeJsonStorage(PENDING_UPLOADS_KEY, currentQueue);
    }
    return currentQueue;
  }

  function enqueuePendingUpload(item) {
    if (!IS_PROD_ENV) return;
    var queue = readCurrentPendingUploads();
    queue.push(item);
    if (queue.length > 30) queue = queue.slice(-30);
    writeJsonStorage(PENDING_UPLOADS_KEY, queue);
  }

  function uploadPayloadToSupabase(item) {
    if (!IS_PROD_ENV) return Promise.resolve(false);
    if (!isCurrentUpload(item)) return Promise.resolve(false);
    var gameId = item.body.game_id;

    return fetchWithTimeout(SUPABASE_REST_URL, {
      method: 'POST',
      headers: buildSupabaseHeaders({ 'Prefer': 'return=representation' }),
      body: JSON.stringify(item.body)
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      cloudStatus.online = true;
      return res.json().catch(function () { return []; });
    }).then(function (rows) {
      if (Array.isArray(rows) && rows.length > 0 && rows[0].id !== undefined) {
        recordMyCloudId(rows[0].id);
        if (item.localRunId) recordSyncedRunId(item.localRunId);
        var boards = readCloudBoards();
        var cur = Array.isArray(boards[gameId]) ? boards[gameId] : [];
        cur.push(rows[0]);
        cur.sort(function (a, b) {
          var ds = safeNum(b.score, 0) - safeNum(a.score, 0);
          if (ds !== 0) return ds;
          return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
        });
        boards[gameId] = cur.slice(0, TOP_LIMIT);
        saveCloudBoards(boards);
      } else if (item.localRunId) {
        recordSyncedRunId(item.localRunId);
      }
      syncLeaderboard(gameId);
      return true;
    });
  }

  function flushPendingUploads() {
    if (!IS_PROD_ENV) return Promise.resolve();
    var queue = readCurrentPendingUploads();
    if (isFlushingQueue || queue.length === 0) return Promise.resolve();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve();

    isFlushingQueue = true;
    writeJsonStorage(PENDING_UPLOADS_KEY, []);

    var remaining = [];
    var idx = 0;

    function next() {
      if (idx >= queue.length) {
        if (remaining.length > 0) {
          var merged = remaining.concat(readCurrentPendingUploads());
          writeJsonStorage(PENDING_UPLOADS_KEY, merged.slice(-30));
        }
        isFlushingQueue = false;
        return Promise.resolve();
      }
      var current = queue[idx++];
      return uploadPayloadToSupabase(current).catch(function () {
        cloudStatus.online = false;
        remaining.push(current);
      }).then(next);
    }

    return next();
  }

  function syncLeaderboard(gameId) {
    if (!gameId) return Promise.resolve(getLeaderboard(gameId));
    cloudStatus.syncing = true;
    var rowLimit = gameId === COIN_BOARD_ID ? 50 : TOP_LIMIT;
    var query = '?game_id=eq.' + encodeURIComponent(gameId) +
      '&select=id,game_id,nickname,score,badge,created_at' +
      '&order=score.desc,created_at.asc&limit=' + rowLimit;

    return fetchWithTimeout(SUPABASE_REST_URL + query, {
      method: 'GET',
      headers: buildSupabaseHeaders()
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (rows) {
      cloudStatus.online = true;
      cloudStatus.syncing = false;
      cloudStatus.lastSyncAt = Date.now();
      var boards = readCloudBoards();
      boards[gameId] = Array.isArray(rows) ? rows.slice(0, rowLimit) : [];
      saveCloudBoards(boards);
      notifyBoardListeners(gameId);
      return gameId === COIN_BOARD_ID ? getCoinLeaderboard() : getLeaderboard(gameId);
    }).catch(function () {
      cloudStatus.online = false;
      cloudStatus.syncing = false;
      notifyBoardListeners(gameId);
      return gameId === COIN_BOARD_ID ? getCoinLeaderboard() : getLeaderboard(gameId);
    });
  }

  function syncAllLeaderboards() {
    cloudStatus.syncing = true;
    var existingBoards = readCloudBoards();
    var grouped = {};
    var targetGames = [];
    for (var g = 0; g < LEADERBOARD_GAMES.length; g++) {
      var cfg = LEADERBOARD_GAMES[g];
      grouped[cfg.id] = Array.isArray(existingBoards[cfg.id]) ? existingBoards[cfg.id].slice(0, TOP_LIMIT) : [];
      if (cfg.enabled !== false && allowsCloudScore(cfg.id)) {
        targetGames.push(cfg.id);
      }
    }

    if (targetGames.length === 0) {
      cloudStatus.syncing = false;
      notifyBoardListeners(null);
      return Promise.resolve(grouped);
    }

    var successCount = 0;
    var tasks = targetGames.map(function (gameId) {
      var query = '?game_id=eq.' + encodeURIComponent(gameId) +
        '&select=id,game_id,nickname,score,badge,created_at' +
        '&order=score.desc,created_at.asc&limit=' + TOP_LIMIT;

      return fetchWithTimeout(SUPABASE_REST_URL + query, {
        method: 'GET',
        headers: buildSupabaseHeaders()
      }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      }).then(function (rows) {
        successCount += 1;
        grouped[gameId] = Array.isArray(rows) ? rows.slice(0, TOP_LIMIT) : [];
      }).catch(function () {
        // 单款游戏请求失败不影响其他游戏同步，保留该游戏已有缓存
      });
    });

    return Promise.all(tasks).then(function () {
      cloudStatus.syncing = false;
      if (successCount > 0) {
        cloudStatus.online = true;
        cloudStatus.lastSyncAt = Date.now();
        saveCloudBoards(grouped);
      } else {
        cloudStatus.online = false;
      }
      notifyBoardListeners(null);
      return grouped;
    });
  }

  // -------------------- 多游戏 Top 10 排行榜本地 + 云端融合存取 --------------------
  function readAllBoards() {
    try {
      var raw = readStorage(BOARD_STORAGE_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveAllBoards(boards) {
    try {
      writeStorage(BOARD_STORAGE_KEY, JSON.stringify(boards));
    } catch (e) {}
  }

  function sanitizeMeta(rawMeta) {
    var out = {};
    if (!rawMeta || typeof rawMeta !== 'object') return out;
    for (var k in rawMeta) {
      if (!Object.prototype.hasOwnProperty.call(rawMeta, k)) continue;
      var val = rawMeta[k];
      if (typeof val === 'number') {
        out[k] = isFinite(val) && !isNaN(val) ? val : 0;
      } else if (typeof val === 'boolean') {
        out[k] = val;
      } else if (typeof val === 'string') {
        var t = val.trim();
        if (t && t !== 'undefined' && t !== 'null' && t !== 'NaN') out[k] = t.slice(0, 40);
      }
    }
    return out;
  }

  function normalizeEntry(entry) {
    if (!entry || typeof entry !== 'object') return null;
    var uid = String(entry.uid || '');
    if (!isValidUid(uid)) return null;
    var score = Math.max(0, Math.floor(safeNum(entry.score, 0)));
    var meta = sanitizeMeta(entry.meta);
    return {
      runId: safeStr(entry.runId, uid + '_' + safeNum(entry.updatedAt, 0)),
      uid: uid,
      nickname: safeStr(entry.nickname, '奶蛙玩家#' + uid.slice(-4)),
      score: score,
      maxSwarm: Math.max(1, Math.floor(safeNum(entry.maxSwarm || meta.maxSwarm, 1))),
      pearls: Math.max(0, Math.floor(safeNum(entry.pearls || meta.pearls, 0))),
      vehicles: Math.max(0, Math.floor(safeNum(entry.vehicles || meta.vehicles, 0))),
      meta: meta,
      updatedAt: safeNum(entry.updatedAt, Date.now())
    };
  }

  function getLocalLeaderboard(gameId) {
    var boards = readAllBoards();
    var list = Array.isArray(boards[gameId]) ? boards[gameId] : [];
    var clean = [];
    for (var i = 0; i < list.length; i++) {
      var item = normalizeEntry(list[i]);
      if (item) clean.push(item);
    }
    clean.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.updatedAt - b.updatedAt;
    });
    return clean.slice(0, TOP_LIMIT);
  }

  function getLeaderboard(gameId) {
    var myUid = getUid();
    var myCloudIds = getMyCloudIdSet();
    var syncedRuns = getSyncedRunSet();

    var cloudBoards = readCloudBoards();
    var rawCloudList = Array.isArray(cloudBoards[gameId]) ? cloudBoards[gameId] : [];
    var merged = [];
    var seenCloudIds = {};

    for (var i = 0; i < rawCloudList.length; i++) {
      var cItem = normalizeCloudRow(rawCloudList[i], myCloudIds, myUid, gameId);
      if (cItem) {
        if (cItem.cloudId) {
          if (seenCloudIds[cItem.cloudId]) continue;
          seenCloudIds[cItem.cloudId] = true;
        }
        merged.push(cItem);
      }
    }

    var localList = getLocalLeaderboard(gameId);
    for (var j = 0; j < localList.length; j++) {
      var lItem = localList[j];
      if (syncedRuns[lItem.runId]) continue;
      merged.push(lItem);
    }

    merged.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.updatedAt - b.updatedAt;
    });
    return merged.slice(0, TOP_LIMIT);
  }

  // -------------------- 【奶盖】立体软陶 SVG 图标 & 单字母格式化 --------------------
  function getNaigaiIconSvg(size, uidPrefix) {
    var sz = Math.max(12, Math.round(safeNum(size, 24)));
    var p = (uidPrefix !== undefined && uidPrefix !== null && String(uidPrefix).trim())
      ? String(uidPrefix).trim().replace(/[^a-zA-Z0-9_-]/g, '')
      : '';
    if (!p) {
      naigaiSvgSeq += 1;
      p = 'ng' + naigaiSvgSeq;
    }
    var idShd = p + '_shd';
    var idCup = p + '_cup';
    var idCupHl = p + '_cuphl';
    var idFoam = p + '_foam';
    var idDrip = p + '_drip';
    var idSwirl = p + '_swirl';
    var idCaramel = p + '_crml';

    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="' + sz + '" height="' + sz + '" role="img" aria-label="奶盖" style="display:inline-block;vertical-align:middle;flex-shrink:0;">' +
      '<defs>' +
        '<radialGradient id="' + idShd + '" cx="50%" cy="50%" r="50%">' +
          '<stop offset="0%" stop-color="#6B3A10" stop-opacity="0.34"/>' +
          '<stop offset="68%" stop-color="#8C4E18" stop-opacity="0.14"/>' +
          '<stop offset="100%" stop-color="#8C4E18" stop-opacity="0"/>' +
        '</radialGradient>' +
        '<linearGradient id="' + idCup + '" x1="16%" y1="12%" x2="86%" y2="92%">' +
          '<stop offset="0%" stop-color="#F2B85B"/>' +
          '<stop offset="36%" stop-color="#DC8D2E"/>' +
          '<stop offset="76%" stop-color="#B55F16"/>' +
          '<stop offset="100%" stop-color="#8A410C"/>' +
        '</linearGradient>' +
        '<radialGradient id="' + idCupHl + '" cx="32%" cy="34%" r="60%">' +
          '<stop offset="0%" stop-color="#FFE7B3" stop-opacity="0.72"/>' +
          '<stop offset="55%" stop-color="#F9C971" stop-opacity="0.22"/>' +
          '<stop offset="100%" stop-color="#F9C971" stop-opacity="0"/>' +
        '</radialGradient>' +
        '<radialGradient id="' + idFoam + '" cx="34%" cy="24%" r="72%">' +
          '<stop offset="0%" stop-color="#FFFFFF"/>' +
          '<stop offset="46%" stop-color="#FFFBF2"/>' +
          '<stop offset="78%" stop-color="#F4E8D4"/>' +
          '<stop offset="100%" stop-color="#E2D0B4"/>' +
        '</radialGradient>' +
        '<linearGradient id="' + idDrip + '" x1="50%" y1="0%" x2="50%" y2="100%">' +
          '<stop offset="0%" stop-color="#FFFDF8" stop-opacity="0"/>' +
          '<stop offset="58%" stop-color="#E9D8BE" stop-opacity="0.45"/>' +
          '<stop offset="100%" stop-color="#D2BC9C" stop-opacity="0.72"/>' +
        '</linearGradient>' +
        '<radialGradient id="' + idSwirl + '" cx="36%" cy="28%" r="70%">' +
          '<stop offset="0%" stop-color="#FFFFFF"/>' +
          '<stop offset="55%" stop-color="#FFF9EC"/>' +
          '<stop offset="100%" stop-color="#E7D6BC"/>' +
        '</radialGradient>' +
        '<linearGradient id="' + idCaramel + '" x1="20%" y1="10%" x2="85%" y2="90%">' +
          '<stop offset="0%" stop-color="#FFE082"/>' +
          '<stop offset="48%" stop-color="#F2A92C"/>' +
          '<stop offset="100%" stop-color="#C86D12"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<ellipse cx="32" cy="57.5" rx="19.5" ry="4.4" fill="url(#' + idShd + ')"/>' +
      '<path d="M13 30.5 C13 27.2 51 27.2 51 30.5 L47.4 49.4 C46.7 53.9 40.5 56.4 32 56.4 C23.5 56.4 17.3 53.9 16.6 49.4 Z" fill="url(#' + idCup + ')"/>' +
      '<path d="M15.2 32.5 C15.2 30 48.8 30 48.8 32.5 L46 48.5 C45.4 52.1 40 54.4 32 54.4 C24 54.4 18.6 52.1 18 48.5 Z" fill="url(#' + idCupHl + ')"/>' +
      '<path d="M17.8 35.5 C19.8 35.5 21.4 44.8 23 51.2 C20.4 50.3 18.7 48.6 18.2 46 Z" fill="#FFE7B6" opacity="0.42"/>' +
      '<path d="M21 52.6 Q32 56 43 52.6" fill="none" stroke="#FAD082" stroke-width="1.5" stroke-linecap="round" opacity="0.46"/>' +
      '<path d="M13.6 32.2 C14.4 36.2 16 39.8 18.2 39.9 C20.4 40 20.8 37.3 22.8 37.4 C25.2 37.5 25.8 44.5 29.3 44.5 C32.8 44.5 33.4 37 36.4 36.9 C39.1 36.8 39.6 41.7 42.5 41.4 C45.2 41.1 45.7 36.4 47.4 36.8 C49.1 37.2 50.5 35.6 50.9 32.6 Z" fill="#6F3208" opacity="0.22"/>' +
      '<path d="M10.5 30.4 C9.6 21.4 18.2 14.4 32 14.4 C45.8 14.4 54.4 21.4 53.5 30.4 C53 34.4 49.9 36 47.6 34.8 C45.8 33.8 45.4 39.2 42.5 39.6 C39.5 40 39.1 34.7 36.2 34.9 C33.2 35.1 32.8 42.6 29 42.6 C25.2 42.6 24.8 35.6 21.8 35.6 C19.2 35.6 18.8 38.8 16 38.4 C13.2 38 11.1 34.7 10.5 30.4 Z" fill="url(#' + idFoam + ')"/>' +
      '<path d="M11.6 31.6 C12.4 35 14 37.6 16.2 37.9 C18.8 38.2 19.3 35.1 21.8 35.1 C25 35.1 25.5 42 29 42 C32.5 42 33 34.6 36.2 34.4 C39.3 34.2 39.8 39.4 42.5 39.1 C45.2 38.8 45.6 33.4 47.6 34.3 C49.6 35.2 52.1 34 52.8 30.8 C52.4 34.4 49.6 36.2 47.4 35.1 C45.6 34.2 45.4 39.5 42.5 39.9 C39.4 40.3 39 35 36.2 35.2 C33.2 35.4 32.8 42.9 29 42.9 C25.1 42.9 24.7 35.9 21.8 35.9 C19.1 35.9 18.8 39 16 38.6 C13.2 38.2 11.4 35.2 11.6 31.6 Z" fill="url(#' + idDrip + ')"/>' +
      '<ellipse cx="22.4" cy="22.4" rx="7.2" ry="3.7" transform="rotate(-18 22.4 22.4)" fill="#FFFFFF" opacity="0.86"/>' +
      '<ellipse cx="29" cy="39.2" rx="1.55" ry="2.15" fill="#FFFFFF" opacity="0.74"/>' +
      '<ellipse cx="42.5" cy="36.6" rx="1.15" ry="1.65" fill="#FFFFFF" opacity="0.66"/>' +
      '<path d="M21.4 17.6 C21.4 11.8 26.8 9.1 31.8 9.1 C35.5 9.1 38 7.5 37.6 6.1 C40.6 7.3 42.3 10.8 41.7 14.3 C41.2 16.9 39.2 19.1 35.5 19.7 C31 20.5 23.7 20.3 21.4 17.6 Z" fill="url(#' + idSwirl + ')"/>' +
      '<path d="M25.4 16.5 C29 18.2 35 17.9 38.4 15.2" fill="none" stroke="#DCC8AA" stroke-width="1.45" stroke-linecap="round" opacity="0.78"/>' +
      '<path d="M25.4 13.7 C27.4 11.3 31.2 10.4 34.4 10.8" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" opacity="0.92"/>' +
      '<circle cx="44.5" cy="21.5" r="2.15" fill="url(#' + idCaramel + ')"/>' +
      '<circle cx="43.8" cy="20.8" r="0.68" fill="#FFFDF8" opacity="0.92"/>' +
      '<circle cx="17.4" cy="28.3" r="1.45" fill="url(#' + idCaramel + ')" opacity="0.92"/>' +
      '<circle cx="38.2" cy="24.5" r="1.15" fill="#F8C652" opacity="0.9"/>' +
      '<circle cx="26.5" cy="26.3" r="0.95" fill="#F4B73E" opacity="0.78"/>' +
      '<circle cx="48.2" cy="27.2" r="0.9" fill="#FFFFFF" opacity="0.88"/>' +
    '</svg>';
  }

  function formatCoins(n) {
    var num = Number(n);
    if (!isFinite(num) || isNaN(num) || num <= 0) return '0';
    if (num < 1000) return String(Math.floor(num));
    var units = [
      { v: 1e3, s: 'K' },
      { v: 1e6, s: 'M' },
      { v: 1e9, s: 'B' },
      { v: 1e12, s: 'T' },
      { v: 1e15, s: 'Q' }
    ];
    var idx = 0;
    for (var i = units.length - 1; i >= 0; i--) {
      if (num >= units[i].v) {
        idx = i;
        break;
      }
    }
    var scaled = Math.round((num / units[idx].v) * 10) / 10;
    if (scaled >= 1000 && idx < units.length - 1) {
      idx += 1;
      scaled = Math.round((num / units[idx].v) * 10) / 10;
    }
    var txt = (scaled % 1 === 0) ? String(Math.round(scaled)) : scaled.toFixed(1).replace(/\.0$/, '');
    return txt + units[idx].s;
  }

  function formatExactNumber(n) {
    var v = Math.max(0, Math.floor(safeNum(n, 0)));
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function getNaigaiRankTitle(totalEarned) {
    var t = Math.max(0, Math.floor(safeNum(totalEarned, 0)));
    if (t >= 10000) return '奶盖大亨';
    if (t >= 2500) return '奶盖富豪';
    if (t >= 500) return '甜品师';
    return '奶盖新秀';
  }

  function buildCoinCloudBadge(bal, tot) {
    var col0 = '余' + formatCoins(bal);
    var col1 = getNaigaiRankTitle(tot);
    return packCloudBadge(col0, col1, 20);
  }

  // -------------------- 17 款游戏归一化发币标杆与钱包内核 --------------------
  var COIN_PROFILES = {
    'naiwa-jump':            { minScore: 15,   midScore: 220,   topScore: 650,   avgMin: 2.0,  cooldownSec: 20 },
    'naiwa-defense':         { minScore: 1200, midScore: 8000,  topScore: 16000, avgMin: 4.5,  cooldownSec: 45 },
    'tank-trouble':          { minScore: 350,  midScore: 2600,  topScore: 5200,  avgMin: 2.5,  cooldownSec: 30 },
    'naiwa-trial':           { minScore: 1500, midScore: 15000, topScore: 36000, avgMin: 6.5,  cooldownSec: 60 },
    'naiwa-trial-nightmare': { minScore: 1200, midScore: 14000, topScore: 36000, avgMin: 7.0,  cooldownSec: 60, maxCap: 86 },
    'naiwa-trial-2':         { minScore: 1200, midScore: 12000, topScore: 28000, avgMin: 6.0,  cooldownSec: 60 },
    'naiwa-mario':           { minScore: 800,  midScore: 4500,  topScore: 10000, avgMin: 2.5,  cooldownSec: 25 },
    'naigua-run':            { minScore: 180,  midScore: 1500,  topScore: 3600,  avgMin: 2.0,  cooldownSec: 20 },
    'laughing-naiwa':        { minScore: 900,  midScore: 2400,  topScore: 5000,  avgMin: 1.5,  cooldownSec: 45 },
    'naiwa-snake':           { minScore: 150,  midScore: 1800,  topScore: 4500,  avgMin: 3.0,  cooldownSec: 30 },
    'naiwa-shooter':         { minScore: 1500, midScore: 14000, topScore: 32000, avgMin: 4.0,  cooldownSec: 40 },
    'naiwa-war':             { minScore: 400,  midScore: 2800,  topScore: 4500,  avgMin: 3.0,  cooldownSec: 30 },
    'naiwa-quest':           { minScore: 600,  midScore: 3400,  topScore: 5800,  avgMin: 3.0,  cooldownSec: 30 },
    'naiwa-crisis':          { minScore: 1500, midScore: 16000, topScore: 38000, avgMin: 5.0,  cooldownSec: 50 },
    'naiwa-puzzle':          { minScore: 800,  midScore: 3200,  topScore: 5800,  avgMin: 1.2,  cooldownSec: 25 },
    'naiwa-slope':           { minScore: 3000, midScore: 42000, topScore: 110000, avgMin: 2.5,  cooldownSec: 25 },
    'thunder-crash':         { minScore: 3500, midScore: 24000, topScore: 52000,  avgMin: 0.55, cooldownSec: 18 },
    'naiwa-run-3d':          { minScore: 1200, midScore: 11000, topScore: 28000,  avgMin: 3.0,  cooldownSec: 30 },
    'mochi-merge':           { minScore: 180,  midScore: 1800,  topScore: 4500,   avgMin: 3.0,  cooldownSec: 30 },
    'claw-machine':          { minScore: 220,  midScore: 1500,  topScore: 3600,   avgMin: 2.5,  cooldownSec: 25 },
    'neon-pinball':          { minScore: 2500, midScore: 24000, topScore: 72000,  avgMin: 2.5,  cooldownSec: 30 },
    'piano-tiles':           { minScore: 2500, midScore: 14000, topScore: 36000,  avgMin: 0.75, cooldownSec: 25 },
    'naiwa-hillclimb':       { minScore: 3500, midScore: 22000, topScore: 58000,  avgMin: 2.5,  cooldownSec: 25 },
    'slingshot-naiwa':       { minScore: 1800, midScore: 9500,  topScore: 22000,  avgMin: 2.5,  cooldownSec: 25 },
    'naiwa-hook':            { minScore: 1200, midScore: 8500,  topScore: 22000,  avgMin: 2.0,  cooldownSec: 22 },
    'naiwa-brick':           { minScore: 1500, midScore: 14000, topScore: 42000,  avgMin: 3.0,  cooldownSec: 30 },
    'burning-naiwa':         { minScore: 2000, midScore: 12000, topScore: 36000,  avgMin: 2.5,  cooldownSec: 25 },
    'naiwa-gate-rush':       { minScore: 1500, midScore: 11000, topScore: 32000,  avgMin: 2.5,  cooldownSec: 25 },
    'save-naiwa':            { minScore: 1500, midScore: 9000,  topScore: 21000,  avgMin: 2.5,  cooldownSec: 25 },
    'naiwa-tower-math':      { minScore: 1500, midScore: 10500, topScore: 26000,  avgMin: 2.5,  cooldownSec: 25 },
    'naiwa-black-hole':      { minScore: 1800, midScore: 12000, topScore: 35000,  avgMin: 2.0,  cooldownSec: 22 },
    'naiwa-pull-pin':        { minScore: 900,  midScore: 5500,  topScore: 11500,  avgMin: 2.5,  cooldownSec: 25 },
    'naiwa-tile-match':      { minScore: 400,  midScore: 6500,  topScore: 18000,  avgMin: 3.0,  cooldownSec: 30 },
    'naiwa-parking-jam':     { minScore: 2200, midScore: 16000, topScore: 34000,  avgMin: 3.0,  cooldownSec: 25 },
    'naiwa-ocean-eat':       { minScore: 1200, midScore: 8500,  topScore: 24000,  avgMin: 2.5,  cooldownSec: 25 },
    'naiwa-tower-bloxx':     { minScore: 1200, midScore: 9000,  topScore: 24000,  avgMin: 2.0,  cooldownSec: 22 },
    'naiwa-pixel-smash':     { minScore: 1800, midScore: 15000, topScore: 45000,  avgMin: 2.5,  cooldownSec: 25 }
  };

  function getLocalDayKey(ts) {
    var d = ts ? new Date(ts) : new Date();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : String(m)) + '-' + (day < 10 ? '0' + day : String(day));
  }

  function fnv1aHash(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  function serializeNumMap(obj) {
    if (!obj || typeof obj !== 'object') return '';
    var keys = Object.keys(obj).sort();
    var parts = [];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      parts.push(k + ':' + Math.max(0, Math.floor(safeNum(obj[k], 0))));
    }
    return parts.join(',');
  }

  function computeWalletSig(uid, w) {
    var payload = [
      WALLET_SIG_SALT,
      String(uid || ''),
      '1',
      Math.max(0, Math.floor(safeNum(w.bal, 0))),
      Math.max(0, Math.floor(safeNum(w.tot, 0))),
      String(w.day || ''),
      Math.max(0, Math.floor(safeNum(w.dTot, 0))),
      Math.max(0, Math.floor(safeNum(w.dBonus, 0))),
      serializeNumMap(w.dG),
      serializeNumMap(w.lTs)
    ].join('|');
    return fnv1aHash(payload);
  }

  function createEmptyWallet(dayKey) {
    var uid = getUid();
    var w = {
      v: 1,
      bal: 0,
      tot: 0,
      day: dayKey || getLocalDayKey(),
      dTot: 0,
      dBonus: 0,
      dG: {},
      lTs: {},
      sig: ''
    };
    w.sig = computeWalletSig(uid, w);
    return w;
  }

  function sanitizeNumMap(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (var k in raw) {
      if (!Object.prototype.hasOwnProperty.call(raw, k)) continue;
      var v = Math.max(0, Math.floor(safeNum(raw[k], 0)));
      if (v > 0) out[String(k).slice(0, 40)] = v;
    }
    return out;
  }

  function saveWalletState(w) {
    var uid = getUid();
    var clean = {
      v: 1,
      bal: Math.max(0, Math.floor(safeNum(w.bal, 0))),
      tot: Math.max(0, Math.floor(safeNum(w.tot, 0))),
      day: String(w.day || getLocalDayKey()),
      dTot: Math.max(0, Math.floor(safeNum(w.dTot, 0))),
      dBonus: Math.max(0, Math.floor(safeNum(w.dBonus, 0))),
      dG: sanitizeNumMap(w.dG),
      lTs: sanitizeNumMap(w.lTs),
      sig: ''
    };
    if (clean.tot < clean.bal) clean.tot = clean.bal;
    clean.sig = computeWalletSig(uid, clean);
    writeJsonStorage(WALLET_STORAGE_KEY, clean);
    return clean;
  }

  function loadWalletState() {
    var uid = getUid();
    var today = getLocalDayKey();
    var parsed = readJsonStorage(WALLET_STORAGE_KEY, null);
    if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) {
      return createEmptyWallet(today);
    }
    var w = {
      v: 1,
      bal: Math.max(0, Math.floor(safeNum(parsed.bal, 0))),
      tot: Math.max(0, Math.floor(safeNum(parsed.tot, 0))),
      day: typeof parsed.day === 'string' && parsed.day ? parsed.day : today,
      dTot: Math.max(0, Math.floor(safeNum(parsed.dTot, 0))),
      dBonus: Math.max(0, Math.floor(safeNum(parsed.dBonus, 0))),
      dG: sanitizeNumMap(parsed.dG),
      lTs: sanitizeNumMap(parsed.lTs),
      sig: typeof parsed.sig === 'string' ? parsed.sig : ''
    };
    var expectedSig = computeWalletSig(uid, w);
    if (!w.sig || w.sig !== expectedSig) {
      var resetW = createEmptyWallet(today);
      writeJsonStorage(WALLET_STORAGE_KEY, resetW);
      return resetW;
    }
    if (w.day !== today) {
      w.day = today;
      w.dTot = 0;
      w.dBonus = 0;
      w.dG = {};
      return saveWalletState(w);
    }
    return w;
  }

  function toPublicWallet(w) {
    return {
      balance: w.bal,
      totalEarned: w.tot,
      todayEarned: w.dTot,
      dailyCap: DAILY_COIN_CAP,
      todayBonusEarned: w.dBonus,
      dailyBonusCap: DAILY_BONUS_CAP
    };
  }

  function notifyWalletListeners(w) {
    var pub = toPublicWallet(w || loadWalletState());
    for (var i = 0; i < walletListeners.length; i++) {
      try {
        walletListeners[i](pub);
      } catch (e) {}
    }
    if (typeof document !== 'undefined' && document.getElementById('playroomCoinLbModalOverlay')) {
      refreshOpenCoinModal();
    }
  }

  function pushCoinLeaderboardNow(w) {
    var state = w || loadWalletState();
    var tot = Math.max(0, Math.floor(safeNum(state.tot, 0)));
    if (tot <= 0) return;
    if (tot === lastCoinCloudUploadedTot && (Date.now() - lastCoinCloudUploadAt) < COIN_CLOUD_THROTTLE_MS) {
      return;
    }
    lastCoinCloudUploadAt = Date.now();
    lastCoinCloudUploadedTot = tot;
    var nick = getNickname().trim().slice(0, 16) || '奶蛙玩家';
    var uploadItem = {
      clientPatch: CURRENT_SYNC_EPOCH,
      syncEpoch: CURRENT_SYNC_EPOCH,
      body: {
        game_id: COIN_BOARD_ID,
        nickname: nick,
        score: Math.min(99999999, tot),
        badge: buildCoinCloudBadge(state.bal, tot)
      },
      localRunId: 'coin_' + getUid() + '_' + tot
    };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      cloudStatus.online = false;
      enqueuePendingUpload(uploadItem);
    } else {
      uploadPayloadToSupabase(uploadItem).catch(function () {
        cloudStatus.online = false;
        enqueuePendingUpload(uploadItem);
      });
    }
  }

  function scheduleCoinLeaderboardSync(w) {
    var state = w || loadWalletState();
    if (!state || state.tot <= 0) return;
    var now = Date.now();
    var elapsed = now - lastCoinCloudUploadAt;
    if (elapsed >= COIN_CLOUD_THROTTLE_MS) {
      if (coinCloudUploadTimer) {
        clearTimeout(coinCloudUploadTimer);
        coinCloudUploadTimer = null;
      }
      pushCoinLeaderboardNow(state);
    } else if (!coinCloudUploadTimer) {
      var waitMs = Math.max(100, COIN_CLOUD_THROTTLE_MS - elapsed);
      coinCloudUploadTimer = setTimeout(function () {
        coinCloudUploadTimer = null;
        pushCoinLeaderboardNow(loadWalletState());
      }, waitMs);
    }
  }

  function computeConcaveNorm(score, profile) {
    if (score < profile.minScore) return 0;
    if (score >= profile.topScore) return 1.0;
    if (score <= profile.midScore) {
      var span1 = Math.max(1, profile.midScore - profile.minScore);
      var t1 = Math.max(0, Math.min(1, (score - profile.minScore) / span1));
      return 0.15 + 0.50 * Math.pow(t1, 0.72);
    }
    var span2 = Math.max(1, profile.topScore - profile.midScore);
    var t2 = Math.max(0, Math.min(1, (score - profile.midScore) / span2));
    return 0.65 + 0.35 * Math.pow(t2, 0.65);
  }

  function getDecayRate(gameTodayEarned) {
    if (gameTodayEarned <= 150) return 1.0;
    if (gameTodayEarned <= 300) return 0.75;
    if (gameTodayEarned <= 500) return 0.50;
    return 0.25;
  }

  function resolveEffectiveRunScore(gameId, cleanScore, cleanMeta) {
    var m = cleanMeta || {};

    if (gameId === 'laughing-naiwa') {
      if (m.source === 'leaderboard_open') {
        return { blocked: true, reason: 'leaderboard_open', score: 0 };
      }
      var laughSec = safeNum(m.laughSec, 0);
      var maxDb = safeNum(m.maxDb, 0);
      if (laughSec < 3 || maxDb < 65) {
        return { blocked: true, reason: 'insufficient_activity', score: 0 };
      }
      if (lastLaughingSessionSec > 0 && laughSec <= lastLaughingSessionSec + 1.5) {
        return { blocked: true, reason: 'insufficient_activity', score: 0 };
      }
      return { blocked: false, score: cleanScore, laughSec: laughSec };
    }

    if (gameId === 'naiwa-puzzle') {
      if (m.levelScore !== undefined && safeNum(m.levelScore, 0) > 0) {
        return { blocked: false, score: Math.floor(safeNum(m.levelScore, 0)) };
      }
      var lv = Math.max(1, Math.min(7, Math.floor(safeNum(m.level, 1))));
      var cTime = safeNum(m.clearTimeSec, 0);
      if (cTime <= 0) {
        return { blocked: true, reason: 'no_level_clear', score: 0 };
      }
      var targetSec = 15 + lv * 12;
      var baseLvScore = 1200 + lv * 420;
      var speedRatio = Math.max(0, Math.min(1, (targetSec * 1.8 - cTime) / (targetSec * 1.3)));
      var estScore = Math.round(baseLvScore + speedRatio * 1600);
      return { blocked: false, score: estScore };
    }

    if (gameId === 'naiwa-mario') {
      if (m.stageDeltaScore !== undefined && isFinite(Number(m.stageDeltaScore)) && Number(m.stageDeltaScore) >= 0) {
        var explicitDelta = Math.floor(Number(m.stageDeltaScore));
        lastMarioScore = cleanScore;
        lastMarioStage = safeStr(m.stage, '');
        if (m.allCleared) lastMarioScore = 0;
        return { blocked: false, score: explicitDelta };
      }
      var curStage = safeStr(m.stage, '');
      var isNewRun = cleanScore < lastMarioScore || (curStage.indexOf('1-1') === 0 && lastMarioStage && lastMarioStage.indexOf('1-1') !== 0);
      var delta = isNewRun ? cleanScore : Math.max(0, cleanScore - lastMarioScore);
      lastMarioScore = m.allCleared ? 0 : cleanScore;
      lastMarioStage = curStage;
      return { blocked: false, score: delta };
    }

    return { blocked: false, score: cleanScore };
  }

  function awardRunCoins(gameId, cleanScore, cleanMeta, isPersonalBest, now) {
    var w = loadWalletState();
    if (!gameId || gameId === COIN_BOARD_ID) {
      return {
        earned: 0,
        balance: w.bal,
        totalEarned: w.tot,
        reason: 'reserved_board',
        decayRate: 1,
        pbBonus: 0
      };
    }

    var profile = COIN_PROFILES[gameId];
    if (!profile) {
      return {
        earned: 0,
        balance: w.bal,
        totalEarned: w.tot,
        reason: 'unsupported_game',
        decayRate: 1,
        pbBonus: 0
      };
    }

    var gameToday = Math.max(0, Math.floor(safeNum(w.dG[gameId], 0)));
    var decayRate = getDecayRate(gameToday);

    var resolved = resolveEffectiveRunScore(gameId, cleanScore, cleanMeta);
    if (resolved.blocked) {
      return {
        earned: 0,
        balance: w.bal,
        totalEarned: w.tot,
        reason: resolved.reason || 'blocked',
        decayRate: decayRate,
        pbBonus: 0
      };
    }

    var effScore = Math.max(0, safeNum(resolved.score, 0));
    if (effScore < profile.minScore) {
      return {
        earned: 0,
        balance: w.bal,
        totalEarned: w.tot,
        reason: 'below_min_score',
        decayRate: decayRate,
        pbBonus: 0
      };
    }

    var tsNow = now || Date.now();
    var lastTs = Math.max(0, Math.floor(safeNum(w.lTs[gameId], 0)));
    if (lastTs > 0 && (tsNow - lastTs) < profile.cooldownSec * 1000) {
      return {
        earned: 0,
        balance: w.bal,
        totalEarned: w.tot,
        reason: 'cooldown',
        decayRate: decayRate,
        pbBonus: 0
      };
    }

    if (w.dTot >= DAILY_COIN_CAP) {
      return {
        earned: 0,
        balance: w.bal,
        totalEarned: w.tot,
        reason: 'daily_cap',
        decayRate: decayRate,
        pbBonus: 0
      };
    }

    if (gameToday >= GAME_DAILY_SOFT_CAP) {
      return {
        earned: 0,
        balance: w.bal,
        totalEarned: w.tot,
        reason: 'game_daily_cap',
        decayRate: decayRate,
        pbBonus: 0
      };
    }

    var norm = computeConcaveNorm(effScore, profile);
    var baseCap = profile.maxCap
      ? profile.maxCap
      : Math.max(7, Math.min(90, Math.round(12 * profile.avgMin)));

    var rawBase = norm * baseCap * decayRate;
    var baseRounded = Math.max(1, Math.round(rawBase));
    var withPbRounded = isPersonalBest ? Math.max(baseRounded, Math.round(rawBase * 1.15)) : baseRounded;
    var pbBonusAmt = isPersonalBest ? Math.max(0, withPbRounded - baseRounded) : 0;

    var remGame = Math.max(0, GAME_DAILY_SOFT_CAP - gameToday);
    var remGlobal = Math.max(0, DAILY_COIN_CAP - w.dTot);
    var earned = Math.min(withPbRounded, remGame, remGlobal);

    if (earned <= 0) {
      return {
        earned: 0,
        balance: w.bal,
        totalEarned: w.tot,
        reason: remGlobal <= 0 ? 'daily_cap' : 'game_daily_cap',
        decayRate: decayRate,
        pbBonus: 0
      };
    }

    if (pbBonusAmt > earned) pbBonusAmt = 0;

    w.bal += earned;
    w.tot += earned;
    w.dTot += earned;
    w.dG[gameId] = gameToday + earned;
    w.lTs[gameId] = tsNow;
    w = saveWalletState(w);

    if (gameId === 'laughing-naiwa' && resolved.laughSec > 0) {
      lastLaughingSessionSec = resolved.laughSec;
    }

    notifyWalletListeners(w);
    scheduleCoinLeaderboardSync(w);

    return {
      earned: earned,
      balance: w.bal,
      totalEarned: w.tot,
      reason: earned < withPbRounded ? 'capped_ok' : 'ok',
      decayRate: decayRate,
      pbBonus: pbBonusAmt
    };
  }

  function ensureNaigaiToastStyle() {
    if (typeof document === 'undefined' || document.getElementById('playroom-naigai-toast-style')) return;
    var st = document.createElement('style');
    st.id = 'playroom-naigai-toast-style';
    st.textContent =
      '.pr-ng-toast{position:fixed;top:16px;left:50%;transform:translate(-50%,-18px);z-index:10060;display:inline-flex;align-items:center;gap:8px;padding:9px 16px 9px 12px;border-radius:999px;background:linear-gradient(180deg,#FFFFFF 0%,#FFF9EE 100%);border:1.5px solid rgba(244,169,30,0.48);color:#1A1918;font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;font-size:13px;font-weight:700;box-shadow:0 12px 30px rgba(26,25,24,0.14),0 2px 6px rgba(244,169,30,0.18);pointer-events:none;opacity:0;transition:opacity 0.24s ease,transform 0.28s cubic-bezier(0.22,1,0.36,1);white-space:nowrap;max-width:calc(100vw - 24px);}' +
      '.pr-ng-toast.is-show{opacity:1;transform:translate(-50%,0);}' +
      '.pr-ng-toast-add{color:#C86D00;font-weight:800;}' +
      '.pr-ng-toast-sep{color:#B8B0A4;font-weight:400;}' +
      '.pr-ng-toast-bal{color:#5A554E;font-weight:600;font-size:12px;}';
    (document.head || document.body).appendChild(st);
  }

  function showNaigaiToast(earned, balance) {
    if (typeof document === 'undefined' || !document.body) return;
    var addVal = Math.max(0, Math.floor(safeNum(earned, 0)));
    if (addVal <= 0) return;
    ensureNaigaiToastStyle();

    var existing = document.getElementById('playroomNaigaiToast');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
    if (naigaiToastTimer) {
      clearTimeout(naigaiToastTimer);
      naigaiToastTimer = null;
    }

    var el = document.createElement('div');
    el.id = 'playroomNaigaiToast';
    el.className = 'pr-ng-toast';
    el.innerHTML =
      getNaigaiIconSvg(20) +
      '<span class="pr-ng-toast-add">+' + addVal + ' 奶盖</span>' +
      '<span class="pr-ng-toast-sep">·</span>' +
      '<span class="pr-ng-toast-bal">余额 ' + formatCoins(balance) + '</span>';
    document.body.appendChild(el);

    setTimeout(function () {
      if (el) el.classList.add('is-show');
    }, 16);

    naigaiToastTimer = setTimeout(function () {
      if (el) el.classList.remove('is-show');
      setTimeout(function () {
        if (el && el.parentNode) el.parentNode.removeChild(el);
      }, 280);
    }, 2800);
  }

  function getWallet() {
    return toPublicWallet(loadWalletState());
  }

  function getBalance() {
    return loadWalletState().bal;
  }

  function spendCoins(amount, reason) {
    var w = loadWalletState();
    var cost = Math.floor(safeNum(amount, 0));
    if (cost <= 0) {
      return { ok: false, balance: w.bal, reason: 'invalid_amount' };
    }
    if (w.bal < cost) {
      return { ok: false, balance: w.bal, reason: 'insufficient_balance' };
    }
    w.bal -= cost;
    w = saveWalletState(w);
    notifyWalletListeners(w);
    return { ok: true, balance: w.bal, reason: safeStr(reason, 'spend') };
  }

  function grantBonusCoins(gameId, amount, reason) {
    var w = loadWalletState();
    var req = Math.max(0, Math.floor(safeNum(amount, 0)));
    var rem = Math.max(0, DAILY_BONUS_CAP - w.dBonus);
    if (req <= 0) {
      return { granted: 0, balance: w.bal, capped: rem <= 0 };
    }
    var granted = Math.min(req, rem);
    var capped = req > rem;
    if (granted > 0) {
      w.bal += granted;
      w.tot += granted;
      w.dBonus += granted;
      w = saveWalletState(w);
      notifyWalletListeners(w);
      scheduleCoinLeaderboardSync(w);
    }
    return { granted: granted, balance: w.bal, capped: capped };
  }

  function migrateLegacyCoins(gameId, legacyAmount, divisor) {
    var w = loadWalletState();
    var gid = safeStr(gameId, '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!gid || gid === '--') {
      return { migrated: false, added: 0, balance: w.bal };
    }
    var migKey = 'playroom_coin_mig_' + gid + '_v1';
    if (readStorage(migKey)) {
      return { migrated: false, added: 0, balance: w.bal };
    }
    var rawLegacy = Math.max(0, safeNum(legacyAmount, 0));
    var div = safeNum(divisor, 1);
    if (div <= 0) div = 1;
    var added = rawLegacy > 0 ? Math.ceil(rawLegacy / div) : 0;

    writeStorage(migKey, JSON.stringify({
      v: 1,
      at: Date.now(),
      legacy: rawLegacy,
      divisor: div,
      added: added
    }));

    if (added > 0) {
      w.bal += added;
      w.tot += added;
      w = saveWalletState(w);
      notifyWalletListeners(w);
      scheduleCoinLeaderboardSync(w);
    }

    return { migrated: true, added: added, balance: w.bal };
  }

  function onWalletUpdate(cb) {
    if (typeof cb === 'function') {
      walletListeners.push(cb);
    }
  }

  // 提交单局成绩（仅记录本版本上线后的新对局成绩）
  function submitScore(gameId, score, meta) {
    var uid = getUid();
    var nickname = getNickname();
    var cleanScore = Math.max(0, Math.floor(safeNum(score, 0)));
    var cleanMeta = sanitizeMeta(meta);
    var now = Date.now();

    var boards = readAllBoards();
    var list = getLocalLeaderboard(gameId);

    var prevBestScore = -1;
    var mergedBefore = getLeaderboard(gameId);
    for (var i = 0; i < mergedBefore.length; i++) {
      if (mergedBefore[i].uid === uid && mergedBefore[i].score > prevBestScore) {
        prevBestScore = mergedBefore[i].score;
      }
    }

    var isPersonalBest = cleanScore > prevBestScore;
    var runId = uid + '_' + now + '_' + Math.floor(Math.random() * 1000);
    var currentRunRecord = normalizeEntry({
      runId: runId,
      uid: uid,
      nickname: nickname,
      score: cleanScore,
      maxSwarm: cleanMeta.maxSwarm,
      pearls: cleanMeta.pearls,
      vehicles: cleanMeta.vehicles,
      meta: cleanMeta,
      updatedAt: now
    });

    if (currentRunRecord && (cleanScore > 0 || list.length < TOP_LIMIT)) {
      list.push(currentRunRecord);
    }

    list.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.updatedAt - b.updatedAt;
    });
    list = list.slice(0, TOP_LIMIT);

    boards[gameId] = list;
    saveAllBoards(boards);

    var cloudGameId = String(gameId || '').trim().slice(0, 40);
    if (currentRunRecord && currentRunRecord.score > 0 && cloudGameId && allowsCloudScore(cloudGameId)) {
      var uploadItem = {
        clientPatch: CURRENT_SYNC_EPOCH,
        syncEpoch: CURRENT_SYNC_EPOCH,
        body: {
          game_id: cloudGameId,
          nickname: currentRunRecord.nickname.trim().slice(0, 16) || '奶蛙玩家',
          score: Math.min(99999999, currentRunRecord.score),
          badge: buildCloudBadge(gameId, currentRunRecord.meta)
        },
        localRunId: currentRunRecord.runId
      };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        cloudStatus.online = false;
        enqueuePendingUpload(uploadItem);
      } else {
        uploadPayloadToSupabase(uploadItem).catch(function () {
          cloudStatus.online = false;
          enqueuePendingUpload(uploadItem);
        });
      }
    }

    var coinResult = awardRunCoins(cloudGameId, cleanScore, cleanMeta, isPersonalBest, now);
    if (coinResult.earned > 0 && !cleanMeta.silentCoinToast) {
      showNaigaiToast(coinResult.earned, coinResult.balance);
    }

    var combined = getLeaderboard(gameId);
    var rank = -1;
    for (var j = 0; j < combined.length; j++) {
      if (currentRunRecord && combined[j].runId === currentRunRecord.runId) {
        rank = j + 1;
        break;
      }
    }
    var runRank = rank;
    if (rank === -1) {
      for (var k = 0; k < combined.length; k++) {
        if (combined[k].uid === uid) { rank = k + 1; break; }
      }
    }

    return {
      uid: uid,
      nickname: nickname,
      rank: rank,
      runRank: runRank,
      isTop10: rank !== -1,
      isPersonalBest: isPersonalBest,
      board: combined,
      coins: coinResult
    };
  }

  function getPlayerBest(gameId) {
    var uid = getUid();
    var board = getLeaderboard(gameId);
    for (var i = 0; i < board.length; i++) {
      if (board[i].uid === uid || board[i].isMe) {
        return { rank: i + 1, entry: board[i] };
      }
    }
    return { rank: -1, entry: null };
  }

  function getLeaderboardGames() {
    return LEADERBOARD_GAMES.slice();
  }

  function getLeaderboardGameConfig(gameId) {
    for (var i = 0; i < LEADERBOARD_GAMES.length; i++) {
      if (LEADERBOARD_GAMES[i].id === gameId) return LEADERBOARD_GAMES[i];
    }
    return null;
  }

  function getCloudStatus() {
    return {
      online: cloudStatus.online,
      syncing: cloudStatus.syncing,
      lastSyncAt: cloudStatus.lastSyncAt
    };
  }

  function onLeaderboardUpdate(listener) {
    if (typeof listener === 'function') {
      boardListeners.push(listener);
    }
  }

  // -------------------- 游戏内通用排行榜弹窗（自包含样式与 DOM） --------------------
  function ensureModalStyle() {
    if (typeof document === 'undefined' || document.getElementById('playroom-lb-modal-style')) return;
    var st = document.createElement('style');
    st.id = 'playroom-lb-modal-style';
    st.textContent =
      '.pr-lb-overlay{position:fixed;inset:0;z-index:9999;background:rgba(6,8,16,0.78);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;}' +
      '.pr-lb-card{width:min(620px,100%);max-height:88vh;overflow-y:auto;background:#11131e;border:1.5px solid rgba(199,250,104,0.4);border-radius:16px;padding:18px;color:#f1f5f9;box-shadow:0 20px 50px rgba(0,0,0,0.55);}' +
      '.pr-lb-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:12px;}' +
      '.pr-lb-head h3{margin:0;font-size:18px;color:#ffe045;}' +
      '.pr-lb-sub{margin:3px 0 0;font-size:12px;color:#94a3b8;display:flex;flex-wrap:wrap;align-items:center;gap:8px;}' +
      '.pr-lb-cloud-tag{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:999px;font-size:11px;background:rgba(199,250,104,0.12);border:1px solid rgba(199,250,104,0.34);color:#c7fa68;}' +
      '.pr-lb-cloud-tag.is-offline{background:rgba(148,163,184,0.12);border-color:rgba(148,163,184,0.3);color:#94a3b8;}' +
      '.pr-lb-head-actions{display:flex;align-items:center;gap:6px;}' +
      '.pr-lb-close{background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.16);color:#f1f5f9;border-radius:8px;padding:4px 10px;font-size:13px;cursor:pointer;}' +
      '.pr-lb-close:hover{background:rgba(255,255,255,0.16);}' +
      '.pr-lb-me{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;padding:8px 12px;border-radius:10px;background:rgba(199,250,104,0.08);border:1px solid rgba(199,250,104,0.28);font-size:12px;margin-bottom:12px;}' +
      '.pr-lb-me strong{color:#c7fa68;}' +
      '.pr-lb-table-wrap{overflow-x:auto;}' +
      '.pr-lb-table{width:100%;min-width:460px;border-collapse:collapse;font-size:12px;}' +
      '.pr-lb-table th,.pr-lb-table td{padding:8px 8px;text-align:left;border-bottom:1px solid rgba(255,255,255,0.08);}' +
      '.pr-lb-table th{color:#94a3b8;font-size:11px;}' +
      '.pr-lb-table tr.is-best{background:rgba(199,250,104,0.10);}' +
      '.pr-lb-table tr.is-empty td{color:#64748b;}' +
      '.pr-lb-badge{display:inline-block;margin-left:5px;padding:1px 6px;border-radius:999px;background:#c7fa68;color:#090a10;font-size:10px;font-weight:800;}' +
      '.pr-lb-badge-godslayer{background:linear-gradient(135deg,#7c3aed 0%,#f59e0b 100%);color:#fffbeb;border:1px solid #fde047;box-shadow:0 0 8px rgba(245,158,11,0.45);}' +
      '.pr-lb-badge-true{background:linear-gradient(135deg,#b45309 0%,#facc15 100%);color:#1c1917;border:1px solid #fef08a;}' +
      '.pr-lb-foot{margin-top:14px;display:flex;justify-content:flex-end;gap:10px;}' +
      '.pr-lb-link{padding:7px 14px;border-radius:8px;background:rgba(199,250,104,0.15);border:1px solid rgba(199,250,104,0.4);color:#c7fa68;font-size:12px;font-weight:700;text-decoration:none;}';
    (document.head || document.body).appendChild(st);
  }

  function closeModal() {
    modalCurrentGameId = null;
    if (typeof document === 'undefined') return;
    var el = document.getElementById('playroomLbModalOverlay');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function formatTs(ts) {
    if (!ts) return '--';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '--';
    var p = function (n) { return n < 10 ? '0' + n : String(n); };
    return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function renderModalContent(card, cfg) {
    var board = getLeaderboard(cfg.id);
    var myUid = getUid();
    var myNick = getNickname();
    var best = getPlayerBest(cfg.id);
    var cols = cfg.columns || [];

    card.innerHTML = '';

    var head = document.createElement('div');
    head.className = 'pr-lb-head';
    var titleWrap = document.createElement('div');
    var h3 = document.createElement('h3');
    h3.textContent = '🏆 ' + cfg.title;
    var sub = document.createElement('p');
    sub.className = 'pr-lb-sub';

    var subText = document.createElement('span');
    subText.textContent = cfg.boardTitle;
    sub.appendChild(subText);

    var statusTag = document.createElement('span');
    statusTag.id = 'pr-lb-sync-tag';
    if (cloudStatus.syncing) {
      statusTag.className = 'pr-lb-cloud-tag';
      statusTag.textContent = '🌐 同步全服榜中...';
    } else if (cloudStatus.online) {
      statusTag.className = 'pr-lb-cloud-tag';
      statusTag.textContent = '🌐 全服实时榜';
    } else {
      statusTag.className = 'pr-lb-cloud-tag is-offline';
      statusTag.textContent = '📴 离线缓存榜';
    }
    sub.appendChild(statusTag);

    titleWrap.appendChild(h3);
    titleWrap.appendChild(sub);

    var headActions = document.createElement('div');
    headActions.className = 'pr-lb-head-actions';

    var refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'pr-lb-close';
    refreshBtn.title = '刷新全服最新排行';
    refreshBtn.textContent = '↻';
    refreshBtn.addEventListener('click', function () {
      var tag = document.getElementById('pr-lb-sync-tag');
      if (tag) {
        tag.className = 'pr-lb-cloud-tag';
        tag.textContent = '🌐 同步全服榜中...';
      }
      syncLeaderboard(cfg.id);
    });

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pr-lb-close';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeModal);

    headActions.appendChild(refreshBtn);
    headActions.appendChild(closeBtn);
    head.appendChild(titleWrap);
    head.appendChild(headActions);
    card.appendChild(head);

    var meBar = document.createElement('div');
    meBar.className = 'pr-lb-me';
    var leftMe = document.createElement('span');
    leftMe.textContent = '当前玩家：' + myNick + ' (UID ' + myUid + ')';
    var rightMe = document.createElement('strong');
    rightMe.textContent = best.entry
      ? ('个人最佳：第 ' + best.rank + ' 名 · ' + best.entry.score + cfg.unit)
      : '暂无战绩，快来抢占榜首！';
    meBar.appendChild(leftMe);
    meBar.appendChild(rightMe);
    card.appendChild(meBar);

    var wrap = document.createElement('div');
    wrap.className = 'pr-lb-table-wrap';
    var table = document.createElement('table');
    table.className = 'pr-lb-table';

    var thead = document.createElement('thead');
    var htr = document.createElement('tr');
    var headers = ['排名', '玩家昵称', cfg.metricLabel];
    for (var ci = 0; ci < cols.length; ci++) headers.push(cols[ci].label);
    headers.push('时间');
    for (var hi = 0; hi < headers.length; hi++) {
      var th = document.createElement('th');
      th.textContent = headers[hi];
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    var tbody = document.createElement('tbody');
    var medals = ['🥇', '🥈', '🥉'];
    for (var i = 0; i < TOP_LIMIT; i++) {
      var entry = board[i] || null;
      var tr = document.createElement('tr');
      var isBestRow = !!(entry && best.entry && entry.runId === best.entry.runId);
      if (isBestRow) tr.className = 'is-best';
      else if (!entry) tr.className = 'is-empty';

      var tdRank = document.createElement('td');
      tdRank.textContent = i < 3 ? (medals[i] + ' #' + (i + 1)) : ('#' + (i + 1));
      tr.appendChild(tdRank);

      var tdName = document.createElement('td');
      if (entry) {
        tdName.textContent = entry.nickname;
        var entryBadge = safeStr((entry.meta && entry.meta.badge) || entry.badge, '');
        if (cfg.id === 'naiwa-trial') {
          var isGodSlayer = !!(entry.meta && entry.meta.naichongDefeated) || entryBadge.indexOf('🐛弑神') !== -1;
          var isTrueEnd = !!(entry.meta && entry.meta.trueEnding) || entryBadge.indexOf('👑真结局') !== -1;
          if (isGodSlayer) {
            var gsBadge = document.createElement('span');
            gsBadge.className = 'pr-lb-badge pr-lb-badge-godslayer';
            gsBadge.textContent = '🐛弑神';
            tdName.appendChild(gsBadge);
          } else if (isTrueEnd) {
            var teBadge = document.createElement('span');
            teBadge.className = 'pr-lb-badge pr-lb-badge-true';
            teBadge.textContent = '👑真结局';
            tdName.appendChild(teBadge);
          }
        } else if (cfg.id === 'naiwa-trial-nightmare') {
          var isNmGodSlayer = !!(entry.meta && entry.meta.naichongDefeated) ||
            entryBadge.indexOf('🌌噩梦弑神') !== -1 ||
            entryBadge.indexOf('🌌弑神') !== -1;
          var isNmTrueEnd = !!(entry.meta && entry.meta.trueEnding) ||
            entryBadge.indexOf('🔥噩梦三兄弟') !== -1 ||
            entryBadge.indexOf('🔥三兄弟') !== -1;
          if (isNmGodSlayer) {
            var nmGsBadge = document.createElement('span');
            nmGsBadge.className = 'pr-lb-badge pr-lb-badge-godslayer';
            nmGsBadge.textContent = '🌌噩梦弑神';
            tdName.appendChild(nmGsBadge);
          } else if (isNmTrueEnd) {
            var nmTeBadge = document.createElement('span');
            nmTeBadge.className = 'pr-lb-badge pr-lb-badge-true';
            nmTeBadge.textContent = '🔥噩梦三兄弟';
            tdName.appendChild(nmTeBadge);
          }
        }
        if (entry.uid === myUid || entry.isMe) {
          var badge = document.createElement('span');
          badge.className = 'pr-lb-badge';
          badge.textContent = isBestRow ? '个人最佳' : '我';
          tdName.appendChild(badge);
        }
      } else {
        tdName.textContent = '虚位以待';
      }
      tr.appendChild(tdName);

      var tdScore = document.createElement('td');
      tdScore.textContent = entry ? (entry.score + cfg.unit) : '--';
      tr.appendChild(tdScore);

      for (var c2 = 0; c2 < cols.length; c2++) {
        var tdCol = document.createElement('td');
        tdCol.textContent = entry ? safeStr(cols[c2].render(entry), '--') : '--';
        tr.appendChild(tdCol);
      }

      var tdTime = document.createElement('td');
      tdTime.textContent = entry ? formatTs(entry.updatedAt) : '--';
      tr.appendChild(tdTime);

      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    card.appendChild(wrap);

    var foot = document.createElement('div');
    foot.className = 'pr-lb-foot';
    var hallLink = document.createElement('a');
    hallLink.className = 'pr-lb-link';
    hallLink.href = '../../index.html#leaderboard';
    hallLink.textContent = '查看全站游戏总榜 ↗';
    foot.appendChild(hallLink);
    card.appendChild(foot);
  }

  function refreshOpenModal(gameId) {
    if (typeof document === 'undefined') return;
    var overlay = document.getElementById('playroomLbModalOverlay');
    if (!overlay) return;
    var card = overlay.querySelector('.pr-lb-card');
    if (!card) return;
    var cfg = getLeaderboardGameConfig(gameId) || LEADERBOARD_GAMES[0];
    renderModalContent(card, cfg);
  }

  function openModal(gameId) {
    if (typeof document === 'undefined') return null;
    closeModal();
    ensureModalStyle();

    var cfg = getLeaderboardGameConfig(gameId) || LEADERBOARD_GAMES[0];
    modalCurrentGameId = cfg.id;
    cloudStatus.syncing = true;

    var overlay = document.createElement('div');
    overlay.id = 'playroomLbModalOverlay';
    overlay.className = 'pr-lb-overlay';
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    var card = document.createElement('div');
    card.className = 'pr-lb-card';
    renderModalContent(card, cfg);

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    syncLeaderboard(cfg.id);
    return overlay;
  }

  // -------------------- 【奶盖排行榜】暖瓷风弹窗（独立保留 ID: 'naiwa-coins'） --------------------
  function parseCoinBadge(entry) {
    var raw = safeStr(entry && (entry.badge || (entry.meta && entry.meta.badge)), '');
    var balText = '--';
    var tierText = getNaigaiRankTitle(entry ? entry.score : 0);
    if (raw && raw !== '--') {
      var pipeIdx = raw.indexOf('|');
      if (pipeIdx !== -1) {
        var left = raw.slice(0, pipeIdx).trim();
        var right = raw.slice(pipeIdx + 1).trim();
        if (left) balText = left.indexOf('余') === 0 ? left.slice(1).trim() : left;
        if (right) tierText = right;
      } else {
        balText = raw.indexOf('余') === 0 ? raw.slice(1).trim() : raw;
      }
    }
    return {
      balanceText: balText || '--',
      tier: tierText
    };
  }

  function getCoinLeaderboard() {
    var myUid = getUid();
    var myNick = getNickname();
    var myCloudIds = getMyCloudIdSet();
    var cloudBoards = readCloudBoards();
    var rawCloudList = Array.isArray(cloudBoards[COIN_BOARD_ID]) ? cloudBoards[COIN_BOARD_ID] : [];
    var w = loadWalletState();

    var bestByKey = {};
    var hasMe = false;

    for (var i = 0; i < rawCloudList.length; i++) {
      var item = normalizeCloudRow(rawCloudList[i], myCloudIds, myUid, COIN_BOARD_ID);
      if (!item) continue;
      var key = item.isMe ? ('__me__:' + myUid) : ('nick:' + item.nickname.toLowerCase());
      if (item.isMe) hasMe = true;
      var prev = bestByKey[key];
      if (!prev || item.score > prev.score || (item.score === prev.score && item.updatedAt > prev.updatedAt)) {
        bestByKey[key] = item;
      }
    }

    if (w.tot > 0) {
      var meKey = '__me__:' + myUid;
      var liveBadge = buildCoinCloudBadge(w.bal, w.tot);
      var existingMe = bestByKey[meKey];
      var liveScore = existingMe ? Math.max(existingMe.score, w.tot) : w.tot;
      bestByKey[meKey] = {
        runId: existingMe ? existingMe.runId : ('coin_local_' + myUid),
        cloudId: existingMe ? existingMe.cloudId : '',
        gameId: COIN_BOARD_ID,
        uid: myUid,
        nickname: myNick,
        score: liveScore,
        badge: liveBadge,
        exactBalance: w.bal,
        isCloud: !!(existingMe && existingMe.isCloud),
        isMe: true,
        meta: { badge: liveBadge, gameId: COIN_BOARD_ID, balance: w.bal, totalEarned: liveScore },
        updatedAt: existingMe && existingMe.score > w.tot ? existingMe.updatedAt : Date.now()
      };
      hasMe = true;
    }

    var merged = [];
    for (var k in bestByKey) {
      if (Object.prototype.hasOwnProperty.call(bestByKey, k)) {
        merged.push(bestByKey[k]);
      }
    }

    merged.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.updatedAt - b.updatedAt;
    });

    return merged.slice(0, TOP_LIMIT);
  }

  function ensureCoinModalStyle() {
    if (typeof document === 'undefined' || document.getElementById('playroom-coin-lb-modal-style')) return;
    var st = document.createElement('style');
    st.id = 'playroom-coin-lb-modal-style';
    st.textContent =
      '.pr-clb-overlay{position:fixed;inset:0;z-index:10020;background:rgba(26,25,24,0.52);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:14px;font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;box-sizing:border-box;}' +
      '.pr-clb-card{width:min(680px,100%);max-width:100%;max-height:90vh;overflow-y:auto;background:#F7F5F0;border:1.5px solid rgba(26,25,24,0.10);border-radius:20px;padding:20px;color:#1A1918;box-shadow:0 24px 56px rgba(26,25,24,0.20);box-sizing:border-box;}' +
      '.pr-clb-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:14px;}' +
      '.pr-clb-title-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}' +
      '.pr-clb-head h3{margin:0;font-size:19px;font-weight:800;color:#1A1918;letter-spacing:-0.01em;}' +
      '.pr-clb-sub{margin:4px 0 0;font-size:12px;color:#6B6862;display:flex;flex-wrap:wrap;align-items:center;gap:8px;}' +
      '.pr-clb-cloud-tag{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;background:rgba(22,163,74,0.10);border:1px solid rgba(22,163,74,0.28);color:#15803D;}' +
      '.pr-clb-cloud-tag.is-offline{background:rgba(107,104,98,0.10);border-color:rgba(107,104,98,0.25);color:#6B6862;}' +
      '.pr-clb-actions{display:flex;align-items:center;gap:6px;flex-shrink:0;}' +
      '.pr-clb-btn{background:#FFFFFF;border:1px solid rgba(26,25,24,0.12);color:#1A1918;border-radius:10px;padding:5px 10px;font-size:13px;font-weight:700;cursor:pointer;transition:background 0.15s ease;}' +
      '.pr-clb-btn:hover{background:#EFECE5;}' +
      '.pr-clb-wallet-box{background:#FFFFFF;border:1px solid rgba(244,169,30,0.34);border-radius:14px;padding:12px 14px;margin-bottom:14px;box-shadow:0 6px 18px rgba(26,25,24,0.04);}' +
      '.pr-clb-wallet-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:10px;}' +
      '.pr-clb-stat{background:#FAF7F0;border:1px solid rgba(26,25,24,0.06);border-radius:10px;padding:8px 10px;}' +
      '.pr-clb-stat-label{font-size:11px;color:#6B6862;margin-bottom:2px;}' +
      '.pr-clb-stat-val{font-size:15px;font-weight:800;color:#1A1918;display:flex;align-items:center;gap:4px;word-break:break-all;}' +
      '.pr-clb-stat-val.is-amber{color:#B46500;}' +
      '.pr-clb-prog-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:#6B6862;margin-bottom:5px;}' +
      '.pr-clb-prog-head strong{color:#1A1918;}' +
      '.pr-clb-prog-track{height:7px;border-radius:999px;background:#EFECE5;overflow:hidden;}' +
      '.pr-clb-prog-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#F4A91E 0%,#E67E22 100%);transition:width 0.3s ease;}' +
      '.pr-clb-table-wrap{width:100%;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;background:#FFFFFF;border:1px solid rgba(26,25,24,0.08);border-radius:14px;}' +
      '.pr-clb-table{width:100%;min-width:520px;border-collapse:collapse;font-size:12.5px;color:#1A1918;}' +
      '.pr-clb-table th,.pr-clb-table td{padding:9px 10px;text-align:left;border-bottom:1px solid rgba(26,25,24,0.07);white-space:nowrap;}' +
      '.pr-clb-table th{background:#FAF8F3;color:#6B6862;font-size:11px;font-weight:700;}' +
      '.pr-clb-table tbody tr:last-child td{border-bottom:none;}' +
      '.pr-clb-table tr.is-me{background:rgba(244,169,30,0.12);}' +
      '.pr-clb-table tr.is-empty td{color:#A39E95;}' +
      '.pr-clb-num{font-weight:800;color:#B46500;}' +
      '.pr-clb-bal{font-weight:700;color:#4B4741;}' +
      '.pr-clb-tier{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#FFF4DB;border:1px solid rgba(244,169,30,0.42);color:#9A5F00;}' +
      '.pr-clb-me-tag{display:inline-block;margin-left:5px;padding:1px 6px;border-radius:999px;background:#1A1918;color:#FFFFFF;font-size:10px;font-weight:700;}' +
      '.pr-clb-foot{margin-top:12px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:11.5px;color:#6B6862;}' +
      '@media (max-width:520px){.pr-clb-card{padding:14px;}.pr-clb-wallet-stats{grid-template-columns:1fr;gap:7px;}}';
    (document.head || document.body).appendChild(st);
  }

  function closeCoinLeaderboardModal() {
    if (typeof document === 'undefined') return;
    var el = document.getElementById('playroomCoinLbModalOverlay');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function renderCoinModalContent(card) {
    var board = getCoinLeaderboard();
    var w = getWallet();
    var myUid = getUid();
    var myNick = getNickname();
    var myTier = getNaigaiRankTitle(w.totalEarned);

    card.innerHTML = '';

    var head = document.createElement('div');
    head.className = 'pr-clb-head';

    var titleWrap = document.createElement('div');
    var titleRow = document.createElement('div');
    titleRow.className = 'pr-clb-title-row';
    titleRow.innerHTML = getNaigaiIconSvg(24, 'clb_head');
    var h3 = document.createElement('h3');
    h3.textContent = '奶盖排行榜';
    titleRow.appendChild(h3);

    var sub = document.createElement('p');
    sub.className = 'pr-clb-sub';
    var subText = document.createElement('span');
    subText.textContent = '按累计获取奶盖排名 · 消费不掉榜 · TOP ' + TOP_LIMIT;
    sub.appendChild(subText);

    var statusTag = document.createElement('span');
    statusTag.id = 'pr-clb-sync-tag';
    if (cloudStatus.syncing) {
      statusTag.className = 'pr-clb-cloud-tag';
      statusTag.textContent = '同步全服榜中...';
    } else if (cloudStatus.online) {
      statusTag.className = 'pr-clb-cloud-tag';
      statusTag.textContent = '全服实时榜';
    } else {
      statusTag.className = 'pr-clb-cloud-tag is-offline';
      statusTag.textContent = '离线缓存榜';
    }
    sub.appendChild(statusTag);

    titleWrap.appendChild(titleRow);
    titleWrap.appendChild(sub);

    var actions = document.createElement('div');
    actions.className = 'pr-clb-actions';

    var refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'pr-clb-btn';
    refreshBtn.title = '刷新奶盖排行榜';
    refreshBtn.textContent = '↻';
    refreshBtn.addEventListener('click', function () {
      var tag = document.getElementById('pr-clb-sync-tag');
      if (tag) {
        tag.className = 'pr-clb-cloud-tag';
        tag.textContent = '同步全服榜中...';
      }
      syncLeaderboard(COIN_BOARD_ID);
    });

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pr-clb-btn';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeCoinLeaderboardModal);

    actions.appendChild(refreshBtn);
    actions.appendChild(closeBtn);
    head.appendChild(titleWrap);
    head.appendChild(actions);
    card.appendChild(head);

    var walletBox = document.createElement('div');
    walletBox.className = 'pr-clb-wallet-box';

    var statsGrid = document.createElement('div');
    statsGrid.className = 'pr-clb-wallet-stats';

    var statBal = document.createElement('div');
    statBal.className = 'pr-clb-stat';
    statBal.innerHTML =
      '<div class="pr-clb-stat-label">当前精确余额</div>' +
      '<div class="pr-clb-stat-val is-amber">' + getNaigaiIconSvg(18, 'clb_bal') + '<span>' + formatExactNumber(w.balance) + '</span></div>';

    var statTot = document.createElement('div');
    statTot.className = 'pr-clb-stat';
    statTot.innerHTML =
      '<div class="pr-clb-stat-label">累计获取奶盖</div>' +
      '<div class="pr-clb-stat-val">' + formatExactNumber(w.totalEarned) + '</div>';

    var statTier = document.createElement('div');
    statTier.className = 'pr-clb-stat';
    statTier.innerHTML =
      '<div class="pr-clb-stat-label">我的段位 · ' + myNick.replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</div>' +
      '<div class="pr-clb-stat-val"><span class="pr-clb-tier">' + myTier + '</span></div>';

    statsGrid.appendChild(statBal);
    statsGrid.appendChild(statTot);
    statsGrid.appendChild(statTier);
    walletBox.appendChild(statsGrid);

    var pct = Math.max(0, Math.min(100, Math.round((w.todayEarned / DAILY_COIN_CAP) * 100)));
    var progHead = document.createElement('div');
    progHead.className = 'pr-clb-prog-head';
    progHead.innerHTML =
      '<span>今日对局获取进度（全站硬顶 ' + DAILY_COIN_CAP + '）</span>' +
      '<strong>' + w.todayEarned + ' / ' + DAILY_COIN_CAP + ' (' + pct + '%)</strong>';

    var progTrack = document.createElement('div');
    progTrack.className = 'pr-clb-prog-track';
    var progFill = document.createElement('div');
    progFill.className = 'pr-clb-prog-fill';
    progFill.style.width = pct + '%';
    progTrack.appendChild(progFill);

    walletBox.appendChild(progHead);
    walletBox.appendChild(progTrack);
    card.appendChild(walletBox);

    var wrap = document.createElement('div');
    wrap.className = 'pr-clb-table-wrap';
    var table = document.createElement('table');
    table.className = 'pr-clb-table';

    var thead = document.createElement('thead');
    var htr = document.createElement('tr');
    var headers = ['排名', '玩家昵称', '累计奶盖', '当前余额', '奶盖段位', '记录时间'];
    for (var hi = 0; hi < headers.length; hi++) {
      var th = document.createElement('th');
      th.textContent = headers[hi];
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    var tbody = document.createElement('tbody');
    var medals = ['🥇', '🥈', '🥉'];
    for (var i = 0; i < TOP_LIMIT; i++) {
      var entry = board[i] || null;
      var tr = document.createElement('tr');
      var isMeRow = !!(entry && (entry.isMe || entry.uid === myUid));
      if (isMeRow) tr.className = 'is-me';
      else if (!entry) tr.className = 'is-empty';

      var tdRank = document.createElement('td');
      tdRank.textContent = i < 3 ? (medals[i] + ' #' + (i + 1)) : ('#' + (i + 1));
      tr.appendChild(tdRank);

      var tdName = document.createElement('td');
      if (entry) {
        tdName.textContent = entry.nickname;
        if (isMeRow) {
          var meTag = document.createElement('span');
          meTag.className = 'pr-clb-me-tag';
          meTag.textContent = '我';
          tdName.appendChild(meTag);
        }
      } else {
        tdName.textContent = '虚位以待';
      }
      tr.appendChild(tdName);

      var tdTotal = document.createElement('td');
      if (entry) {
        tdTotal.className = 'pr-clb-num';
        tdTotal.textContent = formatCoins(entry.score);
        tdTotal.title = formatExactNumber(entry.score) + ' 奶盖';
      } else {
        tdTotal.textContent = '--';
      }
      tr.appendChild(tdTotal);

      var parsedBadge = entry ? parseCoinBadge(entry) : null;
      var tdBal = document.createElement('td');
      if (entry) {
        tdBal.className = 'pr-clb-bal';
        if (typeof entry.exactBalance === 'number') {
          tdBal.textContent = formatCoins(entry.exactBalance);
          tdBal.title = formatExactNumber(entry.exactBalance) + ' 奶盖';
        } else {
          tdBal.textContent = parsedBadge.balanceText;
        }
      } else {
        tdBal.textContent = '--';
      }
      tr.appendChild(tdBal);

      var tdTier = document.createElement('td');
      if (entry) {
        var tierSpan = document.createElement('span');
        tierSpan.className = 'pr-clb-tier';
        tierSpan.textContent = parsedBadge.tier;
        tdTier.appendChild(tierSpan);
      } else {
        tdTier.textContent = '--';
      }
      tr.appendChild(tdTier);

      var tdTime = document.createElement('td');
      tdTime.textContent = entry ? formatTs(entry.updatedAt) : '--';
      tr.appendChild(tdTime);

      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    wrap.appendChild(table);
    card.appendChild(wrap);

    var foot = document.createElement('div');
    foot.className = 'pr-clb-foot';
    var totalGameCount = 0;
    for (var gc = 0; gc < LEADERBOARD_GAMES.length; gc++) {
      if (LEADERBOARD_GAMES[gc] && LEADERBOARD_GAMES[gc].id !== COIN_BOARD_ID) {
        totalGameCount++;
      }
    }
    foot.textContent = '全站 ' + totalGameCount + ' 款游戏共用【奶盖】钱包 · 每日福利上限 ' + DAILY_BONUS_CAP + ' 奶盖（今日已领 ' + w.todayBonusEarned + '）';
    card.appendChild(foot);
  }

  function refreshOpenCoinModal() {
    if (typeof document === 'undefined') return;
    var overlay = document.getElementById('playroomCoinLbModalOverlay');
    if (!overlay) return;
    var card = overlay.querySelector('.pr-clb-card');
    if (!card) return;
    renderCoinModalContent(card);
  }

  function openCoinLeaderboardModal() {
    if (typeof document === 'undefined') return null;
    closeModal();
    closeCoinLeaderboardModal();
    ensureCoinModalStyle();

    var w = loadWalletState();
    if (w.tot > 0 && w.tot > lastCoinCloudUploadedTot) {
      scheduleCoinLeaderboardSync(w);
    }

    cloudStatus.syncing = true;

    var overlay = document.createElement('div');
    overlay.id = 'playroomCoinLbModalOverlay';
    overlay.className = 'pr-clb-overlay';
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeCoinLeaderboardModal();
    });

    var card = document.createElement('div');
    card.className = 'pr-clb-card';
    renderCoinModalContent(card);

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    syncLeaderboard(COIN_BOARD_ID);
    return overlay;
  }

  // 初始化时立即清理旧队列，断网时也进行清理。
  getUid();
  readCurrentPendingUploads();
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('online', function () {
      cloudStatus.online = true;
      flushPendingUploads();
    });
    window.addEventListener('storage', function (e) {
      if (e && e.key === WALLET_STORAGE_KEY) {
        notifyWalletListeners(loadWalletState());
      }
    });
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        flushPendingUploads();
      }
    });
  }
  setTimeout(function () {
    flushPendingUploads();
  }, 400);

  if (!IS_PROD_ENV && typeof document !== 'undefined') {
    var mountTestBadge = function () {
      if (!document.body || document.getElementById('playroomTestEnvBadge')) return;
      var badge = document.createElement('div');
      badge.id = 'playroomTestEnvBadge';
      badge.textContent = '测试版 · 成绩不入正式榜（点击隐藏）';
      badge.title = '当前为测试环境，本地存档与正式站隔离，成绩不会上传至正式排行榜';
      badge.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:2147483647;background:rgba(245,158,11,0.92);color:#1f2937;font:600 12px/1.4 system-ui,-apple-system,sans-serif;padding:4px 10px;border-radius:999px;box-shadow:0 2px 8px rgba(0,0,0,0.25);cursor:pointer;user-select:none;';
      badge.addEventListener('click', function () { badge.remove(); });
      document.body.appendChild(badge);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountTestBadge);
    } else {
      mountTestBadge();
    }
  }

  global.PlayroomStore = {
    IS_PROD_ENV: IS_PROD_ENV,
    TOP_LIMIT: TOP_LIMIT,
    COIN_BOARD_ID: COIN_BOARD_ID,
    getUid: getUid,
    getNickname: getNickname,
    setNickname: setNickname,
    getLeaderboardGames: getLeaderboardGames,
    getLeaderboardGameConfig: getLeaderboardGameConfig,
    getLeaderboard: getLeaderboard,
    submitScore: submitScore,
    buildCloudBadge: buildCloudBadge,
    allowsCloudScore: allowsCloudScore,
    getPlayerRank: getPlayerBest,
    getPlayerBest: getPlayerBest,
    syncLeaderboard: syncLeaderboard,
    syncAllLeaderboards: syncAllLeaderboards,
    flushPendingUploads: flushPendingUploads,
    getCloudStatus: getCloudStatus,
    onLeaderboardUpdate: onLeaderboardUpdate,
    openModal: openModal,
    closeModal: closeModal,
    getNaigaiIconSvg: getNaigaiIconSvg,
    formatCoins: formatCoins,
    getWallet: getWallet,
    getBalance: getBalance,
    spendCoins: spendCoins,
    grantBonusCoins: grantBonusCoins,
    migrateLegacyCoins: migrateLegacyCoins,
    onWalletUpdate: onWalletUpdate,
    getCoinLeaderboard: getCoinLeaderboard,
    openCoinLeaderboardModal: openCoinLeaderboardModal,
    closeCoinLeaderboardModal: closeCoinLeaderboardModal
  };
})(window);