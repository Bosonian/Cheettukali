# Bluff at Turup

Compared [Pagat’s Cheat](https://www.pagat.com/beating/cheat.html) and [I Doubt It, West Bengal variation](https://www.pagat.com/beating/doubt.html). We chose the latter’s fixed-rank rounds, multiple cards and passing rule. This is a house variant. Other tables use ascending ranks, jokers or unlimited packets.

Deal all 52 cards clockwise from seat one among 3–6 players. Seat one opens any rank with 1–4 cards. All later plays claim the same rank until the pile clears. A pass removes you from play for this pile. You may still challenge. When all others pass, discard the pile unseen and let the last player open again.

Everyone except the last claimant can challenge during a 5.5 second server window. First valid challenge processed wins priority. Bots decide at expiry from projected views only. With one shared phone, the next clockwise neighbour takes a shielded decision without time pressure. On challenge turn up only the last packet. A false claimant takes the entire pile and challenger leads. Otherwise challenger takes it and claimant leads. Win by having no cards after a truthful challenge or an unchallenged last packet. A dishonest last packet can win if nobody calls.

Example: A claims two fives, B adds a card, C challenges. Only B’s card turns over. If it is a five C collects three, regardless of what A actually played. If it is a jack B takes all three. Disconnects do not extend challenge windows. Normal turns wait for the seat to reconnect. On server restart an expired window resolves on resume. Easy bots use random thresholds. Normal checks rank supply and caught fraction. Hard adds draw likelihood and last-card urgency. These are heuristics.
