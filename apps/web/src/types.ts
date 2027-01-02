export type PageId =
  | 'home'
  | 'swipe'
  | 'matching'
  | 'call'
  | 'summary'
  | 'friends'
  | 'history'
  | 'credits'
  | 'gold'
  | 'profile'
  | 'preferences'
  | 'matching-preferences'
  | 'privacy'
  | 'terms'
  | 'community'
  | 'cookies'
  | 'payments'
  | 'imprint'
  | 'security'
  | 'blocked'
  | 'delete'
  | 'help'
  | 'invite'
  | 'login'
  | 'signup'
  | 'install'
  | 'cancel'
  | 'withdraw'
  | 'admin';
export type Theme = 'system' | 'light' | 'dark';
export interface Person {
  id: string;
  name: string;
  city: string;
  country: string;
  language: string;
  rating: number;
  reviews: number;
  gold: boolean;
  color: 'coral' | 'peach' | 'sage';
  avatar?: string | null;
  /** Shown text about them; set only in the Swipe deck, call invitations and calls. */
  bio?: string;
  /** Shown together with the text; null when they have not added it. */
  age?: number | null;
  /** Card photo; set only in the Swipe deck. */
  photo?: string | null;
  presence?: 'online' | 'busy' | 'offline';
}
export interface Profile {
  name: string;
  email: string;
  avatar?: string | null;
  photoInSwipe?: boolean;
  city: string;
  country: string;
  bio: string;
  /** Missing means the person has not decided yet; the server then keeps the text private. */
  showBio?: boolean;
  showRegion: boolean;
  language?: string;
  gender: 'Kadın' | 'Erkek' | 'Belirtmek istemiyorum';
}
export interface Preferences {
  theme: Theme;
  notifications: boolean;
  reduceMotion: boolean;
  goldAutoExtend: boolean;
  /** Missing means on: accounts created before sounds existed. */
  sounds?: boolean;
  locale?: 'tr' | 'de' | 'en';
  onboarded?: boolean;
  /** Daily reminder before the Vate hour; only sent when switched on. */
  vateHour?: boolean;
  /** The home screen no longer asks for the birth year. */
  ageAsked?: boolean;
}
export interface MatchPreferences {
  language: string;
  country: string;
  gender: 'Karışık' | 'Kadın' | 'Erkek';
  /** Kilometres; missing or null means no limit. */
  distance?: number | null;
  /** Null means open-ended; both null means any age. */
  ageMin?: number | null;
  ageMax?: number | null;
}
export interface FriendRequest {
  id: string;
  person: Person;
  direction: 'incoming' | 'outgoing';
}
export interface SentHeart {
  person: Person;
  callId: string;
  intro: string;
  card: { intro: string } | null;
}
export interface HistoryItem {
  id: string;
  person: Person;
  date: string;
  duration: number;
  connected: boolean;
  addedMinutes: number;
  rating?: number;
  safety?: boolean | null;
}
export interface Transaction {
  id: string;
  date: string;
  credits: number;
  label: string;
  amount: number;
  currency?: string;
}
export interface AppData {
  version: 1;
  profile: Profile;
  preferences: Preferences;
  matching: MatchPreferences;
  /** When the approximate location was last shared; null while it is off. */
  locatedAt?: string | null;
  /** Own birth year; null until added. */
  birthYear?: number | null;
  credits: number;
  gold: boolean;
  goldStatus: 'active' | 'trialing' | null;
  goldUntil: string | null;
  goldTrialAvailable: boolean;
  mfaEnabled?: boolean;
  mfaRecoveryRemaining?: number;
  friends: Person[];
  hearts: SentHeart[];
  requests: FriendRequest[];
  blocked: Person[];
  history: HistoryItem[];
  transactions: Transaction[];
}
export interface CallSession {
  id: string;
  status: 'connecting' | 'active';
  person: Person;
  startedAt: number;
  expiresAt: number;
  addedMinutes: number;
}
export interface CallInvite {
  id: string;
  kind?: 'friend' | 'swipe';
  direction: 'incoming' | 'outgoing';
  person: Person;
  expiresAt: number;
}
export interface AppState {
  data: AppData;
  call: CallSession | null;
  lastCall: HistoryItem | null;
  callInvite: CallInvite | null;
  /** The running or next daily hour, in server time. */
  vateHour?: { startsAt: number; endsAt: number };
}
