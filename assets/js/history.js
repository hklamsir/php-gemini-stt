/**
 * history.js — 历史记录管理与汇出功能
 *
 * 使用 localStorage 持久化翻译历史。
 * 支持：
 * - 添加记录
 * - 获取所有记录
 * - 清除记录
 * - 汇出 JSON / TXT（原文）/ TXT（译文）
 * - 复制到剪贴板
 */

const HistoryModule = (function () {
  'use strict';

  /** localStorage 键名 */
  var STORAGE_KEY = 'live_translator_history';

  /**
   * 获取所有历史记录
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
   * 添加一条新记录
   * @param {string} text - 翻译原始文本（含「原文：... 譯文：...」格式）
   * @param {string} targetLanguage - 目标语言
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
   * 清除所有历史记录
   */
  function clear() {
    localStorage.removeItem(STORAGE_KEY);
  }

  /**
   * 获取记录数量
   * @returns {number}
   */
  function count() {
    return getAll().length;
  }

  /**
   * 汇出为 JSON（完整记录）
   * 触发浏览器下载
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
   * 汇出为 TXT（仅原文）
   * 触发浏览器下载
   * @param {function(string):{original:string, translated:string}} parseFn - 解析函数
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
   * 汇出为 TXT（仅译文）
   * 触发浏览器下载
   * @param {function(string):{original:string, translated:string}} parseFn - 解析函数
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
   * 复制文字到剪贴板
   * @param {string} text
   * @returns {Promise<boolean>} 是否成功
   */
  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
      // 降级方案：使用 execCommand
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
   * 保存记录到 localStorage
   * @param {Array} history
   */
  function _save(history) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    } catch (e) {
      // localStorage 可能已满
      console.warn('Failed to save history to localStorage:', e);
    }
  }

  /**
   * 触发浏览器下载
   * @param {string} content - 文件内容
   * @param {string} filename - 文件名
   * @param {string} mimeType - MIME 类型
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

  // ---- 公开 API ----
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
