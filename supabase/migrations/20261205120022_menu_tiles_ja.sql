-- 2026-12-05 Japanese (6th chat language, owner decision). Additive only:
-- adds a "ja" entry to each tile's labels / sub_questions where none exists.
-- Other languages and any Japanese CS already typed are left untouched.

with ja(id, label, questions) as (
  values
    ('internet', 'APN・モバイル通信の設定',
      '["スマホの APN 設定のしかたは？","私のプランの設定動画はどれ？","SIM を新しいスマホに入れた"]'),
    ('connection', '電波・接続のトラブル',
      '["インターネットが使えない","通信が遅い","電波が入らない","ポケット Wi-Fi がつながらない"]'),
    ('payment', '月額料金の支払い',
      '["月額料金の支払い方法は？","支払いが遅れるとどうなる？","通信が止まった。支払いのせい？","銀行振込で払える？"]'),
    ('lost', 'SIM カード・端末の紛失や破損',
      '["SIM カードをなくした","ポケット Wi-Fi をなくした","SIM カードが壊れた","再発行の手数料はいくら？"]'),
    ('cancel', 'SIM カード・Wi-Fi プランの解約',
      '["プランの解約方法は？","解約金はかかる？","いつまでに返却が必要？"]'),
    ('return', 'SIM カード・Wi-Fi 端末の返却',
      '["郵送で返却するには？","コンビニから返却するには？","何を返送すればいい？"]'),
    ('replace', 'プランの変更・交換',
      '["SIM・端末が壊れた","プランを変更したい","交換は無料？"]'),
    ('deposit', 'デポジット返金・キャッシュバック',
      '["SIM のデポジットを返してもらうには？","デポジットはいつ返金される？","キャッシュバックはいつもらえる？","デポジットは銀行口座に返金される？"]'),
    ('plans', 'プランと申し込み条件',
      '["どんなプランがある？","申し込みに必要なものは？","通話付きのプランは？"]'),
    ('promotions', '割引・キャンペーン',
      '["SIM を2枚以上申し込むと割引はある？","紹介割引の仕組みは？","割引は組み合わせて使える？","このキャンペーンはまだ使える？"]'),
    ('holiday', 'ホリデープラン',
      '["ホリデープラン割引の申し込み方は？","対象になる条件は？","もう日本を出国した。まだ申し込める？","私のプランは対象？"]'),
    ('notices_and_important_update', 'お知らせ・重要なご案内',
      '["このお知らせはどういう意味？","未払いのお知らせが届いた。どうすればいい？","今月の料金がいつもより高いのはなぜ？","SMS や通話の追加料金がかかったのはなぜ？","登録している連絡先を変更するには？","このお知らせを受け取ったら何かする必要がある？"]'),
    ('order_status_shipping_delive', '注文状況・配送',
      '["注文はどこにある？","配送にはどのくらいかかる？","追跡番号が届いていない","注文した物が届かない","eSIM の QR コードはいつ届く？","配送先を変更できる？"]'),
    ('others', 'その他', '[]')
)
update menu_tiles t
set labels = case when t.labels ? 'ja' then t.labels else t.labels || jsonb_build_object('ja', ja.label) end,
    sub_questions = case
      when t.sub_questions ? 'ja' or ja.questions = '[]' then t.sub_questions
      else t.sub_questions || jsonb_build_object('ja', ja.questions::jsonb)
    end,
    updated_at = now()
from ja
where t.id = ja.id
  and not (t.labels ? 'ja' and (t.sub_questions ? 'ja' or ja.questions = '[]'));
