**English** | [日本語](SECURITY.ja.md)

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
