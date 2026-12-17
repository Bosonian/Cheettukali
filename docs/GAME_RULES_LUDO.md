# Turup Ludo

Two to four players. Seat 1 opens, clockwise turn order. Opposite starts for two. Four pieces each. Standard entry needs six and puts a piece on its symbol. Quick Ludo uses two pieces and any roll for entry. Entry spends the roll. A further six allows another roll. A third consecutive six loses just that roll. The shared path runs from 0 to 50 before six private spaces and exact centre at progress 57. Stars and starts protect all pieces. Landing on any other occupied shared square returns every opponent there to base and grants an extra turn. First player home with all their pieces wins. No secondary ranking.

## Reading the board

The start is 1 on screen. Every fifth space is numbered along the viewer’s route, from 5 through 50 on the shared track and 55 on their home lane. Markers at 35 and 40 keep the safe star and start symbol. The printed number is relative to the viewer, so people using different devices should refer to a piece by owner and number. The same number follows the piece after a capture, through a board rotation and into the home lane. For example, #2 → 15 previews piece 2 landing on your marker 15. Standard pieces are 1–4 and Quick pieces are 1–2. Internal positions and action IDs stay zero-based.

## House rules and dice

Lobby switches govern entry, extra six, third six, extra capture, extra finish, compulsory capture, blockades and online takeover. A pair prevents opponents crossing or landing except on protected cells. Exact finishing and safe cells stay fixed. For example, with just one piece two steps from home, a three cannot move it. With optional takeover, a bot takes a single legal action after each 60 seconds without input. The original browser can resume at any time.

The online server discards bytes 252–255 then reduces modulo six. Clients only request a roll. The pure applyRoll function accepts explicit outcomes for simulation. Online code never consumes a client-provided die. Bots choose among legal moves only. Standard develops pieces, seeks home, safety and captures. Hard also values victim progress and discounts squares in reach. No rerolls or handicaps. Duration unmeasured.
