# Contributing

Thanks for helping make prompts leaner.

## Reporting a bad cut or a missed filler

Open an issue with:
- the exact text you used,
- the level (Light, Balanced or Max),
- what you got and what you expected.

## Adding or changing a rule

1. Rules live in `js/engine.js`, in the `RULES` array (`[pattern, replacement, minimum level]`) and the `PH` phrase list.
2. Add a test for your case in `test/engine.test.js`, including a case where the words carry meaning and must **not** be cut.
3. Run `npm test` (Node 18 or newer, no install needed).
4. Open a pull request describing the before and after.

Guiding rule: never drop an instruction, name, number or constraint. When in doubt, keep the word.
