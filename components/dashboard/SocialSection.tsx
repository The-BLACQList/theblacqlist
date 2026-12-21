'use client'

import { type ReactNode } from 'react'
import { useSaveLabel } from './SaveLabel'
import { Loader2, CheckCircle, AlertCircle } from 'lucide-react'
import { updateListingContentAction } from '@/lib/actions/dashboard/updateListingContent'
import { CollectiveSubmit, useSectionSave } from '@/components/listings/finish/ProfileSave'
import { PlanLimitNote } from '@/components/dashboard/PlanLimitNote'
import type { UpgradeTarget } from '@/lib/stripe/planChecks'

interface Props {
  listingId: string
  socialInstagram: string | null
  socialFacebook: string | null
  socialLinkedin: string | null
  socialTiktok: string | null
  socialYoutube: string | null
  socialTwitter: string | null
  /** Social links are a Starter feature (ticket 119). */
  locked: boolean
  /** Saved links stay off the public page until Starter (owner-made pages on Free). */
  hiddenOnPage?: boolean
  /** The plan the limit note offers (`upgradeTarget`), or null for no link. */
  upgradeTo: UpgradeTarget
  /** Caption help, drawn below the links and outside their form (ticket 138). */
  caption?: ReactNode
}

const SOCIAL_FIELDS = [
  {
    id: 's-ig',
    name: 'social_instagram',
    label: 'Instagram',
    placeholder: 'https://instagram.com/yourbusiness',
  },
  {
    id: 's-fb',
    name: 'social_facebook',
    label: 'Facebook',
    placeholder: 'https://facebook.com/yourbusiness',
  },
  {
    id: 's-li',
    name: 'social_linkedin',
    label: 'LinkedIn',
    placeholder: 'https://linkedin.com/company/yourbusiness',
  },
  {
    id: 's-tt',
    name: 'social_tiktok',
    label: 'TikTok',
    placeholder: 'https://tiktok.com/@yourbusiness',
  },
  {
    id: 's-yt',
    name: 'social_youtube',
    label: 'YouTube',
    placeholder: 'https://youtube.com/@yourbusiness',
  },
  {
    id: 's-tw',
    name: 'social_twitter',
    label: 'X / Twitter',
    placeholder: 'https://x.com/yourbusiness',
  },
] as const

export function SocialSection({
  listingId,
  socialInstagram,
  socialFacebook,
  socialLinkedin,
  socialTiktok,
  socialYoutube,
  socialTwitter,
  locked,
  hiddenOnPage = false,
  upgradeTo,
  caption,
}: Props) {
  const {
    state,
    pending: isPending,
    collective,
    formProps,
  } = useSectionSave({
    id: 'social',
    label: 'Social Links',
    action: updateListingContentAction,
  })
  const saveLabel = useSaveLabel()

  const values: Record<string, string | null> = {
    social_instagram: socialInstagram,
    social_facebook: socialFacebook,
    social_linkedin: socialLinkedin,
    social_tiktok: socialTiktok,
    social_youtube: socialYoutube,
    social_twitter: socialTwitter,
  }

  // On a plan without social links, a link saved earlier stays and can be
  // cleared. Only the saved ones are shown, so there is no empty box that
  // would fail on save.
  const fields = locked ? SOCIAL_FIELDS.filter(({ name }) => values[name]) : SOCIAL_FIELDS

  if (locked && fields.length === 0) {
    return (
      <div className="rounded-xl border border-charcoal/10 bg-white">
        <div className="px-5 py-4 border-b border-charcoal/8">
          <h2 className="font-headline text-base text-brand-black">Social Links</h2>
        </div>
        <div className="px-5 py-4">
          <PlanLimitNote upgradeTo={upgradeTo}>
            Social links are part of Starter. Upgrade to add your Instagram, Facebook, and more to
            your page.
          </PlanLimitNote>
        </div>
        {caption && <div className="border-t border-charcoal/8 px-5 py-4">{caption}</div>}
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-charcoal/10 bg-white">
      <div className="px-5 py-4 border-b border-charcoal/8">
        <h2 className="font-headline text-base text-brand-black">Social Links</h2>
        <p className="font-body text-xs text-charcoal-soft mt-0.5">
          All URLs must start with https://
        </p>
      </div>
      <form {...formProps} className="px-5 py-4 space-y-3">
        <input type="hidden" name="listing_id" value={listingId} />

        {locked && (
          <PlanLimitNote upgradeTo={upgradeTo}>
            {hiddenOnPage
              ? 'Social links are part of Starter. Your saved links are kept and show on your page once you upgrade. Adding or changing one needs Starter.'
              : 'Social links are part of Starter. You can keep or remove the links you have. Adding or changing one needs Starter.'}
          </PlanLimitNote>
        )}

        {fields.map(({ id, name, label, placeholder }) => (
          <div key={name}>
            <label
              htmlFor={id}
              className="block font-subhead text-xs font-semibold text-charcoal-soft mb-1"
            >
              {label}
            </label>
            <input
              id={id}
              name={name}
              type="url"
              defaultValue={values[name] ?? ''}
              placeholder={placeholder}
              className="w-full px-3 py-2 rounded-lg border border-charcoal/20 font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/40 look-new:min-h-11"
            />
          </div>
        ))}

        {state && 'error' in state && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2"
          >
            <AlertCircle className="size-4 text-red-500 shrink-0" aria-hidden="true" />
            <p className="font-body text-sm text-red-700">{state.error}</p>
          </div>
        )}
        {!collective && state && 'success' in state && (
          <div className="flex items-center gap-2 rounded-lg bg-green-50 border border-green-200 px-3 py-2">
            <CheckCircle className="size-4 text-green-600 shrink-0" aria-hidden="true" />
            <p className="font-body text-sm text-green-700">Saved.</p>
          </div>
        )}

        {collective ? (
          <CollectiveSubmit />
        ) : (
          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 h-9 px-5 rounded-lg bg-amber-gold text-brand-black font-subhead font-bold text-sm hover:bg-light-gold disabled:opacity-50 disabled:cursor-not-allowed transition-colors look-new:bg-ground look-new:text-white look-new:hover:bg-ink look-new:h-11"
            >
              {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {isPending ? 'Saving…' : saveLabel}
            </button>
          </div>
        )}
      </form>
      {caption && <div className="border-t border-charcoal/8 px-5 py-4">{caption}</div>}
    </div>
  )
}
