# 喵汪星人吸貓擼狗店 — 給 Codex 的工作規則

用戶會在不同電腦開發，也會同時使用 Claude Code（規則在 `CLAUDE.md`）。Codex 照本檔規則工作；兩份規則衝突時以本檔的「與 Claude 協作」為準。

## 與 Claude 協作
- **一律開自己的分支＋worktree**：從最新的 `origin/dev`（或任務指定的分支）開 `codex/<主題>`，用 `git worktree add` 在獨立資料夾工作，不要在主資料夾直接切分支。
- **動手前先回報範圍**：列出要改哪些檔案、做法、影響，等用戶確認再改。
- **不要碰** `main`、`dev`、`cat1` 以及別人的 `claude/*` 分支；不要 merge、rebase、force push 它們。
- 做完 push 自己的 `codex/*` 分支並回報，由用戶決定何時合併。

## 每輪改動
- 寫進 `DEVELOPMENT_LOG.md`「第 N 輪」：需求原文、做法、驗證。N 接在檔案裡最大的輪數後面（合併時若和 Claude 撞號，以先進 `dev` 的為準、後者順延）。
- 數值集中在 `js/data.js`。
- 不用外部圖片素材，角色、家具、地圖都用 Canvas 程式繪製（`assets/` 只有既有 logo）。
- 實際在瀏覽器載入 `index.html` 驗證（可用 puppeteer／playwright），手機 390×844 與桌機 1280×800 都要看，沒有 page error 才算完成。
- **不用截圖驗證**（用戶 2026-12-01 指定）：更新或上版都不要截圖、不要看截圖比對畫面；驗證只用無頭瀏覽器檢查 page error／console error 與腳本斷言。本檔其他提到截圖、「要看」畫面或部署後像素驗證的步驟，以這條為準。
- 本機預覽：在 repo 根目錄 `python -m http.server 8080 --bind 127.0.0.1`，開 http://127.0.0.1:8080/

## 貓狗1／貓狗2（2026-11-20 起，兩條線永遠不互相合併）
- **貓狗2**＝`main`/`dev`（預設改這個）。Vercel 專案 meowoof-shop-2，push `main` 自動部署：https://meowoof-shop-2.vercel.app 。`dev`、`cat1` 不會觸發部署（見 `vercel.json`）。
- **貓狗1**＝`cat1` 分支，平台專用版：https://meowoof-shop-claude.vercel.app （專案 meowoof-shop-claude，沒接 GitHub，要手動 `vercel --prod`，Codex 不要自己部署）。不放作者其他遊戲、抖內區放聯絡信箱。
- 要把貓狗2 的功能帶到貓狗1：從 `origin/cat1` 開 `codex/cat1-*` 分支，用 cherry-pick 或手動移植選定項目，不可整個 merge `main`；保留貓狗1 自己的改動。

## 程式結構（純前端，無建置步驟）
| 檔案 | 內容 |
|---|---|
| `index.html` | 版面骨架、HUD、面板、Vercel Analytics |
| `style.css` | 樣式；各輪新增的樣式附在檔尾並註明輪數；手機版在 `@media (max-width: 820px)` |
| `js/data.js` | 所有數值、名稱、卡牌（`G.CARD_FX`）、光環（`G.AURAS`）、行銷（`G.ADS`） |
| `js/sim.js` | 店面經營模擬、存讀檔（`sim.serialize`）、行銷效果 |
| `js/battle.js` | 收購戰鬥（回合制模擬＋事件重播）、光環引擎 `B.auraKit` |
| `js/abyss.js` | 南極深淵地牢（即時格子戰鬥、卡牌牌組） |
| `js/draw.js` | Canvas 像素繪圖（店面、地圖、戰鬥、地牢） |
| `js/bgm.js` | 程式合成背景音樂 |
| `js/ui.js` | 面板 HTML、事件處理、手機縮放與底部面板 |

存檔在 localStorage；新增存檔欄位要相容舊存檔（缺值要有預設）。
