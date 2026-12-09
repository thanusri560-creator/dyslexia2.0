import React, { useState, useEffect } from 'react';
import { ApiClient } from '../../api/apiClient.ts';
import { Study, ChildDyslexiaVoiceFeatures } from '../../../types/index.ts';
import {
  Download,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  Layers,
  Database,
  Search,
  Sparkles,
  Activity,
  Mic,
  SlidersHorizontal,
  Table,
  RefreshCw,
  Info
} from 'lucide-react';

export const ExportsView: React.FC = () => {
  const [studies, setStudies] = useState<Study[]>([]);
  const [selectedStudyId, setSelectedStudyId] = useState('');
  const [selectedVerification, setSelectedVerification] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloadingFormat, setDownloadingFormat] = useState<'csv' | 'xlsx' | null>(null);
  const [downloadingChildCsv, setDownloadingChildCsv] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);

  // Child Voice Features State
  const [childFeatures, setChildFeatures] = useState<ChildDyslexiaVoiceFeatures[]>([]);
  const [childFeaturesLoading, setChildFeaturesLoading] = useState(true);
  const [childSearchTerm, setChildSearchTerm] = useState('');
  const [childGradeFilter, setChildGradeFilter] = useState('');
  const [childLabelFilter, setChildLabelFilter] = useState('');

  const loadChildFeatures = async (studyId?: string) => {
    setChildFeaturesLoading(true);
    try {
      const res = await ApiClient.getChildFeatures({ study_id: studyId || undefined });
      setChildFeatures(res.features);
    } catch (err) {
      console.error('Failed to load child voice features:', err);
    } finally {
      setChildFeaturesLoading(false);
    }
  };

  useEffect(() => {
    async function loadInitialData() {
      try {
        const res = await ApiClient.getStudies();
        setStudies(res.studies);
      } catch (err) {
        console.error('Failed to load studies for export:', err);
      } finally {
        setLoading(false);
      }
    }
    loadInitialData();
    loadChildFeatures();
  }, []);

  useEffect(() => {
    loadChildFeatures(selectedStudyId);
  }, [selectedStudyId]);

  const handleDownloadChildFeaturesCsv = async () => {
    setDownloadingChildCsv(true);
    setDownloadError(null);
    setDownloadSuccess(null);

    try {
      const url = ApiClient.getChildFeaturesCsvUrl({ study_id: selectedStudyId || undefined });
      const token = (ApiClient as any).getToken?.();
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      if (!res.ok) {
        let errMsg = `Export request failed with status ${res.status}`;
        try {
          const json = await res.json();
          if (json.message) errMsg = json.message;
        } catch {}
        throw new Error(errMsg);
      }

      const blob = await res.blob();
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      link.download = `child_dyslexia_voice_features_${timestamp}.csv`;
      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(objectUrl);
      document.body.removeChild(link);

      setDownloadSuccess('Successfully exported Child Voice Features CSV (24 Biomarkers)!');
      setTimeout(() => setDownloadSuccess(null), 5000);
    } catch (err: any) {
      console.error('Failed to download child features CSV:', err);
      setDownloadError(err.message || 'Failed to download child features CSV file.');
    } finally {
      setDownloadingChildCsv(false);
    }
  };

  const getExportUrl = (format: 'csv' | 'xlsx') => {
    const token = (ApiClient as any).getToken?.();
    const params = new URLSearchParams();
    if (selectedStudyId) params.append('study_id', selectedStudyId);
    if (selectedVerification) params.append('verification_status', selectedVerification);
    if (token) params.append('token', token);
    return `/api/export/${format}?${params.toString()}`;
  };

  const handleDownload = async (format: 'csv' | 'xlsx') => {
    setDownloadingFormat(format);
    setDownloadError(null);
    setDownloadSuccess(null);

    try {
      const url = getExportUrl(format);
      const token = (ApiClient as any).getToken?.();
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      if (!res.ok) {
        let errMsg = `Export request failed with status ${res.status}`;
        try {
          const json = await res.json();
          if (json.message) errMsg = json.message;
        } catch {}
        throw new Error(errMsg);
      }

      const blob = await res.blob();
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      link.download = `dyslexia_research_dataset_${timestamp}.${format}`;
      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(objectUrl);
      document.body.removeChild(link);

      setDownloadSuccess(`Successfully exported ${format.toUpperCase()} dataset!`);
      setTimeout(() => setDownloadSuccess(null), 4000);
    } catch (err: any) {
      console.error(`Export ${format} failed:`, err);
      setDownloadError(err.message || `Failed to export ${format.toUpperCase()} file.`);
    } finally {
      setDownloadingFormat(null);
    }
  };

  // Filter child features list
  const filteredChildFeatures = childFeatures.filter(cf => {
    if (childGradeFilter && cf.Grade !== childGradeFilter) return false;
    if (childLabelFilter && cf.Dyslexia_Label !== childLabelFilter) return false;
    if (childSearchTerm) {
      const term = childSearchTerm.toLowerCase();
      const matchCode = cf.Child_ID.toLowerCase().includes(term);
      const matchName = cf.student_name ? cf.student_name.toLowerCase().includes(term) : false;
      const matchGrade = cf.Grade.toLowerCase().includes(term);
      const matchLabel = cf.Dyslexia_Label.toLowerCase().includes(term);
      if (!matchCode && !matchName && !matchGrade && !matchLabel) return false;
    }
    return true;
  });

  // Calculate high-level summary metrics over available (non-null) biomarker values
  const meanOf = (values: Array<number | null>, decimals = 1): number | null => {
    const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
    if (valid.length === 0) return null;
    const factor = 10 ** decimals;
    return Math.round((valid.reduce((acc, v) => acc + v, 0) / valid.length) * factor) / factor;
  };

  const formatMetric = (value: number | null, suffix = ''): string =>
    value === null ? '—' : `${value}${suffix}`;

  const totalCount = childFeatures.length;
  const avgWordAcc = meanOf(childFeatures.map(c => c.Word_Accuracy), 1);
  const avgPseudoAcc = meanOf(childFeatures.map(c => c.Pseudoword_Accuracy), 1);
  const avgWpm = meanOf(childFeatures.map(c => c.Passage_WPM), 1);
  const avgPauseDur = meanOf(childFeatures.map(c => c.Average_Pause_Duration), 2);
  const highRiskCount = childFeatures.filter(c => c.Dyslexia_Label === 'High Risk').length;
  const modRiskCount = childFeatures.filter(c => c.Dyslexia_Label === 'Moderate Risk').length;
  const lowRiskCount = childFeatures.filter(c => c.Dyslexia_Label === 'Low Risk').length;

  const now = new Date().toISOString();

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Research Data Exports & Feature Extraction</h2>
        <p className="text-xs text-slate-500 mt-1">
          Export standardized child dyslexia voice features (24 biomarkers CSV) and raw trial observation workbooks.
        </p>
      </div>

      {/* Regulatory & Ethical Integrity Banner */}
      <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 flex items-start gap-3 text-xs text-emerald-950">
        <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold uppercase tracking-wider text-emerald-900">
            Standardized Voice Biomarker Extraction & Provenance:
          </span>
          <p className="mt-0.5 leading-relaxed">
            All 24 acoustic and reading features are extracted directly from spoken speech recordings across standardized literacy tasks 
            (Letter Naming, Letter Sounds, Word Reading, Pseudowords, Sentence Reading, Passage Reading, and Phonological Awareness). 
            Data files strictly protect participant privacy using coded research IDs.
          </p>
        </div>
      </div>

      {downloadSuccess && (
        <div className="p-3.5 bg-emerald-100 border border-emerald-300 rounded-xl text-xs font-bold text-emerald-900 flex items-center gap-2 animate-fade-in shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{downloadSuccess}</span>
        </div>
      )}

      {downloadError && (
        <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl text-xs font-bold text-rose-900 flex items-center gap-2 animate-fade-in shadow-xs">
          <span>⚠️</span>
          <span>{downloadError}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 1: PRIMARY FEATURE EXTRACTION - 24 BIOMARKERS CHILD DATASET CSV */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-2xl border-2 border-indigo-200 shadow-sm p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-indigo-100 text-indigo-800 text-[11px] font-bold rounded-full">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>Voice Feature Extraction Dataset</span>
            </div>
            <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Child Dyslexia Voice Features Dataset (24 Biomarkers CSV)
            </h3>
            <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
              Contains aggregated, voice-extracted reading metrics for every child across all 7 research tasks: 
              <span className="font-semibold text-slate-800"> Child_ID, Age, Grade, Word_Accuracy, Word_Reading_Time, Word_Substitution_Count, Word_Omission_Count, Pseudoword_Accuracy, Pseudoword_Reading_Time, Phoneme_Substitution_Count, Sentence_Accuracy, Sentence_Reading_Time, Sentence_Pause_Count, Passage_Accuracy, Passage_WPM, Passage_Pause_Count, Average_Pause_Duration, Passage_Repetition_Count, Passage_Self_Correction_Count, Phonological_Awareness_Score, Letter_Naming_Accuracy, Letter_Sound_Accuracy, Dyslexia_Assessment_Score, Dyslexia_Label</span>.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => loadChildFeatures(selectedStudyId)}
              disabled={childFeaturesLoading}
              className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center cursor-pointer"
              title="Refresh feature calculations"
            >
              <RefreshCw className={`w-4 h-4 ${childFeaturesLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleDownloadChildFeaturesCsv}
              disabled={downloadingChildCsv}
              className="px-5 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{downloadingChildCsv ? 'Extracting & Generating CSV...' : 'Download Child Features CSV (24 Columns)'}</span>
            </button>
          </div>
        </div>

        {/* Summary Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Assessed Children</div>
            <div className="text-xl font-extrabold text-slate-900 mt-0.5">{totalCount}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">Across all grades</div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Mean Word Accuracy</div>
            <div className="text-xl font-extrabold text-indigo-700 mt-0.5">{formatMetric(avgWordAcc, '%')}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">T03 Real Words</div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Mean Pseudoword</div>
            <div className="text-xl font-extrabold text-purple-700 mt-0.5">{formatMetric(avgPseudoAcc, '%')}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">T04 Nonword Decoding</div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Passage WPM</div>
            <div className="text-xl font-extrabold text-emerald-700 mt-0.5">{formatMetric(avgWpm)}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">Oral reading fluency</div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Avg Pause Duration</div>
            <div className="text-xl font-extrabold text-amber-700 mt-0.5">{formatMetric(avgPauseDur, 's')}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">Acoustic pauses</div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Risk Breakdown</div>
            <div className="flex items-center gap-1.5 mt-1 text-xs font-bold">
              <span className="text-rose-600" title="High Risk">{highRiskCount} High</span>
              <span className="text-slate-300">/</span>
              <span className="text-amber-600" title="Moderate Risk">{modRiskCount} Mod</span>
              <span className="text-slate-300">/</span>
              <span className="text-emerald-600" title="Low Risk">{lowRiskCount} Low</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Classified profiles</div>
          </div>
        </div>

        {/* Search & Filter Controls for Preview */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by Child ID, Student Name, Grade..."
              value={childSearchTerm}
              onChange={(e) => setChildSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={childGradeFilter}
              onChange={(e) => setChildGradeFilter(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:bg-white"
            >
              <option value="">All Grades</option>
              <option value="1st">1st Grade</option>
              <option value="2nd">2nd Grade</option>
              <option value="3rd">3rd Grade</option>
            </select>

            <select
              value={childLabelFilter}
              onChange={(e) => setChildLabelFilter(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:bg-white"
            >
              <option value="">All Risk Labels</option>
              <option value="Low Risk">Low Risk</option>
              <option value="Moderate Risk">Moderate Risk</option>
              <option value="High Risk">High Risk</option>
              <option value="Insufficient Data">Insufficient Data</option>
            </select>
          </div>
        </div>

        {/* Live Feature Table Preview */}
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
          <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <Table className="w-3.5 h-3.5 text-indigo-600" />
              <span>Extracted Features Table Preview ({filteredChildFeatures.length} children)</span>
            </span>
            <span className="text-[11px] text-slate-500 font-mono">
              24 Features Extracted from Voice • RFC 4180 Format
            </span>
          </div>

          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-slate-100 text-slate-700 uppercase font-bold text-[10px] tracking-wider sticky top-0 border-b border-slate-200 z-10">
                <tr>
                  <th className="py-2.5 px-3 bg-slate-100">Child_ID</th>
                  <th className="py-2.5 px-3 bg-slate-100">Student Name</th>
                  <th className="py-2.5 px-2 bg-slate-100 text-center">Age</th>
                  <th className="py-2.5 px-2 bg-slate-100 text-center">Grade</th>
                  {/* Word Reading */}
                  <th className="py-2.5 px-3 bg-indigo-50/70 text-indigo-900 border-l border-indigo-100 text-right">Word_Acc (%)</th>
                  <th className="py-2.5 px-3 bg-indigo-50/70 text-indigo-900 text-right">Word_Time (s)</th>
                  <th className="py-2.5 px-2 bg-indigo-50/70 text-indigo-900 text-center">Word_Sub</th>
                  <th className="py-2.5 px-2 bg-indigo-50/70 text-indigo-900 text-center">Word_Omit</th>
                  {/* Pseudowords */}
                  <th className="py-2.5 px-3 bg-purple-50/70 text-purple-900 border-l border-purple-100 text-right">Pseudo_Acc (%)</th>
                  <th className="py-2.5 px-3 bg-purple-50/70 text-purple-900 text-right">Pseudo_Time (s)</th>
                  <th className="py-2.5 px-2 bg-purple-50/70 text-purple-900 text-center">Phoneme_Sub</th>
                  {/* Sentence */}
                  <th className="py-2.5 px-3 bg-blue-50/70 text-blue-900 border-l border-blue-100 text-right">Sent_Acc (%)</th>
                  <th className="py-2.5 px-3 bg-blue-50/70 text-blue-900 text-right">Sent_Time (s)</th>
                  <th className="py-2.5 px-2 bg-blue-50/70 text-blue-900 text-center">Sent_Pauses</th>
                  {/* Passage */}
                  <th className="py-2.5 px-3 bg-emerald-50/70 text-emerald-900 border-l border-emerald-100 text-right">Pass_Acc (%)</th>
                  <th className="py-2.5 px-3 bg-emerald-50/70 text-emerald-900 text-right">Pass_WPM</th>
                  <th className="py-2.5 px-2 bg-emerald-50/70 text-emerald-900 text-center">Pass_Pauses</th>
                  <th className="py-2.5 px-3 bg-emerald-50/70 text-emerald-900 text-right">Avg_Pause (s)</th>
                  <th className="py-2.5 px-2 bg-emerald-50/70 text-emerald-900 text-center">Pass_Reps</th>
                  <th className="py-2.5 px-2 bg-emerald-50/70 text-emerald-900 text-center">Pass_Self_Corr</th>
                  {/* Phonological & Alphabetics */}
                  <th className="py-2.5 px-3 bg-amber-50/70 text-amber-900 border-l border-amber-100 text-right">Phono_Aware</th>
                  <th className="py-2.5 px-3 bg-amber-50/70 text-amber-900 text-right">Letter_Name</th>
                  <th className="py-2.5 px-3 bg-amber-50/70 text-amber-900 text-right">Letter_Sound</th>
                  {/* Dyslexia Assessment */}
                  <th className="py-2.5 px-3 bg-slate-200 text-slate-900 border-l border-slate-300 text-center">Assessment_Score</th>
                  <th className="py-2.5 px-3 bg-slate-200 text-slate-900 text-center">Dyslexia_Label</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {childFeaturesLoading ? (
                  <tr>
                    <td colSpan={25} className="py-8 text-center text-slate-400 font-sans">
                      Loading and analyzing child voice features...
                    </td>
                  </tr>
                ) : filteredChildFeatures.length === 0 ? (
                  <tr>
                    <td colSpan={25} className="py-8 text-center text-slate-400 font-sans">
                      No children match current search criteria.
                    </td>
                  </tr>
                ) : (
                  filteredChildFeatures.map((item) => (
                    <tr key={item.Child_ID} className="hover:bg-indigo-50/30 transition-colors">
                      <td className="py-2 px-3 font-bold text-slate-900">{item.Child_ID}</td>
                      <td className="py-2 px-3 font-sans text-slate-800">{item.student_name || '—'}</td>
                      <td className="py-2 px-2 text-center text-slate-600">{item.Age}</td>
                      <td className="py-2 px-2 text-center text-slate-600 font-semibold">{item.Grade}</td>

                      {/* Word Reading */}
                      <td className="py-2 px-3 text-right text-indigo-900 bg-indigo-50/20 font-semibold">{formatMetric(item.Word_Accuracy, '%')}</td>
                      <td className="py-2 px-3 text-right text-indigo-800 bg-indigo-50/20">{formatMetric(item.Word_Reading_Time, 's')}</td>
                      <td className="py-2 px-2 text-center text-indigo-700 bg-indigo-50/20">{formatMetric(item.Word_Substitution_Count)}</td>
                      <td className="py-2 px-2 text-center text-indigo-700 bg-indigo-50/20">{formatMetric(item.Word_Omission_Count)}</td>

                      {/* Pseudowords */}
                      <td className="py-2 px-3 text-right text-purple-900 bg-purple-50/20 font-semibold">{formatMetric(item.Pseudoword_Accuracy, '%')}</td>
                      <td className="py-2 px-3 text-right text-purple-800 bg-purple-50/20">{formatMetric(item.Pseudoword_Reading_Time, 's')}</td>
                      <td className="py-2 px-2 text-center text-purple-700 bg-purple-50/20 font-bold">{formatMetric(item.Phoneme_Substitution_Count)}</td>

                      {/* Sentence */}
                      <td className="py-2 px-3 text-right text-blue-900 bg-blue-50/20">{formatMetric(item.Sentence_Accuracy, '%')}</td>
                      <td className="py-2 px-3 text-right text-blue-800 bg-blue-50/20">{formatMetric(item.Sentence_Reading_Time, 's')}</td>
                      <td className="py-2 px-2 text-center text-blue-700 bg-blue-50/20">{formatMetric(item.Sentence_Pause_Count)}</td>

                      {/* Passage */}
                      <td className="py-2 px-3 text-right text-emerald-900 bg-emerald-50/20 font-semibold">{formatMetric(item.Passage_Accuracy, '%')}</td>
                      <td className="py-2 px-3 text-right text-emerald-800 bg-emerald-50/20 font-bold">{formatMetric(item.Passage_WPM)}</td>
                      <td className="py-2 px-2 text-center text-emerald-700 bg-emerald-50/20">{formatMetric(item.Passage_Pause_Count)}</td>
                      <td className="py-2 px-3 text-right text-emerald-800 bg-emerald-50/20">{formatMetric(item.Average_Pause_Duration, 's')}</td>
                      <td className="py-2 px-2 text-center text-emerald-700 bg-emerald-50/20">{formatMetric(item.Passage_Repetition_Count)}</td>
                      <td className="py-2 px-2 text-center text-emerald-700 bg-emerald-50/20">{formatMetric(item.Passage_Self_Correction_Count)}</td>

                      {/* Phonological & Alphabetics */}
                      <td className="py-2 px-3 text-right text-amber-900 bg-amber-50/20">{formatMetric(item.Phonological_Awareness_Score, '%')}</td>
                      <td className="py-2 px-3 text-right text-amber-900 bg-amber-50/20">{formatMetric(item.Letter_Naming_Accuracy, '%')}</td>
                      <td className="py-2 px-3 text-right text-amber-900 bg-amber-50/20">{formatMetric(item.Letter_Sound_Accuracy, '%')}</td>

                      {/* Dyslexia Assessment */}
                      <td className="py-2 px-3 text-center bg-slate-100 font-extrabold text-slate-900">
                        {formatMetric(item.Dyslexia_Assessment_Score)}
                      </td>
                      <td className="py-2 px-3 text-center bg-slate-100 font-sans">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            item.Dyslexia_Label === 'High Risk'
                              ? 'bg-rose-100 text-rose-800 border border-rose-300'
                              : item.Dyslexia_Label === 'Moderate Risk'
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : item.Dyslexia_Label === 'Low Risk'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : 'bg-slate-200 text-slate-700 border border-slate-300'
                          }`}
                        >
                          {item.Dyslexia_Label}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 2: RAW TRIAL DATASETS & EXCEL WORKBOOK EXPORTS */}
      {/* ========================================================================= */}
      <div>
        <h3 className="text-lg font-bold text-slate-900 tracking-tight">Full Trial Responses & Excel Codebooks</h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Download individual item-level observation records and complete research audit manifests.
        </p>
      </div>

      {/* Export Configurations & Download Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left: Filter Controls */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-600" />
            <span>Scope & Trial Filters</span>
          </h3>

          <div>
            <label htmlFor="export-study-select" className="block text-xs font-semibold text-slate-700 mb-1">
              Filter by Study
            </label>
            <select
              id="export-study-select"
              value={selectedStudyId}
              onChange={(e) => setSelectedStudyId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All Active Studies</option>
              {studies.map(s => (
                <option key={s.id} value={s.id}>{s.study_code} - {s.study_name}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="export-status-select" className="block text-xs font-semibold text-slate-700 mb-1">
              Verification Status
            </label>
            <select
              id="export-status-select"
              value={selectedVerification}
              onChange={(e) => setSelectedVerification(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All Verification States</option>
              <option value="RESEARCHER_VERIFIED">Researcher Verified Only</option>
              <option value="AUTO_ESTIMATED">Auto Estimated Only</option>
              <option value="REQUIRES_REVIEW">Requires Review Only</option>
            </select>
          </div>

          <div className="pt-2 text-[11px] text-slate-500">
            Applying filters dynamically scopes the raw trial export payload.
          </div>
        </div>

        {/* Middle: Raw Trial CSV Export Card */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center mb-3">
              <FileText className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Item-by-Item Trial CSV</h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Every stimulus presentation trial with latency (ms), speech recognition estimate, acoustic parameters, 
              and researcher verified answers.
            </p>

            <ul className="mt-4 space-y-1.5 text-xs text-slate-500">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Includes stimulus content & expected text</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Response latency (ms) & audio duration</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Raw SHA-256 recording references</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => handleDownload('csv')}
            disabled={downloadingFormat !== null}
            className="mt-6 w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer text-center"
          >
            <Download className="w-4 h-4" />
            <span>{downloadingFormat === 'csv' ? 'Generating CSV...' : 'Download Raw Trials CSV'}</span>
          </button>
        </div>

        {/* Right: XLSX Export Card */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Multi-Sheet Excel (.xlsx)</h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Complete research workbook containing formatted trial responses, full export manifest, study parameters, 
              and the T01–T07 task codebook.
            </p>

            <ul className="mt-4 space-y-1.5 text-xs text-slate-500">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Sheet 1: Research_Data</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Sheet 2: Export_Manifest</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Sheet 3: Tasks_Codebook</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => handleDownload('xlsx')}
            disabled={downloadingFormat !== null}
            className="mt-6 w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer text-center"
          >
            <Download className="w-4 h-4" />
            <span>{downloadingFormat === 'xlsx' ? 'Generating Excel...' : 'Download Excel Workbook (.xlsx)'}</span>
          </button>
        </div>
      </div>

      {/* Export Manifest Preview */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Database className="w-4 h-4 text-slate-600" />
          <span>Export Manifest & Audit Header Preview</span>
        </h3>

        <div className="p-4 bg-slate-900 text-slate-200 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed space-y-1">
          <div className="text-slate-500"># ============================================================</div>
          <div className="text-indigo-400 font-bold"># ENGLISH DYSLEXIA RESEARCH DATA COLLECTION PLATFORM EXPORT</div>
          <div># Timestamp: {now}</div>
          <div># Application Version: 1.0.0</div>
          <div># Database Schema Version: 1.0.0</div>
          <div># Active Stimulus Pack: PACK-DEV-001 (v1.0.0)</div>
          <div># Child Features Extracted: 24 Standardized Reading & Acoustic Biomarkers</div>
          <div># Study Filter: {selectedStudyId ? `Study ID: ${selectedStudyId}` : 'ALL STUDIES'}</div>
          <div># Verification Filter: {selectedVerification || 'ALL STATUSES'}</div>
          <div className="text-amber-400"># DISCLAIMER: RESEARCH USE ONLY. Not for clinical diagnosis or risk prediction.</div>
          <div className="text-slate-500"># ============================================================</div>
        </div>
      </div>
    </div>
  );
};

