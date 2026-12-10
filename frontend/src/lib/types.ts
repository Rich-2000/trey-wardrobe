export type Gender = "men" | "women" | "unisex";
export type GarmentType = "tshirt" | "shirt" | "hoodie" | "jacket" | "dress" | "skirt" | "trousers" | "shorts" | "set" | "accessory";
export type Fit = "slim" | "regular" | "oversized";
export type Category =
  | "dresses" | "tops" | "shirts" | "tshirts" | "hoodies" | "jackets"
  | "trousers" | "jeans" | "skirts" | "shorts" | "sets" | "shoes" | "accessories" | "wigs" | "installations";

export interface Color { name: string; hex: string }

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  compare_at_price: number | null;
  category: Category;
  gender: Gender;
  garment_type: GarmentType;
  fit: Fit;
  colors: Color[];
  sizes: string[];
  in_stock: Record<string, boolean>;
  low_stock?: Record<string, boolean>;
  images: string[];
  tags: string[];
  is_featured: boolean;
  is_new: boolean;
  is_fallback: boolean;
  total_stock: number;
  created_at?: string;
  // admin only
  stock?: Record<string, number>;
  is_active?: boolean;
}

export interface Paged<T> { items: T[]; total: number; page: number; pages: number }

export type OrderStatus = "pending_payment" | "payment_confirmed" | "processing" | "shipped" | "delivered" | "cancelled";

export interface OrderItem {
  product_id: string; name: string; slug: string; size: string; color: string | null;
  quantity: number; price: number; image: string | null; garment_type: GarmentType; color_hex: string | null;
}

export interface Customer {
  full_name: string; phone?: string; contact_phone?: string; whatsapp?: boolean; call_time?: "anytime" | "morning" | "afternoon" | "evening"; email?: string | null; address?: string; city?: string; region?: string; notes?: string;
}

export interface Order {
  id: string;
  reference: string;
  status: OrderStatus;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  delivery_method: "delivery" | "pickup";
  customer: Customer;
  payment: {
    method: PayMethod | "mtn_momo" | string; payer_network?: MomoNetwork | null; momo_number?: string; claimed?: boolean;
    payer_number?: string; payer_name?: string;
    transaction_id?: string; claimed_at?: string; confirmed_at?: string; confirmed_by?: string;
  };
  history: { status: OrderStatus; at: string; by: string; note: string | null }[];
  body_profile?: BodyProfile | null;
  call?: { confirmed: boolean; at?: string; by?: string; note?: string };
  created_at: string;
  updated_at?: string;
  client_ip?: string;
  flags?: string[];
  alerts?: { email?: "sent" | "failed"; email_to?: string[]; email_error?: string; sms?: "sent" | "failed"; sms_error?: string; at?: string } | null;
}

export type PayMethod = "momo" | "bank";
export type MomoNetwork = "MTN" | "Telecel" | "AirtelTigo";

/** How to pay a placed order: one shape for both methods. */
export interface PaymentInstructions {
  method: PayMethod | null;
  title: string;
  amount: number;
  reference: string;
  steps: string[];
  app_hint: string;
  available_methods: PayMethod[];
  // mobile money
  network?: MomoNetwork;
  network_label?: string;
  dial_code?: string;
  to?: {
    network?: MomoNetwork; network_label?: string; number?: string; name?: string;
    bank_name?: string; account_name?: string; account_number?: string; branch?: string;
  };
  number?: string;
  name?: string;
}
/** @deprecated use PaymentInstructions */
export type MomoInstructions = PaymentInstructions;

export interface MomoAccount { network: MomoNetwork; number: string; name: string; enabled: boolean }
export interface BankAccount { enabled: boolean; bank_name: string; account_name: string; account_number: string; branch: string }

export interface PaymentOptions {
  methods: PayMethod[];
  momo: { networks: { id: MomoNetwork; label: string }[]; accounts: { network: MomoNetwork; label: string }[] };
  bank: { bank_name: string } | null;
}

export interface StoreSettings {
  store_name: string; momo_number: string; momo_name: string; momo_network: string; whatsapp: string;
  delivery_fee: number; free_delivery_threshold: number; pickup_address: string; announcement: string; instagram: string;
  payment_options?: PaymentOptions;
  // admin only
  momo_accounts?: MomoAccount[];
  bank?: BankAccount;
}

export type BodyShape = "Hourglass" | "Pear" | "Apple" | "Rectangle" | "Inverted triangle";

export interface BodyProfile {
  height_cm: number;
  bust_cm: number;
  waist_cm: number;
  hips_cm: number;
  shape: BodyShape | string;
  recommended_size?: string | null;
}

export interface Avatar extends BodyProfile {
  skin: string;
  hair: "short" | "long" | "bun" | "locs";
  frame: "feminine" | "masculine";
}
