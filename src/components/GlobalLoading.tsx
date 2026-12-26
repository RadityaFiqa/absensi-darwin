import React from 'react';
import LoadingSpinner from './UI/LoadingSpinner';

interface GlobalLoadingProps {
  message?: string;
  isVisible: boolean;
}

export const GlobalLoading: React.FC<GlobalLoadingProps> = ({ message = 'Memproses...', isVisible }) => {
  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="ky-modal flex flex-col items-center gap-4 text-center max-w-xs" role="status">
        <LoadingSpinner size="lg" />
        <p className="font-heading font-medium text-ink">{message}</p>
      </div>
    </div>
  );
};

export default GlobalLoading;
