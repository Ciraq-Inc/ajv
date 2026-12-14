import { computed, ref } from 'vue'
import { useApi } from '~/composables/useApi'
import { createPlatformSettingsService } from '~/services/platformSettings/platformSettingsService'
import {
  createWholesaleAdminService,
  type WholesaleAdminSummary,
  type WholesaleCompanyAccess,
  type WholesaleAdminListing,
  type WholesaleBuyerDelivery,
  type WholesaleLineResolution,
  type WholesaleSourcingLine,
  type WholesaleRider,
  type WholesaleShortage,
  type WholesaleShortageResolution,
  type WholesaleSourcingGroup,
  type WholesaleSupplierOrder,
} from '~/services/wholesale/wholesaleAdminService'
import { errorText, summarisePipeline } from '~/utils/wholesaleDesk'

const MARKUP_KEY = 'wholesale_markup_percent'
const LAT_KEY = 'wholesale_pickup_latitude'
const LNG_KEY = 'wholesale_pickup_longitude'
const ADDRESS_KEY = 'wholesale_pickup_address'

// State and actions for the staff sourcing desk. Every HTTP call goes through the services.
export const useWholesaleDesk = () => {
  const api = useApi()
  const wholesale = createWholesaleAdminService(api)
  const settings = createPlatformSettingsService(api)

  const groups = ref<WholesaleSourcingGroup[]>([])
  const shortages = ref<WholesaleShortage[]>([])
  const supplierOrders = ref<WholesaleSupplierOrder[]>([])
  const buyerDeliveries = ref<WholesaleBuyerDelivery[]>([])
  const riders = ref<WholesaleRider[]>([])
  const summary = ref<WholesaleAdminSummary | null>(null)
  const companies = ref<WholesaleCompanyAccess[]>([])
  const listings = ref<WholesaleAdminListing[]>([])
  const listingsTotal = ref(0)
  const listingSort = ref<'pharmacy' | 'product' | 'newest'>('pharmacy')
  const listingSearch = ref('')
  const markupPercent = ref('')
  const pickupLat = ref('')
  const pickupLng = ref('')
  const pickupAddress = ref('')
  const optionsOpen = ref(false)
  const busy = ref(false)
  const errorMsg = ref('')
  const statusMsg = ref('')

  const pipeline = computed(() => summarisePipeline(supplierOrders.value))

  const fail = (err: unknown, fallback: string) => { errorMsg.value = errorText(err, fallback) }

  // One envelope check for every call: a thrown error and success:false both surface the same way.
  const unwrap = async <T>(call: Promise<{ success: boolean; data: T; message?: string }>, fallback: string): Promise<T> => {
    const res = await call
    if (!res.success) throw Object.assign(new Error(res.message || fallback), { code: (res as { code?: string }).code })
    return res.data
  }

  const loadSourcing = async () => { groups.value = (await unwrap(wholesale.getSourcing(), 'Unable to load sourcing')).groups || [] }
  const loadShortages = async () => { shortages.value = (await unwrap(wholesale.listShortages(), 'Unable to load shortages')) || [] }
  const loadDeliveries = async () => {
    supplierOrders.value = (await unwrap(wholesale.listSupplierOrders(), 'Unable to load deliveries')) || []
    buyerDeliveries.value = (await unwrap(wholesale.listBuyerDeliveries(), 'Unable to load buyer deliveries')) || []
  }

  const loadListings = async () => {
    try {
      const search = listingSearch.value.trim()
      const res = await wholesale.listListings({ sort: listingSort.value, ...(search ? { search } : {}), page: 1, limit: 50 })
      if (!res.success) throw new Error(res.message || 'Unable to load listed products')
      listings.value = res.data || []
      listingsTotal.value = res.pagination?.total ?? listings.value.length
    } catch (err) {
      fail(err, 'Unable to load listed products')
    }
  }

  const loadAll = async () => {
    errorMsg.value = ''
    const results = await Promise.allSettled([
      loadSourcing(),
      loadShortages(),
      loadDeliveries(),
      unwrap(wholesale.getSummary(), 'Unable to load money summary').then((d) => { summary.value = d }),
      unwrap(wholesale.listRiders(), 'Unable to load riders').then((d) => { riders.value = d || [] }),
      unwrap(wholesale.listCompanies(), 'Unable to load pharmacies').then((d) => { companies.value = d || [] }),
      unwrap(settings.listSettings(), 'Unable to load settings').then((rows) => {
        const find = (key: string) => (rows || []).find((s) => s.setting_key === key)?.setting_value
        markupPercent.value = String(find(MARKUP_KEY) ?? '')
        pickupLat.value = String(find(LAT_KEY) ?? '')
        pickupLng.value = String(find(LNG_KEY) ?? '')
        pickupAddress.value = String(find(ADDRESS_KEY) ?? '')
      }),
    ])
    const rejected = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')
    if (rejected) fail(rejected.reason, 'Unable to load wholesale data')
  }

  // Run one staff action, then refresh what it can have changed.
  const act = async (run: () => Promise<unknown>, done: string, reload: Array<() => Promise<void>>) => {
    if (busy.value) return false
    busy.value = true
    errorMsg.value = ''
    statusMsg.value = ''
    try {
      await run()
      statusMsg.value = done
      await Promise.all(reload.map((r) => r().catch((e) => fail(e, 'Unable to refresh'))))
      return true
    } catch (err) {
      fail(err, 'Action failed')
      return false
    } finally {
      busy.value = false
    }
  }

  const checked = (call: Promise<{ success: boolean; data?: unknown; message?: string }>, fallback: string) => unwrap(call as Promise<{ success: boolean; data: unknown; message?: string }>, fallback)

  const sendGroup = (group: WholesaleSourcingGroup) => {
    const held = new Set(group.held_line_ids || [])
    const lineIds = group.line_ids.filter((id) => !held.has(id))
    if (!group.suggested_supplier || !lineIds.length) return Promise.resolve(false)
    const supplier = group.suggested_supplier
    return act(
      () => checked(wholesale.routeLines({ supplier_company_id: supplier.id, line_ids: lineIds }), 'Unable to send'),
      `${group.name} sent to ${supplier.name}.`,
      [loadSourcing, loadDeliveries],
    )
  }
  const sendAll = () =>
    act(() => checked(wholesale.routeSuggested(), 'Unable to send'), 'Sent everything to the suggested suppliers.', [loadSourcing, loadDeliveries])

  const resolveShortage = (shortage: WholesaleShortage, resolution: WholesaleShortageResolution) =>
    act(
      () => checked(wholesale.resolveShortage(shortage.line_id, resolution), 'Unable to resolve shortage'),
      resolution.action === 'refund' ? 'Refund sent to the buyer.' : 'Shortage resolved.',
      [loadShortages, loadSourcing, loadDeliveries],
    )

  const resolveLine = (line: WholesaleSourcingLine, resolution: WholesaleLineResolution) =>
    act(
      () => checked(wholesale.resolveLine(line.line_id, resolution), 'Unable to settle this line'),
      resolution.action === 'refund' ? 'Refund sent to the buyer.' : 'Line put on hold.',
      [loadSourcing, async () => { summary.value = await unwrap(wholesale.getSummary(), 'Unable to load money summary') }],
    )

  const assignRider = (order: WholesaleSupplierOrder, driverId: number) =>
    act(() => checked(wholesale.assignRider(order.id, driverId), 'Unable to assign rider'), 'Rider assigned.', [loadDeliveries])
  const markPickedUp = (order: WholesaleSupplierOrder) =>
    act(() => checked(wholesale.markPickedUp(order.id), 'Unable to update'), 'Marked picked up.', [loadDeliveries])
  const assignBuyerRider = (order: WholesaleBuyerDelivery, driverId: number) =>
    act(() => checked(wholesale.assignOrderRider(order.id, driverId), 'Unable to assign rider'), 'Rider assigned.', [loadDeliveries])
  const markBuyerPickedUp = (order: WholesaleBuyerDelivery) =>
    act(() => checked(wholesale.markOrderPickedUp(order.id), 'Unable to update'), 'Marked picked up from MedsGH.', [loadDeliveries])
  const markBuyerDelivered = (order: WholesaleBuyerDelivery) =>
    act(() => checked(wholesale.markOrderDelivered(order.id), 'Unable to update'), 'Marked delivered to the buyer.', [loadDeliveries])
  const markDelivered = (order: WholesaleSupplierOrder) =>
    act(() => checked(wholesale.markDelivered(order.id), 'Unable to update'), 'Marked received at MedsGH.', [loadDeliveries, async () => { summary.value = await unwrap(wholesale.getSummary(), 'Unable to load money summary') }])

  const toggleAccess = (company: WholesaleCompanyAccess, field: 'supplier_enabled' | 'buyer_enabled') =>
    act(
      async () => {
        const next = !company[field]
        const updated = await unwrap(wholesale.updateCompanyAccess(company.company_id, { [field]: next }), 'Unable to update access')
        company[field] = updated && typeof updated[field] === 'boolean' ? updated[field] : next
      },
      'Access updated.',
      [],
    )

  const saveSettings = async () => {
    const saved = await act(
      () => {
        const rows = [{ key: MARKUP_KEY, value: markupPercent.value }]
        if (pickupLat.value.trim() !== '' || pickupLng.value.trim() !== '') {
          const lat = Number(pickupLat.value); const lng = Number(pickupLng.value)
          if (pickupLat.value.trim() === '' || pickupLng.value.trim() === '' || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
            throw new Error('Pickup point needs a latitude and a longitude')
          }
          rows.push({ key: LAT_KEY, value: pickupLat.value.trim() }, { key: LNG_KEY, value: pickupLng.value.trim() })
          if (pickupAddress.value.trim() !== '') rows.push({ key: ADDRESS_KEY, value: pickupAddress.value.trim() })
        }
        return checked(settings.bulkUpdate(rows), 'Unable to save')
      },
      'Options saved.',
      [],
    )
    if (saved) optionsOpen.value = false
    return saved
  }

  return {
    groups, shortages, supplierOrders, buyerDeliveries, assignBuyerRider, markBuyerPickedUp, markBuyerDelivered, riders, summary, companies, listings, listingsTotal, listingSort, listingSearch, loadListings, markupPercent, pickupLat, pickupLng, pickupAddress, optionsOpen,
    busy, errorMsg, statusMsg, pipeline,
    loadAll, sendGroup, sendAll, resolveShortage, resolveLine, assignRider, markPickedUp, markDelivered, toggleAccess, saveSettings,
  }
}
