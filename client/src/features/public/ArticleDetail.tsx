import { Link, useParams } from 'react-router-dom';
import { PublicIntro } from '../../components/PublicIntro';
import { ArticleDetailSkeleton } from '../../components/Skeleton';
import { ButtonLink } from '../../components/ui';
import { useCatalog } from '../../hooks/useCatalog';
import { ArticleArtwork, readingTime } from '../home/components/ArticlesSection';
import { NotFound } from './NotFound';

export function ArticleDetail() {
  const { slug } = useParams();
  const { data, isPending } = useCatalog();
  if (isPending) return <ArticleDetailSkeleton />;
  const a = data?.articles.find((item) => item.slug === slug);
  if (!a) return <NotFound />;
  return (
    <main className="public-page reading-page">
      <div className="crumb">
        <Link to="/articles">مقالات ونصائح</Link> / {a.category}
      </div>
      <PublicIntro kicker={a.category + ' · ' + readingTime(a.minutes)} title={a.title}>
        {a.intro}
      </PublicIntro>
      <ArticleArtwork article={a} featured className="reading-image" />
      <article className="prose">
        {(Array.isArray(a.body) ? a.body : []).map((p, i) => (
          <section key={p || i}>
            <h2>{['بداية هادئة', 'خطوة تناسب يومك', 'ناقشي التفاصيل مع المختصة'][i]}</h2>
            <p>{p}</p>
          </section>
        ))}
      </article>
      <div className="reading-cta">
        <h3>تحتاجين خطة تناسب احتياجك؟</h3>
        <ButtonLink to="/booking">احجزي استشارتك</ButtonLink>
      </div>
    </main>
  );
}
