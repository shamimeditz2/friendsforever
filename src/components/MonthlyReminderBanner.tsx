import React from 'react';
import { Bell, CalendarClock, X } from 'lucide-react';
import { useAlerts } from '../context/AlertContext';

interface MonthlyReminderBannerProps {
  onDonateClick: () => void;
}

export const MonthlyReminderBanner: React.FC<MonthlyReminderBannerProps> = ({
  onDonateClick,
}) => {
  const {
    isMonthlyWindow,
    currentMonthBn,
    currentYear,
    currentDay,
    bannerDismissed,
    dismissMonthlyBanner,
    isActive,
    enableAlerts,
  } = useAlerts();

  if (!isMonthlyWindow || bannerDismissed) return null;

  return (
    <div className="bg-[#075B43] text-white border-b border-white/15 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarClock className="w-4 h-4 text-[#D9B65B] shrink-0" />
          <p className="truncate sm:whitespace-normal">
            <span className="font-bold text-[#D9B65B]">
              মাসিক অনুদান রিমাইন্ডার ({currentMonthBn} ১–১০ তারিখ, আজ {currentDay} তারিখ):
            </span>{' '}
            চলতি {currentMonthBn} {currentYear}-এর অনুদান জমা দেওয়ার সময় চলছে।
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isActive && (
            <button
              type="button"
              onClick={() => enableAlerts()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold transition-colors"
            >
              <Bell className="w-3.5 h-3.5 text-[#D9B65B]" />
              অ্যালার্ট চালু করুন
            </button>
          )}
          <button
            type="button"
            onClick={onDonateClick}
            className="px-3 py-1 rounded-lg bg-[#D9B65B] text-[#172D25] font-bold hover:bg-[#c9a54a] transition-colors"
          >
            অনুদান দিন
          </button>
          <button
            type="button"
            onClick={dismissMonthlyBanner}
            aria-label="Dismiss reminder"
            className="p-1 rounded-lg hover:bg-white/15 text-white/80"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
