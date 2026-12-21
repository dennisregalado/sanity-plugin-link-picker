/**
 * Shopify-style link picker for Sanity fields.
 *
 * Groups render section labels, routes select URL values immediately, and
 * document folders drill into Sanity query results to select references.
 */
import {useCallback, useMemo} from 'react'
import {useTranslation} from 'sanity/i18n'

import {SECTION_ANCHOR_TYPE} from '../anchors'
import {linkPickerLocaleNamespace} from '../i18n'
import {
  getFlattenedLinkRoutes,
  getReferenceTypesFromRoutes,
  type LinkRouteDefinition,
  type StaticLinkRoute,
} from '../routes'
import {NavigationProvider, useNavigation} from './context'
import {normalizeLinkIcon} from './icons'
import {Folder, PageMenu} from './items'
import {NavigatorFrame} from './list'
import {getTypedFragmentResult, getTypedLinkResult, SearchResults} from './search-results'
import {HAS_SECTIONS_PROJECTION, type NavigatorSections} from './sections'
import type {MenuItem, NavigatorSelection} from './types'

const NO_ROUTES: LinkRouteDefinition[] = []
const NO_STATIC_ROUTES: StaticLinkRoute[] = []
const NO_DOCUMENT_TYPES: string[] = []
const SECTION_TYPES = [SECTION_ANCHOR_TYPE]

type NavigatorProps = {
  onSelect?: (item: NavigatorSelection) => void
  onClose?: () => void
  routes?: LinkRouteDefinition[]
  searchQuery?: string
  /** Key of the option highlighted with the keyboard */
  activeOption?: string | null
  /** Prefix for option element ids, referenced by the input's aria-activedescendant */
  optionIdPrefix?: string
  /** Called when the visible options change because a folder was opened or closed */
  onNavigate?: () => void
  /** Section anchors: documents of these types can be opened to link to one of their sections */
  sections?: NavigatorSections
  /** A GROQ filter for every document search across folders, such as the default language */
  documentFilter?: string
}

function normalizeRoutes(
  routes: LinkRouteDefinition[],
  sections: NavigatorSections | undefined,
): MenuItem[] {
  return routes.map((route) => {
    switch (route.type) {
      case 'route':
        return {
          label: route.title,
          href: route.path,
          type: 'page',
          icon: normalizeLinkIcon(route.icon),
        }
      case 'group':
        return {
          label: route.title,
          type: 'group',
          icon: normalizeLinkIcon(route.icon),
          children: normalizeRoutes(route.routes, sections),
        }
      case 'documents':
        return {
          label: route.title,
          type: 'folder',
          icon: normalizeLinkIcon(route.icon),
          documentType: route.documentType,
          filter: route.filter,
          filterParams: route.filterParams,
          ...(sections?.documentTypes.includes(route.documentType)
            ? {projection: HAS_SECTIONS_PROJECTION}
            : {}),
        }
      default:
        throw new Error(`Unsupported link route: ${JSON.stringify(route)}`)
    }
  })
}

const NO_ACTIVE_OPTION = null

export function VisualEditorNavigator({
  onClose,
  onSelect,
  routes,
  searchQuery,
  activeOption = NO_ACTIVE_OPTION,
  optionIdPrefix = 'link-picker',
  onNavigate,
  sections,
  documentFilter,
}: NavigatorProps) {
  const filteredRoutes = routes ?? NO_ROUTES
  const menuItems = useMemo(
    () => normalizeRoutes(filteredRoutes, sections),
    [filteredRoutes, sections],
  )
  const documentTypes = useMemo(() => getReferenceTypesFromRoutes(filteredRoutes), [filteredRoutes])
  const staticRoutes = useMemo(() => getFlattenedLinkRoutes(filteredRoutes), [filteredRoutes])

  return (
    <NavigationProvider
      onClose={onClose}
      onSelect={onSelect}
      onNavigate={onNavigate}
      activeOption={activeOption}
      optionIdPrefix={optionIdPrefix}
      sections={sections}
    >
      <NavigatorContent
        documentFilter={documentFilter}
        documentTypes={documentTypes}
        menuItems={menuItems}
        searchQuery={searchQuery}
        staticRoutes={staticRoutes}
      />
    </NavigationProvider>
  )
}

function NavigatorContent({
  documentFilter,
  documentTypes,
  menuItems: propMenuItems,
  searchQuery,
  staticRoutes,
}: {
  documentFilter?: string
  documentTypes: string[]
  menuItems: MenuItem[]
  searchQuery?: string
  staticRoutes: StaticLinkRoute[]
}) {
  const {t} = useTranslation(linkPickerLocaleNamespace)
  const {navigationStack, sections} = useNavigation()
  const currentFolder = navigationStack[navigationStack.length - 1]
  const trimmedSearchQuery = searchQuery?.trim() || ''
  // A page's sections, opened from a link: typing searches them or adds a custom anchor
  const sectionsFolder = currentFolder?.parent ? currentFolder : null
  // `#team` alone links to that section on the current page; documents can't match it
  const isFragment = trimmedSearchQuery.startsWith('#')

  const getTypedSectionResult = useCallback(
    (query: string) =>
      getTypedFragmentResult(query, (fragment) => t('anchor.use-fragment', {fragment})),
    [t],
  )
  const getTypedRootResult = useCallback(
    (query: string) =>
      query.startsWith('#')
        ? getTypedFragmentResult(query, (fragment) => t('link.use-fragment-here', {fragment}))
        : getTypedLinkResult(query),
    [t],
  )

  return (
    <NavigatorFrame>
      {trimmedSearchQuery && sectionsFolder ? (
        <SearchResults
          documentTypes={SECTION_TYPES}
          filter={sectionsFolder.filter}
          filterParams={sectionsFolder.filterParams}
          getTypedResult={getTypedSectionResult}
          parent={sectionsFolder.parent}
          projection={sectionsFolder.projection}
          query={trimmedSearchQuery}
          staticRoutes={NO_STATIC_ROUTES}
        />
      ) : trimmedSearchQuery ? (
        <SearchResults
          documentTypes={isFragment ? NO_DOCUMENT_TYPES : documentTypes}
          filter={documentFilter}
          getTypedResult={getTypedRootResult}
          projection={sections ? HAS_SECTIONS_PROJECTION : undefined}
          query={trimmedSearchQuery}
          staticRoutes={isFragment ? NO_STATIC_ROUTES : staticRoutes}
          typedIsDefault={isFragment}
        />
      ) : currentFolder ? (
        <Folder item={currentFolder} />
      ) : (
        <PageMenu menuItems={propMenuItems} />
      )}
    </NavigatorFrame>
  )
}

export {NAVIGATOR_MAX_HEIGHT} from './constants'
export {getOptionId, NavigationProvider, useNavigation, useOptionProps} from './context'
export {formatResultCount, useDocumentSearch} from './document-search'
export {getSystemLinkIcon, normalizeLinkIcon} from './icons'
export {Folder, usePreviewTitle} from './items'
export {
  EmptyFolderState,
  MutedPreview,
  NavigatorFrame,
  PickerHint,
  ResultAnnouncement,
  ScrollableList,
  SkeletonItem,
} from './list'
export {SearchResults} from './search-results'
export {getSectionsFolder, type NavigatorSections} from './sections'
export type {
  BaseNavigatorProps,
  MenuItem,
  NavigatorSelection,
  SearchDocument,
  SearchResultItem,
} from './types'
