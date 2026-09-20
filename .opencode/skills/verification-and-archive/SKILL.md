---
name: verification-and-archive
description: 验证目标端输出、归类失败原因，并为跨端工作流准备归档产物。适用于实现已经存在，需要验证、回退建议或最终归档打包时。
---

# 验证与归档

## 目标

在实现完成后闭环，产出验证结论、必要时的回退决策，以及可交接的归档包。

## 输入

- 目标端代码改动
- 验证命令
- 预期逻辑或 UI 行为
- 当前工作流产物

## 输出

- `workflow/validation-report.md`
- `workflow/issue-log.md`
- `workflow/rollback-decision.md` when needed
- `archive/<feature>/`
- `archive/<feature>/handoff-summary.md`

## 工作流

1. 执行或审阅必须的验证步骤。
2. 把问题归类为源端理解、规划或实现问题。
3. 把失败回路路由回正确阶段。
4. 如果验证通过，准备归档产物。

## 要求

- 验证结果必须显式写出，不能只靠暗示。
- 回退决策必须明确指出回到哪个阶段。
- 归档产物必须足够让其他工程师继续接手。

## 不要做

- 不要静默修正规划或源端问题而不回退。
- 没有验证产物时，不要宣布流程完成。
