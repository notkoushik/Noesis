import { AlertTriangle, BookOpen, Trash2, Upload, X } from 'lucide-react';

export default function SettingsModal({
  isReviewing,
  setIsReviewing,
  settingsTab,
  setSettingsTab,
  uploadLoading,
  uploadError,
  setUploadError,
  parsedChapters,
  setParsedChapters,
  chapters,
  indexImages,
  indexText,
  setIndexText,
  onClose,
  addParsedChapterRow,
  updateParsedChapterField,
  removeParsedChapterRow,
  handleCancelReview,
  handleSaveParsedChapters,
  handleIndexFiles,
  removeIndexImage,
  handleIndexUploadSubmit,
  handleResetIndex,
  handleDeleteBook
}) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.6)',
        zIndex: 99,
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
          maxWidth: isReviewing ? '900px' : '540px',
          borderRadius: 'var(--radius-xl)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: 'var(--shadow-lg)',
          transition: 'max-width 200ms ease-in-out'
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
            <BookOpen size={18} />
            <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
              {isReviewing
                ? settingsTab === 'manage'
                  ? 'Manage Book Chapters'
                  : 'Review & Edit Parsed Index'
                : 'Book Workspace Settings'}
            </span>
          </div>
          <button className="btn-concept-action" onClick={onClose} disabled={uploadLoading}>
            <X size={18} />
          </button>
        </div>

        {isReviewing ? (
          <div style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', overflow: 'hidden' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                Review the parsed chapters list. Double-click or edit any cell. You can also add or delete chapters before saving.
              </p>
              <button
                onClick={addParsedChapterRow}
                className="btn-add-keyword"
                style={{ padding: '6px 12px', height: 'auto', fontSize: '11px', gap: '4px' }}
              >
                + Add Chapter
              </button>
            </div>

            {uploadError && (
              <div
                style={{
                  display: 'flex',
                  gap: '6px',
                  alignItems: 'center',
                  background: 'var(--color-warning-highlight)',
                  color: 'var(--color-warning)',
                  padding: 'var(--space-3)',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '11px',
                  fontWeight: 600
                }}
              >
                <AlertTriangle size={14} />
                <span>{uploadError}</span>
              </div>
            )}

            <div
              style={{
                overflowX: 'auto',
                maxHeight: '320px',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--color-surface-offset)'
              }}
            >
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', minWidth: '700px' }}>
                <thead>
                  <tr style={{ background: 'var(--color-surface-2)', borderBottom: '1px solid var(--color-divider)', textAlign: 'left' }}>
                    <th style={{ padding: 'var(--space-2) var(--space-3)', width: '50px', textAlign: 'center' }}>No.</th>
                    <th style={{ padding: 'var(--space-2) var(--space-3)', width: '180px' }}>Title</th>
                    <th style={{ padding: 'var(--space-2) var(--space-3)', width: '80px', textAlign: 'center' }}>Pages</th>
                    <th style={{ padding: 'var(--space-2) var(--space-3)', width: '100px' }}>Color</th>
                    <th style={{ padding: 'var(--space-2) var(--space-3)' }}>Description &amp; topics</th>
                    <th style={{ padding: 'var(--space-2) var(--space-3)', width: '50px', textAlign: 'center' }}>Delete</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedChapters &&
                    parsedChapters.map((ch, idx) => (
                      <tr
                        key={idx}
                        style={{
                          borderBottom: '1px solid var(--color-divider)',
                          background: idx % 2 === 0 ? 'transparent' : 'var(--color-surface-offset)'
                        }}
                      >
                        <td style={{ padding: 'var(--space-2)', textAlign: 'center' }}>
                          <input
                            type="number"
                            value={ch.num || ''}
                            onChange={(e) => updateParsedChapterField(idx, 'num', e.target.value)}
                            style={{
                              width: '100%',
                              padding: '4px',
                              background: 'var(--color-surface-2)',
                              border: '1px solid var(--color-border)',
                              borderRadius: 'var(--radius-sm)',
                              textAlign: 'center',
                              color: 'var(--color-text)'
                            }}
                          />
                        </td>
                        <td style={{ padding: 'var(--space-2)' }}>
                          <input
                            type="text"
                            value={ch.title || ''}
                            onChange={(e) => updateParsedChapterField(idx, 'title', e.target.value)}
                            style={{
                              width: '100%',
                              padding: '4px',
                              background: 'var(--color-surface-2)',
                              border: '1px solid var(--color-border)',
                              borderRadius: 'var(--radius-sm)',
                              color: 'var(--color-text)'
                            }}
                          />
                        </td>
                        <td style={{ padding: 'var(--space-2)', textAlign: 'center' }}>
                          <input
                            type="text"
                            value={ch.pages || ''}
                            placeholder="e.g. 1-35"
                            onChange={(e) => updateParsedChapterField(idx, 'pages', e.target.value)}
                            style={{
                              width: '100%',
                              padding: '4px',
                              background: 'var(--color-surface-2)',
                              border: '1px solid var(--color-border)',
                              borderRadius: 'var(--radius-sm)',
                              textAlign: 'center',
                              color: 'var(--color-text)'
                            }}
                          />
                        </td>
                        <td style={{ padding: 'var(--space-2)' }}>
                          <select
                            value={ch.color || 'primary'}
                            onChange={(e) => updateParsedChapterField(idx, 'color', e.target.value)}
                            style={{
                              width: '100%',
                              padding: '4px',
                              background: 'var(--color-surface-2)',
                              border: '1px solid var(--color-border)',
                              borderRadius: 'var(--radius-sm)',
                              color: 'var(--color-text)'
                            }}
                          >
                            <option value="primary">Teal</option>
                            <option value="blue">Blue</option>
                            <option value="purple">Purple</option>
                            <option value="gold">Gold</option>
                            <option value="orange">Orange</option>
                          </select>
                        </td>
                        <td style={{ padding: 'var(--space-2)' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <input
                              type="text"
                              placeholder="Brief description..."
                              value={ch.desc || ''}
                              onChange={(e) => updateParsedChapterField(idx, 'desc', e.target.value)}
                              style={{
                                width: '100%',
                                padding: '4px',
                                background: 'var(--color-surface-2)',
                                border: '1px solid var(--color-border)',
                                borderRadius: 'var(--radius-sm)',
                                color: 'var(--color-text)'
                              }}
                            />
                            <input
                              type="text"
                              placeholder="Topics (comma separated)..."
                              value={Array.isArray(ch.topics) ? ch.topics.join(', ') : ch.topics || ''}
                              onChange={(e) => updateParsedChapterField(idx, 'topics', e.target.value)}
                              style={{
                                width: '100%',
                                padding: '4px',
                                background: 'var(--color-surface-2)',
                                border: '1px solid var(--color-border)',
                                borderRadius: 'var(--radius-sm)',
                                fontSize: '10px',
                                color: 'var(--color-text-muted)'
                              }}
                            />
                          </div>
                        </td>
                        <td style={{ padding: 'var(--space-2)', textAlign: 'center', verticalAlign: 'middle' }}>
                          <button
                            type="button"
                            onClick={() => removeParsedChapterRow(idx)}
                            style={{
                              color: 'var(--color-error)',
                              cursor: 'pointer',
                              background: 'none',
                              border: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              width: '28px',
                              height: '28px',
                              borderRadius: 'var(--radius-sm)'
                            }}
                            title="Delete row"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-2)' }}>
              <button
                onClick={() => {
                  if (settingsTab === 'manage') {
                    setIsReviewing(false);
                    setParsedChapters(null);
                    setSettingsTab('upload');
                  } else {
                    handleCancelReview();
                  }
                }}
                disabled={uploadLoading}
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
                {settingsTab === 'manage' ? 'Cancel' : 'Back to Upload'}
              </button>
              <button
                onClick={handleSaveParsedChapters}
                disabled={uploadLoading || !parsedChapters || parsedChapters.length === 0}
                className="btn-add-keyword"
                style={{ flex: 2, height: '38px', justifyContent: 'center', gap: '6px' }}
              >
                {uploadLoading ? 'Saving changes...' : 'Confirm & Save Chapters'}
              </button>
            </div>
          </div>
        ) : (
          <div style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', lineHeight: 1.6 }}>
              Need to study a different textbook? Add your book&apos;s <strong>Table of Contents</strong> by pasting plain text,
              managing chapters manually, or uploading page screenshots (requires Gemini Vision).
            </p>

            <div style={{ display: 'flex', borderBottom: '1px solid var(--color-divider)', marginBottom: 'var(--space-1)' }}>
              <button
                onClick={() => {
                  setSettingsTab('upload');
                  setUploadError('');
                }}
                style={{
                  flex: 1,
                  padding: '10px 0',
                  fontWeight: 700,
                  fontSize: 'var(--text-xs)',
                  borderBottom: settingsTab === 'upload' ? '2px solid var(--color-primary)' : 'none',
                  color: settingsTab === 'upload' ? 'var(--color-primary)' : 'var(--color-text-muted)',
                  background: 'transparent'
                }}
              >
                Upload Screenshots
              </button>
              <button
                onClick={() => {
                  setSettingsTab('text');
                  setUploadError('');
                }}
                style={{
                  flex: 1,
                  padding: '10px 0',
                  fontWeight: 700,
                  fontSize: 'var(--text-xs)',
                  borderBottom: settingsTab === 'text' ? '2px solid var(--color-primary)' : 'none',
                  color: settingsTab === 'text' ? 'var(--color-primary)' : 'var(--color-text-muted)',
                  background: 'transparent'
                }}
              >
                Paste Raw Text
              </button>
              <button
                onClick={() => {
                  setSettingsTab('manage');
                  setUploadError('');
                  setParsedChapters(chapters);
                  setIsReviewing(true);
                }}
                style={{
                  flex: 1,
                  padding: '10px 0',
                  fontWeight: 700,
                  fontSize: 'var(--text-xs)',
                  borderBottom: settingsTab === 'manage' ? '2px solid var(--color-primary)' : 'none',
                  color: settingsTab === 'manage' ? 'var(--color-primary)' : 'var(--color-text-muted)',
                  background: 'transparent'
                }}
              >
                Manage Chapters
              </button>
            </div>

            {uploadError && (
              <div
                style={{
                  display: 'flex',
                  gap: '6px',
                  alignItems: 'center',
                  background: 'var(--color-warning-highlight)',
                  color: 'var(--color-warning)',
                  padding: 'var(--space-3)',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '11px',
                  fontWeight: 600
                }}
              >
                <AlertTriangle size={14} />
                <span>{uploadError}</span>
              </div>
            )}

            {settingsTab === 'upload' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                <div
                  style={{
                    border: '2px dashed var(--color-border)',
                    borderRadius: 'var(--radius-lg)',
                    padding: 'var(--space-5)',
                    textAlign: 'center',
                    background: 'rgba(0,0,0,0.1)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  <Upload size={24} style={{ color: 'var(--color-text-faint)' }} />
                  <input
                    type="file"
                    accept="image/*"
                    id="bookIndexFile"
                    multiple
                    onChange={handleIndexFiles}
                    style={{ display: 'none' }}
                  />
                  <label
                    htmlFor="bookIndexFile"
                    style={{
                      padding: '8px 16px',
                      background: 'var(--color-surface-offset)',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: 'var(--text-xs)',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text)'
                    }}
                  >
                    Choose Screenshot Image(s)
                  </label>
                  <span style={{ fontSize: '10px', color: 'var(--color-text-faint)' }}>
                    You can select multiple images if the index covers multiple pages.
                  </span>
                </div>

                {indexImages.length > 0 && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(70px, 1fr))',
                      gap: '8px',
                      maxHeight: '120px',
                      overflowY: 'auto',
                      padding: 'var(--space-2)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--color-surface-offset)'
                    }}
                  >
                    {indexImages.map((img, idx) => (
                      <div
                        key={idx}
                        style={{
                          position: 'relative',
                          width: '70px',
                          height: '70px',
                          borderRadius: 'var(--radius-sm)',
                          overflow: 'hidden',
                          border: '1px solid var(--color-border)'
                        }}
                      >
                        <img src={img} alt={`Page ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <button
                          onClick={() => removeIndexImage(idx)}
                          style={{
                            position: 'absolute',
                            top: '2px',
                            right: '2px',
                            background: 'rgba(0,0,0,0.6)',
                            color: 'white',
                            borderRadius: '50%',
                            width: '18px',
                            height: '18px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '10px',
                            border: 'none',
                            cursor: 'pointer'
                          }}
                          title="Remove image"
                        >
                          <X size={10} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                <textarea
                  placeholder="Paste raw table of contents or index text here..."
                  value={indexText}
                  onChange={(e) => setIndexText(e.target.value)}
                  style={{
                    width: '100%',
                    height: '150px',
                    background: 'rgba(0,0,0,0.15)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-md)',
                    padding: 'var(--space-3)',
                    color: 'var(--color-text)',
                    fontSize: 'var(--text-xs)',
                    resize: 'vertical',
                    fontFamily: 'monospace',
                    outline: 'none'
                  }}
                />
              </div>
            )}

            <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-2)' }}>
              <button
                onClick={handleIndexUploadSubmit}
                disabled={uploadLoading || (settingsTab === 'upload' && indexImages.length === 0) || (settingsTab === 'text' && !indexText.trim())}
                className="btn-add-keyword"
                style={{ flex: 1, height: '38px', justifyContent: 'center', gap: '6px' }}
              >
                {uploadLoading ? 'Scanning & Parsing...' : 'Scan Index with Gemini'}
              </button>

              <button
                onClick={handleResetIndex}
                disabled={uploadLoading}
                style={{
                  padding: '0 var(--space-4)',
                  background: 'var(--color-surface-offset)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  fontSize: 'var(--text-xs)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  color: 'var(--color-text)'
                }}
              >
                Reset defaults
              </button>
            </div>

            <div
              style={{
                borderTop: '1px solid var(--color-divider)',
                paddingTop: 'var(--space-4)',
                marginTop: 'var(--space-2)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}
            >
              <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--color-error)', letterSpacing: '0.05em' }}>
                DANGER ZONE
              </span>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                  Delete this entire book workspace and all related notes forever.
                </span>
                <button
                  type="button"
                  onClick={handleDeleteBook}
                  disabled={uploadLoading}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    padding: '8px 14px',
                    fontSize: '11px',
                    fontWeight: 700,
                    border: '1px solid var(--color-error)',
                    borderRadius: 'var(--radius-md)',
                    background: 'rgba(239, 68, 68, 0.12)',
                    color: 'var(--color-error)',
                    cursor: uploadLoading ? 'not-allowed' : 'pointer',
                    opacity: uploadLoading ? 0.6 : 1
                  }}
                >
                  <Trash2 size={13} />
                  <span>Delete Book</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
