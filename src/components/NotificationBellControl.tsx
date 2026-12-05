import React, { useState } from 'react';
import { Bell, BellOff, BellRing, CheckCircle2, Info, Send, X } from 'lucide-react';
import { useAlerts } from '../context/AlertContext';

interface NotificationBellControlProps {
  onGoToPayment?: () => void;
}

export const NotificationBellControl: React.FC<NotificationBellControlProps> = ({
  onGoToPayment,
}) => {
  const {
    supported,
    permission,
    prefs,
    isActive,
    isIOS,
    isStandalone,
    isMonthlyWindow,
    currentMonthBn,
    currentDay,
    liveAlerts,
    unreadCount,
    markAllAlertsRead,
    enableAlerts,
    disableAlerts,
    updatePrefs,
    sendTestAlert,
  } = useAlerts();

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleToggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && unreadCount > 0) {
        markAllAlertsRead();
      }
      return next;
    });
    setFeedback(null);
  };

  const handleEnable = async () => {
    setBusy(true);
    setFeedback(null);
    const res = await enableAlerts();
    setBusy(false);
    if (res.ok) {
      setFeedback('নোটিফিকেশন সফলভাবে চালু হয়েছে! আপনার ডিভাইসে অ্যালার্ট পাঠানো হবে।');
    } else if (res.reason) {
      setFeedback(res.reason);
    }
  };

  const handleTest = async () => {
    setFeedback(null);
    if (!isActive) {
      await handleEnable();
      return;
    }
    const sent = await sendTestAlert();
    setFeedback(
      sent
        ? 'টেস্ট নোটিফিকেশন পাঠানো হয়েছে! আপনার ফোনের/ব্রাউজারের নোটিফিকেশন বার দেখুন।'
        : 'নোটিফিকেশন পাঠানো যায়নি — অনুগ্রহ করে ব্রাউজার পারমিশন চেক করুন।'
    );
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label="Notification Alerts"
        title={isActive ? 'Notifications ON' : 'Enable Notification Alerts'}
        className={`relative p-2 rounded-xl border transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center ${
          isActive
            ? 'border-[#075B43]/30 bg-[#F3F7F4] text-[#075B43] hover:bg-[#e5efe9]'
            : 'border-[#075B43]/15 text-[#172D25]/75 hover:bg-[#F3F7F4] hover:text-[#075B43]'
        }`}
      >
        {isActive ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
        {unreadCount > 0 ? (
          <span className="absolute -top-1 -right-1 bg-[#D9B65B] text-[#172D25] text-[10px] font-bold px-1.5 rounded-md leading-4">
            {unreadCount}
          </span>
        ) : isActive ? (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#15966B]" />
        ) : (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#D9B65B]" />
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-[320px] sm:w-[360px] bg-white rounded-2xl border border-[#075B43]/15 shadow-xl z-50 overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3 bg-[#075B43] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-[#D9B65B]" />
                <div>
                  <p className="font-display text-sm font-bold leading-tight">
                    ফোন ও ব্রাউজার অ্যালার্ট
                  </p>
                  <p className="text-[11px] text-white/80">
                    {isActive ? 'স্ট্যাটাস: চালু আছে (ON)' : 'স্ট্যাটাস: বন্ধ আছে (OFF)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 max-h-[75vh] overflow-y-auto text-xs">
              {/* Opt-in / Toggle Box */}
              <div className="p-3 rounded-xl bg-[#F3F7F4] border border-[#075B43]/12 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#172D25]">
                    {isActive ? 'স্বয়ংক্রিয় নোটিফিকেশন চালু' : 'নোটিফিকেশন চালু করুন'}
                  </span>
                  {isActive ? (
                    <button
                      type="button"
                      onClick={disableAlerts}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-white text-red-700 font-semibold hover:bg-red-50"
                    >
                      <BellOff className="w-3.5 h-3.5" />
                      বন্ধ করুন
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleEnable}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#075B43] text-white font-semibold hover:bg-[#15966B] disabled:opacity-60"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      {busy ? 'চালু হচ্ছে...' : 'চালু করুন'}
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-[#172D25]/70 leading-relaxed">
                  চালু রাখলে কেউ পেমেন্ট করলে, পেমেন্ট Approved হলে এবং প্রতি মাসের ১–১০ তারিখ অনুদান রিমাইন্ডার আপনার ফোনে যাবে।
                </p>

                {isIOS && !isStandalone && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                    iPhone/iPad-এ নোটিফিকেশন পেতে Safari-এর Share মেনু থেকে <strong>&ldquo;Add to Home Screen&rdquo;</strong> করে ওপেন করুন।
                  </p>
                )}

                {(!supported || permission === 'denied') && (
                  <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
                    {permission === 'denied'
                      ? 'ব্রাউজার সেটিংস থেকে Notification ব্লক করা আছে। ঠিকানার পাশের আইকন থেকে Allow করে পুনরায় চেষ্টা করুন।'
                      : 'এই ব্রাউজারে পুশ নোটিফিকেশন সাপোর্ট করে না।'}
                  </p>
                )}
              </div>

              {feedback && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#075B43] text-[11px] flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{feedback}</span>
                </div>
              )}

              {/* Alert Categories */}
              <div className="space-y-2">
                <p className="font-bold text-[#172D25]/80 text-[11px] uppercase tracking-wider">
                  কোন কোন অ্যালার্ট পাবেন
                </p>
                <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#075B43]/12 cursor-pointer hover:bg-[#F3F7F4]/60">
                  <span>কেউ নতুন পেমেন্ট জমা দিলে</span>
                  <input
                    type="checkbox"
                    checked={prefs.notifyNewPayment}
                    onChange={(e) => updatePrefs({ notifyNewPayment: e.target.checked })}
                    className="accent-[#075B43] w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#075B43]/12 cursor-pointer hover:bg-[#F3F7F4]/60">
                  <span>কারো পেমেন্ট Approved হলে</span>
                  <input
                    type="checkbox"
                    checked={prefs.notifyPaymentApproved}
                    onChange={(e) => updatePrefs({ notifyPaymentApproved: e.target.checked })}
                    className="accent-[#075B43] w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#075B43]/12 cursor-pointer hover:bg-[#F3F7F4]/60">
                  <span>প্রতি মাসের ১–১০ তারিখ অনুদান রিমাইন্ডার</span>
                  <input
                    type="checkbox"
                    checked={prefs.notifyMonthlyReminder}
                    onChange={(e) => updatePrefs({ notifyMonthlyReminder: e.target.checked })}
                    className="accent-[#075B43] w-4 h-4"
                  />
                </label>
              </div>

              {/* Monthly Schedule Indicator + Quick Test */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[#172D25]/65">
                  {isMonthlyWindow
                    ? `আজ ${currentMonthBn} ${currentDay} (১–১০ তারিখ চলছে)`
                    : `রিমাইন্ডার সময়: প্রতি মাসের ১–১০ তারিখ`}
                </span>
                <button
                  type="button"
                  onClick={handleTest}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#075B43]/25 text-[#075B43] font-semibold hover:bg-[#F3F7F4]"
                >
                  <Send className="w-3 h-3" />
                  Test Alert
                </button>
              </div>

              {/* Recent Live Alerts */}
              {liveAlerts.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#075B43]/10">
                  <p className="font-bold text-[#172D25]/80 text-[11px] uppercase tracking-wider">
                    সর্বশেষ লাইভ অ্যালার্ট
                  </p>
                  <div className="space-y-1.5">
                    {liveAlerts.slice(0, 5).map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl bg-[#F3F7F4] border border-[#075B43]/10 space-y-0.5"
                      >
                        <p className="font-bold text-[#075B43] text-[11px]">{item.title}</p>
                        <p className="text-[#172D25]/80 text-[11px] leading-snug">{item.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {onGoToPayment && isMonthlyWindow && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onGoToPayment();
                  }}
                  className="w-full py-2 rounded-xl bg-[#D9B65B] text-[#172D25] font-bold hover:bg-[#c9a54a] transition-colors"
                >
                  চলতি মাসের অনুদান জমা দিন →
                </button>
              )}

              <p className="text-[10px] text-[#172D25]/55 flex items-start gap-1.5 pt-1 border-t border-[#075B43]/10">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#075B43]" />
                <span>
                  একবার চালু করলে ওয়েবসাইট বা ব্রাউজার বন্ধ থাকলেও (অ্যাপ ব্যাকগ্রাউন্ডে না থাকলেও) ইন্টারনেট সংযোগ থাকলেই আপনার ডিভাইসে পুশ নোটিফিকেশন পৌঁছাবে।
                </span>
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
