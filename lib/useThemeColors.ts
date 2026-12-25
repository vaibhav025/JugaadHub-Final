"use client";

import { useEffect, useState } from "react";

// Recharts writes colors into SVG attributes, which can't resolve CSS var().
// This reads the current token values (e.g. "chart-1") as concrete oklch() strings
// and refreshes them when the light/dark class on <html> changes.
export function useThemeColors<T extends string>(names: readonly T[]): Record<T, string> {
  const read = () =>
    Object.fromEntries(
      names.map((n) => {
        const v = getComputedStyle(document.documentElement).getPropertyValue(`--${n}`).trim();
        return [n, v ? `oklch(${v})` : "currentColor"];
      })
    ) as Record<T, string>;

  // Start neutral so server and first client render match; real values load after mount
  const [colors, setColors] = useState<Record<T, string>>(
    () => Object.fromEntries(names.map((n) => [n, "currentColor"])) as Record<T, string>
  );

  useEffect(() => {
    // Intentional: the first real read must happen after mount so server and client markup match
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setColors(read());
    const obs = new MutationObserver(() => setColors(read()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names.join(",")]);

  return colors;
}
