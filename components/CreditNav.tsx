"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const tabs = [
  { href: "/credit", label: "Credit quality" },
  { href: "/vintage", label: "Vintage" },
  { href: "/maturity", label: "Maturity" },
  { href: "/non-accruals", label: "Non-accruals" },
  { href: "/income", label: "PIK & dividends" },
];

/**
 * Tab strip shared by the credit-section pages so they read as one hub.
 * On a narrow screen the strip scrolls sideways (the page itself does not),
 * and it opens scrolled so the current tab is in view.
 */
export default function CreditNav() {
  const pathname = usePathname();
  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const strip = stripRef.current;
    const tab = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !tab || strip.scrollWidth <= strip.clientWidth) return;
    // scroll only the strip, never the page
    const over = tab.offsetLeft + tab.offsetWidth - (strip.scrollLeft + strip.clientWidth);
    if (over > 0) strip.scrollLeft += over + 16;
  }, [pathname]);

  return (
    <nav aria-label="Credit sections" className="mb-5 border-b" style={{ borderColor: "#1e1e2e" }}>
      <div ref={stripRef} className="relative flex items-center gap-1 overflow-x-auto whitespace-nowrap">
        <span className="text-xs uppercase tracking-wide mr-2 pb-2 flex-shrink-0" style={{ color: "var(--ink-4)" }}>
          Credit
        </span>
        {tabs.map((t) => {
          const active = pathname === t.href || pathname.startsWith(t.href + "/");
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className="flex-shrink-0 px-3 py-1.5 text-sm font-medium border-b-2 transition-colors"
              style={{
                color: active ? "#a5b4fc" : "#9ca3af",
                borderColor: active ? "#6366f1" : "transparent",
              }}
            >
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
