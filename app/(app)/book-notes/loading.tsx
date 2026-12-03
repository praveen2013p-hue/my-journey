import { SkeletonCards, SkeletonHeader } from "@/components/Skeleton";

export default function BookNotesLoading() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonCards count={3} />
    </>
  );
}
