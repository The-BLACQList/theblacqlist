import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import type { ErrorEvent } from '@sentry/nextjs'
import { isInAppBrowserNoise } from '@/lib/observability/sentry-noise'

type Frame = { filename: string; function?: string }
function event(value: string, frames: Frame[]): ErrorEvent {
  return {
    exception: { values: [{ type: 'Error', value, stacktrace: { frames } }] },
  } as unknown as ErrorEvent
}

// Sentry issue 497e05c8 (10 Dec, /discover, Facebook app on Android), frames
// oldest first as Sentry stores them.
const FACEBOOK_FRAMES: Frame[] = [
  { filename: 'app:///_next/static/immutable/chunks/0i4enx5qtikpt.js', function: 'n' },
  { filename: 'app://navigation_performance_logger_android', function: 'None' },
  { filename: 'app://navigation_performance_logger_android', function: 'sendJsBlockingTimeMessage' },
  { filename: 'app://navigation_performance_logger_android', function: 'sendDataToNative' },
]

describe('isInAppBrowserNoise (358)', () => {
  it('drops the Facebook Android "Java object is gone" error', () => {
    expect(
      isInAppBrowserNoise(event('Error invoking postMessage: Java object is gone', FACEBOOK_FRAMES)),
    ).toBe(true)
  })

  it('drops any error thrown inside the injected logger script', () => {
    expect(isInAppBrowserNoise(event('Something else', FACEBOOK_FRAMES))).toBe(true)
  })

  it('drops the Java-bridge message even without a stack', () => {
    expect(isInAppBrowserNoise(event('Java object is gone', []))).toBe(true)
  })

  it('keeps an error thrown in our own code, even if the logger is lower in the stack', () => {
    const ours: Frame[] = [
      { filename: 'app://navigation_performance_logger_android' },
      { filename: 'app:///_next/static/immutable/chunks/0i4enx5qtikpt.js' },
    ]
    expect(isInAppBrowserNoise(event("Cannot read properties of undefined (reading 'id')", ours))).toBe(false)
  })

  it('keeps ordinary errors and events with no exception', () => {
    expect(isInAppBrowserNoise(event('Load failed', []))).toBe(false)
    expect(isInAppBrowserNoise({} as ErrorEvent)).toBe(false)
  })

  it('is wired into the client Sentry init ahead of scrubPii', () => {
    const src = readFileSync('instrumentation-client.ts', 'utf8')
    expect(src).toMatch(/beforeSend: \(event\) => \(isInAppBrowserNoise\(event\) \? null : scrubPii\(event\)\)/)
  })
})
