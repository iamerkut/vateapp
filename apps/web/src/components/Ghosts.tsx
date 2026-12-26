import { useEffect, useRef, useState } from 'react';
import './ghosts.css';

export type GhostMode = 'join' | 'talk' | 'solo';

const BODY =
  'M371 276C248 276 157 370 157 485C157 573 209 644 286 733C381 843 510 952 590 989C619 1002 622 978 601 942C548 853 525 810 525 747C525 645 590 614 590 510C590 386 500 276 371 276Z';

export const GhostBody = () => <path d={BODY} />;
export const GhostEyes = () => (
  <g transform="rotate(-18 475 473)">
    <g className="ghost-eyes">
      <ellipse cx="432" cy="473" rx="22.5" ry="40.5" />
      <ellipse cx="518" cy="473" rx="22.5" ry="40.5" />
    </g>
  </g>
);

function Ghost() {
  return (
    <>
      <GhostBody />
      <GhostEyes />
    </>
  );
}

/**
 * The two halves of the logo. `join` plays the opening once and rests as a heart;
 * `talk` keeps them apart, passing sound between them, while something is pending;
 * `solo` is one ghost calling out, waiting for an answer.
 * The opening waits until it is on screen, so it is never missed below the fold.
 */
export function Ghosts({ mode = 'join' }: { mode?: GhostMode }) {
  const ref = useRef<SVGSVGElement>(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !ref.current) return;
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setSeen(true),
      { threshold: 0.4 },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [seen]);
  return (
    <svg
      ref={ref}
      className="ghosts"
      data-mode={mode}
      data-waiting={(mode === 'join' && !seen) || undefined}
      viewBox="-150 200 1554 860"
      aria-hidden="true"
    >
      <g className="ghost ghost-left">
        <g className="ghost-float">
          <Ghost />
        </g>
      </g>
      <g className="ghost ghost-right">
        <g className="ghost-float">
          <g transform="translate(1254 0) scale(-1 1)">
            <Ghost />
          </g>
        </g>
      </g>
      <g className="ghost-voice">
        {[90, 170, 230, 170, 90].map((height, i) => (
          <rect key={i} x={497 + i * 60} y={470 - height / 2} width="20" height={height} rx="10" />
        ))}
      </g>
    </svg>
  );
}
