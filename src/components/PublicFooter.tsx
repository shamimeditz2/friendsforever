import React from 'react';
import { Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { FFALogo } from './FFALogo';
import { PublicRoute } from './PublicHeader';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { sanitizeExternalUrl } from '../lib/formatters';

interface PublicFooterProps {
  onNavigate: (route: PublicRoute) => void;
  onOpenPortal: () => void;
}

export const PublicFooter: React.FC<PublicFooterProps> = ({ onNavigate, onOpenPortal }) => {
  const { associationSettings } = useData();
  const { isStaff } = useAuth();

  const handleNav = (r: PublicRoute) => {
    onNavigate(r);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const facebookHref = sanitizeExternalUrl(associationSettings.facebookUrl);
  const whatsappHref = sanitizeExternalUrl(associationSettings.whatsappUrl);
  const youtubeHref = sanitizeExternalUrl(associationSettings.youtubeUrl);
  const instagramHref = sanitizeExternalUrl(associationSettings.instagramUrl);
  const hasSocialLinks = Boolean(facebookHref || whatsappHref || youtubeHref || instagramHref);

  return (
    <footer className="bg-[#075B43] text-white mt-20 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <FFALogo size={44} variant="light" />
              <div>
                <h3 className="font-display text-lg font-bold text-white leading-tight">
                  {associationSettings.name}
                </h3>
                <p className="text-xs text-[#D9B65B] font-medium">
                  {associationSettings.shortName} · SSC Batch {associationSettings.batchYear}
                </p>
              </div>
            </div>
            <p className="text-sm text-white/80 leading-relaxed">
              {associationSettings.tagline} — বন্ধুত্বের বন্ধনকে মানবিক কল্যাণে রূপান্তরিত করার একটি স্বচ্ছ ও অলাভজনক প্রয়াস।
            </p>

            {hasSocialLinks && (
              <div className="pt-1 space-y-2.5">
                <p className="text-xs font-semibold text-[#D9B65B] uppercase tracking-wider">
                  Connect With Us
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  {facebookHref && (
                    <a
                      href={facebookHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Facebook Page"
                      title="Visit Facebook Page"
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-[#1877F2] text-white border border-white/15 hover:border-transparent text-xs font-semibold transition-all"
                    >
                      <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                        <path d="M22 12.07C22 6.49 17.52 2 12 2S2 6.49 2 12.07c0 5.02 3.66 9.18 8.44 9.93v-7.03H7.9v-2.9h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.1 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.89h2.77l-.44 2.9h-2.33V22c4.78-.75 8.43-4.91 8.43-9.93Z" />
                      </svg>
                      <span>Facebook</span>
                    </a>
                  )}
                  {whatsappHref && (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="WhatsApp Group"
                      title="Join WhatsApp Group"
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-[#25D366] text-white border border-white/15 hover:border-transparent text-xs font-semibold transition-all"
                    >
                      <svg viewBox="0 0 32 32" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                        <path d="M16.004 2.667C8.64 2.667 2.667 8.64 2.667 16.004c0 2.353.615 4.651 1.784 6.675L2.56 29.59l7.087-1.859a13.28 13.28 0 0 0 6.357 1.61h.005c7.361 0 13.334-5.973 13.334-13.337 0-3.562-1.387-6.91-3.905-9.429a13.248 13.248 0 0 0-9.434-3.908Zm7.767 18.969c-.329.926-1.918 1.768-2.66 1.878-.68.101-1.542.144-2.487-.156-.573-.182-1.309-.426-2.253-.833-3.963-1.711-6.55-5.7-6.748-5.964-.198-.263-1.61-2.143-1.61-4.088 0-1.946 1.02-2.902 1.382-3.297.362-.396.79-.495 1.054-.495.263 0 .527.003.757.014.243.012.569-.092.89.679.329.79 1.12 2.735 1.219 2.933.099.198.165.429.033.692-.132.264-.198.429-.395.66-.198.23-.416.515-.594.692-.198.197-.404.411-.173.807.23.395 1.024 1.69 2.199 2.737 1.51 1.346 2.782 1.763 3.178 1.961.396.197.626.165.857-.099.23-.264.988-1.153 1.251-1.549.264-.396.527-.33.89-.198.362.132 2.306 1.087 2.702 1.285.396.198.659.297.757.462.099.165.099.956-.23 1.882Z" />
                      </svg>
                      <span>WhatsApp</span>
                    </a>
                  )}
                  {youtubeHref && (
                    <a
                      href={youtubeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="YouTube Channel"
                      title="Visit YouTube Channel"
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-[#FF0000] text-white border border-white/15 hover:border-transparent text-xs font-semibold transition-all"
                    >
                      <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                        <path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.93 4.78 12 4.78 12 4.78s-5.93 0-7.64.46a2.75 2.75 0 0 0-1.94 1.95A28.7 28.7 0 0 0 2 12a28.7 28.7 0 0 0 .42 4.81 2.75 2.75 0 0 0 1.94 1.95c1.71.46 7.64.46 7.64.46s5.93 0 7.64-.46a2.75 2.75 0 0 0 1.94-1.95A28.7 28.7 0 0 0 22 12a28.7 28.7 0 0 0-.42-4.81ZM10 15.17V8.83L15.5 12 10 15.17Z" />
                      </svg>
                      <span>YouTube</span>
                    </a>
                  )}
                  {instagramHref && (
                    <a
                      href={instagramHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Instagram"
                      title="Visit Instagram"
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-[#E1306C] text-white border border-white/15 hover:border-transparent text-xs font-semibold transition-all"
                    >
                      <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                        <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 2A3.75 3.75 0 0 0 4 7.75v8.5A3.75 3.75 0 0 0 7.75 20h8.5A3.75 3.75 0 0 0 20 16.25v-8.5A3.75 3.75 0 0 0 16.25 4h-8.5Zm9.5 1.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
                      </svg>
                      <span>Instagram</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          <div>
            <h4 className="text-sm font-semibold text-[#D9B65B] mb-4">Quick Links</h4>
            <ul className="space-y-2.5 text-sm text-white/80">
              <li>
                <button onClick={() => handleNav('about')} className="hover:text-white transition-colors">
                  About Us
                </button>
              </li>
              <li>
                <button onClick={() => handleNav('members')} className="hover:text-white transition-colors">
                  Members
                </button>
              </li>
              <li>
                <button onClick={() => handleNav('financials')} className="hover:text-white transition-colors">
                  Financial Reports
                </button>
              </li>
              <li>
                <button onClick={() => handleNav('activities')} className="hover:text-white transition-colors">
                  Activities
                </button>
              </li>
              <li>
                <button onClick={() => handleNav('payment')} className="hover:text-white transition-colors">
                  Monthly Donations
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-[#D9B65B] mb-4">Community & Updates</h4>
            <ul className="space-y-2.5 text-sm text-white/80">
              <li>
                <button onClick={() => handleNav('gallery')} className="hover:text-white transition-colors">
                  Photo Gallery
                </button>
              </li>
              <li>
                <button onClick={() => handleNav('events')} className="hover:text-white transition-colors">
                  Events
                </button>
              </li>
              <li>
                <button onClick={() => handleNav('notices')} className="hover:text-white transition-colors">
                  Notice Board
                </button>
              </li>
              <li>
                <button onClick={() => handleNav('contact')} className="hover:text-white transition-colors">
                  Contact Us
                </button>
              </li>
              <li>
                <button
                  onClick={onOpenPortal}
                  className="inline-flex items-center gap-1.5 text-[#D9B65B] hover:text-white transition-colors font-medium"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {isStaff ? 'Admin Console' : 'Admin / Moderator Login'}
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-3 text-sm text-white/80">
            <h4 className="text-sm font-semibold text-[#D9B65B] mb-4">Contact</h4>
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#D9B65B] mt-0.5 shrink-0" />
              <span>{associationSettings.address || 'Dhaka, Bangladesh'}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-[#D9B65B] shrink-0" />
              <span className="tabular-nums">{associationSettings.phone || '+880 1700-000000'}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-[#D9B65B] shrink-0" />
              <span>{associationSettings.email || 'contact@ffa17-bd.org'}</span>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/80">
          <p>© 2026 Friends Forever Association</p>
          <p>
            Made With Love By -{' '}
            <a
              href="https://www.facebook.com/shamim.editx"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#D9B65B] font-semibold hover:underline"
            >
              SHAMIM
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
};
