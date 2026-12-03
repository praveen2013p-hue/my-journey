import { SkeletonCards, SkeletonHeader } from "@/components/Skeleton";

export default function PersonalSpaceLoading() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonCards count={3} />
    </>
  );
}
