import { useCallback, useEffect, useMemo, useState } from 'react';
import { chatClient } from '../lib/socket';
import { useAccount } from './useAccount';
import type { BuyerOrder, OrderStatus } from '../lib/contract';

export interface UseOrders {
  orders: BuyerOrder[];
  /** True until the first reply arrives, so an empty list is not shown prematurely. */
  loading: boolean;
  /** Set when the request went unanswered — see `TIMEOUT_MS`. */
  failed: boolean;
  refresh: () => void;
  complete: (reference: string) => void;
  /** Cancel the whole order. Only offered while `canCancel`. */
  cancel: (reference: string) => void;
  /** The order being cancelled, until the server answers. */
  cancelling: string | null;
  /** Why the last cancel did not go through, worded for the buyer. */
  cancelError: { reference: string; message: string } | null;
  /** Paid and not yet finished — what the Orders tab counts. */
  inProgress: number;
  /** An order is new or has moved on since the buyer last looked. */
  hasNews: boolean;
}

const TIMEOUT_MS = 8000;

/** Paid, and still somewhere between the vendor and the buyer. */
const IN_PROGRESS: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  'PAID',
  'PROCESSING',
  'READY',
  'DISPATCHED',
]);

/** Each order's status as the buyer last saw it, so news survives a reload. */
const SEEN_KEY = 'recommend:orders-seen';
type Seen = Record<string, OrderStatus>;

function loadSeen(): Seen | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw ? (JSON.parse(raw) as Seen) : null;
  } catch {
    return null;
  }
}

function saveSeen(seen: Seen): void {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {
    // Private mode: news is then only tracked until the page closes.
  }
}

/**
 * The buyer's orders. Kept fresh in the background — on connect, and whenever order news
 * arrives in the chat — so the Orders tab can say there is something to look at before
 * it is opened. `active` is the sheet being open: only then is a slow reply an error.
 */
export function useOrders(active: boolean, connected: boolean): UseOrders {
  const [orders, setOrders] = useState<BuyerOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  // Null until the first list arrives on a device that has never looked.
  const [seen, setSeen] = useState<Seen | null>(loadSeen);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [cancelError, setCancelError] =
    useState<UseOrders['cancelError']>(null);

  useEffect(() => {
    chatClient.setOrdersHandler((next) => {
      setOrders(next);
      setLoading(false);
      setFailed(false);
      setCancelling(null);
    });
    return () => chatClient.setOrdersHandler(undefined);
  }, []);

  useEffect(() => {
    chatClient.setCancelErrorHandler((message) => {
      setCancelling((reference) => {
        if (reference) setCancelError({ reference, message });
        return null;
      });
      // A vendor may have tapped Ready since the list was sent: show it as it is now.
      chatClient.requestOrders();
    });
    return () => chatClient.setCancelErrorHandler(undefined);
  }, []);

  // No answer at all: say so, rather than leave "Cancelling…" up for ever.
  useEffect(() => {
    if (!cancelling) return;
    const timer = setTimeout(() => {
      setCancelling((reference) => {
        if (reference) {
          setCancelError({
            reference,
            message: "We couldn't cancel that just now. Please try again.",
          });
        }
        return null;
      });
    }, TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [cancelling]);

  // Quietly, without the loading state the open sheet shows. Signing in or out swaps
  // whose orders these are.
  const { email } = useAccount();
  useEffect(() => {
    if (connected) chatClient.requestOrders();
  }, [connected, email]);

  useEffect(
    () =>
      chatClient.onLiveMessage((message) => {
        if (message.alert) chatClient.requestOrders();
      }),
    [],
  );

  // While something is on its way, look again every minute: not every change sends an
  // alert (an admin marking it delivered does not), and the delivery timer should close
  // when the order does.
  const underWay = orders.some((order) => IN_PROGRESS.has(order.status));
  useEffect(() => {
    if (!connected || !underWay) return;
    const timer = setInterval(() => chatClient.requestOrders(), 60_000);
    return () => clearInterval(timer);
  }, [connected, underWay]);

  const request = useCallback(() => {
    setLoading(true);
    setFailed(false);
    chatClient.requestOrders();
  }, []);

  useEffect(() => {
    if (!active) return;
    request();

    const timer = setTimeout(() => {
      // The handler clears `loading`; if it is still set, nothing answered.
      setLoading((stillWaiting) => {
        if (stillWaiting) setFailed(true);
        return false;
      });
    }, TIMEOUT_MS);

    return () => clearTimeout(timer);
  }, [active, request]);

  // Looking at the sheet is seeing what is in it.
  useEffect(() => {
    if (!active || orders.length === 0) return;
    const next = Object.fromEntries(
      orders.map((order) => [order.reference, order.status]),
    );
    setSeen(next);
    saveSeen(next);
  }, [active, orders]);

  const complete = useCallback((reference: string) => {
    chatClient.completeOrder(reference);
  }, []);

  const cancel = useCallback((reference: string) => {
    setCancelError(null);
    setCancelling(reference);
    chatClient.cancelOrder(reference);
  }, []);

  const { inProgress, hasNews } = useMemo(() => {
    const live = orders.filter((order) => IN_PROGRESS.has(order.status));
    return {
      inProgress: live.length,
      // A device that has never opened Orders has not seen any of them.
      hasNews: live.some((order) => seen?.[order.reference] !== order.status),
    };
  }, [orders, seen]);

  return {
    orders,
    loading,
    failed,
    refresh: request,
    complete,
    cancel,
    cancelling,
    cancelError,
    inProgress,
    hasNews: hasNews && !active,
  };
}
