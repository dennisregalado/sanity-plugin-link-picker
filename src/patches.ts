import {type FormPatch, set, setIfMissing, unset} from 'sanity'

import {getPublishedDocumentId} from './ids'

export {getPublishedDocumentId}

/** The parts of the current link value that selection patches depend on. */
export type CurrentLinkValue = {
  label?: string | null
  reference?: {_ref?: string} | null
  anchor?: {url?: string | null; reference?: unknown} | null
}

/** An item chosen in the link picker. */
export interface LinkSelection {
  /**
   * Suggested label. Applied when the link has no label yet, or still has the title of what it
   * pointed to before (see `previousTitle`); a label the editor typed is kept.
   */
  label?: string
  /** A URL, path, `mailto:` or `tel:` value, stored in `url`. */
  href?: string
  /** A document id (possibly a draft or release version id), stored as a weak reference. */
  _id?: string
  /** A `sectionAnchor` id on that document, stored as the link's section anchor. */
  anchorId?: string
  /** A custom fragment for that document (`#team`), stored as the link's anchor URL. */
  fragment?: string
}

/** Context for {@link buildSelectionPatches}. */
export type SelectionPatchOptions = {
  /**
   * The title of the route or document the link points to now. A label equal to it was filled in
   * by a previous selection, so it follows the new selection instead of being kept.
   */
  previousTitle?: string
}

/**
 * Patches that apply a picker selection to a link value.
 *
 * Individual fields are patched rather than replacing the whole object, so custom `fields`, the
 * array `_key` and concurrent edits by other users are preserved. `url` and `reference` are
 * mutually exclusive: setting one unsets the other. Pass the `current` value to also clear a
 * section anchor when the link starts pointing somewhere else.
 */
export function buildSelectionPatches(
  typeName: string,
  selection: LinkSelection,
  current?: CurrentLinkValue | null,
  options: SelectionPatchOptions = {},
): FormPatch[] {
  const patches: FormPatch[] = [setIfMissing({_type: typeName})]

  // A section anchor belongs to the linked page: when the link points somewhere else, clear it.
  // A custom `#fragment` in `anchor.url` is kept.
  const nextRef = selection._id ? getPublishedDocumentId(selection._id) : undefined
  if (
    !selection.anchorId &&
    !selection.fragment &&
    current?.anchor?.reference &&
    (selection._id || selection.href) &&
    nextRef !== current.reference?._ref
  ) {
    patches.push(unset(['anchor', 'reference']))
  }

  const currentLabel = current?.label?.trim()
  const labelWasFilledIn = Boolean(currentLabel) && currentLabel === options.previousTitle?.trim()
  if (selection.label && (!currentLabel || labelWasFilledIn)) {
    patches.push(set(selection.label, ['label']))
  }

  if (selection._id) {
    patches.push(
      set(
        {
          _type: 'reference',
          // Search hits can be draft (`drafts.`) or release (`versions.`) ids; references must
          // always point at the published id.
          _ref: getPublishedDocumentId(selection._id),
          _weak: true,
        },
        ['reference'],
      ),
      unset(['url']),
    )
  } else if (selection.href) {
    patches.push(set(selection.href, ['url']), unset(['reference']))
  }

  // A section picked on the linked document replaces any anchor the link had
  if (selection._id && selection.anchorId) {
    patches.push(
      setIfMissing({_type: 'anchor'}, ['anchor']),
      set({_type: 'reference', _ref: getPublishedDocumentId(selection.anchorId), _weak: true}, [
        'anchor',
        'reference',
      ]),
      unset(['anchor', 'url']),
    )
  } else if (selection._id && selection.fragment) {
    patches.push(
      setIfMissing({_type: 'anchor'}, ['anchor']),
      set(`#${selection.fragment.replace(/^#/, '')}`, ['anchor', 'url']),
      unset(['anchor', 'reference']),
    )
  }

  return patches
}
