import {expect,it} from 'vitest'
import {advance,leaveRoomGame,newGame,resumeAfterPause,standings} from '../src/engine'
import {isWinTarget} from '../src/winRules'

it('preserves remaining offline roll time on resume',()=>{
  const game=newGame(2,false,0,0)
  const resumed=resumeAfterPause(game,55_000,120_000)
  expect(resumed.rollDeadline).toBe(125_000)
  expect(resumed.players).toBe(game.players)
  expect(advance(resumed,'roll',()=>0,124_999).phase).toBe('rolling')
  expect(resumeAfterPause(game,60_000,120_000)).toBe(game)
})

it('accepts a custom whole-dollar target and applies it to the profit race',()=>{
  expect(isWinTarget(750)).toBe(true)
  expect(isWinTarget(750.5)).toBe(false)
  expect(isWinTarget('750')).toBe(false)
  expect(isWinTarget(-1)).toBe(false)
  const game=newGame(2,false,750)
  game.players[0].cash=2100
  game.players[0].position=27
  const result=advance({...game,phase:'moving',remaining:1,die:1},'step')
  expect(result.phase).toBe('gameOver')
  expect(standings(result)).toEqual([0,1])
})

it('forfeiting the active multiplayer seat releases titles and unblocks its turn',()=>{
  const game=newGame(3)
  game.owners={1:0}
  const left=leaveRoomGame({...game,phase:'offer'},0,2000)
  expect(left.active).toBe(1)
  expect(left.players[0].leftGame).toBe(true)
  expect(left.owners).toEqual({})
  expect(left.rollDeadline).toBe(62_000)
  expect(leaveRoomGame(left,0)).toBe(left)
  const ended=leaveRoomGame(left,2)
  expect(ended.phase).toBe('gameOver')
  expect(standings(ended)).toEqual([1,2,0])
})
