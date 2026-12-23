# Reinwell sample, version 3

Open `index.html`. It works offline; changes clear on reload. Rebuild with `node design-review/v3/build.mjs`.

**Your picks:** big horse photos first, real photos, white base, fewer words, smooth motion, and Stripe and Spotify ads as the reference. On Today, a moving gradient band sits behind the headline. Each horse is cut out of its photo on a deep forest green (your pick over navy and brown, after the multicolor version) with its name huge behind it. Cards tilt toward the mouse, Done draws a check, and the finished screen is a collage of the horses.

**Week:** a day strip with job counts, then horse picture cards grouped by day. Empty days take no space.

**Farm map:** `src/map.js` draws a 3D map from a list of areas (name, type, x, y, width, height), so every farm gets its own. Owners and managers choose Edit map, optionally trace an aerial photo, and drag areas into place. The app already stores the same fields as `FarmMapZone`. `after/farms.png` shows three farms from the same code. Areas are rectangles only.

**Cutouts:** made on this Mac with Apple's built-in subject lifting (Vision), in `src/cut/`. A Codex agent was asked first, but it had no image tool.

**Checked:** done and undo, repeats, assigning, adding jobs, notes, moving horses, staff limits; 6 screens at 5 widths (320 to 1440) for sideways scroll, small buttons and automated accessibility errors; text contrast over photos (lowest 4.6:1). At 320 px wide, Week day buttons are 36 px wide. An independent reviewer raised 12 points. The 10 bugs were fixed and retested. The farm picture was later replaced by the drawn map. The reviewer has not re-reviewed the fixes, the new Week or the new map.

**Not designed yet:** horses with no photo, adding or editing horses, invites and roles, reminders, export.

**Photos:** Juniper is "Appaloosa Blizzard" by Scott Robinson, CC BY 2.0, https://commons.wikimedia.org/?curid=12122528 (cropped). CC0: rawpixel 6041690, 6036188, 6023049, 5905868, 6036091, 3296949, 6043244; Wikimedia Commons 61647465 (Gabriela Kucerova).
