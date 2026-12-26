import React from 'react';
import Link from 'next/link';

type CardTone = 'neutral' | 'primary' | 'sun' | 'pink' | 'mint';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: CardTone;
  hero?: boolean;
  /** Kept for older call sites; a card is only raised on hover when it is a link (see LinkCard). */
  hoverable?: boolean;
}

const toneClass = (tone: CardTone) => (tone === 'neutral' ? '' : `ky-card--${tone}`);

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  tone = 'neutral',
  hero = false,
  hoverable: _hoverable,
  ...props
}) => {
  return (
    <div className={`ky-card ${toneClass(tone)} ${hero ? 'ky-card--hero' : ''} ${className}`} {...props}>
      {children}
    </div>
  );
};

interface LinkCardProps {
  href: string;
  className?: string;
  children: React.ReactNode;
}

/** Whole-card link: lifts on hover and presses down on click. */
export const LinkCard: React.FC<LinkCardProps> = ({ href, className = '', children }) => (
  <Link href={href} className={`ky-card ky-card--link ${className}`}>
    {children}
  </Link>
);

export default Card;
