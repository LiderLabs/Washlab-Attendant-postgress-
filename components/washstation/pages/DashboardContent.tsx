'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useStationSession } from '@/hooks/useStationSession';
import { fetchApi } from '@/lib/api-client';
import type { OrderStatus } from '../order-types';
import { StatCard } from '../StatCard';
import { OrderList } from '../OrderList';
import { LoadingSpinner } from '../LoadingSpinner';
import { EmptyState } from '../EmptyState';
import {
  Plus,
  ShoppingBag,
  Users,
  Package,
  Banknote,
  Clock,
  ArrowRight,
  Globe,
  Loader,
  Repeat,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface DashboardStats {
  totalOrders: number;
  todayOrdersCount: number;
  todayRevenuePesewas: string;
  ordersByStatus: Record<string, number>;
}

interface DashboardOrder {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  serviceType: string;
  finalPricePesewas: number;
  placedAt: string;
  estimatedLoads?: number;
  whitesSeparate?: boolean;
  paymentStatus?: string;
  customer: {
    name: string;
    phoneNumber: string;
    email?: string | null;
  } | null;
}

interface DashboardService {
  code: string;
  name: string;
}

interface DashboardOrderView {
  _id: string;
  orderNumber: string;
  status: OrderStatus;
  serviceType: string;
  finalPrice: number;
  createdAt: number;
  estimatedLoads?: number;
  whitesSeparate?: boolean;
  paymentStatus?: string;
  customer: DashboardOrder['customer'];
}

function getTodayRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  return { startDate: start.toISOString(), endDate: end.toISOString() };
}

export function DashboardContent() {
  const router = useRouter();
  const { stationToken, isSessionValid, isLoading: sessionLoading } = useStationSession();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [orders, setOrders] = useState<DashboardOrderView[]>([]);
  const [branchServices, setBranchServices] = useState<DashboardService[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshDashboard = useCallback(async () => {
    if (!stationToken || !isSessionValid) return;

    const range = getTodayRange();
    const statsParams = new URLSearchParams(range);
    try {
      const [statsResult, orderResult, servicesResult] = await Promise.all([
        fetchApi<DashboardStats>(`/v1/station/stats?${statsParams.toString()}`),
        fetchApi<{ items: DashboardOrder[]; nextCursor: string | null }>(
          '/v1/station/orders?limit=100',
        ),
        fetchApi<DashboardService[]>('/v1/station/services?limit=100'),
      ]);

      setStats(statsResult);
      setOrders(orderResult.items.map((order) => ({
        _id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        serviceType: order.serviceType,
        finalPrice: order.finalPricePesewas / 100,
        createdAt: Date.parse(order.placedAt),
        estimatedLoads: order.estimatedLoads,
        whitesSeparate: order.whitesSeparate,
        paymentStatus: order.paymentStatus,
        customer: order.customer,
      })));
      setBranchServices(servicesResult);
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load dashboard');
    } finally {
      setIsLoading(false);
    }
  }, [stationToken, isSessionValid]);

  useEffect(() => {
    if (!stationToken || !isSessionValid) return;
    setIsLoading(true);
    void refreshDashboard();
    const intervalId = window.setInterval(() => { void refreshDashboard(); }, 10_000);
    return () => window.clearInterval(intervalId);
  }, [stationToken, isSessionValid, refreshDashboard]);

  if (sessionLoading || !isSessionValid) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" text="Loading dashboard..." />
      </div>
    );
  }

  const totalPending = (stats?.ordersByStatus.pending ?? 0)
    + (stats?.ordersByStatus.in_progress ?? 0);
  const ordersToShow = orders
    .filter((order) => order.status !== 'delivered')
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 6);

  return (
    <div className="space-y-6">
      {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}

      <div className="grid grid-cols-4 gap-4">
        <StatCard
          title="Total Orders"
          value={stats?.todayOrdersCount ?? '—'}
          icon={ShoppingBag}
          iconClassName="text-primary"
        />
        <StatCard
          title="In Progress"
          value={stats?.ordersByStatus.in_progress ?? (stats ? 0 : '—')}
          icon={Loader}
          iconClassName="text-blue-500"
        />
        <StatCard
          title="Pending"
          value={stats ? totalPending : '—'}
          icon={Clock}
          iconClassName="text-orange-500"
          subtitle={stats?.ordersByStatus.pending ? `${stats.ordersByStatus.pending} new` : undefined}
        />
        <StatCard
          title="Revenue"
          value={stats ? `₵${(Number(stats.todayRevenuePesewas) / 100).toFixed(2)}` : '—'}
          icon={Banknote}
          iconClassName="text-green-500"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card
          className="bg-primary text-primary-foreground cursor-pointer hover:shadow-lg transition-all"
          onClick={() => router.push('/washstation/new-order')}
        >
          <CardContent className="p-6 md:p-8">
            <div className="w-12 h-12 md:w-14 md:h-14 rounded-xl bg-primary-foreground/20 flex items-center justify-center mb-4">
              <Plus className="w-6 h-6 md:w-7 md:h-7" />
            </div>
            <h3 className="text-lg md:text-xl font-bold mb-1">Start New Walk-in Order</h3>
            <p className="text-primary-foreground/80 text-sm">Select Service &amp; Customer</p>
          </CardContent>
        </Card>

        <Card
          className="cursor-pointer hover:shadow-lg transition-all"
          onClick={() => router.push('/washstation/customers')}
        >
          <CardContent className="p-6 md:p-8">
            <div className="w-12 h-12 md:w-14 md:h-14 rounded-xl bg-muted flex items-center justify-center mb-4">
              <Users className="w-6 h-6 md:w-7 md:h-7 text-muted-foreground" />
            </div>
            <h3 className="text-lg md:text-xl font-bold text-foreground mb-1">Find Customer</h3>
            <p className="text-muted-foreground text-sm">Search by phone, name, or ID</p>
          </CardContent>
        </Card>

        <Card
          className="cursor-pointer hover:shadow-lg transition-all relative"
          onClick={() => router.push('/washstation/online-orders')}
        >
          {totalPending > 0 && (
            <div className="absolute top-4 right-4 px-2 py-1 bg-destructive text-destructive-foreground text-xs font-bold rounded-full">
              {totalPending} Pending
            </div>
          )}
          <CardContent className="p-6 md:p-8">
            <div className="w-12 h-12 md:w-14 md:h-14 rounded-xl bg-muted flex items-center justify-center mb-4">
              <Globe className="w-6 h-6 md:w-7 md:h-7 text-muted-foreground" />
            </div>
            <h3 className="text-lg md:text-xl font-bold text-foreground mb-1">Online Orders</h3>
            <p className="text-muted-foreground text-sm">Review and accept incoming requests</p>
          </CardContent>
        </Card>

        <Card
          className="cursor-pointer hover:shadow-lg transition-all"
          onClick={() => router.push('/washstation/subscriptions')}
        >
          <CardContent className="p-6 md:p-8">
            <div className="w-12 h-12 md:w-14 md:h-14 rounded-xl bg-muted flex items-center justify-center mb-4">
              <Repeat className="w-6 h-6 md:w-7 md:h-7 text-muted-foreground" />
            </div>
            <h3 className="text-lg md:text-xl font-bold text-foreground mb-1">Subscriptions</h3>
            <p className="text-muted-foreground text-sm">Look up, verify and redeem a plan</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Recent Orders</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/washstation/orders">
                View All
                <ArrowRight className="w-4 h-4 ml-1" />
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <LoadingSpinner text="Loading orders..." />
          ) : ordersToShow.length > 0 ? (
            <OrderList
              orders={ordersToShow}
              branchServices={branchServices}
              onOrderClick={() => router.push('/washstation/orders')}
            />
          ) : (
            <EmptyState
              icon={Package}
              title="No orders yet"
              description="Start by creating a new walk-in order or wait for online orders to come in."
              action={{
                label: 'Create New Order',
                onClick: () => router.push('/washstation/new-order'),
              }}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
