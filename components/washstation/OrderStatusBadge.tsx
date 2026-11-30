'use client';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { OrderStatus } from './order-types';

export type { OrderStatus } from './order-types';

interface OrderStatusBadgeProps {
  status: OrderStatus
  className?: string
}

const statusConfig: Record<
  OrderStatus,
  {
    label: string
    variant: "default" | "secondary" | "destructive" | "outline"
  }
> = {
  pending_dropoff: {
    label: "Pending Drop-off",
    variant: "outline",
  },
  checked_in: {
    label: "Checked In",
    variant: "default",
  },
  sorting: {
    label: "Sorting",
    variant: "default",
  },
  washing: {
    label: "Washing",
    variant: "default",
  },
  drying: {
    label: "Drying",
    variant: "default",
  },
  folding: {
    label: "Folding",
    variant: "default",
  },
  ready: {
    label: "Ready",
    variant: "secondary",
  },
  completed: {
    label: "Completed",
    variant: "default",
  },
  cancelled: {
    label: "Cancelled",
    variant: "destructive",
  },
  // Legacy statuses
  pending: {
    label: "Pending",
    variant: "outline",
  },
  in_progress: {
    label: "In Progress",
    variant: "default",
  },
  ready_for_pickup: {
    label: "Ready for Pickup",
    variant: "secondary",
  },
  delivered: {
    label: "Delivered",
    variant: "secondary",
  },
  out_for_delivery: {
    label: "Out for Delivery",
    variant: "secondary",
  },
}

export function OrderStatusBadge({ status, className }: OrderStatusBadgeProps) {
  const config = statusConfig[status] || statusConfig.pending;

  return (
    <Badge variant={config.variant} className={cn('font-medium', className)}>
      {config.label}
    </Badge>
  );
}
