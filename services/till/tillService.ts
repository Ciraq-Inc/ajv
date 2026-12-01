import type { ApiInstance } from '../types'

export interface TillUnit { id: string; name: string; conversion_factor: number }
export interface TillBatch { stockid: string; quantity: number; expiry?: string; promoval?: number; ispercentage?: boolean; freetype?: boolean; sameitem?: boolean }
export interface TillProduct {
  id: string; product_description: string; unit: string; selling_price: number | string; stock_qty: number
  barcode?: string | null; product_expiry?: string; synced_at?: string; has_multi_expiry_date?: boolean; multi?: boolean
  units?: TillUnit[]; batches?: TillBatch[]; has_tax?: boolean; discount?: number; allow_discount?: boolean
}
export interface TillPaymentSubtype { id: string; description: string; field1?: string; field2?: string; field3?: string; allowf1?: boolean; allowf2?: boolean; allowf3?: boolean }
export interface TillPaymentMethod { id: string; name: string; requires_reference?: boolean; is_cash?: boolean; is_wallet?: boolean; subtypes?: TillPaymentSubtype[] }
export interface TillPayer { id: string; name: string }
export interface TillCatalog {
  products: TillProduct[]; payment_methods: TillPaymentMethod[]; insurance_payers: TillPayer[]
  synced_at: string | null; permissions: { discounts: boolean; price_override: boolean }
  settings?: { payment_types?: { regular: number; credit: number; insurance: number }; tax?: Record<string, unknown> }
}
export interface TillCustomer { id: string; fname: string; lname: string; tel?: string; providerid?: string; insuranceno?: string; sdiscount?: number | string; credit_limit?: number; current_balance?: number; credit_balance_synced?: boolean; wallet_balance_pesewas?: number | null }
export interface TillCheckout {
  request_id: string; customer_id: string | null
  items: { product_id: string; quantity: number; unit_id?: string; unit_price_pesewas?: number; discount_percent?: number; batches?: { stockid: string; sellqty: number }[] }[]
  payments: { method_id: string; amount_pesewas: number; details?: Record<string, unknown> }[]
  payment_type: number; discount_pesewas?: number; cash_tendered_pesewas?: number; insurance?: Record<string, unknown>
}
export interface TillSale {
  id: string; request_id: string; receipt_number: string; sale_date: string; cashier_name: string
  customer_id: string | null; customer_name: string
  items: { product_id: string; product_description: string; quantity: number; selected_quantity?: number; unit: string; unit_price_pesewas: number; line_total_pesewas: number; batches?: { stockid: string; sellqty: number }[] }[]
  subtotal_pesewas: number; discount_pesewas: number; tax_pesewas: number; grand_total_pesewas: number
  amount_paid_pesewas: number; balance_due_pesewas: number; payments: TillCheckout['payments']
  amount_tendered_pesewas?: number; change_pesewas?: number
  line_discount_pesewas?: number; customer_discount_pesewas?: number; order_discount_pesewas?: number; promotion_discount_pesewas?: number
  import_status: 'pending' | 'imported' | 'needs_attention'; local_receipt_number?: string
}

export interface TillService {
  catalog(q?: string, offset?: number): Promise<TillCatalog>
  customers(q?: string): Promise<TillCustomer[]>
  sales(offset?: number): Promise<TillSale[]>
  sale(id: string): Promise<TillSale>
  requestStatus(id: string): Promise<TillSale>
  checkout(body: TillCheckout): Promise<TillSale>
}
export const createTillService = (api: ApiInstance, getHeaders: () => Record<string, string>): TillService => {
  const send = async <T>(path: string, body?: TillCheckout): Promise<T> => {
    const response = await api.request<T>(`/api/pharmacy-till${path}`, {
      method: body ? 'POST' : 'GET', headers: getHeaders(), ...(body ? { body: JSON.stringify(body) } : {}),
    })
    if (response.success !== true || response.data == null) throw new Error(response.message || 'The server did not confirm this request.')
    return response.data
  }
  return {
    catalog: (q = '', offset = 0) => send<TillCatalog>(`/catalog?${new URLSearchParams({ q, limit: '40', offset: String(offset) })}`),
    customers: (q = '') => send<TillCustomer[]>(`/customers?${new URLSearchParams({ q, limit: '20' })}`),
    sales: (offset = 0) => send<TillSale[]>(`/sales?limit=20&offset=${offset}`),
    sale: (id: string) => send<TillSale>(`/sales/${encodeURIComponent(id)}`),
    requestStatus: (id: string) => send<TillSale>(`/sales/request/${encodeURIComponent(id)}`),
    checkout: (body: TillCheckout) => send<TillSale>('/sales', body),
  }
}
