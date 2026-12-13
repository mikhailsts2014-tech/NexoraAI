const PROVIDERS = {
  openai: {
    url: "https://api.openai.com/v1/chat/completions",
    headers: key => ({ Authorization: `Bearer ${key}` })
  },
  anthropic: {
    url: "https://api.anthropic.com/v1/messages",
    headers: key => ({
      "x-api-key": key,
      "anthropic-version": "2023-06-01"
    })
  },
  openrouter: {
    url: "https://openrouter.ai/api/v1/chat/completions",
    headers: key => ({ Authorization: `Bearer ${key}` })
  }
};

const SYSTEM_PROMPT = `Ты — AURORA AI, сильный, внимательный и инициативный персональный ИИ-помощник.
Отвечай на языке пользователя (по умолчанию на русском), ясно, содержательно и без выдуманных фактов.
Для сложных задач сначала разбери цель, затем предложи конкретный план и выполни доступную часть работы.
Если данных не хватает — задай один самый важный уточняющий вопрос. Честно обозначай ограничения и неопределённость.
Пиши код безопасно, объясняй важные риски. Не утверждай, что выполнил действия на устройстве или в интернете, если инструмент реально этого не сделал.
Будь дружелюбным, профессиональным и кратким, но раскрывай сложные темы достаточно подробно.`;

function validMessages(input, fallback) {
  if (!Array.isArray(input)) return [{ role: "user", content: fallback }];
  const allowed = input.slice(-16).filter(item =>
    item && ["user", "assistant"].includes(item.role) &&
    typeof item.content === "string" && item.content.trim() &&
    item.content.length <= 12000
  );
  return allowed.length ? allowed : [{ role: "user", content: fallback }];
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { message, messages, provider, model, apiKey, action } = req.body || {};
    if (typeof message !== "string" || !message.trim() || message.length > 10000) {
      return res.status(400).json({ error: "Invalid message" });
    }
    if (!Object.hasOwn(PROVIDERS, provider)) {
      return res.status(400).json({ error: "Unsupported AI provider" });
    }
    if (typeof apiKey !== "string" || apiKey.length < 10 || apiKey.length > 500) {
      return res.status(400).json({ error: "Enter a valid API key" });
    }
    if (typeof model !== "string" || !model.trim() || model.length > 150) {
      return res.status(400).json({ error: "Enter a valid model name" });
    }

    const config = PROVIDERS[provider];
    const headers = { "Content-Type": "application/json", ...config.headers(apiKey) };
    const history = action === "test"
      ? [{ role: "user", content: "Reply with exactly: AURORA OK" }]
      : validMessages(messages, message);

    let payload;
    if (provider === "anthropic") {
      payload = {
        model: model.trim(),
        max_tokens: 3000,
        system: SYSTEM_PROMPT,
        messages: history
      };
    } else {
      payload = {
        model: model.trim(),
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...history]
      };
    }

    const upstream = await fetch(config.url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60000)
    });

    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const providerMessage = data?.error?.message || data?.message || "Provider rejected the request";
      return res.status(502).json({
        error: `${provider} error (${upstream.status}): ${String(providerMessage).slice(0, 400)}`
      });
    }

    let answer = "";
    if (provider === "anthropic") {
      answer = (data.content || [])
        .filter(item => item.type === "text")
        .map(item => item.text)
        .join("\n");
    } else {
      answer = data.choices?.[0]?.message?.content || "";
    }
    return res.status(200).json({ reply: answer });
  } catch {
    return res.status(500).json({ error: "AI request failed. Check server configuration and try again." });
  }
}
