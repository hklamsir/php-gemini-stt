/**
 * translator.js — 翻译请求与响应处理
 *
 * 将音频 Blob 转为 Base64，发送 POST 请求至 PHP 翻译端点，
 * 解析返回的「原文：... 譯文：...」格式文本。
 */

const TranslatorModule = (function () {
  'use strict';

  /** @type {string} 翻译 API 端点 URL */
  var API_URL = 'api/translate.php';

  /** @type {string} 当前积累的翻译原文（用于在翻译失败时回退） */
  var previousTranslation = '';

  // ---- 回调函数 ----

  /** @type {function(string):void|null} 翻译进行中回调（用于串流，但当前为非串流模式） */
  var onProgress = null;

  /** @type {function(Object):void|null} 翻译完成回调 */
  var onComplete = null;

  /** @type {function(string):void|null} 翻译错误回调 */
  var onError = null;

  // ============================================================
  // 公开方法
  // ============================================================

  /**
   * 发送音频数据进行翻译
   * @param {Blob} audioBlob - WebM 格式的音频数据
   * @param {string} targetLanguage - 目标语言
   * @param {Object} options - 选项
   * @param {function(Object):void} [options.onComplete] - 完成回调，参数 { original, translated, raw }
   * @param {function(string):void} [options.onError] - 错误回调，参数 errorMessage
   * @param {function(string):void} [options.onProgress] - 进度回调（预留）
   */
  function send(audioBlob, targetLanguage, options) {
    if (options) {
      onComplete = options.onComplete || null;
      onError = options.onError || null;
      onProgress = options.onProgress || null;
    }

    var reader = new FileReader();
    reader.readAsDataURL(audioBlob);

    reader.onloadend = function () {
      var base64data = reader.result ? reader.result.toString().split(',')[1] : null;

      if (!base64data) {
        if (onError) onError('Failed to read audio data.');
        return;
      }

      _sendRequest(base64data, targetLanguage);
    };

    reader.onerror = function () {
      if (onError) onError('Failed to read audio file.');
    };
  }

  /**
   * 解析翻译结果的原文/译文
   * @param {string} text - Gemini 返回的原始文本
   * @returns {{ original: string, translated: string, isValid: boolean }}
   */
  function parseTranslation(text) {
    if (!text) {
      return { original: '', translated: '', isValid: false };
    }

    var originalMatch = text.match(/原文[：:]\s*([\s\S]*?)(?=譯文[：:]|訳文[：:]|번역문[：:]|Translated[：:]|$)/);
    var translatedMatch = text.match(/(?:譯文|訳文|번역문|Translated)[：:]\s*([\s\S]*)/);

    // 如果格式不符合预期，使用降级策略
    if (!originalMatch && !translatedMatch) {
      var cleanText = text.replace(/原文[：:]/g, '').replace(/譯文[：:]/g, '').replace(/訳文[：:]/g, '').replace(/번역문[：:]/g, '').trim();
      return {
        original: '',
        translated: cleanText,
        isValid: cleanText.length > 0
      };
    }

    var original = originalMatch ? originalMatch[1].trim() : '';
    var translated = translatedMatch ? translatedMatch[1].trim() : '';

    return {
      original: original,
      translated: translated,
      isValid: original.length > 0 || translated.length > 0
    };
  }

  // ============================================================
  // 私有方法
  // ============================================================

  /**
   * 发送 POST 请求到翻译端点
   * @param {string} base64data - Base64 编码的音频
   * @param {string} targetLanguage - 目标语言
   */
  function _sendRequest(base64data, targetLanguage) {
    var xhr = new XMLHttpRequest();
    xhr.open('POST', API_URL, true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 30000;

    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var response = JSON.parse(xhr.responseText);

          if (response.error) {
            if (onError) onError(response.error);
            return;
          }

          var rawText = response.text || '';

          // 空响应表示噪音/静音
          if (!rawText.trim()) {
            if (onComplete) onComplete({ original: '', translated: '', raw: '', isValid: false });
            return;
          }

          var parsed = parseTranslation(rawText);
          previousTranslation = rawText;

          if (onComplete) {
            onComplete({
              original: parsed.original,
              translated: parsed.translated,
              raw: rawText,
              isValid: parsed.isValid
            });
          }
        } catch (e) {
          if (onError) onError('Failed to parse API response.');
        }
      } else {
        // 尝试解析错误详情
        var errorMsg = 'Translation API failed (HTTP ' + xhr.status + ')';
        try {
          var errResponse = JSON.parse(xhr.responseText);
          if (errResponse.error) {
            errorMsg = errResponse.error;
          }
        } catch (_e) { /* ignore parse error */ }

        if (onError) onError(errorMsg);
      }
    };

    xhr.onerror = function () {
      if (onError) onError('Network error. Please check your connection.');
    };

    xhr.ontimeout = function () {
      if (onError) onError('Translation request timed out. Please try again.');
    };

    xhr.send(JSON.stringify({
      audioBase64: base64data,
      targetLanguage: targetLanguage
    }));
  }

  // ---- 公开 API ----
  return {
    send: send,
    parseTranslation: parseTranslation
  };
})();
