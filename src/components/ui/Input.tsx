"use client";

import React from "react";
import { CaretDown, XCircle } from "@phosphor-icons/react";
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

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label: string;
  options: SelectOption[];
  helperText?: string;
  error?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { id, label, options, helperText, error, className, required, ...props },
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
      <div className="relative">
        <select
          ref={ref}
          id={id}
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={cn(
            "min-h-[44px] w-full appearance-none rounded-[10px] border bg-[#FFFFFF] pl-3.5 pr-9 py-2.5 text-sm text-[#1D1D1F] transition-colors",
            error
              ? "border-[#C81E1E]"
              : "border-[#8E8E93] hover:border-[#1D1D1F]",
            "disabled:bg-[#F5F5F7] disabled:text-[#6E6E73] disabled:border-[#E5E5EA]",
            className
          )}
          {...props}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <CaretDown
          size={16}
          weight="bold"
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E73]"
        />
      </div>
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
