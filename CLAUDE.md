# CLAUDE.md — PID 参数整定工具

本文档为 Claude Code 提供项目指导。最后更新：2026-05

## 项目概览

单文件纯客户端 Web 应用：`index.html` (~3400 行)。无构建系统、无依赖、无包管理。浏览器直接打开。

**工具名称：** PID 参数整定 / PID Tuning  
**版本：** v0.2  
**最后更新：** 2026-05-14（代码审查完成，ROI 修复清单已生成）  
**目标可用性：** 化工领域常用 PID 整定功能的 80–90%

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
- **Lambda 法**: Kc = T/[Kp·(λ+τ)]，Ti = T，Td = 0（PI）或 Td = τ/2（可选 PID）
- **SIMC 法**: Kc = (1/Kp)·T/(τc+τ)，Ti = min{T, 4(τc+τ)}
- **约束**: **λ ≥ τ（严格强制）**；违反时 `calc()` 提前返回并显示错误
- **SOPDT 特殊处理**:
  - Skogestad 半规则：T_eff = T1 + T2/2，τ_eff = τ + T2/2
  - 可选添加 Td = T2/2 消除第二阶
  - ⚠️ **当 T2 > T1（严重非对称）时，Td过度放大可能导致欠阻尼；检查仿真结果**

### IPDT 对象 (`obj==='ipdt'`)
- **公式**: G(s) = Ki·e^(-τs) / s，其中 Ki = (%PV/s) / (%OP)，单位：**s^{-1}**
- **Lambda 法**: Kc = (2λ+τ)/[Ki·(λ+τ)²]，Ti = 2λ+τ，**Td = 0（必须 PI）**
- **约束**:
  - **λ ≥ τ（强制）**；违反时提前返回
  - **Ki ≠ 0**（严格）；Ki < 0 应拒绝（积分速率必须与错误方向一致）
  - **Td = 0（硬编码）**，但可显示理论 Td = λτ/(2λ+τ) 作为信息
  - ⚠️ **上界检查：若计算 Td_theory > Ti，应警告"Td过大，无法实现"**

### Averaging Level 对象 (`obj==='avg'`)
- **公式**（Shinskey/Bialkowski）: Kc = sign(Ki)·dOP_max/dPV_max，Ti = 4·dPV_max/(|Ki|·dOP_max)
- **目的**: 缓冲罐液位平稳，不用于紧密控制
- **特点**: 无仿真、无鲁棒性指标
- ⚠️ **Ki 符号约定**: 应为正（液位上升 → 出流增加）；Ki < 0 应拒绝或警告

### λ < τ 约束的执行位置
- **`lmChg()` 函数**: 读取 τ（IPDT 从 `i_iptau`，其他从 `i_tau`）；若输入 λ < τ，立即设置 `i_lam = τ`
- **`calc()` 开始**: 若最终 λ < τ，显示 `err_lam_lt_tau` 并返回（计算中断）

---

## 已知问题与修复优先级

### 🔴 **高 ROI 修复（v0.3 计划）**

#### 1. 前馈补偿 τd vs τp 判断逻辑 [行 2120–2126]
**现状**: 阈值不对称，τd 需超过 τp 20% 才判为"完全可行"  
**工程标准**: τd > τp（任何超过都有预见性），≈τp（±10% 可接受），τd < τp（不可行）  
**修复建议**:
```javascript
// OLD:
if(taud>taup*1.2){ feasibility=t('ff_feas_ok'); }
// NEW:
if(taud>taup*1.05){ feasibility=t('ff_feas_ok'); }  // ±5% margin
else if(Math.abs(taud-taup)<=0.15*Math.max(taup,taud)){  // ±15%
  feasibility=t('ff_feas_par');
} else { feasibility=t('ff_feas_no'); }
```
**ROI**: 高（1–2 行修改，直接影响工程决策）

#### 2. IPDT Td 理论值缺上界检查 [行 1413–1419]
**现状**: 显示 Td_theory 但无范围验证  
**修复建议**:
```javascript
if(r.obj==='ipdt'&&r.lam>0&&r.tau>0){
  var tdTh=r.lam*r.tau/(2*r.lam+r.tau);
  if(tdTh>r.lTi*0.25){  // 若 Td > Ti*0.25，Series 不可行
    // 显示警告：Td 过大，建议用 ISA/Parallel，不要 Series
  }
}
```
**ROI**: 高（3–5 行，防止推荐不合理的 Td）

#### 3. Series PID 可行性完整性检查 [行 1096–1110]
**现状**: 仅检查 `Td/Ti ≤ 0.25`，但边界条件不完整  
**修复建议**:
```javascript
function seriesPidFeasible(ti,td){
  // 完全性检查
  if(ti<=0||isNaN(ti)||isNaN(td)||td<0) return false;
  if(4*td>ti) return false;  // Td/Ti > 0.25
  return true;
}
```
**ROI**: 中（确保输入验证自足）

#### 4. 串级时间尺度分离分级警告 [行 2082–2096]
**现状**: 仅二分（≥3 或 <3），无渐进警告  
**修复建议**:
```javascript
var ratio=oLam/iLam;
if(ratio>=3){ msg='✅ 充分分离'; }
else if(ratio>=2.5){ msg='⚠️ 接近分离界限，可接受但需验证'; }
else if(ratio>=2){ msg='❌ 分离不足，耦合风险'; }
else{ msg='❌ 严重不足，不可用'; }
```
**ROI**: 高（3–5 行，提供定量指导）

#### 5. Averaging Level Ki 符号检查 [行 1313–1320]
**现状**: 允许 Ki < 0，物理意义不清  
**修复建议**:
```javascript
var Ki=pf('i_avgki');
if(Ki<0){
  // 显示警告：液位控制的 Ki 应为正，请检查
  document.getElementById('avgWarn').innerHTML=t('avg_ki_sign_warn');
  return;
}
```
**ROI**: 低但简单（1–2 行，防止常见错误）

---

### 🟡 **中 ROI 修复（v0.3 或更晚）**

#### 6. IPDT Ki 单位与量级验证 [行 1298–1311]
**现状**: 无用户指引，Ki 易被输入错误的量级（如 0.0001 而实际应 0.003）  
**修复建议**:
- 在输入框旁添加 "计算示例" 按钮，自动填入范围 (0.001–1.0)
- 添加验证：若 Ki < 0.0001 或 > 10，显示量级警告
- 文档中补充公式推导：Ki = (ΔPV%/Δt) / (ΔOP%)

**ROI**: 中（5–10 行，但效果显著避免 30 倍错误）

#### 7. SOPDT T2 边界与过度放大 [行 1258–1288]
**现状**: 当 T2 > T1 时，Td = T2/2 导致 Kc 倍数过大  
**修复建议**:
```javascript
if(T2_raw>T_raw){  // 严重非对称检查
  document.getElementById('sopdt_warn').innerHTML=
    '⚠️ SOPDT: T2 > T1，闭环可能欠阻尼。仿真前请验证响应。';
}
```
**ROI**: 中（2–3 行警告，需配合仿真验证）

#### 8. CSV 识别负延迟 Fallback [行 1888–1891]
**现状**: 负延迟时使用启发式 fallback，无理论依据  
**修复建议**:
```javascript
if(tau<0){
  // 显示提示：可能是 IPDT，询问用户是否切换
  document.getElementById('csv_model_hint').innerHTML=
    '检测到延迟 < 0，建议改用 IPDT 模型。是否切换？';
  tau=0.01;  // fallback 以继续计算，但不应作为主结果
}
```
**ROI**: 中（3–5 行，提高 IPDT 识别率）

#### 9. Monte Carlo 采样下界动态化 [行 1159–1180]
**现状**: 下界硬编码 0.001s，对快速过程（T=0.01s）失偏  
**修复建议**:
```javascript
function scenarioPlant(r,seedObj){
  // 动态下界：过程时间尺度的 5%
  var tMin=Math.max(0.001, 0.05*Math.min(r.T,r.tau));
  var Traw=Math.max(tMin, (r.T_raw||r.T)*sT);
  var tauRaw=Math.max(tMin, (r.tau_raw||r.tau)*sTau);
  ...
}
```
**ROI**: 中（2–3 行，快过程包络精度）

---

### 🟢 **低 ROI 修复（可选）**

#### 10. 频域指标 Infinity 初始化与异常处理 [行 1658, 1689]
**现状**: 极端情况（无增益交叉或相位交叉）时显示 "∞"，用户无法区分  
**修复建议**: 添加显式边界检查和异常标记（如 "N/A" 或灰化）  
**ROI**: 低（5–10 行，仅影响边界情况）

---

## 功能完整度与行业对标

| 功能模块 | 状态 | 化工行业标准 | 我们的覆盖度 |
|---------|------|-----------|-----------|
| **基础整定** | ✅ | FOPDT PI/PID | ✅ ~95% |
| **SOPDT/二阶** | ✅ | Skogestad 半规则 | ✅ ~85%（需 T2 警告） |
| **积分过程 (IPDT)** | ✅ | Lambda + SIMC | ✅ ~80%（需 Ki 验证） |
| **缓冲罐液位** | ✅ | Shinskey/Bialkowski | ✅ ~90% |
| **闭环仿真** | ✅ | SP阶跃/负载/噪声 | ✅ ~95% |
| **鲁棒性指标** | ✅ | Ms/GM/PM/IAE | ✅ ~90%（需边界检查） |
| **CSV 识别** | ✅ | Smith 两点法 + LS | ✅ ~75%（负延迟处理弱） |
| **串级控制** | ✅ | 2层时间尺度分离 | ✅ ~80%（需分级警告） |
| **前馈补偿** | ✅ | Lead-Lag 补偿 | ✅ ~75%（τd vs τp 逻辑需改） |
| **DCS 厂商参数** | ✅ | 6+ 平台 | ✅ ~95% |
| **继电自整定** | ✅ | Åström-Hägglund | ✅ ~90% |
| **在线诊断** | ✅ | 振荡检测 + 诊断 | ✅ ~85% |

**总体现有**: ~86%（已达目标范围 80–90%）  
**推荐达成 90%**：完成上述 #1–#5 高 ROI 修复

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
| v0.2 | 2026-05 | 去除分析代码、版本号更新、术语统一（Rules → Methods）、Lambda/SIMC 优先级提升 |
| v0.1 | 2026-04 | 初始版本：13 条模板、FOPDT/SOPDT/IPDT、Lambda/SIMC、仿真、鲁棒性指标 |

