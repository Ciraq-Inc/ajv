import { describe, expect, it, vi } from 'vitest'
import { createDeveloperPortalService } from '~/services/developerPortal/developerPortalService'
import { createHmsIntegrationService } from '~/services/hmsIntegration/hmsIntegrationService'

describe('API key expiration extension services', () => {
  it('calls admin company-scoped and platform-scoped expiration endpoints via PATCH', async () => {
    const api = {
      get: vi.fn(),
      post: vi.fn(),
      patch: vi.fn().mockResolvedValue({ success: true, data: { id: 31 } }),
      delete: vi.fn(),
    } as any
    const svc = createDeveloperPortalService(api)

    await svc.extendKey(299, 31, { extend_days: 90 })
    expect(api.patch).toHaveBeenCalledWith('/api/companies/299/api-keys/31/expiration', { extend_days: 90 })

    await svc.extendPlatformKey(161, { expires_at: null })
    expect(api.patch).toHaveBeenCalledWith('/api/admin/api-keys/161/expiration', { expires_at: null })
  })

  it('calls pharmacy developer portal expiration endpoint via PATCH', async () => {
    const api = {
      get: vi.fn(),
      post: vi.fn(),
      patch: vi.fn().mockResolvedValue({ success: true, data: { id: 31 } }),
      delete: vi.fn(),
    }
    const svc = createHmsIntegrationService(api)

    await svc.extendKey(31, { extend_days: 30 })
    expect(api.patch).toHaveBeenCalledWith('/api/company/developer/keys/31/expiration', { extend_days: 30 })
  })
})
