/** The fills a card, segment or icon chip can take. Across and down, use orange, lilac, pink, yellow, blue, brown in that order. */
export type Tone = 'orange' | 'lilac' | 'pink' | 'yellow' | 'blue' | 'brown' | 'paper' | 'ink' | 'accent'
  /** Money, always this green. Money owed is danger text instead. */
  | 'money'
  /** How full the gym is: green, yellow, orange, red. */
  | 'low' | 'mid' | 'high' | 'full'
