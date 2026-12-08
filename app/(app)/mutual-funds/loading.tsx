import { SkeletonBlock, SkeletonCards, SkeletonHeader, SkeletonTable } from "@/components/Skeleton";

export default function MutualFundsLoading() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonBlock className="h-10 w-72" />
      <SkeletonCards count={5} />
      <SkeletonTable rows={6} />
    </>
  );
}
