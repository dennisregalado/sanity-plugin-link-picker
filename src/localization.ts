/**
 * Sites in several languages, one document per language (sanity-plugin-markets,
 * document-internationalization). Links point at the default language's document; GROQ
 * resolves them to the reader's language. No React or Studio imports.
 */

import type {LinkRouteDefinition} from './routes'

/**
 * A site's languages: the `localization` option. The same shape `marketsLocalization(config)`
 * from `sanity-plugin-markets/core` returns, so one object can be passed to every plugin.
 *
 * @public
 */
export interface LinkPickerLocalization {
  /** The language served without a prefix, whose documents links point at: `'en'`. */
  defaultLanguage: string
  /** The field that holds a document's language. Defaults to `language`. */
  field?: string
  /** The path prefix of a language other than the default. Defaults to `/<language>`. */
  prefix?: (language: string) => string
  /**
   * Every language, the default included. Needed to read a pasted `/fr/…` URL: its prefix is
   * matched against each language's.
   */
  languages?: readonly {id: string; title?: string; icon?: string}[]
  /**
   * A GROQ expression that is the same for a document and its other languages' versions, and
   * is the default language document's `_id`: `coalesce(i18n.source._ref, _id)` for Markets.
   * Lets a link card in a translated document show the target in that language, and a pasted
   * URL in another language link to the default language's document.
   */
  group?: string
}

/** The `localization` option with its defaults. */
export type NormalizedLinkLocalization = {
  defaultLanguage: string
  field: string
  prefix: (language: string) => string
  languages: string[]
  group?: string
}

const FIELD_PATTERN = /^[A-Za-z_]\w*$/

/** The option, or `undefined` (with a warning) when it can't be used. */
export function normalizeLocalization(
  value: LinkPickerLocalization | undefined,
): NormalizedLinkLocalization | undefined {
  if (!value) return undefined
  if (typeof value.defaultLanguage !== 'string' || !value.defaultLanguage) {
    warn('`localization.defaultLanguage` must be a language id; `localization` is ignored')
    return undefined
  }
  const field = value.field ?? 'language'
  if (!FIELD_PATTERN.test(field)) {
    warn(`\`localization.field\` must be a top-level field name: ${field}`)
    return undefined
  }
  return {
    defaultLanguage: value.defaultLanguage,
    field,
    prefix: value.prefix ?? ((language) => `/${language}`),
    languages: (value.languages ?? []).map(({id}) => id).filter(Boolean),
    ...(value.group ? {group: value.group} : {}),
  }
}

/**
 * A GROQ filter for documents in the default language, or with no language at all (types that
 * aren't translated, such as Shopify products).
 */
export function defaultLanguageFilter(localization: NormalizedLinkLocalization): string {
  return `(!defined(${localization.field}) || ${localization.field} == ${JSON.stringify(localization.defaultLanguage)})`
}

/**
 * The routes with every document folder limited to the default language: links point at the
 * default language's documents, and the other languages follow them.
 */
export function localizeRoutes(
  routes: LinkRouteDefinition[],
  localization: NormalizedLinkLocalization | undefined,
): LinkRouteDefinition[] {
  if (!localization) return routes
  const filter = defaultLanguageFilter(localization)
  const localize = (route: LinkRouteDefinition): LinkRouteDefinition => {
    if (route.type === 'group') return {...route, routes: route.routes.map(localize)}
    if (route.type !== 'documents') return route
    return {...route, filter: route.filter ? `(${route.filter}) && ${filter}` : filter}
  }
  return routes.map(localize)
}

/** A language's prefix, normalized to `/fr`; empty for the default language. */
export function getLanguagePrefix(
  language: string | undefined,
  localization: NormalizedLinkLocalization,
): string {
  if (!language || language === localization.defaultLanguage) return ''
  const segments = localization.prefix(language).split('/').filter(Boolean)
  return segments.length ? `/${segments.join('/')}` : ''
}

/**
 * A site path split into its language and the path without the prefix: `/fr/pages/about` is
 * French `/pages/about`, and `/fr` alone the French `/`. A path with no other language's prefix
 * is the default language's, unchanged.
 */
export function splitLanguagePrefix(
  path: string,
  localization: NormalizedLinkLocalization,
): {language: string; path: string} {
  const lower = path.toLowerCase()
  for (const language of localization.languages) {
    const prefix = getLanguagePrefix(language, localization).toLowerCase()
    if (!prefix) continue
    if (lower === prefix) return {language, path: '/'}
    const rest = lower.charAt(prefix.length)
    if (lower.startsWith(prefix) && (rest === '/' || rest === '#' || rest === '?')) {
      const remainder = path.slice(prefix.length)
      return {language, path: remainder.startsWith('/') ? remainder : `/${remainder}`}
    }
  }
  return {language: localization.defaultLanguage, path}
}

function warn(message: string) {
  console.warn(`[sanity-plugin-link-picker] ${message}`)
}
