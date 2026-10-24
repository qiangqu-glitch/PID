# 温度—流量串级 / Temperature-flow cascade

证据 / Evidence: synthetic; no plant or vendor-block validation.

副回路 T=20 s、θ=2 s、K=.5；Lambda λ_i=6 s。副闭环约 8 s 与主额外死时间 5 s 合成为主回路设计延迟 13 s。

Inner T=20 s, theta=2 s, K=.5 and lambda_i=6 s. Its approximate 8 s closed-loop response plus 5 s outer extra delay gives 13 s outer design delay.

项目只加载主回路约简模型。到工具箱另填下表串级参数并运行双环仿真；预期副 Kc=5、Ti=20 s，主 Kc=3.84615、Ti=200 s，分离比 25。

The project loads only the reduced outer model. Enter the cascade table separately and run both loops: inner Kc=5, Ti=20 s; outer Kc=3.84615, Ti=200 s; separation ratio 25.

## Lambda / ISA expected values

- lKc: 3.84615384615
- lTi: 200.000000000
- lTd: 0.00000000000

## 输入与原参数 / Inputs and as-found

Project: 06-cascade.project.json; separate open-loop data: 06-cascade.csv

原参数、厂家块核实、现场验证及批准：待填写。 / As-found, vendor verification, field observations and approval: pending.

主 Kp 是主 PV/副 SP 的增益，不能从阀位→主 PV 的模型直接照抄。

Outer Kp is outer PV/inner SP, not the valve-to-outer-PV gain.

参数仅用于教学，不能直接作为现场下装批准。 / Teaching settings are not plant download approval.
