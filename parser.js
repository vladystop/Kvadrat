(function () {
  const WORD_NUMS = {
    'ноль': 0, 'один': 1, 'одна': 1, 'одну': 1, 'два': 2, 'две': 2, 'три': 3, 'четыре': 4,
    'пять': 5, 'шесть': 6, 'семь': 7, 'восемь': 8, 'девять': 9, 'десять': 10,
    'одиннадцать': 11, 'двенадцать': 12, 'тринадцать': 13, 'четырнадцать': 14, 'пятнадцать': 15,
    'шестнадцать': 16, 'семнадцать': 17, 'восемнадцать': 18, 'девятнадцать': 19,
    'двадцать': 20, 'тридцать': 30, 'сорок': 40, 'пятьдесят': 50, 'шестьдесят': 60,
    'семьдесят': 70, 'восемьдесят': 80, 'девяносто': 90, 'сто': 100, 'двести': 200,
    'триста': 300, 'четыреста': 400, 'пятьсот': 500, 'полтора': 1.5, 'полторы': 1.5
  };

  const STOP_WORDS = new Set([
    'и', 'в', 'на', 'по', 'за', 'под', 'для', 'из', 'к', 'с', 'со', 'до', 'от',
    'м', 'м2', 'м²', 'кв', 'квадрат', 'квадрата', 'квадратов', 'метр', 'метра', 'метров',
    'погон', 'погонных', 'штук', 'штуки', 'куб', 'куба', 'кубов', 'сделал', 'сделали',
    'положил', 'положили', 'уложил', 'уложили', 'готово', 'выполнил', 'выполнено',
    'сегодня', 'вчера', 'штукатурил', 'красил', 'точек', 'точки', 'точку'
  ]);

  function normalizeText(s) {
    return (s || '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[«»"'(),;:!?]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function ruStem(word) {
    if (word.length <= 3) return word;
    return word.replace(/(ами|ями|ого|его|ому|ему|ыми|ими|ость|ение|ация|ой|ей|ый|ий|ая|яя|ое|ее|ые|ие|ов|ев|ом|ем|ах|ях|ам|ям|ы|и|а|я|у|ю|е|о)$/g, '');
  }

  function extractNumber(rawText) {
    const clean = (rawText || '').toLowerCase().replace(/ё/g, 'е');
    // Match explicit digits first (prefer number before unit words if multiple)
    const unitNum = clean.match(/(\d+(?:[.,]\d+)?)\s*(?:м2|м²|кв\.?\s*м?|квадрат\w*|м\.?\s*п\.?|погон\w*|шт\w*|штук\w*|точ\w*|м3|м³|куб\w*|кг|л\b|процент\w*|%)/);
    if (unitNum) return parseFloat(unitNum[1].replace(',', '.'));

    const anyNum = clean.match(/\d+(?:[.,]\d+)?/);
    if (anyNum) return parseFloat(anyNum[0].replace(',', '.'));

    // Fallback: Russian spoken numbers
    const tokens = normalizeText(clean).split(' ');
    let total = 0;
    let found = false;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t in WORD_NUMS) {
        total += WORD_NUMS[t];
        found = true;
      } else if (found && t === 'с' && tokens[i + 1] && tokens[i + 1].startsWith('половин')) {
        total += 0.5;
        i++;
      }
    }
    return found ? total : null;
  }

  function parseLocalVoiceText(text, state) {
    const norm = normalizeText(text);
    if (!norm) return { ok: false, reason: 'Пустой текст' };

    // Detect if phrase looks like a payment or expense
    let intent = 'work';
    if (/(аванс|получил|оплата|оплатили|перевел|перевели|приход)/.test(norm)) {
      intent = 'payment';
    } else if (/(расход|потратил|купил|ушло|закупил|оплатил материал)/.test(norm)) {
      intent = 'expense';
    }

    // Match worker
    let matchedWorker = null;
    for (const w of state.workers) {
      const wTokens = normalizeText(w.name).split(' ').filter((t) => t.length >= 3);
      for (const wt of wTokens) {
        const ws = ruStem(wt);
        if (norm.includes(wt) || (ws.length >= 4 && norm.includes(ws))) {
          matchedWorker = w;
          break;
        }
      }
      if (matchedWorker) break;
    }

    // Match estimate item by token/stem overlap
    const textTokens = norm.split(' ').filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
    const textStems = textTokens.map(ruStem);
    let bestItem = null;
    let bestScore = 0;

    for (const it of state.items) {
      const nameNorm = normalizeText(it.name);
      const nameTokens = nameNorm.split(' ').filter((t) => t.length >= 3);
      const nameStems = nameTokens.map(ruStem);
      let score = 0;
      for (let i = 0; i < textStems.length; i++) {
        const ts = textStems[i];
        const tw = textTokens[i];
        if (!ts || ts.length < 3) continue;
        for (let j = 0; j < nameStems.length; j++) {
          const ns = nameStems[j];
          if (tw === nameTokens[j]) {
            score += 3;
          } else if (ts === ns && ts.length >= 3) {
            score += 2.2;
          } else if (ns.length >= 4 && (tw.startsWith(ns) || nameTokens[j].startsWith(ts))) {
            score += 1.6;
          }
        }
      }
      // Slight bonus for category match
      if (it.category && norm.includes(ruStem(normalizeText(it.category)))) {
        score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        bestItem = it;
      }
    }

    const volume = extractNumber(text);
    const isPercent = /(процент|%)/.test(norm);

    return {
      ok: true,
      intent,
      workerId: matchedWorker ? matchedWorker.id : null,
      workerName: matchedWorker ? matchedWorker.name : null,
      itemId: bestScore >= 1.5 && bestItem ? bestItem.id : null,
      itemName: bestScore >= 1.5 && bestItem ? bestItem.name : null,
      volume: isPercent ? null : volume,
      percent: isPercent ? volume : null,
      confidence: bestScore >= 3 ? 'high' : bestScore >= 1.5 ? 'medium' : 'low'
    };
  }

  function stripDataUrlPrefix(dataUrl) {
    const idx = (dataUrl || '').indexOf(',');
    return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
  }

  function extractJsonBlock(txt) {
    const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const raw = fenced ? fenced[1].trim() : txt.trim();
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(raw.slice(start, end + 1));
    }
    return JSON.parse(raw);
  }

  async function callGemini(settings, parts) {
    const apiKey = (settings.geminiApiKey || '').trim();
    if (!apiKey) throw new Error('Не задан API-ключ Gemini в настройках.');
    const model = (settings.geminiModel || 'gemini-2.5-flash').trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { temperature: 0.1 }
      })
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      throw new Error(`Gemini API HTTP ${res.status}: ${errTxt.slice(0, 140)}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!text) throw new Error('Пустой ответ от Gemini API.');
    return text;
  }

  async function parseWithGemini(text, state) {
    const worksList = state.items.map((it) => `${it.id} | ${it.name} (${it.unit})`).join('\n');
    const workersList = state.workers.map((w) => `${w.id} | ${w.name}`).join('\n');
    const prompt = [
      'Разбери голосовой строительный отчёт и верни СТРОГО JSON без лишнего текста.',
      'Схема: {"workerId": string|null, "itemId": string|null, "volume": number|null, "percent": number|null, "note": string}',
      'Список работников:\n' + workersList,
      'Список видов работ из сметы:\n' + worksList,
      'Фраза: "' + text + '"'
    ].join('\n\n');

    const raw = await callGemini(state.settings, [{ text: prompt }]);
    return extractJsonBlock(raw);
  }

  async function analyzePhotoWithGemini(dataUrl, item, hintNote, state) {
    const prompt = [
      'Ты — помощник прораба. Оцени примерный объём выполненной строительной работы по фотографии.',
      item ? `Вид работ: ${item.name} (единица измерения: ${item.unit}, план по смете: ${item.plan} ${item.unit}).` : 'Вид работ пока не выбран.',
      hintNote ? `Дополнительная подсказка от прораба: ${hintNote}` : '',
      'Будь реалистичен и честно укажи степень уверенности (высокая/средняя/низкая), так как без масштабной линейки на фото оценка приблизительная.',
      'Верни СТРОГО JSON: {"estimatedVolume": number|null, "unit": string, "confidence": "высокая"|"средняя"|"низкая", "comment": string}'
    ].filter(Boolean).join('\n');

    const raw = await callGemini(state.settings, [
      { text: prompt },
      {
        inline_data: {
          mime_type: 'image/jpeg',
          data: stripDataUrlPrefix(dataUrl)
        }
      }
    ]);
    return extractJsonBlock(raw);
  }

  async function testGeminiKey(settings) {
    const raw = await callGemini(settings, [{ text: 'Ответь одним словом: ОК' }]);
    return raw.trim();
  }

  window.KvadratParser = {
    parseLocalVoiceText,
    parseWithGemini,
    analyzePhotoWithGemini,
    testGeminiKey
  };
})();
