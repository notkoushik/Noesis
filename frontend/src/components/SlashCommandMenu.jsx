import { useState, useEffect, useRef, useCallback } from 'react';
import { FunctionSquare, ClipboardList, AlertTriangle, Lightbulb, Link2 } from 'lucide-react';

const COMMANDS = [
  {
    id: 'math_block',
    title: 'Block Equation',
    desc: 'Insert a LaTeX block equation',
    snippet: '$$\n\n$$',
    offset: 3,
    icon: <FunctionSquare size={16} />
  },
  {
    id: 'math_inline',
    title: 'Inline Formula',
    desc: 'Insert inline math equation',
    snippet: '$  $',
    offset: 2,
    icon: <FunctionSquare size={16} style={{ opacity: 0.6 }} />
  },
  {
    id: 'bullet',
    title: 'Bullet List',
    desc: 'Insert a standard bullet item',
    snippet: '\n- ',
    offset: 3,
    icon: <ClipboardList size={16} />
  },
  {
    id: 'callout_note',
    title: 'Callout Note',
    desc: 'Insert an info callout box',
    snippet: '\n> [!NOTE]\n> ',
    offset: 13,
    icon: <Lightbulb size={16} style={{ color: 'var(--color-blue)' }} />
  },
  {
    id: 'callout_tip',
    title: 'Callout Tip',
    desc: 'Insert a success tip callout box',
    snippet: '\n> [!TIP]\n> ',
    offset: 12,
    icon: <Lightbulb size={16} style={{ color: 'var(--color-success)' }} />
  },
  {
    id: 'callout_warn',
    title: 'Callout Warning',
    desc: 'Insert a warning callout box',
    snippet: '\n> [!WARNING]\n> ',
    offset: 16,
    icon: <AlertTriangle size={16} style={{ color: 'var(--color-warning)' }} />
  },
  {
    id: 'backlink',
    title: 'Concept Link',
    desc: 'Insert a bidirectional link to concept',
    snippet: '[[ ]]',
    offset: 2,
    icon: <Link2 size={16} />
  }
];

export default function SlashCommandMenu({ targetRef, onSelect, onClose, coords }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const menuRef = useRef(null);

  const triggerSelect = useCallback((cmd) => {
    if (!targetRef || !targetRef.current) return;
    
    const textarea = targetRef.current;
    const value = textarea.value;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    const textBefore = value.substring(0, start);
    const slashIdx = textBefore.lastIndexOf('/');
    
    if (slashIdx === -1) {
      onSelect(cmd.snippet, start, end);
      onClose();
      return;
    }

    const updatedValue = value.substring(0, slashIdx) + cmd.snippet + value.substring(end);
    const newCursorPos = slashIdx + cmd.offset;
    
    onSelect(updatedValue, newCursorPos);
    onClose();
  }, [targetRef, onSelect, onClose]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!menuRef.current) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % COMMANDS.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + COMMANDS.length) % COMMANDS.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        triggerSelect(COMMANDS[selectedIndex]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    const activeElem = targetRef?.current || window;
    activeElem.addEventListener('keydown', handleKeyDown, true);
    
    return () => {
      activeElem.removeElem = activeElem.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [selectedIndex, targetRef, onClose, triggerSelect]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  const menuStyle = {
    top: coords ? `${coords.top}px` : 'unset',
    left: coords ? `${coords.left}px` : 'unset',
    position: coords ? 'fixed' : 'absolute',
  };

  return (
    <div 
      ref={menuRef} 
      className="slash-menu" 
      style={menuStyle}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="slash-menu-header">
        <span>Format Commands</span>
      </div>
      {COMMANDS.map((cmd, idx) => (
        <button
          key={cmd.id}
          className={`slash-menu-item ${idx === selectedIndex ? 'active' : ''}`}
          onClick={() => triggerSelect(cmd)}
          onMouseEnter={() => setSelectedIndex(idx)}
        >
          <span className="slash-menu-icon">{cmd.icon}</span>
          <div className="slash-menu-details">
            <span style={{ display: 'block' }}>{cmd.title}</span>
            <span className="slash-menu-shortcut">{cmd.desc}</span>
          </div>
        </button>
      ))}
    </div>
  );
}
