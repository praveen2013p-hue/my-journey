import { SkeletonBlock, SkeletonHeader, SkeletonTable } from "@/components/Skeleton";

export default function WatchlistLoading() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonBlock className="h-10 w-72" />
      <SkeletonTable rows={6} />
    </>
  );
}
