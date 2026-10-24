# 换热温度双滞后 PID / Two-lag heat-exchanger PID

证据 / Evidence: synthetic; no plant or vendor-block validation.

热容量和测温套管各提供一个滞后。PID 保留两个时间常数；PI 半规则简化与 PID 路径不可重复叠加。

Thermal mass and thermowell each contribute a lag. PID retains both constants; do not add the PI half-rule delay again on the PID path.

启用 D on PV 与 N=10，比较纯 PI；随后输入真实测量噪声，检查微分是否值得保留。

Use derivative-on-PV and N=10, compare PI, then enter measured noise to decide whether derivative remains useful.

## Lambda / ISA expected values

- lKc: 3.30969267139
- lTi: 140.000000000
- lTd: 17.1428571429

## 输入与原参数 / Inputs and as-found

Project: 05-temperature.project.json; separate open-loop data: 05-temperature.csv

原参数、厂家块核实、现场验证及批准：待填写。 / As-found, vendor verification, field observations and approval: pending.

低噪声合成数据并不证明现场温度信号适合微分。

Quiet synthetic data do not establish that the real temperature measurement supports derivative.

参数仅用于教学，不能直接作为现场下装批准。 / Teaching settings are not plant download approval.
