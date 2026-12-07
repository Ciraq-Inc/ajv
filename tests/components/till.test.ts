import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { reactive } from 'vue'
import type { TillCatalog, TillCheckout, TillSale } from '~/services/till/tillService'
import { emptyTillDraft, loadTillDraft, saveTillDraft, tillDraftKey } from '~/utils/till'

const net = vi.hoisted(() => {
  const calls: { url: string; method: string; body?: TillCheckout }[] = []
  let respond: (url: string, method: string, body?: TillCheckout) => unknown
  return {
    calls,
    serve: (fn: typeof respond) => { respond = fn },
    request: vi.fn(async (url: string, options: { method?: string; body?: string } = {}) => {
      const method = options.method || 'GET'
      const body = options.body ? JSON.parse(options.body) : undefined
      calls.push({ url, method, body })
      const data = await respond(url, method, body)
      if (data instanceof Error) throw data
      return { success: true, data }
    }),
  }
})
vi.mock('~/composables/useApi', () => ({ useApi: () => ({ request: net.request }) }))
vi.mock('~/stores/company', () => ({
  useCompanyStore: () => ({
    get currentUser() { return session.user },
    get currentCompany() { return session.company },
    get isLoggedIn() { return !!session.user && !!session.token },
    get userRole() { return session.role },
    getCompanyDomain: () => session.domain,
    getApiHeaders: () => ({ 'x-company-domain': session.domain, Authorization: `Bearer ${session.token}` }),
    $reset: () => { session.user = null; session.token = '' },
  }),
}))
import Till from '~/pages/[pharmacy]/services/till.vue'

const session = reactive({ user: { id: 7 } as { id: number } | null, company: { id: 1 }, token: 'staff', domain: 'acme', role: 'cashier' })
const catalog: TillCatalog = { products: [{ id: 'p1', product_description: 'Paracetamol', unit: 'tablet', selling_price: '1.25', stock_qty: 10 }], payment_methods: [{ id: 'cash', name: 'Cash', is_cash: true }, { id: 'momo', name: 'Mobile money' }], insurance_payers: [], permissions: { discounts: false, price_override: false }, synced_at: '2026-11-30T10:00:00Z' }
const sale = (requestId: string): TillSale => ({ id: 's1', request_id: requestId, receipt_number: 'CLD-0001', sale_date: '2026-11-30T11:00:00Z', cashier_name: 'Ama', customer_id: null, customer_name: 'Walk-in', items: [{ product_id: 'p1', product_description: 'Paracetamol', quantity: 1, unit: 'tablet', unit_price_pesewas: 125, line_total_pesewas: 125 }], subtotal_pesewas: 125, discount_pesewas: 0, tax_pesewas: 0, grand_total_pesewas: 125, amount_paid_pesewas: 125, balance_due_pesewas: 0, payments: [{ method_id: 'cash', amount_pesewas: 125 }], import_status: 'pending' })
const failure = (message: string, status = 0, rejected = false) => Object.assign(new Error(message), { status, ...(rejected ? { body: { checkout_outcome: 'rejected' } } : {}) })
const key = tillDraftKey('acme', 1, 7)
let wrappers: VueWrapper[] = []
let lockQueues = new Map<string, Promise<unknown>>()
let responder: (url: string, method: string, body?: TillCheckout) => unknown
const defaultRespond = (url: string, method: string, body?: TillCheckout) => {
  if (url.includes('/catalog?')) return catalog
  if (url.includes('/customers?')) return [{ id: 'c1', fname: 'Kofi', lname: 'Mensah', tel: '0241234567' }]
  if (url.includes('/sales/request/')) return failure('Not found', 404)
  if (url === '/api/pharmacy-till/sales' && method === 'POST') return sale(body!.request_id)
  if (url === '/api/pharmacy-till/sales/s1') return { ...sale('history-request'), import_status: 'imported', local_receipt_number: 'LOCAL-1' }
  if (url.includes('/sales?')) return [sale('history-request')]
  throw new Error(`Unexpected request ${method} ${url}`)
}
const open = async () => { const wrapper = mount(Till); wrappers.push(wrapper); await flushPromises(); return wrapper }
const button = (wrapper: VueWrapper, text: string) => wrapper.findAll('button').find(node => node.text() === text)!
const label = (wrapper: VueWrapper, text: string) => wrapper.findAll('label').find(node => node.text().startsWith(text))!
const searchProduct = async (wrapper: VueWrapper, term = 'Paracetamol') => {
  // Wait for the live (debounced) search; Enter would add the first result straight away.
  await wrapper.find('#till-product-search').setValue(term)
  await new Promise(resolve => setTimeout(resolve, 230))
  await flushPromises()
}
const selectCustomer = async (wrapper: VueWrapper, id: string) => {
  const changeBtn = button(wrapper, 'Change')
  if (changeBtn) await changeBtn.trigger('click')
  await label(wrapper, 'Select customer').find('select').setValue(id)
}
const prepare = async (wrapper: VueWrapper, amount = '1.25') => {
  await searchProduct(wrapper, 'Paracetamol')
  await wrapper.find('button[aria-label="Add Paracetamol"]').trigger('click')
  await button(wrapper, 'Proceed to pay →').trigger('click')
  await button(wrapper, 'Cash').trigger('click')
  // A single payment carries the whole total; a different amount means splitting.
  const field = () => wrapper.find('#till-pay-amount')
  if (!field().exists()) {
    if (amount === '1.25') return
    await button(wrapper, 'Split payment').trigger('click')
  }
  await field().setValue(amount)
}
// Pay step → review (the receipt preview) → Confirm sale. Stops on the pay step if review refuses.
const confirmSale = async (wrapper: VueWrapper) => {
  if (!wrapper.find('#till-confirm-sale').exists()) await button(wrapper, 'Review sale →').trigger('click')
  await flushPromises()
  const confirm = wrapper.find('#till-confirm-sale')
  if (confirm.exists()) await confirm.trigger('click')
  await flushPromises()
}

beforeEach(() => {
  localStorage.clear()
  lockQueues = new Map()
  Object.defineProperty(navigator, 'locks', { configurable: true, value: {
    request: (name: string, callback: () => unknown) => {
      const result = (lockQueues.get(name) || Promise.resolve()).then(callback)
      lockQueues.set(name, result.catch(() => undefined))
      return result
    },
  } })
  session.user = { id: 7 }; session.company = { id: 1 }; session.domain = 'acme'; session.role = 'cashier'; session.token = 'staff'
  net.calls.length = 0
  responder = defaultRespond
  net.serve((...args) => responder(...args))
  vi.stubGlobal('definePageMeta', vi.fn())
})
afterEach(async () => {
  wrappers.forEach(wrapper => wrapper.unmount()); wrappers = []
  await flushPromises()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('mobile Till page', () => {
  it('uses search-first catalog, compact product card, and accessible inline controls without modal or horizontal tables', async () => {
    const wrapper = await open()
    expect(wrapper.findAll('article.result-row')).toHaveLength(0)
    expect(wrapper.text()).toContain('Type a product name or SKU above')
    await searchProduct(wrapper, 'Paracetamol')
    expect(wrapper.findAll('article.result-row')).toHaveLength(1)
    expect(wrapper.find('table').exists()).toBe(false)
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="Add Paracetamol"]').exists()).toBe(true)
    await prepare(wrapper, '0.63')
    expect(wrapper.find('article.compact-product-card').exists()).toBe(true)
    await label(wrapper, 'Quantity').find('input').setValue('0.5')
    expect(wrapper.find('.checkout-bar').text()).toContain('GH₵0.63')
    await confirmSale(wrapper)
    await flushPromises()
    expect(net.calls.find(call => call.method === 'POST')?.body?.items[0]?.quantity).toBe(0.5)
    expect(wrapper.text()).toContain('Receipt CLD-0001')
    expect(wrapper.text()).toContain('Awaiting local import')
  })
  it('retains a failed validation draft and displays the actual server rejection', async () => {
    responder = (url, method, body) => method === 'POST' ? failure('Stock changed; refresh catalog.', 422, true) : defaultRespond(url, method, body)
    const wrapper = await open(); await prepare(wrapper)
    await confirmSale(wrapper); await flushPromises()
    expect(wrapper.text()).toContain('Stock changed; refresh catalog.')
    expect(wrapper.text()).not.toContain('Receipt CLD-0001')
    expect(loadTillDraft(localStorage, key)?.lines).toHaveLength(1)
    expect(loadTillDraft(localStorage, key)?.pending).toBeNull()
    expect(label(wrapper, 'Quantity').find('input').attributes('disabled')).toBeUndefined()
  })
  it('preserves unknown request UUID and payload, checks status before same-payload retry', async () => {
    let posts = 0
    responder = (url, method, body) => method === 'POST' && ++posts === 1 ? failure('Connection lost') : defaultRespond(url, method, body)
    const wrapper = await open(); await prepare(wrapper)
    await confirmSale(wrapper); await flushPromises()
    const first = net.calls.find(call => call.method === 'POST')!.body!
    expect(wrapper.text()).toContain('Outcome unknown')
    expect(wrapper.find('.pending').text()).toContain(first.request_id)
    expect(loadTillDraft(localStorage, key)?.pending).toEqual(first)
    expect(wrapper.find('.cart-line').attributes('disabled')).toBeDefined()
    await button(wrapper, 'Retry same checkout').trigger('click'); await flushPromises()
    const requests = net.calls.filter(call => call.url.includes('/sales'))
    expect(requests.map(call => call.method)).toEqual(['POST', 'GET', 'POST'])
    expect(requests[1]!.url).toContain(`/request/${first.request_id}`)
    expect(requests[2]!.body).toEqual(first)
    expect(wrapper.text()).toContain('Receipt CLD-0001')
  })
  it('does not retransmit if status lookup returns a committed receipt', async () => {
    const wrapper = await open(); await prepare(wrapper)
    responder = (url, method, body) => method === 'POST' ? failure('Timeout') : defaultRespond(url, method, body)
    await confirmSale(wrapper); await flushPromises()
    const request = loadTillDraft(localStorage, key)!.pending!
    responder = (url, method, body) => url.includes('/sales/request/') ? sale(request.request_id) : defaultRespond(url, method, body)
    await button(wrapper, 'Retry same checkout').trigger('click'); await flushPromises()
    expect(net.calls.filter(call => call.method === 'POST')).toHaveLength(1)
    expect(wrapper.text()).toContain('Receipt CLD-0001')
  })
  it('restores unresolved checkout across refresh without automatically charging again', async () => {
    const draft = emptyTillDraft()
    draft.pending = { request_id: 'saved-request', customer_id: null, items: [{ product_id: 'p1', quantity: 1 }], payments: [{ method_id: 'cash', amount_pesewas: 125 }], payment_type: 1 }
    saveTillDraft(localStorage, key, draft)
    const wrapper = await open()
    expect(wrapper.text()).toContain('saved-request')
    expect(net.calls.some(call => call.url.includes('/sales/request/saved-request'))).toBe(true)
    expect(net.calls.some(call => call.method === 'POST')).toBe(false)
    expect(loadTillDraft(localStorage, key)?.pending).toEqual(draft.pending)
  })
  it('blocks retry when status cannot be established and never accepts a receipt-less response', async () => {
    const wrapper = await open(); await prepare(wrapper)
    responder = (url, method, body) => method === 'POST' ? { success: true } : url.includes('/sales/request/') ? failure('Status unavailable', 503) : defaultRespond(url, method, body)
    await confirmSale(wrapper); await flushPromises()
    expect(wrapper.text()).toContain('Outcome unknown')
    await button(wrapper, 'Retry same checkout').trigger('click'); await flushPromises()
    expect(net.calls.filter(call => call.method === 'POST')).toHaveLength(1)
    expect(wrapper.text()).toContain('Status unavailable')
    expect(wrapper.text()).not.toContain('Sale confirmed by the server')
  })
  it('does not invent refreshed stock when catalog refresh fails after committed checkout', async () => {
    let committed = false
    responder = (url, method, body) => {
      if (method === 'POST') { committed = true; return sale(body!.request_id) }
      if (committed && url.includes('/catalog?')) return failure('Catalog offline')
      return defaultRespond(url, method, body)
    }
    const wrapper = await open(); await prepare(wrapper)
    await confirmSale(wrapper); await flushPromises()
    expect(wrapper.text()).toContain('Receipt CLD-0001')
    expect(wrapper.text()).toContain('Catalog not refreshed: Catalog offline')
    await button(wrapper, 'Start new sale').trigger('click')
    await searchProduct(wrapper, 'Paracetamol')
    expect(wrapper.text()).toContain('10 in stock')
  })
  it('recovers editable drafts but isolates tenant switches and signout in memory', async () => {
    const wrapper = await open(); await prepare(wrapper)
    expect(loadTillDraft(localStorage, key)?.lines).toHaveLength(1)
    wrapper.unmount(); wrappers = []
    const restored = await open()
    expect(restored.findAll('.cart-line')).toHaveLength(1)
    session.company = { id: 2 }; session.domain = 'other'
    await flushPromises()
    expect(restored.findAll('.cart-line')).toHaveLength(0)
    session.user = null
    await flushPromises()
    expect(restored.text()).toContain('does not have Till access')
    expect(restored.find('input').exists()).toBe(false)
  })
  it.each(['third_party_poster', 'unknown', ''])('denies identity %s before catalog/customer requests', async role => {
    session.role = role
    const wrapper = await open()
    expect(wrapper.text()).toContain('does not have Till access')
    expect(net.calls).toHaveLength(0)
  })
  it('supports customer choice and responsive history receipt import status', async () => {
    const wrapper = await open()
    await selectCustomer(wrapper, 'c1')
    await button(wrapper, 'Sale history').trigger('click'); await flushPromises()
    expect(wrapper.find('.history-list').text()).toContain('CLD-0001')
    await button(wrapper, 'View receipt').trigger('click'); await flushPromises()
    expect(wrapper.find('.receipt').text()).toContain('Imported locally')
    expect(wrapper.find('.receipt').text()).toContain('LOCAL-1')
    expect(wrapper.find('table').exists()).toBe(false)
  })
  it('disables checkout when recovery storage cannot be written', async () => {
    const wrapper = await open()
    const storage = localStorage
    vi.stubGlobal('localStorage', {
      getItem: storage.getItem.bind(storage),
      setItem: () => { throw new Error('Quota') },
      removeItem: storage.removeItem.bind(storage),
      key: storage.key.bind(storage),
      clear: storage.clear.bind(storage),
      get length() { return storage.length },
    })
    await searchProduct(wrapper, 'Paracetamol')
    await wrapper.find('button[aria-label="Add Paracetamol"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('Checkout is disabled')
    expect(button(wrapper, 'Review sale →').attributes('disabled')).toBeDefined()
    expect(net.calls.some(call => call.method === 'POST')).toBe(false)
  })
  it('clears the visible cashier draft when another tab signs out', async () => {
    const wrapper = await open(); await prepare(wrapper)
    window.dispatchEvent(new StorageEvent('storage', { key: 'company_acme_token', oldValue: 'staff', newValue: null }))
    await flushPromises()
    expect(wrapper.text()).toContain('does not have Till access')
    expect(wrapper.find('.cart-line').exists()).toBe(false)
    expect(net.calls.some(call => call.method === 'POST')).toBe(false)
  })
  it('uses a unified sale workspace with inline search, cart summary, and step-by-step pay flow', async () => {
    const wrapper = await open()
    expect(wrapper.find('.mobile-cart-summary').text()).toContain('0 items')
    await searchProduct(wrapper, 'Paracetamol')
    await wrapper.find('button[aria-label="Add Paracetamol"]').trigger('click'); await flushPromises()
    expect(wrapper.find('.mobile-cart-summary').text()).toContain('1 item')
    expect(wrapper.find('.mobile-cart-summary').text()).toContain('GH₵1.25')
    await button(wrapper, 'Proceed to pay →').trigger('click')
    expect(wrapper.text()).toContain('Back to cart (1)')
    expect(wrapper.find('table').exists()).toBe(false)
  })
  it('serializes two instances and aborts the stale cart after the first commits', async () => {
    const first = await open(); await prepare(first); await flushPromises()
    const second = await open(); await flushPromises()
    // Refresh the first instance's observed revision without sharing any in-memory state.
    window.dispatchEvent(new StorageEvent('storage', { key, oldValue: null, newValue: localStorage.getItem(key) }))
    await flushPromises()
    const deferred = Promise.withResolvers<TillSale>()
    let submitted!: TillCheckout
    responder = (url, method, body) => {
      if (method === 'POST') { submitted = body!; return deferred.promise }
      return defaultRespond(url, method, body)
    }
    await confirmSale(first); await flushPromises()
    await confirmSale(second); await flushPromises()
    expect(net.calls.filter(call => call.method === 'POST')).toHaveLength(1)
    deferred.resolve(sale(submitted.request_id)); await flushPromises()
    expect(net.calls.filter(call => call.method === 'POST')).toHaveLength(1)
    expect(first.text()).toContain('Receipt CLD-0001')
    expect(second.text()).toContain('Another tab changed this sale')
    expect(second.findAll('.cart-line')).toHaveLength(0)
  })
  it.each([{ status: 409, rejected: true }, { status: 409, rejected: false }, { status: 422, rejected: false }])('uses explicit rejection marker, not HTTP $status alone ($rejected)', async ({ status, rejected }) => {
    responder = (url, method, body) => method === 'POST' ? failure('Checkout refused', status, rejected) : defaultRespond(url, method, body)
    const wrapper = await open(); await prepare(wrapper)
    await confirmSale(wrapper); await flushPromises()
    expect(!!loadTillDraft(localStorage, key)?.pending).toBe(!rejected)
    expect(wrapper.text().includes('Outcome unknown')).toBe(!rejected)
  })
  it('fails closed when browser Web Locks are unavailable', async () => {
    Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined })
    const wrapper = await open()
    expect(wrapper.text()).toContain('cannot safely coordinate checkout')
    expect(button(wrapper, 'Review sale →').attributes('disabled')).toBeDefined()
    expect(net.calls.some(call => call.method === 'POST')).toBe(false)
  })
  it('shows a sync-needed notice and disables credit when the customer debt is unverified', async () => {
    const wrapper = await open()
    await selectCustomer(wrapper, 'c1')
    expect(wrapper.text()).toContain('Credit unavailable')
    const credit = wrapper.findAll('.sale-type-toggle button').find(node => node.text().startsWith('Credit'))!
    expect(credit.attributes('disabled')).toBeDefined()
  })
})

it('takes cash received as a plain typed amount, with no suggested notes', async () => {
  const wrapper = await open()
  await prepare(wrapper)
  expect(wrapper.find('.cash-chips').exists()).toBe(false)
  expect(wrapper.findAll('.chip-btn').map(chip => chip.text())).not.toContain('Exact')
  expect(wrapper.find('.change-readout').text()).toBe('ChangeGH₵0.00')
  await label(wrapper, 'Cash received').find('input').setValue('5.00')
  expect(wrapper.find('.change-readout').text()).toBe('ChangeGH₵3.75')
})

it('keeps the cash field out of the way until the split cash part is settled, then works against it', async () => {
  const wrapper = await open()
  await prepare(wrapper)
  // Old figure typed before splitting.
  await label(wrapper, 'Cash received').find('input').setValue('1.25')
  await button(wrapper, 'Split payment').trigger('click')
  expect(wrapper.find('.cash-row').exists()).toBe(false)
  await wrapper.find('#till-pay-amount').setValue('0.50')
  expect(wrapper.find('.cash-row').exists()).toBe(false)
  await button(wrapper, 'Next method →').trigger('click')
  // Cash cannot be picked twice.
  expect(button(wrapper, 'Cash').attributes('disabled')).toBeDefined()
  await button(wrapper, 'Mobile money').trigger('click')
  expect(label(wrapper, 'Cash received').text()).toContain('cash part GH₵0.50')
  expect(wrapper.find('.change-readout').text()).toBe('ChangeGH₵0.75')
  await label(wrapper, 'Cash received').find('input').setValue('0.20')
  expect(wrapper.find('.change-readout.is-short').text()).toBe('Short byGH₵0.30')
})

it('shows cash change and submits applied money separately from received cash', async () => {
  const wrapper = await open()
  await prepare(wrapper)
  await label(wrapper, 'Cash received').find('input').setValue('2.00')
  expect(wrapper.find('.change-readout').text()).toBe('ChangeGH₵0.75')
  await confirmSale(wrapper)
  await flushPromises()
  const request = net.calls.find(call => call.method === 'POST')!.body!
  expect(request.cash_tendered_pesewas).toBe(200)
  expect(request.payments[0]!.amount_pesewas).toBe(125)
})

it('refreshes the customer discount before saving an immutable checkout', async () => {
  const wrapper = await open()
  await prepare(wrapper)
  await selectCustomer(wrapper, 'c1')
  await flushPromises()
  responder = (url, method, body) => url.includes('/customers?')
    ? [{ id: 'c1', fname: 'Kofi', lname: 'Mensah', sdiscount: 10 }]
    : defaultRespond(url, method, body)
  await confirmSale(wrapper)
  await flushPromises()
  expect(wrapper.text()).toContain('Payments must not exceed')
  expect(net.calls.filter(call => call.method === 'POST')).toEqual([])
  expect(loadTillDraft(localStorage, key)?.pending).toBeNull()
})

it('auto-searches on the second character without a search button and auto-allocates FEFO batches', async () => {
  vi.useFakeTimers()
  const batchedCatalog: TillCatalog = {
    ...catalog,
    products: [{
      id: 'p2',
      product_description: 'Amoxicillin',
      unit: 'pack',
      selling_price: '10.00',
      stock_qty: 8,
      has_multi_expiry_date: true,
      batches: [
        // Relative to today: fixed dates quietly expire and FEFO then (rightly) skips the "early" batch.
        { stockid: 'b-late', quantity: 5, expiry: new Date(Date.now() + 400 * 864e5).toISOString().slice(0, 10) },
        { stockid: 'b-early', quantity: 3, expiry: new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10), promoval: 10, ispercentage: true },
      ],
    }],
  }
  responder = (url, method, body) => url.includes('/catalog?') ? batchedCatalog : defaultRespond(url, method, body)
  const wrapper = await open()
  const callsBefore = net.calls.filter(c => c.url.includes('/catalog?')).length
  await wrapper.find('#till-product-search').setValue('A')
  vi.advanceTimersByTime(250)
  await flushPromises()
  expect(net.calls.filter(c => c.url.includes('/catalog?')).length).toBe(callsBefore)

  await wrapper.find('#till-product-search').setValue('Am')
  vi.advanceTimersByTime(250)
  await flushPromises()
  expect(net.calls.filter(c => c.url.includes('/catalog?')).length).toBe(callsBefore + 1)
  expect(wrapper.findAll('article.result-row')).toHaveLength(1)

  await wrapper.find('button[aria-label="Add Amoxicillin"]').trigger('click')
  await flushPromises()
  const draft = loadTillDraft(localStorage, key)!
  expect(draft.lines[0]!.batches.find(b => b.stockid === 'b-early')?.quantity).toBe('1')
  expect(draft.lines[0]!.batches.find(b => b.stockid === 'b-late')?.quantity).toBe('')
  vi.useRealTimers()
})

it('searches as you type on a phone keyboard that is still composing the word', async () => {
  vi.useFakeTimers()
  const wrapper = await open()
  const callsBefore = net.calls.filter(c => c.url.includes('/catalog?')).length
  const input = wrapper.find('#till-product-search')
  const element = input.element as HTMLInputElement
  await input.trigger('compositionstart')
  element.value = 'Para'
  await input.trigger('input')
  vi.advanceTimersByTime(250)
  await flushPromises()
  expect(net.calls.filter(c => c.url.includes('/catalog?')).length).toBe(callsBefore + 1)
  expect(net.calls.filter(c => c.url.includes('/catalog?')).at(-1)!.url).toContain('Para')
  vi.useRealTimers()
})

it('removes one product from the cart with its own remove button and keeps the rest', async () => {
  const two: TillCatalog = { ...catalog, products: [...catalog.products, { ...catalog.products[0]!, id: 'p9', product_description: 'Ibuprofen' }] }
  responder = (url, method, body) => url.includes('/catalog?') ? two : defaultRespond(url, method, body)
  const wrapper = await open()
  await searchProduct(wrapper, 'Pa')
  await wrapper.find('button[aria-label="Add Paracetamol"]').trigger('click'); await flushPromises()
  await searchProduct(wrapper, 'Ib')
  await wrapper.find('button[aria-label="Add Ibuprofen"]').trigger('click'); await flushPromises()
  expect(loadTillDraft(localStorage, key)!.lines).toHaveLength(2)
  await wrapper.find('button.line-remove[aria-label="Remove Paracetamol"]').trigger('click'); await flushPromises()
  const lines = loadTillDraft(localStorage, key)!.lines
  expect(lines).toHaveLength(1)
  expect(lines[0]!.product.product_description).toBe('Ibuprofen')
})

it('+1 on a product already in the cart adds one more instead of doing nothing', async () => {
  const wrapper = await open()
  await searchProduct(wrapper, 'Paracetamol')
  await wrapper.find('button[aria-label="Add Paracetamol"]').trigger('click'); await flushPromises()
  await searchProduct(wrapper, 'Paracetamol')
  const again = wrapper.find('button[aria-label="Add Paracetamol"]')
  expect(again.text()).toBe('+1')
  await again.trigger('click'); await flushPromises()
  expect(wrapper.find('.mobile-cart-summary').text()).toContain('GH₵2.50')
})

it('asks for a payment amount only when splitting a paid sale', async () => {
  const wrapper = await open()
  await prepare(wrapper)
  expect(wrapper.find('#till-pay-amount').exists()).toBe(false)
  await button(wrapper, 'Split payment').trigger('click')
  await wrapper.find('#till-pay-amount').setValue('0.50')
  await button(wrapper, 'Cancel split').trigger('click')
  expect(wrapper.find('#till-pay-amount').exists()).toBe(false)
  await confirmSale(wrapper)
  await flushPromises()
  const request = net.calls.find(call => call.method === 'POST')!.body!
  expect(request.payments).toEqual([expect.objectContaining({ amount_pesewas: 125 })])
})

it('splits a paid sale: first amount typed, the second method takes the rest', async () => {
  const wrapper = await open()
  await prepare(wrapper, '0.50')
  await button(wrapper, 'Next method →').trigger('click')
  await button(wrapper, 'Mobile money').trigger('click')
  expect(wrapper.find('.split-pills').text()).toContain('Cash · GH₵0.50')
  expect((wrapper.find('#till-pay-amount').element as HTMLInputElement).value).toBe('0.75')
  await confirmSale(wrapper)
  await flushPromises()
  const request = net.calls.find(call => call.method === 'POST')!.body!
  expect(request.payments.map((payment: { amount_pesewas: number }) => payment.amount_pesewas)).toEqual([50, 75])
})

it('says which split payment still needs a method instead of a generic error', async () => {
  const wrapper = await open()
  await prepare(wrapper, '0.50')
  await button(wrapper, 'Next method →').trigger('click')
  expect(wrapper.find('.method-prompt').text()).toBe('Choose a method for the remaining GH₵0.75.')
  await confirmSale(wrapper)
  await flushPromises()
  expect(wrapper.text()).toContain('Choose a payment method for the GH₵0.75 payment.')
  expect(net.calls.some(call => call.method === 'POST')).toBe(false)
})

it('undoing a split before the second method is picked goes back to one full payment on the first method', async () => {
  const wrapper = await open()
  await prepare(wrapper, '0.50')
  await button(wrapper, 'Next method →').trigger('click')
  await wrapper.find('button[aria-label="Remove split"]').trigger('click')
  await flushPromises()
  expect(wrapper.find('.method-chips .chip-btn.is-active').text()).toBe('Cash')
  expect(wrapper.find('#till-pay-amount').exists()).toBe(false)
  await confirmSale(wrapper)
  await flushPromises()
  const request = net.calls.find(call => call.method === 'POST')!.body!
  expect(request.payments).toEqual([expect.objectContaining({ method_id: 'cash', amount_pesewas: 125 })])
})

it('says POS is not set up and blocks payment when RigelOS never sent the Till catalog', async () => {
  responder = (url, method, body) => url.includes('/catalog?') ? { ...catalog, synced_at: null } : defaultRespond(url, method, body)
  const wrapper = mount(Till, { attachTo: document.body }); wrappers.push(wrapper); await flushPromises()
  expect(wrapper.find('.sync-status').text()).toBe('Not set up · Retry')
  expect(wrapper.find('.not-set-up').text()).toContain("POS isn't set up for this pharmacy yet")
  await searchProduct(wrapper, 'Paracetamol')
  await wrapper.find('button[aria-label="Add Paracetamol"]').trigger('click')
  expect(button(wrapper, 'Proceed to pay →').attributes('disabled')).toBeDefined()
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', code: 'F10', bubbles: true, cancelable: true })); await flushPromises()
  expect(button(wrapper, '← Back to cart (1)').isVisible()).toBe(false)
  expect(button(wrapper, 'Proceed to pay →').isVisible()).toBe(true)
})

it('re-fits the payment amount when the cart changes after a method was chosen', async () => {
  const wrapper = await open()
  await prepare(wrapper)
  await button(wrapper, '← Back to cart (1)').trigger('click')
  await searchProduct(wrapper, 'Paracetamol')
  await wrapper.find('button[aria-label="Add Paracetamol"]').trigger('click'); await flushPromises()
  await button(wrapper, 'Proceed to pay →').trigger('click'); await flushPromises()
  await confirmSale(wrapper)
  await flushPromises()
  const request = net.calls.find(call => call.method === 'POST')!.body!
  expect(request.payments[0]!.amount_pesewas).toBe(250)
})

describe('credit sales keep their own payments', () => {
  const creditCustomer = { id: 'c1', fname: 'Kofi', lname: 'Mensah', tel: '0241234567', credit_balance_synced: true, credit_limit: 0, current_balance: 0 }
  beforeEach(() => {
    responder = (url, method, body) => url.includes('/customers?') ? [creditCustomer] : defaultRespond(url, method, body)
  })
  const creditButton = (wrapper: VueWrapper) => wrapper.findAll('.sale-type-toggle button').find(node => node.text().startsWith('Credit'))!
  const addOne = async (wrapper: VueWrapper) => {
    await searchProduct(wrapper, 'Paracetamol')
    await wrapper.find('button[aria-label="Add Paracetamol"]').trigger('click'); await flushPromises()
  }

  it('switching a paid sale to credit drops the automatic cash payment', async () => {
    const wrapper = await open()
    await addOne(wrapper)
    await button(wrapper, 'Proceed to pay →').trigger('click'); await flushPromises()
    await button(wrapper, '← Back to cart (1)').trigger('click'); await flushPromises()
    await selectCustomer(wrapper, 'c1'); await flushPromises()
    await creditButton(wrapper).trigger('click'); await flushPromises()
    await button(wrapper, 'Proceed to pay →').trigger('click'); await flushPromises()
    await confirmSale(wrapper)
    const request = net.calls.find(call => call.method === 'POST')!.body!
    expect(request.payment_type).toBe(3)
    expect(request.payments).toEqual([])
  })

  it('tapping a method on a credit sale does not fill in the full total', async () => {
    const wrapper = await open()
    await addOne(wrapper)
    await selectCustomer(wrapper, 'c1'); await flushPromises()
    await creditButton(wrapper).trigger('click'); await flushPromises()
    await button(wrapper, 'Proceed to pay →').trigger('click'); await flushPromises()
    await button(wrapper, 'Cash').trigger('click'); await flushPromises()
    expect((wrapper.find('#till-pay-amount').element as HTMLInputElement).value).toBe('')
    await confirmSale(wrapper)
    const request = net.calls.find(call => call.method === 'POST')!.body!
    expect(request.payment_type).toBe(3)
    expect(request.payments).toEqual([])
  })

  it('"No upfront payment" removes a part-payment the cashier no longer wants', async () => {
    const wrapper = await open()
    await addOne(wrapper)
    await selectCustomer(wrapper, 'c1'); await flushPromises()
    await creditButton(wrapper).trigger('click'); await flushPromises()
    await button(wrapper, 'Proceed to pay →').trigger('click'); await flushPromises()
    await button(wrapper, 'Cash').trigger('click')
    await wrapper.find('#till-pay-amount').setValue('0.50')
    await button(wrapper, 'No upfront payment').trigger('click'); await flushPromises()
    await confirmSale(wrapper)
    const request = net.calls.find(call => call.method === 'POST')!.body!
    expect(request.payments).toEqual([])
  })

  it('keeps a typed credit part-payment when the cashier goes back and the cart grows', async () => {
    const wrapper = await open()
    await addOne(wrapper)
    await selectCustomer(wrapper, 'c1'); await flushPromises()
    await creditButton(wrapper).trigger('click'); await flushPromises()
    await button(wrapper, 'Proceed to pay →').trigger('click'); await flushPromises()
    await button(wrapper, 'Cash').trigger('click')
    await wrapper.find('#till-pay-amount').setValue('0.50')
    await button(wrapper, '← Back to cart (1)').trigger('click'); await flushPromises()
    await addOne(wrapper)
    await button(wrapper, 'Proceed to pay →').trigger('click'); await flushPromises()
    expect((wrapper.find('#till-pay-amount').element as HTMLInputElement).value).toBe('0.50')
    await confirmSale(wrapper)
    const request = net.calls.find(call => call.method === 'POST')!.body!
    expect(request.payment_type).toBe(3)
    expect(request.payments).toEqual([{ method_id: 'cash', amount_pesewas: 50 }])
  })
})

it('prints the pharmacy name and phone on the receipt', async () => {
  session.company = { id: 1, name: 'Acme Pharmacy', tel1: '0302000000' } as typeof session.company
  const wrapper = await open()
  await prepare(wrapper)
  await confirmSale(wrapper)
  await flushPromises()
  const header = wrapper.find('.receipt-pharmacy')
  expect(header.text()).toContain('Acme Pharmacy')
  expect(header.text()).toContain('Tel: 0302000000')
})

describe('RigelOS keyboard flow', () => {
  const twoProducts: TillCatalog = { ...catalog, products: [
    { id: 'p1', product_description: 'Paracetamol', unit: 'tablet', selling_price: '1.25', stock_qty: 10, barcode: '6001' },
    { id: 'p3', product_description: 'Paracetamol syrup', unit: 'bottle', selling_price: '12.00', stock_qty: 4, barcode: '6003' },
  ] }
  const press = (key: string, init: KeyboardEventInit = {}) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }))
  const enter = async (wrapper: VueWrapper, term: string) => {
    await wrapper.find('#till-product-search').setValue(term)
    await wrapper.find('form.search-bar').trigger('submit')
    await flushPromises()
  }
  const draftLines = () => loadTillDraft(localStorage, key)?.lines || []

  it('Enter adds the highlighted result, arrow keys move it, and new lines go on top', async () => {
    responder = (url, method, body) => url.includes('/catalog?') ? twoProducts : defaultRespond(url, method, body)
    const wrapper = await open()
    await enter(wrapper, 'Para')
    expect(wrapper.find('.mobile-cart-summary').text()).toContain('1 item')
    await searchProduct(wrapper, 'Para')
    // Results for "Para" are on screen now; move to the syrup and add it.
    await wrapper.find('#till-product-search').trigger('keydown', { key: 'ArrowDown' })
    expect(wrapper.find('.result-row.is-highlighted').text()).toContain('Paracetamol syrup')
    await wrapper.find('form.search-bar').trigger('submit'); await flushPromises()
    expect(draftLines().map(line => line.product.id)).toEqual(['p3', 'p1'])
  })

  it('a scanned barcode adds that exact product and keeps the search focused', async () => {
    responder = (url, method, body) => url.includes('/catalog?') ? twoProducts : defaultRespond(url, method, body)
    const wrapper = mount(Till, { attachTo: document.body }); wrappers.push(wrapper); await flushPromises()
    await enter(wrapper, '6003')
    expect(draftLines().map(line => line.product.id)).toEqual(['p3'])
    expect(document.activeElement?.id).toBe('till-product-search')
  })

  it('F10 opens payment on cash for the full total, Esc goes back, Alt+C needs a credit customer', async () => {
    const wrapper = await open()
    await enter(wrapper, 'Paracetamol')
    press('c', { altKey: true, code: 'KeyC' }); await flushPromises()
    expect(wrapper.text()).toContain('Credit needs a customer')
    press('F10'); await flushPromises()
    expect(wrapper.text()).toContain('← Back to cart (1)')
    expect(wrapper.findAll('.method-chips .chip-btn.is-active').map(node => node.text())).toEqual(['Cash'])
    // One payment covers the whole total, so its amount is not asked for.
    expect(wrapper.find('#till-pay-amount').exists()).toBe(false)
    press('Escape'); await flushPromises()
    expect(wrapper.find('#till-product-search').isVisible()).toBe(true)
    press('i', { altKey: true, code: 'KeyI' }); await flushPromises()
    expect(wrapper.find('.sale-type-toggle [aria-checked="true"]').text()).toContain('Insurance')
    expect(wrapper.find('.dosage-grid').exists()).toBe(true)
  })
})

it('shows the receipt to be as a final check, and only Confirm sale makes the sale', async () => {
  session.company = { id: 1, name: 'Acme Pharmacy' } as typeof session.company
  const wrapper = await open()
  await prepare(wrapper)
  await label(wrapper, 'Cash received').find('input').setValue('2.00')
  await button(wrapper, 'Review sale →').trigger('click'); await flushPromises()
  expect(net.calls.some(call => call.method === 'POST')).toBe(false)
  const preview = wrapper.find('.review-receipt')
  expect(preview.text()).toContain('Acme Pharmacy')
  expect(preview.text()).toContain('Paracetamol')
  expect(preview.text()).toContain('Walk-in')
  expect(preview.find('.review-payments').text()).toContain('Cash')
  expect(preview.find('.review-cash').text()).toContain('Change')
  expect(preview.find('.review-cash').text()).toContain('GH₵0.75')
  // Back returns to payment with nothing sent.
  await button(wrapper, '← Back to payment').trigger('click'); await flushPromises()
  expect(wrapper.find('.review-receipt').exists()).toBe(false)
  expect(net.calls.some(call => call.method === 'POST')).toBe(false)
  await confirmSale(wrapper)
  expect(net.calls.filter(call => call.method === 'POST')).toHaveLength(1)
  expect(wrapper.text()).toContain('Receipt CLD-0001')
})

it('stays on payment with the reason when the sale cannot be reviewed yet', async () => {
  const wrapper = await open()
  await prepare(wrapper)
  await label(wrapper, 'Cash received').find('input').setValue('1.00')
  await button(wrapper, 'Review sale →').trigger('click'); await flushPromises()
  expect(wrapper.find('.review-receipt').exists()).toBe(false)
  expect(wrapper.find('.toast').text()).toContain('Cash received is less than the applied cash amount.')
})

it('picks a method’s only option itself, so MOMO is not asked for twice', async () => {
  const momoCatalog: TillCatalog = { ...catalog, payment_methods: [
    { id: 'cash', name: 'Cash', is_cash: true },
    { id: 'momo', name: 'MOMO', subtypes: [{ id: 'momo-1', description: 'MOMO', field1: 'Name', allowf1: true }] },
    { id: 'card', name: 'Card', subtypes: [{ id: 'visa', description: 'Visa' }, { id: 'mc', description: 'Mastercard' }] },
  ] } as TillCatalog
  responder = (url, method, body) => url.includes('/catalog?') ? momoCatalog : defaultRespond(url, method, body)
  const wrapper = await open()
  await prepare(wrapper)
  await button(wrapper, 'MOMO').trigger('click')
  expect(wrapper.find('select').exists() && wrapper.text().includes('Select option')).toBe(false)
  expect(wrapper.find('.subtype-chips').exists()).toBe(false)
  await label(wrapper, 'Name').find('input').setValue('Ama Owusu')
  await confirmSale(wrapper)
  const request = net.calls.find(call => call.method === 'POST')!.body!
  expect(request.payments[0]).toMatchObject({ method_id: 'momo', details: { subtype_id: 'momo-1', field1: 'Ama Owusu' } })
})

it('offers a method’s options as buttons only when there is a real choice', async () => {
  const cardCatalog: TillCatalog = { ...catalog, payment_methods: [
    { id: 'cash', name: 'Cash', is_cash: true },
    { id: 'card', name: 'Card', subtypes: [{ id: 'visa', description: 'Visa' }, { id: 'mc', description: 'Mastercard' }] },
  ] } as TillCatalog
  responder = (url, method, body) => url.includes('/catalog?') ? cardCatalog : defaultRespond(url, method, body)
  const wrapper = await open()
  await prepare(wrapper)
  await button(wrapper, 'Card').trigger('click')
  expect(wrapper.findAll('.subtype-chips button').map(chip => chip.text())).toEqual(['Visa', 'Mastercard'])
  await button(wrapper, 'Mastercard').trigger('click')
  await confirmSale(wrapper)
  expect(net.calls.find(call => call.method === 'POST')!.body!.payments[0]).toMatchObject({ details: { subtype_id: 'mc' } })
})

it('clears toasts on their own after a few seconds', async () => {
  const wrapper = await open()
  vi.useFakeTimers()
  try {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', altKey: true, code: 'KeyC', bubbles: true, cancelable: true }))
    await flushPromises()
    expect(wrapper.find('.toast').text()).toContain('Credit needs a customer')
    vi.advanceTimersByTime(7900); await flushPromises()
    expect(wrapper.find('.toast').exists()).toBe(true)
    vi.advanceTimersByTime(200); await flushPromises()
    expect(wrapper.find('.toast').exists()).toBe(false)
  } finally { vi.useRealTimers() }
})
