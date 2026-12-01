'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api-client';

export interface StationCustomer {
  _id: string;
  name: string;
  phoneNumber: string;
  email?: string;
  orderCount: number;
  completedOrderCount: number;
}

interface ApiCustomer {
  id: string;
  name: string;
  phoneNumber: string;
  email: string | null;
  orderCount: number;
  completedOrderCount: number;
}

interface CustomerSearchState {
  key: string;
  customers: StationCustomer[];
  error: string | null;
}

function normaliseQuery(query: string): string {
  const digits = query.replace(/\D/g, '');
  if (digits.length >= 9) {
    if (digits.startsWith('233')) return `+233${digits.slice(3)}`;
    if (digits.startsWith('0')) return `+233${digits.slice(1)}`;
    return `+233${digits}`;
  }
  return query.trim();
}

export function useStationCustomers(stationToken: string | null) {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchState, setSearchState] = useState<CustomerSearchState | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(searchQuery), 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const query = normaliseQuery(debouncedQuery);
  const requestKey = stationToken && query.length >= 2 ? `${stationToken}:${query}` : null;

  useEffect(() => {
    if (!requestKey || !query) return;
    let active = true;
    const params = new URLSearchParams({ q: query, limit: '20' });
    void fetchApi<ApiCustomer[]>(`/v1/station/customers/search?${params.toString()}`)
      .then((rows) => {
        if (active) {
          setSearchState({
            key: requestKey,
            customers: rows.map((customer) => ({
              _id: customer.id,
              name: customer.name,
              phoneNumber: customer.phoneNumber,
              email: customer.email ?? undefined,
              orderCount: customer.orderCount,
              completedOrderCount: customer.completedOrderCount,
            })),
            error: null,
          });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setSearchState({
            key: requestKey,
            customers: [],
            error: error instanceof Error ? error.message : 'Unable to search customers',
          });
        }
      });
    return () => { active = false; };
  }, [query, requestKey]);

  const currentState = requestKey && searchState?.key === requestKey ? searchState : null;
  return {
    customers: currentState?.customers ?? [],
    searchQuery,
    setSearchQuery,
    isLoading: requestKey !== null && currentState === null,
    error: currentState?.error ?? null,
  };
}
