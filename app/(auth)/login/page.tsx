'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api-client';
import { useStationSession } from '@/hooks/useStationSession';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/Logo';
import { Loader2, ArrowRight, Lock } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

/** Where to return after signing in again. Only paths inside the app are accepted. */
function nextPath() {
  const next = new URLSearchParams(window.location.search).get('next');
  return next?.startsWith('/washstation/') ? next : '/washstation/dashboard';
}

type LoginStep = 'branch-code' | 'branch-info' | 'station-login';

interface BranchInfo {
  id: string;
  name: string;
  code: string;
  address: string;
  city: string;
  phoneNumber: string | null;
  hasStationPin: boolean;
}

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { login, stationToken, isSessionValid, isLoading: isSessionLoading } = useStationSession();
  
  useEffect(() => {
    if (stationToken && isSessionValid && !isSessionLoading) {
      router.push(nextPath())
    }
  }, [router, stationToken, isSessionValid, isSessionLoading])

  const [step, setStep] = useState<LoginStep>("branch-code")
  const [branchCode, setBranchCode] = useState("")
  const [branchInfo, setBranchInfo] = useState<BranchInfo | null>(null)
  const [stationPin, setStationPin] = useState("")
  const [isLoggingIn, setIsLoggingIn] = useState(false)
  const [isLookingUpBranch, setIsLookingUpBranch] = useState(false)

  const deviceId = useState<string>(() => {
    if (typeof window === "undefined") {
      return `device_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    }
    let deviceId = localStorage.getItem("washstation_device_id")
    if (!deviceId) {
      deviceId = `device_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      localStorage.setItem("washstation_device_id", deviceId)
    }
    return deviceId
  })[0]

  const handleBranchCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!branchCode.trim()) {
      toast({
        title: "Branch code required",
        description: "Please enter a branch code",
        variant: "destructive",
      })
      return
    }

    try {
      setIsLookingUpBranch(true)
      const branch = await fetchApi<BranchInfo>(
        `/v1/station/branches/by-code/${encodeURIComponent(branchCode.trim().toUpperCase())}`,
      )
      setBranchInfo(branch)
      setStep("branch-info")
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unable to look up this branch";
      toast({
        title: "Invalid branch code",
        description: errorMessage,
        variant: "destructive",
      })
    } finally {
      setIsLookingUpBranch(false)
    }
  }

  const handleContinueToSignIn = async () => {
    if (!branchInfo) {
      toast({
        title: "Error",
        description: "Branch information is missing",
        variant: "destructive",
      })
      return
    }
    setStep("station-login")
  }

  const handleStationLogin = async (pin: string | null) => {
    if (!branchInfo) {
      toast({
        title: "Error",
        description: "Branch information is missing",
        variant: "destructive",
      })
      return
    }

    if (!pin || !pin.trim()) {
      toast({
        title: "Station PIN required",
        description: "Please enter the station PIN to continue",
        variant: "destructive",
      })
      return
    }

    try {
      setIsLoggingIn(true)

      const deviceInfo = JSON.stringify({
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        language: navigator.language,
      })

      const result = await login({
        branchId: branchInfo.id,
        branchCode: branchInfo.code,
        deviceId,
        stationPin: pin,
        deviceInfo,
      })

      if (result.stationToken) {
        queryClient.clear()
        toast({
          title: "Station login successful",
          description: `Welcome to ${result.branchName}`,
        })

        router.push(nextPath())
      } else {
        throw new Error("Station login failed")
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to login to station"
      toast({
        title: "Station login failed",
        description: errorMessage,
        variant: "destructive",
      })
    } finally {
      setIsLoggingIn(false)
    }
  }

  const handleStationPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleStationLogin(stationPin);
  };

  if (step === 'branch-code') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center p-4">
        <Card className="w-full max-w-md border-2 shadow-2xl">
          <CardHeader className="text-center space-y-4 pb-6">
            <div className="flex justify-center">
              <Logo className="h-8 w-auto" />
            </div>
            <div className="space-y-2">
              <CardTitle className="text-2xl font-bold">WashStation</CardTitle>
              <CardDescription className="text-base">
                Enter your branch code to begin
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <form onSubmit={handleBranchCodeSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="branchCode" className="text-sm font-medium">
                  Branch Code
                </Label>
                <Input
                  id="branchCode"
                  type="text"
                  placeholder="e.g., ACD"
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value.toUpperCase().trim())}
                  className="text-center text-lg font-semibold tracking-wider uppercase"
                  maxLength={10}
                  autoFocus
                  required
                />
              </div>

              <Button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                disabled={isLookingUpBranch || !branchCode.trim()}
              >
                {isLookingUpBranch ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  <>
                    Verify
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 text-white text-sm">
          © {new Date().getFullYear()} WashLab · Powered by Lider Technologies LTD
        </div>
      </div>
    );
  }

  if (step === 'branch-info' && branchInfo) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center p-4">
        <Card className="w-full max-w-md border-2 shadow-2xl">
          <CardHeader className="text-center space-y-4 pb-6">
            <div className="flex justify-center">
              <Logo className="h-8 w-auto" />
            </div>
            <CardTitle className="text-2xl font-bold">WashStation</CardTitle>
            <CardDescription className="text-base">
              Branch Information
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-4 p-4 bg-muted rounded-lg">
              <div>
                <Label className="text-sm font-medium text-muted-foreground">Branch Name</Label>
                <p className="text-lg font-semibold">{branchInfo.name}</p>
              </div>
              <div>
                <Label className="text-sm font-medium text-muted-foreground">Code</Label>
                <p className="text-lg font-mono font-semibold">{branchInfo.code}</p>
              </div>
              <div>
                <Label className="text-sm font-medium text-muted-foreground">Address</Label>
                <p className="text-sm">{branchInfo.address}</p>
              </div>
              <div>
                <Label className="text-sm font-medium text-muted-foreground">City</Label>
                <p className="text-sm">{branchInfo.city}</p>
              </div>
              {branchInfo.phoneNumber && (
                <div>
                  <Label className="text-sm font-medium text-muted-foreground">Phone</Label>
                  <p className="text-sm">{branchInfo.phoneNumber}</p>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setStep('branch-code');
                  setBranchInfo(null);
                }}
              >
                Back
              </Button>
              <Button
                className="flex-1 bg-blue-600 hover:bg-blue-700"
                onClick={handleContinueToSignIn}
              >
                Continue to Sign In
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (step === 'station-login' && branchInfo) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center p-4">
        <Card className="w-full max-w-md border-2 shadow-2xl">
          <CardHeader className="text-center space-y-4 pb-6">
            <div className="flex justify-center">
              <Logo className="h-8 w-auto" />
            </div>
            <CardTitle className="text-2xl font-bold">WashStation</CardTitle>
            <CardDescription className="text-base">
              Station Login Required
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-3 p-4 bg-muted rounded-lg">
              <div>
                <Label className="text-sm font-medium text-muted-foreground">Branch Name</Label>
                <p className="text-lg font-semibold">{branchInfo.name}</p>
              </div>
              <div>
                <Label className="text-sm font-medium text-muted-foreground">Code</Label>
                <p className="text-lg font-mono font-semibold">{branchInfo.code}</p>
              </div>
              <div>
                <Label className="text-sm font-medium text-muted-foreground">Address</Label>
                <p className="text-sm">{branchInfo.address}</p>
              </div>
            </div>

            <form onSubmit={handleStationPinSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="stationPin" className="text-sm font-medium">
                  Station PIN
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="stationPin"
                    type="password"
                    placeholder="Enter station PIN"
                    value={stationPin}
                    onChange={(e) => setStationPin(e.target.value)}
                    className="pl-10 text-center text-lg font-semibold tracking-wider"
                    autoFocus
                    required
                    disabled={isLoggingIn}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Enter the station PIN to access the workstation
                </p>
              </div>

              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setStep('branch-info');
                    setStationPin('');
                  }}
                  disabled={isLoggingIn}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  className="flex-1 bg-blue-600 hover:bg-blue-700"
                  disabled={isLoggingIn || !stationPin.trim()}
                >
                  {isLoggingIn ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Logging in...
                    </>
                  ) : (
                    <>
                      Login to Station
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return null;
}