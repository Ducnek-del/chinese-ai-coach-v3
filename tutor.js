module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    return res.status(503).json({
      error: "Chưa cấu hình OPENAI_API_KEY trong Vercel → Project Settings → Environment Variables."
    });
  }
  const body = req.body || {};
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const level = Math.min(6, Math.max(1, Number(body.level) || 1));
  const history = Array.isArray(body.history) ? body.history.slice(-12) : [];
  if (!message) return res.status(400).json({ error: "Bạn chưa nhập câu hỏi." });
  if (message.length > 4000) return res.status(413).json({ error: "Câu hỏi quá dài (tối đa 4.000 ký tự)." });

  const input = [
    {
      role: "system",
      content: `Bạn là gia sư tiếng Trung phổ thông, thân thiện, kiên nhẫn, dạy bằng tiếng Việt. Người học đang ở HSK ${level}. Giải thích rõ ràng, đơn giản, có chữ Hán, pinyin có dấu thanh và nghĩa tiếng Việt. Khi giải thích từ, nêu loại từ, nghĩa theo ngữ cảnh và 1-2 ví dụ. Khi sửa câu, chỉ rõ lỗi, câu đúng và lý do. Không bịa quy tắc; nếu chưa chắc, nói rõ. Điều chỉnh độ khó theo HSK ${level}. Ưu tiên chữ giản thể. Không tự nhận đã chấm phát âm nếu chỉ nhận văn bản.`
    },
    ...history.filter(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map(m => ({ role: m.role, content: m.content.slice(0, 4000) }))
  ];

  try {
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-6-luna",
        input,
        max_output_tokens: 900,
        store: false
      })
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      return res.status(upstream.status >= 500 ? 502 : upstream.status).json({
        error: data?.error?.message || "OpenAI API không xử lý được yêu cầu."
      });
    }
    let reply = "";
    for (const item of (data.output || [])) {
      if (item.type === "message") {
        for (const part of (item.content || [])) {
          if (part.type === "output_text") reply += part.text || "";
        }
      }
    }
    if (!reply) return res.status(502).json({ error: "AI trả về nội dung trống, hãy thử lại." });
    return res.status(200).json({ reply });
  } catch (error) {
    return res.status(502).json({ error: "Không kết nối được dịch vụ AI. Hãy thử lại sau." });
  }
};
