/**
 * tts.js — 文字转语音（TTS）
 *
 * 使用 Web Speech API (window.speechSynthesis) 实现文字朗读。
 * 根据目标语言自动匹配最佳语音。
 */

const TTSModule = (function () {
  'use strict';

  /** @type {SpeechSynthesisVoice[]} 可用语音列表 */
  let voices = [];

  /**
   * 初始化 TTS 模块，获取可用语音列表
   */
  function init() {
    voices = window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = function () {
      voices = window.speechSynthesis.getVoices();
    };
  }

  /**
   * 根据目标语言获取对应的语言代码列表
   * @param {string} targetLanguage - 目标语言名称
   * @returns {string[]} 对应的 BCP 47 语言代码数组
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
   * 朗读文字
   * @param {string} text - 要朗读的文字
   * @param {string} language - 目标语言（如 '繁體中文', 'English' 等）
   */
  function speak(text, language) {
    if (!text || !window.speechSynthesis) {
      return;
    }

    // 取消当前正在朗读的内容
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    const targetCodes = getLanguageCodes(language);

    // 尝试匹配最佳语音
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

  // ---- 公开 API ----
  return {
    init: init,
    speak: speak
  };
})();
