# 專案交接（make-ten）

## 目標與使用情境
- 產品名稱：湊十消除 / Make 10 Grid（`make-ten`）
- 版本：`v002 · Beta`（`version.js`: `const RELEASE = 'v002';`）
- 核心玩法：`7 × 9` 極簡等寬數字方格，單指框選（矩形或八方向相鄰滑連）湊滿總和 10 即消除，支援「經典清盤」／「掉落補齊」切換。含「每日同盤（日期種子＋分享）」、「120 秒計時刷分（PB 曲線）」與「無盡禪模式」。
- 目標裝置：全裝置（行動裝置優先，單手大拇指操作友善；桌機滑鼠與完整鍵盤支援）。

## 使用者已確認的偏好、專案例外及原因
- 授權範圍：使用者明確授權直接實作、自動化驗收、本機 Git 提交、GitHub 建倉推送並啟用 Pages（`v001 · Beta`）、投遞公開目錄佇列、收尾並 archive 對話。
- R053 分享歸類：屬成果／每日同盤／分數挑戰型 App，分享鍵置於主頁操作列與結算彈窗。
- R042：`offline.html` 保留唯一外部連結 `https://peterkuo.github.io/webApps/`（點擊才開）；頂部 `v001 · Beta by TaiOne` 為純文字不可點擊。
- 捷徑評估：已支援深連結 `#mode=daily&date=YYYY-MM-DD&refill=classic|drop`、`#mode=timed`、`#mode=zen`；不需 Siri 捷徑或外部 API。
- 多份安裝評估：本機 `localStorage` 保存紀錄與連勝；iOS 多份加入主畫面天然獨立、Android 通常共用來源儲存。因屬極簡遊戲，不額外塞入多份安裝教學以守住 80/20 說明精簡（日後轉正可視需求補充）。

## 檔案分工、資料保存、版本與快取機制
- `engine.js`：純遊戲邏輯（PRNG、每日種子、矩形/滑連求解器、清盤/掉落/防死盤重排、storage 驗證、深連結、PB 曲線計算），可由 Node 直接載入測試。
- `app.js`：UI 互動、觸控框選/滑連、鍵盤控制、Web Audio 輕音、內嵌 SVG PB 曲線、全域錯誤逃生門。
- `locales.js`：18 語系完整翻譯（保留 `webapp-kit` 28 個基礎鍵並補齊遊戲介面鍵；`ar` 啟用 `dir="rtl"`）。
- `style.css`：無印低彩度紙感 Token、等寬數字防抖、桌面/手機直式/手機橫式三段 RWD、`prefers-reduced-motion`。
- `index.html` / `offline.html`：主頁面與單檔離線版（由 `tools/offline.mjs` 產生）。
- `sw.js` / `site.js` / `download.js` / `versions.js`：瀏覽器自動更新、主畫面手動更新、離線快取隔離、GoatCounter 正式站匿名瀏覽計數。
- 資料鍵：`make-ten:state:v1`（含 `schemaVersion: 1`）與 `make-ten:lang`。

## 單檔離線版產生與驗收、授權和素材來源
- 產生指令：`node tools/offline.mjs`（或 `node tools/prepare-preview.mjs`）。
- 授權：MIT License © 2026 TaiOne（見 `LICENSE` 與 `docs/RIGHTS.md`）。
- 圖示與素材：所有 SVG 圖示均為手寫原創單色幾何線條；`icons/app-{180,192,512}.png` 由 `tools/icons.mjs` 以純 Node PNG 演算法原創生成。

## 本次更新的通用偏好與範本同步狀態
- 已對齊 `TASTE.md` v1、`design.md`、`languages.md`、`legal.md`、`publishing.md`（基準紀錄於 `.webapp-kit` 與 `docs/WEBAPP-RULES.md`）。
- 無跨專案規範異動需求。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- Local 測試清單：已執行 `catalog.mjs --add make-ten "湊十消除"`；本機 4417 清單服務目前未啟動，`--refresh` 回傳 `fetch failed`（待開啟服務後自動刷新）。
- GitHub 公開目錄（`webApps`）：已透過投遞箱執行 `node tools/publish-app.mjs make-ten --sync --queue`，成功入列 **`directory_queue` `id: 13`**（`v001` / `b9b7ab01cb139577b6e52537a36978261bf48a08` / `https://peterkuo.github.io/make-ten/`），待 `webApps` 專屬窗口批次 `flush`。

## 本機預覽、測試、建置及發布指令
```powershell
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
node tools/publish.mjs
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/make-ten`（公開，`main` 分支根目錄 Pages）
- 正式網址：`https://peterkuo.github.io/make-ten/`
- 註：因本機 `gh` OAuth Token 僅具 `gist, read:org, repo` 權限、未含 `workflow` scope，已自首次提交移除 `.github/workflows/verify.yml` 以完成推送；本地驗收全數通過（`verify.mjs` 20/20、`stability-lint` 0/0、`stability-smoke` 5/5、核心互動 10/10）。日後若授權 `workflow` scope 可再補回 CI workflow。

## 已測項目與結果、實機待測項目
- `node --test tools/verify.mjs`：**20/20 PASS**（含 `MakeTenEngine` 每日種子、框選／滑連提示與求解、清盤／掉落、損毀 storage 復原、深連結解析、PB 曲線、18 語系、離線單檔、SW 快取隔離、GoatCounter 隱私隔離、R042、零孤兒控件）。
- `node tools/stability-lint.mjs make-ten`：**0 error(s), 0 warn(s)**。
- `node tools/stability-smoke.mjs make-ten --no-slot`：**5/5 PASS**（潔淨載入、損毀 `localStorage` 自癒、3 視窗不溢位、離線操作、惡意連點）。
- 專案核心互動 CDP 煙霧測試（`core-check.mjs`）：**10/10 PASS**（桌機 `1280×800`、框選拖曳消除、重整還原、滑連拖曳消除與 Undo、120s 計時首次操作啟動、統計／PB 彈窗、說明 R042/R034、`de` 與 `ar` RTL 不爆版、手機直式 `390×844` 磚塊 `46×46.3px`／按鈕 `≥48px`／無溢位、手機橫式 `844×390` 無溢位、`file://` 實開 `offline.html`、0 console/page error）。
- GitHub Pages API 驗收：`https://peterkuo.github.io/make-ten/` 已回報 **`status: "built"`**（`https_enforced: true`、`error: null`，部署提交 `b9b7ab01cb139577b6e52537a36978261bf48a08`，耗時 `30452ms`）。
- 線上 HTTP 連線備註：本機網路對 `peterkuo.github.io:443` 逾時（`UND_ERR_CONNECT_TIMEOUT`），因此外部 HTTP 200（`index.html`、`version.js`、`offline.html`）與實機載入尚待可直連環境複核。
- 實機待測：iPhone Safari 瀏覽器與加入主畫面頂部安全留白、實體靜音開關下音效行為、Android Chrome 多觸控拖曳與獨立安裝更新流程。

## 已知限制與下一步
- v002 Beta（2026-12-26 依 `docs/REVIEW.md` 修繕）：
  - **手機首屏與 80/20 減法（R100）**：`--top-gap` 由 `40px` 降至 `10px`，手機直向 `.board-frame` 加上 `max-height: calc(100dvh - 295px)` 等比縮放保護；HUD 精簡為 2 欄（移除冗餘可消數），`#soundBtn` 移至 `#helpDialog` 頂部，底部 `#actionBar` 縮減為 5 鍵（`提示 / 復原 / 紀錄 / 分享 / 重開`）並移除 `#shareBtn` 實心強調色，同時將危險鍵「重開」遠離高頻「復原」（R099）。
  - **五大互動與邏輯破口修補**：修正點選滑連（tap-chain）在第 2 格總和 `< 10` 被誤清的 Bug（支援 3+ 格點擊串接與點末格回退）；鎖定「每日」模式為可公平結算與累積連勝的「清盤」賽制並隱藏每日模式下的補位切換；實作各模式／補位獨立進度保存（`savedGames`）杜絕切模式誤清進度，並於 120 秒暫停還原時顯示 `pausedResume`（18 語系補齊）；補齊兩點框選超載（`> 10`）紅閃與提示音；修正 `site.js` 更新重載改查 `dialog[open]`。
  - **消磚動畫、分享升級與 Top Layer Toast（R098）**：接通 `.tile.is-clearing` 150ms 淡出動畫與 `clearingLock`（3+ 格多消附綠框回饋）；`buildShareText` 加入「框選／滑連」標籤與每日清盤 `7×9` 純字元迷你棋盤輪廓（`■`/`□`）；`#toast` 升級為 `popover="manual"` Top Layer。
  - **驗收結果**：`node tools/offline.mjs` 重建離線單檔；`node --test tools/verify.mjs` **20/20 PASS**；`stability-lint make-ten` **0 error(s), 0 warn(s)**；`stability-smoke make-ten` **5/5 PASS**。
- 後續視實機回饋微調轉正（拿掉頁首 `· Beta` 標記）、在具 `workflow` scope 的環境視需要補回 `.github/workflows/verify.yml`，並待 `webApps` 批次 `flush` 後確認公開目錄正式上架與 Local 4417 清單刷新。
