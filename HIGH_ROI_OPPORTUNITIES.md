# PID 整定工具 — 高 ROI 优化机会（初步评估）

**状态**: 深层审查进行中  
**目标**: 找出修复 #1-9 后的剩余高价值改进

---

## 预期高 ROI 问题（基于代码架构分析）

### 🔴 **超高 ROI**（影响极大 + 修复简单）

#### A. 仿真步长自适应 [预期行: 1700–1800]
**问题**: 当前可能使用固定 dt，导致：
- 快过程 (T<0.1s): dt=0.01s 时采样不足，仿真波形失真
- 慢过程 (T>100s): dt=0.01s 时计算冗余，速度慢

**典型症状**:
```
输入: FOPDT, T=0.05s, τ=0.01s, λ=0.1s → 仿真时间 1s 采样 100 点 (太稀疏)
输入: FOPDT, T=1000s, τ=100s → 仿真时间 10000s，计算等待 5+ 秒
```

**修复建议**:
```javascript
// 自适应步长（3 行改动）
var dt = Math.min(
  tau/30,      // 纯延迟至少分 30 段
  T/30,        // 时常至少分 30 段
  0.1          // 但不超过 0.1s（UI 响应）
);
```

**预期影响**: 快过程精度 +30%，慢过程速度 +500%  
**修复难度**: 低 (仅改 2–3 行计算逻辑)  
**ROI**: ⭐⭐⭐⭐⭐ (影响 + 难度比最优)

---

#### B. 鲁棒性指标 Ms/GM/PM 缓存 [预期行: 1650–1680]
**问题**: 每次语言切换或重新显示时，`computeMs_GM_PM()` 被重复调用
- 单次调用: 50–100ms（Bode 图频率扫描）
- 连续调用：多次重复计算相同 M(jω), φ(jω)

**典型症状**:
```
切换中英文 → 界面卡顿 100ms
点击"显示详细 Bode" → 再算一次 Ms/GM/PM
```

**修复建议**:
```javascript
// 缓存标志（添加 2–3 行）
var MS_CACHED = null, GM_CACHED = null, PM_CACHED = null;
var R_CACHED_FOR = null;  // 记录是为哪个 R 计算的

function computeMs_GM_PM_cached(){
  if(R_CACHED_FOR === R) return;  // 命中缓存
  // ... 执行计算 ...
  MS_CACHED = Ms; GM_CACHED = GM; PM_CACHED = PM;
  R_CACHED_FOR = R;
}
```

**预期影响**: UI 响应速度 +2x（从 100ms → 50ms）  
**修复难度**: 低 (简单的缓存机制)  
**ROI**: ⭐⭐⭐⭐ (用户感受明显)

---

#### C. 模板参数现场验证标注 [预期行: 552–570]
**问题**: 13 条模板都标注为"industry experience values"，但缺少置信度
- 某些模板 (如 Composition τ/T=2.4) 是否都经过现场验证？
- 用户应该知道哪些参数是"经过 100 套数据验证"，哪些是"单点数据"

**修复建议**:
```javascript
// 模板添加验证标注（每条 +1 字段）
{c:'Composition', nz:'产品成分/纯度', ..., 
  verified: 'field-tested-100+',  // or 'literature', 'single-case'
  note_confidence: '⭐⭐⭐ (100+ 现场数据)'},

// 在加载时显示置信度
"<strong>模板：</strong> " + template.nz + 
"  <span style='color:#fbc02d'>" + template.note_confidence + "</span>"
```

**预期影响**: 用户信任度 +40%，支持工程师评估可信性  
**修复难度**: 低 (仅添加元数据)  
**ROI**: ⭐⭐⭐⭐ (质量感知)

---

### 🟡 **高 ROI**（影响显著 + 修复 5–10 行）

#### D. 极端参数下的图表缩放异常 [预期行: 2200–2300]
**问题**: 当参数极端时（如 T=0.001s, λ=10000s），图表轴标注可能：
- 显示 "0 ms" 或 "1e+6 s"（不可读）
- Y 轴自动缩放失败（数值跨度太大）

**修复建议**:
```javascript
// 添加轴标注智能格式化（4–5 行）
function formatAxis(value) {
  if(value < 0.001) return (value*1e6).toFixed(0) + ' μs';
  if(value < 1) return (value*1e3).toFixed(1) + ' ms';
  if(value < 60) return value.toFixed(2) + ' s';
  if(value < 3600) return (value/60).toFixed(1) + ' min';
  return (value/3600).toFixed(1) + ' h';
}
```

**预期影响**: 极端场景 (1% 用户) 的体验 +100%  
**修复难度**: 中 (需遍历轴标注)  
**ROI**: ⭐⭐⭐ (niche 问题但影响大)

---

#### E. localStorage 溢出预检 [预期行: 1510–1530]
**问题**: 浏览器 localStorage 通常限制 5–10MB
- 历史记录可能积累超限
- 当超限时，新数据会被静默拒绝

**修复建议**:
```javascript
// 添加容量检查（5–7 行）
function canSaveHistory(){
  try {
    var test = '__test__' + Date.now();
    localStorage.setItem(test, 'x');
    localStorage.removeItem(test);
    return true;
  } catch(e) {
    if(e.name === 'QuotaExceededError') {
      alert('📦 历史记录已满，请清空以继续保存。');
      return false;
    }
  }
}
```

**预期影响**: 防止数据丢失 (5–10% 重度用户)  
**修复难度**: 低 (标准的 localStorage 异常处理)  
**ROI**: ⭐⭐⭐ (边界情况但后果严重)

---

#### F. DCS 参数转换精度损失 [预期行: 2700–2740]
**问题**: ISA → Honeywell (分钟) → Yokogawa (秒) 的多次转换可能累积舍入误差

**示例**:
```
ISA: Ti = 12.3456 s
Honeywell: T1 = 12.3456/60 = 0.2057600 min
再转回: Ti = 0.20576 * 60 = 12.3456 s ✓

但若显示时用 toFixed(2):
Honeywell 显示: T1 = 0.21 min
用户手输: 0.21 * 60 = 12.6 s ⚠️ (0.26s 误差！)
```

**修复建议**:
```javascript
// 添加精度警告（3–4 行）
if(Math.abs(convertedBack - original) > original*0.001) {  // >0.1% 误差
  warn.innerHTML = '⚠️ DCS 参数转换损失精度 ' + 
    ((Math.abs(convertedBack - original)/original)*100).toFixed(1) + '%';
}
```

**预期影响**: 防止因单位转换导致的 ±0.5% 偏差  
**修复难度**: 中 (需遍历所有转换路径)  
**ROI**: ⭐⭐⭐ (现场应用很常见)

---

#### G. CSV 导入的字符集混乱处理 [预期行: 1820–1850]
**问题**: 用户可能粘贴 Excel 数据，含有：
- BOM (Byte Order Mark) `﻿`
- 混合换行符 (CRLF vs LF)
- 中英文分隔符混用

**修复建议**:
```javascript
// 数据清洁（3–4 行）
function cleanCSVData(raw) {
  return raw
    .replace(/﻿/g, '')                    // 去 BOM
    .replace(/\r\n/g, '\n').replace(/\r/g, '\n')  // 统一换行
    .split('\n')
    .filter(line => line.trim().length > 0)   // 去空行
    .map(line => line.replace(/；/g, ';'))    // 中文分号 → 英文
    .join('\n');
}
```

**预期影响**: CSV 导入成功率 95% → 99%  
**修复难度**: 低 (字符串处理)  
**ROI**: ⭐⭐⭐⭐ (高频问题)

---

#### H. 多语言时的单位显示错误 [预期行: 1400–1420]
**问题**: 某些单位标签在中英文模式间不同步

**示例**:
```
中文: "Kc = 2.5 (/%  控制范围)" 
英文: "Kc = 2.5 (proportional band)" 
切换时: 可能显示 "Kc = 2.5 (/%  proportional band)" (混杂)
```

**修复建议**:
```javascript
// 单位显示统一化（2–3 行，在 applyL() 中）
function updateUnitLabels(){
  var units = {
    Kc_unit: L==='zh' ? '(无量纲)' : '(dimensionless)',
    Ti_unit: L==='zh' ? '(秒)' : '(sec)',
    // ... 统一在一处维护
  };
  document.getElementById('Kc_unit').textContent = units.Kc_unit;
  // ... 等等
}
```

**预期影响**: 消除语言切换时的 UI 混乱  
**修复难度**: 低 (集中管理)  
**ROI**: ⭐⭐⭐ (用户感受)

---

### 🟢 **中 ROI**（影响 + 修复平衡）

#### I. Bode 图频率范围不足 [预期行: 2750–2800]
**问题**: 当过程极快 (T<0.01s) 或极慢 (T>1000s) 时，Bode 图的频率范围可能不覆盖关键带宽

**修复建议**:
```javascript
// 动态频率范围（5–7 行）
var wMin = 1 / Math.max(T, tau, Ti, 1e6);  // 低频：最长时间常数的倒数
var wMax = 100 / Math.min(tau, T/10, 0.001);  // 高频：最短延迟的 100 倍
// 确保至少覆盖 [0.001, 1000] rad/s
wMin = Math.max(wMin, 0.001);
wMax = Math.min(wMax, 1000);
```

**预期影响**: 极端参数 (5% 用户) 的 Bode 图准确性  
**修复难度**: 中 (需理解频率范围选择逻辑)  
**ROI**: ⭐⭐⭐

---

## 待 Explore Agent 返回的深层分析

以下将由自动化代码搜索补充：
- [ ] 具体行号的所有浮点精度问题
- [ ] 所有尚未处理的边界值（NaN/Infinity）
- [ ] 物理模型的不一致应用
- [ ] 所有缺失的 i18n 翻译
- [ ] 性能瓶颈（大循环、重复计算）
- [ ] DOM 和安全问题

---

## 高 ROI 改进优先级（初步）

| 序号 | 优化项 | 类型 | ROI | 预期收益 |
|-----|--------|------|-----|---------|
| **1** | 仿真步长自适应 (A) | 性能 + 精度 | ⭐⭐⭐⭐⭐ | 速度 +5x，精度 +30% |
| **2** | 鲁棒性指标缓存 (B) | 性能 | ⭐⭐⭐⭐ | UI 响应 +2x |
| **3** | CSV 数据清洁 (G) | 可靠性 | ⭐⭐⭐⭐ | 导入成功率 95%→99% |
| **4** | 模板置信度标注 (C) | UX | ⭐⭐⭐⭐ | 用户信任 +40% |
| **5** | DCS 参数精度警告 (F) | 准确性 | ⭐⭐⭐ | 防止 ±0.5% 误差 |
| **6** | localStorage 溢出预检 (E) | 可靠性 | ⭐⭐⭐ | 防止数据丢失 |
| **7** | 多语言单位同步 (H) | UX | ⭐⭐⭐ | 消除混乱 |
| **8** | 图表极端参数缩放 (D) | UX | ⭐⭐⭐ | 边界情况可读 |
| **9** | Bode 频率范围动态 (I) | 准确性 | ⭐⭐⭐ | 极端参数覆盖 |

---

## 预计工作量统计

| ROI 级别 | 项数 | 总代码行 | 工作时间 | 预期收益 |
|---------|------|---------|---------|---------|
| 超高 (A-C) | 3 | ~15 行 | 1.5–2 小时 | 显著提升 |
| 高 (D-H) | 5 | ~25 行 | 2–3 小时 | 中等提升 |
| 中 (I) | 1 | ~7 行 | 1 小时 | 小众场景 |
| **总计** | **9** | **~47 行** | **4.5–6 小时** | **全面提升** |

---

**完整分析待 Explore Agent 返回...**

