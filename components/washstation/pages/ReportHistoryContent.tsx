"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Clock, ChevronRight, AlertCircle, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useStationSession } from "@/hooks/useStationSession"
import { fetchApi } from "@/lib/api-client"

interface DailyReportSummary {
  id: string
  date: string
  status: "draft" | "submitted" | "submitted_with_outstanding"
  attendantsOnShift: string[]
  totalRevenuePesewas: number
}

export function ReportHistoryContent() {
  const router = useRouter()
  const { stationToken } = useStationSession()
  const [dateFilter, setDateFilter] = useState("")
  const [reports, setReports] = useState<DailyReportSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    if (!stationToken) return
    let active = true
    const timer = window.setTimeout(() => {
      setIsLoading(true)
      const params = new URLSearchParams({ limit: "60" })
      if (dateFilter) {
        params.set("startDate", dateFilter)
        params.set("endDate", dateFilter)
      }

      fetchApi<DailyReportSummary[]>(`/v1/station/reports?${params.toString()}`)
        .then((result) => {
          if (!active) return
          setReports(result)
          setLoadError(null)
        })
        .catch((error: unknown) => {
          if (active) setLoadError(error instanceof Error ? error.message : "Unable to load report history")
        })
        .finally(() => {
          if (active) setIsLoading(false)
        })
    }, 0)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [stationToken, dateFilter])

  const unsubmittedCount = reports.filter((report) => report.status === "draft").length

  return (
    <section className="mx-auto mt-8 max-w-2xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Recent Reports</h2>
          <p className="text-sm text-muted-foreground">Review submitted reports or open a draft to complete it.</p>
        </div>
        <Input
          aria-label="Filter reports by date"
          type="date"
          value={dateFilter}
          onChange={(event) => setDateFilter(event.target.value)}
          className="w-auto"
        />
      </div>

      {unsubmittedCount > 0 && (
        <p className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {unsubmittedCount} draft report{unsubmittedCount === 1 ? "" : "s"} need submission.
        </p>
      )}
      {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
      {isLoading ? (
        <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin" /></div>
      ) : reports.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No reports found{dateFilter ? " for this date" : ""}.</p>
      ) : (
        <div className="space-y-2">
          {reports.map((report) => (
            <button
              key={report.id}
              type="button"
              onClick={() => router.push(`/washstation/report?date=${encodeURIComponent(report.date)}`)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border bg-card p-3 text-left transition-colors hover:bg-muted/50"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block font-medium">{new Date(`${report.date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
                  <span className="block truncate text-xs text-muted-foreground">{report.attendantsOnShift.join(", ") || "—"}</span>
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="text-right">
                  <span className="block font-semibold">₵{(report.totalRevenuePesewas / 100).toFixed(2)}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    report.status === "submitted_with_outstanding"
                      ? "bg-orange-100 text-orange-700"
                      : report.status === "submitted"
                        ? "bg-green-100 text-green-700"
                        : "bg-amber-100 text-amber-700"
                  }`}>
                    {report.status === "submitted_with_outstanding"
                      ? "Outstanding"
                      : report.status === "submitted"
                        ? "Submitted"
                        : "Draft"}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </span>
            </button>
          ))}
        </div>
      )}

      <Button variant="outline" onClick={() => router.push("/washstation/report")}>
        Open today&apos;s EOD report
      </Button>
    </section>
  )
}
