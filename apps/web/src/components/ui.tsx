import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Crown, X, type LucideIcon } from 'lucide-react';
import type { Person } from '../types';
import { useApp } from '../state/AppContext';
import { destinationFor } from '../navigation';
import { Photo } from './Photo';
import { Resonance } from './Resonance';
import { Ghosts, type GhostMode } from './Ghosts';
import { t } from '../i18n';
export function Button({
  children,
  variant = 'primary',
  icon: Icon,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
  icon?: LucideIcon;
}) {
  return (
    <button type="button" className={'button button-' + variant + ' ' + className} {...props}>
      {Icon && <Icon size={18} aria-hidden="true" />}
      {children}
    </button>
  );
}
export function IconButton({
  icon: Icon,
  label,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button type="button" className="icon-button" aria-label={label} title={label} {...props}>
      <Icon size={20} aria-hidden="true" />
    </button>
  );
}
export function Avatar({
  person,
  size = 'md',
  crown = false,
}: {
  person: Pick<Person, 'name' | 'color' | 'avatar'>;
  size?: 'sm' | 'md' | 'lg';
  crown?: boolean;
}) {
  const [failed, setFailed] = useState('');
  return (
    <span className={'avatar avatar-' + size + ' avatar-' + person.color} aria-hidden="true">
      {person.name[0]?.toLocaleUpperCase('tr')}
      {person.avatar && failed !== person.avatar && (
        <Photo
          className="avatar-photo"
          path={'/avatars/' + person.avatar}
          alt=""
          onError={() => setFailed(person.avatar!)}
        />
      )}
      {crown && (
        <span className="avatar-crown">
          <Crown size={13} />
        </span>
      )}
    </span>
  );
}
export function Badge({
  children,
  tone = 'brand',
}: {
  children: ReactNode;
  tone?: 'brand' | 'gold' | 'success' | 'neutral' | 'danger';
}) {
  return <span className={'badge badge-' + tone}>{children}</span>;
}
export function PageHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  const { page } = useApp();
  return (
    <header className="page-heading night-stage grid content-center gap-2">
      <Resonance
        icon={destinationFor(page)?.icon}
        romantic={['friends', 'profile', 'history', 'matching-preferences', 'invite'].includes(
          page,
        )}
      />
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1>{title}</h1>
      {description && <p className="lead">{description}</p>}
    </header>
  );
}
export function Modal({
  open,
  onClose,
  title,
  children,
  drawer = false,
  dismissible = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  drawer?: boolean;
  dismissible?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open) {
      previousFocus.current = document.activeElement as HTMLElement;
      if (!el.open) el.showModal();
    } else if (el.open) {
      el.close();
      previousFocus.current?.focus();
    }
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={'dialog ' + (drawer ? 'drawer' : '')}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(e) => {
        if (dismissible && e.target === e.currentTarget) {
          const rect = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < rect.left ||
            e.clientX > rect.right ||
            e.clientY < rect.top ||
            e.clientY > rect.bottom
          )
            onClose();
        }
      }}
    >
      <div className="dialog-head">
        <h2>{title}</h2>
        {dismissible && <IconButton icon={X} label={t('Kapat')} onClick={onClose} />}
      </div>
      {children}
    </dialog>
  );
}
export function Toggle({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={'setting-row ' + (disabled ? 'is-disabled' : '')}>
      <span>
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </span>
      <input
        className="switch"
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
export function EmptyState({
  icon: Icon,
  title,
  description,
  ghosts,
  children,
}: {
  icon: LucideIcon;
  ghosts?: GhostMode;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      {ghosts ? (
        <div className="empty-ghosts">
          <Ghosts mode={ghosts} />
        </div>
      ) : (
        <span className="empty-icon">
          <Icon size={28} />
        </span>
      )}
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </div>
  );
}
