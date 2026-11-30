"use client"
import { useState, useCallback } from "react"
import { RestActionVerification } from "./RestActionVerification"
import { fetchApi } from "@/lib/api-client"
import type { OrderStatus } from "./order-types"
import { toast } from "sonner"
import { Play, CheckCircle, Loader2, CreditCard, MessageCircle, Truck } from "lucide-react"

interface OrderExpanderProps {
  order: {
    _id: string
    orderNumber: string
    status: OrderStatus
    finalPrice: number
    customer?: { name: string; phoneNumber: string; email?: string | null } | null
    createdAt: number
  }
  unpaid?: boolean
  onCollectPayment?: () => void
}

const IN_PROGRESS_STATUSES: OrderStatus[] = ["checked_in", "sorting", "washing", "drying", "folding"]

export function OrderRowExpander({ order, unpaid, onCollectPayment }: OrderExpanderProps) {
  const [isMoving, setIsMoving] = useState(false)
  const [verifyOpen, setVerifyOpen] = useState(false)
  const [localStatus, setLocalStatus] = useState<OrderStatus | null>(null)
  const [pendingStatus, setPendingStatus] = useState<OrderStatus | null>(null)

  const effectiveStatus = (localStatus ?? order.status) as OrderStatus

  const isTerminal = effectiveStatus === "completed" || effectiveStatus === "cancelled" || effectiveStatus === "delivered"
  const isNotStarted = effectiveStatus === "pending_dropoff" || effectiveStatus === "pending" || effectiveStatus === "checked_in" || effectiveStatus === "sorting"
  const isInProgress = IN_PROGRESS_STATUSES.includes(effectiveStatus)
  const isReady = effectiveStatus === "ready" || effectiveStatus === "ready_for_pickup"

  const moveToStatus = useCallback(async (status: OrderStatus, attendantId: string) => {
    setIsMoving(true)
    setLocalStatus(status)
    try {
      await fetchApi(
        `/v1/station/orders/${encodeURIComponent(order._id)}/status`,
        { method: "POST", body: { status, attendantId } },
      )
      toast.success(`Order status updated to ${status.replace("_", " ")}`)
    } catch (error) {
      setLocalStatus(null)
      toast.error(error instanceof Error ? error.message : "Failed to update status")
    } finally {
      setIsMoving(false)
    }
  }, [order._id])

  const handleStart = () => {
    setPendingStatus("washing")
    setVerifyOpen(true)
  }

  const handleDone = () => {
    setPendingStatus("completed")
    setVerifyOpen(true)
  }

  const handleDeliver = () => {
    setPendingStatus("delivered")
    setVerifyOpen(true)
  }

  const sendWhatsApp = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!order.customer?.phoneNumber) return
    const p = order.customer.phoneNumber.startsWith("0")
      ? "233" + order.customer.phoneNumber.slice(1)
      : order.customer.phoneNumber
    const msg = encodeURIComponent(
      "Hi " + order.customer.name + ", your WashLab order *#" + order.orderNumber + "* is ready for pickup! Please bring your bag card. Thank you! 🧺"
    )
    void window.open("https://wa.me/" + p + "?text=" + msg, "_blank")
  }

  return (
    <div className="flex items-center gap-1.5 flex-wrap min-w-[120px]">
      {/* Pay button — shown when unpaid */}
      {unpaid && onCollectPayment && (
        <button
          onClick={(e) => { e.stopPropagation(); onCollectPayment() }}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 text-white text-xs font-semibold hover:bg-emerald-600 transition-colors"
        >
          <CreditCard className="w-3 h-3" />
          Pay
        </button>
      )}

      {(isNotStarted || isInProgress || isReady || effectiveStatus === "out_for_delivery") && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            if (isNotStarted) handleStart()
            else if (effectiveStatus === "out_for_delivery") handleDeliver()
            else handleDone()
          }}
          disabled={isMoving}
          className={"flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 " + (isNotStarted ? "bg-primary text-primary-foreground hover:bg-primary/90" : "bg-green-600 text-white hover:bg-green-700")}
        >
          {isMoving ? <Loader2 className="w-3 h-3 animate-spin" /> : isNotStarted ? <Play className="w-3 h-3" /> : effectiveStatus === "out_for_delivery" ? <Truck className="w-3 h-3" /> : <CheckCircle className="w-3 h-3" />}
          {isNotStarted ? "Start" : effectiveStatus === "out_for_delivery" ? "Deliver" : "Done"}
        </button>
      )}

      {isTerminal && (
        <>
          {effectiveStatus === "delivered" ? (
            <span className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-muted text-muted-foreground text-xs font-semibold opacity-60">
              <Truck className="w-3 h-3" />
              Delivered
            </span>
          ) : effectiveStatus === "cancelled" ? (
            <span className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-muted text-muted-foreground text-xs font-semibold opacity-60">
              <CheckCircle className="w-3 h-3" />
              Cancelled
            </span>
          ) : (
            <>
              <span className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-muted text-muted-foreground text-xs font-semibold">
                <CheckCircle className="w-3 h-3" />
                Completed
              </span>
            </>
          )}
          {order.customer?.phoneNumber && (
            <button
              onClick={sendWhatsApp}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-600 text-white text-xs font-semibold hover:bg-green-700 transition-colors"
            >
              <MessageCircle className="w-3 h-3" />
              WhatsApp
            </button>
          )}
        </>
      )}

      {verifyOpen && (
        <RestActionVerification
          open={verifyOpen}
          onVerified={(attendantId) => {
            setVerifyOpen(false)
            if (pendingStatus) void moveToStatus(pendingStatus, attendantId)
            setPendingStatus(null)
          }}
          onCancel={() => { setVerifyOpen(false); setPendingStatus(null) }}
          actionType={
            pendingStatus === "washing"
              ? "start this order"
              : pendingStatus === "delivered"
                ? "deliver this order"
                : "complete this order"
          }
        />
      )}
    </div>
  )
}