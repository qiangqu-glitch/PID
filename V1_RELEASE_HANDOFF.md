# PID Tuning v1.0.0 Release Handoff

Updated: 2026-07-13
Branch: `main`
Scope: High-ROI items 1-18 approved for the v1.0.0 release

## Release Position

This release targets the common offline, single-loop workflow used by process, control, and instrument engineers. It does not claim plant-wide online monitoring parity with enterprise platforms.

## Completion Matrix

| # | Completed work | Primary evidence | Verification |
|---:|---|---|---|
| 1 | Final recommendation is the single source for DCS values, filter advice, history comparison, bumpless transfer, and download values | `selectedTuning()`, `tuningByKey()`, `showDCSTable()` | Production helper tests and static sentinel |
| 2 | CSV quality gate now requires both PV-span amplitude and response SNR >= 4 | `snrRatio`, `snrOk`, `useAllowed` in `fitFOPDT()` | Source sentinel and synthetic cases |
| 3 | OP/SP event detection uses window medians and sustained changes instead of the largest one-sample jump | `detectSustainedStep()` | Spike-versus-step regression case |
| 4 | Numeric, HH:MM:SS, ISO, and historian date-time values normalize to elapsed seconds; duplicate timestamps are removed | `parseTimeValue()`, `normalizeTimeValues()`, `mappedCSVData()` | Timestamp golden cases |
| 5 | Tests execute the same production tuning helper used by `calc()` | `computeTuningCore()` and `tests/formula-regression.test.js` | FOPDT/SOPDT/IPDT golden cases |
| 6 | GM phase crossover uses unwrapped-phase log-frequency interpolation | `computeMs_GM_PM()` | Static regression sentinel |
| 7 | About no longer references the hidden changelog; SOPDT warning now matches the true frequency model | `TX.zh/en.about_body`, `w_sopdt_model` | Static regression sentinel |
| 8 | Inverse response is detected and blocks one-click model application | `detectInverseResponse()`, `FIT.inverseResponse` | Positive/negative regression cases |
| 9 | Linearized CI drives Monte Carlo only when residual, SNR, identifiability, and CI-width gates pass | `ciReliable`, conditioned `fitCI95()` | Source and fit-state checks |
| 10 | As-found controller parameters simulate against the final recommendation, including IAE, overshoot, settling, saturation, and OP travel | `compareAsFound()`, `AS_FOUND`, chart overlay | Production simulation path |
| 11 | Field direct/reverse confirmation is checked against inferred process direction and blocks conflicts | `s_action_confirm`, action gate in `calc()` | Input-path static verification |
| 12 | DCS conversion requires an explicit controller profile and states block/unit/derivative assumptions | `s_dcs_profile`, `showDCSTable()` | Selected-method sentinel and precision tests |
| 13 | CSV mapping supports SP, controller mode, and valve feedback with manual/auto/cascade filtering | `buildCSVSelectors()`, `modeMatches()`, `mappedCSVData()` | Parser tests and mapping audit |
| 14 | Simulations report OP total travel, reversal count, maximum rate, and saturation | `outputTravelMetrics()`, KPI rendering | Numerical travel regression case |
| 15 | Before/after field data computes PV sigma/range and OP travel evidence and persists it with validation history | `compareValidationEvidence()`, `validationRecord()` | Production helper checks and state audit |
| 16 | Trend diagnostics detrend data and report confidence from sample count, cycles, points/cycle, and OP evidence | `detrendSeries()`, `DIAG.confidence` | Detrending regression case |
| 17 | Saved operating points for the same loop are compared for Kp/T/tau nonlinearity without automatic gain scheduling | `renderMultiModel()`, `opLabel` history state | History/state audit |
| 18 | Closed-loop SP bump identification fits FOPDT dynamics using measured OP as the model input | `fitMeasuredInputFOPDT()` | Synthetic closed-loop numerical recovery |

## Verification Commands

```powershell
node tests/formula-regression.test.js
node -e "const fs=require('fs');const s=fs.readFileSync('index.html','utf8');new Function(s.match(/<script>([\s\S]*)<\/script>/)[1]);console.log('inline script parses')"
git diff --check
```

The release also runs a top-level script smoke test with stubbed browser globals and checks that `TX.zh` and `TX.en` contain identical key sets.

## Deliberate Limits

- Closed-loop identification requires an identifiable SP bump plus measured OP; arbitrary normal-operation adaptive identification is not claimed.
- Mode filtering recognizes textual manual/auto/cascade states. Site-specific numeric mode codes require prior export normalization.
- DCS profiles are explicit engineering conversion assumptions, not live controller discovery. The configured block and vendor manual remain authoritative.
- Multi-model review identifies operating-point variation but does not generate automatic gain scheduling.
- No OPC connection, cloud database, adaptive online tuning, MIMO decoupling, MPC, or plant-wide continuous monitoring is included.

## Release Notes Policy

Detailed release records remain in repository handoff documents. The application page intentionally does not display a changelog card. The visible version sources are the page title, About section, and footer.
