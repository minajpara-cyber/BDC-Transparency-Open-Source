import type { Metadata } from "next";
import Link from "next/link";
import SiteSearch from "@/components/SiteSearch";
import { ROUTES } from "@/lib/routes";

// Shown for any URL the site does not have, and for an unknown BDC, borrower
// or sponsor (their pages call notFound()). It offers search and the main
// pages rather than a bare "404".
export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  const pages = ROUTES.filter((r) => r.href !== "/");
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <p className="text-xs font-mono mb-2" style={{ color: "#8b8ba8" }}>404</p>
      <h1 className="text-2xl font-bold text-white mb-2">Page not found</h1>
      <p className="text-sm leading-relaxed mb-6" style={{ color: "#9ca3af" }}>
        There is no page at this address. If you were looking for a BDC, borrower or sponsor, searching for
        its name usually finds its page.
      </p>

      <div className="rounded-xl border p-5 mb-6" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <h2 className="text-sm font-semibold text-white mb-3">Find a BDC, borrower or sponsor by name</h2>
        <SiteSearch variant="menu" />
      </div>

      <div className="rounded-xl border p-5" style={{ background: "#111118", borderColor: "#1e1e2e" }}>
        <h2 className="text-sm font-semibold text-white mb-3">Or go to a page</h2>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <li>
            <Link href="/" className="hover:text-white" style={{ color: "#a5b4fc" }}>Overview (home)</Link>
          </li>
          {pages.map((r) => (
            <li key={r.href}>
              <Link href={r.href} className="hover:text-white" style={{ color: "#a5b4fc" }}>{r.title}</Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
