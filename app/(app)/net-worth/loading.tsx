import { SkeletonCards, SkeletonHeader } from "@/components/Skeleton";

export default function NetWorthLoading() {
  return (
    <>
      <SkeletonHeader />
      <div className="h-[58px] animate-pulse rounded-2xl bg-panel-alt" />
      <div className="h-[340px] animate-pulse rounded-2xl bg-panel-alt" />
      <SkeletonCards count={3} />
    </>
  );
}
