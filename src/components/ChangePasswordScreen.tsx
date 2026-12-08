import React, { useState } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import type { SessionInfo } from '../types.ts';
import { apiRequest } from '../lib/api.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface ChangePasswordScreenProps {
  session: SessionInfo;
  onPasswordChanged: () => void;
  onLogout: () => void;
}

export function ChangePasswordScreen({
  session,
  onPasswordChanged,
  onLogout,
}: ChangePasswordScreenProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      onPasswordChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <BrandLogo size="md" />
          <div>
            <h1 className="text-lg font-extrabold text-[#0B1B3F]">
              Mandatory Password Update
            </h1>
            <p className="text-xs text-slate-500">
              {session.fullName} ({session.applicantId || session.userId})
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 text-xs text-slate-700 mb-5 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#5B1987] shrink-0 mt-0.5" />
          <p>
            For your security, temporary setup passwords must be replaced immediately upon first login before accessing portal records.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              New Password (minimum 8 characters)
            </label>
            <input
              required
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Confirm New Password
            </label>
            <input
              required
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
            />
          </div>
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
            >
              Sign Out
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#0B1B3F] hover:bg-[#5B1987] text-white text-sm font-semibold disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4" />
              {loading ? 'Updating...' : 'Save Password & Continue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
