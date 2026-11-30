'use client';

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { WashStationLayout } from "@/components/washstation/WashStationLayout";
import { useStationSession } from "@/hooks/useStationSession";
import { OrdersTable, type OrderStatus } from "@/components/washstation/OrdersTable";
import { LoadingSpinner } from "@/components/washstation/LoadingSpinner";
import { EmptyState } from "@/components/washstation/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Filter, RefreshCw } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchApi } from "@/lib/api-client";

type OrderFilter = OrderStatus | "all" | "completed" | "unpaid";

interface ApiOrder {
  id: string;
  orderNumber: string;
  orderType: "walk_in" | "online";
  status: OrderStatus;
  serviceType: string;
  bagNumber: string | null;
  weightKg: number | null;
  finalPricePesewas: number;
  paymentStatus: string;
  paymentMethod: string | null;
  placedAt: string;
  customer: { name: string; phoneNumber: string; email: string | null };
}

interface ApiService {
  id: string;
  code: string;
  name: string;
}

interface DisplayOrder {
  _id: string;
  orderNumber: string;
  orderType: "walk_in" | "online";
  status: OrderStatus;
  serviceType: string;
  bagCardNumber?: string;
  actualWeight?: number;
  finalPrice: number;
  paymentStatus: string;
  paymentMethod?: string;
  createdAt: number;
  customer: ApiOrder["customer"];
}

const statusOptions: { value: OrderFilter; label: string }[] = [
  { value: "all", label: "Orders" },
  { value: "completed", label: "Completed" },
  { value: "unpaid", label: "Unpaid" },
];

export default function OrdersPage() {
  const { stationToken, isSessionValid } = useStationSession();
  const [selectedStatus, setSelectedStatus] = useState<OrderFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [orders, setOrders] = useState<DisplayOrder[]>([]);
  const [branchServices, setBranchServices] = useState<ApiService[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const router = useRouter();

  const refreshOrders = useCallback(async () => {
    if (!stationToken || !isSessionValid) return;
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      const result = await fetchApi<{ items: ApiOrder[]; nextCursor: string | null }>(
        `/v1/station/orders?${params.toString()}`,
      );
      setOrders(result.items.map((order) => ({
        _id: order.id,
        orderNumber: order.orderNumber,
        orderType: order.orderType === "walk_in" ? "walk_in" : "online",
        status: order.status,
        serviceType: order.serviceType,
        bagCardNumber: order.bagNumber ?? undefined,
        actualWeight: order.weightKg ?? undefined,
        finalPrice: order.finalPricePesewas / 100,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod ?? undefined,
        createdAt: Date.parse(order.placedAt),
        customer: order.customer,
      })));
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load orders");
    } finally {
      setIsLoading(false);
    }
  }, [stationToken, isSessionValid, searchQuery]);

  useEffect(() => {
    if (!stationToken || !isSessionValid) return;
    let active = true;
    const loadServices = async () => {
      try {
        const services = await fetchApi<ApiService[]>("/v1/station/services?limit=100");
        if (active) setBranchServices(services);
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : "Unable to load branch services");
      }
    };
    void loadServices();
    return () => { active = false };
  }, [stationToken, isSessionValid]);

  useEffect(() => {
    if (!stationToken || !isSessionValid) return;
    void refreshOrders();
    const intervalId = window.setInterval(() => { void refreshOrders() }, 10_000);
    return () => window.clearInterval(intervalId);
  }, [stationToken, isSessionValid, refreshOrders]);

  const filteredOrders = orders.filter((order) => {
    if (order.orderType === "online") {
      const processStatuses = ["checked_in", "sorting", "washing", "drying", "folding", "ready", "completed", "in_progress", "ready_for_pickup", "delivered"];
      if (!processStatuses.includes(order.status) && order.status !== "cancelled") return false;
    }
    if (selectedStatus === "unpaid") {
      if (order.status === "cancelled" || order.paymentStatus === "paid") return false;
    } else if (selectedStatus === "all") {
      if (["completed", "delivered", "cancelled"].includes(order.status)) return false;
    } else if (selectedStatus === "completed") {
      if (!["completed", "delivered"].includes(order.status)) return false;
    } else if (order.status !== selectedStatus) {
      return false;
    }
    return true;
  });

  if (!isSessionValid) {
    return <WashStationLayout title="Orders"><LoadingSpinner text="Verifying session..." /></WashStationLayout>;
  }

  return (
    <WashStationLayout title="Orders">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
              <CardTitle>All Orders</CardTitle>
              <div className="flex gap-2 w-full md:w-auto">
                <div className="relative flex-1 md:flex-initial">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by order number, customer..."
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    className="pl-9 w-full md:w-64"
                  />
                </div>
                <Button variant="outline" size="icon" onClick={() => void refreshOrders()}>
                  <RefreshCw className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
        </Card>

        <div className="flex gap-2 bg-muted rounded-xl p-1">
          {statusOptions.map((option) => (
            <button
              key={option.value}
              onClick={() => setSelectedStatus(option.value)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${selectedStatus === option.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
        <div className="mt-6">
          {isLoading ? <LoadingSpinner text="Loading orders..." /> : filteredOrders.length > 0 ? (
            <OrdersTable
              orders={filteredOrders}
              branchServices={branchServices}
              onCollectPayment={(orderId) => router.push(`/washstation/payment?orderId=${orderId}`)}
            />
          ) : (
            <EmptyState
              icon={Filter}
              title="No orders found"
              description={searchQuery ? "Try adjusting your search query" : "Orders will appear here once they are created"}
            />
          )}
        </div>
      </div>
    </WashStationLayout>
  );
}
