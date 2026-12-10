import type { ApiInstance } from '~/composables/useApi';

export interface AdminDataRequestRow {
  id: number;
  request_number: string;
  data_consumer_id: number;
  consumer_username?: string | null;
  consumer_fname?: string | null;
  consumer_lname?: string | null;
  consumer_email?: string | null;
  report_type: 'sales' | 'purchases';
  report_year: number;
  date_field: string;
  quarters: string[];
  pharmacies: Array<{ company_id: number | string; alternate_company_id?: string | null }>;
  notes?: string | null;
  status: 'pending' | 'in_progress' | 'ready' | 'rejected';
  file_name?: string | null;
  file_size?: number | null;
  summary_file_name?: string | null;
  summary_file_size?: number | null;
  locations_file_name?: string | null;
  locations_file_size?: number | null;
  fulfilled_by_username?: string | null;
  fulfilled_at?: string | null;
  rejection_reason?: string | null;
  generation_error?: string | null;
  generation_progress?: number | null;
  generation_stage?: string | null;
  created_at: string;
}

export const createAdminDataRequestsService = (api: ApiInstance) => ({
  list(status?: string): Promise<{ success: boolean; data: AdminDataRequestRow[] }> {
    return api.get('/api/admin/data-requests', { params: status ? { status } : undefined });
  },
  markInProgress(id: number): Promise<{ success: boolean; data: AdminDataRequestRow }> {
    return api.patch(`/api/admin/data-requests/${id}/in-progress`, {});
  },
  generate(id: number, columns?: string[]): Promise<{ success: boolean; data: AdminDataRequestRow }> {
    return api.post(`/api/admin/data-requests/${id}/generate`, columns ? { columns } : {});
  },
  fulfill(id: number, file: File): Promise<{ success: boolean; data: AdminDataRequestRow }> {
    const formData = new FormData();
    formData.append('file', file);
    return api.request(`/api/admin/data-requests/${id}/fulfill`, {
      method: 'POST',
      body: formData,
    });
  },
  reject(id: number, reason: string): Promise<{ success: boolean; data: AdminDataRequestRow }> {
    return api.post(`/api/admin/data-requests/${id}/reject`, { reason });
  },
});
