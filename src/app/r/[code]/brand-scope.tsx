"use client";

import { useEffect, type CSSProperties, type ReactNode } from "react";

/**
 * Paints the guest page in the restaurant's colour (see .restaurant-brand in
 * globals.css). The wrapper covers the server render; the root class also
 * reaches dialogs and toasts, which render outside it in a portal.
 */
export function BrandScope({ color, children }: { color: string; children: ReactNode }) {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("restaurant-brand");
    root.style.setProperty("--restaurant", color);
    return () => {
      root.classList.remove("restaurant-brand");
      root.style.removeProperty("--restaurant");
    };
  }, [color]);

  return (
    <div className="restaurant-brand contents" style={{ "--restaurant": color } as CSSProperties}>
      {children}
    </div>
  );
}
