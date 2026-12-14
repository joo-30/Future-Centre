import { ArrowLeft, BookOpen } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArticlesSkeleton } from '../../components/Skeleton';
import { ErrorState } from '../../components/ui';
import { useCatalog } from '../../hooks/useCatalog';
import { gsap, isReducedMotion, useGSAP } from '../../lib/motion';
import { ArticleArtwork, readingTime } from '../home/components/ArticlesSection';

const ALL_CATEGORY = 'الكل';

export function Articles() {
  const mainRef = useRef<HTMLElement>(null);
  const { data, isPending, error, refetch } = useCatalog();
  const [selectedCategory, setSelectedCategory] = useState<string>(ALL_CATEGORY);

  const publishedArticles = useMemo(() => {
    if (!data?.articles) return [];
    return data.articles.filter((article) => article.published !== false);
  }, [data]);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(publishedArticles.map((article) => article.category).filter(Boolean)),
    );
    return unique.length > 1 ? [ALL_CATEGORY, ...unique] : [];
  }, [publishedArticles]);

  const filteredArticles = useMemo(() => {
    if (selectedCategory === ALL_CATEGORY) return publishedArticles;
    return publishedArticles.filter((article) => article.category === selectedCategory);
  }, [publishedArticles, selectedCategory]);

  const leadArticle = useMemo(() => {
    if (selectedCategory !== ALL_CATEGORY || filteredArticles.length <= 1) return null;
    return filteredArticles.find((a) => a.slug === 'meal-planning') ?? filteredArticles[0];
  }, [filteredArticles, selectedCategory]);

  const gridArticles = useMemo(() => {
    if (!leadArticle) return filteredArticles;
    return filteredArticles.filter((article) => article.slug !== leadArticle.slug);
  }, [filteredArticles, leadArticle]);

  useGSAP(
    () => {
      if (isPending || !data || !mainRef.current || isReducedMotion()) return;
      const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
      tl.fromTo(
        '.articles-sanctuary-head',
        { opacity: 0.85, y: 10 },
        { opacity: 1, y: 0, duration: 0.35, clearProps: 'opacity,transform' },
      )
        .fromTo(
          '.articles-lead-card',
          { opacity: 0.85, y: 12 },
          { opacity: 1, y: 0, duration: 0.4, clearProps: 'opacity,transform' },
          '-=0.18',
        )
        .fromTo(
          '.articles-note-card',
          { opacity: 0.85, y: 12 },
          { opacity: 1, y: 0, duration: 0.4, stagger: 0.06, clearProps: 'opacity,transform' },
          '-=0.22',
        );
    },
    { scope: mainRef, dependencies: [isPending, data] },
  );

  if (isPending) return <ArticlesSkeleton />;
  if (!data) {
    return (
      <ErrorState
        message={error?.message || 'تعذر تحميل المقالات.'}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <main ref={mainRef} className="public-page articles-sanctuary-page">
      <header className="articles-sanctuary-head">
        <div className="articles-head-copy">
          <span className="articles-eyebrow">مفكرة التغذية والعافية</span>
          <h1>معرفة بسيطة، ليوم أفضل.</h1>
          <p className="articles-head-lead">
            أفكار هادئة لتنظيم يومكِ والاستعداد للاستشارة — المحتوى للتوعية العامة ولا يحدد خطة
            علاجية.
          </p>
        </div>

        {categories.length > 0 && (
          <nav className="articles-filter-bar" aria-label="تصنيف المقالات">
            {categories.map((cat) => {
              const isActive = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  className={`articles-filter-pill ${isActive ? 'is-active' : ''}`.trim()}
                  onClick={() => setSelectedCategory(cat)}
                  aria-pressed={isActive}
                >
                  {cat}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {filteredArticles.length === 0 ? (
        <div className="articles-empty-card">
          <BookOpen size={24} aria-hidden="true" />
          <p>لا توجد مقالات منشورة في هذا التصنيف حالياً.</p>
        </div>
      ) : (
        <div className="articles-content-stack">
          {/* 1. Featured Lead Article — Emerald Sanctuary + Blended Studio Meal Art */}
          {leadArticle && (
            <article className="articles-lead-card">
              <Link
                className="articles-lead-link"
                to={'/articles/' + leadArticle.slug}
                aria-labelledby={'article-lead-title-' + leadArticle.slug}
              >
                <ArticleArtwork article={leadArticle} featured className="articles-lead-art" />
                <div className="articles-lead-copy">
                  <div className="articles-card-meta">
                    <span className="articles-cat-pill">{leadArticle.category}</span>
                    <span className="articles-read-time">{readingTime(leadArticle.minutes)}</span>
                  </div>
                  <h2 id={'article-lead-title-' + leadArticle.slug}>{leadArticle.title}</h2>
                  {leadArticle.intro && <p className="articles-lead-intro">{leadArticle.intro}</p>}
                  <span className="articles-lead-cta">
                    <span>اقرئي المقال</span>
                    <ArrowLeft size={18} aria-hidden="true" />
                  </span>
                </div>
              </Link>
            </article>
          )}

          {/* 2. Secondary Architectural Linen Cards — Blended Studio Artwork + Equal Rhythm */}
          {gridArticles.length > 0 && (
            <div className="articles-notes-grid">
              {gridArticles.map((article) => (
                <article className="articles-note-card" key={article.slug}>
                  <Link
                    className="articles-note-link"
                    to={'/articles/' + article.slug}
                    aria-labelledby={'article-title-' + article.slug}
                  >
                    <div className="articles-note-art-wrap" aria-hidden="true">
                      <ArticleArtwork article={article} className="articles-note-art" />
                    </div>
                    <div className="articles-note-copy">
                      <div className="articles-note-top">
                        <div className="articles-card-meta">
                          <span className="articles-cat-pill">{article.category}</span>
                          <span className="articles-read-time">{readingTime(article.minutes)}</span>
                        </div>
                        <h2 id={'article-title-' + article.slug}>{article.title}</h2>
                        {article.intro && <p className="articles-note-intro">{article.intro}</p>}
                      </div>

                      <span className="articles-note-read">
                        <span>اقرئي المقال</span>
                        <ArrowLeft size={17} aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Calm Consultation Anchor Strip */}
      <section className="articles-booking-strip" aria-label="حجز استشارة">
        <div>
          <strong>جاهزة لخطة تناسب جسمكِ ويومكِ؟</strong>
          <span>ابدئي بتقييم شامل وفحص InBody بالعيادة مع د. رنا ياسر الشورى.</span>
        </div>
        <Link className="articles-booking-btn" to="/booking">
          <span className="text-white">احجزي استشارتكِ</span>
          <ArrowLeft size={17} aria-hidden="true" />
        </Link>
      </section>
    </main>
  );
}
