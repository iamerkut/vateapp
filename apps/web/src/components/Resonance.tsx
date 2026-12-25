import { memo } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Ghosts } from './Ghosts';
import './resonance.css';

export const Resonance = memo(function Resonance({
  icon: Icon,
  romantic = !Icon,
  searching = false,
}: {
  icon?: LucideIcon;
  romantic?: boolean;
  searching?: boolean;
}) {
  return (
    <div className="resonance" data-romantic={romantic} aria-hidden="true">
      {Icon ? (
        <div className="sound-orb">
          <Icon size="48%" strokeWidth={1.8} />
        </div>
      ) : (
        <div className="resonance-ghosts">
          <Ghosts mode={searching ? 'talk' : 'join'} />
        </div>
      )}
    </div>
  );
});
