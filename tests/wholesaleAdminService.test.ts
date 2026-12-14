import { describe, expect, it, vi } from 'vitest'
import { createWholesaleAdminService } from '../services/wholesale/wholesaleAdminService'

const makeApi = () => ({
  get: vi.fn().mockResolvedValue({ success: true, data: [] }),
  post: vi.fn().mockResolvedValue({ success: true, data: {} }),
  put: vi.fn().mockResolvedValue({ success: true, data: {} }),
  patch: vi.fn(),
  del: vi.fn(),
})

describe('wholesaleAdminService (shop model)', () => {
  it('reads the sourcing desk, shortages, supplier orders and summary', async () => {
    const api = makeApi()
    const service = createWholesaleAdminService(api as never)
    await service.getSourcing()
    await service.listShortages()
    await service.listSupplierOrders()
    await service.getSummary()
    await service.listRiders()
    expect(api.get.mock.calls.map((c) => c[0])).toEqual([
      '/api/wholesale/admin/sourcing',
      '/api/wholesale/admin/shortages',
      '/api/wholesale/admin/supplier-orders',
      '/api/wholesale/admin/summary',
      '/api/wholesale/admin/riders',
    ])
  })

  it('routes lines to a supplier, or all to suggested suppliers', async () => {
    const api = makeApi()
    const service = createWholesaleAdminService(api as never)
    await service.routeLines({ supplier_company_id: 7, line_ids: [1, 2] })
    await service.routeSuggested()
    expect(api.post).toHaveBeenNthCalledWith(1, '/api/wholesale/admin/sourcing/route', { supplier_company_id: 7, line_ids: [1, 2] })
    expect(api.post).toHaveBeenNthCalledWith(2, '/api/wholesale/admin/sourcing/route-suggested', {})
  })

  it('resolves a shortage with the chosen action only', async () => {
    const api = makeApi()
    const service = createWholesaleAdminService(api as never)
    await service.resolveShortage(5, { action: 'refund' })
    expect(api.post).toHaveBeenCalledWith('/api/wholesale/admin/shortages/5/resolve', { action: 'refund' })
  })

  it('settles an unrouted paid line by refund or hold', async () => {
    const api = makeApi()
    const service = createWholesaleAdminService(api as never)
    await service.resolveLine(374, { action: 'refund' })
    await service.resolveLine(374, { action: 'hold', reason: 'Restock' })
    expect(api.post.mock.calls).toEqual([
      ['/api/wholesale/admin/lines/374/resolve', { action: 'refund' }],
      ['/api/wholesale/admin/lines/374/resolve', { action: 'hold', reason: 'Restock' }],
    ])
  })

  it('assigns riders and advances supplier orders', async () => {
    const api = makeApi()
    const service = createWholesaleAdminService(api as never)
    await service.assignRider('so-1', 12)
    await service.markPickedUp('so-1')
    await service.markDelivered('so-1')
    expect(api.post.mock.calls).toEqual([
      ['/api/wholesale/admin/supplier-orders/so-1/assign-rider', { driver_id: 12 }],
      ['/api/wholesale/admin/supplier-orders/so-1/picked-up', {}],
      ['/api/wholesale/admin/supplier-orders/so-1/delivered', {}],
    ])
  })

  it('keeps access endpoints and drops quote-era calls', () => {
    const service = createWholesaleAdminService(makeApi() as never) as Record<string, unknown>
    expect(typeof service.listCompanies).toBe('function')
    expect(typeof service.updateCompanyAccess).toBe('function')
    for (const gone of ['aggregateRequests', 'sendOffers', 'markBatchOrdered', 'markBatchReceived', 'sweepExpiredOffers', 'listBatches', 'listRequests', 'distributeRequest']) {
      expect(service[gone]).toBeUndefined()
    }
  })
})
