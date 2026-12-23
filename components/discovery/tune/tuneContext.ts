'use client'

import { createContext, useContext } from 'react'

export interface DiscoverTuneState {
  /** Interest slugs as they are on screen, saved or on their way. */
  picked: readonly string[]
  /** For the category chips: the same, but it holds still while the Tune chips are open. */
  settled: readonly string[]
  /** They arrived with too few interests, so the Tune chips are standing in for the category chips. */
  tuning: boolean
  open: boolean
  /** They've tapped a chip on this visit. */
  touched: boolean
  error: string | null
  /** The newest taps are saved. */
  saved: boolean
  toggle: (slug: string) => void
  setEditing: (open: boolean) => void
}

export const DiscoverTuneContext = createContext<DiscoverTuneState | null>(null)

/** Null for a visitor, on the map, and wherever Personalized Discover is off. */
export const useDiscoverTune = () => useContext(DiscoverTuneContext)
