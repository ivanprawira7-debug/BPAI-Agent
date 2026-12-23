import React from "react";
import { cn } from "@/lib/cn";

export type CardVariant = "default" | "muted" | "dark";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padded?: boolean;
}

const cardVariants: Record<CardVariant, string> = {
  default: "bg-[#FFFFFF] border border-[#E5E5EA] text-[#1D1D1F]",
  muted: "bg-[#F5F5F7] border border-[#E5E5EA] text-[#1D1D1F]",
  dark: "bg-[#1D1D1F] border border-[#1D1D1F] text-[#FFFFFF]",
};

export function Card({
  className,
  variant = "default",
  padded = true,
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        "rounded-[14px]",
        cardVariants[variant],
        padded && "p-5",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex flex-col gap-1", className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={cn("text-base font-semibold tracking-tight text-inherit", className)}
      {...props}
    >
      {children}
    </h2>
  );
}

export function CardDescription({
  className,
  onDark = false,
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement> & { onDark?: boolean }) {
  return (
    <p
      className={cn(
        "text-sm leading-relaxed",
        onDark ? "text-[#AAAAAA]" : "text-[#6E6E73]",
        className
      )}
      {...props}
    >
      {children}
    </p>
  );
}

export function CardContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("mt-4", className)} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "mt-5 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E5E5EA]",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}