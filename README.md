# Lean Prompt

Turn rambling speech into short, token-efficient prompts for ChatGPT, Claude, Gemini or any AI model.
Tap the mic, talk the way you talk, and Lean Prompt removes filler, hedges, politeness and self-corrections, keeps every instruction, and shows exactly what it cut and how many tokens you saved.

**Live site:** https://leanprompt.org/

![Lean Prompt screenshot](img/og.png)

## Features

- **Voice input** through the browser's built-in speech recognition (Chrome, Edge, Safari; desktop, Android and iPhone).
- **Three levels:** Light (filler only), Balanced (plus politeness, hedges, wordy phrases, number words), Max (plus articles and direct restatements of common tasks).
- **Self-corrections:** "use pandas, no wait, use csv" keeps only "use csv"; "scratch that" deletes the previous sentence.
- **Answer-length control** appends "Be brief." and similar, since replies usually cost more than prompts.
- **Marked-up view** of every cut, and live token estimates.
- **Private by design:** no server, no AI model, no account. Text is processed in the browser and saved only in the browser's local storage.
- Installable as an app (Add to Home Screen) on iPhone, Android and desktop.

## Project structure

```
index.html            the tool plus how-it-works, examples and FAQ
about.html            about the project
privacy.html          privacy policy (speech, local storage, AdSense cookies, consent)
terms.html            terms of use
contact.html          contact via GitHub issues
css/styles.css        all styles (light and dark)
js/engine.js          the compression rules, token estimate and diff (no DOM, testable)
js/app.js             page wiring and speech recognition
fonts/                self-hosted Inter and Inter Tight (OFL)
img/                  icons and social preview image
manifest.webmanifest  install-as-app settings
robots.txt, sitemap.xml, ads.txt
test/engine.test.js   unit tests for the rules
```

## Run locally

No build step and no dependencies. The page uses ES modules, so serve it rather than opening the file:

```bash
npm start            # or: python3 -m http.server 8080
# open http://localhost:8080
```

The microphone works on `localhost` and on any `https://` site.

Run the tests (Node 18+, no install needed):

```bash
npm test
```

The suite runs on every push and pull request (`.github/workflows/test.yml`) and covers:

- `test/corpus.js` + `test/golden.test.js`: 119 realistic spoken prompts with hand-written expected output at Light, Balanced and Max, plus idempotence and "higher level is never longer" checks.
- `test/protected.test.js`: protected spans that must survive every level unchanged (numbers and units, negations, constraints such as "only", "at least", "or less", names, dates and times, quoted text, code, URLs, emails, file paths), legitimate "like" that must stay, filler "like" that must go, and a check that no level invents words.
- `test/copy.test.js`: every example shown on the site (`data-in` / `data-out` / `data-level` in `index.html`) is checked against the engine, so the copy can never promise more than the rules do.
- `test/engine.test.js`: smaller unit tests.

## Deploy (free)

The live site is served by **GitHub Pages** from the `main` branch root, on the custom domain in `CNAME` (`leanprompt.org`).

To run your own copy: fork the repo, go to **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch `main`, folder `/ (root)`. Delete `CNAME` (or put your own domain in it) and replace `https://leanprompt.org/` in the `.html` files, `robots.txt` and `sitemap.xml`.

Cloudflare Pages or Netlify also work: point them at the repository, no build command, output directory `/`.

## Guides and prefilled examples

`guides/` holds five static pages (coding, email, summaries and research, dictation cleanup, token counting). Their before-and-after examples are real engine output, tagged with `data-in` / `data-out` / `data-level`, and `test/copy.test.js` checks them on every run. Each page links to the tool with `#try=<name>`, which loads one of the fixed examples in `js/examples.js`. Only those built-in texts can be loaded this way; nothing from the URL itself is ever put into the page.

## Prerendered first paint

`index.html` contains the default example already processed (text boxes, marked-up panel, token counts), so the page has no layout shift while the script loads. After changing the engine or the default example, run `npm run prerender`; `test/prerender.test.js` fails if `index.html` is out of date.

## Privacy-preserving analytics (optional)

`js/analytics.js` can count page views plus two anonymous events (`copy-<level>` when Copy is pressed, `level-<level>` when the level is changed) with [GoatCounter](https://www.goatcounter.com/). It never sends prompt text and sets no cookies. It is off until you:

1. Create a free account at goatcounter.com (for example with the code `leanprompt`).
2. Set `GOATCOUNTER` in `js/analytics.js` to `https://<code>.goatcounter.com/count` and push.

The privacy policy already describes exactly what is counted.

## Monetizing with Google AdSense

AdSense is connected: publisher ID `ca-pub-4366898205800899` is in the `<head>` of every page (script and `google-adsense-account` meta tag) and in `ads.txt`.

Remaining steps, all in the AdSense dashboard:
1. Once `https://leanprompt.org` loads, click **Request review** for the site.
2. Turn on the consent message for the EEA, UK and Switzerland: **Privacy & messaging → European regulations**. Google's own message is a certified CMP and needs no extra code.
3. After approval, either turn on **Auto ads** (then use AdSense's page exclusions and excluded areas to keep ads away from the tool), or paste one display unit (the `<ins class="adsbygoogle">` tag and its push script) into each prepared slot. Each slot is marked with an `AD SLOT` comment:
   - `ad-home-1`: homepage, below the tool after "What gets cut"
   - `ad-home-2`: homepage, below the FAQ
   - `ad-guide-1` / `ad-guide-2`: each guide, after the examples and below the content

   Slots are hidden while empty. Once a unit is pasted, 250px is reserved so the page doesn't jump, and a slot Google leaves unfilled collapses again. Never put ads in the tool, between input and output, or next to Copy / Open ChatGPT / Open Claude; `test/ads.test.js` enforces this.

Rules worth knowing: never click your own ads or ask anyone to, and keep ads away from the mic and Copy buttons to avoid accidental clicks.
The privacy policy already includes the advertising-cookie disclosure that AdSense requires; review it (and have it checked if you need legal certainty) before applying.

## How it works

`js/engine.js` runs in this order:

1. **Protect.** Quoted text, code, URLs, emails, file paths, identifiers, dates, times and decimals are swapped for placeholder characters, so no rule can touch them. They are restored at the end.
2. **Rules.** An ordered list of regular-expression rules, each tagged with the minimum level it runs at. Removed fillers leave a marker so the commas around them can be resolved sensibly (kept before a number, a name or a new clause, dropped when they were only speech pauses).
3. **Tidy.** Punctuation, spacing and capitalization.

Meaning safety beats token savings: request openers ("can you") are only dropped when a task verb follows, "really" stays after a negation, "maybe" stays before a number, "just" is never removed, and "like" is only removed in clear filler positions. `diff()` aligns the original and lean word lists (longest common subsequence) for the marked-up view. Token counts are a heuristic close to GPT and Claude tokenizers for English.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Issues with real examples of bad or missed cuts are the most useful.

## License

[MIT](LICENSE). Fonts: SIL Open Font License 1.1.
