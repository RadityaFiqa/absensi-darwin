import React from 'react';
import { Spinner } from './Button';

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  color?: string;
  className?: string;
  label?: string;
}

const SIZES = {
  sm: 'w-5 h-5',
  md: 'w-8 h-8',
  lg: 'w-12 h-12',
};

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = 'md',
  color = 'text-primary',
  className = '',
  label = 'Memuat',
}) => (
  <div className={`flex items-center justify-center ${className}`} role="status" aria-label={label}>
    <Spinner className={`${SIZES[size]} ${color}`} />
  </div>
);

/** Full-screen centred spinner used while a page checks the session. */
export const PageLoading: React.FC = () => (
  <div className="flex items-center justify-center min-h-screen bg-bg">
    <LoadingSpinner size="lg" />
  </div>
);

export default LoadingSpinner;
