import { AddBookModal } from "@/components/book-notes/AddBookModal";
import { BookNotesView } from "@/components/book-notes/BookNotesView";
import { DataFreshnessStrip } from "@/components/DataFreshnessStrip";
import { PageHeader } from "@/components/PageHeader";
import { getBookNotesPageData } from "@/lib/book-notes-data";
import { verifySession } from "@/lib/auth/dal";
import { getFreshnessData } from "@/lib/freshness-data";

export default async function BookNotesPage() {
  const session = await verifySession();

  const [freshness, data] = await Promise.all([getFreshnessData(), getBookNotesPageData(session.userId)]);

  return (
    <>
      <DataFreshnessStrip {...freshness} />
      <PageHeader
        title="Book Notes"
        subtitle="Technical-analysis learnings from your reading, shared between both of you"
        actions={<AddBookModal />}
      />

      <BookNotesView books={data.books} notes={data.notes} strategyTagNames={data.strategyTagNames} />
    </>
  );
}
