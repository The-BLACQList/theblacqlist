// Ticket 211: Shop departments and the product types inside each.
//
// The seven product departments are fixed in the database (CHECK on
// marketplace_products.department and directory_products.department, migration
// 20261221000000). Services are the eighth department on the bar, but only in
// code: they live in marketplace_services and have no column.
//
// The order is the department bar's order (Round 3 S1 B, ticket 215).

export const PRODUCT_DEPARTMENTS = [
  'grocery_pantry',
  'produce_meat_seafood',
  'beauty_hair',
  'clothing_shoes',
  'home_kitchen',
  'kids_baby',
  'health_wellness',
] as const

export type ProductDepartment = (typeof PRODUCT_DEPARTMENTS)[number]
export type Department = ProductDepartment | 'services'

export const DEPARTMENT_LABELS: Record<Department, string> = {
  grocery_pantry: 'Grocery & Pantry',
  produce_meat_seafood: 'Produce, Meat & Seafood',
  beauty_hair: 'Beauty & Hair',
  clothing_shoes: 'Clothing & Shoes',
  home_kitchen: 'Home & Kitchen',
  kids_baby: 'Kids & Baby',
  health_wellness: 'Health & Wellness',
  services: 'Services',
}

/**
 * Track 3 (founder, 2026-12-16): fresh produce, meat and seafood can't be sold
 * online, so for shoppers that department is where to buy fresh from
 * Black-owned farms, grocers and markets nearby. The bar and the page call it
 * this; sellers and the directory keep DEPARTMENT_LABELS.
 */
export const FRESH_DEPARTMENT: ProductDepartment = 'produce_meat_seafood'
export const FRESH_LABEL = 'Fresh Near You'

/** The department as shoppers see it. */
export function shopperDepartmentLabel(d: Department): string {
  return d === FRESH_DEPARTMENT ? FRESH_LABEL : DEPARTMENT_LABELS[d]
}

/** The bar's order for shoppers: things to buy here first, Fresh Near You and Services last. */
export const SHOPPER_DEPARTMENTS: readonly Department[] = [
  ...PRODUCT_DEPARTMENTS.filter((d) => d !== 'produce_meat_seafood'),
  'produce_meat_seafood',
  'services',
]

/** Every department in bar order, Services last. */
export const ALL_DEPARTMENTS: readonly Department[] = [...PRODUCT_DEPARTMENTS, 'services']

/** The types a seller or admin can pick inside each product department. */
export const DEPARTMENT_TYPES: Record<ProductDepartment, readonly string[]> = {
  grocery_pantry: [
    'Sauces & Condiments',
    'Spices & Seasonings',
    'Baking & Breakfast',
    'Snacks & Sweets',
    'Coffee & Tea',
    'Drinks',
    'Pantry Staples',
  ],
  produce_meat_seafood: ['Produce', 'Meat & Poultry', 'Seafood', 'Eggs & Dairy'],
  beauty_hair: ['Hair Care', 'Skin & Body', 'Makeup', 'Fragrance', 'Nails', 'Tools & Accessories'],
  clothing_shoes: ['Women', 'Men', 'Unisex', 'Kids', 'Shoes', 'Bags & Accessories', 'Jewelry'],
  home_kitchen: ['Kitchen & Dining', 'Candles & Home Fragrance', 'Decor & Art', 'Bed & Bath', 'Cleaning', 'Books & Stationery'],
  kids_baby: ['Baby Care', 'Toys & Games', 'Books', 'Clothing'],
  health_wellness: ['Vitamins & Supplements', 'Personal Care', 'Fitness', 'Herbal & Tea'],
}

export function isProductDepartment(value: unknown): value is ProductDepartment {
  return typeof value === 'string' && (PRODUCT_DEPARTMENTS as readonly string[]).includes(value)
}

/** True when `type` is one of the department's types. */
export function isTypeInDepartment(department: ProductDepartment, type: string): boolean {
  return DEPARTMENT_TYPES[department].includes(type)
}

export type DepartmentFields = {
  department: ProductDepartment | null
  product_type: string | null
  errors: { department?: string; product_type?: string }
}

/**
 * Reads Department and Type from the seller product form. New items need both
 * (ticket 211). An edit needs a valid department; a type is checked when one is
 * sent, since items made before 211 have none yet.
 */
export function readDepartmentFields(formData: FormData, mode: 'create' | 'edit'): DepartmentFields {
  const rawDept = formData.get('department')?.toString().trim() ?? ''
  const rawType = formData.get('product_type')?.toString().trim() ?? ''
  const errors: DepartmentFields['errors'] = {}

  const department = isProductDepartment(rawDept) ? rawDept : null
  if (!department) errors.department = 'Choose a department.'

  let productType: string | null = rawType || null
  if (department && productType && !isTypeInDepartment(department, productType)) {
    errors.product_type = 'Choose a type from this department.'
    productType = null
  } else if (!productType && mode === 'create') {
    errors.product_type = 'Choose a type.'
  }

  return { department, product_type: productType, errors }
}
