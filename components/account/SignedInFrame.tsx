import type { ReactNode } from 'react'
import { SignedInShell } from '@/components/account/SignedInShell'
import { HeaderSearch } from '@/components/nav/HeaderSearch'
import { LookNewProvider } from '@/components/signed-in/LookNew'
import { isFeatureEnabled } from '@/lib/env'
import type { ShellData } from '@/lib/account/shellData'

/**
 * The page frame for everything signed in (ticket 252): the black menu on the
 * left from lg, a Menu bar on top below lg, and the page on a light ground.
 * /account and /dashboard both render it, so moving between them never swaps
 * the menu.
 *
 * With FEATURE_SIGNED_IN_REFRESH on (ticket 418) the frame carries
 * data-look="new", so the kit's look-new: classes apply to every page inside:
 * the ground turns cool #F4F4F7, and on phones one 56px bar replaces the site
 * header and the second black bar. LookNewProvider (430) tells the client forms
 * inside the same thing.
 */
export function SignedInFrame({ data, children }: { data: ShellData; children: ReactNode }) {
  const newLook = isFeatureEnabled('signedInRefresh')
  return (
    <div
      data-look={newLook ? 'new' : undefined}
      className="min-h-screen bg-pale-lavender look-new:bg-[#F4F4F7] lg:flex"
    >
      <SignedInShell
        data={data}
        newLookSearch={
          newLook ? (
            <HeaderSearch cue={isFeatureEnabled('aiAssistant')} size="mobile" />
          ) : undefined
        }
      />
      <div className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 md:px-8 lg:py-8">
          <LookNewProvider on={newLook}>{children}</LookNewProvider>
        </div>
      </div>
    </div>
  )
}
