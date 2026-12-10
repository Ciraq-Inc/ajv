import type { ApiInstance, DownloadProgress } from '~/composables/useApi';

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
  summary_file_name?: string | null;
  summary_file_size?: number | null;
  locations_file_name?: string | null;
  locations_file_size?: number | null;
  fulfilled_at?: string | null;
  rejection_reason?: string | null;
  created_at: string;
}

export type DownloadKind = 'raw' | 'summary' | 'locations';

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
  async downloadRequest(
    id: number,
    fileName?: string | null,
    kind: DownloadKind = 'raw',
    onProgress?: (progress: DownloadProgress) => void,
    fallbackTotalBytes?: number | null
  ): Promise<void> {
    try {
      const res = await api.get(`/api/data-consumer/requests/${id}/download`, {
        params: { kind, mode: 'url' },
      }) as { success?: boolean; data?: { url?: string; fileName?: string } };
      const signedUrl = res?.data?.url;
      if (signedUrl) {
        const a = document.createElement('a');
        a.href = signedUrl;
        a.download = res?.data?.fileName || fileName || `data-request-${id}-${kind}.csv`;
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return;
      }
    } catch {
      // Fall back to authenticated stream download if presigned URL fails
    }

    const query = kind === 'raw' ? '' : `?kind=${kind}`;
    const blob = await api.getBlob(`/api/data-consumer/requests/${id}/download${query}`, undefined, {
      onProgress,
      fallbackTotalBytes,
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || `data-request-${id}-${kind}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  },
});
