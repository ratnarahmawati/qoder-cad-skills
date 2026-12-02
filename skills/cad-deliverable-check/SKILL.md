---
name: cad-deliverable-check
description: Screen ASCII or UTF-8 text DXF exports for customer delivery (CAD 交付检查、DXF 脱敏审查). Use when reviewing Creo or other CAD exports for hidden geometry, internal identifiers, annotations or attachments before changing appearance and preparing a review preview.
---

# CAD Deliverable Check

## Workflow

1. Confirm which views, dimensions, and identifiers the customer may receive. Ask for a regex matching private part numbers, layer prefixes, or internal names. Keep actual CAD files, audit results, and previews out of public repositories and external viewers.
2. Audit the **written DXF**, not the export dialog. Run the first command below without output flags. If the result is `FAIL`, `REVIEW`, or `ERROR`, stop and inspect the indicated records locally. Correct the export in CAD and re-audit. For intentionally included annotations, review the exact DXF in CAD with the user; do not loosen the screening pattern to force a pass.
3. On automated `PASS`, inspect the original in a local CAD viewer before changing its appearance. Check all layouts, off/frozen layers, block definitions, notes, tolerances, and external references against the customer scope. `PASS` only means that the script found no configured indicators.
4. After confidentiality review, use `--blacken` for a separate ACI-color copy when needed, or adjust appearance in CAD. Re-audit the exact final file. If True Color or a color book is present, use CAD instead of the script to change the colors.
5. Open the exact final file in CAD and render all relevant layouts for user review. The optional `--svg` output is a partial geometry sketch, not a full render: it omits text, dimensions, blocks, paper space, and unsupported geometry. Do not use it to approve release. Obtain explicit approval before delivery.

## Commands

Resolve `scripts/audit_dxf.mjs` relative to the installed skill directory. Run these examples from the skill directory and replace the invented prefix with the agreed internal identifier pattern:

```bash
node scripts/audit_dxf.mjs export.dxf --internal "DEMO_PRIVATE_"
node scripts/audit_dxf.mjs export.dxf --internal "DEMO_PRIVATE_" --blacken candidate.dxf
node scripts/audit_dxf.mjs candidate.dxf --internal "DEMO_PRIVATE_" --svg review.svg
```

- Exit codes: `0` automated PASS, `2` FAIL, `3` REVIEW, `1` input or output error. `FAIL` and `REVIEW` never produce an output. Output paths must be new; the input is never overwritten.
- Add further annotation patterns with `--sensitive`; built-in ± and technical-symbol checks remain active. Read the first reported line locations locally; not all hit locations are printed.
- Binary DXF and encodings other than ASCII/UTF-8 are not supported. Large layer/block counts are screening thresholds, not proof of a leak.
- Use `references/creo-export-gotchas.md` for a Creo re-export checklist.