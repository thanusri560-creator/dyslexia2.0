import { useState, useRef, useCallback, useEffect } from 'react';
import { AcousticTelemetry } from '../../types/index.ts';

export type RecordingState = 'IDLE' | 'RECORDING' | 'PAUSED' | 'RECORDED' | 'ERROR';

export interface UseAudioRecorderReturn {
  state: RecordingState;
  audioBlob: Blob | null;
  audioUrl: string | null;
  durationMs: number;
  audioLevel: number; // 0 to 100 volume meter
  telemetry: AcousticTelemetry | null;
  errorMessage: string | null;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<Blob | null>;
  getLatestTelemetry: () => AcousticTelemetry | null;
  cancelRecording: () => void;
  resetRecording: () => void;
}

interface TelemetryFrame {
  tMs: number;
  rms: number;
  peak: number;
  pitchHz: number | null;
}

/**
 * Lightweight autocorrelation pitch estimator for child speech (130 Hz – 460 Hz).
 */
function estimatePitchAutocorrelation(samples: Float32Array, sampleRate: number): number | null {
  const minLag = Math.floor(sampleRate / 460);
  const maxLag = Math.min(samples.length - 1, Math.floor(sampleRate / 130));
  if (maxLag <= minLag) return null;

  let energy = 0;
  for (let i = 0; i < samples.length; i++) {
    energy += samples[i] * samples[i];
  }
  if (energy < 1e-4) return null;

  let bestLag = -1;
  let bestCorr = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    const len = samples.length - lag;
    for (let i = 0; i < len; i++) {
      corr += samples[i] * samples[i + lag];
    }
    const normCorr = corr / energy;
    if (normCorr > bestCorr) {
      bestCorr = normCorr;
      bestLag = lag;
    }
  }

  if (bestCorr >= 0.42 && bestLag > 0) {
    return Math.round((sampleRate / bestLag) * 10) / 10;
  }
  return null;
}

function summarizeTelemetry(frames: TelemetryFrame[], totalDurationMs: number, sampleRate: number): AcousticTelemetry {
  if (frames.length === 0) {
    return {
      totalDurationMs,
      speechDurationMs: 0,
      pauseCount: 0,
      pauseDurationMs: 0,
      averagePauseDurationSeconds: 0,
      hesitationCount: 0,
      onsetLatencyMs: null,
      meanRmsDb: null,
      peakDb: null,
      noiseFloorDb: null,
      snrDb: null,
      estimatedPitchHz: null,
      voicedFrameRatio: 0,
      sampleRate
    };
  }

  // Adaptive noise floor from the quietest 15% of frames
  const sortedRms = frames.map(f => f.rms).sort((a, b) => a - b);
  const noiseFloor = Math.max(0.0015, sortedRms[Math.floor(sortedRms.length * 0.15)] || 0.002);
  const speechThreshold = Math.max(0.014, noiseFloor * 2.6);

  let speechDurationMs = 0;
  let pauseDurationMs = 0;
  let pauseCount = 0;
  let hesitationCount = 0;
  let onsetLatencyMs: number | null = null;
  let inSpeech = false;
  let silenceAccumMs = 0;
  let voicedCount = 0;
  let voicedRmsSum = 0;
  let maxPeak = 0;
  const pitches: number[] = [];

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const dt = i > 0 ? Math.min(200, Math.max(10, f.tMs - frames[i - 1].tMs)) : 50;
    if (f.peak > maxPeak) maxPeak = f.peak;

    if (f.rms >= speechThreshold) {
      if (onsetLatencyMs === null) {
        onsetLatencyMs = Math.round(f.tMs);
      }
      if (inSpeech && silenceAccumMs >= 300) {
        pauseCount++;
        pauseDurationMs += silenceAccumMs;
        if (silenceAccumMs >= 600) {
          hesitationCount++;
        }
      }
      inSpeech = true;
      silenceAccumMs = 0;
      speechDurationMs += dt;
      voicedCount++;
      voicedRmsSum += f.rms;
      if (f.pitchHz) pitches.push(f.pitchHz);
    } else if (inSpeech) {
      silenceAccumMs += dt;
    }
  }

  const meanRms = voicedCount > 0 ? voicedRmsSum / voicedCount : noiseFloor;
  const meanRmsDb = Math.round(20 * Math.log10(Math.max(1e-5, meanRms)) * 10) / 10;
  const noiseFloorDb = Math.round(20 * Math.log10(Math.max(1e-5, noiseFloor)) * 10) / 10;
  const peakDb = Math.round(20 * Math.log10(Math.max(1e-5, maxPeak)) * 10) / 10;
  const snrDb = Math.round((meanRmsDb - noiseFloorDb) * 10) / 10;

  let estimatedPitchHz: number | null = null;
  if (pitches.length > 0) {
    pitches.sort((a, b) => a - b);
    estimatedPitchHz = pitches[Math.floor(pitches.length / 2)]; // Median pitch is robust to outliers
  }

  return {
    totalDurationMs: Math.round(totalDurationMs),
    speechDurationMs: Math.round(Math.min(totalDurationMs, speechDurationMs)),
    pauseCount,
    pauseDurationMs: Math.round(pauseDurationMs),
    averagePauseDurationSeconds:
      pauseCount > 0 ? Math.round(((pauseDurationMs / 1000) / pauseCount) * 100) / 100 : 0,
    hesitationCount,
    onsetLatencyMs,
    meanRmsDb,
    peakDb,
    noiseFloorDb,
    snrDb,
    estimatedPitchHz,
    voicedFrameRatio: Math.round((voicedCount / frames.length) * 100) / 100,
    sampleRate
  };
}

export function useAudioRecorder(): UseAudioRecorderReturn {
  const [state, setState] = useState<RecordingState>('IDLE');
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [durationMs, setDurationMs] = useState<number>(0);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [telemetry, setTelemetry] = useState<AcousticTelemetry | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioBlobRef = useRef<Blob | null>(null);
  const telemetryRef = useRef<AcousticTelemetry | null>(null);
  const framesRef = useRef<TelemetryFrame[]>([]);
  const sampleRateRef = useRef<number>(48000);
  const chosenMimeRef = useRef<string>('audio/webm');
  const startTimeRef = useRef<number>(0);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const vadIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const isStartingRef = useRef<boolean>(false);

  const cleanupStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state === 'running') {
      audioContextRef.current.suspend().catch(() => {});
    }
    setAudioLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      cleanupStream();
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
    };
  }, [cleanupStream, audioUrl]);

  const startRecording = useCallback(async () => {
    if (isStartingRef.current) return;
    isStartingRef.current = true;

    try {
      cleanupStream();
      setErrorMessage(null);
      setAudioBlob(null);
      setTelemetry(null);
      audioBlobRef.current = null;
      telemetryRef.current = null;
      framesRef.current = [];
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      }
      setDurationMs(0);
      chunksRef.current = [];

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone media devices API is not supported in this browser environment.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: true
        }
      });
      streamRef.current = stream;

      // Web Audio real-time VAD + RMS + pitch analyzer
      try {
        let audioCtx = audioContextRef.current;
        if (!audioCtx || audioCtx.state === 'closed') {
          audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
          audioContextRef.current = audioCtx;
        } else if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        sampleRateRef.current = audioCtx.sampleRate || 48000;

        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 2048;
        analyserRef.current = analyser;

        const source = audioCtx.createMediaStreamSource(stream);
        source.connect(analyser);

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        const timeData = new Float32Array(analyser.fftSize);

        // Smooth visual volume meter via rAF
        const updateLevel = () => {
          if (analyserRef.current) {
            analyserRef.current.getByteFrequencyData(freqData);
            let sum = 0;
            for (let i = 0; i < freqData.length; i++) sum += freqData[i];
            const avg = sum / freqData.length;
            setAudioLevel(Math.min(100, Math.round((avg / 110) * 100)));
            animFrameRef.current = requestAnimationFrame(updateLevel);
          }
        };
        updateLevel();

        // Precise 50ms VAD & pitch telemetry sampling
        vadIntervalRef.current = setInterval(() => {
          if (!analyserRef.current || startTimeRef.current === 0) return;
          analyserRef.current.getFloatTimeDomainData(timeData);
          let sumSq = 0;
          let peak = 0;
          for (let i = 0; i < timeData.length; i++) {
            const v = timeData[i];
            const abs = Math.abs(v);
            if (abs > peak) peak = abs;
            sumSq += v * v;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          const pitchHz = rms >= 0.018 ? estimatePitchAutocorrelation(timeData, sampleRateRef.current) : null;
          framesRef.current.push({
            tMs: Date.now() - startTimeRef.current,
            rms,
            peak,
            pitchHz
          });
        }, 50);
      } catch (e) {
        console.warn('AudioContext telemetry not available:', e);
      }

      const mimeTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/wav'
      ];
      let selectedMime = '';
      for (const m of mimeTypes) {
        if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) {
          selectedMime = m;
          break;
        }
      }
      chosenMimeRef.current = selectedMime || 'audio/webm';

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, selectedMime ? { mimeType: selectedMime } : undefined);
      } catch {
        recorder = new MediaRecorder(stream);
      }
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstart = () => {
        setState('RECORDING');
        startTimeRef.current = Date.now();
        timerIntervalRef.current = setInterval(() => {
          setDurationMs(Date.now() - startTimeRef.current);
        }, 100);
      };

      recorder.onerror = (e) => {
        console.error('MediaRecorder error:', e);
        setState('ERROR');
        setErrorMessage('Recording device encountered an interruption.');
        cleanupStream();
      };

      try {
        recorder.start(250);
      } catch {
        recorder.start();
      }
    } catch (err: any) {
      console.error('Failed to access microphone or start recorder:', err);
      setState('ERROR');
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setErrorMessage('Microphone access was denied. Please allow microphone permissions in your browser address bar.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setErrorMessage('No microphone device was detected. Please connect an audio input device.');
      } else {
        setErrorMessage(err.message || 'Could not start audio recording. Please check microphone permissions.');
      }
      cleanupStream();
    } finally {
      isStartingRef.current = false;
    }
  }, [cleanupStream, audioUrl]);

  const stopRecording = useCallback((): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        cleanupStream();
        resolve(audioBlobRef.current || null);
        return;
      }

      let settled = false;
      const finalize = () => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);

        const finalDuration = Math.max(150, Date.now() - startTimeRef.current);
        setDurationMs(finalDuration);

        const summary = summarizeTelemetry(framesRef.current, finalDuration, sampleRateRef.current);
        telemetryRef.current = summary;
        setTelemetry(summary);

        const mime = recorder.mimeType || chosenMimeRef.current || 'audio/webm';
        const blob = chunksRef.current.length > 0 ? new Blob(chunksRef.current, { type: mime }) : audioBlobRef.current;
        if (blob) {
          setAudioBlob(blob);
          audioBlobRef.current = blob;
          const url = URL.createObjectURL(blob);
          setAudioUrl(url);
          setState('RECORDED');
        } else {
          setState('IDLE');
        }

        cleanupStream();
        resolve(blob || null);
      };

      const safetyTimer = setTimeout(finalize, 1500);
      recorder.onstop = finalize;

      try {
        if (recorder.state === 'recording') {
          recorder.requestData();
        }
      } catch {}

      try {
        recorder.stop();
      } catch (err) {
        console.error('Error stopping MediaRecorder:', err);
        finalize();
      }
    });
  }, [cleanupStream]);

  const getLatestTelemetry = useCallback(() => telemetryRef.current, []);

  const cancelRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    chunksRef.current = [];
    framesRef.current = [];
    audioBlobRef.current = null;
    telemetryRef.current = null;
    setAudioBlob(null);
    setTelemetry(null);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setState('IDLE');
    setDurationMs(0);
    cleanupStream();
  }, [cleanupStream, audioUrl]);

  const resetRecording = useCallback(() => {
    cancelRecording();
    setErrorMessage(null);
  }, [cancelRecording]);

  return {
    state,
    audioBlob,
    audioUrl,
    durationMs,
    audioLevel,
    telemetry,
    errorMessage,
    startRecording,
    stopRecording,
    getLatestTelemetry,
    cancelRecording,
    resetRecording
  };
}
