import { stressedPositions } from "@/data/stressed_positions";
import CreditPage, { type TopStressedRow } from "./CreditPage";

// Server half of /credit: the stressed-loans table shows 25 rows of an
// 18,699-row extract, so they are picked here and only those rows reach the
// browser. The rest of the page is the client component in ./CreditPage.
export default function Page() {
  // Latest quarter present in the stressed-positions extract. Pick the top-25
  // positions by dollar markdown (cost - fv), which is the actionable view
  // for an analyst: "where is the most $$ being written down right now".
  const stressedLatestPeriod = stressedPositions
    .map((p) => p.period_end)
    .sort()
    .pop() ?? "";
  const topStressed: TopStressedRow[] = stressedPositions
    .filter((p) => p.period_end === stressedLatestPeriod)
    // loans only (the extract also lists non-accrual equity for the NA cells)
    .filter((p) => (p as typeof p & { instrument?: string }).instrument !== "equity")
    .map((p) => ({ ...p, markdown_m: p.cost_m - p.fv_m }))
    .sort((a, b) => b.markdown_m - a.markdown_m)
    .slice(0, 25);

  return <CreditPage stressedLatestPeriod={stressedLatestPeriod} topStressed={topStressed} />;
}
