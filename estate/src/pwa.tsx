import {useEffect,useState} from 'react'

interface InstallEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{outcome:'accepted'|'dismissed'}>
}

let pendingInstall: InstallEvent | null = null
export function registerOffline(){
  if(!window.isSecureContext||!['https:','http:'].includes(location.protocol))return
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault()
    pendingInstall=event as InstallEvent
  })
  if(import.meta.env.PROD && 'serviceWorker' in navigator){
    navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js').catch(error=>console.warn('ESTATE offline setup failed:',error))
  }
}

export function InstallButton(){
  const [prompt,setPrompt]=useState(pendingInstall)
  useEffect(()=>{
    const available=(event:Event)=>setPrompt(event as InstallEvent)
    const installed=()=>{pendingInstall=null;setPrompt(null)}
    window.addEventListener('beforeinstallprompt',available)
    window.addEventListener('appinstalled',installed)
    return ()=>{
      window.removeEventListener('beforeinstallprompt',available)
      window.removeEventListener('appinstalled',installed)
    }
  },[])
  if(!prompt)return null
  return <div className="install-control">
    <button className="secondary" onClick={async()=>{
      pendingInstall=null
      setPrompt(null)
      try{await prompt.prompt();await prompt.userChoice}
      catch(error){console.warn('ESTATE install prompt unavailable:',error)}
    }}>Install ESTATE</button>
  </div>
}
