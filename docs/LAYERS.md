# Layer editor / 圖層編輯器

Open **Layer editor** at `/layers`, or choose **Open in layer editor** below an image in the regular editor. The current image transfers as a single editable layer. The regular editor's undo stack stays on its original page.

## Working with a composition

1. Choose **Add image** or drag files onto the canvas. The first photo sets the initial size. **New canvas** lets you start with specific dimensions. Use **Add text** to create a type layer, then edit its font, fill, stroke and shadow in **Layer**.
2. The top row in **Layers** is the frontmost layer. Select a row to adjust opacity, blend mode or position. Drag to move, drag a corner to resize about the center, or hold Shift to keep proportions. Use the inspector for precise dimensions, rotation, flips and skew.
3. Draw a rectangle, lasso or brush selection. Blue indicates the selected area. **Eraser** subtracts from this selection. **Mask** offers inversion, feathering, expansion and contraction. When there is no active selection, the last three controls modify the selected layer's mask.
4. Choose **Reveal selection** or **Hide selection** to replace the mask. **Erase on layer mask** paints transparency directly. Restore an earlier mask with Undo or use **Load mask** to edit its selection again. Masks move with their layers.
5. In **Color**, use the three control points on the tone curve, black and white levels, gamma, HSL, temperature and tint. Import a 3D `.cube` LUT (grid 2–65, up to 12 MB), and adjust its intensity.

**Custom shortcuts** accepts key combinations. Mod means Ctrl or ⌘. Defaults include Mod+Z for undo, Mod+Shift+Z for redo and Mod+S to save. Shortcuts are local to this browser. Up to 30 edits are available in the current session.

## Private projects and exports

**Save project** downloads a self-contained `.bloom.json` file. Keep it private. It contains the embedded source images, including hidden layers, masks, selection, text and color settings. **Open project** restores the editable document. Changes stay in memory until saved. Project files omit undo history and font files, so text can render differently if fonts are unavailable.

**Export image** flattens visible layers to PNG, WebP or JPEG. JPEG uses a white background. Canvas dimensions are limited to 4096 px per edge. Larger inputs are scaled down on import. Projects support 24 layers, 64 million combined image and mask pixels, and up to 180 MiB per project. Individual photo inputs are limited to 50 MiB. Masks use up to 1536 px per edge. The preview uses up to 1100 px per edge.

## AI tools

- **Remove background** runs the existing MODNet portrait model locally on the active image layer. First use requires a model download of approximately 25 MB. Hair refinement uses nearby image colors to adjust uncertain matte edges. Inspect the result and use mask editing for manual corrections.
- **Repaint selection** sends the visible composition and selection to the configured image provider. A provider key is required and charges may apply. Providers without native masks receive a highlighted edit region. Review private content before submitting. The editor clips the generated patch to the selection on a new layer. Cancel prevents a late result from changing your document. The provider may still charge for a dispatched request.

## 繁體中文快速操作

在 `/layers` 新增圖片或文字，也可從一般編輯器選擇「在圖層編輯器開啟」。第一張照片會決定初始畫布大小。圖層清單最上方為前景，拖曳角落可縮放，按住 Shift 可維持比例。

使用矩形、套索或筆刷建立藍色選區。「橡皮擦」可扣除選區，「擦除圖層遮罩」則直接修改遮罩。羽化、擴張及縮小優先套用於選區，無選區時修改目前圖層的遮罩。可在調色區調整曲線、色階、HSL、白平衡或匯入 3D LUT。

「儲存專案」會下載包含隱藏圖層及原始影像的 `.bloom.json` 檔，請妥善保管。離開前請先存檔，最多 30 步的復原紀錄僅保留在本次編輯中。「匯出圖片」會將可見圖層合併成單張圖片。

人像去背在本機執行，首次使用約需下載 25 MB。髮絲修復會根據附近顏色調整邊緣。「重繪選區」會將可見合成圖和選區傳送至已設定的 AI 供應商，可能產生費用。輸出會裁切至選區並新增於獨立圖層。
