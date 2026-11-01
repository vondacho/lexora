import { type Answerable, d, Question } from '@serenity-js/core';
import { Text, type PageElement } from '@serenity-js/web';

/** The first amount written in a text, as the chf pipe writes it: « Émettre la facture de 1'225.00 » → 1'225.00. */
export function amountIn(text: string): string {
  return /([\d'’]+\.\d{2})/.exec(text)?.[1] ?? '';
}

/** The amount shown in an element. */
export const AmountShownIn = (element: Answerable<PageElement>) =>
  Question.about(d`the amount shown in ${element}`, async (actor) => amountIn(await actor.answer(Text.of(element))));

/** An amount as typed in a number field: no thousands separator. */
export function typed(amount: string): string {
  return amount.replace(/['’]/g, '');
}
