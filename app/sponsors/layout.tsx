import { routeMetadata } from "@/lib/routes";

// The page is a client component, which cannot export metadata, so its title is set here.
export const metadata = routeMetadata("/sponsors");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
