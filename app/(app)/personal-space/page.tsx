import "@/components/personal-space/personal-space.css";
import { PersonalSpaceTabs } from "@/components/personal-space/PersonalSpaceTabs";
import { verifySession } from "@/lib/auth/dal";
import { getPersonalSpacePageData } from "@/lib/personal-space-data";

export default async function PersonalSpacePage() {
  const session = await verifySession();
  const data = await getPersonalSpacePageData(session.userId);

  return (
    <>
      {/* The page title lives in PersonalSpaceMasthead, together with the section tabs. */}
      <PersonalSpaceTabs
        books={data.books}
        notes={data.notes}
        strategyTagNames={data.strategyTagNames}
        lifeEntriesByCategory={data.lifeEntriesByCategory}
        yearInReview={data.yearInReview}
        habits={data.habits}
        currentNetWorth={data.currentNetWorth}
      />
    </>
  );
}
