'use client';

import { WashStationLayout } from '@/components/washstation/WashStationLayout';
import { ClockInOut } from '@/components/washstation/ClockInOut';
import { useStationSession } from '@/hooks/useStationSession';
import { LoadingSpinner } from '@/components/washstation/LoadingSpinner';

export default function ClockInPage() {
  const { isSessionValid, isLoading: sessionLoading } = useStationSession();

  if (sessionLoading || !isSessionValid) {
    return (
      <WashStationLayout title="Clock In">
        <div className="flex items-center justify-center min-h-[400px]">
          <LoadingSpinner text="Verifying session..." />
        </div>
      </WashStationLayout>
    );
  }

  return (
    <WashStationLayout title="Clock In">
      <div className="max-w-md mx-auto">
        <ClockInOut />
      </div>
    </WashStationLayout>
  );
}
