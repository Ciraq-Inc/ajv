import type { ApiInstance, ApiEnvelope } from '../types';

/** Staff side of the wholesale shop model. Contract: rOS/docs/WHOLESALE_SHOP_MODEL_API.md ("Staff (admin)"). */

export interface WholesaleCompanyAccess {
  company_id: number;
  name: string;
  domain?: string;
  is_active?: boolean;
  supplier_enabled: boolean;
  buyer_enabled: boolean;
}

export type WholesaleSuggestionReason = 'lowest_cost_with_stock' | 'covers_most_products' | 'partial_stock';

export interface WholesaleSuggestedSupplier {
  id: number;
  name: string;
  reason: WholesaleSuggestionReason;
  supplier_cost_pesewas?: number | null;
}

export interface WholesaleMatchingSupplier {
  supplier_company_id: number;
  supplier_name: string;
  cost_pesewas: number;
  available_quantity: number;
  sufficient_stock: boolean;
}

export interface WholesaleSourcingLine {
  line_id: number;
  buyer_name: string;
  quantity: number;
  unit_price_pesewas: number;
  held: boolean;
  hold_reason: string | null;
}

export interface WholesaleSourcingGroup {
  product_key: string;
  name: string;
  pack?: string;
  strength?: string;
  units: number;
  buyer_count: number;
  line_ids: number[];
  buyer_price_pesewas: number;
  supplier_cost_pesewas: number | null;
  held_line_ids: number[];
  lines: WholesaleSourcingLine[];
  suggested_supplier: WholesaleSuggestedSupplier | null;
  matching_suppliers: WholesaleMatchingSupplier[];
}

export interface WholesaleSourcingDesk {
  groups: WholesaleSourcingGroup[];
}

export interface WholesaleCostOption {
  supplier_cost_pesewas: number;
  buyer_price_pesewas: number;
}

export interface WholesaleShortage {
  line_id: number;
  order_ref: string;
  buyer_name: string;
  product_name: string;
  ordered_qty: number;
  supplied_qty: number;
  short_qty: number;
  unit_price_pesewas: number;
  refund_amount_pesewas: number;
  reroute_option?: ({ supplier_company_id: number; supplier_name: string; available_quantity: number } & WholesaleCostOption) | null;
  substitutes?: Array<{ product_key: string; name: string } & WholesaleCostOption>;
}

export type WholesaleShortageResolution =
  | { action: 'reroute'; supplier_company_id: number }
  | { action: 'substitute'; substitute_product_key: string }
  | { action: 'refund' };

export type WholesaleLineResolution = { action: 'refund' } | { action: 'hold'; reason?: string };

export type WholesaleSupplierOrderStatus = 'new' | 'confirmed' | 'packed' | 'picked_up' | 'delivered' | 'cannot_fill';

export interface WholesaleRider {
  id: number;
  name: string;
}

export interface WholesaleSupplierOrder {
  id: string;
  ref: string;
  supplier_name: string;
  buyer_name: string;
  status: WholesaleSupplierOrderStatus;
  rider_name: string | null;
  pickup_code?: string | null;
  driver_id: number | null;
  item_count: number;
  created_at: string;
}

export interface WholesaleBuyerDelivery {
  id: string;
  ref: string;
  buyer_name: string;
  status: 'ready_for_pickup' | 'out_for_delivery' | string;
  rider_name: string | null;
  driver_id: number | null;
  item_count: number;
  created_at: string;
}

export interface WholesaleAdminSummary {
  gmv_pesewas: number;
  supplier_payout_pesewas: number;
  estimated_margin_pesewas: number;
  refunded_pesewas: number;
  paid_order_count: number;
  refund_history: Array<{
    id: number;
    order_id?: string;
    order_ref: string;
    line_id?: number;
    buyer_name: string;
    amount_pesewas: number;
    reason: string | null;
    status: string;
    created_at?: string;
  }>;
}

export interface WholesaleAdminListing {
  id: number;
  company_id: number;
  company_name: string;
  product_id: string;
  brand_name: string | null;
  product_description?: string | null;
  pack: string | null;
  cost_pesewas: number;
  quantity: number;
  status: 'active' | 'paused' | string;
  expiry_date: string | null;
}

export interface WholesaleListingsQuery {
  sort: 'pharmacy' | 'product' | 'newest';
  search?: string;
  status?: 'active' | 'paused';
  page: number;
  limit: number;
}

const BASE = '/api/wholesale/admin';

export const createWholesaleAdminService = (api: ApiInstance) => ({
  listListings(params: WholesaleListingsQuery): Promise<ApiEnvelope<WholesaleAdminListing[]> & { pagination?: { total: number; totalPages: number; page: number } }> {
    return api.get(`${BASE}/listings`, { params });
  },
  listCompanies(): Promise<ApiEnvelope<WholesaleCompanyAccess[]>> {
    return api.get(`${BASE}/companies`);
  },
  updateCompanyAccess(companyId: number, payload: { supplier_enabled?: boolean; buyer_enabled?: boolean }): Promise<ApiEnvelope<WholesaleCompanyAccess>> {
    return api.put(`${BASE}/companies/${companyId}/access`, payload);
  },
  getSourcing(): Promise<ApiEnvelope<WholesaleSourcingDesk>> {
    return api.get(`${BASE}/sourcing`);
  },
  routeLines(payload: { supplier_company_id: number; line_ids: number[] }): Promise<ApiEnvelope<unknown>> {
    return api.post(`${BASE}/sourcing/route`, payload);
  },
  routeSuggested(): Promise<ApiEnvelope<unknown>> {
    return api.post(`${BASE}/sourcing/route-suggested`, {});
  },
  listShortages(): Promise<ApiEnvelope<WholesaleShortage[]>> {
    return api.get(`${BASE}/shortages`);
  },
  resolveShortage(lineId: number, resolution: WholesaleShortageResolution): Promise<ApiEnvelope<unknown>> {
    return api.post(`${BASE}/shortages/${lineId}/resolve`, resolution);
  },
  resolveLine(lineId: number, resolution: WholesaleLineResolution): Promise<ApiEnvelope<unknown>> {
    return api.post(`${BASE}/lines/${lineId}/resolve`, resolution);
  },
  listBuyerDeliveries(): Promise<ApiEnvelope<WholesaleBuyerDelivery[]>> {
    return api.get(`${BASE}/orders`);
  },
  assignOrderRider(orderId: string, driverId: number): Promise<ApiEnvelope<unknown>> {
    return api.post(`${BASE}/orders/${orderId}/assign-rider`, { driver_id: driverId });
  },
  markOrderPickedUp(orderId: string): Promise<ApiEnvelope<unknown>> {
    return api.post(`${BASE}/orders/${orderId}/picked-up`, {});
  },
  markOrderDelivered(orderId: string): Promise<ApiEnvelope<unknown>> {
    return api.post(`${BASE}/orders/${orderId}/delivered`, {});
  },
  listSupplierOrders(): Promise<ApiEnvelope<WholesaleSupplierOrder[]>> {
    return api.get(`${BASE}/supplier-orders`);
  },
  listRiders(): Promise<ApiEnvelope<WholesaleRider[]>> {
    return api.get(`${BASE}/riders`);
  },
  assignRider(supplierOrderId: string, driverId: number): Promise<ApiEnvelope<unknown>> {
    return api.post(`${BASE}/supplier-orders/${supplierOrderId}/assign-rider`, { driver_id: driverId });
  },
  markPickedUp(supplierOrderId: string): Promise<ApiEnvelope<unknown>> {
    return api.post(`${BASE}/supplier-orders/${supplierOrderId}/picked-up`, {});
  },
  markDelivered(supplierOrderId: string): Promise<ApiEnvelope<unknown>> {
    return api.post(`${BASE}/supplier-orders/${supplierOrderId}/delivered`, {});
  },
  getSummary(): Promise<ApiEnvelope<WholesaleAdminSummary>> {
    return api.get(`${BASE}/summary`);
  },
});
