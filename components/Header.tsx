"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TrendingUp, Menu, X, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import SiteSearch from "@/components/SiteSearch";
import { siteMeta } from "@/data/site_meta";
import { dataReleaseId } from "@/lib/dataRelease";

type NavLeaf = { href: string; label: string };
type NavNode = NavLeaf & { children?: NavLeaf[] };

// 14 pages in 7 groups, organized by the question being asked.
// URLs are unchanged — only the menu is grouped.
const navItems: NavNode[] = [
  { href: "/", label: "Overview" },
  { href: "/bdcs", label: "BDCs" },
  {
    href: "/credit",
    label: "Credit",
    children: [
      { href: "/credit", label: "Credit quality" },
      { href: "/vintage", label: "Vintage" },
      { href: "/maturity", label: "Maturity" },
      { href: "/non-accruals", label: "Non-accruals" },
      { href: "/income", label: "PIK & dividends" },
    ],
  },
  { href: "/watchlist", label: "Watchlist" },
  { href: "/valuation", label: "Price/NAV" },
  {
    href: "/borrowers",
    label: "Borrowers",
    children: [
      { href: "/borrowers", label: "Borrower universe" },
      { href: "/sponsors", label: "Sponsors" },
      { href: "/market", label: "Market trends" },
    ],
  },
  {
    href: "/methodology",
    label: "About",
    children: [
      { href: "/methodology", label: "Methodology" },
      { href: "/about", label: "About the project" },
    ],
  },
];

// The menu panel lists every page under a heading: the single pages
// (Overview, BDCs, …) together under "Explore", then each dropdown group.
const menuGroups: { label: string; items: NavLeaf[] }[] = [
  { label: "Explore", items: navItems.filter((n) => !n.children) },
  ...navItems.flatMap((n) => (n.children ? [{ label: n.label, items: n.children }] : [])),
];

const linkColor = (on: boolean) => (on ? "#a5b4fc" : "#9ca3af");
const linkBg = (on: boolean, alpha = 0.12) => (on ? `rgba(99,102,241,${alpha})` : "transparent");

export default function Header() {
  const pathname = usePathname();
  const uid = useId();
  const panelId = `${uid}-menu`;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  // After a group is closed on purpose (chevron or Escape) with the mouse
  // still over it, hover does not reopen it until the mouse leaves.
  const [hoverOff, setHoverOff] = useState<string | null>(null);
  const closeGroup = (label: string, el: Element) => {
    setOpenGroup(null);
    setHoverOff(el.closest(".group")?.matches(":hover") ? label : null);
  };
  const hamburgerRef = useRef<HTMLButtonElement>(null);
  const desktopNavRef = useRef<HTMLElement>(null);

  // Close every menu after a navigation, back/forward included.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMobileOpen(false);
    setOpenGroup(null);
  }

  // A dropdown opened by click, tap or keyboard closes on a press anywhere
  // outside the nav.
  useEffect(() => {
    if (!openGroup) return;
    const onDown = (e: PointerEvent) => {
      if (!desktopNavRef.current?.contains(e.target as Node)) setOpenGroup(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [openGroup]);

  // Escape closes the menu panel and hands focus back to the menu button.
  // In a search box that has text, Escape belongs to the search (it closes the
  // results, then clears the box), so the panel stays open. The listener runs
  // in the capture phase, so it sees the box as it was before the search
  // handled the key.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const t = e.target;
      if (t instanceof HTMLInputElement && t.getAttribute("role") === "combobox" &&
          (t.value || t.getAttribute("aria-expanded") === "true")) return;
      setMobileOpen(false);
      hamburgerRef.current?.focus();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [mobileOpen]);

  const isActive = (href: string) =>
    pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
  // "page" on the page itself; "true" on its section's link (BDCs, on a BDC's page)
  const current = (href: string): "page" | "true" | undefined =>
    pathname === href ? "page" : isActive(href) ? "true" : undefined;
  const groupActive = (n: NavNode) =>
    n.children ? n.children.some((c) => isActive(c.href)) : isActive(n.href);

  return (
    <header className="sticky top-0 z-50 border-b" style={{ background: "rgba(10,10,15,0.96)", borderColor: "#1e1e2e", backdropFilter: "blur(12px)" }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 flex-shrink-0">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg" style={{ background: "#1e1e40", border: "1px solid #6366f1" }}>
              <TrendingUp size={16} className="text-indigo-400" aria-hidden="true" />
            </div>
            <div>
              <div className="font-bold text-sm leading-none text-white">BDC Transparency</div>
              <div className="text-xs leading-none mt-0.5" style={{ color: "#8b8ba8" }}>Private credit, from the filings</div>
            </div>
          </Link>

          {/* Desktop nav, from xl. A group's name links to its main page; the
              chevron beside it opens the group by click, tap or keyboard
              (a mouse hover still opens it too). */}
          <nav ref={desktopNavRef} aria-label="Main" className="hidden xl:flex items-center gap-0.5">
            {navItems.map((item) => {
              const active = groupActive(item);
              const style = { color: linkColor(active), background: linkBg(active) };
              if (!item.children) {
                return (
                  <Link key={item.label} href={item.href} aria-current={current(item.href)}
                    className="px-3 py-1.5 rounded-md text-sm font-medium transition-all"
                    style={style}>
                    {item.label}
                  </Link>
                );
              }
              const open = openGroup === item.label;
              const listId = `${uid}-${item.label.toLowerCase()}`;
              const btnId = `${listId}-btn`;
              return (
                <div key={item.label} className="relative group"
                  onMouseLeave={() => { if (hoverOff === item.label) setHoverOff(null); }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && open) {
                      e.preventDefault();
                      closeGroup(item.label, e.currentTarget);
                      document.getElementById(btnId)?.focus();
                    }
                  }}
                  onBlur={(e) => {
                    if (open && !e.currentTarget.contains(e.relatedTarget as Node | null)) setOpenGroup(null);
                  }}>
                  <div className="flex items-center rounded-md transition-all" style={style}>
                    <Link href={item.href} aria-current={current(item.href)}
                      className="pl-3 pr-1 py-1.5 text-sm font-medium">
                      {item.label}
                    </Link>
                    <button
                      type="button"
                      id={btnId}
                      aria-label={`${item.label} pages`}
                      aria-expanded={open}
                      aria-controls={listId}
                      onClick={(e) => (open ? closeGroup(item.label, e.currentTarget) : setOpenGroup(item.label))}
                      onKeyDown={(e) => {
                        if (e.key !== "ArrowDown") return;
                        e.preventDefault();
                        setOpenGroup(item.label);
                        // the list is shown on the next frame
                        requestAnimationFrame(() =>
                          document.getElementById(listId)?.querySelector<HTMLAnchorElement>("a")?.focus());
                      }}
                      className="pl-0.5 pr-2 py-1.5 rounded-md hover:text-white"
                    >
                      <ChevronDown size={12} aria-hidden="true"
                        className={`opacity-70 transition-transform ${open ? "rotate-180" : ""}`} />
                    </button>
                  </div>
                  <div className={`absolute left-0 top-full pt-1 ${
                    open ? "block" : hoverOff === item.label ? "hidden" : "hidden group-hover:block"}`}>
                    <ul id={listId} className="rounded-lg border shadow-xl py-1 min-w-44"
                      style={{ background: "#15151f", borderColor: "#2d2d50" }}>
                      {item.children.map((c) => (
                        <li key={c.href}>
                          <Link href={c.href} aria-current={current(c.href)}
                            onClick={() => setOpenGroup(null)}
                            className="block px-3.5 py-2 text-sm hover:bg-indigo-500/10"
                            style={{ color: isActive(c.href) ? "#a5b4fc" : "#c3c3d5" }}>
                            {c.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            {/* Search and freshness from md; below md, search is in the menu panel */}
            <div className="hidden md:flex items-center gap-3">
              <SiteSearch />
              <div className="flex items-center gap-1.5 text-xs whitespace-nowrap" style={{ color: "#8b8ba8" }}
                title={`Latest quarter ends ${siteMeta.latest_period} · data updated ${siteMeta.generated_at} · ${siteMeta.n_filings} SEC filings`}
                data-release-id={dataReleaseId}>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse-slow" aria-hidden="true" />
                {siteMeta.latest_quarter}
              </div>
            </div>

            {/* Menu button, below xl */}
            <button
              ref={hamburgerRef}
              type="button"
              className="xl:hidden p-2 rounded-md"
              style={{ color: "#9ca3af" }}
              aria-label="Menu"
              aria-expanded={mobileOpen}
              aria-controls={panelId}
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              {mobileOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>

      {/* Menu panel, below xl: search (phones only), then every page under its
          group's heading. It scrolls by itself when taller than the screen. */}
      <div
        id={panelId}
        hidden={!mobileOpen}
        className="xl:hidden border-t overflow-y-auto overscroll-contain"
        style={{ borderColor: "#1e1e2e", maxHeight: "calc(100dvh - 4rem)" }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2">
          <div className="md:hidden pt-1 pb-2">
            <SiteSearch variant="menu" onNavigate={() => setMobileOpen(false)} />
          </div>
          <nav aria-label="Main" className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 sm:gap-x-6">
            {menuGroups.map((g) => (
              <div key={g.label} className="py-1">
                <div className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: "#8b8ba8" }}>
                  {g.label}
                </div>
                <ul>
                  {g.items.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={current(item.href)}
                        onClick={() => setMobileOpen(false)}
                        className="block px-3 py-2.5 rounded-md text-sm font-medium"
                        style={{ color: linkColor(isActive(item.href)), background: linkBg(isActive(item.href), 0.08) }}
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          <div className="px-3 py-2 text-xs" style={{ color: "var(--ink-4)" }}>
            Data through {siteMeta.latest_quarter} · updated {siteMeta.generated_at}
            <Link href="/about#data-notes" onClick={() => setMobileOpen(false)} className="ml-2 underline">Data notes</Link>
          </div>
        </div>
      </div>
    </header>
  );
}
