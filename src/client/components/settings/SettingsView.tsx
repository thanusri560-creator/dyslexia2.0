import React, { useState, useEffect } from 'react';
import { ApiClient } from '../../api/apiClient.ts';
import { AuditLog } from '../../../types/index.ts';
import { useIndianVoiceTTS } from '../../hooks/useIndianVoiceTTS.ts';
import {
  Settings,
  History,
  ShieldCheck,
  HardDrive,
  FileCode,
  Info,
  Server,
  RefreshCw,
  Lock,
  Volume2,
  Square,
  Sparkles
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const tts = useIndianVoiceTTS();

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const res = await ApiClient.getAuditLogs(50);
      setLogs(res.logs);
    } catch (err) {
      console.error('Failed to load audit logs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Application Settings & Research Audit</h2>
        <p className="text-xs text-slate-500 mt-1">
          System provenance tracking, versioning reproducibility, and database backup architectures.
        </p>
      </div>

      {/* System Versioning & Configuration Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <Server className="w-4 h-4 text-indigo-600" />
            <span>Platform Core</span>
          </div>
          <div className="text-lg font-bold text-slate-900">v1.0.0 (Production)</div>
          <p className="text-[11px] text-slate-500">
            Node.js / Express / React / Vite Full-Stack Engine
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <HardDrive className="w-4 h-4 text-emerald-600" />
            <span>Database Schema</span>
          </div>
          <div className="text-lg font-bold text-emerald-800">SQLite v1.0.0</div>
          <p className="text-[11px] text-slate-500">
            ACID Persistent Store at <code>/data/research.sqlite</code>
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <FileCode className="w-4 h-4 text-indigo-600" />
            <span>Active Stimulus Pack</span>
          </div>
          <div className="text-lg font-bold text-slate-900">PACK-DEV-001 (v1.0.0)</div>
          <p className="text-[11px] text-slate-500">
            Development Battery (Tasks T01 - T07)
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <span>Analysis Engine</span>
          </div>
          <div className="text-lg font-bold text-blue-800">RESEARCH_DEV_V1</div>
          <p className="text-[11px] text-slate-500">
            Non-destructive acoustic feature extractor
          </p>
        </div>
      </div>

      {/* Child Audio Read-Aloud & Indian Voice Accent Configuration */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-indigo-600" />
              <span>Standardized Child Read-Aloud Audio & Accent Configuration</span>
            </h3>
            <p className="text-xs text-slate-500">
              Configure the voice and accent used when young students click 'Listen' to hear sentences, words, and stories before reading.
            </p>
          </div>
          <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200/80">
            {tts.accent === 'en-IN' ? '🇮🇳 Indian Accent (en-IN)' : tts.accent} Active
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Accent Selection */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <label className="text-xs font-bold text-slate-800 block">Preferred Speech Accent:</label>
            <div className="space-y-2">
              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer p-2 rounded-lg hover:bg-slate-100">
                <input
                  type="radio"
                  name="settings-accent"
                  value="en-IN"
                  checked={tts.accent === 'en-IN'}
                  onChange={() => tts.setAccent('en-IN')}
                  className="text-indigo-600 focus:ring-indigo-500"
                />
                <span>🇮🇳 Indian Accent (en-IN)</span>
                <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-bold ml-auto">Default</span>
              </label>

              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer p-2 rounded-lg hover:bg-slate-100">
                <input
                  type="radio"
                  name="settings-accent"
                  value="en-US"
                  checked={tts.accent === 'en-US'}
                  onChange={() => tts.setAccent('en-US')}
                  className="text-indigo-600 focus:ring-indigo-500"
                />
                <span>🇺🇸 US Accent (en-US)</span>
              </label>

              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer p-2 rounded-lg hover:bg-slate-100">
                <input
                  type="radio"
                  name="settings-accent"
                  value="en-GB"
                  checked={tts.accent === 'en-GB'}
                  onChange={() => tts.setAccent('en-GB')}
                  className="text-indigo-600 focus:ring-indigo-500"
                />
                <span>🇬🇧 British Accent (en-GB)</span>
              </label>
            </div>
          </div>

          {/* Engine Mode */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <label className="text-xs font-bold text-slate-800 block">Speech Synthesis Engine:</label>
            <div className="space-y-2">
              <label className="flex items-start gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer p-2 rounded-lg hover:bg-slate-100">
                <input
                  type="radio"
                  name="settings-engine"
                  value="ai-preferred"
                  checked={tts.engineMode === 'ai-preferred'}
                  onChange={() => tts.setEngineMode('ai-preferred')}
                  className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                />
                <div>
                  <div className="font-bold">AI Natural Teacher Voice</div>
                  <div className="text-[11px] text-slate-500 font-normal">Gemini 3.8 Flash-Lite TTS high-fidelity studio voice</div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer p-2 rounded-lg hover:bg-slate-100">
                <input
                  type="radio"
                  name="settings-engine"
                  value="browser-only"
                  checked={tts.engineMode === 'browser-only'}
                  onChange={() => tts.setEngineMode('browser-only')}
                  className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                />
                <div>
                  <div className="font-bold">Device Speech Engine</div>
                  <div className="text-[11px] text-slate-500 font-normal">Standard Web Speech API (offline compatible)</div>
                </div>
              </label>
            </div>
          </div>

          {/* Live Audio Test Bench */}
          <div className="p-4 bg-indigo-50/70 rounded-xl border border-indigo-200 space-y-3">
            <label className="text-xs font-bold text-indigo-950 block">Sample Audio Player (Test Indian Accent):</label>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => tts.speak('The brave puppy ran across the green field.')}
                className="w-full px-3 py-2 bg-white hover:bg-indigo-100 text-indigo-900 border border-indigo-200 rounded-lg text-xs font-bold text-left flex items-center justify-between transition-colors cursor-pointer shadow-2xs"
              >
                <span>🔊 Test Sentence (Indian Accent)</span>
                <span className="text-[10px] text-slate-500">Sentence</span>
              </button>

              <button
                type="button"
                onClick={() => tts.speak('butterfly')}
                className="w-full px-3 py-2 bg-white hover:bg-indigo-100 text-indigo-900 border border-indigo-200 rounded-lg text-xs font-bold text-left flex items-center justify-between transition-colors cursor-pointer shadow-2xs"
              >
                <span>🔊 Test Word: 'butterfly'</span>
                <span className="text-[10px] text-slate-500">Single Word</span>
              </button>

              {tts.isSpeaking && (
                <button
                  type="button"
                  onClick={tts.stop}
                  className="w-full px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 animate-pulse cursor-pointer shadow-xs"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop Speaking</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Backup and Data Safety Strategy Card */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-slate-600" />
          <span>Research Data Safety & Backup Strategy (Section 32)</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600 leading-relaxed">
          <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
            <span className="font-bold text-slate-800 block">1. Database Backup & Snapshots</span>
            <p>
              The relational SQLite database file is located at <code>data/research.sqlite</code>. 
              Atomic snapshot backups can be scheduled using standard file copying or SQLite <code>.backup</code> commands without interrupting read operations.
            </p>
            <div className="p-2 bg-slate-900 text-emerald-400 font-mono text-[11px] rounded">
              cp data/research.sqlite backups/research_$(date +%Y%m%d_%H%M%S).sqlite
            </div>
          </div>

          <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
            <span className="font-bold text-slate-800 block">2. Audio Vault Storage</span>
            <p>
              Raw child vocal recordings are stored in structured paths under <code>data/audio/&lt;study&gt;/&lt;participant&gt;/&lt;session&gt;/</code>.
              Every file is validated with a SHA-256 cryptographic checksum stored in the database.
            </p>
            <div className="p-2 bg-slate-900 text-emerald-400 font-mono text-[11px] rounded">
              rsync -avz data/audio/ /remote/secure/audio_vault/
            </div>
          </div>
        </div>
      </div>

      {/* Audit Log Trail */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-indigo-600" />
              <span>Research Provenance Audit Trail (Section 27)</span>
            </h3>
            <p className="text-xs text-slate-500">Complete immutable record of all participant creation, sessions, and verification updates</p>
          </div>

          <button
            type="button"
            onClick={fetchLogs}
            className="p-1.5 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100 transition-colors cursor-pointer"
            title="Refresh audit logs"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="px-6 py-3">Timestamp</th>
                <th className="px-6 py-3">Operator</th>
                <th className="px-6 py-3">Action</th>
                <th className="px-6 py-3">Entity Type</th>
                <th className="px-6 py-3">Entity ID</th>
                <th className="px-6 py-3">Change Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                    Loading audit trail...
                  </td>
                </tr>
              ) : logs.length > 0 ? (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-3 font-mono text-slate-500 text-[11px]">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="px-6 py-3 font-semibold text-slate-800">{log.changed_by}</td>
                    <td className="px-6 py-3">
                      <span className="font-mono bg-slate-100 text-slate-800 px-2 py-0.5 rounded text-[11px] font-bold">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-slate-600">{log.entity_type}</td>
                    <td className="px-6 py-3 font-mono text-slate-400 text-[11px] truncate max-w-[120px]">
                      {log.entity_id}
                    </td>
                    <td className="px-6 py-3 font-mono text-slate-600 text-[11px] truncate max-w-[280px]">
                      {log.new_value_json || log.old_value_json || '-'}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                    No audit records logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
