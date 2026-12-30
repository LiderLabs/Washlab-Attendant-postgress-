'use client';

import { useState, useEffect } from 'react';
import { useTheme } from 'next-themes';
import { useStationSession } from "@/hooks/useStationSession"
import { fetchApi } from "@/lib/api-client"
import { Switch } from "@/components/ui/switch"
import { Moon, Sun, HardDrive, Clock } from "lucide-react"
import { toast } from "sonner"
import { formatDistanceToNow } from "date-fns"

export function SettingsContent() {
  const { resolvedTheme, setTheme } = useTheme()
  const { stationToken, sessionData } = useStationSession()

  const [stationInfo, setStationInfo] = useState<{
    branchId: string
    branchName: string
    terminalId: string | null
    deviceId: string
    loggedInAt: string
  } | null>(null)

  useEffect(() => {
    if (!stationToken) return
    let active = true
    fetchApi<NonNullable<typeof stationInfo>>("/v1/station/info")
      .then((info) => { if (active) setStationInfo(info) })
      .catch((error: unknown) => console.error("Unable to load station settings:", error))
    return () => { active = false }
  }, [stationToken])

  const darkMode = resolvedTheme === "dark"
  const toggleDarkMode = (checked: boolean) => {
    setTheme(checked ? "dark" : "light")
    toast.success(`Switched to ${checked ? "dark" : "light"} mode`)
  }

  return (
    <div className='max-w-3xl space-y-6'>
      {/* System Settings */}
      <div className='bg-card border border-border rounded-xl p-6 shadow-sm'>
        <h2 className='text-lg font-semibold text-foreground mb-4'>
          Appearance
        </h2>

        <div className='space-y-4'>
          {/* Dark Mode */}
          <div className='flex items-center justify-between py-3'>
            <div className='flex items-center gap-3'>
              {darkMode ? (
                <Moon className='w-5 h-5 text-muted-foreground' />
              ) : (
                <Sun className='w-5 h-5 text-muted-foreground' />
              )}
              <div>
                <p className='font-medium text-foreground'>Dark Mode</p>
                <p className='text-sm text-muted-foreground'>
                  Switch between light and dark theme
                </p>
              </div>
            </div>
            <Switch checked={darkMode} onCheckedChange={toggleDarkMode} />
          </div>

        </div>
      </div>

      {/* System Info */}
      <div className='bg-card border border-border rounded-xl p-6 shadow-sm'>
        <h2 className='text-lg font-semibold text-foreground mb-4 flex items-center gap-2'>
          <HardDrive className='w-5 h-5' />
          System Information
        </h2>
        <div className='space-y-3 text-sm'>
          <div className='flex justify-between items-center py-2 border-b border-border'>
            <span className='text-muted-foreground'>Branch Name</span>
            <span className='text-foreground font-medium'>
              {sessionData?.branchName || stationInfo?.branchName || "Loading..."}
            </span>
          </div>
          <div className='flex justify-between items-center py-2 border-b border-border'>
            <span className='text-muted-foreground'>Terminal ID</span>
            <span className='text-foreground font-medium'>
              {sessionData?.terminalId || stationInfo?.terminalId || stationInfo?.deviceId || "N/A"}
            </span>
          </div>
          <div className='flex justify-between items-center py-2'>
            <span className='text-muted-foreground flex items-center gap-2'>
              <Clock className='w-4 h-4' />
              Last Login
            </span>
            <span className='text-foreground font-medium'>
              {stationInfo?.loggedInAt
                ? formatDistanceToNow(new Date(stationInfo.loggedInAt), {
                    addSuffix: true,
                  })
                : "N/A"}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
