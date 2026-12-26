'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { AlertCircle, AlertTriangle, ArrowLeft, CheckCircle2, Info } from 'lucide-react';

/* ---------- Badge ---------- */

export type BadgeTone = 'neutral' | 'primary' | 'sun' | 'pink' | 'mint' | 'danger' | 'soft';

export const Badge: React.FC<{ tone?: BadgeTone; className?: string; children: React.ReactNode }> = ({
  tone = 'neutral',
  className = '',
  children,
}) => <span className={`ky-badge ${tone === 'neutral' ? '' : `ky-badge--${tone}`} ${className}`}>{children}</span>;

/* ---------- Alert ---------- */

export type AlertTone = 'info' | 'success' | 'warning' | 'danger';

const ALERT_ICON = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertCircle,
};

export const Alert: React.FC<{
  tone?: AlertTone;
  title?: string;
  className?: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ tone = 'info', title, className = '', action, children }) => {
  const Icon = ALERT_ICON[tone];
  return (
    <div
      className={`ky-alert ${tone === 'info' ? '' : `ky-alert--${tone}`} ${className}`}
      role={tone === 'danger' ? 'alert' : 'status'}
    >
      <Icon strokeWidth={2.5} aria-hidden="true" />
      <div className="flex-1 min-w-0 break-words">
        {title && <strong>{title}</strong>}
        {children}
      </div>
      {action}
    </div>
  );
};

/* ---------- Switch ---------- */

export const Switch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: React.ReactNode;
  hideLabel?: boolean;
  disabled?: boolean;
  className?: string;
}> = ({ checked, onChange, label, hideLabel = false, disabled, className = '' }) => (
  <label className={`ky-choice ${className}`}>
    <input
      type="checkbox"
      role="switch"
      className="ky-switch"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      aria-label={hideLabel && typeof label === 'string' ? label : undefined}
    />
    {!hideLabel && <span>{label}</span>}
  </label>
);

export const Checkbox: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> & { label: React.ReactNode }
> = ({ label, className = '', ...props }) => (
  <label className={`ky-choice ${className}`}>
    <input type="checkbox" className="ky-check" {...props} />
    <span>{label}</span>
  </label>
);

/* ---------- Modal (native dialog: focus trap and Esc for free) ---------- */

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  titleId?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, titleId = 'ky-modal-title', className = '', children }) => {
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      className={`ky-modal ${className}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element but outside its box
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        if (!inside) onClose();
      }}
    >
      <h2 className="ky-modal__title break-words" id={titleId}>
        {title}
      </h2>
      {children}
    </dialog>
  );
};

/* ---------- Page header for sub-pages ---------- */

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, backHref = '/', backLabel = 'Kembali ke beranda', actions }) => (
  <header className="flex items-start gap-3 pb-6">
    <Link href={backHref} className="ky-btn ky-btn--secondary ky-btn--sm ky-btn--icon shrink-0" aria-label={backLabel}>
      <ArrowLeft strokeWidth={2.5} />
    </Link>
    <div className="flex-1 min-w-0 pt-1">
      <h1 className="font-heading text-[28px] leading-[34px] font-semibold text-ink">{title}</h1>
      {subtitle && <p className="text-sm text-ink-muted mt-1">{subtitle}</p>}
    </div>
    {actions && <div className="shrink-0 flex gap-2">{actions}</div>}
  </header>
);

/* ---------- Small helpers ---------- */

/** Card heading row: title, optional caption, optional trailing control. */
export const CardHeader: React.FC<{
  icon?: React.ReactNode;
  iconTone?: 'neutral' | 'primary' | 'sun' | 'pink' | 'mint';
  title: string;
  caption?: string;
  trailing?: React.ReactNode;
}> = ({ icon, iconTone = 'neutral', title, caption, trailing }) => (
  <div className="flex items-start gap-3">
    {icon && <span className={`ky-tile ${iconTone === 'neutral' ? '' : `ky-tile--${iconTone}`}`}>{icon}</span>}
    <div className="flex-1 min-w-0">
      <h3 className="ky-card__title">{title}</h3>
      {caption && <p className="text-sm text-ink-muted">{caption}</p>}
    </div>
    {trailing && <div className="shrink-0">{trailing}</div>}
  </div>
);

/** Label/value pair in caption + strong text. */
export const Stat: React.FC<{ label: string; value: React.ReactNode; className?: string }> = ({
  label,
  value,
  className = '',
}) => (
  <div className={`min-w-0 ${className}`}>
    <span className="block text-sm text-ink-muted">{label}</span>
    <span className="block font-bold text-ink tabular-nums break-words">{value}</span>
  </div>
);
