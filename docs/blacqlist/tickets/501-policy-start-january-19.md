# 501: New Policies Start January 19, 2027

**Founder, December 30, 2026:** "Yes, move the new policies' start to Tuesday, January 19, and I'll send the email by Monday, January 4. Show me the date change before it goes live." (typed in the Operations session)

## Why
The founder chose 14 full days' notice by email (ticket 475). The email had to go out by the end of December 28 for a January 12 start, and it didn't. Without this change the new text would switch on by itself on January 12, without the promised notice.

## Change
- `lib/legal/policyUpdate.ts`: `effectiveOnLabel` and `effectiveAt` move to January 19, 2027, midnight Eastern.
- The banners on `/privacy` and `/terms`, both `/upcoming` pages and the notice email all read that one setting.
- No policy or email wording changes. "Last updated: December 26, 2026" stays, because the text is the same.
- The fuller website import (`FEATURE_IMPORT_FULL_FILL` and `FEATURE_FILL_FROM_SITE`) stays off until January 19 too, then waits for the founder's OK.

## Release
1. The founder sees the change and OKs the merge.
2. It must be live before January 12, and before the email goes out.
3. The send command is pointed at the merged code and retested with a fake mail server.
4. The founder sends by the end of Monday, January 4. The send refuses to start with fewer than 14 full days left.

## Undo
Don't go back to an earlier deployment on or after January 12: it would show the new policies before January 19. Fix forward instead.
