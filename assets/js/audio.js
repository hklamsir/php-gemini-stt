/**
 * audio.js — 语音录制、静音检测、动态噪音校准
 *
 * 使用 MediaRecorder + AudioContext + AnalyserNode 实现：
 * - 麦克风权限请求与录音
 * - RMS 音量实时分析（60fps）
 * - 动态噪音校准（启动后 500ms 采样）
 * - 静音检测 + 自动分段翻译触发
 */

const AudioModule = (function () {
  'use strict';

  // ---- 私有变量 ----

  /** @type {AudioContext|null} */
  let audioContext = null;

  /** @type {MediaRecorder|null} */
  let mediaRecorder = null;

  /** @type {AnalyserNode|null} */
  let analyser = null;

  /** @type {MediaStream|null} */
  let stream = null;

  /** @type {Blob[]} 当前录音片段的音频数据块 */
  let audioChunks = [];

  /** @type {number|null} 静音定时器 ID */
  let silenceTimer = null;

  /** @type {number|null} requestAnimationFrame ID */
  let rafId = null;

  /** @type {boolean} 当前是否处于录音状态 */
  let isRecording = false;

  /** @type {boolean} 当前片段中是否有语音活动 */
  let hasSpoken = false;

  // ---- 动态噪音校准 ----

  /** @type {number} 噪音基准阈值 */
  let baselineNoise = 0.015;

  /** @type {boolean} 是否正在校准中 */
  let isCalibrating = false;

  /** @type {number[]} 校准期间的 RMS 采样 */
  let calibrationFrames = [];

  /** @type {number} 校准开始时间戳 */
  let calibrationStartTime = 0;

  /** @type {number} 静音检测暂停时间（秒） */
  let pauseTime = 1.5;

  // ---- 回调函数 ----

  /** @type {function(Blob):void|null} 当音频片段就绪时的回调 */
  let onAudioReady = null;

  /** @type {function(string):void|null} 状态变更回调 */
  let onStatusChange = null;

  // ============================================================
  // 公开方法
  // ============================================================

  /**
   * 开始录音
   * @param {Object} options - 配置选项
   * @param {number} [options.pauseTime=1.5] - 静音暂停时间（秒）
   * @param {function(Blob):void} [options.onAudioReady] - 音频片段就绪回调
   * @param {function(string):void} [options.onStatusChange] - 状态变更回调 ('calibrating'|'active'|'idle'|'error')
   * @returns {Promise<void>}
   */
  async function start(options) {
    if (options) {
      pauseTime = options.pauseTime || 1.5;
      onAudioReady = options.onAudioReady || null;
      onStatusChange = options.onStatusChange || null;
    }

    try {
      // 请求麦克风权限
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      // 创建 AudioContext 和分析器
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioContext = new AudioCtx();
      const source = audioContext.createMediaStreamSource(stream);
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);

      // 开始噪音校准
      isCalibrating = true;
      calibrationFrames = [];
      calibrationStartTime = Date.now();
      _notifyStatus('calibrating');

      // 启动 MediaRecorder
      _startMediaRecorder(stream);

      isRecording = true;
      hasSpoken = false;

      // 开始音频监控
      _monitorAudio();
    } catch (err) {
      console.error('Error accessing microphone:', err);
      _notifyStatus('error');
      throw new Error('Could not access microphone. Please ensure permissions are granted.');
    }
  }

  /**
   * 停止录音，清理所有资源
   */
  function stop() {
    isRecording = false;
    _cleanup();
    _notifyStatus('idle');
  }

  /**
   * 设置静音暂停时间
   * @param {number} seconds
   */
  function setPauseTime(seconds) {
    pauseTime = seconds;
  }

  /**
   * 检查是否正在录音
   * @returns {boolean}
   */
  function isActive() {
    return isRecording;
  }

  // ============================================================
  // 私有方法
  // ============================================================

  /**
   * 启动 MediaRecorder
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
        // 无数据，如果仍在录音则重启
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

      // 如果仍在录音，自动重启
      if (isRecording && stream) {
        _startMediaRecorder(stream);
      }
    };

    mediaRecorder.start();
  }

  /**
   * 清理所有音频资源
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
   * 实时音频监控（60fps）
   */
  function _monitorAudio() {
    if (!analyser) return;

    var bufferLength = analyser.frequencyBinCount;
    var dataArray = new Uint8Array(bufferLength);

    function checkSilence() {
      if (!analyser) return;

      analyser.getByteTimeDomainData(dataArray);

      // 计算 RMS
      var sum = 0;
      for (var i = 0; i < bufferLength; i++) {
        var amplitude = (dataArray[i] / 128.0) - 1.0;
        sum += amplitude * amplitude;
      }
      var rms = Math.sqrt(sum / bufferLength);

      // ---- 校准阶段 ----
      if (isCalibrating) {
        if (Date.now() - calibrationStartTime < 500) {
          calibrationFrames.push(rms);
        } else {
          // 校准完成：动态阈值 = avg * 5.0，最小 0.04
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

      // ---- 静音检测 ----
      if (rms > baselineNoise) {
        // 检测到语音
        hasSpoken = true;
        if (silenceTimer !== null) {
          clearTimeout(silenceTimer);
          silenceTimer = null;
        }
      } else if (hasSpoken && silenceTimer === null) {
        // 语音结束后开始静音计时
        silenceTimer = setTimeout(function () {
          // 静音时间到，停止当前录音片段（触发 onstop → 发送翻译 → 重启）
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
   * 通知状态变更
   * @param {string} status
   */
  function _notifyStatus(status) {
    if (onStatusChange) {
      onStatusChange(status);
    }
  }

  // ---- 公开 API ----
  return {
    start: start,
    stop: stop,
    setPauseTime: setPauseTime,
    isActive: isActive
  };
})();
