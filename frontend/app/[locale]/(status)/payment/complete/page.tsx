import { Suspense } from 'react';
import PaymentCompleteClient from './PaymentCompleteClient';

export const dynamic = 'force-dynamic';

export default function PaymentCompletePage() {
  return (
    <Suspense fallback={<p style={{ padding: 48, textAlign: 'center' }}>Loading…</p>}>
      <PaymentCompleteClient />
    </Suspense>
  );
}
