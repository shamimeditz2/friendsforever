import React, { useMemo, useState } from 'react';
import { Calendar, MapPin, Users, X } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { SocialActivity } from '../../types/ffa';
import { formatBDT } from '../../lib/formatters';
import { SafeImage } from '../../components/SafeImage';

export const ActivitiesPage: React.FC = () => {
  const { activities, expenses } = useData();
  const [category, setCategory] = useState('all');
  const [selected, setSelected] = useState<SocialActivity | null>(null);

  const categories = useMemo(() => {
    const s = new Set<string>();
    activities.forEach((a) => s.add(a.category));
    return Array.from(s);
  }, [activities]);

  const filtered = useMemo(
    () => (category === 'all' ? activities : activities.filter((a) => a.category === category)),
    [activities, category]
  );

  const linkedExpenses = useMemo(() => {
    if (!selected) return [];
    return expenses.filter(
      (e) => e.activityId === selected.activityId && e.status === 'approved' && !e.isReversal
    );
  }, [selected, expenses]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
          Social Welfare Programs
        </p>
        <h1 className="font-display text-3xl font-bold text-[#172D25] mt-1">
          সামাজিক কার্যক্রম · Social Activities
        </h1>
        <p className="text-sm text-[#172D25]/70 mt-1">
          শীতবস্ত্র বিতরণ, বৃক্ষরোপণ, চিকিৎসা ও শিক্ষার্থী সহায়তা এবং জরুরি ত্রাণ কর্মসূচি।
        </p>
      </div>

      {categories.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setCategory('all')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              category === 'all'
                ? 'bg-[#075B43] text-white'
                : 'bg-white border border-[#075B43]/15 text-[#172D25]/80 hover:text-[#075B43]'
            }`}
          >
            All Activities
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                category === cat
                  ? 'bg-[#075B43] text-white'
                  : 'bg-white border border-[#075B43]/15 text-[#172D25]/80 hover:text-[#075B43]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-12 text-center space-y-2">
          <p className="text-base font-bold text-[#172D25]">এখনো কোনো প্রকাশিত সামাজিক কার্যক্রম নেই</p>
          <p className="text-sm text-[#172D25]/65">
            অ্যাডমিন বা মডারেটর প্যানেল থেকে নতুন সামাজিক কার্যক্রম প্রকাশ করলে এখানে দেখা যাবে।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((act) => (
            <div
              key={act.activityId}
              onClick={() => setSelected(act)}
              className="cursor-pointer group bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden hover:shadow-md transition-shadow flex flex-col"
            >
              <div className="aspect-[4/3] overflow-hidden bg-[#F3F7F4]">
                <SafeImage
                  src={act.coverImage || '/src/assets/images/activity_winter_blanket_1796299661157.jpg'}
                  alt={act.title}
                  fallbackText={act.category}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#172D25]/60">
                    <span className="font-semibold text-[#075B43]">{act.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{act.date}</span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#172D25] mt-1.5">
                    {act.title}
                  </h2>
                  <p className="text-sm text-[#172D25]/75 mt-2 line-clamp-3">{act.description}</p>
                </div>
                <div className="pt-4 border-t border-[#075B43]/10 flex items-center justify-between text-xs text-[#172D25]/70">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#15966B]" />
                    {act.location}
                  </span>
                  <span className="font-mono-num font-bold text-[#075B43] tabular-nums">
                    {formatBDT(act.totalExpenditure)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#15966B]">
                  {selected.category} · {selected.date}
                </p>
                <h2 className="font-display text-2xl font-bold text-[#172D25] mt-1">
                  {selected.title}
                </h2>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="p-2 rounded-xl hover:bg-[#F3F7F4] text-[#172D25]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selected.coverImage && (
              <div className="aspect-[16/9] rounded-xl overflow-hidden bg-[#F3F7F4]">
                <SafeImage
                  src={selected.coverImage}
                  alt={selected.title}
                  fallbackText={selected.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#F3F7F4] rounded-xl p-4 text-sm">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#075B43]" />
                <span>{selected.location}</span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#075B43]" />
                <span className="tabular-nums">Beneficiaries: {selected.beneficiaries}</span>
              </div>
              <div className="flex items-center gap-2 font-mono-num font-bold text-[#075B43] tabular-nums">
                <Calendar className="w-4 h-4" />
                <span>{formatBDT(selected.totalExpenditure)}</span>
              </div>
            </div>

            <p className="text-sm text-[#172D25]/80 leading-relaxed whitespace-pre-line">
              {selected.description}
            </p>

            {linkedExpenses.length > 0 && (
              <div>
                <h3 className="font-display text-base font-bold text-[#172D25] mb-3">
                  সংশ্লিষ্ট ব্যয়ের বিবরণ · Linked Approved Expenses
                </h3>
                <div className="border border-[#075B43]/12 rounded-xl overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-[#F3F7F4] text-xs text-[#172D25]/70">
                      <tr>
                        <th className="text-left px-4 py-2">Title</th>
                        <th className="text-left px-4 py-2">Category</th>
                        <th className="text-right px-4 py-2">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#075B43]/10">
                      {linkedExpenses.map((e) => (
                        <tr key={e.expenseId}>
                          <td className="px-4 py-2.5">{e.title}</td>
                          <td className="px-4 py-2.5 text-xs text-[#172D25]/70">{e.category}</td>
                          <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-[#075B43]">
                            {formatBDT(e.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
