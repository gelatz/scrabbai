export interface GameChatMessage {
  id: string;
  uid: number;
  name: string;
  text: string;
  sentAt: string;
}

export interface GameChatSnapshot {
  id: string;
  revision: number;
  messages: GameChatMessage[];
}
