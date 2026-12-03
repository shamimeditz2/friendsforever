import React, { useMemo } from 'react';
import {
  ArrowRight,
  Calendar,
  MapPin,
  Users,
  HeartHandshake,
  ShieldCheck,
  Bell,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { PublicRoute } from '../../components/PublicHeader';
import { useData } from '../../context/DataContext';
import { formatBDT, formatDhakaDate, getDhakaNowParts } from '../../lib/formatters';
import { computeMonthlySeries } from '../../lib/financialService';
import { FFALogo } from '../../components/FFALogo';
import { SafeImage } from '../../components/SafeImage';

interface HomePageProps {
  onNavigate: (route: PublicRoute) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const {
    members,
    deposits,
    expenses,
    activities,
    events,
    gallery,
    notices,
    associationSettings,
    summary,
  } = useData();

  const { year: currentYear } = getDhakaNowParts();

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members]
  );

  const totalBeneficiaries = useMemo(
    () => activities.reduce((acc, a) => acc + (a.beneficiaries || 0), 0),
    [activities]
  );

  const upcomingEvents = useMemo(
    () => events.filter((e) => e.status === 'Upcoming' || e.status === 'Ongoing'),
    [events]
  );

  const monthlySeries = useMemo(
    () => computeMonthlySeries(deposits, expenses, currentYear),
    [deposits, expenses, currentYear]
  );

  const liveStats = [
    { label: 'Total Members', labelBn: 'মোট সদস্য', value: String(members.length) },
    { label: 'Active Members', labelBn: 'সক্রিয় সদস্য', value: String(activeMembers.length) },
    { label: 'Approved Deposits', labelBn: 'মোট অনুদান জমা', value: formatBDT(summary.totalApprovedDeposits) },
    { label: 'Approved Expenses', labelBn: 'মোট সামাজিক ব্যয়', value: formatBDT(summary.totalApprovedExpenses) },
    { label: 'Current Balance', labelBn: 'বর্তমান তহবিল', value: formatBDT(summary.availableBalance) },
    { label: 'Social Activities', labelBn: 'সম্পন্ন কার্যক্রম', value: String(activities.length) },
    { label: 'Beneficiaries', labelBn: 'উপকৃত মানুষ', value: String(totalBeneficiaries) },
    { label: 'Upcoming Events', labelBn: 'আসন্ন ইভেন্ট', value: String(upcomingEvents.length) },
  ];

  const defaultShowcaseImages = [
    {
      src: '/src/assets/images/activity_winter_blanket_1796299661157.jpg',
      title: 'Winter Clothing Distribution',
      sub: 'উত্তরাঞ্চলে শীতবস্ত্র বিতরণ',
    },
    {
      src: '/src/assets/images/activity_tree_plantation_1796299660946.jpg',
      title: 'Green Campus & Roadside Tree Plantation',
      sub: 'সবুজায়ন ও বৃক্ষরোপণ',
    },
    {
      src: '/src/assets/images/activity_student_support_1796299664426.jpg',
      title: 'Poor Student Educational Support',
      sub: 'দরিদ্র শিক্ষার্থী শিক্ষা সামগ্রী সহায়তা',
    },
    {
      src: '/src/assets/images/gallery_medical_camp_1796299662069.jpg',
      title: 'Free Rural Medical Assistance Camp',
      sub: 'বিনামূল্যে চিকিৎসা ও ঔষধ বিতরণ',
    },
  ];

  return (
    <div className="space-y-20 pb-12">
      {/* 1. HERO SECTION */}
      <section className="relative bg-white border-b border-[#075B43]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-extrabold text-[#172D25] leading-[1.15] tracking-tight">
                {associationSettings.heroHeading || 'বন্ধুত্ব থেকে মানবতার পথে'}
              </h1>

              <p className="text-base sm:text-lg text-[#172D25]/75 leading-relaxed max-w-xl">
                {associationSettings.heroSubheading}
              </p>

              <p className="text-sm font-medium text-[#075B43]">
                {associationSettings.tagline}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  onClick={() => onNavigate('payment')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B] transition-colors whitespace-nowrap shrink-0 shadow-sm"
                >
                  <HeartHandshake className="w-4 h-4" />
                  Donate Now · অনুদান দিন
                </button>
                <button
                  onClick={() => onNavigate('activities')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-[#075B43]/25 bg-[#F3F7F4] text-[#075B43] text-sm font-semibold hover:bg-[#e5efe8] transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Activities
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-72 sm:h-96 lg:h-full min-h-[340px] rounded-2xl overflow-hidden bg-[#075B43]/10 border border-[#075B43]/10">
                <SafeImage
                  src="/src/assets/images/hero_community_bangladesh_1796299660545.jpg"
                  alt="Friends Forever Association volunteers distributing winter relief in Bangladesh"
                  fallbackText="FFA-17 Bangladesh"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#172D25]/80 via-[#172D25]/20 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-6 text-white flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#D9B65B] font-semibold">
                      SSC Batch 2017 Social Welfare
                    </p>
                    <p className="text-base sm:text-lg font-bold mt-1">
                      সামর্থ্য অনুযায়ী মাসিক অনুদান · শতভাগ স্বচ্ছ হিসাব
                    </p>
                  </div>
                  <FFALogo size={42} variant="light" className="shrink-0" />
                </div>
              </div>
            </div>
          </div>

          {/* 2. LIVE STATISTICS STRIP (NEVER HARDCODED) */}
          <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-px bg-[#075B43]/10 rounded-2xl overflow-hidden border border-[#075B43]/15">
            {liveStats.map((stat) => (
              <div key={stat.label} className="bg-white p-4 sm:p-5 flex flex-col justify-between">
                <span className="text-[11px] font-medium text-[#172D25]/60 leading-snug">
                  {stat.labelBn}
                </span>
                <span className="font-mono-num text-lg sm:text-xl font-bold text-[#075B43] mt-2 tabular-nums">
                  {stat.value}
                </span>
                <span className="text-[11px] text-[#172D25]/50 mt-1">{stat.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. ABOUT OUR ASSOCIATION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center bg-white rounded-2xl border border-[#075B43]/12 p-8 lg:p-12">
          <div className="lg:col-span-7 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
              About Our Association · আমাদের পরিচয়
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#172D25]">
              {associationSettings.name} ({associationSettings.shortName})
            </h2>
            <p className="text-base text-[#172D25]/80 leading-relaxed">
              {associationSettings.aboutText}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-[#075B43]/10">
              <div>
                <h3 className="text-sm font-bold text-[#075B43]">স্বেচ্ছা অনুদান</h3>
                <p className="text-xs text-[#172D25]/70 mt-1 leading-relaxed">
                  বাধ্যতামূলক কোনো ফি নেই। প্রত্যেক বন্ধু নিজের সামর্থ্য অনুযায়ী মাসিক অনুদান দেন।
                </p>
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#075B43]">যাচাইকৃত হিসাব</h3>
                <p className="text-xs text-[#172D25]/70 mt-1 leading-relaxed">
                  প্রতিটি পেমেন্ট অ্যাডমিন যাচাইয়ের পর অনুমোদিত হলে তবেই তহবিলে যোগ হয়।
                </p>
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#075B43]">মানবতার সেবা</h3>
                <p className="text-xs text-[#172D25]/70 mt-1 leading-relaxed">
                  শীতবস্ত্র, বৃক্ষরোপণ, চিকিৎসা ও দরিদ্র শিক্ষার্থী সহায়তায় ব্যয় হয় প্রতিটি টাকা।
                </p>
              </div>
            </div>
            <div className="pt-2">
              <button
                onClick={() => onNavigate('about')}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#075B43] hover:text-[#15966B]"
              >
                বিস্তারিত জানুন · Read Full Story
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#F3F7F4] rounded-2xl p-6 sm:p-8 border border-[#075B43]/10 space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#075B43]">
                Live Fund Equation
              </span>
              <ShieldCheck className="w-5 h-5 text-[#15966B]" />
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#172D25]/75">Approved Deposits (অনুমোদিত জমা)</span>
                <span className="font-mono-num font-semibold text-[#075B43] tabular-nums">
                  {formatBDT(summary.totalApprovedDeposits)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#172D25]/75">Approved Expenses (অনুমোদিত ব্যয়)</span>
                <span className="font-mono-num font-semibold text-[#172D25] tabular-nums">
                  - {formatBDT(summary.totalApprovedExpenses)}
                </span>
              </div>
              <div className="pt-3 border-t border-[#075B43]/15 flex items-center justify-between">
                <span className="text-sm font-bold text-[#172D25]">Available Balance (বর্তমান ব্যালেন্স)</span>
                <span className="font-mono-num text-2xl font-bold text-[#075B43] tabular-nums">
                  {formatBDT(summary.availableBalance)}
                </span>
              </div>
            </div>
            <p className="text-xs text-[#172D25]/65 leading-relaxed">
              Pending বা অননুমোদিত পেমেন্ট রিকোয়েস্ট কখনোই তহবিলের হিসেবে যুক্ত হয় না।
            </p>
            <button
              onClick={() => onNavigate('financials')}
              className="w-full py-2.5 px-4 rounded-xl bg-white border border-[#075B43]/20 text-sm font-semibold text-[#075B43] hover:bg-[#075B43] hover:text-white transition-colors"
            >
              Open Financial Transparency Portal
            </button>
          </div>
        </div>
      </section>

      {/* 4. LIVE FINANCIAL OVERVIEW CHART */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
              Financial Transparency · {currentYear}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#172D25] mt-1">
              Monthly Income vs Expenditure
            </h2>
          </div>
          <button
            onClick={() => onNavigate('financials')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#075B43] hover:text-[#15966B] whitespace-nowrap"
          >
            সম্পূর্ণ লেজার দেখুন
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-6">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5ece8" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: '#172D25', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#172D25', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value: unknown) => formatBDT(Number(value) || 0)}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid rgba(7,91,67,0.15)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="income" name="Approved Deposits" fill="#075B43" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expense" name="Approved Expenses" fill="#D9B65B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* 5. RECENT SOCIAL ACTIVITIES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
              Social Welfare
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#172D25] mt-1">
              Recent Social Activities
            </h2>
          </div>
          <button
            onClick={() => onNavigate('activities')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#075B43] hover:text-[#15966B] whitespace-nowrap"
          >
            সব কার্যক্রম দেখুন
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {activities.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {defaultShowcaseImages.map((item) => (
              <div
                key={item.title}
                onClick={() => onNavigate('activities')}
                className="cursor-pointer group bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden hover:shadow-md transition-shadow"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#F3F7F4]">
                  <SafeImage
                    src={item.src}
                    alt={item.title}
                    fallbackText={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-5">
                  <p className="text-xs text-[#15966B] font-medium">FFA-17 Program</p>
                  <h3 className="font-display text-base font-bold text-[#172D25] mt-1">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#172D25]/70 mt-1">{item.sub}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {activities.slice(0, 6).map((act) => (
              <div
                key={act.activityId}
                onClick={() => onNavigate('activities')}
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
                      <span className="font-medium text-[#075B43]">{act.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{act.date}</span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#172D25] mt-1.5">
                      {act.title}
                    </h3>
                    <p className="text-sm text-[#172D25]/75 mt-2 line-clamp-2">{act.description}</p>
                  </div>
                  <div className="pt-4 border-t border-[#075B43]/10 flex items-center justify-between text-xs text-[#172D25]/70">
                    <span>Beneficiaries: <strong className="text-[#172D25] tabular-nums">{act.beneficiaries}</strong></span>
                    <span className="font-mono-num font-semibold text-[#075B43] tabular-nums">
                      {formatBDT(act.totalExpenditure)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 6. UPCOMING EVENTS & 7. LATEST NOTICES SPLIT */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Upcoming Events */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#075B43]/12 p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
                    Events & Reunions
                  </p>
                  <h2 className="font-display text-2xl font-bold text-[#172D25] mt-1">
                    আসন্ন ইভেন্ট ও পুনর্মিলনী
                  </h2>
                </div>
                <button
                  onClick={() => onNavigate('events')}
                  className="text-sm font-semibold text-[#075B43] hover:text-[#15966B]"
                >
                  All Events →
                </button>
              </div>

              {events.length === 0 ? (
                <div className="rounded-xl overflow-hidden border border-[#075B43]/10 bg-[#F3F7F4]">
                  <div className="aspect-[16/9] overflow-hidden">
                    <SafeImage
                      src="/src/assets/images/event_reunion_banner_1796299661268.jpg"
                      alt="SSC Batch 2017 Annual Reunion"
                      fallbackText="FFA-17 Reunion"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-[#172D25]/60">Annual Reunion · Tour · Welfare Camp</p>
                    <h3 className="font-display text-lg font-bold text-[#172D25] mt-1">
                      কোনো নতুন ইভেন্ট প্রকাশিত হলে এখানে দেখা যাবে
                    </h3>
                    <p className="text-sm text-[#172D25]/70 mt-1">
                      পুনর্মিলনী, আনন্দ ভ্রমণ এবং সামাজিক ক্যাম্পেইনের সময়সূচি এখান থেকে জানা যাবে।
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {events.slice(0, 3).map((evt) => (
                    <div
                      key={evt.eventId}
                      onClick={() => onNavigate('events')}
                      className="cursor-pointer p-4 rounded-xl bg-[#F3F7F4] hover:bg-[#e8f1eb] transition-colors flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs text-[#172D25]/65">
                          <span className="font-semibold text-[#075B43]">{evt.eventType}</span>
                          <span aria-hidden="true">·</span>
                          <span>{evt.status}</span>
                        </div>
                        <h3 className="font-display text-base font-bold text-[#172D25]">{evt.title}</h3>
                        <div className="flex flex-wrap items-center gap-4 text-xs text-[#172D25]/70">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-[#15966B]" />
                            {evt.date} {evt.time ? `· ${evt.time}` : ''}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#15966B]" />
                            {evt.venue}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-[#075B43] whitespace-nowrap">
                        Budget: {formatBDT(evt.estimatedBudget)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Latest Notices */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#075B43]/12 p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
                    Notice Board
                  </p>
                  <h2 className="font-display text-2xl font-bold text-[#172D25] mt-1">
                    সর্বশেষ নোটিশ
                  </h2>
                </div>
                <button
                  onClick={() => onNavigate('notices')}
                  className="text-sm font-semibold text-[#075B43] hover:text-[#15966B]"
                >
                  All Notices →
                </button>
              </div>

              {notices.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#F3F7F4] text-center space-y-2">
                  <Bell className="w-8 h-8 text-[#075B43]/40 mx-auto" />
                  <p className="text-sm font-semibold text-[#172D25]">
                    এই মুহূর্তে কোনো নতুন নোটিশ নেই
                  </p>
                  <p className="text-xs text-[#172D25]/65">
                    মাসিক অনুদান, সভা বা পুনর্মিলনী সংক্রান্ত ঘোষণা প্রকাশিত হলে এখানে প্রদর্শিত হবে।
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#075B43]/10">
                  {notices.slice(0, 4).map((notice) => (
                    <div
                      key={notice.noticeId}
                      onClick={() => onNavigate('notices')}
                      className="py-3.5 first:pt-0 last:pb-0 cursor-pointer group"
                    >
                      <div className="flex items-center gap-2 text-xs text-[#172D25]/60">
                        <span
                          className={`font-semibold ${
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
                        <span>{notice.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{notice.date || formatDhakaDate(notice.createdAt)}</span>
                      </div>
                      <h3 className="text-sm font-bold text-[#172D25] group-hover:text-[#075B43] mt-1 transition-colors">
                        {notice.title}
                      </h3>
                      <p className="text-xs text-[#172D25]/70 mt-1 line-clamp-2">
                        {notice.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 8. RECENT GALLERY & FRIENDS DIRECTORY PREVIEW */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Gallery Preview */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-[#075B43]/12 p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
                  Photo Gallery
                </p>
                <h2 className="font-display text-2xl font-bold text-[#172D25] mt-1">
                  স্মৃতির ফ্রেমে FFA-17
                </h2>
              </div>
              <button
                onClick={() => onNavigate('gallery')}
                className="text-sm font-semibold text-[#075B43] hover:text-[#15966B]"
              >
                View Gallery →
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {(gallery.length > 0
                ? gallery.slice(0, 4).map((g) => ({ src: g.coverImage, title: g.title }))
                : defaultShowcaseImages.slice(0, 4)
              ).map((img, i) => (
                <div
                  key={i}
                  onClick={() => onNavigate('gallery')}
                  className="cursor-pointer group relative aspect-[4/3] rounded-xl overflow-hidden bg-[#F3F7F4]"
                >
                  <SafeImage
                    src={img.src}
                    alt={img.title}
                    fallbackText={img.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                  <p className="absolute bottom-2.5 left-3 right-3 text-xs font-medium text-white truncate">
                    {img.title}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Friends & Members Preview */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-[#075B43]/12 p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
                  SSC Batch 2017 Classmates
                </p>
                <h2 className="font-display text-2xl font-bold text-[#172D25] mt-1">
                  বন্ধু ও সদস্যবৃন্দ
                </h2>
              </div>
              <button
                onClick={() => onNavigate('members')}
                className="text-sm font-semibold text-[#075B43] hover:text-[#15966B]"
              >
                Directory ({members.length}) →
              </button>
            </div>

            {members.length === 0 ? (
              <div className="p-8 rounded-xl bg-[#F3F7F4] text-center space-y-2">
                <Users className="w-8 h-8 text-[#075B43]/40 mx-auto" />
                <p className="text-sm font-semibold text-[#172D25]">
                  সদস্য তালিকা শীঘ্রই যুক্ত হবে
                </p>
                <p className="text-xs text-[#172D25]/65">
                  অ্যাডমিন প্যানেল থেকে এসএসসি ব্যাচ ২০১৭-এর সদস্যদের যুক্ত করা হলে এখানে প্রদর্শিত হবে।
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {members.slice(0, 6).map((m) => (
                  <div
                    key={m.memberId}
                    onClick={() => onNavigate('members')}
                    className="cursor-pointer p-4 rounded-xl bg-[#F3F7F4] hover:bg-[#e8f1eb] transition-colors flex items-center gap-3.5"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#075B43] text-white font-bold flex items-center justify-center shrink-0 overflow-hidden">
                      {m.photoURL ? (
                        <img
                          src={m.photoURL}
                          alt={m.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{m.name.slice(0, 2).toUpperCase()}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#172D25] truncate">{m.name}</p>
                      <p className="text-xs text-[#172D25]/65 truncate">
                        {m.memberId} · {m.profession}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 9. CALL TO ACTION BANNER */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#075B43] rounded-2xl p-8 sm:p-12 text-white flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#D9B65B]">
              Together in Friendship, United for Humanity
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              আপনার সামর্থ্য অনুযায়ী মাসিক অনুদানে অংশ নিন
            </h2>
            <p className="text-sm sm:text-base text-white/80 leading-relaxed">
              প্রতিটি ক্ষুদ্র অবদান একজন দরিদ্র শিক্ষার্থীর বই, একজন শীতার্ত মানুষের কম্বল কিংবা কারও জরুরি চিকিৎসার আশা হয়ে দাঁড়ায়।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <button
              onClick={() => onNavigate('payment')}
              className="px-6 py-3.5 rounded-xl bg-[#D9B65B] text-[#172D25] text-sm font-bold hover:bg-[#e4c675] transition-colors whitespace-nowrap"
            >
              অনুদান পাঠান · Submit Payment
            </button>
            <button
              onClick={() => onNavigate('financials')}
              className="px-6 py-3.5 rounded-xl border border-white/30 text-white text-sm font-semibold hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              আর্থিক হিসাব দেখুন
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
