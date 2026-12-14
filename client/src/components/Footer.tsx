import { normalizePhone, type DayHours } from '@future/shared';
import { Link } from 'react-router-dom';
import { useCatalog } from '../hooks/useCatalog';
import { whatsappUrl } from '../lib/api';

const weekdays = ['الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد'];
const weekOrder = [6, 7, 1, 2, 3, 4, 5];
const arabicNumber = new Intl.NumberFormat('ar-EG-u-nu-latn', { useGrouping: false });
const arabicMinute = new Intl.NumberFormat('ar-EG-u-nu-latn', { minimumIntegerDigits: 2 });

const clinicLinks = [
  ['/', 'الرئيسية'],
  ['/about', 'عن المركز'],
  ['/programs', 'البرامج والأسعار'],
  ['/articles', 'مقالات ونصائح'],
] as const;

const patientLinks = [
  ['/booking', 'حجز موعد بالعيادة'],
  ['/booking/track', 'متابعة وتأكيد الحجز'],
  ['/account', 'حسابي'],
  ['/contact', 'تواصل معنا'],
] as const;

const developerPhone = '01285523418';

function formatTime(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  const clock = arabicNumber.format(hour % 12 || 12);
  const minutes = minute ? ':' + arabicMinute.format(minute) : '';
  return clock + minutes + (hour < 12 ? ' ص' : ' م');
}

function formatDisplayPhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  const local = digits.startsWith('20') && digits.length === 12 ? '0' + digits.slice(2) : digits;
  if (local.length === 11 && local.startsWith('01')) {
    return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
  }
  return phone;
}

function summarizeHours(hours: DayHours[]) {
  const open = hours
    .filter((day) => day.open)
    .sort((a, b) => weekOrder.indexOf(a.weekday) - weekOrder.indexOf(b.weekday));
  const first = open[0];
  if (!first) return null;

  const sameHours = open.every(
    (day) => day.start === first.start && day.end === first.end && day.breaks.length === 0,
  );
  if (!sameHours) return null;

  const startIndex = weekOrder.indexOf(first.weekday);
  const isContiguous = open.every((day, idx) => day.weekday === weekOrder[startIndex + idx]);
  const days =
    open.length === 1
      ? weekdays[first.weekday - 1]
      : isContiguous
        ? `${weekdays[first.weekday - 1]} — ${weekdays[open[open.length - 1].weekday - 1]}`
        : open.map((day) => weekdays[day.weekday - 1]).join(' · ');

  return {
    days,
    time: `${formatTime(first.start)} – ${formatTime(first.end)}`,
  };
}

export function Footer() {
  const { data } = useCatalog();
  const clinic = data?.clinic;
  const clinicName = clinic?.name || 'مركز المستقبل للتغذية والتخسيس';
  const primaryPhone = clinic?.phones?.[0] || '01041504201';
  const address = clinic?.address || 'كفر الزيات · شارع الجيش، أمام توكيل أورنج';
  const mapQuery = `${address}، الغربية، مصر`;
  const mapExternalUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
  const hours = clinic?.hours?.length ? summarizeHours(clinic.hours) : null;

  return (
    <footer className="site-footer" id="site-footer" dir="rtl">
      <div className="footer-inner">
        {/* Tier 1: Authority Brand Lockup */}
        <div className="footer-top">
          <Link to="/" className="footer-brand-lockup" aria-label={`${clinicName} — الرئيسية`}>
            <span className="footer-logo">
              <img src="/assets/brand-mark.png" alt="شعار مركز المستقبل" width="34" height="34" />
            </span>
            <span className="footer-brand-text">
              <strong className="footer-brand-name">مركز المستقبل للتغذية والتخسيس</strong>
              <span className="footer-brand-desc">
                التغذية العلاجية · علاج السمنة والنحافة · تنسيق القوام
              </span>
            </span>
          </Link>
        </div>

        {/* Tier 2: Clean 4-Column Medical Directory */}
        <div className="footer-cols">
          <div className="footer-col-doctor">
            <h2 className="footer-col-head">الإشراف الطبي</h2>
            <div className="footer-doctor-card">
              <strong className="footer-doctor-name">د. رنا ياسر الشورى</strong>
              <span className="footer-doctor-role">دكتورة في التغذية العلاجية</span>
              <span className="footer-doctor-meta">ماجستير ودكتوراه في التغذية العلاجية</span>
            </div>
          </div>

          <nav className="footer-col-nav" aria-labelledby="footer-clinic-title">
            <h2 className="footer-col-head" id="footer-clinic-title">
              العيادة
            </h2>
            <ul className="footer-nav-list">
              {clinicLinks.map(([to, label]) => (
                <li key={to}>
                  <Link to={to}>{label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav className="footer-col-nav" aria-labelledby="footer-patients-title">
            <h2 className="footer-col-head" id="footer-patients-title">
              خدمات المراجعين
            </h2>
            <ul className="footer-nav-list">
              {patientLinks.map(([to, label]) => (
                <li key={to}>
                  <Link to={to}>{label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="footer-col-visit">
            <h2 className="footer-col-head">الزيارة والتواصل المباشر</h2>
            <div className="footer-visit">
              <a
                className="footer-tel-large"
                href={'tel:' + normalizePhone(primaryPhone)}
                dir="ltr"
              >
                {formatDisplayPhone(primaryPhone)}
              </a>
              <div className="footer-visit-text">
                <span>{address}</span>
                <strong>
                  {hours
                    ? `${hours.days} (${hours.time})`
                    : 'الأحد · الثلاثاء · الخميس (1:00 م – 8:00 م)'}
                </strong>
              </div>
              <a
                className="footer-map-link"
                href={mapExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                عرض الموقع على خرائط جوجل ↗
              </a>
            </div>
          </div>
        </div>

        {/* Tier 3: Clean Legal & Attribution Baseline */}
        <div className="footer-bottom">
          <div className="footer-legal">
            <p className="footer-copyright">
              © {arabicNumber.format(new Date().getFullYear())} {clinicName}. جميع الحقوق محفوظة.
            </p>
            <nav className="footer-policies" aria-label="سياسات المركز">
              <Link to="/privacy">سياسة الخصوصية</Link>
              <Link to="/appointment-policy">سياسة المواعيد</Link>
            </nav>
          </div>

          <a
            className="footer-credit"
            href={whatsappUrl(developerPhone, 'مرحبًا يوسف، أود الاستفسار عن تصميم وتطوير موقع.')}
            target="_blank"
            rel="noopener noreferrer"
            title="تواصل مع مطور الموقع"
          >
            تصميم وتطوير <strong>يوسف إسلام الوكيل</strong>
          </a>
        </div>
      </div>
    </footer>
  );
}
