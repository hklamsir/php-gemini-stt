<?php
/**
 * Live Translator — 主入口
 *
 * 實時語音翻譯應用的 HTML 殼。
 * PHP 僅用於初始語言檢測（根據瀏覽器 Accept-Language 預設 UI 語言）。
 * 所有前端邏輯由 Vanilla JS 處理。
 *
 * @package LiveTranslator
 */

require_once __DIR__ . '/api/config.php';

// ============================================================
// 密碼驗證
// ============================================================

$isAuthenticated = isset($_COOKIE['lt_auth']) && $_COOKIE['lt_auth'] === hash('sha256', APP_PASSWORD);
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $inputPassword = $_POST['password'] ?? '';
    if (hash_equals(hash('sha256', APP_PASSWORD), hash('sha256', $inputPassword))) {
        setcookie('lt_auth', hash('sha256', APP_PASSWORD), [
            'expires' => time() + 86400,
            'path' => '/',
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit;
    } else {
        $error = '密碼錯誤，請重試';
    }
}

if (!$isAuthenticated) {
    ?><!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta name="robots" content="noindex, nofollow">
  <title>Live Translator — 登入</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --color-bg: #020617;
      --color-bg-card: rgba(15, 23, 42, 0.85);
      --color-text-primary: #f1f5f9;
      --color-text-secondary: #94a3b8;
      --color-text-tertiary: #64748b;
      --color-border: rgba(255, 255, 255, 0.08);
      --color-border-strong: rgba(255, 255, 255, 0.12);
      --color-accent: #3b82f6;
      --color-accent-hover: #2563eb;
      --color-accent-glow: rgba(59, 130, 246, 0.40);
      --color-error: #ef4444;
      --color-error-light: rgba(239, 68, 68, 0.12);
      --font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto,
                    'Helvetica Neue', Arial, 'Noto Sans', sans-serif;
      --radius-xl: 1rem;
      --radius-2xl: 1.5rem;
      --radius-full: 9999px;
      --shadow-2xl: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
      --shadow-glow: 0 0 50px var(--color-accent-glow);
      --transition-normal: 300ms cubic-bezier(0.4, 0, 0.2, 1);
      --blur-xl: 64px;
    }

    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: var(--font-sans);
      background: var(--color-bg);
      color: var(--color-text-primary);
      min-height: 100dvh;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      position: relative;
    }

    /* 背景漸變光暈 */
    .bg-aura {
      position: fixed;
      border-radius: 50%;
      filter: blur(var(--blur-xl));
      pointer-events: none;
    }
    .bg-aura--top {
      width: 500px;
      height: 500px;
      background: rgba(59, 130, 246, 0.15);
      top: -250px;
      right: -150px;
    }
    .bg-aura--bottom {
      width: 400px;
      height: 400px;
      background: rgba(99, 102, 241, 0.10);
      bottom: -200px;
      left: -100px;
    }

    /* 卡片容器 */
    .login-card {
      position: relative;
      z-index: 1;
      width: min(90vw, 400px);
      background: var(--color-bg-card);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-2xl);
      padding: 2.5rem 2rem;
      box-shadow: var(--shadow-2xl);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
    }

    /* 頭部 */
    .login-card__header {
      text-align: center;
      margin-bottom: 2rem;
    }

    .login-card__icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 56px;
      height: 56px;
      border-radius: var(--radius-xl);
      background: rgba(59, 130, 246, 0.12);
      margin-bottom: 1rem;
      font-size: 1.5rem;
    }

    .login-card__title {
      font-size: 1.5rem;
      font-weight: 600;
      color: var(--color-text-primary);
      letter-spacing: -0.02em;
    }

    .login-card__subtitle {
      margin-top: 0.5rem;
      font-size: 0.875rem;
      color: var(--color-text-secondary);
      font-weight: 400;
    }

    /* 表單 */
    .login-form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .login-form__input {
      width: 100%;
      padding: 0.75rem 1rem;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-xl);
      background: rgba(255, 255, 255, 0.04);
      color: var(--color-text-primary);
      font-family: var(--font-sans);
      font-size: 1rem;
      outline: none;
      transition: border-color var(--transition-normal),
                  box-shadow var(--transition-normal);
    }

    .login-form__input::placeholder {
      color: var(--color-text-tertiary);
    }

    .login-form__input:focus {
      border-color: var(--color-accent);
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.2);
    }

    .login-form__btn {
      width: 100%;
      padding: 0.75rem 1rem;
      border: none;
      border-radius: var(--radius-full);
      background: var(--color-accent);
      color: #fff;
      font-family: var(--font-sans);
      font-size: 0.9375rem;
      font-weight: 500;
      cursor: pointer;
      transition: background var(--transition-normal),
                  box-shadow var(--transition-normal);
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
    }

    .login-form__btn:hover {
      background: var(--color-accent-hover);
      box-shadow: var(--shadow-glow);
    }

    .login-form__btn:active {
      transform: scale(0.98);
    }

    /* 錯誤提示 */
    .login-error {
      display: <?php echo $error !== '' ? 'flex' : 'none'; ?>;
      align-items: center;
      gap: 0.5rem;
      padding: 0.75rem 1rem;
      background: var(--color-error-light);
      border: 1px solid rgba(239, 68, 68, 0.2);
      border-radius: var(--radius-xl);
      color: var(--color-error);
      font-size: 0.875rem;
      font-weight: 500;
      animation: shake 0.4s ease;
    }

    @keyframes shake {
      0%, 100% { transform: translateX(0); }
      20% { transform: translateX(-6px); }
      40% { transform: translateX(6px); }
      60% { transform: translateX(-4px); }
      80% { transform: translateX(4px); }
    }

    /* 響應式 */
    @media (max-width: 480px) {
      .login-card {
        padding: 2rem 1.25rem;
      }
      .login-card__title {
        font-size: 1.25rem;
      }
    }
  </style>
</head>
<body>

  <div class="bg-aura bg-aura--top" aria-hidden="true"></div>
  <div class="bg-aura bg-aura--bottom" aria-hidden="true"></div>

  <div class="login-card">
    <div class="login-card__header">
      <div class="login-card__icon">🎙️</div>
      <h1 class="login-card__title">Lamsir 🔉Live Translator</h1>
      <p class="login-card__subtitle">請輸入訪問密碼</p>
    </div>

    <form class="login-form" method="post" action="" autocomplete="off">
      <div class="login-error" role="alert">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" y1="8" x2="12" y2="12"/>
          <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        <?php echo htmlspecialchars($error); ?>
      </div>

      <input
        class="login-form__input"
        type="password"
        name="password"
        placeholder="請輸入密碼"
        required
        autofocus
      >

      <button class="login-form__btn" type="submit">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2"/>
          <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
        </svg>
        登入
      </button>
    </form>
  </div>

</body>
</html><?php
    exit;
}

// 檢測瀏覽器首選語言，用於預設 data-lang 屬性
$acceptLang = $_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? 'en';
$browserLang = strtolower(substr($acceptLang, 0, 2));
$validLangs = ['en', 'zh', 'ja', 'ko'];
if (!in_array($browserLang, $validLangs, true)) {
    $browserLang = 'en';
}
?><!DOCTYPE html>
<html lang="<?php echo htmlspecialchars($browserLang); ?>" data-lang="<?php echo htmlspecialchars($browserLang); ?>">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">

  <!-- 主題初始化（防止首屏閃爍 FOUC）：於 body 渲染前先行套用主題 class -->
  <script>
    (function () {
      try {
        var t = localStorage.getItem('theme');
        if (t !== 'light' && t !== 'dark' && t !== 'system') { t = 'system'; }
        var dark = (t === 'dark') ||
          (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
        document.documentElement.classList.add(dark ? 'dark' : 'light');
      } catch (e) {}
    })();
  </script>

  <meta name="description" content="Live Translator — 实时语音翻译应用，基于 Gemini AI">
  <meta name="theme-color" content="#f8fafc" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#020617" media="(prefers-color-scheme: dark)">
  <title>Live Translator</title>

  <!-- Preconnect to Google Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>

  <!-- Inter font -->
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">

  <!-- CSS: ITCSS 順序 (Settings → Generic → Elements → Components → Animations → Themes → Trumps) -->
  <link rel="stylesheet" href="assets/css/variables.css">
  <link rel="stylesheet" href="assets/css/reset.css">
  <link rel="stylesheet" href="assets/css/layout.css">
  <link rel="stylesheet" href="assets/css/components.css">
  <link rel="stylesheet" href="assets/css/animations.css">
  <link rel="stylesheet" href="assets/css/themes.css">
  <link rel="stylesheet" href="assets/css/responsive.css">

  <!-- Favicon (使用 emoji 作爲簡易 favicon) -->
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🎙️</text></svg>">
</head>
<body>

  <!-- ============================================================
       應用容器
       ============================================================ -->
  <div class="app" id="app">

    <!-- ==========================================================
         Header — 控制面板
         ========================================================== -->
    <header class="app__header">
      <div class="header__inner">

        <!-- 控制區 -->
        <div class="header__controls">

          <!-- 左側：語言選擇 + 靜音檢測 -->
          <div class="header__controls-left">

            <!-- 目標語言選擇 -->
            <div class="control-group">
              <label class="control-group__label" for="lang-select" data-i18n="targetLanguage">
                <?php echo htmlspecialchars([
                    'en' => 'Target Language',
                    'zh' => '目標語言',
                    'ja' => 'ターゲット言語',
                    'ko' => '도착어',
                ][$browserLang] ?? 'Target Language'); ?>
              </label>
              <div class="select-wrapper">
                <select class="select-wrapper__select" id="lang-select">
                  <option value="繁體中文">繁體中文</option>
                  <option value="英文">英文</option>
                  <option value="日文">日文</option>
                  <option value="韓文">韓文</option>
                  <option value="廣東話">廣東話</option>
                  <option value="普通話">普通話</option>
                </select>
                <div class="select-wrapper__chevron">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </div>
              </div>
            </div>

            <!-- 靜音檢測時間選擇 -->
            <div class="control-group">
              <label class="control-group__label" for="pause-select" data-i18n="silenceDetection">
                <?php echo htmlspecialchars([
                    'en' => 'Silence Detection',
                    'zh' => '靜音檢測',
                    'ja' => '無音検出',
                    'ko' => '침묵 감지',
                ][$browserLang] ?? 'Silence Detection'); ?>
              </label>
              <div class="select-wrapper">
                <select class="select-wrapper__select" id="pause-select">
                  <option value="1.0">1.0s (Fast)</option>
                  <option value="1.5" selected>1.5s (Balanced)</option>
                  <option value="2.0">2.0s (Relaxed)</option>
                  <option value="3.0">3.0s (Slow)</option>
                </select>
                <div class="select-wrapper__chevron">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </div>
              </div>
            </div>

          </div>

          <!-- 右側：服務狀態 + 主題切換 -->
          <div class="header__controls-right">

            <!-- 服務狀態指示燈 -->
            <div class="control-group">
              <label class="control-group__label" data-i18n="serviceStatus">
                <?php echo htmlspecialchars([
                    'en' => 'Service Status',
                    'zh' => '服務狀態',
                    'ja' => 'サービス状態',
                    'ko' => '서비스 상태',
                ][$browserLang] ?? 'Service Status'); ?>
              </label>
              <div class="status-indicator">
                <span class="status-indicator__text" id="service-text">
                  <?php echo htmlspecialchars([
                      'en' => 'Ready',
                      'zh' => '就緒',
                      'ja' => '準備完了',
                      'ko' => '준비',
                  ][$browserLang] ?? 'Ready'); ?>
                </span>
                <span class="status-indicator__dot status-indicator__dot--ok" id="service-dot"></span>
              </div>
            </div>

            <!-- 主題切換 -->
            <div class="theme-toggle" role="radiogroup" aria-label="Theme selector">
              <button class="theme-toggle__btn" id="theme-light" role="radio" aria-checked="false" aria-label="Light mode" title="Light">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="4"/>
                  <path d="M12 2v2"/><path d="M12 20v2"/>
                  <path d="m4.93 4.93 1.41 1.41"/>
                  <path d="m17.66 17.66 1.41 1.41"/>
                  <path d="M2 12h2"/><path d="M20 12h2"/>
                  <path d="m6.34 17.66-1.41 1.41"/>
                  <path d="m19.07 4.93-1.41 1.41"/>
                </svg>
              </button>
              <button class="theme-toggle__btn" id="theme-dark" role="radio" aria-checked="false" aria-label="Dark mode" title="Dark">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>
                </svg>
              </button>
              <button class="theme-toggle__btn" id="theme-system" role="radio" aria-checked="false" aria-label="System theme" title="System">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect width="20" height="14" x="2" y="3" rx="2"/>
                  <line x1="8" x2="16" y1="21" y2="21"/>
                  <line x1="12" x2="12" y1="17" y2="21"/>
                </svg>
              </button>
            </div>

          </div>
        </div>
      </div>
    </header>

    <!-- ==========================================================
         Main — 麥克風區域
         ========================================================== -->
    <main class="app__main" id="main-section">

      <!-- 錯誤提示容器 -->
      <div class="main__error-container" id="error-container"></div>

      <!-- 裝飾性背景圓環 -->
      <div class="main__decorative-circles" aria-hidden="true">
        <div class="decorative-circle decorative-circle--outer"></div>
        <div class="decorative-circle decorative-circle--inner"></div>
      </div>

      <!-- 麥克風按鈕區 -->
      <div class="main__mic-wrapper">
        <div class="mic-btn-wrapper interactive" id="mic-btn-wrapper" role="button" aria-label="Toggle microphone" tabindex="0">

          <!-- 錄製狀態動畫元素 -->
          <div class="mic-pulse-glow" id="mic-pulse-glow"></div>
          <div class="mic-ping-ring" id="mic-ping-ring"></div>
          <div class="mic-ripple-ring" id="mic-ripple-ring"></div>

          <!-- 麥克風按鈕 -->
          <button class="mic-btn" id="mic-btn" aria-pressed="false">
            <svg class="mic-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
              <line x1="12" x2="12" y1="19" y2="22"/>
            </svg>
          </button>

          <!-- 狀態標籤 -->
          <div class="mic-status mic-status--idle" id="mic-status">
            <?php echo htmlspecialchars([
                'en' => 'Tap to Start',
                'zh' => '點擊開始',
                'ja' => 'タップして開始',
                'ko' => '탭하여 시작',
            ][$browserLang] ?? 'Tap to Start'); ?>
          </div>
        </div>
      </div>

    </main>

    <!-- ==========================================================
         Footer — 翻譯輸出區域
         ========================================================== -->
    <footer class="app__footer">
      <div class="footer__inner">

        <!-- 翻譯狀態欄 -->
        <div class="footer__header">
          <div class="footer__status">
            <span class="footer__status-dot" id="status-dot"></span>
            <span class="footer__status-label" id="status-label">
              <?php echo htmlspecialchars([
                  'en' => 'Live Translation Output',
                  'zh' => '實時翻譯輸出',
                  'ja' => 'リアルタイム翻訳出力',
                  'ko' => '실시간 번역 출력',
              ][$browserLang] ?? 'Live Translation Output'); ?>
            </span>
          </div>

          <!-- 翻譯操作按鈕（朗讀 + 複製） -->
          <div class="footer__actions" id="translation-actions" style="display:none;">
            <button class="btn btn--icon" id="speak-btn" aria-label="Read aloud" title="Read Aloud">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
              </svg>
            </button>
            <button class="btn btn--icon" id="copy-btn" aria-label="Copy text" title="Copy text">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect width="14" height="14" x="8" y="8" rx="2" ry="2"/>
                <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>
              </svg>
            </button>
          </div>
        </div>

        <!-- 翻譯內容顯示區 -->
        <div class="footer__content" id="translation-content">
          <p class="translation-placeholder" id="footer-placeholder">
            <?php echo htmlspecialchars([
                'en' => 'Your translation will appear here...',
                'zh' => '您的翻譯將顯示在這裡...',
                'ja' => 'ここに翻訳が表示されます...',
                'ko' => '여기에 번역이 표시됩니다...',
            ][$browserLang] ?? 'Your translation will appear here...'); ?>
          </p>
        </div>

        <!-- 底部：Powered by + 歷史按鈕 -->
        <div class="footer__bottom">
          <span class="footer__powered-by">Powered by Gemini 3.5 Flash Lite. Designed by Lamsir.</span>
          <button class="btn btn--primary" id="history-btn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
              <path d="M3 3v5h5"/>
              <path d="M12 7v5l4 2"/>
            </svg>
            <span>
              <?php echo htmlspecialchars([
                  'en' => 'View History',
                  'zh' => '查看歷史',
                  'ja' => '履歴を表示',
                  'ko' => '기록 보기',
              ][$browserLang] ?? 'View History'); ?>
            </span>
          </button>
        </div>

      </div>
    </footer>

  </div><!-- /#app -->

  <!-- ============================================================
       模態視窗容器
       ============================================================ -->
  <div id="modal-container"></div>

  <!-- ============================================================
       SVG Sprite（圖標集中管理）
       ============================================================ -->
  <?php include 'assets/icons/sprite.svg'; ?>

  <!-- ============================================================
       JavaScript（按依賴順序加載）
       ============================================================ -->
  <!-- 基礎模塊（無依賴） -->
  <script src="assets/js/i18n.js"></script>
  <script src="assets/js/theme.js"></script>
  <script src="assets/js/tts.js"></script>
  <script src="assets/js/history.js"></script>

  <!-- 核心功能模塊 -->
  <script src="assets/js/audio.js"></script>
  <script src="assets/js/translator.js"></script>
  <script src="assets/js/ui.js"></script>

  <!-- 應用入口（依賴所有上述模塊） -->
  <script src="assets/js/app.js"></script>

</body>
</html>
