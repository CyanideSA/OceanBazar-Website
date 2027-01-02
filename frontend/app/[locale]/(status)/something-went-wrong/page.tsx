import { redirect } from 'next/navigation';

/**
 * Legacy dark error detail page removed per Blooming Buy light-theme standard.
 * Redirects cleanly back to the storefront home for the active locale.
 */
export default async function SomethingWentWrongPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;
  redirect(`/${locale === 'bn' ? 'bn' : 'en'}`);
}
