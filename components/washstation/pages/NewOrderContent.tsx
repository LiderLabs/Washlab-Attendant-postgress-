'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useStationSession } from "@/hooks/useStationSession"
import { fetchApi } from "@/lib/api-client"

import {
  Phone,
  User,
  ArrowRight,
  ArrowLeft,
  Check,
  X,
  Plus,
  Minus,
  Edit,
  Clock,
  CheckCircle,
} from "lucide-react"
import { toast } from "sonner"

type Step = "phone" | "customer-found" | "register" | "order"

interface StationService {
  id: string;
  code: string;
  name: string;
  pricePesewas: number | string;
  extraWashPricePesewas?: number | string | null;
  extraDryPricePesewas?: number | string | null;
  imageUrl?: string | null;
  isActive: boolean;
}

interface CustomerMatch {
  id: string;
  name: string;
  phoneNumber: string;
  email: string | null;
}

interface SelectedCustomer extends CustomerMatch {
  _id: string;
  phone?: string;
  lastVisit?: string;
  lastOrderDate?: string;
}

function normaliseToLocalDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "")
  if (digits.startsWith("233")) return ("0" + digits.slice(3)).slice(0, 10)
  return digits.slice(0, 10)
}

function isPhoneComplete(phone: string): boolean {
  return phone.length === 10 && phone.startsWith("0")
}

/**
 * Canonical washlab placeholder email.
 * phone is always the local 10-digit format: "0XXXXXXXXX"
 * Result: "0XXXXXXXXX@washlab.app"  e.g. "0256971012@washlab.app"
 *
 * This MUST stay consistent with the migration script and any
 * other place in the codebase that generates placeholder emails.
 */
function phoneToPlaceholderEmail(localPhone: string): string {
  return `${localPhone}@washlab.app`
}

// ─── Service Image Resolver ───────────────────────────────────────────────────
const ServiceImageResolved = ({
  imageUrl,
  code,
  alt,
  className,
}: {
  imageUrl?: string
  code: string
  alt: string
  className: string
}) => {
  const fallbacks: Record<string, string> = {
    wash_and_dry:  "/assets/laundry-hero-1.jpg",
    wash_and_fold: "/assets/laundry-hero-1.jpg",
    wash_only:     "/assets/laundry-hero-2.jpg",
    dry_only:      "/assets/stacked-clothes.jpg",
  }
  const fallback = fallbacks[code] || "/assets/laundry-hero-1.jpg"

  const src = imageUrl?.startsWith("http") || imageUrl?.startsWith("/") ? imageUrl : fallback

  return <img src={src} alt={alt} className={className} />
}

export function NewOrderContent() {
  const router = useRouter()
  const { stationToken, isSessionValid } = useStationSession()
  const [branchServices, setBranchServices] = useState<StationService[]>([])
  const [activeAttendances, setActiveAttendances] = useState<{ attendantId: string; attendantName: string }[]>([])
  const [activeBagNumbers, setActiveBagNumbers] = useState<string[]>([])

  useEffect(() => {
    if (!stationToken || !isSessionValid) return
    let active = true
    const loadCatalog = async () => {
      try {
        const [services, bags, attendances] = await Promise.all([
          fetchApi<StationService[]>("/v1/station/services?limit=100"),
          fetchApi<string[]>("/v1/station/orders/bag-numbers?limit=100"),
          fetchApi<{ attendantId: string; attendantName: string }[]>("/v1/station/attendance/active?limit=100"),
        ])
        if (!active) return
        setBranchServices(services.filter((service) => service.isActive))
        setActiveBagNumbers(bags)
        setActiveAttendances(attendances)
      } catch (error) {
        if (!active) return
        const message = error instanceof Error ? error.message : "Unable to load station order information"
        toast.error(message)
      }
    }
    void loadCatalog()
    return () => { active = false }
  }, [stationToken, isSessionValid])

  const dbServices = branchServices.map((s) => ({
    _id: s.id,
    code: s.code,
    name: s.name,
    basePrice: Number(s.pricePesewas) / 100,
    extraWashPrice: s.extraWashPricePesewas ? Number(s.extraWashPricePesewas) / 100 : undefined,
    extraDryPrice: s.extraDryPricePesewas ? Number(s.extraDryPricePesewas) / 100 : undefined,
    pricingType: "per_load",
    imageUrl: s.imageUrl,
    isActive: s.isActive,
  }))
  const serviceOrder = ['wash_and_dry', 'dry_only', 'wash_only'];
  dbServices.sort((a, b) => {
    const ai = serviceOrder.indexOf(a.code) === -1 ? 99 : serviceOrder.indexOf(a.code);
    const bi = serviceOrder.indexOf(b.code) === -1 ? 99 : serviceOrder.indexOf(b.code);
    return ai - bi;
  });

  const formatPhoneForBackend = (phone: string): string => {
    const clean = phone.replace(/\D/g, '')
    const stripped = clean.startsWith("0") ? clean.slice(1) : clean
    return `+233${stripped}`
  }

  const [phone, setPhone] = useState("")

  const handlePhoneInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\s/g, '')
    const normalised = normaliseToLocalDigits(raw)
    setPhone(normalised)
    hasNavigatedFromPhoneRef.current = false
  }

  const formattedPhone = isPhoneComplete(phone) ? formatPhoneForBackend(phone) : ""
  const [customerLookup, setCustomerLookup] = useState<CustomerMatch | null | undefined>(null)
  const [customerLookupError, setCustomerLookupError] = useState<string | null>(null)
  const [lookupRetry, setLookupRetry] = useState(0)

  useEffect(() => {
    if (!formattedPhone || !stationToken || !isSessionValid) {
      setCustomerLookup(null)
      setCustomerLookupError(null)
      return
    }
    let active = true
    setCustomerLookup(undefined)
    setCustomerLookupError(null)
    const params = new URLSearchParams({ q: formattedPhone, limit: "50" })
    void fetchApi<CustomerMatch[]>(`/v1/station/customers/search?${params.toString()}`)
      .then((customers) => {
        if (!active) return
        const requestedDigits = normaliseToLocalDigits(formattedPhone)
        const customer = customers.find(
          (item) => normaliseToLocalDigits(item.phoneNumber) === requestedDigits,
        )
        setCustomerLookup(customer ?? null)
      })
      .catch((error: unknown) => {
        if (!active) return
        const message = error instanceof Error ? error.message : "Unable to look up this customer"
        setCustomerLookupError(message)
        toast.error(message)
      })
    return () => { active = false }
  }, [formattedPhone, stationToken, isSessionValid, lookupRetry])

  const [step, setStep] = useState<Step>("phone")
  const [stepHistory, setStepHistory] = useState<Step[]>([])

  const goToStep = useCallback((newStep: Step) => {
    setStepHistory((prev) => {
      if (prev[prev.length - 1] === step) return prev
      return [...prev, step]
    })
    setStep(newStep)
  }, [step])

  const goBack = () => {
    if (stepHistory.length === 0) return
    const history = [...stepHistory]
    const lastStep = history.pop()!
    setStepHistory(history)
    setStep(lastStep)
  }

  const [foundCustomer, setFoundCustomer] = useState<SelectedCustomer | null>(null)
  const [newName, setNewName] = useState("")
  const [newEmail, setNewEmail] = useState("")
  const [skipEmail, setSkipEmail] = useState(false)

  const [serviceType, setServiceType] = useState<string>("")
  const [weight, setWeight] = useState(8.0)
  const [itemCount, setItemCount] = useState(0)
  const [orderNotes, setOrderNotes] = useState<string[]>([])
  const [bagCardNumber, setBagCardNumber] = useState("")
  const [extraWashLoads, setExtraWashLoads] = useState(0)
  const [extraDryLoads, setExtraDryLoads] = useState(0)
  const [isCreatingOrder, setIsCreatingOrder] = useState(false)
  const idempotencyKeyRef = useRef<{ fingerprint: string; key: string } | null>(null)

  const [orderId] = useState(
    () => `ORD-${Math.floor(Math.random() * 9000) + 1000}`
  )

  const hasNavigatedFromPhoneRef = useRef(false)

  // Gift voucher chosen on the Subscriptions page: carried to the payment page
  const [pendingVoucher, setPendingVoucher] = useState<string | null>(null)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('washlab_pending_voucher')
      if (!raw) return
      const p = JSON.parse(raw)
      if (p?.code && Date.now() - (p.at ?? 0) < 60 * 60 * 1000) setPendingVoucher(String(p.code))
      else sessionStorage.removeItem('washlab_pending_voucher')
    } catch {}
  }, [])

  useEffect(() => {
    const prefilledData = sessionStorage.getItem('washlab_prefilledCustomer')
    if (prefilledData) {
      try {
        const customerData = JSON.parse(prefilledData)
        if (customerData.skipPhone && customerData.id && customerData.name) {
          setFoundCustomer({
            id: customerData.id,
            _id: customerData.id,
            name: customerData.name,
            phoneNumber: customerData.phone || customerData.phoneNumber || '',
            email: customerData.email ?? null,
          })
          const rawPhone = customerData.phone ?? customerData.phoneNumber ?? ''
          if (typeof rawPhone === 'string') setPhone(normaliseToLocalDigits(rawPhone))
          setStepHistory(["phone"])
          setStep('order')
          sessionStorage.removeItem('washlab_prefilledCustomer')
          toast.success(`Customer ${customerData.name} loaded`)
        }
      } catch (error) {
        console.error('Error parsing prefilled customer data:', error)
      }
    } else {
      const activeCustomer = sessionStorage.getItem('washlab_activeCustomer')
      if (activeCustomer) {
        try {
          const customerData = JSON.parse(activeCustomer)
          const customerId = customerData.id ?? customerData._id
          if (customerId && customerData.name) {
            setFoundCustomer({
              ...customerData,
              id: customerId,
              _id: customerId,
              phoneNumber: customerData.phoneNumber || customerData.phone || "",
              email: customerData.email ?? null,
            })
          }
          const rawPhone = customerData.phoneNumber || customerData.phone || ''
          setPhone(normaliseToLocalDigits(rawPhone))
        } catch (error) {
          console.error('Error parsing active customer data:', error)
        }
      }
    }
  }, [])

  useEffect(() => {
    if (dbServices.length > 0 && !serviceType) setServiceType(dbServices[0].code)
  }, [dbServices, serviceType])

  const quickNotes = ["Rush Service", "Stains", "Delicate", "No Softener"]

  useEffect(() => {
    if (step !== "phone") return
    if (!isPhoneComplete(phone)) { hasNavigatedFromPhoneRef.current = false; return }
    if (customerLookup === undefined || customerLookupError) return
    if (hasNavigatedFromPhoneRef.current) return
    hasNavigatedFromPhoneRef.current = true
    if (customerLookup) {
      setFoundCustomer({ ...customerLookup, _id: customerLookup.id })
      goToStep("customer-found")
    } else {
      goToStep("register")
    }
  }, [step, phone, customerLookup, customerLookupError, goToStep])

  const handleConfirmCustomer = () => goToStep("order")

  const handleRegisterNewCustomer = async () => {
    if (!newName.trim()) { toast.error("Please enter customer name"); return }

    const placeholderEmail = phoneToPlaceholderEmail(phone)
    let rawEmail = skipEmail ? placeholderEmail : (newEmail.trim() ? newEmail.trim() : placeholderEmail)
    // If attendant typed a phone number in the email field (no @), auto-convert it
    if (rawEmail && !rawEmail.includes('@')) {
      const digits = rawEmail.replace(/\D/g, '')
      const localPhone = digits.startsWith('233') ? '0' + digits.slice(3) : digits.startsWith('0') ? digits : '0' + digits
      rawEmail = phoneToPlaceholderEmail(localPhone.slice(0, 10))
    }
    const finalEmail = rawEmail

    try {
      const result = await fetchApi<{ created: boolean; customer: { id: string; name: string; phoneNumber: string; email: string | null } }>(
        "/v1/station/customers",
        {
        method: "POST",
        body: {
        name: newName,
        phoneNumber: formatPhoneForBackend(phone),
        ...(finalEmail ? { email: finalEmail } : {}),
        },
        },
      )
      setFoundCustomer({ ...result.customer, _id: result.customer.id })
      toast.success(`Profile created for ${newName}`)
      goToStep("order")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create customer")
    }
  }

  const handleProceedToPayment = async () => {
    if (isCreatingOrder) return
    if (!stationToken || !isSessionValid) { toast.error("Station session expired. Please login again."); return }
    if (!serviceType) { toast.error("Please select a service"); return }
    if (dbServices.length === 0) { toast.error("No services available. Please contact admin."); return }
    if (!foundCustomer?._id) { toast.error("Customer not found. Please register customer first."); return }
    if (activeAttendances.length === 0) { toast.error("An attendant must be clocked in to create an order"); return }
    if (weight <= 0.1) { toast.error("Please enter a valid weight"); return }
    if (!bagCardNumber) { toast.error("Please select a bag card number"); return }
    if (extraWashLoads > 0 && !["wash_and_dry", "wash_only"].includes(serviceType)) {
      toast.error("Extra wash loads are not available for this service")
      return
    }
    if (extraDryLoads > 0 && !["wash_and_dry", "dry_only"].includes(serviceType)) {
      toast.error("Extra dry loads are not available for this service")
      return
    }
    setIsCreatingOrder(true)
    try {
      const requestBody = {
        attendantId: activeAttendances[0].attendantId,
        customerId: foundCustomer._id,
        serviceType,
        weightKg: weight,
        itemCount: itemCount || 1,
        bagNumber: bagCardNumber,
        notes: [...orderNotes, extraWashLoads > 0 ? extraWashLoads + ' extra wash load(s)' : '', extraDryLoads > 0 ? extraDryLoads + ' extra dry load(s)' : ''].filter(Boolean).join(', ') || undefined,
        isDelivery: false,
        extraWashLoads: extraWashLoads > 0 ? extraWashLoads : undefined,
        extraDryLoads: extraDryLoads > 0 ? extraDryLoads : undefined,
      }
      const fingerprint = JSON.stringify(requestBody)
      if (idempotencyKeyRef.current?.fingerprint !== fingerprint) {
        idempotencyKeyRef.current = { fingerprint, key: window.crypto.randomUUID() }
      }
      const result = await fetchApi<{ id: string; orderNumber: string; bagNumber: string | null }>(
        "/v1/station/orders/walk-in",
        {
          method: "POST",
          body: { ...requestBody, idempotencyKey: idempotencyKeyRef.current.key },
        },
      )
      toast.success(`Order created successfully! Bag #${result.bagNumber}`)
      let voucherQuery = ''
      if (pendingVoucher) {
        voucherQuery = '&voucher=' + encodeURIComponent(pendingVoucher)
        try { sessionStorage.removeItem('washlab_pending_voucher') } catch {}
      }
      router.push(`/washstation/payment?orderId=${result.id}&return=order${voucherQuery}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create order")
    } finally {
      setIsCreatingOrder(false)
    }
  }

  const toggleNote = (note: string) => {
    setOrderNotes((prev) =>
      prev.includes(note) ? prev.filter((n) => n !== note) : [...prev, note]
    )
  }

  const selectedService = dbServices.find((s) => s.code === serviceType)
  const washService  = dbServices.find((s) => s.code === "wash_only")
  const dryService   = dbServices.find((s) => s.code === "dry_only")
  const baseWashPrice = washService?.basePrice ?? selectedService?.basePrice ?? 0
  const dryPrice      = dryService?.basePrice  ?? selectedService?.basePrice ?? 0
  const extraWashUnitPrice = selectedService?.extraWashPrice ?? (serviceType === "wash_and_dry" ? dbServices.find((s) => s.code === "wash_and_dry") : washService)?.extraWashPrice ?? baseWashPrice
  const extraDryUnitPrice  = selectedService?.extraDryPrice ?? (serviceType === "wash_and_dry" ? dbServices.find((s) => s.code === "wash_and_dry") : dryService)?.extraDryPrice ?? dryPrice
  const standardCodes = ['wash_and_dry', 'wash_only', 'dry_only'];
  const isStandardService = standardCodes.includes(serviceType);
  const effectiveWashPrice = isStandardService ? baseWashPrice : (selectedService?.basePrice ?? baseWashPrice)

  const calculatePrice = () => {
    if (!selectedService) return { basePrice: 0, subtotal: 0, total: 0, totalPrice: 0 }
    const loads = Math.ceil(weight / 8)
    const basePrice = serviceType === "wash_and_dry"
      ? loads * (effectiveWashPrice + dryPrice)
      : serviceType === "wash_only"
      ? loads * effectiveWashPrice
      : serviceType === "dry_only"
      ? loads * dryPrice
      : loads * (selectedService?.basePrice ?? effectiveWashPrice)
    const extraWashCost = extraWashLoads * extraWashUnitPrice
    const extraDryCost  = extraDryLoads  * extraDryUnitPrice
    const total = Math.round((basePrice + extraWashCost + extraDryCost) * 100) / 100
    return { basePrice: total, subtotal: total, total, totalPrice: total }
  }

  const pricing    = calculatePrice()
  const rushFee    = orderNotes.includes("Rush Service") ? 5 : 0
  const finalTotal = pricing.total + rushFee

  const services = dbServices.map((s) => ({
    id:       s.code,
    name:     s.name,
    price:    "₵" + s.basePrice.toFixed(2) + " / load",
    imageUrl: s.imageUrl,
  }))

  const formatPhoneDisplay = (p: string): string => {
    if (!p) return ""
    if (p.length <= 3) return p
    if (p.length <= 6) return `${p.slice(0, 3)} ${p.slice(3)}`
    return `${p.slice(0, 3)} ${p.slice(3, 6)} ${p.slice(6)}`
  }

  // Email is considered "resolved" if they've either typed one or clicked No Email
  const emailResolved = skipEmail || newEmail.trim().length > 0

  const NumberPad = ({
    onDigit, onClear, onBackspace,
  }: {
    onDigit: (d: string) => void
    onClear: () => void
    onBackspace: () => void
  }) => (
    <div className='grid grid-cols-3 gap-2 sm:gap-3'>
      {["1","2","3","4","5","6","7","8","9"].map((digit) => (
        <button
          key={digit}
          onClick={() => onDigit(digit)}
          className='h-12 sm:h-14 rounded-xl bg-muted text-lg sm:text-xl font-semibold text-foreground hover:bg-muted/80 transition-colors'
        >
          {digit}
        </button>
      ))}
      <button
        onClick={onClear}
        className='h-12 sm:h-14 rounded-xl bg-destructive/10 text-lg sm:text-xl font-semibold text-destructive hover:bg-destructive/20 transition-colors'
      >
        <X className='w-4 h-4 sm:w-5 sm:h-5 mx-auto' />
      </button>
      <button
        onClick={() => onDigit("0")}
        className='h-12 sm:h-14 rounded-xl bg-muted text-lg sm:text-xl font-semibold text-foreground hover:bg-muted/80 transition-colors'
      >
        0
      </button>
      <button
        onClick={onBackspace}
        className='h-12 sm:h-14 rounded-xl bg-muted text-lg sm:text-xl font-semibold text-foreground hover:bg-muted/80 transition-colors'
      >
        ←
      </button>
    </div>
  )

  return (
    <>
      {/* ── Phone Entry Step ─────────────────────────────────────────────── */}
      {step === "phone" && (
        <div className='max-w-6xl mx-auto'>
          <div className='grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 lg:gap-8'>
            <div className='bg-card border border-border rounded-xl sm:rounded-2xl p-4 sm:p-6 lg:p-8'>
              <h2 className='text-xl sm:text-2xl font-bold text-foreground mb-2'>Customer Phone</h2>
              <p className='text-sm sm:text-base text-muted-foreground mb-4 sm:mb-6'>
                Enter mobile number to find or create profile
              </p>
              <div className='relative mb-6'>
                <Input
                  type='tel'
                  inputMode='numeric'
                  value={formatPhoneDisplay(phone)}
                  onChange={handlePhoneInputChange}
                  placeholder='024 XXX XXXX'
                  className='h-12 sm:h-14 text-xl sm:text-2xl font-semibold bg-muted border-0 rounded-xl px-3 sm:px-4 pr-10 text-foreground'
                  autoComplete='off'
                />
                <Phone className='absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-muted-foreground pointer-events-none' />
              </div>
              {formattedPhone && customerLookup === undefined && (
                <p className='text-sm text-muted-foreground' role='status'>Looking up customer...</p>
              )}
              {customerLookupError && (
                <div className='flex items-center justify-between gap-3 text-sm text-destructive' role='alert'>
                  <span>{customerLookupError}</span>
                  <Button type='button' variant='outline' size='sm' onClick={() => setLookupRetry((retry) => retry + 1)}>
                    Retry
                  </Button>
                </div>
              )}
            </div>
            <div className='bg-card border border-border rounded-xl sm:rounded-2xl p-4 sm:p-6 lg:p-8'>
              <NumberPad
                onDigit={(d) => {
                  setPhone((prev) => {
                    const next = prev + d
                    return next.length <= 10 ? next : prev
                  })
                  hasNavigatedFromPhoneRef.current = false
                }}
                onClear={() => { setPhone(""); hasNavigatedFromPhoneRef.current = false }}
                onBackspace={() => { setPhone((prev) => prev.slice(0, -1)); hasNavigatedFromPhoneRef.current = false }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── Customer Found Step ──────────────────────────────────────────── */}
      {step === "customer-found" && foundCustomer && (
        <div className='max-w-2xl mx-auto'>
          <button
            onClick={goBack}
            className='flex items-center gap-2 text-muted-foreground hover:text-foreground mb-4 sm:mb-6 text-sm sm:text-base'
          >
            <ArrowLeft className='w-4 h-4' /> Back to Phone Entry
          </button>
          <div className='bg-card border border-border rounded-xl sm:rounded-2xl p-6 sm:p-8 text-center'>
            <div className='w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-success/10 mx-auto mb-4 flex items-center justify-center'>
              <CheckCircle className='w-6 h-6 sm:w-8 sm:h-8 text-success' />
            </div>
            <h2 className='text-lg sm:text-xl font-bold text-foreground mb-2'>Customer Match Found</h2>
            <p className='text-sm sm:text-base text-muted-foreground mb-4 sm:mb-6'>
              Is this the customer you are looking for?
            </p>
            <div className='w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-primary/10 mx-auto mb-3 flex items-center justify-center'>
              <User className='w-8 h-8 sm:w-10 sm:h-10 text-primary' />
            </div>
            <h3 className='text-lg sm:text-xl font-bold text-foreground'>{foundCustomer.name}</h3>
            <p className='text-primary flex items-center justify-center gap-1.5 mb-4 text-sm sm:text-base'>
              <Phone className='w-4 h-4' /> {foundCustomer.phoneNumber || foundCustomer.phone}
            </p>
            <div className='grid grid-cols-1 gap-3 sm:gap-4 mb-4'>
              <div className='bg-muted/50 rounded-xl p-3 sm:p-4'>
                <p className='text-xs text-muted-foreground'>LAST VISIT</p>
                <p className='font-semibold text-foreground text-sm sm:text-base'>
                  {foundCustomer.lastVisit || foundCustomer.lastOrderDate
                    ? new Date(foundCustomer.lastVisit || foundCustomer.lastOrderDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                    : 'No previous visit'}
                </p>
              </div>
            </div>
            <Button onClick={handleConfirmCustomer} className='w-full h-11 sm:h-12 bg-primary text-primary-foreground rounded-xl font-semibold mb-3'>
              <Check className='w-4 h-4 mr-2' /> Confirm & Start Order
            </Button>
            <Button
              onClick={() => { setFoundCustomer(null); goToStep("register") }}
              variant='outline'
              className='w-full h-11 sm:h-12 rounded-xl'
            >
              <User className='w-4 h-4 mr-2' /> No, Register New Customer
            </Button>
          </div>
        </div>
      )}

      {/* ── Register New Customer Step ───────────────────────────────────── */}
      {step === "register" && (
        <div className='max-w-2xl mx-auto'>
          <div className='flex items-center gap-2 text-xs sm:text-sm mb-6 sm:mb-8 flex-wrap'>
            <span className='flex items-center gap-1.5 text-success'>
              <CheckCircle className='w-3 h-3 sm:w-4 sm:h-4' /> Phone Lookup
            </span>
            <span className='text-muted-foreground'>/</span>
            <span className='flex items-center gap-1.5 px-2 py-1 bg-primary/10 text-primary rounded font-medium text-xs sm:text-sm'>
              ✦ Registration
            </span>
            <span className='text-muted-foreground'>/</span>
            <span className='text-muted-foreground'>Order Details</span>
          </div>
          <div className='bg-card border border-border rounded-xl sm:rounded-2xl p-4 sm:p-6 lg:p-8'>
            <h2 className='text-xl sm:text-2xl font-bold text-foreground mb-2'>New Customer</h2>
            <p className='text-sm sm:text-base text-muted-foreground mb-4 sm:mb-6'>
              Create profile for order processing.
            </p>

            {/* Phone */}
            <div className='mb-4'>
              <label className='text-xs font-medium text-muted-foreground mb-2 block'>MOBILE NUMBER</label>
              <div className='flex items-center gap-2 px-3 sm:px-4 py-2.5 sm:py-3 bg-muted rounded-xl'>
                <Phone className='w-4 h-4 text-muted-foreground flex-shrink-0' />
                <span className='text-foreground font-medium text-sm sm:text-base truncate'>
                  {formatPhoneDisplay(phone)}
                </span>
                <span className='ml-auto text-muted-foreground flex-shrink-0'>🔒</span>
              </div>
            </div>

            {/* Name */}
            <div className='mb-4'>
              <label className='text-xs font-medium text-muted-foreground mb-2 block'>
                FULL NAME <span className='text-destructive'>*</span>
              </label>
              <div className='relative'>
                <Input
                  type='text'
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder='e.g. Jane Doe'
                  className='w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-background border-2 border-primary rounded-xl text-foreground placeholder:text-muted-foreground focus:ring-0 text-sm sm:text-base'
                />
                <Edit className='absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-primary' />
              </div>
              <p className='text-xs text-muted-foreground mt-1'>Enter the customer&apos;s first and last name.</p>
            </div>

            {/* Email */}
            <div className='mb-6 sm:mb-8'>
              <div className='flex items-center justify-between mb-2'>
                <label className='text-xs font-medium text-muted-foreground'>
                  EMAIL ADDRESS <span className='text-destructive'>*</span>
                </label>
                {!emailResolved && (
                  <span className='text-xs text-destructive font-medium'>
                    Enter email or tap &quot;No Email&quot;
                  </span>
                )}
              </div>
              <Input
                type='email'
                value={skipEmail ? phoneToPlaceholderEmail(phone) : newEmail}
                onChange={(e) => { setSkipEmail(false); setNewEmail(e.target.value); }}
                placeholder='name@example.com'
                disabled={skipEmail}
                className={`w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-muted border-2 rounded-xl text-foreground placeholder:text-muted-foreground text-sm sm:text-base disabled:opacity-70 transition-colors ${
                  skipEmail
                    ? 'border-primary/40'
                    : newEmail.trim()
                    ? 'border-success/60'
                    : 'border-destructive/40'
                }`}
              />
              <div className='flex items-center justify-between mt-2'>
                <p className='text-xs text-muted-foreground'>
                  {skipEmail
                    ? `✓ Using: ${phoneToPlaceholderEmail(phone)}`
                    : newEmail.trim()
                    ? '✓ Email entered'
                    : 'No email? Tap the button →'}
                </p>
                <button
                  type="button"
                  onClick={() => { setSkipEmail(!skipEmail); setNewEmail(""); }}
                  className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors border ${
                    skipEmail
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-muted text-muted-foreground hover:text-foreground border-border hover:border-muted-foreground"
                  }`}
                >
                  {skipEmail ? "✓ No Email" : "No Email"}
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className='flex flex-col sm:flex-row gap-3'>
              <Button type="button" onClick={goBack} variant='outline' className='flex-1 h-11 sm:h-12 rounded-xl'>
                <ArrowLeft className='w-4 h-4 mr-2' /> Back
              </Button>
              <Button
                type="button"
                onClick={handleRegisterNewCustomer}
                disabled={!newName.trim() || !emailResolved}
                className='flex-1 h-11 sm:h-12 bg-primary text-primary-foreground rounded-xl font-semibold disabled:opacity-50 disabled:pointer-events-none'
              >
                Create & Continue <ArrowRight className='w-4 h-4 ml-2' />
              </Button>
            </div>
          </div>
          <div className='flex items-center justify-center gap-2 mt-4 text-xs sm:text-sm text-muted-foreground'>
            <div className='w-2 h-2 rounded-full bg-success' />
            <span>STATUS</span>
            <span className='text-success font-medium'>● ONLINE</span>
          </div>
        </div>
      )}

      {/* ── Order Details Step ───────────────────────────────────────────── */}
      {step === "order" && (
        <div className='max-w-7xl mx-auto'>
          <button onClick={goBack} className='flex items-center gap-2 text-muted-foreground hover:text-foreground mb-4 text-sm'>
            <ArrowLeft className='w-4 h-4' /> Back
          </button>

          <div className='flex flex-col lg:flex-row gap-4 sm:gap-6'>
            <div className='flex-1 space-y-4 sm:space-y-6 min-w-0'>

              <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-0'>
                <div className='min-w-0 flex-1'>
                  <div className='flex items-center gap-2 sm:gap-3 flex-wrap'>
                    <h2 className='text-xl sm:text-2xl font-bold text-foreground truncate'>New Order #{orderId}</h2>
                    <span className='px-2 py-1 bg-warning/10 text-warning text-xs font-medium rounded whitespace-nowrap'>PENDING</span>
                  </div>
                  <p className='text-sm sm:text-base text-muted-foreground mt-1 truncate'>
                    <User className='w-3 h-3 sm:w-4 sm:h-4 inline mr-1' />
                    Customer: {foundCustomer?.name || newName}
                  </p>
                </div>
                <div className='text-left sm:text-right text-xs sm:text-sm text-muted-foreground flex-shrink-0'>
                  <p>Date</p>
                  <p className='font-medium text-foreground'>
                    {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} • {new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
              </div>

              {/* 1. Select Service */}
              <div>
                <h3 className='font-semibold text-foreground mb-3 sm:mb-4 flex items-center gap-2 text-sm sm:text-base'>
                  <span className='w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center flex-shrink-0'>1</span>
                  Select Service
                </h3>
                {dbServices.length === 0 ? (
                  <div className='text-center py-8 bg-muted/50 rounded-xl border border-border'>
                    <p className='text-sm text-muted-foreground'>No services available. Please contact admin.</p>
                  </div>
                ) : (
                  <div className='grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4'>
                    {services.map((service) => (
                      <button
                        key={service.id}
                        onClick={() => {
                          setServiceType(service.id)
                          if (!["wash_and_dry", "wash_only"].includes(service.id)) setExtraWashLoads(0)
                          if (!["wash_and_dry", "dry_only"].includes(service.id)) setExtraDryLoads(0)
                        }}
                        className={`rounded-xl overflow-hidden border-2 transition-all ${serviceType === service.id ? "border-primary ring-2 ring-primary/20" : "border-border hover:border-muted-foreground/30"}`}
                      >
                        <div className='aspect-video bg-muted relative overflow-hidden'>
                          <ServiceImageResolved
                            imageUrl={service.imageUrl}
                            code={service.id}
                            alt={service.name}
                            className="w-full h-full object-cover"
                          />
                          {serviceType === service.id && (
                            <div className='absolute top-2 right-2 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center z-10'>
                              <Check className='w-3 h-3 sm:w-4 sm:h-4' />
                            </div>
                          )}
                        </div>
                        <div className={`p-3 text-left ${serviceType === service.id ? "bg-primary text-primary-foreground" : "bg-card"}`}>
                          <p className='font-semibold text-sm sm:text-base'>{service.name}</p>
                          <p className={`text-xs sm:text-sm ${serviceType === service.id ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{service.price}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Weight */}
              <div>
                <h3 className='font-semibold text-foreground mb-3 sm:mb-4 flex items-center gap-2 text-sm sm:text-base'>
                  <span className='w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center flex-shrink-0'>2</span>
                  Weight
                </h3>
                <div className='flex items-center gap-3 sm:gap-4'>
                  <button onClick={() => setWeight(Math.max(0.5, weight - 0.5))} className='w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-muted flex items-center justify-center hover:bg-muted/80 flex-shrink-0'>
                    <Minus className='w-5 h-5 sm:w-6 sm:h-6' />
                  </button>
                  <div className='flex-1 text-center min-w-0'>
                    <Input type="number" step={0.1} min={0.5} value={weight === 0 ? "" : weight} onChange={(e) => setWeight(parseFloat(e.target.value) || 0)} className='text-4xl sm:text-5xl font-bold text-foreground text-center border-0 bg-transparent focus:ring-0' />
                    <p className='text-xs sm:text-sm text-muted-foreground'>KILOGRAMS</p>
                  </div>
                  <button onClick={() => setWeight(weight + 0.5)} className='w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 flex-shrink-0'>
                    <Plus className='w-5 h-5 sm:w-6 sm:h-6' />
                  </button>
                </div>
                <div className='flex gap-2 mt-3 sm:mt-4 justify-center flex-wrap'>
                  <button onClick={() => setWeight(weight + 1)} className='px-3 sm:px-4 py-2 bg-muted rounded-lg text-xs sm:text-sm hover:bg-muted/80'>+ 1kg</button>
                  <button onClick={() => setWeight(weight + 5)} className='px-3 sm:px-4 py-2 bg-muted rounded-lg text-xs sm:text-sm hover:bg-muted/80'>+ 5kg</button>
                  <button onClick={() => setWeight(20)} className='px-3 sm:px-4 py-2 bg-muted rounded-lg text-xs sm:text-sm hover:bg-muted/80'>Max</button>
                </div>
              </div>

              {/* 3. Item Count */}
              <div>
                <h3 className='font-semibold text-foreground mb-3 sm:mb-4 flex items-center gap-2 text-sm sm:text-base'>
                  <span className='w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-muted text-muted-foreground text-xs flex items-center justify-center flex-shrink-0'>3</span>
                  Item Count
                </h3>
                <div className='flex items-center gap-3 sm:gap-4'>
                  <button onClick={() => setItemCount(Math.max(0, itemCount - 1))} className='w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-muted flex items-center justify-center hover:bg-muted/80 flex-shrink-0'>
                    <Minus className='w-4 h-4 sm:w-5 sm:h-5' />
                  </button>
                  <div className='flex-1 text-center min-w-0'>
                    <Input type="number" min={0} step={1} value={itemCount === 0 ? "" : itemCount} onChange={(e) => setItemCount(parseInt(e.target.value) || 0)} className='text-2xl sm:text-3xl font-bold text-foreground text-center border-0 bg-transparent focus:ring-0' />
                    <p className='text-xs text-muted-foreground'>PIECES</p>
                  </div>
                  <button onClick={() => setItemCount(itemCount + 1)} className='w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-muted flex items-center justify-center hover:bg-muted/80 flex-shrink-0'>
                    <Plus className='w-4 h-4 sm:w-5 sm:h-5' />
                  </button>
                </div>
                <p className='text-xs text-muted-foreground text-center mt-2'>Use for tracking individual expensive items like comforters or jackets.</p>
              </div>

              {/* 4. Bag Card Number */}
              <div>
                <h3 className='font-semibold text-foreground mb-3 sm:mb-4 flex items-center gap-2 text-sm sm:text-base'>
                  <span className='w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center flex-shrink-0'>4</span>
                  Bag Card Number <span className='text-destructive'>*</span>
                </h3>
                <p className='text-xs sm:text-sm text-muted-foreground mb-3'>Select the physical card placed inside the laundry bag. Customer gets the matching card.</p>
                {(() => {
                  const taken = new Set(activeBagNumbers)
                  const available: string[] = []
                  let n = 1
                  while (available.length < 5) {
                    const bn = n.toString().padStart(3, "0")
                    if (!taken.has(bn)) available.push(bn)
                    n++
                  }
                  return (
                    <div className='grid grid-cols-5 gap-2'>
                      {available.map((card) => (
                        <button
                          key={card}
                          onClick={() => setBagCardNumber(card)}
                          className={`h-10 sm:h-12 rounded-xl font-bold text-base sm:text-lg transition-all ${bagCardNumber === card ? "bg-primary text-primary-foreground ring-2 ring-primary/50" : "bg-muted text-muted-foreground hover:bg-muted/80"}`}
                        >
                          #{card}
                        </button>
                      ))}
                    </div>
                  )
                })()}
                {bagCardNumber && (
                  <div className='mt-3 p-3 bg-success/10 border border-success/20 rounded-xl'>
                    <p className='text-xs sm:text-sm text-success font-medium'>✓ Card #{bagCardNumber} selected - Give matching card to customer</p>
                  </div>
                )}
              </div>

              {/* 5. Order Notes */}
              <div>
                <h3 className='font-semibold text-foreground mb-3 sm:mb-4 flex items-center gap-2 text-sm sm:text-base'>
                  <span className='w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-muted text-muted-foreground text-xs flex items-center justify-center flex-shrink-0'>5</span>
                  Order Notes
                </h3>
                <div className='flex flex-wrap gap-2 mb-3'>
                  {quickNotes.map((note) => (
                    <button
                      key={note}
                      onClick={() => toggleNote(note)}
                      className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm font-medium transition-colors ${orderNotes.includes(note) ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:bg-muted/80"}`}
                    >
                      {orderNotes.includes(note) && <Check className='w-3 h-3 sm:w-4 sm:h-4 inline mr-1' />}
                      {note}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right - Order Summary */}
            <div className='bg-card border border-border rounded-xl sm:rounded-2xl p-4 sm:p-6 w-full lg:w-80 lg:flex-shrink-0'>
              <h3 className='font-semibold text-foreground mb-4 text-sm sm:text-base'>Order Summary</h3>

              {pendingVoucher && (
                <div className='mb-4 p-3 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800'>
                  <p className='text-xs font-semibold text-green-700 dark:text-green-400'>Gift voucher {pendingVoucher}</p>
                  <p className='text-xs text-muted-foreground mt-0.5'>Applied automatically at payment. Wash and dry only.</p>
                  <button
                    type='button'
                    onClick={() => { try { sessionStorage.removeItem('washlab_pending_voucher') } catch {} setPendingVoucher(null) }}
                    className='text-xs underline text-muted-foreground mt-1'
                  >
                    Remove
                  </button>
                </div>
              )}

              {serviceType && (
                <div className='mb-4 p-3 bg-muted/50 rounded-xl border border-border'>
                  <p className='text-xs font-semibold text-muted-foreground mb-2'>EXTRA LOADS</p>
                  <div className='space-y-2'>
                    <div className='flex items-center justify-between'>
                      <div>
                        <span className='text-xs text-foreground'>Extra Wash</span>
                        {extraWashLoads > 0 && <span className='text-[10px] text-muted-foreground ml-1'>+₵{(extraWashUnitPrice * extraWashLoads).toFixed(2)}</span>}
                      </div>
                      <div className='flex items-center gap-1'>
                        <button onClick={() => setExtraWashLoads(Math.max(0, extraWashLoads - 1))} className='w-5 h-5 rounded bg-muted flex items-center justify-center text-xs font-bold hover:bg-muted/80'>−</button>
                        <span className='text-xs font-bold w-4 text-center'>{extraWashLoads}</span>
                        <button disabled={!["wash_and_dry", "wash_only"].includes(serviceType)} onClick={() => setExtraWashLoads(extraWashLoads + 1)} className='w-5 h-5 rounded bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold disabled:opacity-40'>+</button>
                      </div>
                    </div>
                    <div className='flex items-center justify-between'>
                      <div>
                        <span className='text-xs text-foreground'>Extra Dry</span>
                        {extraDryLoads > 0 && <span className='text-[10px] text-muted-foreground ml-1'>+₵{(extraDryUnitPrice * extraDryLoads).toFixed(2)}</span>}
                      </div>
                      <div className='flex items-center gap-1'>
                        <button onClick={() => setExtraDryLoads(Math.max(0, extraDryLoads - 1))} className='w-5 h-5 rounded bg-muted flex items-center justify-center text-xs font-bold hover:bg-muted/80'>−</button>
                        <span className='text-xs font-bold w-4 text-center'>{extraDryLoads}</span>
                        <button disabled={!["wash_and_dry", "dry_only"].includes(serviceType)} onClick={() => setExtraDryLoads(extraDryLoads + 1)} className='w-5 h-5 rounded bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold disabled:opacity-40'>+</button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className='space-y-3 pb-4 border-b border-border'>
                <div className='flex justify-between items-start gap-2'>
                  <span className='text-foreground text-sm sm:text-base truncate'>
                    {selectedService?.name || services.find((s) => s.id === serviceType)?.name || "No service selected"}
                  </span>
                  <span className='font-semibold text-foreground text-sm sm:text-base flex-shrink-0'>₵{(pricing?.totalPrice || 0).toFixed(2)}</span>
                </div>
                <div className='text-xs sm:text-sm text-muted-foreground pl-2'>
                  {selectedService ? (
                    <>{Math.ceil(weight / 8)} load{Math.ceil(weight / 8) !== 1 ? "s" : ""} × ₵{selectedService.basePrice.toFixed(2)}
                      {extraWashLoads > 0 && <span className='block text-primary'>+{extraWashLoads} extra wash × ₵{effectiveWashPrice.toFixed(2)}</span>}
                      {extraDryLoads > 0 && <span className='block text-primary'>+{extraDryLoads} extra dry × ₵{extraDryUnitPrice.toFixed(2)}</span>}
                    </>
                  ) : null}
                </div>
                {orderNotes.includes("Rush Service") && (
                  <div className='flex justify-between'>
                    <span className='text-foreground flex items-center gap-1 text-sm sm:text-base'>Rush Fee <Clock className='w-3 h-3 sm:w-4 sm:h-4' /></span>
                    <span className='text-foreground text-sm sm:text-base'>₵{rushFee.toFixed(2)}</span>
                  </div>
                )}
              </div>
              {rushFee > 0 && (
                <div className='py-4 border-b border-border'>
                  <div className='flex justify-between text-xs sm:text-sm'>
                    <span className='text-muted-foreground'>Service Subtotal</span>
                    <span className='text-foreground'>₵{(pricing?.subtotal || 0).toFixed(2)}</span>
                  </div>
                  <div className='flex justify-between text-xs sm:text-sm mt-1'>
                    <span className='text-muted-foreground'>Rush Fee</span>
                    <span className='text-foreground'>₵{rushFee.toFixed(2)}</span>
                  </div>
                </div>
              )}
              <div className='flex justify-between items-center py-4'>
                <span className='font-medium text-foreground text-sm sm:text-base'>Total</span>
                <span className='text-2xl sm:text-3xl font-bold text-primary'>₵{finalTotal.toFixed(2)}</span>
              </div>
              <Button
                onClick={handleProceedToPayment}
                disabled={isCreatingOrder || weight < 0.1 || !bagCardNumber.trim()}
                className='w-full h-11 sm:h-12 bg-primary text-primary-foreground rounded-xl font-semibold mb-3 text-sm sm:text-base disabled:opacity-50 disabled:pointer-events-none'
              >
                {isCreatingOrder ? "Creating Order..." : <>Proceed to Payment <ArrowRight className='w-4 h-4 ml-2' /></>}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}