import React from 'react';

/**
 * Absensi BULOG mark in the Kenyal style: flat rounded shapes, each with its
 * solid -edge layer underneath, colours only from tokens. A simplified mark
 * (rice stalk on a rounded tile), not a copy of the official BULOG logo.
 */
export const LogoMark: React.FC<{ className?: string; title?: string; animated?: boolean }> = ({
  className = 'w-12 h-12',
  title,
  animated = true,
}) => (
  <svg
    viewBox="0 0 64 64"
    className={`ky-logo ${animated ? 'ky-logo--animated' : ''} ${className}`}
    role={title ? 'img' : undefined}
    aria-hidden={title ? undefined : true}
  >
    {title && <title>{title}</title>}
    {/* edge layer stays put */}
    <rect x="2" y="8" width="60" height="54" rx="18" fill="var(--primary-edge)" />
    {/* face: presses down onto its edge once, like a rubber button */}
    <g className="ky-logo__face">
      <rect x="2" y="2" width="60" height="54" rx="18" fill="var(--primary)" />
      <path d="M32 44V16M32 28l-7-4M32 28l7-4M32 39l-7-4M32 39l7-4" stroke="var(--on-primary)" strokeWidth="4.5" strokeLinecap="round" />
      {[
        { x: 32, y: 13, r: 0 },
        { x: 22, y: 21, r: -45 },
        { x: 42, y: 21, r: 45 },
        { x: 22, y: 33, r: -45 },
        { x: 42, y: 33, r: 45 },
      ].map((g, i) => (
        <g key={i} transform={`rotate(${g.r} ${g.x} ${g.y})`}>
          {/* grains appear one by one, top first */}
          <g className="ky-logo__grain" style={{ animationDelay: `${320 + i * 90}ms` }}>
            <rect x={g.x - 4} y={g.y - 4} width="8" height="12" rx="4" fill="var(--sun-edge)" />
            <rect x={g.x - 4} y={g.y - 6} width="8" height="12" rx="4" fill="var(--sun)" />
          </g>
        </g>
      ))}
      <rect x="18" y="44" width="28" height="6" rx="3" fill="var(--mint-edge)" />
      <rect x="18" y="42" width="28" height="6" rx="3" fill="var(--mint)" />
    </g>
  </svg>
);

/** Mark + "BULOG" wordmark (Fredoka 600). */
export const Logo: React.FC<{ size?: 'sm' | 'lg'; caption?: string; className?: string }> = ({
  size = 'sm',
  caption,
  className = '',
}) => (
  <span className={`inline-flex items-center gap-3 ${className}`}>
    <LogoMark className={size === 'lg' ? 'w-16 h-16' : 'w-11 h-11'} />
    <span className="flex flex-col leading-none">
      <span className={`font-heading font-semibold text-ink ${size === 'lg' ? 'text-[40px]' : 'text-2xl'}`}>BULOG</span>
      {caption && <span className={`text-ink-muted ${size === 'lg' ? 'text-base mt-1' : 'text-sm mt-0.5'}`}>{caption}</span>}
    </span>
  </span>
);

export default Logo;
