import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('MathMarkdown ErrorBoundary caught an error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      // Premium styled fallback UI
      return (
        <div className="error-boundary-fallback" style={{
          padding: 'var(--space-4)',
          borderRadius: 'var(--radius-lg)',
          backgroundColor: 'rgba(239, 68, 68, 0.08)',
          border: '1px dashed var(--color-error)',
          color: 'var(--color-error)',
          margin: 'var(--space-3) 0',
          fontFamily: 'var(--font-sans)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontWeight: '600' }}>
            <AlertCircle size={18} />
            <span>Math Rendering Error</span>
          </div>
          <p style={{ fontSize: '0.9em', color: 'var(--color-text-muted)', margin: 0 }}>
            An issue occurred while rendering the LaTeX equations. Below is the raw unrendered text:
          </p>
          <pre style={{
            padding: 'var(--space-2)',
            backgroundColor: 'var(--color-bg-tertiary)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            color: 'var(--color-text)',
            fontSize: '0.85em',
            overflowX: 'auto',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
            margin: 'var(--space-1) 0'
          }}>
            {this.props.fallbackText || 'Invalid LaTeX structure.'}
          </pre>
          <button 
            onClick={this.handleReset}
            style={{
              alignSelf: 'flex-start',
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-1)',
              backgroundColor: 'var(--color-bg-secondary)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-sm)',
              padding: 'var(--space-1) var(--space-2)',
              fontSize: '0.8em',
              color: 'var(--color-text)',
              cursor: 'pointer',
              transition: 'background-color 0.2s'
            }}
            onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'var(--color-bg-tertiary)'}
            onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'var(--color-bg-secondary)'}
          >
            <RefreshCw size={12} />
            Retry Render
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
