// The proposal form. Snag AI fills in the boxes; it never presses Upwork's buttons.
{
  const letterBox = () => document.querySelector('.cover-letter-area textarea, textarea[aria-labelledby*="cover" i], [data-test="cover-letter"] textarea');
  const questionBoxes = () => [...document.querySelectorAll('.questions-area textarea')];

  /** Upwork only notices text that arrives the way typing does. */
  function type(box, text) {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, text);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    box.dispatchEvent(new Event('change', { bubbles: true }));
  }

  Snag.form = {
    /** Waits for the letter box, which appears late. */
    async ready(tries = 40) {
      for (let i = 0; i < tries; i++) {
        if (letterBox()) return true;
        await new Promise((done) => setTimeout(done, 400));
      }
      return false;
    },
    there: () => !!letterBox(),
    letter: () => letterBox()?.value ?? '',
    questions: () => questionBoxes().map((box, i) => {
      const block = box.closest('[class*="question-block"], [class*="QuestionBlock"]') ?? box.parentElement?.parentElement ?? box.parentElement;
      const label = block?.querySelector('label')?.innerText || block?.querySelector('h4, h3, h2')?.innerText || block?.querySelector('p')?.innerText || `Question ${i + 1}`;
      return label.trim().replace(/\s+/g, ' ').replace(/^\d+[.)]\s*/, '');
    }),
    fill(letter, answers) {
      const box = letterBox();
      if (box && letter !== undefined) type(box, letter);
      if (answers) questionBoxes().forEach((b, i) => { if (answers[i]) type(b, answers[i]); });
      return !!box;
    }
  };
}
