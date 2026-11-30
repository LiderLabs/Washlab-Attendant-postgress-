'use client';

import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '@jordan6699/washlab-backend/api';
import { toast } from 'sonner';
import { CheckCircle2, Loader2, MessageCircle, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  stationToken: string;
  otpId: string;
  orderId: string;
  orderNumber?: string;
  /** fired as soon as the redemption succeeds (order is now paid) */
  onRedeemed?: () => void;
  /** fired when the attendant taps Continue on the success screen */
  onDone: () => void;
  /** verification no longer valid */
  onExpired?: () => void;
}

const Stepper = ({
  label,
  hint,
  value,
  min = 0,
  max = 20,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (n: number) => void;
}) => (
  <div className="flex items-center justify-between py-2">
    <div>
      <p className="text-sm font-medium text-foreground">{label}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        className="w-8 h-8 rounded-lg border border-border flex items-center justify-center disabled:opacity-30"
      >
        <Minus className="w-4 h-4" />
      </button>
      <span className="w-6 text-center font-semibold tabular-nums">{value}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        className="w-8 h-8 rounded-lg border border-border flex items-center justify-center disabled:opacity-30"
      >
        <Plus className="w-4 h-4" />
      </button>
    </div>
  </div>
);

/**
 * A subscription token = one FULL load (wash + dry).
 * Extra wash / extra dry each use another token. Applying marks the order paid.
 */
export function SubscriptionRedeemCard({ stationToken, otpId, orderId, orderNumber, onRedeemed, onDone, onExpired }: Props) {
  const state: any = useQuery((api as any).subscriptions.stationGetOtpState, { stationToken, otpId: otpId as any });
  const redeem = useMutation((api as any).subscriptions.stationRedeem);

  const [baseLoads, setBaseLoads] = useState(1);
  const [extraWash, setExtraWash] = useState(0);
  const [extraDry, setExtraDry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);

  if (state === undefined) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (result) {
    return (
      <div className="text-center space-y-4 py-2">
        <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto" />
        <div>
          <p className="text-lg font-bold text-foreground">Paid with subscription</p>
          <p className="text-sm text-muted-foreground">Order #{result.orderNumber}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl bg-muted/50 p-3">
            <p className="text-xs text-muted-foreground">Tokens used</p>
            <p className="text-xl font-bold">{result.tokensUsed}</p>
          </div>
          <div className="rounded-xl bg-muted/50 p-3">
            <p className="text-xs text-muted-foreground">Tokens left</p>
            <p className="text-xl font-bold">{result.loadsRemaining}</p>
          </div>
        </div>
        <a
          href={result.waLink}
          target="_blank"
          rel="noreferrer"
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-medium"
        >
          <MessageCircle className="w-4 h-4" />
          Send receipt on WhatsApp
        </a>
        <Button onClick={onDone} className="w-full">Continue</Button>
      </div>
    );
  }

  if (!state || !state.verified) {
    return (
      <div className="text-center space-y-3 py-4">
        <p className="text-sm text-muted-foreground">Verification has expired. Please verify the customer again.</p>
        <Button variant="outline" onClick={() => onExpired?.()}>Verify again</Button>
      </div>
    );
  }

  const sub = state.subscription;
  const tokens = baseLoads + extraWash + extraDry;
  const left = sub.loadsRemaining;
  const notEnough = tokens > left;

  const apply = async () => {
    setBusy(true);
    try {
      const res = await redeem({
        stationToken,
        otpId: otpId as any,
        orderId: orderId as any,
        baseLoads,
        extraWash,
        extraDry,
      });
      setResult(res);
      onRedeemed?.();
    } catch (e: any) {
      toast.error(e?.message || 'Could not apply subscription');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border p-3">
        <p className="font-semibold text-foreground">{sub.customerName}</p>
        <p className="text-sm text-muted-foreground">
          {sub.planName} · <span className="font-medium text-foreground">{left}</span> of {sub.loadsTotal} tokens left
        </p>
        {orderNumber && <p className="text-xs text-muted-foreground mt-1">Applying to order #{orderNumber}</p>}
      </div>

      <div className="divide-y divide-border">
        <Stepper label="Full load" hint="Wash + dry = 1 token" value={baseLoads} min={1} onChange={setBaseLoads} />
        <Stepper label="Extra wash" hint="1 token each" value={extraWash} onChange={setExtraWash} />
        <Stepper label="Extra dry" hint="1 token each" value={extraDry} onChange={setExtraDry} />
      </div>

      <div className={`flex items-center justify-between rounded-xl px-4 py-3 ${notEnough ? 'bg-destructive/10' : 'bg-primary/10'}`}>
        <span className="text-sm font-medium">Tokens to use</span>
        <span className={`text-xl font-bold ${notEnough ? 'text-destructive' : 'text-primary'}`}>
          {tokens} <span className="text-sm font-normal text-muted-foreground">/ {left} left</span>
        </span>
      </div>
      {notEnough && <p className="text-xs text-destructive">Not enough tokens left for this order.</p>}

      <Button onClick={apply} disabled={busy || notEnough} className="w-full h-12">
        {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
        Apply subscription &amp; mark paid
      </Button>
    </div>
  );
}

export default SubscriptionRedeemCard;
