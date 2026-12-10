'use client';

import { User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { resolvePublicMediaUrl } from '@/lib/mediaUrl';

export default function UserAvatar({
  src,
  className,
  iconClassName,
}: {
  src?: string | null;
  className?: string;
  iconClassName?: string;
}) {
  const url = resolvePublicMediaUrl(src);
  if (url) {
    return (
      <img
        src={url}
        alt=""
        className={cn('rounded-full object-cover bg-primary/10 ring-1 ring-primary/15', className)}
      />
    );
  }
  return <User className={iconClassName || className} />;
}
