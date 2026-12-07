import { randomUUID } from 'node:crypto';
import type { GameChatMessage, GameChatSnapshot } from '../shared/chat.js';

export interface RoomChat {
  id: string;
  revision: number;
  expiresAt: number;
  messages: (GameChatMessage & { requestId: string })[];
}

/** Transient room chat. Never serialize this store into the persisted match. */
export class GameChatStore {
  private rooms = new Map<string, RoomChat>();

  private room(roomId: string, expiresAt: Date): RoomChat {
    for (const [id, chat] of this.rooms) if (chat.expiresAt <= Date.now()) this.rooms.delete(id);
    let chat = this.rooms.get(roomId);
    if (!chat) {
      // Bound process memory even if many rooms are abandoned without closing.
      if (this.rooms.size >= 200) this.rooms.delete(this.rooms.keys().next().value!);
      chat = { id: randomUUID(), revision: 0, expiresAt: expiresAt.getTime(), messages: [] };
      this.rooms.set(roomId, chat);
    }
    return chat;
  }

  read(roomId: string, expiresAt: Date): GameChatSnapshot {
    const chat = this.room(roomId, expiresAt);
    return { id: chat.id, revision: chat.revision, messages: chat.messages.map(({ requestId: _requestId, ...message }) => ({ ...message })) };
  }

  append(roomId: string, expiresAt: Date, author: { uid: number; name: string }, text: string, requestId: string): GameChatSnapshot {
    const chat = this.room(roomId, expiresAt);
    if (!chat.messages.some(message => message.uid === author.uid && message.requestId === requestId)) {
      chat.messages.push({ id: randomUUID(), ...author, text, requestId, sentAt: new Date().toISOString() });
      chat.messages = chat.messages.slice(-100);
      chat.revision++;
    }
    return this.read(roomId, expiresAt);
  }

  clear(roomId: string) { this.rooms.delete(roomId); }
}
