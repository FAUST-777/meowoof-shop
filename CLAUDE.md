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
