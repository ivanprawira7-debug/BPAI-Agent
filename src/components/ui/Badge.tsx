"use client";

import React from "react";
import { CheckCircle, Info, WarningCircle, XCircle } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";

export type BadgeVariant = "neutral" | "info" | "success" | "warning" | "error";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  icon?: React.ReactNode;
  hideDefaultIcon?: boolean;
}

const variantClasses: Record<BadgeVariant, string> = {
  neutral: "bg-[#F5F5F7] text-[#1D1D1F] border border-[#E5E5EA]",
  info: "bg-[#E8F2FF] text-[#0066D6] border border-[#C7DFFF]",
  success: "bg-[#EBF7EE] text-[#1B7A32] border border-[#CBEAD2]",
  warning: "bg-[#FEF3E6] text-[#B25000] border border-[#F7D7B5]",
  error: "bg-[#FCECEC] text-[#C81E1E] border border-[#F5C6C6]",
};

function renderDefaultIcon(variant: BadgeVariant) {
  switch (variant) {
    case "success":
      return <CheckCircle size={15} weight="fill" aria-hidden="true" className="shrink-0" />;
    case "warning":
      return <WarningCircle size={15} weight="fill" aria-hidden="true" className="shrink-0" />;
    case "error":
      return <XCircle size={15} weight="fill" aria-hidden="true" className="shrink-0" />;
    case "info":
      return <Info size={15} weight="fill" aria-hidden="true" className="shrink-0" />;
    default:
      return null;
  }
}

export function Badge({
  className,
  variant = "neutral",
  icon,
  hideDefaultIcon = false,
  children,
  ...props
}: BadgeProps) {
  const isStatusVariant =
    variant === "success" || variant === "warning" || variant === "error";
  const resolvedIcon =
    icon ?? (isStatusVariant || !hideDefaultIcon ? renderDefaultIcon(variant) : null);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-xs font-semibold leading-none",
        variantClasses[variant],
        className
      )}
      {...props}
    >
      {resolvedIcon}
      <span>{children}</span>
    </span>
  );
}