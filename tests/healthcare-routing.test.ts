/**
 * Ticket 295: Black-owned medical practices.
 *
 * The first rows in the healthcare subcategories arrived with this ticket, so
 * the usual medical searches must land on the right subcategory first and not
 * drift to the wellness, beauty or kids neighbours.
 */
import { describe, expect, it } from 'vitest'

import { matchCategories, type AssistCategory } from '@/lib/search/assist'
import { schemaTypeFor } from '@/lib/listings/jsonLd'

const HEALTH = 'c0000001-0000-0000-0000-000000000014'
const WELL = 'c0000001-0000-0000-0000-000000000003'
const KIDS = 'c0000001-0000-0000-0000-000000000011'
const BEAUTY = 'c0000001-0000-0000-0000-000000000002'

const child = (parentId: string) => (pair: string[]) => ({
  id: pair[1]!,
  name: pair[0]!,
  slug: pair[1]!,
  parentId,
})

const CATS: AssistCategory[] = [
  { id: HEALTH, name: 'Healthcare', slug: 'healthcare', parentId: null },
  { id: WELL, name: 'Wellness & Health', slug: 'wellness-health', parentId: null },
  { id: KIDS, name: 'Childcare & Family', slug: 'childcare-family', parentId: null },
  { id: BEAUTY, name: 'Beauty & Grooming', slug: 'beauty-grooming', parentId: null },
  ...[
    ['Primary Care Physicians', 'primary-care-physicians'],
    ['Dentists', 'dentists'],
    ['Vision & Optometry', 'vision-optometry'],
    ['Urgent Care', 'urgent-care'],
    ['Mental & Behavioral Health', 'mental-behavioral-health'],
    ['Specialty Medicine', 'specialty-medicine'],
    ['Telehealth Services', 'telehealth-services'],
    ['Pharmacies', 'pharmacies'],
  ].map(child(HEALTH)),
  ...[
    ['Mental Health & Therapy', 'mental-health-therapy'],
    ['Chiropractic & Physical Therapy', 'chiropractic-physical-therapy'],
    ['Holistic & Integrative Health', 'holistic-integrative-health'],
  ].map(child(WELL)),
  ...[['Pediatric Healthcare', 'pediatric-healthcare']].map(child(KIDS)),
  ...[['Estheticians & Skincare', 'estheticians-skincare']].map(child(BEAUTY)),
]
const top = (q: string) => matchCategories(q, CATS)[0]?.category.slug

describe('healthcare search routing', () => {
  it.each([
    ['black dentist', 'dentists'],
    ['orthodontist', 'dentists'],
    ['family doctor', 'primary-care-physicians'],
    ['primary care doctor', 'primary-care-physicians'],
    ['internal medicine', 'primary-care-physicians'],
    ['ob-gyn', 'specialty-medicine'],
    ['obgyn', 'specialty-medicine'],
    ['gynecologist', 'specialty-medicine'],
    ['dermatologist', 'specialty-medicine'],
    ['cardiologist', 'specialty-medicine'],
    ['pediatrician', 'pediatric-healthcare'],
    ['eye doctor', 'vision-optometry'],
    ['optometrist', 'vision-optometry'],
    ['pharmacy', 'pharmacies'],
    ['obstetrician', 'specialty-medicine'],
    ['psychiatrist', 'mental-behavioral-health'],
    ['psychologist', 'mental-behavioral-health'],
    // Counseling practices sit under Wellness, where these words already point.
    ['therapist', 'mental-health-therapy'],
    ['counseling', 'mental-health-therapy'],
    ['urgent care', 'urgent-care'],
    ['telehealth', 'telehealth-services'],
  ])('"%s" points at %s first', (q, slug) => {
    expect(top(q)).toBe(slug)
  })

  it('gives every healthcare subcategory a medical schema.org type', () => {
    for (const c of CATS.filter((c) => c.parentId === HEALTH)) {
      expect(schemaTypeFor(c.slug)).not.toBe('LocalBusiness')
    }
  })
})
