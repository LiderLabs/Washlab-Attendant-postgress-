'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from 'convex/react';
import { api } from '@jordan6699/washlab-backend/api';
import { format } from 'date-fns';
import { Search, Repeat, ShieldCheck, Plus, ArrowRight, Loader2, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useStationSession } from '@/hooks/useStationSession';
import { OwnedVoucher, GiftVoucher } from '@/components/VoucherCard';
import { SubscriptionVerifyDialog } from '../SubscriptionVerifyDialog';
import { SubscriptionRedeemCard } from '../SubscriptionRedeemCard';

const CTX_KEY = 'washlab_subscription_ctx';

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-green-100 text-green-700',
  expired: 'bg-amber-100 text-amber-700',
  exhausted: 'bg-blue-100 text-blue-700',
  cancelled: 'bg-red-100 text-red-700',
};

export function SubscriptionsContent() {
  const router = useRouter();
  const { stationToken, isSessionValid } = useStationSession();

  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [verifyFor, setVerifyFor] = useState<any>(null);
  const [otpId, setOtpId] = useState<string | null>(null);
  const [redeemOrder, setRedeemOrder] = useState<any>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const isGift = /^GV-/i.test(debounced);

  const results: any[] | undefined = useQuery(
    (api as any).subscriptions.stationLookup,
    stationToken && isSessionValid && debounced.length >= 3 && !isGift ? { stationToken, query: debounced } : 'skip'
  );

  const giftResult: any = useQuery(
    (api as any).subscriptions.stationGiftVoucherLookup,
    stationToken && isSessionValid && isGift && debounced.length >= 5 ? { stationToken, code: debounced } : 'skip'
  );

  const startGiftOrder = (code: string) => {
    try {
      sessionStorage.setItem('washlab_pending_voucher', JSON.stringify({ code, at: Date.now() }));
      sessionStorage.removeItem('washlab_prefilledCustomer');
    } catch {}
    router.push('/washstation/new-order');
  };

  const otpState: any = useQuery(
    (api as any).subscriptions.stationGetOtpState,
    stationToken && otpId ? { stationToken, otpId: otpId as any } : 'skip'
  );
  const orders: any[] | undefined = useQuery(
    (api as any).subscriptions.stationOrdersForVerified,
    stationToken && otpId && otpState?.verified ? { stationToken, otpId: otpId as any } : 'skip'
  );

  const reset = () => {
    setOtpId(null);
    setRedeemOrder(null);
    setVerifyFor(null);
    setSearch('');
    try { sessionStorage.removeItem(CTX_KEY); } catch {}
  };

  const startNewOrder = () => {
    if (!otpId || !otpState) return;
    try {
      sessionStorage.setItem(CTX_KEY, JSON.stringify({ otpId }));
      if (otpState.customerId) {
        sessionStorage.setItem(
          'washlab_prefilledCustomer',
          JSON.stringify({
            id: otpState.customerId,
            name: otpState.customerName || 'Customer',
            phone: otpState.phoneNumber || '',
            email: otpState.customerEmail || '',
            skipPhone: true,
          })
        );
      }
    } catch {}
    router.push('/washstation/new-order');
  };

  const goToComplete = (orderId: string) => {
    reset();
    router.push(`/washstation/order-complete?orderId=${orderId}&paymentMethod=subscription&amountPaid=0&changeDue=0`);
  };

  if (!isSessionValid || !stationToken) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // ───────────────────────── verified: pick an order or start a new one
  if (otpId && otpState?.verified) {
    const sub = otpState.subscription;
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <Card>
          <CardContent className="p-5 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-green-600 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-foreground">{sub.customerName} is verified</p>
              <p className="text-sm text-muted-foreground">
                {sub.planName} · <span className="font-medium text-foreground">{sub.loadsRemaining}</span> of{' '}
                {sub.loadsTotal} tokens left
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={reset}>Cancel</Button>
          </CardContent>
        </Card>

        {redeemOrder ? (
          <Card>
            <CardHeader><CardTitle className="text-base">Order #{redeemOrder.orderNumber}</CardTitle></CardHeader>
            <CardContent>
              <SubscriptionRedeemCard
                stationToken={stationToken}
                otpId={otpId}
                orderId={redeemOrder._id}
                orderNumber={redeemOrder.orderNumber}
                onDone={() => goToComplete(redeemOrder._id)}
                onExpired={reset}
              />
              <Button variant="ghost" size="sm" className="mt-3" onClick={() => setRedeemOrder(null)}>
                ← Choose a different order
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader><CardTitle className="text-base">Unpaid orders for this customer</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {orders === undefined ? (
                  <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                ) : orders.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No unpaid orders yet. Create the order, then pay with the subscription.</p>
                ) : (
                  orders.map((o: any) => (
                    <button
                      key={o._id}
                      onClick={() => setRedeemOrder(o)}
                      className="w-full flex items-center justify-between p-3 rounded-xl border border-border hover:border-primary/50 text-left transition-colors"
                    >
                      <div>
                        <p className="font-medium">Order #{o.orderNumber}</p>
                        <p className="text-xs text-muted-foreground">
                          {String(o.serviceType).replace(/_/g, ' ')} · {String(o.status).replace(/_/g, ' ')} · {format(new Date(o.createdAt), 'MMM d, h:mm a')}
                        </p>
                      </div>
                      <span className="text-sm text-primary flex items-center gap-1">Apply <ArrowRight className="w-4 h-4" /></span>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>

            <Button onClick={startNewOrder} className="w-full h-12 gap-2">
              <Plus className="w-4 h-4" /> Create new walk-in order for this customer
            </Button>
            <p className="text-xs text-muted-foreground text-center">
              Stays verified for 30 minutes. At payment you&apos;ll be able to apply the subscription without verifying again.
            </p>
          </>
        )}
      </div>
    );
  }

  // ───────────────────────── search
  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Subscriptions and vouchers</h1>
        <p className="text-sm text-muted-foreground mt-1">Look up a subscription or a gift voucher by code or phone number, then start the order.</p>
      </div>

      {otpId && otpState && !otpState.verified && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
          <AlertTriangle className="w-4 h-4" />
          Verification expired. Search and verify the customer again.
        </div>
      )}

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          autoFocus
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Subscription code, gift voucher code (GV-...) or phone number"
          className="pl-10 h-12"
        />
      </div>

      {debounced.length >= 3 && !isGift && results === undefined && (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      )}

      {debounced.length >= 3 && results && results.length === 0 && (
        <div className="text-center py-10 text-muted-foreground">
          <Repeat className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No subscription found for &ldquo;{debounced}&rdquo;.</p>
        </div>
      )}

      {isGift && debounced.length >= 5 && giftResult === undefined && (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      )}

      {isGift && giftResult && !giftResult.found && (
        <div className="text-center py-10 text-muted-foreground">
          <Repeat className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No gift voucher found for &ldquo;{debounced}&rdquo;. Check the code and try again.</p>
        </div>
      )}

      {isGift && giftResult?.found && (
        <div className="space-y-3">
          <GiftVoucher voucher={giftResult.voucher} />
          {giftResult.valid ? (
            <>
              <Button className="w-full h-12 text-base gap-2" onClick={() => startGiftOrder(giftResult.voucher.code)}>
                <Plus className="w-5 h-5" />Start order with this voucher<ArrowRight className="w-5 h-5" />
              </Button>
              <p className="text-xs text-muted-foreground text-center">
                Takes GHS {giftResult.voucher.discountValue} off a wash and dry order. It is used up when the payment is completed.
              </p>
            </>
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {giftResult.reason}
            </div>
          )}
        </div>
      )}

      {debounced.length >= 3 && results && results.length > 1 && (
        <p className="text-sm text-muted-foreground">{results.length} subscriptions found. Pick the right one.</p>
      )}

      {(results ?? []).map((s: any) => {
        const canUse = s.status === 'active' && s.validAtThisBranch;
        return (
          <div key={s._id} className="space-y-3">
            <OwnedVoucher sub={s} titleMode="customer" />
            <div className="wl-details rounded-xl border border-border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs uppercase tracking-wider text-muted-foreground">Code</span>
                <span className="font-mono text-2xl font-bold tracking-widest text-foreground">{s.code}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Phone</p>
                  <p className="text-base font-medium text-foreground">{s.phoneNumber}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Bought</p>
                  <p className="text-base font-medium text-foreground">{(s.paidAt ?? s.activatedAt ?? s.createdAt) ? format(new Date(s.paidAt ?? s.activatedAt ?? s.createdAt), 'MMM d, yyyy, h:mm a') : '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{s.status === 'expired' ? 'Expired' : 'Valid until'}</p>
                  <p className="text-base font-medium text-foreground">{s.expiresAt ? format(new Date(s.expiresAt), 'MMM d, yyyy') : '-'}</p>
                  {s.expiresAt && s.status === 'active' && Math.ceil((s.expiresAt - Date.now()) / 86400000) <= 7 ? (
                    <p className="text-xs text-amber-600 font-medium">Expires soon</p>
                  ) : null}
                </div>
              </div>
            </div>
            {!s.validAtThisBranch && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                This subscription isn&apos;t valid at this branch.
              </div>
            )}
            {s.status !== 'active' && s.validAtThisBranch && (
              <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {s.status === 'exhausted' ? 'All washes on this package have been used.' : s.status === 'expired' ? 'This package has expired.' : 'This package can\u2019t be used.'}
              </div>
            )}
            <Button className="w-full h-12 text-base gap-2" disabled={!canUse} onClick={() => setVerifyFor(s)}>
              <ShieldCheck className="w-5 h-5" />
              {canUse ? 'Verify customer & use' : 'Can\u2019t be used'}
            </Button>
          </div>
        );
      })}

      <SubscriptionVerifyDialog
        stationToken={stationToken}
        subscription={verifyFor}
        onClose={() => setVerifyFor(null)}
        onVerified={(id) => {
          setVerifyFor(null);
          setOtpId(id);
        }}
      />
    </div>
  );
}

export default SubscriptionsContent;
