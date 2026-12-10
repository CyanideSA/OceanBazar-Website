'use client';

import { useEffect } from 'react';

const AUTH_WALL_SRC = '/ob-auth-wall.jpg';

type AuthPageShellProps = {
  children: React.ReactNode;
};

export default function AuthPageShell({ children }: AuthPageShellProps) {
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
    };
    img.onerror = () => {
    };
    img.src = AUTH_WALL_SRC;
  }, []);

  return (
    <div className="ob-auth-page relative min-h-screen flex items-center justify-center px-4 py-12 overflow-hidden">
      <div
        className="ob-auth-page__wall absolute inset-0 bg-cover bg-center bg-no-repeat scale-105"
        style={{ backgroundImage: `url('${AUTH_WALL_SRC}')` }}
        aria-hidden
      />
      <div
        className="ob-auth-page__scrim absolute inset-0 bg-gradient-to-br from-black/50 via-black/30 to-black/55 dark:from-black/60 dark:via-black/45 dark:to-black/65"
        aria-hidden
      />
      <div className="relative z-10 w-full max-w-md">{children}</div>
    </div>
  );
}

export function AuthPageLoading() {
  return (
    <div className="ob-auth-page relative min-h-screen flex items-center justify-center overflow-hidden">
      <div
        className="ob-auth-page__wall absolute inset-0 bg-cover bg-center bg-no-repeat scale-105"
        style={{ backgroundImage: `url('${AUTH_WALL_SRC}')` }}
        aria-hidden
      />
      <div className="ob-auth-page__scrim absolute inset-0 bg-black/45" aria-hidden />
      <div className="relative z-10 h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
    </div>
  );
}
