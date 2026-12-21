/**
 * Links in a translated document (sanity-plugin-markets, document-internationalization) point
 * at the default language's documents. These hooks find the versions in the edited document's
 * language, so cards and labels read in that language.
 */

import {useCallback, useEffect, useMemo, useState} from 'react'
import {useClient, useFormValue, usePerspective} from 'sanity'

import {SECTION_ANCHOR_TYPE} from '../anchors'
import {API_VERSION} from '../constants'
import type {NormalizedLinkLocalization} from '../localization'

/** The edited document's language, when links in it are shown in another language. */
export type FormTranslation = {field: string; group: string; language: string}

/**
 * The edited document's language and how to find a document's version in it, or `undefined`
 * in the default language, without a language, or without `localization.group`.
 */
export function useFormTranslation(
  localization: NormalizedLinkLocalization | undefined,
): FormTranslation | undefined {
  const field = localization?.field ?? 'language'
  const value = useFormValue([field])
  const group = localization?.group
  const language =
    typeof value === 'string' && value && value !== localization?.defaultLanguage
      ? value
      : undefined
  return useMemo(
    () => (localization && group && language ? {field, group, language} : undefined),
    [field, group, language, localization],
  )
}

const translationQuery = ({field, group}: FormTranslation) =>
  `*[${group} == $id && ${field} == $language][0]._id`

const publishedId = (id: string) => id.replace(/^drafts\./, '')

/**
 * Finds a document's version in the edited document's language, once: the id itself when there
 * is none, or no translation applies.
 */
export function useTranslateDocumentId(translation: FormTranslation | undefined) {
  const client = useClient({apiVersion: API_VERSION})
  const {perspectiveStack} = usePerspective()
  const field = translation?.field
  const group = translation?.group
  const language = translation?.language
  return useCallback(
    async (documentId: string): Promise<string> => {
      if (!field || !group || !language) return documentId
      const id = await client
        .fetch<string | null>(
          translationQuery({field, group, language}),
          {id: publishedId(documentId), language},
          {perspective: perspectiveStack, tag: 'link-picker.translation'},
        )
        .catch(() => null)
      return typeof id === 'string' ? publishedId(id) : documentId
    },
    [client, field, group, language, perspectiveStack],
  )
}

/**
 * The linked document in the language of the document being edited: a link stored in a French
 * translation points at the default language's page, and the card shows its French version, at
 * the French version of the linked section. The stored ids until they resolve, and when there
 * is no such version.
 */
export function useLinkInLanguage(
  documentId: string | undefined,
  anchorId: string | undefined,
  translation: FormTranslation | undefined,
): {documentId: string | undefined; anchorId: string | undefined} {
  const client = useClient({apiVersion: API_VERSION})
  const {perspectiveStack} = usePerspective()
  const [resolved, setResolved] = useState<{
    key: string
    id: string | null
    anchorId: string | null
  } | null>(null)
  const field = translation?.field
  const group = translation?.group
  const language = translation?.language
  const translated = Boolean(documentId && field && group && language)
  const key = translated
    ? JSON.stringify([documentId, anchorId ?? null, field, group, language, perspectiveStack])
    : ''

  useEffect(() => {
    if (!translated || !field || !group || !language) return undefined
    const anchor = `_type == "${SECTION_ANCHOR_TYPE}"`
    const subscription = client.observable
      .fetch<{id?: string; anchorId?: string} | null>(
        `{"id": ${translationQuery({field, group, language})}}{
          ...,
          "anchorId": *[${anchor} && parent._ref == ^.id && sectionKey == *[_id == $anchorId][0].sectionKey][0]._id
        }`,
        {id: documentId, language, anchorId: anchorId ?? ''},
        {perspective: perspectiveStack, tag: 'link-picker.translation'},
      )
      .subscribe({
        next: (result) =>
          setResolved({
            key,
            id: typeof result?.id === 'string' ? result.id : null,
            anchorId: typeof result?.anchorId === 'string' ? result.anchorId : null,
          }),
        error: () => setResolved({key, id: null, anchorId: null}),
      })
    return () => subscription.unsubscribe()
  }, [anchorId, client, documentId, field, group, key, language, perspectiveStack, translated])

  if (!translated || resolved?.key !== key || !resolved.id) return {documentId, anchorId}
  return {
    documentId: publishedId(resolved.id),
    anchorId: anchorId && resolved.anchorId ? resolved.anchorId : anchorId,
  }
}
