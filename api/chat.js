
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const apiKey = process.env.ANTHROPIC_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "Claude API key is not configured"
      });
    }

    const { message } = req.body || {};

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 10000
    ) {
      return res.status(400).json({
        error: "Please enter a valid message"
      });
    }

    const response = await fetch(
      "https://api.anthropic.com/v1/messages",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
          "anthropic-version": "2026-10-21"
        },
        body: JSON.stringify({
          model: "claude-sonnet-5-5",
          max_tokens: 1024,
          messages: [
            {
              role: "user",
              content: message.trim()
            }
          ]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Claude API error:", data);
      return res.status(502).json({
        error: "Claude could not process the request"
      });
    }

    const answer = (data.content || [])
      .filter(item => item.type === "text")
      .map(item => item.text)
      .join("\n");

    return res.status(200).json({
      reply: answer
    });

  } catch (error) {
    console.error("Server error:", error);

    return res.status(500).json({
      error: "Internal server error"
    });
  }
}
