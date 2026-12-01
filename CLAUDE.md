# 喵汪星人吸貓擼狗店 — 給 Claude 的工作規則

用戶會在不同電腦開發，每台都有自己的 Claude。以下規則每台都要照做。

## 同步
- **開工前**：`git fetch`，切到 `dev` 並拉到最新（`git checkout dev && git pull`）。
- **每次改完**：commit 後 push 到 `dev`。
- **不要直接 push `main`**：用戶說「上版／部署」才把 `dev` 合併進 `main` 並 push。

## 每輪改動
- 寫進 `DEVELOPMENT_LOG.md`「第 N 輪」：需求原文、做法、驗證。N 接在檔案裡最大的輪數後面。
- 數值集中在 `js/data.js`。
- 不用外部圖片素材，角色、家具都用 Canvas 程式繪製。
- 用無頭瀏覽器（puppeteer）實際載入 `index.html` 驗證，沒有 page error 才算完成。
- **不用截圖驗證**（用戶 2026-12-01 指定）：更新或上版都不要截圖、不要看截圖比對畫面；驗證只用無頭瀏覽器檢查 page error／console error 與腳本斷言。本檔其他提到截圖、「要看」畫面或部署後像素驗證的步驟，以這條為準。

## 貓狗1／貓狗2（2026-11-20 起）
- 貓狗2＝`main`/`dev`，網址見 DEVELOPMENT_LOG 第 25 輪（Vercel 專案 meowoof-shop-2，推 main 自動部署）。
- 貓狗1＝`cat1` 分支，平台專用版：https://meowoof-shop-claude.vercel.app（專案 meowoof-shop-claude，沒接 GitHub，要手動 `vercel --prod`）。不放作者其他遊戲、抖內區放聯絡信箱。兩條線不要互相合併。
