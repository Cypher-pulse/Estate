import {board, economy, jailRules} from './board.ts'
import {isEliminated, liquidationFunds, mortgageValue, releaseCost, rentFor, upgradeFor, type Action, type Game} from './engine.ts'

const assets = board.flatMap((tile, index) => tile.price ? [index] : [])
const groupAssets = new Map(board.map(({group}) => [group, assets.filter(index => board[index].group === group)]))
const averageDie = 3.5
type Owners = Game['owners']

// Estimate near-term visits from public token positions. Weight immediate rolls
// most heavily, account for Jail, and do not sample the live game's random source.
function forecast(game: Game, rolls: number) {
  const jail = board.findIndex(tile => tile.group === 'Jail')
  return game.players.map(player => {
    if(isEliminated(player)) return board.map(()=>0)
    let positions = board.map((_, index) => Number(index === player.position))
    const visits = board.map(() => 0)
    for (let turn = 0; turn < rolls; turn++) {
      if (turn < player.jailTurns) continue
      const next = board.map(() => 0)
      for (const [position, probability] of positions.entries()) {
        if (!probability) continue
        for(let face = 1; face <= 6; face++) {
          const destination = (position + face) % board.length
          next[destination] += probability / 6
        }
      }
      const urgency = .88 ** turn
      next.forEach((probability, index) => { visits[index] += probability * urgency })
      // Jail release is valued separately. Keep forecasting its outbound routes.
      if (next[jail] && player.cash < jailRules.releaseFee) next[jail] *= .5
      positions = next
    }
    return visits
  })
}

function portfolio(game: Game, owners: Owners, player: number, visits: number[][]) {
  let value = 0
  for (const index of assets) {
    if (owners[index] !== player) continue
    const tile = board[index]
    const traffic = visits.reduce((sum, move, id) => id === player ? sum : sum + move[index], 0)
    const demand = rentFor(index, owners, averageDie, game.upgrades, game.mortgaged)
    const group = groupAssets.get(tile.group)!
    const owned = group.filter(other => owners[other] === player).length
    const available = group.filter(other => owners[other] === undefined).length
    const possibleSet = group.length > 1 && owned + available === group.length
    const groupValue = possibleSet ? tile.price * .24 * (owned / group.length) ** 3 : 0
    value += (tile.price - (game.mortgaged[index] ? mortgageValue(index) : 0)) * .92 + demand * (.55 + traffic * 4) + groupValue
  }
  return value
}

function reserve(game: Game, player: number): number {
  const visits = forecast(game,2)[player]
  let expected = 0
  let largestRent = 0
  for (const index of assets) {
    if (!visits[index] || game.owners[index] === undefined || game.owners[index] === player) continue
    const rent = rentFor(index,game.owners,averageDie,game.upgrades,game.mortgaged)
    expected += rent * visits[index]
    largestRent = Math.max(largestRent,rent)
  }
  const position = game.players[player].position
  const nearSalary = Math.max(0, 6 - (board.length - position) + 1) / 6
  const jail = board.findIndex(tile => tile.group === 'Jail')
  return Math.max(40, 65 + expected * 1.7 + largestRent * .65 +
    visits[jail] * jailRules.releaseFee - economy.salary * nearSalary * .4)
}

function purchaseScore(game: Game, index: number, visits: number[][], cashReserve: number) {
  const player = game.players[game.active]
  const price = board[index].price
  if (price > player.cash) return -Infinity
  const owners = { ...game.owners, [index]:player.id }
  const value = portfolio(game,owners,player.id,visits) - portfolio(game,game.owners,player.id,visits)
  const shortage = Math.max(0, cashReserve - (player.cash - price))
  const group = groupAssets.get(board[index].group)!
  const denial = group.length > 1 && game.players.some(rival => rival.id !== player.id &&
    group.every(tile => tile === index || game.owners[tile] === rival.id))
  return value - price + (denial ? price * .24 : 0) - shortage * 1.25
}

function tradeValues(game: Game, offered: number, requested: number, visits: number[][]) {
  const proposer = game.active
  const partner = game.owners[requested]!
  const owners = {...game.owners, [offered]:partner, [requested]:proposer}
  const gain = (player:number) => portfolio(game,owners,player,visits) - portfolio(game,game.owners,player,visits)
  return { proposer:gain(proposer), partner:gain(partner) }
}

function planTrade(game: Game, visits: number[][]): Action {
  let best: Action = 'skipMarket'
  let bestScore = 0
  for (const offered of assets.filter(index => game.owners[index] === game.active)) {
    for (const requested of assets) {
      const partner = game.owners[requested]
      if (partner === undefined || partner === game.active) continue
      const values = tradeValues(game,offered,requested,visits)
      if (values.proposer <= 0 || values.partner < -Math.max(8, board[requested].price * .06)) continue
      const score = values.proposer - Math.max(0,values.partner) * .45
      if (score > bestScore) {
        bestScore = score
        best = {type:'proposeTrade',offered,requested}
      }
    }
  }
  return best
}

export function botAction(game: Game): Action | undefined {
  const player = game.players[game.active]
  if (game.trade && game.players[game.trade.partner].bot) {
    const {offered,requested,partner} = game.trade
    const value = tradeValues(game,offered,requested,forecast(game,6))
    const advantage = value.partner - Math.max(0,value.proposer) * .45
    return {type:'answerTrade',player:partner,accept:advantage >= 0}
  }
  if (!player.bot) return
  switch (game.phase) {
    case 'debt': {
      const due = game.debt!.amount
      if(player.cash>=due) return 'payDebt'
      if(liquidationFunds(game)<due) return 'bankrupt'
      const holdings=assets.filter(tile=>game.owners[tile]===player.id)
        .sort((a,b)=>rentFor(a,game.owners,averageDie,game.upgrades,game.mortgaged) -
          rentFor(b,game.owners,averageDie,game.upgrades,game.mortgaged))
      const mortgage=holdings.find(tile=>!game.mortgaged[tile])
      return mortgage===undefined?{type:'sell',tile:holdings[0]}:{type:'mortgage',tile:mortgage}
    }
    case 'ready': {
      const visits = forecast(game,6)
      const cashReserve = reserve(game,player.id)
      const redeem = assets.find(tile=>game.owners[tile]===player.id && game.mortgaged[tile] &&
        player.cash-releaseCost(tile)>=cashReserve)
      if(redeem!==undefined) return {type:'redeem',tile:redeem}
      const rollValue = Array.from({length:6},(_,i) => (player.position+i+1)%board.length)
        .reduce((sum,index) => sum + (board[index].price && game.owners[index] === undefined
          ? Math.max(0,purchaseScore(game,index,visits,cashReserve))/6 : 0),0)
      let best: Action = 'roll'
      let bestScore = Math.max(10,rollValue) + (game.bonusRolls ? 25 : 0)
      for (const tile of assets) {
        const upgrade = upgradeFor(game,tile)
        if (!upgrade || player.cash - upgrade.cost < cashReserve) continue
        const traffic = visits.reduce((sum,paths,index) => index === player.id ? sum : sum + paths[tile],0)
        // Later upgrades concentrate more of the portfolio in the same square.
        const concentration = (game.upgrades[tile] ?? 0) * .4
        const score = traffic * upgrade.increase * 5 - upgrade.cost * .28 - concentration
        if (score > bestScore) {
          bestScore = score
          best = {type:'upgrade',tile}
        }
      }
      return best
    }
    case 'offer': return purchaseScore(game,player.position,forecast(game,6),reserve(game,player.id)) >= 0 ? 'buy' : 'pass'
    case 'market': return planTrade(game,forecast(game,6))
    case 'jail': {
      const liabilities = reserve(game,player.id)
      const availableAhead = Array.from({length:6},(_,i) => (player.position+i+1)%board.length)
        .filter(index => board[index].price && game.owners[index] === undefined).length
      return player.cash - jailRules.releaseFee >= liabilities && (availableAhead > 1 || game.bonusRolls || game.die === 6)
        ? 'payJail' : 'serveJail'
    }
    case 'surprise': return 'reveal'
  }
}
