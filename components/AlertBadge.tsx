import { AlertTriangle, AlertCircle, Info, CheckCircle } from "lucide-react";

type Severity = "Critical" | "High" | "Medium" | "Low" | "Unknown";

const config: Record<Severity, { color: string; bg: string; border: string; icon: typeof AlertTriangle }> = {
  // red-400 text: red-500 measures 4.29:1 on this tint, under the 4.5:1 floor
  Critical: { color: "#f87171", bg: "#450a0a", border: "#7f1d1d", icon: AlertTriangle },
  High: { color: "#f97316", bg: "#431407", border: "#7c2d12", icon: AlertCircle },
  Medium: { color: "#eab308", bg: "#422006", border: "#713f12", icon: Info },
  Low: { color: "#22c55e", bg: "#052e16", border: "#14532d", icon: CheckCircle },
  Unknown: { color: "#94a3b8", bg: "#1e293b", border: "#475569", icon: Info },
};

interface AlertBadgeProps {
  severity: Severity;
  label?: boolean;
  /** The level rests on a catalog estimate, not a filing: dashed border and "est." after the label. */
  estimate?: boolean;
}

export default function AlertBadge({ severity, label = false, estimate = false }: AlertBadgeProps) {
  const c = config[severity];
  const Icon = c.icon;
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium border whitespace-nowrap"
      style={{
        color: c.color,
        background: estimate ? "transparent" : c.bg,
        borderColor: estimate ? `${c.color}99` : c.border,
        borderStyle: estimate ? "dashed" : "solid",
      }}
    >
      <Icon size={11} aria-hidden="true" />
      {label !== false && severity}
      {estimate && <span style={{ fontWeight: 400 }}>est.</span>}
    </span>
  );
}

export { type Severity };
