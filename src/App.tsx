import React, { useCallback, useEffect, useState } from 'react';
import type {
  Opportunity,
  RecruitmentStage,
  SessionInfo,
  SystemSettings,
  UserRole,
} from './types.ts';
import {
  DEFAULT_OPPORTUNITIES,
  DEFAULT_RECRUITMENT_STAGES,
  DEFAULT_SYSTEM_SETTINGS,
} from './data/defaults.ts';
import { apiRequest, setApiBearerToken } from './lib/api.ts';
import { signOutFirebase } from './lib/firebase.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { PublicWebsite } from './components/PublicWebsite.tsx';
import { AuthPortalModal } from './components/AuthPortalModal.tsx';
import { ChangePasswordScreen } from './components/ChangePasswordScreen.tsx';
import { ApplicantPortal } from './components/ApplicantPortal.tsx';
import { AdminPortal } from './components/AdminPortal.tsx';

export default function App() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>(DEFAULT_OPPORTUNITIES);
  const [stages, setStages] = useState<RecruitmentStage[]>(DEFAULT_RECRUITMENT_STAGES);
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SYSTEM_SETTINGS);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [loginModal, setLoginModal] = useState<{ open: boolean; tab: UserRole }>({
    open: false,
    tab: 'APPLICANT',
  });

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await apiRequest<{
        opportunities: Opportunity[];
        stages: RecruitmentStage[];
        settings: SystemSettings;
      }>('/api/public/bootstrap');
      if (res.opportunities?.length) setOpportunities(res.opportunities);
      if (res.stages?.length) setStages(res.stages);
      if (res.settings) setSettings(res.settings);
    } catch {
      // Keep default public data if bootstrap request is momentarily unavailable
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const handleLogout = async () => {
    setApiBearerToken(null);
    setSession(null);
    try {
      await signOutFirebase();
    } catch {
      // ignore signOut errors
    }
  };

  return (
    <ErrorBoundary>
      {!session ? (
        <>
          <PublicWebsite
            opportunities={opportunities}
            stages={stages}
            settings={settings}
            onOpenLogin={(defaultTab) => setLoginModal({ open: true, tab: defaultTab })}
            onApplicationSubmitted={loadBootstrap}
          />
          <AuthPortalModal
            isOpen={loginModal.open}
            defaultTab={loginModal.tab}
            onClose={() => setLoginModal((prev) => ({ ...prev, open: false }))}
            onAuthenticated={(newSession) => {
              setSession(newSession);
              setLoginModal((prev) => ({ ...prev, open: false }));
            }}
          />
        </>
      ) : session.mustChangePassword ? (
        <ChangePasswordScreen
          session={session}
          onPasswordChanged={() =>
            setSession((prev) => (prev ? { ...prev, mustChangePassword: false } : null))
          }
          onLogout={handleLogout}
        />
      ) : session.role === 'ADMIN' ? (
        <AdminPortal
          session={session}
          onLogout={handleLogout}
          onSettingsUpdated={loadBootstrap}
        />
      ) : (
        <ApplicantPortal session={session} onLogout={handleLogout} />
      )}
    </ErrorBoundary>
  );
}
