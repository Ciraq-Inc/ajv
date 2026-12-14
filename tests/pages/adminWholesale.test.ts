import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
const adminStore = vi.hoisted(() => ({ isSuperAdmin: true, hasRole: (_r: string): boolean => true, user: { id: 1 } }));

vi.stubGlobal('definePageMeta', vi.fn());
vi.stubGlobal('useApi', () => http);
vi.mock('~/composables/useApi', () => ({ useApi: () => http }));
vi.mock('~/stores/admin', () => ({ useAdminStore: () => adminStore }));

import WholesaleAdminPage from '~/pages/admin/wholesale.vue';

const stubs = { Teleport: true, Icon: true, NuxtLink: true, ClientOnly: true };
const B = '/api/wholesale/admin';

const sourcing = {
  groups: [
    { product_key: 'amox500', name: 'Amoxicillin 500mg', pack: 'Box of 100', units: 14, buyer_count: 3, line_ids: [11, 12, 13], buyer_price_pesewas: 1100, supplier_cost_pesewas: 1000, held_line_ids: [],
      lines: [],
      suggested_supplier: { id: 88, name: 'MedRx Chemist', reason: 'lowest_cost_with_stock' },
      matching_suppliers: [{ supplier_company_id: 88, supplier_name: 'MedRx Chemist', cost_pesewas: 1000, available_quantity: 60, sufficient_stock: true }] },
    { product_key: 'cipro500', name: 'Ciprofloxacin 500mg', pack: 'Box of 100', units: 3, buyer_count: 1, line_ids: [21], buyer_price_pesewas: 2000, supplier_cost_pesewas: null, held_line_ids: [],
      lines: [{ line_id: 21, buyer_name: 'Beta Pharmacy', quantity: 3, unit_price_pesewas: 2000, held: false, hold_reason: null }],
      suggested_supplier: null, matching_suppliers: [] },
    { product_key: 'ors', name: 'ORS sachets', pack: 'Carton of 50', units: 10, buyer_count: 1, line_ids: [41, 42], buyer_price_pesewas: 400, supplier_cost_pesewas: 500, held_line_ids: [41],
      lines: [
        { line_id: 41, buyer_name: 'City Pharmacy', quantity: 4, unit_price_pesewas: 400, held: true, hold_reason: 'Waiting for restock' },
        { line_id: 42, buyer_name: 'Beta Pharmacy', quantity: 6, unit_price_pesewas: 400, held: false, hold_reason: null },
      ],
      suggested_supplier: { id: 90, name: 'Spintex Chemist', reason: 'partial_stock', supplier_cost_pesewas: 500 },
      matching_suppliers: [{ supplier_company_id: 90, supplier_name: 'Spintex Chemist', cost_pesewas: 500, available_quantity: 6, sufficient_stock: false }] },
  ],
};
const shortages = [
  { line_id: 31, order_ref: 'WS-4821', buyer_name: 'Ogbojo Pharmacy', product_name: 'Metformin 500mg', ordered_qty: 5, supplied_qty: 3, short_qty: 2, unit_price_pesewas: 2830,
    refund_amount_pesewas: 5660,
    reroute_option: { supplier_company_id: 90, supplier_name: 'Spintex Chemist', available_quantity: 40, supplier_cost_pesewas: 1200, buyer_price_pesewas: 1100 },
    substitutes: [
      { product_key: 'metf850', name: 'Metformin 850mg', supplier_cost_pesewas: 900, buyer_price_pesewas: 1100 },
      { product_key: 'metf1000', name: 'Metformin 1000mg', supplier_cost_pesewas: 1300, buyer_price_pesewas: 1100 },
    ] },
];
const supplierOrders = [
  { id: 'so-1', ref: 'SO-1', supplier_name: 'MedRx Chemist', buyer_name: 'Beta Pharmacy', status: 'new', rider_name: null, item_count: 3, created_at: new Date(Date.now() - 2 * 3600e3).toISOString() },
  { id: 'so-2', ref: 'SO-2', supplier_name: 'MedRx Chemist', buyer_name: 'City Pharmacy', status: 'confirmed', driver_id: null, rider_name: null, item_count: 2, created_at: new Date().toISOString() },
  { id: 'so-3', ref: 'SO-3', supplier_name: 'Spintex Chemist', buyer_name: 'Beta Pharmacy', status: 'packed', rider_name: 'Kofi Rider', driver_id: 4, pickup_code: '3999', item_count: 1, created_at: new Date().toISOString() },
  { id: 'so-4', ref: 'SO-4', supplier_name: 'Spintex Chemist', buyer_name: 'Beta Pharmacy', status: 'picked_up', rider_name: 'Kofi Rider', driver_id: 4, item_count: 1, created_at: new Date().toISOString() },
];
const buyerDeliveries = [
  { id: 'ord-1', ref: 'ORD-1', buyer_name: 'Beta Pharmacy', status: 'ready_for_pickup', rider_name: null, driver_id: null, item_count: 3, created_at: new Date().toISOString() },
  { id: 'ord-2', ref: 'ORD-2', buyer_name: 'City Pharmacy', status: 'ready_for_pickup', rider_name: 'Kofi Rider', driver_id: 4, item_count: 1, created_at: new Date().toISOString() },
  { id: 'ord-3', ref: 'ORD-3', buyer_name: 'Alpha Pharma', status: 'out_for_delivery', rider_name: 'Kofi Rider', driver_id: 4, item_count: 2, created_at: new Date().toISOString() },
];
const riders = [{ id: 9, name: 'Kojo Mensah' }, { id: 12, name: 'Ama Boateng' }];
const summary = {
  gmv_pesewas: 250000, supplier_payout_pesewas: 200000, estimated_margin_pesewas: 50000, refunded_pesewas: 15000, paid_order_count: 4,
  refund_history: [{ id: 27, order_ref: 'ab12', buyer_name: 'Beta Pharmacy', amount_pesewas: 15000, reason: 'Item could not be supplied', status: 'processed' }],
};

const mountPage = async () => {
  const wrapper = mount(WholesaleAdminPage, { global: { stubs } });
  await flushPromises();
  return wrapper;
};
const text = (w: { text: () => string }) => w.text().replace(/\s+/g, ' ');

describe('admin wholesale sourcing desk', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminStore.hasRole = () => true;
    http.get.mockImplementation(async (url: string) => {
      if (url === `${B}/sourcing`) return { success: true, data: sourcing };
      if (url === `${B}/shortages`) return { success: true, data: shortages };
      if (url === `${B}/supplier-orders`) return { success: true, data: supplierOrders };
      if (url === `${B}/riders`) return { success: true, data: riders };
      if (url === `${B}/orders`) return { success: true, data: buyerDeliveries };
      if (url === `${B}/summary`) return { success: true, data: summary };
      if (url === `${B}/companies`) return { success: true, data: [{ company_id: 88, name: 'Alpha Pharma', supplier_enabled: false, buyer_enabled: true }] };
      if (url === `${B}/listings`) return { success: true, data: [
        { id: 1, company_id: 88, company_name: 'Alpha Pharma', product_id: 'p1', brand_name: 'Amoxil 500', pack: 'Box of 100', cost_pesewas: 8500, quantity: 12, status: 'active', expiry_date: '2027-03-15' },
        { id: 2, company_id: 77, company_name: 'Beta Chemist', product_id: 'p2', brand_name: 'Zinc 20mg', pack: 'Tin', cost_pesewas: 1200, quantity: 40, status: 'paused', expiry_date: null },
      ], pagination: { page: 1, limit: 50, total: 2, totalPages: 1 } };
      if (url === '/api/platform-settings') return { success: true, data: [
        { setting_key: 'wholesale_markup_percent', setting_value: '10' },
        { setting_key: 'wholesale_pickup_latitude', setting_value: '5.6037' },
        { setting_key: 'wholesale_pickup_longitude', setting_value: '-0.1870' },
        { setting_key: 'wholesale_pickup_address', setting_value: 'MedsGH Hub, Accra' },
      ] };
      return { success: true, data: [] };
    });
    http.post.mockResolvedValue({ success: true, data: {} });
    http.put.mockResolvedValue({ success: true, data: {} });
  });

  describe('To source', () => {
    it('lists paid demand with the suggested supplier and why', async () => {
      const w = await mountPage();
      const t = text(w);
      expect(t).toContain('Amoxicillin 500mg');
      expect(t).toContain('Box of 100');
      expect(t).toContain('3 pharmacies');
      expect(t).toContain('MedRx Chemist');
      expect(t).toContain('Has 60 · cheapest');
      expect(t).toContain('Has 6 · not enough for all 10');
      expect(t).not.toContain('lowest_cost_with_stock');
      expect(t).toContain('No supplier in stock');
    });

    it('shows the tab counts and the pinned shortage banner', async () => {
      const w = await mountPage();
      expect(w.find('[data-test="tab-source"]').text()).toContain('To source (3)');
      expect(w.find('[data-test="tab-shortages"]').text()).toContain('Shortages (1)');
      expect(text(w)).toContain('Shortage · Metformin 500mg, 2 short');
      expect(text(w)).toContain('Supplier sent 3 of 5 for order WS-4821 (Ogbojo Pharmacy)');
    });

    it('sends one product to its suggested supplier', async () => {
      const w = await mountPage();
      await w.find('[data-test="send-amox500"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledTimes(1);
      expect(http.post).toHaveBeenCalledWith(`${B}/sourcing/route`, { supplier_company_id: 88, line_ids: [11, 12, 13] });
    });

    it('cannot send a product that has no supplier in stock', async () => {
      const w = await mountPage();
      expect(w.find('[data-test="send-cipro500"]').attributes('disabled')).toBeDefined();
    });

    it('sends everything to suggested suppliers in one call', async () => {
      const w = await mountPage();
      await w.find('[data-test="send-all"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledTimes(1);
      expect(http.post).toHaveBeenCalledWith(`${B}/sourcing/route-suggested`, {});
    });

    it('reloads the queue after sending', async () => {
      const w = await mountPage();
      const before = http.get.mock.calls.filter((c) => c[0] === `${B}/sourcing`).length;
      await w.find('[data-test="send-all"]').trigger('click');
      await flushPromises();
      expect(http.get.mock.calls.filter((c) => c[0] === `${B}/sourcing`).length).toBe(before + 1);
    });

    it('summarises the pipeline from supplier orders', async () => {
      const w = await mountPage();
      const t = text(w);
      expect(t).toContain('Waiting on suppliers');
      expect(t).toContain('1 order · oldest 2h');
      expect(t).toContain('Waiting for rider');
      expect(t).toContain('1 pickup');
      expect(t).toContain('Out for delivery');
      expect(t).toContain('1 order');
    });

    it('has no quote-era actions', async () => {
      const w = await mountPage();
      const t = text(w).toLowerCase();
      for (const gone of ['expire old quotes', 'send quotes', 'mark ordered', 'mark received', 'aggregate']) expect(t).not.toContain(gone);
      expect(w.find('[data-test="aggregate-btn"]').exists()).toBe(false);
    });
  });

  describe('Shortages', () => {
    it('reroutes to the suggested supplier', async () => {
      const w = await mountPage();
      expect(text(w)).toContain('Send to Spintex Chemist (has 40)');
      await w.find('[data-test="reroute-31"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledTimes(1);
      expect(http.post).toHaveBeenCalledWith(`${B}/shortages/31/resolve`, { action: 'reroute', supplier_company_id: 90 });
    });

    it('offers a substitute the staff picked', async () => {
      const w = await mountPage();
      await w.find('[data-test="substitute-31"]').trigger('click');
      expect(http.post).not.toHaveBeenCalled();
      await w.find('[data-test="substitute-select"]').setValue('metf850');
      await w.find('[data-test="confirm-resolve-btn"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledTimes(1);
      expect(http.post).toHaveBeenCalledWith(`${B}/shortages/31/resolve`, { action: 'substitute', substitute_product_key: 'metf850' });
    });

    it('refund shows the amount on the confirm step and calls refund once', async () => {
      const w = await mountPage();
      expect(text(w)).toContain('Refund ₵56.60 to buyer');
      await w.find('[data-test="refund-31"]').trigger('click');
      await flushPromises();
      expect(http.post).not.toHaveBeenCalled();
      const dialog = w.find('[data-test="resolve-dialog"]');
      expect(dialog.exists()).toBe(true);
      expect(dialog.text()).toContain('₵56.60');
      await w.find('[data-test="confirm-resolve-btn"]').trigger('click');
      await w.find('[data-test="confirm-resolve-btn"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledTimes(1);
      expect(http.post).toHaveBeenCalledWith(`${B}/shortages/31/resolve`, { action: 'refund' });
    });

    it('cancelling the refund confirm calls nothing', async () => {
      const w = await mountPage();
      await w.find('[data-test="refund-31"]').trigger('click');
      await w.find('[data-test="cancel-resolve-btn"]').trigger('click');
      await flushPromises();
      expect(http.post).not.toHaveBeenCalled();
      expect(w.find('[data-test="resolve-dialog"]').exists()).toBe(false);
    });

    it('explains a failed refund from its code, not its wording, and keeps the shortage', async () => {
      http.post.mockRejectedValueOnce(Object.assign(new Error('x_unstable_wording'), { status: 502, body: { success: false, code: 'refund_failed' } }));
      const w = await mountPage();
      await w.find('[data-test="refund-31"]').trigger('click');
      await w.find('[data-test="confirm-resolve-btn"]').trigger('click');
      await flushPromises();
      expect(text(w)).toContain('Paystack could not process the refund');
      expect(text(w)).not.toContain('x_unstable_wording');
      expect(text(w)).toContain('Metformin 500mg');
    });

    it('tells the user when the item has already moved on (illegal_transition)', async () => {
      http.post.mockRejectedValueOnce(Object.assign(new Error('nope'), { status: 409, body: { code: 'illegal_transition' } }));
      const w = await mountPage();
      await w.find('[data-test="reroute-31"]').trigger('click');
      await flushPromises();
      expect(text(w)).toContain('already moved on');
    });

    it('lists all shortages on the Shortages tab', async () => {
      const w = await mountPage();
      await w.find('[data-test="tab-shortages"]').trigger('click');
      expect(text(w)).toContain('Ogbojo Pharmacy');
      expect(w.find('[data-test="refund-31"]').exists()).toBe(true);
    });
  });

  describe('Deliveries', () => {
    it('assigns a rider picked from the rider list to a confirmed order', async () => {
      const w = await mountPage();
      await w.find('[data-test="tab-deliveries"]').trigger('click');
      expect(w.find('[data-test="assign-rider-so-2"]').attributes('disabled')).toBeDefined();
      const options = w.find('[data-test="rider-select-so-2"]').findAll('option').map((o) => o.text());
      expect(options).toContain('Kojo Mensah');
      await w.find('[data-test="rider-select-so-2"]').setValue('12');
      await w.find('[data-test="assign-rider-so-2"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledTimes(1);
      expect(http.post).toHaveBeenCalledWith(`${B}/supplier-orders/so-2/assign-rider`, { driver_id: 12 });
    });

    it('marks a supplier order received at MedsGH, with or without a rider', async () => {
      const w = await mountPage();
      await w.find('[data-test="tab-deliveries"]').trigger('click');
      // so-2 is confirmed and so-3 is packed with a rider. A supplier who brings it themselves has no rider yet.
      await w.find('[data-test="delivered-so-4"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledWith(`${B}/supplier-orders/so-4/delivered`, {});
      expect(w.find('[data-test="delivered-so-4"]').text()).toContain('Received at MedsGH');
    });

    it('words the supplier leg as packed and received at MedsGH', async () => {
      const w = await mountPage();
      await w.find('[data-test="tab-deliveries"]').trigger('click');
      expect(text(w)).toContain('Packed');
      expect(text(w)).not.toContain('Ready for pickup');
      await w.find('[data-test="delivered-so-4"]').trigger('click');
      await flushPromises();
      expect(text(w)).toContain('Marked received at MedsGH.');
    });

    it('lists orders waiting for their delivery to the buyer and moves them along', async () => {
      const w = await mountPage();
      await w.find('[data-test="tab-deliveries"]').trigger('click');
      const t = text(w);
      expect(t).toContain('Deliveries to buyers');
      expect(t).toContain('Beta Pharmacy');
      await w.find('[data-test="order-rider-select-ord-1"]').setValue('12');
      await w.find('[data-test="order-assign-rider-ord-1"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledWith(`${B}/orders/ord-1/assign-rider`, { driver_id: 12 });
      await w.find('[data-test="order-picked-up-ord-2"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledWith(`${B}/orders/ord-2/picked-up`, {});
      await w.find('[data-test="order-delivered-ord-3"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledWith(`${B}/orders/ord-3/delivered`, {});
    });

    it('tells staff when there are no verified riders to choose from', async () => {
      const base = http.get.getMockImplementation()!;
      http.get.mockImplementation(async (url: string) => (url === `${B}/riders` ? { success: true, data: [] } : base(url)));
      const w = await mountPage();
      await w.find('[data-test="tab-deliveries"]').trigger('click');
      expect(w.find('[data-test="no-riders"]').text()).toContain('No verified riders');
      expect(w.find('[data-test="no-riders"]').text()).toContain('Ind. Riders');
    });

    it('has no sourcing heading above the tabs', async () => {
      const w = await mountPage()
      expect(w.text()).not.toContain('Wholesale sourcing')
      expect(w.text()).not.toContain('grouped by product')
      expect(w.find('[data-test="tab-deliveries"]').exists()).toBe(true)
    })

    it('shows staff the pickup code only while the rider is collecting', async () => {
      const w = await mountPage()
      await w.find('[data-test="tab-deliveries"]').trigger('click')
      expect(w.find('[data-test="pickup-code-so-3"]').text()).toContain('3999')
      expect(w.find('[data-test="pickup-code-so-4"]').exists()).toBe(false)
    })

    it('does not offer a rider for an order the supplier has not confirmed', async () => {
      const w = await mountPage();
      await w.find('[data-test="tab-deliveries"]').trigger('click');
      expect(w.find('[data-test="rider-select-so-1"]').exists()).toBe(false);
    });

    it('marks picked up only once a rider is assigned, then delivered', async () => {
      const w = await mountPage();
      await w.find('[data-test="tab-deliveries"]').trigger('click');
      expect(w.find('[data-test="picked-up-so-2"]').exists()).toBe(false);
      await w.find('[data-test="picked-up-so-3"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledWith(`${B}/supplier-orders/so-3/picked-up`, {});
      await w.find('[data-test="delivered-so-4"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledWith(`${B}/supplier-orders/so-4/delivered`, {});
    });
  });

  describe('Money', () => {
    it('shows GMV, owed to suppliers, margin and refunds', async () => {
      const w = await mountPage();
      await w.find('[data-test="tab-money"]').trigger('click');
      const t = text(w);
      expect(t).toContain('2,500.00');
      expect(t).toContain('Owed to suppliers');
      expect(t).toContain('2,000.00');
      expect(t).toContain('500.00');
      expect(t).toContain('150.00');
      expect(t).toContain('Item could not be supplied');
    });
  });

  describe('Listed products', () => {
    it('shows every listed product with its pharmacy and re-sorts by pharmacy or product', async () => {
      const w = await mountPage();
      await w.find('[data-test="tab-listed"]').trigger('click');
      await flushPromises();
      expect(http.get).toHaveBeenCalledWith(`${B}/listings`, { params: { sort: 'pharmacy', page: 1, limit: 50 } });
      const t = text(w);
      expect(t).toContain('Amoxil 500');
      expect(t).toContain('Alpha Pharma');
      expect(t).toContain('Beta Chemist');
      expect(t).toContain('85.00');
      expect(t).toContain('Paused');

      await w.find('[data-test="listed-sort"]').setValue('product');
      await flushPromises();
      expect(http.get).toHaveBeenLastCalledWith(`${B}/listings`, { params: { sort: 'product', page: 1, limit: 50 } });

      await w.find('[data-test="listed-search"]').setValue('zinc');
      await w.find('[data-test="listed-search-form"]').trigger('submit');
      await flushPromises();
      expect(http.get).toHaveBeenLastCalledWith(`${B}/listings`, { params: { sort: 'product', search: 'zinc', page: 1, limit: 50 } });
    });
  });

  describe('Pharmacies', () => {
    it('toggles access, filters, and sets markup and the pickup point from the Options pop-up', async () => {
      const w = await mountPage();
      await w.find('[data-test="tab-pharmacies"]').trigger('click');
      await w.find('[data-test="toggle-supplier-88"]').trigger('click');
      await flushPromises();
      expect(http.put).toHaveBeenCalledWith(`${B}/companies/88/access`, { supplier_enabled: true });

      // The markup is not on the page until Options is opened, and there is no manual delivery fee box.
      expect(w.find('[data-test="markup-input"]').exists()).toBe(false);
      expect(w.find('[data-test="delivery-fee-input"]').exists()).toBe(false);
      await w.find('[data-test="options-button"]').trigger('click');
      expect((w.find('[data-test="markup-input"]').element as HTMLInputElement).value).toBe('10');
      expect((w.find('[data-test="pickup-lat-input"]').element as HTMLInputElement).value).toBe('5.6037');
      expect(w.find('[data-test="delivery-fee-input"]').exists()).toBe(false);
      await w.find('[data-test="markup-input"]').setValue('12.5');
      expect((w.find('[data-test="pickup-address-input"]').element as HTMLInputElement).value).toBe('MedsGH Hub, Accra');
      await w.find('[data-test="pickup-address-input"]').setValue('MedsGH Hub, Spintex');
      await w.find('[data-test="pickup-lat-input"]').setValue('5.55');
      await w.find('[data-test="save-markup"]').trigger('click');
      await flushPromises();
      expect(http.put).toHaveBeenCalledWith('/api/platform-settings/bulk', {
        settings: [
          { key: 'wholesale_markup_percent', value: '12.5' },
          { key: 'wholesale_pickup_latitude', value: '5.55' },
          { key: 'wholesale_pickup_longitude', value: '-0.1870' },
          { key: 'wholesale_pickup_address', value: 'MedsGH Hub, Spintex' },
        ],
      });
      expect(w.find('[data-test="markup-input"]').exists()).toBe(false);

      await w.find('[data-test="company-search-input"]').setValue('nonexistent');
      expect(text(w)).not.toContain('Alpha Pharma');
      await w.find('[data-test="company-search-input"]').setValue('Alpha');
      expect(text(w)).toContain('Alpha Pharma');
    });
  });
  describe('Cost against price and unsourceable lines', () => {
    it('shows cost next to price and margin on a sourcing group, and warns on a loss', async () => {
      const w = await mountPage();
      const t = text(w);
      expect(t).toContain('Cost ₵10.00 · price ₵11.00 · margin ₵1.00 each');
      expect(t).toContain('Cost ₵5.00 · price ₵4.00 · loses ₵1.00 each');
      expect(w.find('[data-test="loss-warning-ors"]').exists()).toBe(true);
      expect(w.find('[data-test="loss-warning-amox500"]').exists()).toBe(false);
    });

    it('shows cost and price on the reroute option and warns when it loses money', async () => {
      const w = await mountPage();
      const t = text(w);
      expect(t).toContain('Cost ₵12.00 · buyer price ₵11.00');
      expect(w.find('[data-test="reroute-loss-31"]').exists()).toBe(true);
    });

    it('shows cost against price per substitute and warns only on a negative margin', async () => {
      const w = await mountPage();
      await w.find('[data-test="substitute-31"]').trigger('click');
      expect(w.find('[data-test="resolve-dialog"]').text()).toContain('Metformin 850mg · cost ₵9.00 · price ₵11.00');
      await w.find('[data-test="substitute-select"]').setValue('metf850');
      expect(w.find('[data-test="substitute-loss-warning"]').exists()).toBe(false);
      await w.find('[data-test="substitute-select"]').setValue('metf1000');
      expect(w.find('[data-test="substitute-loss-warning"]').text()).toContain('Negative margin');
      await w.find('[data-test="confirm-resolve-btn"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledWith(`${B}/shortages/31/resolve`, { action: 'substitute', substitute_product_key: 'metf1000' });
    });

    it('refunds a paid line nobody can supply: confirm shows unit price x quantity, then calls once', async () => {
      const w = await mountPage();
      await w.find('[data-test="line-refund-21"]').trigger('click');
      expect(http.post).not.toHaveBeenCalled();
      expect(w.find('[data-test="line-dialog"]').text()).toContain('₵60.00');
      await w.find('[data-test="confirm-line-btn"]').trigger('click');
      await w.find('[data-test="confirm-line-btn"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledTimes(1);
      expect(http.post).toHaveBeenCalledWith(`${B}/lines/21/resolve`, { action: 'refund' });
    });

    it('cancelling the line refund calls nothing', async () => {
      const w = await mountPage();
      await w.find('[data-test="line-refund-21"]').trigger('click');
      await w.find('[data-test="cancel-line-btn"]').trigger('click');
      expect(http.post).not.toHaveBeenCalled();
      expect(w.find('[data-test="line-dialog"]').exists()).toBe(false);
    });

    it('holds a line with an optional reason', async () => {
      const w = await mountPage();
      await w.find('[data-test="line-hold-21"]').trigger('click');
      await w.find('[data-test="hold-reason-input"]').setValue('Waiting for restock');
      await w.find('[data-test="confirm-line-btn"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledWith(`${B}/lines/21/resolve`, { action: 'hold', reason: 'Waiting for restock' });

      http.post.mockClear();
      await w.find('[data-test="line-hold-21"]').trigger('click');
      await w.find('[data-test="confirm-line-btn"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledWith(`${B}/lines/21/resolve`, { action: 'hold' });
    });

    it('shows held lines as on hold with the reason, and does not send them with the group', async () => {
      const w = await mountPage();
      expect(text(w)).toContain('On hold: Waiting for restock');
      expect(w.find('[data-test="line-hold-41"]').exists()).toBe(false);
      await w.find('[data-test="send-ors"]').trigger('click');
      await flushPromises();
      expect(http.post).toHaveBeenCalledWith(`${B}/sourcing/route`, { supplier_company_id: 90, line_ids: [42] });
    });

    it('lets only managers refund, but any staff hold', async () => {
      adminStore.hasRole = (r: string) => r !== 'manager';
      const w = await mountPage();
      expect(w.find('[data-test="line-refund-21"]').exists()).toBe(false);
      expect(w.find('[data-test="refund-31"]').exists()).toBe(false);
      expect(w.find('[data-test="line-hold-21"]').exists()).toBe(true);
    });

    it('explains line_not_resolvable and refund_failed by code', async () => {
      http.post.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 409, body: { code: 'line_not_resolvable' } }));
      let w = await mountPage();
      await w.find('[data-test="line-hold-21"]').trigger('click');
      await w.find('[data-test="confirm-line-btn"]').trigger('click');
      await flushPromises();
      expect(text(w)).toContain('no longer waiting to be sourced');

      http.post.mockRejectedValueOnce(Object.assign(new Error('y'), { status: 502, body: { code: 'refund_failed' } }));
      w = await mountPage();
      await w.find('[data-test="line-refund-21"]').trigger('click');
      await w.find('[data-test="confirm-line-btn"]').trigger('click');
      await flushPromises();
      expect(text(w)).toContain('Paystack could not process the refund');
    });
  });
});
