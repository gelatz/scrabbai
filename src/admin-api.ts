export function pageNumbers(page: number, last: number): (number | string)[] {
  const pages = [...new Set([1, last, page - 1, page, page + 1].filter(value => value >= 1 && value <= last))].sort((a, b) => a - b);
  return pages.flatMap((value, index) => index && value - pages[index - 1] > 1 ? [`gap-${value}`, value] : [value]);
}
export async function adminRequest<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal, timeout = 15000): Promise<T> {
  const multipart = body instanceof FormData;
  const response = await fetch(`/api/admin${path}`, { method, credentials: 'same-origin',
    headers: { ...(!multipart ? { 'Content-Type': 'application/json' } : {}), 'X-Scrabbai-Request': '1' },
    body: multipart ? body : body ? JSON.stringify(body) : undefined,
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'This request could not be completed.');
  return result as T;
}
