/**
 * Kvadrat — Бесплатный скрипт синхронизации с Google Таблицей (Apps Script).
 *
 * Как подключить:
 * 1. Создайте новую Google Таблицу (например, «Kvadrat — Объект»).
 * 2. Меню: Расширения -> Apps Script.
 * 3. Вставьте этот код вместо содержимого Code.gs и сохраните.
 * 4. Нажмите «Начать развертывание» -> «Новое развертывание» -> Тип: «Веб-приложение».
 *    - Выполнять от имени: «Я»
 *    - Кто имеет доступ: «Все»
 * 5. Скопируйте выданный URL (.../exec) и вставьте его в приложении:
 *    Настройки -> Синхронизация с Google Таблицей.
 */

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // Лист отчётов
    var logsSheet = ss.getSheetByName('Отчёты');
    if (!logsSheet) {
      logsSheet = ss.insertSheet('Отчёты');
      logsSheet.appendRow([
        'Дата и время', 'Объект', 'Работник', 'Вид работ', 'Объём', 'Ед. изм.',
        'Цена за ед.', 'Заработано', 'Готовность %', 'Широта', 'Долгота',
        'До объекта (м)', 'Примечание', 'ID записи'
      ]);
      logsSheet.setFrozenRows(1);
    }

    var records = payload.records || [];
    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      logsSheet.appendRow([
        r.timestamp || '',
        payload.projectName || '',
        r.workerName || '',
        r.itemName || '',
        r.volume || 0,
        r.unit || '',
        r.unitPrice || 0,
        r.earned || 0,
        r.progressOverride || '',
        r.gps ? r.gps.lat : '',
        r.gps ? r.gps.lng : '',
        r.gps && r.gps.distanceMeters !== null ? r.gps.distanceMeters : '',
        r.note || '',
        r.id || ''
      ]);
    }

    // Обновление листа «Смета» (снапшот)
    if (payload.estimate && payload.estimate.length > 0) {
      var estSheet = ss.getSheetByName('Смета');
      if (!estSheet) estSheet = ss.insertSheet('Смета');
      estSheet.clearContents();
      estSheet.appendRow([
        'Категория', 'Наименование работ', 'Ед. изм.', 'Цена за ед.',
        'План', 'План сумма', 'Выполнено', 'Заработано',
        'Получено', 'Ушло в работу', 'Сальдо', 'Готовность %'
      ]);
      for (var j = 0; j < payload.estimate.length; j++) {
        var it = payload.estimate[j];
        var planSum = (it.price || 0) * (it.plan || 0);
        var earned = it.manualEarned !== null && it.manualEarned !== undefined
          ? it.manualEarned
          : (it.price || 0) * (it.completed || 0);
        var pct = it.manualPercent !== null && it.manualPercent !== undefined
          ? it.manualPercent
          : (it.plan > 0 ? Math.round((it.completed / it.plan) * 100) : 0);
        estSheet.appendRow([
          it.category || '', it.name || '', it.unit || '', it.price || 0,
          it.plan || 0, planSum, it.completed || 0, earned,
          it.paid || 0, it.spent || 0, (it.paid || 0) - (it.spent || 0), pct + '%'
        ]);
      }
      estSheet.setFrozenRows(1);
    }

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, count: records.length }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, service: 'Kvadrat Webhook' }))
    .setMimeType(ContentService.MimeType.JSON);
}
