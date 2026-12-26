import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'sun' | 'danger' | 'ghost' | 'outline';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  block?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

// Kenyal has primary, secondary, sun and danger. ghost/outline are kept as
// aliases of secondary so older call sites still get a valid Kenyal button.
const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: '',
  secondary: 'ky-btn--secondary',
  outline: 'ky-btn--secondary',
  ghost: 'ky-btn--secondary',
  sun: 'ky-btn--sun',
  danger: 'ky-btn--danger',
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: 'ky-btn--sm',
  md: '',
  lg: 'ky-btn--lg',
};

export const Spinner: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={`animate-spin ${className}`} fill="none" viewBox="0 0 24 24" aria-hidden="true">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
    <path className="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
  </svg>
);

export const buttonClass = (variant: ButtonVariant = 'primary', size: ButtonSize = 'md', block = false) =>
  ['ky-btn', VARIANT_CLASS[variant], SIZE_CLASS[size], block ? 'ky-btn--block' : ''].filter(Boolean).join(' ');

export const Button: React.FC<ButtonProps> = ({
  children,
  className = '',
  variant = 'primary',
  size = 'md',
  isLoading = false,
  block = false,
  leftIcon,
  rightIcon,
  disabled,
  type = 'button',
  ...props
}) => {
  return (
    <button
      type={type}
      className={`${buttonClass(variant, size, block)} ${className}`}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading ? <Spinner /> : leftIcon}
      {children}
      {!isLoading && rightIcon}
    </button>
  );
};

export default Button;
