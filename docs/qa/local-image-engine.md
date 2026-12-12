# 本機影像引擎

轉檔工具、上傳前壓縮及下載轉檔共用 `utils/imageEngine.ts`。需要轉檔時再載入模組。引擎接受 Blob 或 File，不會將來源傳出瀏覽器。

```ts
const { processImage } = await import('../../utils/imageEngine');
const { blob, width, height, backend } = await processImage(file, {
  maxWidth: 2048,
  maxHeight: 2048,
  format: 'jpeg',
  quality: 0.92,
  brightness: 0,
  contrast: 1,
  saturation: 1,
  signal: controller.signal,
});
```

- 預設輸出 PNG，亦可選 JPEG 或 WebP。尺寸上限只會等比例縮小，JPEG 會墊白底。瀏覽器無法編碼指定格式時會回報錯誤。
- 品質範圍 0 至 1，亮度 -1 至 1，對比與飽和度 0 至 2。RGB 調整保留透明度。輸出不得超過 67,108,864 像素或單邊 32,767 像素。瀏覽器與裝置可能有更低限制。
- 同一時間只處理一張完整影像。工作執行緒透過 OffscreenCanvas 解碼、縮放與編碼，結束或取消即釋放。無法使用 Worker 時改用頁面 Canvas。未開始的工作也可透過 AbortSignal 取消。
- 有顏色調整且輸出至少 262,144 像素時，Worker 會嘗試 WebGPU 運算。每次處理最多 1,048,576 像素，裝置或著色器失敗時以同一公式在 Worker 擷取的區塊上計算。回傳的 backend 為 webgpu、worker 或 canvas。這個上限只約束色彩運算區塊，完整解碼與輸出畫布仍需要額外記憶體。

## 驗證

本機預設執行 Chromium。安裝三種瀏覽器後執行下列命令，可比對上傳、路由、PNG 編碼、停用 Worker 的備援及去飽和像素結果。若已有同版正式建置，可設定 `PLAYWRIGHT_PREBUILT=true` 重用 `dist/`。

```sh
npx playwright install --with-deps chromium firefox webkit
PLAYWRIGHT_CROSS_BROWSER=true npm run test:e2e -- e2e/smoke.spec.ts e2e/image-engine.spec.ts
```

CI 在推送 main 時由部署流程呼叫一次，PR 則直接觸發。瀏覽器工作使用通過容量檢查的同一份根路徑建置。GitHub Pages 另以其專用路徑建置。Chromium 執行完整套件，Firefox 與 WebKit 執行上述兩個檔案。
