'use client';

import { useCallback, useEffect, useRef, useState } from "react";
import { WashStationLayout } from "@/components/washstation/WashStationLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fetchApi } from "@/lib/api-client";
import {
  AlertCircle, Banknote, CheckCircle2, History, KeyRound, Loader2,
  Plus, RefreshCw, ShoppingCart, Smartphone, TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { useStationSession } from "@/hooks/useStationSession";

type FlowStep = "idle" | "loading" | "otp" | "submitting" | "success";

interface CashSummary {
  branchId: string;
  branchEmail: string | null;
  momoNumber: string | null;
  date: string;
  totalCashPesewas: number;
  orderCount: number;
  todaySentPesewas: number;
  todayDeductedPesewas: number;
  outstandingCashPesewas: number;
  allTimeOutstandingPesewas: number;
}

interface CashOrder {
  id: string;
  orderNumber: string;
  serviceType: string;
  amountPesewas: number;
  paidAt: string;
  customerName: string;
  customerPhoneNumber: string;
  status: string;
}

interface CashDeduction {
  id: string;
  amountPesewas: number;
  reason: string;
  createdAt: string;
}

interface ReconHistory {
  days: {
    day: string;
    collectedPesewas: number;
    sentPesewas: number;
    deductedPesewas: number;
    outstandingPesewas: number;
  }[];
  sends: {
    id: string;
    reference: string;
    status: string;
    amountSentPesewas: number;
    senderMomoNumber: string;
    createdAt: string;
  }[];
}

interface ActiveAttendance {
  attendantId: string;
  attendantName: string;
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    completed: "bg-green-100 text-green-700",
    processing: "bg-blue-100 text-blue-700",
    pending: "bg-yellow-100 text-yellow-700",
    failed: "bg-red-100 text-red-700",
    paid: "bg-green-100 text-green-700",
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status] ?? "bg-muted text-muted-foreground"}`}>{status}</span>;
}

export default function ReconciliationPage() {
  const { stationToken, isSessionValid } = useStationSession();
  const [summary, setSummary] = useState<CashSummary | null>(null);
  const [todayOrders, setTodayOrders] = useState<CashOrder[]>([]);
  const [deductions, setDeductions] = useState<CashDeduction[]>([]);
  const [history, setHistory] = useState<ReconHistory | null>(null);
  const [attendances, setAttendances] = useState<ActiveAttendance[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [flowStep, setFlowStep] = useState<FlowStep>("idle");
  const [momoNumber, setMomoNumber] = useState("");
  const [sendAmountInput, setSendAmountInput] = useState("");
  const [attendantPin, setAttendantPin] = useState("");
  const [otp, setOtp] = useState("");
  const [pendingReference, setPendingReference] = useState("");
  const [pendingAmount, setPendingAmount] = useState(0);
  const [result, setResult] = useState<{ amount: number; momoNumber: string; reference: string } | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [manualReference, setManualReference] = useState("");
  const [showManualRefInput, setShowManualRefInput] = useState(false);

  const [showDeductionForm, setShowDeductionForm] = useState(false);
  const [deductionAmount, setDeductionAmount] = useState("");
  const [deductionReason, setDeductionReason] = useState("");
  const [deductionPin, setDeductionPin] = useState("");
  const [savingDeduction, setSavingDeduction] = useState(false);
  const pollBusyRef = useRef(false);
  const refreshBusyRef = useRef(false);
  const reportedLoadErrorRef = useRef(false);

  const refreshData = useCallback(async () => {
    if (!stationToken || !isSessionValid || refreshBusyRef.current) return;
    refreshBusyRef.current = true;
    try {
      const [nextSummary, ordersResponse, deductionsResponse, nextHistory, activeRows] = await Promise.all([
        fetchApi<CashSummary>("/v1/station/cash/summary"),
        fetchApi<{ items: CashOrder[]; total: number }>("/v1/station/cash/orders?limit=100"),
        fetchApi<{ items: CashDeduction[]; total: number }>("/v1/station/cash/deductions?limit=100"),
        fetchApi<ReconHistory>("/v1/station/cash/history?limit=100"),
        fetchApi<ActiveAttendance[]>("/v1/station/attendance/active?limit=100"),
      ]);
      setSummary(nextSummary);
      setTodayOrders(ordersResponse.items);
      setDeductions(deductionsResponse.items);
      setHistory(nextHistory);
      setAttendances(activeRows);
      setLoadError(null);
      reportedLoadErrorRef.current = false;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to load cash reconciliation data";
      setLoadError(message);
      if (!reportedLoadErrorRef.current) {
        toast.error(message);
        reportedLoadErrorRef.current = true;
      }
    } finally {
      setIsLoading(false);
      refreshBusyRef.current = false;
    }
  }, [stationToken, isSessionValid]);

  useEffect(() => {
    if (!stationToken || !isSessionValid) return;
    const savedMomoNumber = window.localStorage.getItem("recon_momo_number");
    const savedReference = window.localStorage.getItem("recon_pending_reference");
    const savedAmount = window.localStorage.getItem("recon_pending_amount");
    if (savedMomoNumber) setMomoNumber(savedMomoNumber);
    if (savedReference) {
      setPendingReference(savedReference);
      setPendingAmount(Number(savedAmount ?? 0));
      setFlowStep("loading");
    }
    void refreshData();
    const intervalId = window.setInterval(() => { void refreshData() }, 10_000);
    return () => window.clearInterval(intervalId);
  }, [stationToken, isSessionValid, refreshData]);

  useEffect(() => {
    if (momoNumber) window.localStorage.setItem("recon_momo_number", momoNumber);
  }, [momoNumber]);

  const todayCash = (summary?.totalCashPesewas ?? 0) / 100;
  const todaySent = (summary?.todaySentPesewas ?? 0) / 100;
  const todayOutstanding = (summary?.outstandingCashPesewas ?? 0) / 100;
  const allTimeOutstanding = (summary?.allTimeOutstandingPesewas ?? 0) / 100;
  const historicalDebt = Math.max(0, allTimeOutstanding - todayOutstanding);
  const sendAmount = Number(sendAmountInput) > 0 ? Number(sendAmountInput) : allTimeOutstanding;
  const totalDeductions = deductions.reduce((total, deduction) => total + deduction.amountPesewas / 100, 0);

  const oldestUnpaidDate = history?.days
    .filter((day) => day.outstandingPesewas > 0 && day.day !== summary?.date)
    .map((day) => day.day)
    .sort()[0] ?? null;

  const clearPending = () => {
    window.localStorage.removeItem("recon_pending_reference");
    window.localStorage.removeItem("recon_pending_amount");
    setPendingReference("");
    setPendingAmount(0);
  };

  const finishRecon = useCallback(async (reference: string, amount: number, senderNumber: string) => {
    clearPending();
    setFlowStep("success");
    setResult({ amount, momoNumber: senderNumber, reference });
    toast.success("Payment confirmed!");
    await refreshData();
  }, [refreshData]);

  const verifyReference = useCallback(async (reference: string, amount: number, senderNumber: string) => {
    const verification = await fetchApi<{ status: string }>(
      `/v1/station/cash/reconciliations/${encodeURIComponent(reference)}/verify`,
      { method: "POST" },
    );
    if (verification.status === "completed" || verification.status === "success") {
      await finishRecon(reference, amount, senderNumber);
      return "completed";
    }
    if (["failed", "abandoned", "reversed"].includes(verification.status)) {
      clearPending();
      setFlowStep("idle");
      toast.error("Payment did not complete. Please try again.");
      return "failed";
    }
    return verification.status;
  }, [finishRecon]);

  useEffect(() => {
    if (!pendingReference || flowStep === "success" || pollBusyRef.current) return;
    const intervalId = window.setInterval(async () => {
      if (pollBusyRef.current) return;
      pollBusyRef.current = true;
      try {
        const status = await verifyReference(pendingReference, pendingAmount, momoNumber);
        if (status === "completed" || status === "failed") window.clearInterval(intervalId);
      } catch (error) {
        console.error("Cash send verification is still pending", error);
      } finally {
        pollBusyRef.current = false;
      }
    }, 5_000);
    return () => window.clearInterval(intervalId);
  }, [pendingReference, pendingAmount, momoNumber, flowStep, verifyReference]);

  const handleAddDeduction = async () => {
    const amount = Number(deductionAmount);
    const attendant = attendances[0];
    if (!attendant) { toast.error("An attendant must be clocked in to record a deduction"); return; }
    if (!Number.isFinite(amount) || amount <= 0) { toast.error("Enter a valid amount"); return; }
    if (amount > todayOutstanding) { toast.error("Deduction exceeds today's outstanding cash"); return; }
    if (!deductionReason.trim()) { toast.error("Enter a reason"); return; }
    if (!deductionPin.trim()) { toast.error("Enter the attendant PIN"); return; }
    setSavingDeduction(true);
    try {
      await fetchApi<{ success: boolean }>("/v1/station/cash/deductions", {
        method: "POST",
        body: {
          attendantId: attendant.attendantId,
          pin: deductionPin.trim(),
          amountPesewas: Math.round(amount * 100),
          reason: deductionReason.trim(),
        },
      });
      setDeductionAmount("");
      setDeductionReason("");
      setDeductionPin("");
      setShowDeductionForm(false);
      toast.success("Deduction saved");
      await refreshData();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save deduction");
    } finally {
      setSavingDeduction(false);
    }
  };

  const handleSend = async () => {
    const attendant = attendances[0];
    if (!attendant) { toast.error("An attendant must be clocked in to send cash"); return; }
    if (!momoNumber || momoNumber.replace(/\D/g, "").length < 10) { toast.error("Enter a valid MoMo number"); return; }
    if (!attendantPin.trim()) { toast.error("Enter the attendant PIN"); return; }
    if (!Number.isFinite(sendAmount) || sendAmount <= 0) { toast.error("No outstanding cash to send"); return; }

    setFlowStep("loading");
    try {
      const initiation = await fetchApi<{
        reference: string;
        status: string;
        displayText: string;
        needsOtp: boolean;
      }>("/v1/station/cash/reconciliations", {
        method: "POST",
        body: {
          attendantId: attendant.attendantId,
          pin: attendantPin.trim(),
          senderMomoNumber: momoNumber,
          amountPesewas: Math.round(sendAmount * 100),
        },
      });
      setAttendantPin("");
      setPendingReference(initiation.reference);
      setPendingAmount(sendAmount);
      window.localStorage.setItem("recon_pending_reference", initiation.reference);
      window.localStorage.setItem("recon_pending_amount", String(sendAmount));
      if (initiation.needsOtp || initiation.status === "send_otp") {
        setFlowStep("otp");
        toast.info("OTP sent to phone — enter it below");
      } else {
        setFlowStep("loading");
        toast.info(initiation.displayText || "Approve the payment request on your phone");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to initiate payment");
      setFlowStep("idle");
    }
  };

  const handleSubmitOtp = async () => {
    if (!pendingReference) return;
    if (!/^\d{4,8}$/.test(otp.trim())) { toast.error("Enter the OTP from the SMS"); return; }
    setFlowStep("submitting");
    try {
      const response = await fetchApi<{ status: string; displayText?: string }>(
        `/v1/station/cash/reconciliations/${encodeURIComponent(pendingReference)}/otp`,
        { method: "POST", body: { otp: otp.trim() } },
      );
      if (response.status === "completed" || response.status === "success") {
        await finishRecon(pendingReference, pendingAmount, momoNumber);
      } else if (response.status === "pay_offline") {
        setFlowStep("loading");
        toast.info(response.displayText || "Approve the request on your phone");
      } else {
        setFlowStep("otp");
        setOtp("");
        toast.error(response.displayText || "OTP was not accepted");
      }
    } catch (error) {
      setFlowStep("otp");
      toast.error(error instanceof Error ? error.message : "Failed to submit OTP");
    }
  };

  const handleVerify = async (reference = pendingReference) => {
    const candidate = reference || history?.sends.find((send) => send.status !== "completed")?.reference;
    if (!candidate) {
      setShowManualRefInput(true);
      toast.info("No pending reconciliation found. Enter its reference to verify.");
      return;
    }
    setIsVerifying(true);
    try {
      const historySend = history?.sends.find((send) => send.reference === candidate);
      const amount = pendingAmount || (historySend?.amountSentPesewas ?? 0) / 100;
      const status = await verifyReference(candidate, amount, historySend?.senderMomoNumber ?? momoNumber);
      if (status !== "completed" && status !== "failed") toast.info(`Payment status: ${status}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not verify this reconciliation");
    } finally {
      setIsVerifying(false);
    }
  };

  if (!isSessionValid) {
    return <WashStationLayout title="Cash Reconciliation"><div className="py-16 text-center text-muted-foreground">Verifying station session…</div></WashStationLayout>;
  }

  return (
    <WashStationLayout title="Cash Reconciliation">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Cash Reconciliation</h2>
            <p className="text-sm text-muted-foreground">{format(new Date(), "EEEE, d MMMM yyyy")}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => void handleVerify()} disabled={isVerifying || !history}>
              {isVerifying ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              Verify Payment
            </Button>
            <Link href="/washstation/outstanding"><Button variant="outline" size="sm"><History className="mr-2 h-4 w-4" />History</Button></Link>
          </div>
        </div>

        {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
        {showManualRefInput && (
          <div className="flex gap-2 rounded-lg border border-yellow-300 bg-yellow-50 p-4">
            <Input placeholder="Paste reconciliation reference" value={manualReference} onChange={(event) => setManualReference(event.target.value.trim())} />
            <Button onClick={() => void handleVerify(manualReference.trim())} disabled={!manualReference.trim() || isVerifying}>Verify</Button>
            <Button variant="ghost" onClick={() => { setShowManualRefInput(false); setManualReference("") }}>Cancel</Button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border bg-card p-5"><p className="text-xs text-muted-foreground">Today&apos;s Cash Orders</p><p className="text-3xl font-bold">{isLoading ? "—" : summary?.orderCount ?? 0}</p></div>
          <div className="rounded-xl border bg-card p-5"><p className="text-xs text-muted-foreground">Cash Collected Today</p><p className="text-3xl font-bold">{isLoading ? "—" : `₵${todayCash.toFixed(2)}`}</p></div>
          <div className="rounded-xl border bg-card p-5"><p className="text-xs text-muted-foreground">Outstanding Today</p><p className="text-3xl font-bold text-orange-600">{isLoading ? "—" : `₵${todayOutstanding.toFixed(2)}`}</p>{todaySent > 0 && <p className="mt-1 text-xs text-muted-foreground">₵{todaySent.toFixed(2)} sent</p>}</div>
          <div className="rounded-xl border bg-card p-5"><p className="text-xs text-muted-foreground">Total Outstanding</p><p className="text-3xl font-bold text-red-600">{isLoading ? "—" : `₵${allTimeOutstanding.toFixed(2)}`}</p>{oldestUnpaidDate && <p className="mt-1 text-xs text-muted-foreground">Since {format(parseISO(oldestUnpaidDate), "d MMM")}</p>}</div>
        </div>

        {historicalDebt > 0 && (
          <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <p className="flex-1">₵{historicalDebt.toFixed(2)} remains outstanding from previous days.</p>
            <Link href="/washstation/outstanding"><Button size="sm" variant="destructive">View History</Button></Link>
          </div>
        )}

        <section className="overflow-hidden rounded-xl border bg-card">
          <div className="border-b p-4"><h3 className="flex items-center gap-2 font-semibold"><Banknote className="h-4 w-4" />Today&apos;s Cash Orders</h3></div>
          {isLoading ? <div className="flex justify-center p-10"><Loader2 className="h-5 w-5 animate-spin" /></div> : todayOrders.length === 0 ? (
            <p className="p-10 text-center text-sm text-muted-foreground">No cash orders today</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b bg-muted/40 text-left text-muted-foreground"><th className="p-3">Order</th><th className="p-3">Customer</th><th className="p-3">Service</th><th className="p-3">Amount</th><th className="p-3">Status</th><th className="p-3">Time</th></tr></thead>
                <tbody>{todayOrders.map((order) => (
                  <tr key={order.id} className="border-b last:border-0">
                    <td className="p-3 font-mono font-semibold">{order.orderNumber}</td>
                    <td className="p-3">{order.customerName}<p className="text-xs text-muted-foreground">{order.customerPhoneNumber}</p></td>
                    <td className="p-3">{order.serviceType.replace(/_/g, " ")}</td>
                    <td className="p-3 font-bold">₵{(order.amountPesewas / 100).toFixed(2)}</td>
                    <td className="p-3"><StatusBadge status={order.status} /></td>
                    <td className="p-3 text-muted-foreground">{format(new Date(order.paidAt), "h:mm a")}</td>
                  </tr>
                ))}</tbody>
                <tfoot><tr className="bg-muted/40 font-bold"><td colSpan={3} className="p-3">Total ({todayOrders.length} loaded)</td><td colSpan={3} className="p-3">₵{todayCash.toFixed(2)}</td></tr></tfoot>
              </table>
            </div>
          )}
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 font-semibold"><ShoppingCart className="h-4 w-4" />Cash Used</h3>{!showDeductionForm && todayOutstanding > 0 && <Button variant="outline" size="sm" onClick={() => setShowDeductionForm(true)}><Plus className="mr-1 h-4 w-4" />Add</Button>}</div>
            {deductions.length === 0 ? <p className="text-sm text-muted-foreground">No deductions today</p> : deductions.map((deduction) => (
              <div key={deduction.id} className="flex justify-between rounded-lg bg-orange-50 p-3 text-sm"><span>{deduction.reason}</span><strong className="text-orange-700">₵{(deduction.amountPesewas / 100).toFixed(2)}</strong></div>
            ))}
            {deductions.length > 0 && <p className="text-right text-sm font-semibold">Total used: ₵{totalDeductions.toFixed(2)}</p>}
            {showDeductionForm && (
              <div className="space-y-3 rounded-lg border p-3">
                <div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="deductionAmount">Amount (₵)</Label><Input id="deductionAmount" type="number" min="0.01" step="0.01" value={deductionAmount} onChange={(event) => setDeductionAmount(event.target.value)} /></div><div><Label htmlFor="deductionReason">Reason</Label><Input id="deductionReason" value={deductionReason} onChange={(event) => setDeductionReason(event.target.value)} /></div></div>
                <div><Label htmlFor="deductionPin">Attendant PIN{attendances[0] ? ` (${attendances[0].attendantName})` : ""}</Label><Input id="deductionPin" type="password" value={deductionPin} onChange={(event) => setDeductionPin(event.target.value)} /></div>
                <div className="flex gap-2"><Button onClick={() => void handleAddDeduction()} disabled={savingDeduction} className="flex-1">{savingDeduction ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save deduction"}</Button><Button variant="ghost" onClick={() => setShowDeductionForm(false)}>Cancel</Button></div>
              </div>
            )}
          </section>

          <section className="rounded-xl border bg-card p-5 space-y-4">
            <h3 className="flex items-center gap-2 font-semibold"><TrendingUp className="h-4 w-4" />Send Cash via MoMo</h3>
            {flowStep === "otp" || flowStep === "submitting" ? (
              <div className="space-y-3">
                <p className="text-sm">Enter the code sent to {momoNumber}.</p>
                <Label htmlFor="reconOtp">OTP</Label>
                <Input id="reconOtp" inputMode="numeric" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, ""))} />
                <div className="flex gap-2"><Button variant="outline" onClick={() => { clearPending(); setFlowStep("idle"); setOtp("") }}>Cancel</Button><Button onClick={() => void handleSubmitOtp()} disabled={!otp.trim() || flowStep === "submitting"}>{flowStep === "submitting" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit OTP"}</Button></div>
              </div>
            ) : flowStep === "success" && result ? (
              <div className="space-y-3 rounded-lg bg-green-50 p-4">
                <p className="flex items-center gap-2 font-semibold text-green-700"><CheckCircle2 className="h-5 w-5" />Payment confirmed</p>
                <p className="text-sm">₵{result.amount.toFixed(2)} sent from {result.momoNumber}</p>
                <p className="break-all font-mono text-xs">{result.reference}</p>
                <Button variant="outline" onClick={() => { setResult(null); setFlowStep("idle") }}>Done</Button>
              </div>
            ) : (
              <>
                {flowStep === "loading" && pendingReference && <p className="flex items-center gap-2 rounded-lg bg-blue-50 p-3 text-sm text-blue-700"><Loader2 className="h-4 w-4 animate-spin" />Waiting for phone approval…</p>}
                <div className="space-y-2"><Label htmlFor="sendAmount">Amount to send (₵)</Label><Input id="sendAmount" type="number" min="0.01" step="0.01" value={sendAmountInput} placeholder={allTimeOutstanding.toFixed(2)} onChange={(event) => setSendAmountInput(event.target.value)} /><p className="text-xs text-muted-foreground">Outstanding: ₵{allTimeOutstanding.toFixed(2)}{historicalDebt > 0 ? ` (includes ₵${historicalDebt.toFixed(2)} from previous days)` : ""}</p></div>
                <div className="space-y-2"><Label htmlFor="momoNumber">Your MoMo number</Label><Input id="momoNumber" type="tel" inputMode="numeric" maxLength={10} value={momoNumber} onChange={(event) => setMomoNumber(event.target.value.replace(/\D/g, "").slice(0, 10))} /></div>
                <div className="space-y-2"><Label htmlFor="attendantPin">Attendant PIN{attendances[0] ? ` (${attendances[0].attendantName})` : ""}</Label><Input id="attendantPin" type="password" autoComplete="off" value={attendantPin} onChange={(event) => setAttendantPin(event.target.value)} /></div>
                {attendances.length === 0 && <p className="text-sm text-destructive">An attendant must be clocked in to send cash.</p>}
                <Button className="w-full" onClick={() => void handleSend()} disabled={flowStep === "loading" || !momoNumber || !attendantPin || !attendances.length || sendAmount <= 0}><Smartphone className="mr-2 h-4 w-4" />Send ₵{sendAmount.toFixed(2)} via MoMo</Button>
              </>
            )}
          </section>
        </div>

        <section className="rounded-xl border bg-card p-5 space-y-3">
          <h3 className="flex items-center gap-2 font-semibold"><KeyRound className="h-4 w-4" />Recent reconciliations</h3>
          {!history?.sends.length ? <p className="text-sm text-muted-foreground">No reconciliation sends recorded.</p> : history.sends.slice(0, 5).map((send) => (
            <div key={send.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
              <span className="font-mono">{send.reference}</span>
              <span>{format(new Date(send.createdAt), "d MMM, h:mm a")}</span>
              <span>₵{(send.amountSentPesewas / 100).toFixed(2)}</span>
              <StatusBadge status={send.status} />
              {send.status !== "completed" && <Button variant="outline" size="sm" onClick={() => void handleVerify(send.reference)}>Verify</Button>}
            </div>
          ))}
        </section>
      </div>
    </WashStationLayout>
  );
}
