import { useId } from 'react';

function starPoints(cx, cy, outer, inner, rotation) {
  const points = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (rotation - 90 + i * 36) * (Math.PI / 180);
    points.push(
      `${(cx + Math.cos(angle) * radius).toFixed(2)},${(cy + Math.sin(angle) * radius).toFixed(2)}`
    );
  }
  return points.join(' ');
}

function aim(fromX, fromY, toX, toY) {
  return (Math.atan2(toY - fromY, toX - fromX) * 180) / Math.PI + 90;
}

function Germany() {
  return (
    <svg viewBox="0 0 24 16" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="24" height="5.333" fill="#000" />
      <rect y="5.333" width="24" height="5.334" fill="#DD0000" />
      <rect y="10.667" width="24" height="5.333" fill="#FFCE00" />
    </svg>
  );
}

function UnitedKingdom() {
  const clipId = `join-flag-gb-${useId().replace(/:/g, '')}`;
  return (
    <svg viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <clipPath id={clipId}>
        <path d="M0 0h60v30H0z" />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <path d="M0 0h60v30H0z" fill="#012169" />
        <path d="m0 0 60 30m0-30L0 30" stroke="#fff" strokeWidth="6" />
        <path d="m0 0 60 30m0-30L0 30" stroke="#C8102E" strokeWidth="4" />
        <path d="M30 0v30M0 15h60" stroke="#fff" strokeWidth="10" />
        <path d="M30 0v30M0 15h60" stroke="#C8102E" strokeWidth="6" />
      </g>
    </svg>
  );
}

function India() {
  const spokes = [];
  for (let index = 0; index < 24; index += 1) {
    const angle = (index * 15 * Math.PI) / 180;
    spokes.push(
      <line
        key={index}
        x1="12"
        y1="8"
        x2={(12 + Math.cos(angle) * 2.05).toFixed(2)}
        y2={(8 + Math.sin(angle) * 2.05).toFixed(2)}
        stroke="#000080"
        strokeWidth="0.18"
      />
    );
  }
  return (
    <svg viewBox="0 0 24 16" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="24" height="5.333" fill="#FF9933" />
      <rect y="5.333" width="24" height="5.334" fill="#fff" />
      <rect y="10.667" width="24" height="5.333" fill="#138808" />
      <circle cx="12" cy="8" r="2.15" fill="none" stroke="#000080" strokeWidth="0.28" />
      {spokes}
      <circle cx="12" cy="8" r="0.28" fill="#000080" />
    </svg>
  );
}

function Spain() {
  return (
    <svg viewBox="0 0 24 16" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="24" height="4" fill="#AA151B" />
      <rect y="4" width="24" height="8" fill="#F1BF00" />
      <rect y="12" width="24" height="4" fill="#AA151B" />
    </svg>
  );
}

function France() {
  return (
    <svg viewBox="0 0 24 16" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="8" height="16" fill="#0055A4" />
      <rect x="8" width="8" height="16" fill="#fff" />
      <rect x="16" width="8" height="16" fill="#EF4135" />
    </svg>
  );
}

function Bangladesh() {
  return (
    <svg viewBox="0 0 25 15" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="25" height="15" fill="#006A4E" />
      <circle cx="11" cy="7.5" r="4.5" fill="#F42A41" />
    </svg>
  );
}

function SaudiArabia() {
  return (
    <svg viewBox="0 0 24 16" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="24" height="16" fill="#006C35" />
      <path
        d="M4.2 5.6c1.6-.9 3.2.1 4.8-.4 1.6-.5 2.6.5 4.2.1 1.5-.4 2.7.2 4.1-.1"
        fill="none"
        stroke="#fff"
        strokeWidth="0.7"
        strokeLinecap="round"
      />
      <path
        d="M5.4 7.5c1.5-.5 2.8.3 4.3-.1 1.5-.4 2.6.3 4.1 0 1.3-.2 2.3.2 3.4.1"
        fill="none"
        stroke="#fff"
        strokeWidth="0.55"
        strokeLinecap="round"
      />
      <path fill="#fff" d="M5 11.2h12.4l-.7.9H6.1z" />
      <path fill="#fff" d="M16.8 10.5l1.5 1.2-.4.5-1.5-1.2z" />
    </svg>
  );
}

function Turkey() {
  return (
    <svg viewBox="0 0 24 16" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="24" height="16" fill="#E30A17" />
      <circle cx="8.4" cy="8" r="4.1" fill="#fff" />
      <circle cx="9.7" cy="8" r="3.3" fill="#E30A17" />
      <polygon fill="#fff" points={starPoints(14.4, 8, 2.05, 0.82, 18)} />
    </svg>
  );
}

function China() {
  const stars = [
    [5, 5, 2.5, 0],
    [10.2, 1.8, 0.9, aim(10.2, 1.8, 5, 5)],
    [12.1, 3.8, 0.9, aim(12.1, 3.8, 5, 5)],
    [12.1, 6.5, 0.9, aim(12.1, 6.5, 5, 5)],
    [10.2, 8.5, 0.9, aim(10.2, 8.5, 5, 5)],
  ];
  return (
    <svg viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="30" height="20" fill="#DE2910" />
      {stars.map(([cx, cy, radius, rotation]) => (
        <polygon
          key={`${cx}-${cy}`}
          fill="#FFDE00"
          points={starPoints(cx, cy, radius, radius * 0.38, rotation)}
        />
      ))}
    </svg>
  );
}

function Vietnam() {
  return (
    <svg viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="30" height="20" fill="#DA251D" />
      <polygon fill="#FF0" points={starPoints(15, 10, 4.4, 1.7, 0)} />
    </svg>
  );
}

function Thailand() {
  return (
    <svg viewBox="0 0 24 16" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="24" height="16" fill="#A51931" />
      <rect y="2.67" width="24" height="10.66" fill="#F4F5F8" />
      <rect y="5.33" width="24" height="5.34" fill="#2D2A4A" />
    </svg>
  );
}

const flags = {
  de: Germany,
  en: UnitedKingdom,
  hi: India,
  es: Spain,
  fr: France,
  bn: Bangladesh,
  ar: SaudiArabia,
  tr: Turkey,
  zh: China,
  vi: Vietnam,
  th: Thailand,
};

export default function LanguageFlag({ id }) {
  const Flag = flags[id] ?? Germany;
  return (
    <span className="language-flag">
      <Flag />
    </span>
  );
}
