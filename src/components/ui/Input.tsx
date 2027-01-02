"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CaretDown, Check, XCircle } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  helperText?: string;
  error?: string;
  mono?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { id, label, helperText, error, mono = false, className, required, ...props },
  ref
) {
  const describedBy = error
    ? `${id}-error`
    : helperText
    ? `${id}-helper`
    : undefined;

  return (
    <div className="flex min-w-0 max-w-full flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-sm font-medium text-[#1D1D1F] inline-flex items-center gap-1"
      >
        <span>{label}</span>
        {required && (
          <span className="text-[#C81E1E]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        ref={ref}
        id={id}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={cn(
          "min-h-[44px] min-w-0 max-w-full w-full rounded-[10px] border bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition-colors",
          error
            ? "border-[#C81E1E]"
            : "border-[#8E8E93] hover:border-[#1D1D1F]",
          "disabled:bg-[#F5F5F7] disabled:text-[#6E6E73] disabled:border-[#E5E5EA]",
          mono && "font-mono",
          className
        )}
        {...props}
      />
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C81E1E]"
        >
          <XCircle size={15} weight="fill" aria-hidden="true" className="shrink-0" />
          <span>{error}</span>
        </p>
      ) : (
        helperText && (
          <p id={`${id}-helper`} className="text-xs text-[#6E6E73]">
            {helperText}
          </p>
        )
      )}
    </div>
  );
});

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string;
  label: string;
  helperText?: string;
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    { id, label, helperText, error, className, required, rows = 4, ...props },
    ref
  ) {
    const describedBy = error
      ? `${id}-error`
      : helperText
      ? `${id}-helper`
      : undefined;

    return (
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={id}
          className="text-sm font-medium text-[#1D1D1F] inline-flex items-center gap-1"
        >
          <span>{label}</span>
          {required && (
            <span className="text-[#C81E1E]" aria-hidden="true">
              *
            </span>
          )}
        </label>
        <textarea
          ref={ref}
          id={id}
          rows={rows}
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={cn(
            "min-h-[96px] w-full rounded-[10px] border bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition-colors",
            error
              ? "border-[#C81E1E]"
              : "border-[#8E8E93] hover:border-[#1D1D1F]",
            "disabled:bg-[#F5F5F7] disabled:text-[#6E6E73] disabled:border-[#E5E5EA]",
            className
          )}
          {...props}
        />
        {error ? (
          <p
            id={`${id}-error`}
            role="alert"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C81E1E]"
          >
            <XCircle size={15} weight="fill" aria-hidden="true" className="shrink-0" />
            <span>{error}</span>
          </p>
        ) : (
          helperText && (
            <p id={`${id}-helper`} className="text-xs text-[#6E6E73]">
              {helperText}
            </p>
          )
        )}
      </div>
    );
  }
);

export interface SelectOption {
  value: string;
  label: string;
}

export interface DropdownProps {
  id?: string;
  value: string;
  options: SelectOption[];
  onValueChange: (value: string) => void;
  disabled?: boolean;
  error?: boolean;
  compact?: boolean;
  mono?: boolean;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-labelledby"?: string;
}

export function Dropdown({
  id,
  value,
  options,
  onValueChange,
  disabled = false,
  error = false,
  compact = false,
  mono = false,
  placeholder = "Pilih opsi",
  className,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  "aria-labelledby": ariaLabelledBy,
}: DropdownProps) {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  } | null>(null);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedMenuHeight = Math.min(options.length * 42 + 16, 264);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedMenuHeight && rect.top > estimatedMenuHeight;

    setMenuPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 180) - 8)),
      width: Math.max(rect.width, 180),
      openUp,
    });
  }, [options.length]);

  const openMenu = useCallback(() => {
    if (disabled) return;
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
    updatePosition();
    setOpen(true);
  }, [disabled, selectedIndex, updatePosition]);

  const closeMenu = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % Math.max(options.length, 1));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setHighlightedIndex(
          (prev) => (prev - 1 + Math.max(options.length, 1)) % Math.max(options.length, 1)
        );
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        const chosen = options[highlightedIndex];
        if (chosen) {
          onValueChange(chosen.value);
          closeMenu(true);
        }
      }
    }

    function handleViewportChange() {
      updatePosition();
    }

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open, options, highlightedIndex, onValueChange, closeMenu, updatePosition]);

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-expanded={open}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        className={cn(
          "relative flex w-full items-center justify-between gap-2 rounded-[10px] border bg-[#FFFFFF] text-left text-[#1D1D1F] transition-colors",
          compact
            ? "min-h-[40px] pl-3 pr-9 py-1.5 text-xs font-medium"
            : "min-h-[44px] pl-3.5 pr-9 py-2.5 text-sm",
          error
            ? "border-[#C81E1E]"
            : open
            ? "border-[#007AFF] ring-2 ring-[#007AFF]/15"
            : "border-[#8E8E93] hover:border-[#1D1D1F]",
          "disabled:bg-[#F5F5F7] disabled:text-[#6E6E73] disabled:border-[#E5E5EA]",
          mono && "font-mono",
          className
        )}
      >
        <span className={cn("truncate", !selectedOption && "text-[#6E6E73]")}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <CaretDown
          size={compact ? 14 : 16}
          weight="bold"
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E73] transition-transform duration-150",
            open && "rotate-180 text-[#007AFF]"
          )}
        />
      </button>

      {open &&
        menuPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel || "Daftar pilihan"}
            style={{
              position: "fixed",
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              transform: menuPos.openUp ? "translateY(-100%)" : undefined,
            }}
            className="z-[70] max-h-64 overflow-y-auto rounded-[12px] border border-[#E5E5EA] bg-[#FFFFFF] p-1.5 shadow-[0_10px_30px_rgba(29,29,31,0.12)]"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightedIndex;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => {
                    onValueChange(opt.value);
                    closeMenu(true);
                  }}
                  className={cn(
                    "flex min-h-[38px] w-full items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-left transition-colors",
                    compact ? "text-xs" : "text-sm",
                    mono && "font-mono",
                    isSelected
                      ? "bg-[#E8F2FF] font-semibold text-[#0066D6]"
                      : isHighlighted
                      ? "bg-[#F5F5F7] text-[#1D1D1F]"
                      : "text-[#1D1D1F] hover:bg-[#F5F5F7]"
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <Check
                      size={compact ? 14 : 16}
                      weight="bold"
                      aria-hidden="true"
                      className="shrink-0 text-[#007AFF]"
                    />
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
}

export interface SelectProps {
  id: string;
  label: string;
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (event: React.ChangeEvent<HTMLSelectElement>) => void;
  helperText?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

export function Select({
  id,
  label,
  options,
  value,
  defaultValue,
  onChange,
  helperText,
  error,
  required,
  disabled,
  className,
}: SelectProps) {
  const [internalValue, setInternalValue] = useState(
    value ?? defaultValue ?? options[0]?.value ?? ""
  );
  const currentValue = value !== undefined ? value : internalValue;
  const describedBy = error
    ? `${id}-error`
    : helperText
    ? `${id}-helper`
    : undefined;

  function handleSelectValue(nextValue: string) {
    if (value === undefined) {
      setInternalValue(nextValue);
    }
    if (onChange) {
      const syntheticEvent = {
        target: { value: nextValue, id },
        currentTarget: { value: nextValue, id },
      } as React.ChangeEvent<HTMLSelectElement>;
      onChange(syntheticEvent);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label
        id={`${id}-label`}
        htmlFor={id}
        className="text-sm font-medium text-[#1D1D1F] inline-flex items-center gap-1"
      >
        <span>{label}</span>
        {required && (
          <span className="text-[#C81E1E]" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <Dropdown
        id={id}
        value={currentValue}
        options={options}
        onValueChange={handleSelectValue}
        disabled={disabled}
        error={Boolean(error)}
        aria-labelledby={`${id}-label`}
        aria-describedby={describedBy}
        className={className}
      />

      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C81E1E]"
        >
          <XCircle size={15} weight="fill" aria-hidden="true" className="shrink-0" />
          <span>{error}</span>
        </p>
      ) : (
        helperText && (
          <p id={`${id}-helper`} className="text-xs text-[#6E6E73]">
            {helperText}
          </p>
        )
      )}
    </div>
  );
}
