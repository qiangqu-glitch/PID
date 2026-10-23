# 蒸汽负荷前馈 / Steam-load feedforward

证据 / Evidence: synthetic; no plant or vendor-block validation.

操纵通道 1.2/(60s+1)、延迟10 s；扰动通道 .6/(30s+1)、延迟20 s。比值给出前馈 −.5·(60s+1)/(30s+1)·exp(−10s)。

Manipulated path is 1.2/(60s+1) with 10 s delay; disturbance path .6/(30s+1) with 20 s delay. Their ratio gives feedforward -.5*(60s+1)/(30s+1)*exp(-10s).

项目与 CSV 只对应操纵通道。工具箱分别填两个通道；把扰动延迟依次改为10和5 s，观察可实现与需要预览的区别。

Project/CSV represent the manipulated path only. Enter both channels in the toolbox, then change disturbance delay to 10 and 5 s to distinguish causal cancellation from required preview.

## Lambda / ISA expected values

- lKc: 1.23456790123
- lTi: 60.0000000000
- lTd: 0.00000000000

## 输入与原参数 / Inputs and as-found

Project: 07-feedforward.project.json; separate open-loop data: 07-feedforward.csv

原参数、厂家块核实、现场验证及批准：待填写。 / As-found, vendor verification, field observations and approval: pending.

未知未来扰动不能靠 Smith 普遍变成已知；前馈测量位置和单位必须明确。

Smith cannot universally reveal future unknown disturbances; establish the disturbance sensor location and units.

参数仅用于教学，不能直接作为现场下装批准。 / Teaching settings are not plant download approval.
