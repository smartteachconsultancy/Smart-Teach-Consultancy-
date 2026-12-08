import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, Shield, UserCheck, X } from 'lucide-react';
import type { SessionInfo, UserRole } from '../types.ts';
import { apiRequest, setApiBearerToken } from '../lib/api.ts';
import { signInWithGoogleWorkspace } from '../lib/firebase.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { GoogleSignInButton } from './GoogleSignInButton.tsx';

interface AuthPortalModalProps {
  isOpen: boolean;
  defaultTab: UserRole;
  onClose: () => void;
  onAuthenticated: (session: SessionInfo) => void;
}

export function AuthPortalModal({
  isOpen,
  defaultTab,
  onClose,
  onAuthenticated,
}: AuthPortalModalProps) {
  const [tab, setTab] = useState<UserRole>(defaultTab);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [claimMode, setClaimMode] = useState(false);
  const [claimPassword, setClaimPassword] = useState('');
  const [claimConfirm, setClaimConfirm] = useState('');
  const [authStatus, setAuthStatus] = useState<{
    adminClaimed: boolean;
    envPasscodeSet: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setTab(defaultTab);
    setError('');
    setPassword('');
    setClaimMode(false);
    if (defaultTab === 'ADMIN') {
      setIdentifier('ADMIN');
    } else {
      setIdentifier('');
    }
  }, [defaultTab, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    apiRequest<{ adminClaimed: boolean; envPasscodeSet: boolean }>('/api/auth/status')
      .then((res) => setAuthStatus(res))
      .catch(() => setAuthStatus(null));
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCredentialLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<Omit<SessionInfo, 'authMode'>>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: tab === 'ADMIN' ? identifier || 'ADMIN' : identifier,
          password,
          roleHint: tab,
        }),
      });
      setApiBearerToken(res.token);
      onAuthenticated({ ...res, authMode: 'PORTAL_CREDENTIALS' });
    } catch (err) {
      const e2 = err as Error & { needsClaim?: boolean };
      setError(e2.message || 'Sign in failed.');
      if (e2.needsClaim) {
        setClaimMode(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFirstRunAdminClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (claimPassword.length < 8) {
      setError('Administrator password must be at least 8 characters.');
      return;
    }
    if (claimPassword !== claimConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<Omit<SessionInfo, 'authMode'>>('/api/auth/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ password: claimPassword }),
      });
      setApiBearerToken(res.token);
      onAuthenticated({ ...res, authMode: 'PORTAL_CREDENTIALS' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initialize administrator password.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const { idToken } = await signInWithGoogleWorkspace();
      const res = await apiRequest<Omit<SessionInfo, 'authMode'>>('/api/auth/google-link', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      setApiBearerToken(res.token);
      onAuthenticated({ ...res, authMode: 'GOOGLE' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full overflow-hidden shadow-2xl">
        <div className="bg-[#0B1B3F] px-6 py-5 flex items-center justify-between text-white">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div>
              <h2 className="text-base font-bold leading-tight">Portal Sign In</h2>
              <p className="text-xs text-slate-300">Smart Teach Consultancy</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Role Switcher */}
        <div className="p-3 bg-slate-100 border-b border-slate-200 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('APPLICANT');
              setIdentifier('');
              setError('');
              setClaimMode(false);
            }}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'APPLICANT'
                ? 'bg-white text-[#0B1B3F] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            Applicant Portal
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('ADMIN');
              setIdentifier('ADMIN');
              setError('');
            }}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'ADMIN'
                ? 'bg-white text-[#5B1987] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Shield className="w-4 h-4" />
            Administrator Portal
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
              {error}
            </div>
          )}

          {/* Google Workspace / Firebase Auth Sign-In */}
          <div>
            <GoogleSignInButton
              onClick={handleGoogleSignIn}
              loading={googleLoading}
              label={
                tab === 'ADMIN'
                  ? 'Sign in with Google (Admin & Drive)'
                  : 'Sign in with Google'
              }
            />
            <p className="text-[11px] text-slate-500 mt-1.5 text-center">
              {tab === 'ADMIN'
                ? 'Authorized Google sign-in also connects Google Drive folder synchronization.'
                : 'Use your registered Google email if activated by administration.'}
            </p>
          </div>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="px-3 text-[11px] font-medium text-slate-400">
              OR SIGN IN WITH PORTAL CREDENTIALS
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {tab === 'ADMIN' &&
          (claimMode || (authStatus && !authStatus.adminClaimed && !authStatus.envPasscodeSet)) ? (
            <form onSubmit={handleFirstRunAdminClaim} className="space-y-3 bg-purple-50/60 border border-purple-200 rounded-xl p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-[#5B1987]">
                <KeyRound className="w-4 h-4" />
                First-Run Administrator Password Setup
              </div>
              <p className="text-xs text-slate-600">
                Initialize the secure password for Administrator ID <span className="font-mono font-semibold">ADMIN</span>. Once set, this setup locks permanently.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Admin Password (min 8 chars)
                </label>
                <input
                  required
                  type="password"
                  value={claimPassword}
                  onChange={(e) => setClaimPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm Admin Password
                </label>
                <input
                  required
                  type="password"
                  value={claimConfirm}
                  onChange={(e) => setClaimConfirm(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-[#5B1987] hover:bg-[#48126c] text-white text-sm font-semibold disabled:opacity-60"
              >
                {loading ? 'Initializing...' : 'Set Administrator Password & Enter'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleCredentialLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {tab === 'ADMIN' ? 'Administrator ID' : 'Applicant ID or Registered Email'}
                </label>
                <input
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={tab === 'ADMIN' ? 'ADMIN' : 'e.g., STC-0001 or educator@example.com'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    required
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987] pr-9"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-[#0B1B3F] hover:bg-[#5B1987] text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {loading ? 'Verifying...' : `Sign In as ${tab === 'ADMIN' ? 'Administrator' : 'Applicant'}`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
