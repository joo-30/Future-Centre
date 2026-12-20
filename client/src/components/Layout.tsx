import { normalizePhone } from '@future/shared';
import { ArrowLeft, CalendarDays, LogIn, Menu, Phone, UserRound, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useCatalog } from '../hooks/useCatalog';
import { useMobileHideOnScroll } from '../hooks/useMobileHideOnScroll';
import { whatsappUrl } from '../lib/api';
import { useAuth } from './Auth';
import { Footer } from './Footer';
import { WhatsAppIcon } from './icons/WhatsAppIcon';
import { PwaInstallButton } from './pwa/PwaInstallButton';
import { NotificationBell } from './notifications/NotificationBell';
import { Brand, ButtonLink } from './ui';

const links = [
  ['/', 'الرئيسية'],
  ['/about', 'عن المركز'],
  ['/programs', 'برامجنا'],
  ['/articles', 'مقالات ونصائح'],
  ['/contact', 'تواصل معنا'],
];

export function Layout() {
  const { user } = useAuth();
  const headerRef = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const location = useLocation();
  const { data } = useCatalog();
  const { hidden: isMobileHeaderHidden } = useMobileHideOnScroll({
    disabled: menu || notifOpen,
    resetKey: location.pathname,
    headerRef,
  });

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 380);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const footerEl = document.getElementById('site-footer');
    if (!footerEl || typeof IntersectionObserver === 'undefined') {
      setFooterVisible(false);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setFooterVisible(entry.isIntersecting);
      },
      { threshold: 0.02 },
    );
    observer.observe(footerEl);
    return () => observer.disconnect();
  }, [location.pathname]);

  useEffect(() => {
    setMenu(false);
    setScrolled(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  useEffect(() => {
    if (!menu) return;
    const fn = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]'))
        return;
      setMenu(false);
      menuButton.current?.focus();
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [menu]);

  return (
    <>
      <a className="skip-link" href="#main-content">
        انتقلي إلى المحتوى
      </a>
      <header
        ref={headerRef}
        className={[
          'site-head',
          location.pathname === '/' ? 'site-head-home' : '',
          isMobileHeaderHidden ? 'is-mobile-hidden' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="site-head-container">
          <Brand />
          <nav className="nav-capsule" aria-label="التنقل الرئيسي">
            {links.map(([to, t]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) => `nav-capsule-link ${isActive ? 'is-active' : ''}`}
              >
                <span>{t}</span>
              </NavLink>
            ))}
          </nav>
          <div className="head-actions">
            {user ? (
              <>
                <NotificationBell className="is-desktop-head" />
                <Link to="/account" className="head-auth-pill is-patient" title="حسابي">
                  <UserRound size={16} />
                  <span>حسابي</span>
                </Link>
              </>
            ) : (
              <Link to="/login" className="head-auth-pill is-guest" title="تسجيل الدخول">
                <LogIn size={16} />
                <span>تسجيل الدخول</span>
              </Link>
            )}
            <ButtonLink to="/booking" className="head-cta-btn">
              احجزي موعدك
            </ButtonLink>
          </div>
          <div className="mobile-header-tools">
            {user && <NotificationBell className="is-mobile-head" onOpenChange={setNotifOpen} />}
            <button
              type="button"
              className="menu-mobile icon-button"
              ref={menuButton}
              aria-expanded={menu}
              aria-controls="mobile-navigation"
              aria-label={menu ? 'إغلاق القائمة' : 'فتح القائمة'}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setMenu((prev) => !prev);
              }}
            >
              {menu ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </header>
      {menu && (
        <>
          <div className="mobile-nav-backdrop" onClick={() => setMenu(false)} aria-hidden="true" />
          <nav id="mobile-navigation" className="mobile-navigation" aria-label="قائمة الهاتف">
            {links.map(([to, t]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `mobile-nav-link ${isActive ? 'active is-active' : ''}`
                }
                onClick={() => setMenu(false)}
              >
                {({ isActive }) => (
                  <>
                    <span className="nav-link-label">
                      <span className="nav-title">{t}</span>
                      {isActive && <span className="nav-current-pill">الصفحة الحالية</span>}
                    </span>
                    <div className="nav-link-meta">
                      {isActive && <span className="nav-active-dot" aria-hidden="true" />}
                      <ArrowLeft size={18} />
                    </div>
                  </>
                )}
              </NavLink>
            ))}
            <NavLink
              to={user ? '/account' : '/login'}
              className={({ isActive }) =>
                `mobile-nav-link mobile-nav-auth-link ${user ? 'is-user' : 'is-guest'} ${isActive ? 'active is-active' : ''}`
              }
              onClick={() => setMenu(false)}
            >
              {({ isActive }) => (
                <>
                  <span className="nav-link-label">
                    <span className="mobile-nav-auth-icon" aria-hidden="true">
                      {user ? <UserRound size={17} /> : <LogIn size={17} />}
                    </span>
                    <span className="nav-title">{user ? 'حسابي' : 'تسجيل الدخول'}</span>
                    {isActive && <span className="nav-current-pill">الصفحة الحالية</span>}
                  </span>
                  <div className="nav-link-meta">
                    {isActive && <span className="nav-active-dot" aria-hidden="true" />}
                    <ArrowLeft size={18} />
                  </div>
                </>
              )}
            </NavLink>
            <div className="mobile-nav-pwa-wrap" onClick={() => setMenu(false)}>
              <PwaInstallButton variant="mobile" />
            </div>
            <ButtonLink
              to="/booking"
              className={location.pathname === '/booking' ? 'btn-nav-active' : ''}
              onClick={() => setMenu(false)}
            >
              احجزي موعدك
            </ButtonLink>
          </nav>
        </>
      )}
      <div id="main-content" tabIndex={-1}>
        <Outlet />
      </div>
      <Footer />
      {data?.clinic.whatsapp &&
        (location.pathname !== '/' || scrolled) &&
        !location.pathname.startsWith('/booking') &&
        !location.pathname.startsWith('/account') &&
        !location.pathname.startsWith('/admin') &&
        !location.pathname.startsWith('/login') && (
          <a
            className={`whatsapp site-whatsapp${footerVisible ? ' is-footer-hidden' : ''}`}
            href={whatsappUrl(data.clinic.whatsapp, 'أهلاً، أود الاستفسار عن خدمات مركز المستقبل.')}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="تواصلي مع مركز المستقبل على واتساب"
            aria-hidden={footerVisible}
            tabIndex={footerVisible ? -1 : undefined}
          >
            <WhatsAppIcon size={30} color="#ffffff" />
          </a>
        )}
      {!location.pathname.startsWith('/booking') &&
        !location.pathname.startsWith('/account') &&
        !location.pathname.startsWith('/admin') &&
        !location.pathname.startsWith('/login') &&
        scrolled && (
          <Link
            to="/booking"
            className={`floating-book-pill${footerVisible ? ' is-footer-hidden' : ''}`}
            aria-label="احجزي موعدك بالعيادة"
            aria-hidden={footerVisible}
            tabIndex={footerVisible ? -1 : undefined}
          >
            <div className="fbp-content">
              <CalendarDays size={17} className="fbp-icon" />
              <span className="fbp-text">احجزي موعدك</span>
            </div>
            <span className="fbp-arrow">
              <ArrowLeft size={15} />
            </span>
          </Link>
        )}
    </>
  );
}

export function ContactNumbers() {
  const { data } = useCatalog();
  return (
    <div className="contact-numbers">
      {data?.clinic.phones.map((p) => (
        <a href={'tel:' + normalizePhone(p)} key={p}>
          <Phone size={20} />
          <bdi dir="ltr">{p}</bdi>
        </a>
      ))}
    </div>
  );
}
