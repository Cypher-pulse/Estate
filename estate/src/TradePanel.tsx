import {useState} from 'react'
import {board} from './board'
import type {Game, Action} from './engine'

export function TradePanel({game, dispatch}: {game: Game; dispatch: (action: Action) => void}) {
  const mine = board.flatMap((_, index) => game.owners[index] === game.active ? [index] : [])
  const theirs = board.flatMap((_, index) => {
    const owner = game.owners[index]
    return owner !== undefined && owner !== game.active ? [index] : []
  })
  const [offered, setOffered] = useState(mine[0])
  const [requested, setRequested] = useState(theirs[0])
  const canTrade = offered !== undefined && requested !== undefined
  return <form className="trade-form" onSubmit={event => {
    event.preventDefault()
    if (canTrade) dispatch({type: 'proposeTrade', offered, requested})
  }}>
    {game.receipt&&<p className="trade-response" role="status">{game.receipt}</p>}
    {canTrade ? <>
      <label htmlFor="offered">Your property</label>
      <select id="offered" value={offered} onChange={event => setOffered(Number(event.target.value))}>
        {mine.map(index => <option key={index} value={index}>{board[index].name}</option>)}
      </select>
      <label htmlFor="requested">Property you want</label>
      <select id="requested" value={requested} onChange={event => setRequested(Number(event.target.value))}>
        {theirs.map(index => <option key={index} value={index}>{board[index].name} · {game.players[game.owners[index]!].name}</option>)}
      </select>
    </> : <p>{mine.length ? 'Other players have no property to trade yet.' : 'You have no property to trade yet.'}</p>}
    <div className="offer-actions">
      {canTrade && <button className="action" type="submit">Offer swap</button>}
      <button className="secondary" type="button" onClick={() => dispatch('skipMarket')}>Skip</button>
    </div>
  </form>
}
