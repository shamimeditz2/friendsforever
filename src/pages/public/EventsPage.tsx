import React, { useMemo, useState } from 'react';
import { Calendar, Clock, MapPin, User } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { AssociationEvent } from '../../types/ffa';
import { formatBDT } from '../../lib/formatters';
import { SafeImage } from '../../components/SafeImage';

export const EventsPage: React.FC = () => {
  const { events } = useData();
  const [statusFilter, setStatusFilter] = useState<'all' | AssociationEvent['status']>('all');

  const filtered = useMemo(
    () => (statusFilter === 'all' ? events : events.filter((e) => e.status === statusFilter)),
    [events, statusFilter]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
          Reunions, Tours & Meetings
        </p>
        <h1 className="font-display text-3xl font-bold text-[#172D25] mt-1">
          ইভেন্ট ও পুনর্মিলনী · Events & Reunions
        </h1>
        <p className="text-sm text-[#172D25]/70 mt-1">
          বার্ষিক পুনর্মিলনী, বন্ধুদের ভ্রমণ, সামাজিক ক্যাম্পেইন ও জরুরি সভার সময়সূচি।
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'Upcoming', 'Ongoing', 'Completed', 'Cancelled'] as const).map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              statusFilter === s
                ? 'bg-[#075B43] text-white'
                : 'bg-white border border-[#075B43]/15 text-[#172D25]/80'
            }`}
          >
            {s === 'all' ? 'All Events' : s}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-12 text-center space-y-2">
          <Calendar className="w-10 h-10 text-[#075B43]/35 mx-auto" />
          <p className="text-base font-bold text-[#172D25]">এই ক্যাটাগরিতে কোনো ইভেন্ট নেই</p>
          <p className="text-sm text-[#172D25]/65">
            নতুন পুনর্মিলনী বা ইভেন্ট যুক্ত করা হলে এখানে বিস্তারিত তথ্য দেখা যাবে।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filtered.map((evt) => (
            <div
              key={evt.eventId}
              className="bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden flex flex-col"
            >
              <div className="aspect-[16/9] overflow-hidden bg-[#F3F7F4]">
                <SafeImage
                  src={evt.coverImage || '/src/assets/images/event_reunion_banner_1796299661268.jpg'}
                  alt={evt.title}
                  fallbackText={evt.eventType}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs text-[#172D25]/65">
                    <span className="font-semibold text-[#075B43]">{evt.eventType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold">{evt.status}</span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-[#172D25]">{evt.title}</h2>
                  <p className="text-sm text-[#172D25]/75 leading-relaxed">{evt.description}</p>
                </div>

                <div className="pt-4 border-t border-[#075B43]/10 space-y-2 text-xs text-[#172D25]/75">
                  <div className="flex flex-wrap gap-4">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#075B43]" />
                      {evt.date}
                    </span>
                    {evt.time && (
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#075B43]" />
                        {evt.time}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#075B43]" />
                      {evt.venue}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <span className="inline-flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-[#075B43]" />
                      Contact: {evt.contactPerson || 'FFA Committee'}
                    </span>
                    <span className="font-mono-num font-bold text-[#075B43]">
                      Est. Budget: {formatBDT(evt.estimatedBudget)}
                    </span>
                  </div>
                  {evt.registrationInfo && (
                    <p className="text-xs text-[#075B43] bg-[#F3F7F4] rounded-lg p-2.5 mt-2">
                      {evt.registrationInfo}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
