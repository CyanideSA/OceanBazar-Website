import { redirect } from 'next/navigation';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Legacy URL — forwards to zero-React BFF handoff (Firebase redirect cannot run in Next.js client pages). */
export default async function GoogleAuthRedirectPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  const sp = await searchParams;
  const q = new URLSearchParams();

  const from = sp.from;
  const next = sp.next;
  if (typeof from === 'string' && from) q.set('from', from);
  if (typeof next === 'string' && next) q.set('next', next);
  q.set('locale', locale === 'bn' ? 'bn' : 'en');

  redirect(`/api/auth/google-handoff?${q.toString()}`);
}
