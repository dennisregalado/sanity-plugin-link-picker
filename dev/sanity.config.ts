import {BasketIcon} from '@sanity/icons/Basket'
import {HomeIcon} from '@sanity/icons/Home'
import {defineConfig, defineField} from 'sanity'
import {documents, group, linkPicker, route} from 'sanity-plugin-link-picker'
import {structureTool} from 'sanity/structure'

import {anchorSchemaTypes, schemaTypes} from './schema'

const projectId = process.env.SANITY_STUDIO_PROJECT_ID || 'missing-project-id'
const dataset = process.env.SANITY_STUDIO_DATASET || 'development'

const routes = [
  route('Home', '/', {icon: HomeIcon}),
  group('Shop', [
    route('All products', '/shop', {icon: BasketIcon}),
    // Emoji icons work too
    route('Gift cards', '/gift-cards', {icon: '🎁'}),
  ]),
  // External presets show just their host when not being edited
  route('Help center', 'https://www.example.com/help'),
  documents('Pages', 'page'),
  documents('Products', 'product'),
  documents('Collections', 'collection'),
]

// The anchors workspace also turns pasted site URLs into references
const anchorRoutes = routes.map((entry) =>
  entry.type === 'documents' && entry.documentType === 'page'
    ? documents('Pages', 'page', {path: '/pages/:slug'})
    : entry,
)

const shared = {projectId, dataset, schema: {types: schemaTypes}}

export default defineConfig([
  {
    ...shared,
    name: 'default',
    title: 'Link picker',
    basePath: '/default',
    plugins: [structureTool(), linkPicker(routes)],
  },
  {
    ...shared,
    name: 'extras',
    title: 'Link picker (extra fields)',
    basePath: '/extras',
    plugins: [
      structureTool(),
      linkPicker(routes, {
        fields: [
          defineField({name: 'parameters', title: 'Parameters', type: 'string'}),
          defineField({name: 'anchor', title: 'Anchor', type: 'string'}),
        ],
      }),
    ],
  },
  {
    ...shared,
    name: 'anchors',
    title: 'Link picker (section anchors)',
    basePath: '/anchors',
    schema: {types: anchorSchemaTypes},
    plugins: [
      structureTool(),
      linkPicker(anchorRoutes, {
        anchors: {documentTypes: ['page']},
        origins: ['https://example.com'],
        fields: [defineField({name: 'parameters', title: 'Parameters', type: 'string'})],
      }),
    ],
  },
  {
    ...shared,
    name: 'markets',
    title: 'Link picker (languages)',
    basePath: '/markets',
    schema: {types: anchorSchemaTypes},
    plugins: [
      structureTool(),
      linkPicker(anchorRoutes, {
        anchors: {documentTypes: ['page']},
        origins: ['https://example.com'],
        // What marketsLocalization(config) from sanity-plugin-markets/core returns
        localization: {
          defaultLanguage: 'en',
          languages: [
            {id: 'en', title: 'English'},
            {id: 'fr', title: 'French'},
          ],
          group: 'coalesce(i18n.source._ref, _id)',
        },
      }),
    ],
  },
])
