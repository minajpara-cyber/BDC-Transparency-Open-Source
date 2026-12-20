import type { Metadata } from "next";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { SITE_URL, TITLE_TEMPLATE, routeFor } from "@/lib/routes";
import { siteMeta } from "@/data/site_meta";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // Each page sets its own title (lib/routes.ts); the template adds the site
  // name to it. The default is the home page's title.
  title: { default: routeFor("/").title, template: TITLE_TEMPLATE },
  // The BDC count is the release's own (scripts/79 n_bdcs, the issuers with a
  // published quarter), as on the home and about pages: it read a hand-typed
  // "19" until RWAY made 20 on 2026-12-18.
  description:
    `Position-level BDC credit data parsed from SEC filings: non-accruals, vintage default curves, maturity walls, sponsor performance, and an early-warning watchlist across ${siteMeta.n_bdcs} BDCs.`,
  keywords:
    "BDC, business development company, private credit, direct lending, non-accrual, PIK, vintage, default rates, maturity wall, Ares, Blackstone, Blue Owl, FS KKR",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        {/* First stop for the Tab key: past the header's menu, straight to the page. */}
        <a href="#main" className="skip-link">Skip to content</a>
        <Header />
        {/* The site's one <main>: pages render their content inside it. */}
        <main id="main" className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
