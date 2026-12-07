import {expect,it} from 'vitest'
import {cleanUsername,usernameTaken} from '../src/usernames'

it('normalizes display names and accepts a blank optional username',()=>{
  expect(cleanUsername(undefined)).toBe('')
  expect(cleanUsername('  ')).toBe('')
  expect(cleanUsername('  Café   King_2  ')).toBe('Café King_2')
  expect(cleanUsername('Cafe\u0301')).toBe('Café')
})

it('rejects invalid names and compares room names case-insensitively',()=>{
  expect(cleanUsername('A'.repeat(25))).toBeNull()
  expect(cleanUsername('<Rohan>')).toBeNull()
  expect(cleanUsername({name:'Rohan'})).toBeNull()
  expect(usernameTaken(['Rohan S.'],'ROHAN S.')).toBe(true)
  expect(usernameTaken(['Rohan'],'CocoaFox26')).toBe(false)
})
