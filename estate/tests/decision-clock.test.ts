import {expect,it} from 'vitest'
import {activeClock,advance,newGame,resumeAfterPause,type Game} from '../src/engine'

function rollToFirst(game:Game) {
  const rolling=advance(game,'roll',()=>0,2000)
  return advance(advance(rolling,'beginMove',()=>0,2500),'step',()=>0,3000)
}

it('starts the 120 seconds at the landing prompt and passes a last-moment purchase at expiry',()=>{
  const offer=rollToFirst(newGame(2,false,0,1000))
  expect(activeClock(offer)).toEqual({action:'decisionTimeout',deadline:123_000})
  expect(advance(offer,'decisionTimeout',()=>0,122_999)).toBe(offer)
  expect(advance(offer,'buy',()=>0,122_999).owners[1]).toBe(0)
  const missed=advance(offer,'buy',()=>0,123_000)
  expect(missed.owners[1]).toBeUndefined()
  expect(missed.active).toBe(1)
  expect(missed.players[0].missedRolls).toBe(1)
  expect(missed.rollDeadline).toBe(183_000)
  expect(missed.turnNotice).toContain('Purchase passed')
})

it('shares the fourth-miss limit with the roll clock',()=>{
  const game=newGame(2,false,0,1000)
  game.players[0].missedRolls=3
  const offer=rollToFirst(game)
  const done=advance(offer,'decisionTimeout',()=>0,offer.decisionDeadline!)
  expect(done.players[0].busted).toBe(true)
  expect(done.phase).toBe('gameOver')
})

it('gives a trade recipient their own deadline and charges a miss to that recipient',()=>{
  const market:Game={...newGame(2,false,0,0),phase:'market',decisionDeadline:120_000,owners:{1:0,2:1}}
  const trade=advance(market,{type:'proposeTrade',offered:1,requested:2},()=>0,119_000)
  expect(activeClock(trade)?.deadline).toBe(239_000)
  const missed=advance(trade,'decisionTimeout',()=>0,239_000)
  expect(missed.phase).toBe('landed')
  expect(missed.owners).toEqual(market.owners)
  expect(missed.players.map(player=>player.missedRolls)).toEqual([0,1])
})

it('preserves the remaining market budget when a bot declines',()=>{
  const market:Game={...newGame(2,true,0,0),phase:'market',decisionDeadline:120_000,owners:{1:0,2:1}}
  const trade=advance(market,{type:'proposeTrade',offered:1,requested:2},()=>0,110_000)
  const declined=advance(trade,{type:'answerTrade',player:1,accept:false},()=>0,112_000)
  expect(declined.phase).toBe('market')
  expect(activeClock(declined)?.deadline).toBe(122_000)
})

it('keeps the same landing budget after a surprise transfer and preserves it across pause',()=>{
  const game=newGame(2,false,0,1000)
  game.players[0].position=6
  const surprise=rollToFirst(game)
  const draws=[.46,.04]
  const prize=advance(surprise,'reveal',()=>draws.shift()!,4000)
  const offer=advance(prize,'continuePrize',()=>0,7000)
  expect(offer.phase).toBe('offer')
  expect(offer.decisionDeadline).toBe(123_000)
  expect(activeClock(resumeAfterPause(offer,10000,16000))?.deadline).toBe(129_000)
})

it('settles rent from assets when a debt decision times out',()=>{
  const game=newGame(2,false,0,1000)
  game.players[0].cash=2
  game.owners={1:1,2:0}
  const debt=rollToFirst(game)
  expect(debt.phase).toBe('debt')
  const missed=advance(debt,'decisionTimeout',()=>0,123_000)
  expect(missed.debt).toBeNull()
  expect(missed.mortgaged[2]).toBe(true)
  expect(missed.players.map(player=>player.cash)).toEqual([44,1508])
  expect(missed.active).toBe(1)
})
