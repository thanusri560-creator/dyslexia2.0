import { useState, useEffect, useRef, useCallback } from 'react';
import { ApiClient } from '../api/apiClient.ts';

export type TtsAccent = 'en-IN' | 'en-US' | 'en-GB';
export type TtsEngineMode = 'ai-preferred' | 'browser-only';

export interface UseIndianVoiceTTSReturn {
  accent: TtsAccent;
  setAccent: (accent: TtsAccent) => void;
  engineMode: TtsEngineMode;
  setEngineMode: (mode: TtsEngineMode) => void;
  isSpeaking: boolean;
  speakingText: string | null;
  activeSource: 'ai-gemini' | 'browser' | null;
  speak: (text: string, customAccent?: TtsAccent) => Promise<void>;
  stop: () => void;
  availableVoices: SpeechSynthesisVoice[];
  indianVoices: SpeechSynthesisVoice[];
  selectedVoice: SpeechSynthesisVoice | null;
  setSelectedVoice: (voice: SpeechSynthesisVoice | null) => void;
  speechRate: number;
  setSpeechRate: (rate: number) => void;
}

export function useIndianVoiceTTS(): UseIndianVoiceTTSReturn {
  const [accent, setAccentState] = useState<TtsAccent>(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = window.localStorage.getItem('dyslexia_tts_accent');
        if (saved === 'en-IN' || saved === 'en-US' || saved === 'en-GB') return saved;
      }
    } catch {
      // Ignore storage access errors in restricted iframes
    }
    return 'en-IN'; // Default to Indian accent
  });

  const [engineMode, setEngineModeState] = useState<TtsEngineMode>(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = window.localStorage.getItem('dyslexia_tts_engine');
        if (saved === 'ai-preferred' || saved === 'browser-only') return saved;
      }
    } catch {
      // Ignore storage access errors in restricted iframes
    }
    return 'ai-preferred'; // AI natural Indian voice preferred
  });

  const [speechRate, setSpeechRate] = useState<number>(0.88);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingText, setSpeakingText] = useState<string | null>(null);
  const [activeSource, setActiveSource] = useState<'ai-gemini' | 'browser' | null>(null);

  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [indianVoices, setIndianVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<SpeechSynthesisVoice | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const setAccent = (newAccent: TtsAccent) => {
    setAccentState(newAccent);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('dyslexia_tts_accent', newAccent);
      }
    } catch {
      // Ignore storage access errors
    }
  };

  const setEngineMode = (newMode: TtsEngineMode) => {
    setEngineModeState(newMode);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('dyslexia_tts_engine', newMode);
      }
    } catch {
      // Ignore storage access errors
    }
  };

  // Load and categorize voices from Web Speech API
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const updateVoices = () => {
      const allVoices = window.speechSynthesis.getVoices();
      setAvailableVoices(allVoices);

      // Filter for Indian English / Indic voices
      const ind = allVoices.filter(v => {
        const lang = (v.lang || '').toLowerCase().replace('_', '-');
        const name = (v.name || '').toLowerCase();
        return (
          lang === 'en-in' ||
          lang.startsWith('hi') ||
          name.includes('india') ||
          name.includes('indian') ||
          name.includes('neerja') ||
          name.includes('prabhat') ||
          name.includes('heera') ||
          name.includes('veena') ||
          name.includes('rishi') ||
          name.includes('sangeeta') ||
          name.includes('lekha')
        );
      });
      setIndianVoices(ind);

      if (ind.length > 0 && !selectedVoice) {
        setSelectedVoice(ind[0]);
      }
    };

    updateVoices();
    window.speechSynthesis.onvoiceschanged = updateVoices;

    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, []);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setSpeakingText(null);
    setActiveSource(null);
  }, []);

  const speakWithBrowser = useCallback((text: string, targetAccent: TtsAccent): Promise<void> => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setIsSpeaking(false);
        setSpeakingText(null);
        setActiveSource(null);
        resolve();
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = speechRate;
      utterance.pitch = 1.02;
      utterance.lang = targetAccent;

      // Select matching voice
      if (targetAccent === 'en-IN') {
        const matchingVoice = selectedVoice || indianVoices[0] || availableVoices.find(v => {
          const l = (v.lang || '').toLowerCase();
          const n = (v.name || '').toLowerCase();
          return l.includes('in') || n.includes('india') || n.includes('hindi');
        });
        if (matchingVoice) {
          utterance.voice = matchingVoice;
        }
      } else if (targetAccent === 'en-GB') {
        const gbVoice = availableVoices.find(v => (v.lang || '').toLowerCase().includes('gb'));
        if (gbVoice) utterance.voice = gbVoice;
      } else {
        const usVoice = availableVoices.find(v => (v.lang || '').toLowerCase().includes('us'));
        if (usVoice) utterance.voice = usVoice;
      }

      utterance.onend = () => {
        setIsSpeaking(false);
        setSpeakingText(null);
        setActiveSource(null);
        resolve();
      };

      utterance.onerror = (e) => {
        console.warn('Browser speech error:', e);
        setIsSpeaking(false);
        setSpeakingText(null);
        setActiveSource(null);
        resolve();
      };

      setActiveSource('browser');
      window.speechSynthesis.speak(utterance);
    });
  }, [availableVoices, indianVoices, selectedVoice, speechRate]);

  const speak = useCallback(async (text: string, customAccent?: TtsAccent) => {
    const cleanText = text.trim();
    if (!cleanText) return;

    // Cancel any previous speech
    stop();

    const targetAccent = customAccent || accent;
    setIsSpeaking(true);
    setSpeakingText(cleanText);

    // If AI preferred, try high-fidelity Gemini natural audio first
    if (engineMode === 'ai-preferred') {
      try {
        const res = await ApiClient.speakStimulus(cleanText, targetAccent, speechRate);
        if (res && res.audioDataUrl) {
          setActiveSource('ai-gemini');
          const audio = new Audio(res.audioDataUrl);
          audioRef.current = audio;

          audio.onended = () => {
            setIsSpeaking(false);
            setSpeakingText(null);
            setActiveSource(null);
            audioRef.current = null;
          };

          audio.onerror = async () => {
            console.warn('Gemini audio playback error, falling back to browser speech engine');
            await speakWithBrowser(cleanText, targetAccent);
          };

          await audio.play();
          return;
        }
      } catch (err) {
        console.warn('AI TTS endpoint unavailable or failed, falling back to browser voice:', err);
      }
    }

    // Fallback or explicit browser engine
    await speakWithBrowser(cleanText, targetAccent);
  }, [accent, engineMode, speechRate, speakWithBrowser, stop]);

  return {
    accent,
    setAccent,
    engineMode,
    setEngineMode,
    isSpeaking,
    speakingText,
    activeSource,
    speak,
    stop,
    availableVoices,
    indianVoices,
    selectedVoice,
    setSelectedVoice,
    speechRate,
    setSpeechRate
  };
}
