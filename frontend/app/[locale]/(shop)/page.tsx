import { getTranslations } from 'next-intl/server';
import type { Metadata } from 'next';
import HomePageContent from '@/components/home/HomePageContent';
import { fetchHomeCatalog } from '@/lib/fetchHomeCatalog';

export const revalidate = 30;

export async function generateMetadata(props: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const params = await props.params;
  const t = await getTranslations({ locale: params.locale, namespace: 'home' });
  return {
    title: t('hero.title'),
    description: t('hero.subtitle'),
  };
}

export default async function HomePage(props: { params: Promise<{ locale: string }> }) {
  const params = await props.params;
  const catalog = await fetchHomeCatalog(params.locale);

  // #region agent log
  fetch('http://127.0.0.1:7571/ingest/657c47ec-d5cb-4ecf-8919-1d19ec61b573',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'ba147f'},body:JSON.stringify({sessionId:'ba147f',runId:'ssr-pre',hypothesisId:'H3',location:'app/[locale]/(shop)/page.tsx',message:'HomePage SSR catalog',data:{locale:params.locale,heroSlides:catalog.heroSlides?.length??0,testimonials:catalog.testimonials?.length??0,featured:catalog.sections?.featured?.products?.length??0,hasFacebook:Boolean(catalog.settings?.facebookUrl)},timestamp:Date.now()})}).catch(()=>{});
  // #endregion

  return <HomePageContent catalog={catalog} />;
}
