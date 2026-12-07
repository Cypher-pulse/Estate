import {activeClock, type Action, type Game} from './engine.ts'

export function automaticAction(game: Game, reduced = false): [Action, number] | undefined {
  const clock=activeClock(game)
  if(clock)return [clock.action,Math.max(0,clock.deadline-Date.now())]
  switch (game.phase) {
    case 'rolling': return ['beginMove', reduced ? 32 : 880]
    case 'moving': return ['step', reduced ? 32 : 235]
    case 'blocked': return ['skipBlockedTurn', 1800]
    case 'prize': return ['continuePrize', 2200]
    case 'landed': return ['end', game.receipt ? 1700 : 1000]
  }
}

