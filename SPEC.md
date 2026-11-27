# Rolo Certo — Spec (v1)

Source design: https://claude.ai/code/artifact/97d72dd8-ac1c-471d-9661-f25ea2205ebb (`project/Main.dc.html`; the Tablet and Desktop artboards only embed Main at wider widths).

## 1. Summary

Rolo Certo ("Descubra se o papel higiênico está barato") is a single-screen, mobile-first website in Brazilian Portuguese. The user types in a toilet-paper pack's details. The site normalizes the price to **R$ per 100 m of layer** (metros × nº de folhas), classifies it as *Barato / Preço justo / Caro* against a reference range the user can adjust, and shows supporting metrics.

v1 ships **exactly the design**: no comparison, history, sharing, analytics or PWA.

## 2. Decisions

| Topic | Decision |
|---|---|
| Stack | Vite + TypeScript (strict), **no UI framework** |
| Hosting | GitHub Pages, base path `/rolo-certo/` |
| Deploy | GitHub Actions on push to `main`: install → test → build → deploy to Pages |
| Offline/PWA | No. Plain website |
| Persistence | Only the reference range, in `localStorage` |
| First load | Empty form plus the hint card (no example result) |
| Recalculation | Explicit **Calcular**. Editing after a calculation dims the result and shows the stale notice |
| Fonts | Self-hosted via `@fontsource/inter` (400/500/600/700) and `@fontsource/space-grotesk` (500/600/700) |
| Tests | Vitest unit tests for all pure logic |
| Language | pt-BR only. `<html lang="pt-BR">` |
| Node | 22 LTS |

## 3. Project structure

```
index.html            static markup for the whole screen (form, hint card, result shell, range panel)
src/main.ts           bootstraps state, wires events, calls render()
src/state.ts          AppState type, initial state, actions (pure reducers)
src/calc.ts           parseNum, readInput, computeQuote, classify, buildHint, inputKey, resolveRange
src/format.ts         Intl formatters (brl, brlFine, num)
src/storage.ts        load/save/clear reference range (try/catch around all localStorage access)
src/render.ts         updates dynamic DOM regions from state; never re-creates <input> elements
src/styles.css        design tokens as CSS custom properties + component styles
src/*.test.ts         Vitest tests
vite.config.ts        base: '/rolo-certo/'
.github/workflows/deploy.yml
```

**Rendering rule:** inputs are static markup in `index.html` and are never re-rendered, so focus, caret and IME stay intact. `render()` only toggles attributes, classes, text and visibility: `aria-pressed`, error borders, the error alert, the result card contents, the stale notice, the hint card and the range panel.

**Events:** every live behavior (error clearing, range reclassification, stale dimming) listens to the `input` event, which fires on each keystroke. Do not use `change`, which fires only on blur. Setting an input's `.value` programmatically is allowed in two cases: on load (range values from storage) and on Restaurar padrão. Range inputs are never reformatted while the user is typing.

## 4. UI (match the design)

Layout: page background `#F4F2EC`, padding `24px 16px 48px`. Content `max-width: 1040px`, centered.

- **Header:** a 44×44 dark rounded tile (radius 14) holding the roll icon (inline stroke SVG from the design), the title "Rolo Certo" (Space Grotesk 24/700) and the subtitle.
- **Body:** two columns, `flex-wrap: wrap`, each `flex: 1 1 340px`, gap 24. They stack on phones and sit side by side from about 736 px of viewport up (340 + 24 + 340 + 32 side padding). Left column: the form. Right column: the hint or result card, then the range panel.

### 4.1 Form (white card, radius 20)

| Field | Control | Initial value |
|---|---|---|
| Marca (opcional) | text, placeholder "Ex.: Personal" | `''` |
| Preço do pacote | text, `inputmode="decimal"`, "R$" prefix, placeholder "0,00", Space Grotesk 24 | `''` |
| Folha | segmented group of 4 buttons: Simples, Dupla, Tripla, Quádrupla (`aria-pressed`) | **Dupla (2)** |
| Rolos no pacote | 4-column grid: 4, 8, 12, 16, 20, 24, 32, Outro | **12** |
| Quantos rolos? | shown only when "Outro" is selected. Numeric, placeholder "Ex.: 18" | `''` |
| Largura | decimal, suffix "cm" | `'10'` |
| Comprimento | decimal, suffix "m", `enterkeyhint="go"` | `'20'` |

The submit button "Calcular" (teal `#0E5E57`, height 56, calculator icon) submits the form. Enter in any field also submits. The form has `novalidate`.

### 4.2 Right column

- **No result yet:** a dashed card with "Preencha os dados e toque em **Calcular** para ver se o preço está bom."
- **Result card** (dark `#1C1B18`, with a small rotated "speech-bubble" notch above it), shown once a calculation exists:
  - Product line: `{marca · }{folha name} · {rolos} rolos × {comprimento} m`
  - The headline price per 100 m of layer (Space Grotesk 34/700), with "por 100 m de camada" under it
  - A verdict pill (colors in §6)
  - A range bar with green, yellow and red zones, a white marker and the labels "Barato ≤ X" / "Caro > Y"
  - The hint sentence (§5.5)
  - A 2-column grid of six metrics (§5.3)
  - Footnote: "Metro de camada = metros × nº de folhas. Assim uma tripla de 20 m (60 m de camada) compara de forma justa com uma dupla de 30 m (60 m)."
  - The result head (product line, price, verdict) is the `aria-live="polite"` + `aria-atomic="true"` region; `#result` itself keeps `tabindex="-1"` and receives focus after Calcular
- **Range panel "Ajustar faixa de referência":** a disclosure button (`aria-expanded`, "+"/"−"), collapsed by default. When open it shows:
  - The explanatory paragraph from the design
  - Two inputs: "Barato até" (green label) and "Caro acima de" (red label)
  - A "Restaurar padrão" link-button
  - A range validation message, when needed (§5.6)

## 5. Behavior

### 5.1 Number parsing (`parseNum`)
Trim the input and remove all whitespace. If it contains a comma, strip every dot (thousands separator) and turn the comma into the decimal point. Otherwise, if it matches `/^[+-]?[1-9]\d{0,2}(\.\d{3})+$/` (e.g. `"1.234"`, `"12.500"`), the dots are thousands separators (→ 1234, 12500); a leading `0` group is not (`"0.250"` → 0.25). Otherwise read it as-is (`"10.5"` → 10.5). Blank or non-finite input gives `NaN`.

### 5.2 Validation (on Calcular)
Required and must be `> 0`: price, rolls (the preset, or the parsed custom value when "Outro" is selected; must be a positive integer), width, length. Brand is optional and trimmed.

If anything is invalid:
- Do not calculate.
- Give each invalid field's box a `#B3261E` border.
- Show `role="alert"` with the text "Confira: {list}." Labels, in this order: preço, rolos, largura, comprimento.
- While errors are showing, borders and the message update live as the user fixes fields. Both disappear once everything is valid; after errors clear, they reappear only on the next Calcular.

If everything is valid: store a snapshot of the parsed input as `calculated`, clear the errors, and then reveal the result. If the result card isn't fully in the viewport, smooth-scroll it to the top (`scroll-margin-top: 16px`). Then focus it with `preventScroll`.

### 5.3 Math (`computeQuote`)
```
linear      = rolls × length                 (m)
layer       = linear × ply                   (m de camada)
areaM2      = linear × (width/100) × ply     (m²)
perRoll     = price / rolls
perMeter    = price / linear
per100Layer = price / layer × 100
perM2       = price / areaM2
```
Metrics grid, in order:
- Preço por rolo (brl)
- Preço por metro (brl, 3 decimals)
- Papel no pacote (`num` + " m")
- Metros de camada (`num` + " m")
- Área total de papel (`num` + " m²")
- Preço por m² (brl)

Formatters: `brl` = `Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'})`. `brlFine` = the same with 3 fraction digits. `num` = max 1 fraction digit.

### 5.4 Classification
With the active range `cheap < pricey` (R$ per 100 m):
- `per100 ≤ cheap` → **Barato**
- `≤ pricey` → **Preço justo**
- otherwise → **Caro**

Bar scale: `scaleMax = pricey × 1.5`. Zone widths are `cheap/scaleMax` and `(pricey−cheap)/scaleMax`; red fills the rest. The marker sits at `per100/scaleMax`, clamped to 2–98 %.

### 5.5 Hint text
With `cheapPack = cheap/100 × layer` and `priceyPack = pricey/100 × layer`:
- Barato: "Bom negócio: {brl(cheapPack − price)} abaixo do limite de barato para este pacote. Pode estocar." If `cheapPack − price < 0.005` (it would print R$ 0,00), use "No limite de barato para este pacote. Pode estocar." instead.
- Justo: "Preço dentro do normal. Para ser barato, este pacote deveria custar até {brl(cheapPack)}."
- Caro: "Acima do normal. Um preço justo para este pacote seria até {brl(priceyPack)}; barato, até {brl(cheapPack)}."

### 5.6 Reference range
- Defaults: cheap **2,60**, pricey **3,60**. They come from recent triple-ply offers (32 × 20 m at about R$ 46–65).
- On load, read `localStorage['rolo-certo:range']`, stored as `{"cheap": number, "pricey": number}`. If it's missing, malformed or invalid, use the defaults. Storage errors (private mode) are swallowed.
- The inputs show the values formatted pt-BR style with 2 decimals (`2,60`).
- On every edit, parse both values:
  - **Valid** (`cheap > 0` and `pricey > cheap`): it becomes the active range right away. The verdict, bar, labels and hint update live without making the result stale. It's saved to storage.
  - **Invalid:** show the inline message below the inputs and give the offending input(s) red borders. The active range stays the **last valid** one, and nothing is saved. Proposed copy: "Use valores maiores que zero, com “Caro acima de” maior que “Barato até”."
- **Restaurar padrão** resets the inputs and the active range to the defaults, clears the error and removes the storage key.

### 5.7 Stale result
`stale = inputKey(calculated) !== inputKey(currentParsedInput)`, where the key is brand|price|ply|rolls|width|length. Range changes don't count.

When stale: the result section gets opacity 0.6 and shows "Você alterou os dados. Toque em Calcular para atualizar." at the top of the card. The displayed numbers stay those of `calculated`.

## 6. Design tokens

| Token | Value | Use |
|---|---|---|
| `--bg` | `#F4F2EC` | page |
| `--ink` | `#1C1B18` | text, result card, selected roll |
| `--ink-2` | `#3D3B35` | labels |
| `--muted` | `#5C5A52` | secondary text |
| `--muted-2` | `#6B685F` | "(opcional)" |
| `--surface` | `#FFFFFF` | cards |
| `--field` | `#FBFAF7` | input background |
| `--line` | `#DAD6CB` | input border |
| `--seg` | `#EFECE4` | segmented track |
| `--accent` | `#0E5E57` | Calcular, links |
| `--error` | `#B3261E` | error border |
| `--error-bg` / `--error-fg` | `#FBE3E0` / `#7A1C12` | error alert |
| `--card-2` | `#2A2925` | metric tiles |
| `--card-muted` | `#BDB9AE` | result secondary text |
| `--card-text` | `#E6E3DA` | hint text |
| `--stale-bg` | `#3A3833` | stale notice |

- Zones: `#3FB57A` / `#E7B03D` / `#E2665C`.
- Verdict pills (bg/fg): Barato `#C9F0DA`/`#0F4D2E`, Justo `#F8E3B0`/`#5C3B00`, Caro `#F8CFCA`/`#7A1C12`.
- Range labels: green `#1F6B45`, red `#A5321F`.
- Radii: cards 20 (result 22), inputs 12, buttons 10–14, pill 999.
- Touch targets ≥ 44 px. Text inputs use 16 px font so iOS doesn't zoom.

## 7. Accessibility
- Real `<form>`, `<label for>`, `<button>`.
- Segmented and roll groups: `role="group"` + `aria-labelledby`; buttons carry `aria-pressed`.
- Decorative SVGs are `aria-hidden`.
- The error is `role="alert"`; the result head (product line, price, verdict) is the `aria-live="polite"` + `aria-atomic="true"` region, and `#result` (`tabindex="-1"`) gets focus after calculating.
- Visible focus rings (`:focus-visible`), which the prototype lacks.
- Text contrast ≥ 4.5:1.

## 8. Tests (Vitest)
- `parseNum`: `"45,90"`→45.9, `"1.234,5"`→1234.5, `"10.5"`→10.5, `"1.234"`→1234, `"0.250"`→0.25, `" 2 0 "`→20, `""`/`"abc"`/`null`→NaN.
- `readInput`: lists exactly the invalid fields in order. Custom rolls are used when "Outro" is selected.
- `computeQuote` reference case: R$ 45,90, ply 3, 32 rolls, 20 m, 10 cm.
  - linear 640, layer 1920, area 192 m²
  - per100 ≈ 2.3906 (R$ 2,39), perRoll R$ 1,43, perMeter R$ 0,072, perM2 R$ 0,24
- `classify` boundaries: exactly `cheap` → Barato; exactly `pricey` → Justo; just above → Caro.
- `buildHint` reference case: Barato, "R$ 4,02 abaixo…". Also one Justo case and one Caro case.
- Range resolution: invalid input keeps the previous valid range. Storage load ignores malformed JSON and invalid values.
- Stale detection: a range change doesn't make the result stale; a brand change does.
- When asserting formatted currency, normalize NBSP (` `) to a space.

## 9. Deployment
- `vite.config.ts`: `base: '/rolo-certo/'`. The base must equal the GitHub repo name. This assumes a project site in a repo named `rolo-certo`, not a user or org site.
- `.github/workflows/deploy.yml`, on push to `main` (and `workflow_dispatch`):
  - Workflow `permissions: { contents: read, pages: write, id-token: write }` and `concurrency: pages`.
  - Steps: `actions/checkout` → `actions/setup-node` (22, npm cache) → `npm ci` → `npm test -- --run` → `npm run build` → `actions/configure-pages` → `actions/upload-pages-artifact` (`dist`).
  - Then a deploy job with `environment: github-pages` running `actions/deploy-pages`.
- The repo's Pages source must be set to "GitHub Actions" (one-time manual step).

## 10. Acceptance criteria
1. First load shows the empty form (Dupla, 12 rolos, 10 cm, 20 m preselected), the hint card and a collapsed range panel.
2. Calcular with an empty price shows "Confira: preço." and a red border on price; no result appears.
3. Entering the reference case and pressing Calcular shows R$ 2,39 · Barato, the correct metrics and the hint. On mobile the result scrolls into view and receives focus.
4. Editing any form field afterwards dims the result and shows the stale notice. Calcular clears it.
5. Changing the range to a valid value re-classifies live and persists across reloads. An invalid value shows the inline error and doesn't change the verdict. Restaurar padrão returns to 2,60 / 3,60 and clears storage.
6. The layout is single-column at 390 px and two-column at 820 px (the design's phone and tablet widths), with no horizontal scroll.
7. No network requests to third parties (fonts are bundled).
8. `npm test` passes; a push to `main` deploys to `https://<user>.github.io/rolo-certo/`.

## 11. Out of scope (v1)
PWA/offline, input persistence, history, comparing packs, sharing, analytics, other languages, unit selection beyond cm/m.
