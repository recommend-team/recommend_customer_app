/**
 * The backend contract, mirrored from `recommend-be` §6 (FROZEN v1).
 */

// ─── Socket events ────────────────────────────────────────────────────────────

export const CHAT_NAMESPACE = '/chat';

/** Server → client. */
export interface ServerEvents {
  session: (data: SessionIssued) => void;
  'chat:message': (message: ChatMessage) => void;
  'chat:typing': (data: { isTyping: boolean }) => void;
  'chat:history': (data: { messages: ChatMessage[] }) => void;
  'chat:error': (error: ChatError) => void;
  'orders:list': (data: { orders: BuyerOrder[] }) => void;
  /** Answer to `push:subscribe`. */
  'push:subscribed': (data: { ok: boolean }) => void;
  /** Who this browser is signed in as — after `account:get`, a sign-in or a sign-out. */
  account: (data: { email: string | null }) => void;
  'account:code-sent': (data: { email: string; resendAfter: number }) => void;
  'account:error': (error: AccountError) => void;
}

/** Why a sign-in step failed. `message` is written for the buyer. */
export interface AccountError {
  code:
    | 'INVALID_EMAIL'
    | 'COOLDOWN'
    | 'TOO_MANY'
    | 'SEND_FAILED'
    | 'WRONG_CODE'
    | 'CODE_EXPIRED'
    | 'TOO_MANY_ATTEMPTS';
  message: string;
  retryAfter?: number;
  attemptsLeft?: number;
}

/** Client → server. */
export interface ClientEvents {
  'session:get': (body: Record<string, never>) => void;
  'chat:message': (body: SendMessage) => void;
  'chat:history': (body: { before?: string; limit?: number }) => void;
  'checkout:start': (body: StartCheckout) => void;
  'orders:list': (body: Record<string, never>) => void;
  'orders:complete': (body: { reference: string }) => void;
  /**
   * Cancel the whole order. Answered with `orders:list`, or `chat:error`
   * `CANNOT_CANCEL` with the reason, worded for the buyer.
   */
  'orders:cancel': (body: { reference: string }) => void;
  /** Register this device for order notifications (N4). */
  'push:subscribe': (body: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    userAgent: string;
  }) => void;
  'push:unsubscribe': (body: { endpoint: string }) => void;
  'account:get': (body: Record<string, never>) => void;
  'account:request-code': (body: { email: string }) => void;
  /**
   * On success the server may move this browser onto the account's conversation: a new
   * `session` token, then `account`, then that thread in `chat:history`.
   */
  'account:verify': (body: { email: string; code: string }) => void;
  /** This browser only: back to a fresh guest chat. */
  'account:sign-out': (body: Record<string, never>) => void;
  /**
   * The answer to the add-on card: the extras picked, or none for "No, thanks". The
   * server takes only add-ons it offered, at database prices.
   */
  'checkout:addons': (body: {
    items: { productId: string; quantity: number }[];
  }) => void;
  /**
   * The address card's pick: the token `GET /places/resolve` gave. The server checks it,
   * says it back as the buyer's turn, and asks for the house number.
   */
  'checkout:address': (body: { token: string }) => void;
}

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'READY'
  | 'DISPATCHED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REFUNDED';

export interface BuyerOrder {
  reference: string;
  status: OrderStatus;
  createdAt: string;
  paidAt: string | null;
  fulfillmentType: 'PICKUP' | 'DELIVERY';
  deliveryAddress: string | null;
  goodsTotal: number;
  deliveryFee: number;
  totalAmount: number;
  /** True only when confirming receipt is the buyer's next move. Decided server-side. */
  canComplete: boolean;
  /**
   * The buyer can still cancel it themselves: paid, no vendor has it ready, no rider.
   * Decided server-side. Absent from an older server.
   */
  canCancel?: boolean;
  /** Why not, worded for the buyer. Null when they can. */
  cancelBlockedReason?: string | null;
  /**
   * The code to show — to the rider on a delivery, at the counter on a pickup. Null except
   * while someone is waiting to check it.
   */
  handoverCode: string | null;
  /** Who is bringing it, so the buyer can call them. Only once it is on its way. */
  rider: { name: string; phone: string | null } | null;
  /**
   * The courier's live map of the rider, while it is on its way. Only when Recommend has
   * turned it on. Absent from an older server.
   */
  trackingUrl?: string | null;
  /**
   * When a paid delivery is expected — payment plus the platform's delivery estimate.
   * Null for a pickup or an unpaid order. What the delivery timer counts towards.
   */
  expectedBy: string | null;
  /** The estimate behind `expectedBy`, in minutes: the timer's full length. */
  etaMinutes: number;
  vendors: {
    vendorName: string | null;
    /** Where to collect from. Pickup orders only, once paid. */
    pickupAddress: string | null;
    status: OrderStatus;
    items: { name: string; quantity: number; lineTotal: number }[];
  }[];
}

export interface SessionIssued {
  token: string;
  sessionId: string;
  /**
   * While true, a delivery holds one vendor's items: a basket from several vendors is
   * delivered as several orders, one per vendor. Sent in answer to `session:get`.
   */
  oneVendorPerDelivery?: boolean;
}

export interface SendMessage {
  text: string;
  /** De-duplicates retries — the same id is stored once and answered once. */
  clientMessageId: string;
  /** Display context only. The server never prices from this. */
  cart?: { itemCount: number; vendorCount: number };
}

export interface StartCheckout {
  items: CheckoutItem[];
  /** What to show as the buyer's turn. Defaults server-side to "I'd like to pay". */
  text?: string;
}

/** One cart line as checkout takes it. */
export interface CheckoutItem {
  productId: string;
  /** Portions in each pack, for a dish built as a pack; otherwise how many. */
  quantity: number;
  expectedUnitPrice?: number;
  /** A dish built as a pack: how many identical packs, and what goes in each. */
  packs?: number;
  extras?: {
    productId: string;
    quantity: number;
    expectedUnitPrice?: number;
  }[];
  choices?: { groupId: string; optionIds: string[] }[];
}

export type ChatErrorCode =
  | 'NO_SESSION'
  | 'NO_CONVERSATION'
  | 'RATE_LIMITED'
  | 'REPLY_FAILED'
  | 'CHECKOUT_FAILED'
  /** A pack past the limits — more than 10 portions, 5 of an extra, 50 packs. */
  | 'INVALID_CART'
  /** Too late to cancel an order — a vendor has it ready, or a rider has it. */
  | 'CANNOT_CANCEL'
  | 'CONNECTION_FAILED';

export interface ChatError {
  code: ChatErrorCode;
  message: string;
  /** Seconds, on RATE_LIMITED only. */
  retryAfter?: number;
}

// ─── Messages ─────────────────────────────────────────────────────────────────

export type MessageAuthor = 'BUYER' | 'ASSISTANT' | 'SYSTEM';

export interface ChatMessage {
  id: string;
  author: MessageAuthor;
  text: string;
  payload: MessagePayload | null;
  createdAt: string;
  /**
   * Set on a live message that is order news (`ORDER_DISPATCHED`, …), so the open app can
   * chime. Never set on history — an old message does not chime again.
   */
  alert?: string | null;
}

/**
 * The structured half of a reply. `text` always carries a plain-language fallback, so a
 * payload kind this client does not know how to render still says something coherent.
 */
export type MessagePayload =
  | { kind: 'text'; data?: Record<string, unknown> }
  | { kind: 'vendor_list'; data: VendorListData }
  | { kind: 'product_list'; data: ProductListData }
  | { kind: 'choices'; data: ChoicesData }
  | { kind: 'order_summary'; data: OrderSummaryData }
  | { kind: 'payment_link'; data: PaymentLinkData }
  | { kind: 'email_capture'; data: EmailCaptureData }
  | { kind: 'addon_offer'; data: AddOnOfferData }
  | { kind: 'address_picker'; data: Record<string, unknown> };

/** An address Google suggests for what the buyer has typed (`GET /places/suggest`). */
export interface PlaceSuggestion {
  placeId: string;
  /** "Abraham Adesanya, Ajah, Lekki, Nigeria" */
  text: string;
  /** "Abraham Adesanya" */
  main: string;
  /** "Ajah, Lekki, Nigeria" */
  secondary: string;
}

/** The picked suggestion (`GET /places/resolve`), and the token checkout accepts for it. */
export interface PickedPlace {
  place: {
    placeId: string;
    address: string;
    latitude: number;
    longitude: number;
    areaId: string | null;
    areaName: string | null;
  };
  token: string;
}

/** "Anything to go with it?" — each cart vendor's extras, grouped by vendor. */
export interface AddOnOfferData {
  vendors: {
    vendorId: string;
    vendorName: string | null;
    items: {
      productId: string;
      name: string;
      price: number;
      imageUrl: string | null;
    }[];
  }[];
}

export interface VendorListData {
  vendors: {
    id: string;
    name: string;
    slug: string | null;
    category: string | null;
    isOpen: boolean;
    logoUrl: string | null;
    areas: string[];
  }[];
}

export interface ProductListData {
  vendors: {
    vendorId: string;
    vendorName: string | null;
    /** Opens the vendor menu via GET /store/:slug. */
    vendorSlug: string | null;
    items: {
      id: string;
      name: string;
      /** Always from the database. The assistant is forbidden to state a price in text. */
      price: number;
      imageUrl: string | null;
    }[];
  }[];
}

/** The checkout's receipt-email card. `email` pre-fills it when the buyer typed one. */
export interface EmailCaptureData {
  email?: string;
}

export interface ChoicesData {
  purpose: 'area' | 'fulfillment' | 'confirm' | string;
  options: { id: string; label: string }[];
}

export interface OrderSummaryData {
  status: 'PENDING_CONFIRMATION' | 'PAID' | string;
  reference?: string;
  goodsTotal?: number;
  deliveryFee?: number;
  totalAmount?: number;
  fulfillmentType?: 'PICKUP' | 'DELIVERY';
  deliveryAddress?: string | null;
  buyerName?: string | null;
  buyerPhone?: string | null;
  /** Present before payment. */
  items?: {
    name: string;
    vendorName: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[];
  /** Present after payment, grouped by vendor — one entry per order actually placed. */
  vendors?: {
    orderId: string;
    /** Whose items to take out of the basket once paid. Absent from older messages. */
    vendorId?: string;
    vendorName?: string | null;
    /** This vendor's goods subtotal, delivery excluded. */
    subtotal?: number;
    items: {
      name: string;
      quantity: number;
      /** Snapshots taken at purchase, not today's catalogue price. */
      unitPrice?: number;
      lineTotal?: number;
    }[];
  }[];
}

export interface CheckoutStatus {
  reference: string;
  status: 'PENDING_PAYMENT' | 'PAID' | 'CANCELLED' | 'REFUNDED' | string;
  paidAt: string | null;
  goodsTotal: number;
  deliveryFee: number;
  totalAmount: number;
  fulfillmentType: string;
  createdAt: string;
  vendors: {
    status: string;
    items: { name: string; quantity: number; unitPrice: number }[];
  }[];
}

export interface PaymentLinkData {
  reference: string;
  /** With publicKey, opens Paystack Inline over the chat — no navigation away. */
  accessCode: string;
  publicKey: string | null;
  /** Fallback for clients that cannot open inline. */
  authorizationUrl: string;
  goodsTotal: number;
  deliveryFee: number;
  totalAmount: number;
  /** Whose items this pays for: only those leave the basket once paid. Absent from older messages. */
  vendorIds?: string[];
}

// ─── REST ─────────────────────────────────────────────────────────────────────

export interface StoreSummary {
  id: string;
  businessName: string | null;
  businessDescription: string | null;
  businessCategory: string | null;
  serviceAreas: { id: string; name: string }[];
  businessLogoUrl: string | null;
  slug: string | null;
  isOpen: boolean;
}

export interface StorefrontResponse {
  vendor: StoreSummary & {
    businessBannerUrl: string | null;
    whatsappNumber: string | null;
    operatingHours: Record<string, unknown> | null;
  };
  products: {
    id: string;
    name: string;
    description: string | null;
    price: number;
    imageUrl: string | null;
    /** Absent from an older server, which reads as available. */
    isAvailable?: boolean;
    /**
     * Sold only with a main item from this vendor — drinks, extra protein. Offered with
     * the dishes they're ticked on. Absent from a server older than add-ons: false.
     */
    isAddOn?: boolean;
    /** What the price is for — "portion", "plate". Null or absent: no unit shown. */
    unit?: string | null;
    /** The vendor's extras that go with this dish. Absent from an older server. */
    extraIds?: string[];
    /** Questions the buyer answers for this dish — "Choose your protein". */
    choices?: ChoiceGroup[];
  }[];
  /** What delivery costs. Absent from an older server. */
  deliveryFee?: number;
  /**
   * FLAT: `deliveryFee` is the price. BY_DISTANCE: priced per trip once the buyer gives
   * an address, so `deliveryFee` is only a fallback and must not be shown as the price.
   * Absent from an older server, which means FLAT.
   */
  deliveryPricing?: 'FLAT' | 'BY_DISTANCE';
  /** How long a delivery is expected to take. Absent from an older server. */
  deliveryEtaMinutes?: number;
}

export interface ChoiceGroup {
  id: string;
  name: string;
  required: boolean;
  /** How many options to pick: at least `minPick`, at most `maxPick`. */
  minPick: number;
  maxPick: number;
  options: {
    id: string;
    name: string;
    /** Added to the dish's price, per portion. */
    priceDelta: number;
    isAvailable: boolean;
  }[];
}

/** Every response is wrapped by the backend's global interceptor. */
export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp?: string;
}
