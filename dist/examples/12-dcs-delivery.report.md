# DCS 换算、报告与回退 / DCS conversion, report and rollback

证据 / Evidence: synthetic; no plant or vendor-block validation.

本例归一化 K=.6；纯延迟20 s、周期1 s，λ=41 s。ISA Kc=3.25203252、Ti=120 s；通用PB分钟模式为30.75%、2 min。

Normalized K=.6, pure delay 20 s, period 1 s, lambda 41 s give ISA Kc=3.25203252, Ti=120 s. Generic PB/min form gives 30.75% and 2 min.

记录原参数；分别核对通用PB/min与重复次数/分模式，后者 Reset=.5 rep/min。生成双语报告，写明仍需核对实际厂家控制块。

Record as-found settings; compare generic PB/min and repeats/min forms. Reset is .5 rep/min in the latter. Build reports and record that the actual vendor block still requires verification.

## Lambda / ISA expected values

- lKc: 3.25203252033
- lTi: 120.000000000
- lTd: 0.00000000000

## 输入与原参数 / Inputs and as-found

Project: 12-dcs-delivery.project.json; separate open-loop data: 12-dcs-delivery.csv

原参数、厂家块核实、现场验证及批准：待填写。 / As-found, vendor verification, field observations and approval: pending.

把2 min误填成2 rep/min会相差4倍积分速率；品牌名称不能代替算法手册。

Entering 2 rep/min instead of 2 min multiplies integral rate by four. A brand name is not an algorithm manual.

参数仅用于教学，不能直接作为现场下装批准。 / Teaching settings are not plant download approval.
