# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Single-file pure client-side web app: `index.html` (~2000 lines). No build system, no dependencies, no package manager. Open directly in a browser.

**Tool name:** PID 参数整定 (zh) / PID Tuning (en)  
**Version:** v0.1  
**ICP:** 沪ICP备2026016042号

## Architecture

Everything lives in `index.html` in this order:
1. **CSS** (`<style>`) — CSS variables for theming, responsive grid utilities, component classes
2. **HTML structure** — Static skeleton; all dynamic content is injected by JS
3. **`<script>`** — Single inline script block containing:
   - `TEMPLATES` array — process loop template data (loaded via one-click)
   - `TX` object — full i18n strings for `zh` and `en` (all user-visible text lives here)
   - `t(key)` — i18n lookup function; `L` holds current language (`'zh'`/`'en'`)
   - `calc()` — core calculation engine; writes results to global `R`
   - `simulate()` — closed-loop PID simulation (Euler integration, circular delay buffer)
   - `computeMs_GM_PM()` — frequency-domain robustness metrics
   - `buildDoc()` — renders documentation section as HTML string
   - Export helpers, history (localStorage), cascade wizard, feedforward analyzer

## i18n Rules

- **All user-visible text must be in `TX.zh` and `TX.en`** — never hardcode display strings outside `TX`
- English mode (`L='en'`) must contain zero Chinese characters
- When adding new strings, add both `zh` and `en` keys simultaneously
- Dynamic content rendered by JS (e.g. `buildDoc()`) has separate `if(L==='zh')...else...` branches — update both

## Key Globals

| Variable | Purpose |
|---|---|
| `R` | Last calculation result object (shared by warnings, chart, metrics) |
| `SD` | Last simulation data `{l: lambdaRun, s: simcRun}` |
| `FIT` | Last CSV identification result |
| `L` | Current language `'zh'` or `'en'` |
| `TEST_MODE` | `'sp'` / `'load'` / `'noise'` for simulation type |

## Calculation Paths

- **FOPDT/SOPDT** (`obj==='fopdt'||'sopdt'`): Lambda PI + SIMC PI/PID; SOPDT uses Skogestad half-rule to reduce to FOPDT
- **IPDT** (`obj==='ipdt'`): Lambda and SIMC integrating formulas; lTd always 0 (PI only); theoretical Td shown as informational note
- **Averaging Level** (`obj==='avg'`): Shinskey/Bialkowski formula; no simulation or robustness metrics

## λ < τ Constraint

`calc()` enforces `λ ≥ τ` as a hard error (returns early) for both FOPDT and IPDT paths. The `lmChg()` function reads τ from `i_iptau` when `s_obj==='ipdt'`, otherwise from `i_tau`.

## Compliance

Footer must display: `ICP备案申请已通过审核，备案/许可证编号为：沪ICP备2026016042号 http://beian.miit.gov.cn/`  
This is rendered via `TX.zh.foot` / `TX.en.foot` strings and applied by `applyL()` to `id="T_foot"`.
