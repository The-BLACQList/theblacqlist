# 505: Ask Cue Takes Out More Addresses and Phone Numbers

**Founder, December 30, 2026:** "yes, build the Ask Cue privacy fix and draft the line"

## Why
The Privacy Policy says that before we send a Cue message to our AI provider, we take out anything that looks like an email address, a phone number, a street address or a link. The filter was tuned on business copy, where street names have capitals. People type to Cue in lowercase, so "22 mlk dr", "55 park place" and "call 555-0142" went through.

## Change
- **Addresses in any capitals:** one to five words between the number and the street type.
- **Street types that are everyday words** (place, drive, court, way): taken out only after a word like "at" or "live", or when the message starts with the address. "10 minute drive" has the same shape.
- **City, state and ZIP** typed after a street go with it.
- **Phone numbers with no area code,** and ten-digit numbers with spaces around the dashes.
- **Everywhere the filter runs:** Cue, the owner's Cue, the home guide, writing help, Plan Your Day's typed box, and reading a website for a Page.
- **Privacy Policy, Cue paragraph:** adds "Our filter can miss things, so leave out anything you don't want shared." The writing help and owner Cue paragraphs already say this. "Last updated" moves to the day it goes live.

## What Stays
- Hours, prices, ranges, years and counts, so a request or a website import keeps its meaning.
- The check on what the AI writes back.

## Checked
Old and new filters were compared over 119,000 lines of site text and listing data. Nearly every difference was a real address the old one missed or only partly removed. One was a false match on a research note.

## Known Limits
- A street with no street type ("1619 broadway").
- An everyday-word street with nothing pointing to it ("dinner, 55 park place").
- Seven digits with a space or no dash, unless a word like "call" or "number" comes first.
- A number that reads as a round range ("250-1200"), unless a word like "call" comes first.
- Numbers written out as words.

## Release
Code and one policy sentence. No database change, no setting to switch. The founder sees both, then OKs the merge. Set `PRIVACY_PROVIDERS_UPDATE.postedOnLabel` to the merge day.

## Undo
Go back to the previous deployment.
