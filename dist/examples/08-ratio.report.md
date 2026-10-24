# 氧量—给料比值的单位基准 / Oxygen-feed ratio bases

证据 / Evidence: synthetic; no plant or vendor-block validation.

本例 R=.8 仅演示任意教学物料的单位换算，不是推荐氧煤比。主动量量程100、从动量量程80，归一化比值增益为1。

R=.8 is an arbitrary teaching ratio, not a recommended oxygen/coal ratio. Wild-flow span 100 and controlled-flow span 80 give normalized ratio gain 1.

工具箱填 R=.8、主动量程100、从动量程80、主动测量60%，预期从动 SP=60%。项目仅是从动流量 PI。另核对干/湿基、质量/摩尔及标况/工况。

Enter R=.8, wild span 100, controlled span 80 and wild reading 60%; expect controlled SP=60%. The project is only the secondary flow PI. Check wet/dry, mass/molar and actual/standard bases.

## Lambda / ISA expected values

- lKc: 1.96078431373
- lTi: 4.00000000000
- lTd: 0.00000000000

## 输入与原参数 / Inputs and as-found

Project: 08-ratio.project.json; separate open-loop data: 08-ratio.csv

原参数、厂家块核实、现场验证及批准：待填写。 / As-found, vendor verification, field observations and approval: pending.

氧燃协调、交叉限幅和联锁不属于比值乘法的自动保证。

Ratio multiplication does not implement oxygen/fuel coordination, cross-limits or interlocks.

参数仅用于教学，不能直接作为现场下装批准。 / Teaching settings are not plant download approval.
