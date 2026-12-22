// Limits shared by the site import actions and the step 0 screen (ticket 127).
// They live here because a 'use server' file may export only async functions.

/** Logo, cover, and up to four gallery photos in one go. */
export const MAX_PHOTOS_PER_IMPORT = 6

/** Most photos one read offers. Here, not in read-site, so client code can use it without the HTML parser. */
export const MAX_PHOTO_CANDIDATES = 24

/** Most photos one read offers when it reads more than one page (ticket 396). */
export const MAX_MERGED_PHOTO_CANDIDATES = 36
