import { isDirectorRole } from '@future/shared';
import {
  Trophy,
  ArrowLeft,
  Bell,
  ChartNoAxesCombined,
  Calculator,
  CalendarDays,
  CalendarClock,
  Flame,
  Gauge,
  ExternalLink,
  FileText,
  Leaf,
  LogOut,
  Menu,
  QrCode,
  Receipt,
  Settings,
  Users,
  X,
  Type,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../../components/Auth';
import { Brand } from '../../../components/ui';
import { adminApi } from '../../../lib/portal-api';
import { AdminQrScannerModal, type QrScanResult } from '../components/AdminQrScannerModal';
import { AdminPageErrorBoundary } from '../components/AdminPageErrorBoundary';

const navSections = [
  {
    title: 'نظرة عامة',
    items: [
      {
        path: '/admin/dashboard',
        label: 'تحليلات العيادة',
        icon: ChartNoAxesCombined,
        directorOnly: true,
      },
    ],
  },
  {
    title: 'إدارة العيادة',
    items: [
      { path: '/admin', label: 'المواعيد والحجوزات', icon: CalendarDays, directorOnly: false },
      { path: '/admin/expenses', label: 'المصروفات والخزنة', icon: Receipt, directorOnly: false },
      {
        path: '/admin/sessions',
        label: 'جلسات وأجهزة التفتيت',
        icon: Flame,
        directorOnly: false,
      },
      {
        path: '/admin/patients',
        label: 'العملاء والاشتراكات',
        icon: Users,
        directorOnly: false,
      },
      {
        path: '/admin/schedule',
        label: 'أوقات العمل',
        icon: CalendarClock,
        directorOnly: false,
      },
      { path: '/admin/capacity', label: 'سعة العيادة', icon: Gauge, directorOnly: false },
    ],
  },
  {
    title: 'المركز والمحتوى',
    items: [
      { path: '/admin/programs', label: 'البرامج والأسعار', icon: Leaf, directorOnly: false },
      { path: '/admin/articles', label: 'المقالات الطبية', icon: FileText, directorOnly: false },
      { path: '/admin/stories', label: 'قصص وتجارب النجاح', icon: Trophy, directorOnly: false },
    ],
  },
  {
    title: 'الأدوات والإعدادات',
    items: [
      { path: '/admin/bmi', label: 'حاسبة BMI والمؤشرات', icon: Calculator, directorOnly: false },
      { path: '/admin/settings', label: 'إعدادات المركز', icon: Settings, directorOnly: false },
    ],
  },
] as const;

export function AdminLayout() {
  const { user, logout } = useAuth();
  const isDirector = isDirectorRole(user?.role);
  const visibleSections = navSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => isDirector || !item.directorOnly),
    }))
    .filter((section) => section.items.length > 0);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [globalScannerOpen, setGlobalScannerOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Real-time overview counts for pending bookings and customer inquiries
  const overviewQuery = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: adminApi.overview,
    refetchInterval: 15000,
  });

  const pendingAppointments =
    (overviewQuery.data?.pending || 0) + (overviewQuery.data?.changes || 0);
  const newInterests = overviewQuery.data?.newInterests || 0;

  const handleGlobalScan = (res: QrScanResult) => {
    setGlobalScannerOpen(false);
    const target = res.reference || res.patientId || res.phone;
    if (target) {
      navigate(`/admin/patients/${encodeURIComponent(target)}`);
    }
  };

  const closeMenu = () => {
    setOpen(false);
    requestAnimationFrame(() => menuButton.current?.focus());
  };

  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const media = window.matchMedia('(max-width: 1024px)');
    const onResize = () => {
      if (!media.matches) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) closeMenu();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    media.addEventListener('change', onResize);

    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
      media.removeEventListener('change', onResize);
    };
  }, [open]);

  const handleLogout = async () => {
    try {
      await logout('admin');
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      window.location.href = '/login';
    }
  };

  const [zoomLevel, setZoomLevel] = useState<'100' | '110'>(() => {
    try {
      const stored = localStorage.getItem('admin_zoom_level');
      if (stored === '100' || stored === '110') return stored;
    } catch {
      // fallback
    }
    return '110';
  });

  const toggleZoom = () => {
    const next = zoomLevel === '110' ? '100' : '110';
    setZoomLevel(next);
    try {
      localStorage.setItem('admin_zoom_level', next);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    setOpen(false);
    setGlobalScannerOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);
  return (
    <div
      className={`clinic-console ${zoomLevel === '110' ? 'zoom-110' : ''}`}
      data-admin-zoom={zoomLevel}
    >
      <a className="skip-link" href="#admin-main">
        انتقل للمحتوى
      </a>
      {open && (
        <button
          className="console-scrim"
          aria-label="إغلاق القائمة"
          tabIndex={-1}
          onClick={closeMenu}
        />
      )}
      <aside id="console-navigation" className={'console-sidebar ' + (open ? 'is-open' : '')}>
        <div className="console-brand">
          <Brand />
          <button
            className="icon-button console-mobile"
            aria-label="إغلاق القائمة"
            ref={closeButton}
            onClick={closeMenu}
          >
            <X />
          </button>
        </div>
        <nav aria-label={isDirector ? 'لوحة الدكتورة والمدير' : 'لوحة إدارة العيادة'} className="console-nav-sections">
          {visibleSections.map((section, idx) => (
            <div key={idx} className="nav-section-group">
              <span className="console-nav-section-title">{section.title}</span>
              <div className="nav-group-items">
                {section.items.map(({ path, label, icon: Icon }) => {
                  let badgeCount = 0;
                  let badgeType: 'alert' | 'info' = 'alert';
                  if (path === '/admin') {
                    badgeCount = pendingAppointments;
                    badgeType = 'alert';
                  } else if (path === '/admin/patients') {
                    badgeCount = newInterests;
                    badgeType = 'info';
                  }

                  return (
                    <NavLink key={path} to={path} end={path === '/admin'}>
                      <span className="nav-item-icon-box">
                        <Icon size={18} className="nav-item-icon" />
                      </span>
                      <span className="nav-item-label">{label}</span>
                      {badgeCount > 0 && (
                        <span
                          className={`sidebar-notification-badge badge-${badgeType}`}
                          title={
                            path === '/admin'
                              ? `${badgeCount} طلب موعد بانتظار المراجعة والاعتماد`
                              : `${badgeCount} استفسار عميل جديد`
                          }
                        >
                          {badgeCount}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="console-sidebar-bottom">
          {/* Doctor / Clinic Admin Profile Card */}
          <div className="sidebar-doctor-profile-card">
            <div className="doctor-avatar-circle">
              <span className="avatar-text">
                {isDirector ? 'ر' : (user?.name?.trim()?.[0] || 'إ')}
              </span>
            </div>
            <div className="doctor-profile-details">
              <strong className="doctor-name">
                {isDirector ? 'د. رنا ياسر الشورى' : user?.name || 'إدارة العيادة'}
              </strong>
              <span className="doctor-role-tag">
                {isDirector
                  ? `المدير الطبي · ${user?.name || 'المدير العام'}`
                  : 'إدارة العيادة'}
              </span>
            </div>
          </div>

          <div className="sidebar-quick-actions">
            <Link
              to="/"
              className="sidebar-action-btn view-site-btn"
              title="معاينة موقع المركز للجمهور"
            >
              <ExternalLink size={15} />
              <span>عرض الموقع</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="sidebar-action-btn logout-btn"
              title="تسجيل الخروج من لوحة التحكم"
            >
              <LogOut size={15} />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </aside>
      <div className="console-body" inert={open}>
        <header className="console-topbar">
          <div className="row">
            <button
              className="icon-button console-mobile"
              aria-label="فتح قائمة الإدارة"
              aria-expanded={open}
              aria-controls="console-navigation"
              ref={menuButton}
              onClick={() => setOpen(true)}
              style={{ position: 'relative' }}
            >
              <Menu />
              {pendingAppointments + newInterests > 0 && <span className="mobile-burger-badge" />}
            </button>
            <span>
              مركز المستقبل <small>/ {isDirector ? 'لوحة د. رنا (المدير)' : 'لوحة إدارة العيادة'}</small>
            </span>
          </div>
          <div className="console-topbar-actions">
            {pendingAppointments > 0 && (
              <Link
                to="/admin"
                className="topbar-pending-alert-chip"
                title="يوجد طلبات مواعيد جديدة بانتظار المراجعة والاعتماد"
              >
                <span className="topbar-ping-dot">
                  <span className="ping-wave" />
                  <span className="ping-center" />
                </span>
                <Bell size={15} className="topbar-bell-icon" />
                <span className="topbar-chip-text">
                  <span className="chip-badge-count">{pendingAppointments}</span>
                  <span className="chip-badge-label">طلب جديد</span>
                </span>
                <ArrowLeft size={13} className="topbar-chip-arrow" />
              </Link>
            )}

            <button
              type="button"
              className={`topbar-zoom-toggle-btn ${zoomLevel === '110' ? 'is-active' : ''}`}
              onClick={toggleZoom}
              aria-pressed={zoomLevel === '110'}
              aria-label={
                zoomLevel === '110'
                  ? 'حجم الخط كبير، اضغطي للعودة للحجم العادي'
                  : 'حجم الخط عادي، اضغطي للتكبير'
              }
              title={
                zoomLevel === '110'
                  ? 'الخط كبير (110%). اضغطي للحجم العادي'
                  : 'كبّري الخط لراحة العين (110%)'
              }
            >
              <Type size={15} aria-hidden="true" />
              <span className="zoom-label">الخط: {zoomLevel === '110' ? 'كبير' : 'عادي'}</span>
            </button>

            <button
              type="button"
              className="topbar-qr-scan-btn"
              onClick={() => setGlobalScannerOpen(true)}
              title="مسح كود الـ QR لأي مريض وفتح ملفه الطبي فوراً"
            >
              <QrCode size={16} />
              <span>مسح كود المريض (QR)</span>
            </button>
          </div>
        </header>
        <main id="admin-main" className="console-content">
          <AdminPageErrorBoundary key={location.pathname}>
            <Outlet />
          </AdminPageErrorBoundary>
        </main>
      </div>

      <AdminQrScannerModal
        isOpen={globalScannerOpen}
        onClose={() => setGlobalScannerOpen(false)}
        onScanSuccess={handleGlobalScan}
        title="فحص كود المريض الذكي (QR)"
        subtitle="امسحي تذكرة المريض أو كود الحجز بالكاميرا أو ارفعي صورة لفتح ملفه الطبي الشامل فوراً"
      />
    </div>
  );
}
