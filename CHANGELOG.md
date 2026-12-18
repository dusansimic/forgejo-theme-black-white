# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/).
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-18

Tested with Forgejo: v15.0.14, v17.0.4

### Added

- Black & White theme in three variants: `bw-light` (white page, black text), `bw-dark` (black page, white text) and `bw-auto` (follows the system setting).
- Accent palette with fixed meanings: electric blue for links and primary buttons, green, red, violet, yellow, orange, teal, pink and more for status, labels and diffs. All neutrals are true grays.
- Syntax highlighting colors (Chroma) made from the accent palette, for light and dark mode.
- Contrast-checked colors: text pairs have at least 4.5:1 and form field borders at least 3:1. Colored buttons and labels use black text in dark mode.
- Display name "Black & White" in the theme list on Forgejo 18 and newer (`locale_next/`).
- Support for Forgejo 15 LTS and 17, with parity checks against the upstream themes.
- Local Forgejo instances for development (`mise run dev:up`, `dev:seed`) with seed data for every page type.
- QA tooling: `mise run check:contrast`, and Playwright screenshots of 19 pages in all theme variants (`mise run qa`, `mise run qa:matrix`).
- Release tarball with CSS, locale file and install notes (`mise run release`).
- GitHub Actions workflow that publishes a release with the tarball and checksum when a version tag is pushed (`mise run release:pack`, `mise run release:notes`).
