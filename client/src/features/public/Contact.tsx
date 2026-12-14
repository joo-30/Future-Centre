import { normalizePhone } from '@future/shared';
import {
  ArrowLeft,
  CalendarCheck2,
  Check,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import { ContactSkeleton } from '../../components/Skeleton';
import { ErrorState } from '../../components/ui';
import { useCatalog } from '../../hooks/useCatalog';
import { whatsappUrl } from '../../lib/api';
import { gsap, isReducedMotion, useGSAP } from '../../lib/motion';

const CLINIC_OPEN_WEEKDAYS = [0, 2, 4]; // الأحد، الثلاثاء، الخميس
const OPEN_START_MINUTE = 13 * 60; // 1:00 PM
const OPEN_END_MINUTE = 20 * 60; // 8:00 PM

const NEXT_OPEN_LABELS: Record<number, string> = {
  0: 'الأحد 1:00 م',
  1: 'الثلاثاء 1:00 م',
  2: 'الثلاثاء 1:00 م',
  3: 'الخميس 1:00 م',
  4: 'الخميس 1:00 م',
  5: 'الأحد 1:00 م',
  6: 'الأحد 1:00 م',
};

function getCairoClinicStatus(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const weekdayName = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const dayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const weekday = dayMap[weekdayName] ?? now.getDay();
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? now.getHours());
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? now.getMinutes());
  const currentMinutes = (hour % 24) * 60 + minute;

  const isWorkDay = CLINIC_OPEN_WEEKDAYS.includes(weekday);
  const isOpenNow =
    isWorkDay && currentMinutes >= OPEN_START_MINUTE && currentMinutes < OPEN_END_MINUTE;

  if (isOpenNow) {
    return {
      isOpen: true,
      label: 'العيادة متاحة الآن • حتى 8:00 م',
    };
  }

  // Before opening hours on a work day -> opens today at 1:00 PM
  if (isWorkDay && currentMinutes < OPEN_START_MINUTE) {
    return {
      isOpen: false,
      label: 'العيادة مغلقة حالياً • تفتح اليوم 1:00 م',
    };
  }

  // After 8:00 PM on a work day or on an off day -> advance to next opening day
  const nextWeekday = (weekday + 1) % 7;
  return {
    isOpen: false,
    label: `العيادة مغلقة حالياً • الموعد القادم ${NEXT_OPEN_LABELS[nextWeekday]}`,
  };
}

export function Contact() {
  const mainRef = useRef<HTMLElement>(null);
  const { data, isPending, error, refetch } = useCatalog();
  const [copiedPhone, setCopiedPhone] = useState<string>('');

  const clinicStatus = useMemo(() => getCairoClinicStatus(), []);

  useGSAP(
    () => {
      if (isReducedMotion() || !mainRef.current || !data) return;
      const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
      tl.fromTo(
        '.contact-hero-head',
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.55 },
      ).fromTo(
        '.contact-bento-card',
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 0.6, stagger: 0.09 },
        '-=0.3',
      );
    },
    { scope: mainRef, dependencies: [data] },
  );

  const handleCopyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(phone);
      window.setTimeout(() => {
        setCopiedPhone((prev) => (prev === phone ? '' : prev));
      }, 2200);
    } catch {
      // Fallback: copy failed silently without crashing
    }
  };

  if (isPending) return <ContactSkeleton />;
  if (!data) {
    return (
      <ErrorState message={error?.message || 'تعذر التحميل.'} onRetry={() => void refetch()} />
    );
  }

  const address = data.clinic.address || 'كفر الزيات، شارع الجيش عند توكيل أورنج';
  const mapQuery = `${address}، الغربية، مصر`;
  const mapEmbedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&hl=ar&z=16&output=embed`;
  const mapExternalUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
  const phones = data.clinic.phones?.length
    ? data.clinic.phones
    : ['+201041504201', '+201041507409'];

  return (
    <main ref={mainRef} className="public-page contact-bento-page">
      <header className="contact-hero-head">
        <span className="contact-hero-pill">تواصلي مع المركز</span>
        <h1>نساعدك في الخطوة الجاية.</h1>
        <p className="contact-hero-lead">
          اختاري أسرع طريقة للتواصل، شوفي موقع العيادة على خرائط جوجل، أو احجزي موعدك أونلاين
          مباشرة.
        </p>
      </header>

      <div className="contact-bento-grid">
        {/* Card 1 (Right Column in RTL): Direct Contact & WhatsApp */}
        <section
          className="contact-bento-card contact-bento-direct"
          aria-labelledby="direct-contact-title"
        >
          <div className="contact-direct-top">
            <div className={`contact-status-pill ${clinicStatus.isOpen ? 'is-open' : 'is-closed'}`}>
              <span className="status-dot" aria-hidden="true" />
              <span>{clinicStatus.label}</span>
            </div>
            <h2 id="direct-contact-title">تواصل مباشر وسريع</h2>
            <p className="contact-direct-desc">
              فريق الاستقبال متاح للرد على مكالماتكم واستفسارات الواتساب بخصوص البرامج والمواعيد.
            </p>
          </div>

          <div className="contact-phone-stack">
            {phones.map((phone) => {
              const isCopied = copiedPhone === phone;
              return (
                <div className="contact-phone-row" key={phone}>
                  <a
                    href={`tel:${normalizePhone(phone)}`}
                    className="contact-phone-call-link"
                    title={`اتصال مباشر على ${phone}`}
                  >
                    <span className="contact-phone-icon-wrap" aria-hidden="true">
                      <Phone size={18} />
                    </span>
                    <bdi dir="ltr">{phone}</bdi>
                  </a>
                  <button
                    type="button"
                    className={`contact-copy-btn ${isCopied ? 'is-copied' : ''}`}
                    onClick={() => void handleCopyPhone(phone)}
                    aria-label={`نسخ رقم ${phone}`}
                    title="نسخ الرقم"
                  >
                    {isCopied ? (
                      <Check size={15} aria-hidden="true" />
                    ) : (
                      <Copy size={15} aria-hidden="true" />
                    )}
                    <span>{isCopied ? 'تم النسخ' : 'نسخ'}</span>
                  </button>
                </div>
              );
            })}
          </div>

          <div className="contact-direct-actions">
            <a
              className="contact-wa-cta"
              target="_blank"
              rel="noopener noreferrer"
              href={whatsappUrl(
                data.clinic.whatsapp,
                'أهلًا، أود الاستفسار عن خدمات ومواعيد مركز المستقبل للتغذية والتخسيس.',
              )}
            >
              <WhatsAppIcon size={21} color="currentColor" />
              <span>فتح واتساب الآن</span>
            </a>
            <p className="contact-direct-note">
              اضغطي على أي رقم للاتصال فوراً أو انسخيه بنقرة واحدة
            </p>
          </div>
        </section>

        {/* Card 2 (Left Top in RTL): Google Maps & Clinic Address */}
        <section
          className="contact-bento-card contact-bento-map"
          aria-labelledby="clinic-map-title"
        >
          <div className="contact-map-info">
            <div>
              <div className="contact-card-head">
                <span className="contact-card-icon" aria-hidden="true">
                  <MapPin size={21} />
                </span>
                <h2 id="clinic-map-title">موقع العيادة بالخريطة</h2>
              </div>
              <p className="contact-address-text mt-4">{address}</p>
              <p className="contact-landmark-hint">
                يمكنك فتح الخريطة للوصول خطوة بخطوة، أو الاتصال بالاستقبال لو احتجتِ أقرب علامة
                مميزة.
              </p>
            </div>

            <a
              href={mapExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="contact-maps-btn"
            >
              <Navigation size={16} aria-hidden="true" />
              <span>الاتجاهات عبر خرائط جوجل</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>

          <div className="contact-map-frame-wrap">
            <iframe
              className="contact-map-iframe"
              title="خريطة موقع مركز المستقبل للتغذية والتخسيس بكفر الزيات"
              src={mapEmbedUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </section>

        {/* Bottom Left Subrow: Working Hours + Online Booking */}
        <div className="contact-bento-subrow">
          {/* Card 3: Working Hours (Sunday, Tuesday, Thursday 1:00 PM - 8:00 PM) */}
          <section
            className="contact-bento-card contact-bento-hours"
            aria-labelledby="clinic-hours-title"
          >
            <div className="contact-card-head">
              <span className="contact-card-icon" aria-hidden="true">
                <Clock size={21} />
              </span>
              <h3 id="clinic-hours-title">مواعيد العمل</h3>
            </div>

            <p className="contact-hours-sub">أيام العمل الرسمية واستقبال الحجوزات بالعيادة:</p>

            <div className="contact-hours-body">
              <div className="contact-days-pills" aria-label="أيام العمل الرسمية">
                <span className="contact-day-chip">السبت</span>
                <span className="contact-day-chip">الاثنين</span>
                <span className="contact-day-chip">الاربعاء</span>
              </div>

              <div className="contact-hours-time-box">
                <span>ساعات الاستقبال</span>
                <strong>1:00 ظهراً – 7:00 مساءً</strong>
              </div>

              <p className="contact-offdays-note">
                <span className="contact-offdays-badge">إجازة</span>
                <span>باقي أيام الأسبوع</span>
              </p>
            </div>
          </section>

          {/* Card 4: Online Booking CTA */}
          <section
            className="contact-bento-card contact-bento-booking"
            aria-labelledby="online-booking-title"
          >
            <div className="contact-card-head">
              <span className="contact-card-icon" aria-hidden="true">
                <CalendarCheck2 size={21} />
              </span>
              <h3 id="online-booking-title">احجزي موعدك أونلاين</h3>
            </div>

            <p className="contact-booking-copy">
              اختاري اليوم والدور المناسب ليكي من جدول العيادة المتاح، وسيصلك تأكيد الموعد فور
              المراجعة.
            </p>

            {data.clinic.demoSchedule && (
              <div className="contact-demo-note">
                أوقات الحجز في النسخة الحالية تجريبية لحين اعتماد ساعات العمل.
              </div>
            )}

            <div className="contact-booking-actions">
              <Link to="/booking" className="contact-booking-cta">
                <span>عرض الأوقات المتاحة</span>
                <ArrowLeft size={18} aria-hidden="true" />
              </Link>
              <Link to="/booking/track" className="contact-track-link">
                <span>لديك حجز بالفعل؟ تابعي موعدك</span>
              </Link>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
