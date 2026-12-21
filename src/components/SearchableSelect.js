'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, X, Check } from 'lucide-react';

export default function SearchableSelect({
  options = [],
  value = '',
  onChange,
  placeholder = 'Search or select...',
  emptyMessage = 'No matching options. Add values on the Manage page.',
  disabled = false,
  id,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef(null);

  const normalizedOptions = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === 'string'
          ? { value: opt, label: opt }
          : { value: opt.value, label: opt.label ?? opt.value, subLabel: opt.subLabel || '' }
      ),
    [options]
  );

  const selectedOption = useMemo(
    () => normalizedOptions.find((opt) => opt.value === value) || null,
    [normalizedOptions, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.subLabel && opt.subLabel.toLowerCase().includes(q))
    );
  }, [normalizedOptions, query]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (val) => {
    onChange(val);
    setOpen(false);
    setQuery('');
    setHighlightedIndex(0);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1 < filtered.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 >= 0 ? prev - 1 : Math.max(filtered.length - 1, 0)));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[highlightedIndex]) {
        handleSelect(filtered[highlightedIndex].value);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery('');
    }
  };

  const inputValue = open ? query : selectedOption ? selectedOption.label : value;

  return (
    <div className="combo-wrapper" ref={containerRef}>
      <div className="combo-input-row">
        <input
          id={id}
          type="text"
          className="form-input combo-input"
          placeholder={selectedOption && open ? selectedOption.label : placeholder}
          value={inputValue}
          disabled={disabled}
          autoComplete="off"
          onFocus={() => {
            if (!disabled) {
              setOpen(true);
              setQuery('');
              setHighlightedIndex(0);
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setHighlightedIndex(0);
          }}
          onKeyDown={handleKeyDown}
          aria-expanded={open}
          aria-haspopup="listbox"
        />

        <div className="combo-actions">
          {value && !disabled && (
            <button
              type="button"
              className="combo-icon-btn"
              title="Clear selection"
              onClick={() => {
                onChange('');
                setQuery('');
                setOpen(false);
              }}
            >
              <X size={15} />
            </button>
          )}
          <button
            type="button"
            className="combo-icon-btn"
            tabIndex={-1}
            disabled={disabled}
            aria-label="Toggle options"
            onClick={() => {
              if (!disabled) {
                setOpen((prev) => !prev);
                setQuery('');
              }
            }}
          >
            <ChevronDown size={16} />
          </button>
        </div>
      </div>

      {open && !disabled && (
        <div className="combo-menu" role="listbox">
          {filtered.length === 0 ? (
            <div className="combo-empty">{emptyMessage}</div>
          ) : (
            filtered.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightedIndex;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`combo-option ${isSelected ? 'selected' : ''} ${
                    isHighlighted ? 'highlighted' : ''
                  }`}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(opt.value);
                  }}
                >
                  <span>
                    {opt.label}
                    {opt.subLabel ? (
                      <span
                        style={{
                          display: 'block',
                          fontSize: '0.75rem',
                          color: 'var(--text-muted)',
                          marginTop: '0.1rem',
                        }}
                      >
                        {opt.subLabel}
                      </span>
                    ) : null}
                  </span>
                  {isSelected && <Check size={15} />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
