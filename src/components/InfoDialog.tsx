import Modal from './Modal';
import { primaryButton } from '../ui';

export type DialogKind = 'google' | 'forgot' | 'guest' | 'privacy' | 'terms';
const content: Record<DialogKind, { title: string; description: string }> = {
  google: { title: 'One tap closer to game night.', description: 'Google sign-in is not connected yet. Use your Scrabbai username and password, or create a player account.' },
  forgot: { title: 'Let’s get you back in.', description: 'Password recovery needs an email service and an account recovery method. Contact your administrator for help; no reset email has been sent.' },
  guest: { title: 'More friends. More wordplay.', description: 'Guest play is not connected yet. Create an account to set up a game or join a friend’s lobby using their game code.' },
  privacy: { title: 'Your privacy matters.', description: 'Your account details and a password hash are stored in the project database. Sign-in uses an HTTP-only session cookie. The full privacy policy will be added before public launch.' },
  terms: { title: 'A little fair play.', description: 'Scrabbai is in development. Accounts, private rooms, and multiplayer word games are available. Terms of service will be added before public launch.' },
};
export default function InfoDialog({ kind, onClose }: { kind: DialogKind; onClose: () => void }) {
  return <Modal title={content[kind].title} onClose={onClose}><p>{content[kind].description}</p><button className={`${primaryButton} mt-6 text-lg`} type="button" onClick={onClose}>Got it</button></Modal>;
}
