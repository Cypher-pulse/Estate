import {expect,it} from 'vitest'
import {advance,newGame,standings} from '../src/engine'
import {rollClock} from '../src/winRules'

it('accepts a roll just before the deadline but skips a roll arriving at the deadline',()=>{
  const game=newGame(2,false,0,1000)
  expect(game.rollDeadline).toBe(61_000)
  expect(advance(game,'roll',()=>0,60_999).phase).toBe('rolling')
  expect(advance(game,'rollTimeout',()=>0,60_999)).toBe(game)
  const expired=advance(game,'roll',()=>0,61_000)
  expect(expired.active).toBe(1)
  expect(expired.players[0].missedRolls).toBe(1)
  expect(expired.rollDeadline).toBe(121_000)
  expect(expired.turnNotice).toContain('Turn skipped')
})

it('busts a player on the fourth missed roll, releases their titles, and declares a winner',()=>{
  let game=newGame(2,false,0,0)
  game.owners={1:0}
  game.upgrades={1:8}
  game.mortgaged={1:true}
  for(let miss=1;miss<=4;miss++){
    game=advance(game,'rollTimeout',()=>0,game.rollDeadline)
    expect(game.players[0].missedRolls).toBe(miss)
    if(miss<4){
      expect(game.players[0].busted).toBe(false)
      game=advance({...game,phase:'landed',die:1},'end',()=>0,game.rollDeadline-1)
    }
  }
  expect(game.players[0].busted).toBe(true)
  expect(game.players[0].bankrupt).toBe(false)
  expect(game.owners).toEqual({})
  expect(game.upgrades).toEqual({})
  expect(game.mortgaged).toEqual({})
  expect(game.phase).toBe('gameOver')
  expect(standings(game)).toEqual([1,0])
})

it('gives each earned roll a fresh deadline and keeps the same deadline on redemption',()=>{
  const game=newGame(2,false,0,0)
  const ready=advance({...game,phase:'landed',die:6},'end',()=>0,80_000)
  expect(ready.active).toBe(0)
  expect(ready.rollDeadline).toBe(80_000+rollClock.duration)
  ready.owners={1:0}
  ready.mortgaged={1:true}
  const redeemed=advance(ready,{type:'redeem',tile:1},()=>0,90_000)
  expect(redeemed.rollDeadline).toBe(ready.rollDeadline)
})

it('sells one selected tile per turn for 80%, resets its improvements and allows repurchase',()=>{
  const game=newGame(2,false,0,0)
  game.owners={1:0,2:0}
  game.upgrades={1:8}
  const sold=advance(game,{type:'sell',tile:1},()=>0,1000)
  expect(sold.players[0].cash).toBe(1564)
  expect(sold.owners).toEqual({2:0})
  expect(sold.upgrades).toEqual({})
  expect(sold.active).toBe(1)
  expect(sold.turnNotice).toContain('used their turn')
  expect(advance(sold,{type:'sell',tile:2},()=>0,1000)).toBe(sold)
  let next=sold
  for(const action of ['roll','beginMove','step','buy'] as const)next=advance(next,action,()=>0,1000)
  expect(next.owners[1]).toBe(1)
  expect(next.players[1].cash).toBe(1420)
})
