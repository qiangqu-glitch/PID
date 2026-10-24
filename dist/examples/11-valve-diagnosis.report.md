# 阀门粘滞与外部周期扰动 / Valve stiction versus periodic load

证据 / Evidence: synthetic; no plant or vendor-block validation.

主 CSV 的 OP 正弦变化经过简化死区阀门再作用于对象。另一个CSV让阀位跟随OP，但加入独立周期负荷，用来演示相似波形可能有不同成因。

The main CSV passes sinusoidal OP through a simplified deadband valve. A companion CSV tracks OP at the valve but adds a periodic load, demonstrating that similar-looking PV can have different causes.

映射阀位列，比较OP与实测阀位。先做趋势诊断，再讨论整定。项目的S=3、J=1只演示仿真配置，不宣称已从CSV唯一辨识该粘滞模型。

Map measured valve position and compare it with command before retuning. Project S=3,J=1 demonstrates simulator configuration; it is not claimed to be uniquely identified from this CSV.

## Lambda / ISA expected values

- lKc: 2.00000000000
- lTi: 20.0000000000
- lTd: 0.00000000000

## 输入与原参数 / Inputs and as-found

Project: 11-valve-diagnosis.project.json; separate open-loop data: 11-valve-diagnosis.csv

原参数、厂家块核实、现场验证及批准：待填写。 / As-found, vendor verification, field observations and approval: pending.

仅凭PV三角波或OP方波就确诊粘滞；忽略上游周期性负荷。

Do not diagnose stiction from PV/OP shape alone while ignoring periodic upstream load.

参数仅用于教学，不能直接作为现场下装批准。 / Teaching settings are not plant download approval.
