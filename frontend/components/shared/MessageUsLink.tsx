'use client';

import { whatsappHref } from '@/lib/brand';
import { cn } from '@/lib/utils';

type Props = {
  className?: string;
  children: React.ReactNode;
  message?: string;
};

/** Opens WhatsApp to the published support line. Display-only; checkout still uses existing gateways. */
export default function MessageUsLink({ className, children, message }: Props) {
  return (
    <a
      href={whatsappHref(message)}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(className)}
    >
      {children}
    </a>
  );
}
