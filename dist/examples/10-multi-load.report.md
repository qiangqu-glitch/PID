# 不同负荷的共同鲁棒参数 / Common tuning across loads

证据 / Evidence: synthetic; no plant or vendor-block validation.

低中高负荷 K 分别 .6、1、1.6，T 与 θ 也改变。一组常规工况参数不代表覆盖所有负荷。

Low/normal/high loads have K=.6,1,1.6 and different lag/delay. Nominal tuning does not cover every load.

项目含三个工况模型。运行多工况鲁棒 PI，目标 Ms/Mt=1.4，逐行检查约束和时间响应；CSV只表示正常工况。

The project includes three operating models. Run robust PI at Ms/Mt target 1.4; inspect every constraint and response. CSV represents nominal load only.

## Lambda / ISA expected values

- lKc: 1.14285714286
- lTi: 60.0000000000
- lTd: 0.00000000000

## 输入与原参数 / Inputs and as-found

Project: 10-multi-load.project.json; separate open-loop data: 10-multi-load.csv

原参数、厂家块核实、现场验证及批准：待填写。 / As-found, vendor verification, field observations and approval: pending.

只看平均性能、忽略最差工况，或把模型增益符号变化当成普通增益调度。

Do not average away the worst case or treat a gain-sign reversal as ordinary scheduling.

参数仅用于教学，不能直接作为现场下装批准。 / Teaching settings are not plant download approval.
