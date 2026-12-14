import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Minimize2,
  MessageCircle,
  Quote,
  ShieldCheck,
  Layers,
  Trophy,
  X,
  ZoomIn,
} from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { gsap, isReducedMotion, useGSAP } from '../../../lib/motion';
import { Link } from 'react-router-dom';
import type { SuccessStory } from '@future/shared';
import { WhatsAppIcon } from '../../../components/icons/WhatsAppIcon';
import { useCatalog } from '../../../hooks/useCatalog';
import { whatsappUrl } from '../../../lib/api';
import { publicApi } from '../../../lib/portal-api';

// These reports embed annotations, so display the original photo crops instead.
const casePhotoSets = new Map([
  ['/stories/transformation_107kg.jpg', 'nada'],
  ['/stories/transformation_sameh.jpg', 'sameh'],
  ['/stories/transformation_safia.jpg', 'safia'],
]);

function resolveCaseImages(story: SuccessStory | null | undefined) {
  const mapped = casePhotoSets.get(story?.detailsImageUrl ?? '');
  const beforeImage =
    story?.beforeImageUrl || (mapped ? '/stories/compare-' + mapped + '-before.webp' : undefined);
  const afterImage =
    story?.afterImageUrl || (mapped ? '/stories/compare-' + mapped + '-after.webp' : undefined);
  return { beforeImage, afterImage };
}

function stripAgeSuffix(name: string | undefined, age?: number): string {
  if (!name) return '';
  if (age == null) return name;
  return name.replace(/\s*(?:\(\s*[0-9٠-٩۰-۹]+\s+سنة\s*\)|[0-9٠-٩۰-۹]+\s+سنة)\s*$/u, '').trim();
}

function StoryDialog({
  label,
  className,
  onClose,
  children,
}: {
  label: string;
  className: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const trigger = document.activeElement;
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => {
      requestAnimationFrame(() => {
        if (document.activeElement === document.body && trigger instanceof HTMLElement) {
          trigger.focus({ preventScroll: true });
        }
      });
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className={className}
      aria-label={label}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      {children}
    </dialog>
  );
}

function ReviewMessage({ review, whatsapp }: { review: SuccessStory; whatsapp: string }) {
  const [expanded, setExpanded] = useState(false);
  const [imageState, setImageState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [inquiry, setInquiry] = useState('');
  const mediaRef = useRef<HTMLDivElement>(null);
  const context = review.name || 'أحد عملاء المركز';
  const inquiryText = inquiry.trim()
    ? inquiry.trim() + '\n\nاستفسار بخصوص تجربة ' + context
    : 'مرحباً د. رنا، قرأت تجربة ' + context + ' وأود الاستفسار عن المتابعة وحجز موعد بالمركز.';

  return (
    <div className="rmd-body">
      {review.imageUrl && imageState !== 'error' ? (
        <>
          <div className="rmd-view-toolbar">
            <button
              type="button"
              className="rmd-control"
              aria-controls="review-message-image"
              aria-pressed={expanded}
              disabled={imageState !== 'ready'}
              onClick={() => {
                setExpanded((current) => !current);
                mediaRef.current?.scrollTo({ top: 0, left: 0 });
              }}
            >
              {expanded ? (
                <Minimize2 size={17} aria-hidden="true" />
              ) : (
                <ZoomIn size={17} aria-hidden="true" />
              )}
              {expanded ? 'عرض الصورة كاملة' : 'تكبير الرسالة'}
            </button>
          </div>
          <div
            ref={mediaRef}
            id="review-message-image"
            className={'rmd-media' + (expanded ? ' is-expanded' : '')}
            role="region"
            aria-label="صورة الرسالة"
            aria-busy={imageState === 'loading'}
            tabIndex={expanded ? 0 : undefined}
          >
            {imageState === 'loading' && (
              <span className="rmd-loading" role="status">
                جارٍ تحميل الرسالة…
              </span>
            )}
            <img
              src={review.imageUrl}
              alt="صورة الرسالة الأصلية"
              className="rmd-real-screenshot-img"
              onLoad={() => setImageState('ready')}
              onError={() => setImageState('error')}
            />
          </div>
          {review.quote && <p className="sr-only">مقتطف من الرسالة. {review.quote}</p>}
        </>
      ) : (
        <div className="rmd-text-review">
          {imageState === 'error' && <p className="rmd-status">تعذّر تحميل صورة الرسالة.</p>}
          {review.quote && <blockquote>{review.quote}</blockquote>}
        </div>
      )}

      <details className="rmd-inquiry">
        <summary>
          استفسري عن التجربة <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <div className="rmd-inquiry-content">
          <label htmlFor="story-review-inquiry">رسالتكِ لد. رنا</label>
          <textarea
            id="story-review-inquiry"
            rows={3}
            value={inquiry}
            onChange={(event) => setInquiry(event.target.value)}
            placeholder="اكتبي استفساركِ هنا"
          />
          <div className="rmd-inquiry-actions">
            <a href={whatsappUrl(whatsapp, inquiryText)} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon size={16} color="currentColor" /> إرسال عبر واتساب
            </a>
            <Link to="/booking">حجز كشف</Link>
          </div>
        </div>
      </details>
    </div>
  );
}

export function SuccessStoriesSection() {
  const sectionRef = useRef<HTMLElement>(null);

  const { data: catalogData } = useCatalog();
  const whatsapp = catalogData?.clinic.whatsapp || '201041504201';
  const [activeTab, setActiveTab] = useState<'all' | 'transformations' | 'reviews'>('all');
  const [selectedCase, setSelectedCase] = useState<SuccessStory | null>(null);
  const [selectedReview, setSelectedReview] = useState<SuccessStory | null>(null);
  const [reviewSlide, setReviewSlide] = useState<{ id: string; direction: -1 | 1 } | null>(null);

  const storiesQuery = useQuery({
    queryKey: ['public', 'stories'],
    queryFn: () => publicApi.stories(),
    staleTime: 5 * 60 * 1000,
  });

  const stories = storiesQuery.data?.stories || [];
  const { beforeImage, afterImage } = resolveCaseImages(selectedCase);
  const selectedCaseName = stripAgeSuffix(selectedCase?.name, selectedCase?.age);

  useGSAP(
    () => {
      if (isReducedMotion() || !sectionRef.current) return;

      const groups = [
        ['.stories-section-head', '.stories-section-title-wrap, .stories-trust-box'],
        ['.transformations-grid', '.transform-card-compact'],
        ['.feedback-block', '.feedback-heading, .feedback-card'],
      ];
      for (const [triggerSelector, elements] of groups) {
        const trigger = sectionRef.current.querySelector(triggerSelector);
        if (!trigger) continue;
        gsap.fromTo(
          trigger.querySelectorAll(elements),
          { opacity: 0, y: 12 },
          {
            scrollTrigger: { trigger, start: 'top 92%', once: true },
            opacity: 1,
            y: 0,
            duration: 0.55,
            stagger: 0.06,
            ease: 'power3.out',
            clearProps: 'opacity,transform',
          },
        );
      }
    },
    { scope: sectionRef, dependencies: [stories.length > 0], revertOnUpdate: true },
  );

  const transformations = useMemo(
    () => stories.filter((s) => s.storyType === 'transformation'),
    [stories],
  );

  const reviews = useMemo(() => stories.filter((s) => s.storyType === 'review'), [stories]);

  const activeReviewIndex = Math.max(
    0,
    reviews.findIndex((review) => review.id === reviewSlide?.id),
  );
  const activeReview = reviews[activeReviewIndex];
  const selectedReviewIndex = reviews.findIndex((review) => review.id === selectedReview?.id);

  function moveReview(direction: -1 | 1) {
    if (reviews.length <= 1) return;
    const index = selectedReviewIndex < 0 ? activeReviewIndex : selectedReviewIndex;
    const nextIndex = (index + direction + reviews.length) % reviews.length;
    const nextReview = reviews[nextIndex];
    setReviewSlide({ id: nextReview.id, direction });
    if (selectedReview) setSelectedReview(nextReview);
  }

  if (!stories.length && !storiesQuery.isPending) {
    return null;
  }

  return (
    <section
      ref={sectionRef}
      className="stories-section"
      id="stories"
      aria-label="قصص وتجارب النجاح"
    >
      {/* 1. Header with Trust Credential */}
      <div className="section-top stories-section-head">
        <div className="stories-section-title-wrap">
          <div className="kicker">
            <Trophy size={15} />
            <span>قصص وتجارب واقعية موثقة</span>
          </div>
          <h2>نتائج حقيقية صنعت فرقاً في حياة أصحابها.</h2>
          <p className="stories-section-sub">
            قصص ونتائج حقيقية لمرضى بدأوا رحلتهم مع دكتورة رنا، ووصلوا لوزنهم المثالي وصحتهم الأفضل
            بدون حرمان.
          </p>
        </div>

        <div className="stories-trust-box">
          <div className="stb-icon">
            <ShieldCheck size={26} />
          </div>
          <div>
            <div className="stb-number">+5,000 حالة</div>
            <div className="stb-sub">حققت أهدافها الصحية بدون حرمان</div>
          </div>
        </div>
      </div>

      {/* 2. Luxury Tab Switcher */}
      <div className="stories-tabs-pro" role="tablist" aria-label="تصفية نتائج وتجارب المركز">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'all'}
          className={`stories-tab-btn ${activeTab === 'all' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('all')}
        >
          <Layers size={16} />
          <span>كل التجارب والنتائج</span>
          <span className="stories-tab-count">{stories.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'transformations'}
          className={`stories-tab-btn ${activeTab === 'transformations' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('transformations')}
        >
          <Trophy size={16} />
          <span>صور قبل وبعد</span>
          <span className="stories-tab-count">{transformations.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'reviews'}
          className={`stories-tab-btn ${activeTab === 'reviews' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('reviews')}
        >
          <MessageCircle size={16} />
          <span>آراء العملاء</span>
          <span className="stories-tab-count">{reviews.length}</span>
        </button>
      </div>

      {/* 4. Section A: Major Transformations (Compact, Branded Cover, Deep-Dive on Click) */}
      {(activeTab === 'all' || activeTab === 'transformations') && transformations.length > 0 && (
        <div className="transformations-block">
          <div className="block-head">
            <div className="block-title-row">
              <div className="block-icon-badge">
                <Flame size={18} />
              </div>
              <div>
                <h3 className="block-title">تجارب وصور قبل وبعد</h3>
                <p className="block-sub">
                  حالات حقيقية وثقت نتائجها بالمركز — اضغطي على أي كارت لمشاهدة الصور والنتيجة
                  كاملة.
                </p>
              </div>
            </div>
          </div>

          <div className="transformations-grid">
            {transformations.map((c) => {
              const cleanName = stripAgeSuffix(c.name, c.age);

              return (
                <article
                  key={c.id}
                  className="transform-card-compact"
                  onClick={() => setSelectedCase(c)}
                  role="button"
                  tabIndex={0}
                  aria-label={`عرض تجربة ${cleanName}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedCase(c);
                    }
                  }}
                >
                  {/* Visual Cover in Unified Brand Identity */}
                  <div className="tc-cover-wrap">
                    <img
                      src="/stories/results-cover.webp"
                      alt=""
                      className="tc-cover-img"
                      width="1440"
                      height="758"
                      loading="lazy"
                    />
                    <div className="tc-cover-hover-overlay">
                      <span className="tc-hover-badge">
                        <ZoomIn size={15} />
                        <span>عرض صور قبل وبعد</span>
                      </span>
                    </div>
                  </div>

                  {/* Compact Card Body */}
                  <div className="tc-body">
                    <div className="tc-body-top">
                      <div className="tc-meta-row">
                        <div className="tc-patient-identity">
                          <span className="tc-patient-name">{cleanName}</span>
                          {c.age != null && <span className="tc-patient-age">{c.age} سنة</span>}
                        </div>
                        <span className="tc-duration-pill">
                          <Clock size={12} />
                          <span>{c.durationText}</span>
                        </span>
                      </div>

                      <h4 className="tc-title">{c.title}</h4>
                    </div>

                    <div className="tc-body-bottom">
                      <div className="tc-metrics-strip">
                        <div className="tc-metric-box">
                          <span className="tc-mb-label">الوزن السابق</span>
                          <strong className="tc-mb-val">{c.beforeWeight} كجم</strong>
                        </div>
                        <span className="tc-metric-arrow" aria-hidden="true">
                          <ArrowLeft size={16} strokeWidth={2.4} />
                        </span>
                        <div className="tc-metric-box is-target">
                          <span className="tc-mb-label">الوزن الحالي</span>
                          <strong className="tc-mb-val">{c.afterWeight} كجم</strong>
                        </div>
                        <div className="tc-loss-badge">
                          <span>-{c.weightLostKg} كجم</span>
                        </div>
                      </div>

                      <div className="tc-footer">
                        <span className="tc-program" title={c.programTitle}>
                          {c.programTitle}
                        </span>
                        <span className="tc-cta-btn">
                          <span>عرض التجربة</span>
                          <ChevronLeft size={14} />
                        </span>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {(activeTab === 'all' || activeTab === 'reviews') && activeReview && (
        <section className="feedback-block" aria-labelledby="feedback-title">
          <h3 className="feedback-heading" id="feedback-title">
            رسائل من عملائنا
          </h3>

          <div
            className="feedback-card"
            data-direction={reviewSlide?.direction === -1 ? 'previous' : 'next'}
            onKeyDown={(event) => {
              if (reviews.length > 1 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
                event.preventDefault();
                moveReview(event.key === 'ArrowLeft' ? 1 : -1);
              }
            }}
          >
            <div className="feedback-art" aria-hidden="true">
              <div className="feedback-art-paper">
                <Quote strokeWidth={1.4} />
              </div>
            </div>

            <div className="feedback-slides">
              {reviews.map((review) => {
                const isActive = review.id === activeReview.id;
                return (
                  <article
                    key={review.id}
                    className={'feedback-slide' + (isActive ? ' is-active' : '')}
                    aria-hidden={!isActive}
                  >
                    <h4 id={isActive ? 'active-feedback-title' : undefined}>{review.title}</h4>
                    {review.quote && <blockquote>{review.quote}</blockquote>}
                    {review.verified && (
                      <p className="feedback-verification">
                        <ShieldCheck size={18} aria-hidden="true" /> رسالة موثّقة
                      </p>
                    )}
                  </article>
                );
              })}
            </div>

            <footer className="feedback-controls">
              <button
                type="button"
                className="feedback-open-message"
                aria-describedby="active-feedback-title"
                aria-haspopup="dialog"
                onClick={() => setSelectedReview(activeReview)}
              >
                {activeReview.imageUrl ? 'اقرئي الرسالة الأصلية' : 'اقرئي التجربة كاملة'}
                <ArrowLeft size={19} aria-hidden="true" />
              </button>
              {reviews.length > 1 && (
                <div className="feedback-navigation" role="group" aria-label="التنقل بين الرسائل">
                  <div className="feedback-progress">
                    <span className="feedback-counter" role="status" aria-atomic="true">
                      <span className="sr-only">الرسالة </span>
                      {(activeReviewIndex + 1).toLocaleString('ar-EG')} من{' '}
                      {reviews.length.toLocaleString('ar-EG')}
                      <span className="sr-only">، {activeReview.title}</span>
                    </span>
                    <span className="feedback-progress-track" aria-hidden="true">
                      <span
                        style={{
                          inlineSize: `${((activeReviewIndex + 1) / reviews.length) * 100}%`,
                        }}
                      />
                    </span>
                  </div>
                  <button type="button" aria-label="الرسالة السابقة" onClick={() => moveReview(-1)}>
                    <ChevronRight size={23} aria-hidden="true" />
                  </button>
                  <button type="button" aria-label="الرسالة التالية" onClick={() => moveReview(1)}>
                    <ChevronLeft size={23} aria-hidden="true" />
                  </button>
                </div>
              )}
            </footer>
          </div>
        </section>
      )}

      {selectedCase && (
        <StoryDialog
          className="case-modal-backdrop"
          label="صور قبل وبعد"
          onClose={() => setSelectedCase(null)}
        >
          <div className="case-modal-dialog">
            <header className="cmd-header">
              <div>
                <h3 className="cmd-patient-title">{selectedCaseName}</h3>
                {selectedCase.age != null && (
                  <p className="cmd-patient-age">{selectedCase.age} سنة</p>
                )}
              </div>
              <button
                type="button"
                className="cmd-close-btn"
                onClick={(event) => event.currentTarget.closest('dialog')?.close()}
                aria-label="إغلاق"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </header>
            <div className="cmd-body">
              {beforeImage && afterImage ? (
                <div className="cmd-comparison">
                  <figure>
                    <figcaption>قبل</figcaption>
                    <img src={beforeImage} alt={'قبل — ' + selectedCaseName} />
                  </figure>
                  <figure>
                    <figcaption>بعد</figcaption>
                    <img src={afterImage} alt={'بعد — ' + selectedCaseName} />
                  </figure>
                </div>
              ) : selectedCase.detailsImageUrl ? (
                <img
                  className="cmd-comparison-image"
                  src={selectedCase.detailsImageUrl}
                  alt={'صورة المقارنة — ' + selectedCaseName}
                />
              ) : (
                <p className="cmd-empty">صور قبل وبعد غير متاحة حاليًا.</p>
              )}
            </div>
          </div>
        </StoryDialog>
      )}

      {selectedReview && (
        <StoryDialog
          className="review-modal-backdrop"
          label="معاينة تجربة العميل الأصلية"
          onClose={() => setSelectedReview(null)}
        >
          <div
            className="review-modal-dialog"
            onKeyDown={(event) => {
              if (
                reviews.length < 2 ||
                (event.target instanceof HTMLElement &&
                  event.target.closest(
                    'input, textarea, select, [contenteditable], .rmd-media.is-expanded',
                  ))
              )
                return;
              if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault();
                moveReview(event.key === 'ArrowLeft' ? 1 : -1);
              }
            }}
          >
            <header className="rmd-header">
              <h3 className="rmd-title">{selectedReview.title}</h3>
              <button
                type="button"
                className="rmd-close-btn"
                aria-label="إغلاق"
                onClick={(event) => event.currentTarget.closest('dialog')?.close()}
              >
                <X size={21} aria-hidden="true" />
              </button>
            </header>

            <ReviewMessage key={selectedReview.id} review={selectedReview} whatsapp={whatsapp} />

            {reviews.length > 1 && (
              <footer className="rmd-footer" aria-label="التنقل بين الرسائل">
                <button type="button" className="rmd-control" onClick={() => moveReview(-1)}>
                  <ChevronRight size={18} aria-hidden="true" /> السابقة
                </button>
                <span className="rmd-nav-counter" aria-live="polite">
                  {selectedReviewIndex + 1} من {reviews.length}
                </span>
                <button type="button" className="rmd-control" onClick={() => moveReview(1)}>
                  التالية <ChevronLeft size={18} aria-hidden="true" />
                </button>
              </footer>
            )}
          </div>
        </StoryDialog>
      )}
    </section>
  );
}
