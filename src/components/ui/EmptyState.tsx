import React from "react";
import { cn } from "@/lib/cn";

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  secondaryAction?: React.ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[14px] border border-[#E5E5EA] bg-[#FFFFFF] px-6 py-12 text-center",
        className
      )}
      {...props}
    >
      <div
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#F5F5F7] text-[#1D1D1F] border border-[#E5E5EA]"
      >
        {icon}
      </div>
      <h2 className="mt-4 text-lg font-semibold text-[#1D1D1F]">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-[#6E6E73]">
        {description}
      </p>
      {(action || secondaryAction) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}