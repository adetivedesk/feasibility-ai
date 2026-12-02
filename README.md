# Feasibility AI: MVP web app

**The financial memory of real estate projects.** One saved record per project, from the first feasibility study to the final sale. This MVP runs front end only, with sample data, so the whole three-stage flow can be shown to clients and pilot users before any backend is built.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 (use --port 5287 if 5173 is taken)
npm run verify     # checks the calculation engines against the client's Excel results
npm run build      # static build in dist/, opens from any static host
```

Data is saved in the browser (localStorage). Portfolio → *Export backup* / *Import backup* moves it between machines. *Restore sample data* resets the workspace.

## The three stages (from the business plan)

| Stage | Who pays, how | Screens in this MVP | Gate before building more |
|---|---|---|---|
| **1. First study** | One-off per project (QAR 50,000, to be tested) | Intake & data → Model results → Report & review (draft, checker, review, issue) | 3 paying clients or 2 signed LOIs |
| **2. Live project** | Yearly per active project | Versions & compare → What-if → Lock & share | Clients come back to update and pay |
| **3. After handover** | Yearly per asset; second door for finished assets | Asset record (rent roll, income valuation, value updates) → Investor & lender packs → Signature (optional) | Owners pay yearly; banks and a registered valuer accept a locked version |

The Portfolio page tracks these pilot gates.

## Business rules built in

- **The model calculates, AI never invents a number.** Report text and what-if answers use figures from the engine only.
- **Every input carries an evidence tag:** given by the client, sourced, or our estimate, with its source.
- **Checker before issue.** A number in an analyst note that does not trace to the model or the inputs blocks issue unless it carries `[source: …]`. Hedge words on facts are flagged. Model checks must pass and both dates must be set.
- **A person reviews before issue.** Output is marked *indicative, for the client's own decisions*.
- **Every run is a version.** If the conclusion flips against the last issued version (land value against land price, or IRR against the hurdle), the new version is *held for review*.
- **Lock a version** for a lender, board or signer. A locked version never changes.
- **We never sign valuations.** A signature is optional, done by a registered independent valuer on one locked version, and the signer sets the fee.

## Calculation engines (`src/engine`)

- `feasibility.ts`: line-by-line port of `Qatar_Mixed_Use_Feasibility_Model v1.xlsx` (Development, Cash Flow, Overview). It covers the monthly cash flow over 120 months, the sale payment plan, hold-row operations and exit, debt and equity, tax, residual land value, the 5×5 sensitivity grid and 12 model checks.
- `valuation.ts`: port of the workbook's *Built Asset Valuation* sheet (annual DCF, vacancy, opex, repair reserve, rent freeze, exit yield).
- `whatif.ts`: turns plain-English questions into changes to named inputs only.

`npm run verify` matches the workbook's Base case exactly: unlevered IRR 16.18%, equity IRR 28.11%, residual land value QAR 25,486,767, peak debt, interest, sensitivity cells and the valuation test value.

## Sample data

- **Marina Plot 28, Lusail**: the client's workbook inputs, unchanged. Starts at intake so the full Stage 1 flow can be shown.
- **West Bay Mixed-Use Tower**: made-up. Three versions, one locked for a lender (Stage 2).
- **Al Sadd Office Tower**: made-up finished asset that joined at Stage 3, with a rent roll and an issued annual value update.

## What the backend phase adds (not in this MVP)

| Area | MVP (now) | Backend phase |
|---|---|---|
| Storage | Browser localStorage | Database, users, roles, audit log on the server |
| Report drafting | Templates in the browser | LLM drafts narrative into the same slide slots; the checker stays |
| What-if | Rule-based parser | LLM with a "change named input" tool; same rules |
| Data | Manual entry with tags | AI extracts values from uploaded market reports and rent rolls, a person approves each one |
| Export | Print to PDF | Editable PPTX in the house template, PDF |
| Sharing | Link recorded only | Read-only pages with sign-in for lenders and boards |
| Signature | Recorded manually | Signer portal for partner valuers |

## Code map

```
src/engine/    calculation engines (pure TypeScript, no UI)
src/lib/       data model, store (swap for API calls later), report builder and checker, seed data
src/pages/     one page per screen
src/components shared UI: KPI tiles, charts, heat maps
scripts/       verify-engine.ts
```
