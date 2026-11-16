# PID 参数整定 / PID Tuning

面向化工与过程工业工程师的单回路 PID 整定工具：从现场数据辨识过程模型，按 Lambda/IMC、SIMC、AMIGO 等方法整定，在考虑 DCS 扫描周期、PV 滤波与阀门特性的闭环仿真中验证鲁棒性，并换算为具体 DCS 控制块的参数，输出一页式报告。

整个工具是一个 HTML 文件（`index.html`），没有依赖、无需安装或服务器；数据只在浏览器内处理，不上传。

*English summary at the end.*

新增工程工作流：数据来源与质量码、导入模板、工作点试验余量、工艺硬约束、条件化前后比较及完整会话归档，见[使用说明](docs/ENGINEERING_WORKFLOWS.md)。合成覆盖研究与现场验证分开，见[研究记录](docs/coverage/README.md)。

## 快速开始

1. 用浏览器（Chrome、Edge、Firefox、Safari 的近期版本）打开 `index.html`。无网络环境请用 `dist/index-offline.html`（去掉统计脚本、禁止一切网络请求，附 SHA-256 校验文件）。
2. 按页面顶部的五个步骤操作：
   - **① 数据与模型**：选模板、手工输入模型，或导入阶跃测试 / 常规运行数据辨识（CSV、TXT、Excel .xlsx，或从 Excel 复制后 Ctrl+V 粘贴）；也可用继电测试。
   - **② 整定**：推荐参数、预警、各整定规则对比（含 Ms/GM/PM）。
   - **③ 验证**：闭环仿真（SP 阶跃 / 负载 / 噪声 / 组合）、Bode、Nyquist、鲁棒性图、Monte Carlo。
   - **④ 下装**：工程建议、原参数对比、现场验证、DCS 控制块参数换算。
   - **⑤ 报告与回路库**：一页式报告（打印只输出报告）、项目文件、回路库、多工况鲁棒整定。
   - “工具箱”中有串级、前馈、Smith 预估、比值/分程/超驰向导和趋势诊断。
3. 卡片可直接链接，例如 `index.html#cascCard`。
4. **使用帮助**：页头“帮助”按钮或直接打开 `help.html`——基本概念、方法选择、完整算例（输入与输出）、数据格式、下装检查与参考文献。

## 主要能力

| 模块 | 内容 |
|---|---|
| 过程模型 | FOPDT、SOPDT、IPDT、平均液位（缓冲罐，含入流阶跃下液位峰值、出流超调与变化率的解析校核） |
| 整定方法 | Lambda/IMC（含 IMC-PID）、SIMC、iSIMC、AMIGO、Tyreus–Luyben；按目标 Ms 反解 λ，“稳健 ↔ 快速”滑块；按整定目标推荐；设定值权重 b 推荐 |
| 辨识 | 以实测 OP/阀位驱动的精确零阶保持拟合，FOPDT/IPDT/SOPDT 模型竞争（AICc）与 95% 置信区间；非稳态基线（漂移、未稳定起点）；趋势图上拖选辨识窗口；**常规运行数据闭环辨识**（两阶段法，SP 为唯一激励，长记录自动按 SP 变化分段，后台线程计算）；**手动/自动段混合记录**（映射控制模式列后，手动段的 OP 动作也作为开环激励，两段分别辨识并按诚实区间合并）；阶跃测试设计助手（单阶跃、双脉冲、PRBS、积分对象单脉冲，均可直接辨识）；辨识窗口之外的模型交叉验证 |
| 仿真与鲁棒性 | 按 DCS 周期离散执行的 PID（后向欧拉微分滤波）、PV 一阶滤波、精确离散化的对象与死时间、反算抗积分饱和、阀门粘滞/速率/流量特性；Ms/GM/PM、Bode、Nyquist、|S|/|T|、增益比 × 死时间比鲁棒性图、Monte Carlo；测量噪声引起的 OP 抖动按离散回路计算并给出 λ/N/τf 建议 |
| 多工况 | 多个负荷工况下求一组鲁棒 PI 或 PID（各工况 Ms、Mt ≤ 目标值，积分增益最大；PID 微分作用于 PV 并滤波，串联形控制块自动满足 Td ≤ Ti/4），给出增益调度表与设定值权重 b |
| DCS | 19 种控制块记录（ISA/串联/并联形式、增益或比例带、分钟/秒/重复每分钟等单位）的双向换算 |
| 交付 | 一页式报告、IndexedDB 回路库、项目 JSON、分享链接、中英文界面、秒/分钟时间输入；现场验证（整定前后数据可粘贴 Excel 区域或导入 CSV/xlsx） |

公式、约束与出处见页面“工程说明与公式”卡片；指南页：`level-control-tuning.html`、`temperature-pid-tuning.html`、`flow-loop-tuning.html`、`cascade-control-guide.html`。

## 数据导入格式

- 列：时间、PV、OP（开环阶跃必需）、SP（闭环与常规运行数据必需）、可选控制模式与阀位反馈；首行可为标题。
- 控制模式列：AUTO/AUT/CAS/RCAS/自动/串级 记为自动，MAN/手动 记为手动，IMAN/LO/O/S/TRK/ROUT 等记为其他（不参与辨识）；常规运行数据辨识默认使用手动段（混合辨识），只想用自动段时把“模式筛选”改为“仅自动”。
- 分隔符：逗号、分号、制表符自动识别；小数逗号与千分位均可。
- 时间：秒数（或按选择的分钟/小时/毫秒单位）、hh:mm:ss、日期时间（2026-09-27 10:00:05、2026/9/27 10:00、2026年9月27日 10时0分5秒、27.09.2026 10:00、AM/PM）；Excel 日期序列号自动识别。
- Excel：`.xlsx` 直接读取（可选工作表）；旧版 `.xls` 请另存为 `.xlsx` 或 CSV。

## 开发与测试

```bash
npm test                      # Node 单元与回归测试（tests/*.test.js，无依赖）
npm run build:offline         # 生成 dist/index-offline.html 及 .sha256（修改 index.html 后必须运行）
npm run test:browser          # 浏览器回归测试（tests/browser，需要 Playwright）
npm run test:browser:offline  # 同上，针对离线版
npm run study:mixed           # 手动/自动混合辨识的覆盖率研究（独立闭环仿真，约 1 分钟；SEEDOFF=100 换一批种子）
```

浏览器测试使用本地或全局安装的 Playwright；没有安装时自动跳过。安装方法（不写入 package.json）：

```bash
npm install --no-save playwright && npx playwright install chromium
```

GitHub Actions（`.github/workflows/test.yml`）在推送和 PR 时运行全部测试。

## 仓库结构

| 路径 | 说明 |
|---|---|
| `index.html` | 工具本身（CSS、HTML 与脚本都在这一个文件中） |
| `dist/` | 离线版与 SHA-256 |
| `*-tuning.html`、`cascade-control-guide.html` | 指南页 |
| `tests/` | Node 测试、`browser/` 浏览器测试、`fixtures/` 测试数据、`lib/` 独立仿真器、`studies/` 覆盖率研究 |
| `tools/build-offline.js` | 离线版构建脚本 |
| `CLAUDE.md` | 开发交接文档（架构、约束、变更日志） |
| `CODE_REVIEW_V1.4.0.md` | v1.4.0 复审（第一性原理、界面、对标差距、分阶段计划）与 v1.5.0/v1.6.0 实施状态 |
| `CODE_REVIEW_V1.1.9_FIRST_PRINCIPLES.md` | 第一性原理复审与实施记录（附录 C–F） |
| `CODE_REVIEW_V1.1.0_EXPERT.md` | 早期专家复审 |
| `docs/archive/` | 已过时的历史文档 |

## 使用须知

计算结果仅供工程参考。整定参数投用前请结合工艺安全要求、联锁与现场验证；本工具不替代安全仪表系统（SIS）或设计审查。

---

## English summary

A single-file, dependency-free PID tuning tool for process-control engineers. Open `index.html` in a browser (or `dist/index-offline.html` on an isolated network). It identifies FOPDT/SOPDT/IPDT models from step tests and from **routine closed-loop operating data** (two-stage method, long records segmented around setpoint changes, computed in a Web Worker), including **mixed MAN/AUTO records** (with a controller-mode column the operator's OP moves in MAN count as open-loop excitation; the MAN and AUTO parts are identified separately and combined by their honest uncertainty), imports CSV/TXT/Excel `.xlsx` files or data pasted from Excel, tunes with Lambda/IMC, SIMC, AMIGO and Tyreus–Luyben rules, verifies the loop in a sampled-data simulation with PV filter and valve model (Ms/GM/PM, Bode, Nyquist, robustness map, Monte Carlo), designs one robust PI or PID (derivative on the PV, Td ≤ Ti/4 for series-form blocks) with a set-point weight for several operating points, recommends a set-point weight for the single loop, estimates the valve chatter caused by measurement noise in the sampled loop, helps design step/doublet/PRBS tests and cross-validates identified models, converts parameters to 19 DCS function-block conventions, and produces a one-page report. The interface is in Chinese and English, with time inputs in seconds or minutes.

Development: `npm test` (Node, no dependencies), `npm run build:offline` after every change to `index.html`, `npm run test:browser` (Playwright, skipped if not installed), `npm run study:mixed` (coverage study of the mixed MAN/AUTO identification). Architecture, constraints and the change log are in `CLAUDE.md`. Results are for engineering reference; verify in the field before use.

## 煤气化与 IGCC 教学案例 / Engineering cases

打开 [`examples/index.html`](examples/index.html)：12 个双语场景，每例含可导入项目、独立合成 CSV、操作/误填说明及预期参数报告。全部为教学数据，不能作为实际工艺参数或下装批准。离线包 `dist/examples/index.html` 包含同样资料。

Open the case book for 12 bilingual scenarios, importable projects, separate synthetic CSV records, procedures, error exercises and expected reports. These are teaching data, not plant settings or download approval. Controller-block evidence and remaining vendor checks are listed in [`docs/DCS_VERIFICATION.md`](docs/DCS_VERIFICATION.md).

```bash
node tools/build-examples.js   # regenerate deterministic teaching assets
npm run build:offline         # package app, help and examples for offline use
```

本轮独立解析、离散递推、96 条合成辨识研究及回归结果见 [`docs/VALIDATION_2026-10-23.md`](docs/VALIDATION_2026-10-23.md)。真实装置留出验证和具体 DCS 版本核实仍待数据与手册。辨识证据只关联实际应用的对应模型；趋势诊断须明确确认属于当前回路后才附入记录。

See that validation record for independent analytic/discrete references, 96 synthetic identification trials and regression outcomes. Real-plant holdout validation and exact DCS-version verification remain open. Fit evidence follows only the corresponding applied model; diagnostic records require explicit loop association.
