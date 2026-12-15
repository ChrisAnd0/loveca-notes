-- The parallel-override table (0004) is no longer needed. is_parallel now comes from the
-- official site's own parallel flag, which matched our rule (one base print per card
-- number stem, every other print parallel) on every Member and Live card in the catalog
-- (verified 2026-12-15). Energy is always parallel by rule in the scraper. A wrong site
-- flag on a specific card is fixed with a SITE_CORRECTIONS entry in
-- scripts/scrape/parse.ts, the same mechanism as other site data-entry errors.
drop table card_parallel_overrides;
