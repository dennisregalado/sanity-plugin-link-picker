import {describe, expect, it} from 'vitest'

import {matchDocumentPath, toSitePath} from '../internal-links'
import {documents, group, route} from '../routes'

const origins = ['https://example.com', 'https://www.example.com/']

describe('toSitePath', () => {
  it('keeps paths', () => {
    expect(toSitePath('/pages/about#team', origins)).toBe('/pages/about#team')
  })

  it('strips your own origins', () => {
    expect(toSitePath('https://example.com/pages/about#team', origins)).toBe('/pages/about#team')
    expect(toSitePath('https://WWW.example.com/shop?x=1', origins)).toBe('/shop?x=1')
  })

  it('leaves other sites, protocol-relative URLs, emails and fragments alone', () => {
    expect(toSitePath('https://other.com/pages/about', origins)).toBeNull()
    expect(toSitePath('//example.com/pages/about', origins)).toBeNull()
    expect(toSitePath('mailto:hi@example.com', origins)).toBeNull()
    expect(toSitePath('#team', origins)).toBeNull()
  })

  it('only treats paths as internal without origins', () => {
    expect(toSitePath('https://example.com/pages/about')).toBeNull()
    expect(toSitePath('/pages/about')).toBe('/pages/about')
  })
})

describe('matchDocumentPath', () => {
  const routes = [
    route('Home', '/'),
    group('Shop', [
      documents('Products', 'product', {path: '/products/:slug', slug: 'store.slug.current'}),
    ]),
    documents('Pages', 'page', {path: '/pages/:slug'}),
    documents('Posts', 'post'),
  ]

  it('matches a document route, including inside groups', () => {
    expect(matchDocumentPath('/pages/about', routes)).toEqual({
      documentType: 'page',
      slugExpression: 'slug.current',
      slug: 'about',
    })
    expect(matchDocumentPath('/products/oak-chair/', routes)).toEqual({
      documentType: 'product',
      slugExpression: 'store.slug.current',
      slug: 'oak-chair',
    })
  })

  it('returns the fragment and decodes the slug', () => {
    expect(matchDocumentPath('/pages/caf%C3%A9#team', routes)).toMatchObject({
      slug: 'café',
      fragment: 'team',
    })
  })

  it('skips query strings, deeper paths and unknown routes', () => {
    expect(matchDocumentPath('/pages/about?ref=1', routes)).toBeNull()
    expect(matchDocumentPath('/pages/about/team', routes)).toBeNull()
    expect(matchDocumentPath('/posts/hello', routes)).toBeNull()
    expect(matchDocumentPath('/', routes)).toBeNull()
  })
})
