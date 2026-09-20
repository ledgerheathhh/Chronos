---
name: target-implementation-openspec
description: 使用 OpenSpec apply 基于 proposal、spec 和 tasks 生成目标端代码。适用于规划产物已经准备好，当前需要的是实现输出，而不是继续分析时。
---

# 基于 OpenSpec 的目标端实现

## 目标

在尽量少自定义工作流逻辑的前提下，把已确认的规划产物转成目标端代码。

## 输入

- `workflow/proposal.md`
- `workflow/spec.md`
- `workflow/design.md` when available
- `workflow/tasks.md`
- target adapter 指引
- 目标端项目路径

## 输出

- target-side code changes
- test changes
- `workflow/implementation-notes.md`

## 工作流

1. 先确认规划产物已经足够支撑实现。
2. 基于 target adapter 和任务清单准备 OpenSpec apply 输入。
3. 生成或更新目标端代码。
4. 记录已经实现的内容和未解决的问题。

## 要求

- 实现输出必须能回溯到规划产物。
- 未解决阻塞必须显式记录。
- 保持目标项目现有结构与约定。

## 不要做

- 不要在这里重新定义范围。
- 不要绕过规划产物直接即兴写代码。
