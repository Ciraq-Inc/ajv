import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiInstance } from '../services/types'
import { createTillService, type TillCatalog, type TillCheckout, type TillSale } from '../services/till/tillService'
import { allocateBatches, buildCheckout, estimateTotal, remainderForLastPayment } from '../services/till/checkout'
import { clearTillDrafts, confirmedSale, emptyTillDraft, formatMoney, lineTotal, loadTillDraft, moneyInput, quantityInput, saveTillDraft, tillDraftKey } from '../utils/till'

const catalog: TillCatalog = { products: [], payment_methods: [{ id: 'cash', name: 'Cash', is_cash: true }, { id: 'momo', name: 'Mobile money', subtypes: [{ id: 'mtn', description: 'MTN', allowf1: true, field1: 'Phone' }] }], insurance_payers: [{ id: 'nhis', name: 'NHIS' }], permissions: { discounts: true, price_override: true }, synced_at: null }
const saleDraft = () => {
  const draft = emptyTillDraft()
  draft.lines.push({ key: 'line', product: { id: 'p1', product_description: 'Tablets', unit: 'tablet', selling_price: '1.25', stock_qty: 100, units: [{ id: 'strip', name: 'Strip', conversion_factor: 10 }] }, quantity: '0.5', unitId: 'strip', price: '1.25', discount: '0', batches: [] })
  draft.payments.push({ methodId: 'cash', amount: '6.25', reference: '', subtypeId: '', field1: '', field2: '', field3: '' })
  return draft
}
const pending: TillCheckout = { request_id: '4b901fbd-849b-4224-b67b-caf191123456', customer_id: null, payment_type: 1, payments: [{ method_id: 'cash', amount_pesewas: 625 }], items: [{ product_id: 'p1', quantity: 0.5, unit_id: 'strip' }] }

beforeEach(() => localStorage.clear())

describe('Till financial boundaries', () => {
  it('keeps fractional quantity, selected unit and base price separate', () => {
    const draft = saleDraft()
    expect(estimateTotal(draft)).toBe(625)
    expect(buildCheckout(draft, catalog, pending.request_id).items).toEqual([{ product_id: 'p1', quantity: 0.5, unit_id: 'strip', unit_price_pesewas: 125, discount_percent: 0 }])
  })
  it('rounds gross and discount amounts half-up consistently with receipt totals', () => {
    expect(lineTotal(101, '0.5')).toBe(51)
    expect(lineTotal(123, '0.5', '10')).toBe(56)
    expect(lineTotal(1, '1', '50')).toBe(0)
    expect(lineTotal(100, '1', '100')).toBe(0)
    expect(moneyInput('1.2000')).toBe(120)
    expect(formatMoney(1)).toBe('GH₵0.01')
    expect(formatMoney(Number.NaN)).toBe('Unavailable')
  })
  it.each(['NaN', 'Infinity', '-1', '0.000001', '1e3'])('rejects invalid money %s', value => expect(() => moneyInput(value)).toThrow())
  it('rejects zero quantity, excessive discount and unsafe totals', () => {
    expect(() => quantityInput('0')).toThrow()
    expect(() => lineTotal(100, '1', '100.01')).toThrow()
    expect(() => lineTotal(Number.MAX_SAFE_INTEGER, '100')).toThrow()
  })
  it('requires paid allocations to match inclusive total without adding tax twice', () => {
    const draft = saleDraft()
    draft.discount = '0.25'
    draft.payments[0]!.amount = '6.00'
    expect(buildCheckout(draft, catalog, pending.request_id).payments[0]!.amount_pesewas).toBe(600)
    draft.payments[0]!.amount = '5.99'
    expect(() => buildCheckout(draft, catalog, pending.request_id)).toThrow('cover')
    draft.payments[0]!.amount = '6.01'
    expect(() => buildCheckout(draft, catalog, pending.request_id)).toThrow('exceed')
  })
  it('requires base-unit batch allocations to match converted quantity', () => {
    const draft = saleDraft()
    draft.lines[0]!.product.batches = [{ stockid: 'b1', quantity: 8 }]
    draft.lines[0]!.batches = [{ stockid: 'b1', quantity: '4' }]
    expect(() => buildCheckout(draft, catalog, pending.request_id)).toThrow('base-unit')
    draft.lines[0]!.batches[0]!.quantity = '5'
    expect(buildCheckout(draft, catalog, pending.request_id).items[0]!.batches).toEqual([{ stockid: 'b1', sellqty: 5 }])
  })
  it('does not send financial overrides without permission', () => {
    const request = buildCheckout(saleDraft(), { ...catalog, permissions: { discounts: false, price_override: false } }, pending.request_id)
    expect(request.items[0]).not.toHaveProperty('unit_price_pesewas')
    expect(request.items[0]).not.toHaveProperty('discount_percent')
    expect(request).not.toHaveProperty('discount_pesewas')
  })
  it('requires configured payment subtype and details', () => {
    const draft = saleDraft()
    draft.payments[0]!.methodId = 'momo'
    expect(() => buildCheckout(draft, catalog, pending.request_id)).toThrow('option')
    draft.payments[0]!.subtypeId = 'mtn'
    expect(() => buildCheckout(draft, catalog, pending.request_id)).toThrow('Phone')
    draft.payments[0]!.field1 = '0241234567'
    expect(buildCheckout(draft, catalog, pending.request_id).payments[0]!.details).toEqual({ subtype_id: 'mtn', field1: '0241234567' })
  })
  it('requires customer for credit and policy for insurance, supports unpaid balance', () => {
    const draft = saleDraft()
    draft.paymentType = 3; draft.payments = []
    expect(() => buildCheckout(draft, catalog, pending.request_id)).toThrow('customer')
    draft.customerId = 'c1'
    expect(() => buildCheckout(draft, catalog, pending.request_id)).toThrow('verified local sync')
    expect(buildCheckout(draft, catalog, pending.request_id, { id: 'c1', fname: 'Kofi', lname: '', credit_balance_synced: true, credit_limit: 0 }).payments).toEqual([])
    draft.paymentType = 4
    expect(() => buildCheckout(draft, catalog, pending.request_id, { id: 'c1', fname: 'Kofi', lname: '' })).toThrow('insurance')
    draft.payerId = 'nhis'; draft.membership = 'member'
    expect(buildCheckout(draft, catalog, pending.request_id, { id: 'c1', fname: 'Kofi', lname: '' }).insurance).toMatchObject({ providerid: 'nhis', insuranceno: 'member' })
  })
  it('requires customer and synced balance for local wallet split tender', () => {
    const draft = saleDraft()
    const walletCatalog = { ...catalog, payment_methods: [{ id: 'cash', name: 'Local wallet', is_wallet: true }] }
    expect(() => buildCheckout(draft, walletCatalog, pending.request_id)).toThrow('customer')
    draft.customerId = 'c1'
    expect(() => buildCheckout(draft, walletCatalog, pending.request_id, { id: 'c1', fname: 'Ama', lname: '' })).toThrow('unavailable')
    expect(() => buildCheckout(draft, walletCatalog, pending.request_id, { id: 'c1', fname: 'Ama', lname: '', wallet_balance_pesewas: 600 })).toThrow('exceeds')
    expect(buildCheckout(draft, walletCatalog, pending.request_id, { id: 'c1', fname: 'Ama', lname: '', wallet_balance_pesewas: 625 }).payments[0]!.amount_pesewas).toBe(625)
  })
  it('rejects finer-than-supported unit conversions instead of silently rounding base stock', () => {
    const draft = saleDraft()
    draft.lines[0]!.quantity = '0.123456'
    draft.lines[0]!.product.units![0]!.conversion_factor = 0.123456
    expect(() => estimateTotal(draft)).toThrow('six decimal')
  })
  it('sends structured insurance dose/frequency/duration per product', () => {
    const draft = saleDraft()
    draft.paymentType = 4; draft.customerId = 'c1'; draft.payerId = 'nhis'; draft.membership = 'member'; draft.payments = []
    Object.assign(draft.lines[0]!, { dosage: '2', frequency: '3', days: '5' })
    expect(buildCheckout(draft, catalog, pending.request_id, { id: 'c1', fname: 'Kofi', lname: '' }).insurance?.data1).toEqual([{ productid: 'p1', dosage: 2, freq: 3, days: 5 }])
    draft.lines[0]!.days = '-1'
    expect(() => buildCheckout(draft, catalog, pending.request_id, { id: 'c1', fname: 'Kofi', lname: '' })).toThrow('nonnegative')
  })
  it('fails closed on structurally corrupt persisted carts, not just invalid JSON', () => {
    const key = tillDraftKey('acme', 1, 7)
    localStorage.setItem(key, JSON.stringify({ version: 1, updatedAt: Date.now(), draft: { ...emptyTillDraft(), lines: [{ quantity: '1' }] } }))
    expect(() => loadTillDraft(localStorage, key)).toThrow('Do not repeat')
  })
  it('applies customer discounts without granting cashier override permissions', () => {
    const draft = saleDraft()
    draft.customerId = 'c1'
    const customer = { id: 'c1', fname: 'Ama', lname: '', sdiscount: 10 }
    expect(estimateTotal(draft, customer)).toBe(562)
    draft.payments[0]!.amount = '5.62'
    expect(buildCheckout(draft, { ...catalog, permissions: { discounts: false, price_override: false } }, pending.request_id, customer).payments[0]!.amount_pesewas).toBe(562)
    expect(() => estimateTotal(draft)).toThrow('selected customer')
  })
  it.each([
    [{ promoval: 20, ispercentage: true }, 500],
    [{ promoval: 0.25 }, 500],
    [{ promoval: 1, freetype: true, sameitem: true }, 312],
  ])('applies synced batch promotions %j', (promotion, expected) => {
    const draft = saleDraft()
    draft.lines[0]!.product.batches = [{ stockid: 'b1', quantity: 10, ...promotion }]
    draft.lines[0]!.batches = [{ stockid: 'b1', quantity: '5' }]
    expect(estimateTotal(draft)).toBe(expected)
  })
  it('keeps cash received separate from applied split payments', () => {
    const draft = saleDraft()
    draft.cashReceived = '10'
    expect(buildCheckout(draft, catalog, pending.request_id).cash_tendered_pesewas).toBe(1000)
    expect(buildCheckout(draft, catalog, pending.request_id).payments[0]!.amount_pesewas).toBe(625)
    draft.cashReceived = '6.24'
    expect(() => buildCheckout(draft, catalog, pending.request_id)).toThrow('less than')
  })
})

describe('Till scoped recovery and confirmation', () => {
  it('scopes by tenant/domain/user and preserves unresolved payload past normal draft expiry', () => {
    const key = tillDraftKey('acme', 1, 7)
    const draft = saleDraft(); draft.pending = pending
    localStorage.setItem(key, JSON.stringify({ version: 1, updatedAt: 1, draft }))
    expect(loadTillDraft(localStorage, key)?.pending).toEqual(pending)
    expect(loadTillDraft(localStorage, tillDraftKey('other', 2, 7))).toBeNull()
    expect(loadTillDraft(localStorage, tillDraftKey('acme', 1, 8))).toBeNull()
  })
  it('expires only editable drafts and fails closed on corrupt saved checkout', () => {
    const key = tillDraftKey('acme', 1, 7)
    localStorage.setItem(key, JSON.stringify({ version: 1, updatedAt: 1, draft: saleDraft() }))
    expect(loadTillDraft(localStorage, key)).toBeNull()
    localStorage.setItem(key, '{invalid')
    expect(() => loadTillDraft(localStorage, key)).toThrow('Do not repeat')
  })
  it('signout removes editable drafts but keeps immutable request journal without cart/customer UI', () => {
    const key = tillDraftKey('acme', 1, 7)
    const second = tillDraftKey('acme', 1, 8)
    const draft = saleDraft(); draft.customerId = 'c1'; draft.pending = pending
    saveTillDraft(localStorage, key, draft)
    saveTillDraft(localStorage, second, saleDraft())
    clearTillDrafts(localStorage)
    expect(loadTillDraft(localStorage, key)).toEqual({ ...emptyTillDraft(), pending })
    expect(loadTillDraft(localStorage, second)).toBeNull()
  })
  it('never confirms an envelope without a matching concrete receipt', () => {
    const sale = { id: 's1', request_id: pending.request_id, receipt_number: 'CLD-1', grand_total_pesewas: 625 } as TillSale
    expect(confirmedSale(sale, pending.request_id)).toBe(sale)
    expect(() => confirmedSale({ ...sale, receipt_number: '' }, pending.request_id)).toThrow('unknown')
    expect(() => confirmedSale(sale, 'different-request')).toThrow('unknown')
  })
})

describe('Till HTTP boundary', () => {
  it('sends current staff headers and encoded search; never supplies an API key', async () => {
    const request = vi.fn().mockResolvedValue({ success: true, data: catalog })
    const api = { request } as unknown as ApiInstance
    let domain = 'acme'
    const service = createTillService(api, () => ({ 'x-company-domain': domain, Authorization: 'Bearer staff-token' }))
    await service.catalog('a & b')
    expect(request).toHaveBeenCalledWith('/api/pharmacy-till/catalog?q=a+%26+b&limit=40&offset=0', { method: 'GET', headers: { 'x-company-domain': 'acme', Authorization: 'Bearer staff-token' } })
    domain = 'other'
    await service.checkout(pending)
    expect(request).toHaveBeenLastCalledWith('/api/pharmacy-till/sales', { method: 'POST', headers: { 'x-company-domain': 'other', Authorization: 'Bearer staff-token' }, body: JSON.stringify(pending) })
  })
  it('rejects a false success envelope rather than pretending checkout succeeded', async () => {
    const request = vi.fn().mockResolvedValue({ success: false, message: 'Stock changed' })
    const api = { request } as unknown as ApiInstance
    await expect(createTillService(api, () => ({})).checkout(pending)).rejects.toThrow('Stock changed')
  })
})

describe('Till batch and payment helpers', () => {
  const line = (quantity: string) => ({
    key: 'l1', quantity, unitId: '', price: '1.00', discount: '0',
    product: { id: 'p', product_description: 'Amoxicillin', selling_price: '1.00', stock_qty: 20, batches: [
      { stockid: 'expired', quantity: 10, expiry: '2026-11-30' },
      { stockid: 'soon', quantity: 3, expiry: '2026-12-01' },
      { stockid: 'later', quantity: 10, expiry: '2027-06-01' },
      { stockid: 'none', quantity: 10 },
    ] },
    batches: [{ stockid: 'none', quantity: '' }, { stockid: 'later', quantity: '' }, { stockid: 'expired', quantity: '' }, { stockid: 'soon', quantity: '' }],
  }) as unknown as Parameters<typeof allocateBatches>[0]

  it('fills first-expiry-first-out, never from an expired batch', () => {
    const l = line('5')
    allocateBatches(l, new Date('2026-12-01T09:00:00Z'))
    expect(Object.fromEntries(l.batches.map(b => [b.stockid, b.quantity]))).toEqual({ expired: '', soon: '3', later: '2', none: '' })
  })

  it('puts the remainder after earlier split rows on the last payment', () => {
    const draft = { ...emptyTillDraft(), payments: [
      { methodId: 'momo', amount: '1.00', reference: '', subtypeId: '', field1: '', field2: '', field3: '' },
      { methodId: 'cash', amount: '9.99', reference: '', subtypeId: '', field1: '', field2: '', field3: '' },
    ] }
    expect(remainderForLastPayment(draft, 250)).toBe('1.50')
    expect(remainderForLastPayment(draft, 80)).toBe('')
  })
})
