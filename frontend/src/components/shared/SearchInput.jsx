import { useState, useRef } from 'react';
import { Search, X } from 'lucide-react';

export default function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  style = {},
  debounceMs = 0,
}) {
  const [focused, setFocused] = useState(false);
  const inputRef = useRef(null);
  const timerRef = useRef(null);

  const handleChange = (e) => {
    const val = e.target.value;
    if (debounceMs > 0) {
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => onChange(val), debounceMs);
    } else {
      onChange(val);
    }
  };

  const handleClear = () => {
    onChange('');
    inputRef.current?.focus();
  };

  return (
    <div style={{
      position: 'relative',
      width: '100%',
      ...style,
    }}>
      {/* Search icon */}
      <Search
        size={15}
        style={{
          position: 'absolute',
          left: 12,
          top: '50%',
          transform: 'translateY(-50%)',
          color: focused ? 'var(--text-primary, #0F172A)' : '#94A3B8',
          pointerEvents: 'none',
          transition: 'color 0.15s',
        }}
      />

      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={handleChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        style={{
          width: '100%',
          height: 40,
          padding: '0 36px 0 38px',
          fontSize: 13,
          fontWeight: 500,
          fontFamily: 'var(--font-body, inherit)',
          color: 'var(--text-primary, #0F172A)',
          background: focused ? 'var(--bg-surface, #fff)' : 'var(--bg-subtle, #F8FAFC)',
          border: focused ? '1.5px solid var(--accent, #0EA5E9)' : '1px solid var(--border, #E2E8F0)',
          borderRadius: 10,
          outline: 'none',
          transition: 'all 0.15s',
          boxSizing: 'border-box',
        }}
      />

      {/* Clear button */}
      {value && (
        <button
          onClick={handleClear}
          type="button"
          style={{
            position: 'absolute',
            right: 8,
            top: '50%',
            transform: 'translateY(-50%)',
            background: '#F1F5F9',
            border: 'none',
            borderRadius: 6,
            width: 22,
            height: 22,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: '#94A3B8',
            transition: 'all 0.12s',
            padding: 0,
          }}
          onMouseEnter={e => { e.currentTarget.style.background = '#E2E8F0'; e.currentTarget.style.color = '#475569'; }}
          onMouseLeave={e => { e.currentTarget.style.background = '#F1F5F9'; e.currentTarget.style.color = '#94A3B8'; }}
        >
          <X size={12} />
        </button>
      )}
    </div>
  );
}
