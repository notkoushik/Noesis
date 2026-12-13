import { PlusCircle, X } from 'lucide-react';

export default function NewBookModal({
  newBookTitle,
  setNewBookTitle,
  newBookAuthor,
  setNewBookAuthor,
  onClose,
  onCreate
}) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.6)',
        zIndex: 100,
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
          maxWidth: '400px',
          borderRadius: 'var(--radius-xl)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: 'var(--shadow-lg)'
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--color-primary)' }}>
            <PlusCircle size={18} />
            <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>Create New Book Workspace</span>
          </div>
          <button className="btn-concept-action" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={onCreate} style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-text-muted)' }}>Book Title *</label>
            <input
              type="text"
              value={newBookTitle}
              onChange={(e) => setNewBookTitle(e.target.value)}
              placeholder="e.g. Atomic Habits"
              required
              style={{
                width: '100%',
                padding: '8px 12px',
                background: 'var(--color-surface-2)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--color-text)',
                fontSize: 'var(--text-xs)',
                outline: 'none'
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-text-muted)' }}>Author Name</label>
            <input
              type="text"
              value={newBookAuthor}
              onChange={(e) => setNewBookAuthor(e.target.value)}
              placeholder="e.g. James Clear"
              style={{
                width: '100%',
                padding: '8px 12px',
                background: 'var(--color-surface-2)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--color-text)',
                fontSize: 'var(--text-xs)',
                outline: 'none'
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-2)' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                flex: 1,
                height: '38px',
                background: 'var(--color-surface-offset)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-md)',
                fontSize: 'var(--text-xs)',
                fontWeight: 700,
                cursor: 'pointer',
                color: 'var(--color-text)'
              }}
            >
              Cancel
            </button>
            <button type="submit" className="btn-add-keyword" style={{ flex: 1.5, height: '38px', justifyContent: 'center' }}>
              Create Workspace
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
