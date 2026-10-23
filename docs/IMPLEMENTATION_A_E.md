# PID 工程可信性与双语帮助实施记录 / Implementation record

范围：按用户批准的 A→E 顺序，每阶段验证后单独提交到 main。不新增运行时依赖，不更改部署或 CI 配置。

| 阶段 / Phase | 范围 / Scope | 状态 / Status |
|---|---|---|
| A | 结果失效、有限值校验、项目状态往返 / result validity, finite inputs, state round trip | 已完成 / completed |
| B | 仿真完成状态、前馈因果性、继电估计、零死时间 / simulation completion, causality, relay estimates, zero delay | 待实施 / pending |
| C | 完整双语帮助、逐字段解释、机理及限制 / full bilingual help and field semantics | 待实施 / pending |
| D | 12 个双语场景及可复现实例 / 12 bilingual reproducible cases | 待实施 / pending |
| E | 独立数值/统计验证、适用边界及证据记录 / independent numerical and statistical validation | 待实施 / pending |

## A

- 修改模型输入即取消旧结果、待完成 Monte Carlo 和相关比较；隐藏旧结果和清空报告。
- 计算开始前先失效，拒绝空自定义 λ/τc、非有限模型值和不合法的滤波参数；不允许 NaN 成为当前结果。
- 保留数值 `vs`（阀门粘滞带），现场验证状态改为 `valStatus`。旧文件的字符串 `vs` 仍可识别为验证状态；丢失的历史粘滞带不能推断，恢复为 0。
- 禁止无有效结果时打印或分享；回路库项目仍可独立备份，当前结果为空。
- 验证：新增浏览器回归 `11-result-validity.spec.js`；既有 Node 与浏览器回归；重建离线版。

本记录只说明已执行的工作。真实装置数据、厂家控制块手册和未运行的检查不得标为已验证。

A 验证结果：Node 21/21；普通版浏览器 10/11 首轮通过（目标 Ms 滑块事件失效问题已修复，单项重跑通过）；离线版完整浏览器 11/11 通过。
