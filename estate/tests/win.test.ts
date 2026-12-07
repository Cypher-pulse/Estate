import {expect,it} from 'vitest'
import {advance,newGame,playerProfit,rentFor,standings,type Game} from '../src/engine'

function debt(game:Game, amount:number, creditor:number|null):Game {
  return {...game,phase:'debt',debt:{amount,creditor,reason:'for testing'}}
}

it('declares the last solvent player the winner and transfers assets to the creditor',()=>{
  const game=newGame(2)
  game.owners={1:0}
  game.players[0].cash=5
  game.upgrades={1:8}
  const owed=debt(game,100,1)
  const done=advance(owed,'bankrupt')
  expect(done.phase).toBe('gameOver')
  expect(done.owners).toEqual({1:1})
  expect(done.upgrades).toEqual({1:8})
  expect(done.players.map(player=>player.cash)).toEqual([0,1505])
  expect(standings(done)).toEqual([1,0])
  expect(advance(done,'roll')).toBe(done)
})

it('skips eliminated seats and returns bank-debt assets free of prior liens',()=>{
  const game=newGame(3)
  game.players[0].cash=0
  game.owners={1:0}
  game.upgrades={1:16}
  game.mortgaged={1:true}
  const state=advance(debt(game,100,null),'bankrupt')
  expect(state.owners).toEqual({})
  expect(state.mortgaged).toEqual({})
  expect(state.upgrades).toEqual({})
  expect(state.active).toBe(1)
  expect(advance({...state,active:2,phase:'landed'},'end').active).toBe(1)
})

it('counts asset equity, deducts outstanding obligations and prevents mortgage profit',()=>{
  const game=newGame(2)
  game.owners={1:0}
  game.players[0].cash=1420
  expect(playerProfit(game,0)).toBe(0)
  const broke={...game,players:[{...game.players[0],cash:20},game.players[1]]}
  const owed=debt(broke,50,null)
  expect(playerProfit(owed,0)).toBe(-1450)
  const mortgage=advance(owed,{type:'mortgage',tile:1})
  expect(playerProfit(mortgage,0)).toBe(-1450)
  expect(rentFor(1,mortgage.owners,1,mortgage.upgrades,mortgage.mortgaged)).toBe(0)
  const paid=advance(mortgage,'payDebt')
  expect(paid.players[0].cash).toBe(10)
  expect(playerProfit(paid,0)).toBe(-1450)
})

it('continues after a racer qualifies, locks the ranks, and assigns the last place',()=>{
  const game=newGame(4,false,500)
  game.players.forEach(player=>{player.position=27})
  game.players[2].cash=1900
  game.players[0].cash=1800
  game.players[1].cash=1810
  const passStart=(g:Game,active:number)=>advance({...g,active,phase:'moving',remaining:1,die:1},'step')
  const first=passStart(game,2)
  expect(first.finished).toEqual([2])
  expect(first.phase).toBe('landed')
  const second=passStart(first,0)
  expect(second.finished).toEqual([2,0])
  expect(second.phase).toBe('landed')
  const done=passStart(second,1)
  expect(done.finished).toEqual([2,0,1])
  expect(done.phase).toBe('gameOver')
  expect(standings(done)).toEqual([2,0,1,3])
})
