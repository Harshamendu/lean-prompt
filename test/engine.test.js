import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compress, tokens, diff, toDigits} from '../js/engine.js';

const RAMBLE = "Um, hey, so basically I was wondering if you could, like, help me write a Python script that, you know, reads a CSV file and, uh, removes duplicate rows. Actually, I mean, it should keep the first occurrence of each row. And, um, can you make sure it works for files that are, like, really really big, maybe five hundred megabytes or so? Oh and please add comments, thank you so much. Use pandas, no wait, use the standard csv module so there are no dependencies.";

test('light removes filler but keeps politeness', () => {
  const out = compress(RAMBLE, 1);
  assert.doesNotMatch(out, /\b(um|uh|basically|you know)\b/i);
  assert.match(out, /please/i);
});

test('balanced keeps every requirement', () => {
  const out = compress(RAMBLE, 2);
  for (const must of ['Python script', 'CSV', 'duplicate rows', 'first occurrence', '500 megabytes', 'comments', 'standard csv module'])
    assert.ok(out.includes(must), `missing "${must}" in: ${out}`);
  assert.doesNotMatch(out, /pandas/i, 'self-correction should drop pandas');
  assert.ok(tokens(out) < tokens(RAMBLE) * 0.6);
});

test('max reframes common tasks', () => {
  assert.equal(compress('Please analyze the following social media post and determine whether it contains misinformation.', 3),
    'Analyze this social media post: contains misinformation?');
  assert.equal(compress('Can you read the following long text and summarize the main ideas into concise bullet points while making sure nothing important is left out?', 3),
    'Summarize this long text as bullets; keep all key points.');
});

test('scratch that removes the previous sentence', () => {
  assert.equal(compress('Write an email to Sam. Scratch that. Write a Slack message to Sam.', 2), 'Write a Slack message to Sam.');
});

test('number words become digits, ambiguous ones stay', () => {
  assert.equal(toDigits('twenty five users and three thousand four hundred rows'), '25 users and 3400 rows');
  assert.equal(toDigits('no one said two three'), 'no one said two three');
});

test('meaningful "kind of" and "you know" survive', () => {
  assert.match(compress('What kind of database should I use?', 2), /kind of database/);
  assert.match(compress('Let you know when it is done.', 2), /you know/);
});

test('diff marks cut and added words', () => {
  assert.deepEqual(diff('Um so write a script', 'Write script'),
    [['c','Um'],['c','so'],['k','Write'],['c','a'],['k','script']]);
});
