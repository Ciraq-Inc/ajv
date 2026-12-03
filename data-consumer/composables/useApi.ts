type RequestOptions = {
  params?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
};

export type ApiInstance = {
  get: (path: string, options?: RequestOptions) => Promise<any>;
  post: (path: string, body?: unknown) => Promise<any>;
  getBlob: (path: string, options?: RequestOptions) => Promise<Blob>;
};

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

let refreshPromise: Promise<string | null> | null = null;

export const useApi = (): ApiInstance => {
  const config = useRuntimeConfig();

  const refreshSession = (): Promise<string | null> => {
    if (refreshPromise) return refreshPromise;
    const refreshToken = localStorage.getItem('dataConsumerRefreshToken');
    if (!refreshToken) return Promise.resolve(null);

    refreshPromise = (async () => {
      try {
        const response = await fetch(`${config.public.apiBase}/api/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.success || !result.access_token) return null;
        localStorage.setItem('dataConsumerToken', result.access_token);
        if (result.refresh_token) localStorage.setItem('dataConsumerRefreshToken', result.refresh_token);
        return result.access_token as string;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
    return refreshPromise;
  };

  const request = async (path: string, options: RequestOptions = {}, blob = false, retried = false): Promise<any> => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(options.params ?? {})) {
      if (value !== undefined && value !== '') query.set(key, String(value));
    }
    const queryString = query.toString();
    const url = `${config.public.apiBase}${path}${queryString ? `?${queryString}` : ''}`;
    const token = import.meta.client ? localStorage.getItem('dataConsumerToken') : null;
    const response = await fetch(url, {
      method: options.body === undefined ? 'GET' : 'POST',
      headers: {
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    });

    if (response.status === 401 && !retried && token && path !== '/api/auth/refresh') {
      const freshToken = await refreshSession();
      if (freshToken) return request(path, options, blob, true);
    }

    if (blob) {
      if (!response.ok) throw new ApiError('Unable to download the report.', response.status);
      return response.blob();
    }

    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new ApiError(result.message || 'The request failed.', response.status);
    return result;
  };

  return {
    get: (path, options) => request(path, options),
    post: (path, body) => request(path, { body }),
    getBlob: (path, options) => request(path, options, true),
  };
};
