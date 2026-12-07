# ESTATE — Game modes

Open **Play-ESTATE-Web-App.html** in a modern desktop browser to play immediately. The single file contains the production code, styles and art and works offline. Choose two to four seats, a Classic winning rule, then pick Offline Players or Bots. Refresh to start over.

## Development on Windows, macOS or Linux

Install Node.js 22.12 or later. Open a terminal inside the extracted estate folder and run:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. For engine tests run `npm test`. For a production build run `npm run build`. Serve the resulting dist folder with a static web server. Run `npm run build:offline` to regenerate the standalone HTML. To play from a phone on your local network, run `npm run dev -- --host 0.0.0.0` and open the Network URL on that phone.

## How a turn works

All players start together on the bottom-left tile with $1,500. Roll once, watch the token move one square per pip, then use **Buy** or **Pass** if you land on an unowned asset. The game transfers rent when a visitor lands on an owned tile. The game advances to the next player automatically once the landing is resolved. Every six lets the same player roll again, including consecutive sixes. Each forward step into square zero adds $200. Landing exactly on START uses this same rule, so it pays once. The destination resolves after the last step. Inspect any tile for its price, colour group, owner and rent. The clock button shows the last 50 roll and transaction entries.

## Project layout

| File | Responsibility |
| --- | --- |
| src/board.ts | Clockwise tile coordinates, names, group colours, prices and bank amounts |
| src/engine.ts | Player data and framework-independent state transitions with injectable randomness |
| src/store.ts | Zustand adapter for dispatch and subscriptions |
| src/TableArt.tsx | Phaser canvas for the board surface, raised counters, stacking offsets and movement tweens |
| src/main.tsx | React player profiles, accessible tile buttons, die, turn controls and dialogs |
| src/icons.ts | Original vector artwork |
| src/style.css | Responsive layout, typography, focus and reduced-motion styling |
| tests/engine.test.ts | Movement, salary, handoff, purchases, rent, and invalid actions |

The engine chooses the die face when it accepts a roll. Timers request movement steps, and the engine ignores actions that its current phase disallows. Phaser observes committed positions. Tile inspection leaves the current turn intact. Player IDs and turn rotation use the player array, and support two to four seats.

## Economy rules

Base property rent is 10% of the purchase price. Transport rent is $25, $50 or $100 depending on how many transport tiles the owner holds. Power Station rent is four times the arrival roll. Adjust these amounts in src/board.ts.

Pass leaves an unowned property available. Landing on Auction & Trade lets the active player offer one property they own in exchange for one property another player owns. The other player can accept or decline. Acceptance exchanges both titles at once and leaves cash balances intact.

Land on Random Surprise and open the chest to reveal one outcome. The eight weighted outcomes include cash rewards and expenses, a transfer to a random tile, an extra roll, and no effect. Bonus rolls from the chest stack with sixes. Expenses use available cash up to the amount owed. The selected prize appears in green before the board continues. A transfer picks one of the 27 other tiles and follows its landing rules, including START’s $200 if it lands directly there. It skips intervening tiles. Adjust the outcome weights in src/surprises.ts.

Rent or surprise expenses you cannot afford open the debt panel. Mortgage a property for 50% of its price or sell to the bank for 80%, less any outstanding mortgage. Mortgaged tiles earn zero rent. Redeem one in its tile panel before rolling by paying the mortgage and 10% interest. If your available cash and all potential sales cannot cover the debt, you can declare bankruptcy. Remaining cash and titles go to a player creditor. Property returned to the bank loses its mortgage and upgrades.

## Winning rules

- **Last Player Standing** ranks the survivors by elimination order. The last solvent player wins.
- **Profit Race** offers targets of $500, $1,000 or $2,000, plus a custom positive whole-dollar amount. Each qualifying player's rank locks when they first reach the target. Qualifiers keep taking turns. Once one unranked solvent player remains, that player takes the final available place. Players who went bankrupt before qualifying are placed below the remaining players in reverse order of elimination.
- Profit is cash plus properties at original purchase value, minus mortgages, any due debt and the $1,500 starting cash. Buying property and taking out a mortgage simply move value between cash and assets. Positive profit appears in green under the cash balance.

## Upgrades, Jail and cash feedback

During the ready phase of your own turn, tap one of your properties in a group where you own every tile. Upgrades apply to groups with multiple properties. You can upgrade the same title on later turns as long as you still own the full group. Rent increases stack. Each upgrade costs 50% of the original purchase price and permanently adds 10% of that price to rent, rounded to whole dollars. An $80 tile costs $40 to upgrade and earns $8 more rent. Upgrading ends your turn immediately, including any pending bonus rolls. The upgrade stays with the property after a trade. Purchase prices stay fixed.

Landing on Jail opens a choice. Pay $100 to leave immediately, or serve the next three turns with no movement. Players who cannot pay can serve their sentence. Serving cancels bonus rolls for the landing turn. When the three skips are complete, the token can move normally on its next turn.

The profile tags briefly show each cash transaction in green for a gain and red for a loss. Rent payments show both sides of the transfer.

## Multiplayer rooms

Install Node.js 22.12 or later. On the host machine, extract this project, open a terminal in the estate folder and run:

```sh
npm ci
npm run build
npm run multiplayer
```

The host opens http://localhost:4173. Other players on the same network open the host computer's LAN address on port 4173, such as http://192.168.1.20:4173. Choose the seat count and Multiplayer to create a room. Share the six-character code. On the same server, guests select Multiplayer and enter the code. The game starts when all seats join. Hosts and guests can enter a custom display name or leave the field blank for a random name. Names appear in the lobby and on the board, and stay with the seat when a player reconnects.

For play across separate networks, host the Node server behind your own HTTPS endpoint and share that same endpoint with guests. This project includes the server and private-room controls. Rooms are in memory for the life of the process and support rejoining from the original browser tab's session. The server validates turn ownership and runs dice, movement and game rules for all clients. The standalone HTML handles Offline Players and Bots directly.

## Bot strategy

Bots forecast near-term board traffic from the public token positions and estimate upcoming rent and Jail exposure. They compare buying with keeping a cash reserve, and compare targeted rent upgrades with opportunities they would give up by skipping a roll. Trade valuations consider rent, future visits, transport holdings and complete groups on both sides. At the trade corner a bot can propose a swap, accept one or decline one. A human whose offer a bot declines can revise it or skip.

## Turn clock and property sales

A player has 60 seconds to roll at the start of a turn or bonus roll. A warning appears in the last 10 seconds. Timeouts skip that turn and are counted across the match. The fourth missed roll marks the player Busted and returns their properties to the bank. In a multiplayer room, the server enforces the deadline.

Before rolling, open one of your tiles and choose Sell. The bank pays 80% of the original purchase price, rounded down to whole dollars, less any mortgage principal. The tile becomes available to buy again and the sale immediately uses the player's turn. The debt panel still allows multiple sales if needed to pay a single outstanding bill.

## In-game menu

Menu opens Resume Game, New Game and Quit Game. Offline play and its turn clock pause while the menu is open. New Game opens player and rule setup. Quit Game returns to the title screen. Both choices ask for confirmation during a live match. Multiplayer play continues while the menu is open, and confirming departure forfeits that seat so the rest of the room can continue.

After landing on a tile that needs input, you get a shared 120-second decision budget for that roll. The warning appears in the final 10 seconds. A trade recipient has a separate 120 seconds to answer. When an offer is declined and the seller can revise it, they keep the time they had left before sending the offer. Post-roll misses count toward the same four-miss Busted limit as missed rolls. Timeouts pass purchases, skip the market or chest, decline trades, or serve Jail time. Outstanding debts are paid from cash and assets where possible, with bankruptcy when the debt cannot be covered.

## Install from the web on mobile

For public play, deploy the entire project on a Node.js host with a public HTTPS URL. Run npm ci and npm run build during deployment, then npm run multiplayer to start both the game site and room server. The server listens on the host's PORT environment variable or port 4173. The standalone HTML is the portable, offline edition. Use the hosted URL for mobile installation and network play.

- Android Chrome: open the URL, then choose Install ESTATE when offered. Alternatively open Chrome's menu and choose Install or Add to Home Screen.
- iPhone Safari: open the URL, open Share, choose Add to Home Screen, enable Open as Web App when shown, and tap Add.
- Players can also use the site directly in a supported browser. The host and guests need the same URL for private multiplayer rooms.
- After the first successful online load and offline setup, the installed app can open Offline Players and Bots without a connection. Multiplayer still connects to the server. Reloading ends the current local match.

## GitHub Pages

Run npm ci and npm run build:pages. Upload the contents of dist-pages, including index.html, assets, icons, manifest.webmanifest, sw.js and .nojekyll, to the repository's publishing folder. In Settings → Pages, choose Deploy from a branch, then select the branch and folder containing those files. The web app can install and play Offline Players or Bots from that URL.

For private multiplayer rooms, run the full Node build on a separate server and enter that server's address under Multiplayer. The Pages build opens the room server in the browser. Share the room code with players who use the same room server URL.
