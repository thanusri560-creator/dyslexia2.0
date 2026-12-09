import React from 'react';
import {
  LayoutDashboard,
  FolderKanban,
  Users,
  PlayCircle,
  ListOrdered,
  CheckSquare,
  Database,
  Download,
  Settings,
  ShieldCheck,
  BookOpen,
  Sparkles
} from 'lucide-react';

export type TabKey =
  | 'dashboard'
  | 'curriculum'
  | 'live-test'
  | 'history'
  | 'dataset'
  | 'review'
  | 'studies'
  | 'participants'
  | 'sessions'
  | 'tasks'
  | 'exports'
  | 'settings';

interface SidebarProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, onSelectTab }) => {
  const navItems: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }>; highlight?: boolean; badge?: string }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'curriculum', label: '1. Admin Content Setup', icon: BookOpen, highlight: true, badge: 'Step 1' },
    { key: 'live-test', label: '2. Start Student Test', icon: PlayCircle, highlight: true, badge: 'Step 2' },
    { key: 'history', label: '3. Student History & Records', icon: Users, highlight: true, badge: 'Records' },
    { key: 'dataset', label: 'Dataset Viewer', icon: Database },
    { key: 'review', label: 'Review & Verify', icon: CheckSquare },
    { key: 'studies', label: 'Studies', icon: FolderKanban },
    { key: 'participants', label: 'Participants', icon: Users },
    { key: 'sessions', label: 'Sessions', icon: PlayCircle },
    { key: 'tasks', label: 'Tasks & Stimuli', icon: ListOrdered },
    { key: 'exports', label: 'CSV Downloads & Exports', icon: Download, highlight: true, badge: 'CSV' },
    { key: 'settings', label: 'Settings & Audit', icon: Settings },
  ];

  return (
    <aside className="w-64 bg-slate-900 text-slate-300 flex flex-col shrink-0 border-r border-slate-800 select-none">
      <div className="p-4 border-b border-slate-800">
        <div className="flex items-center gap-2 text-indigo-400 font-semibold text-xs tracking-wider uppercase">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>IRB Compliance Active</span>
        </div>
        <p className="text-[11px] text-slate-500 mt-1">Coded IDs • Raw Audio Provenance</p>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectTab(item.key)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-xs font-semibold'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2.5 truncate">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : item.highlight ? 'text-indigo-400' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </div>
              {item.badge && (
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider shrink-0 ${
                  isActive ? 'bg-indigo-700 text-white' : 'bg-indigo-950 text-indigo-300 border border-indigo-700/50'
                }`}>
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 text-[11px] text-slate-500 space-y-1">
        <div>App Version: <span className="text-slate-300">1.0.0</span></div>
        <div>Schema: <span className="text-slate-300">1.0.0</span></div>
        <div>Stimulus Pack: <span className="text-slate-300">PACK-DEV-001</span></div>
        <div className="pt-2 text-[10px] text-amber-400/80 leading-normal">
          Strictly Non-Clinical / Research Data Capture
        </div>
      </div>
    </aside>
  );
};
