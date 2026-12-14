import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  onConfirm,
  onCancel
}) {
  const isDanger = variant === 'danger';
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.65)',
        zIndex: 10002,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 'var(--space-4)',
        backdropFilter: 'blur(6px)'
      }}
    >
      <div
        className="glass-effect"
        style={{
          width: '100%',
          maxWidth: '420px',
          borderRadius: 'var(--radius-xl)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: 'var(--shadow-lg)',
          border: `1px solid ${isDanger ? 'rgba(239, 68, 68, 0.35)' : 'var(--color-border)'}`
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: 'var(--space-4) var(--space-5)',
            background: 'var(--color-surface-2)',
            borderBottom: '1px solid var(--color-divider)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: isDanger ? 'var(--color-error)' : 'var(--color-primary)' }}>
            <AlertTriangle size={18} />
            <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>{title}</span>
          </div>
          <button
            type="button"
            className="btn-concept-action"
            onClick={onCancel}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text)', lineHeight: 1.6 }}>{message}</p>

          <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              style={{
                flex: 1,
                height: '38px',
                background: 'var(--color-surface-offset)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-md)',
                fontSize: 'var(--text-xs)',
                fontWeight: 700,
                cursor: loading ? 'not-allowed' : 'pointer',
                color: 'var(--color-text)',
                opacity: loading ? 0.6 : 1
              }}
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={loading}
              style={{
                flex: 1.2,
                height: '38px',
                background: isDanger ? 'var(--color-error)' : 'var(--color-primary)',
                color: 'white',
                border: 'none',
                borderRadius: 'var(--radius-md)',
                fontSize: 'var(--text-xs)',
                fontWeight: 700,
                cursor: loading ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                opacity: loading ? 0.75 : 1
              }}
            >
              {loading ? (
                <>
                  <span
                    style={{
                      width: '13px',
                      height: '13px',
                      border: '2px solid rgba(255,255,255,0.4)',
                      borderTop: '2px solid white',
                      borderRadius: '50%',
                      animation: 'spin 0.8s linear infinite'
                    }}
                  />
                  <span>Working...</span>
                </>
              ) : (
                confirmLabel
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
