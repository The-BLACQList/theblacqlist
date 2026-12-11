'use client'

// Ticket 211: Department and Type on the seller product form. Both are
// required for new items; the type list follows the department.

import { useState } from 'react'

import {
  DEPARTMENT_LABELS,
  DEPARTMENT_TYPES,
  PRODUCT_DEPARTMENTS,
  isProductDepartment,
} from '@/lib/marketplace/departments'

const selectCls =
  'w-full h-10 rounded-lg border border-charcoal/20 bg-white px-3 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold disabled:bg-[#f5f5f7]'

export function DepartmentTypeFields({
  defaultDepartment,
  defaultType,
  errors,
  onChange,
}: {
  defaultDepartment?: string
  defaultType?: string
  errors: Partial<Record<string, string>>
  /** Ticket 222: the editor shows restricted-item conditions as these change. */
  onChange?: (department: string, type: string) => void
}) {
  const [department, setDepartment] = useState(defaultDepartment ?? '')
  const [type, setType] = useState(defaultType ?? '')
  const types = isProductDepartment(department) ? DEPARTMENT_TYPES[department] : []

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="space-y-1">
        <label htmlFor="department" className="block font-subhead text-sm font-semibold text-brand-black">
          Department{' '}
          <span aria-hidden="true" className="text-red-500">
            *
          </span>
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
          aria-describedby={errors.department ? 'department-error' : undefined}
        >
          <option value="">Choose a department</option>
          {PRODUCT_DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {DEPARTMENT_LABELS[d]}
            </option>
          ))}
        </select>
        {errors.department && (
          <p id="department-error" role="alert" className="font-body text-xs text-red-600">
            {errors.department}
          </p>
        )}
      </div>
      <div className="space-y-1">
        <label htmlFor="product_type" className="block font-subhead text-sm font-semibold text-brand-black">
          Type{' '}
          <span aria-hidden="true" className="text-red-500">
            *
          </span>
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
          aria-describedby={errors.product_type ? 'product-type-error' : undefined}
        >
          <option value="">{types.length ? 'Choose a type' : 'Choose a department first'}</option>
          {types.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        {errors.product_type && (
          <p id="product-type-error" role="alert" className="font-body text-xs text-red-600">
            {errors.product_type}
          </p>
        )}
      </div>
    </div>
  )
}
