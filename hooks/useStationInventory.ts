'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchApi } from '@/lib/api-client';
import { useStationSession } from './useStationSession';
import { toast } from 'sonner';

export type InventoryCategory =
  | 'cleaning_supplies'
  | 'add_ons'
  | 'facility'
  | 'retail'
  | 'operational'
  | 'washing_supplies';

export type InventoryStatus = 'critical' | 'low' | 'ok' | 'ordered';

export interface InventoryItem {
  _id: string;
  branchId: string;
  name: string;
  category: string;
  unit: string;
  description?: string;
  currentStock: number;
  maxStock: number;
  minStock: number;
  reorderPoint: number;
  scoopsPerUnit?: number;
  usageNotes?: string;
  status: string;
  orderedAt?: number;
  expectedArrivalDate?: number;
  arrivalDate?: number;
  orderQuantity?: number;
  createdAt: number;
  updatedAt: number;
  lastRestockedAt?: number;
}

interface InventoryResponse {
  id: string;
  branchId: string;
  name: string;
  category: string;
  unit: string;
  description: string | null;
  currentStock: number;
  maxStock: number;
  minStock: number;
  reorderPoint: number;
  status: string;
  orderedAt: string | null;
  orderQuantity: number | null;
  expectedArrivalDate: string | null;
  arrivalDate: string | null;
  lastRestockedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const toTimestamp = (value: string | null): number | undefined =>
  value === null ? undefined : Date.parse(value);

function toInventoryItem(item: InventoryResponse): InventoryItem {
  return {
    _id: item.id,
    branchId: item.branchId,
    name: item.name,
    category: item.category,
    unit: item.unit,
    description: item.description ?? undefined,
    currentStock: item.currentStock,
    maxStock: item.maxStock,
    minStock: item.minStock,
    reorderPoint: item.reorderPoint,
    status: item.status,
    orderedAt: toTimestamp(item.orderedAt),
    orderQuantity: item.orderQuantity ?? undefined,
    expectedArrivalDate: toTimestamp(item.expectedArrivalDate),
    arrivalDate: toTimestamp(item.arrivalDate),
    lastRestockedAt: toTimestamp(item.lastRestockedAt),
    createdAt: Date.parse(item.createdAt),
    updatedAt: Date.parse(item.updatedAt),
  };
}

export function useStationInventory(
  stationToken: string | null,
  filters?: {
    category?: InventoryCategory;
    status?: InventoryStatus;
  },
) {
  const [allInventory, setAllInventory] = useState<InventoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestInFlight = useRef(false);
  const hasLoaded = useRef(false);

  const refresh = useCallback(async () => {
    if (!stationToken) {
      setAllInventory([]);
      setIsLoading(false);
      return;
    }
    if (requestInFlight.current) return;

    requestInFlight.current = true;
    if (!hasLoaded.current) setIsLoading(true);
    try {
      const result = await fetchApi<InventoryResponse[]>('/v1/station/inventory');
      setAllInventory(result.map(toInventoryItem));
      setError(null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load inventory');
    } finally {
      requestInFlight.current = false;
      hasLoaded.current = true;
      setIsLoading(false);
    }
  }, [stationToken]);

  useEffect(() => {
    hasLoaded.current = false;
    void refresh();
    if (!stationToken) return;
    const intervalId = window.setInterval(() => { void refresh(); }, 10_000);
    return () => window.clearInterval(intervalId);
  }, [refresh, stationToken]);

  const inventory = allInventory.filter((item) => {
    if (filters?.category && item.category !== filters.category) return false;
    if (filters?.status && item.status !== filters.status) return false;
    return true;
  });

  const stats = {
    critical: allInventory.filter((item) => item.status === 'critical').length,
    low: allInventory.filter((item) => item.status === 'low').length,
    ordered: allInventory.filter((item) => item.status === 'ordered').length,
    total: allInventory.length,
  };

  return { inventory, allInventory, isLoading, error, stats, refresh };
}

export function useUpdateInventoryStock() {
  const { stationToken } = useStationSession();

  return {
    updateStock: async (itemId: string, currentStock: number) => {
      if (!stationToken) {
        toast.error('Session expired. Please refresh.');
        return { success: false };
      }

      try {
        await fetchApi<InventoryResponse>(
          `/v1/station/inventory/${encodeURIComponent(itemId)}/stock`,
          { method: 'PATCH', body: { currentStock } },
        );
        toast.success('Stock updated successfully');
        return { success: true };
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to update stock');
        return { success: false };
      }
    },
  };
}

export function usePlaceInventoryOrder() {
  const { stationToken } = useStationSession();

  return {
    placeOrder: async (itemId: string, orderQuantity: number, expectedArrivalDate?: number) => {
      if (!stationToken) {
        toast.error('Session expired. Please refresh.');
        return { success: false };
      }

      try {
        await fetchApi<InventoryResponse>(
          `/v1/station/inventory/${encodeURIComponent(itemId)}/order`,
          {
            method: 'POST',
            body: {
              orderQuantity,
              ...(expectedArrivalDate !== undefined
                ? { expectedArrivalDate: new Date(expectedArrivalDate).toISOString() }
                : {}),
            },
          },
        );
        toast.success('Order placed successfully');
        return { success: true };
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to place order');
        return { success: false };
      }
    },
  };
}

export function useReceiveInventoryOrder() {
  const { stationToken } = useStationSession();

  return {
    receiveOrder: async (itemId: string, receivedQuantity?: number) => {
      if (!stationToken) {
        toast.error('Session expired. Please refresh.');
        return { success: false };
      }

      try {
        await fetchApi<InventoryResponse>(
          `/v1/station/inventory/${encodeURIComponent(itemId)}/receive`,
          { method: 'POST', body: { receivedQuantity } },
        );
        toast.success('Order received and stock updated');
        return { success: true };
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to receive order');
        return { success: false };
      }
    },
  };
}

export function useCreateInventoryItem() {
  const { stationToken } = useStationSession();

  return {
    createItem: async (
      name: string,
      category: InventoryCategory,
      unit: string,
      currentStock: number,
      maxStock: number,
      minStock: number,
      reorderPoint: number,
      description?: string,
    ) => {
      if (!stationToken) {
        toast.error('Session expired. Please refresh.');
        return { success: false };
      }

      try {
        await fetchApi<InventoryResponse>('/v1/station/inventory', {
          method: 'POST',
          body: {
            name,
            category,
            unit,
            currentStock,
            maxStock,
            minStock,
            reorderPoint,
            ...(description ? { description } : {}),
          },
        });
        toast.success('Inventory item created successfully');
        return { success: true };
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to create inventory item');
        return { success: false };
      }
    },
  };
}
