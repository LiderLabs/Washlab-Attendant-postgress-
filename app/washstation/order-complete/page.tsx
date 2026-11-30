'use client';

import { useCallback, useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import WashStationSidebar from "@/components/washstation/WashStationSidebar";
import { useStationSession } from "@/hooks/useStationSession";
import { fetchApi } from "@/lib/api-client";
import { CheckCircle, Plus, MessageSquare, LayoutDashboard, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface StationOrder {
  id: string;
  orderNumber: string;
  serviceType: string;
  weightKg: number | null;
  bagNumber: string | null;
  notes: string | null;
  estimatedLoads: number | null;
  basePricePesewas: number;
  deliveryFeePesewas: number;
  finalPricePesewas: number;
  customer: { name: string; phoneNumber: string; email: string | null };
}

function formatServiceType(code: string | undefined): string {
  if (!code) return "Laundry";
  return code.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function OrderCompleteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { stationToken, isSessionValid } = useStationSession();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [order, setOrder] = useState<StationOrder | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const orderId = searchParams.get("orderId");
  const paymentMethod = searchParams.get("paymentMethod") || "cash";
  const amountPaidParam = Number(searchParams.get("amountPaid") || 0);
  const changeDue = Number(searchParams.get("changeDue") || 0);

  const loadOrder = useCallback(async () => {
    if (!orderId || !stationToken || !isSessionValid) return;
    try {
      const current = await fetchApi<StationOrder>(`/v1/station/orders/${encodeURIComponent(orderId)}`);
      setOrder(current);
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load order receipt");
    } finally {
      setIsLoading(false);
    }
  }, [orderId, stationToken, isSessionValid]);

  useEffect(() => { void loadOrder() }, [loadOrder]);

  const amountPaid = amountPaidParam > 0 ? amountPaidParam : (order?.finalPricePesewas ?? 0) / 100;
  const orderNumber = order?.orderNumber ?? "";

  const handleWhatsAppReceipt = () => {
    const rawPhone = order?.customer?.phoneNumber;
    if (!rawPhone) { toast.error("No phone number on file"); return; }
    const phone = rawPhone.replace(/[\s-]/g, "").replace(/^\+/, "").replace(/^0/, "233");
    if (!phone) { toast.error("Invalid phone number"); return; }
    const name = order?.customer?.name || "Customer";
    const displayNumber = order?.orderNumber || orderId || "";
    const service = formatServiceType(order?.serviceType);
    const weight = order?.weightKg ?? 0;
    const serviceDesc = weight > 0 ? `${service} (${weight.toFixed(1)}kg)` : service;
    const bagLine = order?.bagNumber ? `Bag Card: *#${order.bagNumber}*\n` : "";
    const basePrice = order ? order.basePricePesewas / 100 : amountPaid;
    const finalPrice = order ? order.finalPricePesewas / 100 : amountPaid;
    const discountLine = basePrice > finalPrice
      ? `Original: GHS ${basePrice.toFixed(2)}\nDiscount: -GHS ${(basePrice - finalPrice).toFixed(2)}\n`
      : "";
    const message =
      `WashLab Receipt\n\nHi ${name},\nThank you for using WashLab!\n\n` +
      `Order: *#${displayNumber}*\nService: ${serviceDesc}\n` +
      `Amount Paid: *GHS ${amountPaid.toFixed(2)}*\n${discountLine}` +
      `Payment: ${paymentMethod}\n${bagLine}Phone: ${rawPhone}\n\n` +
      "Please bring your bag card when collecting your laundry. We appreciate your business!";
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, "_blank");
    toast.success("WhatsApp receipt opened!");
  };

  const basePrice = order ? order.basePricePesewas / 100 : amountPaid;
  const deliveryFee = order ? order.deliveryFeePesewas / 100 : 0;
  const orderSummaryLines = order
    ? [
        { name: `${formatServiceType(order.serviceType)}${order.weightKg ? ` (${order.weightKg} kg)` : ""}`, notes: order.notes || undefined, price: basePrice },
        ...(deliveryFee > 0 ? [{ name: "Delivery", notes: undefined, price: deliveryFee }] : []),
      ]
    : [{ name: "Order", notes: undefined, price: amountPaid }];

  if (!isSessionValid) {
    return <div className="flex min-h-screen items-center justify-center"><p className="text-muted-foreground">Session invalid. Please sign in again.</p></div>;
  }

  return (
    <div className="flex min-h-screen bg-background">
      <WashStationSidebar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((current) => !current)} />
      <main className={`flex-1 transition-all duration-300 lg:${sidebarCollapsed ? "ml-16" : "ml-64"}`}>
        <header className="flex items-center gap-3 border-b bg-card px-6 py-4"><CheckCircle className="h-5 w-5 text-success" /><span className="font-medium">Order Completion</span></header>
        <div className="flex flex-col items-center justify-center px-6 py-12">
          <CheckCircle className="mb-6 h-20 w-20 text-success" />
          {isLoading ? <div className="mb-2 flex items-center gap-2"><Loader2 className="h-5 w-5 animate-spin" /><span>Loading order…</span></div> : (
            <h1 className="mb-2 text-center text-3xl font-bold">Order #{orderNumber || orderId?.slice(-6).toUpperCase()} Confirmed</h1>
          )}
          {loadError && <p role="alert" className="mb-4 text-sm text-destructive">{loadError}</p>}

          <div className="mb-6 w-full max-w-md overflow-hidden rounded-2xl border bg-card">
            <div className="flex items-center justify-between border-b p-5"><h3 className="font-semibold">ORDER SUMMARY</h3>{orderNumber && <span className="text-sm text-muted-foreground">#{orderNumber}</span>}</div>
            <div className="space-y-4 p-5">
              {orderSummaryLines.map((item, index) => <div key={index} className="flex justify-between"><div><p className="font-medium">{item.name}</p>{item.notes && <p className="text-sm text-muted-foreground">{item.notes}</p>}</div><span className="font-semibold">₵{item.price.toFixed(2)}</span></div>)}
              <div className="flex justify-between border-t pt-4"><span className="text-muted-foreground">Total Paid</span><span className="text-xl font-bold">₵{amountPaid.toFixed(2)}</span></div>
              {changeDue > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Change</span><span>₵{changeDue.toFixed(2)}</span></div>}
            </div>
          </div>

          <Button onClick={handleWhatsAppReceipt} className="mb-3 h-14 w-full max-w-md rounded-xl bg-[#25D366] text-lg font-semibold text-white hover:bg-[#20BA5A]"><MessageSquare className="mr-2 h-5 w-5" />Send Receipt via WhatsApp</Button>
          <Button onClick={() => router.push("/washstation/new-order")} className="mb-3 h-14 w-full max-w-md rounded-xl text-lg font-semibold"><Plus className="mr-2 h-5 w-5" />Start New Order</Button>
          <Button onClick={() => router.push("/washstation/dashboard")} variant="outline" className="h-12 w-full max-w-md rounded-xl"><LayoutDashboard className="mr-2 h-4 w-4" />Back to Dashboard</Button>
        </div>
      </main>
    </div>
  );
}

export default function OrderCompletePage() {
  return <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>}><OrderCompleteContent /></Suspense>;
}
