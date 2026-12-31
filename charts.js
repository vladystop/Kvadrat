(function () {
  function renderDailyChart(container, reports, days, currency) {
    const dayMap = new Map();
    const list = [];
    const now = new Date();

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
      const item = { key, label, sum: 0, count: 0 };
      dayMap.set(key, item);
      list.push(item);
    }

    for (const r of reports) {
      if (dayMap.has(r.date)) {
        const entry = dayMap.get(r.date);
        entry.sum += Number(r.earned) || 0;
        entry.count += 1;
      }
    }

    const totalPeriod = list.reduce((acc, x) => acc + x.sum, 0);
    const maxVal = Math.max(1000, ...list.map((x) => x.sum));
    const W = 620;
    const H = 200;
    const padL = 10;
    const padR = 10;
    const padT = 26;
    const padB = 30;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const step = innerW / list.length;
    const barW = Math.max(6, Math.min(44, step * 0.64));

    const bars = list.map((d, idx) => {
      const cx = padL + idx * step + step / 2;
      const h = d.sum > 0 ? Math.max(4, (d.sum / maxVal) * innerH) : 2;
      const y = padT + innerH - h;
      const isToday = idx === list.length - 1;
      const fill = d.sum === 0 ? 'var(--border)' : isToday ? '#F59E0B' : '#10B981';
      const showLbl = days <= 14 || idx % Math.ceil(days / 7) === 0 || isToday;
      const valStr = d.sum >= 1000 ? `${Math.round(d.sum / 100) / 10}к` : (d.sum > 0 ? String(Math.round(d.sum)) : '');
      return `
        <g>
          <title>${d.label}: ${Math.round(d.sum).toLocaleString('ru-RU')} ${currency} (${d.count} отч.)</title>
          <rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${fill}"></rect>
          ${(days <= 14 && d.sum > 0) ? `<text x="${cx.toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text)">${valStr}</text>` : ''}
          ${showLbl ? `<text x="${cx.toFixed(1)}" y="${H - 9}" text-anchor="middle" font-size="11" fill="var(--text-muted)">${d.label}</text>` : ''}
        </g>
      `;
    }).join('');

    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;margin-bottom:4px">
        <span class="muted">Итого за ${days} дн.:</span>
        <strong class="num" style="color:var(--success)">${Math.round(totalPeriod).toLocaleString('ru-RU')} ${currency}</strong>
      </div>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="График заработка по дням">
        <line x1="${padL}" y1="${padT + innerH}" x2="${W - padR}" y2="${padT + innerH}" stroke="var(--border)" stroke-width="1"/>
        <line x1="${padL}" y1="${padT + innerH / 2}" x2="${W - padR}" y2="${padT + innerH / 2}" stroke="var(--border)" stroke-width="1" stroke-dasharray="4 4"/>
        ${bars}
      </svg>
    `;
  }

  window.KvadratCharts = { renderDailyChart };
})();
