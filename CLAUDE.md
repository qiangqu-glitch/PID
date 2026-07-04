# CLAUDE.md — PID 参数整定工具

本文档为 Claude Code 提供项目指导。最后更新：2026-07-04

## 项目概览

单文件纯客户端 Web 应用：`index.html` (~4600 行)。无构建系统、无依赖、无包管理。浏览器直接打开。

**工具名称：** PID 参数整定 / PID Tuning  
**版本：** v0.5  
**最后更新：** 2026-07-04（第二轮专家审查完成，14 项 ROI 修复/提升全部落地）  
**目标可用性：** 化工领域常用 PID 整定功能的 80–90%（当前估计 ~95%）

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
   - `simulate()` — 闭环 PID 仿真（Euler积分 + 圆形延迟缓冲）
   - `computeMs_GM_PM()` — 频域鲁棒性指标
   - `buildDoc()` — 文档渲染为 HTML 字符串
   - 辅助函数：历史记录(localStorage)、串级向导、前馈分析器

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
| `BODE_L` | Boolean | Bode 图已计算标志 |

---

## 计算路径与关键约束

### FOPDT/SOPDT 对象 (`obj==='fopdt'||'sopdt'`)
- **公式**: G(s) = Kp·e^(-τs) / (Ts+1)
- **Lambda 法（PI，默认）**: Kc = T/[Kp·(λ+τ)]，Ti = T，Td = 0
- **FOPDT + usePID=yes（v0.5）**: Lambda 列改用 Rivera et al.(1986) IMC-PID（1 阶 Padé）：Kc = (2T+τ)/[Kp·(2λ+τ)]，Ti = T+τ/2，Td = Tτ/(2T+τ)；SIMC 无 FOPDT 标准 Td，保持 PI
- **SIMC 法**: Kc = (1/Kp)·T/(τc+τ)，Ti = min{T, 4(τc+τ)}
- **约束**: **λ ≥ τ（严格强制）**；违反时 `calc()` 提前返回并显示错误
- **死时间预算（v0.5）**: `i_scan` 输入 DCS 控制周期 Ts（默认 1s），`calc()` 入口 tau_raw += Ts/2（EnTech/ISA 惯例）；Ts>0 时警告区显示 `w_scan_note`
- **SOPDT 特殊处理**:
  - PI 模式：Skogestad 半规则 T_eff = T1 + T2/2，τ_eff = τ + T2/2，按 FOPDT PI 公式
  - **PID 模式（v0.5 重写为标准 SIMC）**：不做半规则，直接在原模型上取串联形 Kc' = (1/Kp)·T1/(τc+τ_raw)，Ti' = min{T1, 4(τc+τ_raw)}，Td' = T2，再转 ISA：Kc = Kc'(1+Td'/Ti')，Ti = Ti'+Td'，Td = Ti'Td'/(Ti'+Td')。Lambda 侧同式以 λ 代 τc。λ 约束此时对 tau_raw 检查（`tauChk`）
  - ⚠️ **当 T2 > T1（严重非对称）时查看 SOPDT 极点比警告**
- **频域指标（Ms/GM/PM）**：使用真实 SOPDT 极点（T1_raw, T2_raw）+ tau_raw（v0.3 修正，之前错误使用 tau_eff）

### IPDT 对象 (`obj==='ipdt'`)
- **公式**: G(s) = Ki·e^(-τs) / s，其中 Ki = (%PV/s) / (%OP)，单位：**s^{-1}**
- **Lambda 法**: Kc = (2λ+τ)/[Ki·(λ+τ)²]，Ti = 2λ+τ
  - Td = 0（默认 PI）；启用 PID 时 **Td = λτ/(2λ+τ)**（Rivera et al.1986 二阶 IMC，v0.3 新增）
- **SIMC 法**: Kc = 1/[Ki·(τc+τ)]，Ti = 4(τc+τ)，**Td = 0（SIMC 对 IPDT 无标准 Td，始终 PI）**
- **约束**:
  - **λ ≥ τ（强制）**；违反时提前返回
  - **Ki ≠ 0**（严格）；Ki < 0 拒绝（已实现）
  - IPDT PID 的 Td_theory 若 > 0.25·Ti，显示 Series PID 无实数解警告（已实现）

### Averaging Level 对象 (`obj==='avg'`)
- **公式**（Shinskey/Bialkowski）: Kc = sign(Ki)·dOP_max/dPV_max，Ti = 4·dPV_max/(|Ki|·dOP_max)
- **目的**: 缓冲罐液位平稳，不用于紧密控制
- **特点**: 无仿真、无鲁棒性指标
- ⚠️ **Ki 符号约定**: 应为正（液位上升 → 出流增加）；Ki < 0 应拒绝或警告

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

## 待处理事项（v0.6 候选）

- **CSV 三列自动辨识 SOPDT**：FOPDT 精化已落地，SOPDT Gauss-Newton ~100 行（原"不做项"，现为唯一显著缺口）
- **继电测试支持 SOPDT 模型**：当前 FOPDT/IPDT
- **PV 滤波时间常数并入死时间预算**：当前仅 Ts/2；已知 τf 时可再 += τf

### 已知不做项

| 项目 | 原因 |
|------|------|
| **增益调度 (Gain Scheduling)** | 需要多工况建模，超出单文件工具范围 |
| **MPC 参数计算** | 完全不同的控制框架，需独立模块 |
| **SOPDT 从 ω_n/ζ 输入** | 实际工程师多用 T1/T2 形式，ROI 低 |

---

## 功能完整度与行业对标

| 功能模块 | 状态 | 化工行业标准 | 我们的覆盖度 |
|---------|------|-----------|-----------|
| **基础整定** | ✅ | FOPDT PI/PID | ✅ ~95% |
| **SOPDT/二阶** | ✅ | Skogestad 半规则 | ✅ ~92%（v0.3 修正 Kc 和频域 tau） |
| **积分过程 (IPDT)** | ✅ | Lambda + SIMC | ✅ ~88%（v0.3 加 PID 选项，Ki 量级验证待做） |
| **缓冲罐液位** | ✅ | Shinskey/Bialkowski | ✅ ~90% |
| **闭环仿真** | ✅ | SP阶跃/负载/噪声 | ✅ ~97%（v0.3 修正延迟精度） |
| **鲁棒性指标** | ✅ | Ms/GM/PM/IAE | ✅ ~93%（v0.3 SOPDT 频域修正） |
| **CSV 识别** | ✅ | Smith 两点法 + LS | ✅ ~75%（负延迟处理待改善） |
| **串级控制** | ✅ | 2层时间尺度分离 | ✅ ~90%（v0.3 4级分离警告） |
| **前馈补偿** | ✅ | Lead-Lag 补偿 | ✅ ~85%（v0.3 阈值修正） |
| **DCS 厂商参数** | ✅ | 6+ 平台 | ✅ ~95% |
| **继电自整定** | ✅ | Åström-Hägglund | ✅ ~90% |
| **在线诊断** | ✅ | 振荡检测 + 诊断 | ✅ ~85% |

**总体现有**: ~95%（v0.5，超出目标 80–90%）  
**下一步**: v0.6 候选项见上方"待处理事项"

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

- [ ] **i18n**: 若新增文本，同时添加 `TX.zh` 和 `TX.en` 键
- [ ] **约束**:若涉及 λ, τ, Ti, Td，检查物理约束（λ ≥ τ, Td ≤ 0.25·Ti 等）
- [ ] **边界**: 零除、NaN、Infinity、负数是否正确处理
- [ ] **通知**: 若参数值无效或在边界，是否显示警告给用户
- [ ] **仿真**: 若改动计算公式，是否在仿真中验证结果
- [ ] **浏览器测试**: 修改后在浏览器打开，验证计算与显示正确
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
| v0.5 | 2026-07-04 | 第二轮专家审查 14 项：修复 IPDT Ki 警告死代码、Settling 带宽口径、AMIGO 公式；串级内环 τ、SIMC SOPDT PID 标准化、Ts/2 死时间预算；继电磁滞修正+IPDT、鲁棒性警告对齐推荐方法、FOPDT Rivera IMC-PID；SP 主控 PI 输出、饱和/bumpless/∞ 显示/AVG Ki 收尾 |
| v0.4 | 2026-06-12 | H1/H2/H3/M1/M2/M3：Ki 量级警告、CSV 网格精化、T2>T1 警告、IPDT 自动填参、负载幅值显示、∞ 显示 |
| v0.3+ | 2026-06-12 | Bode 图 tau_raw bug 修复（同 computeMs_GM_PM）；CLAUDE.md 全量重写交接文档 |
| v0.3 | 2026-06-12 | Bug修复：SOPDT频域tau、仿真延迟差一步、SOPDT PID Kc；新增IPDT Lambda PID；文档Ms≈1.4的τ/T依赖说明 |
| v0.2 | 2026-05 | 去除分析代码、版本号更新、术语统一（Rules → Methods）、Lambda/SIMC 优先级提升 |
| v0.1 | 2026-04 | 初始版本：13 条模板、FOPDT/SOPDT/IPDT、Lambda/SIMC、仿真、鲁棒性指标 |

