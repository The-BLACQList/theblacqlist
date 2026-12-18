// =============================================================================
// Department and Type for an imported product, from what the store says
// =============================================================================
// Founder, 2026-12-18: "auto fill department and type based on context".
// Pure, so the checklist shows the guess in the browser and the server works
// it out again when it writes the draft.
//
//   1. The store's Type is exactly one of ours: that one.
//   2. Words: each of our types has a list of words. A word found in the
//      store's Type or Product Category counts most, then Tags, the title, and
//      the start of the description. The best type wins when it is clearly
//      ahead. A tie or a weak score is left for the AI (aiDepartment) and then
//      the owner.
//
// Clothing words pick Women, Men, Unisex or Kids by the words around them;
// with none, Unisex. The department closed to sellers is never picked.
// =============================================================================

import { DEPARTMENT_TYPES, isTypeInDepartment, type ProductDepartment } from '@/lib/marketplace/departments'
import { isClosedToSellers } from '@/lib/marketplace/prohibited'
import { matchProductType } from './shopify'
import type { DepartmentGuess, ImportedProduct } from './types'

export type GuessHow = 'type' | 'words'
export type Guess = DepartmentGuess & { how: GuessHow }

/** Clothing that isn't a shoe, bag or jewel. Its Type comes from the gender words. */
const APPAREL = 'apparel'

type Target = { department: ProductDepartment; productType: string } | typeof APPAREL

const WORDS: Array<[Target, string[]]> = [
  // Grocery & Pantry
  [{ department: 'grocery_pantry', productType: 'Sauces & Condiments' }, ['sauce', 'hot sauce', 'bbq sauce', 'barbecue sauce', 'condiment', 'ketchup', 'mustard', 'salsa', 'marinade', 'relish', 'chutney', 'dip', 'aioli', 'vinaigrette', 'salad dressing', 'pepper sauce', 'chili oil']],
  [{ department: 'grocery_pantry', productType: 'Spices & Seasonings' }, ['spice', 'seasoning', 'seasoning salt', 'dry rub', 'spice blend', 'spice rub', 'peppercorn', 'cajun seasoning', 'jerk seasoning', 'herb blend', 'curry powder', 'berbere']],
  [{ department: 'grocery_pantry', productType: 'Baking & Breakfast' }, ['pancake mix', 'waffle mix', 'cake mix', 'baking mix', 'cornbread mix', 'muffin mix', 'cookie mix', 'biscuit mix', 'flour', 'granola', 'oatmeal', 'grits', 'syrup', 'maple syrup', 'jam', 'jelly', 'preserve', 'cereal', 'baking']],
  [{ department: 'grocery_pantry', productType: 'Snacks & Sweets' }, ['snack', 'chip', 'cookie', 'candy', 'chocolate', 'popcorn', 'brownie', 'cake', 'pound cake', 'pie', 'cupcake', 'praline', 'caramel', 'fudge', 'toffee', 'gummy', 'jerky', 'trail mix', 'cracker', 'peanut', 'pecan', 'cheesecake', 'cobbler', 'sweet treat', 'snack box']],
  [{ department: 'grocery_pantry', productType: 'Coffee & Tea' }, ['coffee', 'espresso', 'coffee bean', 'whole bean', 'ground coffee', 'cold brew', 'tea', 'loose leaf tea', 'black tea', 'green tea', 'chai', 'matcha', 'tea blend', 'tea bag']],
  [{ department: 'grocery_pantry', productType: 'Drinks' }, ['drink', 'beverage', 'juice', 'lemonade', 'soda', 'kombucha', 'sorrel', 'cocktail mixer', 'mixer', 'cider', 'ginger beer', 'wine', 'sparkling water', 'punch']],
  [{ department: 'grocery_pantry', productType: 'Pantry Staples' }, ['rice', 'bean', 'pasta', 'cooking oil', 'olive oil', 'vinegar', 'grain', 'cornmeal', 'broth', 'honey', 'sugar', 'pantry', 'canned']],
  // Beauty & Hair
  [{ department: 'beauty_hair', productType: 'Hair Care' }, ['hair', 'shampoo', 'conditioner', 'leave in', 'leave in conditioner', 'deep conditioner', 'edge control', 'hair oil', 'hair butter', 'hair mask', 'hair growth', 'hair serum', 'hair gel', 'scalp', 'curl cream', 'curl', 'detangler', 'pomade', 'beard oil', 'beard balm', 'beard', 'bonnet', 'durag', 'wig', 'braid', 'loc', 'twist', 'natural hair']],
  [{ department: 'beauty_hair', productType: 'Skin & Body' }, ['skin', 'skincare', 'skin care', 'body butter', 'shea butter', 'shea', 'cocoa butter', 'lotion', 'body oil', 'soap', 'bar soap', 'black soap', 'body wash', 'scrub', 'body scrub', 'sugar scrub', 'face wash', 'cleanser', 'serum', 'face serum', 'moisturizer', 'cream', 'face cream', 'balm', 'lip balm', 'toner', 'face mask', 'sunscreen', 'bath salt', 'bath bomb', 'exfoliant', 'body']],
  [{ department: 'beauty_hair', productType: 'Makeup' }, ['makeup', 'lipstick', 'lip gloss', 'gloss', 'foundation', 'concealer', 'mascara', 'eyeshadow', 'eye shadow', 'eyeliner', 'blush', 'highlighter', 'bronzer', 'primer', 'setting powder', 'lash', 'false lash', 'brow', 'lip liner', 'cosmetic']],
  [{ department: 'beauty_hair', productType: 'Fragrance' }, ['perfume', 'cologne', 'body mist', 'parfum', 'eau de parfum', 'eau de toilette', 'perfume oil', 'body spray', 'attar']],
  [{ department: 'beauty_hair', productType: 'Nails' }, ['nail', 'nail polish', 'press on', 'press on nail', 'cuticle', 'cuticle oil', 'manicure', 'nail art']],
  [{ department: 'beauty_hair', productType: 'Tools & Accessories' }, ['makeup brush', 'hair brush', 'brush', 'comb', 'wide tooth comb', 'hair clip', 'clip', 'claw clip', 'sectioning clip', 'bobby pin', 'hair pin', 'hair accessory', 'styling accessory', 'scrunchie', 'headband', 'beauty blender', 'makeup sponge', 'hair tie', 'flat iron', 'hair dryer', 'roller', 'jade roller', 'gua sha', 'satin pillowcase']],
  // Clothing & Shoes
  [APPAREL, ['apparel', 'clothing', 'clothes', 'shirt', 't shirt', 'tshirt', 'tee', 'graphic tee', 'hoodie', 'sweatshirt', 'crewneck', 'dress', 'skirt', 'jacket', 'coat', 'pant', 'jean', 'legging', 'top', 'tank top', 'blouse', 'jogger', 'short', 'sweater', 'cardigan', 'romper', 'jumpsuit', 'sock', 'polo', 'vest', 'sweatpant', 'sweatsuit', 'tracksuit', 'kimono', 'kaftan', 'caftan', 'dashiki', 'underwear', 'bralette', 'bra', 'lingerie', 'swimsuit', 'bikini', 'outfit']],
  [{ department: 'clothing_shoes', productType: 'Shoes' }, ['shoe', 'sneaker', 'boot', 'sandal', 'slide', 'heel', 'high heel', 'loafer', 'slipper', 'footwear', 'mule', 'clog']],
  [{ department: 'clothing_shoes', productType: 'Bags & Accessories' }, ['bag', 'tote', 'tote bag', 'backpack', 'purse', 'handbag', 'clutch', 'wallet', 'belt', 'hat', 'cap', 'beanie', 'bucket hat', 'scarf', 'sunglass', 'headwrap', 'head wrap', 'keychain', 'pouch', 'crossbody', 'fanny pack', 'necktie', 'bow tie', 'glove']],
  [{ department: 'clothing_shoes', productType: 'Jewelry' }, ['jewelry', 'jewellery', 'necklace', 'earring', 'bracelet', 'ring', 'anklet', 'pendant', 'chain', 'waist bead', 'brooch', 'cuff', 'choker', 'hoop', 'charm']],
  // Home & Kitchen
  [{ department: 'home_kitchen', productType: 'Kitchen & Dining' }, ['kitchen', 'dining', 'mug', 'cup', 'plate', 'bowl', 'cutting board', 'serving board', 'charcuterie board', 'apron', 'utensil', 'spoon', 'spatula', 'tumbler', 'wine glass', 'napkin', 'placemat', 'coaster', 'tablecloth', 'cookware', 'skillet', 'dish towel', 'tea towel', 'oven mitt']],
  [{ department: 'home_kitchen', productType: 'Candles & Home Fragrance' }, ['candle', 'soy candle', 'scented candle', 'wick trimmer', 'candle snuffer', 'snuffer', 'candle accessory', 'wax melt', 'diffuser', 'reed diffuser', 'incense', 'room spray', 'linen spray', 'home fragrance', 'air freshener', 'car freshener', 'wick', 'sage', 'smudge']],
  [{ department: 'home_kitchen', productType: 'Decor & Art' }, ['decor', 'home decor', 'art', 'art print', 'wall art', 'print', 'poster', 'painting', 'canvas', 'frame', 'vase', 'throw pillow', 'pillow', 'sculpture', 'figurine', 'planter', 'ornament', 'wreath', 'rug', 'wall hanging', 'tapestry', 'photograph']],
  [{ department: 'home_kitchen', productType: 'Bed & Bath' }, ['bedding', 'towel', 'bath towel', 'sheet', 'sheet set', 'duvet', 'comforter', 'quilt', 'pillowcase', 'bath mat', 'shower curtain', 'robe', 'bathrobe', 'blanket', 'throw blanket']],
  [{ department: 'home_kitchen', productType: 'Cleaning' }, ['cleaning', 'cleaner', 'all purpose cleaner', 'detergent', 'laundry', 'laundry detergent', 'dish soap', 'disinfectant', 'broom', 'scrub brush']],
  [{ department: 'home_kitchen', productType: 'Books & Stationery' }, ['book', 'ebook', 'e book', 'cookbook', 'novel', 'notebook', 'journal', 'planner', 'printable', 'workbook', 'stationery', 'greeting card', 'card', 'sticker', 'pen', 'calendar', 'notepad', 'bookmark']],
  // Kids & Baby
  [{ department: 'kids_baby', productType: 'Baby Care' }, ['baby', 'baby lotion', 'baby wash', 'baby oil', 'diaper', 'diaper cream', 'diaper bag', 'teether', 'teething', 'bib', 'pacifier', 'baby wipe', 'newborn', 'swaddle']],
  [{ department: 'kids_baby', productType: 'Toys & Games' }, ['toy', 'game', 'board game', 'card game', 'puzzle', 'doll', 'plush toy', 'plushie', 'stuffed animal', 'building block', 'action figure', 'playset', 'rattle', 'teddy bear', 'flash card']],
  [{ department: 'kids_baby', productType: 'Books' }, ['children book', 'childrens book', 'kid book', 'kids book', 'picture book', 'board book', 'coloring book', 'activity book', 'storybook']],
  [{ department: 'kids_baby', productType: 'Clothing' }, ['onesie', 'bodysuit', 'baby clothes', 'baby outfit']],
  // Health & Wellness
  [{ department: 'health_wellness', productType: 'Vitamins & Supplements' }, ['vitamin', 'multivitamin', 'supplement', 'capsule', 'sea moss', 'sea moss gel', 'protein', 'protein powder', 'collagen', 'probiotic', 'ashwagandha', 'mineral', 'magnesium']],
  [{ department: 'health_wellness', productType: 'Personal Care' }, ['deodorant', 'toothpaste', 'toothbrush', 'floss', 'mouthwash', 'yoni', 'yoni steam', 'feminine care', 'feminine wash', 'intimate wash', 'feminine hygiene', 'vaginal', 'menstrual', 'menstrual cup', 'period', 'pad', 'tampon', 'panty liner', 'pantyliner', 'incontinence', 'razor', 'shaving', 'shave', 'aftershave', 'hand sanitizer', 'oral care']],
  [{ department: 'health_wellness', productType: 'Fitness' }, ['fitness', 'yoga', 'yoga mat', 'resistance band', 'workout', 'gym', 'dumbbell', 'kettlebell', 'jump rope', 'exercise']],
  [{ department: 'health_wellness', productType: 'Herbal & Tea' }, ['herbal tea', 'herb', 'tincture', 'detox', 'detox tea', 'wellness tea', 'sleep tea', 'tisane', 'moringa', 'elderberry', 'elderberry syrup', 'bitters']],
]

/** "Candles" and "candle" read the same; so do "Women's" and "women". */
function singular(word: string): string {
  // "cookies", "cookie" and "cooky" all read "cooky"; "pies" and "pie", "py".
  if (word.endsWith('ies') && word.length > 3) return `${word.slice(0, -3)}y`
  if (word.endsWith('ie')) return `${word.slice(0, -2)}y`
  if (word.length <= 3 || word.endsWith('ss') || word.endsWith('us')) return word
  if (/(ses|xes|zes|ches|shes)$/.test(word)) return word.slice(0, -2)
  if (word.endsWith('s')) return word.slice(0, -1)
  return word
}

/** Lowercase words, singular, with a space at each end so a phrase matches whole words. */
function words(text: string | null | undefined): string {
  const list = (text ?? '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(singular)
  return list.length ? ` ${list.join(' ')} ` : ''
}

const TABLE: Array<{ target: Target; phrases: Array<{ text: string; size: number }> }> = WORDS.map(([target, list]) => ({
  target,
  phrases: [...new Set(list.map((w) => words(w)))].filter(Boolean).map((text) => ({ text, size: text.trim().split(' ').length })),
}))

/** Where a word was found, and how much it counts there. */
type Field = { text: string; weight: number; /** The title's last word names the thing. */ endBonus?: boolean }

function fieldsOf(p: Pick<ImportedProduct, 'productType' | 'category' | 'tags' | 'name' | 'description'>): Field[] {
  // "Home & Garden > Decor > Home Fragrances > Candles": the last part says
  // what it is, the rest is the shelf around it.
  const path = (p.category ?? '').split('>').map((s) => s.trim()).filter(Boolean)
  return [
    { text: words(p.productType), weight: 4 },
    { text: words(path.at(-1)), weight: 4 },
    { text: words(path.slice(0, -1).join(' ')), weight: 1 },
    { text: words(p.tags.join(' . ')), weight: 3 },
    { text: words(p.name), weight: 2, endBonus: true },
    { text: words(p.description.slice(0, 400)), weight: 1 },
  ].filter((f) => f.text)
}

/** A type's score in one field: its best phrase there. Longer phrases are surer. */
function fieldScore(field: Field, phrases: Array<{ text: string; size: number }>): number {
  let best = 0
  for (const ph of phrases) {
    if (!field.text.includes(ph.text)) continue
    let score = field.weight * (1 + 0.25 * (ph.size - 1))
    if (field.endBonus && field.text.endsWith(ph.text)) score += 1
    best = Math.max(best, score)
  }
  return best
}

const MIN_SCORE = 2

/** Store items that aren't a thing on a shelf. */
const NEVER = ['gift card', 'e gift card', 'digital gift card', 'shipping protection', 'route package protection', 'tip']
/** A store's Type for pages dressed as products ("Content: Shop The Look"). */
const NEVER_TYPES = new Set([' content ', ' page ', ' landing page '])
/** Tags stores put on things shoppers can't buy. */
const NEVER_TAGS = ['no purchase', 'not for sale', 'cart qty disable']

const has = (text: string, list: string[]) => list.some((w) => text.includes(words(w)))

/** Which clothing Type, by the words around it. */
function apparelType(p: Pick<ImportedProduct, 'productType' | 'category' | 'tags' | 'name' | 'description'>): DepartmentGuess {
  const near = words([p.productType, p.category, p.tags.join(' . '), p.name].join(' . '))
  if (has(near, ['baby', 'infant', 'newborn', 'onesie'])) return { department: 'kids_baby', productType: 'Clothing' }
  if (has(near, ['kid', 'kids', 'youth', 'toddler', 'boy', 'girl', 'children', 'child'])) return { department: 'clothing_shoes', productType: 'Kids' }
  const women = has(near, ['women', 'woman', 'ladies', 'lady', 'her', 'maternity'])
  const men = has(near, ['men', 'man', 'his', 'him'])
  if (has(near, ['unisex']) || has(words(p.description.slice(0, 400)), ['unisex']) || (women && men)) {
    return { department: 'clothing_shoes', productType: 'Unisex' }
  }
  if (women) return { department: 'clothing_shoes', productType: 'Women' }
  if (men) return { department: 'clothing_shoes', productType: 'Men' }
  if (has(near, ['dress', 'skirt', 'blouse', 'bra', 'bralette', 'lingerie', 'bikini'])) return { department: 'clothing_shoes', productType: 'Women' }
  return { department: 'clothing_shoes', productType: 'Unisex' }
}

/** Department and Type from the product's own words, or null to leave for the AI and the owner. */
export function guessDepartmentType(
  p: Pick<ImportedProduct, 'productType' | 'category' | 'tags' | 'name' | 'description'>
): Guess | null {
  const exact = matchProductType(p.productType)
  if (exact) return { ...exact, how: 'type' }
  // Not a product of ours at all: left to the owner.
  if (has(words([p.productType, p.name].join(' . ')), NEVER)) return null
  if (NEVER_TYPES.has(words(p.productType)) || has(words(p.tags.join(' . ')), NEVER_TAGS)) return null

  const fields = fieldsOf(p)
  let best: { target: Target; score: number } | null = null
  let runnerUp = 0
  for (const row of TABLE) {
    const score = fields.reduce((sum, f) => sum + fieldScore(f, row.phrases), 0)
    if (!best || score > best.score) {
      runnerUp = best?.score ?? 0
      best = { target: row.target, score }
    } else if (score > runnerUp) runnerUp = score
  }
  if (!best || best.score < MIN_SCORE || best.score <= runnerUp) return null

  const picked = best.target === APPAREL ? apparelType(p) : best.target
  if (isClosedToSellers(picked.department) || !isTypeInDepartment(picked.department, picked.productType)) return null
  return { ...picked, how: 'words' }
}

/** An answer from outside (the AI, the browser) that names one of our open types. */
export function validGuess(value: unknown): DepartmentGuess | null {
  if (typeof value !== 'object' || value === null) return null
  const { department, productType } = value as Record<string, unknown>
  if (typeof department !== 'string' || typeof productType !== 'string') return null
  if (!(department in DEPARTMENT_TYPES) || isClosedToSellers(department)) return null
  const d = department as ProductDepartment
  return isTypeInDepartment(d, productType) ? { department: d, productType } : null
}

/** The guess the draft is written with: the words first, then the AI's. */
export function departmentFor(p: ImportedProduct): DepartmentGuess | null {
  const g = guessDepartmentType(p)
  if (g) return { department: g.department, productType: g.productType }
  return validGuess(p.aiGuess)
}
