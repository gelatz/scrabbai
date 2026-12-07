import type { GameLobby } from '../shared/games';
export class GameApiError extends Error { constructor(message: string, public status: number, public lobby?: GameLobby) { super(message); } }
export async function gameRequest<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/games${path}`, { method, credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-Scrabbai-Request': '1' }, body: body ? JSON.stringify(body) : undefined,
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000) });
  const result = await response.json();
  if (!response.ok) throw new GameApiError(result.message || 'We couldn’t reach your game. Please try again.', response.status, result.lobby);
  return result as T;
}
