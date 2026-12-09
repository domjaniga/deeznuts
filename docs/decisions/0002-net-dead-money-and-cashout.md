# 0002: hand net accounts for dead blinds and all-in cashouts

**Status:** accepted (M1.7 / M1.8)

## Context

The plan defines `net = win - min(bet, largest opponent bet)`. Running the parser on 1,022 real hands and checking the "nets plus rake = 0" invariant (test plan 1.4) found 7 hands that broke it, for two reasons.

1. **Dead blinds.** A player who joins posts a big blind plus a dead small blind in one action (e.g. 6 on a 2/4 game). The dead part is in the pot and is never returned, but `min(bet, largest opponent bet)` treated it as an uncalled bet and refunded it, so nets were off by the dead amount.
2. **All-in cashout.** Player rows can carry `cashout="1"`. The site pays that player a guaranteed amount (shown in `win`) instead of the pot, so the site is a counterparty and the table's nets no longer sum to minus the rake. Each player's own `win - matched bet` is still correct.

## Decision

- `computeNets` takes an optional `dead` amount per player: `net = win - (dead + min(bet - dead, largest opponent live bet))`.
- The Fortuna adapter derives `dead` from blind actions: the part of a `postBB` above the session's big blind.
- `Player.cashout` is set from the `cashout` attribute; chip conservation is **not** checked for hands where any player cashed out.

## Consequences

- All 1,022 real hands from the study period satisfy every invariant; hero net is unchanged (+154 cents).
- Later features (EV, leak flags) must not treat a cashout `win` as a showdown result: the all-in EV analysis should treat cashout hands separately.
- Other sites may need their own dead-money rules; the adapter owns that detail, the net function stays generic.
