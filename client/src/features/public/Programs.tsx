import type { Service } from '@future/shared';
import { ArrowLeft, Check, MapPin, Syringe, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import { ProgramInterest } from '../../components/ProgramInterest';
import { ProgramsSkeleton } from '../../components/Skeleton';
import { ErrorState } from '../../components/ui';
import { useCatalog } from '../../hooks/useCatalog';
import { formatPrice, whatsappUrl } from '../../lib/api';
import { clinicServiceRank, clinicServiceTitle } from '../../lib/clinic-presentation';
import { SCULPTING_DEVICES, SCULPTING_INJECTIONS } from '../../lib/clinic-sculpting';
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
  const { hash } = useLocation();
  const { data, isPending, error, refetch } = useCatalog();
  const [interest, setInterest] = useState<Service | null>(null);
  const [activeSculptId, setActiveSculptId] = useState<string>('');

  useEffect(() => {
    if (!data || !hash) return;
    const targetId = hash.slice(1);
    setActiveSculptId(targetId.startsWith('sculpt-') ? targetId : '');
    const target = document.getElementById(targetId);
    if (!target || !mainRef.current?.contains(target)) return;
    const frame = requestAnimationFrame(() => {
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [data, hash]);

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

      {/* Row 3: Body Sculpting, Injections & Devices (Cohesive with Programs Sanctuary) */}
      <section
        id="body-sculpting"
        className="programs-sculpting-section"
        aria-labelledby="programs-sculpting-title"
      >
        <header className="programs-sculpting-head">
          <span className="programs-sanctuary-kicker">تقنيات مساعدة · تنسيق القوام</span>
          <h2 id="programs-sculpting-title">جلسات التفتيت والأجهزة والحقن الموضعية</h2>
          <p className="programs-sanctuary-meta">
            <MapPin size={16} aria-hidden="true" />
            <span>تُحدد د. رنا التقنية الأنسب لحالتكِ بعد الكشف والتقييم الطبي بمقر العيادة</span>
          </p>
        </header>

        <div className="programs-sculpting-subblock">
          <div className="programs-sculpting-subhead">
            <span className="programs-sculpting-subicon" aria-hidden="true">
              <Syringe size={18} />
            </span>
            <div>
              <h3>حقن التفتيت الموضعي</h3>
              <p>حقن موضعية متخصصة تُدمج مع جلسات الأجهزة لنتيجة أسرع وشد أفضل للجلد.</p>
            </div>
          </div>

          <div className="programs-sculpting-grid is-two">
            {SCULPTING_INJECTIONS.map((item) => {
              const isTargeted = activeSculptId === item.hash;
              return (
                <article
                  key={item.id}
                  id={item.hash}
                  onClick={() => setActiveSculptId(item.hash)}
                  className={`programs-sculpt-injection-card ${isTargeted ? 'is-targeted' : ''}`}
                >
                  <div className="programs-sculpt-injection-top">
                    <span className="programs-spotlight-badge">{item.badge}</span>
                    <h4>{item.name}</h4>
                    <p className="programs-spotlight-desc">{item.summary}</p>
                  </div>

                  <div className="programs-sculpt-injection-paired">
                    <span className="programs-sculpt-paired-heading">الجلسات المصاحبة معها:</span>
                    <ul className="programs-sculpt-paired-list">
                      {item.pairedWith.map((device) => (
                        <li key={device}>
                          <Check size={15} strokeWidth={2.6} aria-hidden="true" />
                          <span>{device}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="programs-sculpt-injection-foot">
                    <Link
                      className="programs-spotlight-cta"
                      to="/booking?service=nutrition"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span>احجزي كشف تقييم</span>
                      <ArrowLeft size={17} aria-hidden="true" />
                    </Link>
                    {data.clinic.whatsapp && (
                      <a
                        className="programs-spotlight-details programs-sculpt-wa-inline"
                        href={whatsappUrl(data.clinic.whatsapp, item.whatsappText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <WhatsAppIcon size={16} />
                        <span>استفسري على واتساب</span>
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        <div className="programs-sculpting-subblock">
          <div className="programs-sculpting-subhead">
            <span className="programs-sculpting-subicon" aria-hidden="true">
              <Zap size={18} />
            </span>
            <div>
              <h3>أجهزة التفتيت وتنسيق القوام</h3>
              <p>جلسات متخصصة لتفتيت الدهون الموضعية وشد الأنسجة وتقوية العضلات.</p>
            </div>
          </div>

          <div className="programs-sculpting-grid is-three">
            {SCULPTING_DEVICES.map((item, idx) => {
              const isTargeted = activeSculptId === item.hash;
              const badgeClass = idx === 1 ? 'is-followup' : idx === 2 ? 'is-women' : '';
              return (
                <article
                  key={item.id}
                  id={item.hash}
                  onClick={() => setActiveSculptId(item.hash)}
                  className={`programs-trio-card programs-sculpt-device-card ${isTargeted ? 'is-targeted' : ''}`}
                >
                  <div className="programs-trio-top">
                    <div className="programs-sculpt-device-top">
                      <span className={`programs-trio-badge ${badgeClass}`.trim()}>
                        {item.badge}
                      </span>
                      <h4>{item.name}</h4>
                      <p className="programs-trio-desc">{item.summary}</p>
                    </div>

                    <ul className="programs-trio-includes">
                      {item.highlights.map((point) => (
                        <li key={point}>
                          <span className="programs-trio-check" aria-hidden="true">
                            <Check size={13} strokeWidth={2.5} />
                          </span>
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="programs-trio-bottom">
                    <div className="programs-trio-actions">
                      <Link
                        className="programs-trio-cta"
                        to="/booking?service=nutrition"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span>احجزي كشف تقييم</span>
                        <ArrowLeft size={16} aria-hidden="true" />
                      </Link>
                      {data.clinic.whatsapp && (
                        <a
                          className="programs-trio-details programs-sculpt-wa-inline"
                          href={whatsappUrl(data.clinic.whatsapp, item.whatsappText)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <WhatsAppIcon size={15} />
                          <span>استفسري</span>
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <ProgramInterest program={interest} onClose={() => setInterest(null)} />
    </main>
  );
}
