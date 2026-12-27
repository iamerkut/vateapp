import {
  AudioLines,
  Cookie,
  Download,
  FileX2,
  GalleryHorizontalEnd,
  Undo2,
  CreditCard,
  Crown,
  FileText,
  Gift,
  Globe2,
  History,
  LifeBuoy,
  Scale,
  Settings2,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Trash2,
  UserRound,
  UsersRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { PageId } from './types';
import { native } from './native';

// Keep each destination's symbol and label identical in the shell, drawer and page header.
type Destination = { id: PageId; label: string; icon: LucideIcon };
export const mainNav: Destination[] = [
  { id: 'home', label: 'Keşfet', icon: AudioLines },
  { id: 'friends', label: 'Arkadaşlar', icon: UsersRound },
  { id: 'history', label: 'Geçmiş', icon: History },
  { id: 'credits', label: 'Kredi yükle', icon: Wallet },
  { id: 'gold', label: 'Gold', icon: Crown },
];
export const menuGroups: { title: string; items: Destination[] }[] = [
  {
    title: 'HESABIM',
    items: [
      { id: 'profile', label: 'Profil ve hesap', icon: UserRound },
      { id: 'preferences', label: 'Uygulama tercihleri', icon: Settings2 },
      { id: 'matching-preferences', label: 'Eşleşme tercihleri', icon: Globe2 },
      { id: 'invite', label: 'Arkadaşını davet et', icon: Gift },
      ...(native ? [] : [{ id: 'install', label: 'Uygulamayı yükle', icon: Download } as const]),
    ],
  },
  {
    title: 'GÜVENLİK VE YASAL',
    items: [
      { id: 'privacy', label: 'Gizlilik politikası', icon: ShieldCheck },
      { id: 'terms', label: 'Kullanım koşulları', icon: FileText },
      { id: 'community', label: 'Topluluk ve güvenlik', icon: UsersRound },
      { id: 'cookies', label: 'Çerez politikası', icon: Cookie },
      { id: 'payments', label: 'Ödeme ve iade', icon: CreditCard },
      { id: 'security', label: 'Güvenlik bildirimi', icon: ShieldAlert },
      { id: 'imprint', label: 'Yasal bildirim', icon: Scale },
      { id: 'cancel', label: 'Sözleşmeleri buradan feshet', icon: FileX2 },
      { id: 'withdraw', label: 'Sözleşmeden cay', icon: Undo2 },
      { id: 'blocked', label: 'Engellenen kullanıcılar', icon: ShieldBan },
    ],
  },
  { title: 'YARDIM', items: [{ id: 'help', label: 'Yardım ve destek', icon: LifeBuoy }] },
  { title: 'HESAP İŞLEMLERİ', items: [{ id: 'delete', label: 'Hesabı sil', icon: Trash2 }] },
];
export const mobileNav: Destination[] = [
  ...mainNav.slice(0, 3),
  { id: 'profile', label: 'Profil', icon: UserRound },
];
const destinations: Destination[] = [
  ...mainNav,
  ...menuGroups.flatMap(({ items }) => items),
  { id: 'swipe', label: 'Swipe', icon: GalleryHorizontalEnd },
  { id: 'admin', label: 'Yönetim paneli', icon: ShieldCheck },
];
export const destinationFor = (id: PageId) => destinations.find((item) => item.id === id);
