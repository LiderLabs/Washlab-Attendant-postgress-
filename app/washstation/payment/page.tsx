'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WashStationLayout } from "@/components/washstation/WashStationLayout";
import { useStationSession } from "@/hooks/useStationSession";
import { useQuery } from "@tanstack/react-query";
import { fetchApi } from "@/lib/api-client";
import { ArrowLeft, Banknote, CheckCircle2, Loader2, Smartphone } from "lucide-react";
import { toast } from "sonner";

type PaymentMethod = "cash" | "mobile_money";

interface StationOrder {
  id: string;
  orderNumber: string;
  serviceType: string;
  status: string;
  weightKg: number | null;
  bagNumber: string | null;
  basePricePesewas: number;
  deliveryFeePesewas: number;
  discountPesewas: number;
  finalPricePesewas: number;
  paymentStatus: string;
  paymentMethod: string | null;
  placedAt: string;
  customer: { id: string; name: string; phoneNumber: string; email: string | null };
}

interface ActiveAttendance {
  attendanceId: string;
  attendantId: string;
  attendantName: string;
}

interface VoucherValidation {
  valid: boolean;
  voucher?: { code: string; name: string | null; discountType: string; discountValue: number };
  discountAmountPesewas?: number;
  finalPricePesewas?: number;
  error?: string;
}

interface PaymentResponse {
  success: boolean;
  orderId: string;
  orderNumber: string;
  status: string;
  amountPesewas: string;
  changePesewas?: string;
  reference?: string;
  publicKey?: string | null;
}

interface PaystackPopup {
  setup(options: {
    key: string;
    email: string;
    amount: number;
    currency: string;
    ref: string;
    channels: string[];
    phone?: string;
    callback: () => void;
    onClose: () => void;
  }): { openIframe: () => void };
}

type PaystackWindow = Window & { PaystackPop?: PaystackPopup };

function PaymentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { stationToken, isSessionValid } = useStationSession();
  const orderId = searchParams.get("orderId");
  const voucherParam = searchParams.get("voucher");
  const returnTo = searchParams.get("return");

  const [order, setOrder] = useState<StationOrder | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attendances, setAttendances] = useState<ActiveAttendance[]>([]);
  const [attendantPin, setAttendantPin] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("mobile_money");
  const [cashTendered, setCashTendered] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [voucherCode, setVoucherCode] = useState(voucherParam?.toUpperCase() ?? "");
  const [voucherResult, setVoucherResult] = useState<VoucherValidation | null>(null);
  const [activeVouchers, setActiveVouchers] = useState<{ code: string; name: string | null }[]>([]);
  const [loyaltyPoints, setLoyaltyPoints] = useState(0);
  const [servicePrices, setServicePrices] = useState<Record<string, number>>({});
  const [useLoyalty, setUseLoyalty] = useState(false);
  const [pendingReference, setPendingReference] = useState<string | null>(null);
  const [pendingAmountPesewas, setPendingAmountPesewas] = useState(0);
  const [paystackLoaded, setPaystackLoaded] = useState(false);
  const completedRef = useRef(false);

  const loadOrder = useCallback(async () => {
    if (!orderId || !stationToken || !isSessionValid) return null;
    try {
      const current = await fetchApi<StationOrder>(`/v1/station/orders/${encodeURIComponent(orderId)}`);
      setOrder(current);
      setLoadError(null);
      setIsLoading(false);
      return current;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to load order";
      setLoadError(message);
      setIsLoading(false);
      return null;
    }
  }, [orderId, stationToken, isSessionValid]);

  useQuery({
    queryKey: ["payment-order", stationToken, orderId],
    queryFn: () => loadOrder(),
    enabled: !!stationToken && isSessionValid && !!orderId,
    refetchInterval: 10_000,
    gcTime: 0,
  });

  useEffect(() => {
    if (!stationToken || !isSessionValid) return;
    let active = true;
    void fetchApi<ActiveAttendance[]>("/v1/station/attendance/active?limit=100")
      .then((rows) => { if (active) setAttendances(rows) })
      .catch((error: unknown) => {
        if (active) {
          console.error("Unable to load active attendants", error);
          toast.error(error instanceof Error ? error.message : "Unable to load active attendants");
        }
      });
    void fetchApi<{ code: string; name: string | null }[]>("/v1/station/vouchers/active?limit=100")
      .then((vouchers) => { if (active) setActiveVouchers(vouchers) })
      .catch((error: unknown) => {
        if (active) toast.error(error instanceof Error ? error.message : "Unable to load active vouchers");
      });
    void fetchApi<{ id: string; code: string; pricePesewas: string }[]>("/v1/station/services?limit=100")
      .then((services) => {
        if (active) {
          setServicePrices(Object.fromEntries(services.map((service) => [service.code, Number(service.pricePesewas)])));
        }
      })
      .catch((error: unknown) => {
        if (active) toast.error(error instanceof Error ? error.message : "Unable to load service prices");
      });
    return () => { active = false };
  }, [stationToken, isSessionValid]);

  useEffect(() => {
    if (!order?.customer?.id || !stationToken) return;
    let active = true;
    void fetchApi<{ points: number }>(`/v1/station/customers/${encodeURIComponent(order.customer.id)}/loyalty`)
      .then((loyalty) => { if (active) setLoyaltyPoints(loyalty.points) })
      .catch((error: unknown) => {
        if (active) console.error("Unable to load customer loyalty balance", error);
      });
    return () => { active = false };
  }, [order?.customer?.id, stationToken]);

  useEffect(() => {
    if (!orderId) return;
    const savedReference = window.sessionStorage.getItem(`station_payment_ref_${orderId}`);
    const savedAmount = window.sessionStorage.getItem(`station_payment_amount_${orderId}`);
    if (savedReference) setPendingReference(savedReference);
    if (savedAmount) setPendingAmountPesewas(Number(savedAmount));
  }, [orderId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if ((window as PaystackWindow).PaystackPop) {
      setPaystackLoaded(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://js.paystack.co/v1/inline.js";
    script.async = true;
    script.onload = () => setPaystackLoaded(true);
    script.onerror = () => toast.error("Unable to load Paystack. Check your connection and retry.");
    document.body.appendChild(script);
    return () => { script.onload = null; script.onerror = null };
  }, []);

  const finishPayment = useCallback((method: string, amountPesewas: number, changePesewas = 0) => {
    if (!order || completedRef.current) return;
    completedRef.current = true;
    if (orderId) {
      window.sessionStorage.removeItem(`station_payment_ref_${orderId}`);
      window.sessionStorage.removeItem(`station_payment_amount_${orderId}`);
    }
    router.push(
      `/washstation/order-complete?orderId=${encodeURIComponent(order.id)}&paymentMethod=${encodeURIComponent(method)}&amountPaid=${(amountPesewas / 100).toFixed(2)}&changeDue=${(changePesewas / 100).toFixed(2)}`,
    );
  }, [order, orderId, router]);

  const finalizePayment = useCallback(async (reference: string) => {
    if (!order) return false;
    try {
      const result = await fetchApi<{ status: string; orderId: string; paymentStatus: string }>(
        `/v1/station/orders/${encodeURIComponent(order.id)}/payment/finalize`,
        { method: "POST", body: { reference } },
      );
      if (result.paymentStatus === "paid") {
        finishPayment("mobile_money", pendingAmountPesewas || order.finalPricePesewas);
        return true;
      }
      return false;
    } catch (error) {
      console.error("Payment verification is still pending", error);
      return false;
    }
  }, [order, pendingAmountPesewas, finishPayment]);

  useEffect(() => {
    if (!pendingReference || !order || order.paymentStatus === "paid") return;
    const intervalId = window.setInterval(() => { if (!document.hidden) void finalizePayment(pendingReference) }, 10_000);
    return () => window.clearInterval(intervalId);
  }, [pendingReference, order, finalizePayment]);

  const basePrice = order ? order.basePricePesewas / 100 : 0;
  const deliveryFee = order ? order.deliveryFeePesewas / 100 : 0;
  const orderTotal = order ? order.finalPricePesewas / 100 : 0;
  const afterVoucher = voucherResult?.valid && voucherResult.finalPricePesewas !== undefined
    ? voucherResult.finalPricePesewas / 100
    : orderTotal;
  const loyaltyDiscount = useLoyalty && order
    ? Math.min(afterVoucher, (servicePrices[order.serviceType] ?? 0) / 100)
    : 0;
  const totalDue = Math.max(0, afterVoucher - loyaltyDiscount);

  // Work in pesewas so the change never shows rounding errors.
  const duePesewas = Math.round(totalDue * 100);
  const tenderedPesewas = cashTendered.trim() ? Math.round(Number(cashTendered) * 100) : null;
  const changePesewas = tenderedPesewas === null ? null : tenderedPesewas - duePesewas;
  const isShort = paymentMethod === "cash" && changePesewas !== null && changePesewas < 0;
  const quickAmounts = [...new Set([10, 20, 50, 100, 200]
    .map((note) => Math.ceil(totalDue / note) * note)
    .filter((amount) => amount * 100 > duePesewas))].slice(0, 4);

  const handleApplyVoucher = async () => {
    if (!order || !voucherCode.trim()) return;
    try {
      const result = await fetchApi<VoucherValidation>("/v1/station/vouchers/validate", {
        method: "POST",
        body: {
          code: voucherCode.trim().toUpperCase(),
          orderTotalPesewas: order.finalPricePesewas,
          serviceType: order.serviceType,
          customerId: order.customer.id,
          orderId: order.id,
        },
      });
      if (!result.valid) {
        setVoucherResult(null);
        toast.error(result.error || "Invalid voucher");
        return;
      }
      setVoucherResult(result);
      toast.success(`Voucher applied. You save ₵${((result.discountAmountPesewas ?? 0) / 100).toFixed(2)}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to validate voucher");
    }
  };

  const openPaystack = (reference: string, publicKey: string, amountPesewas: number) => {
    const paystack = (window as PaystackWindow).PaystackPop;
    if (!paystack) throw new Error("Paystack is not ready yet");
    const handler = paystack.setup({
      key: publicKey,
      email: order?.customer.email || "customer@washlab.app",
      amount: amountPesewas,
      currency: "GHS",
      ref: reference,
      channels: ["mobile_money"],
      phone: order?.customer.phoneNumber,
      callback: () => { void finalizePayment(reference) },
      onClose: () => setIsProcessing(false),
    });
    handler.openIframe();
  };

  const handlePayment = async () => {
    if (!order) return;
    const attendance = attendances[0];
    if (!attendance) {
      toast.error("An attendant must be clocked in before taking payment");
      return;
    }
    if (!attendantPin.trim()) {
      toast.error("Enter the attendant PIN to authorize payment");
      return;
    }
    if (paymentMethod === "mobile_money" && !paystackLoaded) {
      toast.error("Payment processor is loading. Try again in a moment.");
      return;
    }
    if (isShort) {
      toast.error("The amount received is less than the amount due.");
      return;
    }
    setIsProcessing(true);
    try {
      const body: Record<string, unknown> = {
        paymentMethod,
        attendantId: attendance.attendantId,
        pin: attendantPin.trim(),
        ...(voucherResult?.valid ? { voucherCode: voucherCode.trim().toUpperCase() } : {}),
        ...(useLoyalty && loyaltyPoints >= 10 ? { loyaltyPointsToRedeem: 10 } : {}),
      };
      if (paymentMethod === "cash" && cashTendered.trim()) {
        body.amountTenderedPesewas = String(Math.round(Number(cashTendered) * 100));
      }
      const result = await fetchApi<PaymentResponse>(
        `/v1/station/orders/${encodeURIComponent(order.id)}/payment`,
        { method: "POST", body },
      );
      setAttendantPin("");
      const amountPesewas = Number(result.amountPesewas);
      if (paymentMethod === "cash") {
        finishPayment("cash", amountPesewas, Number(result.changePesewas ?? 0));
        return;
      }
      if (!result.reference || !result.publicKey) throw new Error("Payment reference or Paystack key was not returned");
      setPendingReference(result.reference);
      setPendingAmountPesewas(amountPesewas);
      window.sessionStorage.setItem(`station_payment_ref_${order.id}`, result.reference);
      window.sessionStorage.setItem(`station_payment_amount_${order.id}`, String(amountPesewas));
      openPaystack(result.reference, result.publicKey, amountPesewas);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to process payment");
      setIsProcessing(false);
    }
  };

  const handleBack = () => {
    if (isProcessing) return;
    router.push(returnTo === "order" ? "/washstation/new-order" : "/washstation/orders");
  };

  if (!isSessionValid || (isLoading && orderId)) {
    return <WashStationLayout title="Payment"><div className="flex min-h-[60vh] items-center justify-center"><Loader2 className="w-5 h-5 animate-spin" /></div></WashStationLayout>;
  }

  if (!order) {
    return (
      <WashStationLayout title="Payment">
        <div className="mx-auto max-w-lg space-y-4 py-16 text-center">
          <p role="alert" className="text-destructive">{loadError || "Order not found"}</p>
          <Button onClick={handleBack}>Back to orders</Button>
        </div>
      </WashStationLayout>
    );
  }

  if (order.paymentStatus === "paid") {
    return (
      <WashStationLayout title="Payment">
        <div className="mx-auto max-w-lg space-y-4 py-16 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" />
          <p className="font-semibold">This order is already paid</p>
          <p className="text-sm text-muted-foreground">Order #{order.orderNumber}</p>
          <Button onClick={() => router.push("/washstation/orders")}>Back to orders</Button>
        </div>
      </WashStationLayout>
    );
  }

  return (
    <WashStationLayout title="Payment">
      <div className="mx-auto max-w-3xl space-y-6 p-2 sm:p-4">
        <Button variant="ghost" onClick={handleBack} disabled={isProcessing}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back
        </Button>
        {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}

        <section className="rounded-xl border bg-card p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase text-muted-foreground">Order summary</p>
              <h2 className="text-xl font-bold">#{order.orderNumber}</h2>
            </div>
            <p className="text-right font-semibold">{order.customer.name}<br /><span className="text-xs font-normal text-muted-foreground">{order.customer.phoneNumber}</span></p>
          </div>
          <div className="border-t pt-3 space-y-2 text-sm">
            <p className="flex justify-between"><span>{order.serviceType.replace(/_/g, " ")}{order.weightKg ? ` (${order.weightKg}kg)` : ""}</span><span>₵{basePrice.toFixed(2)}</span></p>
            {deliveryFee > 0 && <p className="flex justify-between"><span>Delivery</span><span>₵{deliveryFee.toFixed(2)}</span></p>}
            {order.discountPesewas > 0 && <p className="flex justify-between text-green-700"><span>Existing discount</span><span>-₵{(order.discountPesewas / 100).toFixed(2)}</span></p>}
            {voucherResult?.valid && <p className="flex justify-between text-green-700"><span>Voucher {voucherResult.voucher?.code}</span><span>-₵{((voucherResult.discountAmountPesewas ?? 0) / 100).toFixed(2)}</span></p>}
            {loyaltyDiscount > 0 && <p className="flex justify-between text-purple-700"><span>Loyalty reward</span><span>-₵{loyaltyDiscount.toFixed(2)}</span></p>}
            <p className="flex justify-between border-t pt-2 text-lg font-bold"><span>Total due</span><span>₵{totalDue.toFixed(2)}</span></p>
          </div>
        </section>

        <section className="rounded-xl border bg-card p-5 space-y-4">
          <h2 className="font-semibold">Discounts</h2>
          <div className="flex gap-2">
            <Input value={voucherCode} onChange={(event) => setVoucherCode(event.target.value.toUpperCase().replace(/\s/g, ""))} list="station-active-vouchers" placeholder="Voucher code" disabled={isProcessing} />
            <datalist id="station-active-vouchers">{activeVouchers.map((voucher) => <option key={voucher.code} value={voucher.code}>{voucher.name ?? ""}</option>)}</datalist>
            <Button variant="outline" onClick={() => void handleApplyVoucher()} disabled={!voucherCode.trim() || isProcessing}>Apply</Button>
            {voucherResult?.valid && <Button variant="ghost" onClick={() => { setVoucherResult(null); setVoucherCode("") }}>Remove</Button>}
          </div>
          {order.customer?.id && (
            <div className="flex items-center justify-between rounded-lg bg-muted/40 p-3">
              <span className="text-sm">Loyalty balance: {loyaltyPoints} points</span>
              <Button variant={useLoyalty ? "default" : "outline"} onClick={() => setUseLoyalty((current) => !current)} disabled={loyaltyPoints < 10 || isProcessing}>
                {useLoyalty ? "Remove reward" : "Use 10 points"}
              </Button>
            </div>
          )}
        </section>

        <section className="rounded-xl border bg-card p-5 space-y-4">
          <h2 className="font-semibold">Payment method</h2>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setPaymentMethod("mobile_money")} className={`rounded-lg border p-4 text-left ${paymentMethod === "mobile_money" ? "border-primary bg-primary/5" : ""}`}>
              <Smartphone className="mb-2 h-5 w-5" /> Mobile Money
            </button>
            <button type="button" onClick={() => setPaymentMethod("cash")} className={`rounded-lg border p-4 text-left ${paymentMethod === "cash" ? "border-primary bg-primary/5" : ""}`}>
              <Banknote className="mb-2 h-5 w-5" /> Cash
            </button>
          </div>
          {paymentMethod === "cash" && (
            <div className="space-y-3">
              <Label htmlFor="cashTendered">Amount received (₵, optional)</Label>
              <Input id="cashTendered" type="number" inputMode="decimal" min={0} step="0.01" className="h-12 text-lg" value={cashTendered} onChange={(event) => setCashTendered(event.target.value)} disabled={isProcessing} />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" className="h-11" disabled={isProcessing} onClick={() => setCashTendered((duePesewas / 100).toFixed(2))}>Exact amount</Button>
                {quickAmounts.map((amount) => (
                  <Button key={amount} type="button" variant="outline" className="h-11 min-w-20" disabled={isProcessing} onClick={() => setCashTendered(String(amount))}>₵{amount}</Button>
                ))}
              </div>
              {changePesewas !== null && (
                <p aria-live="polite" className={`flex justify-between rounded-lg bg-muted/50 p-4 text-2xl font-bold ${isShort ? "text-destructive" : ""}`}>
                  <span>{isShort ? "Still owed" : "Change due"}</span>
                  <span>₵{(Math.abs(changePesewas) / 100).toFixed(2)}</span>
                </p>
              )}
            </div>
          )}
          {attendances.length === 0 ? (
            <p className="text-sm text-destructive">No attendant is clocked in at this branch. Clock in before taking payment.</p>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="attendantPin">Attendant PIN ({attendances[0].attendantName})</Label>
              <Input id="attendantPin" type="password" inputMode="numeric" autoComplete="off" value={attendantPin} onChange={(event) => setAttendantPin(event.target.value)} disabled={isProcessing} />
            </div>
          )}
          {pendingReference && (
            <div role="status" className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
              <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
              <div className="space-y-2">
                <p className="font-semibold">Waiting for Mobile Money confirmation</p>
                <p>Ask {order.customer.name} to approve the prompt on their phone. This page checks every 10 seconds.</p>
                <p className="text-xs text-muted-foreground break-all">Reference: {pendingReference}</p>
                <Button variant="outline" size="sm" onClick={() => void finalizePayment(pendingReference)}>Check now</Button>
              </div>
            </div>
          )}
          <Button className="w-full" onClick={() => void handlePayment()} disabled={isProcessing || isShort || !attendantPin || attendances.length === 0 || (paymentMethod === "mobile_money" && !paystackLoaded)}>
            {isProcessing ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Processing…</> : `Confirm ${paymentMethod === "cash" ? "cash" : "Mobile Money"} payment · ₵${totalDue.toFixed(2)}`}
          </Button>
          {paymentMethod === "mobile_money" && !paystackLoaded && <p className="text-xs text-muted-foreground">Loading secure payment…</p>}
        </section>
      </div>
    </WashStationLayout>
  );
}

export default function PaymentPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>}>
      <PaymentContent />
    </Suspense>
  );
}
