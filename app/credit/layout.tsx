import { routeMetadata } from "@/lib/routes";

// The page body is a client component (./CreditPage); the title is set here for the route.
export const metadata = routeMetadata("/credit");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
