import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider } from './context/DataContext';
import { GoogleSheetsProvider } from './context/GoogleSheetsContext';
import { AlertProvider } from './context/AlertContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicHeader, PublicRoute } from './components/PublicHeader';
import { PublicFooter } from './components/PublicFooter';
import { WhatsAppFloatingButton } from './components/WhatsAppFloatingButton';
import { MonthlyReminderBanner } from './components/MonthlyReminderBanner';
import { HomePage } from './pages/public/HomePage';
import { AboutPage } from './pages/public/AboutPage';
import { MembersPage } from './pages/public/MembersPage';
import { FinancialReportsPage } from './pages/public/FinancialReportsPage';
import { ActivitiesPage } from './pages/public/ActivitiesPage';
import { GalleryPage } from './pages/public/GalleryPage';
import { EventsPage } from './pages/public/EventsPage';
import { NoticesPage } from './pages/public/NoticesPage';
import { PaymentPortalPage } from './pages/public/PaymentPortalPage';
import { ContactPage } from './pages/public/ContactPage';
import { AdminLoginScreen } from './pages/admin/AdminLoginScreen';
import { AdminDashboardLayout } from './pages/admin/AdminDashboardLayout';

const AppRouter: React.FC = () => {
  const { authReady, isStaff } = useAuth();
  const [mode, setMode] = useState<'public' | 'portal'>('public');
  const [publicRoute, setPublicRoute] = useState<PublicRoute>(() => {
    try {
      const p = new URLSearchParams(window.location.search).get('page');
      if (p === 'payment') return 'payment';
    } catch {
      // ignore
    }
    return 'home';
  });

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('page')) {
        url.searchParams.delete('page');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // ignore
    }
  }, []);

  if (mode === 'portal') {
    if (!authReady) {
      return (
        <div className="min-h-screen bg-[#F3F7F4] flex items-center justify-center text-sm font-medium text-[#075B43]">
          Loading FFA-17 Console...
        </div>
      );
    }
    if (!isStaff) {
      return <AdminLoginScreen onBackToSite={() => setMode('public')} />;
    }
    return <AdminDashboardLayout onBackToSite={() => setMode('public')} />;
  }

  const renderPublicPage = () => {
    switch (publicRoute) {
      case 'home':
        return <HomePage onNavigate={setPublicRoute} />;
      case 'about':
        return <AboutPage onNavigate={setPublicRoute} />;
      case 'members':
        return <MembersPage />;
      case 'financials':
        return <FinancialReportsPage />;
      case 'activities':
        return <ActivitiesPage />;
      case 'gallery':
        return <GalleryPage />;
      case 'events':
        return <EventsPage />;
      case 'notices':
        return <NoticesPage />;
      case 'payment':
        return <PaymentPortalPage />;
      case 'contact':
        return <ContactPage />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F7F4] text-[#172D25]">
      <PublicHeader
        currentRoute={publicRoute}
        onNavigate={setPublicRoute}
        onOpenPortal={() => setMode('portal')}
      />
      <MonthlyReminderBanner onDonateClick={() => setPublicRoute('payment')} />
      <main className="flex-1">{renderPublicPage()}</main>
      <PublicFooter onNavigate={setPublicRoute} onOpenPortal={() => setMode('portal')} />
      <WhatsAppFloatingButton />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <DataProvider>
          <GoogleSheetsProvider>
            <AlertProvider>
              <AppRouter />
            </AlertProvider>
          </GoogleSheetsProvider>
        </DataProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
