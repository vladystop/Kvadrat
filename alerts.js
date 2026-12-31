(function () {
  function evaluateAlerts(state) {
    const alerts = [];
    const cur = state.settings.currency || '₽';
    const warnPct = Number(state.settings.warnThreshold) || 85;
    const fmt = (n) => Math.round(n).toLocaleString('ru-RU');

    // 1. Estimate volume / limit alerts
    for (const it of state.items) {
      const m = window.KvadratDB.computeItemMetrics(it);
      if (it.plan > 0 && it.completed > it.plan * 1.001) {
        alerts.push({
          level: 'danger',
          title: `Превышение объёма: ${it.name}`,
          text: `Факт ${it.completed} ${it.unit} больше плана ${it.plan} ${it.unit} (${Math.round(m.pct)}%).`
        });
      } else if (it.plan > 0 && m.pct >= warnPct && m.pct < 100) {
        alerts.push({
          level: 'warning',
          title: `Близко к лимиту (${Math.round(m.pct)}%): ${it.name}`,
          text: `Осталось ${Number((it.plan - it.completed).toFixed(2))} ${it.unit} до плана.`
        });
      }
      if (m.spent > m.planSum && m.planSum > 0) {
        alerts.push({
          level: 'danger',
          title: `Перерасход бюджета: ${it.name}`,
          text: `Ушло в работу ${fmt(m.spent)} ${cur} при плане ${fmt(m.planSum)} ${cur}.`
        });
      } else if (m.spent > m.paid && m.paid > 0) {
        alerts.push({
          level: 'warning',
          title: `Кассовый разрыв: ${it.name}`,
          text: `Ушло ${fmt(m.spent)} ${cur}, а получено ${fmt(m.paid)} ${cur} (дефицит ${fmt(m.spent - m.paid)} ${cur}).`
        });
      }
    }

    // 2. Material stock alerts
    for (const mat of state.materials) {
      if (mat.stock <= 0) {
        alerts.push({
          level: 'danger',
          title: `Закончился материал: ${mat.name}`,
          text: `Остаток: ${Number(mat.stock.toFixed(2))} ${mat.unit}. Требуется закупка!`
        });
      } else if (mat.stock <= mat.minStock) {
        alerts.push({
          level: 'warning',
          title: `Мало на складе: ${mat.name}`,
          text: `Осталось ${Number(mat.stock.toFixed(2))} ${mat.unit} (порог ${mat.minStock} ${mat.unit}).`
        });
      }
    }

    // 3. Recent GPS outside geofence alerts (last 3 days)
    const radius = Number(state.settings.siteRadius) || 200;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 3);
    for (const r of state.reports) {
      if (r.gps && r.gps.distanceMeters !== null && r.gps.distanceMeters > radius) {
        const rd = new Date(r.timestamp || r.date);
        if (rd >= cutoff) {
          alerts.push({
            level: 'info',
            title: `Отчёт вне геозоны (${r.gps.distanceMeters} м)`,
            text: `${r.workerName} • ${r.itemName} (${r.date}) — до объекта больше ${radius} м.`
          });
        }
      }
    }

    return alerts;
  }

  function sendBrowserNotification(title, body) {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      try {
        new Notification(title, { body, icon: './icons/icon-192.png' });
      } catch (e) {
        // Silently ignore on restricted WebViews
      }
    }
  }

  window.KvadratAlerts = {
    evaluateAlerts,
    sendBrowserNotification
  };
})();
