<?php
/**
 * Live Translator — 翻譯 API 端點
 *
 * 接收前端 POST 的音頻 Base64 數據，轉發至 Gemini API 進行語音識別與翻譯，
 * 返回翻譯結果。
 *
 * 請求格式：POST JSON { audioBase64: string, targetLanguage: string }
 * 響應格式：JSON { text: string } 或 { error: string }
 *
 * @package LiveTranslator
 */

require_once __DIR__ . '/config.php';

// ============================================================
// Fallback 狀態管理函數
// ============================================================

/**
 * 讀取 fallback 狀態文件
 * @return array 狀態數組
 */
function read_fallback_state(): array
{
    $default = [
        'active_model_index' => 0,
        'blocked_until' => [],
        'primary_restore_at' => null,
        'last_request_at' => 0,
        'consecutive_failures' => 0
    ];

    foreach (FALLBACK_MODELS as $model) {
        $default['blocked_until'][$model] = null;
    }

    if (!file_exists(FALLBACK_STATE_FILE)) {
        return $default;
    }

    $fp = @fopen(FALLBACK_STATE_FILE, 'r');
    if (!$fp) {
        return $default;
    }

    if (!flock($fp, LOCK_SH)) {
        fclose($fp);
        return $default;
    }

    $content = '';
    while (!feof($fp)) {
        $content .= fread($fp, 8192);
    }
    flock($fp, LOCK_UN);
    fclose($fp);

    if (empty(trim($content))) {
        return $default;
    }

    $data = json_decode($content, true);
    if (json_last_error() !== JSON_ERROR_NONE) {
        @unlink(FALLBACK_STATE_FILE);
        return $default;
    }

    return array_merge($default, $data);
}

/**
 * 寫入 fallback 狀態文件
 * @param array $state 狀態數組
 * @return bool 是否寫入成功
 */
function write_fallback_state(array $state): bool
{
    $fp = @fopen(FALLBACK_STATE_FILE, 'c+');
    if (!$fp) {
        return false;
    }

    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        return false;
    }

    ftruncate($fp, 0);
    rewind($fp);
    $written = fwrite($fp, json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    flock($fp, LOCK_UN);
    fclose($fp);

    return $written !== false;
}

/**
 * 獲取下一個可用模型的索引
 * @param array $state 當前狀態
 * @return int|null 可用模型索引，null 表示全部不可用
 */
function get_available_model_index(array $state): ?int
{
    $now = time();
    $startIndex = $state['active_model_index'];
    $modelCount = count(FALLBACK_MODELS);

    // 檢查是否需要恢復到主力模型
    if ($state['primary_restore_at'] !== null && $now >= $state['primary_restore_at']) {
        return 0;
    }

    // 從當前索引開始查找
    for ($i = $startIndex; $i < $modelCount; $i++) {
        $model = FALLBACK_MODELS[$i];
        $blockedUntil = $state['blocked_until'][$model] ?? null;
        if ($blockedUntil === null || $now >= $blockedUntil) {
            return $i;
        }
    }

    // 從開頭繼續查找
    for ($i = 0; $i < $startIndex; $i++) {
        $model = FALLBACK_MODELS[$i];
        $blockedUntil = $state['blocked_until'][$model] ?? null;
        if ($blockedUntil === null || $now >= $blockedUntil) {
            return $i;
        }
    }

    return null;
}

/**
 * 判斷 429 錯誤是否爲每日配額（RPD）耗盡
 */
function is_rpd_error(string $responseBody): bool
{
    $data = json_decode($responseBody, true);
    if (json_last_error() !== JSON_ERROR_NONE) {
        return false;
    }
    $message = $data['error']['message'] ?? '';
    return stripos($message, 'daily') !== false
        || stripos($message, 'RPD') !== false
        || stripos($message, 'per day') !== false;
}

/**
 * 退避等待（指數退避 + 隨機抖動）
 *
 * 在每次重試前加入隨機抖動，可避免多個並發請求在失敗後於同一時刻同步重試
 * （「驚羣效應」），降低對 Gemini 配額的瞬時衝擊並減少彼此覆寫 fallback 狀態。
 *
 * @param int $seconds 基礎等待秒數（建議已為指數增長值）
 */
function backoff_sleep(int $seconds): void
{
    $seconds = max(0, (int)$seconds);
    if ($seconds <= 0) {
        return;
    }
    $jitter = random_int(0, max(1, (int)($seconds / 2)));
    @sleep($seconds + $jitter);
}

/**
 * 調用 Gemini API
 * @param string $model 模型名
 * @param array $requestBody 請求體
 * @param int $timeout cURL 超時秒數
 * @return array { http_code, body, curl_error, curl_errno }
 */
function call_gemini_api(string $model, array $requestBody, int $timeout): array
{
    $url = build_gemini_url($model);

    $ch = curl_init($url);
    if ($ch === false) {
        return ['http_code' => 0, 'body' => null, 'curl_error' => 'Failed to initialize cURL.', 'curl_errno' => -1];
    }

    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'x-goog-api-key: ' . GEMINI_API_KEY
        ],
        CURLOPT_POSTFIELDS => json_encode($requestBody, JSON_UNESCAPED_UNICODE),
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => min(10, $timeout),
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
    ]);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_error($ch);
    $curlErrno = curl_errno($ch);
    curl_close($ch);

    return [
        'http_code' => $httpCode,
        'body' => $response,
        'curl_error' => $curlError,
        'curl_errno' => $curlErrno
    ];
}

// ============================================================
// CORS 與內容類型標頭
// ============================================================

header('Content-Type: application/json; charset=utf-8');

// 僅允許同源訪問：防止任意第三方網站跨域盜用付費 API。
// 同源請求瀏覽器會自動攜帶登入 Cookie；跨域請求因 Origin 不符而拿不到允許標頭。
$allowedOrigin = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '');
$requestOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($requestOrigin !== '' && $requestOrigin === $allowedOrigin) {
    header('Access-Control-Allow-Origin: ' . $allowedOrigin);
    header('Access-Control-Allow-Credentials: true');
}
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

// 處理 CORS 預檢請求
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit(0);
}

// ============================================================
// 身分驗證：本端點僅供已通過 index.php 密碼閘道的使用者呼叫
// 前端為同源請求，瀏覽器會自動攜帶登入時寫入的 lt_auth Cookie。
// 使用 hash_equals 進行定長比對，避免時序側信道攻擊。
// ============================================================

$expectedAuth = hash('sha256', APP_PASSWORD);
$providedAuth = $_COOKIE['lt_auth'] ?? '';
if (!is_string($providedAuth) || !hash_equals($expectedAuth, $providedAuth)) {
    http_response_code(401);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'Unauthorized. Please sign in from the home page first.'], JSON_UNESCAPED_UNICODE);
    exit;
}

// ============================================================
// 請求方法驗證
// ============================================================

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed. Use POST.'], JSON_UNESCAPED_UNICODE);
    exit;
}

// ============================================================
// 請求體解析與驗證
// ============================================================

$rawInput = file_get_contents('php://input');

if ($rawInput === false || empty($rawInput)) {
    http_response_code(400);
    echo json_encode(['error' => 'Empty request body.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$input = json_decode($rawInput, true);

if (json_last_error() !== JSON_ERROR_NONE) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid JSON: ' . json_last_error_msg()], JSON_UNESCAPED_UNICODE);
    exit;
}

$audioBase64 = $input['audioBase64'] ?? null;
$targetLanguage = $input['targetLanguage'] ?? null;

if (!$audioBase64 || !is_string($audioBase64)) {
    http_response_code(400);
    echo json_encode(['error' => 'Missing or invalid audioBase64 field.'], JSON_UNESCAPED_UNICODE);
    exit;
}

if (!$targetLanguage || !is_string($targetLanguage)) {
    http_response_code(400);
    echo json_encode(['error' => 'Missing or invalid targetLanguage field.'], JSON_UNESCAPED_UNICODE);
    exit;
}

// 目標語言長度限制，防止異常/過長輸入造成提示詞注入
$targetLen = function_exists('mb_strlen') ? mb_strlen($targetLanguage, 'UTF-8') : strlen($targetLanguage);
if ($targetLen > MAX_TARGET_LANG_LENGTH) {
    http_response_code(400);
    echo json_encode(['error' => 'targetLanguage exceeds maximum allowed length.'], JSON_UNESCAPED_UNICODE);
    exit;
}

// 音頻大小限制
if (strlen($audioBase64) > MAX_AUDIO_SIZE) {
    http_response_code(413);
    echo json_encode(['error' => 'Audio data too large. Maximum is 10MB.'], JSON_UNESCAPED_UNICODE);
    exit;
}

// ============================================================
// API Key 驗證
// ============================================================

if (GEMINI_API_KEY === 'YOUR_GEMINI_API_KEY' || empty(GEMINI_API_KEY)) {
    http_response_code(500);
    echo json_encode(['error' => 'Server configuration error: GEMINI_API_KEY is not set.'], JSON_UNESCAPED_UNICODE);
    exit;
}

// ============================================================
// 構建 Gemini API 請求
// ============================================================

$prompt = build_system_prompt($targetLanguage);

$requestBody = [
    'contents' => [
        [
            'parts' => [['text' => $prompt]],
            'role' => 'user'
        ],
        [
            'parts' => [[
                'inline_data' => [
                    'mime_type' => AUDIO_MIME_TYPE,
                    'data' => $audioBase64
                ]
            ]],
            'role' => 'user'
        ]
    ],
    'generationConfig' => [
        'temperature' => 0.2
    ]
];

// ============================================================
// Fallback 模型選擇與 API 調用
// ============================================================

$startTime = time();
$maxEndTime = $startTime + FALLBACK_TOTAL_TIMEOUT;
$state = read_fallback_state();
$state['last_request_at'] = $startTime;

$lastError = null;
$lastErrorModel = '';

for ($attempt = 0; $attempt < FALLBACK_MAX_RETRIES; $attempt++) {
    $elapsed = time() - $startTime;
    if ($elapsed >= FALLBACK_TOTAL_TIMEOUT) {
        $lastError = 'Total execution time (' . $elapsed . 's) exceeded limit (' . FALLBACK_TOTAL_TIMEOUT . 's).';
        break;
    }

    $modelIndex = get_available_model_index($state);
    if ($modelIndex === null) {
        // 全部模型被封鎖，計算退避時間
        $backoff = FALLBACK_BASE_BACKOFF * pow(2, $state['consecutive_failures']);
        $backoff = min($backoff, 30);
        if (($elapsed + $backoff) < FALLBACK_TOTAL_TIMEOUT) {
            backoff_sleep($backoff);
            continue;
        }
        $lastError = 'All models are rate-limited. Please wait for cooldown.';
        break;
    }

    $model = FALLBACK_MODELS[$modelIndex];
    $timeout = FALLBACK_TIMEOUTS[$modelIndex] ?? 15;
    $remaining = $maxEndTime - time();
    if ($timeout > $remaining) {
        $timeout = max(1, (int)$remaining);
    }

    $result = call_gemini_api($model, $requestBody, $timeout);
    $lastErrorModel = $model;

    // --- cURL 錯誤處理 ---
    if ($result['curl_errno'] !== 0) {
        $state['blocked_until'][$model] = time() + 60;
        $state['consecutive_failures']++;
        $state['active_model_index'] = ($modelIndex + 1) % count(FALLBACK_MODELS);
        write_fallback_state($state);
        $lastError = 'cURL error on ' . $model . ': ' . $result['curl_error'];
        backoff_sleep(FALLBACK_BASE_BACKOFF);
        continue;
    }

    // --- 成功響應 ---
    if ($result['http_code'] === 200) {
        $state['consecutive_failures'] = 0;
        $state['blocked_until'][$model] = null;

        if ($modelIndex === 0) {
            // 主力模型成功 → 完全重置
            $state['active_model_index'] = 0;
            $state['primary_restore_at'] = null;
            foreach (FALLBACK_MODELS as $m) {
                $state['blocked_until'][$m] = null;
            }
        } else {
            // 備援模型成功 → 標記恢復計時器
            $state['active_model_index'] = $modelIndex;
            $state['primary_restore_at'] = time() + FALLBACK_RESTORE_INTERVAL;
        }
        write_fallback_state($state);

        // 解析並返回結果
        $data = json_decode($result['body'], true);
        if (json_last_error() !== JSON_ERROR_NONE) {
            http_response_code(500);
            echo json_encode(['error' => 'Failed to parse Gemini API response.'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $text = $data['candidates'][0]['content']['parts'][0]['text'] ?? '';
        if (empty(trim($text))) {
            echo json_encode(['text' => ''], JSON_UNESCAPED_UNICODE);
            exit;
        }
        echo json_encode(['text' => $text], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // --- 429 速率限制 ---
    if ($result['http_code'] === 429) {
        $cooldown = is_rpd_error($result['body']) ? FALLBACK_COOLDOWN_RPD : FALLBACK_COOLDOWN;
        $state['blocked_until'][$model] = time() + $cooldown;
        $state['consecutive_failures']++;
        $state['active_model_index'] = ($modelIndex + 1) % count(FALLBACK_MODELS);
        write_fallback_state($state);
        $lastError = 'Rate limited on ' . $model . ' (HTTP 429)';

        $backoff = FALLBACK_BASE_BACKOFF * pow(2, $state['consecutive_failures'] - 1);
        if ($backoff > 0) {
            backoff_sleep(min($backoff, 10));
        }
        continue;
    }

    // --- 4xx 客戶端錯誤（除 429 速率限制外均不重試） ---
    // 400/401/403/422 等表示請求本身有問題，或憑證/權限不足，
    // 切換模型無法解決，直接將上游錯誤回傳給客戶端，避免無意義地消耗重試次數。
    if ($result['http_code'] >= 400 && $result['http_code'] < 500) {
        $errorData = json_decode($result['body'], true);
        $errorMsg = $errorData['error']['message'] ?? 'Unknown client error';
        http_response_code($result['http_code']);
        echo json_encode([
            'error' => 'Upstream rejected the request (' . $result['http_code'] . '): ' . $errorMsg,
            'model' => $model
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // --- 5xx 服務端錯誤（短暫冷卻後重試下一個） ---
    if ($result['http_code'] >= 500) {
        $state['blocked_until'][$model] = time() + 60;
        $state['consecutive_failures']++;
        $state['active_model_index'] = ($modelIndex + 1) % count(FALLBACK_MODELS);
        write_fallback_state($state);
    }

    $errorData = json_decode($result['body'], true);
    $errorMsg = $errorData['error']['message'] ?? 'Unknown error';
    $lastError = 'HTTP ' . $result['http_code'] . ' on ' . $model . ': ' . $errorMsg;
}

// ============================================================
// 全部模型耗盡 — 返回錯誤
// ============================================================

http_response_code(502);
echo json_encode([
    'error' => 'All models unavailable after ' . FALLBACK_MAX_RETRIES . ' attempts.',
    'details' => $lastError ?? 'No available model.',
    'last_model' => $lastErrorModel ?? '',
    'retry_after_seconds' => FALLBACK_COOLDOWN
], JSON_UNESCAPED_UNICODE);
