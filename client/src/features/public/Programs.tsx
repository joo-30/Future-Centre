import type { Service } from '@future/shared';
import { ArrowLeft, Check, MapPin } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ProgramInterest } from '../../components/ProgramInterest';
import { ProgramsSkeleton } from '../../components/Skeleton';
import { ErrorState } from '../../components/ui';
import { useCatalog } from '../../hooks/useCatalog';
import { formatPrice } from '../../lib/api';
import { clinicServiceRank, clinicServiceTitle } from '../../lib/clinic-presentation';
import { gsap, isReducedMotion, useGSAP } from '../../lib/motion';

const numFormat = new Intl.NumberFormat('ar-EG-u-nu-latn');

const PROGRAM_CARD_ART: Record<string, string> = {
  monthly: '/assets/clinic-services-monthly.webp',
  nutrition: '/assets/clinic-services-consultation.webp',
  followup: '/assets/journal-calendar.webp',
  women: '/assets/clinic-services-women.webp',
};

function getBadgeMeta(id: string) {
  if (id === 'followup') return { label: 'للمراجعات', className: 'is-followup' };
  if (id === 'women') return { label: 'رعاية تخصصية', className: 'is-women' };
  return { label: 'لأول زيارة', className: '' };
}

function getActionMeta(s: Service) {
  if (s.id === 'nutrition') return { label: 'احجزي الكشف', outline: false };
  if (s.id === 'followup') return { label: 'احجزي الإعادة', outline: true };
  return { label: 'طلب موعد', outline: false };
}

export function Programs() {
  const mainRef = useRef<HTMLElement>(null);
  const { data, isPending, error, refetch } = useCatalog();
  const [interest, setInterest] = useState<Service | null>(null);

  useGSAP(
    () => {
      if (isReducedMotion() || !mainRef.current || !data) return;
      const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
      tl.fromTo(
        '.programs-sanctuary-head',
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.5 },
      )
        .fromTo(
          '.programs-spotlight-card',
          { opacity: 0, y: 18 },
          { opacity: 1, y: 0, duration: 0.55 },
          '-=0.25',
        )
        .fromTo(
          '.programs-trio-card',
          { opacity: 0, y: 18 },
          { opacity: 1, y: 0, duration: 0.55, stagger: 0.08 },
          '-=0.3',
        );
    },
    { scope: mainRef, dependencies: [data] },
  );

  if (isPending) return <ProgramsSkeleton />;
  if (!data) {
    return (
      <ErrorState
        message={error?.message || 'تعذر تحميل البرامج.'}
        onRetry={() => void refetch()}
      />
    );
  }

  const featuredProgram =
    data.services.find((s) => s.featured || s.id === 'monthly') ?? data.services[0];
  const otherPrograms = data.services
    .filter((s) => s.id !== featuredProgram?.id)
    .sort((a, b) => clinicServiceRank(a.id) - clinicServiceRank(b.id));

  const address = data.clinic.address || 'كفر الزيات، شارع الجيش عند توكيل أورنج';

  return (
    <main ref={mainRef} className="public-page programs-sanctuary-page">
      <header className="programs-sanctuary-head">
        <span className="programs-sanctuary-kicker">برامج العيادة</span>
        <h1>اختاري البداية المناسبة ليكِ.</h1>
        <p className="programs-sanctuary-meta">
          <MapPin size={16} aria-hidden="true" />
          <span>حضور شخصي · {address} · إشراف د. رنا ياسر الشوري</span>
        </p>
      </header>

      {data.clinic.demoPrices && (
        <p className="programs-demo-banner">الأسعار الحالية توضيحية لحين اعتماد المركز.</p>
      )}

      {/* Row 1: Featured Monthly Package Spotlight — seamlessly blended art */}
      {featuredProgram && (
        <article className="programs-spotlight-card">
          <img
            className="programs-spotlight-art"
            src={PROGRAM_CARD_ART[featuredProgram.id] || '/assets/clinic-services-monthly.webp'}
            alt=""
            loading="eager"
            decoding="async"
            aria-hidden="true"
          />

          <div className="programs-spotlight-copy">
            <div className="programs-spotlight-header">
              <span className="programs-spotlight-badge">الأكثر طلباً · باقة شهرية</span>
              <h2 className="mt-3">{featuredProgram.title}</h2>
              <p className="programs-spotlight-desc mt-2">{featuredProgram.description}</p>
            </div>

            {Array.isArray(featuredProgram.includes) && featuredProgram.includes.length > 0 && (
              <ul className="programs-spotlight-includes">
                {featuredProgram.includes.map((item, idx) => (
                  <li key={item || idx}>
                    <Check size={16} aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="programs-spotlight-footer">
              <div className="programs-spotlight-price-block">
                <span className="programs-spotlight-price">
                  <bdi>
                    {featuredProgram.price === null
                      ? formatPrice(featuredProgram.price)
                      : numFormat.format(featuredProgram.price)}
                  </bdi>
                  {featuredProgram.price !== null && <small>ج.م</small>}
                </span>
                <span className="programs-spotlight-period">
                  · {featuredProgram.period} · {numFormat.format(featuredProgram.duration)} دقيقة
                  للجلسة
                </span>
              </div>

              <div className="programs-spotlight-actions">
                <button
                  type="button"
                  className="programs-spotlight-cta"
                  onClick={() => setInterest(featuredProgram)}
                >
                  <span>طلب البرنامج</span>
                  <ArrowLeft size={18} aria-hidden="true" />
                </button>
                <Link
                  className="programs-spotlight-details"
                  to={`/programs/${featuredProgram.slug}`}
                >
                  التفاصيل كاملة
                </Link>
              </div>
            </div>
          </div>
        </article>
      )}

      {/* Row 2: 3 Equal Architectural Linen Cards (Blended art + Crisp descriptions + Single-line aligned footers) */}
      <div className="programs-trio-grid">
        {otherPrograms.map((s) => {
          const title = clinicServiceTitle(s.title);
          const includes = Array.isArray(s.includes) ? s.includes : [];
          const badge = getBadgeMeta(s.id);
          const action = getActionMeta(s);
          const artwork = PROGRAM_CARD_ART[s.id] || '/assets/clinic-services-consultation.webp';

          return (
            <article className="programs-trio-card" key={s.id}>
              <img
                className={`programs-trio-art is-${s.id}`}
                src={artwork}
                alt=""
                loading="lazy"
                decoding="async"
                aria-hidden="true"
              />

              <div className="programs-trio-top">
                <div className="programs-trio-intro">
                  <span className={`programs-trio-badge ${badge.className}`.trim()}>
                    {badge.label}
                  </span>
                  <h3>{title}</h3>
                  {s.description && <p className="programs-trio-desc">{s.description}</p>}
                </div>

                <ul className="programs-trio-includes">
                  {includes.map((item, idx) => (
                    <li key={item || idx}>
                      <span className="programs-trio-check" aria-hidden="true">
                        <Check size={13} strokeWidth={2.5} />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="programs-trio-bottom">
                <div className="programs-trio-price-line">
                  <span className="programs-trio-price">
                    <bdi>{s.price === null ? formatPrice(s.price) : numFormat.format(s.price)}</bdi>
                    {s.price !== null && <small>ج.م</small>}
                  </span>
                  <span className="programs-trio-duration">
                    <span aria-hidden="true">·</span>
                    <span>{numFormat.format(s.duration)} دقيقة</span>
                  </span>
                </div>

                <div className="programs-trio-actions">
                  <Link
                    className={`programs-trio-cta ${action.outline ? 'is-outline' : ''}`.trim()}
                    to={`/booking?service=${s.id}`}
                  >
                    <span>{action.label}</span>
                    <ArrowLeft size={16} aria-hidden="true" />
                  </Link>
                  <Link className="programs-trio-details" to={`/programs/${s.slug}`}>
                    التفاصيل
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <ProgramInterest program={interest} onClose={() => setInterest(null)} />
    </main>
  );
}
