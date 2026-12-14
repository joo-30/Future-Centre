import { ArrowLeft, Award, Check, GraduationCap, Leaf, MapPin, Stethoscope } from 'lucide-react';
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useCatalog } from '../../hooks/useCatalog';
import { gsap, isReducedMotion, useGSAP } from '../../lib/motion';

const SPECIALTIES = [
  'السمنة والنحافة',
  'مقاومة الإنسولين',
  'تكيس المبايض',
  'تغذية الحوامل والأطفال',
];

const CREDENTIALS = [
  {
    icon: GraduationCap,
    title: 'ماجستير ودكتوراة التغذية العلاجية',
    desc: 'علاج السمنة والنحافة وتعديل السلوك الغذائي بأسس علمية حديثة',
  },
  {
    icon: Award,
    title: 'عضو الجمعية المصرية لدراسة السمنة (EMASO)',
    desc: 'تطبيق أحدث البروتوكولات العلاجية والأدلة الطبية المعتمدة',
  },
  {
    icon: Stethoscope,
    title: 'متخصصة في متلازمات الأيض والحرق',
    desc: 'مقاومة الإنسولين، خمول الغدة الدرقية، وتكيس المبايض',
  },
];

const CARE_STEPS = [
  {
    num: '01',
    tag: 'الفهم والتقييم',
    title: 'نتعرّف عليكِ وعلى يومكِ',
    desc: 'نستمع لروتين يومكِ وتاريخكِ الصحي ونفحص مكونات الجسم ونسبة الحرق بجهاز InBody.',
  },
  {
    num: '02',
    tag: 'التخطيط المرن',
    title: 'نخطط معكِ بدون حرمان قاسي',
    desc: 'نصمم برنامجاً غذائياً واقعياً من أكل البيت يناسب ظروفكِ وتستمري عليه براحة.',
  },
  {
    num: '03',
    tag: 'النتائج والتثبيت',
    title: 'نتابعكِ خطوة بخطوة',
    desc: 'قياسات أسبوعية مستمرة لضمان نزول دهون صافية وتثبيت النتيجة على المدى الطويل.',
  },
];

export function About() {
  const mainRef = useRef<HTMLElement>(null);
  const { data } = useCatalog();
  const clinicAddress = data?.clinic?.address || 'كفر الزيات، شارع الجيش عند توكيل أورنج';

  useGSAP(
    () => {
      if (isReducedMotion() || !mainRef.current) return;
      const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
      tl.fromTo(
        '.about-spotlight-card',
        { opacity: 0.85, y: 10 },
        { opacity: 1, y: 0, duration: 0.38, clearProps: 'opacity,transform' },
      )
        .fromTo(
          '.about-doctor-bento > *',
          { opacity: 0.85, y: 10 },
          { opacity: 1, y: 0, duration: 0.38, stagger: 0.06, clearProps: 'opacity,transform' },
          '-=0.2',
        )
        .fromTo(
          '.about-journey-card',
          { opacity: 0.85, y: 10 },
          { opacity: 1, y: 0, duration: 0.35, stagger: 0.05, clearProps: 'opacity,transform' },
          '-=0.2',
        );
    },
    { scope: mainRef },
  );

  return (
    <main ref={mainRef} className="public-page about-sanctuary-page">
      {/* 1. Hero Architectural Emerald Spotlight + Blended Wellness Sanctuary */}
      <section className="about-spotlight-card" aria-labelledby="about-hero-title">
        <img
          className="about-spotlight-art"
          src="/assets/concept_3_wellness_entrance.jpg"
          alt=""
          loading="eager"
          decoding="async"
          aria-hidden="true"
        />

        <div className="about-spotlight-copy">
          <span className="about-spotlight-badge">
            <Leaf size={15} aria-hidden="true" />
            <span>عن مركز المستقبل للتغذية والتخسيس</span>
          </span>

          <h1 id="about-hero-title">نبدأ بفهمكِ، ونتابع معكِ نتائج تدوم.</h1>

          <p className="about-spotlight-lead">
            نؤمن في مركز المستقبل أن كل جسم له شفرة حرق خاصة به ونمط حياة مختلف؛ لذلك لا نعتمد على
            قوالب جاهزة، بل نبني علاقة صحية ومستقرة مع الأكل بدون حرمان قاسي أو استرجاع للوزن
            المفقود.
          </p>

          <div className="about-spotlight-actions">
            <Link className="about-spotlight-cta" to="/booking">
              <span>ابدئي بحجز كشف العيادة</span>
              <ArrowLeft size={18} aria-hidden="true" />
            </Link>
            <span className="about-spotlight-location">
              <MapPin size={16} aria-hidden="true" />
              <span>حضور شخصي · {clinicAddress}</span>
            </span>
          </div>
        </div>
      </section>

      {/* 2. Clinical Authority Bento: Porcelain Cutout Portrait + Credentials & Pillars */}
      <section className="about-doctor-bento" aria-labelledby="about-doctor-heading">
        <div className="about-bio-panel">
          <header className="about-bio-head">
            <span className="about-eyebrow">طبيبتكِ في مركز المستقبل</span>
            <h2 id="about-doctor-heading">د. رنا ياسر الشورى</h2>
            <p className="about-bio-subtitle">
              أخصائية التغذية العلاجية والسمنة وتنسيق القوام · عضو الجمعية المصرية لدراسة السمنة{' '}
              <bdi dir="ltr">(EMASO)</bdi>
            </p>
          </header>

          <div className="about-pillars-grid">
            <div className="about-pillar-box">
              <strong>
                تحليل سريري و <bdi dir="ltr">InBody</bdi> متطور
              </strong>
              <span>قراءة دقيقة لنسبة الدهون والعضلات ومعدل الحرق في كل زيارة.</span>
            </div>
            <div className="about-pillar-box">
              <strong>خطط علاجية واقعية بدون حرمان</strong>
              <span>برامج مرنة مصممة لتفاصيل يومكِ الحقيقي لضمان الاستمرارية.</span>
            </div>
          </div>

          <ul className="about-specialties-list" aria-label="التخصصات الإكلينيكية">
            {SPECIALTIES.map((item) => (
              <li key={item}>
                <Check size={14} strokeWidth={2.6} aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="about-creds-stack">
            {CREDENTIALS.map(({ icon: Icon, title, desc }) => (
              <article className="about-cred-row" key={title}>
                <span className="about-cred-icon" aria-hidden="true">
                  <Icon size={19} strokeWidth={2} />
                </span>
                <div>
                  <strong>{title}</strong>
                  <small>{desc}</small>
                </div>
              </article>
            ))}
          </div>
        </div>

        <aside className="about-portrait-panel">
          <figure className="about-sculpt-figure">
            <img
              className="about-sculpt-porcelain"
              src="/assets/doctor-profile-porcelain.webp"
              alt=""
              width="1254"
              height="1254"
              loading="eager"
              decoding="async"
            />
            <img
              className="about-sculpt-portrait"
              src="/assets/doctor-profile-portrait.webp"
              alt="د. رنا ياسر الشورى — أخصائية التغذية العلاجية وتنسيق القوام"
              width="1122"
              height="1402"
              loading="eager"
              decoding="async"
            />
            <img
              className="about-sculpt-porcelain is-foreground"
              src="/assets/doctor-profile-porcelain.webp"
              alt=""
              width="1254"
              height="1254"
              loading="eager"
              decoding="async"
            />
          </figure>
        </aside>
      </section>

      {/* 3. Architectural Care Method Strip (01 · 02 · 03) */}
      <section className="about-journey-section" aria-labelledby="about-method-title">
        <header className="about-journey-head">
          <span className="about-eyebrow">منهجية المتابعة بالعيادة</span>
          <h2 id="about-method-title">ثلاث خطوات تقودكِ لنتيجة حقيقية</h2>
        </header>

        <div className="about-journey-grid">
          {CARE_STEPS.map((step) => (
            <article className="about-journey-card" key={step.num}>
              <div className="about-journey-top">
                <span className="about-journey-num">{step.num}</span>
                <span className="about-journey-tag">{step.tag}</span>
              </div>
              <h3>{step.title}</h3>
              <p>{step.desc}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
