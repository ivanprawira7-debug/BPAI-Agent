import React from "react";
import Image from "next/image";
import { cn } from "@/lib/cn";

export interface BrandLogoProps {
  /** "dark" = tulisan hitam untuk latar putih/terang, "white" = tulisan putih untuk latar gelap */
  variant?: "dark" | "white";
  size?: "sm" | "md" | "lg";
  priority?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps["size"]>, string> = {
  sm: "h-6 w-auto",
  md: "h-7 w-auto",
  lg: "h-8 w-auto",
};

export function BrandLogo({
  variant = "dark",
  size = "md",
  priority = false,
  className,
}: BrandLogoProps) {
  const src =
    variant === "white"
      ? "/images/bpai-logo-white.png"
      : "/images/bpai-logo-dark.png";

  return (
    <Image
      src={src}
      alt="BPAI Agent"
      width={340}
      height={112}
      priority={priority}
      className={cn("block shrink-0 object-contain object-left", SIZE_CLASSES[size], className)}
    />
  );
}
