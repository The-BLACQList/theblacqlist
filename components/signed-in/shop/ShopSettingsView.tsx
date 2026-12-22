import type { ReactNode } from 'react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import type { SettingsProfile } from '@/components/marketplace/settings/ShopSettingsForms'
import { ShopLook } from '@/components/marketplace/settings/ShopLook'
import { FormSection } from '@/components/signed-in/kit/FormSection'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { Tag } from '@/components/signed-in/kit/Tag'
import { PAGE } from '@/components/signed-in/member/look'
import { PageChips } from '@/components/signed-in/shop/PageChips'
import {
  AboutSettings,
  AddProfile,
  ProfileSettings,
  ReturnsSettings,
  VacationSettings,
} from '@/components/signed-in/shop/SettingsForms'
import type { ReturnPolicy } from '@/lib/marketplace/sellerSetup'
import { profileSummary } from '@/lib/marketplace/shopSettings'

/** Ticket 430: Shop Settings in the new look, one card per section. */
export function ShopSettingsView({
  chosen,
  pages,
  sections,
  vacation,
  look,
  about,
  profiles,
  using,
  returns,
}: {
  chosen: { id: string; name: string }
  pages: { id: string; name: string }[]
  sections: readonly (readonly [string, string])[]
  vacation: { on: boolean; since: string | null; note: string | null }
  look: { logoUrl: string | null; bannerUrl: string | null; creator: boolean; claimed: boolean }
  about: string | null
  profiles: SettingsProfile[]
  using: ReadonlyMap<string, number>
  returns: { policy: ReturnPolicy | null; note: string | null }
}) {
  const id = chosen.id
  return (
    <div className={PAGE} data-testid="shop-settings">
      <PageHeader
        eyebrow="My Business"
        title="Shop Settings"
        sub={chosen.name}
        back={{ href: `/dashboard/shop?listing=${id}`, label: 'Shop Home' }}
      />
      <PageChips
        pages={pages}
        currentId={id}
        hrefFor={(p) => `/dashboard/shop/settings?listing=${p}`}
        testId="settings-page-chooser"
      />
      <nav aria-label="Settings Sections">
        <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-1 p-0">
          {sections.map(([key, label]) => (
            <li key={key}>
              <a
                href={`#${key}`}
                className={`inline-flex min-h-11 items-center rounded-lg font-subhead text-base font-semibold text-amber underline underline-offset-4 ${FOCUS_RING}`}
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <Part
        id="vacation"
        title="Vacation Mode"
        sub="Your items leave the Shop until you turn this off. Orders you already have still need to ship."
      >
        {vacation.on && (
          <div data-testid="settings-vacation-banner">
            <Notice
              title={`Vacation Mode Is On${vacation.since ? ` Since ${vacation.since}` : ''}`}
            >
              Shoppers can&apos;t buy your items. Your storefront shows your note.
            </Notice>
          </div>
        )}
        <VacationSettings listingId={id} on={vacation.on} note={vacation.note} />
      </Part>

      <Part
        id="look"
        title="Logo and Banner"
        sub="The same logo and banner as your page. A change here shows in both places."
      >
        <ShopLook listingId={id} {...look} />
      </Part>

      <Part id="about" title="About This Shop" sub="A few lines at the top of your storefront.">
        <AboutSettings listingId={id} about={about} />
      </Part>

      <Part
        id="shipping"
        title="Shipping"
        sub="Each product uses one shipping profile. New products start on your default."
      >
        <ul
          className="m-0 grid list-none divide-y divide-[#E7E6EB] p-0 empty:hidden"
          data-testid="settings-profiles"
        >
          {profiles.map((p) => {
            const n = using.get(p.id) ?? 0
            return (
              <li
                key={p.id}
                className="grid gap-2 py-5 first:pt-0"
                data-testid="settings-profile"
                data-profile-id={p.id}
                data-default={p.is_default}
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="min-w-0 font-subhead text-base font-semibold text-ink [overflow-wrap:anywhere]">
                    {p.name}
                  </h3>
                  {p.is_default && (
                    <span data-testid="settings-profile-default-badge">
                      <Tag>Default</Tag>
                    </span>
                  )}
                  <span
                    className="font-subhead text-sm text-charcoal sm:ml-auto"
                    data-testid="settings-profile-using"
                  >
                    {n === 0 ? 'No Products' : n === 1 ? '1 Product' : `${n} Products`}
                  </span>
                </div>
                <p
                  className="font-body text-base text-charcoal"
                  data-testid="settings-profile-summary"
                >
                  {profileSummary(p)}
                </p>
                <ProfileSettings
                  listingId={id}
                  profile={p}
                  others={profiles
                    .filter((o) => o.id !== p.id)
                    .map((o) => ({ id: o.id, name: o.name }))}
                  productsUsing={n}
                />
              </li>
            )
          })}
        </ul>
        <AddProfile listingId={id} first={profiles.length === 0} />
      </Part>

      <Part
        id="returns"
        title="Returns"
        sub="Shoppers see your return policy on your products before they buy."
      >
        <ReturnsSettings listingId={id} policy={returns.policy} note={returns.note} />
      </Part>
    </div>
  )
}

/** The anchor and the test id sit around the kit's card, which takes neither. */
function Part({
  id,
  title,
  sub,
  children,
}: {
  id: string
  title: string
  sub: string
  children: ReactNode
}) {
  return (
    <div id={id} className="scroll-mt-24" data-testid={`settings-section-${id}`}>
      <FormSection id={`settings-${id}`} title={title} sub={sub}>
        {children}
      </FormSection>
    </div>
  )
}
