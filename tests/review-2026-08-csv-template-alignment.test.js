// Regression assertions for the "template/example CSV numeric alignment" backlog item flagged in
// CLAUDE.md's former "未采纳/明确搁置" note ("示例/模板数值对齐（如流量类模板与示例 CSV 的 T/τ
// 不一致）留待下一轮"). The Flow/Temperature example CSV scenarios in loadExampleCSV() previously
// used arbitrary Kp/T/tau unrelated to the TEMPLATES entries of the same name, so a user comparing
// the "Flow" template's recommended parameters against the "流量 FOPDT" example CSV's identified
// values saw two unrelated processes. The example scenarios' injected (ground-truth) Kp/T/tau now
// match the corresponding TEMPLATES entry exactly. level/deadtime are deliberately left distinct
// (documented in loadExampleCSV()'s own comment) and are not asserted here.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function extractFunction(name) {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing function ${name}`);
  let depth = 0;
  let seen = false;
  for (let i = start; i < html.length; i++) {
    if (html[i] === '{') {
      depth++;
      seen = true;
    } else if (html[i] === '}') {
      depth--;
      if (seen && depth === 0) return html.slice(start, i + 1);
    }
  }
  throw new Error(`unterminated function ${name}`);
}

// Extract the cfg literal straight out of loadExampleCSV() rather than executing the whole
// (DOM-heavy) function, and eval it standalone.
const fnSrc = extractFunction('loadExampleCSV');
const cfgMatch = fnSrc.match(/var cfg=(\{[\s\S]*?\n\})\[kind\];/);
assert.ok(cfgMatch, 'loadExampleCSV() cfg literal not found');
const cfg = new Function(`return ${cfgMatch[1]};`)();

// Extract TEMPLATES.
const tplStart = html.indexOf('var TEMPLATES=[');
const tplEnd = html.indexOf('\n];', tplStart) + 3;
const TEMPLATES = new Function(`${html.slice(tplStart, tplEnd)}; return TEMPLATES;`)();

function templateByEnglishName(name) {
  const tpl = TEMPLATES.find((t) => t.ne === name);
  assert.ok(tpl, `template "${name}" not found in TEMPLATES`);
  return tpl;
}
function templateKp(tpl) { return (tpl.dPV / tpl.PVR) / (tpl.dOP / tpl.OPR); }
function nearKp(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
}

// ---------------------------------------------------------------------------
// Flow example <-> "Liquid Flow" template.
// ---------------------------------------------------------------------------
{
  const tpl = templateByEnglishName('Liquid Flow');
  assert.equal(cfg.flow.T, tpl.T, 'flow example T must match the Liquid Flow template');
  assert.equal(cfg.flow.tau, tpl.tau, 'flow example tau must match the Liquid Flow template');
  nearKp(cfg.flow.kp, templateKp(tpl)); // dOP/OPR=dPV/PVR=1 convention used by the example generator (0-100 scale)
  assert.equal(cfg.flow.dop, tpl.dOP, 'flow example dOP must match the Liquid Flow template');
}

// ---------------------------------------------------------------------------
// Temp example <-> "Heat Exchanger Outlet Temp" template.
// ---------------------------------------------------------------------------
{
  const tpl = templateByEnglishName('Heat Exchanger Outlet Temp');
  assert.equal(cfg.temp.T, tpl.T, 'temp example T must match the Heat Exchanger Outlet Temp template');
  assert.equal(cfg.temp.tau, tpl.tau, 'temp example tau must match the Heat Exchanger Outlet Temp template');
  nearKp(cfg.temp.kp, templateKp(tpl));
  assert.equal(cfg.temp.dop, tpl.dOP, 'temp example dOP must match the Heat Exchanger Outlet Temp template');
}

// ---------------------------------------------------------------------------
// noisy example must stay the same underlying process as flow (only the noise differs) --
// otherwise its own alignment silently drifts the next time flow's Kp/T/tau changes.
// ---------------------------------------------------------------------------
{
  assert.equal(cfg.noisy.kp, cfg.flow.kp, 'noisy example Kp must track the flow example');
  assert.equal(cfg.noisy.T, cfg.flow.T, 'noisy example T must track the flow example');
  assert.equal(cfg.noisy.tau, cfg.flow.tau, 'noisy example tau must track the flow example');
  assert.ok(cfg.noisy.noise > cfg.flow.noise, 'noisy example must have more noise than the flow example');
}

// ---------------------------------------------------------------------------
// level/deadtime are deliberately NOT aligned to a template (see loadExampleCSV()'s comment);
// pin that the comment explaining why is still present so the rationale doesn't silently rot.
// ---------------------------------------------------------------------------
{
  assert.match(fnSrc, /level's kp\/n were tuned together as an ensemble/, 'the level/deadtime non-alignment rationale comment must remain present');
}

console.log('Template/example CSV numeric alignment regression tests passed');
