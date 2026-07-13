import katex from 'katex';
import 'katex/dist/katex.min.css';
import { Info, Lightbulb, AlertTriangle, AlertCircle } from 'lucide-react';
import ErrorBoundary from './ErrorBoundary';

const defaultLinkClick = (text) => {
  // Dispatch custom event to avoid prop-drilling through accordion structures
  const event = new CustomEvent('backlink-click', { detail: text });
  window.dispatchEvent(event);
};

export default function MathMarkdown({ text, onLinkClick = defaultLinkClick }) {
  if (!text) return null;

  // Split text by block math blocks first
  const blocks = text.split(/(\$\$.*?\$\$)/gs);

  return (
    <ErrorBoundary fallbackText={text}>
      <div className="math-markdown-container">
        {blocks.map((block, index) => {
          // Render block math
          if (block.startsWith('$$') && block.endsWith('$$')) {
            const rawFormula = block.slice(2, -2).trim();
            try {
              const html = katex.renderToString(rawFormula, { displayMode: true, throwOnError: false });
              return <div key={index} className="math-block" dangerouslySetInnerHTML={{ __html: html }} />;
            } catch {
              return <div key={index} className="math-block error">{block}</div>;
            }
          }

          // Render normal text block containing inline math, lists, bold, italics, callouts
          return <div key={index} className="text-block">{parseInlineAndMarkdown(block, onLinkClick)}</div>;
        })}
      </div>
    </ErrorBoundary>
  );
}

// Tokenizes a text block to extract inline math ($...$) and parse simple Markdown, blockquotes and lists
function parseInlineAndMarkdown(textBlock, onLinkClick) {
  const lines = textBlock.split('\n');
  const renderedElements = [];

  let inList = false;
  let listItems = [];

  let inQuote = false;
  let quoteLines = [];

  const flushList = (keyIdx) => {
    if (inList) {
      renderedElements.push(
        <ul key={`list-${keyIdx}`} className="markdown-list">
          {listItems.map((item, idx) => (
            <li key={idx}>{parseLineContent(item, onLinkClick)}</li>
          ))}
        </ul>
      );
      inList = false;
      listItems = [];
    }
  };

  const flushQuote = (keyIdx) => {
    if (inQuote) {
      renderedElements.push(
        renderCalloutOrQuote(quoteLines, keyIdx, onLinkClick)
      );
      inQuote = false;
      quoteLines = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isListItem = line.trim().startsWith('- ') || line.trim().startsWith('* ');
    const isQuoteLine = line.trim().startsWith('>');

    if (isListItem) {
      flushQuote(i);
      if (!inList) {
        inList = true;
      }
      listItems.push(line.trim().substring(2));
    } else if (isQuoteLine) {
      flushList(i);
      if (!inQuote) {
        inQuote = true;
      }
      let quoteText = line.trim().substring(1);
      if (quoteText.startsWith(' ')) {
        quoteText = quoteText.substring(1);
      }
      quoteLines.push(quoteText);
    } else {
      flushList(i);
      flushQuote(i);
      if (line.trim() !== '') {
        renderedElements.push(
          <span key={`line-${i}`} className="markdown-paragraph">
            {parseLineContent(line, onLinkClick)}
            <br />
          </span>
        );
      }
    }
  }

  flushList(lines.length);
  flushQuote(lines.length);

  return renderedElements;
}

function renderCalloutOrQuote(lines, index, onLinkClick) {
  if (lines.length === 0) return null;
  const firstLine = lines[0].trim();
  
  const calloutRegex = /^\[!(NOTE|TIP|WARNING|CAUTION)\]/i;
  const match = firstLine.match(calloutRegex);
  
  if (match) {
    const type = match[1].toLowerCase();
    const contentLines = lines.slice(1);
    
    let icon = <Info size={18} style={{ color: 'var(--color-blue)' }} />;
    if (type === 'tip') {
      icon = <Lightbulb size={18} style={{ color: 'var(--color-success)' }} />;
    } else if (type === 'warning') {
      icon = <AlertTriangle size={18} style={{ color: 'var(--color-warning)' }} />;
    } else if (type === 'caution') {
      icon = <AlertCircle size={18} style={{ color: 'var(--color-error)' }} />;
    }
    
    return (
      <div key={`callout-${index}`} className={`markdown-callout ${type}`}>
        <div className="markdown-callout-icon">{icon}</div>
        <div className="markdown-callout-content">
          {contentLines.map((line, idx) => (
            <p key={idx}>{parseLineContent(line, onLinkClick)}</p>
          ))}
        </div>
      </div>
    );
  }
  
  // Standard blockquote styling
  return (
    <blockquote key={`quote-${index}`} style={{
      borderLeft: '4px solid var(--color-border)',
      paddingLeft: 'var(--space-4)',
      margin: 'var(--space-3) 0',
      color: 'var(--color-text-muted)',
      fontStyle: 'italic'
    }}>
      {lines.map((line, idx) => (
        <p key={idx}>{parseLineContent(line, onLinkClick)}</p>
      ))}
    </blockquote>
  );
}

// Tokenizes a line to extract inline math ($...$)
function parseLineContent(line, onLinkClick) {
  const tokens = line.split(/(\$.*?\$)/g);
  
  return tokens.map((token, idx) => {
    // Inline math rendering
    if (token.startsWith('$') && token.endsWith('$')) {
      const rawFormula = token.slice(1, -1).trim();
      try {
        const html = katex.renderToString(rawFormula, { displayMode: false, throwOnError: false });
        return <span key={idx} className="math-inline" dangerouslySetInnerHTML={{ __html: html }} />;
      } catch {
        return <span key={idx} className="math-inline error">{token}</span>;
      }
    }

    // Markdown styling (bold, italics, inline code, backlinks)
    return parseBasicStyles(token, idx, onLinkClick);
  });
}

function parseBasicStyles(text, index, onLinkClick) {
  const styleRegex = /(\*\*.*?\*\*|\*.*?\*|`.*?`|\[\[.*?\]\])/g;
  const parts = text.split(styleRegex);

  return (
    <span key={index}>
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={idx}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('*') && part.endsWith('*')) {
          return <em key={idx}>{part.slice(1, -1)}</em>;
        }
        if (part.startsWith('`') && part.endsWith('`')) {
          return <code key={idx} className="inline-code">{part.slice(1, -1)}</code>;
        }
        if (part.startsWith('[[') && part.endsWith(']]')) {
          const linkText = part.slice(2, -2).trim();
          return (
            <span 
              key={idx} 
              className="backlink-anchor"
              onClick={() => onLinkClick && onLinkClick(linkText)}
            >
              {linkText}
            </span>
          );
        }
        return part;
      })}
    </span>
  );
}
