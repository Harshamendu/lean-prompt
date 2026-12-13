// Built-in examples. A guide page can open the tool with one of them via #try=<name>;
// only these fixed texts can be loaded this way, never text from the URL itself.
export const EXAMPLES = {
  default: "Um, hey, so basically I was wondering if you could, like, help me write a Python script that, you know, reads a CSV file and, uh, removes duplicate rows. Actually, I mean, it should keep the first occurrence of each row. And, um, can you make sure it works for files that are, like, really really big, maybe five hundred megabytes or so? Oh and please add comments, thank you so much. Use pandas, no wait, use the standard csv module so there are no dependencies.",
  coding: "Hey, so, um, can you review this function for me? It's like super slow when the list has, like, ten thousand items. I think maybe the nested loop is the problem. Please don't change the function signature, and, uh, keep it compatible with Python 3.9.",
  email: "Hi, could you please help me write a polite email to my landlord asking him to fix the heater? It's been broken for, like, five days. Um, I'd like it fixed by Friday if possible. Thank you so much!",
  research: "Okay so basically I need you to read the following article and summarize the main ideas, um, in like three hundred words or less. Make sure nothing important is left out, and I think maybe add a short list of open questions at the end.",
  dictation: "So, um, the meeting is moved to Tuesday, no wait, Wednesday at 3:30 pm. Uh, can you write a short reminder for the team? Mention that they should, you know, bring the Q3 numbers. Scratch that. Mention that they should bring the Q4 numbers.",
  tokens: "I was wondering if you could explain, in a really simple way, what tokens are in AI models and, um, why longer prompts basically cost more?"
};
export const EXAMPLE = EXAMPLES.default;
