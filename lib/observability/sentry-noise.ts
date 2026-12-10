import type { ErrorEvent } from '@sentry/nextjs'

// Errors thrown by code an app's in-app browser injects into our pages, not by
// The BLACQList's own code (ticket 358). The Facebook and Instagram apps on
// Android add a "navigation_performance_logger_android" script that talks to
// the app through a Java bridge; when the app tears that bridge down while the
// page is still open, the script throws "Error invoking postMessage: Java
// object is gone". Nothing on our side can fix or cause it, so it is dropped
// before it reaches Sentry. Kept narrow on purpose: an error is dropped only
// when the frame that threw it lives in an injected script, or its message is
// the Android Java-bridge one (our code has no Java bridge).

const INJECTED_SCRIPTS = [/^app:\/\/navigation_performance_logger/]
const BRIDGE_GONE = /Java object is gone/

export function isInAppBrowserNoise(event: ErrorEvent): boolean {
  for (const ex of event.exception?.values ?? []) {
    if (typeof ex.value === 'string' && BRIDGE_GONE.test(ex.value)) return true
    const frames = ex.stacktrace?.frames ?? []
    // Sentry lists frames oldest first, so the last one is where it was thrown.
    const thrownAt = frames[frames.length - 1]?.filename
    if (thrownAt && INJECTED_SCRIPTS.some((re) => re.test(thrownAt))) return true
  }
  return false
}
