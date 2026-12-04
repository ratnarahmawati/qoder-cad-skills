---
name: creo-assembly-rotation-check
description: Diagnose Creo Parametric assembly rotation (装配件绕轴调角、Pin 连接、固定角度约束、再生后角度变化). Use to distinguish view rotation from component rotation, set a movable joint's regenerated pose or travel limits, or troubleshoot a fixed Angle Offset.
---

# Creo 装配旋转约束排查

## 先确定要改变什么

- 确认 Creo 版本、装配中是哪一个元件实例、相对哪个元件旋转，以及目标轴、零位、正方向、角度和允许误差。缺少会改变结论的输入时，先让用户确认，不猜方向或公差。
- 只是换观察角度：调整视图，不编辑元件放置。要保留铰链运动：排查 `Pin` 的运动轴。要让元件始终固定在某个角度：排查放置约束。不要用屏幕视角判断元件的实际角度。
- 需要试改时，使用脱敏的合成装配或确认过的本地副本；不要改写原始模型、保存生产装配或检入 Windchill。

## 保留旋转自由度：检查 Pin

1. 在 `Model Tree` 选中目标元件实例，进入 `Edit Definition` → `Component Placement` → `Placement`。确认实际选择的是 `Pin`，运动轴使用角度单位。检查轴对齐参考是否是预期的同轴参考，以及用于轴向定位的 `Coincident` 参考是否选对（例如两块垂直于轴的端面）。不要在 `Pin` 预定义集中额外添加固定角度约束。
2. 选中运动轴，检查 `Zero Position` 两侧参考与 `Current Position`，核对正、负方向对应的实物侧。只在确实要重定零位时用 `Set Zero Position`，不要用它消除差值；改变零位后，再生值和行程限位的读数基准也会改变。
3. 若要求再生后回到指定姿态，把期望的轴位置设为 `Regen Value`，并勾选 `Enable regeneration value`。不同版本的控件位置可能不同：确认值确实写入 `Regen Value`，而不是只拖到了一个位置。再生值不等于锁住关节，也不是运动行程。
4. 若有行程要求，单独检查 `Minimum Limit` / `Maximum Limit` 的启用状态和值。再生值应在适用限位内；调整零位或翻转连接后，重新核对正方向、再生值与两侧限位。若关节拖不动，检查其他连接、限位和约束冲突，不要强行拖动或删除约束。

## 不允许继续旋转：检查固定放置

- 若设计要求固定，检查已有 `User Defined` 放置约束，在保持轴向和同轴定位的前提下，选择能区分绕轴方位的元件与装配参考来定义 `Angle Offset`，例如各选一个包含目标轴的平面。不是用两块垂直于轴的端面来区别绕轴的角度。
- 预览正、负两侧，确认最终方位与其他约束没有冲突；若必须改变已有 `Pin` 的运动定义，先确认设计允许失去这个自由度。

## 确认结果

- 在副本上 `Regenerate` 后，用同一轴、零位和正方向复测角度并检查轴向位置。对 `Pin`，测试还能在设计范围内转动并按需检查干涉；从另一个允许的姿态再生，确认能重复回到目标位置。对固定放置，确认没有意外的旋转自由度。
- 报告目标角、再生后实测角、允许误差、剩余自由度以及轴向位置或干涉的检查结果。若只有无符号夹角或没有在 Creo 中复测，把方向或再生状态标记为待确认。
- 仅校核最终姿态时，从 Skill 目录运行 `node scripts/check-pose.mjs 45 44.8 0.25`（目标、实测和公差，单位为度）。脚本按最短角差比较；`0` 表示在公差内，`2` 表示超差，`1` 表示输入无效。它不读取 Creo 模型，也不检查行程、接触或干涉：例如 `-10°` 与 `350°` 最终方位相同，不代表同样符合行程要求。

## 合成案例：底座与转臂

在一个虚构装配中让底座与转臂同轴，端面贴合，各设一个可辨识的径向方向作为测量基准。在能自由转动的 `Pin` 上设置 `+45°` 再生姿态，假设设计限位为 `-60°` 到 `+60°`，再生后应复测同侧方向、仍可转动且不轴向滑动；如果测得 `-45°`，先复查参考与符号，不能当作同一姿态。若需求改为永久固定，则在另一个副本用固定放置复现并确认不再转动。这里的角度均为虚构示例，需在自己的 Creo 版本中手动验证。

## PTC 参考

- [Predefined Constraint Sets（含 Pin）](https://support.ptc.com/help/creo/creo_pma/r11.0/usascii/assembly/asm/About_Predefined_Constraint_Sets.html)
- [Zero Position References](https://support.ptc.com/help/creo/creo_pma/r13/usascii/assembly/asm/To_Set_Zero_Position_References.html) 与 [Zero Positions](https://support.ptc.com/help/creo/creo_pma/r13/usascii/assembly/asm/Zero_Positions.html)
- [Motion Axis Regeneration Value](https://support.ptc.com/help/creo/creo_pma/r13/usascii/assembly/asm/To_Set_Motion_Axis_Regen_Value.html) 与 [Motion Limits](https://support.ptc.com/help/creo/creo_pma/r13/usascii/assembly/asm/To_Set_Motion_Limits.html)
- [Placement Constraints（含 Angle Offset）](https://support.ptc.com/help/creo/creo_pma/r8.0/usascii/assembly/asm/asm_four_sub/About_Using_Placement_Constraints.html)
