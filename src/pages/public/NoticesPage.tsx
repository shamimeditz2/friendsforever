import React, { useMemo, useState } from 'react';
import { Bell, Calendar } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { Notice } from '../../types/ffa';
import { formatDhakaDate } from '../../lib/formatters';

export const NoticesPage: React.FC = () => {
  const { notices } = useData();
  const [priorityFilter, setPriorityFilter] = useState<'all' | Notice['priority']>('all');

  const filtered = useMemo(
    () => (priorityFilter === 'all' ? notices : notices.filter((n) => n.priority === priorityFilter)),
    [notices, priorityFilter]
  );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
          Official Announcements
        </p>
        <h1 className="font-display text-3xl font-bold text-[#172D25] mt-1">
          নোটিশ বোর্ড · Notice Board
        </h1>
        <p className="text-sm text-[#172D25]/70 mt-1">
          মাসিক অনুদান, পুনর্মিলনী, আনন্দ ভ্রমণ, তহবিল সংগ্রহ ও জরুরি সভার নোটিশসমূহ।
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'urgent', 'important', 'normal'] as const).map((p) => (
          <button
            key={p}
            onClick={() => setPriorityFilter(p)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              priorityFilter === p
                ? 'bg-[#075B43] text-white'
                : 'bg-white border border-[#075B43]/15 text-[#172D25]/80'
            }`}
          >
            {p === 'all' ? 'All Notices' : p.toUpperCase()}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-12 text-center space-y-2">
          <Bell className="w-10 h-10 text-[#075B43]/35 mx-auto" />
          <p className="text-base font-bold text-[#172D25]">কোনো প্রকাশিত নোটিশ পাওয়া যায়নি</p>
          <p className="text-sm text-[#172D25]/65">
            নতুন ঘোষণা বা জরুরি নোটিশ প্রকাশিত হলে এখানে দেখা যাবে।
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {filtered.map((notice) => (
            <article
              key={notice.noticeId}
              className="bg-white rounded-2xl border border-[#075B43]/12 p-6 sm:p-8 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className={`font-bold ${
                      notice.priority === 'urgent'
                        ? 'text-red-700'
                        : notice.priority === 'important'
                          ? 'text-amber-700'
                          : 'text-[#075B43]'
                    }`}
                  >
                    {notice.priority.toUpperCase()}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#15966B] font-semibold">{notice.category}</span>
                </div>
                <div className="flex items-center gap-3 text-[#172D25]/60">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    Published: {notice.date || formatDhakaDate(notice.createdAt)}
                  </span>
                  {notice.expiryDate && <span>Expires: {notice.expiryDate}</span>}
                </div>
              </div>

              <h2 className="font-display text-xl font-bold text-[#172D25]">{notice.title}</h2>

              {notice.coverImage && (
                <div className="aspect-[16/9] max-h-72 rounded-xl overflow-hidden bg-[#F3F7F4]">
                  <img
                    src={notice.coverImage}
                    alt={notice.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <p className="text-sm text-[#172D25]/80 leading-relaxed whitespace-pre-line">
                {notice.description}
              </p>

              <p className="text-xs text-[#172D25]/55 pt-2 border-t border-[#075B43]/10">
                Posted by: {notice.createdByName}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
