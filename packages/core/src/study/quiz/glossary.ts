export type TermGroup = 'draws' | 'hands' | 'maths' | 'betting' | 'seats' | 'play';

export interface GlossaryEntry {
  term: string;
  /** Plain-language meaning. Never starts with, or contains, the term itself. */
  plain: string;
  example?: string;
  group: TermGroup;
}

/** Poker words in plain English. Used by the terms quiz and shown after each answer. */
export const GLOSSARY: GlossaryEntry[] = [
  {
    term: 'Outs',
    group: 'draws',
    plain: 'The cards still in the deck that would complete your hand.',
    example: 'Four hearts to a flush: 9 cards left, so 9 of them help.',
  },
  {
    term: 'Gutshot',
    group: 'draws',
    plain: 'A straight draw with a hole in the middle, so only one rank completes it (4 cards).',
    example: '9-8 on J-7-2 needs a ten.',
  },
  {
    term: 'Open-ended straight draw',
    group: 'draws',
    plain: 'Four cards in a row that can be completed at either end (8 cards).',
    example: '9-8 on 7-6-2 needs a ten or a five.',
  },
  {
    term: 'Flush draw',
    group: 'draws',
    plain: 'Four cards of one suit, waiting for the fifth (9 cards).',
  },
  {
    term: 'Nut flush draw',
    group: 'draws',
    plain:
      'A flush draw where you hold the ace of the suit, so a made flush cannot lose to a higher one.',
  },
  {
    term: 'Backdoor draw',
    group: 'draws',
    plain:
      'A draw that needs both of the next two cards, such as three suited cards needing two more of the suit. It adds only a few percent.',
  },
  {
    term: 'Combo draw',
    group: 'draws',
    plain:
      'Two draws at once, such as a flush draw plus a straight draw. Usually a big favourite against one pair.',
  },
  {
    term: 'Overcards',
    group: 'draws',
    plain: 'Hole cards higher than every card on the board. Pairing one can win, but not always.',
  },
  { term: 'Top pair', group: 'hands', plain: 'A pair made with the highest card on the board.' },
  { term: 'Overpair', group: 'hands', plain: 'A pocket pair higher than every card on the board.' },
  {
    term: 'Set',
    group: 'hands',
    plain:
      'Three of a kind made with a pocket pair and one card from the board. Hard for others to see coming.',
  },
  {
    term: 'Kicker',
    group: 'hands',
    plain:
      'Your highest side card that is not part of your pair. It decides who wins when both have the same pair.',
  },
  {
    term: 'Dominated',
    group: 'hands',
    plain:
      'Sharing one card with an opponent but having a worse side card, so you rarely win when you both hit.',
    example: 'K-J against K-Q.',
  },
  {
    term: 'The nuts',
    group: 'hands',
    plain: 'The best possible hand given the cards on the board.',
  },
  {
    term: 'Equity',
    group: 'maths',
    plain:
      'Your share of the pot on average: how often you would win if all the cards were dealt out.',
  },
  {
    term: 'Pot odds',
    group: 'maths',
    plain:
      'The price you are offered to call, compared with the size of the pot. It tells you how often you must win to break even.',
  },
  {
    term: 'Implied odds',
    group: 'maths',
    plain:
      'Extra money you expect to win on later streets if you hit your draw, which can justify a call that pot odds alone do not.',
  },
  {
    term: 'Fold equity',
    group: 'maths',
    plain: 'The extra value a bet gets from the chance that the opponent gives up the pot.',
  },
  { term: 'Rake', group: 'maths', plain: 'The small cut the site takes from each pot.' },
  {
    term: 'Semi-bluff',
    group: 'betting',
    plain:
      'Betting with a hand that is not best now but can improve to win, so you win if they fold or if you hit.',
  },
  {
    term: 'Bluff catcher',
    group: 'betting',
    plain:
      'A medium-strength hand that beats a bluff but loses to a real hand, so you call only to catch the bluffs.',
  },
  {
    term: 'Value bet',
    group: 'betting',
    plain: 'A bet made because you expect a worse hand to call.',
  },
  {
    term: 'C-bet',
    group: 'betting',
    plain: 'A continuation bet: the player who raised before the flop bets again on the flop.',
  },
  {
    term: '3-bet',
    group: 'betting',
    plain: 'The second raise before the flop, which is a re-raise of the first raise.',
  },
  {
    term: 'Check-raise',
    group: 'betting',
    plain: 'Checking first, then raising after the opponent bets.',
  },
  {
    term: 'Donk bet',
    group: 'betting',
    plain: 'Betting into the player who raised before the flop, instead of letting them bet first.',
  },
  {
    term: 'Limp',
    group: 'betting',
    plain:
      'Just calling the big blind before the flop instead of raising. Usually a mistake as the first player in.',
  },
  {
    term: 'Pot control',
    group: 'betting',
    plain: 'Keeping the pot small with a medium-strength hand, by checking or making smaller bets.',
  },
  {
    term: 'In position',
    group: 'seats',
    plain:
      'Acting after your opponent on every street after the flop, so you see what they do first.',
  },
  {
    term: 'Out of position',
    group: 'seats',
    plain: 'Acting before your opponent after the flop, which makes the hand harder to play.',
  },
  {
    term: 'Button',
    group: 'seats',
    plain: 'The dealer seat, which acts last after the flop and is the best seat at the table.',
  },
  {
    term: 'Blockers',
    group: 'play',
    plain: 'Cards in your hand that make it less likely the opponent holds a certain hand.',
    example: 'Holding the ace of hearts makes a nut flush less likely for them.',
  },
  {
    term: 'Tilt',
    group: 'play',
    plain: 'Playing worse than normal because you are angry, frustrated or upset.',
  },
  {
    term: 'Showdown',
    group: 'play',
    plain: 'The end of the hand, when the remaining players turn their cards over to see who wins.',
  },
];
