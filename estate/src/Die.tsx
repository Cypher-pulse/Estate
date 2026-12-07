import type {CSSProperties} from 'react'

const faces = [
  { pips: [4], side: 'front', result: [0, 0] },
  { pips: [0, 8], side: 'right', result: [0, -90] },
  { pips: [0, 4, 8], side: 'top', result: [-90, 0] },
  { pips: [0, 2, 6, 8], side: 'bottom', result: [90, 0] },
  { pips: [0, 2, 4, 6, 8], side: 'left', result: [0, 90] },
  { pips: [0, 2, 3, 5, 6, 8], side: 'back', result: [0, 180] },
]

export function Die({value, rolling}: {value: number; rolling: boolean}){
  const [x, y] = faces[value - 1].result
  return <div className="die-stage" role="img" aria-label={rolling ? 'Die rolling' : 'Die showing ' + value}>
    <div className={'die-tumble' + (rolling ? ' rolling' : '')}>
      <div className="die-cube" style={{'--face-x': x + 'deg', '--face-y': y + 'deg'} as CSSProperties}>
        {faces.map(({side, pips}) => <div key={side} className={'die-face ' + side}>
          {Array.from({length: 9}, (_, i) => <i key={i} className={pips.includes(i) ? 'pip' : ''}/>)}
        </div>)}
      </div>
    </div>
  </div>
}
