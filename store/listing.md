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

**Short description** (80 max, 77 used)

```
Number puzzles with a Tip that teaches you the strategy, not just the answer.
```

**Full description** (4000 max)

```
Cagey is a number logic puzzle in the tradition of calcudoku and mathdoku. Fill the grid so every row and column uses each digit exactly once, and every outlined cage hits its target using its operation: add, subtract, multiply, or divide.

SIMPLE RULES, DEEP PUZZLES
• Grids from 3×3 to 9×9
• Four levels: Easy, Medium, Hard and Expert
• Every puzzle has exactly one solution
• Every puzzle can be solved by logic alone. No guessing, ever.

A TIP THAT TEACHES
Stuck? Tip doesn't just hand you a number. It names the strategy that cracks the next step, shows you where on the board to look, and explains in plain language why it works:
• Cage combinations: which digit sets can make a cage's target
• Naked and hidden singles
• Naked and hidden pairs, triples and quads
• Innies and outies: using row and column totals
• When a row forces a cage, and when a cage locks a row
Play for a while and you'll find you don't need it.

WHEN YOU JUST WANT A NUDGE
• Number: place one correct digit
• Correctness: check what you've filled in so far
• Combinations: list every way a cage can still be made

CALM BY DESIGN
• Untimed and unscored. Play at your own pace.
• Pencil notes, with unlimited undo and redo
• Optional auto-clearing of notes and auto-fill for one-cell cages
• Light and dark themes
• Picks up exactly where you left off

No ads. No accounts. No tracking. Works offline.
```

**App category:** Game → Puzzle

**Tags** (pick up to 5 from Play's list): Puzzle, Logic, Brain games, Number,
Offline

**Contact details:** email is required and shown publicly. Use the
dedicated Cagey address, not a personal one. Website:
`https://cagey.tevynbell.com` (the web version of the game).

**Privacy policy URL:** `https://cagey.tevynbell.com/privacy.html`. The page
ships with the website build (`public/privacy.html`); the subdomain points at
the `kenken` Vercel project once its CNAME is set at GoDaddy (see
docs/ANDROID.md). Replace `CONTACT_EMAIL` in it with the Cagey address before
you submit.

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

## Release notes, version 1.0.0

```
Welcome to Cagey! Grids from 3×3 to 9×9, four difficulty levels, and a Tip that teaches you the strategy behind every step.
```
