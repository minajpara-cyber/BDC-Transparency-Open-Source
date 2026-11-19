import type { MetadataRoute } from "next";
import { bdcs } from "@/data/bdcs";
import { borrowers } from "@/data/borrowers_index";
import { sponsors } from "@/data/sponsors_index";
import { siteMeta } from "@/data/site_meta";
import { hasBorrowerPage } from "@/lib/borrowerPages";
import { ROUTES, SITE_URL } from "@/lib/routes";

// The date the data release was exported; an older snapshot may not stamp one.
const generatedAt = (siteMeta as typeof siteMeta & { generated_at?: string }).generated_at;

/**
 * /sitemap.xml: every page that renders — the pages in lib/routes.ts, then
 * each BDC, borrower and sponsor page. Borrowers without a page (they 404)
 * and the legacy /companies links (they redirect to /borrowers) are left out.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    ...ROUTES.map((r) => r.href),
    ...bdcs.map((b) => `/bdcs/${b.slug}`),
    ...borrowers.filter((b) => hasBorrowerPage(b.slug)).map((b) => `/borrowers/${b.slug}`),
    ...sponsors.map((s) => `/sponsors/${s.sponsor_slug}`),
  ];
  return paths.map((path) => ({
    url: path === "/" ? SITE_URL : `${SITE_URL}${path}`,
    ...(generatedAt ? { lastModified: generatedAt } : {}),
  }));
}
