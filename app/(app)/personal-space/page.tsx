import "@/components/personal-space/personal-space.css";
import { PersonalSpaceTabs } from "@/components/personal-space/PersonalSpaceTabs";
import { PageHeader } from "@/components/PageHeader";
import { verifySession } from "@/lib/auth/dal";
import { getPersonalSpacePageData } from "@/lib/personal-space-data";

export default async function PersonalSpacePage() {
  const session = await verifySession();
  const data = await getPersonalSpacePageData(session.userId);

  return (
    <>
      <PageHeader
        title="Personal Space"
        subtitle="Your books, your travels, your goals - how you see things right now."
      />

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
