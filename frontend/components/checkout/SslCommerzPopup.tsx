'use client';

type Props = {
  gatewayUrl: string;
  sessionkey?: string;
  onClose: () => void;
  onComplete: (result: 'success' | 'failed' | 'cancelled' | 'unknown', redirectUrl?: string) => void;
};

/** Hosted payment window. The gateway URL comes from the existing payments API. */
export default function SslCommerzPopup({ gatewayUrl, onClose, onComplete }: Props) {
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-6">
      <div className="flex h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-card shadow-soft-lg sm:h-[80vh] sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="text-sm font-semibold text-foreground">Secure payment</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => onComplete('success')} className="rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
              I have paid
            </button>
            <button type="button" onClick={onClose} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold">
              Close
            </button>
          </div>
        </div>
        <iframe title="Secure payment" src={gatewayUrl} className="h-full w-full flex-1 bg-white" />
      </div>
    </div>
  );
}
