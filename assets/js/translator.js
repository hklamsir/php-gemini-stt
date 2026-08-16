/**
 * translator.js — 翻譯請求與響應處理
 *
 * 將音頻 Blob 轉爲 Base64，發送 POST 請求至 PHP 翻譯端點，
 * 解析返回的「原文：... 譯文：...」格式文本。
 */

const TranslatorModule = (function () {
  'use strict';

  /** @type {string} 翻譯 API 端點 URL */
  var API_URL = 'api/translate.php';

  // ---- 回調函數 ----

  /** @type {function(Object):void|null} 翻譯完成回調 */
  var onComplete = null;

  /** @type {function(string):void|null} 翻譯錯誤回調 */
  var onError = null;

  // ============================================================
  // 公開方法
  // ============================================================

  /**
   * 發送音頻數據進行翻譯
   * @param {Blob} audioBlob - WebM 格式的音頻數據
   * @param {string} targetLanguage - 目標語言
   * @param {Object} options - 選項
   * @param {function(Object):void} [options.onComplete] - 完成回調，參數 { original, translated, raw }
   * @param {function(string):void} [options.onError] - 錯誤回調，參數 errorMessage
   */
  function send(audioBlob, targetLanguage, options) {
    if (options) {
      onComplete = options.onComplete || null;
      onError = options.onError || null;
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
   * 解析翻譯結果的原文/譯文
   * @param {string} text - Gemini 返回的原始文本
   * @returns {{ original: string, translated: string, isValid: boolean }}
   */
  function parseTranslation(text) {
    if (!text) {
      return { original: '', translated: '', isValid: false };
    }

    var originalMatch = text.match(/原文[：:]\s*([\s\S]*?)(?=譯文[：:]|訳文[：:]|번역문[：:]|Translated[：:]|$)/);
    var translatedMatch = text.match(/(?:譯文|訳文|번역문|Translated)[：:]\s*([\s\S]*)/);

    // 如果格式不符合預期，使用降級策略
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
   * 發送 POST 請求到翻譯端點
   * @param {string} base64data - Base64 編碼的音頻
   * @param {string} targetLanguage - 目標語言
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

          // 空響應表示噪音/靜音
          if (!rawText.trim()) {
            if (onComplete) onComplete({ original: '', translated: '', raw: '', isValid: false });
            return;
          }

          var parsed = parseTranslation(rawText);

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
        // 嘗試解析錯誤詳情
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

  // ---- 公開 API ----
  return {
    send: send,
    parseTranslation: parseTranslation
  };
})();
