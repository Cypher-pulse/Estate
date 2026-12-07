import {useEffect,useRef,useState} from 'react'

export type MenuDestination = 'new' | 'home'

export function GameMenu({online,finished,resume,leave}:{
  online:boolean;finished:boolean;resume:()=>void;leave:(destination:MenuDestination)=>Promise<void>
}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [confirm,setConfirm]=useState<MenuDestination|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    const panel=dialog.current
    panel?.showModal()
    return ()=>panel?.close()
  },[])

  async function exit(destination:MenuDestination){
    setBusy(true)
    setError('')
    try{await leave(destination)}
    catch(err){
      setError(err instanceof Error?err.message:'Unable to leave the room.')
      setBusy(false)
    }
  }

  function choose(destination:MenuDestination){
    if(finished) void exit(destination)
    else setConfirm(destination)
  }

  return <dialog ref={dialog} className="game-menu-dialog" aria-labelledby="game-menu-title" onCancel={event=>{
    event.preventDefault()
    if(busy)return
    if(confirm){setConfirm(null);setError('')}
    else resume()
  }}>
    <h2 id="game-menu-title">{confirm==='new'?'Start a new game?':confirm==='home'?'Quit the game?':'Game Menu'}</h2>
    {confirm?<>
      <p>{online?'This leaves your current multiplayer seat.':'Progress on this board will be lost.'}</p>
      {error&&<p role="alert">{error}</p>}
      <div className="game-menu-actions">
        <button className="action" disabled={busy} onClick={()=>void exit(confirm)}>{confirm==='new'?'Start New Game':'Quit Game'}</button>
        <button className="secondary" autoFocus disabled={busy} onClick={()=>{setConfirm(null);setError('')}}>Back</button>
      </div>
    </>:<>
      <p>{finished?'Match complete.':online?'The multiplayer turn clock is still running.':'Game paused.'}</p>
      {error&&<p role="alert">{error}</p>}
      <button className="action menu-resume" autoFocus onClick={resume}>Resume Game</button>
      <button className="menu-option" disabled={busy} onClick={()=>choose('new')}>New Game</button>
      <button className="menu-option" disabled={busy} onClick={()=>choose('home')}>Quit Game</button>
    </>}
  </dialog>
}
