import { SkeletonCards, SkeletonHeader, SkeletonTable } from "@/components/Skeleton";

export default function ProvidentFundLoading() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonCards count={4} />
      <SkeletonTable rows={8} />
    </>
  );
}
