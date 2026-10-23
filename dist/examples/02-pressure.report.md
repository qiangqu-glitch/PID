# 无自衡气相压力 / Non-self-regulating gas pressure

证据 / Evidence: synthetic; no plant or vendor-block validation.

物料不平衡累积为压力变化；本例假定出口没有足够的压力自调节。Ki 必须来自压力斜率的变化，不能用最后一个 PV 点算稳态增益。

Inventory imbalance accumulates into pressure; this case assumes insufficient outlet pressure self-regulation. Derive Ki from a change in pressure slope, not from the last PV point.

导入压力脉冲数据，选择 IPDT，检查扰动后压力保持偏移的现象。再比较不同 λ 下的恢复速度与输出余量。

Import the pressure pulse, select IPDT and observe the retained pressure offset after the pulse. Compare recovery and output headroom for different lambda values.

## Lambda / ISA expected values

- lKc: 51.6698172653
- lTi: 20.5000000000
- lTd: 0.00000000000

## 输入与原参数 / Inputs and as-found

Project: 02-pressure.project.json; separate open-loop data: 02-pressure.csv

原参数、厂家块核实、现场验证及批准：待填写。 / As-found, vendor verification, field observations and approval: pending.

气化炉压力不一定是积分对象；如果出流随压力明显增加，应重新比较 FOPDT。

Gasifier pressure is not always integrating: if outflow rises with pressure, compare a self-regulating model.

参数仅用于教学，不能直接作为现场下装批准。 / Teaching settings are not plant download approval.
