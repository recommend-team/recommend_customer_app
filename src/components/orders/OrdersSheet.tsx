import { useState } from 'react';
import type { UseOrders } from '../../hooks/useOrders';
import { formatNaira } from '../../lib/cart/cart';
import { Sheet } from '../ui/Sheet';
import type { BuyerOrder, OrderStatus } from '../../lib/contract';

/**
 * Everything this device has bought.
 */
export function OrdersSheet({
  open,
  onClose,
  orders: {
    orders,
    loading,
    failed,
    refresh,
    complete,
    cancel,
    cancelling,
    cancelError,
  },
  onAskTeam,
}: {
  open: boolean;
  onClose: () => void;
  /** Owned by the chat screen, so the Orders tab can count them while this is shut. */
  orders: UseOrders;
  /** Too late to cancel: take the buyer to a person, in the chat. */
  onAskTeam: (reference: string) => void;
}) {
  return (
    <Sheet
      open={open}
      title="Your orders"
      subtitle={
        orders.length > 0 ? `${orders.length} on this device` : undefined
      }
      onClose={onClose}
    >
      {loading && orders.length === 0 && (
        <p className="py-8 text-center text-[13px] text-[var(--color-ink)]/55">
          Loading your orders…
        </p>
      )}

      {failed && (
        <div className="py-8 text-center">
          <p className="text-[13px] text-[var(--color-ink)]/55">
            Couldn&apos;t load your orders.
          </p>
          <button
            onClick={refresh}
            className="mt-2 rounded-xl bg-[var(--color-orange)] px-4 py-2 text-[13px] font-bold text-white transition active:scale-95"
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !failed && orders.length === 0 && (
        <p className="py-8 text-center text-[13px] leading-relaxed text-[var(--color-ink)]/55">
          No orders yet.
          <br />
          Ask me for anything and I&apos;ll find who has it.
        </p>
      )}

      <ul className="space-y-2.5">
        {orders.map((order) => (
          <OrderCard
            key={order.reference}
            order={order}
            onComplete={() => complete(order.reference)}
            onCancel={() => cancel(order.reference)}
            cancelling={cancelling === order.reference}
            cancelError={
              cancelError?.reference === order.reference
                ? cancelError.message
                : null
            }
            onAskTeam={() => onAskTeam(order.reference)}
          />
        ))}
      </ul>

      {orders.length > 0 && (
        <p className="py-4 text-center text-[11px] leading-relaxed text-[var(--color-ink)]/40">
          These orders live on this device. Clearing your browser will lose
          them.
        </p>
      )}
    </Sheet>
  );
}

function OrderCard({
  order,
  onComplete,
  onCancel,
  cancelling,
  cancelError,
  onAskTeam,
}: {
  order: BuyerOrder;
  onComplete: () => void;
  onCancel: () => void;
  cancelling: boolean;
  cancelError: string | null;
  onAskTeam: () => void;
}) {
  const done = order.status === 'COMPLETED';
  const going = GOING.has(order.status);

  return (
    <li className="overflow-hidden rounded-2xl bg-white shadow-sm">
      <header className="flex items-center gap-2 border-b border-[var(--color-hairline)] px-3.5 py-2.5">
        <StatusChip status={order.status} />
        <span className="flex-1 truncate text-right font-mono text-[10px] text-[var(--color-ink)]/40">
          {order.reference}
        </span>
      </header>

      {order.vendors.map((vendor, index) => (
        <section key={`${order.reference}-${index}`} className="px-3.5 py-2">
          {vendor.vendorName && (
            <p className="text-[11px] font-bold tracking-wide text-[var(--color-ink)]/45 uppercase">
              {vendor.vendorName}
            </p>
          )}
          {/* Where to collect — sent for pickup orders once paid, never before. */}
          {vendor.pickupAddress && (
            <p className="mt-0.5 mb-1 flex items-start gap-1 text-[12px] leading-snug text-[var(--color-ink)]/65">
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden
                className="mt-[2px] shrink-0"
              >
                <path
                  d="M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21z"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <circle
                  cx="12"
                  cy="9.5"
                  r="2.5"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              </svg>
              <span>{vendor.pickupAddress}</span>
            </p>
          )}
          <ul>
            {vendor.items.map((item, itemIndex) => (
              <li
                key={`${order.reference}-${index}-${itemIndex}`}
                className="flex items-baseline gap-2 py-0.5 text-[13px]"
              >
                <span className="shrink-0 font-bold text-[var(--color-ink)]/45">
                  {item.quantity}×
                </span>
                <span className="min-w-0 flex-1 text-[var(--color-ink)]">
                  {item.name}
                </span>
                <span className="shrink-0 text-[var(--color-ink)]/70">
                  {formatNaira(item.lineTotal)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="flex items-baseline justify-between border-t border-[var(--color-hairline)] px-3.5 py-2.5">
        <span className="text-[12px] text-[var(--color-ink)]/50">
          {new Date(order.createdAt).toLocaleDateString('en-NG', {
            day: 'numeric',
            month: 'short',
          })}
          {order.fulfillmentType === 'PICKUP' ? ' · pickup' : ' · delivery'}
        </span>
        <span className="text-[15px] font-bold text-[var(--color-ink)]">
          {formatNaira(order.totalAmount)}
        </span>
      </div>

      {/* Who is bringing it, once it is on its way — a call away if they are late or
          can't find the address. */}
      {order.rider && (
        <div className="flex items-center justify-between gap-3 border-t border-[var(--color-hairline)] px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-wide text-[var(--color-ink)]/55 uppercase">
              Your rider
            </p>
            <p className="truncate text-[14px] font-semibold text-[var(--color-ink)]">
              {order.rider.name}
            </p>
          </div>
          {order.rider.phone && (
            <a
              href={`tel:${order.rider.phone}`}
              aria-label={`Call ${order.rider.name}`}
              className="shrink-0 rounded-full bg-[var(--color-brand)] px-3.5 py-2 text-[13px] font-bold text-white"
            >
              Call
            </a>
          )}
        </div>
      )}

      {/* The courier's live map, while the rider has it — only when Recommend has
          turned it on, which the server decides. */}
      {order.trackingUrl && (
        <a
          href={order.trackingUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block border-t border-[var(--color-hairline)] px-3.5 py-2.5 text-[14px] font-bold text-[var(--color-brand)]"
        >
          Track your rider →
        </a>
      )}

      {/* The handover code, only while someone is waiting to check it — the server
          decides when that is, as with the button below. */}
      {order.handoverCode && (
        <div className="border-t border-[var(--color-hairline)] bg-[var(--color-brand)]/8 px-3.5 py-3 text-center">
          <p className="text-[11px] font-bold tracking-wide text-[var(--color-ink)]/55 uppercase">
            {order.fulfillmentType === 'PICKUP'
              ? 'Show this code when you collect'
              : 'Read this code to the rider'}
          </p>
          <p
            className="mt-1 font-mono text-[26px] font-bold tracking-[0.3em] text-[var(--color-brand)]"
            aria-label={`Code ${order.handoverCode.split('').join(' ')}`}
          >
            {order.handoverCode}
          </p>
        </div>
      )}

      {/* Whether this is offered is the server's call, not a guess from the status:
          a pickup order is the buyer's to confirm once ready, a delivery once it has
          left, and only the server knows which rule applies. */}
      {order.canComplete && (
        <button
          onClick={onComplete}
          className="w-full border-t border-[var(--color-hairline)] bg-[var(--color-brand)] py-3 text-[14px] font-bold text-white transition active:scale-[0.99]"
        >
          I&apos;ve received this
        </button>
      )}

      {done && (
        <p className="border-t border-[var(--color-hairline)] py-2.5 text-center text-[12px] font-semibold text-[var(--color-brand)]">
          Received · thank you
        </p>
      )}

      {/* Offered only while the server says so: paid, nothing ready, no rider. */}
      {order.canCancel && (
        <CancelOrder
          total={order.totalAmount}
          cancelling={cancelling}
          onCancel={onCancel}
        />
      )}

      {/* Asked to cancel and refused (a vendor got there first), or too late from the
          start: the team can still help. */}
      {!order.canCancel && going && (
        <AskTeam
          reason={cancelError ?? order.cancelBlockedReason ?? null}
          open={!!cancelError}
          onAskTeam={onAskTeam}
        />
      )}

      {order.status === 'CANCELLED' && order.paidAt && (
        <p className="border-t border-[var(--color-hairline)] px-3.5 py-2.5 text-center text-[12px] leading-snug font-semibold text-[var(--color-ink)]/60">
          Cancelled · our team will refund you {formatNaira(order.totalAmount)}
        </p>
      )}

      {order.status === 'REFUNDED' && (
        <p className="border-t border-[var(--color-hairline)] py-2.5 text-center text-[12px] font-semibold text-purple-700">
          Refunded
        </p>
      )}
    </li>
  );
}

/** Paid and not yet finished: where cancelling, or asking the team, means something. */
const GOING: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  'PAID',
  'PROCESSING',
  'READY',
  'DISPATCHED',
]);

/**
 * "Cancel order", then "are you sure?" in place — no dialog over a sheet. The whole
 * order goes, so the question says so, and says who pays them back.
 */
function CancelOrder({
  total,
  cancelling,
  onCancel,
}: {
  total: number;
  cancelling: boolean;
  onCancel: () => void;
}) {
  const [confirming, setConfirming] = useState(false);

  if (cancelling) {
    return (
      <p className="border-t border-[var(--color-hairline)] py-3 text-center text-[13px] font-semibold text-[var(--color-ink)]/55">
        Cancelling…
      </p>
    );
  }

  if (!confirming) {
    return (
      <button
        onClick={() => setConfirming(true)}
        className="w-full border-t border-[var(--color-hairline)] py-2.5 text-[13px] font-semibold text-red-700 transition active:scale-[0.99]"
      >
        Cancel order
      </button>
    );
  }

  return (
    <div className="border-t border-[var(--color-hairline)] px-3.5 py-3">
      <p className="text-center text-[13px] leading-snug text-[var(--color-ink)]">
        Cancel the whole order? Our team will refund you {formatNaira(total)}.
      </p>
      <div className="mt-2.5 flex gap-2">
        <button
          onClick={() => setConfirming(false)}
          className="flex-1 rounded-xl bg-black/5 py-2.5 text-[13px] font-bold text-[var(--color-ink)] transition active:scale-95"
        >
          Keep it
        </button>
        <button
          onClick={() => {
            setConfirming(false);
            onCancel();
          }}
          className="flex-1 rounded-xl bg-red-600 py-2.5 text-[13px] font-bold text-white transition active:scale-95"
        >
          Yes, cancel it
        </button>
      </div>
    </div>
  );
}

/** Quiet until asked: most buyers with an order on its way don't want to cancel it. */
function AskTeam({
  reason,
  open: startOpen,
  onAskTeam,
}: {
  reason: string | null;
  open: boolean;
  onAskTeam: () => void;
}) {
  const [open, setOpen] = useState(false);

  if (!open && !startOpen) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full border-t border-[var(--color-hairline)] py-2.5 text-[12px] font-semibold text-[var(--color-ink)]/50"
      >
        Need to cancel or change something?
      </button>
    );
  }

  return (
    <div className="border-t border-[var(--color-hairline)] px-3.5 py-3 text-center">
      {reason && (
        <p className="text-[13px] leading-snug text-[var(--color-ink)]/75">
          {reason}
        </p>
      )}
      <button
        onClick={onAskTeam}
        className="mt-2.5 w-full rounded-xl bg-[var(--color-orange)] py-2.5 text-[13px] font-bold text-white transition active:scale-95"
      >
        Ask our team
      </button>
    </div>
  );
}

/** Buyer-facing wording. Never the raw enum — "DISPATCHED" is not a thing anyone says. */
const LABELS: Record<OrderStatus, { text: string; tone: string }> = {
  PENDING_PAYMENT: {
    text: 'Not paid',
    tone: 'bg-amber-50 text-amber-800',
  },
  PAID: {
    text: 'Paid',
    tone: 'bg-[var(--color-brand)]/10 text-[var(--color-brand)]',
  },
  READY: {
    text: 'Paid',
    tone: 'bg-[var(--color-brand)]/10 text-[var(--color-brand)]',
  },
  DISPATCHED: { text: 'On its way', tone: 'bg-indigo-50 text-indigo-700' },
  PROCESSING: {
    text: 'In progress',
    tone: 'bg-black/5 text-[var(--color-ink)]/60',
  },
  COMPLETED: {
    text: 'Received',
    tone: 'bg-[var(--color-brand)]/10 text-[var(--color-brand)]',
  },
  CANCELLED: {
    text: 'Cancelled',
    tone: 'bg-black/5 text-[var(--color-ink)]/50',
  },
  REFUNDED: { text: 'Refunded', tone: 'bg-purple-50 text-purple-700' },
};

function StatusChip({ status }: { status: OrderStatus }) {
  const label = LABELS[status] ?? {
    text: status,
    tone: 'bg-black/5 text-[var(--color-ink)]/50',
  };

  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${label.tone}`}
    >
      {label.text}
    </span>
  );
}
