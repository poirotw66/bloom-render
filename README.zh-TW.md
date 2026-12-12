# BloomRender

[English](./README.md) | [繁體中文](./README.zh-TW.md)

**瀏覽器裡的 AI 照相館 — 自備 Gemini／OpenAI／OpenRouter 金鑰，或免金鑰離線 Demo。**

[![CI](https://github.com/poirotw66/bloom-render/actions/workflows/ci.yml/badge.svg)](https://github.com/poirotw66/bloom-render/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![線上 Demo](https://img.shields.io/badge/demo-bloss0m.com-e23d2f)](https://www.bloss0m.com/bloom-render/)

**[線上 Demo → https://www.bloss0m.com/bloom-render/](https://www.bloss0m.com/bloom-render/)** · 點 **試試 Demo** 使用內建範例（無需 API 金鑰、不連線 AI）。金鑰預設只存在此分頁的 `sessionStorage`；可選 **在此裝置記住金鑰** 使用 `localStorage`（見隱私說明）。

![BloomRender 核心流程：試試 Demo → 證件照 → 前後對比](docs/showcase/core-flow.gif)

### 主題 · 繁花 Bloom · 深夜 Night · 新年 New Year

| 繁花 Bloom                                    | 深夜 Night                                    | 新年 New Year                                   |
| --------------------------------------------- | --------------------------------------------- | ----------------------------------------------- |
| ![首頁 · 繁花](docs/showcase/hero-bloom.webp) | ![首頁 · 深夜](docs/showcase/hero-night.webp) | ![首頁 · 新年](docs/showcase/hero-newyear.webp) |

### 功能一覽

| 文字生圖                                       | 證件照 + 4×6″ 排版                                      | 照相館                                                  |
| ---------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------- |
| ![文字生圖](docs/showcase/generate-night.webp) | ![證件照排版](docs/showcase/idphoto-print-newyear.webp) | ![照相館](docs/showcase/photography-service-bloom.webp) |

| 本機強化                                      | 編輯器筆刷遮罩                                    | 提示詞藝廊                                             |
| --------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------ |
| ![本機強化](docs/showcase/enhance-night.webp) | ![筆刷遮罩](docs/showcase/editor-mask-bloom.webp) | ![提示詞藝廊](docs/showcase/prompt-gallery-bloom.webp) |

---

## 功能概覽

[圖層編輯器](docs/LAYERS.md) 支援遮罩與可編輯專案，[品質實驗室](docs/QUALITY.md) 可比較生成結果與建立系列。使用分支流程、批次續跑、RAW 和 HEIC 轉檔、加密備份及選用的 Drive 或 WebDAV 同步，請參閱[工作台指南](docs/STUDIO.md)。

分頁順序：**上傳** → **文字生圖** → **照相館** → **證件照** → **形象照** → **旅遊照** → **主題寫真** → **雙人／團體** → **虛擬試穿** → **影像強化**。

- **上傳／編輯器** — 點選修圖、**筆刷遮罩**、濾鏡、整體調整、自由／證件裁切；復原、重做、對比、下載。
- **文字生圖** — 提示詞、長寬比、1～4 張；下載或送入編輯器。
- **照相館** — 導向證件、形象、主題、雙人／團體與精選組合（**不顯示價格**）。
- **AI 證件照** — 規格、修圖、服裝；前後對比；**4×6″ 排版**（JPG／PDF）；單張與批次 ZIP。
- **形象／旅遊／主題／雙人·團體／試穿** — 各有專頁與 Demo 範例。
- **姿勢與機位資料** — 既有姿勢具備穩定群組、站姿／坐姿、正面／四分之三側面／側面、機位高度及取景欄位。素材頁與試穿素材庫可篩選姿態及視角，詳情顯示實際可用視角；自動提示詞、素材籃生成與 MCP 共用資料。現有插圖皆為全身，機位高度保留「未標示」，不含校準角度或深度圖；既有素材 ID 與配方相容。
- **Agent 素材工具（MCP）** — 透過本機 stdio 唯讀瀏覽分類、中英文關鍵字搜尋、取得參考圖並組裝提示詞／配方。見 [MCP 接入說明](mcp/README.md)；不讀取瀏覽器照片或金鑰，也不呼叫圖片供應商。
- **跨頁素材籃** — 在工具頁挑選內建素材，跨頁與重新整理後保留，並可帶入試穿或生成；只保存素材 ID。帶入既有試穿時保留人物照、服裝、設定與自訂提示詞，替換其他參考圖前會確認。
- **試穿提示詞面板** — 從「提示詞」檢查參考圖順序、複製自動文字、切換自訂或回復自動。自訂文字不會被素材／設定變更覆寫，草稿、歷史重播與失敗重試都會保留。多張自動生成顯示第 1 張的提示詞；自訂模式每張使用相同文字。
- **試穿參考與草稿** — 內建原創 CC0 服裝、姿勢與光線插圖，可另上傳表情、場景等參考；控制保留原背景／姿勢，人物照與參考圖以 IndexedDB 保存草稿，可清除。Demo 僅使用樣本。
- **試穿配方** — 分享連結與 JSON 匯入／匯出預設只包含內建素材 ID 和設定；明確勾選後才包含自訂提示詞，不包含上傳圖片或金鑰；歷史重做還原已保存的人物、服裝與其他參考圖。
- **本機強化** — 瀏覽器內去背與 2× 放大（免金鑰）。
- **提示詞藝廊** — 社群預設；一鍵套用到生圖／修圖／調整／濾鏡。
- **一鍵玩法** — 79 個病毒式風格模板（公仔、年代、台灣、玩具、藝術、復古、社群、服裝、節慶、寵物）；收藏／最近使用、分類篩選與同款連結（`/r#…`）。
- **一鍵多風格拼圖** — 上傳一張照片、勾選 4–6 個玩法，下載帶標籤的拼貼圖（`/style-collage`）。
- **多人合成** — 上傳 2–4 張人像，套用同框玩法樣板（`/multi-person`）。
- **個人預設** — 在此瀏覽器儲存最多 20 組提示詞、比例與張數，套用時保留目前的參考圖。
- **接著使用其他工具** — 把作品送往本機強化、老照片修復或試穿，確認預覽後再生成。
- **本次工作階段的任務** — 開啟歷史側欄查看進度，在原工具仍開啟時取消或重試支援的項目。重新整理會清除任務清單，取消後服務商仍可能計費。
- **作品管理** — 命名、作品集、日期、模型、工具與標籤篩選，支援版本追溯、垃圾桶和 ZIP 備份匯入。保留最近 150 件一般作品，收藏與垃圾桶不計入此上限。
- **本機草稿** — 前往 `/drafts` 繼續、另存副本、刪除、套用設定到新照片或關閉自動儲存。草稿照片會留在此瀏覽器。
- **影像工作台** — 在 `/workshop` 一次處理最多 12 張照片，串接最多 10 個步驟。本機支援裁切、社群尺寸、調色、浮水印與品牌版式。換背景、擴圖、移除物件、商品、模特兒與造型使用選定的 AI 服務。
- **模型與參考圖** — 比較指定模型、按日或月份查看圖片費用、設定本機預算，並管理多角度角色檔案。Gemini 提示詞改寫費用另計。[素材效能與分離部署](docs/qa/material-performance.md)。
- **歷史 · 分享 · 對比** — 瀏覽紀錄、分享卡片、前後滑桿。
- **完整歷史匯出** — ZIP 包含結果、原始輸入、參考圖與生成資料，屬私人照片備份；舊紀錄缺少的輸入不會自動補回。素材庫有可搜尋與分享的獨立詳情頁。
- **設定** — Gemini／OpenAI／OpenRouter／線上 Demo；語系；主題（**繁花**、**深夜**、**新年**）。
- **多語系** — 英文、繁體中文。支援 **PWA** 靜態建置。

---

## 快速開始

環境：**Node.js 22.12+**、npm（有 lockfile 時請用 `npm ci`）。

```bash
npm ci
npm run dev
```

依終端網址開啟（預設 [http://localhost:3002](http://localhost:3002)）。

1. 點 **試試 Demo**（或設定 → **線上 Demo（免金鑰）**）用內建範例體驗。
2. 正式生成：設定 → **Google Gemini**、**OpenAI（直接連線）** 或 **OpenRouter（自備金鑰）** → 貼上金鑰（預設僅此分頁 `sessionStorage`；可選在裝置記住）。永不提交或打包。見 [`.env.example`](./.env.example)。

選用旅遊地圖：`public/images/world-map.webp`、`public/images/taiwan-map.webp`（見 [public/images/README.md](public/images/README.md)）。場景參考圖：[docs/SCENE_IMAGES_SOURCES.md](docs/SCENE_IMAGES_SOURCES.md)。

---

## 隱私／自備金鑰（BYOK）

| 情境                    | 作法                                                                                                                                                                                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **設定（BYOK）**        | 齒輪 → **影像供應商**：`Google Gemini`、`OpenAI（直接連線）` 或 `OpenRouter（自備金鑰）`。貼上對應金鑰並選擇模型。預設存於 `sessionStorage`（僅此分頁）。可選 **在此裝置記住金鑰** 同步到 `localStorage`（能使用此裝置或其備份者可能讀到；關閉後會清除本機副本）。永不打包。 |
| **取得金鑰**            | Gemini：[Google AI Studio](https://aistudio.google.com/app/apikey)。OpenAI：[OpenAI API 金鑰](https://platform.openai.com/api-keys)。OpenRouter：[openrouter.ai/keys](https://openrouter.ai/keys)。                                                                          |
| **環境變數／CI／Pages** | 不使用任何 API 金鑰環境變數。建置時請勿設定 `GEMINI_API_KEY`／`OPENROUTER_*` — 前端不會注入金鑰。                                                                                                                                                                            |

OpenAI 使用獨立金鑰與模型設定，直接呼叫官方 [Images API](https://developers.openai.com/api/docs/guides/image-generation)。可選 `gpt-image-2.6-sunburst`（預設）、`gpt-image-2.6-flare` 與 `gpt-image-1.5`。純文字走圖片生成，上傳照片或多張參考圖走圖片編輯。Sunburst 與 Flare 支援介面中的 1K／2K／4K；GPT Image 1.5 則使用最接近的官方方形、直式或橫式尺寸，不保證精確的自訂比例。塗抹遮罩沿用現有的提示詞與色彩覆蓋編輯方式。費用取決於輸入、尺寸與品質，因此未提供固定費用估算。

### 各供應商涵蓋範圍

| 功能                                                                                     | 供應商                                                     |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 文字生圖、編輯器（修圖／濾鏡／調整）、證件照、形象照、旅遊照、主題寫真、雙人／團體、試穿 | 所選供應商（`services/imageProviders/`）                   |
| 旅遊照「自訂場景」**提示詞優化**（文字）                                                 | **僅 Gemini** — 選 OpenAI／OpenRouter 時略過，直接使用原文 |
| 首頁 **模型比較**                                                                        | **僅 Gemini**（比較 Gemini 模型 ID）                       |
| **本機強化**（去背／2× 放大）                                                            | 裝置端 — 不需供應商金鑰                                    |

OpenRouter 請優先選支援影像的模型。請勿提交 `.env`／`.env.local`，也勿把金鑰貼到 issue。

---

## 技術與依賴

- **Runtime**：React 19、TypeScript、Vite 6
- **路由**：React Router 7
- **編輯**：react-image-crop
- **AI**：[@google/genai](https://www.npmjs.com/package/@google/genai)（Gemini）＋ OpenAI 與 OpenRouter Images API（`services/imageProviders/`）
- **本機強化**：[@huggingface/transformers](https://www.npmjs.com/package/@huggingface/transformers)（WebGPU + WASM）
- **批次下載**：JSZip
- **樣式**：Tailwind CSS 4（`@tailwindcss/vite`）＋自訂 CSS
- **開發**：ESLint、Prettier、Vitest、Husky、lint-staged

### 用戶端模型（影像強化）

| 任務     | 模型                                                                                          | 約大小 | 授權       |
| -------- | --------------------------------------------------------------------------------------------- | ------ | ---------- |
| 去除背景 | [Xenova/modnet](https://huggingface.co/Xenova/modnet)                                         | 25 MB  | Apache-2.0 |
| 放大 2×  | [Xenova/swin2SR-classical-sr-x2-64](https://huggingface.co/Xenova/swin2SR-classical-sr-x2-64) | 45 MB  | Apache-2.0 |

---

## 架構

影像生成統一走 `services/imageProviders/`（Gemini／OpenAI／OpenRouter／離線 Demo）。BYOK 金鑰見 `utils/credentialStorage.ts`（預設 `sessionStorage`；可選 `localStorage` 記住）。本機強化在 `services/localEnhance/`。

---

## 可用指令

| 指令                              | 說明                                     |
| --------------------------------- | ---------------------------------------- |
| `npm run dev`                     | 開發伺服器（port 3002）                  |
| `npm run build`                   | 建置至 `dist/`，並產生 SPA 用 `404.html` |
| `npm run preview`                 | 預覽建置結果                             |
| `npm run typecheck`               | `tsc --noEmit`                           |
| `npm run lint`                    | ESLint                                   |
| `npm test`                        | Vitest                                   |
| `npm run format` / `format:check` | Prettier 寫入／檢查                      |

---

## 部署

- 將 `dist/` 部署至任何靜態託管即可。
- **GitHub Pages**：`GITHUB_PAGES=true` → `base` 為 `/bloom-render/`。見 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)。

---

## 文件

完整索引見 [docs/README.md](docs/README.md)。重點：

- **[Showcase 素材](docs/showcase/README.md)** — README 截圖與核心流程 GIF（Wave K/L UI）
- **[BloomRender 操作手冊](docs/BLOOMRENDER_MANUAL.md)**
- **[場景圖來源](docs/SCENE_IMAGES_SOURCES.md)**／**[狀態表](docs/SCENE_IMAGES_STATUS.md)**
- **[型別配置](docs/TYPES.md)**

---

## 貢獻

見 [CONTRIBUTING.md](./CONTRIBUTING.md)。行為準則：[CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)。安全性：[SECURITY.md](./SECURITY.md)。

---

## 授權

[MIT](./LICENSE) © 2026 poirotw66
