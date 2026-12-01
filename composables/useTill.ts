import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useApi } from '~/composables/useApi'
import { useCompanyStore } from '~/stores/company'
import { canOpenServicePage } from '~/utils/companyAccess'
import { createTillService, type TillCatalog, type TillCustomer, type TillProduct, type TillSale } from '~/services/till/tillService'
import { buildCheckout, estimateTotal } from '~/services/till/checkout'
import { confirmedSale, emptyTillDraft, errorMessage, errorStatus, loadTillDraft, moneyInput, saveTillDraft, tillDraftKey, type TillDraft } from '~/utils/till'

export const useTill = () => {
  const company = useCompanyStore()
  const service = createTillService(useApi(), () => company.getApiHeaders())
  const draft = ref<TillDraft>(emptyTillDraft())
  const catalog = ref<TillCatalog | null>(null)
  const customers = ref<TillCustomer[]>([])
  const history = ref<TillSale[]>([])
  const receipt = ref<TillSale | null>(null)
  const view = ref<'sale' | 'history' | 'receipt'>('sale')
  const error = ref('')
  const catalogError = ref('')
  const historyError = ref('')
  const customerError = ref('')
  const notice = ref('')
  const busy = ref(false)
  const loading = ref(false)
  const historyLoading = ref(false)
  const customerLoading = ref(false)
  const storageBlocked = ref(false)
  const query = ref('')
  const customerQuery = ref('')
  const offset = ref(0)
  const historyOffset = ref(0)
  const mounted = ref(false)
  let catalogGeneration = 0
  let customerGeneration = 0
  let historyGeneration = 0
  let restoring = false
  let storageSnapshot: string | null = null
  const scope = computed(() => {
    const user = company.currentUser
    const tenant = company.currentCompany
    const domain = company.getCompanyDomain()
    if (!company.isLoggedIn || !user || !tenant || !domain || !canOpenServicePage(company.userRole, 'till')) return ''
    return tillDraftKey(domain, tenant.id, user.id)
  })
  const allowed = computed(() => !!scope.value)
  const locked = computed(() => busy.value || !!draft.value.pending || storageBlocked.value)
  const total = computed(() => {
    try { return estimateTotal(draft.value, customers.value.find(customer => String(customer.id) === draft.value.customerId)) } catch { return null }
  })
  const writeDraft = () => {
    saveTillDraft(localStorage, scope.value, draft.value)
    storageSnapshot = localStorage.getItem(scope.value)
  }
  const recoverIfStale = () => {
    if (localStorage.getItem(scope.value) === storageSnapshot) return false
    const saved = loadTillDraft(localStorage, scope.value)
    restoring = true
    draft.value = saved || emptyTillDraft()
    storageSnapshot = localStorage.getItem(scope.value)
    restoring = false
    notice.value = 'Another tab changed this sale. The latest saved state was recovered; review it before continuing.'
    return true
  }
  const persist = () => {
    if (!mounted.value || !scope.value || restoring || storageBlocked.value) return
    const ownScope = scope.value
    if (!navigator.locks?.request) return
    void navigator.locks.request(`checkout:${ownScope}`, () => {
      if (scope.value !== ownScope || storageBlocked.value || recoverIfStale()) return
      writeDraft()
    }).catch(() => {
      if (scope.value !== ownScope) return
      storageBlocked.value = true
      error.value = 'Draft recovery is unavailable. Checkout is disabled until browser storage is available; do not repeat any unresolved sale.'
    })
  }
  watch(draft, persist, { deep: true, flush: 'sync' })

  const refreshCatalog = async (append = false) => {
    if (!scope.value) return
    const ownScope = scope.value
    const generation = ++catalogGeneration
    loading.value = true
    catalogError.value = ''
    const nextOffset = append ? offset.value + 40 : 0
    try {
      const data = await service.catalog(query.value, nextOffset)
      if (scope.value !== ownScope || generation !== catalogGeneration) return
      catalog.value = { ...data, products: append ? [...(catalog.value?.products || []), ...data.products] : data.products }
      offset.value = nextOffset
      // Keep edited quantities/prices; only replace stock and metadata from an actual response.
      if (!draft.value.pending && !busy.value) for (const line of draft.value.lines) {
        const fresh = data.products.find((product) => String(product.id) === String(line.product.id))
        if (fresh) {
          line.product = fresh
          if (!data.permissions.price_override) line.price = (moneyInput(fresh.selling_price) / 100).toFixed(2)
          if (!data.permissions.discounts || fresh.allow_discount === false) line.discount = fresh.allow_discount === false ? '0' : String(fresh.discount || 0)
        }
      }
      if (!data.permissions.discounts && !draft.value.pending && !busy.value) draft.value.discount = '0'
    } catch (failure) { if (scope.value === ownScope && generation === catalogGeneration) catalogError.value = errorMessage(failure) }
    finally { if (generation === catalogGeneration) loading.value = false }
  }
  const searchCustomers = async () => {
    if (!scope.value) return
    const ownScope = scope.value
    const generation = ++customerGeneration
    customerLoading.value = true
    customerError.value = ''
    try {
      const data = await service.customers(customerQuery.value)
      if (draft.value.customerId && !data.some(customer => String(customer.id) === draft.value.customerId)) {
        const selected = (await service.customers(draft.value.customerId)).find(customer => String(customer.id) === draft.value.customerId)
        if (selected) data.unshift(selected)
      }
      if (scope.value === ownScope && generation === customerGeneration) customers.value = data
    } catch (failure) { if (scope.value === ownScope) customerError.value = errorMessage(failure) }
    finally { if (generation === customerGeneration) customerLoading.value = false }
  }
  const chooseCustomer = () => {
    const selected = customers.value.find((entry) => String(entry.id) === draft.value.customerId)
    draft.value.payerId = selected?.providerid ? String(selected.providerid) : ''
    draft.value.membership = selected?.insuranceno || ''
  }
  const loadHistory = async (append = false) => {
    if (!scope.value) return
    const ownScope = scope.value
    const generation = ++historyGeneration
    historyLoading.value = true
    historyError.value = ''
    const nextOffset = append ? historyOffset.value + 20 : 0
    try {
      const data = await service.sales(nextOffset)
      if (scope.value !== ownScope || generation !== historyGeneration) return
      history.value = append ? [...history.value, ...data] : data
      historyOffset.value = nextOffset
    } catch (failure) { if (scope.value === ownScope) historyError.value = errorMessage(failure) }
    finally { if (generation === historyGeneration) historyLoading.value = false }
  }
  const openSale = async (id: string) => {
    const ownScope = scope.value
    if (!ownScope || busy.value) return
    busy.value = true
    error.value = ''
    try {
      const data = await service.sale(String(id))
      if (scope.value !== ownScope) return
      receipt.value = data
      view.value = 'receipt'
    } catch (failure) { if (scope.value === ownScope) error.value = errorMessage(failure) }
    finally { if (scope.value === ownScope) busy.value = false }
  }
  const acceptSale = (sale: TillSale, requestId: string) => {
    const verified = confirmedSale(sale, requestId)
    // Persist resolution before allowing another checkout. A failed write keeps the request locked.
    const cleared = emptyTillDraft()
    saveTillDraft(localStorage, scope.value, cleared)
    storageSnapshot = localStorage.getItem(scope.value)
    draft.value = cleared
    receipt.value = verified
    view.value = 'receipt'
    notice.value = 'Sale confirmed by the server.'
    void searchCustomers()
    void refreshCatalog()
  }
  const checkRequest = async () => {
    if (!scope.value || !draft.value.pending || busy.value || storageBlocked.value || !navigator.locks?.request) return
    const ownScope = scope.value
    busy.value = true
    error.value = ''
    try {
      await navigator.locks.request(`checkout:${ownScope}`, async () => {
        if (scope.value !== ownScope || recoverIfStale() || !draft.value.pending) return
        const request = draft.value.pending
        const sale = await service.requestStatus(request.request_id)
        if (scope.value === ownScope) acceptSale(sale, request.request_id)
      })
    } catch (failure) {
      if (scope.value === ownScope) error.value = errorStatus(failure) === 404
        ? 'No committed sale was found yet. Retry the same request; do not create another sale.'
        : `${errorMessage(failure)} Outcome unknown; the saved request has not changed.`
    } finally { if (scope.value === ownScope) busy.value = false }
  }
  const checkout = async () => {
    if (!scope.value || busy.value || storageBlocked.value || !catalog.value) return
    if (!navigator.locks?.request) {
      storageBlocked.value = true
      error.value = 'This browser cannot safely coordinate checkout. Use an up-to-date browser over HTTPS; no sale was submitted.'
      return
    }
    const ownScope = scope.value
    busy.value = true
    error.value = ''
    notice.value = ''
    try {
      await navigator.locks.request(`checkout:${ownScope}`, async () => {
        if (scope.value !== ownScope || recoverIfStale() || !catalog.value) return
        // Compare content as well as the observed storage revision before allocating any UUID.
        const saved = loadTillDraft(localStorage, ownScope) || emptyTillDraft()
        if (JSON.stringify(saved) !== JSON.stringify(draft.value)) {
          restoring = true
          draft.value = saved
          restoring = false
          notice.value = 'The saved cart changed. Review the recovered draft before checkout.'
          return
        }
        const retry = !!draft.value.pending
        if (!draft.value.pending) {
          if (draft.value.customerId) {
            const fresh = await service.customers(draft.value.customerId)
            if (scope.value !== ownScope) return
            const selected = fresh.find(customer => String(customer.id) === draft.value.customerId)
            if (!selected) throw new Error('Selected customer is no longer available. Find the customer again.')
            customers.value = [selected, ...customers.value.filter(customer => String(customer.id) !== String(selected.id))]
          }
          draft.value.pending = buildCheckout(draft.value, catalog.value, crypto.randomUUID(), customers.value.find(customer => String(customer.id) === draft.value.customerId))
          writeDraft()
        }
        const request = JSON.parse(JSON.stringify(draft.value.pending))
        if (retry) {
          try {
            const sale = await service.requestStatus(request.request_id)
            if (scope.value === ownScope) acceptSale(sale, request.request_id)
            return
          } catch (failure) {
            if (errorStatus(failure) !== 404) throw failure
          }
        }
        if (scope.value !== ownScope) return
        try {
          const sale = await service.checkout(request)
          if (scope.value === ownScope) acceptSale(sale, request.request_id)
        } catch (failure) {
          if (scope.value !== ownScope) return
          const body = failure && typeof failure === 'object' && 'body' in failure ? failure.body : null
          if (body && typeof body === 'object' && 'checkout_outcome' in body && body.checkout_outcome === 'rejected') {
            draft.value.pending = null
            writeDraft()
          }
          throw failure
        }
      })
    } catch (failure) {
      if (scope.value !== ownScope) return
      error.value = draft.value.pending
        ? `${errorMessage(failure)} Outcome unknown. Keep this request and check its status before retrying.`
        : errorMessage(failure)
    } finally { if (scope.value === ownScope) busy.value = false }
  }
  const addProduct = (product: TillProduct) => {
    if (locked.value) return
    try {
      const existing = draft.value.lines.find(line => String(line.product.id) === String(product.id))
      if (existing) {
        existing.quantity = String(Number(existing.quantity) + 1)
        return
      }
      const price = (moneyInput(product.selling_price) / 100).toFixed(2)
      // Newest line on top, as on the RigelOS sales screen.
      draft.value.lines.unshift({ key: crypto.randomUUID(), product, quantity: '1', unitId: '', price, discount: product.allow_discount === false ? '0' : String(product.discount || 0), dosage: '0', frequency: '0', days: '0', batches: (product.batches || []).map((batch) => ({ stockid: String(batch.stockid), quantity: '' })) })
    } catch (failure) { error.value = errorMessage(failure) }
  }
  const addPayment = () => {
    if (locked.value) return
    draft.value.payments.push({ methodId: '', amount: '', reference: '', subtypeId: '', field1: '', field2: '', field3: '' })
  }
  const reset = () => {
    if (locked.value) return
    draft.value = emptyTillDraft()
    notice.value = 'Draft cleared.'
  }
  const restore = async () => {
    if (!mounted.value) return
    restoring = true
    draft.value = emptyTillDraft()
    catalog.value = null; customers.value = []; history.value = []; receipt.value = null
    error.value = ''; notice.value = ''; catalogError.value = ''; customerError.value = ''; historyError.value = ''
    busy.value = false; storageBlocked.value = false; view.value = 'sale'
    query.value = ''; customerQuery.value = ''; offset.value = 0; historyOffset.value = 0
    if (scope.value) {
      try {
        const saved = loadTillDraft(localStorage, scope.value)
        storageSnapshot = localStorage.getItem(scope.value)
        if (saved) { draft.value = saved }
      } catch (failure) { storageBlocked.value = true; error.value = errorMessage(failure) }
    }
    restoring = false
    if (scope.value && !navigator.locks?.request) {
      storageBlocked.value = true
      error.value = 'This browser cannot safely coordinate checkout. Use an up-to-date browser over HTTPS; no sale was submitted.'
    }
    if (scope.value) {
      void refreshCatalog()
      void searchCustomers()
      if (draft.value.pending) void checkRequest()
    }
  }
  watch(scope, restore, { flush: 'sync' })
  const syncStorage = (event: StorageEvent) => {
    const tokenKey = `company_${company.getCompanyDomain()}_token`
    if (event.key === null || (event.key === tokenKey && event.oldValue !== event.newValue)) {
      // Another tab changed the authenticated session. Never retain the previous cashier's cart.
      company.$reset()
      return
    }
    if (event.key === scope.value && !busy.value) void restore()
  }
  onMounted(() => { mounted.value = true; void restore(); window.addEventListener('storage', syncStorage) })
  onBeforeUnmount(() => { persist(); window.removeEventListener('storage', syncStorage) })
  return { draft, catalog, customers, history, receipt, view, error, catalogError, customerError, historyError, notice, busy, loading, historyLoading, customerLoading, locked, allowed, total, query, customerQuery, offset, historyOffset, refreshCatalog, searchCustomers, chooseCustomer, loadHistory, openSale, checkRequest, checkout, addProduct, addPayment, reset }
}
