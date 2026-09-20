---
description: Start a cross-platform workflow task through the orchestrator
---

<command-instruction>
按下面顺序启动跨端工作流：

1. 先读 `AGENTS.md`。
2. 再读 `cross-platform-orchestration-contracts.md`。
3. 根据现有产物判断当前所处阶段。
4. 如果还没有上下文，则创建：
   - `workflow/intake.md`
   - `workflow/state.yaml`
5. 把任务路由到正确的 Skill：
   - 源端理解 -> `source-understanding`
   - 源到目标的规划 -> `target-planning-openspec`
   - 目标端实现 -> `target-implementation-openspec`
   - 验证或归档 -> `verification-and-archive`

规则：

- 在源端理解产物不存在之前，不要跳到实现阶段。
- proposal / apply / archive 阶段优先复用 OpenSpec。
- 进入下一阶段前，必须先写入或更新本阶段产物。
- 如果被阻塞，更新 `workflow/open-questions.md`，并停留在当前阶段。
</command-instruction>
