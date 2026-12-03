// =============================================================================
// Reading a picked file's own size in the browser (ticket 311)
// =============================================================================
// The photo and video checks need the original's size before anything is
// compressed or sent. Both helpers answer null when the browser cannot decode
// the file (a HEIC on a desktop browser, a codec it lacks). The checks then
// step aside: the upload route still refuses a too-small image.
//
// Browser only: call from an event handler, never during render.
// =============================================================================

export interface MediaSize {
  width: number
  height: number
}

export interface VideoInfo extends MediaSize {
  /** Seconds, or null when the browser cannot tell. */
  duration: number | null
}

/** The picked image's own width and height. */
export function readImageSize(file: File): Promise<MediaSize | null> {
  return new Promise((resolve) => {
    const img = new window.Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img.naturalWidth > 0 ? { width: img.naturalWidth, height: img.naturalHeight } : null)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(null)
    }
    img.src = url
  })
}

/** The picked video's frame size and length, read from its metadata only. */
export function readVideoInfo(file: File, timeoutMs = 8000): Promise<VideoInfo | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video')
    const url = URL.createObjectURL(file)
    let settled = false
    const finish = (info: VideoInfo | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
      resolve(info)
    }
    const timer = setTimeout(() => finish(null), timeoutMs)
    video.preload = 'metadata'
    video.muted = true
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : null
      finish(
        video.videoWidth > 0
          ? { width: video.videoWidth, height: video.videoHeight, duration }
          : null
      )
    }
    video.onerror = () => finish(null)
    video.src = url
  })
}
