export type Role = "OWNER" | "MANAGER" | "SALES" | "ACCOUNTANT";

export interface Staff {
  id: string;
  name: string;
  role: Role;
  title: string;
}

export interface Settings {
  shopName: string;
  shortName: string;
  tagline: string;
  address: string;
  phones: string;
  email: string;
  website: string;
  vatBin: string;
  logo: string; // data URL
  bankName: string;
  bankAccName: string;
  bankAccNo: string;
  bankBranch: string;
  mfsNumbers: string; // bKash / Nagad merchant numbers
  signatoryName: string;
  signatoryTitle: string;
  signatoryPhone: string;
  stampCity: string;
  quoteValidityDays: number;
  invoiceDueDays: number;
  defaultVatRate: number;
  quoteTerms: string;
  invoiceTerms: string;
  showStamp: boolean;
  showAmountInWords: boolean;
  blankRows: number;
  tableRows: number; // total rows in the printed item table (pad has 11)
  showDocTitle: boolean; // print QUOTATION / INVOICE badge + number
  showBankOnPrint: boolean;
  stampImage: string; // scanned seal + signature (data URL)
  staff: Staff[];
  discountCaps: Record<Role, number>;
}

export type CustomerCategory = "RETAIL" | "CORPORATE" | "DESIGNER" | "DEALER";

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  category: CustomerCategory;
  bin: string;
  creditLimit: number;
  termsDays: number;
  notes: string;
  createdAt: string;
}

export type ProductCategory =
  | "WALLPAPER"
  | "WALL_PANEL"
  | "FLOOR"
  | "BLIND"
  | "GLASS_PAPER"
  | "KITCHEN"
  | "OTHERS"
  | "SERVICE";

export type Unit = "ROLL" | "PIECE" | "SQFT" | "BOX" | "RFT" | "JOB" | "TRIP" | "SET";

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: ProductCategory;
  unit: Unit;
  price: number;
  dealerPrice: number;
  vatRate: number;
  spec: string;
  returnable: boolean;
  warrantyYears: number;
  stock: number | null; // null = not tracked
}

export interface LineItem {
  id: string;
  productId?: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineDiscount: number; // fixed taka off this line
}

export type DiscountType = "PERCENT" | "AMOUNT";

export type BillingModel =
  | "CASH_MEMO"
  | "ADVANCE_BALANCE"
  | "MILESTONE"
  | "INSTALLMENT"
  | "CREDIT";

export type QuoteKind = "QUOTATION" | "PROFORMA";
export type QuoteStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "SENT"
  | "ACCEPTED"
  | "REJECTED"
  | "CONVERTED";

interface DocBase {
  id: string;
  number: string;
  customerId: string;
  subject: string;
  date: string; // yyyy-mm-dd
  items: LineItem[];
  discountType: DiscountType;
  discountValue: number;
  vatRate: number;
  deliveryCharge: number;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Quotation extends DocBase {
  kind: QuoteKind;
  validUntil: string;
  status: QuoteStatus;
  advancePercent: number;
  /** Advance asked, in taka. When set it is used instead of advancePercent. */
  advanceAmount?: number;
  billingModel: BillingModel;
  revision: number;
  invoiceId?: string;
}

export interface Invoice extends DocBase {
  dueDate: string;
  quotationId?: string;
  billingModel: BillingModel;
  voided: boolean;
}

export type PaymentMethod =
  | "CASH"
  | "BKASH"
  | "NAGAD"
  | "ROCKET"
  | "BANK_TRANSFER"
  | "CHEQUE"
  | "CARD";

export type PaymentStatus = "CLEARED" | "PENDING" | "BOUNCED";

export interface Allocation {
  invoiceId: string;
  amount: number;
}

export interface Payment {
  id: string;
  number: string;
  date: string;
  customerId: string;
  method: PaymentMethod;
  reference: string;
  amount: number;
  allocations: Allocation[];
  status: PaymentStatus;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface CreditNote {
  id: string;
  number: string;
  date: string;
  invoiceId: string;
  customerId: string;
  items: LineItem[];
  restockingFeePercent: number;
  reason: string;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface ActivityEntry {
  id: string;
  at: string;
  user: string;
  text: string;
}

export interface DB {
  version: number;
  settings: Settings;
  customers: Customer[];
  products: Product[];
  quotations: Quotation[];
  invoices: Invoice[];
  payments: Payment[];
  creditNotes: CreditNote[];
  counters: Record<string, number>;
  activity: ActivityEntry[];
  currentUserId: string;
}

export interface Totals {
  subtotal: number;
  lineDiscounts: number;
  docDiscount: number;
  discountTotal: number;
  taxable: number;
  vat: number;
  delivery: number;
  grandTotal: number;
}
