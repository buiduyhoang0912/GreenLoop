import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "./primitives";

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface SelectBoxProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  icon?: React.ReactNode;
  size?: "sm" | "md";
  hasError?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  className?: string;
  menuClassName?: string;
  disabled?: boolean;
}

export function SelectBox({
  value,
  onChange,
  options,
  placeholder = "Chọn một mục...",
  icon,
  size = "md",
  hasError = false,
  searchable,
  searchPlaceholder = "Tìm nhanh...",
  className,
  menuClassName,
  disabled = false,
}: SelectBoxProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);

  const showSearch = searchable ?? options.length >= 7;

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.hint && opt.hint.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      const idx = filteredOptions.findIndex((opt) => opt.value === value);
      setActiveIdx(idx >= 0 ? idx : 0);
      if (showSearch) {
        window.setTimeout(() => searchInputRef.current?.focus(), 10);
      }
    } else {
      setQuery("");
    }
  }, [open, showSearch]);

  const toggleOpen = () => {
    if (disabled) return;
    if (!open && rootRef.current) {
      const rect = rootRef.current.getBoundingClientRect();
      setOpenUpward(rect.bottom + 260 > window.innerHeight && rect.top > 260);
    }
    setOpen((prev) => !prev);
  };

  const handleSelect = (val: string) => {
    onChange(val);
    setOpen(false);
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        toggleOpen();
      } else if (filteredOptions.length > 0) {
        setActiveIdx((prev) => (prev + 1) % filteredOptions.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (open && filteredOptions.length > 0) {
        setActiveIdx((prev) => (prev - 1 + filteredOptions.length) % filteredOptions.length);
      }
    } else if (e.key === "Enter" && open && filteredOptions[activeIdx]) {
      e.preventDefault();
      handleSelect(filteredOptions[activeIdx].value);
    }
  };

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={toggleOpen}
        onKeyDown={handleTriggerKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-xl border bg-white text-left transition-all duration-150 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
          size === "sm" ? "px-3 py-1.5 text-xs" : "px-3.5 py-2 text-sm",
          hasError
            ? "border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-200"
            : open
            ? "border-emerald-500 ring-2 ring-emerald-200 shadow-sm"
            : "border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/20 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          {icon && <span className="shrink-0 text-emerald-600">{icon}</span>}
          <span
            className={cn(
              "truncate font-medium",
              selectedOption ? "text-slate-800" : "text-slate-400"
            )}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200",
            open && "rotate-180 text-emerald-600"
          )}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={cn(
            "absolute left-0 z-50 min-w-full w-max max-w-[min(360px,88vw)] overflow-hidden rounded-2xl border border-emerald-100 bg-white/95 backdrop-blur-md shadow-xl shadow-emerald-950/10",
            openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5",
            menuClassName
          )}
        >
          {showSearch && (
            <div className="border-b border-slate-100 p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIdx(0);
                  }}
                  onKeyDown={handleTriggerKeyDown}
                  placeholder={searchPlaceholder}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                Không tìm thấy lựa chọn phù hợp
              </div>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => handleSelect(opt.value)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors",
                      size === "sm" ? "text-xs" : "text-sm",
                      isSelected
                        ? "bg-emerald-50 font-semibold text-emerald-800"
                        : isActive
                        ? "bg-slate-100/80 text-slate-900"
                        : "text-slate-700 hover:bg-emerald-50/60 hover:text-emerald-900"
                    )}
                  >
                    <span className="truncate">{opt.label}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      {opt.hint && (
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-medium",
                            isSelected
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          )}
                        >
                          {opt.hint}
                        </span>
                      )}
                      {isSelected && <Check className="h-4 w-4 text-emerald-600" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
