import Phaser from 'phaser'
import {useEffect,useRef} from 'react'
import {board} from './board'
import {isEliminated} from './engine'
import {useTable} from './store'
export function TableArt(){
 const host=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  if(!host.current)return
  class Table extends Phaser.Scene{
   create(){
    const g=this.add.graphics()
    g.fillStyle(0x4b2931).fillRoundedRect(0,0,800,800,10)
    g.lineStyle(1,0xdfbfa1,.12)
    for(let i=-800;i<800;i+=32){g.lineBetween(i,100,i+600,700);g.lineBetween(i,700,i+600,100)}
    board.forEach(t=>{
     const x=t.x*100,y=t.y*100,color=Phaser.Display.Color.HexStringToColor(t.color).color
     g.fillStyle(0x372428).fillRoundedRect(x+1,y+3,98,96,5)
     g.fillStyle(t.price?0xe9cbae:t.group==='Jail'?0xe5a08b:0xdfbfa1).fillRoundedRect(x+2,y+1,96,94,5)
     g.fillStyle(color).fillRoundedRect(x+3,y+2,94,9,3)
    })
    const counters=useTable.getState().game.players.map(p=>{
     const token=this.add.graphics(),color=Phaser.Display.Color.HexStringToColor(p.color).color
     token.fillStyle(0x352526,.45).fillEllipse(2,4,28,16)
     token.fillStyle(0x4c2f31).fillEllipse(0,1,27,18)
     token.fillStyle(color).fillEllipse(0,-2,27,18)
     token.lineStyle(1,0xffffff,.85).strokeEllipse(0,-3,22,13)
     token.fillStyle(0xffffff,.7).fillCircle(-4,-5,1.5)
     return token
    })
    const sync=(animate:boolean)=>{
     const state=useTable.getState().game
     state.players.forEach((p,i)=>{
      const t=board[p.position],peers=state.players.filter(other=>!isEliminated(other) && other.position===p.position)
      const x=t.x*100+50+(peers.findIndex(other=>other.id===i)-(peers.length-1)/2)*23,y=t.y*100+85
      const token=counters[i]
      token.setVisible(!isEliminated(p))
      if(isEliminated(p))return
      if(animate && (token.x!==x || token.y!==y)){
       this.tweens.killTweensOf(token)
       this.tweens.add({targets:token,x,y,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:145,ease:'Sine.easeOut'})
      }else if(!animate)token.setPosition(x,y)
     })
    }
    sync(false)
    const off=useTable.subscribe(()=>sync(true))
    this.events.once('shutdown',off)
   }
  }
  const renderer=new Phaser.Game({type:Phaser.CANVAS,width:800,height:800,parent:host.current,scene:Table,banner:false,audio:{noAudio:true},input:{mouse:false,touch:false,keyboard:false},fps:{target:30}})
  return ()=>renderer.destroy(true)
 },[])
 return <div className="art" ref={host} aria-hidden="true"/>
}
