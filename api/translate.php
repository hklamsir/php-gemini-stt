<?php
/**
 * Live Translator — 翻译 API 端点
 *
 * 接收前端 POST 的音频 Base64 数据，转发至 Gemini API 进行语音识别与翻译，
 * 返回翻译结果。
 *
 * 请求格式：POST JSON { audioBase64: string, targetLanguage: string }
 * 响应格式：JSON { text: string } 或 { error: string }
 *
 * @package LiveTranslator
 */

require_once __DIR__ . '/config.php';

// ============================================================
// Fallback 状态管理函数
// ============================================================

/**
 * 读取 fallback 状态文件
 * @return array 状态数组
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
 * 写入 fallback 状态文件
 * @param array $state 状态数组
 * @return bool 是否写入成功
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
 * 获取下一个可用模型的索引
 * @param array $state 当前状态
 * @return int|null 可用模型索引，null 表示全部不可用
 */
function get_available_model_index(array $state): ?int
{
    $now = time();
    $startIndex = $state['active_model_index'];
    $modelCount = count(FALLBACK_MODELS);

    // 检查是否需要恢复到主力模型
    if ($state['primary_restore_at'] !== null && $now >= $state['primary_restore_at']) {
        return 0;
    }

    // 从当前索引开始查找
    for ($i = $startIndex; $i < $modelCount; $i++) {
        $model = FALLBACK_MODELS[$i];
        $blockedUntil = $state['blocked_until'][$model] ?? null;
        if ($blockedUntil === null || $now >= $blockedUntil) {
            return $i;
        }
    }

    // 从开头继续查找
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
 * 判断 429 错误是否为每日配额（RPD）耗尽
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
 * 调用 Gemini API
 * @param string $model 模型名
 * @param array $requestBody 请求体
 * @param int $timeout cURL 超时秒数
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
// CORS 与内容类型标头
// ============================================================

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

// 处理 CORS 预检请求
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit(0);
}

// ============================================================
// 请求方法验证
// ============================================================

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed. Use POST.'], JSON_UNESCAPED_UNICODE);
    exit;
}

// ============================================================
// 请求体解析与验证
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

// 音频大小限制
if (strlen($audioBase64) > MAX_AUDIO_SIZE) {
    http_response_code(413);
    echo json_encode(['error' => 'Audio data too large. Maximum is 10MB.'], JSON_UNESCAPED_UNICODE);
    exit;
}

// ============================================================
// API Key 验证
// ============================================================

if (GEMINI_API_KEY === 'your-api-key-here' || empty(GEMINI_API_KEY)) {
    http_response_code(500);
    echo json_encode(['error' => 'Server configuration error: GEMINI_API_KEY is not set.'], JSON_UNESCAPED_UNICODE);
    exit;
}

// ============================================================
// 构建 Gemini API 请求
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
// Fallback 模型选择与 API 调用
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
        // 全部模型被封锁，计算退避时间
        $backoff = FALLBACK_BASE_BACKOFF * pow(2, $state['consecutive_failures']);
        $backoff = min($backoff, 30);
        if (($elapsed + $backoff) < FALLBACK_TOTAL_TIMEOUT) {
            sleep($backoff);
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

    // --- cURL 错误处理 ---
    if ($result['curl_errno'] !== 0) {
        $state['blocked_until'][$model] = time() + 60;
        $state['consecutive_failures']++;
        $state['active_model_index'] = ($modelIndex + 1) % count(FALLBACK_MODELS);
        write_fallback_state($state);
        $lastError = 'cURL error on ' . $model . ': ' . $result['curl_error'];
        sleep(FALLBACK_BASE_BACKOFF);
        continue;
    }

    // --- 成功响应 ---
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
            // 备援模型成功 → 标记恢复计时器
            $state['active_model_index'] = $modelIndex;
            $state['primary_restore_at'] = time() + FALLBACK_RESTORE_INTERVAL;
        }
        write_fallback_state($state);

        // 解析并返回结果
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
            sleep(min($backoff, 10));
        }
        continue;
    }

    // --- 5xx 服务端错误（短暂冷却后重试下一个） ---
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
// 全部模型耗尽 — 返回错误
// ============================================================

http_response_code(502);
echo json_encode([
    'error' => 'All models unavailable after ' . FALLBACK_MAX_RETRIES . ' attempts.',
    'details' => $lastError ?? 'No available model.',
    'last_model' => $lastErrorModel ?? '',
    'retry_after_seconds' => FALLBACK_COOLDOWN
], JSON_UNESCAPED_UNICODE);
