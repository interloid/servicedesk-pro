import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors the article page: breadcrumb, the article card and the side panel. */
export default function PortalArticleLoading() {
  return (
    <div className="mx-auto w-full max-w-7xl md:px-6">
      <Skeleton className="h-4 w-48" />
      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-4 rounded-xl border bg-card px-5 py-6 sm:px-8 sm:py-8">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-3 w-32" />
          <div className="space-y-2 pt-4">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/5" />
          </div>
        </div>
        <Skeleton className="h-48 rounded-xl" />
      </div>
    </div>
  );
}
