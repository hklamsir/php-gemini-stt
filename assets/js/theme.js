/**
 * theme.js — 主题切换逻辑
 *
 * 支持 Light / Dark / System 三种模式。
 * 通过修改 <html> 元素的 class 实现主题切换。
 * 主题偏好持久化到 localStorage。
 */

const ThemeModule = (function () {
  'use strict';

  /** @type {string} 当前主题：'light' | 'dark' | 'system' */
  let currentTheme = 'system';

  /** localStorage 键名 */
  const STORAGE_KEY = 'theme';

  /**
   * 初始化主题模块
   * 从 localStorage 读取偏好，应用到 DOM。
   * @returns {string} 当前生效的主题名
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
   * 应用主题到 DOM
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
   * 监听系统主题变化（仅在 system 模式下生效）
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
   * 设置主题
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
   * 获取当前主题
   * @returns {string}
   */
  function get() {
    return currentTheme;
  }

  // ---- 公开 API ----
  return {
    init: init,
    set: set,
    get: get
  };
})();
