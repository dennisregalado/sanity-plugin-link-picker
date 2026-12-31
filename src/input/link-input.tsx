import {Box, Grid, Stack} from '@sanity/ui'
import {useCallback, useEffect, useMemo, useRef} from 'react'
import {type ObjectMember, unset} from 'sanity'
import {useTranslation} from 'sanity/i18n'

import {getSystemLinkType, normalizeLinkHref} from '../href'
import {linkPickerLocaleNamespace} from '../i18n'
import {defaultLanguageFilter, localizeRoutes, normalizeLocalization} from '../localization'
import {VisualEditorNavigator, getSystemLinkIcon, normalizeLinkIcon} from '../navigator'
import {buildSelectionPatches, getPublishedDocumentId, type LinkSelection} from '../patches'
import {
  applyReferenceTypes,
  getFlattenedLinkRoutes,
  getReferenceTypesFromRoutes,
  getReferenceTypesFromSchemaType,
  isProduction,
  type LinkRouteDefinition,
  type LinksPluginProps,
} from '../routes'
import type {LinkInputProps} from '../types'
import {useCurrentTargetTitle, useGetDocumentTitle, useResolveInternalLink} from './internal-link'
import {LocalizationContext} from './localization-context'
import {getMemberFieldName, withInputComponent} from './members'
import {LinkPreset, PickerField, PickerNavigatorProps} from './picker-field'
import {ReferencePreviewInput} from './reference-preview-input'
import {useFormTranslation} from './translation'
import {URLInputComponent, getContactText} from './url-input'

type RouteConfig = LinkRouteDefinition[] | LinksPluginProps | undefined

const NO_ROUTES: LinkRouteDefinition[] = []

function resolveRoutes(routes: RouteConfig): LinkRouteDefinition[] {
  if (!routes) {
    return NO_ROUTES
  }

  return Array.isArray(routes) ? routes : routes.routes
}

const BUILT_IN_FIELD_NAMES = new Set(['label', 'url', 'reference'])

/** Whether a member, or a field inside it, has validation markers (warnings land on `reference`). */
function hasNestedValidation(member: ObjectMember): boolean {
  if (member.kind !== 'field') return false
  const node: {validation: unknown[]; members?: ObjectMember[]} = member.field
  return node.validation.length > 0 || (node.members ?? []).some(hasNestedValidation)
}

// Label and URL/reference sit side by side, and stack once the field itself (not the window) is
// too narrow for both, e.g. in a split pane or inside an array item.
const FIELDS_CONTAINER_CLASS = 'link-picker-fields'
const FIELDS_GRID_CLASS = 'link-picker-fields-grid'
const FIELDS_CSS = `
.${FIELDS_CONTAINER_CLASS} { container-type: inline-size; }
.${FIELDS_GRID_CLASS} { grid-template-columns: repeat(2, minmax(0, 1fr)); }
@container (max-width: 32rem) {
  .${FIELDS_GRID_CLASS} { grid-template-columns: minmax(0, 1fr); }
}
`

export function LinkInput(props: LinkInputProps) {
  const {members, onChange, onPathFocus, readOnly, renderDefault, schemaType, value} = props
  const {t} = useTranslation(linkPickerLocaleNamespace)

  const routeConfig = schemaType.options?.routes || props.pluginOptions?.routes
  const configuredRoutes = useMemo(() => resolveRoutes(routeConfig), [routeConfig])

  // Only offer document folders the schema's `reference` field can store. A field-level route
  // for an undeclared type would otherwise write a `reference` the schema doesn't accept.
  const schemaReferenceTypes = useMemo(
    () => getReferenceTypesFromSchemaType(schemaType),
    [schemaType],
  )
  // With `localization`, document folders list the default language's documents only
  const localizationOption = props.pluginOptions?.localization
  const localization = useMemo(
    () => normalizeLocalization(localizationOption),
    [localizationOption],
  )
  const routes = useMemo(
    () => localizeRoutes(applyReferenceTypes(configuredRoutes, schemaReferenceTypes), localization),
    [configuredRoutes, schemaReferenceTypes, localization],
  )
  const documentFilter = localization ? defaultLanguageFilter(localization) : undefined
  useWarnAboutUndeclaredDocumentTypes(configuredRoutes, schemaReferenceTypes)

  const flattenedRoutes = useMemo(() => getFlattenedLinkRoutes(routes), [routes])
  const hasDocumentRoutes = useMemo(() => getReferenceTypesFromRoutes(routes).length > 0, [routes])
  const canOpenPopover = !readOnly && (flattenedRoutes.length > 0 || hasDocumentRoutes)

  const hasReference = Boolean(value?.reference)

  // When the Studio focuses the link itself (a parent opening it, like an array item's dialog),
  // focus what the editor picks with instead of the label: the reference's card when the link has
  // one, else the URL input, which opens the picker
  const focused = props.focused
  const focusTarget = hasReference ? 'reference' : 'url'
  // Only when the link gets focus, not when its value changes while it has it
  const wasFocused = useRef(false)
  useEffect(() => {
    const gainedFocus = Boolean(focused) && !wasFocused.current
    wasFocused.current = Boolean(focused)
    if (gainedFocus && !readOnly) onPathFocus([focusTarget])
  }, [focused, focusTarget, onPathFocus, readOnly])

  const labelField = useMemo(() => {
    return members.filter((member) => getMemberFieldName(member) === 'label')
  }, [members])

  const referenceField = useMemo(() => {
    return members
      .filter((member) => getMemberFieldName(member) === 'reference')
      .map((member) => withInputComponent(member, ReferencePreviewInput))
  }, [members])

  const urlField = useMemo(() => {
    return members
      .filter((member) => getMemberFieldName(member) === 'url')
      .map((member) => withInputComponent(member, URLInputComponent))
  }, [members])

  // The built-in `anchor` field and fields added through `linkPicker(routes, {fields})`, plus any
  // fieldsets/decorations. With a reference, the anchor is shown in its card instead, unless it
  // has a warning to show (a section on another page, written through the API or before).
  const extraMembers = useMemo(() => {
    return members.filter((member) => {
      const fieldName = getMemberFieldName(member)
      if (fieldName === 'anchor' && hasReference && !hasNestedValidation(member)) return false
      return !fieldName || !BUILT_IN_FIELD_NAMES.has(fieldName)
    })
  }, [hasReference, members])

  const anchorReference = value?.anchor?.reference?._ref
  const anchorUrl = value?.anchor?.url ?? undefined
  const linkAnchor = useMemo(
    () => (anchorReference || anchorUrl ? {reference: anchorReference, url: anchorUrl} : undefined),
    [anchorReference, anchorUrl],
  )

  // A label equal to this title was filled in by the picker, so the next selection replaces it
  const translation = useFormTranslation(localization)
  const currentTitle = useCurrentTargetTitle(value, flattenedRoutes, translation)
  const latest = useRef({value, currentTitle})
  // Replace clears the reference before the next pick, so remember the title it had
  const lastTitle = useRef<string | undefined>(undefined)
  useEffect(() => {
    latest.current = {value, currentTitle}
    if (currentTitle !== undefined) lastTitle.current = currentTitle
  }, [value, currentTitle])

  const applySelection = useCallback(
    (selected: LinkSelection) =>
      onChange(
        buildSelectionPatches(schemaType.name, selected, latest.current.value, {
          previousTitle: latest.current.currentTitle ?? lastTitle.current,
        }),
      ),
    [onChange, schemaType.name],
  )

  // A link on your own site becomes a path, or a reference to the document at that path
  const resolveInternalLink = useResolveInternalLink({
    routes,
    origins: props.pluginOptions?.origins,
    anchors: props.pluginOptions?.anchors,
    localization,
    translation,
  })
  const handleCommitHref = useCallback(
    (href: string) => {
      void resolveInternalLink(href).then((resolved) => {
        // Skip if the URL was changed again while resolving
        if (resolved && latest.current.value?.url === href) applySelection(resolved)
        return undefined
      })
    },
    [applySelection, resolveInternalLink],
  )

  // A row picked before its preview loaded has no title yet: fill the label once it's known, by
  // the same rule (only when empty, or still the previous target's title)
  const getDocumentTitle = useGetDocumentTitle(translation)
  const fillLabelLater = useCallback(
    (documentId: string) => {
      const previousTitle = latest.current.currentTitle ?? lastTitle.current
      void getDocumentTitle(documentId).then((title) => {
        const current = latest.current.value
        const stillLinked = current?.reference?._ref === getPublishedDocumentId(documentId)
        if (!title || !stillLinked) return undefined
        onChange(
          buildSelectionPatches(schemaType.name, {label: title}, current, {previousTitle}).filter(
            (patch) => patch.path[0] === 'label',
          ),
        )
        return undefined
      })
    },
    [getDocumentTitle, onChange, schemaType.name],
  )

  const handleSelect = useCallback(
    (picked: LinkSelection) => {
      // A picked row shows the default language's title: a translation's label is its own
      const selected = translation && picked._id ? {...picked, label: undefined} : picked
      applySelection(selected)
      if (selected.href && !selected._id) handleCommitHref(selected.href)
      if (selected._id && !selected.label) fillLabelLater(selected._id)
    },
    [applySelection, fillLabelLater, handleCommitHref, translation],
  )

  // The anchor is part of the card being replaced: a section or custom fragment on the old page
  const hasAnchor = Boolean(linkAnchor)
  const handleReplaceReference = useCallback(() => {
    if (hasAnchor) onChange(unset(['anchor']))
  }, [hasAnchor, onChange])

  // Shown as a card instead of the text input when not editing: a preset route's path shows as
  // that route; any other valid email or phone link shows its address or number
  const getPreset = useCallback(
    (href: string): LinkPreset | null => {
      if (!href) return null
      const route = flattenedRoutes.find((item) => item.path === href)
      if (route) {
        return {
          title: route.title,
          icon: normalizeLinkIcon(route.icon) ?? getSystemLinkIcon(route.path),
        }
      }
      const type = getSystemLinkType(href)
      if ((type === 'email' || type === 'phone') && normalizeLinkHref(href) === href) {
        return {
          title: getContactText(href),
          detail: t(type === 'email' ? 'link.email' : 'link.phone'),
          icon: getSystemLinkIcon(href),
        }
      }
      return null
    },
    [flattenedRoutes, t],
  )

  const isBrowseValue = useCallback(
    (draftValue: string) =>
      normalizeLinkHref(draftValue) === draftValue.trim() ||
      flattenedRoutes.some((item) => item.path === draftValue),
    [flattenedRoutes],
  )

  // With section anchors, documents that have sections can be opened to link to a section
  const anchors = props.pluginOptions?.anchors
  const sections = useMemo(
    () => (anchors ? {documentTypes: anchors.documentTypes, field: anchors.field} : undefined),
    [anchors],
  )

  const renderNavigator = useCallback(
    (navigatorProps: PickerNavigatorProps) => (
      <VisualEditorNavigator
        {...navigatorProps}
        documentFilter={documentFilter}
        routes={routes}
        sections={sections}
      />
    ),
    [documentFilter, routes, sections],
  )

  return (
    <LocalizationContext.Provider value={localization}>
      <PickerField
        canOpenPopover={canOpenPopover}
        readOnly={readOnly}
        onPathFocus={onPathFocus}
        onReplaceReference={handleReplaceReference}
        onSelect={handleSelect}
        onCommitHref={handleCommitHref}
        linkAnchor={linkAnchor}
        renderNavigator={renderNavigator}
        normalizeHref={normalizeLinkHref}
        getPreset={getPreset}
        isBrowseValue={isBrowseValue}
      >
        {(setAnchorElement) => (
          <Stack gap={6}>
            {/* React hoists this into <head> once, however many link fields are on screen */}
            <style href="sanity-plugin-link-picker/fields" precedence="default">
              {FIELDS_CSS}
            </style>
            <div className={FIELDS_CONTAINER_CLASS}>
              <Grid className={FIELDS_GRID_CLASS} gapX={1} gapY={6}>
                <Box>
                  {renderDefault({
                    ...props,
                    members: labelField,
                  })}
                </Box>
                <Box ref={setAnchorElement}>
                  {renderDefault({
                    ...props,
                    members: hasReference ? referenceField : urlField,
                  })}
                </Box>
              </Grid>
            </div>
            {/* Same spacing Studio uses between fields */}
            {extraMembers.length > 0
              ? renderDefault({
                  ...props,
                  members: extraMembers,
                })
              : null}
          </Stack>
        )}
      </PickerField>
    </LocalizationContext.Provider>
  )
}

const warnedConfigs = new WeakSet<LinkRouteDefinition[]>()

/** Development warning for document folders the field's schema can't store. */
function useWarnAboutUndeclaredDocumentTypes(
  routes: LinkRouteDefinition[],
  schemaReferenceTypes: string[],
) {
  useEffect(() => {
    if (isProduction() || warnedConfigs.has(routes)) return
    const undeclared = getReferenceTypesFromRoutes(routes).filter(
      (type) => !schemaReferenceTypes.includes(type),
    )
    if (undeclared.length === 0) return
    warnedConfigs.add(routes)
    console.warn(
      `[sanity-plugin-link-picker] Hiding document routes for ${undeclared.map((type) => `"${type}"`).join(', ')}: ` +
        'pass them to linkPicker() so the link schema can reference them.',
    )
  }, [routes, schemaReferenceTypes])
}
