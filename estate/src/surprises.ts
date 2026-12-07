// Weights sum to 100. Cash losses are limited to the player's available balance.
export const surprises = [
  { title: 'Jackpot', weight: 5, cash: 500 },
  { title: 'Cash Bonus', weight: 15, cash: 200 },
  { title: 'Small Reward', weight: 20, cash: 100 },
  { title: 'Random Transfer', weight: 10, transfer: true },
  { title: 'Extra Roll', weight: 10, extraRoll: true },
  { title: 'Unexpected Expense', weight: 15, cash: -100 },
  { title: 'Financial Setback', weight: 10, cash: -200 },
  { title: 'Nothing Happens', weight: 15, cash: 0 },
] as const
