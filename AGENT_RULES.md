# 游戏开发与双环境发布规范（AGENT_RULES）

## 一、新增游戏的 3 条铁律（双环境通用）

1. 新游戏统一放在 `games/<英文名>/` 目录中，并将游戏入口放在该目录下的 `index.html`。
2. 所有页面、样式、脚本和游戏资源一律使用**相对路径**，不依赖 npm、webpack、Vite 或其他构建工具（严禁引入外部构建流程或需要打包才能运行的 ES Module）。
3. 新游戏只需在 `games-data.js` 的 `window.GAMES` 数组末尾追加一条记录。除测试站必要的“测试版”标识外，不要随意修改游戏大厅首页的 HTML、脚本或样式框架。

---

## 二、双目录职责与仓库映射

| 环境 | 本地目录 | Git 远端 (`origin/main`) | 线上地址 |
| --- | --- | --- | --- |
| **正式版** | `D:\gemination\my-games` | `https://github.com/Red17177/my-games.git` | `https://red17177.github.io/my-games/` |
| **测试版** | `D:\gemination\my-games-test` | `https://github.com/Red17177/my-games-test.git` | `https://red17177.github.io/my-games-test/` |

- **什么时候在 `my-games-test` 开发**：
  - 开发全新游戏原型、需要真机/好友灰度试玩；
  - 对已有正式游戏做大幅度数值平衡调整、机制重构或高风险改动；
  - 任何尚未验证稳定、不能直接影响正式玩家的改动。
  - **原则**：测试站保持轻量精简，只上线当前正在测试的少数几个游戏，不放全量游戏。
- **什么时候合入 `my-games`**：
  - 仅在测试版验证通过、或属于确认直接上线/热修复的小改动时合入正式目录。
  - **严禁**将任何 `*-test` 目录保留或提交到 `D:\gemination\my-games\games\`（`一键发布正式版.bat` 会自动拦截报错）。

---

## 三、命名规范

- **正式版目录**：`my-games\games\<正式英文id>\`（例如 `naiwa-trial`）。
- **测试版目录**：`my-games-test\games\<正式英文id>-test\`（例如 `naiwa-trial-test`）。
- **测试站 `games-data.js` 配置**：
  - `id` 必须与目录名完全一致（即 `<正式英文id>-test`）；
  - `title` 统一加上 `【测试版】` 前缀标识；
  - `tags` 数组中必须包含 `'测试版'`。
- **资源引用**：测试版应尽量保持自包含，避免使用 `../<其他正式游戏>/` 的跨游戏相对路径（防止精简测试站出现 404）。

---

## 四、数据隔离规范

由于 GitHub Pages 的 `/my-games/` 与 `/my-games-test/` 位于同一域名 `red17177.github.io` 下，浏览器共享 `localStorage` 与 Cookie，因此必须严格隔离：

1. **云端排行榜隔离（Supabase）**：
   - `player-store.js` 通过 `IS_PROD_ENV` 严格判断：仅 `red17177.github.io/my-games/` 视为正式环境。
   - **测试版严禁向正式站 Supabase 写入任何成绩或队列数据**。
   - 不得绕过 `player-store.js` 的环境检查直接请求 Supabase 写入接口。
2. **本地存档隔离**：
   - `player-store.js` 在非正式环境会自动为所有存储键和 Cookie 加上 `test_` 前缀。
   - 游戏自身的 `localStorage` 键名（如最高分、静音偏好、通关记录等）在测试版中也**统一加 `test_` 前缀**（例如 `test_naiwa_trial_records_v1`、`test_naiwa_trial_muted`）。
3. **测试站 UI 标识**：
   - 测试站首页保持醒目的“测试版”标识，且 `player-store.js` 会在非正式环境左下角自动挂载 `测试版 · 成绩不入正式榜` 悬浮徽章。

---

## 五、测试转正（上线）与下线清理流程

1. **在测试站验证**：在 `D:\gemination\my-games-test` 修改并双击 `一键发布测试版.bat` 推送至 `my-games-test`，等待约 1 分钟后在测试站完成 PC/移动端验证。
2. **合入正式版**：
   - 将验证通过的代码合入 `D:\gemination\my-games\games\<正式英文id>\`；
   - **去除 `-test` 后缀**（目录名、`games-data.js` 的 `id`/`title`/`tags`）；
   - **还原本地存档键名**（移除 `test_` 前缀，确保与正式玩家历史存档兼容）；
   - **清理临时调试代码与测试日志**；
   - **更新资源缓存版本号**（如 `<script>` / `<link>` / `coverImage` 上的 `?v=...` 查询参数），确保玩家浏览器拉取到最新版本。
3. **发布正式版**：在 `D:\gemination\my-games` 双击 `一键发布正式版.bat`，确认脚本通过 `*-test` 目录拦截检查后输入 `Y` 回车推送。
4. **清理测试站**：正式上线确认无误后，从 `D:\gemination\my-games-test\games\` 删除已转正的游戏目录，并从 `D:\gemination\my-games-test\games-data.js` 移除对应条目，重新运行 `一键发布测试版.bat`，保持测试站轻量精简。
