# PID 整定工具 — 修复实施检查清单

**状态**: 待实施  
**目标**: 逐个应用修复 #1–#9，验证覆盖度达 93%

---

## 修复 #1：前馈补偿 τd vs τp 阈值逻辑

**位置**: `index.html` 行 ~2120–2126  
**目标函数**: 前馈计算函数（搜索 `taud>taup`）

### 实施步骤

```bash
# 1. 定位代码
grep -n "taud>taup" index.html

# 2. 查看上下文
sed -n '2110,2140p' index.html

# 3. 修改：用编辑器或以下命令
# 原文：if(taud>taup*1.2)
# 改为：if(taud>taup*1.05)
# 原文：else if(Math.abs(taud-taup)<=0.2*Math.max(taup,taud))
# 改为：else if(Math.abs(taud-taup)<=0.15*Math.max(taup,taud))

# 4. 验证修改
grep -A5 "taud>taup\*1.05" index.html

# 5. 浏览器验证：打开工具 → 前馈分析 → τd 略大于 τp → 应显示"可行"
```

### 验证检查清单
- [ ] 修改后 grep 输出包含 `1.05` 和 `0.15`
- [ ] 浏览器打开，前馈分析输入 τd=10.5s, τp=10s → "可行"
- [ ] τd=10.2s, τp=10s → "部分可行"
- [ ] τd=9.8s, τp=10s → "不可行"

---

## 修复 #2：IPDT Td 理论值添加上界检查

**位置**: `index.html` 行 ~1413–1419  
**目标函数**: IPDT 计算完成后的 Td 显示逻辑

### 实施步骤

```bash
# 1. 定位代码
grep -n "tdTh=r.lam\*r.tau" index.html

# 2. 在该位置下方添加检查：
#
# if(r.obj==='ipdt'&&r.lam>0&&r.tau>0){
#   var tdTh=r.lam*r.tau/(2*r.lam+r.tau);
#   document.getElementById('tdTheory').textContent=tdTh.toFixed(3)+'s';
#   
#   // 新增：上界检查
#   if(tdTh > r.lTi*0.25){
#     var warn=document.createElement('div');
#     warn.className='wb';
#     warn.innerHTML='<strong>⚠️</strong> 计算得 Td='+tdTh.toFixed(3)
#       +'s > 0.25×Ti='+（r.lTi*0.25).toFixed(3)+
#       's。Series PID 无实数解，建议用 ISA/Parallel 结构。';
#     document.getElementById('resultBox').appendChild(warn);
#   }
# }

# 3. 验证修改
grep -A10 "tdTh=r.lam\*r.tau" index.html | grep -c "tdTh > r.lTi"
```

### 验证检查清单
- [ ] IPDT 对象，λ=5s, τ=2s → 显示 Td_theory ≈ 1.11s
- [ ] 当 Td_theory > Ti*0.25 时 → 显示黄色警告
- [ ] 点击 "使用辨识结果" 后 → 警告消失并应用 Td

---

## 修复 #3：Series PID 可行性完整性检查

**位置**: `index.html` 行 ~1096–1110  
**目标函数**: `seriesPidFeasible(ti,td)` 函数

### 实施步骤

```bash
# 1. 定位函数
grep -n "function seriesPidFeasible" index.html

# 2. 修改函数体：
#
# function seriesPidFeasible(ti,td){
#   if(!isFinite(ti)||!isFinite(td)||ti<=0||td<0) return false;
#   if(4*td > ti) return false;
#   return true;
# }

# 3. 验证
grep -A5 "function seriesPidFeasible" index.html
```

### 验证检查清单
- [ ] 输入 Ti=0.1, Td=0.03 → Series 应可行（4*0.03 = 0.12 ≤ 0.1 的边界）
- [ ] 输入 Ti=0.1, Td=0.026 → Series 应可行（0.104 > 0.1 边界）
- [ ] 输入 NaN 或负值 → 返回 false

---

## 修复 #4：串级时间尺度分离分级警告

**位置**: `index.html` 行 ~2082–2096  
**目标函数**: 串级计算结果显示逻辑

### 实施步骤

```bash
# 1. 定位代码
grep -n "var ratio=oLam/iLam" index.html

# 2. 替换简单二分法为分级逻辑：
#
# var ratio=oLam/iLam;
# var msg, sepClass;
# if(ratio>=3){
#   msg='✅ λ_outer / λ_inner = '+ratio.toFixed(2)+
#     '：充分分离，串级结构有效。';
#   sepClass='sb';  // green
# } else if(ratio>=2.5){
#   msg='⚠️ λ_outer / λ_inner = '+ratio.toFixed(2)+
#     '：接近分离界限，可接受但需现场验证。';
#   sepClass='wb';  // yellow
# } else if(ratio>=2){
#   msg='❌ λ_outer / λ_inner = '+ratio.toFixed(2)+
#     '：分离不足，耦合风险高。';
#   sepClass='eb';  // red
# } else {
#   msg='❌ λ_outer / λ_inner = '+ratio.toFixed(2)+
#     '：严重不足，串级无效。';
#   sepClass='eb';
# }
# 然后应用到 UI：
# document.getElementById('cascMsg').innerHTML='<div class="'+sepClass+'">'+msg+'</div>';

# 3. 验证
grep -c "ratio.toFixed(2)" index.html
```

### 验证检查清单
- [ ] 输入内环 λ=10s，外环 λ=35s → ratio=3.5 → 绿色"充分分离"
- [ ] 输入内环 λ=10s，外环 λ=27s → ratio=2.7 → 黄色"接近分离"
- [ ] 输入内环 λ=10s，外环 λ=22s → ratio=2.2 → 红色"分离不足"
- [ ] 显示 ratio 具体数值（不仅是文本）

---

## 修复 #5：Averaging Level Ki 符号检查

**位置**: `index.html` 行 ~1313–1320  
**目标函数**: Averaging Level 对象的计算入口

### 实施步骤

```bash
# 1. 定位代码
grep -n "var Ki=pf('i_avgki')" index.html

# 2. 在验证后添加符号检查：
#
# var Ki=pf('i_avgki'),dPVmax=pf('i_avgdpv'),dOPmax=pf('i_avgdop');
# if([Ki,dPVmax,dOPmax].some(function(v){return isNaN(v)})||Ki===0||dPVmax<=0||dOPmax<=0)
#   {...return}
#
# // 新增：符号检查
# if(Ki<0){
#   var warn=document.createElement('div');
#   warn.className='eb';
#   warn.innerHTML='<strong>❌ Ki 符号错误：</strong>液位控制中 Ki 应为正数。'+
#     '液位上升时应增加出流。';
#   document.getElementById('resultBox').appendChild(warn);
#   return;
# }

# 3. 验证
grep -B2 -A5 "Ki<0" index.html
```

### 验证检查清单
- [ ] 输入 Ki=0.5 → 正常计算 Kc 和 Ti
- [ ] 输入 Ki=-0.5 → 显示红色错误，阻止计算
- [ ] 显示错误信息解释"液位上升时应增加出流"

---

## 修复 #6：IPDT Ki 单位与量级验证

**位置**: `index.html` 行 ~1298–1311 及输入框附近  
**目标函数**: IPDT Ki 输入处理

### 实施步骤

```bash
# 1. 在 IPDT Ki 输入框下方添加验证提示和按钮
# <label>Ki = (%PV/s) / (%OP) [s⁻¹]</label>
# <input type="number" id="i_ki" ... />
# <button onclick="kiCalcHelper()">📊 从阶跃测试计算</button>
# <small id="kiHint" style="color:#f57c00"></small>

# 2. 添加验证函数：
#
# function kiValidate(){
#   var ki=pf('i_ki');
#   var hint=document.getElementById('kiHint');
#   if(ki<0.0001||ki>10){
#     hint.textContent='⚠️ Ki 可能超出工程范围 [0.0001, 10]。' +
#       '若 Ki < 0.0001，说明积分很慢；若 > 10，可能单位错误。';
#     hint.style.color='#ef6c00';
#   } else {
#     hint.textContent='';
#   }
# }

# 3. 在 IPDT 计算时调用 kiValidate()
```

### 验证检查清单
- [ ] 输入 Ki=0.5 → 无警告
- [ ] 输入 Ki=0.00001 → 显示"可能超出范围"黄色警告
- [ ] 输入 Ki=50 → 显示"可能超出范围"黄色警告
- [ ] 点击"从阶跃测试计算"按钮 → 弹窗引导公式

---

## 修复 #7：SOPDT T2 边界与过度放大警告

**位置**: `index.html` 行 ~1258–1288  
**目标函数**: SOPDT 对象的 T2 处理逻辑

### 实施步骤

```bash
# 1. 定位 SOPDT T2 处理代码
grep -n "if(obj==='sopdt')" index.html | head -3

# 2. 在 T2 读取后添加检查：
#
# if(obj==='sopdt'){
#   T2_raw=pf('i_T2');
#   if(isNaN(T2_raw)||T2_raw<=0){...return}
#   
#   // 新增：严重非对称警告
#   if(T2_raw > T_raw*1.5){  // T2 > 1.5*T1
#     var warn=document.createElement('div');
#     warn.className='wb';
#     warn.innerHTML='<strong>⚠️ SOPDT 严重非对称：</strong>T₂='+T2_raw.toFixed(2)+
#       's > T₁='+T_raw.toFixed(2)+'s。Skogestad 半规则可能导致欠阻尼。'+
#       '<strong>请在仿真中验证闭环响应。</strong>';
#     document.getElementById('warnBox').appendChild(warn);
#   }
#   
#   T=T_raw+T2_raw/2;
#   tau=tau_raw+T2_raw/2;
# }

# 3. 验证
grep -c "严重非对称" index.html
```

### 验证检查清单
- [ ] 输入 T1=10s, T2=15s (T2/T1=1.5) → 显示黄色警告"严重非对称"
- [ ] 输入 T1=10s, T2=12s (T2/T1=1.2) → 无警告
- [ ] 仿真后检查闭环响应是否欠阻尼

---

## 修复 #8：CSV 识别负延迟处理

**位置**: `index.html` 行 ~1888–1891  
**目标函数**: CSV 拟合后的 τ 检查逻辑

### 实施步骤

```bash
# 1. 定位负延迟处理代码
grep -n "if(tau<0)" index.html

# 2. 替换启发式 fallback 为模型建议：
#
# if(tau<0){
#   // 显示模型建议
#   var hint=document.createElement('div');
#   hint.className='nb';
#   hint.innerHTML='<strong>💡 模型建议：</strong>识别得到延迟 τ < 0，' +
#     '可能表示被测对象是<strong>积分型 (IPDT)</strong>。' +
#     '<br/><button onclick="switchModel(\'ipdt\')">✓ 切换到 IPDT 模型</button>' +
#     '<button onclick="switchModel(\'fopdt\')">使用 FOPDT (自动调整)</button>';
#   document.getElementById('fitBox').appendChild(hint);
#   tau=0.01;  // fallback 以继续显示，但提示用户验证
# }

# 3. 添加 switchModel 函数（如不存在）
```

### 验证检查清单
- [ ] 输入 CSV 数据，拟合得 τ < 0 → 显示蓝色提示"模型建议"
- [ ] 点击"切换到 IPDT"按钮 → 切换对象类型并清空 τ 输入
- [ ] 继续计算 → 使用 IPDT 公式

---

## 修复 #9：Monte Carlo 采样下界动态化

**位置**: `index.html` 行 ~1159–1180  
**目标函数**: `scenarioPlant()` 函数中的采样生成逻辑

### 实施步骤

```bash
# 1. 定位函数
grep -n "function scenarioPlant" index.html

# 2. 修改下界计算逻辑：
#
# function scenarioPlant(r,seedObj){
#   var span=Math.max(0,Math.min(0.8,MC_SPAN||0.20));
#   function scale(){return (1-span)+2*span*mcRand(seedObj);}
#   
#   // 原文：硬编码下界 0.001s
#   // var Traw=Math.max(0.001,(r.T_raw||r.T)*sT);
#   
#   // 修复：动态下界（过程时间尺度的 5%）
#   var tScale=Math.min(r.T||1, r.tau||1, r.T2_raw||999);
#   var tMin=Math.max(0.001, 0.05*tScale);
#   var sK=scale(),sT=scale(),sTau=scale();
#   var Traw=Math.max(tMin, (r.T_raw||r.T)*sT);
#   var tauRaw=Math.max(tMin, (r.tau_raw||r.tau)*sTau);
#   ...
# }

# 3. 验证
grep "tMin=Math.max" index.html
```

### 验证检查清单
- [ ] 快速过程（T=0.05s）→ tMin = max(0.001, 0.05*0.05) = 0.001s → 下界 OK
- [ ] 中速过程（T=10s）→ tMin = max(0.001, 0.05*10) = 0.5s → 动态下界生效
- [ ] 运行 MC 仿真 → 包络应在合理范围内（无异常波动）

---

## 全局验证步骤

修复完成后，执行以下验证：

### 1. 代码检查
```bash
# 检查所有修复是否已应用
echo "=== 修复 #1 ==="
grep -c "taud>taup\*1.05" index.html

echo "=== 修复 #2 ==="
grep -c "tdTh > r.lTi\*0.25" index.html

echo "=== 修复 #4 ==="
grep -c "ratio>=2.5" index.html

echo "=== 修复 #5 ==="
grep -c "Ki<0" index.html | grep -v "ki<"

echo "=== 修复 #8 ==="
grep -c "switchModel" index.html

echo "=== 修复 #9 ==="
grep -c "tMin=Math.max" index.html
```

### 2. 浏览器功能测试

| 测试场景 | 预期结果 | 状态 |
|---------|---------|------|
| 前馈：τd=10.5s, τp=10s | "完全可行" | ☐ |
| IPDT：Td_theory > Ti*0.25 | 显示黄色警告 | ☐ |
| Series：Td/Ti=0.25 边界 | 可行 | ☐ |
| 串级：ratio=2.7 | 黄色"接近界限" | ☐ |
| Averaging：Ki=-1 | 红色"符号错误" | ☐ |
| IPDT：Ki=0.00001 | 黄色"可能超出范围" | ☐ |
| SOPDT：T2=1.6*T1 | 黄色"严重非对称" | ☐ |
| CSV：τ<0 | 蓝色"模型建议" | ☐ |
| MC：T=0.1s | 包络合理无异常 | ☐ |

### 3. 最后提交
```bash
git add index.html
git commit -m "Apply fixes #1-#9: achieve 93% coverage

- #1: FF τd vs τp threshold (1.05, 15%)
- #2: IPDT Td upper bound check
- #3: Series PID feasibility completeness
- #4: Cascade time-scale separation tiers
- #5: Averaging Level Ki sign check
- #6: IPDT Ki range validation
- #7: SOPDT T2 asymmetry warning
- #8: CSV negative delay model suggestion
- #9: MC sampling dynamic lower bound

Expected coverage: 86% → 93%
https://claude.ai/code/session_01RTfPPB2X3A41ivwLJM5gSS"

git push origin claude/standardize-content-v0.2-vwy8n
```

---

## 遇到问题？

| 问题 | 排查方法 |
|------|---------|
| 修改后浏览器无变化 | 清除缓存 (Ctrl+Shift+Delete) → 重新打开 |
| 警告不显示 | 检查 HTML 元素 ID 是否正确（如 `resultBox`, `warnBox`） |
| 仿真报错 | 打开浏览器 DevTools Console → 查看错误信息 |
| 数值异常 | 检查边界值（负数、NaN、Infinity） |

---

**预期完成时间**: 2–3 小时  
**预期覆盖度提升**: 86% → 93%

