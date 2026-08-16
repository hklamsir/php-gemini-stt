/**
 * audio.js — 語音錄製、靜音檢測、動態噪音校準
 *
 * 使用 MediaRecorder + AudioContext + AnalyserNode 實現：
 * - 麥克風權限請求與錄音
 * - RMS 音量實時分析（60fps）
 * - 動態噪音校準（啓動後 500ms 採樣）
 * - 靜音檢測 + 自動分段翻譯觸發
 */

const AudioModule = (function () {
  'use strict';

  // ---- 私有變量 ----

  /** @type {AudioContext|null} */
  let audioContext = null;

  /** @type {MediaRecorder|null} */
  let mediaRecorder = null;

  /** @type {AnalyserNode|null} */
  let analyser = null;

  /** @type {MediaStream|null} */
  let stream = null;

  /** @type {Blob[]} 當前錄音片段的音頻數據塊 */
  let audioChunks = [];

  /** @type {number|null} 靜音定時器 ID */
  let silenceTimer = null;

  /** @type {number|null} requestAnimationFrame ID */
  let rafId = null;

  /** @type {boolean} 當前是否處於錄音狀態 */
  let isRecording = false;

  /** @type {boolean} 當前片段中是否有語音活動 */
  let hasSpoken = false;

  // ---- 動態噪音校準 ----

  /** @type {number} 噪音基準閾值 */
  let baselineNoise = 0.015;

  /** @type {boolean} 是否正在校準中 */
  let isCalibrating = false;

  /** @type {number[]} 校準期間的 RMS 採樣 */
  let calibrationFrames = [];

  /** @type {number} 校準開始時間戳 */
  let calibrationStartTime = 0;

  /** @type {number} 靜音檢測暫停時間（秒） */
  let pauseTime = 1.5;

  // ---- 回調函數 ----

  /** @type {function(Blob):void|null} 當音頻片段就緒時的回調 */
  let onAudioReady = null;

  /** @type {function(string):void|null} 狀態變更回調 */
  let onStatusChange = null;

  // ============================================================
  // 公開方法
  // ============================================================

  /**
   * 開始錄音
   * @param {Object} options - 配置選項
   * @param {number} [options.pauseTime=1.5] - 靜音暫停時間（秒）
   * @param {function(Blob):void} [options.onAudioReady] - 音頻片段就緒回調
   * @param {function(string):void} [options.onStatusChange] - 狀態變更回調 ('calibrating'|'active'|'idle'|'error')
   * @returns {Promise<void>}
   */
  async function start(options) {
    if (options) {
      pauseTime = options.pauseTime || 1.5;
      onAudioReady = options.onAudioReady || null;
      onStatusChange = options.onStatusChange || null;
    }

    try {
      // 請求麥克風權限
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      // 創建 AudioContext 和分析器
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioContext = new AudioCtx();
      const source = audioContext.createMediaStreamSource(stream);
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);

      // 開始噪音校準
      isCalibrating = true;
      calibrationFrames = [];
      calibrationStartTime = Date.now();
      _notifyStatus('calibrating');

      // 啓動 MediaRecorder
      _startMediaRecorder(stream);

      isRecording = true;
      hasSpoken = false;

      // 開始音頻監控
      _monitorAudio();
    } catch (err) {
      console.error('Error accessing microphone:', err);
      _notifyStatus('error');
      throw new Error('Could not access microphone. Please ensure permissions are granted.');
    }
  }

  /**
   * 停止錄音，清理所有資源
   */
  function stop() {
    isRecording = false;
    _cleanup();
    _notifyStatus('idle');
  }

  /**
   * 設置靜音暫停時間
   * @param {number} seconds
   */
  function setPauseTime(seconds) {
    pauseTime = seconds;
  }

  /**
   * 檢查是否正在錄音
   * @returns {boolean}
   */
  function isActive() {
    return isRecording;
  }

  // ============================================================
  // 私有方法
  // ============================================================

  /**
   * 啓動 MediaRecorder
   * @param {MediaStream} mediaStream
   */
  function _startMediaRecorder(mediaStream) {
    const mimeType = MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : 'audio/webm;codecs=opus';

    const options = MediaRecorder.isTypeSupported(mimeType)
      ? { mimeType: mimeType }
      : undefined;

    mediaRecorder = new MediaRecorder(mediaStream, options);
    audioChunks = [];

    mediaRecorder.ondataavailable = function (e) {
      if (e.data.size > 0) {
        audioChunks.push(e.data);
      }
    };

    mediaRecorder.onstop = function () {
      if (audioChunks.length === 0) {
        // 無數據，如果仍在錄音則重啓
        if (isRecording && stream) {
          _startMediaRecorder(stream);
        }
        return;
      }

      var audioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });

      if (hasSpoken && onAudioReady) {
        onAudioReady(audioBlob);
      }
      hasSpoken = false;

      // 如果仍在錄音，自動重啓
      if (isRecording && stream) {
        _startMediaRecorder(stream);
      }
    };

    mediaRecorder.start();
  }

  /**
   * 清理所有音頻資源
   */
  function _cleanup() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }

    if (silenceTimer !== null) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }

    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
      mediaRecorder = null;
    }

    if (audioContext && audioContext.state !== 'closed') {
      audioContext.close();
      audioContext = null;
      analyser = null;
    }

    if (stream) {
      stream.getTracks().forEach(function (track) {
        track.stop();
      });
      stream = null;
    }
  }

  /**
   * 實時音頻監控（60fps）
   */
  function _monitorAudio() {
    if (!analyser) return;

    var bufferLength = analyser.frequencyBinCount;
    var dataArray = new Uint8Array(bufferLength);

    function checkSilence() {
      if (!analyser) return;

      analyser.getByteTimeDomainData(dataArray);

      // 計算 RMS
      var sum = 0;
      for (var i = 0; i < bufferLength; i++) {
        var amplitude = (dataArray[i] / 128.0) - 1.0;
        sum += amplitude * amplitude;
      }
      var rms = Math.sqrt(sum / bufferLength);

      // ---- 校準階段 ----
      if (isCalibrating) {
        if (Date.now() - calibrationStartTime < 500) {
          calibrationFrames.push(rms);
        } else {
          // 校準完成：動態閾值 = avg * 5.0，最小 0.04
          var avg = calibrationFrames.length > 0
            ? calibrationFrames.reduce(function (a, b) { return a + b; }, 0) / calibrationFrames.length
            : 0.015;
          baselineNoise = Math.max(0.04, avg * 5.0);
          isCalibrating = false;
          _notifyStatus('active');
        }
        rafId = requestAnimationFrame(checkSilence);
        return;
      }

      // ---- 靜音檢測 ----
      if (rms > baselineNoise) {
        // 檢測到語音
        hasSpoken = true;
        if (silenceTimer !== null) {
          clearTimeout(silenceTimer);
          silenceTimer = null;
        }
      } else if (hasSpoken && silenceTimer === null) {
        // 語音結束後開始靜音計時
        silenceTimer = setTimeout(function () {
          // 靜音時間到，停止當前錄音片段（觸發 onstop → 發送翻譯 → 重啓）
          if (mediaRecorder && mediaRecorder.state === 'recording') {
            mediaRecorder.stop();
          }
          silenceTimer = null;
        }, pauseTime * 1000);
      }

      rafId = requestAnimationFrame(checkSilence);
    }

    checkSilence();
  }

  /**
   * 通知狀態變更
   * @param {string} status
   */
  function _notifyStatus(status) {
    if (onStatusChange) {
      onStatusChange(status);
    }
  }

  // ---- 公開 API ----
  return {
    start: start,
    stop: stop,
    setPauseTime: setPauseTime,
    isActive: isActive
  };
})();
