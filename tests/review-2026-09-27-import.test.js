// v1.4.0 data import: (A) the .xlsx reader on a workbook written by an independent library
// (openpyxl: inline strings, package-absolute part paths, a notes sheet before the data sheet) and
// end-to-end through the CSV pipeline into identifyCore; (B) a workbook assembled here part by part
// with the features Excel itself writes (shared strings with rich-text runs and phonetic hints,
// the 1904 date system, built-in and custom date/time formats, cached formula values, prefixed
// elements, a stored ZIP entry, a chart sheet); (C) the text parsing used for pasted Excel blocks:
// thousands separators, displayed date-time forms, day/month order and midnight roll-over.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function extractFunction(name) {
  let start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing function ${name}`);
  if (html.slice(start - 6, start) === 'async ') start -= 6;
  let depth = 0, seen = false;
  for (let i = start; i < html.length; i++) {
    if (html[i] === '{') { depth++; seen = true; }
    else if (html[i] === '}') { depth--; if (seen && depth === 0) return html.slice(start, i + 1); }
  }
  throw new Error(`unterminated function ${name}`);
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (tol ${tol})`);

const io = new Function(`${['xmlText', 'zipDirectory', 'zipText', 'xlsxFmtKind', 'xlsxStyleKinds', 'xlsxSerialOut',
  'xlsxColIndex', 'xlsxRead', 'xlsxSheetText', 'cleanCSVData', 'detectCSVDelimiter', 'parseCSVLine', 'parseCSVRows',
  'parseCSVNumber', 'parseTimeValue', 'normalizeTimeValues', 'median'].map(extractFunction).join('\n')}
  return {xlsxRead, xlsxSheetText, xlsxFmtKind, xlsxSerialOut, zipDirectory, parseCSVRows, parseCSVLine, parseCSVNumber, parseTimeValue, normalizeTimeValues};`)();
const idNames = ['median', 'arrMin', 'arrMax', 'detectSustainedStep', 'detectInverseResponse', 'aiccScore', 'linReg',
  'idSimulate', 'idPredict', 'idTwoPoint', 'idSolveLin', 'idNssCols', 'idLinLS', 'idFitModel', 'nmMinimize', 'fitCI95', 'fitCI95Core', 'identifyCore'];
const ident = new Function(`${idNames.map(extractFunction).join('\n')}; return {identifyCore};`)();

// Local wall-clock seconds, the same reading the tool applies to a displayed date-time.
const local = (y, mo, d, h = 0, mi = 0, s = 0) => new Date(y, mo - 1, d, h, mi, 0).getTime() / 1000 + s;

// ---- minimal ZIP writer (stored or deflated entries) for the hand-built workbook
const CRC_T = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (b) => { let c = -1; for (const x of b) c = CRC_T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function zip(files) {
  const locals = [], centrals = []; let off = 0;
  for (const [name, text, stored] of files) {
    const raw = Buffer.from(text, 'utf8'), data = stored ? raw : zlib.deflateRawSync(raw), nm = Buffer.from(name, 'utf8');
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(stored ? 0 : 8, 8); lh.writeUInt32LE(crc32(raw), 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(stored ? 0 : 8, 10); ch.writeUInt32LE(crc32(raw), 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nm, data); centrals.push(ch, nm); off += 30 + nm.length + data.length;
  }
  const cd = Buffer.concat(centrals), eo = Buffer.alloc(22);
  eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(files.length, 8); eo.writeUInt16LE(files.length, 10); eo.writeUInt32LE(cd.length, 12); eo.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, eo]));
}

(async () => {
  let n = 0;

  // ---- (A) openpyxl-written workbook → TSV → CSV pipeline → identification
  {
    const buf = fs.readFileSync(path.join(__dirname, 'fixtures', 'step-test.xlsx'));
    const book = await io.xlsxRead(buf);
    assert.deepEqual(book.sheets.map((s) => s.name), ['说明', '阶跃数据']);
    assert.equal(book.sheets[0].rows.length, 2, 'the notes sheet');
    const sh = book.sheets[1];
    assert.equal(sh.rows.length, 242, 'header + 241 samples');
    assert.deepEqual(sh.rows[0], ['时间', 'PV', 'OP', '备注', 'PV_copy']);
    assert.equal(sh.rows[1][0], '2026-09-27T10:00:00', 'date-time cell (custom yyyy-mm-dd hh:mm:ss) → local ISO text');
    assert.equal(sh.rows[241][0], '2026-09-27T10:08:00');
    assert.equal(sh.rows[31][3], '阶跃', 'inline string');
    assert.equal(sh.rows[101][3], '&<>"\'', 'XML entities decoded');
    assert.equal(sh.rows[1][4], '', 'formula without a cached value reads as empty');

    const parsed = io.parseCSVRows(io.xlsxSheetText(sh), '\t');
    assert.equal(parsed.delimiter, '\t');
    assert.equal(parsed.rawRows[101][3], '&<>"\'', 'a cell with a double quote survives the TSV round trip');
    assert.equal(parsed.rawRows[101].length, 5, '…without shifting the columns after it');
    const body = parsed.rawRows.slice(1);
    const t = io.normalizeTimeValues(body.map((r) => r[0]), '\t', 1);
    t.forEach((v, i) => near(v, 2 * i, 1e-6, `time of sample ${i}`));
    const rows = body.map((r, i) => [t[i], io.parseCSVNumber(r[1], '\t'), io.parseCSVNumber(r[2], '\t'), NaN, NaN]);
    rows.cols = { op: true, sp: false, valve: false };
    const r = ident.identifyCore(rows, { cols: rows.cols, testMode: 'open', window: null, opRange: 100, pvRange: 100 });
    assert.ok(r && r.fit, 'identification ran');
    assert.equal(r.fit.modelKey, 'fopdt');
    near(r.fit.Kp, 0.8, 0.01, 'Kp from the .xlsx record'); near(r.fit.T, 40, 1.5, 'T'); near(r.fit.tau, 6, 0.6, 'tau');
    n++;
  }

  // ---- (B) hand-built workbook with Excel's own features
  {
    const NS = 'xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    const RT = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const wb = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<x:workbook ${NS}><x:workbookPr date1904="1"/><x:sheets>`
      + `<x:sheet name="Data &amp; notes" sheetId="1" r:id="rId7"/><x:sheet name="Chart1" sheetId="2" r:id="rId8"/></x:sheets></x:workbook>`;
    const rels = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + `<Relationship Id="rId7" Type="${RT}/worksheet" Target="worksheets/sheet1.xml"/>`
      + `<Relationship Id="rId8" Type="${RT}/chartsheet" Target="chartsheets/sheet1.xml"/>`
      + `<Relationship Id="rId9" Type="${RT}/styles" Target="styles.xml"/>`
      + `<Relationship Id="rId10" Type="${RT}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`;
    const sst = `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="6" uniqueCount="6">`
      + `<si><t>Time</t></si><si><r><rPr><b/></rPr><t>P</t></r><r><t xml:space="preserve">V </t></r></si><si><t>OP</t></si>`
      + `<si><t>温度</t><rPh sb="0" eb="2"><t>おんど</t></rPh><phoneticPr fontId="1"/></si><si><t>a&lt;b &amp; "c"</t></si><si/></sst>`;
    const styles = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="170" formatCode="[h]:mm:ss;@"/></numFmts>`
      + `<cellStyleXfs count="1"><xf numFmtId="14"/></cellStyleXfs>`
      + `<cellXfs count="5"><xf numFmtId="0"/><xf numFmtId="22" applyNumberFormat="1"/><xf numFmtId="21"/><xf numFmtId="170"/><xf numFmtId="2"/></cellXfs></styleSheet>`;
    const base1904 = 46292 - 1462 + 10 / 24; // 2026-09-27 10:00:00 in the 1904 date system
    let rowsXml = `<x:row r="1" spans="1:7"><x:c r="A1" t="s"><x:v>0</x:v></x:c><x:c r="B1" t="s"><x:v>1</x:v></x:c><x:c r="C1" t="s"><x:v>2</x:v></x:c>`
      + `<x:c r="D1" t="s"><x:v>3</x:v></x:c><x:c r="E1" t="inlineStr"><x:is><x:t>Elapsed</x:t></x:is></x:c><x:c r="F1" t="s"><x:v>5</x:v></x:c><x:c r="G1" t="str"><x:v>Clock</x:v></x:c></x:row>`;
    for (let i = 0; i < 12; i++) {
      const rr = i + 2, pv = (50 + i * 0.25).toFixed(2);
      let extra = '';
      if (i === 0) extra = `<x:c r="F${rr}" t="s"><x:v>4</x:v></x:c>`;
      if (i === 1) extra = `<x:c r="F${rr}" t="b"><x:v>1</x:v></x:c>`;
      if (i === 2) extra = `<x:c r="F${rr}" t="e"><x:v>#DIV/0!</x:v></x:c>`;
      if (i === 3) extra = `<x:c r="F${rr}" t="d"><x:v>2026-09-27T10:00:00</x:v></x:c>`;
      rowsXml += `<x:row r="${rr}" x14ac:dyDescent="0.25"><x:c r="A${rr}" s="1"><x:v>${base1904 + 2 * i / 86400}</x:v></x:c>`
        + `<x:c r="B${rr}" s="4"><x:v>${pv}</x:v></x:c>` + (i === 5 ? '' : `<x:c r="C${rr}"><x:v>${40 + (i >= 4 ? 10 : 0)}</x:v></x:c>`)
        + `<x:c r="D${rr}"><x:f>B${rr}*2</x:f><x:v>${(2 * pv).toFixed(1)}</x:v></x:c>`
        + `<x:c r="E${rr}" s="3"><x:v>${i === 11 ? 1.25 : 2 * i / 86400}</x:v></x:c>` + extra
        + `<x:c r="G${rr}" s="2"><x:v>${0.5 + i / 86400}</x:v></x:c></x:row>`;
    }
    rowsXml += `<x:row r="20"><x:c r="A20" s="1"/><x:c r="B20" t="s"><x:v>5</x:v></x:c></x:row>`;
    const sheet = `<x:worksheet ${NS} xmlns:x14ac="http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac"><x:dimension ref="A1:G13"/><x:sheetData>${rowsXml}</x:sheetData></x:worksheet>`;
    const buf = zip([
      ['[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'],
      ['xl/workbook.xml', wb], ['xl/_rels/workbook.xml.rels', rels], ['xl/sharedStrings.xml', sst, true],
      ['xl/styles.xml', styles], ['xl/worksheets/sheet1.xml', sheet], ['xl/chartsheets/sheet1.xml', '<chartsheet/>'],
    ]);
    const book = await io.xlsxRead(buf);
    assert.deepEqual(book.sheets.map((s) => s.name), ['Data & notes'], 'the chart sheet is not listed');
    const R = book.sheets[0].rows;
    assert.equal(R.length, 13, 'an all-empty row is skipped');
    assert.deepEqual(R[0], ['Time', 'PV ', 'OP', '温度', 'Elapsed', '', 'Clock'], 'shared strings: rich-text runs joined, phonetic hint dropped');
    assert.equal(R[1][0], '2026-09-27T10:00:00', '1904 date system, built-in format 22');
    assert.equal(R[12][0], '2026-09-27T10:00:22');
    assert.equal(R[1][1], '50.00', 'a plain number keeps its stored text');
    assert.equal(R[3][3], '101.0', 'cached formula value');
    assert.equal(R[6][2], '', 'a missing cell leaves its column empty');
    assert.equal(R[6][3], '102.5', 'the columns after a gap keep their place');
    assert.equal(R[2][4], '2', 'elapsed [h]:mm:ss → seconds');
    assert.equal(R[12][4], '108000', 'elapsed time over 24 h');
    assert.equal(R[1][6], '43200', 'time-of-day format 21 → seconds');
    assert.equal(R[1][5], 'a<b & "c"');
    assert.equal(R[2][5], '1', 'boolean');
    assert.equal(R[3][5], '', 'error cell reads as empty');
    assert.equal(R[4][5], '2026-09-27T10:00:00', 'ISO date cell (t="d")');
    const txt = io.xlsxSheetText(book.sheets[0]);
    const line = io.parseCSVLine(txt.split('\n')[1], '\t');
    assert.equal(line[5], 'a<b & "c"', 'quoted in the TSV text and unquoted by the parser');
    assert.equal(line.length, 7);
    await assert.rejects(io.xlsxRead(new Uint8Array(200)), /not a ZIP/);
    n++;
  }

  // ---- number formats (xlsxFmtKind) and serial conversion
  {
    assert.equal(io.xlsxFmtKind(14), 1); assert.equal(io.xlsxFmtKind(22), 1); assert.equal(io.xlsxFmtKind(21), 2); assert.equal(io.xlsxFmtKind(46), 2);
    assert.equal(io.xlsxFmtKind(2), 0); assert.equal(io.xlsxFmtKind(164, 'General'), 0); assert.equal(io.xlsxFmtKind(164, '0.00E+00'), 0);
    assert.equal(io.xlsxFmtKind(165, '[$-zh-CN]yyyy"年"m"月"d"日" hh:mm'), 1);
    assert.equal(io.xlsxFmtKind(166, 'mm:ss.0'), 2);
    assert.equal(io.xlsxFmtKind(167, '#,##0.00 "days"'), 0, 'letters inside quotes are literal text');
    assert.equal(io.xlsxSerialOut(46292.5, 1, false), '2026-09-27T12:00:00');
    assert.equal(io.xlsxSerialOut(0.25, 1, false), '21600', 'a date format on a time-of-day value (zh-CN built-in 32–35) → seconds');
    assert.equal(io.xlsxSerialOut(46292 + 1.5 / 86400, 1, false), '2026-09-27T00:00:01.500', 'milliseconds kept');
    n++;
  }

  // ---- (C) pasted text: numbers, date-time forms, day/month order, midnight
  {
    const N = (s, d = '\t') => io.parseCSVNumber(s, d);
    assert.equal(N('1,234.5'), 1234.5); assert.equal(N('1,234,567'), 1234567); assert.equal(N('-1.234,5'), -1234.5);
    assert.equal(N('1 234,5'), 1234.5); assert.equal(N('1 234'), 1234); assert.equal(N('12,5'), 12.5, 'decimal comma (non-comma delimiter)');
    assert.equal(N('1,234'), 1.234, 'a lone "1,234" keeps the decimal-comma reading');
    const T = (s, dmy) => io.parseTimeValue(s, '\t', 1, dmy);
    assert.equal(T('10:00:05'), 36005); assert.equal(T('10:05'), 36300); assert.equal(T('10:00:05.25'), 36005.25);
    assert.equal(T('10:00:05 PM'), 36005 + 43200); assert.equal(T('12:00:05 AM'), 5); assert.equal(T('下午3:00:05'), 15 * 3600 + 5); assert.equal(T('上午 12:30'), 1800);
    assert.equal(T('10时0分5秒'), 36005);
    assert.equal(T('2026-09-27 10:00:05'), local(2026, 9, 27, 10, 0, 5));
    assert.equal(T('2026-09-27T10:00:05.123'), local(2026, 9, 27, 10, 0, 5.123));
    assert.equal(T('2026/9/27 10:00'), local(2026, 9, 27, 10));
    assert.equal(T('2026年9月27日 10时0分5秒'), local(2026, 9, 27, 10, 0, 5));
    assert.equal(T('2026年9月27日10时0分'), local(2026, 9, 27, 10));
    assert.equal(T('27.09.2026 10:00:05'), local(2026, 9, 27, 10, 0, 5), 'dotted dates are day-first');
    assert.equal(T('9/27/2026 3:00:05 PM'), local(2026, 9, 27, 15, 0, 5), 'slashed dates with a field > 12 settle their own order');
    assert.equal(T('27/09/2026 10:00'), local(2026, 9, 27, 10));
    assert.equal(T('05/09/2026 10:00'), local(2026, 5, 9, 10), 'ambiguous slashed date alone: month first');
    assert.equal(T('05/09/2026 10:00', true), local(2026, 9, 5, 10), 'column decision: day first');
    assert.ok(Number.isNaN(T('13/13/2026')), 'no valid order');
    assert.equal(T('2026-09-27T10:00:05Z'), Date.UTC(2026, 8, 27, 10, 0, 5) / 1000, 'an explicit zone is honoured');
    assert.ok(Number.isNaN(T('时间')) && Number.isNaN(T('Time')), 'header words are not times');

    // a UK record crossing midnight 05/09 → 06/09: day-first keeps a 2 s step, month-first would jump a month
    const uk = ['05/09/2026 23:59:56', '05/09/2026 23:59:58', '06/09/2026 00:00:00', '06/09/2026 00:00:02'];
    assert.deepEqual(io.normalizeTimeValues(uk, '\t', 1), [0, 2, 4, 6]);
    const us = ['09/05/2026 23:59:58', '09/06/2026 00:00:00', '09/06/2026 00:00:02'];
    assert.deepEqual(io.normalizeTimeValues(us, '\t', 1), [0, 2, 4], 'US order kept when it is the monotonic one');
    assert.deepEqual(io.normalizeTimeValues(['23:59:58', '23:59:59', '00:00:00', '00:00:01'], '\t', 1), [86398, 86399, 86400, 86401], 'clock times unwrap at midnight');
    assert.deepEqual(io.normalizeTimeValues(['0', '1.5', '3'], '\t', 60), [0, 90, 180], 'bare numbers scaled by the unit');
    n++;
  }

  // ---- Excel serial days in a pasted time column switch the unit to days, once per file
  {
    const els = { s_csv_time: { value: '0' }, s_csv_timeunit: { value: '1' } };
    const document = { getElementById: (id) => els[id] };
    const lib = new Function('document', `var CSV_RAW=null,CSV_TIME_NOTE='',CSV_TU_AUTO=false;${extractFunction('median')}\n${extractFunction('csvDetectExcelSerial')}
      return {run(rows){CSV_RAW={rows};CSV_TIME_NOTE='';csvDetectExcelSerial();return {unit:document.getElementById('s_csv_timeunit').value,note:CSV_TIME_NOTE,auto:CSV_TU_AUTO};}};`)(document);
    const serial = Array.from({ length: 20 }, (_, i) => [String(46292.41666 + 2 * i / 86400), '50']);
    assert.deepEqual(lib.run(serial), { unit: '86400', note: 'csv_excel_days', auto: true });
    els.s_csv_timeunit.value = '1';
    assert.equal(lib.run(Array.from({ length: 20 }, (_, i) => [String(2 * i), '50'])).unit, '1', 'plain seconds untouched');
    assert.equal(lib.run(Array.from({ length: 20 }, (_, i) => [String(46292 + i), '50'])).unit, '1', 'one-day steps are not a sub-second record');
    n++;
  }

  console.log(`# import suite passed (${n} groups)`);
})().catch((e) => { console.error(e); process.exit(1); });
