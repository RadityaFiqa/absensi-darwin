import React from 'react';
import { Terminal } from 'lucide-react';
import { Badge, BadgeTone } from '@/components/UI/Kenyal';

export const actionTone = (action: string): BadgeTone => {
  switch (action) {
    case 'LOGIN':
      return 'mint';
    case 'LOGOUT':
      return 'soft';
    case 'CLOCK_IN':
      return 'primary';
    case 'CLOCK_OUT':
      return 'pink';
    case 'CREATE_USER':
    case 'CREATE_LOCATION':
      return 'mint';
    case 'UPDATE_USER':
    case 'UPDATE_LOCATION':
      return 'sun';
    case 'DELETE_USER':
    case 'DELETE_LOCATION':
      return 'danger';
    default:
      return 'neutral';
  }
};

interface LogEntryProps {
  action: string;
  time: string;
  description: string;
  userName: string;
  employeeNo: string;
  ip?: string;
  userAgent?: string;
}

/** One audit log row: a sunken band (it sits inside a page section, not a card). */
export const LogEntry: React.FC<LogEntryProps> = ({ action, time, description, userName, employeeNo, ip, userAgent }) => (
  <div className="ky-panel flex flex-col gap-2">
    <div className="flex justify-between items-start gap-2 flex-wrap">
      <Badge tone={actionTone(action)}>{action}</Badge>
      <span className="text-sm text-ink-muted">{time}</span>
    </div>
    <p className="text-ink whitespace-pre-line break-words">{description}</p>
    <div className="flex justify-between gap-2 flex-wrap text-sm text-ink-muted">
      <span>
        Oleh <strong className="text-ink">{userName}</strong> ({employeeNo})
      </span>
      <span className="font-mono">IP {ip || 'Local'}</span>
    </div>
    {userAgent && (
      <div className="text-sm font-mono text-ink-muted truncate flex items-center gap-1" title={userAgent}>
        <Terminal className="w-4 h-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
        {userAgent}
      </div>
    )}
  </div>
);

export default LogEntry;
