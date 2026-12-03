import type { ApiInstance } from '~/composables/useApi';

export interface DataRequestPharmacy {
  company_id: number | string;
  alternate_company_id?: string | null;
}

export interface DataRequestRow {
  id: number;
  request_number: string;
  report_type: 'sales' | 'purchases';
  report_year: number;
  date_field: string;
  quarters: string[];
  pharmacies: DataRequestPharmacy[];
  notes?: string | null;
  status: 'pending' | 'in_progress' | 'ready' | 'rejected';
  file_name?: string | null;
  file_size?: number | null;
  fulfilled_at?: string | null;
  rejection_reason?: string | null;
  created_at: string;
}

export interface CreateDataRequestInput {
  report_type?: 'sales' | 'purchases';
  report_year: number;
  date_field: string;
  quarters: string[];
  pharmacies: DataRequestPharmacy[];
  notes?: string;
}

export const createDataRequestsService = (api: ApiInstance) => ({
  listRequests(): Promise<{ success: boolean; data: DataRequestRow[] }> {
    return api.get('/api/data-consumer/requests');
  },
  createRequest(payload: CreateDataRequestInput): Promise<{ success: boolean; data: DataRequestRow }> {
    return api.post('/api/data-consumer/requests', payload);
  },
  async downloadRequest(id: number, fileName?: string | null): Promise<void> {
    const blob = await api.getBlob(`/api/data-consumer/requests/${id}/download`);
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || `data-request-${id}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  },
});
