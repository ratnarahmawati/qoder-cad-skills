#!/usr/bin/env node
import fs from 'node:fs';
import { resolve } from 'node:path';

const FLAGS = new Set(['--internal', '--sensitive', '--blacken', '--svg']);
const STRING_CODES = new Set([1, 2, 3, 4, 6, 7, 8, 9, 999, 1000, 1001, 1003]);
const ANNOTATIONS = new Set(['TEXT', 'MTEXT', 'ATTRIB', 'ATTDEF', 'DIMENSION']);
const SOLID_TYPES = new Set(['3DFACE', '3DSOLID', 'MESH', 'BODY', 'SURFACE', 'PLANESURFACE', 'NURBSSURFACE', 'EXTRUDEDSURFACE', 'LOFTEDSURFACE', 'REVOLVEDSURFACE', 'SWEPTSURFACE']);
const ATTACHMENT_TYPES = new Set(['IMAGE', 'PDFUNDERLAY', 'DWFUNDERLAY', 'DGNUNDERLAY', 'OLE2FRAME', 'ACAD_PROXY_ENTITY']);
const REQUIRED_NUMBERS = { LINE: [10, 20, 11, 21], CIRCLE: [10, 20, 40], ARC: [10, 20, 40, 50, 51], LWPOLYLINE: [90, 10, 20] };
const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const TOLERANCE = /[\u00b1\u2300-\u23ff]/u;

function parseArgs(args) {
  const opts = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (FLAGS.has(arg)) {
      const key = arg.slice(2);
      if (opts[key] !== undefined || !args[i + 1] || args[i + 1].startsWith('--')) {
        throw new Error(`missing or duplicate value for ${arg}`);
      }
      opts[key] = args[++i];
    } else if (!opts.file && !arg.startsWith('--')) opts.file = arg;
    else throw new Error(`unexpected argument: ${JSON.stringify(arg)}`);
  }
  if (!opts.file) throw new Error('usage: node audit_dxf.mjs input.dxf [--internal regex] [--sensitive regex] [--blacken new.dxf] [--svg new.svg]');
  return opts;
}

function* readRecords(lines) {
  if (lines.length % 2 !== 0) throw new Error('incomplete DXF group-code/value pair');
  let record;
  for (let i = 0; i < lines.length; i += 2) {
    const token = lines[i].trim();
    if (!/^\d{1,4}$/.test(token) || Number(token) > 1071) throw new Error(`invalid DXF group code at line ${i + 1}`);
    const code = Number(token);
    const value = lines[i + 1];
    if (code === 0) {
      if (record) yield record;
      record = { type: value.trim().toUpperCase(), fields: [], line: i + 2 };
    } else if (record) record.fields.push({ code, value, index: i + 1 });
    else if (code !== 999) throw new Error('DXF does not start with a record');
  }
  if (record) yield record;
}

const decodeText = (value) => value
  .replace(/\\U\+([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  .replace(/%%p/gi, '±')
  .replace(/%%c/gi, '⌀')
  .replace(/\\P/g, ' ');

function inspect(lines, opts) {
  const internal = opts.internal && new RegExp(opts.internal, 'i');
  const extraSensitive = opts.sensitive && new RegExp(opts.sensitive, 'iu');
  const sections = new Set(), layers = new Set(), blocks = new Set(), inserts = new Set();
  const hiddenLayers = new Set(), usedLayers = new Map();
  const solids = new Map(), entities = new Map(), colorChanges = new Map();
  const previews = [];
  const matchLines = [], annotationLines = [];
  let section = '', table = '', inBlock = false, eof = false;
  let topLevel = 0, hidden = 0, attachments = 0, nameMatches = 0, annotations = 0, nonAciColor = false;

  for (const { type, fields, line } of readRecords(lines)) {
    const get = (code) => fields.find((field) => field.code === code)?.value.trim();
    const check = (condition) => {
      if (!condition) throw new Error(`invalid DXF record near line ${line}`);
    };
    const examineText = (value, index, annotation) => {
      const text = decodeText(value);
      if (internal?.test(text)) {
        nameMatches++;
        if (matchLines.length < 12) matchLines.push(index + 1);
      }
      if (annotation && (TOLERANCE.test(text) || extraSensitive?.test(text))) {
        annotations++;
        if (annotationLines.length < 12) annotationLines.push(index + 1);
      }
    };
    check(!eof && /^[A-Z0-9_]+$/.test(type));
    const chunks = [];
    for (const field of fields) {
      if (type === 'MTEXT' && (field.code === 1 || field.code === 3)) chunks.push(field);
      else if ((internal && STRING_CODES.has(field.code)) || (ANNOTATIONS.has(type) && (field.code === 1 || field.code === 3))) {
        examineText(field.value, field.index, ANNOTATIONS.has(type) && (field.code === 1 || field.code === 3));
      }
    }
    if (chunks.length) examineText(chunks.map(({ value }) => value).join(''), chunks[0].index, true);

    let colorRecord = false;
    if (type === 'SECTION') {
      const name = get(2)?.toUpperCase();
      check(!section && !!name && fields.find(({ code }) => code !== 999)?.code === 2 && !sections.has(name));
      sections.add(name);
      section = name;
    } else if (type === 'ENDSEC') {
      check(!!section && !table && !inBlock && fields.every(({ code }) => code === 999));
      section = '';
    } else if (type === 'EOF') {
      check(!section && fields.every(({ code }) => code === 999));
      eof = true;
    } else if (section === 'TABLES') {
      if (type === 'TABLE') {
        check(!table && !!get(2));
        table = get(2).toUpperCase();
      } else if (type === 'ENDTAB') {
        check(!!table);
        table = '';
      } else {
        check(!!table);
        if (type === 'LAYER') {
          const name = get(2)?.toUpperCase();
          check(table === 'LAYER' && !!name);
          layers.add(name);
          if (Number(get(62)) < 0 || (Number(get(70)) & 1)) hiddenLayers.add(name);
          colorRecord = true;
        }
      }
    } else if (type === 'BLOCK' && section === 'BLOCKS') {
      const name = get(2);
      check(!inBlock && !!name);
      inBlock = true;
      blocks.add(name.toUpperCase());
      if (Number(get(70)) & 12) attachments++;
    } else if (type === 'ENDBLK' && section === 'BLOCKS') {
      check(inBlock);
      inBlock = false;
    } else if (section === 'ENTITIES' || section === 'BLOCKS') {
      check((section === 'ENTITIES' || inBlock) && !['TABLE', 'ENDTAB', 'BLOCK', 'ENDBLK', 'LAYER'].includes(type));
      const required = REQUIRED_NUMBERS[type];
      check(!required || required.every((code) => {
        const value = get(code);
        return value !== undefined && NUMBER.test(value) && Number.isFinite(Number(value));
      }));
      if (type === 'CIRCLE' || type === 'ARC') check(Number(get(40)) > 0);
      if (type === 'LWPOLYLINE') {
        const vertices = fields.filter(({ code }) => code === 10 || code === 20);
        check(vertices.length > 0 && vertices.length === 2 * Number(get(90)) &&
          vertices.every(({ code, value }, i) => code === (i % 2 ? 20 : 10) && NUMBER.test(value.trim()) && Number.isFinite(Number(value))));
      }
      colorRecord = true;
      const layer = (get(8) || '0').toUpperCase();
      layers.add(layer);
      usedLayers.set(layer, (usedLayers.get(layer) || 0) + 1);
      entities.set(type, (entities.get(type) || 0) + 1);
      if (Number(get(60)) === 1) hidden++;
      if (type === 'INSERT' && get(2)) inserts.add(get(2).toUpperCase());
      if (ATTACHMENT_TYPES.has(type)) attachments++;
      if (SOLID_TYPES.has(type) || (type === 'POLYLINE' && (Number(get(70)) & 88))) {
        solids.set(type, (solids.get(type) || 0) + 1);
      }
      if (section === 'ENTITIES') {
        topLevel++;
        if (opts.svg && previews.length < 20000) {
          const shape = previewShape(type, get, fields);
          if (shape) previews.push(shape);
        }
      }
    } else check(!!section);

    if (opts.blacken && colorRecord) {
      for (const { code, value, index } of fields) {
        if (code === 420 || code === 430) nonAciColor = true;
        if (code !== 62) continue;
        const color = Number(value);
        check(/^[+-]?\d+$/.test(value.trim()) && Math.abs(color) <= 256);
        if (Math.abs(color) >= 1 && Math.abs(color) <= 255) {
          colorChanges.set(index, value.replace(/[+-]?\d+/, color < 0 ? '-7' : '7'));
        }
      }
    }
  }

  if (!eof || !sections.has('ENTITIES') || topLevel === 0) throw new Error('expected a closed ENTITIES section with entities and a final EOF record');
  const failures = [], warnings = [];
  if (solids.size) failures.push(`3D/mesh entity types: ${[...solids].map(([type, n]) => `${type}: ${n}`).join(', ')}`);
  if (layers.size > 500) failures.push(`layer count ${layers.size} exceeds the screening limit (500)`);
  else if (layers.size > 100) warnings.push(`layer count ${layers.size} exceeds the review threshold (100)`);
  if (blocks.size > 200) warnings.push(`block count ${blocks.size} exceeds the review threshold (200)`);
  if (nameMatches) failures.push(`internal-name matches: ${nameMatches} (DXF lines ${matchLines.join(', ')}${nameMatches > matchLines.length ? ', …' : ''})`);
  if (annotations) warnings.push(`tolerance or sensitive annotation matches: ${annotations} (DXF lines ${annotationLines.join(', ')}${annotations > annotationLines.length ? ', …' : ''})`);
  if (attachments) warnings.push(`external references, attachments or proxy entities to review: ${attachments}`);
  const hiddenLayerUse = [...hiddenLayers].reduce((sum, layer) => sum + (usedLayers.get(layer) || 0), 0);
  if (hidden || hiddenLayerUse) warnings.push(`invisible entities: ${hidden}; entities on off/frozen layers: ${hiddenLayerUse}`);
  return { failures, warnings, layers, blocks, inserts, entities, topLevel, previews, colorChanges, nonAciColor };
}

function previewShape(type, get, fields) {
  const n = (code, fallback = NaN) => (get(code) ?? '') === '' ? fallback : Number(get(code));
  if (n(67, 0) !== 0 || (get(410) && get(410).toUpperCase() !== 'MODEL') ||
      [30, 31, 38, 39, 210, 220].some((code) => n(code, 0) !== 0) || n(230, 1) !== 1) return null;
  if (type === 'LINE') {
    const points = [[n(10), n(20)], [n(11), n(21)]];
    return points.every((p) => p.every(Number.isFinite)) ? { type, points } : null;
  }
  if (type === 'LWPOLYLINE') {
    if (fields.some(({ code, value }) => [40, 41, 42, 43].includes(code) && Number(value) !== 0)) return null;
    const points = [];
    for (const { code, value } of fields) {
      if (code === 10) points.push([value.trim() ? Number(value) : NaN, NaN]);
      if (code === 20 && points.length) points.at(-1)[1] = value.trim() ? Number(value) : NaN;
    }
    if (points.length < 2 || !points.every((p) => p.every(Number.isFinite))) return null;
    return { type, points, closed: (n(70, 0) & 1) !== 0 };
  }
  if (type !== 'CIRCLE' && type !== 'ARC') return null;
  const x = n(10), y = n(20), radius = n(40), start = n(50), end = n(51);
  const points = [[x - radius, y - radius], [x + radius, y + radius]];
  if (!(radius > 0) || !points.every((p) => p.every(Number.isFinite)) ||
      (type === 'ARC' && ![start, end].every((angle) => Number.isFinite(angle) && Math.abs(angle) <= 360))) return null;
  return { type, points, x, y, radius, start, end };
}

function renderPreview(shapes) {
  if (!shapes.length) throw new Error('no supported 2D geometry for SVG; open the DXF in a CAD viewer');
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const { points } of shapes) {
    for (const [x, y] of points) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  }
  const width = 1200, height = 900, dx = maxX - minX, dy = maxY - minY;
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) throw new Error('geometry bounds are too large for SVG');
  const fit = Math.min(dx ? (width - 40) / dx : Infinity, dy ? (height - 40) / dy : Infinity);
  const s = Number.isFinite(fit) && fit > 0 ? fit : 1;
  const X = (x) => ((width - dx * s) / 2 + (x - minX) * s).toFixed(2);
  const Y = (y) => ((height - dy * s) / 2 + (maxY - y) * s).toFixed(2);
  const elements = shapes.map(({ type, points, x, y, radius, start, end, closed }) => {
    if (type === 'LINE') return `<line x1="${X(points[0][0])}" y1="${Y(points[0][1])}" x2="${X(points[1][0])}" y2="${Y(points[1][1])}"/>`;
    if (type === 'LWPOLYLINE') {
      const coords = points.map(([px, py]) => `${X(px)},${Y(py)}`).join(' ');
      return closed ? `<polygon points="${coords}"/>` : `<polyline points="${coords}"/>`;
    }
    const r = (radius * s).toFixed(2);
    if (type === 'CIRCLE') return `<circle cx="${X(x)}" cy="${Y(y)}" r="${r}"/>`;
    const at = (angle) => {
      const a = angle * Math.PI / 180;
      return `${X(x + radius * Math.cos(a))} ${Y(y + radius * Math.sin(a))}`;
    };
    const sweep = ((end - start) % 360 + 360) % 360;
    return `<path d="M${at(start)} A${r} ${r} 0 ${sweep > 180 ? 1 : 0} 0 ${at(end)}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><rect width="100%" height="100%" fill="white"/><g stroke="black" stroke-width="1.5" fill="none">${elements.join('')}</g></svg>\n`;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const data = fs.readFileSync(opts.file);
  if (data.subarray(0, 18).toString('ascii') === 'AutoCAD Binary DXF') throw new Error('binary DXF is not supported; export text DXF');
  let raw;
  try { raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data); }
  catch { throw new Error('unsupported text encoding; use an ASCII or UTF-8 DXF export'); }
  if (raw.includes('\0')) throw new Error('unexpected NUL byte in text DXF');
  const lines = raw.split(/\r?\n/);
  const trailingNewline = lines.at(-1) === '';
  if (trailingNewline) lines.pop();
  const result = inspect(lines, opts);
  const { failures, warnings, layers, blocks, inserts, entities, topLevel, previews, colorChanges, nonAciColor } = result;
  const status = failures.length ? 2 : warnings.length ? 3 : 0;
  if (status === 0) {
    const outputs = [];
    if (opts.blacken) {
      if (nonAciColor) throw new Error('True Color or color-book data detected; make cosmetic changes in CAD instead');
      for (const [index, color] of colorChanges) lines[index] = color;
      const newline = raw.includes('\r\n') ? '\r\n' : '\n';
      outputs.push([opts.blacken, lines.join(newline) + (trailingNewline ? newline : '')]);
    }
    if (opts.svg) outputs.push([opts.svg, renderPreview(previews)]);
    const names = [opts.file, ...outputs.map(([file]) => file)].map((file) => process.platform === 'win32' ? resolve(file).toLowerCase() : resolve(file));
    if (new Set(names).size !== names.length || outputs.some(([file]) => fs.existsSync(file))) {
      throw new Error('output paths must be new, distinct files');
    }
    for (const [file, contents] of outputs) fs.writeFileSync(file, contents, { flag: 'wx' });
  }

  console.log(`Verdict: ${status === 2 ? 'FAIL' : status === 3 ? 'REVIEW' : 'PASS'}`);
  console.log(`Top-level records: ${topLevel} | Layers: ${layers.size} | Blocks: ${blocks.size} | Insert names: ${inserts.size}`);
  console.log(`Entities: ${[...entities].slice(0, 20).map(([type, n]) => `${type}: ${n}`).join(', ')}${entities.size > 20 ? ', …' : ''}`);
  for (const failure of failures) console.log(`- [FAIL] ${failure}`);
  for (const warning of warnings) console.log(`- [WARN] ${warning}`);
  if (status) console.log('Do not send. No output files were written. Review the export in CAD and re-audit.');
  else {
    if (!opts.internal) console.log('No custom internal-name pattern supplied.');
    if (opts.blacken) console.log(`ACI-color copy written: ${JSON.stringify(opts.blacken)} (visibility flags preserved).`);
    if (opts.svg) console.log(`Partial SVG written: ${JSON.stringify(opts.svg)} (${previews.length} simple shapes; ${topLevel - previews.length} top-level records not drawn).`);
    console.log('No automatic checks triggered. This is not a release approval; inspect the actual file in CAD.');
  }
  return status;
}

try { process.exitCode = main(); }
catch (error) { console.error(`ERROR: ${error.message}`); process.exitCode = 1; }
