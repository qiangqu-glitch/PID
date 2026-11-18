# 约定的 30 项软件任务验收

运行时间：2026-11-18T12:18:37.979Z 至 2026-11-18T12:21:35.822Z
源代码基准：96c4025d6d116083abd5c5229e2baad7908c8221；每个证据文件的 SHA-256 见 latest.json。

约定软件回归任务集；合成数据与独立数学参考，不代表厂商块或现场验证

通过 30/30；关键硬门槛：通过；约定任务阈值：满足。

任务共享回归文件；一份文件失败时，依赖该文件的任务均记为失败。通过意味着列出的自动化断言通过，不等于所有可能输入均正确。

|任务|验收内容|结果|关键门槛|证据|
|---|---|---|---|---|
|T01|合成气流量 PI：加载项目并核对参数与报告|passed|否|[engineering-cases.test.js](../../tests/engineering-cases.test.js)、[14-engineering-cases.spec.js](../../tests/browser/14-engineering-cases.spec.js)|
|T02|无自衡气相压力：加载项目并核对参数与报告|passed|否|[engineering-cases.test.js](../../tests/engineering-cases.test.js)、[14-engineering-cases.spec.js](../../tests/browser/14-engineering-cases.spec.js)|
|T03|出口阀液位负增益：加载项目并核对参数与报告|passed|否|[engineering-cases.test.js](../../tests/engineering-cases.test.js)、[14-engineering-cases.spec.js](../../tests/browser/14-engineering-cases.spec.js)|
|T04|灰水缓冲罐平均液位：加载项目并核对参数与报告|passed|否|[engineering-cases.test.js](../../tests/engineering-cases.test.js)、[14-engineering-cases.spec.js](../../tests/browser/14-engineering-cases.spec.js)、[28-execution-limits.spec.js](../../tests/browser/28-execution-limits.spec.js)|
|T05|换热温度双滞后 PID：加载项目并核对参数与报告|passed|否|[engineering-cases.test.js](../../tests/engineering-cases.test.js)、[14-engineering-cases.spec.js](../../tests/browser/14-engineering-cases.spec.js)|
|T06|温度—流量串级：加载项目并核对参数与报告|passed|否|[engineering-cases.test.js](../../tests/engineering-cases.test.js)、[14-engineering-cases.spec.js](../../tests/browser/14-engineering-cases.spec.js)、[28-execution-limits.spec.js](../../tests/browser/28-execution-limits.spec.js)|
|T07|蒸汽负荷前馈：加载项目并核对参数与报告|passed|否|[engineering-cases.test.js](../../tests/engineering-cases.test.js)、[14-engineering-cases.spec.js](../../tests/browser/14-engineering-cases.spec.js)、[28-execution-limits.spec.js](../../tests/browser/28-execution-limits.spec.js)|
|T08|氧量—给料比值的单位基准：加载项目并核对参数与报告|passed|否|[engineering-cases.test.js](../../tests/engineering-cases.test.js)、[14-engineering-cases.spec.js](../../tests/browser/14-engineering-cases.spec.js)、[27-audit-counterexamples.spec.js](../../tests/browser/27-audit-counterexamples.spec.js)|
|T09|合成气组分分析滞后：加载项目并核对参数与报告|passed|否|[engineering-cases.test.js](../../tests/engineering-cases.test.js)、[14-engineering-cases.spec.js](../../tests/browser/14-engineering-cases.spec.js)|
|T10|不同负荷的共同鲁棒参数：加载项目并核对参数与报告|passed|否|[engineering-cases.test.js](../../tests/engineering-cases.test.js)、[14-engineering-cases.spec.js](../../tests/browser/14-engineering-cases.spec.js)|
|T11|阀门粘滞与外部周期扰动：加载项目并核对参数与报告|passed|否|[engineering-cases.test.js](../../tests/engineering-cases.test.js)、[14-engineering-cases.spec.js](../../tests/browser/14-engineering-cases.spec.js)|
|T12|DCS 换算、报告与回退：加载项目并核对参数与报告|passed|否|[engineering-cases.test.js](../../tests/engineering-cases.test.js)、[14-engineering-cases.spec.js](../../tests/browser/14-engineering-cases.spec.js)|
|T13|CSV、Excel、多工作表及粘贴导入|passed|是|[04-import.spec.js](../../tests/browser/04-import.spec.js)、[24-engineering-workflows.spec.js](../../tests/browser/24-engineering-workflows.spec.js)|
|T14|映射冲突、重复时间与仿真限值检查|passed|是|[16-input-quality.spec.js](../../tests/browser/16-input-quality.spec.js)、[24-engineering-workflows.spec.js](../../tests/browser/24-engineering-workflows.spec.js)、[27-audit-counterexamples.spec.js](../../tests/browser/27-audit-counterexamples.spec.js)|
|T15|拖选辨识窗口与排除区间|passed|否|[08-trend-window.spec.js](../../tests/browser/08-trend-window.spec.js)|
|T16|前馈因果性与滞环继电测试的证据边界|passed|是|[12-causality.spec.js](../../tests/browser/12-causality.spec.js)、[26-reference-workflows.spec.js](../../tests/browser/26-reference-workflows.spec.js)|
|T17|MAN/AUTO 混合运行数据辨识|passed|否|[10-v160.spec.js](../../tests/browser/10-v160.spec.js)、[29-handoff-and-routine-segments.spec.js](../../tests/browser/29-handoff-and-routine-segments.spec.js)|
|T18|独立模型验证及不可达鲁棒目标|passed|否|[09-v150.spec.js](../../tests/browser/09-v150.spec.js)、[23-reliability.spec.js](../../tests/browser/23-reliability.spec.js)、[reliability-invariants.test.js](../../tests/reliability-invariants.test.js)、[26-reference-workflows.spec.js](../../tests/browser/26-reference-workflows.spec.js)、[29-handoff-and-routine-segments.spec.js](../../tests/browser/29-handoff-and-routine-segments.spec.js)|
|T19|模型与诊断证据随当前方案失效|passed|是|[15-evidence-binding.spec.js](../../tests/browser/15-evidence-binding.spec.js)、[26-reference-workflows.spec.js](../../tests/browser/26-reference-workflows.spec.js)|
|T20|鲁棒性与约束交互|passed|否|[06-robust.spec.js](../../tests/browser/06-robust.spec.js)、[engineering-workflow-math.test.js](../../tests/engineering-workflow-math.test.js)、[27-audit-counterexamples.spec.js](../../tests/browser/27-audit-counterexamples.spec.js)|
|T21|精确采样裕度与原参数复核|passed|是|[18-v172.spec.js](../../tests/browser/18-v172.spec.js)、[23-reliability.spec.js](../../tests/browser/23-reliability.spec.js)、[reliability-invariants.test.js](../../tests/reliability-invariants.test.js)、[engineering-workflow-math.test.js](../../tests/engineering-workflow-math.test.js)|
|T22|多交越、窄峰与小参数缓存|passed|是|[frequency-crossings.test.js](../../tests/frequency-crossings.test.js)|
|T23|控制作用方向、时间单位及 DCS 数学换算|passed|是|[review-2026-09-25-tuning-dcs.test.js](../../tests/review-2026-09-25-tuning-dcs.test.js)、[02-review-fixes.spec.js](../../tests/browser/02-review-fixes.spec.js)、[23-reliability.spec.js](../../tests/browser/23-reliability.spec.js)、[reliability-invariants.test.js](../../tests/reliability-invariants.test.js)|
|T24|非法时间拒绝与实际时长统计|passed|是|[evidence-timebase.test.js](../../tests/evidence-timebase.test.js)、[22-validation-time-axis.spec.js](../../tests/browser/22-validation-time-axis.spec.js)、[24-engineering-workflows.spec.js](../../tests/browser/24-engineering-workflows.spec.js)、[engineering-workflow-math.test.js](../../tests/engineering-workflow-math.test.js)、[27-audit-counterexamples.spec.js](../../tests/browser/27-audit-counterexamples.spec.js)|
|T25|前后数据编辑、导入后的比较失效|passed|是|[19-validation-current.spec.js](../../tests/browser/19-validation-current.spec.js)、[23-reliability.spec.js](../../tests/browser/23-reliability.spec.js)、[reliability-invariants.test.js](../../tests/reliability-invariants.test.js)、[24-engineering-workflows.spec.js](../../tests/browser/24-engineering-workflows.spec.js)|
|T26|现场验证状态与实际参数、模型绑定|passed|是|[19-validation-current.spec.js](../../tests/browser/19-validation-current.spec.js)、[23-reliability.spec.js](../../tests/browser/23-reliability.spec.js)、[reliability-invariants.test.js](../../tests/reliability-invariants.test.js)、[25-engineering-handoff.spec.js](../../tests/browser/25-engineering-handoff.spec.js)、[29-handoff-and-routine-segments.spec.js](../../tests/browser/29-handoff-and-routine-segments.spec.js)|
|T27|新浏览器归档重算及旧项目兼容|passed|是|[21-identification-archive.spec.js](../../tests/browser/21-identification-archive.spec.js)、[23-reliability.spec.js](../../tests/browser/23-reliability.spec.js)、[reliability-invariants.test.js](../../tests/reliability-invariants.test.js)、[25-engineering-handoff.spec.js](../../tests/browser/25-engineering-handoff.spec.js)、[27-audit-counterexamples.spec.js](../../tests/browser/27-audit-counterexamples.spec.js)、[28-execution-limits.spec.js](../../tests/browser/28-execution-limits.spec.js)|
|T28|五步工作流、回路库和项目报告交付|passed|是|[03-workflow.spec.js](../../tests/browser/03-workflow.spec.js)、[25-engineering-handoff.spec.js](../../tests/browser/25-engineering-handoff.spec.js)、[27-audit-counterexamples.spec.js](../../tests/browser/27-audit-counterexamples.spec.js)、[29-handoff-and-routine-segments.spec.js](../../tests/browser/29-handoff-and-routine-segments.spec.js)|
|T29|英文动态正文、帮助及十二份英文报告|passed|是|[17-english-no-cjk.spec.js](../../tests/browser/17-english-no-cjk.spec.js)、[20-english-delivery.spec.js](../../tests/browser/20-english-delivery.spec.js)|
|T30|字段级帮助与单位说明|passed|否|[13-field-help.spec.js](../../tests/browser/13-field-help.spec.js)|

厂家控制块核实：待完成。需要实际块名称、软件版本、适用手册及对滤波、跟踪和执行顺序的核对记录。
现场验证：待完成。需要实际位号、工况、实际应用参数、同条件前后数据、原参数及回退观察记录和现场确认。
不能把软件回归通过数解释成商业软件整体能力百分比，也不能把它当作现场下装批准。

重跑：设置本地浏览器测试地址后运行 `node tools/engineering-acceptance.js`。没有浏览器或测试失败不会被当作通过。
