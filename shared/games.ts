export interface GameSettings {
  language: 'English' | 'Filipino';
  players: number;
  timer: number;
  privateGame: boolean;
}
export interface LobbyPlayer { uid: number; name: string; username: string; host: boolean; }
export interface GameLobby {
  chat?: import('./chat.js').GameChatSnapshot;
  match?: import('./match.js').MatchView;
  code: string;
  settings: GameSettings;
  players: LobbyPlayer[];
  hostUid: number;
  expiresAt: string;
}
