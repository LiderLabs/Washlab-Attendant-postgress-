'use client';

import { useEffect, useState } from 'react';
import { useQuery } from 'convex/react';
import { api } from '@jordan6699/washlab-backend/api';
import { Repeat } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SubscriptionVerifyDialog } from './SubscriptionVerifyDialog';
import { SubscriptionRedeemCard } from './SubscriptionRedeemCard';

const CTX_KEY = 'washlab_subscription_ctx';

interface Props {
  stationToken: string;
  orderId: string;
  orderNumber?: string;
  disabled?: boolean;
  /** keeps the payment page mounted while the success screen is showing */
  onActiveChange?: (active: boolean) => void;
  onPaid: () => void;
}

/**
 * Payment page strip: "this customer has an active subscription".
 * Covers customers who didn't mention it, and ones already verified from the dashboard.
 * NOTE: render this once in the page's main return (not inside an inner component).
 */
export function SubscriptionPayBanner({ stationToken, orderId, orderNumber, disabled, onActiveChange, onPaid }: Props) {
  const found: any[] | undefined = useQuery((api as any).subscriptions.stationFindForOrder, {
    stationToken,
    orderId: orderId as any,
  });

  const [ctxOtpId, setCtxOtpId] = useState<string | null>(null);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(CTX_KEY);
      if (raw) setCtxOtpId(JSON.parse(raw).otpId ?? null);
    } catch {}
  }, []);
  const ctxState: any = useQuery(
    (api as any).subscriptions.stationGetOtpState,
    ctxOtpId ? { stationToken, otpId: ctxOtpId as any } : 'skip'
  );

  const [verifyFor, setVerifyFor] = useState<any>(null);
  const [redeemOtpId, setRedeemOtpId] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);

  const openRedeem = (otpId: string) => {
    setRedeemOtpId(otpId);
    onActiveChange?.(true);
  };

  const closeRedeem = () => {
    setRedeemOtpId(null);
    onActiveChange?.(false);
    if (paid) {
      try { sessionStorage.removeItem(CTX_KEY); } catch {}
      onPaid();
    }
  };

  const list = found ?? [];

  return (
    <>
      {list.length > 0 && !redeemOtpId && (
        <div className="mx-4 sm:mx-6 mt-3 space-y-2">
          {list.map((s: any) => {
            const verified = !!ctxState?.verified && ctxState.subscription?._id === s._id;
            return (
              <div key={s._id} className="flex items-center gap-3 p-3 rounded-xl bg-primary/5 border border-primary/20">
                <Repeat className="w-4 h-4 text-primary shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">
                    Active subscription: {s.planName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {s.loadsRemaining} of {s.loadsTotal} tokens left · {s.code}
                    {verified ? ' · verified' : ''}
                  </p>
                </div>
                <Button
                  size="sm"
                  disabled={disabled}
                  onClick={() => (verified && ctxOtpId ? openRedeem(ctxOtpId) : setVerifyFor(s))}
                >
                  {verified ? 'Apply subscription' : 'Use subscription'}
                </Button>
              </div>
            );
          })}
        </div>
      )}

      <SubscriptionVerifyDialog
        stationToken={stationToken}
        subscription={verifyFor}
        onClose={() => setVerifyFor(null)}
        onVerified={(otpId) => {
          setVerifyFor(null);
          setCtxOtpId(otpId);
          try { sessionStorage.setItem(CTX_KEY, JSON.stringify({ otpId })); } catch {}
          openRedeem(otpId);
        }}
      />

      <Dialog open={!!redeemOtpId} onOpenChange={(o) => !o && closeRedeem()}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Pay with subscription</DialogTitle>
            <DialogDescription>Order {orderNumber ? `#${orderNumber}` : ''}</DialogDescription>
          </DialogHeader>
          {redeemOtpId && (
            <SubscriptionRedeemCard
              stationToken={stationToken}
              otpId={redeemOtpId}
              orderId={orderId}
              orderNumber={orderNumber}
              onRedeemed={() => setPaid(true)}
              onDone={closeRedeem}
              onExpired={() => {
                setRedeemOtpId(null);
                onActiveChange?.(false);
                try { sessionStorage.removeItem(CTX_KEY); } catch {}
                setCtxOtpId(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export default SubscriptionPayBanner;
