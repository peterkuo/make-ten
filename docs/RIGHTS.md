# 權利與素材來源紀錄（make-ten）

- **程式與設計**：原創撰寫，依 MIT License © 2026 TaiOne 授權（見根目錄 `LICENSE`）。
- **圖示與視覺素材**：
  - 介面小圖示（問號、框選、滑連、提示、復原、重開、紀錄、音效、分享）：均為專案內原創手寫單色向量 SVG，無外部圖示庫。
  - 應用程式圖示（`icons/app-180.png`、`icons/app-192.png`、`icons/app-512.png`）：由 `tools/icons.mjs` 以 Node.js 內建 `zlib` 演算法原創生成，無第三方圖片或字型素材。
  - 個人最佳 PB 曲線：以執行期 `document.createElementNS` 原生 SVG 繪製，無第三方圖表庫。
- **字型**：僅使用系統預設字體堆疊（`system-ui` 等），零外部字體下載或嵌入。
- **音效**：使用瀏覽器原生 Web Audio API 即時合成短暫正弦／三角波提示音，無外部音訊檔、無靜音防休眠音訊。
- **統計與隱私**：僅於正式站 `https://peterkuo.github.io/make-ten/` 連網開啟時向 `https://taione.goatcounter.com/count` 發送一次匿名瀏覽計數（無查詢參數、無片段、無遊戲成績或個人資料）。本機預覽與離線單檔完全不送出。
- **範本與規範**：共用架構衍生自作者自身維護之 `webapp-kit`（MIT License）。
