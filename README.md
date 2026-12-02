# qoder-cad-skills

[CAD 交付审查 Skill](skills/cad-deliverable-check/SKILL.md) 对 ASCII/UTF-8 文本 DXF 做本地初筛，帮助发现不应外发的 3D 实体、隐藏内容、命名、注释和外部引用。

A Qoder Skill for screening text DXF exports before customer delivery. The zero-dependency Node.js checker runs locally and does not upload drawings.

## 安装 / Install

将整个 `skills/cad-deliverable-check/` 目录复制到目标项目的 `.qoder/skills/` 下。Windows Qoder CN 用户也可复制到 `%USERPROFILE%\.qoder-cn\skills\` 下供多个项目使用。重开会话后，在输入框选择 `/cad-deliverable-check`。

## 复现 / Demo

安装 Node.js 后，在仓库根目录执行：

```bash
node skills/cad-deliverable-check/scripts/audit_dxf.mjs examples/clean_drawing.dxf
node skills/cad-deliverable-check/scripts/audit_dxf.mjs examples/leaky_model_export.dxf --internal "DEMO_PRIVATE_"
```

第一个合成样例预期 `PASS`（退出码 `0`），第二个因包含 3D 面和虚构内部标记而预期 `FAIL`（退出码 `2`）。`3` 为需复查，`1` 为输入或写入错误。失败或需复查时不生成副本或预览。

## 使用限制 / Limits

先审查实际导出的 DXF，再处理外观。自动 `PASS` 不等于可外发；SVG 仅呈现部分轮廓，交付前必须在本地 CAD 查看最终文件。仓库只收录合成样例，不提交实际工程文件、审计结果或预览图。

## License

[MIT](LICENSE)
