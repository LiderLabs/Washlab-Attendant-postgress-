'use client';

import { useState } from 'react';
import { fetchApi } from '@/lib/api-client';
import { useToast } from '@/hooks/use-toast';

interface AttendanceResult {
  success: boolean;
  attendant: { name: string };
  attendanceId: string;
}

export function useStationPINClockIn(stationToken: string | null) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const clockInWithPIN = async (attendantId: string, pin: string) => {
    if (!stationToken) {
      toast({
        title: 'Clock In Failed',
        description: 'Station session is unavailable. Please sign in again.',
        variant: 'destructive',
      });
      return false;
    }

    setIsLoading(true);
    try {
      const result = await fetchApi<AttendanceResult>(
        '/v1/station/attendance/clock-in',
        { method: 'POST', body: { attendantId, pin } },
      );
      toast({ title: 'Clocked In', description: `Welcome, ${result.attendant.name}!` });
      return true;
    } catch (error) {
      toast({
        title: 'Clock In Failed',
        description: error instanceof Error ? error.message : 'Unable to clock in',
        variant: 'destructive',
      });
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const clockOutWithPIN = async (attendanceId: string, pin: string) => {
    if (!stationToken) {
      toast({
        title: 'Clock Out Failed',
        description: 'Station session is unavailable. Please sign in again.',
        variant: 'destructive',
      });
      return false;
    }

    setIsLoading(true);
    try {
      const result = await fetchApi<AttendanceResult>(
        '/v1/station/attendance/clock-out',
        { method: 'POST', body: { attendanceId, pin } },
      );
      toast({ title: 'Clocked Out', description: `Goodbye, ${result.attendant.name}!` });
      return true;
    } catch (error) {
      toast({
        title: 'Clock Out Failed',
        description: error instanceof Error ? error.message : 'Unable to clock out',
        variant: 'destructive',
      });
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  return { isLoading, clockInWithPIN, clockOutWithPIN };
}
