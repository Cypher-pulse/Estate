import {describe, expect, it} from 'vitest'
import {advance,newGame,type Game} from '../src/engine'
import {botAction} from '../src/bot'
import {automaticAction} from '../src/turns'

describe('bot decisions',()=>{
  it('buys an affordable asset and saves its cash when a rival has expensive tiles ahead',()=>{
    const game:Game={...newGame(2,true),active:1,phase:'offer'}
    game.players[1].position=1
    game.players[1].cash=145
    expect(botAction(game)).toBe('buy')
    game.owners={2:0,3:0}
    game.upgrades={2:90,3:200}
    expect(botAction(game)).toBe('pass')
  })

  it('explains a poor swap by declining and keeps the human at the market to revise it',()=>{
    const game:Game={...newGame(2,true),phase:'market',owners:{1:0,3:1,11:1}}
    const offer=advance(game,{type:'proposeTrade',offered:1,requested:3})
    const response=botAction(offer)!
    expect(response).toEqual({type:'answerTrade',player:1,accept:false})
    const revised=advance(offer,response)
    expect(revised.phase).toBe('market')
    expect(revised.receipt).toMatch(/Bot 1 declined/)
    expect(revised.owners).toEqual(game.owners)
    expect(advance(revised,'skipMarket').phase).toBe('landed')
  })

  it('accepts a cheaper property when it completes a valuable group',()=>{
    const game:Game={...newGame(2,true),phase:'market',owners:{12:0,13:1,15:1}}
    game.players[0].position=21
    const offer=advance(game,{type:'proposeTrade',offered:12,requested:15})
    const response=botAction(offer)!
    expect(response).toEqual({type:'answerTrade',player:1,accept:true})
    expect(advance(offer,response).owners).toEqual({12:1,13:1,15:0})
  })

  it('initiates beneficial trade offers and waits for a human response',()=>{
    const game:Game={...newGame(2,true),active:1,phase:'market',owners:{12:0,13:1,15:1,16:1,17:0}}
    const action=botAction(game)!
    expect(action).toEqual({type:'proposeTrade',offered:13,requested:17})
    const offer=advance(game,action)
    expect(botAction(offer)).toBeUndefined()
    const answer=advance(offer,{type:'answerTrade',player:0,accept:false})
    expect(answer.phase).toBe('landed')
  })

  it('continues a seeded game without issuing illegal actions',()=>{
    let state=1835
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32)
    let game=newGame(3,true)
    game.players[0].bot=true
    for(let step=0;step<1200;step++){
      const action=botAction(game)??automaticAction(game)?.[0]
      expect(action).toBeDefined()
      const next=advance(game,action!,random)
      expect(next).not.toBe(game)
      expect(next.players.every(player=>player.cash>=0)).toBe(true)
      game=next
    }
    expect(Object.keys(game.owners).length).toBeGreaterThan(10)
  })
})
