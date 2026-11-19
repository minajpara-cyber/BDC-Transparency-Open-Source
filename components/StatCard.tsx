import { ReactNode } from "react";
import { AlertTriangle, AlertCircle, Info, CheckCircle } from "lucide-react";

/** Status of a value against a stated threshold. */
export type StatTone = "ok" | "watch" | "elevated" | "critical";

/** Which direction of change is good news: a rising non-accrual rate is bad, a rising coverage ratio good. */
export type StatPolarity = "up-is-good" | "up-is-bad" | "neutral";

// Same hues and icons as AlertBadge, so a tone and a badge of the same level match.
const TONE: Record<StatTone, { color: string; icon: typeof AlertTriangle }> = {
  ok: { color: "#22c55e", icon: CheckCircle },
  watch: { color: "#eab308", icon: Info },
  elevated: { color: "#f97316", icon: AlertCircle },
  critical: { color: "#ef4444", icon: AlertTriangle },
};

const GOOD = "#22c55e";
const BAD = "#ef4444";
const NEUTRAL = "#8b8ba8";

interface StatCardProps {
  label: string;
  value: string;
  sub?: string;
  icon?: ReactNode;
  trend?: "up" | "down" | "neutral";
  trendLabel?: string;
  /** Colours the trend: green when the move is good news, red when bad. Neutral (grey) unless set. */
  polarity?: StatPolarity;
  /** Status of the value; shown as an icon and `toneLabel`, never colour alone. */
  tone?: StatTone;
  /** Text beside the tone icon, e.g. "High tier" or "15% or more"; the tone shows only with it. */
  toneLabel?: string;
  /** The rule behind the tone, as a tooltip. */
  toneTitle?: string;
  highlight?: boolean;
  /** Accent for the icon and the highlight border. It carries no status: use `tone` for that. */
  color?: string;
}

function trendColor(trend: StatCardProps["trend"], polarity: StatPolarity): string {
  if (polarity === "neutral" || (trend !== "up" && trend !== "down")) return NEUTRAL;
  return (trend === "up") === (polarity === "up-is-good") ? GOOD : BAD;
}

function trendWord(trend: StatCardProps["trend"], polarity: StatPolarity): string {
  if (polarity === "neutral" || (trend !== "up" && trend !== "down")) return "";
  return (trend === "up") === (polarity === "up-is-good") ? " (better)" : " (worse)";
}

export default function StatCard({
  label,
  value,
  sub,
  icon,
  trend,
  trendLabel,
  polarity = "neutral",
  tone,
  toneLabel,
  toneTitle,
  highlight,
  color = "#6366f1",
}: StatCardProps) {
  const toneStyle = tone && toneLabel ? TONE[tone] : null;
  const ToneIcon = toneStyle?.icon;

  return (
    <div
      className="rounded-xl p-5 border"
      style={{
        background: "#111118",
        borderColor: highlight ? color : "#1e1e2e",
        boxShadow: highlight ? `0 0 0 1px ${color}22` : undefined,
      }}
    >
      <div className="flex items-start justify-between mb-3">
        <span className="text-xs font-medium uppercase tracking-wide" style={{ color: "#8b8ba8" }}>
          {label}
        </span>
        {icon && (
          <div className="text-sm opacity-60" style={{ color }}>
            {icon}
          </div>
        )}
      </div>
      <div className="text-2xl font-bold text-white mb-1">{value}</div>
      {toneStyle && ToneIcon && (
        <div className="mb-1">
          <span
            className="inline-flex items-center gap-1 text-xs font-medium"
            style={{ color: toneStyle.color }}
            title={toneTitle}
            data-tone={tone}
          >
            <ToneIcon size={11} aria-hidden="true" />
            {toneLabel}
          </span>
        </div>
      )}
      {(sub || trendLabel) && (
        <div className="flex items-center gap-2">
          {trendLabel && (
            <span className="text-xs font-medium" style={{ color: trendColor(trend, polarity) }}>
              {trend === "up" ? "↑" : trend === "down" ? "↓" : "–"} {trendLabel}
              <span className="sr-only">{trendWord(trend, polarity)}</span>
            </span>
          )}
          {sub && (
            <span className="text-xs" style={{ color: "var(--ink-4)" }}>
              {sub}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
