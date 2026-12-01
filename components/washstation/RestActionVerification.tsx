"use client"

import { useEffect, useState } from "react"
import { PINInput } from "./PINInput"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { useStationSession } from "@/hooks/useStationSession"
import { fetchApi } from "@/lib/api-client"
import { toast } from "sonner"

interface ActiveAttendance {
  attendantId: string
  attendantName: string
}

interface ActionVerificationProps {
  onVerified: (attendantId: string, pin: string) => void
  onCancel: () => void
  actionType: string
  open: boolean
}

export function RestActionVerification({
  onVerified,
  onCancel,
  actionType,
  open,
}: ActionVerificationProps) {
  const { stationToken } = useStationSession()
  const [attendances, setAttendances] = useState<ActiveAttendance[]>([])
  const [selectedAttendantId, setSelectedAttendantId] = useState("")
  const [showPINInput, setShowPINInput] = useState(false)
  const [pinError, setPinError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isVerifying, setIsVerifying] = useState(false)

  useEffect(() => {
    if (!open || !stationToken) return
    let active = true
    setIsLoading(true)
    void fetchApi<ActiveAttendance[]>("/v1/station/attendance/active?limit=100")
      .then((rows) => {
        if (active) setAttendances(rows)
      })
      .catch((error: unknown) => {
        if (active) {
          setAttendances([])
          toast.error(error instanceof Error ? error.message : "Unable to load active attendants")
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [open, stationToken])

  const handlePINComplete = async (pin: string) => {
    if (!selectedAttendantId || isVerifying) return
    setIsVerifying(true)
    setPinError(null)
    try {
      const result = await fetchApi<{ success: boolean; attendant: { id: string } }>(
        "/v1/station/verify-pin",
        { method: "POST", body: { attendantId: selectedAttendantId, pin } },
      )
      if (!result.success || result.attendant.id !== selectedAttendantId) {
        throw new Error("PIN verification failed")
      }
      onVerified(selectedAttendantId, pin)
      setShowPINInput(false)
      setSelectedAttendantId("")
      setPinError(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid PIN"
      setPinError(message)
      toast.error(message)
    } finally {
      setIsVerifying(false)
    }
  }

  if (!open) return null

  const availableAttendants = Array.from(
    new Map(attendances.map((row) => [row.attendantId, row])).values(),
  )

  return (
    <div className='fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4'>
      <div className='bg-background rounded-lg p-6 max-w-md w-full space-y-4'>
        <div>
          <h3 className='text-lg font-semibold'>Verify Identity</h3>
          <p className='text-sm text-muted-foreground mt-1'>
            Please select attendant and verify identity to continue
          </p>
        </div>

        {isLoading ? (
          <p className='text-center py-8 text-muted-foreground'>Loading active attendants...</p>
        ) : availableAttendants.length > 0 ? (
          <div className='space-y-4'>
            <div className='space-y-2'>
              <Label>Select Attendant</Label>
              <Select value={selectedAttendantId} onValueChange={setSelectedAttendantId}>
                <SelectTrigger>
                  <SelectValue placeholder='Select attendant' />
                </SelectTrigger>
                <SelectContent>
                  {availableAttendants.map((attendance) => (
                    <SelectItem key={attendance.attendantId} value={attendance.attendantId}>
                      {attendance.attendantName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {!showPINInput ? (
              <div className='flex gap-2'>
                <Button
                  onClick={() => { setShowPINInput(true); setPinError(null) }}
                  disabled={!selectedAttendantId}
                  className='flex-1'
                >
                  Continue
                </Button>
                <Button variant='outline' onClick={onCancel}>Cancel</Button>
              </div>
            ) : (
              <div className='space-y-4'>
                <PINInput
                  onComplete={handlePINComplete}
                  onCancel={() => { setShowPINInput(false); setPinError(null) }}
                  title='Enter PIN'
                  description={`Enter your 4-digit PIN to ${actionType}`}
                  error={pinError || undefined}
                />
                {isVerifying && (
                  <div className='text-center text-sm text-muted-foreground'>Verifying PIN...</div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className='text-center py-8 text-muted-foreground'>
            <p>No active attendants found. Please clock in first.</p>
            <Button variant='outline' onClick={onCancel} className='mt-4'>Cancel</Button>
          </div>
        )}
      </div>
    </div>
  )
}
