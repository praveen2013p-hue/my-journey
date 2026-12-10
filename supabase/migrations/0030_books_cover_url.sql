-- Real book covers on the library shelves (direct ask). One optional
-- column: the https link of the cover image the user kept for a book.
-- Additive only - existing rows get null and keep their generated cloth cover.
alter table books add column if not exists cover_url text;
