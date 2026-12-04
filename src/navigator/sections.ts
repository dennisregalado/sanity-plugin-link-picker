import {SECTION_ANCHOR_TYPE} from '../anchors'
import {getPublishedDocumentId} from '../ids'
import {getSectionAnchorProjection} from '../section-preview'
import type {MenuItem} from './types'

/** Section anchors in a link picker: documents of these types can be opened to pick a section. */
export type NavigatorSections = {
  documentTypes: string[]
  /** The sections array field, for looking up each section's type (its icon) */
  field?: string
}

/**
 * Fields fetched for document rows in a link picker with sections: the defaults, plus how many
 * sections the anchors Function has written for the document.
 */
export const HAS_SECTIONS_PROJECTION = `{_id, _type, _originalId, "sectionCount": count(*[_type == "${SECTION_ANCHOR_TYPE}" && parent._ref == ^._id])}`

/**
 * A folder listing one document's sections, in page order. Opened from a link picker, `linkTo`
 * is set: picking a section links to that document at the section.
 */
export function getSectionsFolder(
  document: {_id: string; label?: string},
  sectionsField?: string,
  linkTo?: boolean,
): MenuItem {
  return {
    type: 'folder',
    label: document.label ?? document._id,
    documentType: SECTION_ANCHOR_TYPE,
    filter: 'parent._ref == $anchorParentId',
    filterParams: {anchorParentId: getPublishedDocumentId(document._id)},
    sort: 'order',
    projection: getSectionAnchorProjection(sectionsField),
    ...(linkTo ? {parent: {_id: document._id, label: document.label}} : {}),
  }
}
