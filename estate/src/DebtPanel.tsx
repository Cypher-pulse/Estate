import {useState} from 'react'
import {board} from './board'
import {liquidationFunds, mortgageValue, saleValue, type Action, type Game} from './engine'

export function DebtPanel({game,send}:{game:Game;send:(action:Action)=>void}){
  const holdings = board.flatMap((_,tile)=>game.owners[tile]===game.active?[tile]:[])
  const [selection,setSelection] = useState(holdings[0])
  const tile = holdings.includes(selection)?selection:holdings[0]
  const debt=game.debt!
  const cash=game.players[game.active].cash
  const canPay=cash>=debt.amount
  const insolvent=liquidationFunds(game)<debt.amount
  return <div className="debt-panel">
    <div aria-live="polite"><h1>Raise cash</h1><p>Owe ${debt.amount} {debt.reason} · Cash ${cash}</p></div>
    {tile!==undefined&&<div className="trade-form">
      <label htmlFor="debt-property">Property</label>
      <select id="debt-property" value={tile} onChange={event=>setSelection(Number(event.target.value))}>
        {holdings.map(index=><option value={index} key={index}>{board[index].name}{game.mortgaged[index]?' · mortgaged':''}</option>)}
      </select>
      <div className="offer-actions">
        <button className="secondary" onClick={()=>send({type:'sell',tile})}>Sell ${saleValue(game,tile)}</button>
        {!game.mortgaged[tile]&&<button className="secondary" onClick={()=>send({type:'mortgage',tile})}>Mortgage ${mortgageValue(tile)}</button>}
      </div>
    </div>}
    <div className="offer-actions">
      {canPay&&<button className="action" onClick={()=>send('payDebt')}>Pay ${debt.amount}</button>}
      {insolvent&&<button className="action" onClick={()=>send('bankrupt')}>Declare bankruptcy</button>}
    </div>
  </div>
}
