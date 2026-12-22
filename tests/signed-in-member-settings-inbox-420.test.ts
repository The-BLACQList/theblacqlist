// =============================================================================
// Ticket 420 (Signed-In Refresh): Settings, Notifications, Messages (list and
// thread) and the owner's Inbox Settings on the kit. Each page draws the new
// look only while FEATURE_SIGNED_IN_REFRESH is on and keeps today's
// components for the flag-off path.
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/actions/account/updateProfile', () => ({ updateProfileAction: vi.fn() }))
vi.mock('@/lib/actions/account/deleteAccount', () => ({ deleteAccountAction: vi.fn() }))
vi.mock('@/lib/actions/account/updateReceiptEmails', () => ({ updateReceiptEmailsAction: vi.fn() }))
vi.mock('@/lib/actions/account/updateShowProgress', () => ({ updateShowProgressAction: vi.fn() }))
vi.mock('@/lib/actions/account/updateNotificationPrefs', () => ({ updateNotificationPrefAction: vi.fn() }))
vi.mock('@/lib/actions/messaging/sendMessage', () => ({ sendMessageAction: vi.fn() }))
vi.mock('@/lib/actions/messaging/setInboxOpen', () => ({ setInboxOpenAction: vi.fn() }))
vi.mock('@/lib/actions/messaging/savedReplies', () => ({
  createSavedReplyAction: vi.fn(),
  deleteSavedReplyAction: vi.fn(),
}))
vi.mock('@/lib/actions/messaging/blockUser', () => ({ blockUserAction: vi.fn(), unblockUserAction: vi.fn() }))
vi.mock('@/lib/actions/messaging/reportConversation', () => ({ reportConversationAction: vi.fn() }))
vi.mock('@/lib/actions/messaging/markConversationRead', () => ({ markConversationReadAction: vi.fn() }))

import { Composer } from '@/components/signed-in/inbox/Composer'
import { InboxList } from '@/components/signed-in/inbox/InboxList'
import { MessagesView } from '@/components/signed-in/inbox/MessagesView'
import { PrivacyCard, ProfileForm, ReceiptEmailsCard } from '@/components/signed-in/member/SettingsView'

const src = (f: string) => readFileSync(path.join(process.cwd(), f), 'utf8')
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)

const PAGES = {
  'app/account/settings/page.tsx': ['AccountSettingsForm'],
  'app/account/notifications/page.tsx': ['NotificationSwitches'],
  'app/account/messages/page.tsx': ['ConversationList'],
  'app/account/messages/[conversationId]/page.tsx': ['ThreadView'],
  'app/dashboard/messages/settings/page.tsx': ['InboxSwitch', 'SavedRepliesManager'],
} as const

const NEW_FILES = [
  'components/signed-in/member/SettingsView.tsx',
  'components/signed-in/member/SavingSwitch.tsx',
  'components/signed-in/inbox/InboxList.tsx',
  'components/signed-in/inbox/Composer.tsx',
  'components/signed-in/inbox/InboxThread.tsx',
  'components/signed-in/inbox/MessagesView.tsx',
  'components/signed-in/inbox/InboxSettingsView.tsx',
]

describe('the five pages branch on the flag', () => {
  for (const [file, old] of Object.entries(PAGES)) {
    it(`${file}: a signedInRefresh branch, and today's parts stay`, () => {
      const s = src(file)
      expect(s).toContain("isFeatureEnabled('signedInRefresh')")
      for (const c of old) expect(s).toContain(c)
    })
  }
})

describe('the new files keep the build rules', () => {
  for (const f of NEW_FILES) {
    it(`${f}: nothing under 12px, no gold`, () => {
      const s = src(f)
      expect(s).not.toMatch(/text-\[(?:[0-9]|1[01])px\]/)
      expect(s).not.toMatch(/\btext-xs\b/)
      expect(s).not.toMatch(/(?:bg|text|border|ring)-(?:[a-z-]*gold|amber-[0-9])/)
      expect(s).not.toMatch(/font-bold|font-extrabold/)
    })
  }
})

describe('Settings: the profile form (rules 25 to 27)', () => {
  const h = html(
    createElement(ProfileForm, { initial: { displayName: 'Jasmine Reed', bio: '', websiteUrl: '' } })
  )
  it('labels, hints under them, and Optional only on Bio and Website', () => {
    expect(h).toContain('Display Name')
    expect(h).toContain('id="display_name-hint"')
    expect(h).toContain('id="bio-hint"')
    expect(h).toContain('id="website_url-hint"')
    expect(h.match(/Optional/g)?.length).toBe(2)
    expect(h).not.toMatch(/placeholder=/)
    expect(h).toContain('Save Changes')
  })
  it('the receipt and privacy switches are kit switches', () => {
    const r = html(createElement(ReceiptEmailsCard, { initialOn: true }))
    expect(r).toContain('role="switch"')
    expect(r).toContain('aria-checked="true"')
    expect(r).toContain('Email Me When a Receipt Is Counted')
    const p = html(createElement(PrivacyCard, { initialOn: false }))
    expect(p).toContain('data-testid="settings-privacy"')
    expect(p).toContain('data-testid="progress-switch"')
  })
})

describe('Messages', () => {
  const items = [
    {
      id: 'c1',
      title: 'Corner Store',
      subtitle: 'Atlanta',
      imageUrl: 'https://example.com/a.jpg',
      preview: 'See you Saturday',
      lastMessageAt: '2026-12-20T15:00:00Z',
      unread: true,
    },
    {
      id: 'c2',
      title: 'Hair Studio',
      subtitle: null,
      imageUrl: null,
      preview: null,
      lastMessageAt: '2026-12-19T15:00:00Z',
      unread: false,
    },
  ]

  it('the list: type-led rows, the open one is aria-current, Unread is spoken', () => {
    const h = html(createElement(InboxList, { items, basePath: '/account/messages', selectedId: 'c1' }))
    expect(h).not.toContain('<img')
    expect(h.match(/aria-current="page"/g)?.length).toBe(1)
    expect(h).toContain('shadow-[inset_3px_0_0_#1D1C1D]')
    expect(h.match(/>Unread</g)?.length).toBe(1)
    expect(h).toContain('Atlanta · See you Saturday')
  })

  it('the composer is named Message, with a placeholder and a Send button', () => {
    const h = html(createElement(Composer, { conversationId: 'c1' }))
    expect(h).toMatch(/<label[^>]*for="message-body"[^>]*>.*Message<\/label>/)
    expect(h).toContain('placeholder="Write a Message"')
    expect(h).toContain('>Send</button>')
  })

  it('empty: No Messages Yet with Find a Place', () => {
    const h = html(createElement(MessagesView, { items: [], error: false }))
    expect(h).toContain('No Messages Yet')
    expect(h).toMatch(/<a[^>]*href="\/discover"[^>]*>Find a Place<\/a>/)
  })

  it('with a list and no thread: choose a conversation, nothing opened', () => {
    const h = html(createElement(MessagesView, { items, error: false }))
    expect(h).toContain('data-testid="inbox-list"')
    expect(h).toContain('data-testid="inbox-choose"')
    expect(h).not.toContain('aria-current="page"')
  })

  it('error: a problem notice', () => {
    expect(html(createElement(MessagesView, { items: [], error: true }))).toContain(
      'We couldn&#x27;t load your messages.'
    )
  })
})

describe("the shared message parts keep today's defaults", () => {
  it('ReportDialog and BlockButton add variants without changing the default', () => {
    const report = src('components/messaging/ReportDialog.tsx')
    expect(report).toContain("variant?: 'button' | 'inline' | 'kit' | 'kit-inline'")
    expect(report).toContain("variant = 'button',")
    const block = src('components/messaging/BlockButton.tsx')
    expect(block).toContain("'kit-link'")
    expect(block).toContain("variant = 'button'")
  })
})
