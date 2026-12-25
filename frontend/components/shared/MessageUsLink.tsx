'use client';

import Link from 'next/link';
import { useLocale } from 'next-intl';
import { cn } from '@/lib/utils';

type Props = {
  className?: string;
  children: React.ReactNode;
  message?: string;
};

/** Opens Blooming Buy live chat. Message is kept for call-site compatibility. */
export default function MessageUsLink({ className, children }: Props) {
  const locale = useLocale();
  return (
    <Link href={`/${locale}/chat`} className={cn(className)}>
      {children}
    </Link>
  );
}
