"use client"

import { useState } from "react"
import { AlertCircle, CheckCircle2, Loader2, Lock } from "lucide-react"
import { fetchApi } from "@/lib/api-client"
import { toast } from "@/hooks/use-toast"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card } from "@/components/ui/card"
import { PINInput } from "@/components/washstation/PINInput"

interface EnrollmentFlowProps {
  token: string
  onSuccess: () => void
}

export function EnrollmentFlow({ token, onSuccess }: EnrollmentFlowProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [complete, setComplete] = useState(false)

  const handlePINComplete = async (pin: string) => {
    if (isSubmitting) return
    setIsSubmitting(true)
    setError(null)
    try {
      await fetchApi<{ success: true; attendantId: string }>("/v1/station/enrollment/complete", {
        method: "POST",
        body: { token, pin },
      })
      setComplete(true)
      toast({ title: "Enrollment Successful", description: "Your PIN has been set up." })
      window.setTimeout(onSuccess, 1500)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to complete enrollment"
      setError(message)
      toast({ title: "PIN Setup Failed", description: message, variant: "destructive" })
    } finally {
      setIsSubmitting(false)
    }
  }

  if (complete) {
    return (
      <Card className="p-8 text-center space-y-4">
        <CheckCircle2 className="h-16 w-16 mx-auto text-green-500" />
        <h3 className="text-2xl font-bold">Enrollment Complete!</h3>
        <p className="text-muted-foreground">Redirecting to login...</p>
      </Card>
    )
  }

  return (
    <Card className="p-6 space-y-6">
      <div className="text-center space-y-2">
        <Lock className="h-10 w-10 mx-auto text-primary" />
        <h3 className="text-xl font-semibold">Set Up Your PIN</h3>
        <p className="text-sm text-muted-foreground">Create a 4-digit PIN for secure actions.</p>
      </div>
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {isSubmitting ? (
        <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Setting up your PIN...
        </div>
      ) : (
        <PINInput
          onComplete={handlePINComplete}
          title="Create PIN"
          description="Enter a 4-digit PIN for secure actions."
          error={error || undefined}
        />
      )}
    </Card>
  )
}
