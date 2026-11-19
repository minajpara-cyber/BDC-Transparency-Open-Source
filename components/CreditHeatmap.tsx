"use client";

// Wide BDC×quarter heatmap. Risk metrics (non-accrual, low marks, PIK) are
// colored on a green→yellow→red scale; magnitudes that are neither good nor
// bad (first-lien %, equity %, spread) take `scale="magnitude"`, a single-hue
// ramp. Each ticker label in the row header links to
// /bdcs/{slug}. The grid opens scrolled to the latest quarter. When `flagKey`
// is provided, individual cells become buttons that open a position-level
// drilldown dialog scoped to that (ticker, period_end, flag); the buttons
// share one Tab stop and the arrow keys move between them.
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { bdcs } from "@/data/bdcs";

// The loan list reads the whole stressed-positions extract (about 0.5 MB
// gzipped), so its code and data load on the first cell click instead of with
// the page; pages whose heatmaps have no loan list never load them. If the
// download fails, a notice replaces the dialog instead of the page erroring.
const LoanDetailsModal = dynamic(
  () => import("./LoanDetailsModal").catch(() => ({ default: LoanListUnavailable })),
  { ssr: false, loading: () => <LoanListNotice>Loading the loan list…</LoanListNotice> },
);

function LoanListNotice({ children, onClose }: { children: ReactNode; onClose?: () => void }) {
  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] rounded-lg border px-4 py-2.5 text-xs flex items-center gap-3"
      style={{ background: "#111118", borderColor: "#2d2d50", color: "#d1d5db" }}
    >
      {children}
      {onClose && (
        <button type="button" onClick={onClose} className="underline" style={{ color: "#a5b4fc" }}>
          Close
        </button>
      )}
    </div>
  );
}

function LoanListUnavailable({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return <LoanListNotice onClose={onClose}>The loan list could not be loaded. Reload the page to try again.</LoanListNotice>;
}

// rows that have a /bdcs/<slug> page
const BDC_PAGES = new Set(bdcs.map((b) => b.slug));
import CsvDownloadButton from "./CsvDownloadButton";

interface Cell {
  value: number | null;  // null = missing (no filing that quarter)
  reliable?: boolean;     // if false, cell is muted/striped
  estimate?: boolean;     // if true, the value is an estimate: hatched, "(estimate)" in the tooltip
  note?: string;          // optional tooltip text, e.g. why a value is not shown
}

// Diagonal hatching laid over the color scale marks estimated cells.
const ESTIMATE_HATCH = "repeating-linear-gradient(135deg, rgba(255,255,255,0.18) 0 2px, transparent 2px 6px)";

// Ink of the "—" in a cell with no figure (unknown, never zero); the legend uses it too.
const UNKNOWN_INK = "var(--ink-4)";

// A partial-coverage cell dims its colour, not its text: this layer darkens
// the scale colour under it, and the number stays full-contrast italic ink.
const PARTIAL_DIM = "linear-gradient(rgba(10,10,15,0.5), rgba(10,10,15,0.5))";

/** CSS background of a cell: estimate hatching and partial dimming over the scale colour. */
function cellBackground(color: string, estimate: boolean, partial: boolean): string {
  return [estimate ? ESTIMATE_HATCH : null, partial ? PARTIAL_DIM : null, color].filter(Boolean).join(", ");
}

type FlagKey = "f_na" | "f_below_95" | "f_below_90" | "f_below_80" | "f_pik";

interface Props {
  title: string;
  description?: string;
  // ordered list of period_end strings forming the column axis
  periods: string[];
  // ordered list of tickers forming the row axis
  tickers: string[];
  // value lookup: cellMap.get(`${ticker}|${period_end}`)
  cellMap: Map<string, Cell>;
  // color thresholds: [green, yellow, red] on the risk scale; the ramp's
  // three stops on the magnitude scale
  thresholds: [number, number, number];
  // "risk" (default): green→yellow→red, higher is worse. "magnitude": one
  // hue, darker = lower and lighter = higher, with no good or bad reading.
  scale?: "risk" | "magnitude";
  unit?: string; // e.g., "%"
  // Optional: when set, cells become clickable buttons that open a modal
  // showing the position-level rows in our stressed_positions extract for
  // (ticker, period_end) filtered to this flag.
  flagKey?: FlagKey;
  metricLabel?: string;
  // CSV download filename (slugified). Omit to hide the download button.
  csvFilename?: string;
}

// Single-hue (blue) ramp for neutral magnitudes, anchored at 0 and the three
// thresholds: dark near zero, lighter as the value grows. Opaque, so a cell
// reads the same on any surface, and each cell's text picks the ink with the
// higher contrast.
const MAGNITUDE_STOPS: [number, number, number][] = [
  [0x15, 0x22, 0x38],
  [0x18, 0x4f, 0x95],
  [0x2a, 0x78, 0xd6],
  [0x6d, 0xa7, 0xec],
];

function magnitudeRgb(v: number, t: [number, number, number]): [number, number, number] {
  const bounds = [0, ...t];
  if (v <= bounds[0]) return MAGNITUDE_STOPS[0];
  for (let i = 1; i < bounds.length; i++) {
    if (v <= bounds[i]) {
      const f = (v - bounds[i - 1]) / Math.max(bounds[i] - bounds[i - 1], 0.0001);
      const a = MAGNITUDE_STOPS[i - 1];
      const b = MAGNITUDE_STOPS[i];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    }
  }
  return MAGNITUDE_STOPS[MAGNITUDE_STOPS.length - 1];
}

function magnitudeColor(v: number | null, t: [number, number, number]): string {
  if (v === null || v === undefined) return "transparent";
  const [r, g, b] = magnitudeRgb(v, t);
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

/** Black or white text, whichever contrasts more with the magnitude cell. */
function magnitudeInk(v: number, t: [number, number, number]): string {
  const lin = (c: number) => {
    const x = c / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = magnitudeRgb(v, t);
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.179 ? "#000000" : "#ffffff";
}

function cellColor(v: number | null, t: [number, number, number]): string {
  if (v === null || v === undefined) return "transparent";
  const [g, y, r] = t;
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  let red = 0, green = 0, blue = 0, alpha = 0;
  if (v <= g) {
    const t01 = clamp(v / Math.max(g, 0.0001));
    red = 30 + (34 - 30) * t01;
    green = 30 + (197 - 30) * t01;
    blue = 40 + (94 - 40) * t01;
    alpha = 0.1 + 0.25 * t01;
  } else if (v <= y) {
    const t01 = clamp((v - g) / (y - g));
    red = 34 + (234 - 34) * t01;
    green = 197 + (179 - 197) * t01;
    blue = 94 + (8 - 94) * t01;
    alpha = 0.35 + 0.15 * t01;
  } else if (v <= r) {
    const t01 = clamp((v - y) / (r - y));
    red = 234 + (239 - 234) * t01;
    green = 179 + (68 - 179) * t01;
    blue = 8 + (68 - 8) * t01;
    alpha = 0.5 + 0.2 * t01;
  } else {
    red = 239;
    green = 68;
    blue = 68;
    alpha = 0.85;
  }
  return `rgba(${Math.round(red)},${Math.round(green)},${Math.round(blue)},${alpha.toFixed(2)})`;
}

export default function CreditHeatmap({
  title,
  description,
  periods,
  tickers,
  cellMap,
  thresholds,
  scale = "risk",
  unit = "%",
  flagKey,
  metricLabel,
  csvFilename,
}: Props) {
  const [modal, setModal] = useState<{ ticker: string; period_end: string } | null>(null);
  // Mount the (lazily loaded) dialog from the first click on, so it is only
  // downloaded once a reader asks for a loan list.
  const [modalUsed, setModalUsed] = useState(false);
  // The cell button that holds the grid's single Tab stop ("row:col"), and the
  // one that opened the dialog, which gets focus back when it closes.
  const [focusCell, setFocusCell] = useState<string | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const clickable = !!flagKey;
  const magnitude = scale === "magnitude";
  const colorFor = (v: number | null) => (magnitude ? magnitudeColor(v, thresholds) : cellColor(v, thresholds));
  const isBps = unit.toLowerCase().includes("bps");
  // A partial cell sits on a dimmed colour, so it always takes the light ink.
  const inkFor = (v: number, reliable: boolean) =>
    !reliable ? "#fafafa" : magnitude ? magnitudeInk(v, thresholds) : "#fafafa";

  // Open on the latest quarter: the columns run oldest to newest, so the
  // scroll box is right-to-left (the table inside stays left-to-right) and
  // starts at its right end before any script runs. This effect puts the
  // reader back there only when the column axis changes, so switching the
  // metric on a page keeps their place.
  const nPeriods = periods.length;
  const lastPeriod = periods[nPeriods - 1];
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || nPeriods === 0 || !lastPeriod) return;
    el.scrollLeft = el.scrollWidth;
  }, [nPeriods, lastPeriod]);

  // A cell opens the loan list when the heatmap has a flag, the value is
  // known and the quarter is not partial coverage.
  const canOpen = (ri: number, ci: number) => {
    if (!clickable) return false;
    const cell = cellMap.get(`${tickers[ri]}|${periods[ci]}`);
    return (cell?.value ?? null) !== null && (cell?.reliable ?? true);
  };
  // First openable cell from (ri, ci) stepping by (dr, dc), excluding the start.
  const scan = (ri: number, ci: number, dr: number, dc: number): string | null => {
    for (let r = ri + dr, c = ci + dc; r >= 0 && r < tickers.length && c >= -1 && c <= nPeriods; r += dr, c += dc) {
      if (c >= 0 && c < nPeriods && canOpen(r, c)) return `${r}:${c}`;
    }
    return null;
  };
  // The Tab stop: the last cell the reader moved to, else the top openable
  // cell of the latest column that has one, so tabbing in starts at the
  // newest quarter instead of jumping back to the oldest.
  let tabStop: string | null = null;
  if (clickable) {
    const [fr, fc] = (focusCell ?? "").split(":").map(Number);
    if (focusCell && canOpen(fr, fc)) tabStop = focusCell;
    for (let c = nPeriods - 1; tabStop === null && c >= 0; c--) tabStop = scan(-1, c, 1, 0);
  }
  const onCellKeyDown = (e: KeyboardEvent<HTMLButtonElement>, ri: number, ci: number) => {
    const moves: Record<string, () => string | null> = {
      ArrowRight: () => scan(ri, ci, 0, 1),
      ArrowLeft: () => scan(ri, ci, 0, -1),
      ArrowDown: () => scan(ri, ci, 1, 0),
      ArrowUp: () => scan(ri, ci, -1, 0),
      Home: () => scan(ri, -1, 0, 1),
      End: () => scan(ri, nPeriods, 0, -1),
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    const target = move();
    if (!target) return;
    const btn = scrollRef.current?.querySelector<HTMLButtonElement>(`[data-cell="${target}"]`);
    if (!btn) return;
    btn.focus({ preventScroll: true });
    btn.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  // Legend entries only for encodings this grid shows.
  let hasPartial = false;
  let hasUnknown = false;
  for (const t of tickers) {
    for (const p of periods) {
      const cell = cellMap.get(`${t}|${p}`);
      if ((cell?.value ?? null) === null) hasUnknown = true;
      else if (cell?.reliable === false) hasPartial = true;
    }
  }
  const sampleValue = thresholds[0] / 2;

  // Flatten the cell map into a tall (ticker, period, value) CSV; a basis
  // column is added when any cell is an estimate.
  const hasEstimates = Array.from(cellMap.values()).some((c) => c.estimate && c.value !== null);
  const csvRows = tickers.flatMap((ticker) =>
    periods.map((p) => {
      const cell = cellMap.get(`${ticker}|${p}`);
      const v = cell?.value ?? null;
      return hasEstimates ? [ticker, p, v, v === null ? null : cell?.estimate ? "estimate" : "reported"] : [ticker, p, v];
    }),
  );

  return (
    <div
      className="rounded-xl border overflow-hidden"
      style={{ background: "#111118", borderColor: "#1e1e2e" }}
    >
      <div className="px-5 py-4 border-b flex items-start justify-between gap-3" style={{ borderColor: "#1e1e2e" }}>
        <div className="flex-1">
          <h3 className="font-semibold text-white text-sm">{title}</h3>
          {description && (
            <p className="text-xs mt-1" style={{ color: "#8b8ba8" }}>
              {description}
              {clickable && (
                <span style={{ color: "#a5b4fc" }}>
                  {" "}Click a cell to see the underlying loans (keyboard: Tab into the grid, arrow keys to move, Enter to open).
                </span>
              )}
            </p>
          )}
        </div>
        {csvFilename && (
          <CsvDownloadButton
            filename={csvFilename}
            columns={["ticker", "period_end", `value${unit ? ` (${unit.trim()})` : ""}`, ...(hasEstimates ? ["basis"] : [])]}
            rows={csvRows}
          />
        )}
      </div>
      <div
        ref={scrollRef}
        dir="rtl"
        className="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-300"
        role="region"
        aria-label={`${title}, by BDC and quarter`}
        tabIndex={0}
      >
        {/* left-to-right inside the right-to-left scroll box; mr-auto keeps a
            narrow grid on the left */}
        <table dir="ltr" className="text-xs mr-auto" style={{ borderCollapse: "separate", borderSpacing: 0 }}>
          <thead style={{ background: "#0f0f16" }}>
            <tr>
              <th
                scope="col"
                className="px-3 py-2 text-left font-semibold sticky left-0 z-10"
                style={{
                  color: "#8b8ba8",
                  background: "#0f0f16",
                  borderBottom: "1px solid #1e1e2e",
                  borderRight: "1px solid #1e1e2e",
                  minWidth: 70,
                }}
              >
                BDC
              </th>
              {periods.map((p) => (
                <th
                  key={p}
                  scope="col"
                  className="px-2 py-2 font-mono whitespace-nowrap"
                  style={{
                    color: "#8b8ba8",
                    borderBottom: "1px solid #1e1e2e",
                    minWidth: 60,
                  }}
                >
                  {p.slice(2, 7)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tickers.map((ticker, ri) => (
              <tr key={ticker}>
                <th
                  scope="row"
                  className="px-3 py-2 text-left font-mono font-semibold sticky left-0 z-10"
                  style={{
                    background: ri % 2 === 0 ? "#111118" : "#0f0f16",
                    borderRight: "1px solid #1e1e2e",
                  }}
                >
                  {BDC_PAGES.has(ticker.toLowerCase()) ? (
                    <Link
                      href={`/bdcs/${ticker.toLowerCase()}`}
                      className="hover:text-white transition-colors"
                      style={{ color: "#a5b4fc" }}
                      title={`Open ${ticker} detail`}
                    >
                      {ticker}
                    </Link>
                  ) : (
                    // the industry row (and any label with no BDC page) is plain text
                    <span style={{ color: "#d1d5db" }}>{ticker}</span>
                  )}
                </th>
                {periods.map((p, ci) => {
                  const cell = cellMap.get(`${ticker}|${p}`);
                  const v = cell?.value ?? null;
                  const reliable = cell?.reliable ?? true;
                  const estimate = !!cell?.estimate && v !== null;
                  const canClick = clickable && v !== null && reliable;
                  const cellStyle = {
                    background: cellBackground(colorFor(v), estimate, !reliable && v !== null),
                    color: v === null ? UNKNOWN_INK : inkFor(v, reliable),
                    fontStyle: reliable ? "normal" : ("italic" as const),
                  };
                  const displayText =
                    v === null
                      ? "—"
                      : isBps
                      ? Math.round(v).toString()
                      : v.toFixed(1);
                  const fullValue = v === null ? "" : `${isBps ? Math.round(v) : v.toFixed(2)}${unit}`;
                  const titleText =
                    v === null
                      ? (cell?.note ?? "no filing")
                      : `${ticker} · ${p}: ${fullValue}${estimate ? "  (estimate)" : ""}${reliable ? "" : "  (partial coverage)"}${cell?.note ? `  — ${cell.note}` : ""}${canClick ? "  — click for loan detail" : ""}`;
                  if (canClick) {
                    const id = `${ri}:${ci}`;
                    return (
                      <td key={p} className="p-0 text-center font-mono" style={cellStyle} title={titleText}
                        data-estimate={estimate || undefined}>
                        <button
                          type="button"
                          data-cell={id}
                          tabIndex={tabStop === id ? 0 : -1}
                          aria-haspopup="dialog"
                          aria-label={`${ticker}, ${p}: ${fullValue}${estimate ? " (estimate)" : ""}${cell?.note ? `, ${cell.note}` : ""}. Show the loans.`}
                          className="block w-full px-2 py-1.5 cursor-pointer scroll-ml-24 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
                          onFocus={() => setFocusCell(id)}
                          onKeyDown={(e) => onCellKeyDown(e, ri, ci)}
                          onClick={(e) => {
                            openerRef.current = e.currentTarget;
                            setModalUsed(true);
                            setModal({ ticker, period_end: p });
                          }}
                        >
                          {displayText}
                        </button>
                      </td>
                    );
                  }
                  return (
                    <td
                      key={p}
                      className="px-2 py-1.5 text-center font-mono"
                      style={cellStyle}
                      title={titleText}
                      data-estimate={estimate || undefined}
                    >
                      {displayText}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div
        className="px-5 py-3 text-xs flex items-center gap-4 flex-wrap"
        style={{ color: "var(--ink-4)", borderTop: "1px solid #1e1e2e" }}
      >
        {hasEstimates && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-4 h-3 rounded-sm" data-estimate
              style={{ background: `${ESTIMATE_HATCH}, ${colorFor(thresholds[0])}`, border: "1px solid #1e1e2e" }} />
            hatched = estimate
          </span>
        )}
        {hasPartial && (
          <span className="flex items-center gap-1.5">
            <span
              className="inline-flex items-center justify-center px-1 h-4 rounded-sm font-mono italic leading-none"
              style={{ background: cellBackground(colorFor(sampleValue), false, true), color: inkFor(sampleValue, false), border: "1px solid #1e1e2e" }}
            >
              {isBps ? Math.round(sampleValue) : sampleValue.toFixed(1)}
            </span>
            dimmed italic = partial coverage: only part of that quarter&apos;s book could be read; treat the value as indicative{clickable ? " (no loan list)" : ""}
          </span>
        )}
        {hasUnknown && (
          <span className="flex items-center gap-1.5">
            <span
              className="inline-flex items-center justify-center px-1 h-4 rounded-sm font-mono leading-none"
              style={{ color: UNKNOWN_INK, border: "1px solid #1e1e2e" }}
            >
              —
            </span>
            = no figure for that quarter (unknown, not zero)
          </span>
        )}
        <span>{magnitude ? `Scale (${unit.trim()}), lighter = higher (not better or worse):` : `Scale (${unit}):`}</span>
        {[0, thresholds[0], thresholds[1], thresholds[2]].map((bound, i, a) => {
          const next = a[i + 1];
          if (next === undefined) {
            return (
              <span key={i} className="flex items-center gap-1.5">
                <span
                  className="inline-block w-4 h-3 rounded-sm"
                  style={{ background: colorFor(bound + 1), border: "1px solid #1e1e2e" }}
                />
                ≥ {bound}
              </span>
            );
          }
          return (
            <span key={i} className="flex items-center gap-1.5">
              <span
                className="inline-block w-4 h-3 rounded-sm"
                style={{ background: colorFor((bound + next) / 2), border: "1px solid #1e1e2e" }}
              />
              {bound}–{next}
            </span>
          );
        })}
      </div>
      {clickable && modalUsed && (
        <LoanDetailsModal
          open={modal !== null}
          onClose={() => setModal(null)}
          ticker={modal?.ticker ?? null}
          period_end={modal?.period_end ?? null}
          flagKey={flagKey!}
          metricLabel={metricLabel ?? title}
          returnFocusRef={openerRef}
        />
      )}
    </div>
  );
}
