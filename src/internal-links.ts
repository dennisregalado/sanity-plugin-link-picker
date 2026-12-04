import type {LinkDocumentFolder, LinkRouteDefinition} from './routes'

/** The default GROQ expression for a document's URL slug. */
export const DEFAULT_SLUG_EXPRESSION = 'slug.current'

/** A site path that matches a document route's `path` pattern. */
export type DocumentPathMatch = {
  documentType: string
  /** GROQ expression for the document's slug, compared with `slug` */
  slugExpression: string
  slug: string
  /** The `#fragment` without its `#`, when the path has one */
  fragment?: string
}

function normalizeOrigin(origin: string): string | null {
  try {
    return new URL(origin).origin.toLowerCase()
  } catch {
    return null
  }
}

/**
 * A link on your own site as a path: a path is returned as is, and an absolute URL on one of
 * `origins` loses its origin (`https://example.com/about#team` → `/about#team`). Anything else
 * (another site, `mailto:`, a bare `#fragment`) returns `null`.
 */
export function toSitePath(href: string, origins: readonly string[] = []): string | null {
  if (href.startsWith('/') && !href.startsWith('//')) return href
  if (!/^https?:\/\//i.test(href) || origins.length === 0) return null

  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }
  const siteOrigins = origins.map(normalizeOrigin).filter(Boolean)
  if (!siteOrigins.includes(url.origin.toLowerCase())) return null
  return `${url.pathname}${url.search}${url.hash}`
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function getPatternRegExp(pattern: string): RegExp | null {
  const parts = pattern.replace(/\/+$/, '').split(':slug')
  // Exactly one `:slug`
  if (parts.length !== 2) return null
  return new RegExp(`^${parts.map(escapeRegExp).join('([^/]+)')}/?$`)
}

function getDocumentFolders(routes: readonly LinkRouteDefinition[]): LinkDocumentFolder[] {
  return routes.flatMap((route) => {
    if (route.type === 'documents') return [route]
    if (route.type === 'group') return getDocumentFolders(route.routes)
    return []
  })
}

/**
 * The document route a site path belongs to, from the `path` patterns on `documents()` routes
 * (`/pages/:slug`). Paths with a query string are not matched: a reference can't keep it.
 */
export function matchDocumentPath(
  path: string,
  routes: readonly LinkRouteDefinition[],
): DocumentPathMatch | null {
  const hashIndex = path.indexOf('#')
  const pathname = hashIndex === -1 ? path : path.slice(0, hashIndex)
  const fragment = hashIndex === -1 ? undefined : path.slice(hashIndex + 1) || undefined
  if (pathname.includes('?')) return null

  for (const folder of getDocumentFolders(routes)) {
    if (!folder.path) continue
    const match = getPatternRegExp(folder.path)?.exec(pathname)
    const rawSlug = match?.[1]
    if (!rawSlug) continue
    let slug = rawSlug
    try {
      slug = decodeURIComponent(rawSlug)
    } catch {
      // Keep the raw slug
    }
    return {
      documentType: folder.documentType,
      slugExpression: folder.slug || DEFAULT_SLUG_EXPRESSION,
      slug,
      ...(fragment ? {fragment} : {}),
    }
  }
  return null
}
