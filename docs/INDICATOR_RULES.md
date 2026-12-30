# Indicator rules

On demand. Not a new-chat read. Not an always-on rule.

Open this when the task is a new indicator, or a change to calculation lifecycle, settings, legend, history loading, or chart paint. Do not open it for an unrelated task. On a later edit of the same indicator, do not reread it unless the shared mechanic changed.

Examples, not copies. Math/paint: `MA-LINES-1`, `SVP-PHASE-2-UI-1`. **MTF slot (copy these):** `MTF-EXTRA-INDICATORS-B`, `MTF-NAV-MA-SLOT-SETTINGS-C1`, `MTF-LEGEND-COLLAPSE-D`. Why a choice was rejected stays in `docs/DECISIONS.md`.

## A. Architecture and ownership

| Owner | Owns |
|---|---|
| Chart | Candles, timeframe, TimeCamera |
| Indicator | Its settings and calculation state for that chart |
| Go | The math and the prepared values |
| Browser | Painting those values |

- Each chart has its own settings and state. Two charts of one symbol may differ.
- Do not put chart-specific indicator state in the shared market frame.
- Reuse the existing chart, menu, and history path. Do not add a second one.
- The indicator does not own chart time, the camera, or history.

## B. Calculation integrity

- Prove the math on a fixed series before building a menu. An existing function is not correct because it is already in the tree.
- State when the first value is valid. A warm-up value is not a finished value.
- A closed bar updates once, then the state is saved. A forming bar restores that save, applies the current sample once, and saves only when the bar closes. A second update of the same forming bar is a second sample.
- Replay in candle order. Changing one instance does not reset the others.
- A formula test is not a run against TradingView.
- **Unresolved:** there is no project-wide rule for missing or NaN inputs. Define it for the indicator, or leave it unresolved. Do not invent a skip.

## C. History and data lifecycle

- Calculate the candles that chart has loaded. End the request at that chart’s last candle.
- The visible range is not the calculation range. Panning does not restart the series.
- Older bars loaded by normal scrolling extend the series. New bars continue it.
- Keep symbol, timeframe, and chart identity on the request. Drop a response that no longer matches.
- Do not ask for the latest N bars up to now when the chart is on an older window. Do not raise a bar cap to hide a wrong window. Do not add a second archive fetch.
- Microscope is a history island on the same chart. It is not a second chart and does not get its own indicator attachment.
- Stay inside the chart’s existing history cap.

## D. Calculation lifecycle and performance

- Initialize from the loaded window, then follow the closed-bar and forming-bar rule.
- Rebuild only the instance whose inputs changed.
- A paint-only change (color, width, line style) must not replay the math. Do not copy a path that refetches the series for a color edit.
- Disable stops calculation and removes the drawn output. The saved settings remain.
- A disabled output is not calculated and not drawn.
- Number each request. A later request, a disable, or a timeframe change invalidates the older response. The older response must not recreate a label or a series.

Do not rebuild indicator math on every keystroke. Numeric fields keep a local draft while typing. Apply once after a commit (Enter or blur; spinner/select/checkbox commit immediately). A short debounce (200 ms) may coalesce rapid committed changes. It must not delay the input itself. Number each apply; a later apply invalidates an older response.

The server owns `ChangeImpact` (ADR-013). The browser routes on the POST `impact` string; it does not re-classify fields. AnnotationOnly refreshes annotations on the loaded window. IndicatorReplay uses full projection (ADR-015). Neither path may change `windowMode` or the camera.

## E. Rendering

- Draw through the existing chart. Prepared points use the same timestamps as the candles.
- Do not add a series whose `setData` runs after the camera is set. That call moves the time scale. Price overlays draw on the price series.
- Do not call `fitContent` or `setVisibleRange`. Do not write TimeCamera from an indicator update.
- Remove the series or the overlay when the indicator is removed or disabled. Opening the menu again must not add a second one.

## F. Controls and legend

Not every indicator has several outputs. Use only the controls it needs.

| Control | Effect |
|---|---|
| Ind checkbox | Turns the indicator off or on. Off removes the label and the drawing and stops calculation. Settings stay saved. |
| Legend eye | Hides or shows the drawing. The label stays. The indicator stays on. |
| Output eye | Hides or shows one output. The indicator stays on. |

One label per active indicator per chart. The gear on that label and the gear in the Ind list open the same settings. Repeated opens do not add labels. `LegendCollapse.countActive` counts that instance once (`prefs.enabled`), not lines or sessions. After legend sync, call `LegendCollapse.refreshAll`. Do not reparent the caret on every tick.

## G. Settings menu

- Compact. Frequent fields on the row. Secondary fields behind one gear or one expandable strip. One strip open at a time.
- Use the terminal’s controls. Do not use a wide number field or a card per setting.
- Tabs only when the settings are too many for one compact surface.
- Do not build a second large dialog that repeats the same fields.

## H. Menu interaction

Numeric settings (all indicator menus):

- Zero is a real value when the setting allows it (for example a disabled minimum filter). Never treat `0` as missing (`value || default`, `if x > 0` merge, JSON omit). Empty draft while typing is not a committed zero until Enter/blur.
- Parse decimals from the typed string. Accept `,` and `.` as decimal separators. Do not reformat the field on each keypress.
- Enter and blur commit. Enter then blur must not apply twice. Invalid or incomplete input restores the last committed value (or the documented empty→zero rule). Out-of-range values clamp using that setting’s existing bounds; the input then shows the clamped value.
- After a valid commit, apply once, then rebuild only what that setting owns (math vs markers vs visibility). Do not write the committed value back into a focused draft field.
- Visibility checkboxes apply immediately and must not replay unrelated math.
- Persistence must round-trip zero and the last committed document. Do not overwrite a saved user file just to restore code defaults.

- **OK** saves a valid draft and closes.
- **Cancel** restores the last saved settings and closes. It is the only discard.
- A click on the empty chart is OK: flush the pending committed debounce, save the valid draft, close.
- The close icon and Escape are the same save path as OK.
- The corner **gear** toggles the menu. The first click opens it. Clicking the same gear again closes it through Cancel: drop pending debounce, restore the last confirmed settings, close. That does not change OK, Cancel, Escape, or empty-chart click.
- Invalid values stay on screen with the error. Nothing invalid is saved, and the menu stays open.
- There is no Apply / Discard / Continue prompt, and no Apply or Commit button.
- Overlay prefs use **Save as default** / **Default** as in C.1: default keys are a shared baseline; live keys stay per `slotId`. Default copies onto the current slot only. Deep copy. Do not rewrite an existing slot key.

The menu starts at the indicator name. That title is the drag handle for the window. There is no separate window-grip row. A list of lines may use a dedicated row grip only to reorder those lines; that grip does not move the dialog. The close control does not start a drag. The dialog opens centered under the top bar, then reopens at the last dragged position, still fully inside the window.

## I. Testing and acceptance

- Add the smallest tests that cover the calculation, lifecycle, request, paint, or interaction you changed.
- Run those tests only. Do not run a full suite unless asked.
- The operator checks the screen. A passing test is not visual acceptance.
- Manual: primary plus two extras on different timeframes.

## J. MTF slot (Chapters B / C.1 / D)

One instance per `slotId`. Extra never reads primary prefs, TF, candles, pack, or primitives. `live` → `primary`.

| MUST | NEVER |
|---|---|
| Prefs keyed by slot | Silent fallback to primary |
| `ChartAdapter.loadedCandleWindow(slotId)` | Second history loader / `endTime: 0` live tail |
| Paint on that slot’s price series | Extra compositor flushing a null pack |
| Extra pack: send this slot’s settings on the request | Extra POST into the server live Navigator document |
| Primary POST only for the live Navigator document | Sharing a mutable settings object |
| Ind row on that slot’s menu (`pane-layout.js`) | Counting DOM chips or MA lines |
| `LegendCollapse.dispose` + owner `release` on remove | Callbacks/primitives on a dead slot |

**Copy, do not re-invent**

| Job | Source |
|---|---|
| Prefs + default seed | `web/ui/ma-prefs.js` (`load`/`save`/`seedFromDefault`); Navigator `loadSlotPref`/`ensureSlotFromDefault`; SVP `slotKey`/`load(slotId)` |
| Ind enable | `web/ui/pane-layout.js` `appendIndRow` |
| Legend chip | `*Controller.syncLegend`; Nav `syncPriceNavigatorLegend` |
| Collapse count | `web/ui/legend-collapse.js` `countActive` (prefs `enabled`) |
| Window | `ChartAdapter.loadedCandleWindow` |
| Extra overlay / pack | `web/boot.js` `packNavigatorsForSlot`; extra sends `navSettings`; primary POSTs live doc |
| Slot death | `workspace.js` `destroyExtraDom` (`LegendCollapse.dispose`, `releaseNavigatorSlot`, `SvpController.release`) |

**Accept only if**

1. Slot-owned prefs, enable, visible, paint.  
2. Calc uses that chart’s loaded window and TF.  
3. Live settings independent; deep-copied defaults.  
4. Save as default = baseline; Default = this slot; existing key kept.  
5. Ind menu on that slot.  
6. Price legend chip + eye + gear.  
7. Collapse counts one `enabled`.  
8. Create / enable / TF / history / remove: timers, packs, primitives, DOM gone.  
9. Focused tests only.  
10. Manual: primary + two extras, different TFs.
