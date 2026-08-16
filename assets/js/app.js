/**
 * app.js — 应用初始化、状态管理与事件绑定
 *
 * 作为应用主入口，负责：
 * - 初始化所有子模块
 * - 管理全局应用状态
 * - 协调各模块之间的数据流
 * - 绑定顶层 UI 事件
 */

const AppModule = (function () {
  'use strict';

  // ============================================================
  // 应用状态
  // ============================================================

  var state = {
    isRecording: false,
    isTranslating: false,
    targetLanguage: '繁體中文',
    pauseTime: 1.5,
    currentTranslation: '',
    currentOriginal: '',
    currentTranslated: '',
    hasValidTranslation: false,
    error: null,
    audioStatus: 'idle' // 'idle' | 'calibrating' | 'active' | 'error'
  };

  // ============================================================
  // 初始化
  // ============================================================

  /**
   * 应用入口：初始化所有模块并绑定事件
   */
  function init() {
    // 1. 初始化主题
    ThemeModule.init();

    // 2. 初始化国际化
    I18nModule.init();

    // 3. 初始化 TTS
    TTSModule.init();

    // 4. 初始化 UI（缓存 DOM、绑定基础事件）
    UIModule.init();

    // 5. 绑定顶层事件
    _bindEvents();

    // 6. 设置初始 UI 状态
    UIModule.showPlaceholder(I18nModule.t('waiting'));
    UIModule.updateMicButton('idle', I18nModule.t('tapToStart'));
    UIModule.updateServiceStatus('ready');
    UIModule.updateTranslationStatus('idle');

    // 7. 设置语言选择初始值
    var langSelect = document.getElementById('lang-select');
    if (langSelect) {
      langSelect.value = state.targetLanguage;
    }
    var pauseSelect = document.getElementById('pause-select');
    if (pauseSelect) {
      pauseSelect.value = String(state.pauseTime);
    }

    // 8. 加载历史记录计数
    _updateHistoryBadge();
  }

  // ============================================================
  // 公开方法
  // ============================================================

  /**
   * 获取当前状态
   * @param {string} key - 状态键名，可选，不传则返回完整状态
   * @returns {*}
   */
  function getState(key) {
    if (key) {
      return state[key];
    }
    return state;
  }

  /**
   * 设置状态并通知相关 UI 更新
   * @param {string} key
   * @param {*} value
   */
  function setState(key, value) {
    state[key] = value;

    // 触发自定义事件供其他模块监听（如需）
    document.dispatchEvent(new CustomEvent('app:statechange', {
      detail: { key: key, value: value }
    }));
  }

  // ============================================================
  // 私有方法：事件绑定
  // ============================================================

  function _bindEvents() {
    // ---- 麦克风按钮 ----
    var micBtnWrapper = document.getElementById('mic-btn-wrapper');
    if (micBtnWrapper) {
      micBtnWrapper.addEventListener('click', function () {
        if (state.isRecording) {
          _stopRecording();
        } else {
          _startRecording();
        }
      });
    }

    // ---- 语言选择 ----
    var langSelect = document.getElementById('lang-select');
    if (langSelect) {
      langSelect.addEventListener('change', function () {
        setState('targetLanguage', this.value);
      });
    }

    // ---- 静音时间选择 ----
    var pauseSelect = document.getElementById('pause-select');
    if (pauseSelect) {
      pauseSelect.addEventListener('change', function () {
        var val = parseFloat(this.value);
        setState('pauseTime', val);
        AudioModule.setPauseTime(val);
      });
    }

    // ---- 历史按钮 ----
    var historyBtn = document.getElementById('history-btn');
    if (historyBtn) {
      historyBtn.addEventListener('click', function () {
        _openHistory();
      });
    }

    // ---- 朗读按钮 ----
    var speakBtn = document.getElementById('speak-btn');
    if (speakBtn) {
      speakBtn.addEventListener('click', function () {
        if (state.currentTranslated) {
          TTSModule.speak(state.currentTranslated, state.targetLanguage);
        }
      });
    }

    // ---- 复制按钮 ----
    var copyBtn = document.getElementById('copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var textToCopy = state.currentTranslated || state.currentTranslation;
        if (textToCopy) {
          HistoryModule.copyToClipboard(textToCopy).then(function (success) {
            if (success && copyBtn) {
              UIModule.showCopySuccess(copyBtn);
            }
          });
        }
      });
    }

    // ---- 主题切换按钮 ----
    var themeLight = document.getElementById('theme-light');
    var themeDark = document.getElementById('theme-dark');
    var themeSystem = document.getElementById('theme-system');

    if (themeLight) {
      themeLight.addEventListener('click', function () {
        ThemeModule.set('light');
        _updateThemeButtons('light');
      });
    }
    if (themeDark) {
      themeDark.addEventListener('click', function () {
        ThemeModule.set('dark');
        _updateThemeButtons('dark');
      });
    }
    if (themeSystem) {
      themeSystem.addEventListener('click', function () {
        ThemeModule.set('system');
        _updateThemeButtons('system');
      });
    }

    // 初始化主题按钮状态
    _updateThemeButtons(ThemeModule.get());

    // ---- 键盘快捷键 ----
    document.addEventListener('keydown', function (e) {
      // ESC: 如果历史模态视窗打开则关闭
      // (已在 ui.js 中处理)
    });
  }

  // ============================================================
  // 私有方法：录音控制
  // ============================================================

  function _startRecording() {
    AudioModule.start({
      pauseTime: state.pauseTime,
      onAudioReady: function (audioBlob) {
        _handleAudioReady(audioBlob);
      },
      onStatusChange: function (status) {
        setState('audioStatus', status);
        switch (status) {
          case 'calibrating':
            UIModule.updateMicButton('calibrating', I18nModule.t('calibrating'));
            UIModule.updateServiceStatus('active');
            UIModule.showPlaceholder(I18nModule.t('listening'));
            break;
          case 'active':
            UIModule.updateMicButton('active', I18nModule.t('capturing'));
            UIModule.updateServiceStatus('active');
            UIModule.showPlaceholder(I18nModule.t('listening'));
            break;
          case 'idle':
            UIModule.updateMicButton('idle', I18nModule.t('tapToStart'));
            UIModule.updateServiceStatus('ready');
            if (!state.hasValidTranslation) {
              UIModule.showPlaceholder(I18nModule.t('waiting'));
            }
            setState('isRecording', false);
            break;
          case 'error':
            UIModule.updateMicButton('error', I18nModule.t('tapToStart'));
            UIModule.updateServiceStatus('error');
            break;
        }
      }
    }).then(function () {
      setState('isRecording', true);
      setState('error', null);
      UIModule.showError(null);
    }).catch(function (err) {
      setState('error', err.message || I18nModule.t('micError'));
      UIModule.showError(state.error);
      UIModule.updateMicButton('error', I18nModule.t('tapToStart'));
      UIModule.updateServiceStatus('error');
    });
  }

  function _stopRecording() {
    AudioModule.stop();
    setState('isRecording', false);
    UIModule.updateMicButton('idle', I18nModule.t('tapToStart'));
    UIModule.updateServiceStatus('ready');
    if (!state.hasValidTranslation) {
      UIModule.showPlaceholder(I18nModule.t('waiting'));
    }
  }

  // ============================================================
  // 私有方法：翻译处理
  // ============================================================

  /**
   * 处理音频片段就绪
   * @param {Blob} audioBlob
   */
  function _handleAudioReady(audioBlob) {
    setState('isTranslating', true);
    UIModule.updateTranslationStatus('translating');

    TranslatorModule.send(audioBlob, state.targetLanguage, {
      onComplete: function (result) {
        setState('isTranslating', false);
        UIModule.updateTranslationStatus('idle');

        if (result.isValid) {
          // 保存到历史
          HistoryModule.add(result.raw, state.targetLanguage);

          // 更新当前翻译
          setState('currentTranslation', result.raw);
          setState('currentOriginal', result.original);
          setState('currentTranslated', result.translated);
          setState('hasValidTranslation', true);

          // 更新 UI
          UIModule.updateTranslation(result.raw, result.original, result.translated, true);

          // 显示操作按钮
          _showTranslationActions(true);

          // 更新历史徽章
          _updateHistoryBadge();
        }
        // 无效翻译（噪音）不更新 UI
      },
      onError: function (errorMsg) {
        setState('isTranslating', false);
        UIModule.updateTranslationStatus('idle');
        setState('error', errorMsg);
        UIModule.showError(errorMsg);
        UIModule.updateServiceStatus('error');

        // 3 秒后自动隐藏错误
        setTimeout(function () {
          if (state.error === errorMsg) {
            setState('error', null);
            UIModule.showError(null);
            if (!state.isRecording) {
              UIModule.updateServiceStatus('ready');
            }
          }
        }, 5000);
      }
    });
  }

  // ============================================================
  // 私有方法：历史记录
  // ============================================================

  function _openHistory() {
    var historyItems = HistoryModule.getAll();

    UIModule.showHistoryModal(historyItems, {
      parseFn: TranslatorModule.parseTranslation,
      onClose: function () {
        _updateHistoryBadge();
      },
      onExportJSON: function () {
        HistoryModule.exportJSON();
      },
      onExportTxtOriginal: function () {
        HistoryModule.exportTxtOriginal(TranslatorModule.parseTranslation);
      },
      onExportTxtTranslated: function () {
        HistoryModule.exportTxtTranslated(TranslatorModule.parseTranslation);
      },
      onClear: function () {
        HistoryModule.clear();
        _updateHistoryBadge();
      },
      onCopyItem: function (index) {
        var items = HistoryModule.getAll();
        if (items[index]) {
          var parsed = TranslatorModule.parseTranslation(items[index].text);
          HistoryModule.copyToClipboard(parsed.translated || items[index].text);
        }
      },
      onSpeakItem: function (index) {
        var items = HistoryModule.getAll();
        if (items[index]) {
          var parsed = TranslatorModule.parseTranslation(items[index].text);
          TTSModule.speak(parsed.translated || items[index].text, items[index].targetLanguage);
        }
      }
    });
  }

  function _updateHistoryBadge() {
    var count = HistoryModule.count();
    var historyBtn = document.getElementById('history-btn');
    if (historyBtn) {
      // 在按钮文字后追加计数
      var span = historyBtn.querySelector('.history-count');
      if (!span) {
        span = document.createElement('span');
        span.className = 'history-count';
        historyBtn.appendChild(span);
      }
      span.textContent = count > 0 ? ' (' + count + ')' : '';
    }
  }

  // ============================================================
  // 私有方法：UI 辅助
  // ============================================================

  function _showTranslationActions(show) {
    var actions = document.getElementById('translation-actions');
    if (actions) {
      actions.style.display = show ? 'flex' : 'none';
    }
  }

  function _updateThemeButtons(activeTheme) {
    var light = document.getElementById('theme-light');
    var dark = document.getElementById('theme-dark');
    var system = document.getElementById('theme-system');

    [light, dark, system].forEach(function (btn) {
      if (btn) btn.classList.remove('theme-toggle__btn--active');
    });

    if (activeTheme === 'light' && light) light.classList.add('theme-toggle__btn--active');
    if (activeTheme === 'dark' && dark) dark.classList.add('theme-toggle__btn--active');
    if (activeTheme === 'system' && system) system.classList.add('theme-toggle__btn--active');
  }

  // ---- 公开 API ----
  return {
    init: init,
    getState: getState,
    setState: setState
  };
})();

// ============================================================
// DOMContentLoaded 启动应用
// ============================================================

document.addEventListener('DOMContentLoaded', function () {
  AppModule.init();
});
