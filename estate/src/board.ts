export const groups = {
  Forest: '#38864C', Ocean: '#168EC4', Raspberry: '#B92564', Amber: '#DF870E',
  Coral: '#DC4545', Amethyst: '#8750B5', Gold: '#D9AA16', Copper: '#AD632C',
  Transit: '#587482', Utility: '#64788c', Mint: '#3f927e', Lavender: '#8868a6', Jail: '#a65f60', Market: '#ac8436'
}
type TileRow = [string, number, keyof typeof groups, string?]
const rows: TileRow[] = [
  ['START',0,'Mint','flag'],['Elm Street',80,'Forest'],['Willow Gardens',100,'Forest'],['Seaport',200,'Transit','anchor'],
  ['Meadow Park',120,'Ocean'],['Cedar Lane',140,'Ocean'],['Pinewood',160,'Ocean'],['Random Surprise',0,'Lavender','chest'],
  ['Maple Heights',180,'Raspberry'],['Riverside',200,'Raspberry'],['Lakeside',220,'Raspberry'],['Metro Station',200,'Transit','train'],
  ['Hillcrest',240,'Amber'],['Sunset Valley',260,'Amber'],['Jail',0,'Jail','gate'],['Orchid Boulevard',280,'Coral'],
  ['Bloom Avenue',300,'Coral'],['Victoria Road',320,'Coral'],['Power Station',150,'Utility','bolt'],['Sterling Square',340,'Amethyst'],
  ['Emerald Court',360,'Amethyst'],['Auction & Trade',0,'Market','hammer'],['Regal Plaza',380,'Gold'],['Kingsway',400,'Gold'],
  ['Crestview',420,'Gold'],['Airport',200,'Transit','plane'],['Birch Avenue',440,'Copper'],['Oakwood',460,'Copper']
]
export const board = rows.map(([name,price,group,icon='tower'],i)=>({
  name,price,group,icon,color:groups[group],
  x:i<7?0:i<14?i-7:i<21?7:28-i, y:i<7?7-i:i<14?0:i<21?i-14:7
}))
// The market occupies the shared bottom-right corner.
export const economy = { initialCash:1500, salary:200, propertyRentRate:0.1, transportRent:25, utilityMultiplier:4 }

export const jailRules = { releaseFee: 100, blockedTurns: 3 }

export const rentUpgrade = { costRate: 0.5, increaseRate: 0.1 }
