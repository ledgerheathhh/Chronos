---
name: target-planning-openspec
description: 使用 OpenSpec 把源端产物转换成目标端 proposal、spec、design 和 task 文档。适用于 `source-spec.md` 与 `refs/<feature>/` 已存在，当前需要的是目标端实现方案，而不是继续做源端分析时。
---

# 基于 OpenSpec 的目标端规划

## 目标

使用 OpenSpec 作为目标端规划引擎，而不是再手写一套平行的规划流程。

## 输入

- `workflow/source-spec.md`
- `refs/<feature>/`
- target adapter 指引
- 目标端项目约束

## 输出

- `workflow/proposal.md`
- `workflow/spec.md`
- `workflow/design.md` when needed
- `workflow/tasks.md`

## 工作流

1. 读取 target adapter 和目标端约束。
2. 把源端产物整理成适合 OpenSpec proposal 的输入。
3. 执行等价的 OpenSpec proposal 流程。
4. 把生成的规划产物写入 `workflow/`。
5. 如果源端产物不足，记录 planning gap，而不是直接猜。

## 要求

- 规划必须保留源端业务意图。
- 规划产物必须能被实现阶段直接消费。
- 缺失信息要写入 gap 文件，不能静默脑补。

## 不要做

- 不要在本阶段直接写代码。
- 除非确认问题源于源端理解错误，否则不要回写 `source-spec`。
