import { SkeletonBlock, SkeletonHeader } from "@/components/Skeleton";

export default function AlertRulesLoading() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonBlock className="h-10 w-72" />
      <SkeletonBlock className="h-10 w-40" />
      <SkeletonBlock className="h-24" />
    </>
  );
}
