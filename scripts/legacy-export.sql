-- 旧版（Supabase）のデータを、1 つの JSON にして取り出す。
--
-- 使い方：
--   1. Supabase の画面 → SQL Editor に、この文を貼って流す（読むだけで、何も書き換えない）
--   2. 結果を JSON で保存するか、1 つのセル（legacy_export）の中身をまるごと写して、legacy/supabase-export.json に置く
--      （legacy/ は git に入らない。会員のメールアドレスとお問い合わせが入っているので、ほかの場所に置かない）
--   3. dip db import-legacy legacy/supabase-export.json --dry-run   … 件数と、移すときに変わる所を見る
--      dip db import-legacy legacy/supabase-export.json             … 手元の D1 に入れる
--
-- remember_tokens（ログインの記憶）と、Supabase のログインの情報（auth.users。パスワードのハッシュなど）は取り出さない。
-- beer_style_requests（スタイルの申請）は、新しい側に入れる先がない。0 件であることを確かめるために取り出す（行があれば、取り込みが止まる）。

select json_build_object(
  'prefectures', (select json_agg(t order by t.id) from prefectures t),
  'users', (select json_agg(t order by t.created_at) from users t),
  'beer_styles', (select json_agg(t order by t.id) from beer_styles t),
  'beer_style_other_names', (select json_agg(t order by t.id) from beer_style_other_names t),
  'beer_style_relations', (select json_agg(t order by t.id) from beer_style_relations t),
  'breweries', (select json_agg(t order by t.id) from breweries t),
  'beers', (select json_agg(t order by t.id) from beers t),
  'reviews', (select json_agg(t order by t.id) from reviews t),
  'beer_favorites', (select json_agg(t order by t.id) from beer_favorites t),
  'contacts', (select json_agg(t order by t.id) from contacts t),
  'beer_style_requests', (select json_agg(t order by t.id) from beer_style_requests t)
) as legacy_export;
