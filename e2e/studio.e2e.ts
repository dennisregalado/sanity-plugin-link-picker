/**
 * Smoke tests for the link and anchor inputs in the dev Studio, against a mocked Content Lake
 * (see mock-api.ts). They check behaviour, not pixels: what the inputs show and offer.
 */

import {expect, type Locator, type Page, test} from '@playwright/test'

import {mockContentLake} from './mock-api'

const ANCHOR_PLACEHOLDER = 'Search sections or type #my-section'
const LINK_PLACEHOLDER = 'Search or paste a link'
const LABEL_PLACEHOLDER = 'e.g. Shop now'

test.beforeEach(async ({page}) => {
  await mockContentLake(page)
})

/** Opens a document and waits until its form is editable. */
async function openDocument(page: Page, path: string, field: string): Promise<Locator> {
  await page.goto(path)
  const container = page.getByTestId(`field-${field}`)
  await expect(container).toBeVisible({timeout: 90_000})
  await expect(container.locator('input').first()).toBeEditable({timeout: 60_000})
  return container
}

/** Focuses a picker input and opens its listbox. */
async function openPicker(input: Locator): Promise<void> {
  await input.focus()
  if ((await input.getAttribute('aria-expanded')) !== 'true') await input.press('ArrowDown')
  await expect(input).toHaveAttribute('aria-expanded', 'true')
}

const option = (page: Page, key: string) => page.locator(`[data-option-key="${key}"]`).first()

test.describe('link input', () => {
  test('shows preset routes and email links as cards that open for editing', async ({page}) => {
    await openDocument(page, '/default/structure/linkDemo;link-demo', 'title')

    const preset = page.getByTestId('field-pathLink').getByRole('button', {name: 'Edit link'})
    await expect(preset).toContainText('Home')

    // An external preset shows without `https://www.` until it's edited
    const external = page.getByTestId('field-externalLink').getByRole('button', {name: 'Edit link'})
    await expect(external).toHaveText(/Help center\s*example\.com\/help$/)

    const email = page.getByTestId('field-emailLink').getByRole('button', {name: 'Edit link'})
    await expect(email).toContainText('hello@example.com')
    await email.click()
    await expect(
      page.getByTestId('field-emailLink').locator('input[value="mailto:hello@example.com"]'),
    ).toBeFocused()
  })

  test('a link opened in an array item dialog focuses its URL search', async ({page}) => {
    await openDocument(page, '/default/structure/linkDemo;link-demo', 'title')

    // A new item opens in its dialog with the link itself focused: the link focuses its URL
    // input, which opens the picker, rather than the label
    await page.getByTestId('field-ctaList').getByRole('button', {name: 'Add item'}).click()
    const url = page.getByRole('dialog').last().getByPlaceholder(LINK_PLACEHOLDER)
    await expect(url).toBeFocused()
    await expect(url).toHaveAttribute('aria-expanded', 'true')
  })

  test('offers routes, and the typed text as a link', async ({page}) => {
    await openDocument(page, '/default/structure/linkDemo;link-demo', 'title')
    const input = page.getByTestId('field-emptyLink').getByPlaceholder('Search or paste a link')
    await openPicker(input)
    await expect(page.getByRole('option', {name: /All products/})).toBeVisible()

    await input.fill('example.com')
    await expect(option(page, 'link:https://example.com')).toBeVisible()
  })
})

test.describe('anchor input', () => {
  test("a link to a page shows its section in the page's card, not as a field", async ({page}) => {
    const link = await openDocument(page, '/anchors/structure/anchorDemo;anchor-section', 'link')
    await expect(link.getByText('About us')).toBeVisible()
    await expect(link.getByText('#meet-the-team')).toBeVisible()
    await expect(link.getByPlaceholder(ANCHOR_PLACEHOLDER)).toHaveCount(0)
  })

  test('standalone, browses documents with sections and picks one', async ({page}) => {
    await openDocument(page, '/anchors/structure/anchorDemo;anchor-picker', 'link')
    const input = page.locator('[data-testid^="field-jumpTo"]').getByPlaceholder(ANCHOR_PLACEHOLDER)
    await openPicker(input)
    await option(page, 'sections:page-pricing').click()
    await option(page, 'doc:anchor-page-pricing-p2').click()
    await expect(page.getByText('#compare-plans').first()).toBeVisible()
  })

  test('a link to a URL only shows the anchor field when it has an anchor', async ({page}) => {
    const empty = await openDocument(page, '/anchors/structure/anchorDemo;anchor-url', 'link')
    await expect(empty.getByPlaceholder(ANCHOR_PLACEHOLDER)).toHaveCount(0)

    const link = await openDocument(
      page,
      '/anchors/structure/anchorDemo;anchor-url-fragment',
      'link',
    )
    await expect(link.locator('input[value="#install"]')).toBeVisible()
  })
})

test.describe('link picker with section anchors', () => {
  const EMPTY = '/anchors/structure/anchorDemo;anchor-empty'

  /** Opens the empty link's picker at the Pages folder. */
  async function openPages(page: Page): Promise<{link: Locator; input: Locator}> {
    const link = await openDocument(page, EMPTY, 'link')
    const input = link.getByPlaceholder(LINK_PLACEHOLDER)
    await openPicker(input)
    await option(page, 'folder:Pages').click()
    return {link, input}
  }

  test('pages show their section count, and # without sections', async ({page}) => {
    await openPages(page)
    await expect(option(page, 'sections:page-about')).toContainText('3')
    await expect(option(page, 'sections:page-pricing')).toContainText('2')
    await expect(option(page, 'sections:page-contact')).toHaveAttribute(
      'aria-label',
      'Add a custom anchor',
    )
  })

  test("picks a section from a page's count and shows it in the card", async ({page}) => {
    const {link} = await openPages(page)
    await option(page, 'sections:page-about').click()
    await expect(page.getByText('Type to search these sections')).toBeVisible()
    await option(page, 'doc:anchor-page-about-s3').click()

    await expect(link.getByText('About us')).toBeVisible()
    await expect(link.getByText('#meet-the-team')).toBeVisible()
    await expect(link.getByPlaceholder(LABEL_PLACEHOLDER)).toHaveValue('About us')
    await expect(link.getByPlaceholder(ANCHOR_PLACEHOLDER)).toHaveCount(0)
  })

  test('adds a custom anchor on a page without sections with Enter', async ({page}) => {
    const {link, input} = await openPages(page)
    await option(page, 'sections:page-contact').click()
    await expect(page.getByText('No sections yet.')).toBeVisible()

    await input.fill('#team')
    await expect(option(page, 'link:#team')).toHaveText('Use "#team"')
    await input.press('Enter')
    await expect(link.getByText('Contact')).toBeVisible()
    await expect(link.getByText('#team')).toBeVisible()
  })

  test('reaches the section count with the keyboard', async ({page}) => {
    const {input} = await openPages(page)
    const target = encodeURIComponent('sections:page-about')
    // Each key press depends on where the previous one left the highlight
    for (let step = 0; step < 15; step++) {
      // oxlint-disable-next-line no-await-in-loop
      if ((await input.getAttribute('aria-activedescendant'))?.endsWith(target)) break
      // oxlint-disable-next-line no-await-in-loop
      await input.press('ArrowDown')
    }
    await expect(input).toHaveAttribute('aria-activedescendant', new RegExp(`${target}$`))
    await input.press('Enter')
    await expect(page.getByText('Type to search these sections')).toBeVisible()
  })

  test('a bare #fragment links to a section on the current page', async ({page}) => {
    const link = await openDocument(page, EMPTY, 'link')
    const input = link.getByPlaceholder(LINK_PLACEHOLDER)
    await openPicker(input)
    await input.fill('#team')
    await expect(option(page, 'link:#team')).toHaveText('Use "#team" on this page')
    await expect(page.locator('[data-option-key^="doc:"]')).toHaveCount(0)
    await input.press('Enter')
    await expect(input).toHaveValue('#team')
  })

  test('a pasted site URL becomes a reference with its section', async ({page}) => {
    const link = await openDocument(page, EMPTY, 'link')
    const input = link.getByPlaceholder(LINK_PLACEHOLDER)
    await input.fill('https://example.com/pages/about#our-story')
    await input.press('Enter')

    await expect(link.getByText('About us')).toBeVisible()
    await expect(link.getByText('#our-story')).toBeVisible()
    await expect(link.getByPlaceholder(LABEL_PLACEHOLDER)).toHaveValue('About us')
  })

  test('replaces a filled-in label, and keeps a typed one', async ({page}) => {
    const {link} = await openPages(page)
    const label = link.getByPlaceholder(LABEL_PLACEHOLDER)
    const replace = link.getByRole('button', {name: 'Replace reference'})

    await option(page, 'doc:page-about').click()
    await expect(label).toHaveValue('About us')

    // Replace reopens the picker where it was, in Pages
    await replace.click()
    await option(page, 'doc:page-pricing').click()
    await expect(label).toHaveValue('Pricing')

    await label.fill('Read more')
    await replace.click()
    await option(page, 'doc:page-contact').click()
    await expect(link.getByText('Contact')).toBeVisible()
    await expect(label).toHaveValue('Read more')
  })
})

test.describe('languages (localization option)', () => {
  test('a link in a translation shows the page and section in its language', async ({page}) => {
    const english = await openDocument(page, '/markets/structure/anchorDemo;markets-en', 'link')
    await expect(english.getByText('About us')).toBeVisible()
    await expect(english.getByText('#meet-the-team')).toBeVisible()

    const french = await openDocument(page, '/markets/structure/anchorDemo;markets-fr', 'link')
    await expect(french.getByText('À propos')).toBeVisible()
    await expect(french.getByText('#equipe')).toBeVisible()
    // The anchor field stays hidden: the French section is the linked section's translation
    await expect(french.getByPlaceholder(ANCHOR_PLACEHOLDER)).toHaveCount(0)
  })

  test('only offers the default language documents', async ({page}) => {
    const link = await openDocument(page, '/markets/structure/anchorDemo;markets-fr-empty', 'link')
    const input = link.getByPlaceholder(LINK_PLACEHOLDER)
    await openPicker(input)
    await option(page, 'folder:Pages').click()
    await expect(option(page, 'sections:page-about')).toBeVisible()
    await expect(page.locator('[data-option-key$="page-about-fr"]')).toHaveCount(0)

    // Searching everything leaves the translations out too
    await input.press('Escape')
    await openPicker(input)
    await input.fill('propos')
    await expect(page.getByRole('status')).toHaveText('No results')
  })

  test("a pasted URL in another language links to the default language's page", async ({page}) => {
    const link = await openDocument(page, '/markets/structure/anchorDemo;markets-fr-empty', 'link')
    const input = link.getByPlaceholder(LINK_PLACEHOLDER)
    await input.fill('https://example.com/fr/pages/a-propos#equipe')
    await input.press('Enter')

    await expect(link.getByText('À propos')).toBeVisible()
    await expect(link.getByText('#equipe')).toBeVisible()
    // The label is the French title, not the linked English page's
    await expect(link.getByPlaceholder(LABEL_PLACEHOLDER)).toHaveValue('À propos')
  })

  test('a picked page fills the label with its title in the document language', async ({page}) => {
    const link = await openDocument(page, '/markets/structure/anchorDemo;markets-fr-empty', 'link')
    const input = link.getByPlaceholder(LINK_PLACEHOLDER)
    await openPicker(input)
    await option(page, 'folder:Pages').click()
    await option(page, 'doc:page-pricing').click()
    await expect(link.getByText('Tarifs')).toBeVisible()
    await expect(link.getByPlaceholder(LABEL_PLACEHOLDER)).toHaveValue('Tarifs')
  })
})

test.describe('validation', () => {
  /** Hovers the nth warning icon in scope and expects its message. */
  async function expectWarning(page: Page, scope: Locator, nth: number, message: string) {
    const icon = scope.getByTestId('input-validation-icon-warning').nth(nth)
    await expect(icon).toBeVisible({timeout: 30_000})
    await icon.hover()
    await expect(page.getByText(message)).toBeVisible()
    await page.mouse.move(0, 0)
  }

  test("warns about a section that isn't on the link's page", async ({page}) => {
    const link = await openDocument(page, '/anchors/structure/anchorDemo;anchor-other-page', 'link')
    // The card names the page the link goes to; the section shows in the anchor field below
    await expect(link.getByRole('link', {name: /About us/})).toBeVisible()
    await expectWarning(page, link, 0, "This section isn't on the page this link goes to")
  })

  test('warns about a deleted document and section', async ({page}) => {
    const link = await openDocument(page, '/anchors/structure/anchorDemo;anchor-deleted', 'link')
    await expect(link.getByText('Document not found')).toBeVisible()
    await expectWarning(page, link, 0, "The linked document doesn't exist anymore")
    await expect(page.getByText('Section not found')).toBeVisible()
    await expectWarning(page, page.locator('body'), 1, "This section doesn't exist anymore")
  })
})
