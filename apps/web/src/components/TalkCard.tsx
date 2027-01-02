import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { t } from '../i18n';

const QUESTIONS = [
  'Son zamanlarda seni en çok ne güldürdü?',
  'Boş bir pazar günün nasıl geçer?',
  'Hangi şarkıyı hiç bıkmadan dinlersin?',
  'Yarın bir yere gidebilsen neresi olurdu?',
  'En iyi yaptığın yemek ne?',
  'Sabah insanı mısın, gece kuşu mu?',
  'Son izlediğin güzel film veya dizi hangisi?',
  'Çocukken ne olmak isterdin?',
  'Seni hemen mutlu eden küçük şey ne?',
  'Öğrenmek istediğin bir şey var mı?',
  'Arkadaşların seni nasıl anlatır?',
  'Kahve mi, çay mı? Nasıl içersin?',
  'Bugünün en güzel anı neydi?',
  'Hangi konuda saatlerce konuşabilirsin?',
  'Aldığın en iyi tavsiye neydi?',
  'Deniz mi, dağ mı?',
  'Gizli bir yeteneğin var mı?',
  'En son ne zaman yeni bir şey denedin?',
  'Bir insanda ilk neye dikkat edersin?',
  'Bu yıl için bir hayalin var mı?',
];

/** An optional icebreaker. Both people start at the same card, because it follows the call id. */
export function TalkCard({ callId }: { callId: string }) {
  const [index, setIndex] = useState(() =>
    [...callId].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % QUESTIONS.length, 0),
  );
  return (
    <div className="talk-card">
      <div>
        <span>{t('Sohbet için bir soru')}</span>
        <p aria-live="polite">{t(QUESTIONS[index])}</p>
      </div>
      <button
        type="button"
        aria-label={t('Başka soru')}
        title={t('Başka soru')}
        onClick={() => setIndex((i) => (i + 1) % QUESTIONS.length)}
      >
        <RefreshCw size={20} aria-hidden="true" />
      </button>
    </div>
  );
}
