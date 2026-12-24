::kiritan{switcher}

:::kiritan{locale=en}
# Security policy

## Reporting a vulnerability

Please don't open a public issue for a vulnerability. Report it privately with [Report a vulnerability](https://github.com/betterlib/hono-feed/security/advisories/new) on the repository's Security tab. A report is easiest to act on when it says:

- which version of hono-feed and Hono you use
- what an attacker controls, such as the feed content or a request header
- what happens, and what you expected instead

## Supported versions

Fixes go into a new release of the latest minor version. Older versions don't get backports, so please update to the latest release.

## What counts as a vulnerability

hono-feed escapes the values you pass for XML, JSON and HTTP headers. A value that breaks out of its element, attribute or header is a vulnerability, and so is input that makes serving a feed far slower than its size explains.

HTML in `content` and `description` is passed on as you wrote it, so sanitizing it is up to your app. See [Security notes](README.md#security-notes) in the README.
:::
:::kiritan{locale=ja}
# セキュリティポリシー

## 脆弱性の報告

脆弱性は公開の Issue に書かず、リポジトリの Security タブにある [Report a vulnerability](https://github.com/betterlib/hono-feed/security/advisories/new) から非公開で報告してください。次の内容があると対応しやすくなります。

- 使っている hono-feed と Hono のバージョン
- 攻撃者が操作できるもの (フィードの内容、リクエストヘッダーなど)
- 実際に起きることと、本来期待する動作

## サポートするバージョン

修正は最新のマイナーバージョンの新しいリリースに入ります。古いバージョンには修正を取り込まないので、最新のリリースに更新してください。

## 脆弱性として扱うもの

hono-feed は、渡された値を XML、JSON、HTTP ヘッダーに合わせてエスケープします。値が要素、属性、ヘッダーの外に出てしまう問題は脆弱性です。入力の大きさに見合わないほどフィードの配信が遅くなる問題も、脆弱性として扱います。

`content` と `description` の HTML は書かれたまま出力するので、サニタイズはアプリ側で行ってください。詳しくは README の[セキュリティの注意点](README.ja.md#セキュリティの注意点)を参照してください。
:::
