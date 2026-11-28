import { createServerFn } from "@tanstack/react-start";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function loadKeys(): { gemini?: string; groq?: string } {
  let gemini = process.env.GEMINI_API_KEY;
  let groq = process.env.GROQ_API_KEY;

  const envPath = resolve(process.cwd(), ".env");
  if (existsSync(envPath)) {
    try {
      const content = readFileSync(envPath, "utf-8");
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const [k, ...v] = trimmed.split("=");
        const val = v.join("=").trim();
        if (k.trim() === "GEMINI_API_KEY" && val) gemini = val;
        if (k.trim() === "GROQ_API_KEY" && val) groq = val;
      }
    } catch {
      // fallback
    }
  }


  return { gemini, groq };
}

function systemPrompt(): string {
  const today = new Date().toLocaleString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
  return `You are Alexa, an intelligent and helpful desktop assistant. Today is ${today}.
Format your responses in clean, structured, readable markdown:
- Use bullet points, bold keywords, and clean tables with markdown syntax when comparing data.
- When providing code, ALWAYS format it inside proper markdown code blocks with line breaks and the language identifier (e.g. \`\`\`cpp ... \`\`\`).
- When writing mathematical equations or formulas, format them with LaTeX ($...$ or $$...$$).
- Be clear, direct, and well-structured so the user can easily read and understand.`;
}

async function geminiAnswer(apiKey: string, system: string, message: string): Promise<string> {
  const models = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(20000),
          body: JSON.stringify({
            system_instruction: { parts: [{ text: system }] },
            contents: [{ parts: [{ text: message }] }],
          }),
        },
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (text) return text;
    } catch {
      // try next model
    }
  }
  return "";
}

async function groqAnswer(apiKey: string, system: string, message: string): Promise<string> {
  const models = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];
  for (const model of models) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          model,
          temperature: 0.3,
          max_tokens: 1500,
          messages: [
            { role: "system", content: system },
            { role: "user", content: message },
          ],
        }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (text) return text;
    } catch {
      // try next model
    }
  }
  return "";
}

export const askAria = createServerFn({ method: "POST" })
  .validator((input: { message?: string }) => {
    const message = (input?.message ?? "").trim().slice(0, 4000);
    return { message };
  })
  .handler(async ({ data }) => {
    if (!data.message) return { ok: false as const, text: "Say that again?" };
    const { gemini, groq } = loadKeys();
    const system = systemPrompt();

    // 1. Try Gemini first
    if (gemini) {
      const text = await geminiAnswer(gemini, system, data.message);
      if (text) return { ok: true as const, text };
    }

    // 2. Fallback to Groq if Gemini is busy or rate-limited
    if (groq) {
      const text = await groqAnswer(groq, system, data.message);
      if (text) return { ok: true as const, text };
    }

    return {
      ok: false as const,
      text: "I didn't get an answer that time. Ask me again — a study question, sports, or anything else.",
    };
  });
