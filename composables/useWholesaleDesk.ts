import { computed, ref } from 'vue'
import { useApi } from '~/composables/useApi'
import { createPlatformSettingsService } from '~/services/platformSettings/platformSettingsService'
import {
  createWholesaleAdminService,
  type WholesaleAdminSummary,
  type WholesaleCompanyAccess,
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
const FEE_KEY = 'wholesale_delivery_fee_pesewas'

// State and actions for the staff sourcing desk. Every HTTP call goes through the services.
export const useWholesaleDesk = () => {
  const api = useApi()
  const wholesale = createWholesaleAdminService(api)
  const settings = createPlatformSettingsService(api)

  const groups = ref<WholesaleSourcingGroup[]>([])
  const shortages = ref<WholesaleShortage[]>([])
  const supplierOrders = ref<WholesaleSupplierOrder[]>([])
  const riders = ref<WholesaleRider[]>([])
  const summary = ref<WholesaleAdminSummary | null>(null)
  const companies = ref<WholesaleCompanyAccess[]>([])
  const markupPercent = ref('')
  const deliveryFee = ref('')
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
  const loadDeliveries = async () => { supplierOrders.value = (await unwrap(wholesale.listSupplierOrders(), 'Unable to load deliveries')) || [] }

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
        const fee = find(FEE_KEY)
        deliveryFee.value = fee == null || fee === '' ? '' : (Number(fee) / 100).toFixed(2)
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
  const markDelivered = (order: WholesaleSupplierOrder) =>
    act(() => checked(wholesale.markDelivered(order.id), 'Unable to update'), 'Marked delivered.', [loadDeliveries, async () => { summary.value = await unwrap(wholesale.getSummary(), 'Unable to load money summary') }])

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

  const saveSettings = () =>
    act(
      () => {
        const rows = [{ key: MARKUP_KEY, value: markupPercent.value }]
        if (deliveryFee.value.trim() !== '') {
          const pesewas = Math.round(Number(deliveryFee.value) * 100)
          if (!Number.isFinite(pesewas) || pesewas < 0) throw new Error('Delivery fee must be a number of cedis')
          rows.push({ key: FEE_KEY, value: String(pesewas) })
        }
        return checked(settings.bulkUpdate(rows), 'Unable to save')
      },
      'Markup and delivery fee saved.',
      [],
    )

  return {
    groups, shortages, supplierOrders, riders, summary, companies, markupPercent, deliveryFee,
    busy, errorMsg, statusMsg, pipeline,
    loadAll, sendGroup, sendAll, resolveShortage, resolveLine, assignRider, markPickedUp, markDelivered, toggleAccess, saveSettings,
  }
}
