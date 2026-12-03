import type { TillCheckout, TillProduct, TillSale } from '~/services/till/tillService'

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER)
const decimal = (value: string | number, places: number) => {
  const text = String(value).trim().replace(/^\./, '0.').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text)
  if (!match || (match[2]?.length ?? 0) > places) throw new Error(`Enter a positive number with at most ${places} decimal places.`)
  const digits = BigInt(match[1]! + (match[2] || '').padEnd(places, '0'))
  if (digits > MAX_SAFE) throw new Error('Amount is too large.')
  return digits
}
export const moneyInput = (value: string | number) => Number(decimal(value, 2))
export const quantityInput = (value: string | number) => {
  const scaled = decimal(value, 6)
  if (scaled <= 0n) throw new Error('Quantity must be greater than zero.')
  return Number(scaled) / 1_000_000
}
export const percentageAmount = (pesewas: number, discount: string | number) => {
  if (!Number.isSafeInteger(pesewas) || pesewas < 0) throw new Error('Invalid monetary amount.')
  const percent = decimal(discount, 2)
  if (percent > 10_000n) throw new Error('Discount cannot exceed 100%.')
  return Number((BigInt(pesewas) * percent + 5_000n) / 10_000n)
}
export const lineTotal = (pricePesewas: number, quantity: string | number, discount: string | number = 0) => {
  if (!Number.isSafeInteger(pricePesewas) || pricePesewas < 0) throw new Error('Invalid product price.')
  const gross = (BigInt(pricePesewas) * decimal(quantity, 6) + 500_000n) / 1_000_000n
  if (gross > MAX_SAFE) throw new Error('Total is too large.')
  return Number(gross) - percentageAmount(Number(gross), discount)
}
export const formatMoney = (pesewas: number) => {
  if (!Number.isSafeInteger(pesewas)) return 'Unavailable'
  return `GH₵${(pesewas / 100).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
export interface TillCartLine {
  key: string; product: TillProduct; quantity: string; unitId: string; price: string; discount: string
  dosage?: string; frequency?: string; days?: string
  batches: { stockid: string; quantity: string }[]
}
export interface TillDraft {
  lines: TillCartLine[]; customerId: string | null; paymentType: number; discount: string
  cashReceived?: string
  payments: { methodId: string; amount: string; reference: string; subtypeId: string; field1: string; field2: string; field3: string }[]
  payerId: string; membership: string; hospital: string; doctor: string; visitDate: string
  pending: TillCheckout | null
}
export const emptyTillDraft = (): TillDraft => ({
  lines: [], customerId: null, paymentType: 1, discount: '0', cashReceived: '', payments: [], payerId: '', membership: '', hospital: '', doctor: '', visitDate: '', pending: null,
})
export const tillDraftKey = (domain: string, companyId: string | number, userId: string | number) =>
  `pharmacy-till:v1:${encodeURIComponent(domain)}:${companyId}:${userId}`
export const clearTillDrafts = (storage: Storage) => {
  for (let index = storage.length - 1; index >= 0; index--) {
    const key = storage.key(index)
    if (key?.startsWith('pharmacy-till:v1:')) {
      try {
        const draft = loadTillDraft(storage, key)
        if (draft?.pending) saveTillDraft(storage, key, { ...emptyTillDraft(), pending: draft.pending })
        else storage.removeItem(key)
      } catch {
        // Preserve an unreadable journal, but still clear other editable scoped drafts.
      }
    }
  }
}
export const saveTillDraft = (storage: Storage, key: string, draft: TillDraft) => {
  storage.setItem(key, JSON.stringify({ version: 1, updatedAt: Date.now(), draft }))
}
const isTillDraft = (value: unknown): value is TillDraft => {
  if (!value || typeof value !== 'object' || !('lines' in value) || !Array.isArray(value.lines) || !('payments' in value) || !Array.isArray(value.payments)) return false
  if ('cashReceived' in value && value.cashReceived !== undefined && typeof value.cashReceived !== 'string') return false
  if (!('customerId' in value) || (value.customerId !== null && typeof value.customerId !== 'string')) return false
  if (!('paymentType' in value) || typeof value.paymentType !== 'number' || ![1, 3, 4].includes(value.paymentType)) return false
  if (!('discount' in value) || typeof value.discount !== 'string' || !('payerId' in value) || typeof value.payerId !== 'string' || !('membership' in value) || typeof value.membership !== 'string') return false
  if (!('hospital' in value) || typeof value.hospital !== 'string' || !('doctor' in value) || typeof value.doctor !== 'string' || !('visitDate' in value) || typeof value.visitDate !== 'string') return false
  if (!value.lines.every(line => {
    if (!line || typeof line !== 'object' || !line.product || typeof line.product !== 'object' || !Array.isArray(line.batches)) return false
    if (!['key', 'quantity', 'unitId', 'price', 'discount'].every(key => typeof line[key] === 'string')) return false
    const product = line.product
    if (!['string', 'number'].includes(typeof product.id) || typeof product.product_description !== 'string' || typeof product.unit !== 'string') return false
    if (!['string', 'number'].includes(typeof product.selling_price) || !Number.isFinite(Number(product.stock_qty))) return false
    if (product.units !== undefined && (!Array.isArray(product.units) || !product.units.every((unit: unknown) => !!unit && typeof unit === 'object' && 'id' in unit && 'name' in unit && typeof unit.name === 'string' && 'conversion_factor' in unit && Number.isFinite(Number(unit.conversion_factor))))) return false
    if (product.batches !== undefined && (!Array.isArray(product.batches) || !product.batches.every((batch: unknown) => !!batch && typeof batch === 'object' && 'stockid' in batch && 'quantity' in batch && Number.isFinite(Number(batch.quantity))))) return false
    return line.batches.every((batch: unknown) => !!batch && typeof batch === 'object' && 'stockid' in batch && typeof batch.stockid === 'string' && 'quantity' in batch && typeof batch.quantity === 'string')
  })) return false
  if (!value.payments.every(payment => payment && typeof payment === 'object' && ['methodId', 'amount', 'reference', 'subtypeId', 'field1', 'field2', 'field3'].every(key => typeof payment[key] === 'string'))) return false
  if (!('pending' in value)) return false
  if (value.pending !== null) {
    const pending = value.pending
    if (!pending || typeof pending !== 'object' || !('request_id' in pending) || typeof pending.request_id !== 'string' || !pending.request_id || !('items' in pending) || !Array.isArray(pending.items) || !pending.items.length || !('payments' in pending) || !Array.isArray(pending.payments)) return false
    if (!('customer_id' in pending) || (pending.customer_id !== null && typeof pending.customer_id !== 'string') || !('payment_type' in pending) || typeof pending.payment_type !== 'number' || ![1, 3, 4].includes(pending.payment_type)) return false
    if (!pending.items.every(item => item && typeof item.product_id === 'string' && typeof item.quantity === 'number' && Number.isFinite(item.quantity) && item.quantity > 0)) return false
    if (!pending.payments.every(payment => payment && typeof payment.method_id === 'string' && Number.isSafeInteger(payment.amount_pesewas) && payment.amount_pesewas > 0)) return false
  }
  return true
}
export const loadTillDraft = (storage: Storage, key: string): TillDraft | null => {
  const raw = storage.getItem(key)
  if (!raw) return null
  try {
    const saved: unknown = JSON.parse(raw)
    if (!saved || typeof saved !== 'object' || !('version' in saved) || saved.version !== 1 || !('updatedAt' in saved) || typeof saved.updatedAt !== 'number' || !Number.isFinite(saved.updatedAt) || !('draft' in saved) || !isTillDraft(saved.draft)) throw new Error('Invalid draft')
    // An unresolved request never expires: its UUID and payload must survive until reconciled.
    if (!saved.draft.pending && Date.now() - saved.updatedAt > 86_400_000) { storage.removeItem(key); return null }
    return saved.draft
  } catch {
    // Do not overwrite a corrupt unresolved record with a new checkout.
    throw new Error('Saved Till draft cannot be read. Do not repeat the sale; check sale history and contact support.')
  }
}
export const confirmedSale = (sale: TillSale, requestId: string) => {
  if (!sale?.id || !sale.receipt_number || sale.request_id !== requestId || !Number.isSafeInteger(sale.grand_total_pesewas)) {
    throw new Error('No matching receipt was returned. Sale outcome is still unknown.')
  }
  return sale
}
export const errorStatus = (error: unknown) => {
  if (error && typeof error === 'object' && 'status' in error) return Number(error.status)
  return 0
}
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Request failed. Please try again.'
