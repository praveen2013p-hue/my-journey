import { SkeletonBlock, SkeletonHeader } from "@/components/Skeleton";

export default function SettingsLoading() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonBlock className="h-14" />
      <SkeletonBlock className="h-44" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SkeletonBlock className="h-24" />
        <SkeletonBlock className="h-24" />
        <SkeletonBlock className="h-24" />
        <SkeletonBlock className="h-24" />
      </div>
    </>
  );
}
