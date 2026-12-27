import { getLocale, t } from './i18n';
import { appHeaders, keepSession, native, server } from './native';
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(server + '/api' + path, {
    method,
    credentials: native ? 'omit' : 'include',
    headers: {
      ...appHeaders(),
      'X-Locale': getLocale(),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw new ApiError(t('Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.'), 0);
  });
  const text = await response.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError(t('Sunucu yanıtı okunamadı.'), response.status);
  }
  if (!response.ok) throw new ApiError(data.message || t('İşlem tamamlanamadı.'), response.status);
  if (native && typeof data.session === 'string') await keepSession(data.session);
  return data;
}
