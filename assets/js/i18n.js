/**
 * i18n.js — 国际化文字映射
 *
 * 提供英文、繁体中文、日文、韩文四种 UI 语言的翻译。
 * 根据 navigator.language 自动选择最佳匹配。
 */

const I18nModule = (function () {
  'use strict';

  /** @type {Record<string, Record<string, string>>} 所有语言的翻译字典 */
  const translations = {
    en: {
      targetLanguage: 'Target Language',
      silenceDetection: 'Silence Detection',
      serviceStatus: 'Service Status',
      error: 'Error',
      active: 'Active',
      ready: 'Ready',
      liveTranslation: 'Live Translation Output',
      translating: 'Translating...',
      copyText: 'Copy text',
      viewHistory: 'View History',
      listening: 'Listening for your voice...',
      waiting: 'Your translation will appear here...',
      translationHistory: 'Translation History',
      exportHistory: 'Export History',
      exportJson: 'Export as JSON (Full)',
      exportTxtOriginal: 'Export as TXT (Original)',
      exportTxtTranslated: 'Export as TXT (Translated)',
      clearHistory: 'Clear History',
      closeHistory: 'Close History',
      readAloud: 'Read Aloud',
      noTranslations: 'No translations yet today.',
      original: 'Original:',
      translated: 'Translated:',
      zhTw: 'Traditional Chinese (繁體中文)',
      yue: 'Cantonese (廣東話)',
      cmn: 'Mandarin (普通話)',
      enLang: 'English',
      ja: 'Japanese (日本語)',
      ko: 'Korean (한국어)',
      fast: '1.0s (Fast)',
      balanced: '1.5s (Balanced)',
      relaxed: '2.0s (Relaxed)',
      slow: '3.0s (Slow)',
      calibrating: 'Calibrating...',
      capturing: 'Capturing Audio',
      tapToStart: 'Tap to Start',
      micError: 'Could not access microphone. Please ensure permissions are granted.',
      translateFailed: 'Translation failed. Connection interrupted.',
      apiError: 'Translation API failed',
      copySuccess: 'Copied!'
    },
    zh: {
      targetLanguage: '目標語言',
      silenceDetection: '靜音檢測',
      serviceStatus: '服務狀態',
      error: '錯誤',
      active: '運行中',
      ready: '就緒',
      liveTranslation: '實時翻譯輸出',
      translating: '翻譯中...',
      copyText: '複製文本',
      viewHistory: '查看歷史',
      listening: '正在聆聽您的聲音...',
      waiting: '您的翻譯將顯示在這裡...',
      translationHistory: '翻譯歷史',
      exportHistory: '匯出歷史',
      exportJson: '匯出為 JSON (完整)',
      exportTxtOriginal: '匯出為 TXT (原文)',
      exportTxtTranslated: '匯出為 TXT (譯文)',
      clearHistory: '清除歷史',
      closeHistory: '關閉歷史',
      readAloud: '朗讀',
      noTranslations: '今天尚未有翻譯。',
      original: '原文：',
      translated: '譯文：',
      zhTw: '繁體中文',
      yue: '廣東話',
      cmn: '普通話',
      enLang: '英文 (English)',
      ja: '日文 (日本語)',
      ko: '韓文 (한국어)',
      fast: '1.0秒 (快速)',
      balanced: '1.5秒 (平衡)',
      relaxed: '2.0秒 (寬鬆)',
      slow: '3.0秒 (緩慢)',
      calibrating: '校準中...',
      capturing: '收音中',
      tapToStart: '點擊開始',
      micError: '無法存取麥克風，請確認已授予權限。',
      translateFailed: '翻譯失敗，連線中斷。',
      apiError: '翻譯 API 失敗',
      copySuccess: '已複製！'
    },
    ja: {
      targetLanguage: 'ターゲット言語',
      silenceDetection: '無音検出',
      serviceStatus: 'サービス状態',
      error: 'エラー',
      active: 'アクティブ',
      ready: '準備完了',
      liveTranslation: 'リアルタイム翻訳出力',
      translating: '翻訳中...',
      copyText: 'テキストをコピー',
      viewHistory: '履歴を表示',
      listening: 'あなたの声を聞いています...',
      waiting: 'ここに翻訳が表示されます...',
      translationHistory: '翻訳履歴',
      exportHistory: '履歴をエクスポート',
      exportJson: 'JSONとしてエクスポート (完全)',
      exportTxtOriginal: 'TXTとしてエクスポート (原文)',
      exportTxtTranslated: 'TXTとしてエクスポート (訳文)',
      clearHistory: '履歴をクリア',
      closeHistory: '履歴を閉じる',
      readAloud: '読み上げる',
      noTranslations: '今日の翻訳はまだありません。',
      original: '原文:',
      translated: '訳文:',
      zhTw: '繁体字中国語 (繁體中文)',
      yue: '広東語 (廣東話)',
      cmn: '標準中国語 (普通話)',
      enLang: '英語 (English)',
      ja: '日本語',
      ko: '韓国語 (한국어)',
      fast: '1.0秒 (速い)',
      balanced: '1.5秒 (バランス)',
      relaxed: '2.0秒 (リラックス)',
      slow: '3.0秒 (遅い)',
      calibrating: '調整中...',
      capturing: '収音中',
      tapToStart: 'タップして開始',
      micError: 'マイクにアクセスできません。権限を確認してください。',
      translateFailed: '翻訳に失敗しました。接続が中断されました。',
      apiError: '翻訳APIエラー',
      copySuccess: 'コピーしました！'
    },
    ko: {
      targetLanguage: '도착어',
      silenceDetection: '침묵 감지',
      serviceStatus: '서비스 상태',
      error: '오류',
      active: '활성',
      ready: '준비',
      liveTranslation: '실시간 번역 출력',
      translating: '번역 중...',
      copyText: '텍스트 복사',
      viewHistory: '기록 보기',
      listening: '목소리를 듣고 있습니다...',
      waiting: '여기에 번역이 표시됩니다...',
      translationHistory: '번역 기록',
      exportHistory: '기록 내보내기',
      exportJson: 'JSON으로 내보내기 (전체)',
      exportTxtOriginal: 'TXT로 내보내기 (원문)',
      exportTxtTranslated: 'TXT로 내보내기 (번역문)',
      clearHistory: '기록 지우기',
      closeHistory: '기록 닫기',
      readAloud: '소리 내어 읽기',
      noTranslations: '오늘 번역이 아직 없습니다.',
      original: '원문:',
      translated: '번역문:',
      zhTw: '중국어 번체 (繁體中文)',
      yue: '광둥어 (廣東話)',
      cmn: '표준 중국어 (普通話)',
      enLang: '영어 (English)',
      ja: '일본어 (日本語)',
      ko: '한국어',
      fast: '1.0초 (빠름)',
      balanced: '1.5초 (균형)',
      relaxed: '2.0초 (여유로움)',
      slow: '3.0초 (느림)',
      calibrating: '보정 중...',
      capturing: '수음 중',
      tapToStart: '탭하여 시작',
      micError: '마이크에 접근할 수 없습니다. 권한을 확인하세요.',
      translateFailed: '번역에 실패했습니다. 연결이 중단되었습니다.',
      apiError: '번역 API 오류',
      copySuccess: '복사 완료!'
    }
  };

  /** @type {string} 当前语言代码 */
  let currentLang = 'en';

  /**
   * 初始化 i18n 模块，自动检测浏览器语言
   * @returns {string} 检测到的语言代码
   */
  function init() {
    const browserLang = (navigator.language || 'en').split('-')[0].toLowerCase();
    if (translations[browserLang]) {
      currentLang = browserLang;
    } else {
      currentLang = 'en';
    }
    return currentLang;
  }

  /**
   * 获取翻译字符串
   * @param {string} key - 翻译键名
   * @returns {string} 翻译后的字符串，如果找不到则返回 key 本身
   */
  function t(key) {
    if (translations[currentLang] && translations[currentLang][key]) {
      return translations[currentLang][key];
    }
    if (translations['en'] && translations['en'][key]) {
      return translations['en'][key];
    }
    return key;
  }

  /**
   * 设置当前语言
   * @param {string} lang - 语言代码 ('en', 'zh', 'ja', 'ko')
   */
  function setLang(lang) {
    if (translations[lang]) {
      currentLang = lang;
    }
  }

  /**
   * 获取当前语言代码
   * @returns {string}
   */
  function getLang() {
    return currentLang;
  }

  // ---- 公开 API ----
  return {
    init: init,
    t: t,
    setLang: setLang,
    getLang: getLang
  };
})();
