-- The idol group(s) a card belongs to: μ's, Aqours, 虹ヶ咲, Liella!, 蓮ノ空, plus the
-- rival groups (A-RISE, Saint Snow, Sunny Passion, いきづらい部！). The official site's
-- 3-level structure is series (work_title) > group (group_name) > unit (unit_name).
-- The scraper missed group_name until now.
--
-- Named idol_group, not "group": group is an SQL reserved word (why 0008 renamed the
-- old misnamed column to series). The UI labels it "Group". Note the English fandom
-- calls groups "units" and units "subunits"; the schema follows the official structure.
--
-- A list, like series: crossover cards name several, "/"-joined by the site
-- ("μ's/虹ヶ咲/Liella!"). The site uses short forms (虹ヶ咲, 蓮ノ空), as card text does.
alter table cards add column idol_group text[];
create index cards_idol_group_idx on cards using gin (idol_group);
