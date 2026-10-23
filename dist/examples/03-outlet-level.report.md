# 出口阀液位负增益 / Negative-gain outlet level

证据 / Evidence: synthetic; no plant or vendor-block validation.

出口阀开大增加出流，液位斜率变负。这决定闭环总方向，不能通过取绝对值抹掉。

Opening the outlet valve increases outflow and drives a negative level slope. This determines the loop sign; taking an absolute value loses essential physics.

确认 Ki<0、Kc<0 和正作用含义一致；在报告中记录出口阀到液位的方向链。

Confirm Ki<0, Kc<0 and direct action; record the complete outlet-command-to-level sign chain in the report.

## Lambda / ISA expected values

- lKc: -28.6160249740
- lTi: 27.5000000000
- lTd: 0.00000000000

## 输入与原参数 / Inputs and as-found

Project: 03-outlet-level.project.json; separate open-loop data: 03-outlet-level.csv

原参数、厂家块核实、现场验证及批准：待填写。 / As-found, vendor verification, field observations and approval: pending.

气开/气关和控制器正反作用不是同一个概念。

Air action/fail position and controller direct/reverse action are different facts.

参数仅用于教学，不能直接作为现场下装批准。 / Teaching settings are not plant download approval.
