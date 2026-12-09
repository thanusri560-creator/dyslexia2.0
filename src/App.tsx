import React, { useState } from 'react';
import { AuthProvider, useAuth } from './client/context/AuthContext.tsx';
import { LoginView } from './client/components/auth/LoginView.tsx';
import { Header } from './client/components/common/Header.tsx';
import { Sidebar, TabKey } from './client/components/common/Sidebar.tsx';
import { DashboardView } from './client/components/dashboard/DashboardView.tsx';
import { StudiesView } from './client/components/studies/StudiesView.tsx';
import { ParticipantsView } from './client/components/participants/ParticipantsView.tsx';
import { SessionsView } from './client/components/sessions/SessionsView.tsx';
import { TasksView } from './client/components/tasks/TasksView.tsx';
import { TaskRunnerView } from './client/components/runner/TaskRunnerView.tsx';
import { ReviewView } from './client/components/review/ReviewView.tsx';
import { DatasetView } from './client/components/dataset/DatasetView.tsx';
import { ExportsView } from './client/components/exports/ExportsView.tsx';
import { SettingsView } from './client/components/settings/SettingsView.tsx';
import { CurriculumStudioView } from './client/components/curriculum/CurriculumStudioView.tsx';
import { LiveStudentTestView } from './client/components/student/LiveStudentTestView.tsx';
import { StudentHistoryView } from './client/components/history/StudentHistoryView.tsx';

function MainApp() {
  const { isAuthenticated, isLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [navContext, setNavContext] = useState<any>(null);
  const [activeRunnerSessionId, setActiveRunnerSessionId] = useState<string | null>(null);
  const [activeRunnerTaskCode, setActiveRunnerTaskCode] = useState<string | undefined>(undefined);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-slate-300 text-sm">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <span>Verifying research platform authentication...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginView />;
  }

  const handleNavigate = (tab: TabKey, context?: any) => {
    if (context?.launchSessionId) {
      setActiveRunnerSessionId(context.launchSessionId);
      setActiveRunnerTaskCode(context.initialTaskCode);
      return;
    }
    setNavContext(context || null);
    setActiveTab(tab);
  };

  // If Task Runner is actively running, render dedicated full-screen child/examiner stage
  if (activeRunnerSessionId) {
    return (
      <TaskRunnerView
        sessionId={activeRunnerSessionId}
        initialTaskCode={activeRunnerTaskCode}
        onExit={() => {
          setActiveRunnerSessionId(null);
          setActiveRunnerTaskCode(undefined);
        }}
        onNavigate={handleNavigate}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header />

      <div className="flex-1 flex overflow-hidden">
        <Sidebar activeTab={activeTab} onSelectTab={(tab) => handleNavigate(tab)} />

        <main className="flex-1 overflow-y-auto bg-slate-100/60">
          {activeTab === 'dashboard' && <DashboardView onNavigate={handleNavigate} />}
          {activeTab === 'curriculum' && <CurriculumStudioView onNavigate={handleNavigate} />}
          {activeTab === 'live-test' && <LiveStudentTestView onNavigate={handleNavigate} />}
          {activeTab === 'history' && <StudentHistoryView onNavigate={handleNavigate} />}
          {activeTab === 'studies' && <StudiesView />}
          {activeTab === 'participants' && <ParticipantsView onNavigate={handleNavigate} />}
          {activeTab === 'sessions' && (
            <SessionsView onNavigate={handleNavigate} initialContext={navContext} />
          )}
          {activeTab === 'tasks' && <TasksView onNavigate={handleNavigate} />}
          {activeTab === 'review' && (
            <ReviewView initialSessionId={navContext?.sessionId} />
          )}
          {activeTab === 'dataset' && <DatasetView />}
          {activeTab === 'exports' && <ExportsView />}
          {activeTab === 'settings' && <SettingsView />}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
