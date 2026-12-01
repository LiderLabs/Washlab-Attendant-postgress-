'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api-client';
import type { OrderStatus } from '@/components/washstation/order-types';

export type { OrderStatus } from '@/components/washstation/order-types';

export interface StationOrderFilters {
  status?: OrderStatus;
  orderType?: 'walk_in' | 'online';
  search?: string;
}

interface ApiOrderDetail {
  id: string;
  orderNumber: string;
  orderType: 'walk_in' | 'online';
  status: OrderStatus;
  serviceType: string;
  bagNumber: string | null;
  weightKg: number | null;
  estimatedLoads: number | null;
  extraWashLoads: number;
  extraDryLoads: number;
  whitesSeparate: boolean;
  notes: string | null;
  isDelivery: boolean;
  deliveryAddress: string | null;
  deliveryHall: string | null;
  deliveryRoom: string | null;
  basePricePesewas: number;
  deliveryFeePesewas: number;
  discountPesewas: number;
  finalPricePesewas: number;
  paymentStatus: string;
  paymentMethod: string | null;
  placedAt: string;
  customer: {
    id: string;
    name: string;
    phoneNumber: string;
    email: string | null;
  };
  history: Array<{
    fromStatus: string | null;
    toStatus: string;
    changedBy: { type: string; name: string | null };
    notes: string | null;
    createdAt: string;
  }>;
  payments: Array<{
    id: string;
    method: string;
    status: string;
    amountPesewas: number;
    paidAt: string | null;
  }>;
}

export interface StationOrder {
  _id: string;
  orderNumber: string;
  orderType: 'walk_in' | 'online';
  status: OrderStatus;
  serviceType: string;
  bagCardNumber?: string;
  actualWeight?: number;
  estimatedWeight?: number;
  estimatedLoads?: number;
  extraWashLoads: number;
  extraDryLoads: number;
  whitesSeparate: boolean;
  notes?: string;
  isDelivery: boolean;
  deliveryAddress?: string;
  deliveryHall?: string;
  deliveryRoom?: string;
  basePrice: number;
  finalPrice: number;
  paymentStatus: string;
  paymentMethod?: string;
  createdAt: number;
  customer: {
    _id: string;
    name: string;
    phoneNumber: string;
    email?: string;
  };
  statusHistory: Array<{
    status: string;
    changedAt: number;
    changedBy: { type: string; name: string | null };
    notes?: string;
  }>;
  payments: Array<{
    _id: string;
    method: string;
    status: string;
    amount: number;
    paidAt: number | null;
  }>;
}

function mapOrder(order: ApiOrderDetail): StationOrder {
  const weight = order.weightKg ?? undefined;
  return {
    _id: order.id,
    orderNumber: order.orderNumber,
    orderType: order.orderType,
    status: order.status,
    serviceType: order.serviceType,
    bagCardNumber: order.bagNumber ?? undefined,
    actualWeight: weight,
    estimatedWeight: weight,
    estimatedLoads: order.estimatedLoads ?? undefined,
    extraWashLoads: order.extraWashLoads,
    extraDryLoads: order.extraDryLoads,
    whitesSeparate: order.whitesSeparate,
    notes: order.notes ?? undefined,
    isDelivery: order.isDelivery,
    deliveryAddress: order.deliveryAddress ?? undefined,
    deliveryHall: order.deliveryHall ?? undefined,
    deliveryRoom: order.deliveryRoom ?? undefined,
    basePrice: order.basePricePesewas / 100,
    finalPrice: order.finalPricePesewas / 100,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod ?? undefined,
    createdAt: Date.parse(order.placedAt),
    customer: {
      _id: order.customer.id,
      name: order.customer.name,
      phoneNumber: order.customer.phoneNumber,
      email: order.customer.email ?? undefined,
    },
    statusHistory: order.history.map((event) => ({
      status: event.toStatus,
      changedAt: Date.parse(event.createdAt),
      changedBy: event.changedBy,
      notes: event.notes ?? undefined,
    })),
    payments: order.payments.map((payment) => ({
      _id: payment.id,
      method: payment.method,
      status: payment.status,
      amount: payment.amountPesewas / 100,
      paidAt: payment.paidAt === null ? null : Date.parse(payment.paidAt),
    })),
  };
}

interface OrderState {
  key: string;
  order: StationOrder | null;
  error: string | null;
}

export function useStationOrder(
  stationToken: string | null,
  orderId: string | null,
  isSessionValid?: boolean,
) {
  const [state, setState] = useState<OrderState | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const requestKey = stationToken && orderId && isSessionValid
    ? `${stationToken}:${orderId}:${revision}`
    : null;

  useEffect(() => {
    if (!requestKey || !orderId) return;
    let active = true;
    void fetchApi<ApiOrderDetail>(`/v1/station/orders/${encodeURIComponent(orderId)}`)
      .then((response) => {
        if (active) setState({ key: requestKey, order: mapOrder(response), error: null });
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            key: requestKey,
            order: null,
            error: error instanceof Error ? error.message : 'Unable to load order',
          });
        }
      });
    return () => { active = false; };
  }, [orderId, requestKey, revision]);

  const matchesRequest = requestKey !== null && state?.key === requestKey;
  return {
    order: matchesRequest ? state.order : null,
    error: matchesRequest ? state.error : null,
    isLoading: requestKey !== null && !matchesRequest,
    refresh,
  };
}
