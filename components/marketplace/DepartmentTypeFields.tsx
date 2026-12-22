'use client'

// Ticket 211: Department and Type on the seller product form. Both are
// required for new items; the type list follows the department.

import { useState } from 'react'

import { RequiredTag } from '@/components/forms/Field'
import { FieldErrorText } from '@/components/signed-in/shop/FieldErrorText'
import { N_HINT, N_INPUT, N_LABEL } from '@/components/signed-in/shop/look'
import { cn } from '@/lib/utils'

import {
  DEPARTMENT_LABELS,
  DEPARTMENT_TYPES,
  PRODUCT_DEPARTMENTS,
  isProductDepartment,
  type ProductDepartment,
} from '@/lib/marketplace/departments'

const selectCls = cn(
  'w-full h-10 rounded-lg border border-charcoal/20 bg-white px-3 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold disabled:bg-[#f5f5f7]',
  N_INPUT,
  'look-new:disabled:bg-[#ECEBEF] look-new:aria-[invalid=true]:border-2 look-new:aria-[invalid=true]:border-[#9E2A2A]'
)
const labelCls = cn('block font-subhead text-sm font-semibold text-brand-black', N_LABEL)

export function DepartmentTypeFields({
  defaultDepartment,
  defaultType,
  errors,
  onChange,
  departments = PRODUCT_DEPARTMENTS,
  note,
}: {
  defaultDepartment?: string
  defaultType?: string
  errors: Partial<Record<string, string>>
  /** The departments to offer. The seller editor leaves out closed ones. */
  departments?: readonly ProductDepartment[]
  /** A quiet line under the department picker. */
  note?: string
  /** Ticket 222: the editor shows restricted-item conditions as these change. */
  onChange?: (department: string, type: string) => void
}) {
  // A product saved before a department closed starts blank, so it is re-picked.
  const [department, setDepartment] = useState(
    defaultDepartment && (departments as readonly string[]).includes(defaultDepartment)
      ? defaultDepartment
      : ''
  )
  const [type, setType] = useState(defaultType ?? '')
  const types = isProductDepartment(department) ? DEPARTMENT_TYPES[department] : []

  return (
    <div className="look-new:@container">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 look-new:@max-md:grid-cols-1">
        <div className="space-y-1">
          <label htmlFor="department" className={labelCls}>
            Department
            <RequiredTag />
          </label>
          <select
            id="department"
            name="department"
            required
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value)
              setType('')
              onChange?.(e.target.value, '')
            }}
            className={selectCls}
            aria-invalid={errors.department ? true : undefined}
            aria-describedby={errors.department ? 'department-error' : undefined}
          >
            <option value="">Choose a department</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {DEPARTMENT_LABELS[d]}
              </option>
            ))}
          </select>
          {note && (
            <p className={cn('font-body text-xs text-charcoal-faint', N_HINT)} data-department-note>
              {note}
            </p>
          )}
          <FieldErrorText id="department-error" text={errors.department} />
        </div>
        <div className="space-y-1">
          <label htmlFor="product_type" className={labelCls}>
            Type
            <RequiredTag />
          </label>
          <select
            id="product_type"
            name="product_type"
            required
            disabled={types.length === 0}
            value={type}
            onChange={(e) => {
              setType(e.target.value)
              onChange?.(department, e.target.value)
            }}
            className={selectCls}
            aria-invalid={errors.product_type ? true : undefined}
            aria-describedby={errors.product_type ? 'product-type-error' : undefined}
          >
            <option value="">{types.length ? 'Choose a type' : 'Choose a department first'}</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <FieldErrorText id="product-type-error" text={errors.product_type} />
        </div>
      </div>
    </div>
  )
}
