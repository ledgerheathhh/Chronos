---
name: cross-platform-orchestrator
description: 在跨端工作流各阶段之间进行路由，维护工作流状态，并决定下一步调用哪个 Skill。适用于新任务启动、进行中任务恢复，或根据现有产物判断下一阶段与回退目标时。
---

# 跨端工作流编排器

## 目标

作为跨端工作流的调度者存在，不替代阶段 Skill，只负责把任务路由到正确阶段。

## 输入

- `AGENTS.md`
- `workflow/state.yaml`
- `workflow/`、`refs/`、`archive/` 下的现有产物
- 用户请求或当前任务上下文

## 输出

- updated `workflow/state.yaml`
- stage decision
- next skill selection
- missing artifact list
- rollback target when needed

## 工作流

1. 读取 `AGENTS.md` 和 `workflow/state.yaml`。
2. 根据任务意图和现有产物判断当前阶段。
3. 检查当前阶段是否已经满足推进条件。
4. 路由到正确的阶段 Skill。
5. 在交接前先更新 `workflow/state.yaml`。

## 要求

- 始终保持 `current_stage` 准确。
- 不要静默跳过必需阶段产物。
- 优先路由到“最小下一步”，而不是最宽泛的动作。

## 不要做

- 当应由 `source-understanding` 处理时，不要自己深入做源端分析。
- 当应由 OpenSpec 驱动实现时，不要自己直接生成目标端代码。
- 没有验证和归档产物时，不要标记流程完成。
