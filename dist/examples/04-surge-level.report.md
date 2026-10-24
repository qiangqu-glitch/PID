# 灰水缓冲罐平均液位 / Grey-water surge inventory

证据 / Evidence: synthetic; no plant or vendor-block validation.

缓冲罐利用库存吸收入流变化，目标是平稳出流而非紧跟液位 SP。允许偏离 20 点、等效入流变化 10 OP 点。

A surge vessel absorbs inflow changes through inventory; smooth outflow matters more than tight SP tracking. Allow 20 level points for a 10-OP-point equivalent inflow change.

查看动态校核：理想液位峰值约 14.715 点，出流峰值变化约 11.353 点；再核对实际液位和阀门余量。CSV 是积分物理演示，不是平均液位闭环验证。

Inspect the ideal check: level peak about 14.715 points and peak outflow change about 11.353 points; verify physical headroom. The CSV illustrates integrating inventory, not closed-loop averaging validation.

## Lambda / ISA expected values

- lKc: -0.500000000000
- lTi: 1600.00000000
- lTd: 0.00000000000

## 输入与原参数 / Inputs and as-found

Project: 04-surge-level.project.json; separate open-loop data: 04-surge-level.csv

原参数、厂家块核实、现场验证及批准：待填写。 / As-found, vendor verification, field observations and approval: pending.

d_max 是折算入流变化，不是允许阀门行程；不能忽略初始液位和限幅。

d_max is equivalent inflow change, not allowed valve travel; initial level and saturation still matter.

参数仅用于教学，不能直接作为现场下装批准。 / Teaching settings are not plant download approval.
