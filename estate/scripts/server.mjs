import {createServer} from 'node:http'
import {randomBytes,randomInt} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {newGame, advance, leaveRoomGame, activeClock} from '../src/engine.ts'
import {isWinTarget} from '../src/winRules.ts'
import {cleanUsername,usernameTaken} from '../src/usernames.ts'
import {automaticAction} from '../src/turns.ts'

const rooms = new Map()
const moves = new Set(['roll', 'buy', 'pass', 'reveal', 'payJail', 'serveJail', 'skipMarket', 'payDebt', 'bankrupt'])
const tileIndex = value => Number.isInteger(value) && value >= 0 && value < 28

function validMove(action) {
  if (typeof action === 'string') return moves.has(action)
  if (!action || typeof action !== 'object') return false
  switch (action.type) {
    case 'sell':
    case 'mortgage':
    case 'redeem':
    case 'upgrade': return tileIndex(action.tile)
    case 'proposeTrade': return tileIndex(action.offered) && tileIndex(action.requested)
    case 'answerTrade': return Number.isInteger(action.player) && typeof action.accept === 'boolean'
    default: return false
  }
}

function availableName(input,names){
  const given=cleanUsername(input)
  if(given===null) return {error:'Enter up to 24 characters using letters, numbers, spaces, dots, underscores or hyphens.'}
  if(given) return usernameTaken(names,given)?{error:'That username is already in this room.'}:{name:given}
  const colors=['Cocoa','Mauve','Coral','Golden','Tawny','Copper']
  const animals=['Fox','Owl','Raven','Finch','Marten','Lynx']
  let name
  do { name=colors[randomInt(colors.length)]+animals[randomInt(animals.length)]+randomInt(10,100) }
  while(usernameTaken(names,name))
  return {name}
}

function send(res, status, data) {
  res.writeHead(status, {'Content-Type':'application/json', 'Cache-Control':'no-store'})
  res.end(JSON.stringify(data))
}

async function body(req) {
  let raw = ''
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 4096) throw new Error('Request too large.')
  }
  return JSON.parse(raw || '{}')
}

function event(room) {
  return 'data: '+JSON.stringify({count:room.count, joined:room.seats.length, names:room.names, game:room.game, version:room.version, serverTime:Date.now()})+'\n\n'
}

function publish(room) {
  const message = event(room)
  for (const stream of room.streams) stream.write(message)
}

function commit(room, game) {
  if (game === room.game) return
  room.game = game
  room.version++
  publish(room)
  function schedule(){
    const next = automaticAction(game)
    if(next) setTimeout(()=>{
      if(room.game!==game) return
      const updated=advance(game,next[0])
      if(updated===game && (next[0]==='rollTimeout'||next[0]==='decisionTimeout')) schedule()
      else commit(room,updated)
    },next[1])
  }
  schedule()
}

async function handle(req,res) {
  const url = new URL(req.url, 'http://localhost')
  if (req.method === 'POST' && url.pathname === '/api/rooms') {
    const {count,target,username} = await body(req)
    if(!isWinTarget(target) || target <= 0) return send(res,400,{error:'Choose a valid winning rule.'})
    if (![2,3,4].includes(count)) return send(res,400,{error:'Choose 2, 3, or 4 players.'})
    const identity=availableName(username,[])
    if(identity.error)return send(res,400,{error:identity.error})
    let code
    do { code = randomBytes(3).toString('hex').toUpperCase() } while (rooms.has(code))
    const token = randomBytes(24).toStrinng('hex')
    rooms.set(code,{count,target,seats:[token],names:[identity.name],streams:new Set(),game:null,version:0,last:Date.now()})
    return send(res,201,{code,token,seat:0,name:identity.name})
  }
  const match = url.pathname.match(/^\/api\/rooms\/([0-9A-F]{6})\/(join|events|move|leave)$/)
  if (match) {
    const [,code,operation] = match
    const room = rooms.get(code)
    if (!room) return send(res,404,{error:'Room not found.'})
    room.last = Date.now()
    if (operation === 'join' && req.method === 'POST') {
      const {token:existing,username}=await body(req)
      const previousSeat=room.seats.indexOf(existing)
      if(previousSeat>=0){
        if(room.game?.players[previousSeat].leftGame) return send(res,409,{error:'You left this game. Create or join a different room.'})
        return send(res,200,{code,token:existing,seat:previousSeat,name:room.names[previousSeat]})
      }
      if (room.seats.length >= room.count) return send(res,409,{error:'This room is full.'})
      const identity=availableName(username,room.names)
      if(identity.error)return send(res,400,{error:identity.error})
      const token = randomBytes(24).toString('hex')
      const seat = room.seats.push(token) - 1
      room.names.push(identity.name)
      if(room.seats.length===room.count){
        const game=newGame(room.count,false,room.target)
        const players=game.players.map((player,index)=>({...player,name:room.names[index]}))
        commit(room,{...game,players})
      }else publish(room)
      return send(res,200,{code,token,seat,name:identity.name})
    }
    if (operation === 'events' && req.method === 'GET') {
      if (!room.seats.includes(url.searchParams.get('token'))) return send(res,403,{error:'Invalid room seat.'})
      res.writeHead(200, {'Content-Type':'text/event-stream','Cache-Control':'no-cache','X-Accel-Buffering':'no'})
      res.write(event(room))
      room.streams.add(res)
      res.on('close',()=>room.streams.delete(res))
      return
    }
    if (operation === 'leave' && req.method === 'POST') {
      const {token}=await body(req)
      const seat=room.seats.indexOf(token)
      if(seat<0) return send(res,403,{error:'Invalid room seat.'})
      if(room.game) commit(room,leaveRoomGame(room.game,seat))
      return send(res,200,{ok:true})
    }
    if (operation === 'move' && req.method === 'POST') {
      const {token,action,version} = await body(req)
      const game = room.game
      if (!game || version !== room.version) return send(res,409,{error:'Wait for the current board to sync.'})
      const seat = room.seats.indexOf(token)
      const acting = game.trade?.partner ?? game.active
      if (seat !== acting || !validMove(action)) return send(res,403,{error:'This action is unavailable for your seat.'})
      const now=Date.now()
      const clock=activeClock(game)
      if(clock && now>=clock.deadline){
        commit(room,advance(game,clock.action,Math.random,now))
        return send(res,409,{error:clock.action==='decisionTimeout'?'Time expired. The decision was resolved automatically.':'Time expired. The turn was skipped.'})
      }
      const updated = advance(game,action,Math.random,now)
      if (updated === game) return send(res,409,{error:'That move is unavailable now.'})
      commit(room,updated)
      return send(res,200,{ok:true})
    }
  }
  const assetPath=url.pathname
  const types={'.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png'}
  const publicFile=assetPath==='/manifest.webmanifest'||assetPath==='/sw.js'||
    /^\/icons\/(?:estate-(?:192|512|maskable-512)|apple-touch-icon)\.png$/.test(assetPath)
  if(req.method==='GET' && (assetPath==='/' || publicFile || /^\/assets\/[\w.-]+\.(js|css)$/.test(assetPath))){
    const path=assetPath==='/'?'/index.html':assetPath
    try{
      const data=await readFile(new URL('../dist'+path,import.meta.url))
      const type=types[path.slice(path.lastIndexOf('.'))]??'text/html'
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'})
      return res.end(data)
    }catch(error){
      if(error.code==='ENOENT')return send(res,404,{error:'Run npm run build before starting the server.'})
      throw error
    }
  }
  send(res,404,{error:'Not found.'})
}

const server = createServer((req,res)=>{
  handle(req,res).catch(error=>{
    if (!res.headersSent) send(res,error instanceof SyntaxError ? 400 : 500,{error:'Unable to process the request.'})
    else res.end()
  })
})
setInterval(()=>{
  for(const [code,room] of rooms) {
    for(const stream of room.streams) stream.write(': heartbeat\n\n')
    if(room.streams.size === 0 && Date.now()-room.last > 60*60*1000) rooms.delete(code)
  }
},20000).unref()

const port = Number(process.env.PORT || 4173)
server.listen(port,'0.0.0.0',()=>console.log('ESTATE rooms are available on port '+port))
