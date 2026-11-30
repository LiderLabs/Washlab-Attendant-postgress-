'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useStationSession } from '@/hooks/useStationSession';
import { InactiveBranchScreen } from '@/components/washstation/InactiveBranchScreen';
import { Loader2 } from 'lucide-react';

export default function WashStationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { stationToken, sessionData, isLoading, sessionError } = useStationSession();

  useEffect(() => {
    if (!isLoading && !stationToken) router.replace('/login');
  }, [isLoading, stationToken, router]);

  // Show loading while checking session
  if (isLoading || !stationToken) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center">
        <div className="text-center text-white">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
          <p>{!stationToken ? 'Redirecting to login...' : 'Verifying session...'}</p>
        </div>
      </div>
    );
  }

  if (sessionError) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center">
        <div className="text-center text-white">
          <p>Unable to verify your station session. Check your connection and reload.</p>
        </div>
      </div>
    );
  }

  if (!sessionData?.valid) {
    return null;
  }

  if (sessionData.branchActive === false) {
    return (
      <InactiveBranchScreen
        branchName={sessionData.branchName}
        onRefresh={() => window.location.reload()}
      />
    );
  }

  // Everything is valid, render children (dashboard pages)
  // Note: Clock-in check is handled per-page or via a higher-level guard
  return <>{children}</>;
}
