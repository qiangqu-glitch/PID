# 控制块换算证据 / Controller conversion evidence

本轮验证的是通用归一化公式，不是全部厂家控制块的现场适配。Profiles describe assumed equations, not certified vendor compatibility.

| 范围 / Scope | 本轮证据 / Evidence | 尚需核实 / Remaining |
|---|---|---|
| 通用 ISA / Generic ISA | Kc, Ti(s), Td(s), direction conventions | 实际信号量程、执行周期 / real scaling and period |
| 通用并联 / Generic parallel | Kp=Kc, Ki=Kc/Ti, Kd=Kc Td, s/min scaling | 厂商滤波与递推式 / actual filter and recurrence |
| 通用串联 / Generic series | 无滤波形式的代数换算与 Ti≥4Td 可表示性 / unfiltered algebra and representability | 滤波后精确等价、跟踪 / filtered equivalence and tracking |
| 通用 PB/min、rep/min | 案例12：Kc=3.25203252, Ti=120 s → PB=30.75%, Ti=2 min, Reset=.5 rep/min | 不能按参数名自动套用 / names alone are insufficient |
| DeltaV, Honeywell, Yokogawa, Siemens, ABB, Foxboro, Rockwell | 本仓库配置假设和单位换算；未取得对应版本完整手册进行本轮独立核对 / configured assumptions only | 型号、版本、块名、算法选项、滤波、SP处理、正反作用、跟踪语义 / exact version and options |
| SUPCON, HollySys | 明确保持待核实 / remains unverified | 对应版本厂家手册及组态 / applicable manuals and configuration |

每个现场实例应记录：产品及版本、块名、控制方程、单位、量程、作用方向、微分位置/滤波、外部复位/跟踪、实际执行周期、手册页码。缺资料时不填“已核实”。
For each real installation record the exact product/version, block, equation, units, scaling, action, derivative/filter, external reset/tracking, execution period and manual page. Missing evidence remains pending.

案例报告的“待验证”不因数学换算通过而自动升级为“现场通过”。Passing generic conversion tests does not establish field validation.

配置元数据显式区分 `generic-equation` 和 `configured-assumption`；当前厂家配置的 `manual`、`blockVersion` 保持空值，表示没有完成特定版本核实。通用数学换算与现场验证分开。
