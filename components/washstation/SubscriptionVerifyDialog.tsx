'use client';

import { useEffect, useState } from 'react';
import { useMutation } from 'convex/react';
import { api } from '@jordan6699/washlab-backend/api';
import { toast } from 'sonner';
import { Loader2, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ActionVerification } from './ActionVerification';

export interface VerifiableSubscription {
  _id: string;
  code: string;
  planName: string;
  customerName: string;
  loadsRemaining: number;
  loadsTotal: number;
}

interface Props {
  stationToken: string;
  subscription: VerifiableSubscription | null;
  onClose: () => void;
  /** Called once the customer's code has been verified. */
  onVerified: (otpId: string) => void;
}

/**
 * Step 1: attendant verifies their own PIN (same as payments) -> a code is sent to the customer.
 * Step 2: customer reads the code out, attendant types it in. The attendant never sees the code.
 */
export function SubscriptionVerifyDialog({ stationToken, subscription, onClose, onVerified }: Props) {
  const requestOtp = useMutation((api as any).subscriptions.stationRequestOtp);
  const verifyOtp = useMutation((api as any).subscriptions.stationVerifyOtp);

  const [step, setStep] = useState<'pin' | 'code'>('pin');
  const [otp, setOtp] = useState<{ otpId: string; expiresAt: number; maskedPhone: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  // reset whenever a different subscription is opened
  useEffect(() => {
    setStep('pin');
    setOtp(null);
    setCode('');
    setError(null);
    setBusy(false);
  }, [subscription?._id]);

  useEffect(() => {
    if (step !== 'code') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [step]);

  if (!subscription) return null;

  const secsLeft = otp ? Math.max(0, Math.floor((otp.expiresAt - now) / 1000)) : 0;

  const handlePinVerified = async (_attendantId: any, verificationId: any) => {
    setBusy(true);
    try {
      const res = await requestOtp({
        stationToken,
        subscriptionId: subscription._id as any,
        verificationId,
      });
      setOtp({ otpId: res.otpId, expiresAt: res.expiresAt, maskedPhone: res.maskedPhone });
      setCode('');
      setError(null);
      setStep('code');
    } catch (e: any) {
      toast.error(e?.message || 'Could not send the code');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyCode = async () => {
    if (!otp || code.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      const res = await verifyOtp({ stationToken, otpId: otp.otpId as any, code });
      if (res.ok) {
        toast.success('Customer verified');
        onVerified(otp.otpId);
        return;
      }
      if (res.reason === 'wrong_code') {
        setError(`Wrong code. ${res.attemptsLeft} attempt${res.attemptsLeft === 1 ? '' : 's'} left.`);
      } else if (res.reason === 'locked') {
        setError('Too many wrong attempts. Start again.');
      } else if (res.reason === 'expired') {
        setError('Code expired. Resend a new one.');
      } else {
        setError('This code can no longer be used. Resend a new one.');
      }
      setCode('');
    } catch (e: any) {
      setError(e?.message || 'Verification failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {step === 'pin' && (
        <ActionVerification
          open
          onCancel={onClose}
          onVerified={handlePinVerified}
          actionType={`subscription_verify:${subscription.code}`}
        />
      )}

      <Dialog open={step === 'code'} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Customer verification</DialogTitle>
            <DialogDescription>
              {subscription.customerName} · {subscription.planName} · {subscription.loadsRemaining} of{' '}
              {subscription.loadsTotal} tokens left
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3 rounded-xl bg-muted/50 text-sm">
              <MessageCircle className="w-4 h-4 mt-0.5 text-primary shrink-0" />
              <p className="text-muted-foreground">
                A 6-digit code has been sent to <span className="font-medium text-foreground">{otp?.maskedPhone}</span>.
                Ask the customer to read it out. You can&apos;t see it. If it hasn&apos;t arrived, they can also
                check the WashLab app.
              </p>
            </div>

            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              onKeyDown={(e) => e.key === 'Enter' && handleVerifyCode()}
              inputMode="numeric"
              autoFocus
              placeholder="••••••"
              className="text-center text-2xl tracking-[0.5em] font-mono h-14"
            />

            {error && <p className="text-sm text-destructive">{error}</p>}

            <p className={`text-xs text-center ${secsLeft < 60 ? 'text-destructive' : 'text-muted-foreground'}`}>
              {secsLeft > 0
                ? `Expires in ${Math.floor(secsLeft / 60)}:${String(secsLeft % 60).padStart(2, '0')}`
                : 'Code expired'}
            </p>

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep('pin')} disabled={busy} className="flex-1">
                Resend code
              </Button>
              <Button onClick={handleVerifyCode} disabled={busy || code.length !== 6 || secsLeft === 0} className="flex-1">
                {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                Verify
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default SubscriptionVerifyDialog;
