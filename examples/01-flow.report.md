# 合成气流量 PI / Syngas flow PI

证据 / Evidence: synthetic; no plant or vendor-block validation.

流量通常有较快的一阶响应，但调节阀、压差与测量滤波会限制可用带宽。本例是局部稳定工况模型，所有数据均以量程百分数表示。

Flow often has a fast first-order response, but valve dynamics, pressure drop and filtering limit usable bandwidth. This is a local stable model; every data signal is in percent of span.

先核对控制周期 0.1 s，再比较 Lambda/SIMC 的噪声与 OP 动作。将执行周期改为 1 s 重算，解释为什么需要更保守的设置。

Confirm the 0.1 s execution period, then compare noise and OP movement for Lambda/SIMC. Change the period to 1 s, recalculate and explain the slower usable bandwidth.

## Lambda / ISA expected values

- lKc: 1.96078431373
- lTi: 4.00000000000
- lTd: 0.00000000000

## 输入与原参数 / Inputs and as-found

Project: 01-flow.project.json; separate open-loop data: 01-flow.csv

原参数、厂家块核实、现场验证及批准：待填写。 / As-found, vendor verification, field observations and approval: pending.

不要把合成 CSV 的记录间隔当作 PID 执行周期。

Do not replace the PID execution period with the synthetic CSV logging interval.

参数仅用于教学，不能直接作为现场下装批准。 / Teaching settings are not plant download approval.
