import { getLocale, t } from './i18n';
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch('/api' + path, {
    method,
    credentials: 'include',
    headers: {
      'X-Locale': getLocale(),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError(t('Sunucu yanıtı okunamadı.'), response.status);
  }
  if (!response.ok) throw new ApiError(data.message || t('İşlem tamamlanamadı.'), response.status);
  return data;
}
