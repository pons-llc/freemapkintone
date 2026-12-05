# kintoneで地図表示 Free版

kintone のレコードを地図に表示する無料のプラグインです（MITライセンス）。

- 一覧画面：表示中のページのレコードをピンで表示。ピンにマウスを重ねるとフィールドの値を表示、クリックでレコードを開く
- 詳細画面：レコードの位置にピンを表示
- 追加・編集画面：地図をクリックすると緯度・経度を入力（初期位置は現在地。取得できなければ設定の初期位置）
- 背景地図：国土地理院 淡色地図
- PC・モバイル対応

製品ページ：https://www.pons-llc.com/kintone-plugins/map-display/free/

## インストール

1. `kintone-map-free-v*.zip` を kintone の［kintoneシステム管理］→［プラグイン］から読み込む
2. 使うアプリの［設定］→［プラグイン］で追加し、設定画面で緯度・経度のフィールドとスペースの要素IDを指定する
3. ［アプリを更新］

緯度・経度に数値フィールドを使う場合は、アプリの［高度な設定］→［数値と計算の精度］の小数部の桁数を 6 以上にしてください（初期値の 4 だと約11m単位に丸められます）。設定画面で自動チェックできます。

## ソースからパッケージを作る

```bash
./pack.sh   # 初回は秘密鍵 free.private.ppk を生成（= 新しいプラグインID）
```

[cli-kintone](https://github.com/kintone/cli-kintone) と openssl が必要です。自分で作った秘密鍵でパッケージすると、配布版とは別のプラグインIDになります。

## 構成

- `src/js/map.js` 一覧・詳細・追加・編集画面の地図（PC・モバイル共通）
- `src/js/cat.js` 一覧の地図の右下にいる猫（使い方のヘルプと、有料版の案内）
- `src/js/config.js` / `src/html/config.html` 設定画面
- `src/js/leaflet.js` / `src/css/leaflet.css` 地図ライブラリ [Leaflet](https://leafletjs.com/) 1.9.4（BSD-2-Clause）。プラグインに同梱しているので CDN には通信しない。leaflet.js は配布物そのまま、leaflet.css は画像の参照を data URI に置き換え、先頭に Leaflet のライセンス文を入れている
- `src/js/leaflet-icons.js` Leaflet の標準ピンの画像を data URI で指定（leaflet.js の直後に読み込む）

## ライセンス

MIT License © 2026 合同会社Pons (Pons.LLC)

同梱している Leaflet 1.9.4 は BSD 2-Clause License（© 2010-2023 Volodymyr Agafonkin, © 2010-2011 CloudMade）です。ライセンス文は `src/css/leaflet.css` の先頭にあります。
