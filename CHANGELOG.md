# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [3.3.0] - 2027-01-01

### Changed

- When the Studio focuses a link field itself, the link focuses what the editor picks with: the
  URL input, which opens the picker, or the Replace button of a link to a document. Before, the
  label got focus. This is what happens when an array item with a link opens in its dialog, or
  when a parent such as `sanity-plugin-sortable-tree`'s `focusField` points at the link.
- The reference card takes the Studio's focus and presence (`elementProps`) on its Replace button.

## [3.2.0] - 2026-12-20

### Added

- `localization` option, for sites with one document per language (sanity-plugin-markets,
  document-internationalization). It takes the object `marketsLocalization(config)` returns.
  - Document folders and search list only the default language's documents (and untranslated
    types), since links point at them. Search across all folders applies this filter too,
    though it still doesn't apply folders' own `filter`s.
  - In a translated document, a link card shows the linked page and section in that document's
    language and opens that version. The stored reference doesn't change.
  - Picking or pasting a link fills the label with the title in the document's language.
  - A pasted URL under another language's prefix (`/fr/pages/a-propos#equipe`) links to the
    default language's page and the same section.
- `LinkPickerLocalization` type.

## [3.1.0] - 2026-12-18

### Changed

- A URL field set to an external preset route drops `https://` and `www.` while it isn't being
  edited: `route('Help center', 'https://www.example.com/help')` shows as
  `Help center  example.com/help`.
  Clicking it shows the full URL to edit, as before.
- The `sanity` peer dependency is `^7.0.0-0`, the range Sanity recommends for Studio v7 plugins: it
  also accepts v7 prereleases. Stable releases match as before.
- The Studio entry imports `@sanity/ui/styles.css`, which `@sanity/ui` 4 ships as a plain
  stylesheet. Studio already loads the same shared copy, so nothing changes on screen.
  `sideEffects` now lists `./dist/index.js`; `/anchors` and `/resolve` stay side-effect free.
- Development: `@sanity/plugin-kit` 12, `@sanity/pkg-utils` 14, `oxfmt` 0.82 and `oxlint` 1.97.
  Working on the plugin needs Node.js 24.11 or later.

## [3.0.0] - 2026-12-08

### Changed

- **Requires Sanity Studio v7.** The `sanity` peer dependency is now `^7.0.0`; 2.x supported
  `^6.10.0`. Stay on 2.x for Studio v6.
- React and React DOM `^19.3.1` (the versions Studio v7 needs). `react-dom` is now listed as an
  optional peer dependency next to `react`.
- Node.js 22.21 or later (`engines.node: ">=22.21"`), matching Studio v7.
- No changes to the plugin's API, the `link` and `anchor` schema types, stored values or queries.
  `@sanity/ui` and `@sanity/icons` keep their ranges.

## [2.6.0] - 2026-12-04

### Added

- Documents with sections show their count in the link picker. Clicking it lists the sections;
  picking one links to the document with that section as its anchor. Documents without sections
  yet show `#`. Typing there searches the sections, or adds what you typed as a custom anchor on
  that document (`Use "#team"`, also picked by Enter).
- A bare `#fragment` typed into a link offers `Use "#team" on this page`.
- `documents(title, type, {path, slug})` and `linkPicker(routes, {origins})`: a pasted or typed
  URL on your site that matches a document route's `path` (for example `/pages/:slug`) is stored
  as a reference to that document, with its `#fragment` as the section anchor (or a custom one).
  Other URLs on `origins` are stored as paths; URLs with a query string stay URLs.
- Cut-off link cards show their full text in a Studio tooltip.

### Changed

- A link's anchor shows in its document's card (`Page › Section #slug` or `Page › #fragment`)
  instead of a separate field. Replacing the document replaces the anchor too. The anchor field
  only shows on its own for a link with an anchor but no document, or with a warning (a section
  on another page).
- Picking a route or document only fills the label when it's empty, or still the title of what
  the link pointed to before. A label you typed is kept; it used to be replaced.

## [2.5.1] - 2026-11-30

### Changed

- Label and URL stack into rows when the link field is narrower than 32rem, with Studio's usual
  spacing between them.

## [2.5.0] - 2026-11-24

### Added

- `resolveLinkHref(link, {resolveReference})` in a new `sanity-plugin-link-picker/resolve` entry
  point, which imports nothing: turns a queried link into an `href`, with the anchor's
  `#fragment` (replacing one in the URL), and refuses unsupported schemes like `javascript:`. A
  document link whose reference can't be resolved returns `null` rather than a bare fragment.
  `getAnchorFragment(anchor)` returns just the fragment.
- Sections can pin their anchor slug with a `slug` field, used by `syncSectionAnchors` and
  `getSectionAnchors` instead of one generated from the heading, so `#team` survives a heading
  change. Own slugs are reserved before generated ones; read another field with `getSlug`.
- Validation warnings (they don't block publishing) for links that can't work: a deleted or
  unpublished linked document, a section removed from its page, a section that isn't on the page
  the link goes to, and a section picked for a link to a URL.
- Inside a link to a URL, or to a document type without sections, the anchor picker no longer
  lists other pages' sections: it says why and offers the typed text as a custom fragment.
- A linked page without sections yet says that sections can be picked once the page is published.
- Browser smoke tests (`npm run test:e2e`, Playwright) run the dev Studio against a mocked
  Content Lake in CI.

### Changed

- Validation messages are translatable through the plugin's locale bundle (`validation.*` keys),
  falling back to English outside the Studio.

### Fixed

- A link to a deleted document shows "Document not found" instead of loading forever, and a
  missing section's "Section not found" is no longer clipped.
- `react` and `sanity` are optional peer dependencies. The `anchors` and `resolve` entry points
  import neither, so a Sanity Function that installs the plugin for `syncSectionAnchors` no longer
  pulls in the Studio. `sanity blueprints deploy` runs `npm install` for each Function and refused
  the bundle ("Native modules detected") when npm installed `sanity` and its native build tools.
  Studios install both anyway.

## [2.4.0] - 2026-11-23

### Added

- Valid email and phone links show as a card outside editing, like preset routes:
  `[envelope] hello@example.com Email`, `[phone] +15555550123 Phone`. Clicking it edits the link;
  a preset route with the same URL still wins.

### Changed

- Link icons render at Studio's native size and alignment: `@sanity/icons` (and any component
  icon) are passed straight to previews instead of through a fixed-size wrapper. Emoji and element
  icons are wrapped to match.
- The URL text input no longer shows a link-type icon while typing; icons stay on cards and picker
  options.
- `defineLinkMenu()` no longer warns about route paths that are full URLs or `mailto:`/`tel:`
  links, only about other paths that don't start with `/`.

## [2.3.0] - 2026-11-23

### Added

- A link URL that exactly matches a preset route (`route('Home', '/')`) shows as that route
  outside editing: a card with the route's icon, title and path, like a selected reference.
  Clicking it brings back the text input, focused, with the picker open; the pencil clears the URL
  and opens the picker. Other URLs keep the text input.

### Fixed

- A selected section with a long page or section title no longer wraps out of the field. It stays
  on one line, `[page icon] Page › Section #slug`; when space runs out, the page shrinks first
  (down to "…"), then the slug, and the section last.

## [2.2.1] - 2026-11-23

### Changed

- `anchor` fields render without their own fieldset: the input sits flush with sibling fields and
  carries the anchor field's title and description.
- Sections in the anchor picker look like they do in their page's sections list: each section's
  own preview title and media (or its type's icon), with `#slug` as the subtitle, in the two-line
  layout. Section types declared inline in the sections array are resolved through the page's
  schema.
- A selected section shows its section's icon and title in the compact row (`Section #slug`, or
  `Page › Section #slug` outside a link to that page).

## [2.2.0] - 2026-11-23

Section anchors, opt-in. A drop-in upgrade: without `anchors`, the schema and stored values are
unchanged. See [MIGRATION.md](./MIGRATION.md#upgrading-from-21-to-22).

### Added

- Section anchors, enabled with `linkPicker(routes, {anchors: {documentTypes}})`:
  - an `anchor` field type, `{url, reference}`, with a picker that browses documents with sections
    and their sections, searches all sections, and accepts a custom `#fragment`;
  - an `anchor` field on `link`;
  - a read-only `sectionAnchor` document type;
  - `sanity-plugin-link-picker/anchors`, with `syncSectionAnchors` for a Sanity Function that keeps
    `sectionAnchor` documents in sync with each document's `sections`, and `getSectionAnchors` for
    rendering matching section ids on the frontend.
- A selected section shows as a breadcrumb (`Page › Section #slug`), or as `Section #slug` inside
  a link to the same page.
- Inside a link that points at a document, the anchor picker lists only that document's sections;
  changing the link's target clears a section anchor (custom fragments are kept).
- Clicking a selected section opens its page at that section (`anchors.field`, default `sections`).

## [2.1.0] - 2026-11-17

Requires Sanity Studio `^6.10.0` and React `^19.2`. Coming from 2.0.0, see
[MIGRATION.md](./MIGRATION.md#upgrading-from-20-to-21): no config or schema changes are needed, but
check for links saved with draft ids.

### Changed

- Peer dependencies: `sanity` `^6.10.0` (was `^6`) and `react` `^19.2` (was `^18 || ^19`). Sanity
  6.10.0 is the first release on `@sanity/ui` 4, so 2.0.0 never worked correctly on 6.0–6.9, and
  Sanity 6 requires React 19.2.
- `@sanity/ui` and `@sanity/icons` are dependencies (were peer dependencies) with ranges matching what
  Sanity ships, as Sanity's plugin tooling requires, so npm shares the Studio's copy.
- Document search uses public GROQ (`text::query`) in the Studio's current perspective instead of
  Studio-internal search APIs. Results are ranked slightly differently from Studio's global search.
- Document folders the link schema can't reference (field-level routes for types not passed to
  `linkPicker()`) are hidden, with a development warning, instead of writing an invalid reference.
- Protocol-relative URLs (`//example.com`) are stored as `https://example.com` and treated as
  external; values containing backslashes are rejected.
- The plugin is named `sanity-plugin-link-picker` (was `link-picker`).
- Link type icons in the URL input and picker come from `@sanity/icons` (Link, EarthGlobe,
  Envelope, MobileDevice); the `lucide-react` dependency is removed.
- The URL clear button always shows a close icon (it showed a pencil for valid links).
- "No results" is plain text instead of a clickable row.
- Fields added with `options.fields` are spaced like other Studio fields.
- The default `link` preview shows the URL as subtitle, or as title when there's no label.

### Added

- `linkPicker()` accepts the result of `defineLinkMenu()`.
- `options.routes` on `type: 'link'` fields is typed (autocomplete and typo checking) through
  `IntrinsicDefinitions`; new `LinkDefinition` type.
- `en-US` locale bundle for all UI strings (`linkPickerLocaleNamespace`,
  `linkPickerUsEnglishLocaleBundle`, `LinkPickerLocaleResourceKeys`).
- Keyboard navigation in the picker: <kbd>↓</kbd>/<kbd>↑</kbd> move a highlight, <kbd>Enter</kbd>
  selects or opens a folder (ARIA combobox/listbox pattern).
- <kbd>Esc</kbd> and leaving the input close the picker; `aria-expanded`/`aria-controls` on the
  input; result counts announced to screen readers; accessible name on the "Replace reference"
  button.
- `LinkIconInput` is exported.

### Fixed

- Selecting a document that has a draft or release version stored that version's id
  (`drafts.…`/`versions.…`) as `_ref`; it now stores the published id.
- Fields added with `options.fields` were never rendered in the form.
- Selecting an item replaced the whole link object, wiping custom fields, adding a stray `_key` to
  non-array links and clearing the label for typed URLs. Selections now patch only `label`, `url`
  and `reference`.
- Read-only link fields could still be changed through the picker, clear and replace buttons.
- The URL input didn't report focus to Studio, so presence and focus tracking didn't work.
- Clearing the URL stored `null` instead of removing the field.
- Reference previews crashed outside the Structure and Presentation tools ("Pane is missing router
  context"), and missed documents that only exist in a content release.

## [2.0.0] - 2026-11-16

Requires Sanity Studio 6. See [MIGRATION.md](./MIGRATION.md#upgrading-from-1x-to-2x).

### Changed

- Studio UI moved to `@sanity/ui` 4 and `@sanity/icons` 5 (as peer dependencies).
- Peer dependency `sanity` is `^6` (was `^5 || ^6`).

## [1.1.1]

- Refined document search.

## [1.1.0]

- Renamed to `sanity-plugin-link-picker`; `linkPicker(routes, options)` API with `route`, `group` and
  `documents` helpers. See [MIGRATION.md](./MIGRATION.md#migrating-from-sanity-plugin-link-to-11).

[Unreleased]: https://github.com/dennisregalado/sanity-plugin-link-picker/compare/v3.3.0...HEAD
[3.3.0]: https://github.com/dennisregalado/sanity-plugin-link-picker/compare/v3.2.0...v3.3.0
[3.2.0]: https://github.com/dennisregalado/sanity-plugin-link-picker/compare/v3.1.0...v3.2.0
[3.1.0]: https://github.com/dennisregalado/sanity-plugin-link-picker/compare/v3.0.0...v3.1.0
[3.0.0]: https://github.com/dennisregalado/sanity-plugin-link-picker/compare/v2.6.0...v3.0.0
[2.6.0]: https://github.com/dennisregalado/sanity-plugin-link-picker/compare/v2.5.1...v2.6.0
[2.5.1]: https://github.com/dennisregalado/sanity-plugin-link-picker/compare/v2.5.0...v2.5.1
[2.5.0]: https://github.com/dennisregalado/sanity-plugin-link-picker/compare/v2.4.0...v2.5.0
[2.4.0]: https://github.com/dennisregalado/sanity-plugin-link-picker/compare/v2.3.0...v2.4.0
[2.3.0]: https://github.com/dennisregalado/sanity-plugin-link-picker/compare/v2.2.1...v2.3.0
[2.2.1]: https://github.com/dennisregalado/sanity-plugin-link-picker/compare/v2.2.0...v2.2.1
[2.2.0]: https://github.com/dennisregalado/sanity-plugin-link-picker/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/dennisregalado/sanity-plugin-link-picker/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/dennisregalado/sanity-plugin-link-picker/releases/tag/v2.0.0
