import React, { useState, useEffect, useMemo } from 'react';
import { ApiClient } from '../../api/apiClient.ts';
import { Study, Participant, TaskDefinition } from '../../../types/index.ts';
import { TabKey } from '../common/Sidebar.tsx';
import { useIndianVoiceTTS } from '../../hooks/useIndianVoiceTTS.ts';
import {
  Sparkles,
  PlayCircle,
  ShieldCheck,
  ArrowRight,
  Volume2,
  Square,
  Search
} from 'lucide-react';

interface LiveStudentTestViewProps {
  onNavigate: (tab: TabKey, context?: any) => void;
}

const MASCOTS = [
  { id: 'owl', name: 'Oliver Owl', emoji: '🦉' },
  { id: 'fox', name: 'Felix Fox', emoji: '🦊' },
  { id: 'bear', name: 'Barnaby Bear', emoji: '🐻' },
  { id: 'lion', name: 'Leo Lion', emoji: '🦁' },
  { id: 'bunny', name: 'Bella Bunny', emoji: '🐰' },
  { id: 'dolphin', name: 'Daisy Dolphin', emoji: '🐬' }
];

const GRADE_DEFAULTS: Record<'1st' | '2nd' | '3rd', { age: string; room: string }> = {
  '1st': { age: '6', room: 'Room 1-A' },
  '2nd': { age: '7', room: 'Room 2-A' },
  '3rd': { age: '8', room: 'Room 3-A' }
};

export const LiveStudentTestView: React.FC<LiveStudentTestViewProps> = ({ onNavigate }) => {
  const [studies, setStudies] = useState<Study[]>([]);
  const [tasks, setTasks] = useState<TaskDefinition[]>([]);
  const [taskItemCounts, setTaskItemCounts] = useState<Record<string, number>>({});
  const [selectedStudyId, setSelectedStudyId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [grade, setGrade] = useState<'1st' | '2nd' | '3rd'>('2nd');
  const [className, setClassName] = useState('Room 2-A');
  const [age, setAge] = useState('7');
  const [ageTouched, setAgeTouched] = useState(false);
  const [roomTouched, setRoomTouched] = useState(false);
  const [gender, setGender] = useState<'F' | 'M' | 'O' | 'U'>('U');
  const [selectedInitialTask, setSelectedInitialTask] = useState<string>('ALL');
  const [selectedMascot, setSelectedMascot] = useState('owl');
  const [confirmConsent, setConfirmConsent] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [existingStudents, setExistingStudents] = useState<Participant[]>([]);
  const tts = useIndianVoiceTTS();

  useEffect(() => {
    async function loadData() {
      try {
        const [resStudies, resParts, resTasks, resCurr] = await Promise.all([
          ApiClient.getStudies(),
          ApiClient.getParticipants(),
          ApiClient.getTasks(),
          ApiClient.getAdminCurriculum().catch(() => null)
        ]);
        setStudies(resStudies.studies);
        setExistingStudents(resParts.participants);
        setTasks(resTasks.tasks || []);
        if (resCurr?.task_item_counts) {
          setTaskItemCounts(resCurr.task_item_counts);
        }
        if (resStudies.studies.length > 0) {
          const activeStudy = resStudies.studies.find(s => s.status === 'ACTIVE') || resStudies.studies[0];
          setSelectedStudyId(activeStudy.id);
        }
      } catch (err) {
        console.error('Failed to load studies for student test:', err);
      }
    }
    loadData();
  }, []);

  const handleGradeChange = (nextGrade: '1st' | '2nd' | '3rd') => {
    setGrade(nextGrade);
    if (!ageTouched) setAge(GRADE_DEFAULTS[nextGrade].age);
    if (!roomTouched) setClassName(GRADE_DEFAULTS[nextGrade].room);
  };

  const filteredStudents = useMemo(() => {
    const q = (studentSearch || studentName).trim().toLowerCase();
    const studyFiltered = selectedStudyId
      ? existingStudents.filter(p => p.study_id === selectedStudyId)
      : existingStudents;
    if (!q) return studyFiltered.slice(0, 12);
    return studyFiltered.filter(p =>
      (p.student_name || '').toLowerCase().includes(q) ||
      p.participant_code.toLowerCase().includes(q) ||
      (p.grade || '').toLowerCase().includes(q)
    ).slice(0, 12);
  }, [existingStudents, selectedStudyId, studentSearch, studentName]);

  const totalActiveItems = useMemo(
    () => Object.values(taskItemCounts).reduce((sum, n) => sum + n, 0),
    [taskItemCounts]
  );

  const handleStartTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) {
      setError('Please enter the student\'s name to begin.');
      return;
    }
    if (!confirmConsent) {
      setError('Please confirm that institutional ethics and parental consent have been verified.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const studyId = selectedStudyId || studies[0]?.id;
      if (!studyId) throw new Error('No active study found.');

      const trimmedName = studentName.trim();
      const lowerName = trimmedName.toLowerCase();
      let participant = existingStudents.find(
        p =>
          p.study_id === studyId &&
          (p.student_name?.toLowerCase() === lowerName ||
            p.participant_code.toLowerCase() === lowerName)
      );

      if (!participant) {
        const parsedAge = parseInt(age, 10);
        const safeAge = Number.isFinite(parsedAge) && parsedAge >= 4 && parsedAge <= 16
          ? parsedAge
          : parseInt(GRADE_DEFAULTS[grade].age, 10);
        const safeRoom = className.trim() || GRADE_DEFAULTS[grade].room;
        const code = `S${Date.now().toString().slice(-4)}`;
        const resPart = await ApiClient.createParticipant({
          study_id: studyId,
          student_name: trimmedName,
          participant_code: code,
          age: safeAge,
          grade,
          class_name: safeRoom,
          gender,
          confirm_authorization: true
        });
        participant = resPart.participant;
      }

      const sessionCode = `TEST-${participant.participant_code}-${new Date().toISOString().slice(5, 10).replace('-', '')}-${Date.now().toString().slice(-4)}`;
      const resSession = await ApiClient.createSession({
        study_id: participant.study_id,
        participant_id: participant.id,
        session_code: sessionCode,
        notes: `Live student test administration for ${studentName} (Mascot: ${selectedMascot}).`,
        confirm_authorization: true
      });

      onNavigate('tasks', {
        launchSessionId: resSession.session.id,
        initialTaskCode: selectedInitialTask !== 'ALL' ? selectedInitialTask : undefined
      });
    } catch (err: any) {
      console.error('Failed to launch live test:', err);
      setError(err.message || 'Failed to start student test.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectExisting = (p: Participant) => {
    setStudentName(p.student_name || p.participant_code);
    if (p.grade === '1st' || p.grade === '2nd' || p.grade === '3rd') {
      setGrade(p.grade);
    }
    setClassName(p.class_name || GRADE_DEFAULTS[grade].room);
    setAge(String(p.age || GRADE_DEFAULTS[grade].age));
    setGender((p.gender as any) || 'U');
    setAgeTouched(true);
    setRoomTouched(true);
  };

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-8">
      {/* Title */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-50 border border-indigo-200 rounded-full text-xs font-bold text-indigo-700">
          <Sparkles className="w-4 h-4 text-indigo-600" />
          <span>Live Student Reading Assessment</span>
        </div>
        <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
          Start Student Live Reading Test
        </h2>
        <p className="text-xs text-slate-600 max-w-xl mx-auto">
          Enter the student&apos;s details to administer all {tasks.length || 7} active reading and phonological tasks ({totalActiveItems || 'standardized'} live items) with Web Audio acoustic capture and AI speech analysis.
        </p>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
        {/* Banner with mascot */}
        <div className="bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-700 text-white p-6 sm:p-8 flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-bold tracking-wider uppercase text-indigo-200">
              Grade 1–3 Elementary Literacy Session
            </span>
            <h3 className="text-xl font-bold">Welcome Young Reader!</h3>
            <p className="text-xs text-indigo-100">
              Choose a reading companion mascot and enter student information to begin.
            </p>
          </div>

          <div className="text-5xl bg-white/10 p-3 rounded-2xl backdrop-blur-xs">
            {MASCOTS.find(m => m.id === selectedMascot)?.emoji}
          </div>
        </div>

        <form onSubmit={handleStartTest} className="p-6 sm:p-8 space-y-6">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold">
              {error}
            </div>
          )}

          {/* Study selector if multiple studies exist */}
          {studies.length > 1 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Active Research Study
              </label>
              <select
                value={selectedStudyId}
                onChange={(e) => setSelectedStudyId(e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-xs bg-white font-semibold focus:ring-2 focus:ring-indigo-500"
              >
                {studies.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.study_code} — {s.study_name} ({s.status})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Student Name */}
          <div>
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide mb-1.5">
              Student Full Name *
            </label>
            <input
              type="text"
              required
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="e.g. Aarav Sharma, Emma Davis, Liam Chen..."
              className="w-full px-4 py-3 border-2 border-slate-300 rounded-xl text-base font-semibold focus:border-indigo-600 focus:outline-none transition-colors"
            />
          </div>

          {/* Searchable Quick Select Existing Student */}
          {existingStudents.length > 0 && (
            <div className="space-y-2 p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-500 uppercase">
                  Quick-Select Registered Student ({existingStudents.length} total):
                </span>
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Filter students..."
                    className="w-full pl-8 pr-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {filteredStudents.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectExisting(p)}
                    className={`px-2.5 py-1 border rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      studentName.trim().toLowerCase() === (p.student_name || '').toLowerCase()
                        ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                        : 'bg-white hover:bg-indigo-50 hover:text-indigo-700 border-slate-200 text-slate-700'
                    }`}
                  >
                    {p.student_name || p.participant_code} ({p.grade || 'N/A'})
                  </button>
                ))}
                {filteredStudents.length === 0 && (
                  <span className="text-[11px] text-slate-400 italic">
                    No matching registered student — a new participant profile will be created on start.
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Grade, Classroom, Age, Gender */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Class / Grade Level
              </label>
              <select
                value={grade}
                onChange={(e) => handleGradeChange(e.target.value as '1st' | '2nd' | '3rd')}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm bg-white font-semibold focus:ring-2 focus:ring-indigo-500"
              >
                <option value="1st">1st Grade</option>
                <option value="2nd">2nd Grade</option>
                <option value="3rd">3rd Grade</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Classroom
              </label>
              <input
                type="text"
                required
                value={className}
                onChange={(e) => {
                  setClassName(e.target.value);
                  setRoomTouched(true);
                }}
                placeholder="e.g. Room 2-A"
                className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Age (Years)
              </label>
              <input
                type="number"
                min={5}
                max={12}
                value={age}
                onChange={(e) => {
                  setAge(e.target.value);
                  setAgeTouched(true);
                }}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as any)}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="U">Unspecified</option>
                <option value="F">Female</option>
                <option value="M">Male</option>
                <option value="O">Other</option>
              </select>
            </div>
          </div>

          {/* Dynamic Target Assessment Task Focus */}
          <div>
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide mb-1.5 flex items-center justify-between">
              <span>Target Reading Task / Starting Feature:</span>
              <span className="text-[11px] text-indigo-600 font-semibold normal-case">
                Live counts from active curriculum
              </span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setSelectedInitialTask('ALL')}
                className={`p-2.5 rounded-xl border text-left text-xs font-bold transition-all cursor-pointer ${
                  selectedInitialTask === 'ALL'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs ring-2 ring-indigo-400/30'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <span className="block opacity-75 font-mono text-[10px]">
                  ALL ({totalActiveItems || '—'} items)
                </span>
                <span className="truncate block">Full {tasks.length || 7}-Task Battery</span>
              </button>

              {tasks.map(t => {
                const isSelected = selectedInitialTask === t.task_code;
                const count = taskItemCounts[t.task_code];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedInitialTask(t.task_code)}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs ring-2 ring-indigo-400/30'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    <span className="block opacity-75 font-mono text-[10px]">
                      {t.task_code} {count !== undefined ? `• ${count} items` : ''}
                    </span>
                    <span className="truncate block">{t.task_name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mascot Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">
              Choose a Reading Companion Mascot:
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {MASCOTS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMascot(m.id)}
                  className={`p-3 rounded-2xl border text-center transition-all cursor-pointer ${
                    selectedMascot === m.id
                      ? 'bg-indigo-50 border-indigo-600 ring-2 ring-indigo-500/20 shadow-xs'
                      : 'bg-slate-50 border-slate-200 hover:bg-white'
                  }`}
                >
                  <div className="text-3xl">{m.emoji}</div>
                  <div className="text-[11px] font-bold text-slate-800 mt-1 truncate">{m.name}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Read-Aloud Voice Accent Preference */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-indigo-600" />
                <span>Read-Aloud & Speech Recognition Accent:</span>
              </label>
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                {tts.accent === 'en-IN' ? 'Indian English (en-IN)' : tts.accent}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {([
                { code: 'en-IN', flag: '🇮🇳', title: 'Indian Accent', sub: 'Natural Indian classroom cadence' },
                { code: 'en-US', flag: '🇺🇸', title: 'US Accent', sub: 'American English pronunciation' },
                { code: 'en-GB', flag: '🇬🇧', title: 'British Accent', sub: 'UK English pronunciation' }
              ] as const).map(opt => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => tts.setAccent(opt.code)}
                  className={`p-2.5 rounded-xl border text-left text-xs font-bold transition-all cursor-pointer ${
                    tts.accent === opt.code
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs ring-2 ring-indigo-400/30'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-base">{opt.flag}</span>
                    <span>{opt.title}</span>
                  </div>
                  <span className="block opacity-75 text-[10px] font-normal mt-0.5">{opt.sub}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs">
              <span className="text-[11px] text-slate-500">
                Both TTS read-aloud and live Web Speech recognition adapt automatically to the chosen accent.
              </span>
              <button
                type="button"
                onClick={() => {
                  if (tts.isSpeaking) tts.stop();
                  else tts.speak('The brave lion and playful fox read stories under the banyan tree.');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-2xs ${
                  tts.isSpeaking
                    ? 'bg-amber-500 text-slate-950 animate-pulse'
                    : 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                }`}
              >
                {tts.isSpeaking ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop Sample</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Test Voice Sample</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Ethics Protocol Gate */}
          <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs text-emerald-900">
              <label className="flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmConsent}
                  onChange={(e) => setConfirmConsent(e.target.checked)}
                  className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Confirm Institutional Ethics & Parental Research Consent</span>
              </label>
              <p className="text-emerald-800 text-[11px] pl-5 leading-relaxed">
                Examiner confirms that signed institutional authorization is verified for this test administration.
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold">
              {error}
            </div>
          )}

          {/* Start Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-2xl font-bold text-base shadow-lg transition-all transform active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
          >
            <PlayCircle className="w-6 h-6" />
            <span>{loading ? 'Setting up Live Test...' : `Begin Test for ${studentName || 'Student'}!`}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
};
