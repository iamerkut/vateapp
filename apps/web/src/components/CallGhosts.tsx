import { useId, useState } from 'react';
import { MicOff } from 'lucide-react';
import type { Person } from '../types';
import { usePhoto } from '../native';
import { GhostBody, GhostEyes } from './Ghosts';
import './call-ghosts.css';

type Face = Pick<Person, 'avatar'>;

/** A ghost wears the person's photo as its face; without one it keeps the logo's eyes. */
function Rider({ face, side }: { face: Face; side: 'left' | 'right' }) {
  const clip = useId();
  const [failed, setFailed] = useState('');
  const avatar = face.avatar && face.avatar !== failed ? face.avatar : null;
  const photo = usePhoto(avatar && '/avatars/' + avatar, () => setFailed(avatar!));
  const x = side === 'left' ? 371 : 883;
  const flip = side === 'right' ? 'translate(1254 0) scale(-1 1)' : undefined;
  return (
    <>
      <g transform={flip}>
        <GhostBody />
        {!photo && <GhostEyes />}
      </g>
      {photo && (
        <g className="ghost-face">
          <clipPath id={clip}>
            <circle cx={x} cy="487" r="176" />
          </clipPath>
          <image
            href={photo}
            x={x - 176}
            y="311"
            width="352"
            height="352"
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${clip})`}
            onError={() => setFailed(avatar!)}
          />
        </g>
      )}
    </>
  );
}

/**
 * The logo as a call: you are the coral half, the other person the cream one. They wait `apart`,
 * lean in `near` while talking and end `joined` as the heart. The bars between them follow
 * whoever is really speaking; `simulated` keeps them moving when there is no real audio.
 */
export function CallGhosts({
  me,
  them,
  mode,
  ready = true,
  muted = false,
  speaking,
  simulated = false,
  reaction,
}: {
  me: Face;
  them: Face;
  mode: 'apart' | 'near' | 'joined';
  ready?: boolean;
  muted?: boolean;
  speaking?: { me: boolean; them: boolean };
  simulated?: boolean;
  reaction?: string;
}) {
  return (
    <div className="call-ghosts" aria-hidden="true">
      <svg
        className="ghosts"
        data-mode={mode === 'joined' ? 'join' : mode}
        data-me={(simulated && !muted) || speaking?.me || undefined}
        data-them={simulated || speaking?.them || undefined}
        viewBox="-90 215 1434 800"
      >
        <g className="ghost ghost-left" data-ready={ready}>
          <g className="ghost-float">
            <Rider face={me} side="left" />
            {muted && (
              <g className="ghost-muted">
                <circle cx="215" cy="620" r="62" />
                <MicOff x={181} y={586} width={68} height={68} />
              </g>
            )}
          </g>
        </g>
        <g className="ghost ghost-right" data-ready={mode !== 'apart'}>
          <g className="ghost-float">
            <Rider face={them} side="right" />
          </g>
        </g>
        <g className="ghost-voice">
          {[90, 170, 230, 170, 90].map((height, i) => (
            <rect
              key={i}
              x={497 + i * 60}
              y={470 - height / 2}
              width="20"
              height={height}
              rx="10"
            />
          ))}
        </g>
      </svg>
      {reaction && (
        <span className="call-reaction" key={reaction}>
          {reaction}
        </span>
      )}
    </div>
  );
}
