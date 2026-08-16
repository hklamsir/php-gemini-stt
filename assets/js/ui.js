/**
 * ui.js — UI 渲染與 DOM 操作
 *
 * 管理所有 DOM 元素的創建、更新、顯示/隱藏邏輯。
 * 包括翻譯結果顯示、歷史模態視窗、錯誤提示、麥克風按鈕狀態等。
 */

const UIModule = (function () {
  'use strict';

  // ============================================================
  // DOM 元素緩存
  // ============================================================

  var els = {};

  /** @type {function|null} ESC 鍵處理器引用（用於防止泄漏） */
  var _escHandler = null;

  /**
   * 初始化 UI 模塊，緩存 DOM 引用，綁定事件
   */
  function init() {
    _cacheElements();
  }

  /**
   * 更新翻譯結果顯示區域
   * @param {string} text - 原始翻譯文本
   * @param {string} original - 原文
   * @param {string} translated - 譯文
   * @param {boolean} isValid - 是否有效
   */
  function updateTranslation(text, original, translated, isValid) {
    var container = els.translationContent;
    if (!container) return;

    if (isValid) {
      var html = '<div class="translation-result animate-text-reveal">';
      if (original) {
        html += '<div class="translation-result__original">' + _escapeHtml(original) + '</div>';
      }
      if (translated) {
        html += '<div class="translation-result__translated">' + _escapeHtml(translated) + '</div>';
      } else if (original) {
        html += '<div class="translation-result__translated">' + _escapeHtml(original) + '</div>';
      }
      html += '</div>';
      container.innerHTML = html;

      // 滾動到底部
      _scrollToBottom();
    }
  }

  /**
   * 顯示佔位文本
   * @param {string} text - 佔位文本
   */
  function showPlaceholder(text) {
    var container = els.translationContent;
    if (!container) return;
    container.innerHTML = '<p class="translation-placeholder">' + _escapeHtml(text) + '</p>';
  }

  /**
   * 更新麥克風按鈕狀態
   * @param {string} status - 'idle' | 'calibrating' | 'active' | 'error'
   * @param {string} [labelText] - 按鈕下方狀態標籤文字
   */
  function updateMicButton(status, labelText) {
    var btn = els.micBtn;
    var statusLabel = els.micStatus;
    var pulseGlow = els.micPulseGlow;
    var pingRing = els.micPingRing;
    var rippleRing = els.micRippleRing;

    if (!btn) return;

    // 重置狀態
    btn.classList.remove('mic-btn--recording');
    if (statusLabel) {
      statusLabel.classList.remove('mic-status--calibrating', 'mic-status--active', 'mic-status--idle');
    }
    if (pulseGlow) pulseGlow.classList.remove('mic-pulse-glow--active');
    if (pingRing) pingRing.classList.remove('mic-ping-ring--active');
    if (rippleRing) rippleRing.classList.remove('mic-ripple-ring--active');

    switch (status) {
      case 'calibrating':
        if (statusLabel) {
          statusLabel.classList.add('mic-status--calibrating');
          statusLabel.textContent = labelText || I18nModule.t('calibrating');
        }
        break;
      case 'active':
        btn.classList.add('mic-btn--recording');
        if (statusLabel) {
          statusLabel.classList.add('mic-status--active');
          statusLabel.textContent = labelText || I18nModule.t('capturing');
        }
        if (pulseGlow) pulseGlow.classList.add('mic-pulse-glow--active');
        if (pingRing) pingRing.classList.add('mic-ping-ring--active');
        if (rippleRing) rippleRing.classList.add('mic-ripple-ring--active');
        break;
      case 'error':
        if (statusLabel) {
          statusLabel.classList.add('mic-status--idle');
          statusLabel.textContent = labelText || I18nModule.t('tapToStart');
        }
        break;
      case 'idle':
      default:
        if (statusLabel) {
          statusLabel.classList.add('mic-status--idle');
          statusLabel.textContent = labelText || I18nModule.t('tapToStart');
        }
        break;
    }
  }

  /**
   * 更新翻譯狀態指示燈
   * @param {string} status - 'idle' | 'translating'
   */
  function updateTranslationStatus(status) {
    var dot = els.statusDot;
    var label = els.statusLabel;
    if (!dot || !label) return;

    dot.classList.remove('footer__status-dot--translating');
    if (status === 'translating') {
      dot.classList.add('footer__status-dot--translating');
      label.textContent = I18nModule.t('translating');
    } else {
      label.textContent = I18nModule.t('liveTranslation');
    }
  }

  /**
   * 更新服務狀態指示器
   * @param {string} status - 'ready' | 'active' | 'error'
   */
  function updateServiceStatus(status) {
    var dot = els.serviceDot;
    var text = els.serviceText;
    if (!dot || !text) return;

    dot.classList.remove('status-indicator__dot--ok', 'status-indicator__dot--error');

    switch (status) {
      case 'active':
        dot.classList.add('status-indicator__dot--ok');
        text.textContent = I18nModule.t('active');
        break;
      case 'error':
        dot.classList.add('status-indicator__dot--error');
        text.textContent = I18nModule.t('error');
        break;
      case 'ready':
      default:
        dot.classList.add('status-indicator__dot--ok');
        text.textContent = I18nModule.t('ready');
        break;
    }
  }

  /**
   * 顯示 / 隱藏錯誤提示
   * @param {string|null} message - 錯誤消息，null 表示隱藏
   */
  function showError(message) {
    var container = els.errorContainer;
    if (!container) return;

    if (message) {
      container.innerHTML =
        '<div class="error-alert animate-fade-in">' +
          '<svg class="error-alert__icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<circle cx="12" cy="12" r="10"/>' +
            '<line x1="12" y1="8" x2="12" y2="12"/>' +
            '<line x1="12" y1="16" x2="12.01" y2="16"/>' +
          '</svg>' +
          '<p class="error-alert__text">' + _escapeHtml(message) + '</p>' +
        '</div>';
    } else {
      container.innerHTML = '';
    }
  }

  // ============================================================
  // 歷史模態視窗
  // ============================================================

  /**
   * 顯示歷史模態視窗
   * @param {Array} historyItems - 歷史記錄數組
   * @param {Object} options - 回調函數
   */
  function showHistoryModal(historyItems, options) {
    var opts = options || {};

    // 生成歷史列表 HTML
    var bodyHtml = '';
    if (historyItems.length > 0) {
      for (var i = historyItems.length - 1; i >= 0; i--) {
        var item = historyItems[i];
        var parsed = opts.parseFn ? opts.parseFn(item.text) : { original: '', translated: item.text };

        bodyHtml +=
          '<div class="history-item animate-slide-up" data-index="' + i + '" style="animation-delay:' + ((historyItems.length - 1 - i) * 0.05) + 's">' +
            '<div class="history-item__actions">' +
              '<button class="btn btn--icon-sm" data-action="copy" data-index="' + i + '" title="' + I18nModule.t('copyText') + '">' +
                _iconSvg('copy', 18) +
              '</button>' +
              '<button class="btn btn--icon-sm" data-action="speak" data-index="' + i + '" title="' + I18nModule.t('readAloud') + '">' +
                _iconSvg('volume', 18) +
              '</button>' +
            '</div>';
        if (parsed.original) {
          bodyHtml += '<div class="history-item__original">' + _escapeHtml(parsed.original) + '</div>';
        }
        bodyHtml += '<div class="history-item__translated">' + _escapeHtml(parsed.translated || item.text) + '</div>';
        bodyHtml += '</div>';
      }
    } else {
      bodyHtml = '<div class="modal__body--empty">' + I18nModule.t('noTranslations') + '</div>';
    }

    // 構建模態視窗
    var modalHtml =
      '<div class="modal-overlay animate-fade-in" id="history-modal-overlay">' +
        '<div class="modal animate-scale-in">' +
          '<div class="modal__header">' +
            '<div class="modal__title">' +
              '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="modal__title-icon">' +
                '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>' +
                '<path d="M3 3v5h5"/>' +
                '<path d="M12 7v5l4 2"/>' +
              '</svg>' +
              '<h2>' + I18nModule.t('translationHistory') + '</h2>' +
            '</div>' +
            '<div class="modal__header-actions">' +
              (historyItems.length > 0 ?
                '<div class="export-menu__wrapper">' +
                  '<button class="btn btn--icon-sm" id="export-btn" title="' + I18nModule.t('exportHistory') + '">' +
                    _iconSvg('download', 20) +
                  '</button>' +
                  '<div class="export-menu animate-slide-down" id="export-menu" style="display:none;">' +
                    '<button class="export-menu__item" data-action="export-json">' + I18nModule.t('exportJson') + '</button>' +
                    '<button class="export-menu__item" data-action="export-txt-original">' + I18nModule.t('exportTxtOriginal') + '</button>' +
                    '<button class="export-menu__item" data-action="export-txt-translated">' + I18nModule.t('exportTxtTranslated') + '</button>' +
                  '</div>' +
                '</div>' +
                '<button class="btn btn--icon-sm btn--danger" id="clear-history-btn" title="' + I18nModule.t('clearHistory') + '">' +
                  _iconSvg('trash', 20) +
                '</button>'
              : '') +
              '<button class="btn btn--icon-sm" id="close-modal-btn" title="' + I18nModule.t('closeHistory') + '">' +
                _iconSvg('x', 20) +
              '</button>' +
            '</div>' +
          '</div>' +
          '<div class="modal__body" id="history-modal-body">' + bodyHtml + '</div>' +
        '</div>' +
      '</div>';

    // 插入模態視窗
    var modalContainer = document.getElementById('modal-container');
    if (modalContainer) {
      modalContainer.innerHTML = modalHtml;
    }

    // 綁定事件
    _bindHistoryModalEvents(options);
  }

  /**
   * 關閉歷史模態視窗
   */
  function closeHistoryModal() {
    // 清理 ESC 鍵事件處理器，防止泄漏
    if (_escHandler) {
      document.removeEventListener('keydown', _escHandler);
      _escHandler = null;
    }
    var modalContainer = document.getElementById('modal-container');
    if (modalContainer) {
      modalContainer.innerHTML = '';
    }
  }

  /**
   * 當前是否顯示歷史模態視窗
   * @returns {boolean}
   */
  function isHistoryModalOpen() {
    return !!document.getElementById('history-modal-overlay');
  }

  // ============================================================
  // 匯出菜單
  // ============================================================

  /**
   * 切換匯出菜單的顯示/隱藏
   */
  function toggleExportMenu() {
    var menu = document.getElementById('export-menu');
    if (!menu) return;
    menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
  }

  // ============================================================
  // Copy 反饋
  // ============================================================

  /**
   * 臨時更換按鈕圖標爲 check 圖標
   * @param {HTMLElement} btn
   */
  function showCopySuccess(btn) {
    if (!btn) return;
    var originalHtml = btn.innerHTML;
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
    setTimeout(function () {
      btn.innerHTML = originalHtml;
    }, 2000);
  }

  // ============================================================
  // 國際化刷新
  // ============================================================

  /**
   * 刷新所有 UI 中的國際化文字（語言切換後調用）
   */
  function refreshI18n() {
    // 刷新表單標籤
    var labels = document.querySelectorAll('[data-i18n]');
    labels.forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      if (key) {
        el.textContent = I18nModule.t(key);
      }
    });

    // 刷新語言選擇中的顯示文字
    var langSelect = els.langSelect;
    if (langSelect) {
      _updateLanguageOptions(langSelect);
    }

    // 更新佔位文字（如果當前沒有翻譯）
    if (els.translationContent && !els.translationContent.querySelector('.translation-result')) {
      showPlaceholder(I18nModule.t('waiting'));
    }
  }

  // ============================================================
  // 私有方法
  // ============================================================

  /**
   * 緩存所有常用 DOM 元素引用
   */
  function _cacheElements() {
    els.app = document.getElementById('app');
    els.micBtn = document.getElementById('mic-btn');
    els.micBtnWrapper = document.getElementById('mic-btn-wrapper');
    els.micStatus = document.getElementById('mic-status');
    els.micPulseGlow = document.getElementById('mic-pulse-glow');
    els.micPingRing = document.getElementById('mic-ping-ring');
    els.micRippleRing = document.getElementById('mic-ripple-ring');
    els.langSelect = document.getElementById('lang-select');
    els.pauseSelect = document.getElementById('pause-select');
    els.historyBtn = document.getElementById('history-btn');
    els.translationContent = document.getElementById('translation-content');
    els.translationActions = document.getElementById('translation-actions');
    els.statusDot = document.getElementById('status-dot');
    els.statusLabel = document.getElementById('status-label');
    els.serviceDot = document.getElementById('service-dot');
    els.serviceText = document.getElementById('service-text');
    els.errorContainer = document.getElementById('error-container');
    els.speakBtn = document.getElementById('speak-btn');
    els.copyBtn = document.getElementById('copy-btn');
    els.footerPlaceholder = document.getElementById('footer-placeholder');
  }

  /**
   * 綁定歷史模態視窗的事件
   * @param {Object} options
   */
  function _bindHistoryModalEvents(options) {
    var opts = options || {};

    // 關閉按鈕
    var closeBtn = document.getElementById('close-modal-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        closeHistoryModal();
        if (opts.onClose) opts.onClose();
      });
    }

    // 點擊遮罩關閉
    var overlay = document.getElementById('history-modal-overlay');
    if (overlay) {
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) {
          closeHistoryModal();
          if (opts.onClose) opts.onClose();
        }
      });
    }

    // 匯出按鈕
    var exportBtn = document.getElementById('export-btn');
    if (exportBtn) {
      exportBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleExportMenu();
      });
    }

    // 匯出菜單項
    var exportMenu = document.getElementById('export-menu');
    if (exportMenu) {
      exportMenu.addEventListener('click', function (e) {
        var action = e.target.getAttribute('data-action');
        if (action === 'export-json' && opts.onExportJSON) {
          opts.onExportJSON();
        } else if (action === 'export-txt-original' && opts.onExportTxtOriginal) {
          opts.onExportTxtOriginal();
        } else if (action === 'export-txt-translated' && opts.onExportTxtTranslated) {
          opts.onExportTxtTranslated();
        }
        toggleExportMenu();
      });
    }

    // 點擊頁面其他區域關閉匯出菜單
    document.addEventListener('click', function closeExport(e) {
      var menu = document.getElementById('export-menu');
      var btn = document.getElementById('export-btn');
      if (menu && menu.style.display !== 'none' && btn && !btn.contains(e.target) && !menu.contains(e.target)) {
        menu.style.display = 'none';
      }
    });

    // 清除歷史按鈕
    var clearBtn = document.getElementById('clear-history-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (opts.onClear) opts.onClear();
        closeHistoryModal();
      });
    }

    // 複製 & 朗讀按鈕
    var body = document.getElementById('history-modal-body');
    if (body) {
      body.addEventListener('click', function (e) {
        var target = e.target.closest('[data-action]');
        if (!target) return;

        var index = parseInt(target.getAttribute('data-index'), 10);
        var action = target.getAttribute('data-action');

        if (action === 'copy' && opts.onCopyItem) {
          opts.onCopyItem(index);
          showCopySuccess(target);
        } else if (action === 'speak' && opts.onSpeakItem) {
          opts.onSpeakItem(index);
        }
      });
    }

    // ESC 關閉（使用模塊級變量防止重複綁定泄漏）
    if (_escHandler) {
      document.removeEventListener('keydown', _escHandler);
    }
    _escHandler = function escHandler(e) {
      if (e.key === 'Escape') {
        closeHistoryModal();
        if (opts.onClose) opts.onClose();
      }
    };
    document.addEventListener('keydown', _escHandler);
  }

  /**
   * 更新語言選擇下拉選項（用於 i18n 刷新）
   * @param {HTMLSelectElement} select
   */
  function _updateLanguageOptions(select) {
    var value = select.value;
    var options = select.options;
    var map = {
      '繁體中文': I18nModule.t('zhTw'),
      '廣東話': I18nModule.t('yue'),
      '普通話': I18nModule.t('cmn'),
      '英文': I18nModule.t('enLang'),
      'English': I18nModule.t('enLang'),
      '日本語': I18nModule.t('ja'),
      '日文': I18nModule.t('ja'),
      '한국어': I18nModule.t('ko'),
      '韓文': I18nModule.t('ko')
    };

    for (var i = 0; i < options.length; i++) {
      var opt = options[i];
      if (map[opt.value]) {
        opt.textContent = map[opt.value];
      }
    }
    select.value = value;
  }

  /**
   * 滾動翻譯內容區到底部
   */
  function _scrollToBottom() {
    var el = els.translationContent;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }

  /**
   * HTML 轉義
   * @param {string} str
   * @returns {string}
   */
  function _escapeHtml(str) {
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
  }

  /**
   * 生成 SVG 圖標 HTML（引用 sprite.svg）
   * @param {string} name - 圖標名稱
   * @param {number} [size=20] - 尺寸
   * @returns {string}
   */
  function _iconSvg(name, size) {
    var s = size || 20;
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><use href="assets/icons/sprite.svg#icon-' + name + '"/></svg>';
  }

  // ---- 公開 API ----
  return {
    init: init,
    updateTranslation: updateTranslation,
    showPlaceholder: showPlaceholder,
    updateMicButton: updateMicButton,
    updateTranslationStatus: updateTranslationStatus,
    updateServiceStatus: updateServiceStatus,
    showError: showError,
    showHistoryModal: showHistoryModal,
    closeHistoryModal: closeHistoryModal,
    isHistoryModalOpen: isHistoryModalOpen,
    toggleExportMenu: toggleExportMenu,
    showCopySuccess: showCopySuccess,
    refreshI18n: refreshI18n
  };
})();
