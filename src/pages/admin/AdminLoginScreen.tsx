import React, { useState } from 'react';
import { ArrowLeft, ShieldCheck, KeyRound, LogOut, Copy } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { FFALogo } from '../../components/FFALogo';

interface AdminLoginScreenProps {
  onBackToSite: () => void;
}

export const AdminLoginScreen: React.FC<AdminLoginScreenProps> = ({ onBackToSite }) => {
  const {
    user,
    bootstrap,
    bootstrapLoading,
    signInWithGoogle,
    logout,
    claimFirstSuperAdmin,
    authError,
  } = useAuth();

  const [claiming, setClaiming] = useState(false);
  const [claimName, setClaimName] = useState(user?.displayName || '');
  const [claimError, setClaimError] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    setClaiming(true);
    try {
      await claimFirstSuperAdmin(claimName || user?.displayName || 'Super Admin');
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Initialization failed.');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F7F4] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-[#075B43]/15 p-8 shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <button
            onClick={onBackToSite}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#075B43] hover:text-[#15966B]"
          >
            <ArrowLeft className="w-4 h-4" />
            Public Website
          </button>
          <span className="text-xs font-mono-num text-[#172D25]/55">FFA-17 Portal</span>
        </div>

        <div className="flex items-center gap-3.5">
          <FFALogo size={48} />
          <div>
            <h1 className="font-display text-xl font-bold text-[#172D25]">
              Friends Forever Association
            </h1>
            <p className="text-xs text-[#15966B] font-medium">
              Admin & Moderator Governance Console
            </p>
          </div>
        </div>

        {authError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {authError}
          </div>
        )}

        {!user ? (
          <div className="space-y-4">
            <p className="text-sm text-[#172D25]/75 leading-relaxed">
              অ্যাডমিন বা মডারেটর হিসেবে ড্যাশবোর্ডে প্রবেশ করতে আপনার অনুমোদিত Google একাউন্ট দিয়ে সাইন ইন করুন।
            </p>
            <button
              onClick={signInWithGoogle}
              className="w-full py-3 px-4 rounded-xl bg-white border border-[#747775]/40 text-[#1F1F1F] text-sm font-semibold hover:bg-[#F8F9FA] transition-colors flex items-center justify-center gap-3 shadow-xs"
            >
              <svg viewBox="0 0 48 48" className="w-5 h-5 shrink-0" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              Sign in with Google
            </button>
          </div>
        ) : !bootstrapLoading && !bootstrap ? (
          <form onSubmit={handleClaim} className="space-y-4">
            <div className="p-4 rounded-xl bg-[#F3F7F4] border border-[#075B43]/15 space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-[#075B43]">
                <KeyRound className="w-4 h-4" />
                One-Time Super Admin Setup
              </div>
              <p className="text-xs text-[#172D25]/70">
                Signed in as <strong>{user.email}</strong>. Initialize the organization Super Admin record and default categories/settings.
              </p>
            </div>

            {claimError && (
              <p className="text-xs text-red-700 bg-red-50 rounded-xl p-3">{claimError}</p>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#172D25] mb-1">
                Super Admin Display Name
              </label>
              <input
                type="text"
                required
                value={claimName}
                onChange={(e) => setClaimName(e.target.value)}
                placeholder={user.displayName || 'Your Full Name'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={claiming}
              className="w-full py-3 rounded-xl bg-[#075B43] text-white text-sm font-bold hover:bg-[#15966B] disabled:opacity-50"
            >
              {claiming ? 'Initializing Platform...' : 'Complete Super Admin Setup'}
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full py-2 text-xs text-[#172D25]/65 hover:text-[#172D25]"
            >
              Sign out ({user.email})
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-800">
                <ShieldCheck className="w-4 h-4" />
                Authorization Pending
              </div>
              <p className="text-xs text-amber-900/80 leading-relaxed">
                আপনি <strong>{user.email}</strong> দিয়ে সাইন ইন করেছেন, কিন্তু এই একাউন্টে এখনো Admin বা Moderator অনুমতি যুক্ত করা হয়নি।
              </p>
              <div className="bg-white rounded-lg p-2.5 border border-amber-200 flex items-center justify-between gap-2">
                <span className="font-mono-num text-[11px] text-[#172D25] truncate">
                  UID: {user.uid}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(user.uid);
                    setCopiedUid(true);
                    setTimeout(() => setCopiedUid(false), 1500);
                  }}
                  className="text-xs text-[#075B43] font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedUid ? 'Copied' : 'Copy UID'}
                </button>
              </div>
              <p className="text-[11px] text-amber-900/75">
                Super Admin-কে আপনার এই UID এবং Email পাঠান যাতে তিনি Admin / Moderator হিসেবে যুক্ত করতে পারেন।
              </p>
            </div>
            <button
              onClick={logout}
              className="w-full py-2.5 rounded-xl border border-[#075B43]/20 text-sm font-semibold text-[#172D25] hover:bg-[#F3F7F4] flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
