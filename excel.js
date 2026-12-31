(function () {
  function escCsv(val) {
    const s = val === null || val === undefined ? '' : String(val);
    if (s.includes(';') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function exportEstimateCSV(state) {
    const cur = state.settings.currency || '₽';
    const headers = [
      'Категория', 'Наименование работ', 'Ед. изм.', `Цена за ед., ${cur}`,
      'План (объём)', `Сумма план, ${cur}`, 'Выполнено', `Заработано, ${cur}`,
      `Получено, ${cur}`, `Ушло в работу, ${cur}`, `Сальдо, ${cur}`, '% выполн.'
    ];
    const rows = [headers.map(escCsv).join(';')];
    const totals = window.KvadratDB.computeTotals(state);

    for (const it of state.items) {
      const m = window.KvadratDB.computeItemMetrics(it);
      rows.push([
        it.category, it.name, it.unit, it.price,
        it.plan, Math.round(m.planSum), it.completed, Math.round(m.earned),
        it.paid, it.spent, Math.round(m.balance), Math.round(m.pct)
      ].map(escCsv).join(';'));
    }

    rows.push([
      'ИТОГО', '', '', '',
      '', Math.round(totals.planSum), '', Math.round(totals.earned),
      Math.round(totals.paid), Math.round(totals.spent), Math.round(totals.balance), Math.round(totals.workPct)
    ].map(escCsv).join(';'));

    const dateTag = window.KvadratData.isoDateOffset(0);
    downloadBlob('\uFEFF' + rows.join('\r\n'), `kvadrat-smeta-${dateTag}.csv`, 'text/csv;charset=utf-8;');
  }

  function exportLogsCSV(state) {
    const headers = [
      'Дата', 'Время', 'Работник', 'Вид работ', 'Объём', 'Ед. изм.',
      'Цена за ед.', 'Заработано', 'Широта', 'Долгота', 'До объекта (м)', 'Примечание', 'Синхронизация'
    ];
    const rows = [headers.map(escCsv).join(';')];
    for (const r of state.reports) {
      const t = r.timestamp ? new Date(r.timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
      rows.push([
        r.date, t, r.workerName, r.itemName, r.volume, r.unit,
        r.unitPrice, Math.round(r.earned),
        r.gps ? r.gps.lat : '', r.gps ? r.gps.lng : '',
        r.gps && r.gps.distanceMeters !== null ? r.gps.distanceMeters : '',
        r.note || '', r.synced ? 'Отправлено' : 'Локально'
      ].map(escCsv).join(';'));
    }
    const dateTag = window.KvadratData.isoDateOffset(0);
    downloadBlob('\uFEFF' + rows.join('\r\n'), `kvadrat-reports-${dateTag}.csv`, 'text/csv;charset=utf-8;');
  }

  function parseCsvText(rawText) {
    const text = rawText.replace(/^\uFEFF/, '');
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (!lines.length) return [];

    // Auto-detect delimiter from header line
    const first = lines[0];
    const count = (ch) => (first.match(new RegExp(ch === '\t' ? '\\t' : `\\${ch}`, 'g')) || []).length;
    let delim = ';';
    if (count(',') > count(';') && count(',') >= count('\t')) delim = ',';
    else if (count('\t') > count(';')) delim = '\t';

    const parseLine = (line) => {
      const out = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === delim && !inQuotes) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    };

    return lines.map(parseLine);
  }

  function toNum(v) {
    if (v === null || v === undefined || v === '') return 0;
    const cleaned = String(v).replace(/\s+/g, '').replace(',', '.').replace(/[^\d.-]/g, '');
    const n = parseFloat(cleaned);
    return Number.isNaN(n) ? 0 : n;
  }

  function mapRowsToItems(matrix) {
    if (!matrix || matrix.length < 2) return [];
    const headerRow = matrix[0].map((h) => String(h || '').toLowerCase());

    const findCol = (patterns, fallback) => {
      const idx = headerRow.findIndex((h) => patterns.some((p) => h.includes(p)));
      return idx >= 0 ? idx : fallback;
    };

    const colCat = findCol(['катег', 'раздел', 'групп', 'category'], -1);
    const colName = findCol(['наимен', 'работ', 'позиц', 'назван', 'name'], 0);
    const colUnit = findCol(['ед', 'изм', 'unit'], -1);
    const colPrice = findCol(['цена', 'расценк', 'стоимост', 'price', 'rate'], -1);
    const colPlan = findCol(['план', 'объем', 'объём', 'площад', 'кв', 'кол-во', 'qty', 'plan'], -1);
    const colComp = findCol(['выполн', 'факт', 'completed', 'done'], -1);
    const colPaid = findCol(['получ', 'оплач', 'оплата', 'paid'], -1);
    const colSpent = findCol(['ушло', 'расход', 'затрат', 'spent'], -1);

    const items = [];
    for (let i = 1; i < matrix.length; i++) {
      const r = matrix[i];
      if (!r || !r.length) continue;
      const name = String(r[colName] ?? '').trim();
      if (!name || /^итого$/i.test(name) || /^итого/i.test(String(r[0] || '').trim())) continue;

      items.push({
        id: window.KvadratData.uid('i'),
        category: colCat >= 0 && r[colCat] ? String(r[colCat]).trim() : 'Прочее',
        name,
        unit: colUnit >= 0 && r[colUnit] ? String(r[colUnit]).trim() : 'м²',
        price: colPrice >= 0 ? toNum(r[colPrice]) : 0,
        plan: colPlan >= 0 ? toNum(r[colPlan]) : 0,
        completed: colComp >= 0 ? toNum(r[colComp]) : 0,
        paid: colPaid >= 0 ? toNum(r[colPaid]) : 0,
        spent: colSpent >= 0 ? toNum(r[colSpent]) : 0,
        manualPercent: null,
        materialId: '',
        matPerUnit: 0
      });
    }
    return items;
  }

  function loadSheetJsIfNeeded() {
    if (window.XLSX) return Promise.resolve(true);
    if (!navigator.onLine) return Promise.resolve(false);
    return new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
      s.onload = () => resolve(Boolean(window.XLSX));
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  async function importFile(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'csv' || ext === 'txt') {
      const text = await file.text();
      const matrix = parseCsvText(text);
      return { ok: true, items: mapRowsToItems(matrix) };
    }
    if (ext === 'xlsx' || ext === 'xls') {
      const loaded = await loadSheetJsIfNeeded();
      if (!loaded) {
        return {
          ok: false,
          reason: 'Для импорта .xlsx нужен интернет (для загрузки парсера). В офлайне сохраните смету в Excel как CSV (UTF-8) и загрузите снова.'
        };
      }
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const matrix = window.XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' });
      return { ok: true, items: mapRowsToItems(matrix) };
    }
    return { ok: false, reason: 'Поддерживаются только файлы .csv, .xlsx и .xls' };
  }

  window.KvadratExcel = {
    exportEstimateCSV,
    exportLogsCSV,
    importFile
  };
})();
