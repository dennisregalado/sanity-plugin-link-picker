import {useCallback, useEffect, useState} from 'react'
import {
  type DocumentPreviewStore,
  type PerspectiveStack,
  type SchemaType,
  useClient,
  useDocumentPreviewStore,
  usePerspective,
  useSchema,
} from 'sanity'

import {SECTION_ANCHOR_TYPE} from '../anchors'
import {API_VERSION} from '../constants'
import {matchDocumentPath, toSitePath} from '../internal-links'
import {
  defaultLanguageFilter,
  type NormalizedLinkLocalization,
  splitLanguagePrefix,
} from '../localization'
import type {LinkSelection} from '../patches'
import type {LinkRouteDefinition, StaticLinkRoute} from '../routes'
import type {AnchorPluginOptions, LinkValue} from '../types'
import {type FormTranslation, useLinkInLanguage, useTranslateDocumentId} from './translation'

const PREVIEW_TITLE_TIMEOUT_MS = 3000

/**
 * A document's preview title, read once. The first emissions can come before the document has
 * loaded (no snapshot yet), so this waits for a title, giving up after a few seconds.
 */
function getPreviewTitle(
  store: DocumentPreviewStore,
  documentId: string,
  schemaType: SchemaType,
  perspective: PerspectiveStack,
): Promise<string | undefined> {
  return new Promise((resolve) => {
    let done = false
    let subscription: {unsubscribe: () => void} | undefined
    const finish = (title: string | undefined) => {
      if (done) return
      done = true
      clearTimeout(timeout)
      resolve(title)
      // May run inside the first, synchronous emission, before `subscription` is assigned
      queueMicrotask(() => subscription?.unsubscribe())
    }
    const timeout = setTimeout(() => finish(undefined), PREVIEW_TITLE_TIMEOUT_MS)
    subscription = store
      .observeForPreview({_id: documentId, _type: schemaType.name}, schemaType, {perspective})
      .subscribe(({snapshot}) => {
        if (typeof snapshot?.title === 'string' && snapshot.title) finish(snapshot.title)
      })
  })
}

/**
 * The query for the document at a matched path, as `{_id, anchorId?}`. With `localization`, it
 * looks in the path's language and returns the default language's document (its `group`), and
 * a section's anchor found on the translation is swapped for the same section on that document.
 */
export function getInternalLinkQuery({
  slugExpression,
  withSections,
  language,
  localization,
}: {
  slugExpression: string
  withSections: boolean
  language?: string
  localization?: NormalizedLinkLocalization
}): string {
  let languageFilter = ''
  if (localization) {
    languageFilter =
      language && language !== localization.defaultLanguage
        ? ` && ${localization.field} == $language`
        : ` && ${defaultLanguageFilter(localization)}`
  }
  const group = localization?.group ?? '_id'
  const anchor = `_type == "${SECTION_ANCHOR_TYPE}"`
  const sections = withSections
    ? `{
      ...,
      "matchKey": *[${anchor} && parent._ref == ^.matchId && slug.current == $fragment][0].sectionKey
    }{
      "_id": groupId,
      "anchorId": coalesce(
        *[${anchor} && parent._ref == ^.groupId && slug.current == $fragment][0]._id,
        *[${anchor} && parent._ref == ^.groupId && sectionKey == ^.matchKey][0]._id
      )
    }`
    : `{"_id": groupId}`
  return `*[_type == $type && ${slugExpression} == $slug${languageFilter}] | order(_updatedAt desc)[0]{
    "matchId": _id,
    "groupId": ${group}
  }${sections}`
}

/**
 * Turns a link on your own site into a selection: a URL on one of `origins` becomes a path, and a
 * path matching a document route's `path` becomes a reference to that document, with its
 * `#fragment` as a section anchor (or a custom fragment when no section has that slug). With
 * `localization`, a path under another language's prefix (`/fr/pages/about`) links to the
 * default language's document. Resolves to `null` when nothing would change.
 */
export function useResolveInternalLink({
  routes,
  origins,
  anchors,
  localization,
  translation,
}: {
  routes: LinkRouteDefinition[]
  origins?: string[]
  anchors?: AnchorPluginOptions
  localization?: NormalizedLinkLocalization
  /** The edited document's language, whose version's title becomes the label. */
  translation?: FormTranslation
}) {
  const client = useClient({apiVersion: API_VERSION})
  const schema = useSchema()
  const previewStore = useDocumentPreviewStore()
  const {perspectiveStack} = usePerspective()
  const translate = useTranslateDocumentId(translation)

  return useCallback(
    async (href: string): Promise<LinkSelection | null> => {
      const sitePath = toSitePath(href, origins)
      if (!sitePath) return null
      const asPath = sitePath === href ? null : {href: sitePath}

      const localized = localization ? splitLanguagePrefix(sitePath, localization) : undefined
      const match = matchDocumentPath(localized?.path ?? sitePath, routes)
      // Without anchors, a reference can't keep the fragment
      if (!match || (match.fragment && !anchors)) return asPath

      const withSections = Boolean(
        match.fragment && anchors?.documentTypes.includes(match.documentType),
      )
      const document = await client
        .fetch<{_id: string; anchorId?: string | null} | null>(
          getInternalLinkQuery({
            slugExpression: match.slugExpression,
            withSections,
            language: localized?.language,
            localization,
          }),
          {
            type: match.documentType,
            slug: match.slug,
            fragment: match.fragment ?? '',
            language: localized?.language ?? '',
          },
          {perspective: perspectiveStack},
        )
        .catch(() => null)
      if (!document?._id) return asPath

      const schemaType = schema.get(match.documentType)
      const label = schemaType
        ? await getPreviewTitle(
            previewStore,
            await translate(document._id),
            schemaType,
            perspectiveStack,
          )
        : undefined

      return {
        _id: document._id,
        label,
        ...(document.anchorId
          ? {anchorId: document.anchorId}
          : match.fragment
            ? {fragment: match.fragment}
            : {}),
      }
    },
    [
      anchors,
      client,
      localization,
      origins,
      perspectiveStack,
      previewStore,
      routes,
      schema,
      translate,
    ],
  )
}

/**
 * Reads a document's preview title by id, in the current perspective, and in the edited
 * document's language with `translation`.
 */
export function useGetDocumentTitle(translation?: FormTranslation) {
  const schema = useSchema()
  const previewStore = useDocumentPreviewStore()
  const {perspectiveStack} = usePerspective()
  const translate = useTranslateDocumentId(translation)

  return useCallback(
    async (linkedId: string): Promise<string | undefined> => {
      const documentId = await translate(linkedId)
      return new Promise<string | null | undefined>((resolve) => {
        let subscription: {unsubscribe: () => void} | undefined
        subscription = previewStore
          .observeDocumentTypeFromId(documentId, undefined, perspectiveStack)
          .subscribe((type) => {
            resolve(type)
            queueMicrotask(() => subscription?.unsubscribe())
          })
      }).then((type) => {
        const schemaType = type ? schema.get(type) : undefined
        return schemaType
          ? getPreviewTitle(previewStore, documentId, schemaType, perspectiveStack)
          : undefined
      })
    },
    [perspectiveStack, previewStore, schema, translate],
  )
}

/**
 * The title of what a link points to now: its preset route's title, or the linked document's
 * preview title. A label equal to it was filled in by the picker, not typed.
 */
export function useCurrentTargetTitle(
  value: LinkValue | undefined,
  flattenedRoutes: StaticLinkRoute[],
  translation?: FormTranslation,
): string | undefined {
  const previewStore = useDocumentPreviewStore()
  const schema = useSchema()
  const {perspectiveStack} = usePerspective()
  // In a translation, the linked document's version in its language, as the card shows it
  const {documentId} = useLinkInLanguage(value?.reference?._ref, undefined, translation)
  const [resolved, setResolved] = useState<{id: string; title: string | undefined} | null>(null)

  useEffect(() => {
    if (!documentId) return undefined
    let titleSubscription: {unsubscribe: () => void} | undefined
    const typeSubscription = previewStore
      .observeDocumentTypeFromId(documentId, undefined, perspectiveStack)
      .subscribe((type) => {
        titleSubscription?.unsubscribe()
        const schemaType = type ? schema.get(type) : undefined
        if (!schemaType) {
          setResolved({id: documentId, title: undefined})
          return
        }
        titleSubscription = previewStore
          .observeForPreview({_id: documentId, _type: schemaType.name}, schemaType, {
            perspective: perspectiveStack,
          })
          .subscribe(({snapshot}) =>
            setResolved({
              id: documentId,
              title: typeof snapshot?.title === 'string' ? snapshot.title : undefined,
            }),
          )
      })
    return () => {
      typeSubscription.unsubscribe()
      titleSubscription?.unsubscribe()
    }
  }, [documentId, perspectiveStack, previewStore, schema])

  if (documentId) return resolved?.id === documentId ? resolved.title : undefined
  const url = value?.url
  return url ? flattenedRoutes.find((route) => route.path === url)?.title : undefined
}
