import {useState} from 'react'
import type {Game, SeatCount} from './engine'
import {cleanUsername,maxUsernameLength} from './usernames'
import {InstallButton} from './pwa'
import {isWinTarget, profitTargets, type WinTarget} from './winRules'

export type RoomSeat = {code:string;token:string;seat:number;name:string}
export type RoomState = {count:SeatCount;joined:number;names:string[];game:Game|null;version:number;serverTime:number}

export async function post<T>(path:string, data:object): Promise<T> {
  const response = await fetch(path,{method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const result = await response.json()
  if(!response.ok) throw new Error(result.error || 'The room request failed.')
  return result as T
}

export function Menu({start,connect}:{start:(count:SeatCount,bots:boolean,target:WinTarget)=>void;connect:(seat:RoomSeat)=>void}){
  const params = new URLSearchParams(location.search)
  const invitation = params.get('room') ?? ''
  const seats = Number(params.get('count'))
  const [count,setCount] = useState<SeatCount|null>(seats===2||seats===3||seats===4?seats:null)
  const preset=params.has('target')?Number(params.get('target')):null
  const [target,setTarget]=useState<WinTarget|null>(isWinTarget(preset)?preset:null)
  const [multiplayer,setMultiplayer] = useState(Boolean(invitation)||params.has('multiplayer'))
  const [username,setUsername] = useState('')
  const [address,setAddress] = useState('')
  const [custom,setCustom] = useState(false)
  const [amount,setAmount] = useState('')
  const [code,setCode] = useState(invitation)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const hosted = import.meta.env.MODE !== 'pages' && (location.protocol === 'http:' || location.protocol === 'https:')

  async function enter(create:boolean){
    setBusy(true)
    setError('')
    try {
      const cleanCode = code.trim().toUpperCase()
      if(!create && !/^[0-9A-F]{6}$/.test(cleanCode)) throw new Error('Enter a six-character room code.')
      const prior = !create ? sessionStorage.getItem('estate-room-'+cleanCode) : null
      const name=cleanUsername(username)
      if(!prior && name===null) throw new Error('Use up to 24 letters, numbers, spaces, dots, underscores or hyphens.')
      const seat = await post<RoomSeat>(
        create ? '/api/rooms' : '/api/rooms/'+cleanCode+'/join',
        create ? {count,target:target??0,username:name} : {username:name,token:prior ? (JSON.parse(prior) as RoomSeat).token : undefined})
      sessionStorage.setItem('estate-room-'+seat.code, JSON.stringify(seat))
      connect(seat)
    } catch (err) {
      setError(err instanceof SyntaxError ? 'Open ESTATE from the multiplayer server to use rooms.' : (err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function openServer(){
    try {
      const host = new URL(address.includes('://')?address:'http://'+address)
      if(!['http:','https:'].includes(host.protocol)) throw new Error()
      const query = new URLSearchParams({multiplayer:'1'})
      if(count) query.set('count',String(count))
      if(target!==null) query.set('target',String(target))
      location.href = host.origin+'/?'+query
    } catch {
      setError('Enter a valid server address, including the port.')
    }
  }

  return <main className="start-menu">
    <header className="menu-brand">ESTATE</header>
    <InstallButton/>
    <div className="menu-card">
      <h1>{multiplayer?'Multiplayer':count?(target===null?'Classic rules':'Choose a mode'):'How many players?'}</h1>
      {multiplayer ? <>
        {hosted?<><p>Play across devices using a private room code.</p>
          <div className="room-form username-field">
            <label htmlFor="username">Username (optional)</label>
            <input id="username" value={username} maxLength={maxUsernameLength} autoComplete="nickname"
              onChange={event=>setUsername(event.target.value)} placeholder="Random name if left blank"/>
          </div>
          {count&&<button className="action" disabled={busy} onClick={()=>void enter(true)}>Create {count}-player room</button>}
          <form className="room-form" onSubmit={event=>{event.preventDefault();void enter(false)}}>
            <label htmlFor="room-code">Room code</label>
            <input id="room-code" value={code} maxLength={6} onChange={event=>setCode(event.target.value.toUpperCase())} autoComplete="off"/>
            <button className="secondary" disabled={busy}>Join room</button>
          </form>
        </>:<><p>Connect to the host’s ESTATE server. Setup instructions are in the source project README.</p>
          <form className="room-form" onSubmit={event=>{event.preventDefault();openServer()}}>
            <label htmlFor="server-address">Server address</label>
            <input id="server-address" value={address} onChange={event=>setAddress(event.target.value)} placeholder="192.168.1.20:4173" required/>
            <button className="action">Open server</button>
          </form>
        </>}
        {error&&<p role="alert">{error}</p>}
        <button className="menu-back" onClick={()=>{setMultiplayer(false);setError('')}}>Back</button>
      </>:count&&target===null ? <>
        <button className="menu-option" onClick={()=>setTarget(0)}><strong>Last Player Standing</strong><span>The last solvent player wins</span></button>
        {profitTargets.map(profit=><button key={profit} className="menu-option" onClick={()=>setTarget(profit)}>
          <strong>${profit.toLocaleString('en-US')} Profit Race</strong><span>Ranked by when you reach the target</span>
        </button>)}
        {custom?<form className="room-form" onSubmit={event=>{
          event.preventDefault()
          const value=Number(amount)
          if(isWinTarget(value)&&value>0){setTarget(value);setCustom(false)}
        }}>
          <label htmlFor="profit-amount">Profit target ($)</label>
          <input id="profit-amount" type="number" inputMode="numeric" min="1" max={Number.MAX_SAFE_INTEGER} step="1"
            value={amount} onChange={event=>setAmount(event.target.value)} required autoFocus/>
          <button className="action" disabled={!isWinTarget(Number(amount))||Number(amount)<=0}>Use Target</button>
        </form>:<button className="menu-option" onClick={()=>setCustom(true)}><strong>Custom Profit Race</strong><span>Set your own winning amount</span></button>}
        <button className="menu-back" onClick={()=>{if(custom)setCustom(false);else setCount(null)}}>Back</button>
      </>:count&&target!==null ? <>
        <p>{target?"Profit target $"+target.toLocaleString("en-US"):"Last Player Standing"}</p>
        <button className="menu-option" onClick={()=>start(count,false,target)}><strong>Offline Players</strong><span>Take turns on this device</span></button>
        <button className="menu-option" onClick={()=>start(count,true,target)}><strong>Bots</strong><span>Play against {count-1} computer {count===2?'opponent':'opponents'}</span></button>
        <button className="menu-option" onClick={()=>setMultiplayer(true)}><strong>Multiplayer</strong><span>Join from separate devices</span></button>
        <button className="menu-back" onClick={()=>setTarget(null)}>Back</button>
      </>:<div className="menu-count">{([2,3,4] as const).map(n=><button key={n} className="menu-option" onClick={()=>setCount(n)}>{n} players</button>)}</div>}
    </div>
  </main>
}
