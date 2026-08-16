/**
 * history.js — 歷史記錄管理與匯出功能
 *
 * 使用 localStorage 持久化翻譯歷史。
 * 支持：
 * - 添加記錄
 * - 獲取所有記錄
 * - 清除記錄
 * - 匯出 JSON / TXT（原文）/ TXT（譯文）
 * - 複製到剪貼板
 */

const HistoryModule = (function () {
  'use strict';

  /** localStorage 鍵名 */
  var STORAGE_KEY = 'live_translator_history';

  /**
   * 獲取所有歷史記錄
   * @returns {{ text: string, targetLanguage: string, timestamp: number }[]}
   */
  function getAll() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data;
    } catch (e) {
      return [];
    }
  }

  /**
   * 添加一條新記錄
   * @param {string} text - 翻譯原始文本（含「原文：... 譯文：...」格式）
   * @param {string} targetLanguage - 目標語言
   */
  function add(text, targetLanguage) {
    if (!text || !text.trim()) return;

    var history = getAll();
    history.push({
      text: text,
      targetLanguage: targetLanguage || '',
      timestamp: Date.now()
    });
    _save(history);
  }

  /**
   * 清除所有歷史記錄
   */
  function clear() {
    localStorage.removeItem(STORAGE_KEY);
  }

  /**
   * 獲取記錄數量
   * @returns {number}
   */
  function count() {
    return getAll().length;
  }

  /**
   * 匯出爲 JSON（完整記錄）
   * 觸發瀏覽器下載
   */
  function exportJSON() {
    var history = getAll();
    if (history.length === 0) return;

    var jsonData = history.map(function (item, index) {
      return {
        id: index + 1,
        timestamp: new Date(item.timestamp).toISOString(),
        targetLanguage: item.targetLanguage,
        raw: item.text
      };
    });

    var content = JSON.stringify(jsonData, null, 2);
    _download(content, 'translation_history.json', 'application/json;charset=utf-8');
  }

  /**
   * 匯出爲 TXT（僅原文）
   * 觸發瀏覽器下載
   * @param {function(string):{original:string, translated:string}} parseFn - 解析函數
   */
  function exportTxtOriginal(parseFn) {
    var history = getAll();
    if (history.length === 0) return;

    var content = 'Translation History — Original Text\n' +
      'Exported: ' + new Date().toLocaleString() + '\n\n';

    history.forEach(function (item, index) {
      var parsed = parseFn ? parseFn(item.text) : { original: item.text };
      if (parsed.original) {
        content += (index + 1) + '. ' + parsed.original + '\n\n';
      }
    });

    _download(content, 'translation_history_original.txt', 'text/plain;charset=utf-8');
  }

  /**
   * 匯出爲 TXT（僅譯文）
   * 觸發瀏覽器下載
   * @param {function(string):{original:string, translated:string}} parseFn - 解析函數
   */
  function exportTxtTranslated(parseFn) {
    var history = getAll();
    if (history.length === 0) return;

    var content = 'Translation History — Translated Text\n' +
      'Exported: ' + new Date().toLocaleString() + '\n\n';

    history.forEach(function (item, index) {
      var parsed = parseFn ? parseFn(item.text) : { translated: item.text };
      var translated = parsed.translated || item.text;
      content += (index + 1) + '. ' + translated + '\n\n';
    });

    _download(content, 'translation_history_translated.txt', 'text/plain;charset=utf-8');
  }

  /**
   * 複製文字到剪貼板
   * @param {string} text
   * @returns {Promise<boolean>} 是否成功
   */
  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
      // 降級方案：使用 execCommand
      var textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      var success = document.execCommand('copy');
      document.body.removeChild(textarea);
      return success;
    } catch (e) {
      return false;
    }
  }

  // ============================================================
  // 私有方法
  // ============================================================

  /**
   * 保存記錄到 localStorage
   * @param {Array} history
   */
  function _save(history) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    } catch (e) {
      // localStorage 可能已滿
      console.warn('Failed to save history to localStorage:', e);
    }
  }

  /**
   * 觸發瀏覽器下載
   * @param {string} content - 文件內容
   * @param {string} filename - 文件名
   * @param {string} mimeType - MIME 類型
   */
  function _download(content, filename, mimeType) {
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // ---- 公開 API ----
  return {
    getAll: getAll,
    add: add,
    clear: clear,
    count: count,
    exportJSON: exportJSON,
    exportTxtOriginal: exportTxtOriginal,
    exportTxtTranslated: exportTxtTranslated,
    copyToClipboard: copyToClipboard
  };
})();
