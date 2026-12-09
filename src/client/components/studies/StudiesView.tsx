import React, { useState, useEffect } from 'react';
import { ApiClient } from '../../api/apiClient.ts';
import { Study, StimulusPack } from '../../../types/index.ts';
import { Badge } from '../common/Badge.tsx';
import { Modal } from '../common/Modal.tsx';
import { Plus, Edit, Archive, FolderKanban, Users, PlayCircle, ShieldCheck } from 'lucide-react';

export const StudiesView: React.FC = () => {
  const [studies, setStudies] = useState<Study[]>([]);
  const [stimulusPacks, setStimulusPacks] = useState<StimulusPack[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingStudy, setEditingStudy] = useState<Study | null>(null);

  // Form states
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [packId, setPackId] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE');
  const [formError, setFormError] = useState<string | null>(null);

  const fetchStudies = async () => {
    try {
      setLoading(true);
      const [resStudies, resPacks] = await Promise.all([
        ApiClient.getStudies(),
        ApiClient.getStimulusPacks()
      ]);
      setStudies(resStudies.studies);
      setStimulusPacks(resPacks.packs);
      if (resPacks.packs.length > 0 && !packId) {
        setPackId(resPacks.packs[0].id);
      }
    } catch (err: any) {
      console.error('Failed to load studies:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStudies();
  }, []);

  const openCreateModal = () => {
    setCode(`STUDY-${new Date().getFullYear()}-${String(studies.length + 1).padStart(2, '0')}`);
    setName('');
    setDescription('');
    setStatus('ACTIVE');
    setFormError(null);
    setIsCreateOpen(true);
  };

  const openEditModal = (s: Study) => {
    setEditingStudy(s);
    setName(s.study_name);
    setDescription(s.description || '');
    setStatus(s.status);
    setFormError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await ApiClient.createStudy({
        study_code: code,
        study_name: name,
        description,
        stimulus_pack_id: packId
      });
      setIsCreateOpen(false);
      fetchStudies();
    } catch (err: any) {
      setFormError(err.message || 'Failed to create study');
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudy) return;
    setFormError(null);
    try {
      await ApiClient.updateStudy(editingStudy.id, {
        study_name: name,
        description,
        status
      });
      setEditingStudy(null);
      fetchStudies();
    } catch (err: any) {
      setFormError(err.message || 'Failed to update study');
    }
  };

  const toggleArchive = async (s: Study) => {
    const newStatus = s.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE';
    const confirmMsg = s.status === 'ACTIVE'
      ? `Archive study "${s.study_code}"? It will remain preserved for research provenance records.`
      : `Re-activate study "${s.study_code}"?`;

    if (!window.confirm(confirmMsg)) return;

    try {
      await ApiClient.updateStudy(s.id, { status: newStatus });
      fetchStudies();
    } catch (err: any) {
      alert(err.message || 'Failed to update study status');
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Research Studies</h2>
          <p className="text-xs text-slate-500 mt-1">
            Institutional research protocols, ethical scopes, and standardized stimulus pack bindings.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Create New Study
        </button>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-400 text-sm">Loading studies...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {studies.map((s) => (
            <div
              key={s.id}
              className={`bg-white rounded-xl border p-6 flex flex-col justify-between shadow-xs transition-shadow ${
                s.status === 'ARCHIVED' ? 'border-slate-200 opacity-75 bg-slate-50/50' : 'border-slate-200 hover:shadow-md'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded">
                    {s.study_code}
                  </span>
                  <Badge status={s.status} />
                </div>

                <h3 className="text-base font-bold text-slate-900 mb-2">{s.study_name}</h3>
                <p className="text-xs text-slate-600 line-clamp-3 mb-4 leading-relaxed">
                  {s.description || 'No description provided.'}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="grid grid-cols-2 gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    <span>{s.participant_count ?? 0} Coded Cohort</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <PlayCircle className="w-3.5 h-3.5 text-slate-400" />
                    <span>{s.session_count ?? 0} Sessions</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-[11px] text-slate-400">
                    Created {new Date(s.created_at).toLocaleDateString()}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(s)}
                      className="p-1.5 text-slate-500 hover:text-indigo-600 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                      title="Edit study metadata"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleArchive(s)}
                      className="p-1.5 text-slate-500 hover:text-amber-600 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                      title={s.status === 'ACTIVE' ? 'Archive study' : 'Reactivate study'}
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Modal */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Create New Research Study">
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Study Code (Must be unique)
            </label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-indigo-500"
              placeholder="STUDY-2026-02"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Study Protocol Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
              placeholder="e.g. Primary School Oral Reading Fluency Research Cohort"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description & Protocol Scope
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
              placeholder="Describe research objectives, target grade levels, and protocol methodology..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Stimulus Pack
            </label>
            <select
              value={packId}
              onChange={(e) => setPackId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500"
            >
              {stimulusPacks.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.pack_code} - {p.name} (v{p.version})
                </option>
              ))}
            </select>
            <p className="text-[11px] text-amber-700 mt-1">
              Note: Current pack is marked DEVELOPMENT DATA — NOT VALIDATED RESEARCH MATERIAL.
            </p>
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
            >
              Create Study
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      <Modal isOpen={!!editingStudy} onClose={() => setEditingStudy(null)} title={`Edit Study: ${editingStudy?.study_code}`}>
        <form onSubmit={handleUpdate} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Study Protocol Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Study Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as any)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ACTIVE">ACTIVE (Accepting sessions & responses)</option>
              <option value="ARCHIVED">ARCHIVED (Historical records preserved)</option>
            </select>
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setEditingStudy(null)}
              className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
