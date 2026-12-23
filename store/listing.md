# Google Play listing: Cagey

Everything Play Console asks for, ready to paste. Character limits are Play's;
the counts after each field are for the text as written.

Assets in this folder:

| File                                | Play Console field                  | Spec                  |
| ----------------------------------- | ----------------------------------- | --------------------- |
| `icon-512.png`                      | App icon                            | 512×512, 32-bit PNG   |
| `feature-graphic.png`               | Feature graphic                     | 1024×500, PNG         |
| `screenshots/phone-1-cover.png` … 4 | Phone screenshots (2–8; 4+ advised) | 1080×1920 (9:16), PNG |

Regenerate the icon and feature graphic with `npm run brand` (see
`scripts/render-brand.cjs`).

---

## Main store listing

**App name** (30 max, 25 used)

```
Cagey: Math Logic Puzzles
```

**Short description** (80 max, 78 used)

```
Endless math cage puzzles you can play offline, from quick 3×3s to tough 9×9s.
```

**Full description** (4000 max)

```
Cagey is a number puzzle like sudoku with a bit more math. This version is completely offline and has unlimited puzzles: play on a plane, on the subway or anywhere else without signal.

How it works
Fill the grid so that no digit repeats in any row or column. The digits in each outlined cage have to add, subtract, multiply or divide to make the number in its corner. If you've played calcudoku or mathdoku, you already know the rules.

Pick your puzzle
• Seven grid sizes, from 3×3 to 9×9
• Easy, Medium, Hard and Expert at every size
• A new puzzle whenever you want one

Play your way
• Pencil notes, undo and redo
• Tips and other hints when you're stuck
• Light and dark themes
• No timer and no score
• Your puzzle is saved as you go

No ads, no accounts and no tracking.
```

**App category:** Game → Puzzle

**Tags** (pick up to 5 from Play's list): Puzzle, Logic, Brain games, Number,
Offline

**Contact details:** email `playcagey@gmail.com` (shown publicly). Website:
`https://cagey.tevynbell.com` (the web version of the game).

**Privacy policy URL:** `https://cagey.tevynbell.com/privacy.html`. The page
ships with the website build (`public/privacy.html`); the subdomain points at
the `kenken` Vercel project through a CNAME at GoDaddy (see
docs/ANDROID.md). Its contact address is `playcagey@gmail.com`.

---

## App content (Policy > App content)

**Privacy policy:** the URL above.

**Ads:** No, the app does not contain ads.

**App access:** All functionality is available without special access (no
login).

**Content rating** (IARC questionnaire). Category: _Game_. Answer **No** to
every question: violence, fear, sexuality, language, controlled substances,
crude humour, gambling (real or simulated), user-to-user communication or
user-generated content, sharing location, and digital purchases. Expected
result: Everyone / PEGI 3 / USK 0.

**Target audience and content:** select **13–15, 16–17 and 18+**. Including
under-13 age groups opts the app into Google's Families policy, which adds
review requirements. Cagey would meet them (it collects nothing), but nothing
is gained for a launch. You can add younger groups later.

**Data safety:**

- Does your app collect or share any of the required user data types? **No**
  (the saved game and settings stay on the device; Play's definition of
  "collected" means sent off the device).
- Is all user data encrypted in transit? Not applicable; nothing is sent.
- Do you provide a way for users to request deletion? Not applicable;
  uninstalling or clearing app data removes everything.
- Result shown on the listing: "No data collected" and "No data shared with
  third parties".

**Advertising ID:** No, the app does not use an advertising ID.

**Government apps / Financial features / Health / News:** No to each.

---

## Release notes, version 1.1.0

```
• A warmer dark mode
• Roomier menus that are easier to use on phones
• Auto-clear notes now also removes notes that no longer fit the cage's math
• Small layout fixes
```
