import { SkeletonBlock, SkeletonHeader, SkeletonTable } from "@/components/Skeleton";

export default function TvAlertsLoading() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonBlock className="h-10 w-72" />
      <SkeletonTable rows={6} />
    </>
  );
}
