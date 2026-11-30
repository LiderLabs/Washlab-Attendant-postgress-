'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api-client';

interface ActiveAttendanceResponse {
  attendanceId: string;
  attendantId: string;
  attendantName: string;
  clockInAt: string;
}

export interface StationAttendance {
  _id: string;
  attendanceId: string;
  attendantId: string;
  clockInAt: number;
  attendant: {
    _id: string;
    name: string;
    email: string;
  };
}

export function useStationAttendance(stationToken: string | null) {
  const [attendances, setAttendances] = useState<StationAttendance[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!stationToken) {
      setAttendances([]);
      setIsLoading(false);
      setError(null);
      return;
    }

    let active = true;
    const refresh = async () => {
      try {
        const rows = await fetchApi<ActiveAttendanceResponse[]>(
          '/v1/station/attendance/active?limit=100',
        );
        if (active) {
          setAttendances(rows.map((row) => ({
            _id: row.attendanceId,
            attendanceId: row.attendanceId,
            attendantId: row.attendantId,
            clockInAt: Date.parse(row.clockInAt),
            attendant: { _id: row.attendantId, name: row.attendantName, email: '' },
          })));
          setError(null);
        }
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load attendance');
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    setIsLoading(true);
    void refresh();
    const intervalId = window.setInterval(() => { void refresh(); }, 10_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [stationToken]);

  const attendance = attendances[0] ?? null;

  return {
    attendances,
    attendance,
    isClockedIn: attendances.length > 0,
    isLoading,
    error,
  };
}
