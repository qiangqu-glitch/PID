# 合成气组分分析滞后 / Delayed syngas analyzer

证据 / Evidence: synthetic; no plant or vendor-block validation.

取样输送与分析更新会造成长滞后。此 CSV 为连续模型教学响应，没有模拟分析仪保持、坏质量码或更新不规则。

Sample transport and analyzer updates can cause long delay. This CSV is a continuous-model teaching response; it does not simulate held readings, bad quality or irregular updates.

先核对120 s纯滞后、5 s控制周期和实际分析更新周期。比较减小 λ 的收益与失配风险；只有足够的实测时序证据才考虑预测结构。

Distinguish 120 s pure delay, 5 s control period and actual analyzer update period. Compare faster lambda against mismatch risk; consider prediction only with adequate timing evidence.

## Lambda / ISA expected values

- lKc: 1.24352331606
- lTi: 300.000000000
- lTd: 0.00000000000

## 输入与原参数 / Inputs and as-found

Project: 09-analyzer.project.json; separate open-loop data: 09-analyzer.csv

原参数、厂家块核实、现场验证及批准：待填写。 / As-found, vendor verification, field observations and approval: pending.

不能将CSV的稠密采样误认为现场分析仪能提供相同带宽。

Dense synthetic logging does not establish real analyzer bandwidth.

参数仅用于教学，不能直接作为现场下装批准。 / Teaching settings are not plant download approval.
