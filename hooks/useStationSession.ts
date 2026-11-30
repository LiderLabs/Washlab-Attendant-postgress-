'use client';

import { useState, useEffect, useCallback } from "react";
import { ApiError, fetchApi } from "@/lib/api-client";

export interface StationSession {
  valid: boolean;
  branchId?: string;
  branchName?: string;
  branchCode?: string;
  branchActive?: boolean;
  reason?: string;
  terminalId?: string;
  deviceId?: string;
  sessionId?: string;
  expiresAt?: string;
}

interface StationSessionResponse {
  sessionId: string;
  branchId: string;
  branchName: string;
  deviceId: string;
  expiresAt: string;
}

interface StationLoginResponse {
  stationToken: string;
  sessionId: string;
  branchId: string;
  branchName: string;
  expiresAt: string;
}

interface StationLoginInput {
  branchId: string;
  branchCode: string;
  deviceId: string;
  stationPin: string;
  deviceInfo?: string;
}

/**
 * Hook to manage station session
 * Handles station token validation and session state
 */
export function useStationSession() {
  const [stationToken, setStationToken] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [sessionData, setSessionData] = useState<StationSession | null | undefined>(undefined);
  const [sessionError, setSessionError] = useState<Error | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    setStationToken(window.localStorage.getItem('station_token'));
    setIsInitialized(true);
  }, []);

  const isSessionValid = sessionData?.valid === true;
  const isLoading = !isInitialized || (stationToken && sessionData === undefined);

  const clearSession = useCallback(() => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("station_token");
      window.localStorage.removeItem("station_branch_id");
      window.localStorage.removeItem("station_device_id");
      window.localStorage.removeItem("station_session_id");
      window.localStorage.removeItem("station_branch_name");
    }
    setStationToken(null);
    setSessionData(null);
    setSessionError(null);
  }, []);

  const verifySession = useCallback(async () => {
    if (!stationToken) {
      setSessionData(null);
      setSessionError(null);
      return null;
    }

    setSessionData(undefined);
    setSessionError(null);
    try {
      const result = await fetchApi<StationSessionResponse>("/v1/station/session");
      const verifiedSession: StationSession = { ...result, valid: true };
      setSessionData(verifiedSession);
      window.localStorage.setItem("station_branch_id", result.branchId);
      window.localStorage.setItem("station_device_id", result.deviceId);
      window.localStorage.setItem("station_session_id", result.sessionId);
      window.localStorage.setItem("station_branch_name", result.branchName);
      return verifiedSession;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        clearSession();
        return null;
      }
      const verificationError = error instanceof Error ? error : new Error("Unable to verify station session");
      setSessionData(null);
      setSessionError(verificationError);
      throw verificationError;
    }
  }, [stationToken, clearSession]);

  useEffect(() => {
    if (!isInitialized) return;
    if (!stationToken) {
      setSessionData(null);
      return;
    }

    let active = true;
    void verifySession().catch((error: unknown) => {
      if (active) {
        setSessionError(error instanceof Error ? error : new Error("Unable to verify station session"));
      }
    });
    return () => {
      active = false;
    };
  }, [isInitialized, stationToken, verifySession]);

  const login = useCallback(async (input: StationLoginInput) => {
    const result = await fetchApi<StationLoginResponse>("/v1/station/login", {
      method: "POST",
      body: {
        branchId: input.branchId,
        deviceId: input.deviceId,
        stationPin: input.stationPin,
        deviceInfo: input.deviceInfo,
      },
    });

    window.localStorage.setItem("station_token", result.stationToken);
    window.localStorage.setItem("station_branch_id", result.branchId);
    window.localStorage.setItem("station_device_id", input.deviceId);
    window.localStorage.setItem("station_session_id", result.sessionId);
    window.localStorage.setItem("station_branch_name", result.branchName);
    setStationToken(result.stationToken);
    setSessionData({
      valid: true,
      branchId: result.branchId,
      branchName: result.branchName,
      branchCode: input.branchCode,
      deviceId: input.deviceId,
      sessionId: result.sessionId,
      expiresAt: result.expiresAt,
    });
    setSessionError(null);
    setIsInitialized(true);
    return result;
  }, []);

  return {
    stationToken,
    sessionData,
    isSessionValid,
    isLoading,
    isInitialized,
    sessionError,
    login,
    verifySession,
    clearSession,
  };
}
