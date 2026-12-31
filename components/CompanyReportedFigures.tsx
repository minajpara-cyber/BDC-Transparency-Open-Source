import type { BDCFiledFigure } from "@/data/bdc_filed_figures";
import { fmtDay } from "@/lib/pnavFormat";

const fmtFairValue = (m: number) => (m >= 1000 ? `$${(m / 1000).toFixed(2)}B` : `$${m.toFixed(1)}M`);

/** Headline figures a BDC reported itself, for a BDC whose filings we don't
 *  parse, with the page each one was copied from. */
export default function CompanyReportedFigures({ filed }: { filed: BDCFiledFigure }) {
  const items = [
    { label: "Investments at fair value", value: fmtFairValue(filed.fairValueM) },
    { label: "Non-accrual at cost", value: `${filed.naPctAtCost}%` },
    { label: "Non-accrual at fair value", value: filed.naPctAtFairValue == null ? "Not found" : `${filed.naPctAtFairValue}%` },
    { label: "Portfolio companies", value: filed.companies == null ? "Not found" : filed.companies.toLocaleString("en-US") },
  ];
  const link = "underline hover:text-white";
  return (
    <section aria-labelledby="company-reported-heading" className="rounded-xl border p-5 mt-6"
      style={{ background: "#111118", borderColor: "#1e1e2e" }} data-company-reported>
      <h2 id="company-reported-heading" className="font-semibold text-white mb-4">
        Company-reported figures · {fmtDay(filed.asOf)}
      </h2>
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
        {items.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-xs mb-1" style={{ color: "#8b8ba8" }}>{label}</dt>
            <dd className="text-lg font-semibold" style={{ color: "#d1d5db" }}>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs leading-relaxed mt-4" style={{ color: "#8b8ba8" }}>
        Non-accrual is a share of {filed.naBasis}.{filed.note ? ` ${filed.note}` : ""}{" "}Source:{" "}
        <a href={filed.source.url} target="_blank" rel="noopener noreferrer" className={link}>{filed.source.title}</a>
        {filed.source.date ? `, ${fmtDay(filed.source.date)}` : ""}.
        {filed.via?.map((v) => (
          <span key={v.url}>
            {" "}For {v.covers}:{" "}
            <a href={v.url} target="_blank" rel="noopener noreferrer" className={link}>{v.title}</a>.
          </span>
        ))}
      </p>
    </section>
  );
}
