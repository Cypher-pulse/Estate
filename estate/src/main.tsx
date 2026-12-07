import {useState,useEffect,useRef,type CSSProperties} from 'react'
import {createRoot} from 'react-dom/client'
import {board,jailRules} from './board'
import {activeClock,newGame,playerProfit,releaseCost,rentFor,resumeAfterPause,saleValue,standings,upgradeFor,type Action,type SeatCount} from './engine'
import {icon} from './icons'
import {useTable,type CashChange} from './store'
import {TableArt} from './TableArt'
import {Die} from './Die'
import {TradePanel} from './TradePanel'
import {automaticAction} from './turns'
import {botAction} from './bot'
import {Menu,post,type RoomSeat,type RoomState} from './Menu'
import {DebtPanel} from './DebtPanel'
import {rollClock,type WinTarget} from './winRules'
import {registerOffline} from './pwa'
import {GameMenu,type MenuDestination} from './GameMenu'
import './style.css'
function Glyph({name}:{name:string}){return <span className="glyph" dangerouslySetInnerHTML={{__html:icon(name)}}/>}
function BalanceChange({amount}:CashChange){
 const [visible,setVisible]=useState(true)
 useEffect(()=>{
  const timeout=setTimeout(()=>setVisible(false),3400)
  return ()=>clearTimeout(timeout)
 },[])
 return visible?<span className={amount>0?'cash-up':'cash-down'}>{amount>0?'+':'−'}${Math.abs(amount).toLocaleString('en-US')}</span>:null
}
function TurnTimer({deadline,offset,pausedAt,decision}:{deadline:number;offset:number;pausedAt:number|null;decision:boolean}){
 const [now,setNow]=useState(Date.now)
 useEffect(()=>{
  setNow(Date.now())
  if(pausedAt!==null) return
  const interval=setInterval(()=>setNow(Date.now()),200)
  return ()=>clearInterval(interval)
 },[deadline,offset,pausedAt])
 const seconds=Math.max(0,Math.ceil((deadline-(pausedAt??now)-offset)/1000))
 const warning=seconds<=rollClock.warningSeconds
 return <div className={'roll-clock '+(warning?'clock-warning':'')}>
  <span role="timer" aria-label={decision?"Time to decide":"Time to roll"}>{seconds}s</span>
  {warning&&<span role="status">{seconds?'Warning · time is running out':'Time expired'}</span>}
 </div>
}
function GameScreen({room,send,leave,clockOffset}:{room:RoomSeat|null;send:(action:Action)=>void;leave:(destination:MenuDestination)=>Promise<void>;clockOffset:number}){
 const {game:s,dispatch,cashChanges}=useTable(),p=s.players[s.active],tile=board[p.position]
 const [view,show]=useState<'rules'|'history'|number|null>(null)
 const dialog=useRef<HTMLDialogElement>(null)
 const [menuAt,setMenuAt]=useState<number|null>(null)
 const pauseLock=useRef(false)
 const schedule=useRef<{game:typeof s; due:number}|null>(null)
 const pausedAt=room?null:menuAt

 function resume(){
  if(pausedAt!==null){
   const now=Date.now()
   const current=useTable.getState().game
   useTable.getState().sync(resumeAfterPause(current,pausedAt,now))
   if(schedule.current?.game===current) schedule.current.due+=now-pausedAt
  }
  pauseLock.current=false
  setMenuAt(null)
 }

 function openMenu(){
  if(!room) pauseLock.current=true
  setMenuAt(Date.now())
 }

 useEffect(()=>{if(view!==null)dialog.current?.showModal();else dialog.current?.close()},[view])
 useEffect(()=>{
  if(room || pausedAt!==null) return
  const automatic=automaticAction(s,matchMedia('(prefers-reduced-motion: reduce)').matches)
  const bot=botAction(s)
  const next=bot?([bot,800] as const):automatic
  if(!next) return
  function run(){
   if(pauseLock.current || useTable.getState().game!==s) return
   dispatch(next![0])
   const clock=activeClock(s)
   if(clock && next![0]===clock.action && useTable.getState().game===s)
    timer=setTimeout(run,Math.max(1,clock.deadline-Date.now()))
  }
  if(schedule.current?.game!==s) schedule.current={game:s,due:Date.now()+next[1]}
  let timer=setTimeout(run,Math.max(0,schedule.current.due-Date.now()))
  return ()=>clearTimeout(timer)
 },[s,dispatch,room,pausedAt])
 const acting=s.trade?.partner??s.active
 const canAct=room?room.seat===acting:!s.players[acting].bot
 const clock=activeClock(s)
 const decision=clock?.action==='decisionTimeout'
 const timer=clock?<TurnTimer deadline={clock.deadline} offset={clockOffset} pausedAt={pausedAt} decision={decision}/>:null
 const rollTimer=decision?null:timer
 const waiting=!canAct&&['ready','offer','market','trade','jail','surprise','debt'].includes(s.phase)

 const rollButton = s.phase === 'ready' && canAct ? (
  <button className="action" onClick={() => send('roll')}>
    {s.bonusRolls ? 'Roll again' : 'Roll die'}
    <span aria-hidden="true"> →</span>
  </button>
) : null

 const profiles=(start:number)=><div className="players">{s.players.slice(start,start+2).map(q=>{
  const profit=playerProfit(s,q.id)
  const rank=s.phase==='gameOver'?standings(s).indexOf(q.id):s.finished.indexOf(q.id)
  return <div key={q.id} className={'profile '+(q.id===acting?'active':'')} style={{'--token':q.color} as CSSProperties}>
  <span className="avatar">{String(q.id+1).padStart(2,'0')}</span><span><small>{q.leftGame?'LEFT GAME':q.busted?'BUSTED':q.bankrupt?'BANKRUPT':rank>=0?'#'+(rank+1):q.jailTurns>0?'JAILED · '+q.jailTurns:q.id===acting?'ACTING':q.bot?'BOT':room?.seat===q.id?'YOU':'PLAYER'}</small><strong title={q.name}>{q.name}</strong>{q.missedRolls>0&&!q.busted&&<small>{q.missedRolls}/{rollClock.allowedMisses} missed</small>}</span><span className="player-money"><b>${q.cash.toLocaleString('en-US')}</b><small className={profit>=0?'profit-positive':'profit-negative'}>Profit {profit>=0?'+':'−'}${Math.abs(profit).toLocaleString('en-US')}</small></span>
  <span className="cash-feedback" aria-live="polite">{cashChanges.filter(change=>change.player===q.id).slice(-3).map(change=><BalanceChange key={change.id} {...change}/>)}</span>
 </div>})}</div>
 const title=s.phase==='ready'?(s.bonusRolls?'Roll again!':'Your move.'):s.phase==='rolling'?'Rolling…':s.phase==='moving'?'On the move':tile.name
 const chosen=typeof view==='number'?board[view]:null
 const chosenOwner=typeof view==='number'?s.owners[view]:undefined
 const upgrade=typeof view==='number'&&s.phase==='ready'&&canAct?upgradeFor(s,view):undefined
 const offer=s.phase==='offer'
 const arrival='Rolled '+s.die+(s.reward?' · Collected $200':'')
 function rentLabel(index:number){
  const t=board[index]
  if(s.mortgaged[index])return 'Suspended'
  if(t.group==='Utility')return '$'+rentFor(index,s.owners,1)+' × die roll'
  return '$'+rentFor(index,s.owners,s.die,s.upgrades,s.mortgaged)
 }
 return <main>{menuAt!==null&&<GameMenu online={Boolean(room)} finished={s.phase==='gameOver'} resume={resume} leave={leave}/>}<header><div className="brand"><Glyph name="tower"/> ESTATE</div><span className="mode">{room?"Room "+room.code:s.players.some(q=>q.bot)?"Bots":"Offline"}</span><button className="tool" onClick={openMenu} aria-label="Game menu">Menu</button><button className="tool" onClick={()=>show('rules')} aria-label="How to play"><Glyph name="book"/></button><button className="tool" onClick={()=>show('history')} aria-label="Turn history"><Glyph name="clock"/></button></header>
 {profiles(0)}<section className="board" aria-label="Clockwise game board"><TableArt/>
 {board.map((t,i)=>{
 const owner=s.owners[i]
 return <button key={i} className={'tile '+(t.price?'':'corner')} style={{gridColumn:t.x+1,gridRow:t.y+1}} onClick={()=>show(i)} aria-label={t.name+', '+t.group+(t.price?', $'+t.price:'')+(owner===undefined?'':', owned by '+s.players[owner].name)}>
 <Glyph name={t.icon}/>{owner!==undefined&&<span className="owner" style={{background:s.players[owner].color}} aria-hidden="true">{owner+1}</span>}<strong>{t.name}</strong><small>{s.upgrades[i]?'↑ '+rentLabel(i):t.price?'$'+t.price:i===0?'+$200':''}</small></button>})}
 <section className={'center '+(offer?'offer':['trade','market','debt','gameOver'].includes(s.phase)?'market':'')}>
 {decision&&timer}
 {s.phase==='gameOver'?<div className="result-panel" aria-live="polite">
   <h1>{s.players[standings(s)[0]].name} wins</h1>
   <ol>{standings(s).map((id,index)=><li key={id}><strong>{index+1}. {s.players[id].name}</strong>
     <span>{s.finished.includes(id)?'Target reached':s.players[id].leftGame?'Left game':s.players[id].busted?'Busted':s.players[id].bankrupt?'Bankrupt':s.target?'Final place':'Last standing'}</span>
   </li>)}</ol>
   <button className="action" onClick={()=>void leave('home')}>Main menu</button>
 </div>:waiting?<div aria-live="polite"><h1>{s.players[acting].name}</h1><p>{s.trade?'Considering the trade offer':s.players[acting].bot?'Planning its move…':s.phase==='ready'?'Waiting to roll':'Resolving the landing'}</p>{rollTimer}{s.turnNotice&&<p role="status">{s.turnNotice}</p>}</div>:
 s.phase==='prize'&&s.prize?<div className="prize-message" aria-live="polite"><div className="surprise-chest"><Glyph name="chest"/></div><small>{p.name}</small><h1>{s.prize.text}</h1></div>:
 s.trade?<><div aria-live="polite">
   <small className="eyebrow">Trade offer · {s.players[s.trade.partner].name}</small>
   <h1>Swap properties?</h1>
   <p>Give <strong>{board[s.trade.requested].name}</strong></p>
   <p>Get <strong>{board[s.trade.offered].name}</strong> from {p.name}</p>
 </div><div className="offer-actions">
   <button className="action" onClick={()=>s.trade&&send({type:'answerTrade',accept:true,player:s.trade.partner})}>Accept</button>
   <button className="secondary" onClick={()=>s.trade&&send({type:'answerTrade',accept:false,player:s.trade.partner})}>Decline</button>
 </div></>:
 s.phase==='debt'?<DebtPanel game={s} send={send}/>:s.phase==='market'?<><div><small className="eyebrow">{p.name}</small><h1>Auction &amp; Trade</h1></div><TradePanel game={s} dispatch={send}/></>:
 s.phase==='jail'?<>
 <div><small className="eyebrow">{p.name}</small><h1>Jail</h1><p>Pay to leave or miss your next {jailRules.blockedTurns} turns.</p>
 {p.cash<jailRules.releaseFee&&<p>Insufficient cash for release.</p>}</div>
 <div className="offer-actions"><button className="action" disabled={p.cash<jailRules.releaseFee} onClick={()=>send('payJail')}>Pay ${jailRules.releaseFee}</button>
 <button className="secondary" onClick={()=>send('serveJail')}>Serve {jailRules.blockedTurns} turns</button></div></>:
 s.phase==='blocked'?<div aria-live="polite"><small className="eyebrow">{p.name}</small><h1>Turn skipped</h1>
 <p>{p.jailTurns===1?'Last turn in Jail.':p.jailTurns+' turns left including this one.'}</p></div>:
 s.phase==='surprise'?<><div className="surprise-chest"><Glyph name="chest"/></div>
 <div><small className="eyebrow">{p.name}</small><h1>Random Surprise</h1></div>
 <button className="action" onClick={()=>send('reveal')}>Open chest</button></>:
 <>
 {rollTimer??<div className="round">ROUND {String(Math.ceil(s.turn/s.players.length)).padStart(2,'0')}</div>}
 <Die value={s.die} rolling={s.phase==='rolling'}/>
 <div aria-live="polite"><small className="eyebrow"><i style={{background:p.color}}/>{p.name}{offer?' · '+tile.group:''}</small><h1>{title}</h1>
 {offer?<><p>Price <b>${tile.price}</b> · Rent <b>{rentLabel(p.position)}</b></p>{p.cash<tile.price?<p>Insufficient cash</p>:s.reward>0&&<p>{arrival}</p>}</>:<p>{s.phase==='landed'?(s.receipt||arrival)+(s.receipt&&s.reward?' · +$200 at START':''):s.phase==='ready'?(s.bonusRolls?'You earned another roll.':'Roll to move around the board.'):'Moving clockwise'}</p>}{s.turnNotice&&s.turnNotice!==s.receipt&&<p role="status">{s.turnNotice}</p>}</div>
 {offer?<div className="offer-actions"><button className="action" disabled={p.cash<tile.price} onClick={()=>send('buy')}>Buy ${tile.price}</button><button className="secondary" onClick={()=>send('pass')}>Pass</button></div>:
s.phase === 'ready' ? <div className="roll-desktop">{rollButton}</div> :
 <small className="round">{s.phase==='landed'?((p.jailTurns===0&&(s.die===6||s.bonusRolls>0))?'BONUS ROLL COMING UP':'TURN COMPLETE'):''}</small>}
 </>}
 </section></section>
 {s.players.length>2&&profiles(2)}<footer>Tap a tile to inspect it <span>{s.target?'Target +$'+s.target.toLocaleString('en-US')+' profit':'Last Player Standing'}</span></footer>
 <dialog ref={dialog} onCancel={()=>show(null)}><article><button className="close" aria-label="Close" onClick={()=>show(null)}>×</button>{chosen?<><Glyph name={chosen.icon}/><small>{chosen.group}</small><h2>{chosen.name}</h2>{canAct&&timer}<p>{chosen.price?'Purchase price · $'+chosen.price:chosen.name==='START'?'Collect $200 when crossing START.':chosen.group==='Market'?'Land here to offer a property swap.':chosen.group==='Lavender'?'Land here and open the chest for a surprise.':'Pay $100 to leave immediately or miss your next three turns.'}</p>{typeof view==='number'&&chosen.price>0&&<p>{chosenOwner===undefined?'For sale':'Owned by '+s.players[chosenOwner].name} · Rent {rentLabel(view)}</p>}{typeof view==='number'&&upgrade&&<div className="upgrade"><p>Upgrade for <strong>+${upgrade.increase} rent</strong>. This uses your turn.</p>
 <button className="action" disabled={p.cash<upgrade.cost} onClick={()=>{send({type:'upgrade',tile:view});show(null)}}>Upgrade for ${upgrade.cost}</button>
 {p.cash<upgrade.cost&&<p>Insufficient cash.</p>}</div>}
 {typeof view==='number'&&s.phase==='ready'&&canAct&&chosenOwner===s.active&&<div className="sale-option">
 <p>Sell to the bank for ${saleValue(s,view)} and use your turn.</p>
 <button className="secondary" onClick={()=>{send({type:'sell',tile:view});show(null)}}>Sell for ${saleValue(s,view)}</button>
 </div>}
 {typeof view==='number'&&s.phase==='ready'&&canAct&&chosenOwner===s.active&&s.mortgaged[view]&&
 <button className="action" disabled={p.cash<releaseCost(view)} onClick={()=>send({type:'redeem',tile:view})}>Redeem for ${releaseCost(view)}</button>}
 {typeof view==='number'&&s.upgrades[view]?<p>Total upgrade bonus · +${s.upgrades[view]} rent</p>:null}
 <p>{s.players.filter(q=>q.position===view).map(q=>q.name).join(' · ')||'No players on this tile.'}</p></>:view==='rules'?<><h2>How to play</h2><p>After landing, you have 120 seconds to make a decision. The warning appears in the last 10 seconds. Play with two to four seats. Roll one die and follow your token clockwise. Collect $200 each time you reach or pass START.</p><p>Roll within 60 seconds. A missed roll skips your turn. Missed decisions count toward the same limit, and the fourth miss marks you as Busted. Before rolling you may sell one tile back to the bank for 80% of its original price, less any mortgage. Selling uses your turn. Every six earns another roll after the landing is resolved. Tap any tile to inspect its group and price.</p><p>Buy or pass when you land on an unowned property. Land on Auction & Trade to offer another player a property swap. Land on Random Surprise to open the chest. Landing on a rival’s property pays rent automatically. If you fall short, raise cash by selling or mortgaging properties. If your assets cannot cover the bill, you go bankrupt. Profit is cash plus property value after mortgages, minus your starting cash and any outstanding bill.</p><p>Own every tile in a property group to upgrade one of its tiles. You may upgrade the same tile again on a later turn. Each upgrade uses the current turn. Tap the tile to see its upgrade cost and rent increase. At Jail, pay $100 to leave or miss your next three turns.</p><p>Offline games restart when the page refreshes.</p></>:<><h2>Turn history</h2>{s.history.length?<ol>{s.history.map((line,i)=><li key={i}>{line}</li>)}</ol>:<p>Completed rolls, purchases, rent, trades, and surprises will appear here.</p>}</>}</article></dialog></main>
}
function App(){
 const [mode,setMode]=useState<'home'|'menu'|'local'|'room'>('menu')
 const [room,setRoom]=useState<RoomSeat|null>(null)
 const [roomState,setRoomState]=useState<RoomState|null>(null)
 const [status,setStatus]=useState('')
 const [connected,setConnected]=useState(false)
 const [clockOffset,setClockOffset]=useState(0)
 const version=useRef(-1)

 useEffect(()=>{
  if(!room) return
  const stream=new EventSource('/api/rooms/'+room.code+'/events?token='+encodeURIComponent(room.token))
  stream.onmessage=event=>{
   const next=JSON.parse(event.data) as RoomState
   if(next.game) {
    if(version.current<0) useTable.getState().reset(next.game)
    else if(version.current!==next.version) useTable.getState().sync(next.game)
   }
   version.current=next.game?next.version:-1
   setRoomState(next)
   setClockOffset(next.serverTime-Date.now())
   setConnected(true)
   setStatus('')
  }
  stream.onerror=()=>{setConnected(false);setStatus('Connection lost. Retrying…')}
  return ()=>stream.close()
 },[room])

 function start(count:SeatCount,bots:boolean,target:WinTarget){
  useTable.getState().reset(newGame(count,bots,target))
  setMode('local')
 }
 async function leave(destination:MenuDestination){
  if(room && roomState?.game && useTable.getState().game.phase!=='gameOver'){
   await post('/api/rooms/'+room.code+'/leave',{token:room.token})
  }
  version.current=-1
  setRoom(null)
  setRoomState(null)
  setStatus('')
  setConnected(false)
  setClockOffset(0)
  setMode(destination==='home'?'home':'menu')
 }
 function send(action:Action){
  if(!room) {useTable.getState().dispatch(action);return}
  if(!connected) return
  void post('/api/rooms/'+room.code+'/move',{token:room.token,version:version.current,action})
   .catch(error=>setStatus(error.message))
 }

 if(mode==='home') return <main className="start-menu"><header className="menu-brand">ESTATE</header>
  <div className="menu-card"><button className="action" onClick={()=>setMode('menu')}>New Game</button></div>
 </main>
 if(mode==='menu') return <Menu start={start} connect={seat=>{setRoom(seat);setMode('room')}}/>
 if(room&&!roomState?.game) return <main className="start-menu"><header className="menu-brand">ESTATE</header>
  <div className="menu-card"><h1>Room {room.code}</h1><p>Share this code with the other players on the same server.</p>
   <p>{roomState?roomState.joined+' of '+roomState.count+' players joined':'Connecting…'}</p>
   {roomState?.names.length?<ul className="room-roster">{roomState.names.map((name,seat)=><li key={seat}>{name}{seat===room.seat?' (you)':''}</li>)}</ul>:null}
   {status&&<p role="status">{status}</p>}<button className="menu-back" onClick={()=>void leave('home')}>Back to menu</button>
  </div></main>
 return <>{status&&<div className="connection-status" role="status">{status}</div>}<GameScreen room={room} send={send} leave={leave} clockOffset={clockOffset}/></>
}
registerOffline()
createRoot(document.getElementById('root')!).render(<App/>)
