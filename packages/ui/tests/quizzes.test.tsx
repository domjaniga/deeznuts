import userEvent from '@testing-library/user-event';
import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  QUIZ_TOPICS,
  gradeAnswer,
  makeQuiz,
  mulberry32,
  type QuizQuestion,
  type QuizTopic,
} from '@felt/core';
import { screen, setup, waitFor } from './support';

const SEED = 21;
const open = async (topic: QuizTopic) => {
  const ctx = await setup({ route: `#/${topic}`, services: { random: mulberry32(SEED) } });
  const title = QUIZ_TOPICS.find((t) => t.id === topic)!.title;
  expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(title);
  return ctx;
};
const questions = (topic: QuizTopic): QuizQuestion[] => makeQuiz(topic, 10, mulberry32(SEED));
const start = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Start quiz' }));

/** Answers the question and returns whether the app should count it as correct. */
async function answer(
  user: ReturnType<typeof userEvent.setup>,
  q: QuizQuestion,
  how: 'right' | 'wrong',
): Promise<boolean> {
  if (q.input.type === 'choice') {
    const options = q.input.options;
    const wrong = options.find((o) => o.id !== q.answer && !(q.accept ?? []).includes(o.id));
    const target = how === 'right' || !wrong ? options.find((o) => o.id === q.answer)! : wrong;
    await user.click(screen.getByRole('button', { name: target.label }));
    return gradeAnswer(q, target.id).correct;
  }
  const value = how === 'right' ? Math.round(q.answer as number) : (q.answer as number) + 40;
  await user.type(screen.getByRole('textbox', { name: 'Your answer' }), String(value));
  await user.click(screen.getByRole('button', { name: 'Check' }));
  return gradeAnswer(q, value).correct;
}

describe('quiz pages exist in the sidebar under Practice', () => {
  it('lists the four quizzes', async () => {
    await setup();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    for (const t of QUIZ_TOPICS)
      expect(within(nav).getByRole('link', { name: t.title })).toBeTruthy();
  });
});

for (const topic of ['outs', 'odds', 'positions', 'terms'] as QuizTopic[]) {
  describe(`${topic} quiz`, () => {
    it('explains itself and starts', async () => {
      const user = userEvent.setup();
      await open(topic);
      expect(screen.getByText(QUIZ_TOPICS.find((t) => t.id === topic)!.intro)).toBeTruthy();
      await start(user);
      expect(screen.getByText(/Question 1 of 10/)).toBeTruthy();
      expect(screen.getByText(questions(topic)[0]!.prompt)).toBeTruthy();
    });

    it('marks a right answer right and shows why', async () => {
      const user = userEvent.setup();
      await open(topic);
      await start(user);
      const q = questions(topic)[0]!;
      await answer(user, q, 'right');
      const status = await screen.findByRole('status');
      expect(status.textContent).toMatch(/^Correct/);
      expect(screen.getByText(/Score so far 1/)).toBeTruthy();
      expect(document.body.textContent).toContain(q.explain[0]!.slice(0, 20));
      expect(screen.getByRole('button', { name: 'Next' })).toBeTruthy();
    });

    it('marks a wrong answer wrong and shows the right one', async () => {
      const user = userEvent.setup();
      await open(topic);
      await start(user);
      const q = questions(topic)[0]!;
      await answer(user, q, 'wrong');
      const status = await screen.findByRole('status');
      expect(status.textContent).toMatch(/Not quite/);
      expect(screen.getByText(/Score so far 0/)).toBeTruthy();
    });

    it('runs ten questions and shows the score, then lets you play again', async () => {
      const user = userEvent.setup();
      await open(topic);
      await start(user);
      const qs = questions(topic);
      let expected = 0;
      for (let i = 0; i < 10; i++) {
        if (await answer(user, qs[i]!, i < 7 ? 'right' : 'wrong')) expected++;
        await user.click(screen.getByRole('button', { name: i === 9 ? 'Finish' : 'Next' }));
      }
      expect((await screen.findByRole('status')).textContent).toContain(`Score: ${expected} / 10`);
      expect(screen.getByRole('button', { name: 'Play again' })).toBeTruthy();
      if (expected < 10) expect(screen.getByText('To review')).toBeTruthy();
    }, 30_000);
  });
}

describe('outs quiz details', () => {
  it('shows the hand and the board for a count question and needs a number', async () => {
    const user = userEvent.setup();
    await open('outs');
    await start(user);
    const q = questions('outs')[0]!;
    expect(q.hero).toBeTruthy();
    expect(
      within(screen.getByRole('group', { name: 'Your hand' })).getAllByRole('img').length,
    ).toBe(2);
    expect(within(screen.getByRole('group', { name: 'Board' })).getAllByRole('img').length).toBe(
      q.board!.length,
    );
    expect((screen.getByRole('button', { name: 'Check' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    await user.type(screen.getByRole('textbox', { name: 'Your answer' }), '9');
    expect((screen.getByRole('button', { name: 'Check' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('accepts a percent with a percent sign and Enter', async () => {
    const user = userEvent.setup();
    await open('outs');
    await start(user);
    const qs = questions('outs');
    let i = 0;
    for (; i < 3; i++) {
      await answer(user, qs[i]!, 'right');
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }
    const pct = qs[3]!;
    expect(pct.meta!['type']).toBe('percent');
    await user.type(
      screen.getByRole('textbox', { name: 'Your answer' }),
      `${Math.round(pct.answer as number)}%{Enter}`,
    );
    expect((await screen.findByRole('status')).textContent).toMatch(/^Correct/);
  });

  it('shows the pot and bet facts in the odds quiz', async () => {
    const user = userEvent.setup();
    await open('odds');
    await start(user);
    const q = questions('odds')[0]!;
    for (const f of q.facts!) expect(screen.getByText(f)).toBeTruthy();
  });
});

describe('history', () => {
  it('keeps your scores and shows them next time', async () => {
    const user = userEvent.setup();
    const ctx = await open('positions');
    await start(user);
    const qs = questions('positions');
    for (let i = 0; i < 10; i++) {
      await answer(user, qs[i]!, 'right');
      await user.click(screen.getByRole('button', { name: i === 9 ? 'Finish' : 'Next' }));
    }
    await screen.findByText('Score: 10 / 10');
    await waitFor(async () =>
      expect((await ctx.storage.settings.get('quiz-history-positions'))?.value).toHaveLength(1),
    );
  }, 30_000);
});

describe('switching quizzes', () => {
  it('starts fresh instead of carrying a running quiz into another topic', async () => {
    const user = userEvent.setup();
    await open('outs');
    await start(user);
    expect(screen.getByText(/Question 1 of 10/)).toBeTruthy();
    window.location.hash = '#/odds';
    expect(
      (await screen.findByRole('heading', { level: 1, name: 'Odds vs outs' })).textContent,
    ).toBe('Odds vs outs');
    expect(screen.queryByText(/Question 1 of 10/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Start quiz' })).toBeTruthy();
  });
});

describe('keyboard use', () => {
  it('answers a choice with a number key and focuses Next afterwards', async () => {
    const user = userEvent.setup();
    await open('positions');
    await start(user);
    const q = questions('positions')[0]!;
    if (q.input.type !== 'choice') throw new Error('first positions question is a choice');
    const n = q.input.options.findIndex((o) => o.id === q.answer) + 1;
    await user.keyboard(String(n));
    expect((await screen.findByRole('status')).textContent).toMatch(/^Correct/);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next' }));
  });

  it('focuses the answer box on a number question', async () => {
    const user = userEvent.setup();
    await open('outs');
    await start(user);
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Your answer' }));
  });
});

describe('skip link', () => {
  it('moves focus to the content without changing the page', async () => {
    const user = userEvent.setup();
    await open('terms');
    await user.click(screen.getByRole('link', { name: 'Skip to Content' }));
    expect(window.location.hash).toBe('#/terms');
    expect(document.activeElement?.tagName).toBe('MAIN');
  });
});
