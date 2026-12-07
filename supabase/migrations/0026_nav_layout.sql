-- Sidebar drag-and-drop customization (direct ask: "full customization
-- freedom where i can place one section into other by dragging
-- dropping"). Nullable: null means "no custom layout saved yet, compute
-- the default from the existing nav_*_label columns" - see
-- lib/nav-layout.ts's defaultNavLayout(). The 5 nav_*_label columns stay
-- as they are (still read once, to seed a user's first layout with
-- whatever they'd already renamed a section to) - this column becomes
-- authoritative once a user actually drags something or edits a section.
alter table user_settings add column nav_layout jsonb;
