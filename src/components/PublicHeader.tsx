import React, { useState } from 'react';
import { ChevronDown, Menu, X, ShieldCheck } from 'lucide-react';
import { FFALogo } from './FFALogo';
import { NotificationBellControl } from './NotificationBellControl';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';

export type PublicRoute =
  | 'home'
  | 'about'
  | 'members'
  | 'financials'
  | 'activities'
  | 'gallery'
  | 'events'
  | 'notices'
  | 'payment'
  | 'contact';

interface PublicHeaderProps {
  currentRoute: PublicRoute;
  onNavigate: (route: PublicRoute) => void;
  onOpenPortal: () => void;
}

export const PublicHeader: React.FC<PublicHeaderProps> = ({
  currentRoute,
  onNavigate,
  onOpenPortal,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const { isStaff } = useAuth();
  const { associationSettings } = useData();

  const primaryLinks: { id: PublicRoute; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'members', label: 'Members' },
    { id: 'financials', label: 'Financials' },
    { id: 'activities', label: 'Activities' },
  ];

  const moreLinks: { id: PublicRoute; label: string }[] = [
    { id: 'about', label: 'About Us' },
    { id: 'gallery', label: 'Gallery' },
    { id: 'events', label: 'Events' },
    { id: 'notices', label: 'Notice Board' },
    { id: 'contact', label: 'Contact' },
  ];

  const allMobileLinks: { id: PublicRoute; label: string; labelBn: string }[] = [
    { id: 'home', label: 'Home', labelBn: 'হোম' },
    { id: 'about', label: 'About Us', labelBn: 'আমাদের সম্পর্কে' },
    { id: 'members', label: 'Members', labelBn: 'সদস্যবৃন্দ' },
    { id: 'financials', label: 'Financial Reports', labelBn: 'আর্থিক হিসাব' },
    { id: 'activities', label: 'Activities', labelBn: 'সামাজিক কার্যক্রম' },
    { id: 'gallery', label: 'Gallery', labelBn: 'গ্যালারি' },
    { id: 'events', label: 'Events', labelBn: 'ইভেন্ট' },
    { id: 'notices', label: 'Notice Board', labelBn: 'নোটিশ বোর্ড' },
    { id: 'payment', label: 'Monthly Donations', labelBn: 'মাসিক অনুদান' },
    { id: 'contact', label: 'Contact', labelBn: 'যোগাযোগ' },
  ];

  const handleNav = (id: PublicRoute) => {
    onNavigate(id);
    setMobileOpen(false);
    setMoreOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#075B43]/10 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Title (Single-line) */}
        <button
          onClick={() => handleNav('home')}
          className="flex items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#075B43] rounded-lg whitespace-nowrap shrink-0"
        >
          <FFALogo size={36} />
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-[#172D25] whitespace-nowrap shrink-0">
            {associationSettings.name || 'Friends Forever Association'}
          </span>
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#172D25]/75">
          {primaryLinks.map((link) => (
            <button
              key={link.id}
              onClick={() => handleNav(link.id)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                currentRoute === link.id
                  ? 'text-[#075B43] border-[#075B43] font-semibold'
                  : 'border-transparent hover:text-[#075B43] hover:border-[#075B43]/30'
              }`}
            >
              {link.label}
            </button>
          ))}

          <div className="relative">
            <button
              onClick={() => setMoreOpen((v) => !v)}
              className={`inline-flex items-center gap-1 py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                moreLinks.some((m) => m.id === currentRoute)
                  ? 'text-[#075B43] border-[#075B43] font-semibold'
                  : 'border-transparent hover:text-[#075B43]'
              }`}
            >
              More
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {moreOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMoreOpen(false)} />
                <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl border border-[#075B43]/15 shadow-lg py-2 z-20">
                  {moreLinks.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => handleNav(item.id)}
                      className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                        currentRoute === item.id
                          ? 'bg-[#F3F7F4] text-[#075B43] font-semibold'
                          : 'text-[#172D25]/80 hover:bg-[#F3F7F4] hover:text-[#075B43]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                  <div className="my-1 border-t border-[#075B43]/10" />
                  <button
                    onClick={() => {
                      setMoreOpen(false);
                      onOpenPortal();
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-[#075B43] font-medium hover:bg-[#F3F7F4] flex items-center gap-2"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {isStaff ? 'Admin Dashboard' : 'Admin / Staff Login'}
                  </button>
                </div>
              </>
            )}
          </div>
        </nav>

        {/* Zone 3: Alert Bell + 1 Primary Action + Mobile Hamburger */}
        <div className="flex items-center gap-2.5 shrink-0">
          <NotificationBellControl onGoToPayment={() => handleNav('payment')} />
          <button
            onClick={() => handleNav('payment')}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B] transition-colors whitespace-nowrap shrink-0 shadow-sm"
          >
            Donate Now
          </button>

          <button
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle Menu"
            className="lg:hidden p-2 rounded-xl border border-[#075B43]/15 text-[#172D25] hover:bg-[#F3F7F4] min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-white border-b border-[#075B43]/15 px-4 py-4 space-y-1 max-h-[80vh] overflow-y-auto">
          {allMobileLinks.map((item) => (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                currentRoute === item.id
                  ? 'bg-[#075B43] text-white'
                  : 'text-[#172D25] hover:bg-[#F3F7F4]'
              }`}
            >
              <span>{item.label}</span>
              <span className="text-xs opacity-75">{item.labelBn}</span>
            </button>
          ))}
          <div className="pt-3 border-t border-[#075B43]/10 flex flex-col gap-2">
            <button
              onClick={() => handleNav('payment')}
              className="w-full py-3 rounded-xl bg-[#075B43] text-white text-sm font-semibold"
            >
              অনুদান দিন · Donate Now
            </button>
            <button
              onClick={() => {
                setMobileOpen(false);
                onOpenPortal();
              }}
              className="w-full py-3 rounded-xl border border-[#075B43]/25 text-[#075B43] text-sm font-semibold flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              {isStaff ? 'Admin Dashboard' : 'Admin / Moderator Portal'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
