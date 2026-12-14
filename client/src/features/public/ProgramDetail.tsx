import { TURN_ARRIVE_EARLY_MINUTES, type Service } from '@future/shared';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  MapPin,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ProgramInterest } from '../../components/ProgramInterest';
import { ProgramDetailSkeleton } from '../../components/Skeleton';
import { ErrorState } from '../../components/ui';
import { useCatalog } from '../../hooks/useCatalog';
import { formatPrice } from '../../lib/api';
import { NotFound } from './NotFound';

const numFormat = new Intl.NumberFormat('ar-EG-u-nu-latn');

const PROGRAM_DETAIL_ART: Record<string, string> = {
  monthly: '/assets/clinic-services-monthly.webp',
  nutrition: '/assets/clinic-services-consultation.webp',
  followup: '/assets/journal-calendar.webp',
  women: '/assets/clinic-services-women.webp',
};

function getDetailBadge(s: Service) {
  if (s.featured || s.id === 'monthly')
    return { label: 'الأكثر طلباً · باقة شهرية', tone: 'is-monthly' };
  if (s.id === 'followup') return { label: 'للمراجعات', tone: 'is-followup' };
  if (s.id === 'women') return { label: 'رعاية تخصصية', tone: 'is-women' };
  return { label: 'لأول زيارة', tone: 'is-default' };
}

export function ProgramDetail() {
  const { slug } = useParams();
  const { data, isPending, error, refetch } = useCatalog();
  const [interest, setInterest] = useState<Service | null>(null);

  if (isPending) return <ProgramDetailSkeleton />;
  if (!data) {
    return (
      <ErrorState message={error?.message || 'تعذر التحميل.'} onRetry={() => void refetch()} />
    );
  }

  const s = data.services.find((item) => item.slug === slug);
  if (!s) return <NotFound />;

  const isMonthly = Boolean(s.featured || s.id === 'monthly');
  const badge = getDetailBadge(s);
  const artwork =
    PROGRAM_DETAIL_ART[s.id] ||
    (isMonthly
      ? '/assets/clinic-services-monthly.webp'
      : '/assets/clinic-services-consultation.webp');
  const address = data.clinic.address || 'كفر الزيات، شارع الجيش عند توكيل أورنج';
  const bodyParagraphs = Array.isArray(s.body) ? s.body.filter(Boolean) : [];
  const includesList = Array.isArray(s.includes) ? s.includes.filter(Boolean) : [];

  const bookingCtaLabel =
    s.id === 'nutrition'
      ? 'احجزي الكشف بالعيادة'
      : s.id === 'followup'
        ? 'احجزي الإعادة بالعيادة'
        : 'احجزي موعدكِ بالعيادة';

  return (
    <main className="public-page pd-sanctuary-page">
      {/* Top Breadcrumb Bar */}
      <nav className="pd-breadcrumb" aria-label="مسار الصفحة">
        <Link to="/programs" className="pd-back-link">
          <ArrowRight size={15} aria-hidden="true" />
          <span>كل البرامج</span>
        </Link>
        <span className="pd-crumb-sep" aria-hidden="true">
          /
        </span>
        <span className="pd-crumb-current">{s.title}</span>
      </nav>

      {/* Architectural Hero Showcase Card with Blended Artwork */}
      <header className={`pd-hero-card ${isMonthly ? 'is-monthly' : ''}`}>
        <img
          className={`pd-hero-art is-${s.id}`}
          src={artwork}
          alt=""
          loading="eager"
          decoding="async"
          aria-hidden="true"
        />

        <div className="pd-hero-copy">
          <span className={`pd-hero-badge ${badge.tone}`}>{badge.label}</span>
          <h1 className="pd-hero-title">{s.title}</h1>
          {s.description && <p className="pd-hero-desc">{s.description}</p>}

          <div className="pd-hero-chips">
            <span className="pd-hero-chip">
              <Clock size={15} aria-hidden="true" />
              <span>مدة الجلسة: {numFormat.format(s.duration)} دقيقة</span>
            </span>
            <span className="pd-hero-chip">
              <Calendar size={15} aria-hidden="true" />
              <span>
                {s.period} · {numFormat.format(s.sessions)}{' '}
                {s.sessions === 1 || s.sessions > 10 ? 'جلسة' : 'جلسات'}
              </span>
            </span>
            <span className="pd-hero-chip">
              <MapPin size={15} aria-hidden="true" />
              <span>حضور شخصي بالعيادة</span>
            </span>
          </div>
        </div>
      </header>

      {/* Two-Column Content + Sticky Booking Panel */}
      <div className="pd-layout-grid">
        {/* Main Editorial Content */}
        <article className="pd-main-col">
          {includesList.length > 0 && (
            <section className="pd-section-card" aria-labelledby="pd-includes-heading">
              <div className="pd-section-head">
                <span className="pd-section-icon">
                  <Sparkles size={18} aria-hidden="true" />
                </span>
                <div>
                  <h2 id="pd-includes-heading">ماذا يتضمن البرنامج؟</h2>
                  <p>مكونات الرعاية المتوفرة ضمن هذه الجلسة أو الباقة</p>
                </div>
              </div>

              <ul className="pd-includes-grid">
                {includesList.map((item, idx) => (
                  <li key={item || idx} className="pd-include-item">
                    <span className="pd-include-check" aria-hidden="true">
                      <Check size={14} strokeWidth={2.6} />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {bodyParagraphs.length > 0 && (
            <section className="pd-section-card pd-prose-card" aria-labelledby="pd-details-heading">
              <h2 id="pd-details-heading" className="pd-prose-title">
                تفاصيل الجلسة والرعاية الطبية
              </h2>
              <div className="pd-prose-body">
                {bodyParagraphs.map((paragraph, idx) => (
                  <p key={paragraph || idx}>{paragraph}</p>
                ))}
              </div>
              <div className="pd-visit-reassurance">
                <MapPin size={17} aria-hidden="true" />
                <span>
                  الحضور بمقر العيادة ({address}) قبل الموعد التقريبي بـ {TURN_ARRIVE_EARLY_MINUTES}{' '}
                  دقيقة، والدخول بأسبقية الدور.
                </span>
              </div>
            </section>
          )}
        </article>

        {/* Sticky Architectural Booking Summary */}
        <aside className="pd-booking-sidebar" aria-label="ملخص الحجز والسعر">
          <div className={`pd-booking-card ${isMonthly ? 'is-monthly' : ''}`}>
            <div className="pd-booking-top">
              <span className="pd-booking-eyebrow">تحت إشراف د. رنا ياسر الشورى</span>
              <div className="pd-booking-price-row">
                <span className="pd-booking-price">
                  <bdi>{s.price === null ? formatPrice(s.price) : numFormat.format(s.price)}</bdi>
                  {s.price !== null && <small>ج.م</small>}
                </span>
                <span className="pd-booking-pay-pill">الدفع بالعيادة</span>
              </div>
              {data.clinic.demoPrices && s.price !== null && (
                <p className="pd-demo-note">سعر توضيحي لحين الاعتماد.</p>
              )}
            </div>

            <div className="pd-booking-facts">
              <div className="pd-fact-row">
                <MapPin size={16} aria-hidden="true" />
                <span>{address}</span>
              </div>
              <div className="pd-fact-row">
                <Clock size={16} aria-hidden="true" />
                <span>مدة الجلسة: {numFormat.format(s.duration)} دقيقة</span>
              </div>
              <div className="pd-fact-row">
                <Calendar size={16} aria-hidden="true" />
                <span>
                  {s.period} · {numFormat.format(s.sessions)}{' '}
                  {s.sessions === 1 || s.sessions > 10 ? 'جلسة' : 'جلسات'}
                </span>
              </div>
            </div>

            <div className="pd-booking-actions">
              {isMonthly ? (
                <>
                  <button type="button" className="pd-cta-primary" onClick={() => setInterest(s)}>
                    <span>طلب البرنامج الآن</span>
                    <ArrowLeft size={18} aria-hidden="true" />
                  </button>
                  <Link className="pd-cta-secondary" to={'/booking?service=' + s.id}>
                    <span>حجز أول جلسة مباشرة</span>
                    <ArrowLeft size={16} aria-hidden="true" />
                  </Link>
                </>
              ) : (
                <>
                  <Link className="pd-cta-primary" to={'/booking?service=' + s.id}>
                    <span>{bookingCtaLabel}</span>
                    <ArrowLeft size={18} aria-hidden="true" />
                  </Link>
                  <button type="button" className="pd-cta-secondary" onClick={() => setInterest(s)}>
                    <span>طلب معلومات عن البرنامج</span>
                    <ArrowLeft size={16} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            <div className="pd-booking-trust">
              <ShieldCheck size={15} aria-hidden="true" />
              <span>تأكيد الموعد مع المركز · بدون دفع إلكتروني</span>
            </div>
          </div>
        </aside>
      </div>

      <ProgramInterest program={interest} onClose={() => setInterest(null)} />
    </main>
  );
}
