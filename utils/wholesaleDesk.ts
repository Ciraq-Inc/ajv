import type { WholesaleSourcingGroup, WholesaleSupplierOrder } from '~/services/wholesale/wholesaleAdminService'
import { formatAmount } from '~/utils/money'

/** "₵56.60" from integer pesewas. */
export const cedis = (pesewas: number | null | undefined): string => `₵${formatAmount(Number(pesewas || 0) / 100)}`

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

const ageLabel = (minutes: number): string => (minutes < 60 ? `${Math.max(minutes, 1)}m` : `${Math.floor(minutes / 60)}h`)

export interface PipelineSummary {
  waitingOnSuppliers: { count: number; oldest: string | null }
  waitingForRider: number
  outForDelivery: number
}

export const summarisePipeline = (orders: WholesaleSupplierOrder[], now = Date.now()): PipelineSummary => {
  const waiting = orders.filter((o) => o.status === 'new')
  const ages = waiting
    .map((o) => (o.created_at ? Math.round((now - new Date(o.created_at).getTime()) / 60000) : null))
    .filter((m): m is number => m !== null)
  return {
    waitingOnSuppliers: { count: waiting.length, oldest: ages.length ? ageLabel(Math.max(...ages)) : null },
    waitingForRider: orders.filter((o) => (o.status === 'confirmed' || o.status === 'packed') && !o.driver_id).length,
    outForDelivery: orders.filter((o) => o.status === 'picked_up').length,
  }
}

export const supplierOrderStatusLabel = (status: string): string =>
  ({
    new: 'Sent to supplier',
    confirmed: 'Supplier confirmed',
    packed: 'Ready for pickup',
    picked_up: 'Out for delivery',
    delivered: 'Delivered',
    cannot_fill: 'Supplier cannot fill',
  }[status] || status)

/** Why a supplier is suggested, in words, from the backend's reason code. */
export const suggestionWhy = (group: WholesaleSourcingGroup): string => {
  const sug = group.suggested_supplier
  if (!sug) return ''
  const has = group.matching_suppliers?.find((m) => m.supplier_company_id === sug.id)?.available_quantity
  const stock = has == null ? '' : `Has ${has} · `
  if (sug.reason === 'lowest_cost_with_stock') return `${stock}cheapest`.replace(/^c/, 'C')
  if (sug.reason === 'covers_most_products') return `${stock}covers most products`.replace(/^c/, 'C')
  if (sug.reason === 'partial_stock') return `${stock}not enough for all ${group.units}`.replace(/^n/, 'N')
  return String(sug.reason)
}

const ERROR_BY_CODE: Record<string, string> = {
  refund_failed: 'Paystack could not process the refund. Nothing was refunded and the item is still open, so you can try again.',
  line_not_resolvable: 'This line is no longer waiting to be sourced. Refresh the desk to see where it is now.',
  illegal_transition: 'This item has already moved on. Refresh the desk to see where it is now.',
  line_not_routable: 'Some of these items are no longer waiting to be sourced. Refresh the desk.',
  supplier_not_enabled: 'That supplier is not enabled for wholesale.',
  supplier_has_no_listing: 'That supplier no longer lists this product.',
  own_order: 'A supplier cannot fill its own order.',
  no_reroute_option: 'No other supplier has enough stock to take this.',
  same_supplier: 'Choose a different supplier from the one that fell short.',
  invalid_substitute: 'That substitute is not available. Choose another product.',
  invalid_rider: 'That rider is not active. Choose another rider.',
  rider_required: 'Assign a rider before marking this picked up.',
}

/** Friendly text for a failed call. Branches on the backend `code`; the server wording is only a fallback. */
export const errorText = (err: unknown, fallback: string): string => {
  const e = err as { status?: number; code?: string; body?: { code?: string }; message?: string } | null
  const code = e?.code ?? e?.body?.code
  if (code && ERROR_BY_CODE[code]) return ERROR_BY_CODE[code]
  if (e?.status === 403) return 'You do not have permission to do this. Refunds need a manager.'
  return e?.message || fallback
}

/** Per-unit margin in pesewas; negative means a loss. */
export const unitMargin = (pricePesewas: number, costPesewas: number): number => pricePesewas - costPesewas

/** "Cost ₵10.00 · price ₵11.00 · margin ₵1.00 each", or "loses ₵1.00 each" when cost is above price. */
export const costVsPrice = (costPesewas: number, pricePesewas: number): string => {
  const m = unitMargin(pricePesewas, costPesewas)
  return `Cost ${cedis(costPesewas)} · price ${cedis(pricePesewas)} · ${m < 0 ? 'loses' : 'margin'} ${cedis(Math.abs(m))} each`
}
