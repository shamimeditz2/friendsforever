import React from 'react';
import { ShieldCheck, HeartHandshake, FileCheck2, Users } from 'lucide-react';
import { PublicRoute } from '../../components/PublicHeader';
import { useData } from '../../context/DataContext';
import { FFALogo } from '../../components/FFALogo';

export const AboutPage: React.FC<{ onNavigate: (r: PublicRoute) => void }> = ({ onNavigate }) => {
  const { associationSettings } = useData();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="bg-white rounded-2xl border border-[#075B43]/12 p-8 sm:p-12 space-y-6">
        <div className="flex items-center gap-4">
          <FFALogo size={56} />
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
              SSC Batch {associationSettings.batchYear} · Bangladesh
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#172D25]">
              {associationSettings.name} ({associationSettings.shortName})
            </h1>
          </div>
        </div>

        <p className="text-lg text-[#075B43] font-semibold">
          {associationSettings.heroHeading} — {associationSettings.tagline}
        </p>

        <div className="prose max-w-none text-[#172D25]/80 leading-relaxed space-y-4">
          <p>{associationSettings.aboutText}</p>
          <p>
            আমরা বিশ্বাস করি, বন্ধুত্ব কেবল স্মৃতিচারণের মধ্যে সীমাবদ্ধ নয়—সমাজের অসহায় ও সুবিধাবঞ্চিত মানুষের পাশে দাঁড়ানোর মাধ্যমেই আমাদের বন্ধুত্ব সার্থকতা পায়। কোনো বাধ্যতামূলক মাসিক চাঁদা নির্ধারণ না করে প্রত্যেক সদস্য নিজের সামর্থ্য ও ইচ্ছা অনুযায়ী প্রতি মাসে অথবা বিশেষ প্রয়োজনে অনুদান প্রদান করেন।
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-6 space-y-3">
          <HeartHandshake className="w-7 h-7 text-[#075B43]" />
          <h2 className="font-display text-xl font-bold text-[#172D25]">
            স্বেচ্ছামূলক ও সম্মানজনক অনুদান নীতি
          </h2>
          <p className="text-sm text-[#172D25]/75 leading-relaxed">
            আমাদের সংগঠনে কোনো নির্ধারিত বাধ্যতামূলক চাঁদার পরিমাণ নেই। কেউ কোনো মাসে অনুদান দিতে না পারলে তাকে কখনোই বকেয়া বা খেলাপি হিসেবে চিহ্নিত করা হয় না।
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-6 space-y-3">
          <ShieldCheck className="w-7 h-7 text-[#075B43]" />
          <h2 className="font-display text-xl font-bold text-[#172D25]">
            শতভাগ আর্থিক স্বচ্ছতা ও অডিট ট্রেইল
          </h2>
          <p className="text-sm text-[#172D25]/75 leading-relaxed">
            প্রতিটি অনুমোদিত জমা ও ব্যয় জনসম্মুখে উন্মুক্ত রাখা হয়। কোনো পুরনো হিসাব গোপনে মুছে ফেলা হয় না; সংশোধনের প্রয়োজনে রিভার্সাল এন্ট্রি ও পূর্ণাঙ্গ অডিট লগ সংরক্ষণ করা হয়।
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-6 space-y-3">
          <FileCheck2 className="w-7 h-7 text-[#075B43]" />
          <h2 className="font-display text-xl font-bold text-[#172D25]">
            ম্যানুয়াল ভেরিফিকেশন ও ডিজিটাল রসিদ
          </h2>
          <p className="text-sm text-[#172D25]/75 leading-relaxed">
            বিকাশ, নগদ, রকেট বা ব্যাংক ট্রান্সফারের পর অনুমোদিত অ্যাডমিন/মডারেটর ট্রানজেকশন আইডি যাচাই করে অনুমোদন দিলে তহবিলে যোগ হয় এবং ডিজিটাল রসিদ তৈরি হয়।
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-6 space-y-3">
          <Users className="w-7 h-7 text-[#075B43]" />
          <h2 className="font-display text-xl font-bold text-[#172D25]">
            সদস্যদের তথ্যের গোপনীয়তা
          </h2>
          <p className="text-sm text-[#172D25]/75 leading-relaxed">
            সদস্যদের ফোন নম্বর, ইমেইল এবং ব্যক্তিগত ঠিকানা ডিফল্টভাবে সুরক্ষিত ও গোপন রাখা হয়, কেবল অনুমোদিত সদস্যের সম্মতিতে বা প্রশাসনিক প্রয়োজনে প্রদর্শিত হয়।
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        <button
          onClick={() => onNavigate('payment')}
          className="px-6 py-3 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B] transition-colors"
        >
          মাসিক অনুদান দিন · Donate Now
        </button>
        <button
          onClick={() => onNavigate('financials')}
          className="px-6 py-3 rounded-xl border border-[#075B43]/25 bg-white text-[#075B43] text-sm font-semibold hover:bg-[#F3F7F4] transition-colors"
        >
          আর্থিক রিপোর্ট দেখুন
        </button>
      </div>
    </div>
  );
};
