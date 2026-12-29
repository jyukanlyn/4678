const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const RETRY_STATUS = new Set([429, 500, 502, 503, 504]);

export async function callGemini({
  apiKey,
  model = 'gemini-3.5-flash-lite',
  systemPrompt,
  contents,
  timeoutMs = 30_000,
  maxRetries = 2
}) {
  if (!apiKey) throw new Error('缺少 GEMINI_API_KEY 環境變數');
  if (!Array.isArray(contents) || contents.length === 0) {
    throw new Error('contents 必須是非空陣列');
  }

  const body = JSON.stringify({
    ...(systemPrompt && { systemInstruction: { parts: [{ text: systemPrompt }] } }),
    contents,
    generationConfig: {
      // 新模型會忽略 temperature，故移除
      maxOutputTokens: 4096, // 思考與回覆共用此上限
      thinkingConfig: { thinkingLevel: 'minimal' },
      responseMimeType: 'application/json'
    }
  });

  const data = await request(
    `${API_BASE}/${encodeURIComponent(model)}:generateContent`,
    { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body },
    timeoutMs,
    maxRetries
  );

  const candidate = data?.candidates?.[0];
  if (!candidate) {
    throw new Error(`Gemini 沒有回傳內容 (${data?.promptFeedback?.blockReason ?? '原因不明'})`);
  }
  if (candidate.finishReason && candidate.finishReason !== 'STOP') {
    throw new Error(`Gemini 回覆未正常完成 (${candidate.finishReason})`);
  }

  const raw = (candidate.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('')
    .trim();
  if (!raw) throw new Error('Gemini 回覆為空');

  return normalize(raw);
}

async function request(url, options, timeoutMs, maxRetries) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) return await res.json();
    } catch (err) {
      if (attempt >= maxRetries) throw new Error(`Gemini 連線失敗: ${err.message}`, { cause: err });
      await backoff(attempt);
      continue;
    }

    const errText = await res.text().catch(() => '');
    if (!RETRY_STATUS.has(res.status) || attempt >= maxRetries) {
      throw new Error(`Gemini API 錯誤 (${res.status}): ${errText.slice(0, 500)}`);
    }
    await backoff(attempt);
  }
}

const backoff = (attempt) =>
  new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt + Math.random() * 250));

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// 保證回傳格式固定為 { reply, broadcast, deltas }
function normalize(raw) {
  let parsed;
  try {
    parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    // 看起來是壞掉的 JSON 就報錯，避免把原始碼顯示給使用者
    if (/^[[{`]/.test(raw)) throw new Error('Gemini 回傳的 JSON 格式錯誤');
    return { reply: raw, broadcast: '', deltas: {} };
  }
  if (!isObject(parsed)) throw new Error('Gemini 回傳的 JSON 不是物件');

  return {
    ...parsed,
    reply: typeof parsed.reply === 'string' ? parsed.reply : '',
    broadcast: typeof parsed.broadcast === 'string' ? parsed.broadcast : '',
    deltas: isObject(parsed.deltas) ? parsed.deltas : {}
  };
}