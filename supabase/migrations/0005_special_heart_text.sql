-- special_hearts (jsonb, e.g. {"icon_draw": 1}) -> special_heart (text, e.g. 'icon_draw').
-- A card never has more than one special heart, and never a count: checked across all
-- 409 Live cards in the official catalog (2026-12-15). The site's card API also models it
-- as a single value. Plain text is simpler to filter on (where special_heart = 'icon_draw').
-- Current values: 'icon_draw' (ドロー), 'icon_score' (スコア).
alter table cards add column special_heart text;

update cards
set special_heart = (select k from jsonb_object_keys(special_hearts) as k limit 1)
where special_hearts is not null;

alter table cards drop column special_hearts;

-- bladeheart values follow the site's own icon numbering (blade_heartNN.png -> heartNN):
-- heart01-06 are the six original colors, heart07 is the double-colorless icon (無2),
-- heart08 is orange (橙). 'icon_b_all' (the ALL icon) becomes 'heart_all' so every
-- bladeheart value shares the heart* naming.
update cards set bladeheart = 'heart_all' where bladeheart = 'icon_b_all';
