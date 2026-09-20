---
name: source-understanding
description: 理解源端代码、识别范围、提取证据，并产出可复用的源端产物，供后续跨端规划使用。适用于任务从现有 iOS、Android、Web 等源实现开始，需要产出 `source-spec.md`、`evidence-pack/` 或 `refs/<feature>/` 时。
---

# 源端理解

## 目标

把源端实现细节沉淀成稳定产物，让后续阶段不需要反复全文阅读整个源项目。

## 输入

- `workflow/intake.md`
- 源端项目路径或源端材料
- source adapter 指引
- 截图、交互说明或需求说明（如有）

## 输出

- `workflow/source-scope.md`
- `workflow/source-spec.md`
- `workflow/open-questions.md`
- `workflow/evidence-pack/`
- `refs/<feature>/` when evidence is ready to package

## 工作流

1. 确认功能边界和当前阶段。
2. 在大范围阅读源代码前，先读 source adapter 指引。
3. 追踪真实入口、业务逻辑和资源依赖。
4. 写出带证据的源端产物。
5. 如果信息缺失，停止推进，并记录到 `workflow/open-questions.md`。

## 要求

- 每个重要结论都必须能回到代码、资源或交互证据。
- 区分“已确认事实”和“合理推断”。
- 优先产出可复用产物，而不是一次性解释。

## 不要做

- 不要在这里生成目标端 proposal 或代码。
- 不要因为源代码看起来简单就跳过 `source-spec.md`。
