"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import {
  SEARCH_INDEX_URL,
  prepareIndex,
  searchEntries,
  type PreparedEntry,
  type SearchEntry,
} from "@/lib/searchIndex";

// The index (names and links only) is a static JSON file fetched on first
// focus, so it never weighs down the initial bundle of any page.
let INDEX: Promise<PreparedEntry[]> | null = null;
function loadIndex(): Promise<PreparedEntry[]> {
  if (!INDEX) {
    INDEX = fetch(SEARCH_INDEX_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`search index: HTTP ${r.status}`);
        return r.json() as Promise<SearchEntry[]>;
      })
      .then(prepareIndex);
    INDEX.catch(() => { INDEX = null; }); // let the next focus retry
  }
  return INDEX;
}

type Status = "idle" | "loading" | "ready" | "error";

/**
 * Search over BDCs, sponsors and borrowers, as an ARIA combobox: the arrow
 * keys move through the results, Enter opens one, Escape closes the list.
 * `variant="menu"` is the full-width version for the mobile menu, with the
 * results in the flow of the menu rather than floating over the page.
 */
export default function SiteSearch({
  variant = "header",
  onNavigate,
}: {
  variant?: "header" | "menu";
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const id = useId();
  const inputId = `${id}-input`;
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-opt-${i}`;
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [index, setIndex] = useState<PreparedEntry[] | null>(null);
  const [status, setStatus] = useState<Status>("idle");

  const ensureIndex = () => {
    if (index || status === "loading") return;
    setStatus("loading");
    loadIndex().then(
      (idx) => { setIndex(idx); setStatus("ready"); },
      () => setStatus("error"),
    );
  };

  const hits = useMemo(() => (index ? searchEntries(index, q) : []), [index, q]);
  const typed = q.trim().length >= 2;
  const panelOpen = open && typed;
  const listOpen = panelOpen && hits.length > 0;

  const counts = useMemo(() => {
    const c = { bdc: 0, sponsor: 0, borrower: 0 };
    for (const e of index ?? []) {
      if (e.sub === "BDC") c.bdc++;
      else if (e.sub === "Sponsor") c.sponsor++;
      else c.borrower++;
    }
    return c;
  }, [index]);

  const done = () => {
    setOpen(false);
    setQ("");
    setActive(-1);
    onNavigate?.();
  };
  const go = (h: SearchEntry) => {
    router.push(h.href);
    done();
  };

  // what a screen reader hears as the results change
  const announcement = !panelOpen ? ""
    : status === "error" ? "Search could not load."
    : !index ? ""
    : hits.length === 0 ? `No matches for ${q.trim()}.`
    : `${hits.length} result${hits.length === 1 ? "" : "s"}.`;

  const menu = variant === "menu";
  const linkClass = "underline text-indigo-300 hover:text-white";

  return (
    <div
      className={menu ? "relative w-full" : "relative"}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <div
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border focus-within:ring-2 focus-within:ring-indigo-400/70"
        style={{ borderColor: "var(--control-border)", background: "#12121c" }}
      >
        <Search size={menu ? 15 : 13} style={{ color: "var(--ink-4)" }} aria-hidden="true" />
        <label htmlFor={inputId} className="sr-only">Search borrowers, sponsors and BDCs</label>
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={listOpen}
          aria-controls={listId}
          aria-activedescendant={listOpen && active >= 0 ? optionId(active) : undefined}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="go"
          value={q}
          onFocus={() => { setOpen(true); ensureIndex(); }}
          onClick={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(-1); ensureIndex(); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              if (!open) { setOpen(true); return; }
              const n = hits.length;
              if (!n) return;
              setActive((a) => (e.key === "ArrowDown" ? (a + 1) % n : a <= 0 ? n - 1 : a - 1));
            } else if (e.key === "Enter") {
              if (!listOpen) return;
              e.preventDefault();
              go(hits[active >= 0 && active < hits.length ? active : 0]);
            } else if (e.key === "Escape") {
              // first Escape closes the list, a second one clears the box
              if (panelOpen) { setOpen(false); setActive(-1); }
              else setQ("");
            }
          }}
          placeholder="Borrower, sponsor, BDC…"
          className={`bg-transparent outline-none text-gray-200 placeholder:text-ink-4 ${
            // 16px in the mobile menu so iOS does not zoom the page on focus
            menu ? "text-base w-full" : "text-sm w-40 lg:w-48"
          }`}
        />
      </div>

      <div role="status" className="sr-only">{announcement}</div>

      {/* A mouse-down inside the panel keeps focus in the input, so a click on
          a result is not lost to the blur that closes the panel. */}
      <div
        hidden={!panelOpen}
        onMouseDown={(e) => e.preventDefault()}
        className={`rounded-lg border shadow-xl overflow-hidden ${
          menu ? "mt-1.5 w-full" : "absolute right-0 mt-1.5 w-80 z-50"
        }`}
        style={{ background: "#15151f", borderColor: "#2d2d50" }}
      >
        <ul id={listId} role="listbox" aria-label="Search results" hidden={!listOpen}>
          {hits.map((h, i) => (
            <li
              key={h.href}
              id={optionId(i)}
              role="option"
              aria-selected={i === active}
              onMouseMove={() => { if (i !== active) setActive(i); }}
              style={{ background: i === active ? "rgba(99,102,241,0.14)" : undefined }}
            >
              <Link
                href={h.href}
                prefetch={false}
                tabIndex={-1}
                onClick={done}
                className={`px-3 text-sm flex items-center justify-between gap-2 ${menu ? "py-2.5" : "py-2"}`}
              >
                <span className="text-gray-200 truncate">{h.label}</span>
                <span className="text-xs whitespace-nowrap" style={{ color: "#8b8ba8" }}>{h.sub}</span>
              </Link>
            </li>
          ))}
        </ul>

        {panelOpen && !listOpen && (
          <div className="px-3 py-2.5 text-sm" style={{ color: "#9ca3af" }}>
            {status === "error" ? (
              <>
                Search could not load.{" "}
                <Link href="/borrowers" onClick={done} className={linkClass}>Browse the borrower index</Link>
              </>
            ) : !index ? (
              "Loading…"
            ) : (
              <>
                <div className="text-gray-200">No matches for &ldquo;{q.trim()}&rdquo;.</div>
                <div className="text-xs mt-1" style={{ color: "#8b8ba8" }}>
                  Search looks up the names of {counts.bdc} BDCs, {counts.sponsor} sponsors and the{" "}
                  {counts.borrower.toLocaleString()}{" "}borrowers that have a page.
                </div>
                <div className="text-xs mt-2 flex gap-3">
                  <Link href="/borrowers" onClick={done} className={linkClass}>Borrower index</Link>
                  <Link href="/sponsors" onClick={done} className={linkClass}>Sponsors</Link>
                  <Link href="/bdcs" onClick={done} className={linkClass}>BDCs</Link>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
