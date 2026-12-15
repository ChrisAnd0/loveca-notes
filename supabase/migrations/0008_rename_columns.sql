-- Naming cleanup, done before any app code depends on these columns.

-- "group" is a reserved word in SQL, so every raw query had to quote it. It also holds
-- series titles (e.g. ラブライブ！虹ヶ咲学園スクールアイドル同好会, the site's work_title),
-- not groups like Aqours, so `series` describes it accurately.
alter table cards rename column "group" to series;
alter index cards_group_idx rename to cards_series_idx;

-- Japanese-language columns use the project's _jp suffix, matching the code (nameJp,
-- textJp). English columns keep _en.
alter table cards rename column name_ja to name_jp;
alter table cards rename column text_ja to text_jp;
alter table expansions rename column name_ja to name_jp;
