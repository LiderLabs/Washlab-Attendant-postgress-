'use client';

import { fetchApi } from '@/lib/api-client';
import { useToast } from '@/hooks/use-toast';
import type { OrderStatus } from '@/components/washstation/order-types';

export function useStationOrderStatus(stationToken: string | null) {
  const { toast } = useToast();

  const changeStatus = async (
    orderId: string,
    newStatus: OrderStatus,
    attendantId: string,
    notes?: string,
  ) => {
    if (!stationToken) {
      toast({
        title: 'Error',
        description: 'Station session not available',
        variant: 'destructive',
      });
      return false;
    }

    try {
      await fetchApi(`/v1/station/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'POST',
        body: { attendantId, status: newStatus, notes },
      });
      toast({
        title: 'Success',
        description: `Order status updated to ${newStatus.replace(/_/g, ' ')}`,
      });
      return true;
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update order status',
        variant: 'destructive',
      });
      return false;
    }
  };

  return { changeStatus };
}
