import React, { useState, useEffect } from 'react';
import { ApiClient } from '../../api/apiClient.ts';
import { TaskDefinition, StimulusPack, StimulusItem } from '../../../types/index.ts';
import { Modal } from '../common/Modal.tsx';
import { TabKey } from '../common/Sidebar.tsx';
import {
  ListOrdered,
  Upload,
  Download,
  ShieldAlert,
  CheckCircle,
  FileText,
  Volume2,
  BookOpen,
  ArrowRight,
  Sparkles
} from 'lucide-react';

interface TasksViewProps {
  onNavigate: (tab: TabKey, context?: any) => void;
  launchSessionId?: string;
}

export const TasksView: React.FC<TasksViewProps> = ({ onNavigate, launchSessionId }) => {
  const [tasks, setTasks] = useState<TaskDefinition[]>([]);
  const [packs, setPacks] = useState<StimulusPack[]>([]);
  const [selectedPackId, setSelectedPackId] = useState<string>('');
  const [items, setItems] = useState<StimulusItem[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  // Import Modal
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importJson, setImportJson] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const fetchTasksAndPacks = async () => {
    try {
      setLoading(true);
      const [resTasks, resPacks] = await Promise.all([
        ApiClient.getTasks(),
        ApiClient.getStimulusPacks()
      ]);
      setTasks(resTasks.tasks);
      setPacks(resPacks.packs);

      const activePack = resPacks.packs[0];
      if (activePack) {
        setSelectedPackId(activePack.id);
        const resDetail = await ApiClient.getStimulusPack(activePack.id);
        setItems(resDetail.items);
      }
      if (resTasks.tasks.length > 0) {
        setSelectedTaskId(resTasks.tasks[0].id);
      }
    } catch (err: any) {
      console.error('Failed to load task catalog:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasksAndPacks();
  }, []);

  const handlePackChange = async (packId: string) => {
    setSelectedPackId(packId);
    try {
      const resDetail = await ApiClient.getStimulusPack(packId);
      setItems(resDetail.items);
    } catch (err) {
      console.error('Failed to load pack items:', err);
    }
  };

  const handleExportPack = () => {
    if (!selectedPackId) return;
    ApiClient.downloadAuthenticatedFile(
      `/api/stimulus/packs/${selectedPackId}/export`,
      `stimulus_pack_${selectedPackId}.json`
    ).catch(err => console.error('Stimulus pack export failed:', err));
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    setImportSuccess(null);

    try {
      let parsed;
      try {
        parsed = JSON.parse(importJson);
      } catch (e) {
        throw new Error('Invalid JSON format. Please provide valid JSON.');
      }

      const res = await ApiClient.importStimulusPack(parsed);
      setImportSuccess(`Successfully imported stimulus pack "${res.stimulus_pack.pack_code}" with ${res.imported_items_count} items!`);
      setTimeout(() => {
        setIsImportOpen(false);
        fetchTasksAndPacks();
      }, 1200);
    } catch (err: any) {
      setImportError(err.message || 'Import failed.');
    }
  };

  const filteredItems = items.filter(it => it.task_id === selectedTaskId);
  const currentTask = tasks.find(t => t.id === selectedTaskId);

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Notice Banner */}
      <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-950">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-amber-900 uppercase tracking-wide">
            DEVELOPMENT STIMULUS MATERIAL NOTICE:
          </span>
          <p className="mt-0.5 leading-relaxed">
            All stimulus items provided below are explicitly labeled: <strong>DEVELOPMENT DATA — NOT VALIDATED RESEARCH MATERIAL</strong>. 
            They are supplied for system testing and data pipeline verification. The architecture is data-driven, allowing approved research materials to be imported as new versioned packs.
          </p>
        </div>
      </div>

      {/* Header with Pack Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Research Tasks & Stimulus Packs</h2>
          <p className="text-xs text-slate-500 mt-1">
            Standardized task battery (T01 through T07) and versioned stimulus item definitions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4 text-slate-500" />
            Import Stimulus Pack
          </button>
          <button
            type="button"
            onClick={handleExportPack}
            className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-500" />
            Export Pack JSON
          </button>
        </div>
      </div>

      {/* Stimulus Pack Selector Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <label htmlFor="active-pack-select" className="text-xs font-bold text-slate-700">Active Pack:</label>
          <select
            id="active-pack-select"
            value={selectedPackId}
            onChange={(e) => handlePackChange(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500"
          >
            {packs.map(p => (
              <option key={p.id} value={p.id}>
                {p.pack_code} - {p.name} (v{p.version}) {p.is_development ? '[DEV]' : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs text-slate-500">
          Total items in pack: <span className="font-bold text-slate-800">{items.length}</span>
        </div>
      </div>

      {/* Dual Layout: Task List (Left) + Stimulus Items (Right) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Tasks T01 - T07 */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
            Task Battery (7 Categories)
          </h3>
          <div className="space-y-1.5">
            {tasks.map((t) => {
              const isSelected = selectedTaskId === t.id;
              const count = items.filter(it => it.task_id === t.id).length;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTaskId(t.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-50/80 border-indigo-400 shadow-xs'
                      : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                      isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-800'
                    }`}>
                      {t.task_code}
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">
                      {count} items
                    </span>
                  </div>
                  <div className="text-sm font-bold text-slate-900">{t.task_name}</div>
                  <div className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                    {t.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Stimulus Items for Selected Task */}
        <div className="md:col-span-2 space-y-4">
          {currentTask && (
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold font-mono text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                    {currentTask.task_code}
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 mt-1">{currentTask.task_name}</h3>
                </div>
                <div className="text-right">
                  <span className="text-xs font-medium text-slate-500 block">Response Mode:</span>
                  <span className="text-xs font-bold font-mono text-slate-800 uppercase">
                    {currentTask.response_mode.replace(/_/g, ' ')}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg text-xs text-slate-700 leading-relaxed border border-slate-200">
                <strong>Standard Examiner Instructions:</strong>
                <p className="mt-0.5 text-slate-600 italic">&ldquo;{currentTask.instructions}&rdquo;</p>
              </div>
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                Stimulus Items ({filteredItems.length})
              </span>
              <span className="text-[11px] text-slate-400">
                Presented in sequential order
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {filteredItems.length > 0 ? (
                filteredItems.map((item, idx) => (
                  <div key={item.id} className="p-4 hover:bg-slate-50/80 transition-colors flex items-start gap-4">
                    <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                      {item.order_index}
                    </span>

                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-500">{item.item_code}</span>
                      </div>

                      {/* Stimulus Card Display */}
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-1">
                          Stimulus Presented to Child:
                        </div>
                        <div className="text-lg font-bold text-slate-900 tracking-wide font-sans">
                          {item.stimulus_content}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4 text-xs pt-1 text-slate-600">
                        <div>
                          <span className="text-slate-400">Prompt: </span>
                          <span className="text-slate-700">{item.instruction}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Expected Response: </span>
                          <span className="font-mono font-semibold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded">
                            {item.expected_response || 'Unspecified'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-slate-400 text-xs">
                  No stimulus items configured for this task in the active stimulus pack.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Import Modal */}
      <Modal isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} title="Import Approved Stimulus Pack (JSON)" maxWidth="max-w-2xl">
        <form onSubmit={handleImportSubmit} className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Import standardized research stimuli. The JSON must define <code>pack_code</code>, <code>name</code>, <code>version</code>, 
            and an array of <code>items</code> referencing valid task codes (T01 through T07).
          </p>

          {importError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
              {importError}
            </div>
          )}
          {importSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800">
              {importSuccess}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Stimulus Pack JSON Payload
            </label>
            <textarea
              required
              rows={10}
              value={importJson}
              onChange={(e) => setImportJson(e.target.value)}
              className="w-full p-3 font-mono text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-slate-900 text-emerald-400"
              placeholder={`{
  "pack_code": "PACK-RESEARCH-2026-A",
  "name": "Approved Elementary Literacy Stimuli v2.0",
  "version": "2.0.0",
  "language": "en-US",
  "description": "Standardized nonwords and passage reading items.",
  "is_development": 0,
  "items": [
    {
      "task_code": "T03",
      "item_code": "T03-01",
      "order_index": 1,
      "stimulus_content": "plant",
      "instruction": "Read this word aloud.",
      "expected_response": "plant"
    }
  ]
}`}
            />
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsImportOpen(false)}
              className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
            >
              Validate & Import Pack
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
