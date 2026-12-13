// Protected spans must survive every level unchanged, and legitimate "like" must stay.
import {test, describe} from 'node:test';
import assert from 'node:assert/strict';
import {compress} from '../js/engine.js';

const LEVELS = [1, 2, 3];
const has = (out, span) => out.toLowerCase().includes(span.toLowerCase());

// [category, input, spans that must appear verbatim in the output at every level]
// (case-insensitive only where a span opens the sentence and gets capitalized)
const CASES = [
  // numbers and units
  ['numbers', 'Um, keep it under 280 characters.', ['under 280 characters']],
  ['numbers', 'The file is 4.5 GB, so, like, compress it.', ['4.5 GB']],
  ['numbers', 'Set the timeout to 30 seconds and retry 3 times.', ['30 seconds', '3 times']],
  ['numbers', 'Basically we need 99.9% uptime.', ['99.9%']],
  ['numbers', 'Charge $1,299 per seat, uh, per year.', ['$1,299 per seat', 'per year']],
  ['numbers', 'Use Python 3.12 and Node 22.', ['Python 3.12', 'Node 22']],
  // negations
  ['negation', "Um, don't use any external libraries.", ["don't use"]],
  ['negation', 'Never, uh, commit secrets to the repo.', ['never']],
  ['negation', 'This is not, like, a bug.', ['not']],
  ['negation', 'No emojis, please.', ['no emojis']],
  ['negation', "I don't really want a long answer.", ["don't really want"]],
  ['negation', 'Tell me if you can\'t open the file.', ["can't open"]],
  ['negation', 'Do not, you know, change the API.', ['do not change']],
  // modals and constraints
  ['constraint', 'You must, um, cite your sources.', ['must']],
  ['constraint', 'Use only, like, the standard library.', ['only']],
  ['constraint', 'Give me at least five examples.', ['at least']],
  ['constraint', 'Keep it to 100 words or less.', ['100 words or less']],
  ['constraint', 'Return exactly three bullet points.', ['exactly']],
  ['constraint', 'Just the first row, please.', ['just', 'first row']],
  ['constraint', 'It should never exceed 2 MB.', ['should never exceed 2 MB']],
  ['constraint', 'At most ten items, no more.', ['at most']],
  // names
  ['name', 'Um, write a thank-you note to Sarah Johnson.', ['Sarah Johnson']],
  ['name', 'Compare The Beatles and The Rolling Stones.', ['The Beatles', 'The Rolling Stones']],
  ['name', 'Basically, ask Will about the budget.', ['Will']],
  ['name', 'Email Dr. Patel at Mercy Hospital.', ['Patel', 'Mercy Hospital']],
  // dates and times
  ['date', 'Um, the deadline is 2026-03-15.', ['2026-03-15']],
  ['date', 'Move the meeting to 3/4/2027 at 10:30 am.', ['3/4/2027', '10:30 am']],
  ['date', 'Book it for next Tuesday at 9:00.', ['next Tuesday', '9:00']],
  ['date', 'It happened on March 5th, 2024.', ['March 5th, 2024']],
  // quoted text
  ['quote', 'Translate "um, like, you know" literally into French.', ['"um, like, you know"']],
  ['quote', "Search for the phrase 'thank you so much' in the logs.", ["'thank you so much'"]],
  ['quote', 'Reply with “Sure, I can help” and nothing else.', ['“Sure, I can help”']],
  // code
  ['code', 'Explain why `if (x = 1)` is, like, a bug.', ['`if (x = 1)`']],
  ['code', 'Rename getUserName to fetch_user_name everywhere.', ['getUserName', 'fetch_user_name']],
  ['code', 'Um, run ```npm install --save-dev jest``` first.', ['```npm install --save-dev jest```']],
  // URLs, emails, paths
  ['url', 'Summarize https://example.com/blog/the-very-best-post?ref=a for me.', ['https://example.com/blog/the-very-best-post?ref=a']],
  ['url', 'Check www.example.org, um, for broken links.', ['www.example.org']],
  ['email', 'Send it to the.very.best+news@example.co.uk, please.', ['the.very.best+news@example.co.uk']],
  ['path', 'Basically, open ./src/utils/like_helpers.js and fix it.', ['./src/utils/like_helpers.js']],
  ['path', 'The config lives in /etc/nginx/sites-available/default.', ['/etc/nginx/sites-available/default']],
  ['path', 'Read C:\\Users\\Ana\\Documents\\notes.txt, um, and summarize it.', ['C:\\Users\\Ana\\Documents\\notes.txt']],
  ['path', 'Merge report_final.docx and summary.xlsx.', ['report_final.docx', 'summary.xlsx']]
];

describe('protected spans survive every level', () => {
  for (const [cat, input, spans] of CASES) {
    test(`${cat}: ${input}`, () => {
      for (const lv of LEVELS) {
        const out = compress(input, lv);
        for (const span of spans) assert.ok(has(out, span), `level ${lv} lost "${span}": ${out}`);
      }
    });
  }
});

describe('instruction adverbs survive Balanced and Max', () => {
  const CASES = [
    ['Can you briefly explain DNS?', 'briefly'],
    ['Explain it really simply, please.', 'really simply'],
    ['Could you simply list the steps?', 'simply'],
    ['Return exactly three items.', 'exactly'],
    ['Only use the standard library.', 'only'],
    ['Never use global variables.', 'never'],
    ['Always cite your sources.', 'always'],
    ['Walk me through it, um, step by step.', 'step by step'],
    ['Can you explain recursion in detail?', 'in detail'],
    ['Very briefly, what is Rust?', 'very briefly'],
    ['Please explain it really clearly.', 'really clearly']
  ];
  for (const [input, adv] of CASES) {
    test(input, () => {
      for (const lv of [2, 3]) assert.ok(has(compress(input, lv), adv), `level ${lv} lost "${adv}": ${compress(input, lv)}`);
    });
  }
});

describe('legitimate "like" is kept', () => {
  const KEEP = [
    'I like Python.',
    'It looks like rain.',
    'Use a tool like Notion.',
    'Make it look like a newspaper.',
    'I would like a summary.',
    "It's like a dictionary for code.",
    'Feels like something is off.',
    'Write it like Hemingway would.',
    'Do you like this design?',
    'Something like this would work.',
    'Format it like the example below.',
    'Cities like Paris and Rome.'
  ];
  for (const input of KEEP) {
    test(input, () => {
      for (const lv of LEVELS) assert.match(compress(input, lv), /\blike\b/i, `level ${lv}`);
    });
  }
});

describe('filler "like" is removed at every level', () => {
  const CUT = [
    ['Um, like, five hundred words.', /^Five hundred words\.$|^500 words\.$/],
    ['It is, like, really slow.', /^It is (really )?slow\.$/],
    ["It's like super buggy.", /^It's super buggy\.$/],
    ['And like add some tests.', /^Add some tests\.$/],
    ['Uh like the first one is fine.', /^(The f|F)irst one is fine\.$/]
  ];
  for (const [input, re] of CUT) {
    test(input, () => {
      for (const lv of LEVELS) {
        const out = compress(input, lv);
        assert.doesNotMatch(out, /\blike\b/i, `level ${lv}: ${out}`);
        assert.match(out, re, `level ${lv}: ${out}`);
      }
    });
  }
  const LIGHT = [
    ['Hey, could you please basically summarize this article for me in order to help me understand it, um, like five hundred words or less, and I think maybe add bullet points?',
     'Hey, could you please summarize this article for me in order to help me understand it, five hundred words or less, and I think maybe add bullet points?'],
    ['Like, can you make it shorter?', 'Can you make it shorter?'],
    ['Um, like five hundred words or less is fine.', 'Five hundred words or less is fine.'],
    ['Keep it to, like, three paragraphs.', 'Keep it to three paragraphs.'],
    ['So like add some tests.', 'Add some tests.'],
    ['And like make the header blue.', 'Make the header blue.'],
    ["It's like totally broken.", "It's totally broken."]
  ];
  for (const [input, light] of LIGHT) {
    test(`Light: ${input}`, () => {
      assert.equal(compress(input, 1), light);
      for (const lv of LEVELS) assert.doesNotMatch(compress(input, lv), /\blike\b/i, `level ${lv}`);
    });
  }
  test('"like" before an unbounded number becomes "about"', () => {
    for (const lv of LEVELS) assert.match(compress('We get like 200 signups a day.', lv), /\babout 200\b/);
  });
  test('"like" before a bounded number is dropped', () => {
    for (const lv of LEVELS) assert.match(compress('Summarize it, um, like 300 words or less.', lv), /\b300 words or less\b/);
  });
});

test('no user text is invented: every output word comes from the input or a known rewrite', () => {
  const KNOWN = new Set(['about', 'to', 'because', 'now', 'ensure', 'can', 'e.g.', 'and', 'if', 'most', 'several', 'before',
    'asap', 'i.e.', 'so', 'every', 'first', 'whether', 'ultimately', 'summarize', 'list', 'explain', 'review', 'suggest',
    'will', 'concisely', 'clearly', 'in', 'detail', 'do', 'a', 'bit', 'more', 'this', 'as', 'bullet', 'points', 'keep',
    'all', 'key', 'find', 'the', 'issues', 'return', 'fixed', 'version', 'reason', 'request', 'say']);
  const words = s => s.toLowerCase().match(/e\.g\.|i\.e\.|[a-z]+(?:'[a-z]+)?|\d+/g) || [];
  for (const [, input] of CASES) {
    const src = new Set(words(input));
    for (const lv of LEVELS)
      for (const w of words(compress(input, lv)))
        assert.ok(src.has(w) || KNOWN.has(w) || /^\d+$/.test(w), `level ${lv} invented "${w}" from: ${input}`);
  }
});
