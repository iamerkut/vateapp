import { useState } from 'react';
import { Flag, Mic, ShieldAlert } from 'lucide-react';
import { api } from '../api';
import { t } from '../i18n';
import { useApp } from '../state/AppContext';
import { Badge, Button, Modal } from './ui';
import '../pages/call.css';

export function ReportDialog({
  open,
  onClose,
  path,
  name,
  inCall = false,
  blocked = false,
  micLive = false,
  onReported,
}: {
  open: boolean;
  onClose: () => void;
  /** API resource the report belongs to: a call or a Swipe card. */
  path: string;
  name: string;
  inCall?: boolean;
  blocked?: boolean;
  micLive?: boolean;
  onReported?: () => void;
}) {
  const { refresh, notify } = useApp();
  const [reason, setReason] = useState('');
  const [detail, setDetail] = useState('');
  const [block, setBlock] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  async function report() {
    if (!reason || sending) return;
    setError('');
    setSending(true);
    try {
      await api(path + '/report', 'POST', {
        reason,
        detail,
        block: block && !blocked,
      });
      await refresh();
      notify(
        block && !blocked
          ? t('Bildirim kaydedildi; kullanıcı engellendi.')
          : t('Bildirim kaydedildi.'),
      );
      setDetail('');
      setReason('');
      setBlock(true);
      onClose();
      onReported?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }
  return (
    <Modal open={open} onClose={onClose} title={t('Şikâyet et / Engelle')}>
      <form
        className="room-report grid"
        onSubmit={(e) => {
          e.preventDefault();
          void report();
        }}
      >
        <p className="subtle">{t('{name} hakkında ne bildirmek istersin?', { name })}</p>
        {micLive && (
          <p className="room-mic-notice flex items-center gap-2" role="status">
            <Mic size={17} aria-hidden="true" />
            {t('Mikrofonun açık. Karşı taraf seni duyabilir.')}
          </p>
        )}
        <label className="field">
          {t('Bildirim nedeni')}
          <select
            required
            disabled={sending}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          >
            <option value="">{t('Bir neden seç')}</option>
            <option value="Rahatsız edici davranış">{t('Rahatsız edici davranış')}</option>
            <option value="Uygunsuz içerik">{t('Uygunsuz içerik')}</option>
            <option value="Sahte hesap / Spam">{t('Sahte hesap / Spam')}</option>
            <option value="Reşit olmayan kullanıcı">{t('Reşit olmayan kullanıcı')}</option>
            <option value="Diğer">{t('Diğer')}</option>
          </select>
        </label>
        <label className="field">
          <span className="flex justify-between gap-2">
            <span>
              {t('Açıklama')} <span className="subtle">{t('(isteğe bağlı)')}</span>
            </span>
            <span aria-hidden="true" className="subtle tabular-nums">
              {detail.length}/500
            </span>
          </span>
          <textarea
            maxLength={500}
            rows={3}
            disabled={sending}
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            placeholder={t('Ne olduğunu kısaca anlat.')}
          />
        </label>
        {blocked ? (
          <Badge tone="neutral">{t('Engellendi')}</Badge>
        ) : (
          <label className="check-row">
            <input
              type="checkbox"
              checked={block}
              disabled={sending}
              onChange={(e) => setBlock(e.target.checked)}
            />
            <span>
              {inCall
                ? t('Bu kullanıcıyı engelle ve görüşmeyi bitir.')
                : t('Bu kullanıcıyı engelle')}
              <small>
                {block
                  ? t('Tekrar eşleşmezsiniz. Arkadaşsanız bağlantınız kaldırılır.')
                  : inCall && t('Yalnızca bildirirsen görüşme devam eder.')}
              </small>
            </span>
          </label>
        )}
        {error && (
          <p role="alert" className="danger-text">
            {error}
          </p>
        )}
        <Button
          type="submit"
          icon={block && !blocked ? ShieldAlert : Flag}
          variant="danger"
          className="full-width"
          disabled={!reason || sending}
        >
          {sending ? t('İşleniyor…') : block && !blocked ? t('Bildir ve engelle') : t('Bildir')}
        </Button>
        <p className="microcopy">{t('Bildirimin moderasyon ekibinin incelemesine iletilir.')}</p>
      </form>
    </Modal>
  );
}
