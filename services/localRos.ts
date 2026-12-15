/** Save a newly generated key on the ROS installation running on this computer. */
export async function saveApiKeyToLocalRos(apiKey: string, request: typeof fetch = fetch): Promise<void> {
  const response = await request(`http://localhost/rest/settings/updateinfo/rigelOnlineApiKey/${encodeURIComponent(apiKey)}`, {
    method: 'GET',
    cache: 'no-store',
    credentials: 'omit',
  })
  if (!response.ok) throw new Error('ROS rejected the request')
  const result = await response.json()
  if (result?.sucessful !== true) throw new Error('ROS did not confirm the update')
}
