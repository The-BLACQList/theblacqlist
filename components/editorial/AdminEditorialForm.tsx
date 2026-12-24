'use client'

import { useActionState } from 'react'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { Loader2, AlertCircle } from 'lucide-react'

import type { CollectionActionState } from '@/lib/actions/editorial/collections'
import type { ArticleActionState } from '@/lib/actions/editorial/articles'
import type { GuideActionState } from '@/lib/actions/editorial/guides'
import {
  KIT_ALERT,
  KIT_APPROVE,
  KIT_FIELD,
  KIT_LABEL,
  KIT_SECONDARY,
  KIT_WORDS,
} from '@/components/admin/refresh/buttons'
import { FormHint, KIT_NO_EXAMPLE, KIT_TICK, OptionalMark } from '@/components/admin/refresh/form'

// ─── Shared field styles ──────────────────────────────────────────────────────

const inputCls = `w-full h-11 border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/60 ${KIT_FIELD} ${KIT_NO_EXAMPLE}`

const textareaCls = `w-full border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/60 resize-y ${KIT_FIELD} ${KIT_NO_EXAMPLE}`

/** `next` replaces the hint where it reads better; `example` is what the placeholder said. */
function Field({
  id,
  label,
  hint,
  next,
  example,
  required = false,
  children,
}: {
  id: string
  label: string
  hint?: string
  next?: string
  example?: string
  required?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1">
      <div>
        <label htmlFor={id} className={`block font-subhead mb-1 ${KIT_LABEL}`}>
          {label}
          {required ? null : <OptionalMark />}
        </label>
        <FormHint id={`${id}-hint`} text={next ?? hint} example={example} />
      </div>
      {children}
    </div>
  )
}

// ─── Collection form ──────────────────────────────────────────────────────────

type CollectionFormAction = (
  prev: CollectionActionState,
  formData: FormData
) => Promise<CollectionActionState>

interface CollectionFormProps {
  action: CollectionFormAction
  defaultValues?: {
    id?: string
    title?: string
    slug?: string
    subtitle?: string | null
    description?: string | null
    body?: string | null
    cover_image_path?: string | null
    is_active?: boolean
  }
  redirectOnSuccess?: string
}

export function CollectionAdminForm({
  action,
  defaultValues,
  redirectOnSuccess,
}: CollectionFormProps) {
  const [state, formAction, isPending] = useActionState(action, null)
  const router = useRouter()

  useEffect(() => {
    if (state && 'success' in state && redirectOnSuccess) {
      router.push(redirectOnSuccess)
    }
  }, [state, redirectOnSuccess, router])

  return (
    <form action={formAction} className="space-y-5">
      {defaultValues?.id && <input type="hidden" name="id" value={defaultValues.id} />}

      {state && 'error' in state && (
        <div role="alert" className={`flex items-start gap-2 ${KIT_ALERT}`}>
          <AlertCircle className="flex-shrink-0 mt-0.5 size-5 text-[#9E2A2A]" aria-hidden="true" />
          <p className={`font-body ${KIT_WORDS}`}>{state.error}</p>
        </div>
      )}

      <Field id="title" label="Title" required example="Best Brunch Spots in Atlanta">
        <input
          aria-describedby="title-hint"
          id="title"
          name="title"
          type="text"
          required
          maxLength={200}
          defaultValue={defaultValues?.title ?? ''}
          placeholder="e.g. Best Brunch Spots in Atlanta"
          className={inputCls}
        />
      </Field>

      <Field
        id="slug"
        label="Slug"
        hint="Auto-generated from title if left blank. Use only lowercase letters, numbers, and hyphens."
        example="best-brunch-spots-atlanta"
      >
        <input
          aria-describedby="slug-hint"
          id="slug"
          name="slug"
          type="text"
          maxLength={200}
          defaultValue={defaultValues?.slug ?? ''}
          placeholder="best-brunch-spots-atlanta"
          className={inputCls}
        />
      </Field>

      <Field
        id="subtitle"
        label="Subtitle"
        hint="A short deck shown under the title in the hero."
        example="Ten spots that define how Atlanta eats"
      >
        <input
          aria-describedby="subtitle-hint"
          id="subtitle"
          name="subtitle"
          type="text"
          maxLength={300}
          defaultValue={defaultValues?.subtitle ?? ''}
          placeholder="Ten spots that define how Atlanta eats"
          className={inputCls}
        />
      </Field>

      <Field
        id="description"
        label="Description"
        hint="Used for SEO and link previews. Keep it short."
        next="Used for search results and link previews. Keep it short."
      >
        <textarea
          aria-describedby="description-hint"
          id="description"
          name="description"
          rows={2}
          defaultValue={defaultValues?.description ?? ''}
          placeholder="A short description of this collection…"
          className={textareaCls}
        />
      </Field>

      <Field
        id="body"
        label="Intro Narrative"
        hint="The story that opens the collection. Use ## for headings, ### for sub-headings, > for block quotes. Double line breaks create new paragraphs."
      >
        <textarea
          aria-describedby="body-hint"
          id="body"
          name="body"
          rows={10}
          defaultValue={defaultValues?.body ?? ''}
          placeholder="Set the scene for this collection…"
          className={textareaCls}
        />
      </Field>

      <Field
        id="cover_image_path"
        label="Cover Image"
        hint="Optional. A full image URL or Supabase Storage path for the hero banner."
        next="A full image URL or a Supabase Storage path for the hero banner."
        example="https://example.com/photo.jpg"
      >
        <input
          aria-describedby="cover_image_path-hint"
          id="cover_image_path"
          name="cover_image_path"
          type="text"
          defaultValue={defaultValues?.cover_image_path ?? ''}
          placeholder="https://… or storage/path.jpg"
          className={inputCls}
        />
      </Field>

      <label className="flex items-center gap-3 cursor-pointer min-h-11">
        <input
          type="checkbox"
          name="is_active"
          defaultChecked={defaultValues?.is_active ?? true}
          className={`rounded border-charcoal/30 ${KIT_TICK}`}
        />
        <span className={`font-body ${KIT_WORDS}`}>
          Active · Shows on the Public Collections Page
        </span>
      </label>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={isPending}
          className={`disabled:cursor-not-allowed font-subhead transition-colors ${KIT_APPROVE}`}
        >
          {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {isPending ? 'Saving…' : 'Save Collection'}
        </button>
      </div>
    </form>
  )
}

// ─── Article / BLACQLight form ─────────────────────────────────────────────────

type ArticleFormAction = (
  prev: ArticleActionState,
  formData: FormData
) => Promise<ArticleActionState>

interface ArticleFormProps {
  action: ArticleFormAction
  defaultValues?: {
    id?: string
    title?: string
    slug?: string
    subtitle?: string | null
    body?: string | null
    author_name?: string
    meta_description?: string | null
    tags?: string[] | null
    status?: string
  }
  redirectOnSuccess?: string
}

export function ArticleAdminForm({ action, defaultValues, redirectOnSuccess }: ArticleFormProps) {
  const [state, formAction, isPending] = useActionState(action, null)
  const router = useRouter()

  useEffect(() => {
    if (state && 'success' in state && redirectOnSuccess) {
      router.push(redirectOnSuccess)
    }
  }, [state, redirectOnSuccess, router])

  const isPublished = defaultValues?.status === 'published'

  return (
    <form action={formAction} className="space-y-5">
      {defaultValues?.id && <input type="hidden" name="id" value={defaultValues.id} />}

      {state && 'error' in state && (
        <div role="alert" className={`flex items-start gap-2 ${KIT_ALERT}`}>
          <AlertCircle className="flex-shrink-0 mt-0.5 size-5 text-[#9E2A2A]" aria-hidden="true" />
          <p className={`font-body ${KIT_WORDS}`}>{state.error}</p>
        </div>
      )}

      <Field id="title" label="Title" required>
        <input
          aria-describedby="title-hint"
          id="title"
          name="title"
          type="text"
          required
          maxLength={200}
          defaultValue={defaultValues?.title ?? ''}
          placeholder="Article headline"
          className={inputCls}
        />
      </Field>

      <Field
        id="slug"
        label="Slug"
        hint="Auto-generated from title if left blank."
        example="article-slug"
      >
        <input
          aria-describedby="slug-hint"
          id="slug"
          name="slug"
          type="text"
          maxLength={200}
          defaultValue={defaultValues?.slug ?? ''}
          placeholder="article-slug"
          className={inputCls}
        />
      </Field>

      <Field id="subtitle" label="Subtitle" next="A short line shown under the title.">
        <input
          aria-describedby="subtitle-hint"
          id="subtitle"
          name="subtitle"
          type="text"
          maxLength={300}
          defaultValue={defaultValues?.subtitle ?? ''}
          placeholder="A short deck / subheadline"
          className={inputCls}
        />
      </Field>

      <Field id="author_name" label="Author">
        <input
          aria-describedby="author_name-hint"
          id="author_name"
          name="author_name"
          type="text"
          maxLength={100}
          defaultValue={defaultValues?.author_name ?? 'The BLACQList Team'}
          className={inputCls}
        />
      </Field>

      <Field
        id="body"
        label="Body"
        hint="Use ## for headings, ### for sub-headings, > for block quotes. Double line breaks create new paragraphs. Start with a :::summary list to turn on the photo layout. Every layout mark is listed in lib/editorial/blocks.ts."
      >
        <textarea
          aria-describedby="body-hint"
          id="body"
          name="body"
          rows={16}
          defaultValue={defaultValues?.body ?? ''}
          placeholder="Write your article here…"
          className={textareaCls}
        />
      </Field>

      <Field id="tags" label="Tags" hint="Comma-separated, e.g. Atlanta, Food, Culture">
        <input
          aria-describedby="tags-hint"
          id="tags"
          name="tags"
          type="text"
          defaultValue={defaultValues?.tags?.join(', ') ?? ''}
          placeholder="Atlanta, Food, Culture"
          className={inputCls}
        />
      </Field>

      <Field
        id="meta_description"
        label="Meta Description"
        hint="Used for SEO. Keep under 160 characters."
        next="Used for search results. Up to 160 characters."
      >
        <textarea
          aria-describedby="meta_description-hint"
          id="meta_description"
          name="meta_description"
          rows={2}
          maxLength={160}
          defaultValue={defaultValues?.meta_description ?? ''}
          className={textareaCls}
        />
      </Field>

      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <button
          type="submit"
          name="action"
          value="save"
          disabled={isPending}
          className={`disabled:cursor-not-allowed font-subhead transition-colors ${isPublished ? KIT_APPROVE : KIT_SECONDARY}`}
        >
          {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {isPublished ? 'Save Changes' : 'Save Draft'}
        </button>
        {isPublished ? (
          <button
            type="submit"
            name="action"
            value="unpublish"
            disabled={isPending}
            className={`font-subhead transition-colors ${KIT_SECONDARY}`}
          >
            Unpublish
          </button>
        ) : (
          <button
            type="submit"
            name="action"
            value="publish"
            disabled={isPending}
            className={`disabled:cursor-not-allowed font-subhead transition-colors ${KIT_APPROVE}`}
          >
            {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Publish
          </button>
        )}
      </div>
    </form>
  )
}

// ─── Guide form ───────────────────────────────────────────────────────────────

type GuideFormAction = (prev: GuideActionState, formData: FormData) => Promise<GuideActionState>

interface GuideFormProps {
  action: GuideFormAction
  defaultValues?: {
    id?: string
    title?: string
    slug?: string
    subtitle?: string | null
    description?: string | null
    city?: string | null
    meta_description?: string | null
    status?: string
  }
  redirectOnSuccess?: string
}

export function GuideAdminForm({ action, defaultValues, redirectOnSuccess }: GuideFormProps) {
  const [state, formAction, isPending] = useActionState(action, null)
  const router = useRouter()

  useEffect(() => {
    if (state && 'success' in state && redirectOnSuccess) {
      router.push(redirectOnSuccess)
    }
  }, [state, redirectOnSuccess, router])

  const isPublished = defaultValues?.status === 'published'

  return (
    <form action={formAction} className="space-y-5">
      {defaultValues?.id && <input type="hidden" name="id" value={defaultValues.id} />}

      {state && 'error' in state && (
        <div role="alert" className={`flex items-start gap-2 ${KIT_ALERT}`}>
          <AlertCircle className="flex-shrink-0 mt-0.5 size-5 text-[#9E2A2A]" aria-hidden="true" />
          <p className={`font-body ${KIT_WORDS}`}>{state.error}</p>
        </div>
      )}

      <Field id="title" label="Title" required example="Atlanta City Guide">
        <input
          aria-describedby="title-hint"
          id="title"
          name="title"
          type="text"
          required
          maxLength={200}
          defaultValue={defaultValues?.title ?? ''}
          placeholder="e.g. Atlanta City Guide"
          className={inputCls}
        />
      </Field>

      <Field
        id="slug"
        label="Slug"
        hint="Auto-generated from title if left blank."
        example="atlanta-city-guide"
      >
        <input
          aria-describedby="slug-hint"
          id="slug"
          name="slug"
          type="text"
          maxLength={200}
          defaultValue={defaultValues?.slug ?? ''}
          placeholder="atlanta-city-guide"
          className={inputCls}
        />
      </Field>

      <Field id="subtitle" label="Subtitle" example="Your insider guide to Black-owned Atlanta">
        <input
          aria-describedby="subtitle-hint"
          id="subtitle"
          name="subtitle"
          type="text"
          maxLength={300}
          defaultValue={defaultValues?.subtitle ?? ''}
          placeholder="Your insider guide to Black-owned Atlanta"
          className={inputCls}
        />
      </Field>

      <Field id="city" label="City" example="Atlanta">
        <input
          aria-describedby="city-hint"
          id="city"
          name="city"
          type="text"
          maxLength={100}
          defaultValue={defaultValues?.city ?? ''}
          placeholder="Atlanta"
          className={inputCls}
        />
      </Field>

      <Field id="description" label="Description">
        <textarea
          aria-describedby="description-hint"
          id="description"
          name="description"
          rows={4}
          defaultValue={defaultValues?.description ?? ''}
          placeholder="Introductory description for this guide…"
          className={textareaCls}
        />
      </Field>

      <Field
        id="meta_description"
        label="Meta Description"
        hint="Used for SEO. Keep under 160 characters."
        next="Used for search results. Up to 160 characters."
      >
        <textarea
          aria-describedby="meta_description-hint"
          id="meta_description"
          name="meta_description"
          rows={2}
          maxLength={160}
          defaultValue={defaultValues?.meta_description ?? ''}
          className={textareaCls}
        />
      </Field>

      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <button
          type="submit"
          name="action"
          value="save"
          disabled={isPending}
          className={`disabled:cursor-not-allowed font-subhead transition-colors ${isPublished ? KIT_APPROVE : KIT_SECONDARY}`}
        >
          {isPublished ? 'Save Changes' : 'Save Draft'}
        </button>
        {isPublished ? (
          <button
            type="submit"
            name="action"
            value="unpublish"
            disabled={isPending}
            className={`font-subhead transition-colors ${KIT_SECONDARY}`}
          >
            Unpublish
          </button>
        ) : (
          <button
            type="submit"
            name="action"
            value="publish"
            disabled={isPending}
            className={`disabled:cursor-not-allowed font-subhead transition-colors ${KIT_APPROVE}`}
          >
            {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Publish
          </button>
        )}
      </div>
    </form>
  )
}
