# Live Translator（即時語音翻譯）

一個瀏覽器端的即時語音翻譯 Web 應用。透過麥克風擷取語音，呼叫 Google Gemini API 進行語音辨識與翻譯，並以文字與語音（TTS）輸出譯文。後端以 PHP 實作，可部署於任意支援 PHP 的空間（預設目標為 InfinityFree 免費主機）。

## 功能特色

- 🎙️ **即時語音翻譯**：錄音後即時回傳「原文 / 譯文」雙語對照。
- 🌐 **多語系介面**：前端根據瀏覽器語言自動預設 UI 語言（i18n）。
- 🤖 **Gemini 模型 Fallback**：主力模型異常時自動切換備援模型，並依 429 限流冷卻，提升可用性。
- 🔊 **語音朗讀（TTS）**：可將譯文以語音播報。
- 🔒 **存取密碼保護**：透過 `APP_PASSWORD` 加上 HTTP-only Cookie 進行簡易訪問控管。
- 🎨 **主題與響應式 UI**：支援深色 / 淺色主題，行動裝置友好。

## 技術架構

| 層級 | 技術 |
| --- | --- |
| 前端 | Vanilla JS（無框架）、Web Audio / MediaRecorder、Web Speech API（TTS） |
| 後端 | PHP（接收音訊 Base64，轉呼叫 Gemini API） |
| AI 服務 | Google Gemini API（語音辨識 + 翻譯） |
| 部署 | 任意 PHP 主機（預設 InfinityFree） |

## 目錄結構

```
.
├── index.php                  # 前端 HTML 殼 + 密碼閘道
├── .htaccess                  # 伺服器重寫 / 安全設定
├── api/
│   ├── config.php             # ⚠️ 真實設定（已被 .gitignore 忽略，勿提交）
│   ├── config_sample.php      # 設定範本（提交至版控）
│   ├── translate.php          # 翻譯 API 端點（含模型 Fallback 邏輯）
│   └── fallback_state.json    # ⚠️ 執行期狀態檔（已被忽略，自動重建）
└── assets/
    ├── css/                   # 變數、主題、排版、動畫等樣式
    ├── js/                    # ui / tts / translator / theme / i18n / history / audio / app
    └── icons/                 # SVG 圖示
```

## 環境需求

- PHP 8.1+（需 `curl` 擴充功能）
- 一個有效的 Google Gemini API Key
- **Gemini 模型名稱**：`api/config.php` 的 `FALLBACK_MODELS` 預設為 `gemini-3.x` 系列佔位名稱，**並非真實可用模型**。部署前請將其替換為你 API Key 實際可存取的模型 ID（如 `gemini-1.5-flash`、`gemini-2.0-flash` 等），否則所有請求都會收到 4xx 而失敗。前端頁尾顯示的模型名稱（`index.php`）應與主力模型 `FALLBACK_MODELS[0]` 保持一致。
- 可對外連網的 PHP 主機（用於呼叫 Gemini API）

## 部署步驟

### 1. 取得程式碼

```bash
git clone <your-repo-url>
cd <repo>
```

### 2. 設定環境 config

**切勿直接編輯 `api/config.php` 並提交。** 請複製範本後填入真實值：

```bash
cp api/config_sample.php api/config.php
```

編輯 `api/config.php`，將以下項目改為你的真實值：

- `GEMINI_API_KEY`：從 [Google AI Studio](https://aistudio.google.com/apikey) 取得的 API Key。
- `APP_PASSWORD`：設定一組強密碼，作為應用存取密碼。

> `api/config.php` 已被 `.gitignore` 忽略，因此不會被提交到 GitHub；`api/config_sample.php` 則保留占位符並提交，供他人參考。

### 3. 上傳 / 部署

將整個目錄上傳至 PHP 主機根目錄（例如 InfinityFree 的 `htdocs`）。`api/fallback_state.json` 會在首次執行時自動建立，請確保 `api/` 目錄具備寫入權限。

### 4. 本地快速驗證（可選）

使用內建 PHP 伺服器：

```bash
php -S localhost:8000
```

開啟 `http://localhost:8000`，輸入 `APP_PASSWORD` 即可使用。

## 安全性注意事項

- 🔑 **API Key 與密碼絕不入版控**：`api/config.php` 已在 `.gitignore` 中排除。若曾不小心提交，請立即**輪換（rotate）Gemini API Key** 並清除 Git 歷史。
- 🔄 **定期輪換金鑰**：本專案的 `config.php` 目前以明文儲存真實金鑰，建議佈署後立即於 Google AI Studio 重新產生 Key，並更換 `APP_PASSWORD`。
- 🚫 **勿將 `.env`、金鑰、state 檔提交**：本倉庫已忽略上述檔案；若有新增機密檔，請一併加入 `.gitignore`。
- 🌐 **傳輸安全**：正式環境請啟用 HTTPS，避免密碼與音訊在傳輸中被竊聽。

## 授權

請依專案實際情況補充授權條款（例如 MIT）。
