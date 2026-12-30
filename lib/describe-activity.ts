/** Turns an audit log entry into a sentence an attendant can read. */
export function describeActivity(action: string, changes: unknown, knownOrderNumber?: string): string {
  const c = (changes ?? {}) as Record<string, unknown>;
  const number = typeof c.orderNumber === "string" ? c.orderNumber : knownOrderNumber;
  const order = number ? `order ${number}` : "an order";
  const money = (value: unknown) => (value === undefined ? "" : `₵${(Number(value) / 100).toFixed(2)}`);
  const words = (value: unknown) => String(value ?? "").replace(/_/g, " ");

  switch (action) {
    case "order.walk_in_created": return `Created walk-in ${order}`;
    case "order.checked_in": return `Checked in ${order}`;
    case "order.updated": return `Edited ${order}`;
    case "order.status.updated": return `Moved ${order} from ${words(c.from)} to ${words(c.to)}`;
    case "order.cancelled": return `Cancelled ${order}${c.reason ? `: ${c.reason}` : ""}`;
    case "order.payment_recorded": {
      const how = c.method === "cash" ? "cash" : "Mobile Money";
      return c.status === "pending"
        ? `Started a ${money(c.amountPesewas)} ${how} payment for ${order}`
        : `Took ${money(c.amountPesewas)} ${how} for ${order}`;
    }
    case "attendance.clock_in": return "Clocked in";
    case "attendance.clock_out": return "Clocked out";
    case "station.logged_in": return "Station signed in";
    case "station.logged_out": return "Station signed out";
    case "cash.deduction_added": return `Recorded ${money(c.amountPesewas)} cash used${c.reason ? ` for ${c.reason}` : ""}`;
    case "cash.recon_initiated": return "Started a cash reconciliation";
    case "cash.recon_completed": return "Completed a cash reconciliation";
    case "cash.recon_amount_mismatch": return "Cash reconciliation amount did not match";
    case "customer.created_at_station": return "Added a new customer";
    default: {
      const text = words(action.replace(/\./g, " "));
      return text.charAt(0).toUpperCase() + text.slice(1);
    }
  }
}
