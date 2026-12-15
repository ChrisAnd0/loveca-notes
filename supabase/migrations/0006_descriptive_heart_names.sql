-- Descriptive names for every heart/icon value, replacing names copied from the official
-- site's icon files (heart05, icon_draw, ...). Those numbers were the site's internal
-- detail (07/08 only reflect the order icons were added), and readable values are easier
-- to work with by hand in Table Editor. The UI maps these to labels/icons either way.
--
-- Vocabulary (the scraper's mapping lives in scripts/scrape/parse.ts):
--   colors:  pink (桃), red (赤), yellow (黄), green (緑), blue (青), purple (紫), orange (橙)
--   hearts:  the colors above plus colorless (無), as keys of the `hearts` jsonb,
--            e.g. {"colorless": 7, "blue": 5}
--   bladeheart:    a color, or all (ALL icon), or colorless_double (the double-colorless
--                  icon: one icon, not two colorless hearts)
--   special_heart: draw (ドロー), score (スコア)
--
-- Card text (text_ja) keeps the site's own tokens like [heart01]: that's official text.

create temporary table heart_name_map (old text primary key, new text not null);
insert into heart_name_map (old, new) values
  ('heart0', 'colorless'),
  ('heart01', 'pink'),
  ('heart02', 'red'),
  ('heart03', 'yellow'),
  ('heart04', 'green'),
  ('heart05', 'blue'),
  ('heart06', 'purple'),
  ('heart07', 'colorless_double'),
  ('heart08', 'orange'),
  ('heart_all', 'all');

-- Rename the keys inside each hearts object. A key with no mapping is kept as-is,
-- so nothing is silently dropped.
update cards c
set hearts = (
  select jsonb_object_agg(coalesce(m.new, h.key), h.value)
  from jsonb_each(c.hearts) as h
  left join heart_name_map m on m.old = h.key
)
where c.hearts is not null;

update cards c
set bladeheart = m.new
from heart_name_map m
where c.bladeheart = m.old;

update cards
set special_heart = case special_heart
  when 'icon_draw' then 'draw'
  when 'icon_score' then 'score'
  else special_heart
end
where special_heart is not null;

drop table heart_name_map;
