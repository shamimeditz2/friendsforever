import React, { useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Calendar,
  CloudUpload,
  FileSpreadsheet,
  FolderKanban,
  Globe,
  HardDrive,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Receipt,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useAlerts } from '../../context/AlertContext';
import { FFALogo } from '../../components/FFALogo';
import { AdminTab, DashboardOverview } from './DashboardOverview';
import { MembersManager } from './MembersManager';
import { DepositsManager } from './DepositsManager';
import { PaymentRequestsManager } from './PaymentRequestsManager';
import { ExpensesManager } from './ExpensesManager';
import {
  ActivitiesManager,
  EventsManager,
  GalleryManager,
  NoticesManager,
} from './ContentManagers';
import { RolesAndUsersManager } from './RolesAndUsersManager';
import { ReportsCenter } from './ReportsCenter';
import { GoogleSheetsBackupManager } from './GoogleSheetsBackupManager';
import { DriveStorageManager } from './DriveStorageManager';
import { AuditLogsViewer } from './AuditLogsViewer';
import { SettingsPanel } from './SettingsPanel';
import { markAllNotificationsRead, markNotificationRead } from '../../lib/dbService';
import { formatDhakaDateTime, toDateFromFirestore } from '../../lib/formatters';

interface AdminDashboardLayoutProps {
  onBackToSite: () => void;
}

export const AdminDashboardLayout: React.FC<AdminDashboardLayoutProps> = ({ onBackToSite }) => {
  const { user, userProfile, role, isSuperAdmin, isAdmin, hasPermission, logout } = useAuth();
  const { notifications, unreadNotificationCount, pendingPaymentCount } = useData();
  const { isActive: deviceAlertsOn, enableAlerts, disableAlerts } = useAlerts();

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');

  const sortedNotifications = useMemo(() => {
    return [...notifications].sort((a, b) => {
      const ta = toDateFromFirestore(a.createdAt)?.getTime() || 0;
      const tb = toDateFromFirestore(b.createdAt)?.getTime() || 0;
      return tb - ta;
    });
  }, [notifications]);

  const handleToggleNotifications = () => {
    setNotifOpen((prev) => {
      const next = !prev;
      if (next && user?.uid && unreadNotificationCount > 0) {
        markAllNotificationsRead(notifications, user.uid);
      }
      return next;
    });
  };

  const navItems: {
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    visible: boolean;
    badge?: number;
  }[] = useMemo(
    () => [
      { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" />, visible: true },
      { id: 'members', label: 'Members', icon: <Users className="w-4 h-4" />, visible: true },
      { id: 'deposits', label: 'Deposits', icon: <Wallet className="w-4 h-4" />, visible: true },
      { id: 'expenses', label: 'Expenses', icon: <Receipt className="w-4 h-4" />, visible: true },
      {
        id: 'paymentRequests',
        label: 'Payment Requests',
        icon: <ShieldCheck className="w-4 h-4" />,
        visible: true,
        badge: pendingPaymentCount,
      },
      {
        id: 'activities',
        label: 'Activities',
        icon: <Activity className="w-4 h-4" />,
        visible: hasPermission('manage_activities') || isAdmin,
      },
      {
        id: 'gallery',
        label: 'Gallery',
        icon: <ImageIcon className="w-4 h-4" />,
        visible: hasPermission('manage_gallery') || isAdmin,
      },
      {
        id: 'events',
        label: 'Events',
        icon: <Calendar className="w-4 h-4" />,
        visible: hasPermission('manage_events') || isAdmin,
      },
      {
        id: 'notices',
        label: 'Notices',
        icon: <Megaphone className="w-4 h-4" />,
        visible: hasPermission('manage_notices') || isAdmin,
      },
      {
        id: 'admins',
        label: 'Admin Management',
        icon: <UserCog className="w-4 h-4" />,
        visible: isSuperAdmin,
      },
      {
        id: 'moderators',
        label: 'Moderator Management',
        icon: <FolderKanban className="w-4 h-4" />,
        visible: isAdmin,
      },
      {
        id: 'reports',
        label: 'Reports',
        icon: <FileSpreadsheet className="w-4 h-4" />,
        visible: hasPermission('manage_reports') || isAdmin,
      },
      {
        id: 'googleSheets',
        label: 'Google Sheets Backup',
        icon: <CloudUpload className="w-4 h-4" />,
        visible: hasPermission('manage_reports') || hasPermission('manage_settings') || isAdmin,
      },
      {
        id: 'driveStorage',
        label: 'Drive Storage',
        icon: <HardDrive className="w-4 h-4" />,
        visible: true,
      },
      {
        id: 'auditLogs',
        label: 'Audit Logs',
        icon: <ShieldAlert className="w-4 h-4" />,
        visible: isAdmin,
      },
      {
        id: 'settings',
        label: 'Settings',
        icon: <Settings className="w-4 h-4" />,
        visible: hasPermission('manage_settings') || hasPermission('manage_payment_settings') || isSuperAdmin,
      },
    ],
    [hasPermission, isAdmin, isSuperAdmin, pendingPaymentCount]
  );

  const visibleNav = useMemo(
    () =>
      navItems.filter(
        (n) => n.visible && (!quickSearch.trim() || n.label.toLowerCase().includes(quickSearch.toLowerCase()))
      ),
    [navItems, quickSearch]
  );

  const handleSelectTab = (id: AdminTab) => {
    setActiveTab(id);
    setSidebarOpen(false);
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardOverview onSelectTab={handleSelectTab} />;
      case 'members':
        return <MembersManager />;
      case 'deposits':
        return <DepositsManager />;
      case 'paymentRequests':
        return <PaymentRequestsManager />;
      case 'expenses':
        return <ExpensesManager />;
      case 'activities':
        return <ActivitiesManager />;
      case 'gallery':
        return <GalleryManager />;
      case 'events':
        return <EventsManager />;
      case 'notices':
        return <NoticesManager />;
      case 'admins':
        return isSuperAdmin ? <RolesAndUsersManager mode="admins" /> : <DashboardOverview onSelectTab={handleSelectTab} />;
      case 'moderators':
        return isAdmin ? <RolesAndUsersManager mode="moderators" /> : <DashboardOverview onSelectTab={handleSelectTab} />;
      case 'reports':
        return <ReportsCenter onOpenGoogleSheets={() => handleSelectTab('googleSheets')} />;
      case 'googleSheets':
        return <GoogleSheetsBackupManager />;
      case 'driveStorage':
        return <DriveStorageManager />;
      case 'auditLogs':
        return isAdmin ? <AuditLogsViewer /> : <DashboardOverview onSelectTab={handleSelectTab} />;
      case 'settings':
        return <SettingsPanel />;
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F7F4] flex">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-[#075B43] text-white flex flex-col transition-transform duration-200 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/15">
          <div className="flex items-center gap-2.5">
            <FFALogo size={32} variant="light" />
            <div>
              <p className="font-display text-sm font-bold leading-tight">FFA-17 Console</p>
              <p className="text-[11px] text-[#D9B65B] uppercase font-semibold">
                {role.replace('_', ' ')}
              </p>
            </div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNav.map((item) => (
            <button
              key={item.id}
              onClick={() => handleSelectTab(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                activeTab === item.id
                  ? 'bg-white text-[#075B43] font-semibold'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className={`text-[11px] font-mono-num font-bold px-2 py-0.5 rounded-md ${
                    activeTab === item.id ? 'bg-[#075B43] text-white' : 'bg-[#D9B65B] text-[#172D25]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-white/15 space-y-2">
          <button
            onClick={onBackToSite}
            className="w-full flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-white/85 hover:bg-white/10"
          >
            <Globe className="w-4 h-4" />
            Public Website
          </button>
          <button
            onClick={logout}
            className="w-full flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-[#D9B65B] hover:bg-white/10"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="h-16 bg-white border-b border-[#075B43]/12 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 flex-1">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[#075B43]/15"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative max-w-xs w-full hidden sm:block">
              <Search className="w-4 h-4 text-[#172D25]/45 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Filter modules..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-[#075B43]/15 text-xs bg-[#F3F7F4]"
              />
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Staff Notifications */}
            <div className="relative">
              <button
                onClick={handleToggleNotifications}
                className="relative p-2 rounded-xl border border-[#075B43]/15 hover:bg-[#F3F7F4]"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4 text-[#172D25]" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-[#D9B65B] text-[#172D25] text-[10px] font-bold px-1.5 rounded-md">
                    {unreadNotificationCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-[#075B43]/15 shadow-lg p-4 z-20 space-y-3 max-h-96 overflow-y-auto">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-[#172D25]">Staff Alerts</h3>
                      <span className="text-xs text-[#075B43] font-semibold">
                        {pendingPaymentCount} pending payments
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F3F7F4] border border-[#075B43]/15 text-[11px]">
                      <span className="font-semibold text-[#172D25]">
                        Phone Push Alerts: {deviceAlertsOn ? 'ON' : 'OFF'}
                      </span>
                      <button
                        type="button"
                        onClick={() => (deviceAlertsOn ? disableAlerts() : enableAlerts())}
                        className={`px-2.5 py-1 rounded-lg font-bold ${
                          deviceAlertsOn
                            ? 'bg-white border border-red-200 text-red-700'
                            : 'bg-[#075B43] text-white'
                        }`}
                      >
                        {deviceAlertsOn ? 'Turn Off' : 'Enable'}
                      </button>
                    </div>
                    {sortedNotifications.length === 0 ? (
                      <p className="text-xs text-[#172D25]/60 py-4 text-center">No recent alerts.</p>
                    ) : (
                      sortedNotifications.slice(0, 8).map((n) => (
                        <div
                          key={n.notificationId}
                          onClick={() => {
                            if (user?.uid) markNotificationRead(n.notificationId, n.readBy || [], user.uid);
                            if (n.type === 'payment_request') handleSelectTab('paymentRequests');
                            setNotifOpen(false);
                          }}
                          className="cursor-pointer p-3 rounded-xl bg-[#F3F7F4] hover:bg-[#e5efe9] text-xs space-y-1"
                        >
                          <p className="font-bold text-[#075B43]">{n.title}</p>
                          <p className="text-[#172D25]/80">{n.message}</p>
                          <p className="text-[10px] text-[#172D25]/50">
                            {formatDhakaDateTime(n.createdAt)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="text-right hidden sm:block">
              <p className="text-xs font-bold text-[#172D25]">
                {userProfile?.name || user?.displayName || 'Staff'}
              </p>
              <p className="text-[11px] text-[#15966B] font-medium">{user?.email}</p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">{renderContent()}</main>
      </div>
    </div>
  );
};
