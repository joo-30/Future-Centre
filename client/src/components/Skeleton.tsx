import type { CSSProperties, ReactNode } from 'react';

interface SkeletonBlockProps {
  width?: string | number;
  height?: string | number;
  radius?: string | number;
  variant?: 'rect' | 'pill' | 'circle';
  className?: string;
  style?: CSSProperties;
}

/** Single shimmering placeholder block. */
export function SkeletonBlock({
  width = '100%',
  height = 16,
  radius,
  variant = 'rect',
  className = '',
  style,
}: SkeletonBlockProps) {
  const variantClass = variant === 'pill' ? 'is-pill' : variant === 'circle' ? 'is-circle' : '';

  return (
    <span
      aria-hidden="true"
      className={`fc-skeleton-block ${variantClass} ${className}`.trim()}
      style={{
        width,
        height,
        ...(radius !== undefined ? { borderRadius: radius } : {}),
        ...style,
      }}
    />
  );
}

const DEFAULT_LINE_WIDTHS = ['100%', '92%', '76%', '88%', '64%'];

/** Multi-line text placeholder with natural staggered line widths. */
export function SkeletonText({
  lines = 3,
  lineHeight = 14,
  widths = DEFAULT_LINE_WIDTHS,
  className = '',
}: {
  lines?: number;
  lineHeight?: number;
  widths?: string[];
  className?: string;
}) {
  return (
    <div className={`fc-skeleton-text ${className}`.trim()} aria-hidden="true">
      {Array.from({ length: lines }).map((_, idx) => (
        <SkeletonBlock
          key={idx}
          height={lineHeight}
          width={widths[idx % widths.length]}
          radius={7}
        />
      ))}
    </div>
  );
}

function SkeletonRegion({
  label = 'جاري تحميل المحتوى...',
  className = '',
  children,
}: {
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className} role="status" aria-busy="true" aria-label={label}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** Generic page/route suspense fallback skeleton. */
export function PageRouteSkeleton({ label = 'جاري تحميل الصفحة...' }: { label?: string }) {
  return (
    <SkeletonRegion label={label} className="fc-sk-route">
      <div className="fc-sk-route-hero">
        <div className="fc-sk-home-copy">
          <SkeletonBlock width={140} height={28} variant="pill" />
          <SkeletonBlock width="84%" height={36} radius={12} />
          <SkeletonText lines={2} lineHeight={15} />
          <div className="fc-skeleton-row" style={{ marginTop: 6 }}>
            <SkeletonBlock width={150} height={44} variant="pill" />
            <SkeletonBlock width={130} height={44} variant="pill" />
          </div>
        </div>
        <SkeletonBlock height={210} radius={18} />
      </div>
      <div className="fc-sk-route-grid">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="fc-skeleton-card">
            <SkeletonBlock width="42%" height={20} radius={8} style={{ marginBottom: 14 }} />
            <SkeletonText lines={3} />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** Home page skeleton matching the two-column intro hero and services strip. */
export function HomeSkeleton() {
  return (
    <SkeletonRegion label="جاري تحميل الصفحة الرئيسية..." className="fc-sk-home">
      <div className="fc-sk-home-hero">
        <div className="fc-sk-home-copy">
          <SkeletonBlock width={132} height={28} variant="pill" />
          <SkeletonBlock width="88%" height={46} radius={12} />
          <SkeletonBlock width="68%" height={46} radius={12} />
          <SkeletonText lines={2} lineHeight={16} widths={['92%', '74%']} />
          <div className="fc-skeleton-row" style={{ marginTop: 8 }}>
            <SkeletonBlock width={168} height={50} variant="pill" />
            <SkeletonBlock width={152} height={50} variant="pill" />
          </div>
        </div>
        <SkeletonBlock className="fc-sk-home-art" />
      </div>
      <div className="fc-sk-cards-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="fc-skeleton-card">
            <SkeletonBlock height={120} radius={14} style={{ marginBottom: 16 }} />
            <SkeletonBlock width="62%" height={22} radius={8} style={{ marginBottom: 10 }} />
            <SkeletonText lines={2} />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** Programs catalog skeleton matching spotlight + trio cards. */
export function ProgramsSkeleton() {
  return (
    <SkeletonRegion label="جاري تحميل البرامج..." className="public-page fc-sk-page">
      <div className="fc-sk-head">
        <SkeletonBlock width={118} height={26} variant="pill" />
        <SkeletonBlock width="72%" height={38} radius={10} />
        <SkeletonBlock width="58%" height={16} radius={8} />
      </div>
      <div className="fc-skeleton-card fc-sk-spotlight">
        <SkeletonBlock height={220} radius={16} />
        <div className="fc-sk-home-copy">
          <SkeletonBlock width={120} height={26} variant="pill" />
          <SkeletonBlock width="66%" height={28} radius={10} />
          <SkeletonText lines={3} />
          <div className="fc-skeleton-row">
            <SkeletonBlock width={145} height={44} variant="pill" />
            <SkeletonBlock width={125} height={44} variant="pill" />
          </div>
        </div>
      </div>
      <div className="fc-sk-cards-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="fc-skeleton-card">
            <SkeletonBlock height={140} radius={14} style={{ marginBottom: 16 }} />
            <SkeletonBlock width={96} height={24} variant="pill" style={{ marginBottom: 12 }} />
            <SkeletonBlock width="70%" height={22} radius={8} style={{ marginBottom: 10 }} />
            <SkeletonText lines={3} />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** Program detail skeleton matching hero card + details/sidebar grid. */
export function ProgramDetailSkeleton() {
  return (
    <SkeletonRegion label="جاري تحميل تفاصيل البرنامج..." className="public-page fc-sk-page">
      <SkeletonBlock width={190} height={18} radius={8} />
      <div className="fc-skeleton-card fc-sk-spotlight">
        <SkeletonBlock height={240} radius={18} />
        <div className="fc-sk-home-copy">
          <SkeletonBlock width={140} height={28} variant="pill" />
          <SkeletonBlock width="72%" height={34} radius={10} />
          <SkeletonText lines={3} />
          <div className="fc-skeleton-row">
            <SkeletonBlock width={165} height={48} variant="pill" />
            <SkeletonBlock width={140} height={48} variant="pill" />
          </div>
        </div>
      </div>
      <div className="fc-sk-detail-hero">
        <div className="fc-skeleton-card">
          <SkeletonBlock width="45%" height={24} radius={8} style={{ marginBottom: 16 }} />
          <SkeletonText lines={5} />
        </div>
        <div className="fc-skeleton-card">
          <SkeletonBlock width="60%" height={22} radius={8} style={{ marginBottom: 14 }} />
          <SkeletonText lines={3} />
          <SkeletonBlock height={48} variant="pill" style={{ marginTop: 18 }} />
        </div>
      </div>
    </SkeletonRegion>
  );
}

/** Articles list skeleton matching header, filter pills, lead story, and cards. */
export function ArticlesSkeleton() {
  return (
    <SkeletonRegion label="جاري تحميل المقالات..." className="public-page fc-sk-page">
      <div className="fc-sk-head">
        <SkeletonBlock width={146} height={26} variant="pill" />
        <SkeletonBlock width="68%" height={36} radius={10} />
        <SkeletonText lines={2} />
      </div>
      <div className="fc-skeleton-row">
        {Array.from({ length: 4 }).map((_, idx) => (
          <SkeletonBlock key={idx} width={96} height={36} variant="pill" />
        ))}
      </div>
      <div className="fc-skeleton-card fc-sk-spotlight">
        <SkeletonBlock height={210} radius={16} />
        <div className="fc-sk-home-copy">
          <SkeletonBlock width={110} height={24} variant="pill" />
          <SkeletonBlock width="78%" height={28} radius={10} />
          <SkeletonText lines={3} />
        </div>
      </div>
      <div className="fc-sk-cards-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="fc-skeleton-card">
            <SkeletonBlock height={150} radius={14} style={{ marginBottom: 14 }} />
            <SkeletonBlock width={86} height={22} variant="pill" style={{ marginBottom: 10 }} />
            <SkeletonBlock width="82%" height={22} radius={8} style={{ marginBottom: 10 }} />
            <SkeletonText lines={2} />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** Article reading skeleton matching breadcrumb, intro, cover image, and prose. */
export function ArticleDetailSkeleton() {
  return (
    <SkeletonRegion label="جاري تحميل المقال..." className="public-page reading-page fc-sk-page">
      <SkeletonBlock width={170} height={18} radius={8} />
      <div className="fc-sk-head">
        <SkeletonBlock width={150} height={26} variant="pill" />
        <SkeletonBlock width="82%" height={36} radius={10} />
        <SkeletonText lines={2} />
      </div>
      <SkeletonBlock height={280} radius={20} />
      <div className="fc-skeleton-card">
        <SkeletonBlock width="38%" height={24} radius={8} style={{ marginBottom: 14 }} />
        <SkeletonText lines={4} />
        <SkeletonBlock width="44%" height={24} radius={8} style={{ margin: '22px 0 14px' }} />
        <SkeletonText lines={4} />
      </div>
    </SkeletonRegion>
  );
}

/** Contact page skeleton matching hero heading and 2-column bento cards. */
export function ContactSkeleton() {
  return (
    <SkeletonRegion label="جاري تحميل بيانات التواصل..." className="public-page fc-sk-page">
      <div className="fc-sk-head">
        <SkeletonBlock width={132} height={28} variant="pill" />
        <SkeletonBlock width="64%" height={38} radius={10} />
        <SkeletonText lines={2} />
      </div>
      <div className="fc-sk-cards-2">
        {Array.from({ length: 2 }).map((_, idx) => (
          <div key={idx} className="fc-skeleton-card">
            <SkeletonBlock width={160} height={28} variant="pill" style={{ marginBottom: 16 }} />
            <SkeletonBlock width="58%" height={24} radius={8} style={{ marginBottom: 12 }} />
            <SkeletonText lines={3} />
            <SkeletonBlock height={48} radius={14} style={{ marginTop: 18 }} />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** Compact grid skeleton for time slot loading inside Booking, SlotPicker, and RescheduleDialog. */
export function BookingSlotsSkeleton({
  count = 8,
  label = 'جاري تحديث الأوقات المتاحة...',
}: {
  count?: number;
  label?: string;
}) {
  return (
    <SkeletonRegion label={label}>
      <div className="fc-sk-slots-grid">
        {Array.from({ length: count }).map((_, idx) => (
          <SkeletonBlock key={idx} height={48} radius={12} />
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** Full booking page skeleton matching service cards, day strip, slots, and ticket summary. */
export function BookingSkeleton() {
  return (
    <SkeletonRegion label="جاري تجهيز صفحة الحجز..." className="app-wrap fc-sk-page">
      <div className="fc-sk-book-layout">
        <div className="fc-skeleton-card fc-sk-page">
          <div className="fc-sk-head">
            <SkeletonBlock width={110} height={24} variant="pill" />
            <SkeletonBlock width="52%" height={34} radius={10} />
            <SkeletonBlock width="68%" height={16} radius={8} />
          </div>
          <div className="fc-sk-cards-2">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="fc-skeleton-card">
                <SkeletonBlock width={40} height={40} radius={12} style={{ marginBottom: 12 }} />
                <SkeletonBlock width="72%" height={20} radius={8} style={{ marginBottom: 10 }} />
                <SkeletonBlock width="52%" height={16} radius={8} />
              </div>
            ))}
          </div>
          <div className="fc-sk-days-strip">
            {Array.from({ length: 7 }).map((_, idx) => (
              <SkeletonBlock key={idx} height={74} radius={14} />
            ))}
          </div>
          <BookingSlotsSkeleton count={8} />
        </div>
        <div className="fc-skeleton-card">
          <SkeletonBlock width="55%" height={24} radius={8} style={{ marginBottom: 16 }} />
          <SkeletonText lines={4} />
          <SkeletonBlock height={48} variant="pill" style={{ marginTop: 20 }} />
        </div>
      </div>
    </SkeletonRegion>
  );
}

/** Booking tracking page skeleton matching status banner and QR pass card. */
export function TrackingSkeleton({ label = 'جاري تحديث حالة طلبك...' }: { label?: string }) {
  return (
    <SkeletonRegion label={label} className="app-wrap tracking-wrap fc-sk-page">
      <div className="fc-skeleton-card">
        <div className="fc-skeleton-row" style={{ justifyContent: 'space-between' }}>
          <SkeletonBlock width={140} height={28} variant="pill" />
          <SkeletonBlock width={110} height={28} variant="pill" />
        </div>
        <SkeletonBlock width="60%" height={32} radius={10} style={{ margin: '14px 0 10px' }} />
        <SkeletonText lines={2} />
      </div>
      <div className="fc-sk-cards-2">
        <div className="fc-skeleton-card">
          <SkeletonBlock height={220} radius={16} />
        </div>
        <div className="fc-skeleton-card">
          <SkeletonBlock width="48%" height={24} radius={8} style={{ marginBottom: 14 }} />
          <SkeletonText lines={5} />
          <SkeletonBlock height={46} variant="pill" style={{ marginTop: 18 }} />
        </div>
      </div>
    </SkeletonRegion>
  );
}

/** Patient account portal skeleton matching greeting header, sidebar nav, and overview cards. */
export function AccountSkeleton() {
  return (
    <SkeletonRegion label="جاري تحميل حسابك الطبي..." className="member-page fc-sk-page">
      <div className="fc-skeleton-row" style={{ justifyContent: 'space-between' }}>
        <div className="fc-sk-head" style={{ flex: 1 }}>
          <SkeletonBlock width={160} height={26} variant="pill" />
          <SkeletonBlock width="58%" height={34} radius={10} />
        </div>
        <div className="fc-skeleton-row">
          <SkeletonBlock width={142} height={44} variant="pill" />
          <SkeletonBlock width={124} height={44} variant="pill" />
        </div>
      </div>
      <div className="fc-sk-account-layout">
        <div className="fc-skeleton-card fc-sk-page">
          <div className="fc-skeleton-row">
            <SkeletonBlock width={48} height={48} variant="circle" />
            <div style={{ flex: 1 }}>
              <SkeletonBlock width="70%" height={18} radius={8} style={{ marginBottom: 8 }} />
              <SkeletonBlock width="48%" height={14} radius={6} />
            </div>
          </div>
          {Array.from({ length: 5 }).map((_, idx) => (
            <SkeletonBlock key={idx} height={42} radius={12} />
          ))}
        </div>
        <div className="fc-sk-page">
          <div className="fc-skeleton-card">
            <SkeletonBlock width={130} height={24} variant="pill" style={{ marginBottom: 14 }} />
            <SkeletonBlock width="62%" height={28} radius={10} style={{ marginBottom: 12 }} />
            <SkeletonText lines={3} />
          </div>
          <div className="fc-sk-cards-2">
            {Array.from({ length: 2 }).map((_, idx) => (
              <div key={idx} className="fc-skeleton-card">
                <SkeletonBlock width="52%" height={20} radius={8} style={{ marginBottom: 12 }} />
                <SkeletonText lines={3} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}
