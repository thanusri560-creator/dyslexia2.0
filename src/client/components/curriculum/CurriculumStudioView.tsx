import React, { useState, useEffect } from 'react';
import { ApiClient } from '../../api/apiClient.ts';
import { TabKey } from '../common/Sidebar.tsx';
import { useIndianVoiceTTS } from '../../hooks/useIndianVoiceTTS.ts';
import {
  Sparkles,
  Save,
  CheckCircle2,
  Trash2,
  Plus,
  GraduationCap,
  Volume2,
  Square,
  AlertCircle,
  Wand2,
  RefreshCw
} from 'lucide-react';

interface CurriculumStudioViewProps {
  onNavigate?: (tab: TabKey, context?: any) => void;
}

const THEME_SUGGESTIONS = [
  'Everyday Nature & Animals',
  'School & Friendship',
  'Space & Planets',
  'Rainy Day Adventures',
  'Oceans & Islands'
];

// Preset Curriculum for 1st - 3rd class
const GRADE_PRESETS = {
  grade1: {
    label: '1st Grade (Early Phonics & Fluency)',
    words: ['cat', 'sun', 'hop', 'milk', 'play', 'jump', 'red', 'big'],
    pseudowords: ['bap', 'mip', 'sot', 'feg', 'nud', 'pim'],
    sentences: [
      'The quick dog can jump high.',
      'A little red bug is on the green leaf.',
      'We like to play ball in the warm sun.'
    ],
    paragraphs: [
      'Sunny and the Red Ball: Sunny is a cheerful yellow puppy. He loves to run fast on the soft green grass. One sunny morning, he found a shiny red ball near the tall oak tree. Sunny tapped the ball with his wet black nose. The ball rolled down the hill! Sunny wagged his tail happily and ran after it with joy.'
    ],
    synonyms: [
      { word: 'big', synonym: 'large' },
      { word: 'happy', synonym: 'glad' },
      { word: 'fast', synonym: 'quick' },
      { word: 'little', synonym: 'small' }
    ]
  },
  grade2: {
    label: '2nd Grade (Vocabulary & Story Fluency)',
    words: ['bright', 'friend', 'street', 'cloud', 'dragon', 'winter', 'silver', 'garden'],
    pseudowords: ['blop', 'fren', 'stib', 'drax', 'plim', 'snog'],
    sentences: [
      'The friendly brown horse drank cold water from the wooden trough.',
      'Two cheerful yellow birds sang a sweet melody high up in the maple tree.',
      'Oliver packed his backpack and walked along the quiet country road.'
    ],
    paragraphs: [
      'The Secret Forest Garden: Deep inside the whisper woods, Oliver discovered a hidden garden full of purple and golden flowers. A gentle stream bubbled peacefully over smooth white stones. Friendly hummingbirds fluttered among the sweet blossoms. Oliver sat on a mossy log and smiled as the warm morning sunshine danced through the tall branches.'
    ],
    synonyms: [
      { word: 'brave', synonym: 'courageous' },
      { word: 'start', synonym: 'begin' },
      { word: 'quiet', synonym: 'silent' },
      { word: 'neat', synonym: 'tidy' },
      { word: 'smart', synonym: 'clever' }
    ]
  },
  grade3: {
    label: '3rd Grade (Advanced Decoding & Comprehension)',
    words: ['adventure', 'treasure', 'lightning', 'whisper', 'wonderful', 'mysterious', 'journey', 'triumph'],
    pseudowords: ['glinter', 'bramlet', 'sponder', 'tramble', 'flisp', 'crindle'],
    sentences: [
      'A mysterious golden butterfly soared gracefully over the blooming lavender fields.',
      'The courageous explorers packed their lanterns and journeyed deep into the ancient cavern.',
      'A gentle sea breeze whispered across the rocky shoreline as the ships returned home.'
    ],
    paragraphs: [
      'The Island of the Flying Kites: High upon the breezy coastal cliffs of Windward Bay, students gathered for the annual kite festival. Clara had constructed an eagle kite with iridescent turquoise feathers painted on silk. As the gusty ocean breeze caught the wings, her kite soared triumphantly above the rolling whitecaps, dancing gracefully beside the seagulls in the morning light.'
    ],
    synonyms: [
      { word: 'ancient', synonym: 'old / antique' },
      { word: 'triumph', synonym: 'victory' },
      { word: 'generous', synonym: 'kind / giving' },
      { word: 'hazard', synonym: 'danger / risk' },
      { word: 'weary', synonym: 'tired / exhausted' }
    ]
  }
};

export const CurriculumStudioView: React.FC<CurriculumStudioViewProps> = ({ onNavigate }) => {
  const [selectedGrade, setSelectedGrade] = useState<'grade1' | 'grade2' | 'grade3'>('grade2');
  const [packMeta, setPackMeta] = useState<{ pack_id?: string; pack_code?: string; pack_version?: string }>({});
  const [words, setWords] = useState<string[]>(GRADE_PRESETS.grade2.words);
  const [pseudowords, setPseudowords] = useState<string[]>(GRADE_PRESETS.grade2.pseudowords);
  const [sentences, setSentences] = useState<string[]>(GRADE_PRESETS.grade2.sentences);
  const [paragraphs, setParagraphs] = useState<string[]>(GRADE_PRESETS.grade2.paragraphs);
  const [synonyms, setSynonyms] = useState<Array<{ word: string; synonym: string }>>(GRADE_PRESETS.grade2.synonyms);

  const [aiTheme, setAiTheme] = useState('Everyday Nature & Animals');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // New item inputs
  const [newWord, setNewWord] = useState('');
  const [newPseudoword, setNewPseudoword] = useState('');
  const [newSentence, setNewSentence] = useState('');
  const [newParagraph, setNewParagraph] = useState('');
  const [newSynWord, setNewSynWord] = useState('');
  const [newSynMatch, setNewSynMatch] = useState('');
  const tts = useIndianVoiceTTS();

  useEffect(() => {
    ApiClient.getAdminCurriculum()
      .then(res => {
        setPackMeta({
          pack_id: res.pack_id,
          pack_code: res.pack_code,
          pack_version: res.pack_version
        });
        if (res.sentences && res.sentences.length > 0) setSentences(res.sentences);
        if (res.words && res.words.length > 0) setWords(res.words);
        if (res.pseudowords && res.pseudowords.length > 0) setPseudowords(res.pseudowords);
        if (res.paragraphs && res.paragraphs.length > 0) setParagraphs(res.paragraphs);
        if (res.synonyms && res.synonyms.length > 0) setSynonyms(res.synonyms);
      })
      .catch(err => console.warn('Could not load existing curriculum:', err));
  }, []);

  const loadPreset = (grade: 'grade1' | 'grade2' | 'grade3') => {
    setSelectedGrade(grade);
    const p = GRADE_PRESETS[grade];
    setWords([...p.words]);
    setPseudowords([...p.pseudowords]);
    setSentences([...p.sentences]);
    setParagraphs([...p.paragraphs]);
    setSynonyms([...p.synonyms]);
    setSaveMessage(null);
    setErrorMessage(null);
  };

  const handleGenerateFreshCurriculum = async () => {
    setGenerating(true);
    setErrorMessage(null);
    setSaveMessage(null);
    try {
      const res = await ApiClient.generateDynamicCurriculum(selectedGrade, aiTheme.trim() || undefined);
      const c = res.curriculum;
      if (c.words?.length) setWords(c.words);
      if (c.pseudowords?.length) setPseudowords(c.pseudowords);
      if (c.sentences?.length) setSentences(c.sentences);
      if (c.paragraphs?.length) setParagraphs(c.paragraphs);
      if (c.synonyms?.length) setSynonyms(c.synonyms);
      setSaveMessage(`Generated fresh ${selectedGrade.replace('grade', 'Grade ')} stimulus set ("${res.theme}"). Review and click "Save & Activate Curriculum" to publish.`);
    } catch (err: any) {
      setErrorMessage(err.message || 'Could not generate AI curriculum. Ensure GEMINI_API_KEY is configured.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveCurriculum = async () => {
    setSaving(true);
    setSaveMessage(null);
    setErrorMessage(null);
    try {
      const res = await ApiClient.saveAdminCurriculum({
        pack_id: packMeta.pack_id,
        grade_level: selectedGrade,
        words,
        pseudowords,
        sentences,
        paragraphs,
        synonyms
      });
      setSaveMessage(res.message || 'Curriculum saved and activated for student tests! Existing historical responses remain safely preserved.');
      setTimeout(() => setSaveMessage(null), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save curriculum');
    } finally {
      setSaving(false);
    }
  };

  const addWord = () => {
    if (!newWord.trim()) return;
    setWords(prev => [...prev, newWord.trim().toLowerCase()]);
    setNewWord('');
  };

  const removeWord = (idx: number) => {
    setWords(prev => prev.filter((_, i) => i !== idx));
  };

  const addPseudoword = () => {
    if (!newPseudoword.trim()) return;
    setPseudowords(prev => [...prev, newPseudoword.trim().toLowerCase()]);
    setNewPseudoword('');
  };

  const removePseudoword = (idx: number) => {
    setPseudowords(prev => prev.filter((_, i) => i !== idx));
  };

  const addSentence = () => {
    if (!newSentence.trim()) return;
    setSentences(prev => [...prev, newSentence.trim()]);
    setNewSentence('');
  };

  const removeSentence = (idx: number) => {
    setSentences(prev => prev.filter((_, i) => i !== idx));
  };

  const addParagraph = () => {
    if (!newParagraph.trim()) return;
    setParagraphs(prev => [...prev, newParagraph.trim()]);
    setNewParagraph('');
  };

  const removeParagraph = (idx: number) => {
    setParagraphs(prev => prev.filter((_, i) => i !== idx));
  };

  const addSynonym = () => {
    if (!newSynWord.trim() || !newSynMatch.trim()) return;
    setSynonyms(prev => [...prev, { word: newSynWord.trim().toLowerCase(), synonym: newSynMatch.trim().toLowerCase() }]);
    setNewSynWord('');
    setNewSynMatch('');
  };

  const removeSynonym = (idx: number) => {
    setSynonyms(prev => prev.filter((_, i) => i !== idx));
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 text-xs font-bold uppercase tracking-wider mb-1">
            <GraduationCap className="w-4 h-4" />
            <span>Dynamic Curriculum Studio</span>
            {packMeta.pack_code && (
              <span className="font-mono text-[10px] px-2 py-0.5 bg-indigo-50 border border-indigo-200 rounded text-indigo-700">
                {packMeta.pack_code} v{packMeta.pack_version}
              </span>
            )}
          </div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Curriculum Setup: Words, Pseudowords, Sentences, Stories & Synonyms
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-3xl">
            Customize or dynamically generate grade-tailored reading stimuli for 1st–3rd grade assessments. Saving versions items non-destructively so prior student recordings stay linked.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('live-test')}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              Start Student Test
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveCurriculum}
            disabled={saving}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save & Activate Curriculum'}
          </button>
        </div>
      </div>

      {saveMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl text-xs font-bold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 bg-rose-50 border border-rose-300 rounded-xl text-xs font-bold text-rose-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-500 hover:text-rose-800 text-xs font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Dynamic AI Stimulus Generator + Grade Level Presets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
              Class Level Presets (Quick Load):
            </span>
            <span className="text-[11px] text-slate-500">
              Baseline research packs
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(['grade1', 'grade2', 'grade3'] as const).map((gradeKey) => {
              const isSelected = selectedGrade === gradeKey;
              const p = GRADE_PRESETS[gradeKey];
              return (
                <button
                  key={gradeKey}
                  type="button"
                  onClick={() => loadPreset(gradeKey)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-50 border-indigo-600 text-indigo-950 ring-2 ring-indigo-500/20 shadow-xs'
                      : 'bg-slate-50 hover:bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="font-bold text-xs">{p.label.split(' (')[0]}</div>
                  <div className="text-[10px] text-slate-500 mt-1">
                    {p.words.length}w • {p.pseudowords.length}pw • {p.sentences.length}s • {p.synonyms.length}syn
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-gradient-to-br from-indigo-950 to-slate-900 text-white p-5 rounded-2xl border border-indigo-800 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 uppercase tracking-wide">
              <Wand2 className="w-4 h-4" />
              <span>Dynamic AI Stimulus Generator</span>
            </div>
            <span className="text-[10px] text-indigo-300 font-mono">
              {selectedGrade.replace('grade', 'Grade ')}
            </span>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={aiTheme}
              onChange={(e) => setAiTheme(e.target.value)}
              placeholder="Topic/theme (e.g. Rainy Day Adventures)"
              className="flex-1 px-3 py-2 bg-slate-900/90 border border-indigo-700 rounded-lg text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <button
              type="button"
              onClick={handleGenerateFreshCurriculum}
              disabled={generating}
              className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-bold rounded-lg text-xs flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              {generating ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generate Fresh</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {THEME_SUGGESTIONS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setAiTheme(t)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                  aiTheme === t
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white/10 text-indigo-200 hover:bg-white/20'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Indian Accent Audio Read-Aloud Preview Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-indigo-50/80 border border-indigo-200 rounded-2xl text-xs">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold shrink-0 shadow-2xs">
            <Volume2 className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <span>Read-Aloud Audio Preview:</span>
              <span className="text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full text-[11px] font-bold">
                {tts.accent === 'en-IN' ? 'Indian Accent (en-IN)' : tts.accent}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Click the speaker icon next to any word, pseudoword, sentence, or story below to preview classroom read-aloud pronunciation.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {tts.isSpeaking && (
            <button
              type="button"
              onClick={tts.stop}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop Speaking</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (tts.isSpeaking) tts.stop();
              else tts.speak(sentences[0] || 'The quick dog can jump high.');
            }}
            className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Sample Sentence</span>
          </button>
        </div>
      </div>

      {/* 5 Feature Sections: Words, Pseudowords, Synonyms, Sentences, Paragraphs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Words Section (T03) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs">
                T03
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Word Reading List ({words.length})</h3>
                <span className="text-[11px] text-slate-500">Individual real English words</span>
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addWord()}
              placeholder="Type word (e.g. dragon) and press Enter..."
              className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              onClick={addWord}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>

          <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-1">
            {words.map((w, idx) => (
              <span
                key={`${w}-${idx}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
              >
                <span>{w}</span>
                <button
                  type="button"
                  onClick={() => tts.speak(w)}
                  className="text-indigo-600 hover:text-indigo-800 p-0.5 rounded cursor-pointer transition-colors"
                  title="Listen to word"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeWord(idx)}
                  className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                  title="Remove word"
                >
                  &times;
                </button>
              </span>
            ))}
          </div>
        </div>

        {/* 2. Pseudowords Section (T04) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center font-bold text-xs">
                T04
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Pseudoword Decoding ({pseudowords.length})</h3>
                <span className="text-[11px] text-slate-500">Pronounceable non-words for pure phonics decoding</span>
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newPseudoword}
              onChange={(e) => setNewPseudoword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addPseudoword()}
              placeholder="Type pseudoword (e.g. blop, fren) and press Enter..."
              className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-teal-500"
            />
            <button
              type="button"
              onClick={addPseudoword}
              className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>

          <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-1">
            {pseudowords.map((pw, idx) => (
              <span
                key={`${pw}-${idx}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 border border-teal-200 rounded-lg text-xs font-bold font-mono text-teal-900"
              >
                <span>{pw}</span>
                <button
                  type="button"
                  onClick={() => tts.speak(pw)}
                  className="text-teal-700 hover:text-teal-900 p-0.5 rounded cursor-pointer transition-colors"
                  title="Listen to pseudoword"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removePseudoword(idx)}
                  className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                  title="Remove pseudoword"
                >
                  &times;
                </button>
              </span>
            ))}
          </div>
        </div>

        {/* 3. Synonyms Section (T07) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-xs">
                T07
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Synonym Pairs ({synonyms.length})</h3>
                <span className="text-[11px] text-slate-500">Target words & acceptable synonyms (separate multiple with /)</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2">
            <input
              type="text"
              value={newSynWord}
              onChange={(e) => setNewSynWord(e.target.value)}
              placeholder="Word (e.g. quick)"
              className="col-span-2 px-3 py-1.5 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
            />
            <input
              type="text"
              value={newSynMatch}
              onChange={(e) => setNewSynMatch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addSynonym()}
              placeholder="Synonym (e.g. fast / rapid)"
              className="col-span-2 px-3 py-1.5 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              onClick={addSynonym}
              className="px-2 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold cursor-pointer flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {synonyms.map((syn, idx) => (
              <div
                key={`${syn.word}-${idx}`}
                className="flex items-center justify-between px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
              >
                <div>
                  <span className="font-bold text-purple-900">{syn.word}</span>
                  <span className="text-slate-400 mx-2">&rarr;</span>
                  <span className="font-mono text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-semibold">
                    {syn.synonym}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => removeSynonym(idx)}
                  className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                  title="Remove synonym"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* 4. Sentences Section (T05) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs">
                T05
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Sentences for Oral Fluency ({sentences.length})</h3>
                <span className="text-[11px] text-slate-500">Sentence reading items presented to child</span>
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newSentence}
              onChange={(e) => setNewSentence(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addSentence()}
              placeholder="Enter complete sentence..."
              className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              onClick={addSentence}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {sentences.map((st, idx) => (
              <div
                key={idx}
                className="flex items-start justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
              >
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="font-medium leading-relaxed">{st}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => tts.speak(st)}
                    className="p-1 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded cursor-pointer transition-colors"
                    title="Listen to sentence"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSentence(idx)}
                    className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                    title="Remove sentence"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 5. Paragraphs Section (T06) - Full Width */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-xs">
                T06
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Paragraph Stories ({paragraphs.length})</h3>
                <span className="text-[11px] text-slate-500">Continuous narrative text for connected oral reading & WPM analysis</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <textarea
              rows={3}
              value={newParagraph}
              onChange={(e) => setNewParagraph(e.target.value)}
              placeholder="Paste or type a grade-appropriate short story paragraph..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={addParagraph}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Story Paragraph
              </button>
            </div>
          </div>

          <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
            {paragraphs.map((p, idx) => (
              <div
                key={idx}
                className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 space-y-2 relative"
              >
                <div className="flex items-center justify-between text-slate-400 font-semibold text-[10px] uppercase">
                  <span>Story Paragraph #{idx + 1} • {p.trim().split(/\s+/).filter(Boolean).length} words</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => tts.speak(p)}
                      className="text-amber-700 hover:text-amber-900 bg-amber-100 hover:bg-amber-200 px-2 py-0.5 rounded flex items-center gap-1 text-[10px] font-bold cursor-pointer transition-colors"
                      title="Listen to story paragraph"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Listen</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeParagraph(idx)}
                      className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer"
                      title="Remove paragraph"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="leading-relaxed italic text-slate-700">{p}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
