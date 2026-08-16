/**
 * tts.js — 文字轉語音（TTS）
 *
 * 使用 Web Speech API (window.speechSynthesis) 實現文字朗讀。
 * 根據目標語言自動匹配最佳語音。
 */

const TTSModule = (function () {
  'use strict';

  /** @type {SpeechSynthesisVoice[]} 可用語音列表 */
  let voices = [];

  /**
   * 初始化 TTS 模塊，獲取可用語音列表
   */
  function init() {
    voices = window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = function () {
      voices = window.speechSynthesis.getVoices();
    };
  }

  /**
   * 根據目標語言獲取對應的語言代碼列表
   * @param {string} targetLanguage - 目標語言名稱
   * @returns {string[]} 對應的 BCP 47 語言代碼數組
   */
  function getLanguageCodes(targetLanguage) {
    switch (targetLanguage) {
      case '繁體中文':
        return ['zh-TW', 'zh-HK', 'zh'];
      case '普通話':
        return ['zh-CN', 'zh'];
      case '廣東話':
        return ['zh-HK', 'yue', 'zh'];
      case 'English':
        return ['en-GB', 'en-US', 'en'];
      case '英文':
        return ['en-GB', 'en-US', 'en'];
      case '日本語':
      case '日文':
        return ['ja-JP', 'ja'];
      case '한국어':
      case '韓文':
        return ['ko-KR', 'ko'];
      default:
        return ['en-US'];
    }
  }

  /**
   * 朗讀文字
   * @param {string} text - 要朗讀的文字
   * @param {string} language - 目標語言（如 '繁體中文', 'English' 等）
   */
  function speak(text, language) {
    if (!text || !window.speechSynthesis) {
      return;
    }

    // 取消當前正在朗讀的內容
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    const targetCodes = getLanguageCodes(language);

    // 嘗試匹配最佳語音
    let selectedVoice = null;
    if (voices.length > 0) {
      for (const code of targetCodes) {
        selectedVoice = voices.find(function (v) {
          return v.lang.startsWith(code);
        });
        if (selectedVoice) break;
      }
    }

    if (selectedVoice) {
      utterance.voice = selectedVoice;
      utterance.lang = selectedVoice.lang;
    } else {
      utterance.lang = targetCodes[0];
    }

    window.speechSynthesis.speak(utterance);
  }

  // ---- 公開 API ----
  return {
    init: init,
    speak: speak
  };
})();
