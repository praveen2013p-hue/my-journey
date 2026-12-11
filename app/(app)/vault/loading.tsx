import { SkeletonCards, SkeletonHeader, SkeletonTable } from "@/components/Skeleton";

export default function VaultLoading() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonCards count={4} />
      <SkeletonTable rows={6} />
    </>
  );
}
