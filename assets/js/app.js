/**
 * app.js — 應用初始化、狀態管理與事件綁定
 *
 * 作爲應用主入口，負責：
 * - 初始化所有子模塊
 * - 管理全局應用狀態
 * - 協調各模塊之間的數據流
 * - 綁定頂層 UI 事件
 */

const AppModule = (function () {
  'use strict';

  // ============================================================
  // 應用狀態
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
   * 應用入口：初始化所有模塊並綁定事件
   */
  function init() {
    // 1. 初始化主題
    ThemeModule.init();

    // 2. 初始化國際化
    I18nModule.init();

    // 3. 初始化 TTS
    TTSModule.init();

    // 4. 初始化 UI（緩存 DOM、綁定基礎事件）
    UIModule.init();

    // 5. 綁定頂層事件
    _bindEvents();

    // 6. 設置初始 UI 狀態
    UIModule.showPlaceholder(I18nModule.t('waiting'));
    UIModule.updateMicButton('idle', I18nModule.t('tapToStart'));
    UIModule.updateServiceStatus('ready');
    UIModule.updateTranslationStatus('idle');

    // 7. 設置語言選擇初始值
    var langSelect = document.getElementById('lang-select');
    if (langSelect) {
      langSelect.value = state.targetLanguage;
    }
    var pauseSelect = document.getElementById('pause-select');
    if (pauseSelect) {
      pauseSelect.value = String(state.pauseTime);
    }

    // 8. 加載歷史記錄計數
    _updateHistoryBadge();
  }

  // ============================================================
  // 公開方法
  // ============================================================

  /**
   * 獲取當前狀態
   * @param {string} key - 狀態鍵名，可選，不傳則返回完整狀態
   * @returns {*}
   */
  function getState(key) {
    if (key) {
      return state[key];
    }
    return state;
  }

  /**
   * 設置狀態並通知相關 UI 更新
   * @param {string} key
   * @param {*} value
   */
  function setState(key, value) {
    state[key] = value;

    // 觸發自定義事件供其他模塊監聽（如需）
    document.dispatchEvent(new CustomEvent('app:statechange', {
      detail: { key: key, value: value }
    }));
  }

  // ============================================================
  // 私有方法：事件綁定
  // ============================================================

  function _bindEvents() {
    // ---- 麥克風按鈕 ----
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

    // ---- 語言選擇 ----
    var langSelect = document.getElementById('lang-select');
    if (langSelect) {
      langSelect.addEventListener('change', function () {
        setState('targetLanguage', this.value);
      });
    }

    // ---- 靜音時間選擇 ----
    var pauseSelect = document.getElementById('pause-select');
    if (pauseSelect) {
      pauseSelect.addEventListener('change', function () {
        var val = parseFloat(this.value);
        setState('pauseTime', val);
        AudioModule.setPauseTime(val);
      });
    }

    // ---- 歷史按鈕 ----
    var historyBtn = document.getElementById('history-btn');
    if (historyBtn) {
      historyBtn.addEventListener('click', function () {
        _openHistory();
      });
    }

    // ---- 朗讀按鈕 ----
    var speakBtn = document.getElementById('speak-btn');
    if (speakBtn) {
      speakBtn.addEventListener('click', function () {
        if (state.currentTranslated) {
          TTSModule.speak(state.currentTranslated, state.targetLanguage);
        }
      });
    }

    // ---- 複製按鈕 ----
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

    // ---- 主題切換按鈕 ----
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

    // 初始化主題按鈕狀態
    _updateThemeButtons(ThemeModule.get());

    // ---- 鍵盤快捷鍵 ----
    document.addEventListener('keydown', function (e) {
      // ESC: 如果歷史模態視窗打開則關閉
      // (已在 ui.js 中處理)
    });
  }

  // ============================================================
  // 私有方法：錄音控制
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
  // 私有方法：翻譯處理
  // ============================================================

  /**
   * 處理音頻片段就緒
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
          // 保存到歷史
          HistoryModule.add(result.raw, state.targetLanguage);

          // 更新當前翻譯
          setState('currentTranslation', result.raw);
          setState('currentOriginal', result.original);
          setState('currentTranslated', result.translated);
          setState('hasValidTranslation', true);

          // 更新 UI
          UIModule.updateTranslation(result.raw, result.original, result.translated, true);

          // 顯示操作按鈕
          _showTranslationActions(true);

          // 更新歷史徽章
          _updateHistoryBadge();
        }
        // 無效翻譯（噪音）不更新 UI
      },
      onError: function (errorMsg) {
        setState('isTranslating', false);
        UIModule.updateTranslationStatus('idle');
        setState('error', errorMsg);
        UIModule.showError(errorMsg);
        UIModule.updateServiceStatus('error');

        // 5 秒後自動隱藏錯誤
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
  // 私有方法：歷史記錄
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
      // 在按鈕文字後追加計數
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
  // 私有方法：UI 輔助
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

  // ---- 公開 API ----
  return {
    init: init,
    getState: getState,
    setState: setState
  };
})();

// ============================================================
// DOMContentLoaded 啓動應用
// ============================================================

document.addEventListener('DOMContentLoaded', function () {
  AppModule.init();
});
