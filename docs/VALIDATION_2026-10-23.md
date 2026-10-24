# 独立验证记录 / Independent validation record

日期 / Date: 2026-10-23. 对应阶段 E。使用仓库现有 Node、Playwright 1.56.1 和配套 Chromium，不新增运行时依赖。

## 1. 独立数值参考 / Independent numerical oracles

命令 / Command: `node --test tests/independent-control.test.js`

参考计算未调用应用的频响函数来产生期望值。被测函数从 HTML 提取，参考值由独立的解析式、线性递推和复数运算产生。
The application functions are extracted from HTML; expected values use separate analytic equations, linear recurrences and complex arithmetic, not the application's own frequency-response functions.

| 检查 / Check | 覆盖 / Coverage | 本次结果 / Observed result |
|---|---|---|
| FOPDT Lambda PI 解析裕度 / analytic margins | θ=.02,1,1000 s；λ/θ=.25,1,2,4,10，共15组 / 15 combinations | 全部通过 / all passed |
| Ms 独立峰值 / sensitivity peak | 对无量纲 θω 做 200,000 点独立扫描 / independent dimensionless scan | 最大相对误差 .00005242556，即约 .005243% |
| GM / PM | GM=π(λ+θ)/(2θ)，PM=90°−180θ/[π(λ+θ)] | 全部在测试公差内 / within asserted tolerances |
| 精确采样线性递推 / exact sampled recurrence | T=2 s, θ=2 s, λ=2 s；Ts=.02/2 s，每组200个采样点 / 400 points | PV 与 OP 每点误差≤1e−9（百分数数值）/ per-point agreement |
| 采样近似边界 / sampling approximation | 精确 ZOH 对象与后向矩形 PI，独立求交越频率 / separate discrete transfer functions | Ts=.02 s 时 PM 差 .05739°；Ts=2 s 时差 6.60530° |

解析 Ms/GM/PM 对照仅覆盖所列理想 FOPDT PI 情形。它不是所有 SOPDT/PID、多个交越频率、窄峰、非最小相位对象的完整证明。采样参考仅覆盖整数死时间/采样比、无额外PV滤波与未限幅的PI；不声称已验证任意分数延迟、所有DCS递推式或噪声谱。
The margin oracle is limited to the listed ideal FOPDT PI cases. It is not a universal proof for SOPDT/PID, multiple crossings or narrow peaks. Sampled references use integer delay/sample ratios, no extra measurement filter and unsaturated PI; arbitrary fractional delays, vendor recurrences and noise spectra are not certified.

结论：保留现有近似，但页面和报告明确说明频域近似边界。不得把慢采样时的连续近似裕度称为精确离散稳定性保证。
Decision: retain the existing approximation with explicit on-page/report limits; coarse-sampling continuous margins are not exact discrete stability guarantees.

## 2. 混合辨识覆盖率研究 / Mixed identification study

命令 / Command:

```bash
SEEDOFF=100 node tests/studies/mixed-routine-coverage.js 16
```

独立生成器：`tests/lib/mixed-sim.js`，与应用辨识引擎分开实现；1 s扫描，精确ZOH FOPDT或IPDT、整数延迟、带慢相关输入负荷、漂移和测量噪声。随机序号101–116，对应模拟器种子1707–1812。每个场景16条，共96条合成记录。
The independent simulator uses a 1 s scan, exact ZOH FOPDT/IPDT, integer delay, slowly correlated input load, drift and measurement noise. Sixteen records per scenario, 96 total; sequence indices 101–116 map to simulator seeds 1707–1812.

| 场景 / Scenario | 成功返回 / returned | 错模型 / wrong model | 允许继续使用 / gate allowed | RMS误差 K/T/θ (%) | 区间覆盖 K/T/θ（各16条）/ interval coverage |
|---|---:|---:|---:|---|---|
| S1 AUTO→MAN→AUTO | 16 | 0 | 15 | 10.7 / 13.2 / 2.9 | 16 / 16 / 16 |
| S2 未稳定MAN→AUTO | 16 | 0 | 16 | 12.5 / 12.5 / 3.8 | 16 / 16 / 16 |
| S3 IPDT AUTO→MAN→AUTO | 16 | 0 | 16 | 6.5 / — / 6.7 | 16 / — / 15 |
| S4 一次SP变化+MAN动作 | 16 | 0 | 12 | 17.9 / 22.8 / 7.0 | 15 / 16 / 16 |
| S5 MAN段SP跟踪PV | 16 | 0 | 15 | 10.4 / 12.5 / 2.6 | 16 / 16 / 16 |
| S6 仅MAN | 16 | 0 | 5 | 25.1 / 39.1 / 7.7 | 15 / 15 / 16 |

“成功返回”不等于通过质量门槛；79/96 被允许进入后续复核，17条被门槛拦截。S6参数误差较大，不能只报告选对模型而隐藏精度。上述区间覆盖统计包括该场景全部16条，不能解读为仅通过门槛样本的条件覆盖率。
Returning an estimate is not passing the quality gate. 79/96 were allowed for further review and 17 were blocked. S6 has substantial parameter error. Coverage denominators include all 16 records per scenario, not only gate-allowed records.

每场景16次不足以证明95%现场覆盖率；参数和记录也不是相互完全独立的现场样本。未验证SP因扰动而改变、强回路耦合、坏质量码、压缩历史、负荷变化和模型结构失配的全部组合。不得把这96条都称作“可现场使用”。
Sixteen repeats per scenario cannot establish 95% field coverage. No universal claim is made for disturbance-driven SP, strong coupling, bad quality codes, historian compression, changing load or structural mismatch. These are not 96 plant-ready estimates.

## 3. 证据关联 / Evidence association

新增浏览器回归 `15-evidence-binding.spec.js`，实际执行：

- 应用辨识模型后，辨识评分和图可以进入对应报告；改变模型或换辨识数据后，不再沿用旧证据。
- Evidence is attached to the applied model/source; changing the model or fit object removes stale attribution.
- 趋势诊断默认独立。用户明确勾选属于当前回路/工况后才进入摘要、回路库和优先级排序；更换模型或修改诊断输入后失效。
- Diagnosis requires explicit loop/operating-point association; changing inputs invalidates that association.
- “拟合质量通过”仅允许进入模型/约束复核，不等于现场验证通过。
- A passed fitting gate permits further review, not field acceptance.

## 4. 外部验证仍待完成 / External validation remains pending

- 尚无真实煤气化/IGCC装置的脱敏留出数据，因此没有真实装置参数精度、下装结果、节能或阀门寿命收益证据。
- No held-out real gasification/IGCC data, field download results or demonstrated economic/valve-life benefit.
- 具体厂商控制块仍需适用型号/版本手册及实际组态；通用换算通过不等于全部厂商实现一致。参见 `DCS_VERIFICATION.md`。
- Vendor profiles still require applicable manuals and project configuration; generic algebra is not vendor certification.
- 不依据功能数量宣称达到商业软件90%或96%；应以约定任务集和现场验收计量。
- No unsupported 90%/96% commercial-equivalence claim is made.

阶段E的软件验证及证据边界记录可以提交；真实装置验证、厂家核实保持待验证，不因测试绿色而自动完成。
The software checks and evidence boundaries can be delivered; field and vendor validation remain explicitly open.

## 5. 回归结果 / Regression outcomes

- `npm test`: 25 passed, 0 failed, 0 skipped.
- `CI=1 npm run test:browser`: 15/15 browser specs passed (ordinary page).
- `CI=1 npm run test:browser:offline`: 15/15 browser specs passed (offline page).
- 最后补充的诊断输入变更/语言切换失效路径：普通版与离线版 `15-evidence-binding.spec.js` 均重跑通过。
- The final diagnostic-input/language-change invalidation path was rerun on both pages.
- 重新生成离线包后，手册、12案例资产、离线一致性、独立数值/Smith边界测试通过。
- Regenerated offline assets passed manual/case consistency and the independent numerical/Smith boundary tests.

浏览器回归使用 `PLAYWRIGHT_BROWSERS_PATH=/workspace/.cache/ms-playwright` 的 Playwright Chromium；CI=1 防止缺浏览器时静默跳过。Node的25个顶层测试通常是测试文件级计数，各文件内另含多组断言；15个浏览器spec也各包含多步操作，不应把这些数字当成25/15个真实工厂回路。
Browser suites used Playwright Chromium with CI=1 to prevent a silent skip. Node's 25 top-level results and the 15 browser specs contain many assertions/actions; these counts are not numbers of validated plant loops.
