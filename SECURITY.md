# Security Policy

## Supported versions

Only the latest `main` branch is supported.

## Reporting a vulnerability

Please do not open a public issue for security problems. Contact the repository
maintainer privately with:

- affected file/version;
- reproduction steps;
- impact and suggested fix (if known).

## Secrets

This project does not require API keys at runtime. Never commit GitHub tokens,
WebView2 credentials, or local configuration. If a token is accidentally
committed, revoke it immediately in GitHub Settings → Developer settings.

## Desktop distribution

The Windows launcher is unsigned. Windows SmartScreen may warn on first run.
Verify that the executable comes from this repository's Release page.
