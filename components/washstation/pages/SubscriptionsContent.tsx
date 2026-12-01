"use client"

import { FormEvent, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, CheckCircle2, Loader2, Search, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useStationSession } from "@/hooks/useStationSession"
import { fetchApi } from "@/lib/api-client"
import { RestActionVerification } from "@/components/washstation/RestActionVerification"
import { toast } from "sonner"

interface StationSubscription {
  id: string
  code: string
  customerName: string
  phoneNumber: string
  planName: string
  loadsTotal: number
  loadsRemaining: number
  status: string
  validAtThisBranch?: boolean
}

interface StationOrder {
  id: string
  orderNumber: string
  status: string
  paymentStatus: string
  serviceType: string
  finalPricePesewas: number
  placedAt: string
  customer: { name: string; phoneNumber: string }
}

interface OtpRequest {
  otpId: string
  expiresAt: string
  maskedPhone: string
}

interface RedemptionResult {
  orderNumber: string
  tokensUsed: number
  loadsRemaining: number
  customerName: string
  phoneNumber: string
  planName: string
}

export function SubscriptionsContent() {
  const router = useRouter()
  const { stationToken, isSessionValid } = useStationSession()
  const [search, setSearch] = useState("")
  const [subscriptions, setSubscriptions] = useState<StationSubscription[] | null>(null)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [selectedSubscription, setSelectedSubscription] = useState<StationSubscription | null>(null)
  const [verificationOpen, setVerificationOpen] = useState(false)
  const [attendantId, setAttendantId] = useState<string | null>(null)
  const [attendantPin, setAttendantPin] = useState<string | null>(null)
  const [otpRequest, setOtpRequest] = useState<OtpRequest | null>(null)
  const [otp, setOtp] = useState("")
  const [orderSearch, setOrderSearch] = useState("")
  const [orders, setOrders] = useState<StationOrder[]>([])
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [ordersError, setOrdersError] = useState<string | null>(null)
  const [redeemingOrderId, setRedeemingOrderId] = useState<string | null>(null)
  const [redemption, setRedemption] = useState<RedemptionResult | null>(null)
  const [now, setNow] = useState(Date.now())
  const [giftResult, setGiftResult] = useState<{
    code: string
    valid: boolean
    error?: string
    voucher?: { code: string; name: string | null; discountType: string; discountValue: number }
  } | null>(null)
  const [giftLoading, setGiftLoading] = useState(false)
  const isGift = /^GV-/i.test(search.trim())

  useEffect(() => {
    if (!stationToken || !isSessionValid || search.trim().length < 3 || isGift) {
      setSubscriptions(null)
      setSearchError(null)
      return
    }

    let active = true
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ query: search.trim() })
      fetchApi<StationSubscription[]>(`/v1/station/subscriptions/lookup?${params.toString()}`)
        .then((result) => {
          if (!active) return
          setSubscriptions(result)
          setSearchError(null)
        })
        .catch((error: unknown) => {
          if (active) {
            setSubscriptions([])
            setSearchError(error instanceof Error ? error.message : "Unable to search subscriptions")
          }
        })
    }, 300)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [search, stationToken, isSessionValid, isGift])

  useEffect(() => {
    const code = search.trim()
    if (!stationToken || !isSessionValid || !isGift || code.length < 5) return
    let active = true
    const timer = window.setTimeout(() => {
      setGiftLoading(true)
      fetchApi<{
        valid: boolean
        error?: string
        voucher?: { code: string; name: string | null; discountType: string; discountValue: number }
      }>("/v1/station/vouchers/validate", {
        method: "POST",
        body: { code },
      })
        .then((result) => {
          if (active) setGiftResult({ ...result, code })
        })
        .catch((error: unknown) => {
          if (active) setGiftResult({
            code,
            valid: false,
            error: error instanceof Error ? error.message : "Unable to validate gift voucher",
          })
        })
        .finally(() => { if (active) setGiftLoading(false) })
    }, 300)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [search, stationToken, isSessionValid, isGift])

  const startGiftOrder = (code: string) => {
    sessionStorage.setItem("washlab_pending_voucher", JSON.stringify({ code, at: Date.now() }))
    sessionStorage.removeItem("washlab_prefilledCustomer")
    router.push("/washstation/new-order")
  }

  useEffect(() => {
    if (!otpRequest) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [otpRequest])

  const secondsLeft = otpRequest
    ? Math.max(0, Math.floor((new Date(otpRequest.expiresAt).getTime() - now) / 1000))
    : 0
  const phoneSuffix = selectedSubscription?.phoneNumber.replace(/\D/g, "").slice(-3)
  const eligibleOrders = selectedSubscription
    ? orders.filter((order) => {
        const sameName = order.customer.name.trim().toLowerCase() === selectedSubscription.customerName.trim().toLowerCase()
        const orderPhone = order.customer.phoneNumber.replace(/\D/g, "")
        return sameName && (!phoneSuffix || orderPhone.endsWith(phoneSuffix))
      })
    : []

  const handleOrderSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const query = orderSearch.trim()
    if (query.length < 2) return

    setOrdersLoading(true)
    setOrdersError(null)
    try {
      const params = new URLSearchParams({ search: query, limit: "100" })
      const result = await fetchApi<{ items: StationOrder[]; nextCursor: string | null }>(
        `/v1/station/orders?${params.toString()}`
      )
      setOrders(result.items)
    } catch (error) {
      setOrdersError(error instanceof Error ? error.message : "Unable to search orders")
      setOrders([])
    } finally {
      setOrdersLoading(false)
    }
  }

  const handlePinVerified = async (id: string, pin: string) => {
    if (!selectedSubscription) return
    try {
      const request = await fetchApi<{ success: boolean } & OtpRequest>(
        "/v1/station/subscriptions/send-otp",
        {
          method: "POST",
          body: { subscriptionId: selectedSubscription.id, attendantId: id, pin },
        }
      )
      setAttendantId(id)
      setAttendantPin(pin)
      setOtpRequest(request)
      setOtp("")
      setVerificationOpen(false)
      toast.success(`Verification code sent to ${request.maskedPhone}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send verification code")
    }
  }

  const handleRedeem = async (order: StationOrder) => {
    if (!selectedSubscription || !attendantId || !attendantPin || !otpRequest || otp.length !== 4) return
    setRedeemingOrderId(order.id)
    try {
      const result = await fetchApi<RedemptionResult>("/v1/station/subscriptions/redeem", {
        method: "POST",
        body: {
          subscriptionId: selectedSubscription.id,
          orderId: order.id,
          otp,
          attendantId,
          pin: attendantPin,
        },
      })
      setRedemption(result)
      toast.success("Subscription applied to the order")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not redeem subscription")
    } finally {
      setRedeemingOrderId(null)
    }
  }

  const resetRedemption = () => {
    setSelectedSubscription(null)
    setVerificationOpen(false)
    setAttendantId(null)
    setAttendantPin(null)
    setOtpRequest(null)
    setOtp("")
    setOrderSearch("")
    setOrders([])
    setOrdersError(null)
    setRedemption(null)
  }

  if (!isSessionValid || !stationToken) {
    return <div className="flex min-h-[300px] items-center justify-center"><Loader2 className="h-5 w-5 animate-spin" /></div>
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Subscriptions</h1>
        <p className="mt-1 text-sm text-muted-foreground">Search by subscription code or customer phone, verify the customer, then apply their loads to an unpaid order.</p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Subscription code or phone number"
          className="h-12 pl-10"
        />
      </div>

      {isGift && search.trim().length >= 5 && giftLoading && (
        <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin" /></div>
      )}
      {isGift && giftResult?.code === search.trim() && (
        <Card>
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="font-medium">{giftResult.voucher?.name || giftResult.code}</p>
              <p className={`text-sm ${giftResult.valid ? "text-muted-foreground" : "text-destructive"}`}>
                {giftResult.valid ? `${giftResult.voucher?.discountType || "Gift"} voucher` : giftResult.error || "Voucher is not valid"}
              </p>
            </div>
            <Button disabled={!giftResult.valid} onClick={() => startGiftOrder(giftResult.code)}>Start order</Button>
          </CardContent>
        </Card>
      )}

      {searchError && <p className="flex items-center gap-2 text-sm text-destructive"><AlertCircle className="h-4 w-4" />{searchError}</p>}
      {search.trim().length >= 3 && subscriptions === null && <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin" /></div>}
      {subscriptions?.length === 0 && !searchError && <p className="py-6 text-center text-sm text-muted-foreground">No active subscriptions found.</p>}

      {subscriptions?.map((subscription) => (
        <Card key={subscription.id}>
          <CardContent className="flex items-center gap-3 p-4">
            <ShieldCheck className="h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{subscription.customerName}</p>
              <p className="text-sm text-muted-foreground">{subscription.planName} · {subscription.loadsRemaining} of {subscription.loadsTotal} loads · {subscription.phoneNumber} · {subscription.code}</p>
              {!subscription.validAtThisBranch && <p className="text-xs text-destructive">Not valid at this branch</p>}
            </div>
            <Button
              disabled={!subscription.validAtThisBranch || subscription.status !== "active" || subscription.loadsRemaining < 1}
              onClick={() => {
                setSelectedSubscription(subscription)
                setVerificationOpen(true)
                setRedemption(null)
              }}
            >
              Redeem
            </Button>
          </CardContent>
        </Card>
      ))}

      {selectedSubscription && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {redemption ? "Subscription applied" : `Redeem ${selectedSubscription.code}`}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {redemption ? (
              <div className="space-y-2 text-sm">
                <p className="flex items-center gap-2 font-medium text-green-700"><CheckCircle2 className="h-4 w-4" />Paid with subscription</p>
                <p>Order #{redemption.orderNumber} · {redemption.tokensUsed} loads used · {redemption.loadsRemaining} loads remaining</p>
                <Button variant="outline" onClick={resetRedemption}>Done</Button>
              </div>
            ) : otpRequest ? (
              <>
                <p className="text-sm text-muted-foreground">A 4-digit code was sent to {otpRequest.maskedPhone}. It expires in {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}.</p>
                <Input
                  inputMode="numeric"
                  maxLength={4}
                  value={otp}
                  onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="Customer's 4-digit code"
                />
                <form onSubmit={handleOrderSearch} className="flex gap-2">
                  <Input value={orderSearch} onChange={(event) => setOrderSearch(event.target.value)} placeholder="Order number, customer, or phone" />
                  <Button type="submit" disabled={ordersLoading || orderSearch.trim().length < 2}>
                    {ordersLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Find"}
                  </Button>
                </form>
                {ordersError && <p className="text-sm text-destructive">{ordersError}</p>}
                <div className="space-y-2">
                  {eligibleOrders.filter((order) => order.paymentStatus !== "paid" && order.status !== "cancelled").map((order) => (
                    <div key={order.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                      <div>
                        <p className="font-medium">Order #{order.orderNumber}</p>
                        <p className="text-xs text-muted-foreground">{order.customer.name} · {order.status.replace(/_/g, " ")} · ₵{(order.finalPricePesewas / 100).toFixed(2)}</p>
                      </div>
                      <Button size="sm" disabled={otp.length !== 4 || secondsLeft === 0 || redeemingOrderId !== null} onClick={() => void handleRedeem(order)}>
                        {redeemingOrderId === order.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Apply"}
                      </Button>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Verify an attendant PIN to send a one-time code to the customer.</p>
            )}
            {!redemption && <Button variant="ghost" size="sm" onClick={resetRedemption}>Cancel</Button>}
          </CardContent>
        </Card>
      )}

      <RestActionVerification
        open={verificationOpen}
        actionType="send a subscription verification code"
        onCancel={() => {
          setVerificationOpen(false)
          setSelectedSubscription(null)
        }}
        onVerified={(id, pin) => { void handlePinVerified(id, pin) }}
      />
    </div>
  )
}
