const PROVIDERS = {
  openai: {
    url: "https://api.openai.com/v1/chat/completions",
    headers: key => ({ Authorization: `Bearer ${key}` })
  },
  anthropic: {
    url: "https://api.anthropic.com/v1/messages",
    headers: key => ({
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "false"
    })
  },
  openrouter: {
    url: "https://openrouter.ai/api/v1/chat/completions",
    headers: key => ({ Authorization: `Bearer ${key}` })
  }
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { message, provider, model, apiKey } = req.body || {};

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
    const headers = {
      "Content-Type": "application/json",
      ...config.headers(apiKey)
    };
    let payload;

    if (provider === "anthropic") {
      payload = {
        model: model.trim(),
        max_tokens: 2048,
        messages: [{ role: "user", content: message.trim() }]
      };
    } else {
      payload = {
        model: model.trim(),
        messages: [{ role: "user", content: message.trim() }]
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
      // Never log or return the submitted API key.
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
  } catch (error) {
    return res.status(500).json({ error: "AI request failed. Check server configuration and try again." });
  }
}
