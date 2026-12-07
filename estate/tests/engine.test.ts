import {describe,it,expect} from 'vitest'
import {advance,newGame,type Game} from '../src/engine'
import {board} from '../src/board'
function roll(s:Game,face:number){
 let g=advance(advance(s,'roll',()=>(face-.5)/6),'beginMove')
 while(g.phase==='moving')g=advance(g,'step')
 return g
}
describe('local table',()=>{
 it('places every tile on a unique clockwise perimeter square',()=>{
  expect(board).toHaveLength(28)
  expect(new Set(board.map(t=>[t.x,t.y].join())).size).toBe(28)
  expect([0,7,14,21].map(i=>[board[i].x,board[i].y])).toEqual([[0,7],[0,0],[7,0],[7,7]])
  board.forEach((t,i)=>{const next=board[(i+1)%28];expect(Math.abs(t.x-next.x)+Math.abs(t.y-next.y)).toBe(1)})
 })
 it.each([1,2,3,4,5,6])('moves one square per pip on %i',face=>{
  const g=roll(newGame(),face)
  expect([g.die,g.players[0].position,g.phase]).toEqual([face,face,'offer'])
 })
 it.each([1,4])('credits START exactly once when moving %i from 27',face=>{
  const g=newGame();g.players[0].position=27
  const result=roll(g,face)
  expect(result.players[0].cash).toBe(1700)
  expect(result.players[0].position).toBe(face-1)
  expect(advance(result,'step')).toBe(result)
 })
 it('rejects early handoff and repeated rolls',()=>{
  const g=newGame();expect(advance(g,'end')).toBe(g)
  const r=advance(g,'roll');expect(advance(r,'roll')).toBe(r)
  const m=advance(r,'beginMove');expect(advance(m,'end')).toBe(m)
 })
 it('cycles four players, preserving each balance and position',()=>{
  let s=newGame()
  for(let i=0;i<4;i++)s=advance(advance(roll(s,i+1),'buy'),'end')
  expect(s.active).toBe(0);expect(s.turn).toBe(5)
  expect(s.players.map(p=>p.position)).toEqual([1,2,3,4])
  expect(s.players.map(p=>p.cash)).toEqual([1420,1400,1300,1380])
  expect(s.history).toHaveLength(8)
 })
 it('buys once and transfers rent on a later visit',()=>{
  const offer=roll(newGame(),1)
  expect(advance(offer,'end')).toBe(offer)
  const bought=advance(offer,'buy')
  expect(bought.owners[1]).toBe(0)
  expect(bought.players[0].cash).toBe(1420)
  expect(advance(bought,'buy')).toBe(bought)
  const landed=roll(advance(bought,'end'),1)
  expect(landed.players.map(p=>p.cash)).toEqual([1428,1492,1500,1500])
  expect(landed.phase).toBe('landed')
 })
 it('allows a pass on an unaffordable property without changing ownership',()=>{
  const game=newGame();game.players[0].cash=79
  const offer=roll(game,1)
  expect(offer.phase).toBe('offer')
  expect(advance(offer,'buy')).toBe(offer)
  const passed=advance(offer,'pass')
  expect(passed.phase).toBe('landed')
  expect(passed.owners[1]).toBeUndefined()
 })
 it('gives a bonus roll for each six after its landing is resolved',()=>{
  let game=newGame()
  for (let i=0;i<2;i++){
   const result=roll(game,6)
   expect(advance(result,'end')).toBe(result)
   game=advance(advance(result,'buy'),'end')
   expect([game.active,game.turn,game.bonusRolls]).toEqual([0,1,1])
  }
  game=advance(advance(roll(game,1),'buy'),'end')
  expect([game.active,game.turn,game.bonusRolls]).toEqual([1,2,0])
 })
 it('exchanges two owned properties only after the requested owner accepts at the trade corner',()=>{
  const initial=newGame();initial.players[0].position=20;initial.owners={1:0,2:1}
  const propose={type:'proposeTrade',offered:1,requested:2} as const
  expect(advance(initial,propose)).toBe(initial)
  const market=roll(initial,1)
  expect(advance(market,{...propose,requested:3})).toBe(market)
  expect(advance(market,{...propose,offered:2})).toBe(market)
  const offer=advance(market,propose)
  expect(advance(offer,'end')).toBe(offer)
  expect(advance(offer,{type:'answerTrade',player:2,accept:true})).toBe(offer)
  const accepted=advance(offer,{type:'answerTrade',player:1,accept:true})
  expect(accepted.owners).toEqual({1:1,2:0})
  expect(accepted.players).toEqual(initial.players.map(p=>p.id===0?{...p,position:21}:p))
  expect(accepted.phase).toBe('landed')
  expect(advance(offer,{type:'answerTrade',player:1,accept:false}).owners).toEqual(initial.owners)
 })
 it('reveals a cash surprise once and sends unaffordable expenses to debt',()=>{
  const initial=newGame();initial.players[0].position=6;initial.players[0].cash=40
  const landing=roll(initial,1)
  expect(landing.phase).toBe('surprise')
  expect(advance(landing,'end')).toBe(landing)
  const jackpot=advance(landing,'reveal',()=>0)
  expect(jackpot.players[0].cash).toBe(540)
  expect(advance(jackpot,'reveal',()=>0)).toBe(jackpot)
  const expense=advance(advance(landing,'reveal',()=>.6),'continuePrize')
  expect(expense.debt).toEqual({amount:100,creditor:null,reason:'for the surprise expense'})
  expect(expense.players[0].cash).toBe(40)
  expect(advance(landing,'reveal',()=>.99).prize?.text).toBe('Nothing Happens')
 })
 it('banks a surprise bonus alongside a six and consumes one bonus per additional roll',()=>{
  const initial=newGame();initial.players[0].position=1
  const result=advance(roll(initial,6),'reveal',()=>.5)
  const bonus=advance(advance(result,'continuePrize'),'end')
  expect(bonus.bonusRolls).toBe(2)
  const afterOne=advance(advance(roll(bonus,1),'pass'),'end')
  expect(afterOne.bonusRolls).toBe(1)
  expect(afterOne.active).toBe(0)
 })
 it('reveals the transfer before resolving the destination, including normal rent',()=>{
  const initial=newGame();initial.players[0].position=6;initial.owners={8:1}
  const draws=[.46,.27]
  const prize=advance(roll(initial,1),'reveal',()=>draws.shift()!)
  expect(prize.phase).toBe('prize')
  expect(prize.prize).toEqual({text:'Random Transfer · Maple Heights',destination:8})
  expect(prize.players[0].position).toBe(7)
  const landed=advance(prize,'continuePrize')
  expect(landed.players[0].position).toBe(8)
  expect(landed.players.map(p=>p.cash)).toEqual([1482,1518,1500,1500])
  expect(advance(landed,'continuePrize')).toBe(landed)
 })
 it.each([[0,'landed'],[1,'offer'],[14,'jail'],[21,'market']] as const)('sends a transfer to %i and applies the destination rule', (destination,phase)=>{
  const initial=newGame(2);initial.players[0].position=6
  const draws=[.46,(destination-(destination>7?1:0)+.1)/27]
  const result=advance(advance(roll(initial,1),'reveal',()=>draws.shift()!),'continuePrize')
  expect(result.phase).toBe(phase)
  expect(result.players[0].cash).toBe(destination===0?1700:1500)
 })
 it('resolves rent debt without overdrawing and skips rent on your own tile',()=>{
  const s=newGame();s.owners={1:1,2:0};s.players[0].cash=3
  const landed=roll(s,1)
  expect(landed.phase).toBe('debt')
  expect(landed.players.map(p=>p.cash)).toEqual([3,1500,1500,1500])
  expect(advance(landed,'bankrupt')).toBe(landed)
  const mortgaged=advance(landed,{type:'mortgage',tile:2})
  const paid=advance(mortgaged,'payDebt')
  expect(paid.players.map(p=>p.cash)).toEqual([45,1508,1500,1500])
  expect(roll(advance(paid,'end'),1).players[1].cash).toBe(1508)
 })
 it('charges transport rent by portfolio size and utility rent by arrival roll',()=>{
  const s=newGame();s.owners={3:1,11:1,18:1,25:2}
  expect(roll(s,3).players[0].cash).toBe(1450)
  s.owners[25]=1
  expect(roll(s,3).players[0].cash).toBe(1400)
  s.players[0].position=14
  expect(roll(s,4).players[0].cash).toBe(1484)
 })
 it('allows one upgrade per turn and stacks rent when the same tile is upgraded again',()=>{
  const initial=newGame(2);initial.owners={1:0}
  const upgrade={type:'upgrade',tile:1} as const
  expect(advance(initial,upgrade)).toBe(initial)
  initial.owners[2]=0
  const game=advance(initial,upgrade)
  expect([game.active,game.turn]).toEqual([1,2])
  expect(game.players[0].cash).toBe(1460)
  expect(game.upgrades).toEqual({1:8})
  expect(advance(game,upgrade)).toBe(game)
  const visitor=roll(game,1)
  expect(visitor.players.map(p=>p.cash)).toEqual([1476,1484])
  const ownerTurn=advance(visitor,'end')
  const secondUpgrade=advance(ownerTurn,upgrade)
  expect(secondUpgrade.upgrades).toEqual({1:16})
  expect(secondUpgrade.players[0].cash).toBe(1436)
  expect(secondUpgrade.active).toBe(1)
  const laterVisit=roll({...secondUpgrade,players:secondUpgrade.players.map(p=>p.id===1?{...p,position:0}:p)},1)
  expect(laterVisit.players.map(p=>p.cash)).toEqual([1460,1460])
  initial.players[0].cash=39
  expect(advance(initial,upgrade)).toBe(initial)
 })
 it('requires all three tiles in a three-property group',()=>{
  const game=newGame(2)
  const action={type:'upgrade',tile:4} as const
  game.owners={4:0,5:0}
  expect(advance(game,action)).toBe(game)
  game.owners[6]=1
  expect(advance(game,action)).toBe(game)
  game.owners[6]=0
  const result=advance(game,action)
  expect(result.upgrades).toEqual({4:12})
  expect(result.players[0].cash).toBe(1440)
  expect(result.active).toBe(1)
 })
 it('creates the selected number of seats and rotates back from the last seat',()=>{
  for(const count of [2,3,4] as const){
   const initial=newGame(count,true)
   expect(initial.players).toHaveLength(count)
   expect(initial.players.filter(p=>p.bot)).toHaveLength(count-1)
   expect(advance({...initial,active:count-1,phase:'landed'},'end').active).toBe(0)
  }
 })
 it('charges $100 for immediate jail release and keeps a bonus roll on six',()=>{
  const initial=newGame();initial.players[0].position=8
  const jail=roll(initial,6)
  expect(jail.phase).toBe('jail')
  expect(advance(jail,'end')).toBe(jail)
  const released=advance(jail,'payJail')
  expect(released.players[0].cash).toBe(1400)
  expect(released.players[0].jailTurns).toBe(0)
  const next=advance(released,'end')
  expect([next.phase,next.active,next.bonusRolls]).toEqual(['ready',0,1])
  expect(roll(next,1).players[0].position).toBe(15)
 })
 it('blocks exactly three future turns, rejecting rolls during the sentence',()=>{
  const initial=newGame();initial.players[0].position=8;initial.players[0].cash=99
  const jail=roll(initial,6)
  expect(advance(jail,'payJail')).toBe(jail)
  let game=advance(advance(jail,'serveJail'),'end')
  expect(game.active).toBe(1)
  for (let remaining=3;remaining>=0;remaining--){
   for (let i=0;i<3;i++) game=advance(advance(roll(game,1),'pass'),'end')
   expect(game.players[0].jailTurns).toBe(remaining)
   expect(game.active).toBe(0)
   if(remaining){
    expect(game.phase).toBe('blocked')
    expect(advance(game,'roll')).toBe(game)
    game=advance(game,'skipBlockedTurn')
   }else{
    expect(game.phase).toBe('ready')
    expect(roll(game,1).players[0].position).toBe(15)
   }
  }
 })
})
