const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** What an attendant should read, and do next, for each backend error code. */
const FRIENDLY_MESSAGES: Record<string, string> = {
  BAG_IN_USE: "That bag number is on another active order. Pick a different bag.",
  ORDER_ALREADY_PAID: "This order is already paid. Refresh to see the latest status.",
  ORDER_CANCELLED: "This order was cancelled, so it can't be changed or paid.",
  ORDER_CLOSED: "This order is closed and can't be changed.",
  ORDER_NOT_CHECKED_IN: "Check this order in first.",
  ORDER_PAID: "This order is paid, so it can't be edited.",
  STATUS_UNCHANGED: "The order is already at that stage. Refresh to see it.",
  INVALID_PIN: "Wrong PIN. Try again.",
  INVALID_STATION_PIN: "Wrong station PIN. Try again.",
  ATTENDANT_PIN_NOT_SET: "No PIN is set for this attendant. Ask an admin to set one.",
  STATION_PIN_NOT_SET: "This branch has no station PIN. Ask an admin to set one.",
  ATTENDANT_NOT_CLOCKED_IN: "Clock in first, then try again.",
  NOT_CLOCKED_IN: "Clock in first, then try again.",
  INSUFFICIENT_TENDER: "The amount received is less than the amount due.",
  INVALID_MOMO_NUMBER: "Enter a valid 10-digit MoMo number.",
  AMOUNT_MISMATCH: "The amount paid doesn't match. Don't charge again; tell an admin.",
  RECON_FAILED: "That send failed. Start a new one.",
  PAYMENTS_NOT_CONFIGURED: "Card and MoMo payments aren't set up yet. Take cash or tell an admin.",
  TOO_MANY_REQUESTS: "Too many tries. Wait a minute, then try again.",
  VALIDATION_ERROR: "Some details are missing or wrong. Check them and try again.",
};

const SESSION_ERROR_CODES = ["STATION_SESSION_INVALID", "STATION_TOKEN_MISSING"];
const SESSION_KEYS = ["station_token", "station_branch_id", "station_device_id", "station_session_id", "station_branch_name"];

/** Sends the attendant back to login once, remembering where they were. */
function expireSession(sentToken: string | null) {
  if (typeof window === "undefined") return;
  // A late reply from an old session must not sign out a newer one.
  if (sentToken !== window.localStorage.getItem("station_token")) return;
  const { pathname, search } = window.location;
  if (!pathname.startsWith("/washstation")) return;
  SESSION_KEYS.forEach((key) => window.localStorage.removeItem(key));
  window.location.replace(`/login?next=${encodeURIComponent(pathname + search)}`);
}

type FetchApiOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
};

export async function fetchApi<T>(path: string, options: FetchApiOptions = {}): Promise<T> {
  const { body, headers: requestHeaders, ...requestOptions } = options;
  const headers = new Headers(requestHeaders);
  const hasBody = body !== undefined && body !== null;

  if (hasBody && !(body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (typeof window !== "undefined" && !headers.has("x-station-token")) {
    const stationToken = window.localStorage.getItem("station_token");
    if (stationToken) headers.set("x-station-token", stationToken);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...requestOptions,
      headers,
      ...(hasBody
        ? { body: body instanceof FormData || typeof body === "string" ? body : JSON.stringify(body) }
        : {}),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check the internet connection and try again.", 0, "NETWORK_ERROR");
  }

  const responseText = await response.text();
  let responseBody: unknown;
  if (responseText) {
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      responseBody = responseText;
    }
  }

  if (!response.ok) {
    const errorBody =
      typeof responseBody === "object" && responseBody !== null
        ? (responseBody as { message?: unknown; code?: unknown })
        : undefined;
    const message =
      typeof errorBody?.message === "string"
        ? errorBody.message
        : typeof responseBody === "string" && responseBody
          ? responseBody
          : `Request failed with status ${response.status}`;
    const code = typeof errorBody?.code === "string" ? errorBody.code : undefined;
    if (response.status === 401 && code && SESSION_ERROR_CODES.includes(code)) {
      expireSession(headers.get("x-station-token"));
      throw new ApiError("Your session ended. Sign in again.", response.status, code);
    }
    const friendly =
      (code ? FRIENDLY_MESSAGES[code] : undefined) ??
      (response.status >= 500 ? "Something went wrong on our side. Try again in a moment." : message);
    throw new ApiError(friendly, response.status, code);
  }

  return responseBody as T;
}
