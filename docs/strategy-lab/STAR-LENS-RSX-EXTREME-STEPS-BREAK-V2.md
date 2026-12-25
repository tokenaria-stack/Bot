# Star Lens — Extreme Steps Break V2

Implementation specification. Does not edit `STAR-LENS-RSX-CRITICAL-ZONE-EXIT-V1.md`.

V1 Steps membership (complete covering zone exit + lifespan `N`) is unchanged when V2 fields are omitted.

## Signed speed

Path bars `ext+1 … exit`. Direction `d = +1` bull, `-1` bear.

`v[i] = d * (RSX[i] - RSX[i-1])` for `i = ext+1 … exit`.

Movement toward the exit is positive.

## Break

Scan `v` left to right, greedily, one contiguous peak → trough → rise at a time.

1. Advance while `v` is non-decreasing. That index is the **preceding pace** `v_before`.
2. If `v` then becomes strictly lower, follow the non-increasing run to its end. `v_min` is the lowest value on that run.
3. The next sample must be strictly higher (`v` increases). Follow the non-decreasing run. That is **resumption**.
4. A candidate counts only if `v_before > 0` and `v_min < v_before` (movement toward the exit was established, then slowed).
5. Strength: `B = 1 - v_min / v_before`. A reversal (`v_min < 0`) gives `B > 1`.
6. If the series ends during the slowdown, it is not a Break.
7. The next scan starts after the rise. Interruptions are not merged across a later peak.

Episode **break strength** = the largest `B`. **Break count** = number of candidates with `B > 0`.

Membership when `breakStrength` is present: `B_max >= breakStrength`.
Omitted `breakStrength`: no Break filter (V1).
Threshold `0`: every episode passes the Break filter (smooth recoveries have `B_max = 0`).
A larger threshold is always stricter.

## Minimum bars to exit

`DurationBars = iExit - iExt` (unchanged V1).

When `minBarsToExit >= 1`: require `DurationBars >= minBarsToExit`.
Omitted / `0`: no duration filter.

Independent of `N`.

## Exit checkbox

`requireExitAccel` (JSON bool, omitempty). Off when omitted.

When on, require at least two speed samples and:

`v[exit] >= v[exit-1]`

No epsilon. Missing previous bar → fail.

## Polarity, selection, Fast

Unchanged: Star `up`/`down` → bull/bear; covering-first; `N`; Fast; closed RSX source.

## JSON

New omitempty fields on `rsx_extreme_steps`:

- `breakStrength` number (fraction; `0.6` = 60%)
- `minBarsToExit` int
- `requireExitAccel` bool

V1 measurement knobs `minStepDelta` / `pauseSlope` / `minRetraceDelta` stay required on insert and stay non-membership.

New UI insert: `breakStrength: 0.6`, `minBarsToExit: 7`, checkbox off.

## Preview

Go classifies fixed Long sample paths with the same functions as membership. The browser paints the returned points and Break span. No JS classifier.
