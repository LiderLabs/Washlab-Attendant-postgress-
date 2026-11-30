'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PhoneCall } from 'lucide-react';
import { format } from 'date-fns';
import { OrderRowExpander } from './OrderRowExpander';
import type { OrderStatus } from './order-types';
export type { OrderStatus } from './order-types';

interface OrdersTableProps {
  orders: Order[];
  onCollectPayment?: (orderId: string) => void;
  branchServices?: Array<{ code: string; name: string }>;
}

interface Order {
  _id: string;
  orderNumber: string;
  status: OrderStatus;
  orderType?: 'walk_in' | 'online';
  paymentStatus?: string;
  paymentMethod?: string;
  serviceType?: string;
  actualWeight?: number;
  estimatedWeight?: number;
  finalPrice: number;
  createdAt: number;
  customer?: { name: string; phoneNumber: string; email?: string | null } | null;
  bagCardNumber?: string;
  statusHistory?: Array<{ status: string; changedAt: number }>;
}

function formatServiceType(serviceType?: string, services?: Array<{ code: string; name: string }>): string {
  if (!serviceType) return 'Wash & Fold';
  if (services && services.length > 0) {
    const match = services.find((s) => s.code === serviceType);
    if (match?.name) return match.name;
  }
  const s = serviceType.toLowerCase();
  if (s.includes('wash') && s.includes('dry')) return 'Wash & Dry';
  if (s.includes('wash')) return 'Wash Only';
  if (s.includes('dry')) return 'Dry Only';
  return serviceType.replace(/_/g, ' ').replace(/\band\b/gi, '&').replace(/\s+&\s+/g, ' & ');
}

export function OrdersTable({ orders, onCollectPayment, branchServices }: OrdersTableProps) {
  const tableRows = orders.map((order) => {
        const weight = order.actualWeight || order.estimatedWeight || 0;
        const serviceType = formatServiceType(order.serviceType, branchServices);
        const unpaid = order.paymentStatus !== 'paid';
        return (
          <TableRow key={order._id} className="hover:bg-muted/30 transition-colors">
            <TableCell className="whitespace-nowrap" onClick={e => e.stopPropagation()}>
              <div className="flex items-center gap-2">
                <OrderRowExpander order={order} unpaid={unpaid} onCollectPayment={() => onCollectPayment?.(order._id)} />
                {order.customer?.phoneNumber && (
                  <button
                    onClick={(e) => { e.stopPropagation(); window.location.href = `tel:${order.customer!.phoneNumber}`; }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-100 text-green-700 text-xs font-semibold hover:bg-green-200 transition-colors"
                  >
                    <PhoneCall className="w-3 h-3" />
                    Call
                  </button>
                )}
              </div>
            </TableCell>
            <TableCell className="whitespace-nowrap font-semibold text-foreground">{order.orderNumber}</TableCell>
            <TableCell className="whitespace-nowrap">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary font-semibold text-sm flex-shrink-0">
                  {order.customer?.name?.split(' ').map((n) => n[0]).join('').slice(0, 2) || 'CU'}
                </div>
                <div>
                  <span className="font-medium text-foreground">{order.customer?.name || 'Unknown'}</span>
                  {order.bagCardNumber && <p className="text-xs text-muted-foreground">Bag #{order.bagCardNumber}</p>}
                </div>
              </div>
            </TableCell>
            <TableCell className="text-muted-foreground whitespace-nowrap">
  <span>{serviceType} ({weight.toFixed(1)}kg)</span>
  {order.finalPrice > 0 && (
    <p className="text-xs font-semibold text-foreground mt-0.5">₵{order.finalPrice.toFixed(2)}</p>
  )}
</TableCell>
            <TableCell className="whitespace-nowrap">
              {(() => {
                const isCompleted = order.status === 'completed' || order.status === 'delivered';
                const completedEntry = isCompleted
                  ? [...(order.statusHistory || [])].reverse().find(h => h.status === 'completed' || h.status === 'delivered')
                  : null;
                const displayTs = completedEntry ? completedEntry.changedAt : order.createdAt;
                return (
                  <>
                    <p className="text-sm font-medium text-foreground">{format(new Date(displayTs), 'MMM d')}</p>
                    <p className="text-xs text-muted-foreground">{format(new Date(displayTs), 'h:mm a')}</p>
                    {isCompleted && completedEntry && (
                      <p className="text-xs text-success">Completed</p>
                    )}
                  </>
                );
              })()}
            </TableCell>
          </TableRow>
        );
      });

  if (orders.length === 0) {
    return <div className="text-center py-12"><p className="text-muted-foreground">No orders found</p></div>;
  }

  return (
    <div className="overflow-x-auto overflow-y-auto rounded-xl border border-border bg-card max-h-[70vh]">
      <Table className="w-full">
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead className="text-xs font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">Actions</TableHead>
            <TableHead className="text-xs font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">Order ID</TableHead>
            <TableHead className="text-xs font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">Customer</TableHead>
            <TableHead className="text-xs font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">Services</TableHead>
            <TableHead className="text-xs font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">Date & Time</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>{tableRows}</TableBody>
      </Table>
    </div>
  );
}
