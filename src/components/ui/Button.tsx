"use client";

import React from "react";
import { CircleNotch } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "md" | "sm" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-[#0066D6] text-[#FFFFFF] border border-transparent hover:bg-[#0052AD] active:bg-[#004494] disabled:bg-[#E5E5EA] disabled:text-[#6E6E73]",
  secondary:
    "bg-[#FFFFFF] text-[#1D1D1F] border border-[#8E8E93] hover:bg-[#F5F5F7] active:bg-[#E5E5EA] disabled:bg-[#F5F5F7] disabled:text-[#6E6E73] disabled:border-[#E5E5EA]",
  ghost:
    "bg-transparent text-[#1D1D1F] border border-transparent hover:bg-[#F5F5F7] active:bg-[#E5E5EA] disabled:text-[#6E6E73]",
  danger:
    "bg-[#C81E1E] text-[#FFFFFF] border border-transparent hover:bg-[#A61818] active:bg-[#8C1414] disabled:bg-[#E5E5EA] disabled:text-[#6E6E73]",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "min-h-[44px] px-3.5 text-sm font-medium gap-2",
  md: "min-h-[44px] px-4 text-sm font-semibold gap-2",
  lg: "min-h-[48px] px-5 text-base font-semibold gap-2.5",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      fullWidth = false,
      leftIcon,
      rightIcon,
      disabled,
      type = "button",
      children,
      ...props
    },
    ref
  ) {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={cn(
          "inline-flex items-center justify-center rounded-[10px] transition-all duration-150 active:scale-[0.985] disabled:active:scale-100 select-none whitespace-nowrap",
          variantStyles[variant],
          sizeStyles[size],
          fullWidth && "w-full",
          className
        )}
        {...props}
      >
        {loading ? (
          <CircleNotch
            size={18}
            weight="bold"
            aria-hidden="true"
            className="animate-spin shrink-0"
          />
        ) : (
          leftIcon && <span aria-hidden="true" className="inline-flex shrink-0">{leftIcon}</span>
        )}
        <span>{children}</span>
        {!loading && rightIcon && (
          <span aria-hidden="true" className="inline-flex shrink-0">{rightIcon}</span>
        )}
      </button>
    );
  }
);