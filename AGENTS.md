# make-ten 專案規則

此為獨立的 GitHub Pages Web App（`C:\projects\webApp\make-ten`）。先讀 `../webapp-kit/AGENTS.md` 與相關規範（無法存取時讀 [規則快照](docs/WEBAPP-RULES.md)），再依序讀本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`、`docs/RIGHTS.md`。使用繁體中文（台灣）。

## 本專案特有規格與例外

- **產品定位**：滿版極簡等寬數字方格（`7 × 9`）湊十消除益智遊戲，支援「框選（矩形）」與「滑連（八方向相鄰＋回退）」雙手勢，並可切換「經典清盤」／「掉落補齊」。
- **三大模式**：每日同盤（本機日期種子 `YYYY-MM-DD`＋分享深連結 `#mode=daily&date=...&refill=...`）、120 秒計時刷分（內嵌 SVG PB 個人最佳曲線）、無盡禪模式（支援 Undo）。
- **版號標記**：目前為 `v001 · Beta`（`version.js` 嚴格保持 `const RELEASE = 'v001';`，頁首純文字不可點擊顯示 `v001 · Beta by TaiOne`）。
- **R053 分享歸類**：屬於「成果／每日同盤／挑戰計分」型 App，因此分享鍵置於**主頁操作列**與**結算彈窗**。
- **R042 單檔離線連結例外**：`offline.html` 嚴格保留唯一外部連結 `https://peterkuo.github.io/webApps/`（位於「？」說明頁底部，僅使用者主動點擊才開啟），`tools/verify.mjs` 已據此白名單驗證，禁止任何其他外部 `href`／`src` 或 CDN。
- **防抖與觸控隔離**：`touch-action: none` 與 `user-select: none` 僅限定於 `.board-frame` / `.board-grid` 盤面區域；標題、版號、讀數與說明維持原生可選取複製。
- **零外部執行期依賴**：PB 曲線與所有圖示皆為純內嵌 SVG，音效為互動時才觸發的 Web Audio 短音（無靜音防休眠音訊）。
