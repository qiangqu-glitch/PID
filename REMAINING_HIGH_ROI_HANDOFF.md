# PID Tuning Remaining High-ROI Handoff

Updated: 2026-07-11 (v0.9.1 全面复审)
Baseline: v0.9.1 (`f40be0e`)

## Purpose

This is the current handoff list for remaining high-value ROI work. Older ROI files in this repo are useful history, but many entries there have already shipped in v0.3-v0.8 and should not be treated as active backlog without re-checking `index.html`.

## 2026-07-11 全面复审：当前有效 backlog

对 v0.9.1 的 `index.html` 全量核心路径复审（calc / simulate / computeMs_GM_PM / buildMonteCarlo / fitFOPDT 系列 / 串级 / Smith / 继电 / Harris / DCS 表 / 导出链路 / 回归测试）。主链公式（Lambda、SIMC、Rivera IMC-PID、SOPDT series→ISA、IPDT、Averaging Level、继电磁滞、Levinson-Durbin/Harris）实现均与文献一致，未发现计算公式级错误。以下为按 ROI 排序的有效待办，取代此前"无剩余高 ROI 项"的结论。

### v0.9.2（2026-07-11）已落地

- ✅ **#1 下装链路方法一致化**：新增 `s_dl_method` 选择器 + `activeMethod()`/`activeParams()`，DCS 表/结构转换表/PV 滤波建议默认跟随推荐方法。
- ✅ **#2 Monte Carlo 未整定统计**：`buildMonteCarlo()` 增 `nUnsettled`，KPI 显示未整定/发散样本数并将其恢复时间下限设为 horizon。
- ✅ **#3 继电 τ=0 守卫**：无死时间且无磁滞的 FOPDT/SOPDT 被拒绝（`relay_need_deadtime`）。
- ✅ **#5 按目标 Ms 反解 λ**：`solveLambdaForMs()` 二分求解，复用 `computeMs_GM_PM()`；浏览器验证内部解 Ms=1.50→λ=25.16s 精确命中，超界给出范围提示。
- ✅ **#6 DCS 方程形式列 + 平台**：新增"PID 方程形式"列 + Rockwell PlantPAx PIDE（并联独立增益）/ Foxboro I/A（PB + rep/min）。
- ✅ **#7 回归测试强化**：执行 `convertController`/`seriesPidFeasible`/`lambdaTuningAt` + 对全部 P0 修复加源码哨兵。
- ✅ **#9（部分）**：CLAUDE.md 变更日志补齐 v0.8/v0.9/v0.9.1/v0.9.2；根目录 12 份过时审查/ROI 文档移入 `docs/archive/`。

以上均已通过 `node tests/formula-regression.test.js`、内联脚本解析检查、Chromium 实测（中英双语，英文模式零中文残留）验证。

### 仍未做（下一个接手者的有效 backlog）

- **#4 CSV 时间戳解析 + 时间单位选择**（最高剩余 ROI）：`parseCSVNumber()` 仍只接受纯数字，日期时间字符串时间列（PI/IP.21/中控导出常态）整表被过滤。需在 `mappedCSVData()`/`parseCSV()` 前加 `Date.parse` → 相对秒转换，并给数字时间列加 s/min/h 单位选择。这是辨识入口最大剩余短板，因体量较大、涉及 DOM 与列映射，单独作为一次聚焦改动更稳妥。
- **#8 噪声/扰动幅值可配 + OP 活动量 KPI**：`simulate()` 中 `dAmp=0.05`、`noiseAmp=0.002` 仍硬编码；噪声模式缺 OP 总行程/换向次数/σ_OP（阀磨损指标）。加两个输入 + 噪声模式 KPI 行。

### P0 — 正确性 / 现场风险（工作量小，优先做）

1. **下装链路方法不一致（现场抄错参数风险，最高优先）**
   推荐卡与 TXT/MD 摘要跟随 `getRecommendation()`（可能推荐 SIMC），但工程师实际抄表的下游全部固定用 Lambda 参数：
   - `showDCSTable()`（`index.html:4804`：`var Kc=R.lKc,Ti=R.lTi,Td=R.lTd`）
   - 结构换算表（`showRes()` 内 `baseKc=r.lKc`，`index.html:2342`）
   - `calcBumpless()`（`index.html:1893` 用 `r.lKc`）
   - `updateNoiseFilter()`（`index.html:4866` 用 `R.lTd`）
   - `historyCompareHtml()` 用当前推荐值对比历史 Lambda 值（口径混合）
   修法：加一个"下装方法"选择器（推荐/Lambda/SIMC，默认=推荐），驱动以上全部视图。约 0.5 天。

2. **Monte Carlo 最坏恢复时间被低估**
   `buildMonteCarlo()` servo 分支：永不进带的样本 `settling=-1`，随后 `if(settling>worstRec)` 将其静默忽略（`index.html:2029-2035`），发散样本同样只体现在 worstPeak/worstIAE 里。修法：统计"未整定/失稳样本数"，KPI 显示 `n_unsettled/N`，worstRec 显示 `≥horizon`。约 0.5 天。

3. **继电向导 FOPDT/SOPDT 允许 τ=0**
   `runRelayTest()` 仅对 IPDT 强制 τ>0；FOPDT+τ=0+无磁滞时用 1 步人工延迟产生伪极限环，输出无意义的 Ku/Pu。加与 IPDT 相同的拒绝分支。约 0.1 天。

### P1 — 高价值功能缺口

4. **CSV 时间戳解析 + 时间单位选择**
   `parseCSVNumber()` 只接受纯数字，时间列为日期时间字符串（PI/IP.21/中控历史库导出的常态，如 `2026-07-10 08:00:05`）时整表被 `mappedCSVData()` 过滤掉，直接报"点数不足"。修法：时间列检测 `Date.parse` 可解析的字符串 → 转相对秒；数字时间列加 s/min/h 单位选择；分钟量纲数据 + `i_scan`（秒）死时间预算混用时给出警告。约 1 天。

5. **按目标 Ms 反解 λ（鲁棒性导向整定）**
   现有 `checkRobustnessConstraints()` 的 Δλ 建议是量纲粗糙的启发式（`Math.ceil((ms-2.0)*lamRef)`）。工具已有 `computeMs_GM_PM()`，对 λ 做二分（λ∈[τ, 20τ]，Ms 单调递减）即可实现"Ms=1.4/1.6/1.8/2.0 一键设计"。可选扩展：λ–{Ms, IAE} 权衡曲线图。约 1–2 天，化工整定的标准工作流（对标 ExperTune 类商业工具）。

6. **DCS 表补齐方程形式与缺失主流平台**
   现表只做单位换算，未标注各平台默认 PID 方程形式（ISA/串联/并联交互）；缺 Rockwell PlantPAx PIDE（独立增益 Kp、Ki(1/s)、Kd(s)，化工现场大量存在，抄错即 60 倍量级错误）与 Foxboro I/A（PB% + repeats/min）。加"方程形式"列 + 两行新平台（数值用现有 `convertController` 换算）。约 1 天（需厂商手册核对）。

### P2 — 质量与防退化

7. **回归测试真正执行 `calc()`**
   `tests/formula-regression.test.js` 目前是"公式在测试里复写一遍 + 源码正则哨兵"，`calc()` 内部逻辑（死时间预算、λ 预设、SOPDT 排序/swap、usePID 分支选择）改坏时测不出来。修法：Node 里用最小 DOM stub（getElementById 返回 {value} 对象表）执行整段 `<script>` 或抽出的 calc 核心，跑 golden 用例（FOPDT PI/PID、SOPDT PI/PID、IPDT、avg、Ts/τf 预算、λ<τ 拒绝）。约 1 天，无需新依赖。

8. **噪声/扰动幅值可配 + OP 活动量 KPI**
   `simulate()` 中 `dAmp=0.05`、`noiseAmp=0.002` 硬编码；噪声模式缺少现场真正关心的指标——OP 总行程与换向次数（阀磨损），它们是选择 Td/滤波的实际依据。加两个输入 + 噪声模式下 KPI 行（OP travel %/min、reversals/min、σ_OP）。约 0.5–1 天。

### P3 — 文档卫生

9. **CLAUDE.md 变更日志缺 v0.8/v0.9/v0.9.1 行**（表头已是 v0.9.1，表体止于 v0.7）；仓库根目录 10 份 2026-07-08 前的 ROI/审查文档（AUDIT_SUMMARY、DEEP_REVIEW_FINDINGS、EXECUTIVE_SUMMARY_ROI、FUNCTIONALITY_GAPS_TABLE、HIGH_ROI_OPPORTUNITIES、INDUSTRY_GAP_ANALYSIS 等）内容已大面积过时，本文件开头也承认其误导性——建议移入 `docs/archive/`，保留本文件为唯一有效 backlog。约 0.5 天。

### 复审确认不必做 / 维持原判

- Do Not Prioritize 清单（MPC、自适应、ARX/ARMAX、云同步、全厂数据库）维持不变。
- 阀黏滞闭环补偿仿真：维持"先诊断"策略，诊断+量化已够用。
- 增益调度 / SOPDT ωn/ζ 输入：维持 CLAUDE.md"已知不做项"。

## Just Completed in v0.8.0

- Robustness PM now uses unwrapped phase at gain crossover.
- CSV step quality gate now uses percent of PV span (`abs(dPV / pvRange) * 100 >= 1`).
- CSV IPDT auto-classification is more conservative for short/slow data.
- Conservative / Normal / Aggressive tuning profile selector was added.
- Markdown field summary now includes method basis, limitations, field procedure, and rollback plan.
- Minimal formula regression test added at `tests/formula-regression.test.js`.

Verification already run:

- `node tests/formula-regression.test.js`
- inline `<script>` parse check via Node `new Function(...)`
- `git diff --check`
- staged and commit diff sensitive-keyword scan

## Completed in v0.9.0

- Bad Actor Ranking / Loop Triage: current loop plus saved history are ranked by risk class, OP saturation, robustness, CSV fit score, diagnostic class, and CPM/Harris result.
- Real CSV Parser: `parseCSVLine()` / `parseCSVRows()` now support quoted fields, escaped quotes, semicolon/tab delimiter detection, and decimal comma when the delimiter is not comma.
- Expanded Formula Regression Tests: `tests/formula-regression.test.js` now executes extracted parser/scoring/formatting helpers and checks multiple formula golden cases.
- DCS Conversion Precision Guard: `roundTripLossSec()` checks minute-display round-trip loss and warns when displayed precision can alter Ti/Td materially.
- Extreme Time-Axis Engineering Format: simulation, fit, and diagnostic time labels use `formatTime()` for microseconds / milliseconds / seconds / minutes / hours.
- Field Validation Evidence Record: original parameters, applied parameters, validation status, rollback trigger, and notes are stored in history/share state and exported in TXT/Markdown.

## Remaining Work After v0.9.0

(Superseded by the 2026-07-11 review section above.) The six-item v0.9.0 list is fully shipped; the sections below are retained as historical implementation notes and future enhancement context, not as active backlog.

## Historical High-ROI Work Notes

### P1. Bad Actor Ranking / Loop Triage

Status: completed in v0.9.0.

Why it matters: plant engineers usually need to decide which loop to fix first. The app already computes risk signals, diagnostics, saturation, robustness, Harris/CPM, fit quality, and history records, but it does not combine them into a ranked action list.

Smallest useful scope:

- Add a "Bad Actor Ranking" export/view based on saved history plus current diagnostic result.
- Score each loop with transparent weighted factors:
  - sustained oscillation or stiction diagnosis
  - OP saturation percent
  - low CPM/Harris index
  - poor robustness (`Ms > 2`, `GM < 2`, `PM < 30`)
  - dead-time dominant ratio (`tau / T`)
  - weak CSV fit quality or short observation warning
- Output top loops with "why ranked high" and "next action".

Keep out of scope:

- no plant-wide database
- no cloud sync
- no automatic retuning
- no hidden ML ranking

Suggested verification:

- synthetic saved-history entries produce deterministic ranking
- current-loop diagnostic can be included without saved history
- ranking explains every score component in Chinese and English

### P2. Real CSV Parser for Quoted Fields and Locale Numbers

Status: completed in v0.9.0. `cleanCSVData()` still handles BOM/mixed line endings, and parser helpers now handle quoted fields and decimal comma for semicolon/tab files.

Why it matters: DCS/Excel exports often contain quoted timestamps, tag names, comments, or comma decimals. A single bad split can corrupt time/PV/OP columns.

Smallest useful scope:

- Replace ad hoc row splitting with a small dependency-free CSV tokenizer supporting:
  - quoted fields
  - escaped quotes
  - comma, semicolon, tab delimiter auto-detection
  - optional decimal comma only when delimiter is not comma
- Preserve current column mapping UI.

Suggested verification:

- quoted header: `"time, sec",PV,OP`
- semicolon file with decimal commas: `0,0;10,5;40,0`
- mixed empty lines and BOM still parse
- existing simple CSV behavior unchanged

### P3. Expand Formula Regression Tests Beyond Static Sentinels

Status: completed in v0.9.0. Tests now execute extracted helpers and formula golden cases.

Why it matters: the app is a large single-file calculator. The new test catches key source regressions, but it does not execute `calc()`, CSV identification, or controller conversion paths against numerical golden cases.

Smallest useful scope:

- Extract or expose pure calculation helpers in a testable way without changing browser behavior.
- Add golden tests for:
  - FOPDT Lambda PI
  - FOPDT Rivera IMC-PID
  - SOPDT SIMC PID series-to-ISA conversion
  - IPDT Lambda and SIMC PI
  - Series PID feasibility boundary (`Td / Ti <= 0.25`)
  - DCS conversion precision
  - CSV FOPDT/IPDT/SOPDT identification on synthetic data

Keep out of scope:

- no package manager required
- no browser automation unless UI behavior is changed

Suggested verification:

- `node tests/formula-regression.test.js`
- add a second test file only if the first becomes too broad

### P4. DCS Conversion Precision Guard

Status: completed in v0.9.0. `roundTripLossSec()` powers the DCS minute-conversion precision warning.

Why it matters: field engineers may copy rounded values into DCS systems that use minutes, repeats/min, proportional band, or vendor-specific PID structures. Rounding can create avoidable mismatch, especially for small `Ti`/`Td`.

Smallest useful scope:

- In the DCS conversion table, flag values where displayed precision can alter the original by more than 0.1-0.5%.
- Prefer showing an extra precision digit instead of adding a new workflow.
- Add an export note for units: seconds vs minutes, gain vs PB, repeats/min vs integral time.

Suggested verification:

- test a small `Ti` such as `0.35 s`
- test minute-based conversion round-trip
- confirm no warning for ordinary values like `Ti=60 s`

### P5. Chart Axis Engineering Format for Extreme Time Scales

Status: completed in v0.9.0. Time axes now use `formatTime()`.

Why it matters: extreme fast/slow loops can render unreadable labels such as tiny decimals or huge seconds. This is mostly a usability issue, but it affects trust in results during edge-case reviews.

Smallest useful scope:

- Add one formatter for chart axis time labels:
  - microseconds / milliseconds / seconds / minutes / hours
- Apply to main simulation, fit chart, diagnostic chart only where values are time axes.

Suggested verification:

- `T=0.01 s`, `tau=0.001 s`
- `T=10000 s`, `tau=1000 s`
- labels remain readable in Chinese and English

### P6. Field Validation Evidence Record

Status: completed in v0.9.0. Validation evidence now includes original parameters, applied parameters, status, rollback trigger, and notes.

Why it matters: in real plants, "approved for download" usually needs a small-step result, operator acceptance, and rollback values. A compact record improves field discipline without adding a database.

Smallest useful scope:

- Add optional fields for:
  - pre-download Kc/Ti/Td
  - post-download small-step result
  - operator/engineer note
  - rollback trigger observed
- Include these in TXT/MD exports and history.

Suggested verification:

- blank fields do not clutter normal export
- entered validation fields persist in history/share state
- Markdown output remains concise

## Medium ROI / Defer Unless Requested

- ISE/ITAE optimizer: useful for advanced users, but higher complexity and easier to misuse than Lambda/SIMC.
- FFT/system identification: valuable only for users with good-quality data and enough sampling discipline.
- More detailed valve hysteresis compensation: do diagnosis first; compensation without maintenance can hide equipment problems.
- Multi-loop or MIMO decoupling: too large for the current single-file tool unless a user brings a concrete plant case.

## Do Not Prioritize

- Online adaptive tuning / OAT.
- ARX/ARMAX modeling framework.
- MPC/DMC framework.
- Cloud parameter sync.
- Plant-wide database.

Reason: all have high implementation and validation cost. They also change the product from a lightweight engineering calculator into a larger control-performance platform.

## Implementation Notes for the Next Agent

- Main app remains `index.html`; avoid broad rewrites.
- All user-visible strings must be added to both `TX.zh` and `TX.en`.
- Use the existing style: compact functions, no dependencies, browser-openable HTML.
- Keep tests dependency-free unless the user explicitly approves a new toolchain.
- Before changing ranking/diagnostics, inspect:
  - `getRiskRows()`
  - `diagnoseTrend()`
  - `validationRecord()`
  - `saveHist()` / `loadHist()`
  - `buildSummaryMarkdown()`
- Before changing CSV logic, inspect:
  - `cleanCSVData()`
  - `parseCSV()`
  - `fitFOPDT()`
  - `setFitWindowDefaults()`
