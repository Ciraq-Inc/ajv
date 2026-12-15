import { describe, expect, it, vi } from 'vitest'
import { saveApiKeyToLocalRos } from '../services/localRos'

describe('saving an API key to local ROS', () => {
  it('sends the key to the local settings endpoint and accepts ROS success', async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ sucessful: true }) })
    await saveApiKeyToLocalRos('key/value', request)
    expect(request).toHaveBeenCalledWith('http://localhost/rest/settings/updateinfo/rigelOnlineApiKey/key%2Fvalue', expect.objectContaining({ method: 'GET' }))
  })

  it('rejects a ROS failure response', async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ sucessful: false }) })
    await expect(saveApiKeyToLocalRos('key', request)).rejects.toThrow()
  })
})
