"use client"

import { useState, useEffect } from "react"
import { useStationAttendance } from "@/hooks/useStationAttendance"
import { useStationSession } from "@/hooks/useStationSession"
import { fetchApi } from "@/lib/api-client"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Clock,
  LogIn,
  LogOut,
  User,
  Timer,
  Search,
  Loader2,
} from "lucide-react"
import { formatDistanceToNow } from "date-fns"
import { LoadingSpinner } from "./LoadingSpinner"
import { PINInput } from "./PINInput"
import { useStationPINClockIn } from "@/hooks/useStationPINClockIn"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

interface StationAttendant {
  id: string
  name: string
  isHomeBranch: boolean
  activeAttendance: {
    id: string
    branchId: string
    branchName: string
    clockInAt: string
  } | null
}

interface DailyReport {
  status: string
}

export function ClockInOut() {
  const { stationToken } = useStationSession()
  const { clockInWithPIN, clockOutWithPIN, isLoading: pinLoading } = useStationPINClockIn(stationToken)
  const {
    attendances,
    isLoading: attendancesLoading,
    error: attendanceError,
  } = useStationAttendance(stationToken)
  const [attendants, setAttendants] = useState<StationAttendant[] | undefined>()
  const [attendantLoadState, setAttendantLoadState] = useState<{
    token: string | null;
    error: string | null;
  }>({ token: null, error: null })
  const attendantsLoading = Boolean(stationToken) && attendantLoadState.token !== stationToken
  const attendantsError = attendantLoadState.token === stationToken ? attendantLoadState.error : null

  useEffect(() => {
    if (!stationToken) return

    let active = true
    void fetchApi<StationAttendant[]>('/v1/station/attendants?limit=100')
      .then((rows) => {
        if (active) {
          setAttendants(rows)
          setAttendantLoadState({ token: stationToken, error: null })
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setAttendants([])
          setAttendantLoadState({
            token: stationToken,
            error: error instanceof Error ? error.message : 'Unable to load attendants',
          })
        }
      })
    return () => { active = false }
  }, [stationToken])

  const [selectedAttendantId, setSelectedAttendantId] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  const [showPINClockInModal, setShowPINClockInModal] = useState(false)
  const [showPINClockOutModal, setShowPINClockOutModal] = useState(false)
  const [pinError, setPinError] = useState<string | null>(null)
  const [selectedAttendanceId, setSelectedAttendanceId] = useState<string | null>(null)
  const [showClockInForm, setShowClockInForm] = useState(false)
  const [showReportWarning, setShowReportWarning] = useState(false)
  const router = useRouter()
  const [reportSubmitted, setReportSubmitted] = useState(false)

  useEffect(() => {
    if (!stationToken) return
    let active = true
    const date = new Date().toISOString().split("T")[0]
    const params = new URLSearchParams({ date })
    void fetchApi<DailyReport | null>(`/v1/station/reports/draft?${params.toString()}`)
      .then((report) => {
        if (active) {
          setReportSubmitted(
            report?.status === "submitted" || report?.status === "submitted_with_outstanding",
          )
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setReportSubmitted(false)
          toast.error(error instanceof Error ? error.message : "Unable to check today's report")
        }
      })
    return () => { active = false }
  }, [stationToken])

  // Filter attendants by search
  const activeAttendantIds = new Set(attendances.map((attendance) => attendance.attendantId))
  const filteredAttendants = attendants?.filter(
    (att) => !activeAttendantIds.has(att.id)
      && att.name.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const handleStartClockIn = () => {
    if (!selectedAttendantId) return
    setShowPINClockInModal(true)
  }

  const handlePINClockInComplete = async (pin: string) => {
    if (!selectedAttendantId) return
    setPinError(null)
    const success = await clockInWithPIN(selectedAttendantId, pin)
    if (success) {
      setShowPINClockInModal(false)
      setSelectedAttendantId("")
      setSearchQuery("")
      setShowClockInForm(false)
    } else {
      setPinError("Clock-in failed. Check the PIN and try again.")
    }
  }

  const handleStartClockOut = async (attendanceId: string) => {
    setSelectedAttendanceId(attendanceId)
    const activeCount = attendances?.length ?? 0
    const isLastAttendant = activeCount <= 1
    if (isLastAttendant && !reportSubmitted) {
      setShowReportWarning(true)
      return
    }
    setShowPINClockOutModal(true)
  }

  const handleProceedClockOut = () => {
    setShowReportWarning(false)
    setShowPINClockOutModal(true)
  }

  const handleGoToReport = () => {
    setShowReportWarning(false)
    router.push("/washstation/reports")
  }

  const handlePINClockOutComplete = async (pin: string) => {
    if (!selectedAttendanceId) return
    setPinError(null)
    const success = await clockOutWithPIN(selectedAttendanceId, pin)
    if (success) {
      setShowPINClockOutModal(false)
      setSelectedAttendanceId(null)
    } else {
      setPinError("Clock-out failed. Check the PIN and try again.")
    }
  }

  if (attendancesLoading) {
    return (
      <Card>
        <CardContent className='flex items-center justify-center py-12'>
          <LoadingSpinner text='Loading attendance status...' />
        </CardContent>
      </Card>
    )
  }

  const loadError = attendanceError || attendantsError;

  // ── CLOCKED-IN VIEW ──────────────────────────────────────────────────────────
  if (!showClockInForm && attendances && attendances.length > 0) {
    return (
      <>
        <Card className='border-green-500'>
          <CardHeader>
            <div className='flex items-center justify-between'>
              <div>
                <CardTitle className='flex items-center gap-2'>
                  <Clock className='w-5 h-5 text-green-500' />
                  Clocked In
                </CardTitle>
                <CardDescription className='mt-1'>
                  {attendances.length === 1
                    ? `${attendances[0].attendant?.name} is clocked in`
                    : `${attendances.length} attendants are clocked in`}
                </CardDescription>
              </div>
              <Badge variant='default' className='bg-green-500'>
                Active
              </Badge>
            </div>
          </CardHeader>
          <CardContent className='space-y-4'>
            {attendances.map((attendance) => {
              const timeAgo = formatDistanceToNow(
                new Date(attendance.clockInAt),
                { addSuffix: false }
              )
              return (
                <div key={attendance._id} className='p-4 border rounded-lg space-y-3'>
                  <div className='flex items-center justify-between'>
                    <div className='space-y-1'>
                      <div className='flex items-center gap-2'>
                        <User className='w-4 h-4 text-muted-foreground' />
                        <span className='font-medium'>
                          {attendance.attendant?.name || "Unknown"}
                        </span>
                      </div>
                      <div className='flex items-center gap-2 text-sm text-muted-foreground'>
                        <Timer className='w-4 h-4' />
                        <span>Clocked in {timeAgo} ago</span>
                      </div>
                    </div>
                    <Button
                      onClick={() => handleStartClockOut(attendance.attendanceId)}
                      disabled={pinLoading}
                      variant='destructive'
                      size='sm'
                    >
                      <LogOut className='w-4 h-4 mr-2' />
                      Clock Out
                    </Button>
                  </div>
                </div>
              )
            })}

            <div className='pt-4 border-t'>
              <Button
                onClick={() => {
                  setShowClockInForm(true)
                  setSelectedAttendantId("")
                  setSearchQuery("")
                }}
                variant='outline'
                className='w-full'
              >
                <LogIn className='w-4 h-4 mr-2' />
                Clock In Another Attendant
              </Button>
            </div>
          </CardContent>
        </Card>

        {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}

        {/* PIN Clock Out Modal */}
        <Dialog open={showPINClockOutModal} onOpenChange={setShowPINClockOutModal}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Clock Out</DialogTitle>
            </DialogHeader>
            <PINInput
              onComplete={handlePINClockOutComplete}
              onCancel={() => { setShowPINClockOutModal(false); setPinError(null) }}
              title="Enter your PIN"
              description="Enter your 4-digit PIN to clock out"
              error={pinError || undefined}
            />
          </DialogContent>
        </Dialog>

        {/* Report Warning Dialog */}
        <Dialog open={showReportWarning} onOpenChange={setShowReportWarning}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Daily Report Not Submitted</DialogTitle>
              <DialogDescription>
                You are the last attendant clocking out and the daily report has not been submitted yet. Would you like to submit it before clocking out?
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex flex-col gap-2 sm:flex-col">
              <Button onClick={handleGoToReport} className="w-full">Go to Report</Button>
              <Button variant="outline" onClick={handleProceedClockOut} className="w-full">Clock Out Anyway</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    )
  }

  // ── CLOCK-IN FORM ─────────────────────────────────────────────────────────────
  return (
    <>
      <Card>
        <CardHeader>
          <div className='flex items-center justify-between'>
            <div>
              <CardTitle className='flex items-center gap-2'>
                <LogIn className='w-5 h-5' />
                Clock In
              </CardTitle>
              <CardDescription>
                Please select an attendant and verify identity to clock in
              </CardDescription>
            </div>
            {attendances && attendances.length > 0 && (
              <Button
                onClick={() => setShowClockInForm(false)}
                variant='ghost'
                size='sm'
              >
                Cancel
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className='space-y-4'>
          {attendantsLoading ? (
            <div className="flex justify-center py-8"><LoadingSpinner text="Loading attendants..." /></div>
          ) : attendants && filteredAttendants && filteredAttendants.length > 0 ? (
            <>
              <div className='space-y-2'>
                <Label>Select Attendant</Label>
                <div className='relative'>
                  <Search className='absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground' />
                  <Input
                    placeholder='Search by name...'
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className='pl-9'
                  />
                </div>
                <Select
                  value={selectedAttendantId}
                  onValueChange={setSelectedAttendantId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder='Select attendant' />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredAttendants.map((attendant) => (
                      <SelectItem key={attendant.id} value={attendant.id}>
                        {attendant.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Button
                onClick={handleStartClockIn}
                disabled={!selectedAttendantId || pinLoading}
                className='w-full'
                size='lg'
              >
                {pinLoading ? (
                  <>
                    <Loader2 className='w-4 h-4 mr-2 animate-spin' />
                    Starting...
                  </>
                ) : (
                  <>
                    <LogIn className='w-4 h-4 mr-2' />
                    Clock In
                  </>
                )}
              </Button>
            </>
          ) : (
            <div className='text-center py-8 text-muted-foreground'>
              <p>No attendants available for this branch</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* PIN Clock In Modal */}
      {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
      <Dialog open={showPINClockInModal} onOpenChange={setShowPINClockInModal}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Clock In</DialogTitle>
          </DialogHeader>
          <PINInput
            onComplete={handlePINClockInComplete}
            onCancel={() => { setShowPINClockInModal(false); setPinError(null) }}
            title="Enter your PIN"
            description="Enter your 4-digit PIN to clock in"
            error={pinError || undefined}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}