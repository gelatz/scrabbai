import { randomUUID, createHash } from 'node:crypto';
import { getCache } from '@vercel/functions';
import type { GameChatSnapshot } from '../shared/chat.js';
import type { RoomChat } from './game-chat.js';

type Cache = Pick<ReturnType<typeof getCache>, 'get' | 'set' | 'delete'>;

// Call append while holding the existing room-row lock to serialize writers.
// All functions run in one region and share this ephemeral cache, not Neon chat rows.
export class VercelGameChatStore {
  constructor(private cache: Cache = getCache({
    namespace: ['scrabbai-chat-v1', process.env.VERCEL_PROJECT_ID, process.env.VERCEL_ENV, process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL].join(':'),
    keyHashFunction: key => createHash('sha256').update(key).digest('hex'),
  })) {}

  private async room(roomId: string, expiresAt: Date): Promise<{ chat: RoomChat; created: boolean }> {
    const found = await this.cache.get(roomId) as RoomChat | null;
    if (found && found.expiresAt > Date.now()) return { chat: found, created: false };
    return { chat: { id: randomUUID(), revision: 0, expiresAt: expiresAt.getTime(), messages: [] }, created: true };
  }

  private async save(roomId: string, chat: RoomChat) {
    await this.cache.set(roomId, chat, { ttl: Math.max(1, Math.min(86400, Math.ceil((chat.expiresAt - Date.now()) / 1000))), name: 'temporary-game-chat' });
  }

  private snapshot(chat: RoomChat): GameChatSnapshot {
    return { id: chat.id, revision: chat.revision, messages: chat.messages.map(({ requestId: _requestId, ...message }) => ({ ...message })) };
  }

  async read(roomId: string, expiresAt: Date): Promise<GameChatSnapshot> {
    const { chat, created } = await this.room(roomId, expiresAt);
    if (created) await this.save(roomId, chat);
    return this.snapshot(chat);
  }

  async append(roomId: string, expiresAt: Date, author: { uid: number; name: string }, text: string, requestId: string): Promise<GameChatSnapshot> {
    const { chat } = await this.room(roomId, expiresAt);
    if (!chat.messages.some(message => message.uid === author.uid && message.requestId === requestId)) {
      chat.messages.push({ id: randomUUID(), ...author, text, requestId, sentAt: new Date().toISOString() });
      chat.messages = chat.messages.slice(-100); chat.revision++;
      await this.save(roomId, chat);
    }
    return this.snapshot(chat);
  }

  async clear(roomId: string) { await this.cache.delete(roomId); }
}
