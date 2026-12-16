import { HomeSkeleton } from "@/features/home/components/home-skeleton";

/**
 * Staff land here after signing in, so the skeleton shows at once instead of
 * the previous screen (or a blank one) until the figures are read.
 */
export default function Loading() {
  return (
    <main className="w-full">
      <HomeSkeleton />
    </main>
  );
}
