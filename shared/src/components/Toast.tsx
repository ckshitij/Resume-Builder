import { useEffect } from 'react';
import { IconCheck } from './SocialIcons';

interface ToastProps {
  message: string;
  type?: 'error' | 'success' | 'info';
  onClose: () => void;
  duration?: number;
  action?: { label: string; disabled: boolean; onClick: () => void };
}

export function Toast({ message, type = 'info', onClose, duration = 4000, action }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [onClose, duration]);

  return (
    <div className={`toast toast-${type}`} role="alert">
      {type === 'success' && (
        <span className="toast-icon toast-icon-success">
          <IconCheck size={16} />
        </span>
      )}
      <span className="toast-message">{message}</span>
      {action && (
        <button type="button" className="btn btn-secondary btn-sm" disabled={action.disabled} onClick={action.onClick}>{action.label}</button>
      )}
      <button type="button" className="toast-close" onClick={onClose} aria-label="Dismiss">×</button>
    </div>
  );
}
