import React from 'react';
import { Globe, Mail, MapPin, Phone } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { FFALogo } from '../../components/FFALogo';

export const ContactPage: React.FC = () => {
  const { associationSettings } = useData();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
          Get in Touch
        </p>
        <h1 className="font-display text-3xl font-bold text-[#172D25] mt-1">
          যোগাযোগ · Contact Us
        </h1>
        <p className="text-sm text-[#172D25]/70 mt-1">
          এসএসসি ব্যাচ ২০১৭-এর যেকোনো বন্ধু সদস্য হতে চাইলে বা সামাজিক কার্যক্রমে অংশ নিতে চাইলে যোগাযোগ করুন।
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#075B43]/15 p-8 space-y-6">
          <div className="flex items-center gap-3">
            <FFALogo size={44} />
            <div>
              <h2 className="font-display text-xl font-bold text-[#172D25]">
                {associationSettings.name}
              </h2>
              <p className="text-xs text-[#15966B] font-semibold">
                {associationSettings.shortName} · SSC Batch {associationSettings.batchYear}
              </p>
            </div>
          </div>

          <div className="space-y-4 text-sm text-[#172D25]/80">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-[#075B43] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#172D25]">Location</p>
                <p>{associationSettings.address || 'Dhaka, Bangladesh'}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="w-5 h-5 text-[#075B43] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#172D25]">Phone</p>
                <p className="tabular-nums">{associationSettings.phone || '+880 1700-000000'}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="w-5 h-5 text-[#075B43] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#172D25]">Official Email</p>
                <p>{associationSettings.email || 'contact@ffa17-bd.org'}</p>
              </div>
            </div>
            {associationSettings.facebookUrl && (
              <div className="flex items-start gap-3">
                <Globe className="w-5 h-5 text-[#075B43] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#172D25]">Community Page</p>
                  <a
                    href={associationSettings.facebookUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#075B43] underline hover:text-[#15966B]"
                  >
                    {associationSettings.facebookUrl}
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="bg-[#075B43] text-white rounded-2xl p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#D9B65B]">
              SSC Batch 2017 · Bangladesh
            </p>
            <h2 className="font-display text-2xl font-bold">
              বন্ধুত্ব থেকে মানবতার পথে একসাথে এগিয়ে চলুন
            </h2>
            <p className="text-sm text-white/80 leading-relaxed">
              জরুরি চিকিৎসা সহায়তা, শীতবস্ত্র বিতরণ বা নতুন কোনো সামাজিক উদ্যোগের প্রস্তাব দিতে আমাদের সরাসরি ইমেইল বা ফোনে যোগাযোগ করুন।
            </p>
          </div>
          <div className="pt-4 border-t border-white/15 text-xs text-white/75">
            Operating Hours (Asia/Dhaka): Everyday · 09:00 AM – 10:00 PM
          </div>
        </div>
      </div>
    </div>
  );
};
