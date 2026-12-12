# 素材目錄與部署量測

正式建置會將完整目錄分成多個可快取的區塊。素材頁與試穿選擇器仍需完整目錄，才能依原始順序跨類別搜尋、分頁、恢復選取項目。首頁與多人合成不載入這些區塊。瀏覽器只使用服裝分類與統計數量，原始分類依據仍保留在專案 JSON，供稽核與 MCP 使用。

第一次輸入搜尋字詞時，瀏覽器將搜尋欄位送入專用 Worker。之後只傳查詢並回傳素材 ID。清空搜尋立即恢復列表，離開頁面會停止 Worker。如果無法建立 Worker，頁面會在主執行緒使用相同索引。每頁最多顯示 24 個群組。

## 驗證方式

- `npm run build` 會驗證首頁、多人合成、素材區塊及靜態網站容量。目錄單一區塊上限為 160 KiB，合計上限為 400 KiB。建置時由 sharp 產生最長邊 320 px 的 WebP 縮圖，合計上限為 16 MiB。開發環境直接顯示原圖。
- `npm run test:e2e -- e2e/material-performance.spec.ts e2e/generated-clothing.spec.ts` 會檢查行動版列表、搜尋、縮圖失敗時的原圖備援、原始 PNG 尺寸與下載位元組。Playwright 會在測試輸出目錄留下 `mobile-material-search.json`，記錄首次查詢時間、卡片數、Chromium 主頁面的 JavaScript 堆積用量、節點數及腳本執行時間。首次查詢包含瀏覽器自動化等待。堆積用量不包含 Worker、解碼後的圖片與 GPU 記憶體。
- `npm test -- scripts/material-catalog-plugin.test.ts constants/tryOnMaterialIdentities.test.ts` 逐筆比對分塊解碼結果、身分索引、排序、授權與提示詞。

## 選用的分離部署

預設 GitHub Pages 繼續發佈完整的 `dist/`。有同源反向代理的環境可以在建置完成後執行 `npm run assets:split -- /tmp/bloom-release`，指定尚未存在且位於建置目錄之外的輸出資料夾。腳本保留原建置並驗證兩個輸出合計的檔案數與位元組數。

1. 將 `materials/` 內的檔案放到物件儲存或素材伺服器，保留 `images/tryon-materials/` 路徑與授權文件。
2. 將 `site/` 內的檔案放到網站伺服器。預覽縮圖會隨網站發佈。
3. 在網站的部署前綴下，將 `images/tryon-materials/*` 原封不動導向素材伺服器，其他路徑交給網站伺服器。先發佈原始素材，再切換網站。瀏覽器仍使用相同來源與原始路徑，不需放寬 CSP。

兩個輸出都需要部署。只發佈 `site/` 會讓檢視大圖、下載與生成缺少原始參考檔。

### 三個部署來源

如單一來源有更嚴格的容量上限，可執行 `npm run assets:split -- --partitioned /tmp/bloom-partitioned`。同源反向代理依下表順序比對部署前綴之後的路徑。三個資料夾都要發佈，並設定正確的圖片與 WebAssembly MIME 類型。

| 優先順序 | 路徑                                                               | 輸出資料夾   | 本機建置樣本（bytes） |
| -------- | ------------------------------------------------------------------ | ------------ | --------------------: |
| 1        | `images/tryon-materials/*.png`、`images/scenes/*`、`assets/*.wasm` | `media/`     |           152,676,848 |
| 2        | 其餘 `images/tryon-materials/*`                                    | `materials/` |           300,134,175 |
| 3        | 其他路徑                                                           | `site/`      |            40,772,343 |

樣本共 5,990 個檔案、493,583,366 bytes。分離後網站主體限制為 90 MB，另外兩個來源分別限制為 350 MB。完整站台仍超過 350 MB，光是原始試穿素材目錄就有 396,932,645 bytes。所有部署模式保留原始圖檔、生成參考與來源文件。

## 首頁與多人合成

首頁第一次載入只需要共用訊息、工具名稱與範本。進入其他路由前補齊完整語系。兩種字典使用獨立的版本化快取，網路失敗仍能重試完整模組。建置保留原本 150 KiB 的完整語系備援檢查，另以 130 KiB 限制首頁 JavaScript 加上實際載入的單一語系 JSON，兩者都使用 gzip 大小。

本機正式版樣本中，首頁英文為 129,650 bytes，繁體中文為 131,174 bytes。完整語系模組備援最高 150,970 bytes。多人合成初始 JavaScript 為 379,221 bytes，含 Workbox 用戶端，低於 380 KiB 上限，仍高於 320 KiB 目標。這些容量不代表所有路由或後續產生圖片的載入成本。
