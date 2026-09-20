# 待确认问题

当前无阻塞性未决问题。UI 优化任务已完成，验证记录见 `workflow/validation-report.md`。

## 可选跟进（非阻塞）

- **按钮样式的类归属分散。** `.primary-btn` / `.danger-btn` 的基础规则在
  `options/options.css`，`.btn-icon` 在 `popup/popup.css`，而对应的
  `.loading` / `:disabled` 规则却在 `styles/shared.css`。后果是任何共享组件在
  popup 里渲染 `.primary-btn` 都会完全没有样式（本轮新增的 ErrorState 因此改用
  `shared.css` 里的 `.btn .btn-primary` 规避）。建议把按钮层统一收进 `shared.css`，
  但这属于视觉变更，需要人工过一遍。
- **重复导入会翻倍数据。** `options.js` 的 `importData` 对 `totalTime`、`visits` 和
  每个 daily 桶都做累加，因此把同一份导出文件导入两次会让所有数字翻倍。
  需要产品决策：保持累加、取较大值，还是按导入时间戳去重。
- **`V2.0` 分支冗余。** 已创建 tag `v2.0.0` → `72f9c65`。分支 `V2.0` 与 `main`
  同提交且零独有提交，建议删除（`git branch -d V2.0`，零风险）；远端删除会影响
  协作者，需单独确认。注意 tag 名不能用 `v2.0`：与分支名只差大小写，在 macOS 上
  会产生 refname 歧义。
- **V1.0 → V2.0 升级需要一份发布说明**，向用户解释两处行为变化：
  - 90 天保留策略会在首次写入时静默删除更早的按日数据；
  - 空闲检测上线后，统计时长会低于 V1.0，这是口径修正而非功能回退。
- **`openspec` CLI 未随仓库分发**，`openspec validate` 无法在本地复现。
