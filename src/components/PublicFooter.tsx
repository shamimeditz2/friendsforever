import React from 'react';
import { Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { FFALogo } from './FFALogo';
import { PublicRoute } from './PublicHeader';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';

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
