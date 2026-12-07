import { board, economy, jailRules, rentUpgrade } from './board.ts'

import { surprises } from './surprises.ts'
import {assetRates, decisionDuration, rollClock, type WinTarget} from './winRules.ts'

export type Phase = 'ready' | 'rolling' | 'moving' | 'offer' | 'market' | 'trade' | 'surprise' | 'prize' | 'jail' | 'blocked' | 'debt' | 'landed' | 'gameOver'
export type Action = 'roll' | 'beginMove' | 'step' | 'buy' | 'pass' | 'end' | 'skipMarket' | 'reveal' | 'continuePrize' | 'payJail' | 'serveJail' | 'skipBlockedTurn' | 'payDebt' | 'bankrupt' | 'rollTimeout' | 'decisionTimeout'
  | { type: 'upgrade'; tile: number }
  | { type: 'sell' | 'mortgage' | 'redeem'; tile: number }
  | { type: 'proposeTrade'; offered: number; requested: number }
  | { type: 'answerTrade'; accept: boolean; player: number }

type Trade = { offered: number; requested: number; partner: number }
export const colors = ['#579cf6', '#58bb83', '#ec7972', '#efbf54']

export type SeatCount = 2 | 3 | 4

export function newGame(count: SeatCount = 4, bots = false, target: WinTarget = 0, now = Date.now()) {
  return {
    players: colors.slice(0,count).map((color, id) => ({ id, name: bots && id>0 ? 'Bot '+id : 'Player '+(id+1), bot: bots && id>0, color, position: 0, bankrupt: false, busted: false, leftGame: false, missedRolls: 0, jailTurns: 0, cash: economy.initialCash })),
    owners: {} as Partial<Record<number, number>>,
    upgrades: {} as Partial<Record<number, number>>,
    mortgaged: {} as Partial<Record<number, true>>,
    target,
    finished: [] as number[],
    eliminated: [] as number[],
    debt: null as { amount: number; creditor: number | null; reason: string } | null,
    active: 0,
    rollDeadline: now + rollClock.duration,
    decisionDeadline: null as number | null,
    tradeDeadline: null as number | null,
    turnNotice: '',
    turn: 1,
    phase: 'ready' as Phase,
    die: 1,
    remaining: 0,
    bonusRolls: 0,
    trade: null as Trade | null,
    prize: null as { text: string; destination?: number; expense?: number } | null,
    reward: 0,
    receipt: '',
    history: [] as string[],
  }
}

export type Game = ReturnType<typeof newGame>

export function isEliminated(player: Game['players'][number]): boolean {
  return player.bankrupt || player.busted || player.leftGame
}

export function upgradeFor(game: Game, position: number) {
  const tile = board[position]
  if (!tile?.price || game.mortgaged[position] || game.owners[position] !== game.active) return
  const groupTiles = board.filter(other => other.group === tile.group && other.price > 0)
  const ownsGroup = groupTiles.length > 1 && board.every((other, index) =>
    other.group !== tile.group || !other.price || game.owners[index] === game.active)
  if (ownsGroup) return { cost: Math.round(tile.price * rentUpgrade.costRate), increase: Math.round(tile.price * rentUpgrade.increaseRate) }
}

export function rentFor(position: number, owners: Game['owners'], die: number, upgrades: Game['upgrades'] = {}, mortgaged: Game['mortgaged'] = {}): number {
  if (mortgaged[position]) return 0
  const tile = board[position]
  const addedRent = upgrades[position] ?? 0
  if (tile.group === 'Utility') return economy.utilityMultiplier * die
  if (tile.group === 'Transit') {
    const owner = owners[position]
    const count = board.filter((asset, index) => asset.group === 'Transit' && owners[index] === owner).length
    return economy.transportRent * 2 ** (owner === undefined ? 0 : count - 1) + addedRent
  }
  return Math.round(tile.price * economy.propertyRentRate) + addedRent
}

function nextTurn(game: Game): Game {
  let active = game.active
  do { active = (active + 1) % game.players.length } while (isEliminated(game.players[active]) && active !== game.active)
  const phase = game.players[active].jailTurns > 0 ? 'blocked' : 'ready'
  return { ...game, active, phase, turn: game.turn + 1, bonusRolls: 0, turnNotice: '', decisionDeadline:null, tradeDeadline:null }
}

function record(game: Game, entry: string): Game {
  return { ...game, history: [entry, ...game.history].slice(0, 50) }
}

export function mortgageValue(tile: number): number {
  return Math.floor(board[tile].price * assetRates.mortgage)
}

export function saleValue(game: Game, tile: number): number {
  return Math.floor(board[tile].price * assetRates.sale) - (game.mortgaged[tile] ? mortgageValue(tile) : 0)
}

export function releaseCost(tile: number): number {
  return mortgageValue(tile) + Math.ceil(mortgageValue(tile) * assetRates.mortgageInterest)
}

export function playerProfit(game: Game, player: number): number {
  const holdings = board.reduce((total,tile,index)=>game.owners[index]===player
    ? total + tile.price - (game.mortgaged[index] ? mortgageValue(index) : 0) : total,0)
  const obligation = game.debt && game.active === player ? game.debt.amount : 0
  return game.players[player].cash + holdings - obligation - economy.initialCash
}

export function standings(game: Game): number[] {
  const unranked = game.players.filter(player=>!isEliminated(player) && !game.finished.includes(player.id))
  return [...game.finished,...unranked.map(player=>player.id),...game.eliminated.filter(id=>!game.finished.includes(id)).reverse()]
}

function conclude(game: Game): Game {
  if (game.phase === 'gameOver') return game
  if (game.phase === 'debt' && game.players.filter(player=>!isEliminated(player)).length>1) return game
  let updated = game
  if(game.target){
    for(const player of game.players){
      if(isEliminated(player) || updated.finished.includes(player.id) || playerProfit(updated,player.id)<game.target) continue
      updated = record({...updated,finished:[...updated.finished,player.id]},
        player.name+' reached the $'+game.target+' profit target · #'+(updated.finished.length+1))
    }
  }
  const live = updated.players.filter(player=>!isEliminated(player))
  const raceComplete = updated.target && updated.finished.length > 0 &&
    live.filter(player=>!updated.finished.includes(player.id)).length <= 1
  return live.length <= 1 || (raceComplete && game.phase!=='prize') ? {...updated,phase:'gameOver',bonusRolls:0} : updated
}

function charge(game: Game, amount: number, creditor: number | null, reason: string): Game {
  const player = game.players[game.active]
  if(amount>player.cash) return {...game,phase:'debt',debt:{amount,creditor,reason},receipt:''}
  const players = game.players.map(q => {
    if(q.id===player.id) return {...q,cash:q.cash-amount}
    if(q.id===creditor) return {...q,cash:q.cash+amount}
    return q
  })
  const receipt = 'Paid $' + amount + ' ' + reason
  return record({...game,players,phase:'landed',debt:null,receipt},player.name+' · '+receipt)
}

function manageAsset(game: Game, action: 'sell'|'mortgage'|'redeem', tile: number): Game {
  const player = game.players[game.active]
  if(!board[tile]?.price || game.owners[tile]!==player.id) return game
  const mortgaged = {...game.mortgaged}
  const owners = {...game.owners}
  const upgrades = {...game.upgrades}
  let change: number
  if(action==='redeem'){
    const cost = releaseCost(tile)
    if(game.phase!=='ready' || !mortgaged[tile] || player.cash<cost) return game
    change = -cost
    delete mortgaged[tile]
  }else{
    if(game.phase!=='debt' && !(game.phase==='ready' && action==='sell')) return game
    if(action==='mortgage'){
      if(mortgaged[tile]) return game
      change = mortgageValue(tile)
      mortgaged[tile] = true
    }else{
      change = saleValue(game,tile)
      delete owners[tile]
      delete mortgaged[tile]
      delete upgrades[tile]
    }
  }
  const players = game.players.map(q=>q.id===player.id?{...q,cash:q.cash+change}:q)
  const verb = action==='sell'?'Sold':action==='mortgage'?'Mortgaged':'Redeemed'
  const updated=record({...game,players,owners,mortgaged,upgrades},
    player.name+' · '+verb+' '+board[tile].name+' · '+(change>=0?'+$':'−$')+Math.abs(change))
  if(action==='sell' && game.phase==='ready') {
    return {...nextTurn(updated),turnNotice:player.name+' sold '+board[tile].name+' for $'+change+' and used their turn.'}
  }
  return updated
}

export function liquidationFunds(game: Game): number {
  return board.reduce((total,_,tile)=>game.owners[tile]===game.active
    ? total+saleValue(game,tile) : total,game.players[game.active].cash)
}

function settleDebt(game: Game, action: 'payDebt'|'bankrupt'): Game {
  const debt = game.debt
  if(game.phase!=='debt' || !debt) return game
  if(action==='payDebt') return game.players[game.active].cash>=debt.amount
    ? charge(game,debt.amount,debt.creditor,debt.reason) : game
  const player = game.players[game.active]
  if(liquidationFunds(game)>=debt.amount) return game
  const owners={...game.owners}, upgrades={...game.upgrades}, mortgaged={...game.mortgaged}
  for(const [tile] of board.entries()){
    if(owners[tile]!==player.id) continue
    if(debt.creditor!==null) owners[tile]=debt.creditor
    else {
      delete owners[tile]
      delete upgrades[tile]
      delete mortgaged[tile]
    }
  }
  const players=game.players.map(q=>{
    if(q.id===player.id) return {...q,cash:0,bankrupt:true}
    if(q.id===debt.creditor) return {...q,cash:q.cash+player.cash}
    return q
  })
  return nextTurn(record({...game,players,owners,upgrades,mortgaged,debt:null,eliminated:[...game.eliminated,player.id]},
    player.name+' went bankrupt.'))
}

function resolveLanding(game: Game, position: number, transferred = false): Game {
  const player = game.players[game.active]
  const tile = board[position]
  const owner = game.owners[position]
  const landed = record({ ...game, phase: 'landed' },
    player.name + (transferred ? ' transferred to ' : ' rolled ' + game.die + ' · ') + tile.name + (game.reward ? ' · +$' + game.reward : ''))
  if (tile.group === 'Market') return { ...landed, phase: 'market' }
  if (tile.group === 'Lavender') return { ...landed, phase: 'surprise' }
  if (tile.group === 'Jail') return { ...landed, phase: 'jail' }
  if (!tile.price) return landed
  if (owner === undefined) return { ...landed, phase: 'offer' }
  if (owner === player.id) return { ...landed, receipt: 'You own this tile.' }
  const due = rentFor(position, game.owners, game.die, game.upgrades, game.mortgaged)
  if(!due) return {...landed,receipt:'This property is mortgaged.'}
  return charge(landed,due,owner,'rent to '+game.players[owner].name+' at '+tile.name)
}

function resolveTrade(game: Game, action: Extract<Action, {type: 'proposeTrade' | 'answerTrade'}>): Game {
  const player = game.players[game.active]
  if (action.type === 'proposeTrade') {
    const partner = game.owners[action.requested]
    if (game.phase !== 'market' || game.owners[action.offered] !== player.id ||
      partner === undefined || partner === player.id) return game
    return { ...game, receipt: '', phase: 'trade', trade: { offered: action.offered, requested: action.requested, partner } }
  }

  const trade = game.trade
  if (game.phase !== 'trade' || !trade || action.player !== trade.partner) return game
  const landed: Game = { ...game, phase: 'landed', trade: null }
  const partnerName = game.players[trade.partner].name
  if (!action.accept) {
    const receipt = partnerName + ' declined the swap. ' + (game.players[trade.partner].bot
      ? 'Try a different offer or skip.' : '')
    const phase = game.players[trade.partner].bot && !player.bot ? 'market' : 'landed'
    return record({ ...landed, phase, receipt: receipt.trim() }, receipt.trim())
  }
  if (game.owners[trade.offered] !== player.id || game.owners[trade.requested] !== trade.partner) return game
  const receipt = player.name + ' swapped ' + board[trade.offered].name + ' for ' + board[trade.requested].name
  const owners = { ...game.owners, [trade.offered]: trade.partner, [trade.requested]: player.id }
  return record({ ...landed, owners, receipt }, 'Trade · ' + receipt + ' with ' + partnerName)
}

function sampleRandom(random: () => number): number {
  const sample = random()
  if (!(sample >= 0 && sample < 1)) throw new RangeError('Random sample must be in [0,1)')
  return sample
}

function revealSurprise(game: Game, random: () => number): Game {
  let threshold = sampleRandom(random) * 100
  for (const outcome of surprises) {
    threshold -= outcome.weight
    if (threshold >= 0) continue
    const player = game.players[game.active]
    const cash = 'cash' in outcome ? outcome.cash : 0
    const expense = cash < 0 && player.cash < -cash ? -cash : undefined
    const bonusRolls = game.bonusRolls + ('extraRoll' in outcome ? 1 : 0)
    const cashText = cash > 0 ? ' · Received $' + cash : cash < 0 ? (expense ? ' · Owe $' : ' · Paid $') + -cash : ''
    let destination: number | undefined
    if ('transfer' in outcome) {
      destination = Math.floor(sampleRandom(random) * (board.length - 1))
      if (destination >= player.position) destination++
    }
    const text = outcome.title + (destination === undefined ? cashText : ' · ' + board[destination].name)
    const players = game.players.map(q => q.id === player.id ? { ...q, cash: q.cash + (expense ? 0 : cash) } : q)
    return record({ ...game, players, bonusRolls, prize: {text, destination, expense}, phase: 'prize' },
      player.name + ' · Surprise · ' + text)
  }
  return game
}

function returnTitles(game: Game, player: number) {
  const owners={...game.owners},upgrades={...game.upgrades},mortgaged={...game.mortgaged}
  for(const [tile] of board.entries()){
    if(owners[tile]!==player) continue
    delete owners[tile]
    delete upgrades[tile]
    delete mortgaged[tile]
  }
  return {owners,upgrades,mortgaged}
}

export function leaveRoomGame(game: Game, seat: number, now=Date.now()): Game {
  const player=game.players[seat]
  if(!player || isEliminated(player) || game.phase==='gameOver') return game
  const notice=player.name+' left the game.'
  const players=game.players.map(q=>q.id===seat?{...q,leftGame:true}:q)
  let next=record({...game,...returnTitles(game,seat),players,eliminated:[...game.eliminated,seat]},notice)
  if(seat===game.active){
    next=nextTurn({...next,trade:null,prize:null,debt:null,receipt:''})
    if(next.phase==='ready') next={...next,rollDeadline:now+rollClock.duration}
  }else if(game.trade?.partner===seat){
    const elapsed=game.tradeDeadline===null?0:Math.max(0,now-(game.tradeDeadline-decisionDuration))
    next={...next,trade:null,tradeDeadline:null,phase:'market',receipt:notice,
      decisionDeadline:game.decisionDeadline===null?now+decisionDuration:game.decisionDeadline+elapsed}
  }else if(game.debt?.creditor===seat){
    next={...next,debt:{...game.debt,creditor:null,reason:'for outstanding rent'}}
  }
  return conclude({...next,turnNotice:notice})
}

const decisionPhases = new Set<Phase>(['offer','market','trade','jail','surprise','debt'])

export function activeClock(game: Game) {
  if(game.phase==='ready') return { action:'rollTimeout' as const, deadline:game.rollDeadline }
  if(decisionPhases.has(game.phase)){
    const deadline=game.phase==='trade'?game.tradeDeadline:game.decisionDeadline
    if(deadline!==null) return {action:'decisionTimeout' as const,deadline}
  }
}

export function resumeAfterPause(game: Game, pausedAt: number, now=Date.now()): Game {
  const clock=activeClock(game)
  if(!clock || now<=pausedAt || clock.deadline<=pausedAt) return game
  const elapsed=now-pausedAt
  if(clock.action==='rollTimeout') return {...game,rollDeadline:game.rollDeadline+elapsed}
  return {...game,
    decisionDeadline:game.decisionDeadline===null?null:game.decisionDeadline+elapsed,
    tradeDeadline:game.tradeDeadline===null?null:game.tradeDeadline+elapsed,
  }
}

function missedAction(game: Game, seat: number) {
  const player=game.players[seat]
  const missedRolls=player.missedRolls+1
  const busted=missedRolls>rollClock.allowedMisses
  const players=game.players.map(q=>q.id===seat?{...q,missedRolls,busted}:q)
  const eliminated=busted?[...game.eliminated,seat]:game.eliminated
  return {players,eliminated,busted,missedRolls,player}
}

function missRoll(game: Game): Game {
  const {players,eliminated,busted,missedRolls,player}=missedAction(game,game.active)
  const titles=busted?returnTitles(game,player.id):{}
  const notice=busted?player.name+' is Busted after '+missedRolls+' missed actions.'
    : player.name+' ran out of time. Turn skipped ('+missedRolls+'/'+rollClock.allowedMisses+' warnings).'
  return {...nextTurn(record({...game,...titles,players,eliminated},notice)),turnNotice:notice}
}

function resolveExpiredDebt(game: Game): Game {
  const amount=game.debt!.amount
  if(liquidationFunds(game)<amount) return settleDebt(game,'bankrupt')

  let updated=game
  const holdings=board.flatMap((_,tile)=>game.owners[tile]===game.active?[tile]:[])
  for(const tile of holdings){
    if(updated.players[game.active].cash>=amount) break
    if(!updated.mortgaged[tile]) updated=manageAsset(updated,'mortgage',tile)
  }
  for(const tile of holdings){
    if(updated.players[game.active].cash>=amount) break
    updated=manageAsset(updated,'sell',tile)
  }
  return settleDebt(updated,'payDebt')
}

function missDecision(game: Game): Game {
  const seat=game.trade?.partner??game.active
  let next=game
  let result:string
  switch(game.phase){
    case 'trade':
      next={...game,trade:null,tradeDeadline:null,phase:'landed',receipt:''}
      result='Swap declined.'
      break
    case 'debt':
      next=resolveExpiredDebt(game)
      result=next.players[seat].bankrupt?'Debt caused bankruptcy.':'Debt paid.'
      break
    case 'jail':
      next=transition(game,'serveJail',Math.random)
      result='Serving Jail time.'
      break
    case 'offer': result='Purchase passed.'; break
    case 'market': result='Trading skipped.'; break
    default: result='Surprise skipped.'; break
  }
  const {players,eliminated,busted,missedRolls,player}=missedAction(next,seat)
  const titles=busted?returnTitles(next,seat):{}
  const notice=player.name+' ran out of decision time. '+result+
    (busted?' '+player.name+' is Busted.':' ('+missedRolls+'/'+rollClock.allowedMisses+' warnings).')
  const updated=record({...next,...titles,players,eliminated:[...new Set(eliminated)]},notice)
  if(game.phase==='trade') return {...updated,receipt:notice,turnNotice:notice}
  if(next.active!==game.active) return {...updated,turnNotice:notice}
  return {...nextTurn(updated),turnNotice:notice}
}

export function advance(game: Game, action: Action, random = Math.random, now = Date.now()): Game {
  if(game.phase==='gameOver') return game
  const clock=activeClock(game)
  const expired=clock && now>=clock.deadline
  const next=expired?(clock.action==='rollTimeout'?missRoll(game):missDecision(game)):transition(game,action,random)
  if(next===game)return game
  const remaining=game.phase==='trade' && next.phase==='market' && game.tradeDeadline!==null
    ? Math.max(0,game.tradeDeadline-now) : null
  const resumed=remaining===null || next.decisionDeadline===null ? next
    : {...next,decisionDeadline:next.decisionDeadline+decisionDuration-remaining}
  const updated=conclude(resumed)
  if(updated.phase==='ready' && (game.phase!=='ready' || game.turn!==updated.turn)){
    return {...updated,rollDeadline:now+rollClock.duration,decisionDeadline:null,tradeDeadline:null}
  }
  if(updated.phase==='trade' && game.phase!=='trade'){
    return {...updated,tradeDeadline:now+decisionDuration}
  }
  if(decisionPhases.has(updated.phase) && updated.decisionDeadline===null){
    return {...updated,decisionDeadline:now+decisionDuration}
  }
  return updated
}

function transition(game: Game, action: Action, random: () => number): Game {
  const player = game.players[game.active]

  if (typeof action !== 'string') {
    if (action.type === 'sell' || action.type === 'mortgage' || action.type === 'redeem') {
      return manageAsset(game,action.type,action.tile)
    }
    if (action.type === 'proposeTrade' || action.type === 'answerTrade') return resolveTrade(game, action)
    if (action.type !== 'upgrade') return game
    if (game.phase !== 'ready') return game
    const upgrade = upgradeFor(game, action.tile)
    if (!upgrade || player.cash < upgrade.cost) return game
    const players = game.players.map(q => q.id === player.id ? { ...q, cash: q.cash - upgrade.cost } : q)
    const upgrades = { ...game.upgrades, [action.tile]: (game.upgrades[action.tile] ?? 0) + upgrade.increase }
    return nextTurn(record({ ...game, players, upgrades },
      player.name + ' upgraded ' + board[action.tile].name + ' for $' + upgrade.cost + ' · Rent +$' + upgrade.increase))
  }

  if (action === 'payDebt' || action === 'bankrupt') return settleDebt(game,action)

  if (game.phase === 'jail' && (action === 'payJail' || action === 'serveJail')) {
    const pay = action === 'payJail'
    if (pay && player.cash < jailRules.releaseFee) return game
    const players = game.players.map(q => {
      if (q.id !== player.id) return q
      return pay ? { ...q, cash: q.cash - jailRules.releaseFee } : { ...q, jailTurns: jailRules.blockedTurns }
    })
    const receipt = pay ? 'Paid $' + jailRules.releaseFee + ' to leave Jail.' : 'Serving ' + jailRules.blockedTurns + ' turns in Jail.'
    return record({ ...game, players, receipt, phase: 'landed' }, player.name + ' · ' + receipt)
  }

  if (action === 'skipBlockedTurn' && game.phase === 'blocked') {
    const players = game.players.map(q => q.id === player.id ? { ...q, jailTurns: q.jailTurns - 1 } : q)
    return nextTurn(record({ ...game, players }, player.name + ' skipped a turn in Jail.'))
  }
  if (action === 'skipMarket' && game.phase === 'market') return { ...game, receipt: '', phase: 'landed' }
  if (action === 'reveal' && game.phase === 'surprise') return revealSurprise(game, random)
  if (action === 'continuePrize' && game.phase === 'prize' && game.prize) {
    const {destination, text, expense} = game.prize
    if(expense) return charge({...game,prize:null},expense,null,'for the surprise expense')
    if (destination === undefined) return { ...game, phase: 'landed', receipt: text, prize: null }
    const reward = destination === 0 ? economy.salary : 0
    const players = game.players.map(q => q.id === player.id ? {...q, position: destination, cash: q.cash + reward} : q)
    return resolveLanding({...game, players, reward, prize: null, receipt: ''}, destination, true)
  }

  if (action === 'roll' && game.phase === 'ready') {
    const value = sampleRandom(random)
    const die = 1 + Math.floor(value * 6)
    return { ...game, die, remaining: die, bonusRolls: Math.max(0, game.bonusRolls - 1), turnNotice: '', decisionDeadline:null, tradeDeadline:null, reward: 0, receipt: '', phase: 'rolling' }
  }

  if (action === 'beginMove' && game.phase === 'rolling') return { ...game, phase: 'moving' }

  if (action === 'step' && game.phase === 'moving') {
    const position = (player.position + 1) % board.length
    const salary = position === 0 ? economy.salary : 0
    const remaining = game.remaining - 1
    const players = game.players.map(q => q.id === player.id ? { ...q, position, cash: q.cash + salary } : q)
    const moved = { ...game, remaining, players, reward: game.reward + salary }
    return remaining ? moved : resolveLanding(moved, position)
  }

  if (game.phase === 'offer') {
    const position = player.position
    const tile = board[position]
    if (action === 'pass') return { ...game, phase: 'landed', receipt: 'Left available for purchase.' }
    if (action === 'buy' && tile.price > 0 && player.cash >= tile.price && game.owners[position] === undefined) {
      const players = game.players.map(q => q.id === player.id ? { ...q, cash: q.cash - tile.price } : q)
      const receipt = 'Bought for $' + tile.price
      return record({
        ...game, players, phase: 'landed', receipt, owners: { ...game.owners, [position]: player.id },
      }, player.name + ' bought ' + tile.name + ' for $' + tile.price)
    }
  }

  if (action === 'end' && game.phase === 'landed') {
    const bonusRolls = game.bonusRolls + (game.die === 6 ? 1 : 0)
    if (player.jailTurns === 0 && bonusRolls > 0) return { ...game, bonusRolls, phase: 'ready' }
    return nextTurn(game)
  }
  return game
}
