"use client";

import React from "react";
import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { FloatingLandingNav } from "./FloatingLandingNav";

export function LandingMotionWrapper({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <>
      {!reduced && (
        <motion.div
          aria-hidden="true"
          style={{ scaleX }}
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2.5px] origin-left bg-[#007AFF]"
        />
      )}
      <FloatingLandingNav />
      {children}
    </>
  );
}
