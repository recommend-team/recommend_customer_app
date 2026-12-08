import { useSyncExternalStore } from 'react';

/**
 * Whether a delivery holds one vendor's items right now.
 *
 * While Recommend's deliveries are carried by a courier that collects from one place per
 * trip, a basket from several vendors is delivered as several orders. The server says so
 * with the session (`session:get`), on every connect; until it has, nothing is claimed.
 */
let oneVendor = false;
const listeners = new Set<() => void>();

export function setOneVendorPerDelivery(value: boolean): void {
  if (value === oneVendor) return;
  oneVendor = value;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useOneVendorPerDelivery(): boolean {
  return useSyncExternalStore(subscribe, () => oneVendor);
}

/**
 * What the basket says about a delivery from several vendors, or null when nothing need be.
 * Pickup isn't mentioned: the app doesn't know whether it is offered, and the chat says so
 * at checkout when it is.
 */
export function splitDeliveryNote(
  vendorCount: number,
  oneVendorPerDelivery: boolean,
): string | null {
  if (!oneVendorPerDelivery || vendorCount < 2) return null;
  return (
    `Delivery comes from one vendor at a time. If you want it delivered, this will be ` +
    `${vendorCount} orders, one per vendor — we'll take you through each.`
  );
}
