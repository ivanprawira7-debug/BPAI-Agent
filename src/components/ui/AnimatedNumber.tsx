"use client";

import React, { useEffect, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";

export function AnimatedNumber({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState<number>(value);

  useEffect(() => {
    if (reduced) {
      const id = window.setTimeout(() => setDisplay(value), 0);
      return () => window.clearTimeout(id);
    }
    const controls = animate(0, value, {
      duration: 0.55,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value, reduced]);

  return <span className="tabular-nums">{display}</span>;
}
