import {evaluate, parse} from 'groq-js'
import {describe, expect, it, vi} from 'vitest'

import {getInternalLinkQuery} from '../input/internal-link'
import {
  defaultLanguageFilter,
  getLanguagePrefix,
  localizeRoutes,
  normalizeLocalization,
  splitLanguagePrefix,
} from '../localization'
import {documents, group, route} from '../routes'

const localization = normalizeLocalization({
  defaultLanguage: 'en',
  languages: [{id: 'en'}, {id: 'fr'}, {id: 'pt-br'}],
  group: 'coalesce(i18n.source._ref, _id)',
})!

describe('normalizeLocalization', () => {
  it('fills in the defaults', () => {
    expect(normalizeLocalization({defaultLanguage: 'en'})).toMatchObject({
      defaultLanguage: 'en',
      field: 'language',
      languages: [],
    })
    expect(normalizeLocalization(undefined)).toBeUndefined()
  })

  it('ignores an option it cannot use', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(normalizeLocalization({defaultLanguage: ''})).toBeUndefined()
    expect(normalizeLocalization({defaultLanguage: 'en', field: 'a.b'})).toBeUndefined()
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })
})

describe('language prefixes', () => {
  it('has none for the default language', () => {
    expect(getLanguagePrefix('en', localization)).toBe('')
    expect(getLanguagePrefix('fr', localization)).toBe('/fr')
    const custom = normalizeLocalization({defaultLanguage: 'en', prefix: (l) => `${l}/`})!
    expect(getLanguagePrefix('fr', custom)).toBe('/fr')
  })

  it('splits a path into its language and the rest', () => {
    expect(splitLanguagePrefix('/fr/pages/about#team', localization)).toEqual({
      language: 'fr',
      path: '/pages/about#team',
    })
    expect(splitLanguagePrefix('/FR', localization)).toEqual({language: 'fr', path: '/'})
    expect(splitLanguagePrefix('/pt-br/pages/x', localization)).toEqual({
      language: 'pt-br',
      path: '/pages/x',
    })
    expect(splitLanguagePrefix('/france/trip', localization)).toEqual({
      language: 'en',
      path: '/france/trip',
    })
  })
})

describe('localizeRoutes', () => {
  it('limits every document folder to the default language', () => {
    const routes = localizeRoutes(
      [
        route('Home', '/'),
        group('Shop', [documents('Products', 'product', {path: '/products/:slug'})]),
        documents('Pages', 'page', {filter: 'hidden != true'}),
      ],
      localization,
    )
    const filter = defaultLanguageFilter(localization)
    expect(routes[0]).not.toHaveProperty('filter')
    expect(routes[1]).toMatchObject({routes: [{filter}]})
    expect(routes[2]).toMatchObject({filter: `(hidden != true) && ${filter}`})
  })

  it('leaves the routes alone without localization', () => {
    const routes = [documents('Pages', 'page')]
    expect(localizeRoutes(routes, undefined)).toBe(routes)
  })
})

describe('getInternalLinkQuery', () => {
  const dataset = [
    {_id: 'about', _type: 'page', language: 'en', slug: {current: 'about'}, _updatedAt: '1'},
    {
      _id: 'about-fr',
      _type: 'page',
      language: 'fr',
      slug: {current: 'a-propos'},
      i18n: {source: {_ref: 'about'}},
      _updatedAt: '1',
    },
    {_id: 'product', _type: 'page', slug: {current: 'chair'}, _updatedAt: '1'},
    {
      _id: 'anchor-en',
      _type: 'sectionAnchor',
      parent: {_ref: 'about'},
      sectionKey: 'k1',
      slug: {current: 'team'},
    },
    {
      _id: 'anchor-fr',
      _type: 'sectionAnchor',
      parent: {_ref: 'about-fr'},
      sectionKey: 'k1',
      slug: {current: 'equipe'},
    },
  ]

  async function run(query: string, params: Record<string, unknown>) {
    const result = await evaluate(parse(query), {dataset, params})
    return result.get()
  }

  it('links a translated path to the default language document', async () => {
    const query = getInternalLinkQuery({
      slugExpression: 'slug.current',
      withSections: false,
      language: 'fr',
      localization,
    })
    expect(await run(query, {type: 'page', slug: 'a-propos', language: 'fr'})).toEqual({
      _id: 'about',
    })
    // An English slug under /fr is not the French page
    expect(await run(query, {type: 'page', slug: 'about', language: 'fr'})).toBeNull()
  })

  it('matches default-language and untranslated documents without a prefix', async () => {
    const query = getInternalLinkQuery({
      slugExpression: 'slug.current',
      withSections: false,
      language: 'en',
      localization,
    })
    expect(await run(query, {type: 'page', slug: 'about'})).toEqual({_id: 'about'})
    expect(await run(query, {type: 'page', slug: 'chair'})).toEqual({_id: 'product'})
    expect(await run(query, {type: 'page', slug: 'a-propos'})).toBeNull()
  })

  it("finds the section on the default language's document", async () => {
    const query = getInternalLinkQuery({
      slugExpression: 'slug.current',
      withSections: true,
      language: 'fr',
      localization,
    })
    expect(
      await run(query, {type: 'page', slug: 'a-propos', language: 'fr', fragment: 'equipe'}),
    ).toEqual({_id: 'about', anchorId: 'anchor-en'})
  })

  it('keeps the old query shape without localization', async () => {
    const query = getInternalLinkQuery({slugExpression: 'slug.current', withSections: true})
    expect(await run(query, {type: 'page', slug: 'about', fragment: 'team'})).toEqual({
      _id: 'about',
      anchorId: 'anchor-en',
    })
  })
})
