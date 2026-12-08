"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Check, ChevronDown, Search } from "lucide-react";

export interface SanctuarySelectOption {
  value: string;
  label: string;
  subLabel?: string;
}

export interface SanctuarySelectProps {
  id?: string;
  ariaLabel?: string;
  dataTestId?: string;
  value: string;
  onChange: (value: string) => void;
  options: SanctuarySelectOption[];
  searchable?: boolean;
  searchPlaceholder?: string;
  leadingIcon?: React.ReactNode;
  variant?: "ghost" | "field";
  align?: "left" | "right";
  placement?: "auto" | "top" | "bottom";
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
}

export function SanctuarySelect({
  id,
  ariaLabel,
  dataTestId,
  value,
  onChange,
  options,
  searchable = false,
  searchPlaceholder = "Cari...",
  leadingIcon,
  variant = "field",
  align = "left",
  placement = "auto",
  className = "inline-block max-w-full",
  triggerClassName = "",
  menuClassName = "",
}: SanctuarySelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [openUpward, setOpenUpward] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const listboxId = useId();

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? options[0],
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(trimmed) ||
        (opt.subLabel?.toLowerCase().includes(trimmed) ?? false),
    );
  }, [options, query]);

  const closeMenu = useCallback(() => {
    setIsOpen(false);
    setQuery("");
    setHighlightedIndex(-1);
  }, []);

  const openMenu = useCallback(() => {
    if (placement === "top") {
      setOpenUpward(true);
    } else if (placement === "bottom") {
      setOpenUpward(false);
    } else if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenUpward(spaceBelow < 260 && spaceAbove > spaceBelow);
    }
    const activeIdx = options.findIndex((opt) => opt.value === value);
    setHighlightedIndex(activeIdx >= 0 ? activeIdx : 0);
    setIsOpen(true);
  }, [options, placement, value]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        closeMenu();
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen, closeMenu]);

  // Focus search input or scroll active option into view on open
  useEffect(() => {
    if (!isOpen) return;
    if (searchable) {
      const timer = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 10);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, searchable]);

  useEffect(() => {
    if (!isOpen || !listRef.current || highlightedIndex < 0) return;
    const itemEl = listRef.current.children[highlightedIndex] as HTMLElement | undefined;
    itemEl?.scrollIntoView({ block: "nearest" });
  }, [isOpen, highlightedIndex]);

  const handleSelectOption = useCallback(
    (nextValue: string) => {
      onChange(nextValue);
      closeMenu();
      triggerRef.current?.focus();
    },
    [onChange, closeMenu],
  );

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!isOpen) {
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        openMenu();
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu();
      triggerRef.current?.focus();
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0 ? -1 : (prev + 1) % filteredOptions.length,
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0
          ? -1
          : (prev - 1 + filteredOptions.length) % filteredOptions.length,
      );
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      const target = filteredOptions[highlightedIndex];
      if (target) {
        handleSelectOption(target.value);
      }
    }
  };

  const baseTriggerStyles =
    variant === "ghost"
      ? "inline-flex items-center gap-2 rounded-xl px-2 py-1 text-base font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-muted)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-emerald)]/40"
      : "inline-flex items-center justify-between gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-ornament)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-ornament)]/40";

  return (
    <div
      ref={rootRef}
      className={`relative ${className}`}
      onKeyDown={handleKeyDown}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        data-testid={dataTestId}
        onClick={() => (isOpen ? closeMenu() : openMenu())}
        className={`${baseTriggerStyles} ${triggerClassName}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {leadingIcon}
          <span className="truncate">{selectedOption?.label ?? ""}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ${
            isOpen ? "rotate-180 text-[var(--accent-emerald)]" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div
          className={`absolute z-50 overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] shadow-lg ring-1 ring-black/5 ${
            align === "right" ? "right-0" : "left-0"
          } ${openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5"} ${
            menuClassName || "min-w-[230px]"
          }`}
        >
          {searchable && (
            <div className="border-b border-[var(--border-soft)] p-2">
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-canvas)] px-2.5 py-1.5 focus-within:border-[var(--accent-emerald)]">
                <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  placeholder={searchPlaceholder}
                  className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
              </div>
            </div>
          )}

          <ul
            ref={listRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            className="max-h-64 overflow-y-auto p-1.5"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                Tidak ditemukan
              </li>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <li
                    key={opt.value}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelectOption(opt.value)}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition-colors ${
                      isSelected
                        ? "bg-[var(--bg-accent-soft)] font-semibold text-[var(--accent-emerald)]"
                        : isHighlighted
                          ? "bg-[var(--bg-muted)] text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]/70 hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate">{opt.label}</p>
                      {opt.subLabel && (
                        <p className="truncate text-[10px] text-[var(--text-muted)]">
                          {opt.subLabel}
                        </p>
                      )}
                    </div>
                    {isSelected && (
                      <Check
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 text-[var(--accent-emerald)]"
                      />
                    )}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
