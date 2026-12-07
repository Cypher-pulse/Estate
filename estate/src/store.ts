import {create} from 'zustand'
import {advance,newGame,type Action,type Game} from './engine'

export type CashChange = {id: number; player: number; amount: number}
type Table = {
  game: Game
  cashChanges: CashChange[]
  reset: (game: Game) => void
  sync: (game: Game) => void
  dispatch: (action: Action) => void
}

let nextChangeId = 0
function update(state: Table, game: Game) {
  if(game === state.game) return state
  const changes = game.players.flatMap((player, index)=>{
    const amount = player.cash - (state.game.players[index]?.cash ?? player.cash)
    return amount === 0 ? [] : [{id: ++nextChangeId, player: player.id, amount}]
  })
  return {game, cashChanges: changes.length ? [...state.cashChanges, ...changes].slice(-16) : state.cashChanges}
}

export const useTable=create<Table>(set=>({
  game: newGame(),
  cashChanges: [],
  reset: game=>set({game,cashChanges:[]}),
  sync: game=>set(state=>update(state,game)),
  dispatch: action=>set(state=>update(state,advance(state.game,action))),
}))
