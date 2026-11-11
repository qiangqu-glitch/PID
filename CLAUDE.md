# CLAUDE.md — PID 参数整定工具

本文档为 Claude Code 提供项目指导。最后更新：2026-09-28

## 项目概览

单文件纯客户端 Web 应用：`index.html` (~10,700 行)。无依赖、无包管理；浏览器直接打开。唯一的构建步骤是可选的离线版：`npm run build:offline` 由 `tools/build-offline.js` 生成 `dist/index-offline.html`（去统计脚本 + 禁网 CSP）及 `.sha256`，`tests/offline-build.test.js` 校验其与 index.html 同步——**每次修改 index.html 后都要重新生成**。

**工具名称：** PID 参数整定 / PID Tuning  
**版本：** v1.7.2
**最后更新：** 2026-09-28（v1.6.0：`CODE_REVIEW_V1.4.0.md` 阶段 D——多工况鲁棒 PID（精确二次根 + 外层 kp/Td 搜索、串联形 Td ≤ Ti/4）、手动/自动段混合辨识（控制模式列、手动 OP 动作作开环激励、切回自动的自由电平/瞬态与剔除窗口、两段分别辨识按诚实区间合并）；v1.5.0：`CODE_REVIEW_V1.4.0.md` 阶段 A–C——界面止血、离散回路噪声增益、仿真精确离散化与后向欧拉微分滤波、平均液位语义与动态校核、单回路设定值权重 b、稳健↔快速滑块、|S|/|T| 视图、测试设计助手与设计型输入辨识、模型交叉验证、iSIMC 行、现场验证数据导入；v1.4.0：Excel .xlsx/粘贴导入、长记录 SP 事件分段辨识、常规运行数据辨识移入 Web Worker、增益一致性 χ² 检验、多工况鲁棒 PI 的设定值权重 b、仓库内浏览器回归测试与 GitHub Actions CI、旧文档归档与指南页修正；v1.3.0：非稳态基线（NSS）辨识、常规运行数据闭环辨识（两阶段法）、多工况鲁棒整定（多模型 MIGO）；v1.2.1 为分钟制时间输入与拖选辨识窗口；v1.2.0 为 `CODE_REVIEW_V1.1.9_FIRST_PRINCIPLES.md` 第 0–4 阶段，见下方"变更日志"）
**目标可用性：** 面向化工工程师的离线、单回路高频 PID 工作流达到约 85–90%；不与厂级在线监控平台的 OPC、连续自学习和全厂数据库能力等同

---

## 架构概览

所有代码按以下顺序存放在 `index.html` 中：

1. **CSS** (`<style>`) — CSS 变量主题、响应式网格、组件类
2. **HTML 骨架** (`<body>`) — 静态容器；所有动态内容由 JS 注入
3. **单个 `<script>` 块**，包含：
   - `TEMPLATES` — 13 条回路模板数据
   - `TX` — 中英文 i18n 字符串（所有用户可见文本）
   - `t(key)` — i18n 查询函数；`L` 存储当前语言
   - `calc()` — 核心整定计算引擎 → 结果写入全局 `R`
   - `simulate()` — 闭环 PID 仿真（v1.5.0：对象按精确零阶保持离散，与 `idSimulate()` 同式；死时间在延迟线中插值实现（精确）；微分滤波后向欧拉 `dFilt=(Tf·dFilt+Δx)/(Tf+h)`；测量噪声每个控制周期取一次样）
   - `computeMs_GM_PM()` / `loopFreqModel()` — 频域鲁棒性指标（与仿真同一回路模型）
   - `identifyCore()` — CSV 阶跃辨识引擎（纯函数，无 DOM；`fitFOPDT()` 为其 UI 包装，并按测试类型分派到 `identifyRoutine()`）；阶跃在辨识窗口内检测，空白子窗口自动确定，结果带 `fit.win`；v1.3.0 加非稳态基线 NSS（`idNssCols()` 可分离线性项：偏置/漂移/初始瞬态，自相关修正似然比检验，`fit.nss`/`fit.nssBase`）
   - 数据导入（v1.4.0）：`loadDataFile()` 按扩展名分派——`.xlsx` 由 `xlsxRead()` 读取（`zipDirectory()`/`zipText()` 读 ZIP 目录并用浏览器 `DecompressionStream('deflate-raw')` 解压，正则解析 workbook/rels/sharedStrings/styles/工作表；日期格式单元格经 `xlsxSerialOut()` 转本地 ISO 文本，时间/经过时间格式转秒；1904 日期系统；元素前缀剥离），`xlsxSheetText()` 转为制表符文本后进入 `parseCSV(text,'\t')`；多工作表选择 `s_xlsx_sheet`；粘贴：`csvPasteHandler()`（Ctrl+V）与 `openPasteDialog()`（`uiModal` 的 `editText`）；`parseTimeValue(s,delim,unitScale,dmy)` 识别千分位、中文日期、上午/下午与 AM/PM、日/月顺序（`normalizeTimeValues()` 按整列决定），`csvDetectExcelSerial()` 自动把 Excel 序列号列换算为“天”（`CSV_TU_AUTO` 只对当前文件有效），`mappedCSVData()` 报告被丢弃的重复时间戳行数
   - `identifyRoutine()` — 常规运行数据闭环辨识（纯函数）：`rtResample()` 输入前向块/PV 居中块重采样 → `rtStage1()` SP→OP 正则化阶跃响应投影（GCV、预白化）→ 两遍输出误差（第二遍 `idFitModel(o.ar)` 广义最小二乘）→ 逐次 SP 稳态 OP 偏移 + 平静时段 OP 漂移给 Kp 置信区间与自衡/积分判别 → `rtXcorr()` 残差–SP 互相关验证（Bartlett 带）+ 直接法对照；结果 `fit.routine`；无 SP 激励返回 `rt_err_noexc`。v1.4.0：长记录按 SP 事件分段（`fit.routine.seg`、`fit.segBreak`），整段粗网格估计的第一阶段尾系数经 `rtStage1(…, fixTail)` 固定，`idFitModel(o.extra)` 每段一个电平，平静漂移由 `rtQuietRaw()` 在原始记录上统计；增益一致性加权 χ² 检验（`qMv`/`dfMv`）；`o.segment=false` 强制单一均匀网格
   - `rtRun()`/`rtCancel()`/`rtWorkerSource()` — 常规运行数据辨识的 Web Worker（由函数源码 toString 构建，失败回退同步；新请求终止未完成的计算；`fitFOPDT()` 对 routine 异步，结束由 `fitFinish()` 处理，`opts.onDone` 回调）。**`identifyRoutine()` 新增依赖函数时必须加入 `rtWorkerSource()` 列表**（`tests/review-2026-09-27-v140.test.js` 在空全局作用域中运行 Worker 源码校验）
   - 手动/自动段混合辨识（v1.6.0）：`rtModeCode()`（AUTO/AUT/CAS/RCAS/BCAS/自动/串级 → 1，MAN/手动 → 0，IMAN/LO/O/S/TRK/ROUT/PRD 等 → −1；`modeMatches()` 共用）→ `mappedCSVData()` 行的第 6 列 `[5]`、`cols.mode`；`csvTestModeChanged()` 在 routine 下把模式筛选设为“不筛选”（closed 仍为仅自动）。`identifyRoutine()` 见非 1 的行即走混合路径：SP 变化只在自动段计数；手动 OP 动作（`manMv`）为开环激励；`rtResample(…, mdCol)` 给 `md`（块内模式变化为 −2），`rtModeRuns()` 给模式段（`prev`/`restart`）；`rtStage1(…, rid)` 只用自动点、FIR 不跨段、每段一电平；第二阶段输入 `uIn` = 手动段实测 OP（切到手动时保持与实测 OP 的差值）/ 自动段 SP 驱动 OP（每段从 0 起）；切回自动（及“其他模式”后重启）给自由电平阶跃 + 初始瞬态（`idFitModel(o.icAt)`，从剔除窗口末端起算）+ 剔除 max(3·t63, 4·t63)；积分对象重启另给斜坡；按模式新息方差加权；再把手动段、自动段分别辨识（`partOpts()` 剔除无支撑/共线列，独立初值含按 63% 时间给出的 `seedsX`），各自诚实区间（自动：GLS 与平静时 OP 漂移界取大 × Student-t `tInfl()`；手动：GLS、残差漂移、自动段漂移按 √(Lo/Ls) 换算、手动平静段 PV 漂移取大，经增益换算者取自洽上界 `selfCons()` = b/(1−b)），逆方差合并，χ²（1%）不一致按 Birge 比放宽，`idFitModel(o.evalOnly)` 在合并参数处重算；`fitCI95(…, masks)`/`fitCI95Core()` 从同一雅可比给出子集区间（Gram-Schmidt 剔除共线冗余列）；结果 `fit.routine.mixed`（`parts` 两段与合并值、`kManW`、`nSw` 等）；趋势图顶部橙条 = 手动段；覆盖率研究 `tests/studies/mixed-routine-coverage.js`（`npm run study:mixed`）
   - 多工况鲁棒 PID（v1.6.0）：`mmRobustPID(models, loop, M, N, serCap)` 与 `mmFreqGridD()`（到 200/t_min）、`mmDerivFR()`、`mmFirstRoot()`（二次约束的第一个正根）、`mmKpHiD()`（PD 可达上限）、`mmKiMaxD()`（精确最大 ki）、`mmPeakD()`；`mmSpPeakD()`/`mmSpWeight(…, Td, N)` 给 PID 的设定值权重；`mmCtrl()` 读 `s_mm_ctrl`（PI/PID）；`MM_LAST.pid`/`MM_LAST.robPI`（对比用鲁棒 PI）
   - `mmRobustPI()` + `renderMultiModel()/runRobustDesign()` — 多工况鲁棒 PI：各工况 Ms、Mt ≤ M 下最大化 ki（`mmPeak()` 频域、连续路径保证稳定），`mmRobj()` 构造与 `computeMs_GM_PM()`/`simulate()` 一致的模型对象；卡片 `multiModelCard`（步骤 2 与 5）；v1.4.0 设定值权重 `mmSpWeight()`/`mmSpPeak()`（所有工况 Msp ≤ 1.01 的最大 b）、`mmSpSeries()` 各工况 SP 阶跃（b 与 b = 1）、`mmPlot()`/`mmShownSpan()` 两张图（`mmCv` 负载、`mmSpCv` 设定值）
   - `TIME_FIELDS` + `pf()`/`setTimeField()` — 时间输入单位层：登记在册的字段经 `pf()` 读出时一律换算为秒（Ki 类为每秒），程序写入必须用 `setTimeField()`；分钟模式下程序写入的值在 `dataset` 中保留精确秒值
   - `drawCsvTrend()` + `TREND` — CSV 全段趋势图与拖选辨识窗口（Shift 拖动为排除区间，双击恢复整段，边界对齐采样点）
   - `DCS_PROFILES` + `dcsFromIsa()/dcsToIsa()` — 数据驱动的 DCS 控制块换算（下装表与原参数输入共用）
   - `setStep()/showStepForCard()` — 五步工作流（卡片以 `data-step` 声明所属步骤）
   - `buildReport()` — 一页式报告（打印时只输出报告）
   - `startMonteCarlo()` — Web Worker 跑 Monte Carlo（同源函数 toString 构建，失败回退同步）
   - `buildDoc()` — 文档渲染为 HTML 字符串
   - v1.5.0 新增：`noiseOpGain()/opNoiseChatter()` 噪声→OP 增益（离散 PID + PV 滤波 + S，θ ∈ (0, π]，典型峰峰值 4·G_rms·带宽/√12），`suggestQuietDesignParam()/suggestQuietN()/suggestQuietTf()` 三种措施二分；`spWeightSingle()/spwCurrent()/renderSpw()/spwApply()` 单回路设定值权重；`msSliderInput()/syncMsSlider()` 稳健↔快速滑块（每帧一次 `solveTargetMs()`）；`sensData()/drawSens()` |S|/|T| 视图（`BODE_VIEW='sens'`）；`avgLevelResponse()/renderAvgCard()/drawAvg()` 平均液位解析校核；`testDesign()/renderTestDesign()/tdFillFromModel()` 测试设计助手；`validateModel()/runCrossValidation()/xvAuto()` 交叉验证；`parseEvidenceSeries()`（借用 CSV 解析器）/`valImport()/valImportFile()` 现场验证数据导入；`fmtCiPct()`；`fmt()` 改为 4 位有效数字
   - `identifyCore()` v1.5.0：`detectSustainedStep(values,w,firstFrac)` 开环时取第一个达到最大分数 40% 的 OP 动作；**设计型输入**（第一次动作后 OP 偏离该电平 > 50%：脉冲、双脉冲、PRBS）以首次动作幅度为 dOP、网格最小二乘给增益与 T/τ 初值（`gSeed`），激励大小 `excAmp` 取模型受迫响应幅度、不要求末端稳态、不做逆响应检查，积分对象依据净液位变化或 T > 3×窗口；阶跃 CI 把 PV 偏置作为自由参数
   - 辅助函数：回路库（IndexedDB + 内存缓存，`readHist()/writeHist()` 同步接口）、项目 JSON 导入导出、串级向导、前馈分析器

---

## i18n 规范（必须遵守）

- **所有用户可见文本必须在 `TX.zh` 和 `TX.en` 中**——禁止在 TX 外硬编码字符串
- **英文模式 `L='en'`：必须零中文字符**（检查 `'一'–'鿿'` 范围）
- **新增文本时：同时添加 `zh` 和 `en` 键**（不要一个一个添加）
- **动态渲染（如 `buildDoc()`）：分别维护 `if(L==='zh')...else...` 两个分支**

**验证方法：** 浏览器 DevTools 搜索 `"[一-鿿]"` 检查英文模式中是否残留中文。

---

## 关键全局变量

| 变量 | 类型 | 用途 |
|-----|------|------|
| `R` | Object | 最后一次计算结果（Kc, Ti, Td, Kp, T, τ, etc.）；被警告、图表、指标共享 |
| `SD` | {l:Array, s:Array} | 最后一次仿真数据 `{l: lambdaRun, s: simcRun}`；每个元素 `{t, sp, pv, op}` |
| `FIT` | Object | 最后一次 CSV 识别结果 (Kp, T, τ, R², RMSE, DW) |
| `L` | 'zh'\|'en' | 当前语言；切换时调用 `applyL()` 重渲染 |
| `TEST_MODE` | 'sp'\|'load'\|'noise' | 仿真类型：阶跃/负载扰动/噪声 |
| `MC_SPAN` | Number | Monte Carlo 扰动范围 (0–0.8)，用户可调 |
| `BODE_L` | Object | Bode 数据（Lambda）；`BODE_S` 为 SIMC |
| `CUR_STEP` | '1'…'5'\|'tools'\|'all' | 当前工作流步骤；`setStep()` 切换，localStorage 记忆 |
| `DCS_PROFILES` | Array | 控制块记录：form(isa/ser/par)、gain(k/pb)、iu/du 单位、lab 参数名、filt、sim 默认、verify 标志 |
| `AS_FOUND` | Object | 原参数（按所选控制块单位输入、无符号增益 + 作用方向）换算后的 ISA 值与对比指标 |
| `HIST_CACHE`/`HIST_BACKEND` | Array/'idb'\|'ls' | 回路库内存缓存与持久化后端（IndexedDB 优先，localStorage 备用） |
| `MC_REQ`/`MC_WORKER` | Number/Worker | Monte Carlo 请求序号（丢弃过期结果）与后台线程 |
| `TIME_UNIT`/`TIME_FIELDS` | 's'\|'min' / Object | 时间输入单位与需换算的字段表（'t' 时间、'r' 速率）；Ts、τf 不在表中（始终为秒） |
| `TREND` | Object | CSV 趋势图状态：拖选模式（辨识窗口/排除区间）、拖动中的区间、坐标几何 |
| `MM_EXTRA`/`MM_OFF`/`MM_LAST` | Array/Object/Object | 手工添加的工况模型（随项目 JSON/分享链接保存）、被取消勾选的模型键、最近一次多工况鲁棒整定结果（语言/单位切换时重渲染；`bw` 设定值权重，`series`/`spSeries` 图数据缓存；v1.6.0 `pid` 标志与 `robPI` 对比结果）|
| `XLSX_BOOK`/`CSV_TIME_NOTE`/`CSV_TU_AUTO` | Object/String/Boolean | 已打开的 Excel 工作簿（切换工作表用）、采样间隔提示后附的说明键、时间单位是否由 Excel 序列号检测自动设定（换文件时复位）|
| `RT_REQ`/`RT_WORKER`/`RT_PENDING` | Number/Worker/Object | 常规运行数据辨识请求序号、后台线程、进行中的请求（新请求终止旧的）|
| `SPW_CACHE` | Object | 单回路设定值权重结果缓存（按模型签名与参数；方法名与语言每次取新）|
| `MS_SLIDE_V`/`MS_SLIDE_RAF`/`MS_SLIDING`/`MS_LAST_TARGET` | — | 滑块待求目标、帧回调、拖动中标志（拖动时不回写滑块）、松开后显示“目标/实际可达”用的目标值 |
| `SENS_LAST`/`XV_LAST`/`TARGET_MS_NOTE`/`VAL_IMPORT_INFO`/`VAL_IMPORT_TO` | Object/String | |S|/|T| 峰值、最近一次交叉验证、目标 Ms 提示与导入提示（语言切换时重渲染）、导入目标（before/after）|

---

## 计算路径与关键约束

### FOPDT/SOPDT 对象 (`obj==='fopdt'||'sopdt'`)
- **公式**: G(s) = Kp·e^(-τs) / (Ts+1)
- **Lambda 法（PI，默认）**: Kc = T/[Kp·(λ+τ)]，Ti = T，Td = 0
- **FOPDT + usePID=yes（v0.5）**: Lambda 列改用 Rivera et al.(1986) IMC-PID（1 阶 Padé）：Kc = (2T+τ)/[Kp·(2λ+τ)]，Ti = T+τ/2，Td = Tτ/(2T+τ)；SIMC 无 FOPDT 标准 Td，保持 PI
- **SIMC 法**: Kc = (1/Kp)·T/(τc+τ)，Ti = min{T, 4(τc+τ)}；τc 模式 `s_stc_mode`：auto（τc=τ，含死时间预算，Skogestad 推荐）/ 2tau / custom（`simcTauC()`）
- **约束**: **λ ≥ τ（严格强制）**；违反时 `calc()` 提前返回并显示错误。λ ≥ τ 是鲁棒性下限而非稳定条件：FOPDT Lambda-PI 开环 L=e^{-τs}/((λ+τ)s)，Ms 只取决于 λ/τ（λ=τ/2τ/3τ → 1.59/1.35/1.25）
- **死时间预算（v0.5/v1.2.0）**: `i_scan` 输入 DCS 控制周期 Ts（默认 1s），`calc()` 入口 tau_raw += Ts/2 + τf 用于**整定公式**；`R.tauProc` 保存纯过程死时间，**仿真**按 Ts 离散执行 PID（零阶保持）+ 真实一阶 PV 滤波，**Ms/GM/PM（v1.7.2 起）**：Ts>0 时用**精确采样数据回路**——连续对象（死时间、PV 滤波）经零阶保持的脉冲传递函数 `sampledPlantResp()`（修正 z 变换，分数死时间）× 实际执行的离散 PID `sampledControllerResp()`，由 `loopResp()` 统一提供给 `computeMs_GM_PM()`、Bode/Nyquist、`sensData()`、`noiseOpGain()`，频率上限为 π/Ts（`loopNyquist()`）；Ts=0 或 tauProc 未知时仍用连续模型（死时间+滤波滞后，`loopFreqModel()`）。旧近似“连续 PID + τ+Ts/2”对带微分的 PID 在 Ts/τ ≥ 0.25 时偏乐观 3–64%（`tests/studies/audit-2026-11/`）；`spWeightSingle()` 与多工况设计仍用连续模型（`runRobustDesign()` 迭代修正目标 M 使最差采样 Ms = M）；tauProc 缺失（旧记录）时回退为预算 τ
- **SOPDT 特殊处理**:
  - PI 模式：Skogestad 半规则 T_eff = T1 + T2/2，τ_eff = τ + T2/2，按 FOPDT PI 公式
  - **PID 模式（v0.5 重写为标准 SIMC）**：不做半规则，直接在原模型上取串联形 Kc' = (1/Kp)·T1/(τc+τ_raw)，Ti' = min{T1, 4(τc+τ_raw)}，Td' = T2，再转 ISA：Kc = Kc'(1+Td'/Ti')，Ti = Ti'+Td'，Td = Ti'Td'/(Ti'+Td')。Lambda 侧同式以 λ 代 τc。λ 约束此时对 tau_raw 检查（`tauChk`）
  - ⚠️ **当 T2 > T1（严重非对称）时查看 SOPDT 极点比警告**
- **频域指标（Ms/GM/PM）**：使用真实 SOPDT 极点（T1_raw, T2_raw）+ tau_raw（v0.3 修正，之前错误使用 tau_eff）

### IPDT 对象 (`obj==='ipdt'`)
- **公式**: G(s) = Ki·e^(-τs) / s，其中 Ki = (%PV/s) / (%OP)，单位：**s^{-1}**
- **Lambda 法**: Kc = (2λ+τ)/[Ki·(λ+τ)²]，Ti = 2λ+τ，Td = 0（默认 PI）
  - 启用 PID（v1.2.0 更正）：**IMC-PID（Chien & Fruehauf 1990，一阶 Padé）Kc=(2λ+τ)/[Ki(λ+τ/2)²]，Ti=2λ+τ，Td=(λτ+τ²/4)/(2λ+τ)**——同 λ 下 Ms 不变、负载 IAE 约 −23%。此前"PI 增益 + Td=λτ/(2λ+τ)"标注为 Rivera 1986 系错误出处
  - **档位（v1.2.0）**：IPDT 取 λ=2τ/3τ/4τ（Ms 1.95/1.61/1.46）；λ=τ（Ms 3.29）在 IPDT 下禁用，旧 '1tau' 自动映射到 2τ；`applyProfile` 按对象区分
- **SIMC 法**: Kc = 1/[Ki·(τc+τ)]，Ti = 4(τc+τ)，**Td = 0（SIMC 对 IPDT 无标准 Td，始终 PI）**
- **约束**:
  - **λ ≥ τ（强制）**；违反时提前返回
  - **Ki ≠ 0**（严格）；Ki < 0 拒绝（已实现）
  - IPDT PID 的 Td_theory 若 > 0.25·Ti，显示 Series PID 无实数解警告（已实现）

### Averaging Level 对象 (`obj==='avg'`)
- **公式**（Shinskey/Bialkowski）: Kc = sign(Ki)·dOP_max/dPV_max，Ti = 4·dPV_max/(|Ki|·dOP_max)
- **目的**: 缓冲罐液位平稳，不用于紧密控制
- **特点**: 无 PID 闭环仿真、无鲁棒性指标；v1.5.0 起有入流阶跃的解析动态校核（`avgCard`）
- **输入语义（v1.5.0 更正）**: 公式中的 ΔOP_max 是**最大预期入流扰动 d_max**（出流最终必须等于入流变化，整定只决定变化多快），不是“允许 OP 变化”；入流阶跃 d：液位 L(t) = |Ki|·d·t·e^{−ωn t}，峰值 0.736·d/|Kc|（d = d_max 时 0.736·ΔPV_max），出流超调 13.5%，出流最大变化率 |Kc|·|Ki|·d，ωn = |Kc|·|Ki|/2；`avgCard`（步骤 2、3）显示这些值与曲线，报告有对应小节
- **Ki 符号约定（v1.2.0 更正）**: Ki 带符号、接受负值。最常见组态是调**出口阀**（开大 → 液位降，Ki<0，控制器正作用），方向由 sign(Ki) 推出；此前拒绝 Ki<0 是把控制器方向与过程增益符号混为一谈

### CSV 辨识：非稳态基线（NSS，v1.3.0）
- 模型：PV = pv0 + Kp·x(t) + b + d·s + c1·e^{−(t−t0)/T1} (+ c2·e^{−(t−t0)/T2})，线性项在代价函数内闭式求解（`idFitModel(o.nss)`）；积分对象只有漂移项
- 自动选择：似然比 n·ln(SSE0/SSE1)·(1−ρ)/(1+ρ) > χ²(Δk; 0.999)，且基线变化 ≥ 3% 受迫响应；需 ≥ 8 个阶跃前样本；先用阶跃前二次去趋势残差的 ρ 做线性筛选（省时）
- NSS 选中时 ΔPV、稳态、信噪比、逆响应检查与噪声建议均用扣除基线后的 PV（`dPVe/preSdE/...`）；置信区间把偏置/NSS 系数作为自由参数（`fitCI95(…, nReport)`），只报告过程参数
- 性质（`tests/review-2026-09-26-v130.test.js`）：有色噪声上 NSS 不会使 Kp/τ 变差；AR(0.95) 噪声上 7 个记录中最多触发 1 次

### 常规运行数据闭环辨识（`s_csv_test='routine'`，v1.3.0）
- 必须有 SP 变化（外部激励）：否则直接法趋向 −1/C，返回 `rt_err_noexc`
- 两阶段法：`rtStage1()` 的阶跃响应系数 S_i 用二阶差分惩罚（GCV 选 λ）并预白化；`û` 只含 SP 驱动部分（不含常数/趋势）；第二阶段用 û 拟合，AR 噪声模型（Levinson–Durbin + AIC，≤6 阶）
- 置信区间 = max(GLS 线性化区间, 平静时段 OP 漂移给出的 Kp 区间)；T 同步放宽（闭环数据中 K 与 T 强相关）；τ 下限为半个网格步长；区间 > ±60% 禁止一键应用
- 自衡/积分判别：稳态 OP 偏移的 z 值 |z|>3 → 排除 IPDT；|z|<2 且一阶 T > 闭环记忆长度 → IPDT
- 写入主计算器：`dOP` = SP 驱动 OP 峰峰值（等效 ΔOP），`dPV = K·dOP/opRange·pvRange`，只用于传递 Kp
- 长记录分段（v1.4.0）：均匀步长 > 1.5×细步长（Lmem/120）且最小片段覆盖 < 70% 时启用；片段 = 变化前 max(1.2·Ls, Lmem/2)、最后一次变化后 1.1·max(Lmem, 2·Ls)，再按 3000 步预算注水式延长尾段；接缝权重 0、SP 与 PV 同步平移使 SP 连续、OP 按边界均值平移；第一阶段尾系数（稳态 SP→OP 增益）由整段粗网格估计后固定——增益精度来自长平台；结果行、`fitPv`、`stepT`、`perMove.t` 均为原始时间与电平
- 增益一致性（v1.4.0）：Q = Σ(ΔU_i − ΔSP_i·invK)²/σ_d² ~ χ²(n−1)，> 99% 分位时区间按 √(Q/df) 放宽并提示 `rt_note_moves_disagree`（取代 v1.3.0 的“无加权离散度 > 2.6×”规则，后者 3 次变化时常被噪声触发）

### 多工况鲁棒整定（v1.3.0）
- max ki = Kc/Ti，s.t. 所有选中工况 max(|S|,|T|) ≤ M（默认 1.4）；kp 对数网格 + 黄金分割，ki 从小增益几何步进再二分（连续路径 ⇒ Ms 有界即稳定）
- 所有工况共用计算器的 Ts、τf、N；各工况必须同号增益（否则 `mm_err_sign`）
- 输出：鲁棒 PI（ISA 与所选控制块单位）、各工况 Ms/GM/PM、单独最优参数（增益调度表）、ki 比值（负载 IE 放大倍数，>2 建议增益调度）、当前推荐参数在各工况的 Ms、各工况负载阶跃响应图；可一键载入"原参数对比"
- 设定值权重 b（v1.4.0）：G_yr = T·(b·kp·s + ki)/(kp·s + ki)，|G_yr| 随 b 单调 ⇒ 二分求所有工况 Msp ≤ 1.01 的最大 b（向下取两位小数）；b = 0 仍超限时给 b = 0 与放大量；组态建议：权重参数 / P 作用于偏差 + SP 超前 b·Ti 滞后 Ti（对 PI 线性等价）/ b ≤ 0.1 用 P 作用于测量值；“把 b 设为仿真 β”按钮；报告写入 b 与 Msp

### λ < τ 约束的执行位置
- **`lmChg()` 函数**: 读取 τ（IPDT 从 `i_iptau`，其他从 `i_tau`）；若输入 λ < τ，立即设置 `i_lam = τ`
- **`calc()` 开始**: 若最终 λ < τ，显示 `err_lam_lt_tau` 并返回（计算中断）

---

## v0.3 修复记录（2026-06-12）

以下 9 项修复均已落地（对应专家审查报告）：

| # | 描述 | 状态 | 影响 |
|---|------|------|------|
| 1 | SOPDT 频域 tau 传错（Bug）| ✅ 已修复 | Ms/GM/PM 对 SOPDT 现在用真实 tau_raw |
| 2 | 延迟缓冲区差一个步长（Bug）| ✅ 已修复 | 仿真延迟精度提升，快速回路受益 |
| 3 | SOPDT PID Kc 公式非标准（Bug）| ✅ 已修复 | 基于 T1 而非 T_eff，符合 Skogestad SOPDT PID |
| 4 | 前馈 τd vs τp 阈值修正 | ✅ 已完成 | ±5%/±15% 双阈值，工程决策更准确 |
| 5 | 串级分离 4 级分级警告 | ✅ 已完成 | ≥3/≥2.5/≥2/<2 渐进提示 |
| 6 | 文档 Ms≈1.4 补充 τ/T 依赖说明 | ✅ 已完成 | 防止工程师误用固定阈值判断 |
| 7 | IPDT Lambda PID（Td = λτ/(2λ+τ)）| ✅ 已完成 | 快速积分回路可选 Rivera 1986 导数 |
| 8 | Monte Carlo 下界动态化 | ✅ 已完成 | tMin = max(0.001, 0.05×时间尺度) |
| 9 | kpinote Ms 指标说明加 τ/T 注释 | ✅ 已完成 | 用户界面直接可见 |

---

## v0.4 修复记录（2026-06-12）

H1（IPDT Ki 量级警告，v0.5 修正其死代码 bug）、H2（CSV Smith+网格精化 `refineFOPDT_LS`）、H3（SOPDT T2>T1 PI 模式警告）、M1（CSV→IPDT 自动填 Ki/τ）、M2（负载扰动幅值显示）、M3（GM/PM ∞ 显示）均已落地。

---

## v0.5 修复记录（2026-07-04，第二轮专家审查 14 项）

| # | 描述 | 类型 | 关键点 |
|---|------|------|--------|
| 1 | IPDT Ki 量级警告死代码（`r.Ki` 未定义）| 🔴 Bug | `showWarnings()` 改用 `r.Kp`（IPDT 时即 Ki） |
| 2 | Settling 判据 ±2% 全量程 → ±2%×ΔSP | 🔴 Bug | `computeTimeMetrics()` + `buildMonteCarlo()` 的 `servoBand` |
| 3 | AMIGO 行公式错误（PI 标签配 PID Kc、Ti 漏分母）| 🔴 Bug | 改为完整 AMIGO PID：Ti=τ(0.4τ+0.8T)/(τ+0.1T)，Td=0.5τT/(0.3τ+T) |
| 4 | 串级外环有效滞后漏加内环 τ | 🟠 修正 | `tauClosedInner=iLam+ciTau`；分离比改用 (λ+τ) 响应时间 |
| 5 | SOPDT PID 对齐标准 SIMC（消除 T2 双重计入）| 🟠 修正 | 串联形 Td'=T2 + series→ISA 转换，死时间用 tau_raw |
| 6 | DCS 控制周期 Ts 死时间预算 | 🟠 新增 | `i_scan` 输入，τ += Ts/2，默认 1s |
| 7 | 继电磁滞修正 + IPDT 继电模型 | 🟡 改进 | Ku=4d/(π√(a²−ε²))，ε=h/2；`s_relay_obj` 选择 FOPDT/IPDT |
| 8 | 鲁棒性警告对齐推荐方法 | 🟡 改进 | `checkRobustnessConstraints` 按 `getRecommendation().key` 选 l/s 指标 |
| 9 | FOPDT usePID 提供 Rivera IMC-PID | 🟡 新增 | Kc=(2T+τ)/(Kp(2λ+τ))，Ti=T+τ/2，Td=Tτ/(2T+τ)；SIMC 保持 PI |
| 10 | Smith Predictor 主控 PI 参数输出 | 🟢 新增 | τ/T>1 details 块给出 λ'=T/2 与 λ'=T 两档 Kc/Ti |
| 11 | 饱和检查复用 satPct 并查双方法 | 🟢 修正 | 移除 `checkSaturation`+setTimeout，直接 max(SD.l, SD.s).satPct |
| 12 | Bumpless 公式修正 | 🟢 修正 | I₀ = OP − Kc·e（不再除 Kc）；越界判据改 0–100% |
| 13 | GM/PM=∞ 显示"∞ 稳定/∞ stable" | 🟢 收尾 | `kpi_inf` i18n 键 |
| 14 | Averaging Level Ki 量级示例 | 🟢 收尾 | `w_avg_ki_ex` i18n 键 |

---

## v0.6 修复记录（2026-07-05，外部模型建议核实 + 11 项）

外部模型 6 项疑点核实：F1 部分属实（T1/T2 排序，已修）、F2/F5 过时（v0.4/v0.5 已修）、F3 已解决、F4/F6 不成立。落地 11 项：

| # | 描述 | 关键点 |
|---|------|--------|
| 1 | SOPDT T1/T2 自动排序 | `calc()` 入口 swap + `w_sopdt_swapped` 提示（半规则与 Td'=T2 均要求 T1≥T2） |
| 2 | CSV SOPDT 自动辨识 | `fitSOPDT_LS`（NM 多起点、增益由 ΔPV 固定）；触发条件 = DW 异常；采纳 = SSE 改善≥20%；`fillSOPDTFromFit` 一键填入。验证：真值 40/15/8 → 39.8/15.2/7.96 |
| 3 | IPDT 辨识精化 | τ 改斜率线截距法（`tailReg.intercept`）；`lsFitIPDT` 二参数 NM 精化 |
| 4 | 辨识 95% CI → MC 联动 | `fitCI95`（数值 Jacobian + σ²(JᵀJ)⁻¹ Gauss-Jordan 求逆）；`FIT.mcSuggest`→`applyMcSuggest()` 写 `i_mc_pct`（5–50%） |
| 5 | Stiction 量化 | OP 峰峰值（5/95 分位）≈ 死区宽度 + PV 方波度（>60% 强提示）；`diag_stiction_quant` |
| 6 | 串级双环闭环仿真 | `simulateCascade`/`drawCascSim`：外环 PI 输出=内环 SP，双死时间+抗积分饱和，超调/ST KPI + 发散警告 |
| 7 | 抗积分饱和 Tt 建议 | 下装卡片：Tt≈√(Ti·Td)（PID）或 Ti/3（PI）+ 余量提示（`aw_tt`） |
| 8 | PV 滤波 τf 入死时间预算 | `i_pvfilt` 输入；τ += Ts/2 + τf；`w_scan_note` 更新 |
| 9 | 继电测试 SOPDT | `s_relay_obj` 三选项 + `i_relay_T2` + 二阶仿真分支 |
| 10 | Nyquist 图 | `toggleBodeView`/`drawNyquist`：L(jω) 轨迹 + (−1,0) + 双方法 1/Ms 圆 |
| 11 | 模板 τ 与 Ts 说明协调 | `tmplNote` 注明模板 τ 为纯过程死时间 |

---

## v0.7 修复记录（2026-07-06，清空 v0.6 backlog 三项）

| # | 描述 | 关键点 |
|---|------|--------|
| 1 | CPM/Harris 最小方差性能指数 | `levinsonDurbin()`（Yule-Walker AR 拟合）+ `harrisIndexCPM()`（ψ 权重、σ²_mv/σ²_actual）；接入"在线趋势诊断"，需用户填回路死时间 τ（可选，n≥50 才计算）；独立 node 脚本用 3 组合成数据验证（白噪声 η≈0.99、AR(1)φ=0.9 η≈0.41、φ=0.5 η≈0.98，符合理论预期） |
| 2 | Smith Predictor 设计与仿真 | 新卡片：主控 Kc=T/(Kp·λ')、Ti=T（无滞后模型设计）；`simulateSmithPredictor()` 双缓冲区（实际对象延迟 + 内模延迟），反馈 = PV_测量 + (内模无滞后−内模延迟)；支持 Kp/T/τ 独立失配 %，与传统 Lambda PI（直接反馈延迟 PV）同图对比；失配合计 ≥30% 时警告 |
| 3 | 特殊控制结构向导 | **比值**：K=R·(从动量程/受控量程)，SP2=K·PV1+Bias；**分程**：默认两阀均不反向时顺序交接（A:0→100%，B:0→100%，分割点 A=100%/B=0% 无重叠），两阀可独立设正反向以复现冷/热夹套等经典配置（曾发现并修正：早期版本 B 阀方向公式与 A 相反，导致分割点两阀同时 100% 开启的典型现场事故模式）；**超驰**：低选/高选配置说明 + 抗积分饱和（tracking/external-reset）要点，明确不替代 SIS |

### 已知不做项

| 项目 | 原因 |
|------|------|
| **增益调度的在线实现** | v1.3.0 已给出多工况鲁棒单组参数与各工况调度表；DCS 中按负荷/阀位切换参数的逻辑由用户组态，工具不生成组态 |
| **MPC 参数计算** | 完全不同的控制框架，需独立模块 |
| **SOPDT 从 ω_n/ζ 输入** | 实际工程师多用 T1/T2 形式，ROI 低 |

---

## v1.1.0 修复记录（2026-07-30，外部专家评审 P0/P1/P2/P3 分级修复）

由一次系统性的双角色（化工自控工程师 + 代码审查员）拉网审查驱动，覆盖算法正确性、界面一致性、工程现实性三个维度。所有条目均在 Node 环境下用提取函数 + 独立数值复算验证（非仅代码走查）。

| # | 描述 | 类型 | 关键点 |
|---|------|------|--------|
| 1 | 反算式抗积分饱和 | 🔴 P0 | `simulate()` 的 clamping/条件积分改为 back-calculation（Tt≈√(Ti·Td) 或 Ti/3，与下装卡片建议的 Tt 一致）；饱和场景下整定时间从明显偏长恢复到接近理论值 |
| 2 | 仿真时间网格与慢回路性能 | 🔴 P0 | `dt` 上限从固定 0.1s 改为 `horizon/3000`（按回路时间尺度自适应）；同步修正继电测试的相同问题；慢回路（如 T=3600s）单次 `calc()` 耗时从秒级降到数十毫秒级 |
| 3 | 并联结构红线检查与单位格式化 | 🔴 P0 | `getRedlineRows()`/`fmtTi()` 增加 Parallel 结构分支（Ki/Kd 是速率增益非时间常数，不能套用 Ti/Td 阈值或做分钟/rep-min 换算） |
| 4 | 结构转换表跟随推荐方法 | 🔴 P0 | `showRes()` 的 ISA/Series/Parallel 对比表改用 `getRecommendation()` 选中的方法（此前恒为 Lambda 列，与页面推荐方法脱节） |
| 5 | 单位选择器全局生效 | 🔴 P0 | 主结果表与"工程建议"卡片改用 `fmtTi/fmtTd`（此前仅 DCS 换算表跟随"工程单位显示"选择器） |
| 6 | Ms/GM/PM 缓存键遗漏微分滤波 N | 🔴 P0 | `computeMs_GM_PM` 缓存键加入 `dN`，避免改动 N 后仍返回过期指标 |
| 7 | IPDT Td 说明与 SOPDT 半规则提示随开关变化 | 🟠 P0 | 说明文案按 `usePID`/`dMode` 分支，移除与 `showWarnings()` 重复且未按结构判断的 Series-无解检查 |
| 8 | PV 测量噪声带与 Kc 可实现性预警 | 🔴 P0 | 新增 `i_pvnoise` 输入 + Kc·噪声带 估算 OP 抖动预警（P-only 估算，D-on-PV 时提示更高）；CSV 辨识按阶跃前基线标准差自动建议；快速回路模板预填典型噪声带 |
| 9 | λ∝T 整定档位 | 🟡 P1 | `s_lm` 新增 λ=T/2T/3T（自平衡、τ≪T 回路），避免只能按 τ 倍数选 λ 导致 Kc 过激 |
| 10 | SIMC τc 默认值 | 🟡 P1 | 恢复 Skogestad 建议的 τc=τ（不再随"整定档位"1/2/3 倍联动），避免与 Lambda 列数值重复 |
| 11 | 整定规则对比表加鲁棒性列 | 🟡 P1 | Ms/GM/PM 列（复用已验证的 `computeMs_GM_PM`）；**未**新增 AMIGO-PI 等新公式——多次联网核实未能获得可信的精确系数来源，宁可不做也不猜 |
| 12 | 继电自整定"现场实测"模式 | 🔴 P0 | 新增 `s_relay_mode`，无需预先知道 Kp/T/τ，直接输入实测峰峰值/周期即可算 Ku/Pu 并出 Tyreus-Luyben/ZN 参数；支持"回填至原参数对比"一键联动主计算器 |
| 13 | 趋势诊断三项修正 | 🟡 P1 | flatFrac 改按检测周期归一化重采样（消除对历史站采样率的依赖，实测密集采样下可从误判 100% stiction 修正为正确的 tuning 分类）；新增 PV–OP 相图（Lissajous）；新增与模型 Pu（开环过程相位穿越频率解析求解）的周期对照 |
| 14 | 示例 CSV 噪声改为伪随机数 | 🟡 P1 | 原用 `sin(i/7)` 伪装噪声，残差强自相关（DW≈0.02）会误触发 SOPDT 自动辨识；改为种子 LCG 后 DW≈2.0，行为符合真实传感器噪声 |
| 15 | CSV 辨识结果应用时死时间预算重复计入 | 🟡 P1 | `useFit()`/`applyRecommendedFitModel()` 应用识别结果后清零 `i_scan`/`i_pvfilt`（历史数据已包含真实采样/滤波效应） |
| 16 | 暗色主题图表与副图 HiDPI/缩放 | 🟢 P2 | `chartTheme()` 统一四张主图（仿真/拟合/Bode/Nyquist）背景与文字色；`canvas{background}` CSS 暗色覆盖；继电/串级/Smith/诊断/相图五张副图补齐 2× HiDPI 与窗口缩放重绘缓存 |
| 17 | 英文模式残留中文 placeholder | 🟢 P2 | `i_name`/`i_diag_pv` 的 placeholder 补充 i18n 键并接入 `applyL()` |
| 18 | 激进度预警阈值 | 🟢 P3 | 从固定 `Kc>3` 改为按实际配置的 ΔSP 与 OP 量程判断（`Kc·ΔSP > 0.5×OP量程`），此前完全忽略这两个已采集的配置项 |
| 19 | 测试运行方式 | 🟢 P3 | 新增 `package.json`（零依赖，仅 `npm test` 脚本），修正 `node --test tests/`（缺尾随 glob 时在 Node 22 报 MODULE_NOT_FOUND）的调用方式 |

**未采纳/明确搁置（v1.2.0 已关闭）**：AMIGO-PI（第 11 项，仅指 PI-only 变体；AMIGO-PID 已实现）——v1.2.0 已按 Åström & Hägglund (2004) 系数补上并经浏览器实测 Ms 1.23–1.44 验证——多次尝试通过网络检索一手文献核实精确系数未果，风险与收益不对称，暂不加此行；Tyreus-Luyben 已于 v1.1.7 补上，示例/模板数值对齐已于 v1.1.8 补上（原顾虑分别是"新增经典整定公式"与"留待下一轮"，前者因 TL 系数早已在继电卡片验证使用、v1.1.7 新增解析法求 Ku/Pu 而不再成立，后者是纯数据对齐、无算法风险，遂顺手完成，不再有遗留项）。

---

## v1.2.0 修复与实施记录（2026-09-26，第一性原理复审 + ROI 计划第 0–4 阶段）

依据 `CODE_REVIEW_V1.1.9_FIRST_PRINCIPLES.md`（该文档末尾"实施状态"一节逐条对应）。所有数值结论均用浏览器实测或独立 Node 复算验证；新增 4 个测试文件（辨识往返 14 例、整定/DCS、仿真真实性、离线版同步）。

| 阶段 | 内容 | 关键点 |
|---|---|---|
| 0 | 止血 14 项 | HTML 嵌套（20 张卡片脱离 `.wrap`）；模板置信度去掉无出处数字；OP 下限 0% 画线；换 CSV 时列映射按表头签名重置；阶跃时刻中点精定位（τ 不再系统偏大）；应用辨识后保留 Ts/2；"应用建议值/目标 Ms"切换为自定义档位后才生效；平均液位接受 Ki<0；DOM-XSS 转义 + CSP；模态框替代 alert/prompt/confirm；KPI 位数统一、IAE 单位 %·s |
| 1 | 辨识引擎重写 | `identifyCore()`：以实测 OP/阀位为输入的精确 ZOH 仿真（FOPDT/IPDT/SOPDT）、缩放坐标多起点 NM、AICc + 物理合理性模型竞争、线性化 95% CI，CI>±100% 或不可辨识时禁止一键应用；开/闭环同一引擎；候选模型表可逐个采用 |
| 2 | 整定与 DCS 保真度 | `DCS_PROFILES` 19 条控制块记录（DeltaV Standard/Series、Experion 交互/非交互、CENTUM VP、PIDConL、PID_Compact、Foxboro PIDA PID/NIPID、PIDE Dependent/Independent、ABB/中控/和利时标"待核实"等），正反向换算；原参数按所选块单位 + 无符号增益输入；IPDT IMC-PID；推荐方法按"整定目标"用专门仿真评分、与标签页解耦，Lambda 不满足鲁棒性底线而 SIMC 满足时推荐 SIMC；AMIGO-PI 行 |
| 3 | 仿真真实性 | 按 Ts 离散执行 PID + 真实 PV 一阶滤波（频域指标同一模型）；Choudhury 两参数粘滞、速率限制、等百分比特性；鲁棒性图（增益比 × 死时间比稳定边界 + Ms=2 等值线 + MC 点云）；Bode 刻度/标签/频段修正；工程单位 PV 轴；SP+负载组合测试；Monte Carlo 移入 Web Worker（结果与同步路径逐位一致） |
| 4 | 工作流与交付物 | 五步标签页 + 工具箱 + 全部，吸顶"当前 vs 推荐"摘要条；一页式报告（打印仅输出报告，2 页 A4）；IndexedDB 回路库（去掉 10 条上限、localStorage 迁移）、项目 JSON 导入导出；去 emoji、label for、键盘操作、按钮语义色、表格左对齐、整数时间刻度；离线版构建与校验 |
| P2 | 一致性清理 | Harris 指数 b=⌊θ/Δt⌋+1 且去均值（AR(1) 理论值复核）；比值控制术语（主动量/从动量）与差压未开方 K² 提示；删除 `calcBumpless`、`updateUnitLabels`、隐藏的 chlog 长字符串与 25 个无用 i18n 键；文档（Ms 表、流量回路 λ=T、串级判据 T_o/(λ+τ)_inner、厂商表述、D-on-PV、参考文献）重写 |

**第 5 阶段（v1.2.1 已完成）**：分钟制时间输入、趋势图拖选辨识窗口。**v1.3.0（已完成）**：复审 5.6 节的常规运行数据闭环辨识、NSS 漂移建模、多工况鲁棒整定。仍不做：增益调度的在线实现/MPC（见"已知不做项"；v1.3.0 只给出调度表）

---

## v1.4.0 实施记录（2026-09-27，v1.3.0 后 ROI 清单第 1、2、3、4、7、8、9 项）

所有数值结论均用独立实现复算（独立闭环仿真、独立复数运算、openpyxl 写的 .xlsx）；复审文档附录 F 逐条对应。

| # | 内容 | 关键点 |
|---|---|---|
| 1 | 仓库内浏览器回归测试 | `tests/browser/`：`helper.js`（Playwright 取自本地/全局，禁网，收集页面错误与原生对话框）、`run.js`（`--offline` 对离线版运行；无 Playwright 时跳过，CI 中报错）、8 个 spec：冒烟（模板×测试×步骤×视图×控制块×目标，中英/秒分）、复审 P0–P2 复核、工作流与交付物、导入、常规数据辨识与 Worker、鲁棒整定与 b、手机宽度、趋势拖选；`npm run test:browser`/`test:browser:offline`，各约 80 s |
| 2 | Excel 导入与粘贴 | 无库 .xlsx 读取（ZIP 目录 + `DecompressionStream('deflate-raw')` + 正则 XML）；共享字符串（富文本、注音剔除）、内联字符串、公式缓存值、布尔/错误、稀疏单元格、1900/1904 日期系统、内置与自定义日期/时间格式（zh-CN 32–35 号为时间：值 < 1 按时刻处理）、元素前缀、图表工作表跳过；Ctrl+V 与“粘贴数据”对话框；千分位、中文日期、上午/下午/AM/PM、日/月顺序按整列判定、Excel 序列号自动换算、重复时间戳计数提示；CSV 引号按 RFC 4180 只在字段开头生效 |
| 3 | 文档整理 | 14 份旧交接/分析文档移入 `docs/archive/`（附说明）；四个指南页按现行实现修正（平均液位 Kc 带符号与临界阻尼推导、IPDT 严格液位公式与 λ ≥ 2τ、流量 λ≈T 与 Ts/2、串级判据 T_o/(λ_i+τ_i) ≥ 3 与副环 SP 阶跃辨识主环）；卡片深链接 `index.html#cardId`；README |
| 4 | GitHub Actions | `.github/workflows/test.yml`：Node 作业 `npm test`；浏览器作业安装 Playwright 1.56.1 + Chromium，跑在线版与离线版 |
| 7 | Worker | 常规运行数据辨识移入 Web Worker，结果与同步逐位一致；新请求终止旧计算；切换到其他辨识方式取消；忙碌提示；`lsFitFOPDT` 用 `onDone` |
| 8 | 设定值权重 b | 多工况 Msp ≤ 1.01 的最大 b；各工况 SP 阶跃超调（b 与 b = 1）与设定值响应图；DCS 组态建议（含超前/滞后等价）；应用到仿真 β；报告 |
| 9 | 长记录分段 | SP 事件片段 + 注水式尾段 + 整段粗网格固定稳态尾系数 + 每段电平；24 h 记录：均匀网格 0/32 可用 → 分段 32/32，K 误差 ≤ 4.2%，覆盖率 16/16/16、8/8、8/7/8 |
| — | 附带修正 | 长记录开环辨识的阶跃检测为 O(n²log n)（一天 1 s 数据在浏览器中 193 s）→ 稀疏定位 + 全分辨率复位（1.1 s，20 例与原算法逐点一致）；增益一致性改为加权 χ² 检验（v1.3.0 覆盖率研究不变，可用率 dStd2 14→16/16、dStd4 9→14/16；增益随工况翻倍时 8/8 检出）；英文模式下模板回路名随语言切换 |

---

## v1.5.0 实施记录（2026-09-27，`CODE_REVIEW_V1.4.0.md` 阶段 A–C）

所有数值结论均用独立实现复算（独立离散回路仿真、独立细网格对象仿真、独立液位闭环仿真）；复审文档末尾“实施状态（v1.5.0）”逐条对应。

| 阶段 | 内容 | 关键点 |
|---|---|---|
| A | 界面止血 | `[hidden]{display:none!important}`（两张 695 px 空白图框）；模型集在 `calc()` 与进入步骤 2/5 时刷新；时间轴标题去单位；`.fm` 换行；报告动态编号；拟合图图例移到图外并显示实际模型名；Bode 两方法标签分列两侧；深色模式小字对比度 ≥ 4.5:1；`fmt()` 4 位有效数字、CI 一位小数；“回路优先级排序”按分数给措施；Ms > 2 在规则对比表中标出；控制块选择移到步骤 4 顶部；阶跃辨识 CI 的偏置为自由参数（阶跃前 10 点：Kp 覆盖 13/30 → 28/30，T 27/30，τ 26/30；100 次：92/95/89）；CI 升级 actions v5 |
| B | 第一性原理 | 噪声→OP：独立离散回路仿真比值 0.93–1.15（PI、PID、τf 0/2/5 s、Ts 1/0.2 s；原 |Kc|·带宽低估 3–18 倍），给出 λ/τc、N、τf 建议，推荐评分同口径；仿真：开环阶跃与解析解 < 0.1%，模板 IAE 变化 ≤ 2.5%（SIMC 超调 +0.3–0.8 个百分点，一例整定时间因 ±2% 带阈值跳变）；后向欧拉微分；平均液位 d_max 语义与解析校核（与独立仿真一致到 1%，2·d_max 时 1.47·ΔPV_max） |
| C | 易补差距 | 单回路 b（SIMC 滞后主导 b = 0.83，超调 18% → 4%）；滑块（约 25 ms/次）；|S|/|T|（峰值与 Ms 差 < 0.5%）；测试设计（内置示例 10 种方案辨识误差 < 5% 且可一键采用）；交叉验证（同一过程 R² > 0.99，增益变 40% 判未通过，无 OP 动作段判无意义）；iSIMC 两行（按作者摘要表述，另一种读法 Ms 可达 8；原文表格未能核对）；现场验证数据粘贴/导入 |

测试：20 个 Node 文件（新增 `review-2026-09-27-v150.test.js` 9 组）+ 9 个浏览器 spec（新增 `09-v150.spec.js`）。

## v1.6.0 实施记录（2026-09-28，`CODE_REVIEW_V1.4.0.md` 阶段 D）

所有数值结论用独立实现核对（独立复数频率响应、独立欧拉仿真、独立手动/自动混合闭环仿真器 `tests/lib/mixed-sim.js`）；复审文档第 9 节逐条对应。

| 项目 | 内容 | 关键点 |
|---|---|---|
| D1 | 多工况鲁棒 PID | 精确二次根求 ki 上限 + kp/Td 外层搜索；单 FOPDT（M 1.4、N 10、T/θ 0.25–20）独立复算峰值 1.4000，ki 为 AMIGO-PID 的 1.02–1.46 倍，比鲁棒 PI 高 1.35–2.23 倍；独立欧拉负载阶跃 IE = 1/ki（< 2%）；串联形 Td ≤ Ti/4（T/θ = 1：0.50 → 0.25，ki −12%）；多模型（含 SOPDT、Ts、τf）各工况峰值 ≤ 1.40；Td = 0 与鲁棒 PI 二分相对差 < 1e-7 |
| D2 | 手动/自动段混合辨识 | 覆盖率研究（强慢负载 AR 0.995、2% OP，6 场景 × 16 种子，两批）各场景 K、T、τ 覆盖 ≥ 15/16，结构 0 误判；忽略模式列时 S1 的 K 偏差 −144%；与“只用自动行”相比 S4 覆盖 K 13→16、T 12→16，S5 的 T 12→16，但 S1/S5 第一批 K RMS 16% 对 12–14.5%（手动段在该负载下有偏，已如实写入复审文档）；纯手动记录区间多 > ±60%（禁止一键应用） |
| — | 附带 | 常规运行数据结果不再显示阶跃测试式 DW/R² 建议；`modeMatches()` 与混合辨识共用分类（IMAN 不再算手动）；`identifyRoutine()` 空数据保护；`fitCI95Core()` 的 Gram-Schmidt 冗余列剔除 |

测试：21 个 Node 文件（新增 `review-2026-09-27-v160.test.js` 12 组）+ 10 个浏览器 spec（新增 `10-v160.spec.js`，`06-robust` 加 PID 断言）；覆盖率研究 `npm run study:mixed`（不在 `npm test` 中）。

## 功能完整度与行业对标

| 功能模块 | 状态 | 化工行业标准 | 我们的覆盖度 |
|---------|------|-----------|-----------|
| **基础整定** | ✅ | FOPDT PI/PID | ✅ ~96%（v0.5 Rivera IMC-PID；v1.2.0 目标 Ms 设计、按目标推荐、AMIGO-PI） |
| **SOPDT/二阶** | ✅ | Skogestad 半规则 + SIMC | ✅ ~95%（v0.5 SIMC 标准化，v0.6 T1/T2 自动排序 + CSV 自动辨识） |
| **积分过程 (IPDT)** | ✅ | Lambda + SIMC | ✅ ~95%（v1.2.0 IMC-PID、2τ/3τ/4τ 档位、模型竞争辨识） |
| **缓冲罐液位** | ✅ | Shinskey/Bialkowski | ✅ ~90% |
| **闭环仿真** | ✅ | SP阶跃/负载/噪声/组合 | ✅ ~98%（v1.2.0 离散 PID、PV 滤波、阀门粘滞/速率/特性） |
| **鲁棒性指标** | ✅ | Ms/GM/PM/IAE + Nyquist + 鲁棒性图 + 多工况鲁棒整定 | ✅ ~98%（v1.2.0 增益比×死时间比稳定边界；v1.3.0 多模型 MIGO 与增益调度表；v1.4.0 设定值权重 b） |
| **CSV 识别** | ✅ | 实测输入 LS + 模型竞争 + NSS + 常规运行数据闭环辨识 | ✅ ~97%（v1.2.0 引擎重写；v1.3.0 非稳态基线、两阶段闭环辨识与校准的置信区间；v1.4.0 Excel/粘贴导入、长记录分段、后台线程） |
| **串级控制** | ✅ | 2层时间尺度分离 + 双环仿真 | ✅ ~95%（v0.5 内环死时间修正，v0.6 双环闭环仿真验证） |
| **前馈补偿** | ✅ | Lead-Lag 补偿 | ✅ ~85% |
| **DCS 厂商参数** | ✅ | 控制块级换算 | ✅ ~95%（v1.2.0 19 条控制块记录，含原参数反向换算） |
| **继电自整定** | ✅ | Åström-Hägglund | ✅ ~93%（v0.5 磁滞修正，v0.6 支持 SOPDT） |
| **在线诊断** | ✅ | 振荡/stiction/CPM | ✅ ~92%（v0.6 stiction 量化，v0.7 Harris 性能指数） |
| **大滞后控制** | ✅ | Smith Predictor | ✅ ~85%（v0.7 新增设计+失配仿真） |
| **特殊控制结构** | ✅ | 比值/分程/超驰 | ✅ ~80%（v0.7 新增；超驰为指引类，无强制数值优化） |

**报告与数据管理（v1.2.0 新增维度）**: 一页式报告、IndexedDB 回路库、项目 JSON、离线版——此前约 40%，现约 85%；v1.4.0 加 Excel 导入/粘贴。**工程保障（v1.4.0–v1.6.0）**: 21 个 Node 测试文件 + 10 个浏览器 spec（在线版与离线版），GitHub Actions 自动运行；混合辨识覆盖率研究脚本 `npm run study:mixed`。

**总体现有**: ~96%（功能类别）；界面专业度按复审口径自约 5.7/10 提升到约 8/10（工作流组织、报告、可访问性）。以下为 v1.1.9 时的历史说明：（功能覆盖度自 v0.7 起未变；v1.1.0~v1.1.6 均为可靠性/真实性修复与诊断能力升级轮次；v1.1.7 新增 Tyreus-Luyben 行，v1.1.8 为示例/模板数值对齐；v1.1.9 是另一轮外部 AI 复审后的 4 项正确性/一致性修复 + 4 项交互与导出清理，其中"目标 Ms 直接设计"输入框是唯一的小型新增交互，其余均未新增功能类别，详见"变更日志"v1.1.9 条目）  
**下一步**: v1.6.0 已完成 `CODE_REVIEW_V1.4.0.md` 阶段 A–D。剩余：阶段 E（国产 DCS 控制块核实、真实装置数据验证——需要用户提供资料）；iSIMC 原文表格数值待取得原文后核对；混合辨识在真实装置数据上的验证（E2）

---

## Token 节省策略

当修改代码时：

1. **查找修改点**: 先用 `git diff` 或 `grep -n` 定位，**禁止全量读取**
2. **样本验证**: 读取问题区域上下各 10–20 行以确认上下文，不读整个函数
3. **CLAUDE.md 查阅**: 仅在不清楚时查阅，通常不需要重复读取
4. **快速测试**: 修改后打开浏览器验证（秒级反馈），不需要等待冗长的分析

---

## 代码风格与最佳实践

### 命名约定
- **i_XXX**: HTML input 元素 ID（如 `i_kp`, `i_T`, `i_tau`）
- **T_XXX**: HTML 标签，用于文本注入（如 `T_title`, `T_warn`）
- **c_XXX**: 计算结果的临时变量（如 `c_Kc`, `c_lam`）
- **s_XXX/l_XXX**: SIMC/Lambda 的特定结果（如 `sKc`, `lTi`）

### 函数分类
- **UI 层** (`applyL()`, `showRes()`, `toggleLang()`): 渲染与交互
- **计算层** (`calc()`, `computeMs_GM_PM()`): 数学与工程计算
- **仿真层** (`simulate()`, `scenarioPlant()`): 闭环仿真与 MC
- **工具层** (`fmt()`, `pf()`, `t()`): 格式化、输入解析、翻译

### 错误处理原则
- 用户输入检查：在 UI 绑定事件处理
- 边界值检查：在计算函数入口
- 异常恢复：提供合理的 fallback（但要警告用户）
- **不使用沉默失败**（如 NaN 传播）；总是显式错误信息

---

## 修改检查清单

每次修改时，确保：

- [ ] **发布标记（必须）**: 每次 push 前更新 `APP_VER`/`APP_DATE`（版本单一来源）及静态 `<title>`/`<h1>`/`<footer>` 兜底文本。详细版本记录写入仓库交接文档，页面不展示版本更新日志
- [ ] **离线版（必须）**: 修改 index.html 后运行 `npm run build:offline`，否则 `tests/offline-build.test.js` 失败
- [ ] **时间单位**: 新增时间类输入必须登记到 `TIME_FIELDS`（及 `TIME_LABELS`），读用 `pf()`、写用 `setTimeField()`，禁止直接 `.value=` 写秒值；显示给用户对照输入的时长用 `fmtTimeIn()`
- [ ] **工作流**: 新卡片必须带 `data-step`（'1'–'5'/'tools'，可多个），否则只在"全部"中可见；跳转用 `gotoCard(id)`（会先切换步骤）
- [ ] **i18n**: 若新增文本，同时添加 `TX.zh` 和 `TX.en` 键；英文串内不得出现未转义的 `'`（整段脚本会语法错误，页面全部失效——v1.5.0 开发中出现过一次）；动态提示若在语言切换后仍要显示，须保存参数并在 `applyL()` 中重渲染
- [ ] **噪声与仿真口径**: 改动 PID 离散化、PV 滤波或噪声注入时，同步 `noiseOpGain()`（预警、推荐评分与建议二分共用），并用 `tests/review-2026-09-27-v150.test.js` 中的独立离散回路仿真复核比值
- [ ] **约束**:若涉及 λ, τ, Ti, Td，检查物理约束（λ ≥ τ, Td ≤ 0.25·Ti 等）
- [ ] **边界**: 零除、NaN、Infinity、负数是否正确处理
- [ ] **通知**: 若参数值无效或在边界，是否显示警告给用户
- [ ] **仿真**: 若改动计算公式，是否在仿真中验证结果
- [ ] **浏览器测试**: `npm run test:browser`（及 `test:browser:offline`）运行 `tests/browser/*.spec.js`（Playwright 取自本地或全局安装，缺失时跳过；CI 中缺失即失败）；新交互请在对应 spec 中加断言
- [ ] **Worker 源码**: `identifyRoutine()` 新增依赖函数时同步 `rtWorkerSource()` 列表（v1.6.0 起含 `fitCI95Core`、`rtModeRuns`；测试的函数提取列表也要同步）；routine 辨识是异步的，调用后需要结果的代码用 `runCSVFit({onDone})`
- [ ] **控制模式列**: `mappedCSVData()` 行的第 6 列 `[5]` 是模式码（1/0/−1，仅在映射模式列时存在）；新代码用到它时须处理 −1（其他模式）与缺列
- [ ] **token 节省**: 用 `git diff` 而非全量读取；样本验证而非整函数

---

## 常见陷阱

| 陷阱 | 症状 | 修复 |
|------|------|------|
| **λ < τ 未检查** | 用户输入激进的 λ，计算给出 NaN 或 Infinity | 在 `lmChg()` 和 `calc()` 中强制 λ ≥ τ |
| **IPDT Td ≠ 0** | PI 参数被错误推荐为 PID | 在 IPDT 路径中 `lTd=0; sTd=0;` |
| **Ki 单位混淆** | Kc 被放大 10–100 倍 | 文档明确 Ki 单位，添加量级验证 |
| **Series Td/Ti > 0.25** | 给出无实数解的参数 | 在转换前检查并拒绝或警告 |
| **中文在英文模式残留** | 英文界面显示中文 | 搜索 `TX.en` 中的中文字符；使用 i18n 而非硬编码 |
| **CSV 负延迟** | 识别结果完全错误 | 检测负延迟并建议用户切换 IPDT 模型 |
| **硬编码阈值** | 边界情况失效（如快过程 MC） | 参数化阈值，基于过程时间尺度 |

---

## 参考文献与标准

- **IMC/Lambda**: Skogestad, S. "Simple analytic rules for model reduction and PID controller tuning." *J. Process Control*, 2003.
- **FOPDT 识别**: Smith, C.L., Corripio, A.B., Martin, J.R. "Automatic tuning of PID controllers via relay methods." *ISA Trans.*, 1975.
- **Series/ISA 转换**: Åström, K.J., Hägglund, T. *Advanced PID Control*, ISA, 2006.
- **Averaging Level**: Shinskey, F.G. *Process Control Systems*, 4th ed., McGraw-Hill, 1996.
- **前馈**: Edgar, T.F., Mellichamp, D.A. *Process Dynamics and Control*, 2nd ed., Wiley, 2004.

---

## 变更日志

| 版本 | 日期 | 修改 |
|-----|------|------|
| v1.7.2 | 2026-11-11 | `CODE_REVIEW_V1.7.1.md` ROI 第 1–5、7–13、15 项：①逆响应：NSS 基线须有阶跃前数据支持（`nssSupported()`），不再吸收逆响应；检出逆响应后剔除“阶跃到 PV 回到起点”并拟合不短于该时间的单调等效模型（`fit.invEq`，积分对象即渐近线截距；汽包例真实 Ms 2.49 → 1.72），持续警告（`w_inv_eq`）；②原参数对比加 Ms/GM/PM、积分对象阻尼比 ζ=½√(Kc·\|Ki\|·Ti)（< 0.7 慢振荡提示）、鲁棒性图上画原参数稳定边界；③SOPDT+PID 的 λ=kτ 档位改用原始 τ；④精确采样数据回路裕度（见上，`tests/studies/audit-2026-11/02-sampled-ms.js` 与闭式/暴力稳定极限互证，误差 ≤ 0.3%）；⑤串级主回路可选 IPDT；⑥积分+滞后辨识报告（`fit.iplag`，按 IPDT 保守处理；SOPDT 取 T1≫记录长度可复现滞后抵消）；⑦前馈可实现近似（τd<τp 时搜 IAE 最小的超前/滞后，上限比 10）与有无前馈扰动响应图（`ffDesign()`）；⑧特性化器 `charTable()`、功率谱与双回路互相关 `analyzeSpectrum()`、2×2 RGA `rga2()` 三张工具箱卡；⑨分析仪/离散测量更新周期 Ta（`i_ana`，计入死时间预算与仿真，随项目保存）；⑩防喘振模板 T=2 s、τ=0.3 s、Ts=0.1 s（模板新字段 `ts`），液体流量模板 T=5 s，帮助页修正（PID_Compact 为理想型、Ms=2 的表述、气开/气关与正反作用、积分对象慢振荡问答）。测试 22→23 个 Node 文件（`review-2026-11-10-v172.test.js`）、18→19 个浏览器 spec（`18-v172.spec.js`） |
| v1.7.1 | 2026-10-30 | 中英文混入清查：英文界面残留的全角冒号“：”（OP 饱和、Ms/GM/PM、SOPDT 极点比警告）、结构转换标题的全角“）”、多工况超限列表的“、”分隔符改为英文标点；新增回归测试 `tests/browser/17-english-no-cjk.spec.js`（英文模式下遍历模板/DCS 块/向导/导出文件/画布文字/弹窗，不得出现中文）与 `tests/language-purity.test.js`（帮助页与示例页英文区块）。允许的例外：语言按钮“中文”与页脚 ICP 备案号。四个指南页仅有中文，界面不链接 |
| v1.7.0 | 2026-10-24 | ROI 计划第 3、4、5、8 项：①量程与单位一致性检查 `sanityChecks()`（纯函数）/`renderSanity()`，卡片 `sanityCard`（步骤 2、4）：ΔPV/ΔOP 超量程、归一化 Kp > 10 或 < 0.05、T > 6 h、Ts > 0.2T、Ts > 2τ、IPDT |Ki| > 0.05 或 < 1e-5 s⁻¹、|Kc| > 20 或 < 0.05，并按所选控制块给增益/PB、积分单位换算与作用方向；②快速整定卡片 `quickCard`（步骤 1、2；`buildQuickTpl()/quickLoad()/renderQuick()`）；③阀门健康小阶跃测试 `valveTestAnalyze()`（换向后整段同向步的行程损失中位数 = 死区 + 粘滞，整段未动作时给下限；同向小步无响应 = 分辨率；> 1 % 先修阀）卡片 `valveCard`（工具箱），独立间隙阀门模型验证；④报告“变更记录与回退”（MOC 单号、原因、原参数、单位检查）与 Word 导出 `exportReportDoc()`。静态文本用 `data-tx`/`data-tx-ph` 属性，由 `applyDataTx()` 在 `applyL()` 中设置。测试 21→22 个 Node 文件（`review-2026-10-24-v170.test.js`）、10→11 个浏览器 spec（`11-v170.spec.js`）|
| v1.6.2 | 2026-10-12 | 参考文献逐条联网核对（帮助页、工程说明、复审文档）：Rivera 等 1986 题名按 ACS 著录更正为 “Internal model control: PID controller design”；删去未能核实的 Ljung 1999 章节号（§14.3、第 14 章）；帮助页文献说明改为核对声明 |
| v1.6.1 | 2026-10-12 | 新增 `help.html` 使用帮助（概念、选择决策表、公式原理、五步工作流输入/输出、5 个完整算例、数据格式、结果解读、多工况、DCS 下装清单、工具箱、FAQ、术语、参考文献、英文摘要）；页头“帮助/Help”按钮（`help_btn`/`help_title`，英文指向 `#en`）；`build-offline.js` 同时生成 `dist/help.html`（链接指向离线版）。修改帮助内容时同步数值算例与公式 |
| v1.6.0 | 2026-09-28 | `CODE_REVIEW_V1.4.0.md` 阶段 D（详见上方“v1.6.0 实施记录”）：D1 多工况鲁棒 PID（精确二次根、kp/Td 外层搜索、串联形 Td ≤ Ti/4、PID 设定值权重 b、报告与原参数对比带 Td）；D2 手动/自动段混合辨识（控制模式列分类、手动 OP 动作作开环激励、切回自动的自由电平/瞬态/剔除窗口、两段分别辨识按诚实区间逆方差合并与 χ² 一致性、趋势图手动段标记、覆盖率研究两批种子各场景 ≥ 15/16）。测试 20→21 个 Node 文件、9→10 个浏览器 spec，另加 `npm run study:mixed` |
| v1.5.0 | 2026-09-27 | `CODE_REVIEW_V1.4.0.md` 阶段 A–C（详见上方“v1.5.0 实施记录”）：A 界面止血 10 项与阶跃 CI 偏置自由参数；B 离散回路噪声增益（与独立仿真比 0.93–1.15）、仿真精确离散化/精确死时间/后向欧拉微分、平均液位 d_max 语义与动态校核；C 单回路设定值权重 b、稳健↔快速滑块、|S|/|T| 视图、测试设计助手（设计型输入辨识）、模型交叉验证、iSIMC 行、现场验证数据导入。测试 19→20 个 Node 文件、8→9 个浏览器 spec |
| v1.4.0 | 2026-09-27 | ROI 清单七项（详见上方"v1.4.0 实施记录"）：①仓库内 Playwright 浏览器回归测试 8 个 spec（`npm run test:browser`，在线版/离线版）；②Excel .xlsx 无库读取与 Ctrl+V/对话框粘贴，常见显示格式（千分位、中文日期、AM/PM、日/月顺序、Excel 序列号、重复时间戳）；③旧文档归档 `docs/archive/`、四个指南页修正、卡片深链接、README；④GitHub Actions（Node + 浏览器）；⑦常规运行数据辨识 Web Worker（逐位一致、可取消、同步回退）；⑧多工况鲁棒 PI 设定值权重 b（Msp ≤ 1.01，τ/T = 0.25 例 b = 0.56：超调 5.3%、上升比 b = 0 快 23%，b = 1 超调 10.9%）与设定值响应图；⑨长记录 SP 事件分段（24 h 记录均匀网格 0/32 可用 → 32/32，覆盖率 16/16/16、8/8、8/7/8）。附带：长记录阶跃检测 193 s → 1.1 s；增益一致性加权 χ² 检验（v1.3.0 可用率提升、覆盖率不变）；`idFitModel(o.extra)`、`rtStage1(fixTail)`、`parseCSVLine` RFC 4180 引号。测试 17→19 个文件（`review-2026-09-27-import`、`review-2026-09-27-v140`）+ `tests/fixtures/step-test.xlsx` |
| v1.3.0 | 2026-09-26 | 复审 5.6 节三项：①**非稳态基线（NSS）**——偏置/线性漂移/初始瞬态作为可分离线性项与 Kp/T/τ 同时拟合，自动模式用残差自相关修正的似然比检验（0.1%）+ 3% 幅值门槛选择，含线性预筛；NSS 示例 Kp 0.600/T 119.6/τ 19.9（关闭 NSS 为 0.985/192.7/0），Monte Carlo：白噪声/AR(0.8)/AR(0.95) 稳态数据 0/30 误报，4% 漂移 20/20 检出；②**常规运行数据闭环辨识**——两阶段法（SP→OP 正则化投影 + 预白化输出误差/GLS），逐次 SP 稳态 OP 偏移与平静时段漂移给出诚实的 Kp 区间与自衡/积分判别，残差–SP 互相关验证（正/负滞后，Bartlett 带）与直接法对照，无 SP 激励拒绝；独立闭环仿真 Monte Carlo（4 场景×16 种子）K/T/τ 的 95% 区间覆盖 15–16/16，结构零误判，示例 0.614/125.3/20.7（真值 0.6/120/20）；③**多工况鲁棒整定**——多模型 MIGO（各工况 Ms、Mt ≤ M 下 ki 最大），给出增益调度表、ki 比值、当前推荐在各工况的 Ms、负载响应图，可载入原参数对比；单模型 Kc 与 AMIGO 一致、增益型模型集退化为最高增益工况（测试钉住）。`idFitModel` 新增 `o.ar`/`o.w`/`o.tolRel`，`idSimulate` 缓存 exp（结果逐位不变），报告写入辨识方式/NSS/CI 与鲁棒 PI；新增 `tests/review-2026-09-26-v130.test.js`（9 组），测试 16→17 个文件 |
| v1.2.1 | 2026-09-26 | 第 5 阶段：①时间输入单位（秒/分钟）——32 个时间类字段（模型、λ/τc、Ki 速率、辨识窗口、串级/前馈/Smith/继电/诊断）在 `pf()` 处统一换算为秒，程序写入统一经 `setTimeField()`，切换单位时字段原地换算、结果不变，历史与分享链接仍存秒；Ts、τf 保持秒；鲁棒性/噪声/目标 Ms 等提示中的建议值按当前单位显示；②CSV 全段趋势图（PV/SP/OP/阀位 + 拟合模型 + 阶跃标记），拖动设定辨识窗口并自动重新辨识，Shift 拖动设排除区间，双击恢复整段，边界对齐采样点；`identifyCore()` 改为在窗口内检测阶跃、空白子窗口自动确定。浏览器验证：含两次 OP 动作的记录中只框选第二次动作得 K 0.799/T 40.0/τ 5.02（真值 0.8/40/5），框除仪表跳变后 K 0.800/T 40.0/τ 4.98、R² 0.99999；新增 `tests/review-2026-09-26-phase5.test.js`，测试 15→16 个文件 |
| v1.2.0 | 2026-09-26 | 按 `CODE_REVIEW_V1.1.9_FIRST_PRINCIPLES.md` 实施第 0–4 阶段并修正全部 P0–P2 发现（详见上方"v1.2.0 修复与实施记录"）：辨识引擎重写（实测输入精确 ZOH、FOPDT/IPDT/SOPDT 模型竞争、CI 门槛）；DCS 控制块配置引擎（19 条）与按块单位输入的原参数对比；IPDT IMC-PID 与 2τ/3τ/4τ 档位；按整定目标推荐并在 Lambda 不合格时回退 SIMC；AMIGO-PI；离散 PID + PV 滤波 + 阀门模型仿真；鲁棒性图；Web Worker Monte Carlo；五步工作流界面与摘要条；一页式报告；IndexedDB 回路库与项目 JSON；离线版构建；DOM-XSS 修复与 CSP；平均液位 Ki 符号；Harris 指数口径；文档重写。测试 11→15 个文件 |
| v1.1.9 | 2026-08-30 | 另一份独立 AI 复审报告的 9 项发现逐条核实源码后全部采纳：①CSV 时间列新增单位选择（秒/分钟/小时/毫秒，默认秒不变行为）+ 显示检测到的采样间隔中位数——此前纯数字时间戳恒当秒处理，DCS 导出分钟/毫秒时基会静默把 T/τ 错算 60×/1000× 且不触发任何质量门；②`fitFOPDT` 的 ΔOP 此前在辨识窗口过滤前按自动探测阶跃固定计算，用户缩小窗口对齐 CSV 中第二次 OP 动作时会与窗口内 ΔPV 错配，现改为与 ΔPV 用同一组窗口内 pre/final 行重算；③`lsFitFOPDT` 最小二乘精修收敛到 τ≈0 时会标记为 IPDT 但未重算 `FIT.ipdtKi/ipdtTau`（沿用精修前旧值），现用精修后 Kp/T 按 Ki=Kp/T 换算种子值并转调 `lsFitIPDT()`；④闭环 CSV 辨识的 ssRes 由真实闭环模型（`simulateMeasuredInputFOPDT`）算出，但 95% CI 的雅可比预测函数此前仍用开环解析公式，口径不一致，现闭环场景下 CI 改用同一模型；⑤Ms/GM/PM 超限警告已用二分法算出建议 λ/τc 但只显示文字，新增"应用建议值"按钮直接回填并重算；⑥新增"目标 Ms 直接设计"输入框，复用同一二分函数按用户指定目标 Ms 反解 λ/τc；⑦导出 CSV 表头 3 列但 PB_Lambda/PB_SIMC 行输出 4 字段导致 Excel 错列，拆成两行；⑧现场验证历史对比此前无条件比最近一次保存记录，现改为按回路名+对象类型匹配；⑨`saveHist()` 中 `renderMultiModel()` 重复调用一次，已删除。①③④已在 `tests/review-2026-08-30-followup.test.js` 中用独立数值构造验证 |
| v1.1.8 | 2026-08-15 | 完成"示例/模板数值对齐"收尾项。CSV 识别演示区"流量 FOPDT"/"温度慢回路"示例数据此前的真值 Kp/T/τ 与 TEMPLATES 无关（如流量示例 T=35/τ=6 vs 液体流量模板 T=15/τ=1），现改为与对应模板（流量→液体流量，温度→换热器出口温度）完全一致；"带噪声数据"示例同步跟随流量参数。液位积分与大滞后示例保持不变——前者 kp 与记录条数 n 是配合调好的一组参数（v1.1.4 已让其停在约 68% 满量程），且负 Ki 对应出口阀控液位这一与模板不同但同样真实的现场组态；后者是无专属模板对应的通用教学场景。两处不对齐的理由已写入代码注释，Node 验证：新旧配置下 CSV 拟合 R² 均 >0.999（拟合质量无回归），τ 识别偏差（新配置约 2.6x，旧配置约 1.4x）确认为拟合算法对短 τ/采样间隔比值的固有偏差，非本次改动引入 |
| v1.1.7 | 2026-08-15 | 整定规则对比表新增 Tyreus-Luyben PI/PID 行（原 v1.1.0 评审第 11 项"未采纳"事项之一，现补上）。新增 `estimateUltimateGainPeriod(r)`（复用 `estimateModelPu()` 的相位穿越二分法，对 FOPDT/SOPDT 解析求精确 Ku/Pu），系数复用继电卡片已验证的 TL 公式。Node 独立验证：继电描述函数法相对解析解存在稳定的 ~16-18%（Ku）/~1-3%（Pu）系统偏差，细化仿真步长不收敛，确认为方法本身近似误差而非数值误差，故采用解析值而非继电近似值。IPDT 无 −180° 相位穿越，不显示该两行 |
| v1.1.6 | 2026-08-15 | 第二轮外部评审第六批（收尾）修复，P2 一致性与文案打磨 5 项：SOPDT 极点比 T1≫T2 从"⚠️ 严重非对称"改为信息提示（该比值下半规则通常更准确，非问题；中等非对称维持原警告）；结构转换表改用 fmtTi/fmtTd 跟随单位选择器（此前恒按秒显示）；噪声/滤波建议改为只建议净增量（此前忽略已填的 i_pvfilt，重复建议全量）；下装卡片红线检查新增相对判据 Kc·ΔSP＞0.5×OP量程（此前仅 |Kc|＞100，几乎不可能触发）；验证前后 OP 行程改按每小时归一化（此前原始累计值，行数多的一侧被误判"变差"）。至此 `CODE_REVIEW_V1.1.0_EXPERT.md` 全部 28 项处理完毕（27 修复 + 1 误报未改动） |
| v1.1.5 | 2026-08-15 | 第二轮外部评审第五批修复，P2 诊断能力升级 3 项：阀门粘滑诊断新增 OP/PV 平段占比形态对比（原计划的 OP/PV 互相关奇偶对称性检验经 Node 数值验证发现对普通线性振荡严重误报——90° 相位差即被判"最像粘滑"，故未采用）；振荡周期估计的过零法加滞环，新增自相关法周期估计作为独立交叉校验（不改变原有分类与置信度评分，仅在差异较大时提示）；鲁棒性超限的整定建议从 (Ms-2.0)×λ 线性估算改为对整定公式+Ms/GM/PM 实际数值二分求解，给出"增大至 ≥Xs"的具体值（先验证 Ms/GM/PM 相对设计参数的单调性） |
| v1.1.4 | 2026-08-15 | 第二轮外部评审第四批修复，P1 全部清零：继电"回填原参数对比"默认改 ZN 为 Tyreus-Luyben（ZN 1/4 衰减比对化工过程偏激进）；继电幅值 d 标签补注半幅值（总行程=2d），新增 磁滞/振幅物理不自洽时的显式报错；串级外环 Kp_o 标签补注基准是内环 SP 非阀位（串级整定最常见现场错配）；前馈新增 Lead/Lag 比 >10 预警；分程向导新增可选 Kp_A/Kp_B 输入与增益比 >2 预警；液位示例 CSV 缩短记录长度避免冲到 100% 满量程。P1-14（前馈可行性阈值顺序）经重新推导确认原设计正确（"τd>τp"即完全可行是物理事实），判定为误报未改动 |
| v1.1.3 | 2026-08-15 | 第二轮外部评审第三批修复：噪声测试仿真此前忽略用户填的 PV 噪声带、恒用固定 0.2%，现改用 i_pvnoise（峰峰值，与预警公式同口径）；推荐方法评分此前不看噪声带，现按 \|Kc\|×噪声带 扣分（与预警一致）；噪声预警此前无具体建议，现对 computeTuningCore() 数值二分给出"λ 增大至 ≥Xs"的具体值（IPDT Lambda Kc 非简单反比，不用手推公式避免出错）；流量×2/管道压力/泵差压四条模板由 λ=τ 改为 λ=T（v1.1.0 新增档位），消除预填噪声带下的抖动预警（泵差压曾达 16.7%，压缩机防喘振因安全需要保留 λ=τ）；loadTpl() 此前不重置 Ts/τf，现统一重置为默认值（1s/0），避免模板"纯过程死时间"被残留值污染 |
| v1.1.2 | 2026-08-15 | 第二轮外部评审第二批修复：串级"时间尺度分离"校验此前用外环闭环响应（含内环响应本身）比内环响应，代数上恒 ≥4，改为外环过程自身 T_o 比内环闭环响应，且不再随外环整定方法（Lambda/SIMC）改变结论；IPDT 选 λ∝T 档位时读取隐藏 FOPDT T 字段，现禁用该三档并回退 λ=3τ；Monte Carlo 最差恢复时间此前把未收敛工况计为 −1 静默丢弃，现改为任一工况未收敛显示 ∞ 并计数；CSV 辨识切至 IPDT 时负 Ki（如出料阀控液位的常见组态）此前被拒绝清空，现与 calc() 校验一致只拒绝 NaN/零 |
| v1.1.1 | 2026-08-15 | 第二轮外部评审（`CODE_REVIEW_V1.1.0_EXPERT.md`）首批 P0 修复：SOPDT 闭环仿真重复计入 T2/2 死时间（时域/频域曾用不同对象，极端工况整定时间 +86%）、λ∝T 档位在 calc() 不重算（T/τ 改动后 λ 静默过期）、DCS 表 rpm 模式下 Td 未换算（与同页 rep/min 的 Ti 时间基准不一致）、DCS 厂商表在非 ISA 结构下未提示其固定按 ISA 基准输出（避免与下装卡片误读为矛盾） |
| v1.1.0 | 2026-07-30 | 外部专家评审 19 项分级修复：反算式抗积分饱和、仿真慢回路性能、并联结构红线/单位、结构转换表与推荐方法联动、PV 噪声带与 Kc 可实现性预警、λ∝T 档位、SIMC τc 默认值、整定对比表加鲁棒性列、继电现场实测模式、趋势诊断相图/Pu 对照/flatness 归一化、示例 CSV 噪声、CSV 辨识死时间重复计入、暗色主题图表、测试运行方式（详见"v1.1.0 修复记录"） |
| v0.7 | 2026-07-06 | 清空 v0.6 backlog：CPM/Harris 最小方差性能指数（AR+Levinson-Durbin）、Smith Predictor 设计与失配仿真（对比传统 PI）、特殊控制结构向导（比值/分程/超驰，含分程双阀独立正反向修正） |
| v0.6 | 2026-07-05 | 外部模型建议核实（F1 部分属实、F2/F5 过时、F3 已解决、F4/F6 不成立）+ 11 项：SOPDT 排序与 CSV 自动辨识、IPDT τ 截距法+LS、辨识 95% CI→MC 联动、stiction 量化、串级双环仿真、抗积分饱和 Tt、τf 死时间预算、继电 SOPDT、Nyquist 图 |
| v0.5.1 | 2026-07-04 | 页面版本号单一来源（APP_VER/APP_DATE + chlog 卡片）；文档整理：删重复版本说明章节、修串级说明、补功能条目 |
| v0.5 | 2026-07-04 | 第二轮专家审查 14 项：修复 IPDT Ki 警告死代码、Settling 带宽口径、AMIGO 公式；串级内环 τ、SIMC SOPDT PID 标准化、Ts/2 死时间预算；继电磁滞修正+IPDT、鲁棒性警告对齐推荐方法、FOPDT Rivera IMC-PID；SP 主控 PI 输出、饱和/bumpless/∞ 显示/AVG Ki 收尾 |
| v0.4 | 2026-06-12 | H1/H2/H3/M1/M2/M3：Ki 量级警告、CSV 网格精化、T2>T1 警告、IPDT 自动填参、负载幅值显示、∞ 显示 |
| v0.3+ | 2026-06-12 | Bode 图 tau_raw bug 修复（同 computeMs_GM_PM）；CLAUDE.md 全量重写交接文档 |
| v0.3 | 2026-06-12 | Bug修复：SOPDT频域tau、仿真延迟差一步、SOPDT PID Kc；新增IPDT Lambda PID；文档Ms≈1.4的τ/T依赖说明 |
| v0.2 | 2026-05 | 去除分析代码、版本号更新、术语统一（Rules → Methods）、Lambda/SIMC 优先级提升 |
| v0.1 | 2026-04 | 初始版本：13 条模板、FOPDT/SOPDT/IPDT、Lambda/SIMC、仿真、鲁棒性指标 |

