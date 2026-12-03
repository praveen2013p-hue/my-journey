import { AddBookModal } from "@/components/personal-space/AddBookModal";
import { AddNoteModal } from "@/components/personal-space/AddNoteModal";
import { PersonalSpaceView } from "@/components/personal-space/PersonalSpaceView";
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
        subtitle="Your books, what you're studying, your goals - how you see things right now."
        actions={
          <>
            <AddBookModal />
            <AddNoteModal books={data.books} strategyTagNames={data.strategyTagNames} />
          </>
        }
      />

      <PersonalSpaceView books={data.books} notes={data.notes} strategyTagNames={data.strategyTagNames} />
    </>
  );
}
