import type { ApiInstance } from '~/composables/useApi';

export const createReportsExportService = (api: ApiInstance) => ({
  getQuarterlySummary({ year, dateField, forceRefresh = false }: {
    year?: number | string;
    dateField?: string;
    forceRefresh?: boolean;
  }) {
    const params: Record<string, string | number> = {};
    if (year !== undefined) params.year = year;
    if (dateField) params.date_field = dateField;
    if (forceRefresh) params.refresh = 'true';
    return api.get('/api/reports/cross-tenant/quarterly-summary', { params });
  },
});
