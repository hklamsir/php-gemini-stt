/**
 * theme.js — 主題切換邏輯
 *
 * 支持 Light / Dark / System 三種模式。
 * 通過修改 <html> 元素的 class 實現主題切換。
 * 主題偏好持久化到 localStorage。
 */

const ThemeModule = (function () {
  'use strict';

  /** @type {string} 當前主題：'light' | 'dark' | 'system' */
  let currentTheme = 'system';

  /** localStorage 鍵名 */
  const STORAGE_KEY = 'theme';

  /**
   * 初始化主題模塊
   * 從 localStorage 讀取偏好，應用到 DOM。
   * @returns {string} 當前生效的主題名
   */
  function init() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      currentTheme = saved;
    } else {
      currentTheme = 'system';
    }
    applyTheme(currentTheme);
    listenSystemChanges();
    return currentTheme;
  }

  /**
   * 應用主題到 DOM
   * @param {string} theme - 'light' | 'dark' | 'system'
   */
  function applyTheme(theme) {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');

    if (theme === 'system') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.classList.add(prefersDark ? 'dark' : 'light');
    } else {
      root.classList.add(theme);
    }
  }

  /**
   * 監聽系統主題變化（僅在 system 模式下生效）
   */
  function listenSystemChanges() {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaQuery.addEventListener('change', function () {
      if (currentTheme === 'system') {
        applyTheme('system');
      }
    });
  }

  /**
   * 設置主題
   * @param {string} theme - 'light' | 'dark' | 'system'
   */
  function set(theme) {
    if (theme !== 'light' && theme !== 'dark' && theme !== 'system') {
      return;
    }
    currentTheme = theme;
    localStorage.setItem(STORAGE_KEY, theme);
    applyTheme(theme);
  }

  /**
   * 獲取當前主題
   * @returns {string}
   */
  function get() {
    return currentTheme;
  }

  // ---- 公開 API ----
  return {
    init: init,
    set: set,
    get: get
  };
})();
