import React, { useMemo, useState } from 'react';
import { Search, Users, X, Phone, Mail, School, Briefcase, Calendar, Droplets, User } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { BLOOD_GROUPS, DEFAULT_PROFESSIONS, MemberPublic } from '../../types/ffa';
import { formatBDT, MONTHS_SHORT_EN } from '../../lib/formatters';

export const MembersPage: React.FC = () => {
  const { members, deposits, associationSettings } = useData();
  const [search, setSearch] = useState('');
  const [professionFilter, setProfessionFilter] = useState('all');
  const [bloodGroupFilter, setBloodGroupFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'id' | 'name'>('id');
  const [selectedMember, setSelectedMember] = useState<MemberPublic | null>(null);

  const professions = useMemo(() => {
    const set = new Set<string>(DEFAULT_PROFESSIONS);
    members.forEach((m) => {
      if (m.profession) set.add(m.profession);
    });
    return Array.from(set);
  }, [members]);

  const memberTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of deposits) {
      if (d.status !== 'approved' || d.isReversal) continue;
      map.set(d.memberId, (map.get(d.memberId) || 0) + d.amount);
    }
    return map;
  }, [deposits]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members
      .filter((m) => {
        if (professionFilter !== 'all' && m.profession !== professionFilter) return false;
        if (bloodGroupFilter !== 'all' && (m.bloodGroup || '') !== bloodGroupFilter) return false;
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          (m.fatherName || '').toLowerCase().includes(q) ||
          m.memberId.toLowerCase().includes(q) ||
          m.schoolName.toLowerCase().includes(q) ||
          m.profession.toLowerCase().includes(q) ||
          (m.bloodGroup || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        sortBy === 'name' ? a.name.localeCompare(b.name) : a.memberId.localeCompare(b.memberId)
      );
  }, [members, search, professionFilter, bloodGroupFilter, sortBy]);

  const selectedMemberDeposits = useMemo(() => {
    if (!selectedMember) return [];
    return deposits
      .filter((d) => d.memberId === selectedMember.memberId && d.status === 'approved' && !d.isReversal)
      .sort((a, b) => b.year - a.year || b.month - a.month);
  }, [selectedMember, deposits]);

  if (!associationSettings.showMemberDirectoryPublic) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center bg-white rounded-2xl border border-[#075B43]/15 mt-8">
        <Users className="w-10 h-10 text-[#075B43]/40 mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-[#172D25]">
          সদস্য তালিকা বর্তমানে সীমিত করা হয়েছে
        </h1>
        <p className="text-sm text-[#172D25]/70 mt-2">
          প্রশাসনিক প্রাইভেসি সেটিংস অনুযায়ী পাবলিক সদস্য ডিরেক্টরি অস্থায়ীভাবে বন্ধ রয়েছে।
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
            SSC Batch 2017 · Public Directory
          </p>
          <h1 className="font-display text-3xl font-bold text-[#172D25] mt-1">
            বন্ধু ও সদস্যবৃন্দ · Member Directory
          </h1>
          <p className="text-sm text-[#172D25]/70 mt-1">
            গোপনীয়তা নীতির আওতায় কেবল অনুমোদিত পাবলিক প্রোফাইল তথ্য প্রদর্শিত হচ্ছে।
          </p>
        </div>
        <div className="text-sm font-semibold text-[#075B43] tabular-nums">
          Total Public Members: {filtered.length}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-[#075B43]/12 p-4 grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-[#172D25]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম, পিতার নাম, আইডি, পেশা বা রক্তের গ্রুপ..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#075B43]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#075B43]"
          />
        </div>
        <div className="md:col-span-3">
          <select
            value={professionFilter}
            onChange={(e) => setProfessionFilter(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#075B43]"
          >
            <option value="all">All Professions (সকল পেশা)</option>
            {professions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <select
            value={bloodGroupFilter}
            onChange={(e) => setBloodGroupFilter(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#075B43]"
          >
            <option value="all">All Blood Groups</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'id' | 'name')}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#075B43]"
          >
            <option value="id">Sort: ID (FFA-001)</option>
            <option value="name">Sort: Name (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-12 text-center space-y-2">
          <Users className="w-10 h-10 text-[#075B43]/35 mx-auto" />
          <p className="text-base font-semibold text-[#172D25]">কোনো সদস্য পাওয়া যায়নি</p>
          <p className="text-sm text-[#172D25]/65">
            অনুসন্ধান ফিল্টার পরিবর্তন করুন অথবা অ্যাডমিন প্যানেল থেকে নতুন সদস্য যুক্ত করুন।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((member) => {
            const totalContributed = memberTotals.get(member.memberId) || 0;
            return (
              <div
                key={member.memberId}
                onClick={() => setSelectedMember(member)}
                className="cursor-pointer bg-white rounded-2xl border border-[#075B43]/12 p-6 hover:shadow-md transition-shadow flex flex-col justify-between space-y-4"
              >
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-[#075B43] text-white font-bold text-lg flex items-center justify-center shrink-0 overflow-hidden">
                    {member.photoURL ? (
                      <img
                        src={member.photoURL}
                        alt={member.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{member.name.slice(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#172D25]/60">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num font-semibold text-[#075B43]">{member.memberId}</span>
                        <span aria-hidden="true">·</span>
                        <span>SSC {member.batch}</span>
                      </div>
                      {member.bloodGroup && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 text-red-700 font-bold text-[11px] border border-red-200 shrink-0">
                          <Droplets className="w-3 h-3" />
                          {member.bloodGroup}
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-lg font-bold text-[#172D25] truncate mt-0.5">
                      {member.name}
                    </h2>
                    <p className="text-sm text-[#15966B] font-medium truncate">{member.profession}</p>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-[#172D25]/70">
                  {member.fatherName && (
                    <div className="flex items-center gap-2 truncate">
                      <User className="w-3.5 h-3.5 text-[#075B43]/70 shrink-0" />
                      <span className="truncate">Father: {member.fatherName}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 truncate">
                    <School className="w-3.5 h-3.5 text-[#075B43]/70 shrink-0" />
                    <span className="truncate">{member.schoolName}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-[#075B43]/70 shrink-0" />
                    <span>Joined: {member.joinedAt}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#075B43]/10 flex items-center justify-between text-xs">
                  <span className="text-[#172D25]/60">Total Approved Contributions</span>
                  <span className="font-mono-num font-bold text-[#075B43] tabular-nums">
                    {formatBDT(totalContributed)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Member Detail Modal */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-[#075B43] text-white font-bold text-xl flex items-center justify-center overflow-hidden shrink-0">
                  {selectedMember.photoURL ? (
                    <img
                      src={selectedMember.photoURL}
                      alt={selectedMember.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{selectedMember.name.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>
                <div>
                  <p className="text-xs font-mono-num font-semibold text-[#075B43]">
                    {selectedMember.memberId} · SSC Batch {selectedMember.batch}
                  </p>
                  <h2 className="font-display text-2xl font-bold text-[#172D25]">
                    {selectedMember.name}
                  </h2>
                  <p className="text-sm text-[#15966B] font-medium">{selectedMember.profession}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedMember(null)}
                className="p-2 rounded-xl hover:bg-[#F3F7F4] text-[#172D25]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F3F7F4] p-4 rounded-xl text-sm">
              <div className="flex items-center gap-2.5">
                <School className="w-4 h-4 text-[#075B43] shrink-0" />
                <span>{selectedMember.schoolName}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Briefcase className="w-4 h-4 text-[#075B43] shrink-0" />
                <span>{selectedMember.profession}</span>
              </div>
              {selectedMember.fatherName && (
                <div className="flex items-center gap-2.5">
                  <User className="w-4 h-4 text-[#075B43] shrink-0" />
                  <span>Father: {selectedMember.fatherName}</span>
                </div>
              )}
              {selectedMember.bloodGroup && (
                <div className="flex items-center gap-2.5">
                  <Droplets className="w-4 h-4 text-red-600 shrink-0" />
                  <span className="font-semibold text-red-700">
                    Blood Group: {selectedMember.bloodGroup}
                  </span>
                </div>
              )}
              {selectedMember.contactPublic && selectedMember.publicPhone && (
                <div className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-[#075B43]" />
                  <span className="tabular-nums">{selectedMember.publicPhone}</span>
                </div>
              )}
              {selectedMember.contactPublic && selectedMember.publicEmail && (
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-[#075B43]" />
                  <span>{selectedMember.publicEmail}</span>
                </div>
              )}
              {!selectedMember.contactPublic && (
                <div className="sm:col-span-2 text-xs text-[#172D25]/60">
                  ব্যক্তিগত ফোন নম্বর, ইমেইল ও ঠিকানা প্রাইভেসি নীতিমালা অনুযায়ী গোপন রাখা হয়েছে।
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base font-bold text-[#172D25]">
                  অনুমোদিত অনুদান ইতিহাস · Contribution History
                </h3>
                <span className="font-mono-num text-sm font-bold text-[#075B43] tabular-nums">
                  {formatBDT(memberTotals.get(selectedMember.memberId) || 0)}
                </span>
              </div>
              {selectedMemberDeposits.length === 0 ? (
                <p className="text-sm text-[#172D25]/60 bg-[#F3F7F4] rounded-xl p-4">
                  এখনো কোনো অনুমোদিত অনুদান রেকর্ড নেই।
                </p>
              ) : (
                <div className="border border-[#075B43]/12 rounded-xl overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-[#F3F7F4] text-xs text-[#172D25]/70">
                      <tr>
                        <th className="text-left px-4 py-2.5">Period</th>
                        <th className="text-left px-4 py-2.5">Type</th>
                        <th className="text-left px-4 py-2.5">Method</th>
                        <th className="text-right px-4 py-2.5">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#075B43]/10">
                      {selectedMemberDeposits.map((d) => (
                        <tr key={d.depositId}>
                          <td className="px-4 py-2.5 font-medium">
                            {MONTHS_SHORT_EN[d.month - 1]} {d.year}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#172D25]/75">{d.type}</td>
                          <td className="px-4 py-2.5 text-xs text-[#172D25]/75">{d.paymentMethod}</td>
                          <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-[#075B43] tabular-nums">
                            {formatBDT(d.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
