export const profitTargets = [500,1000,2000] as const
export type WinTarget = number

export function isWinTarget(value: unknown): value is WinTarget {
  return typeof value==='number' && Number.isSafeInteger(value) && value>=0
}

export const assetRates = { sale:.8, mortgage:.5, mortgageInterest:.1 }

export const rollClock = {duration:60_000, warningSeconds:10, allowedMisses:3}

export const decisionDuration = 120_000
