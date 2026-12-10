import type { TillCatalog, TillCheckout, TillCustomer } from './tillService'
import { lineTotal, moneyInput, percentageAmount, quantityInput, type TillCartLine, type TillDraft } from '~/utils/till'

export const baseQuantity = (line: TillCartLine) => {
  const quantity = quantityInput(line.quantity)
  const unit = line.unitId ? line.product.units?.find((entry) => String(entry.id) === line.unitId) : null
  if (line.unitId && !unit) throw new Error('This unit is no longer available. Refresh the catalog.')
  const factor = unit ? Number(unit.conversion_factor) : 1
  if (!Number.isFinite(factor) || factor <= 0) throw new Error('Unit conversion is unavailable.')
  const base = quantity * factor
  const rounded = Number(base.toFixed(6))
  if (Math.abs(base - rounded) > 1e-10) throw new Error('This unit conversion needs more than six decimal places. Choose a representable quantity or the base unit.')
  return quantityInput(rounded)
}
export const estimateLine = (line: TillCartLine) => lineTotal(moneyInput(line.price), baseQuantity(line), line.discount)
const grossLine = (line: TillCartLine) => lineTotal(moneyInput(line.price), baseQuantity(line))
const promotionAmount = (line: TillCartLine) => {
  let percent = 0, percentCount = 0, percentQty = 0, freeRate = 0, freeCount = 0, freeQty = 0, fixed = 0
  for (const allocation of line.batches) {
    if (!allocation.quantity || Number(allocation.quantity) === 0) continue
    const batch = line.product.batches?.find(entry => String(entry.stockid) === allocation.stockid)
    const value = Number(batch?.promoval || 0), qty = quantityInput(allocation.quantity)
    if (!Number.isFinite(value) || value < 0) throw new Error('Invalid synced batch promotion.')
    if (!batch?.freetype) {
      if (batch?.ispercentage) {
        if (value > 100) throw new Error('Invalid synced batch percentage.')
        percentQty += qty; percentCount++
        percent = percentCount > 1 ? (percent + value / 100) / percentCount : value / 100
      } else fixed += value * qty * 100
    } else if (batch.sameitem) {
      freeCount++; freeQty += qty
      freeRate = freeCount > 1 ? (freeRate + 1 / (1 + value)) / freeCount : 1 / (1 + value)
    }
  }
  return moneyInput(line.price) * (percent * percentQty + freeRate * freeQty) + fixed
}
export const estimateTotal = (draft: TillDraft, customer?: TillCustomer) => {
  if (draft.customerId && (!customer || String(customer.id) !== draft.customerId)) throw new Error('Find the selected customer again to refresh discounts and balances.')
  const gross = draft.lines.reduce((sum, line) => sum + grossLine(line), 0)
  const subtotal = draft.lines.reduce((sum, line) => sum + estimateLine(line), 0)
  const promotions = Math.round(draft.lines.reduce((sum, line) => sum + promotionAmount(line), 0))
  const total = subtotal - moneyInput(draft.discount) - percentageAmount(gross, customer?.sdiscount || 0) - promotions
  if (!Number.isSafeInteger(total) || total < 0) throw new Error('Discount exceeds the sale total.')
  return total
}
export const cashChange = (draft: TillDraft, catalog: TillCatalog) => {
  const applied = draft.paymentType === 1 ? draft.payments.reduce((sum, payment) =>
    catalog.payment_methods.find(method => String(method.id) === payment.methodId)?.is_cash ? sum + moneyInput(payment.amount || '0') : sum, 0) : 0
  if (!applied || !draft.cashReceived?.trim()) return 0
  const change = moneyInput(draft.cashReceived) - applied
  if (change < 0) throw new Error('Cash received is less than the applied cash amount.')
  return change
}
export const buildCheckout = (draft: TillDraft, catalog: TillCatalog, requestId: string, customer?: TillCustomer): TillCheckout => {
  if (!draft.lines.length) throw new Error('Add a product before checkout.')
  if (![1, 3, 4].includes(draft.paymentType)) throw new Error('Select a supported sale type.')
  if (draft.paymentType !== 1 && !draft.customerId) throw new Error('Select a customer for credit or insurance.')
  if (draft.paymentType === 3 && (!customer || String(customer.id) !== draft.customerId || customer.credit_balance_synced !== true)) throw new Error('This customer’s credit balance needs a verified local sync before credit checkout.')
  const total = estimateTotal(draft, customer)
  const items = draft.lines.map((line) => {
    const quantity = quantityInput(line.quantity)
    const base = baseQuantity(line)
    if (line.product.allow_discount === false && Number(line.discount)) throw new Error('This product does not allow discounts.')
    if (base > Number(line.product.stock_qty)) throw new Error(`${line.product.product_description}: insufficient displayed stock. Refresh the catalog.`)
    const batches = line.batches.filter((batch) => batch.quantity !== '' && Number(batch.quantity) !== 0).map((batch) => ({ stockid: batch.stockid, sellqty: quantityInput(batch.quantity) }))
    if (line.product.batches?.length || line.product.has_multi_expiry_date) {
      if (!batches.length || Math.abs(batches.reduce((sum, batch) => sum + batch.sellqty, 0) - base) > 0.0000001) throw new Error('Batch quantities must equal the base-unit quantity.')
      for (const batch of batches) {
        const available = line.product.batches?.find((entry) => String(entry.stockid) === batch.stockid)
        if (!available || batch.sellqty > Number(available.quantity)) throw new Error('Selected batch stock is unavailable.')
      }
    }
    return {
      product_id: String(line.product.id), quantity,
      ...(line.unitId ? { unit_id: line.unitId } : {}),
      ...(catalog.permissions.price_override ? { unit_price_pesewas: moneyInput(line.price) } : {}),
      ...(catalog.permissions.discounts ? { discount_percent: Number(line.discount) } : {}),
      ...(batches.length ? { batches } : {}),
    }
  })
  // On credit and insurance a payment row left blank means no upfront payment.
  const payments = draft.payments.filter((payment) => draft.paymentType === 1 || payment.amount?.trim()).map((payment) => {
    const method = catalog.payment_methods.find((entry) => String(entry.id) === payment.methodId)
    const amountLabel = payment.amount?.trim() ? ` for the GH₵${payment.amount.trim()} payment` : ''
    if (!payment.methodId) throw new Error(`Choose a payment method${amountLabel}.`)
    if (!method) throw new Error(`That payment method is no longer synced. Choose another${amountLabel}.`)
    const subtype = method.subtypes?.find((entry) => String(entry.id) === payment.subtypeId)
    if (method.subtypes?.length && !subtype) throw new Error(`Select a ${method.name} payment option.`)
    if (method.requires_reference && !payment.reference.trim()) throw new Error('Payment reference is required.')
    const amount = moneyInput(payment.amount)
    if (!amount) throw new Error('Payment amount must be greater than zero.')
    const details: Record<string, unknown> = {}
    if (payment.reference.trim()) details.reference = payment.reference.trim()
    if (subtype) {
      details.subtype_id = String(subtype.id)
      for (const key of ['field1', 'field2', 'field3'] as const) {
        const enabled = key === 'field1' ? subtype.allowf1 : key === 'field2' ? subtype.allowf2 : subtype.allowf3
        if (enabled) {
          if (!payment[key].trim()) throw new Error(`${subtype[key] || key} is required.`)
          details[key] = payment[key].trim()
        }
      }
    }
    return { method_id: payment.methodId, amount_pesewas: amount, ...(Object.keys(details).length ? { details } : {}) }
  })
  const paid = payments.reduce((sum, payment) => sum + payment.amount_pesewas, 0)
  const walletPaid = payments.reduce((sum, payment) => catalog.payment_methods.find(method => String(method.id) === payment.method_id)?.is_wallet ? sum + payment.amount_pesewas : sum, 0)
  if (walletPaid) {
    if (!draft.customerId) throw new Error('Select a local customer to pay from their pharmacy wallet.')
    if (!customer || String(customer.id) !== draft.customerId || customer.wallet_balance_pesewas == null || !Number.isSafeInteger(customer.wallet_balance_pesewas)) throw new Error('Local wallet balance is unavailable. Find and select the customer again after wallet sync.')
    if (walletPaid > customer.wallet_balance_pesewas) throw new Error('Wallet allocation exceeds this customer’s available pharmacy wallet balance.')
  }
  if (!Number.isSafeInteger(paid) || paid > total) throw new Error('Payments must not exceed the estimated total; enter the amount applied, not cash tendered.')
  if (draft.paymentType === 1 && paid !== total) throw new Error('Split payments must cover the estimated total.')
  cashChange(draft, catalog)
  if (draft.paymentType === 4 && (!draft.payerId || !draft.membership.trim())) throw new Error('Choose an insurance payer and enter the member number.')
  return {
    request_id: requestId, customer_id: draft.customerId, items, payments, payment_type: draft.paymentType,
    ...(catalog.permissions.discounts ? { discount_pesewas: moneyInput(draft.discount) } : {}),
    ...(draft.paymentType === 1 && draft.cashReceived?.trim() && payments.some(payment => catalog.payment_methods.find(method => String(method.id) === payment.method_id)?.is_cash) ? { cash_tendered_pesewas: moneyInput(draft.cashReceived) } : {}),
    ...(draft.paymentType === 4 ? { insurance: {
      providerid: draft.payerId, insuranceno: draft.membership.trim(), hospitel: draft.hospital.trim(), doc: draft.doctor.trim(), vdate: draft.visitDate,
      data1: draft.lines.map(line => {
        const values = [line.dosage || '0', line.frequency || '0', line.days || '0'].map(value => {
          if (!/^\d+(?:\.\d+)?$/.test(value.trim()) || !Number.isFinite(Number(value))) throw new Error('Insurance dosage, frequency and days must be nonnegative numbers.')
          return Number(value)
        })
        return { productid: String(line.product.id), dosage: values[0], freq: values[1], days: values[2] }
      }),
    } } : {}),
  }
}

// UTC day as YYYY-MM-DD, matching how the server decides a batch has expired.
const isoDay = (date: Date) => date.toISOString().slice(0, 10)

/**
 * Fill a line's batch quantities first-expiry-first-out. Expired batches are never
 * picked (the server rejects them); batches without an expiry go last.
 */
export const allocateBatches = (line: TillCartLine, today: Date = new Date()) => {
  let needed: number
  try { needed = baseQuantity(line) } catch { return }
  const day = isoDay(today)
  const info = (stockid: string) => line.product.batches?.find(batch => String(batch.stockid) === stockid)
  const expiryOf = (stockid: string) => {
    const expiry = info(stockid)?.expiry
    return expiry ? String(expiry).slice(0, 10) : null
  }
  const ordered = [...line.batches].sort((a, b) => {
    const ea = expiryOf(a.stockid) ?? '9999-12-31'
    const eb = expiryOf(b.stockid) ?? '9999-12-31'
    return ea < eb ? -1 : ea > eb ? 1 : 0
  })
  let remaining = needed
  for (const entry of ordered) {
    const expiry = expiryOf(entry.stockid)
    const available = expiry && expiry < day ? 0 : Number(info(entry.stockid)?.quantity || 0)
    const take = Number(Math.max(0, Math.min(remaining, available)).toFixed(6))
    entry.quantity = take > 0 ? String(take) : ''
    remaining = Math.max(0, Number((remaining - take).toFixed(6)))
  }
}

/**
 * Amount (GHS string) the last payment row should carry so payments cover the total:
 * the total less every earlier split row. Empty when nothing is left to pay.
 */
export const remainderForLastPayment = (draft: TillDraft, totalPesewas: number) => {
  let prior = 0
  for (const payment of draft.payments.slice(0, -1)) {
    try { prior += moneyInput(payment.amount || '0') } catch { /* invalid rows are flagged at checkout */ }
  }
  const remaining = Math.max(0, totalPesewas - prior)
  return remaining > 0 ? (remaining / 100).toFixed(2) : ''
}

// Ghana cedi notes a customer is likely to hand over.
