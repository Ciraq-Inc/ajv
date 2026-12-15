import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

// Three slips an admin can make on the fulfilment workspace: clicking a next-step button twice,
// overriding a status without being asked, and recording a pharmacy price that is wildly off.
// HTTP is the boundary; the buttons are the public interface.
const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), request: vi.fn() }))
const route = vi.hoisted(() => ({ query: { requestId: '5' } as Record<string, unknown>, path: '/admin/fulfillment/order-requests' }))
const adminStore = vi.hoisted(() => ({ isSuperAdmin: true, hasRole: () => true, user: { id: 1 } }))

vi.stubGlobal('definePageMeta', vi.fn())
vi.stubGlobal('useApi', () => http)
vi.stubGlobal('useRuntimeConfig', () => ({ public: { apiBase: 'http://api.test' } }))
vi.mock('~/composables/useApi', () => ({ useApi: () => http }))
vi.mock('~/stores/admin', () => ({ useAdminStore: () => adminStore }))
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

import * as formatters from '~/composables/useOrderRequestFormatters'
import OrderRequestsPage from '~/pages/admin/fulfillment/order-requests.vue'

for (const [name, fn] of Object.entries(formatters)) vi.stubGlobal(name, fn)

const stubs = { Teleport: true, Icon: true, NuxtLink: true, ClientOnly: true }
let wrapper: ReturnType<typeof mount>

const request = (over: Record<string, unknown> = {}) => ({
  id: 5,
  status: 'composing',
  admin_notes: '',
  items: [{ id: 9, product_name: 'Panadol Extra', quantity: 2, unit_price: 5, resolution_status: 'resolved' }],
  decisions: [],
  ...over,
})
const entry = () => ({
  pharmacy_id: 21,
  pharmacy_name: 'Healthway Pharmacy',
  phone: '0241234567',
  queue_state: 'awaiting_response',
  fully_covers_request: true,
  distance_km: 1.5,
  covered: [{ item_id: 9, matched_product_id: 77 }],
  coverage_items: [{ item_id: 9, unit_price: 4.5 }],
})

type Handler = (url: string, method: string) => unknown
let handler: Handler | undefined
const open = async (over: Record<string, unknown> = {}, queue: unknown[] = []) => {
  const detail = request(over)
  http.request.mockImplementation(async (url: string, opts: { method?: string }) => {
    const method = opts?.method ?? 'GET'
    const custom = handler?.(url, method)
    if (custom !== undefined) return custom
    if (url === '/api/order-requests/admin/5' && method === 'GET') return { success: true, data: detail }
    if (url === '/api/order-requests/admin/5/status') return { success: true, message: 'Status changed' }
    if (url === '/api/order-requests/admin/5/process') return { success: true, data: { request: detail, status: detail.status, pharmacy_queue: queue } }
    return { success: true, data: [], message: 'done' }
  })
  wrapper = mount(OrderRequestsPage, { global: { stubs } })
  await flushPromises()
  await flushPromises()
}
const calls = (re: RegExp, method?: string) =>
  http.request.mock.calls.filter(([url, o]) => re.test(url) && (!method || (o?.method ?? 'GET') === method))
const body = (call: unknown[]) => JSON.parse((call[1] as { body: string }).body)
const button = (label: RegExp) => wrapper.findAll('button').find((b) => label.test(b.text()))!
const dialog = () => wrapper.find('[role="alertdialog"]')
const answer = async (label: RegExp) => {
  await dialog().findAll('button').find((b) => label.test(b.text()))!.trigger('click')
  await flushPromises()
}

beforeEach(() => {
  vi.clearAllMocks()
  handler = undefined
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  http.get.mockResolvedValue({ success: true, data: [] })
})
afterEach(() => wrapper?.unmount())

describe('next step: clicked twice', () => {
  it('moves the request once when Start Composing is clicked twice before the first answer', async () => {
    await open({ status: 'pending' })
    let release: (v: unknown) => void = () => {}
    handler = (url, method) =>
      url === '/api/order-requests/admin/5/status' && method === 'PUT'
        ? new Promise((resolve) => { release = resolve })
        : undefined

    const start = button(/start composing/i)
    void start.trigger('click')
    void start.trigger('click')
    await flushPromises()
    release({ success: true, message: 'Status changed' })
    await flushPromises()

    expect(calls(/\/5\/status/, 'PUT')).toHaveLength(1)
    expect(calls(/\/5\/process/, 'POST')).toHaveLength(1)
  })
})

describe('overriding the status', () => {
  const openOverride = async (over: Record<string, unknown> = {}) => {
    await open(over)
    await button(/override status/i).trigger('click')
    await wrapper.find('select.header-status-override-select').setValue('delivered')
  }

  it('asks first, and changes nothing until the admin agrees', async () => {
    await openOverride({ status: 'payment_pending' })

    await button(/^apply$/i).trigger('click')
    await flushPromises()

    expect(dialog().exists()).toBe(true)
    expect(dialog().text()).toMatch(/delivered/i)
    expect(calls(/\/5\/status/, 'PUT')).toHaveLength(0)

    await answer(/yes/i)

    expect(calls(/\/5\/status/, 'PUT').map(body)).toEqual([expect.objectContaining({ status: 'delivered', force: true })])
  })

  it('does nothing when the admin backs out', async () => {
    await openOverride({ status: 'payment_pending' })

    await button(/^apply$/i).trigger('click')
    await flushPromises()
    await answer(/cancel|no|keep/i)

    expect(calls(/\/5\/status/, 'PUT')).toHaveLength(0)
  })

  it('shows the server reason when an unpaid order is refused', async () => {
    await openOverride({ status: 'payment_pending' })
    handler = (url, method) => {
      if (url === '/api/order-requests/admin/5/status' && method === 'PUT') throw new Error('This order has not been paid yet.')
      return undefined
    }

    await button(/^apply$/i).trigger('click')
    await flushPromises()
    await answer(/yes/i)

    expect(wrapper.text()).toContain('This order has not been paid yet.')
  })
})

describe('recording a pharmacy price that looks wrong', () => {
  const tooHigh = () => Object.assign(new Error('Price looks far too high'), { status: 409, body: { code: 'PRICE_VERY_HIGH', message: 'GHS 99999.00 a unit looks far too high.' } })
  const openModal = async () => {
    await open({ status: 'sourcing' }, [entry()])
    await wrapper.find('button.outreach-btn--confirm').trigger('click')
    await flushPromises()
    await button(/submit response/i).trigger('click')
    await flushPromises()
  }

  it('asks the admin to confirm, then sends the same price with confirm_price', async () => {
    let first = true
    handler = (url, method) => {
      if (/\/items\/9\/allocations/.test(url) && method === 'POST' && first) { first = false; throw tooHigh() }
      return undefined
    }

    await openModal()

    expect(dialog().exists()).toBe(true)
    expect(dialog().text()).toContain('looks far too high')
    expect(calls(/allocations/, 'POST')).toHaveLength(1)

    await answer(/yes/i)

    const sent = calls(/allocations/, 'POST').map(body)
    expect(sent).toHaveLength(2)
    expect(sent[0].confirm_price).toBeUndefined()
    expect(sent[1]).toEqual(expect.objectContaining({ unit_price: 4.5, confirm_price: true }))
  })

  it('records nothing more when the admin backs out', async () => {
    handler = (url, method) => {
      if (/\/items\/9\/allocations/.test(url) && method === 'POST') throw tooHigh()
      return undefined
    }

    await openModal()
    await answer(/cancel|no|fix/i)

    expect(calls(/allocations/, 'POST')).toHaveLength(1)
  })

  it('logs the pharmacy contact once even when the price needs confirming', async () => {
    let first = true
    handler = (url, method) => {
      if (/\/items\/9\/allocations/.test(url) && method === 'POST' && first) { first = false; throw tooHigh() }
      return undefined
    }

    await openModal()
    await answer(/yes/i)

    expect(calls(/\/admin\/5\/contact\//, 'POST')).toHaveLength(1)
  })
})
