'use client';

import { useQuery } from '@tanstack/react-query';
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
  const query = useQuery({
    queryKey: ['active-attendance', stationToken],
    enabled: !!stationToken,
    refetchInterval: 10_000,
    queryFn: async (): Promise<StationAttendance[]> => {
      const rows = await fetchApi<ActiveAttendanceResponse[]>('/v1/station/attendance/active?limit=100');
      return rows.map((row) => ({
        _id: row.attendanceId,
        attendanceId: row.attendanceId,
        attendantId: row.attendantId,
        clockInAt: Date.parse(row.clockInAt),
        attendant: { _id: row.attendantId, name: row.attendantName, email: '' },
      }));
    },
  });
  const attendances = query.data ?? [];
  const isLoading = !!stationToken && query.isPending;
  const error = query.error?.message ?? null;

  const attendance = attendances[0] ?? null;

  return {
    attendances,
    attendance,
    isClockedIn: attendances.length > 0,
    isLoading,
    error,
  };
}
