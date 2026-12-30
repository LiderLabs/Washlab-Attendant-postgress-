'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api-client';

/** Shared by the header and the notifications page, so it is only fetched once. */
export function useUnreadCount(stationToken: string | null) {
  return useQuery({
    queryKey: ['unread-count', stationToken],
    queryFn: () => fetchApi<{ unreadCount: number }>('/v1/station/notifications/unread-count'),
    enabled: !!stationToken,
    refetchInterval: 10_000,
  });
}
