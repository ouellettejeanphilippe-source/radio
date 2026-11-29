import { useEffect, useState } from 'react'

// What the app keeps between visits, in localStorage, as JSON. Blocked or full storage never
// breaks the app: a read falls back, a write is skipped.

export function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

export function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage full or blocked: the value holds for this visit.
  }
}

// State that is kept between visits: read once (through `adapt`, for values an older version
// stored differently), written back whenever it changes.
export function useStored(key, fallback, adapt) {
  const state = useState(() => (adapt ? adapt(readJson(key, fallback)) : readJson(key, fallback)))
  const value = state[0]
  useEffect(() => writeJson(key, value), [key, value])
  return state
}
