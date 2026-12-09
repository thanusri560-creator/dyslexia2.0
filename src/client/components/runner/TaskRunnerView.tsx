import React, { useState, useEffect, useRef } from 'react';
import { ApiClient } from '../../api/apiClient.ts';
import { useAudioRecorder } from '../../hooks/useAudioRecorder.ts';
import { useIndianVoiceTTS } from '../../hooks/useIndianVoiceTTS.ts';
import { ResearchSession, TaskDefinition, StimulusItem, TaskResponse, AudioAnalysis, NavigationContext, WordAlignment } from '../../../types/index.ts';
import { AudioPlayer } from '../common/AudioPlayer.tsx';
import { TabKey } from '../common/Sidebar.tsx';
import {
  Mic,
  Square,
  ArrowRight,
  CheckCircle,
  AlertCircle,
  SkipForward,
  LogOut,
  Maximize2,
  Minimize2,
  Volume2,
  Settings2,
  ChevronUp,
  ChevronDown,
  Sparkles,
  Award,
  Download,
  Eye,
  FileSpreadsheet
} from 'lucide-react';

interface SpeechRecognitionResultItem {
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultItem>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
}

interface BrowserSpeechWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionInstance;
  webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

interface TaskRunnerViewProps {
  sessionId: string;
  initialTaskCode?: string;
  onExit: () => void;
  onNavigate: (tab: TabKey, context?: NavigationContext) => void;
}

export const TaskRunnerView: React.FC<TaskRunnerViewProps> = ({ sessionId, initialTaskCode, onExit, onNavigate }) => {
  const [session, setSession] = useState<ResearchSession | null>(null);
  const [tasks, setTasks] = useState<TaskDefinition[]>([]);
  const [stimulusItems, setStimulusItems] = useState<StimulusItem[]>([]);
  const [responses, setResponses] = useState<TaskResponse[]>([]);
  const [currentTaskIndex, setCurrentTaskIndex] = useState(0);
  const [currentItemIndex, setCurrentItemIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Examiner Console toggle & state
  const [isConsoleOpen, setIsConsoleOpen] = useState(true);
  const [examinerNotes, setExaminerNotes] = useState('');
  const [textSize, setTextSize] = useState<'normal' | 'large' | 'huge'>('large');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tintColor, setTintColor] = useState<'dark' | 'cream' | 'mint' | 'yellow' | 'blue'>('dark');
  const [readingRulerActive, setReadingRulerActive] = useState(false);

  // Audio effects & text-to-speech for young 1-3rd class readers with Indian Accent support
  const tts = useIndianVoiceTTS();

  const speakText = (text: string) => {
    tts.speak(text);
  };

  const playChime = () => {
    try {
      const win = window as BrowserSpeechWindow;
      const AudioCtx = win.AudioContext || win.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.15); // E5
      osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.3); // G5
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch {
      // Ignore audio playback errors if browser blocks chime
    }
  };

  // Live Speech Recognition, Analysis Result & Certificate state
  const [liveTranscript, setLiveTranscript] = useState('');
  const [liveMatchScore, setLiveMatchScore] = useState<number | null>(null);
  const [latestAnalysis, setLatestAnalysis] = useState<AudioAnalysis | null>(null);
  const [showCertificate, setShowCertificate] = useState(false);
  const [certificateFluency, setCertificateFluency] = useState<{
    summary: {
      total_responses: number;
      tasks_completed_count: number;
      average_wpm: number;
      average_accuracy: number;
      total_pauses: number;
      overall_fluency_band: string;
    };
    tasks_summary: Array<{
      task_code: string;
      task_name: string;
      completed_count: number;
      avg_accuracy: number | null;
      avg_wpm: number | null;
    }>;
  } | null>(null);
  const speechRecRef = useRef<SpeechRecognitionInstance | null>(null);

  // Timing
  const presentationTimeRef = useRef<number>(Date.now());
  const [measuredLatency, setMeasuredLatency] = useState<number | null>(null);

  // Audio Recorder Hook with real Web Audio VAD telemetry
  const {
    state: recState,
    audioBlob,
    audioUrl,
    durationMs,
    audioLevel,
    telemetry,
    errorMessage: recError,
    startRecording,
    stopRecording,
    resetRecording,
    getLatestTelemetry
  } = useAudioRecorder();

  // Load Session Data
  const loadSessionData = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const res = await ApiClient.getSession(sessionId);
      setSession(res.session);
      setTasks(res.tasks);
      setStimulusItems(res.stimulusItems);
      setResponses(res.responses);

      // Jump directly to initial task if specified (e.g. T05 Sentence Reading)
      if (initialTaskCode && res.tasks && res.tasks.length > 0) {
        const foundIdx = res.tasks.findIndex((t) => t.task_code === initialTaskCode);
        if (foundIdx !== -1) {
          setCurrentTaskIndex(foundIdx);
          setCurrentItemIndex(0);
        }
      }

      // Ensure session is IN_PROGRESS if NOT_STARTED
      if (res.session.status === 'NOT_STARTED') {
        await ApiClient.updateSessionStatus(sessionId, 'IN_PROGRESS');
        setSession({ ...res.session, status: 'IN_PROGRESS' });
      }

      presentationTimeRef.current = Date.now();
    } catch (err: unknown) {
      console.error('Failed to load session for runner:', err);
      setLoadError(err instanceof Error ? err.message : 'Unable to load this assessment session.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessionData();
  }, [sessionId]);

  const currentTask = tasks[currentTaskIndex];
  const taskItems = stimulusItems.filter(it => it.task_id === currentTask?.id);
  const currentItem = taskItems[currentItemIndex];

  // Existing response for current item
  const existingResponse = responses.find(r => r.stimulus_item_id === currentItem?.id);

  const resolveTargetForItem = (item?: StimulusItem, taskCode?: string): string => {
    if (!item) return '';
    const exp = (item.expected_response || '').trim();
    const stim = (item.stimulus_content || '').trim();
    if (
      taskCode === 'T06' ||
      !exp ||
      /^continuous\s+oral\s+passage/i.test(exp) ||
      /^oral\s+production$/i.test(exp)
    ) {
      return stim || exp;
    }
    return exp;
  };

  const calculateMatch = (spoken: string, item?: StimulusItem, taskCode?: string): number => {
    const cleanSpoken = spoken.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
    const target = resolveTargetForItem(item, taskCode);
    if (!cleanSpoken || !target) return 0;

    // Synonym / multi-option tasks (T07)
    if (taskCode === 'T07' && /(\bor\b|\/|,)/i.test(target)) {
      const options = target
        .toLowerCase()
        .split(/\s+or\s+|\/|,/)
        .map(o => o.replace(/[^a-z0-9\s]/g, ' ').trim())
        .filter(Boolean);
      const spokenWords = cleanSpoken.split(/\s+/);
      const hit = options.some(opt => cleanSpoken === opt || spokenWords.includes(opt));
      return hit ? 100 : 0;
    }

    const spokenTokens = cleanSpoken.split(/\s+/).filter(Boolean);
    const targetTokens = target.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (targetTokens.length === 0) return 0;

    // Order-aware greedy window with Levenshtein tolerance (<= 1 edit for >=4 chars)
    const editDist = (a: string, b: string): number => {
      const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
      for (let i = 0; i <= a.length; i++) dp[i][0] = i;
      for (let j = 0; j <= b.length; j++) dp[0][j] = j;
      for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
          dp[i][j] = a[i - 1] === b[j - 1]
            ? dp[i - 1][j - 1]
            : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
        }
      }
      return dp[a.length][b.length];
    };

    const used = new Set<number>();
    let matched = 0;
    for (const t of targetTokens) {
      for (let j = 0; j < spokenTokens.length; j++) {
        if (used.has(j)) continue;
        const s = spokenTokens[j];
        const maxDist = t.length >= 6 ? 2 : t.length >= 4 ? 1 : 0;
        if (s === t || (maxDist > 0 && editDist(t, s) <= maxDist)) {
          used.add(j);
          matched++;
          break;
        }
      }
    }
    return Math.min(100, Math.round((matched / targetTokens.length) * 100));
  };

  // Reset presentation timestamp when item changes
  useEffect(() => {
    presentationTimeRef.current = Date.now();
    setMeasuredLatency(null);
    setLiveTranscript('');
    setLiveMatchScore(null);
    setLatestAnalysis(null);
    setUploadError(null);
    setSavedSuccess(false);
    resetRecording();
    setExaminerNotes(existingResponse?.notes || '');
  }, [currentTaskIndex, currentItemIndex]);

  // Handle Recording Trigger
  const handleStartRecording = async () => {
    if (measuredLatency === null) {
      const latency = Math.max(50, Date.now() - presentationTimeRef.current);
      setMeasuredLatency(latency);
    }
    setUploadError(null);
    setSavedSuccess(false);
    setLiveTranscript('');
    setLiveMatchScore(null);
    setLatestAnalysis(null);

    // Initialize browser speech recognition synced to selected accent
    try {
      const win = window as BrowserSpeechWindow;
      const SpeechRecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechRecognitionCtor) {
        const recognizer = new SpeechRecognitionCtor();
        recognizer.continuous = true;
        recognizer.interimResults = true;
        recognizer.lang = tts.accent || 'en-IN';
        recognizer.onresult = (event: SpeechRecognitionEventLike) => {
          let fullTranscript = '';
          for (let i = 0; i < event.results.length; i++) {
            fullTranscript += event.results[i][0].transcript + ' ';
          }
          const cleanTranscript = fullTranscript.trim();
          if (cleanTranscript) {
            setLiveTranscript(cleanTranscript);
            if (currentItem) {
              const score = calculateMatch(cleanTranscript, currentItem, currentTask?.task_code);
              setLiveMatchScore(score);
            }
          }
        };
        recognizer.start();
        speechRecRef.current = recognizer;
      }
    } catch {
      // Browser speech recognition optional
    }

    await startRecording();
  };

  const handleStopAndSave = async (): Promise<boolean> => {
    setUploading(true);
    setUploadError(null);

    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      speechRecRef.current = null;
    }

    try {
      let blob = await stopRecording();
      if (!blob && audioBlob) {
        blob = audioBlob;
      }
      const vadTelemetry = getLatestTelemetry();

      if (!blob || !currentItem || !session || !currentTask) {
        setUploading(false);
        return false;
      }

      const latency = measuredLatency || (Date.now() - presentationTimeRef.current);
      const finalDuration = Math.max(150, vadTelemetry?.totalDurationMs || durationMs || (Date.now() - presentationTimeRef.current));

      const formData = new FormData();
      formData.append('audio', blob, `${session.session_code}_${currentItem.item_code}.webm`);
      formData.append('session_id', session.id);
      formData.append('participant_id', session.participant_id);
      formData.append('task_id', currentTask.id);
      formData.append('stimulus_item_id', currentItem.id);
      formData.append('duration_ms', String(finalDuration));
      formData.append('response_latency_ms', String(latency));
      if (liveTranscript.trim()) {
        formData.append('raw_response', liveTranscript.trim());
      }
      if (liveMatchScore !== null) {
        formData.append('accuracy_score', String(liveMatchScore));
      }
      if (examinerNotes.trim()) {
        formData.append('notes', examinerNotes.trim());
      }
      if (vadTelemetry) {
        formData.append('acoustic_telemetry', JSON.stringify(vadTelemetry));
      }

      const res = await ApiClient.uploadRecording(formData);
      setSavedSuccess(true);
      if (res.analysis) {
        setLatestAnalysis(res.analysis);
        if (res.analysis.transcription) {
          setLiveTranscript(res.analysis.transcription);
        }
        if (typeof res.analysis.accuracy_percentage === 'number') {
          setLiveMatchScore(Math.round(res.analysis.accuracy_percentage));
        }
      }
      playChime();

      // Refresh responses list
      const updated = await ApiClient.getResponses({ session_id: session.id });
      setResponses(updated.responses);
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Upload failed. Raw audio preserved in memory — please retry.';
      setUploadError(message);
      return false;
    } finally {
      setUploading(false);
    }
  };

  const handleSkipItem = async () => {
    if (!currentItem || !session || !currentTask) return;
    try {
      setUploading(true);
      await ApiClient.saveResponse({
        session_id: session.id,
        participant_id: session.participant_id,
        task_id: currentTask.id,
        stimulus_item_id: currentItem.id,
        response_status: 'SKIPPED',
        notes: examinerNotes ? `[SKIPPED] ${examinerNotes}` : '[SKIPPED by examiner per protocol]'
      });

      const updated = await ApiClient.getResponses({ session_id: session.id });
      setResponses(updated.responses);
      handleNextItem();
    } catch (err: any) {
      setUploadError(err.message || 'Failed to record skip.');
    } finally {
      setUploading(false);
    }
  };

  const handleNextItem = async () => {
    // Automatically save previous audio if currently recording or recorded but unsaved
    if (recState === 'RECORDING' || (audioBlob && !savedSuccess)) {
      try {
        await handleStopAndSave();
      } catch (err) {
        console.warn('Auto-save on next item note:', err);
      }
    }

    if (currentItemIndex < taskItems.length - 1) {
      setCurrentItemIndex(prev => prev + 1);
    } else if (currentTaskIndex < tasks.length - 1) {
      // Advance to next task
      setCurrentTaskIndex(prev => prev + 1);
      setCurrentItemIndex(0);
    } else {
      // Completed all tasks in battery!
      handleCompleteSession();
    }
  };

  const handlePrevItem = async () => {
    if (recState === 'RECORDING' || (audioBlob && !savedSuccess)) {
      try {
        await handleStopAndSave();
      } catch (err) {
        console.warn('Auto-save on prev item note:', err);
      }
    }

    if (currentItemIndex > 0) {
      setCurrentItemIndex(prev => prev - 1);
    } else if (currentTaskIndex > 0) {
      const prevTask = tasks[currentTaskIndex - 1];
      const prevItems = stimulusItems.filter(it => it.task_id === prevTask?.id);
      setCurrentTaskIndex(prev => prev - 1);
      setCurrentItemIndex(Math.max(0, prevItems.length - 1));
    }
  };

  const handleSelectTask = async (idx: number) => {
    if (idx === currentTaskIndex) return;
    if (recState === 'RECORDING' || (audioBlob && !savedSuccess)) {
      try {
        await handleStopAndSave();
      } catch (err) {
        console.warn('Auto-save before task switch note:', err);
      }
    }
    setCurrentTaskIndex(idx);
    setCurrentItemIndex(0);
  };

  const handleCompleteSession = async () => {
    if (!session) return;
    try {
      await ApiClient.updateSessionStatus(session.id, 'COMPLETED', 'Session successfully administered and completed.');
    } catch (err: any) {
      console.warn('Session status update note:', err);
    }
    try {
      const fluency = await ApiClient.getSessionFluency(session.id);
      setCertificateFluency({
        summary: fluency.summary,
        tasks_summary: fluency.tasks_summary
      });
    } catch (err) {
      console.warn('Could not load session fluency summary:', err);
    }
    setShowCertificate(true);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white p-4">
        <div className="text-sm font-semibold animate-pulse text-indigo-300">
          Preparing standardized research tasks...
        </div>
      </div>
    );
  }

  if (loadError || !session || !currentTask) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white p-6">
        <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-2xl p-6 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
          <h3 className="text-lg font-bold">Could not open assessment stage</h3>
          <p className="text-xs text-slate-300">
            {loadError || 'No active tasks or session data were found for this assessment.'}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={loadSessionData}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={onExit}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Return to Portal
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Adaptive stimulus typography and card layout based on text length and task type
  const getStimulusStyles = (content?: string) => {
    if (!content) {
      return {
        fontClass: 'text-2xl font-bold text-center',
        cardClass: 'p-8 min-h-[240px]'
      };
    }
    const len = content.length;
    // Long connected story / passage (T06 or > 120 chars)
    if (len > 120) {
      const font = textSize === 'normal' 
        ? 'text-base md:text-lg leading-relaxed' 
        : textSize === 'large' 
        ? 'text-lg md:text-xl leading-loose' 
        : 'text-xl md:text-2xl leading-loose';
      return {
        fontClass: `${font} font-medium tracking-normal text-left max-w-3xl`,
        cardClass: 'p-6 md:p-8 max-h-[58vh] overflow-y-auto'
      };
    }
    // Graded complete sentence (T05 or > 30 chars)
    if (len > 30) {
      const font = textSize === 'normal' 
        ? 'text-xl md:text-2xl leading-relaxed' 
        : textSize === 'large' 
        ? 'text-2xl md:text-3xl leading-relaxed' 
        : 'text-3xl md:text-4xl leading-relaxed';
      return {
        fontClass: `${font} font-semibold tracking-wide text-center max-w-2xl`,
        cardClass: 'p-8 md:p-10 max-h-[58vh] overflow-y-auto'
      };
    }
    // Words, pseudowords, single letters, sounds (T01 - T04)
    const font = textSize === 'normal' 
      ? 'text-4xl md:text-5xl' 
      : textSize === 'large' 
      ? 'text-6xl md:text-7xl' 
      : 'text-7xl md:text-8xl';
    return {
      fontClass: `${font} font-bold tracking-wider text-center`,
      cardClass: 'p-10 md:p-14 min-h-[260px]'
    };
  };

  const getTintBgClass = (tint: typeof tintColor) => {
    switch (tint) {
      case 'cream':
        return 'bg-[#faf6ee] border-amber-300 text-slate-900 shadow-amber-900/10';
      case 'mint':
        return 'bg-[#edf7f1] border-emerald-300 text-slate-900 shadow-emerald-900/10';
      case 'yellow':
        return 'bg-[#fef9c3] border-yellow-300 text-slate-900 shadow-yellow-900/10';
      case 'blue':
        return 'bg-[#eff6ff] border-sky-300 text-slate-900 shadow-sky-900/10';
      default:
        return 'bg-slate-900 border-slate-700/80 text-white shadow-black/40';
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between select-none">
      {/* Top Bar for Child & Examiner */}
      <div className="px-6 py-3.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-mono bg-indigo-950 text-indigo-300 border border-indigo-700/50 px-2.5 py-1 rounded text-xs font-bold">
            {currentTask.task_code}
          </span>
          <span className="text-sm font-bold text-white tracking-wide">
            {currentTask.task_name}
          </span>
          <span className="text-xs text-slate-400">
            Item {currentItemIndex + 1} of {Math.max(1, taskItems.length)}
          </span>
          <span className="text-xs font-bold text-amber-300 bg-amber-950/60 border border-amber-500/40 px-3 py-1 rounded-full flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Reader: {session.student_name || session.participant_code}
          </span>
        </div>

        {/* Child-friendly Progress Dots */}
        <div className="hidden sm:flex items-center gap-1.5">
          {taskItems.map((_, i) => (
            <div
              key={i}
              className={`h-2 rounded-full transition-all ${
                i === currentItemIndex
                  ? 'w-6 bg-indigo-500'
                  : i < currentItemIndex
                  ? 'w-2 bg-emerald-500'
                  : 'w-2 bg-slate-700'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          {/* Reading Ruler Toggle for 1-3rd class children */}
          <button
            type="button"
            onClick={() => setReadingRulerActive(!readingRulerActive)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              readingRulerActive ? 'bg-amber-500 text-amber-950 font-bold' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
            title="Toggle dyslexia reading focus ruler"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Ruler</span>
          </button>

          {/* Color Tint Selector (Meares-Irlen Visual Stress Reduction) */}
          <div className="hidden lg:flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700 text-xs">
            <button
              type="button"
              onClick={() => setTintColor('dark')}
              className={`w-5 h-5 rounded-full bg-slate-900 border ${tintColor === 'dark' ? 'border-indigo-400 scale-110' : 'border-slate-600'}`}
              title="Dark Contrast"
            />
            <button
              type="button"
              onClick={() => setTintColor('cream')}
              className={`w-5 h-5 rounded-full bg-[#fffdf7] ml-1 border ${tintColor === 'cream' ? 'border-amber-500 scale-110' : 'border-slate-400'}`}
              title="Soft Cream Tint"
            />
            <button
              type="button"
              onClick={() => setTintColor('mint')}
              className={`w-5 h-5 rounded-full bg-[#e8f5e9] ml-1 border ${tintColor === 'mint' ? 'border-emerald-500 scale-110' : 'border-slate-400'}`}
              title="Pale Mint Tint"
            />
            <button
              type="button"
              onClick={() => setTintColor('yellow')}
              className={`w-5 h-5 rounded-full bg-[#fef9c3] ml-1 border ${tintColor === 'yellow' ? 'border-yellow-500 scale-110' : 'border-slate-400'}`}
              title="Soft Yellow Tint"
            />
          </div>

          {/* Text Size Control */}
          <div className="flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700 text-xs">
            <button
              type="button"
              onClick={() => setTextSize('normal')}
              className={`px-2 py-1 rounded cursor-pointer ${textSize === 'normal' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-white'}`}
            >
              A
            </button>
            <button
              type="button"
              onClick={() => setTextSize('large')}
              className={`px-2 py-1 rounded cursor-pointer ${textSize === 'large' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-white'}`}
            >
              A+
            </button>
            <button
              type="button"
              onClick={() => setTextSize('huge')}
              className={`px-2 py-1 rounded cursor-pointer ${textSize === 'huge' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-white'}`}
            >
              A++
            </button>
          </div>

          {/* Audio Voice & Indian Accent Selector */}
          <div className="flex items-center gap-1.5 bg-slate-800 rounded-lg px-2 py-1 border border-slate-700 text-xs">
            <Volume2 className="w-3.5 h-3.5 text-indigo-400" />
            <span className="text-[10px] font-semibold text-slate-400 hidden lg:inline">Accent:</span>
            <select
              aria-label="Select Read-Aloud Voice Accent"
              value={tts.accent}
              onChange={(e) => tts.setAccent(e.target.value as any)}
              className="bg-slate-900 border border-slate-700 text-amber-300 text-xs font-bold rounded px-1.5 py-0.5 focus:outline-none cursor-pointer"
            >
              <option value="en-IN">🇮🇳 Indian (en-IN)</option>
              <option value="en-US">🇺🇸 US English</option>
              <option value="en-GB">🇬🇧 British English</option>
            </select>
            {tts.isSpeaking && (
              <button
                type="button"
                onClick={tts.stop}
                className="p-1 bg-rose-900/60 hover:bg-rose-800 text-rose-300 rounded cursor-pointer animate-pulse flex items-center gap-1 text-[10px]"
                title="Stop audio playback"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>Stop</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            title="Toggle fullscreen presentation"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onExit}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer"
            title="Safe exit without data loss"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pause & Exit</span>
          </button>
        </div>
      </div>

      {/* 7 Standardized Tasks Direct Navigation Pill Bar */}
      <div className="bg-slate-900 border-b border-slate-800/90 px-6 py-2 flex items-center gap-2 overflow-x-auto text-xs scrollbar-none">
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0 mr-1 hidden sm:inline">
          Features:
        </span>
        {tasks.map((t, idx) => {
          const isCurrent = idx === currentTaskIndex;
          const count = stimulusItems.filter(it => it.task_id === t.id).length;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => handleSelectTask(idx)}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer text-xs ${
                isCurrent
                  ? 'bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-400/40'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
              }`}
            >
              <span className="opacity-75 font-mono text-[10px]">{t.task_code}</span>
              <span>{t.task_name}</span>
              {t.task_code === 'T05' && <span className="text-[10px] text-amber-300 font-bold">★</span>}
              <span className="text-[10px] px-1 rounded bg-black/30 text-slate-300 font-mono">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Center Presentation Stage (Distraction-Free Child Area) */}
      <main className="flex-1 flex flex-col items-center justify-start p-4 md:p-6 max-w-5xl mx-auto w-full text-center overflow-y-auto">
        {!currentItem ? (
          <div className="p-12 bg-slate-900 border-2 border-slate-800 rounded-3xl max-w-lg mx-auto text-center space-y-4 shadow-xl">
            <div className="text-4xl">📖</div>
            <h3 className="text-xl font-bold text-white">No items in {currentTask.task_name}</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              There are currently no items for this task in the active curriculum. Click any other feature button above to continue.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <button
                type="button"
                onClick={handleNextItem}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow cursor-pointer"
              >
                Go to Next Task &rarr;
              </button>
            </div>
          </div>
        ) : (() => {
          const stimStyles = getStimulusStyles(currentItem.stimulus_content);
          return (
          <>
            {/* Instruction Banner with Audio Read-Aloud */}
            <div className="mb-4 flex items-center justify-center gap-2 max-w-2xl w-full">
              <div className="px-6 py-2.5 bg-slate-900 border border-slate-800 rounded-full text-sm font-medium text-slate-300 shadow-sm flex-1 text-center">
                {currentItem.instruction}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (tts.isSpeaking) {
                    tts.stop();
                  } else {
                    speakText(`${currentItem.instruction}. ${currentItem.stimulus_content}`);
                  }
                }}
                className={`p-2.5 rounded-full transition-transform active:scale-95 cursor-pointer shadow-md shrink-0 ${
                  tts.isSpeaking ? 'bg-amber-500 text-slate-950 animate-pulse' : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                }`}
                title={`Listen to instruction and text in ${tts.accent === 'en-IN' ? 'Indian Accent (en-IN)' : tts.accent}`}
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>

            {/* Main Stimulus Card with Dyslexia Tint Support & Adaptive Container */}
            <div
              className={`w-full rounded-3xl ${stimStyles.cardClass} shadow-2xl flex flex-col items-center justify-center relative transition-all border-2 ${getTintBgClass(tintColor)}`}
            >
              {/* Dyslexia Reading Ruler Focus Overlay */}
              {readingRulerActive && (
                <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 h-14 bg-amber-400/20 border-y-2 border-amber-400/60 pointer-events-none rounded-lg backdrop-blur-2xs animate-pulse" />
              )}

              {/* Sentence Reading Feature Badge */}
              {currentTask.task_code === 'T05' && (
                <div className="mb-4 px-3.5 py-1 bg-emerald-950/80 border border-emerald-500/40 rounded-full text-[11px] font-bold text-emerald-300 flex items-center gap-1.5 z-10">
                  <span>✍️</span>
                  <span>Complete Sentence Reading (Class 1–3)</span>
                </div>
              )}
              {currentTask.task_code === 'T06' && (
                <div className="mb-3 px-3.5 py-1 bg-indigo-950/80 border border-indigo-500/40 rounded-full text-[11px] font-bold text-indigo-300 flex items-center gap-1.5 z-10">
                  <span>📖</span>
                  <span>Continuous Oral Story Passage</span>
                </div>
              )}

              {/* Stimulus Content with Smart Auto-fit Typography */}
              <div
                className={`font-sans relative z-10 ${stimStyles.fontClass} ${
                  tintColor !== 'dark' ? 'text-slate-900' : 'text-white'
                }`}
              >
                {currentItem.stimulus_content}
              </div>

              {/* Stimulus Read Aloud Helper with Instant Accent Switcher */}
              <div className="mt-5 flex flex-col items-center justify-center gap-2.5 z-10">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (tts.isSpeaking) {
                        tts.stop();
                      } else {
                        speakText(currentItem.stimulus_content);
                      }
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition-all active:scale-95 cursor-pointer shadow-md ${
                      tts.isSpeaking
                        ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold animate-pulse ring-2 ring-amber-300'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                    }`}
                    title={`Hear ${currentItem.stimulus_content} read aloud in ${tts.accent === 'en-IN' ? 'Indian Accent (en-IN)' : tts.accent === 'en-GB' ? 'British Accent' : 'US Accent'}`}
                  >
                    <Volume2 className={`w-3.5 h-3.5 ${tts.isSpeaking ? 'animate-bounce' : ''}`} />
                    <span>
                      {tts.isSpeaking
                        ? `Speaking in ${tts.accent === 'en-IN' ? 'Indian' : tts.accent === 'en-GB' ? 'UK' : 'US'} Accent... (Stop)`
                        : currentTask.task_code === 'T05'
                        ? `Listen to Sentence (${tts.accent === 'en-IN' ? '🇮🇳 Indian Accent' : tts.accent === 'en-GB' ? '🇬🇧 UK Accent' : '🇺🇸 US Accent'})`
                        : currentTask.task_code === 'T06'
                        ? `Listen to Passage (${tts.accent === 'en-IN' ? '🇮🇳 Indian Accent' : tts.accent === 'en-GB' ? '🇬🇧 UK Accent' : '🇺🇸 US Accent'})`
                        : currentTask.task_code === 'T01' || currentTask.task_code === 'T02'
                        ? `Listen to Sound / Letter (${tts.accent === 'en-IN' ? '🇮🇳 Indian Accent' : tts.accent === 'en-GB' ? '🇬🇧 UK Accent' : '🇺🇸 US Accent'})`
                        : `Listen to Word (${tts.accent === 'en-IN' ? '🇮🇳 Indian Accent' : tts.accent === 'en-GB' ? '🇬🇧 UK Accent' : '🇺🇸 US Accent'})`}
                    </span>
                  </button>

                  {/* Accent Quick-Switch Pills directly during the test */}
                  <div className="flex items-center gap-1 bg-slate-950/80 p-1 rounded-full border border-slate-700/80 shadow-xs">
                    <span className="text-[10px] text-slate-400 pl-2 pr-1 font-semibold hidden sm:inline">Accent:</span>
                    <button
                      type="button"
                      onClick={() => tts.setAccent('en-IN')}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                        tts.accent === 'en-IN'
                          ? 'bg-amber-400 text-slate-950 shadow-xs scale-105'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800'
                      }`}
                      title="Switch to Indian English Accent (Classroom-natural phonetics)"
                    >
                      <span>🇮🇳</span>
                      <span>Indian</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => tts.setAccent('en-US')}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer flex items-center gap-1 ${
                        tts.accent === 'en-US'
                          ? 'bg-amber-400 text-slate-950 font-bold shadow-xs scale-105'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800'
                      }`}
                      title="Switch to US English Accent"
                    >
                      <span>🇺🇸</span>
                      <span>US</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => tts.setAccent('en-GB')}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer flex items-center gap-1 ${
                        tts.accent === 'en-GB'
                          ? 'bg-amber-400 text-slate-950 font-bold shadow-xs scale-105'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800'
                      }`}
                      title="Switch to British English Accent"
                    >
                      <span>🇬🇧</span>
                      <span>UK</span>
                    </button>
                  </div>
                </div>

                {tts.activeSource && (
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Engine: {tts.activeSource === 'ai-gemini' ? 'Gemini AI Voice (Authentic Indian Cadence)' : 'SpeechSynthesis Web Voice'}</span>
                  </div>
                )}
              </div>

              {/* Passage Reading Sub-notice if T06 */}
              {currentTask.response_mode === 'spoken_continuous' && (
                <p className={`mt-4 text-xs font-semibold tracking-wide ${tintColor !== 'dark' ? 'text-indigo-800' : 'text-indigo-300'}`}>
                  Continuous Oral Reading Passage
                </p>
              )}

              {/* Live Recording State Overlay Indicator */}
              {recState === 'RECORDING' && (
                <div className="absolute bottom-4 flex items-center gap-3 bg-rose-950/80 border border-rose-500/50 px-4 py-2 rounded-full text-xs font-bold text-rose-300 animate-pulse">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                  <span>LISTENING... {(durationMs / 1000).toFixed(1)}s</span>

                  {/* Real-time volume visualizer */}
                  <div className="w-16 h-2 bg-rose-900/80 rounded-full overflow-hidden flex items-center">
                    <div
                      className="h-full bg-rose-400 transition-all duration-75"
                      style={{ width: `${Math.min(100, Math.max(10, audioLevel))}%` }}
                    />
                  </div>
                </div>
              )}

              {savedSuccess && recState !== 'RECORDING' && (
                <div className="absolute bottom-4 flex items-center gap-2 bg-emerald-950/80 border border-emerald-500/50 px-4 py-1.5 rounded-full text-xs font-bold text-emerald-300">
                  <CheckCircle className="w-4 h-4 text-emerald-400" />
                  <span>Audio Recorded Successfully</span>
                </div>
              )}
            </div>

            {/* Live Speech Recognition & Instant AI Speech Analysis Strip */}
            {(recState === 'RECORDING' || liveTranscript || latestAnalysis) && (
              <div className="mt-4 p-4 bg-slate-900/95 border border-indigo-500/50 rounded-2xl max-w-2xl w-full space-y-3 text-xs shadow-xl">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 overflow-hidden text-left">
                    <span className="text-xl shrink-0">🎙️</span>
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                        {latestAnalysis ? `Measured Speech Analysis (${latestAnalysis.ml_model_used || 'Acoustic Pipeline'})` : `Live Speech Preview (${tts.accent})`}
                      </span>
                      <span className="text-indigo-200 font-bold font-mono text-sm block truncate">
                        {latestAnalysis?.transcription || liveTranscript || 'Listening to student reading aloud...'}
                      </span>
                    </div>
                  </div>
                  {(latestAnalysis?.accuracy_percentage !== undefined || liveMatchScore !== null) && (
                    <span className={`px-3 py-1 rounded-full text-xs font-extrabold shrink-0 border ${
                      (latestAnalysis?.accuracy_percentage ?? liveMatchScore ?? 0) >= 75
                        ? 'bg-emerald-950 text-emerald-300 border-emerald-500/50'
                        : (latestAnalysis?.accuracy_percentage ?? liveMatchScore ?? 0) >= 45
                        ? 'bg-amber-950 text-amber-300 border-amber-500/50'
                        : 'bg-rose-950 text-rose-300 border-rose-500/50'
                    }`}>
                      {Math.round(latestAnalysis?.accuracy_percentage ?? liveMatchScore ?? 0)}% Accuracy
                    </span>
                  )}
                </div>

                {latestAnalysis && (
                  <>
                    <div className="grid grid-cols-4 gap-2 text-center pt-1 border-t border-slate-800">
                      <div className="bg-slate-950/70 rounded-lg py-1.5 px-2">
                        <span className="text-[10px] text-slate-400 block">Speed</span>
                        <span className="font-mono font-bold text-indigo-300">
                          {latestAnalysis.estimated_words_per_minute ?? 0} WPM
                        </span>
                      </div>
                      <div className="bg-slate-950/70 rounded-lg py-1.5 px-2">
                        <span className="text-[10px] text-slate-400 block">Pauses</span>
                        <span className="font-mono font-bold text-amber-300">
                          {latestAnalysis.pause_count ?? 0}
                        </span>
                      </div>
                      <div className="bg-slate-950/70 rounded-lg py-1.5 px-2">
                        <span className="text-[10px] text-slate-400 block">Words</span>
                        <span className="font-mono font-bold text-emerald-300">
                          {latestAnalysis.correct_words_count ?? 0}/{latestAnalysis.total_target_words ?? 0}
                        </span>
                      </div>
                      <div className="bg-slate-950/70 rounded-lg py-1.5 px-2">
                        <span className="text-[10px] text-slate-400 block">Fluency</span>
                        <span className="font-bold text-slate-200 truncate block">
                          {latestAnalysis.fluency_band || 'Measured'}
                        </span>
                      </div>
                    </div>

                    {(() => {
                      try {
                        const tokens: WordAlignment[] = latestAnalysis.detected_tokens_json
                          ? JSON.parse(latestAnalysis.detected_tokens_json)
                          : [];
                        if (!Array.isArray(tokens) || tokens.length === 0) return null;
                        return (
                          <div className="flex flex-wrap gap-1.5 justify-start pt-1">
                            {tokens.slice(0, 24).map((tok, idx) => (
                              <span
                                key={idx}
                                className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold border ${
                                  tok.status === 'correct'
                                    ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700/60'
                                    : tok.status === 'mispronounced' || tok.status === 'substituted'
                                    ? 'bg-amber-950/80 text-amber-300 border-amber-700/60'
                                    : tok.status === 'omitted'
                                    ? 'bg-rose-950/80 text-rose-300 border-rose-700/60 line-through'
                                    : 'bg-slate-800 text-slate-300 border-slate-700'
                                }`}
                                title={tok.spoken_word ? `Spoken: "${tok.spoken_word}"` : tok.status}
                              >
                                {tok.target_word || tok.spoken_word}
                              </span>
                            ))}
                          </div>
                        );
                      } catch {
                        return null;
                      }
                    })()}
                  </>
                )}
              </div>
            )}

            {/* Primary Child / Examiner Microphone & Navigation Buttons */}
            <div className="mt-8 flex items-center gap-4 flex-wrap justify-center">
              {/* Recording Action Button */}
              {recState !== 'RECORDING' ? (
                <button
                  type="button"
                  onClick={handleStartRecording}
                  disabled={uploading}
                  className="px-8 py-4 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-2xl shadow-lg transition-all transform active:scale-95 flex items-center gap-3 text-base cursor-pointer"
                >
                  <Mic className="w-6 h-6 text-white" />
                  <span>{savedSuccess ? 'Re-record Spoken Response' : 'Start Recording Response'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStopAndSave}
                  disabled={uploading}
                  className="px-8 py-4 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-2xl shadow-lg transition-all transform active:scale-95 flex items-center gap-3 text-base animate-pulse cursor-pointer"
                >
                  <Square className="w-5 h-5 fill-white" />
                  <span>Stop & Save Recording</span>
                </button>
              )}

              {/* Continue / Next Button */}
              <button
                type="button"
                onClick={handleNextItem}
                disabled={uploading}
                className="px-6 py-4 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-bold rounded-2xl border border-slate-700 shadow-md transition-all flex items-center gap-2 text-base cursor-pointer"
              >
                <span>{uploading ? 'Saving...' : 'Next Item'}</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>

            {/* Error notification */}
            {(uploadError || recError) && (
              <div className="mt-4 p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-xs text-rose-300 flex items-center gap-2 max-w-lg">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{uploadError || recError}</span>
              </div>
            )}
          </>
        );
      })()}
      </main>

      {/* Docked Researcher Console Drawer */}
      <div className="bg-slate-900 border-t border-slate-800 shadow-2xl transition-all">
        <div className="px-6 py-2.5 flex items-center justify-between border-b border-slate-800/80 text-xs text-slate-400">
          <button
            type="button"
            onClick={() => setIsConsoleOpen(!isConsoleOpen)}
            className="flex items-center gap-2 font-bold text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <Settings2 className="w-4 h-4 text-indigo-400" />
            <span>Examiner Observation Console</span>
            {isConsoleOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>

          <div className="flex items-center gap-4 text-[11px]">
            <span>Participant: <strong className="text-white font-mono">{session.participant_code}</strong></span>
            <span>Session: <strong className="text-white font-mono">{session.session_code}</strong></span>
            <span>Stimulus Pack: <strong className="text-white font-mono">v{session.stimulus_pack_version}</strong></span>
          </div>
        </div>

        {isConsoleOpen && (
          <div className="p-4 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
            {/* Column 1: Response Timing & Real Web Audio VAD Telemetry */}
            <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Measured Acoustic Telemetry
              </span>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Latency / Onset:</span>
                <span className="font-mono font-bold text-indigo-300">
                  {measuredLatency !== null ? `${measuredLatency} ms` : 'Standby'}
                  {telemetry?.onsetLatencyMs !== null && telemetry?.onsetLatencyMs !== undefined
                    ? ` (onset ${telemetry.onsetLatencyMs}ms)`
                    : ''}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Duration / Speech:</span>
                <span className="font-mono font-bold text-slate-200">
                  {durationMs > 0 ? `${(durationMs / 1000).toFixed(2)}s` : '0.00s'}
                  {telemetry ? ` (${(telemetry.speechDurationMs / 1000).toFixed(2)}s voiced)` : ''}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Pauses / SNR / Pitch:</span>
                <span className="font-mono text-emerald-400 font-semibold">
                  {telemetry
                    ? `${telemetry.pauseCount}p • ${telemetry.snrDb !== null ? `${telemetry.snrDb}dB` : '—'} • ${telemetry.estimatedPitchHz ? `${telemetry.estimatedPitchHz}Hz` : '—'}`
                    : 'Awaiting mic'}
                </span>
              </div>
            </div>

            {/* Column 2: Examiner Notes & Observations */}
            <div className="md:col-span-2 p-3 bg-slate-950/80 rounded-xl border border-slate-800 space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Examiner Field Notes (Behavioral Observations)
              </span>
              <input
                type="text"
                value={examinerNotes}
                onChange={(e) => setExaminerNotes(e.target.value)}
                placeholder="e.g. Self-corrected initial consonant; hesitant vocalization..."
                className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:ring-1 focus:ring-indigo-500"
              />
              <span className="text-[10px] text-slate-500">
                Notes are preserved with the research response and review record.
              </span>
            </div>

            {/* Column 3: Examiner Protocol Controls */}
            <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 flex flex-col justify-between gap-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Protocol Actions
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevItem}
                  disabled={currentTaskIndex === 0 && currentItemIndex === 0}
                  className="flex-1 py-1.5 px-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 rounded font-medium text-[11px] transition-colors cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={handleSkipItem}
                  className="flex-1 py-1.5 px-2 bg-amber-950/60 hover:bg-amber-900/80 text-amber-300 border border-amber-800/50 rounded font-medium text-[11px] transition-colors flex items-center justify-center gap-1 cursor-pointer"
                  title="Skip item per protocol"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Skip Item
                </button>
              </div>

              {audioUrl && (
                <div className="pt-1">
                  <AudioPlayer src={audioUrl} className="bg-slate-900 border-slate-800 py-1" />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Super Reader Completion Certificate Modal */}
      {showCertificate && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-gradient-to-b from-white via-indigo-50/50 to-white text-slate-900 max-w-xl w-full rounded-3xl p-8 border-4 border-amber-400 shadow-2xl space-y-6 text-center animate-fade-in relative overflow-hidden">
            {/* Decorative Ribbon */}
            <div className="absolute top-0 right-0 w-28 h-28 overflow-hidden pointer-events-none">
              <div className="bg-amber-400 text-amber-950 font-black text-[10px] uppercase tracking-wider py-1 text-center rotate-45 translate-x-7 translate-y-4 shadow-xs">
                Class 1–3
              </div>
            </div>

            <div className="flex justify-center">
              <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center border-2 border-amber-300 shadow-inner">
                <Award className="w-10 h-10 text-amber-600 animate-bounce" />
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-xs font-bold text-indigo-700 tracking-wider uppercase">
                Official Research Assessment Certificate
              </span>
              <h3 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Super Reader Award! 🌟
              </h3>
              <p className="text-xs text-slate-500">
                This certificate is proudly awarded for completing all 7 reading and literacy features:
              </p>
            </div>

            <div className="bg-indigo-950 text-white py-3.5 px-6 rounded-2xl shadow-sm">
              <span className="text-[11px] uppercase tracking-widest text-indigo-300 font-bold block">
                Reader Name
              </span>
              <span className="text-2xl font-black text-amber-300 font-sans tracking-wide">
                {session.student_name || session.participant_code}
              </span>
              <div className="text-xs text-indigo-200 mt-1">
                Participant Code: {session.participant_code} • Session: {session.session_code}
              </div>
            </div>

            {/* Dynamic Session Performance Summary */}
            <div className="bg-slate-100/80 rounded-xl p-3.5 text-left space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Recorded Tasks Summary ({certificateFluency?.summary.tasks_completed_count ?? 0}/{tasks.length} Tasks)
                </span>
                {certificateFluency && (
                  <span className="text-[11px] font-bold text-indigo-700 font-mono">
                    {certificateFluency.summary.average_accuracy}% Avg Acc • {certificateFluency.summary.average_wpm} WPM
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-700 font-medium">
                {tasks.map((t) => {
                  const summary = certificateFluency?.tasks_summary.find(ts => ts.task_code === t.task_code);
                  const done = Boolean(summary && summary.completed_count > 0);
                  return (
                    <div key={t.id} className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg ${done ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-200/60 text-slate-400'}`}>
                      <div className="flex items-center gap-1.5 truncate">
                        <CheckCircle className={`w-3.5 h-3.5 shrink-0 ${done ? 'text-emerald-600' : 'text-slate-400'}`} />
                        <span className="truncate">{t.task_code} {t.task_name}</span>
                      </div>
                      <span className="font-mono text-[10px] shrink-0">
                        {done ? `${summary!.avg_accuracy ?? '—'}%` : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 pt-1">
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() =>
                    ApiClient.downloadAuthenticatedFile(
                      ApiClient.getDatasetExportUrl('csv', { session_id: session.id }),
                      `session_${session.session_code}.csv`
                    ).catch(err => setUploadError(err.message))
                  }
                  className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer text-center"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Session CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowCertificate(false);
                    onExit();
                    onNavigate('history');
                  }}
                  className="flex-1 py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>View in Student History</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCertificate(false);
                    onExit();
                    onNavigate('live-test');
                  }}
                  className="flex-1 py-2.5 px-3 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  <span>Test Next Student</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowCertificate(false);
                    onExit();
                  }}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
