import { NextRequest, NextResponse } from "next/server";


const MAX_INPUT = 12000;
const MAX_OUTPUT = 1800;

type RequestBody = {
  task?: string;
  message?: string;
  programme?: {
    name?: string;
    platform?: string;
    url?: string;
    scope?: string;
    exclusions?: string;
    rules?: string;
    reward?: string;
  };
  history?: Array<{ role: "user" | "assistant"; content: string }>;
};

function clean(value: unknown, max = 4000): string {
  return typeof value === "string" ? value.slice(0, max).trim() : "";
}

export async function POST(request: NextRequest) {
  const key = process.env.DEEPSEEK_API_KEY;

  if (!key) {
    return NextResponse.json(
      { error: "DeepSeek is not configured. Add DEEPSEEK_API_KEY to the server environment." },
      { status: 503 }
    );
  }

  let body: RequestBody;

  try {
    const raw = await request.text();
    if (raw.length > MAX_INPUT) {
      return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    }
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const task = clean(body.task, 40);
  const message = clean(body.message, 5000);
  const programme = body.programme || {};

  const programmeContext = [
    `Programme: ${clean(programme.name, 200) || "Not supplied"}`,
    `Platform: ${clean(programme.platform, 100) || "Not supplied"}`,
    `Programme URL: ${clean(programme.url, 500) || "Not supplied"}`,
    `In-scope assets supplied by user: ${clean(programme.scope, 2500) || "Not supplied"}`,
    `Out-of-scope assets supplied by user: ${clean(programme.exclusions, 2500) || "Not supplied"}`,
    `Rules supplied by user: ${clean(programme.rules, 2500) || "Not supplied"}`,
    `Published reward information supplied by user: ${clean(programme.reward, 500) || "Not supplied"}`,
  ].join("\n");

  const taskInstructions: Record<string, string> = {
    scope: "Explain the supplied programme scope and exclusions. Separate confirmed facts from uncertainty. Identify what the researcher must verify in the official programme rules before testing. Do not invent authorised assets.",
    research: "Help the user understand a potential web security issue at a high level. Explain the security concept, safe manual review questions, likely impact, and defensive validation considerations. Do not provide exploit payloads, attack chains, scanning instructions, or instructions to access another person's data.",
    severity: "Help assess the likely severity using the supplied programme's published policy. Explain what evidence would support each impact claim. Do not invent a CVSS score, severity, or reward.",
    report: "Draft a responsible vulnerability report using only the supplied facts. Include title, summary, affected in-scope asset, preconditions, safe reproduction summary, impact, evidence needed, and remediation. Clearly mark missing information as [NEEDS EVIDENCE]. Never fabricate a finding or proof.",
    general: "Answer the user's bug bounty research question with practical, responsible, educational guidance.",
  };

  if (!taskInstructions[task]) {
    return NextResponse.json({ error: "Unknown assistant task." }, { status: 400 });
  }

  if (!message) {
    return NextResponse.json({ error: "Enter a question or describe what you want help with." }, { status: 400 });
  }

  const history = Array.isArray(body.history)
    ? body.history.slice(-6).map((item) => ({
        role: item.role === "assistant" ? "assistant" as const : "user" as const,
        content: clean(item.content, 1500),
      })).filter((item) => item.content)
    : [];

  const systemPrompt = `
You are PROBEFORGE Bug Bounty Research Assistant.
Your role is educational and defensive. Help users understand programme rules, scope, security concepts, evidence quality, severity reasoning, remediation, and responsible report writing.

STRICT RULES:
- Only discuss assets explicitly confirmed as authorised by the programme owner.
- Treat user-supplied scope as unverified until checked against the official programme page.
- Never encourage testing excluded, third-party, personal, or unauthorised systems.
- Do not provide exploit payloads, attack chains, credential theft methods, evasion, persistence, destructive testing, or instructions to access other users' data.
- Do not execute scans, send network requests to targets, or claim that you tested anything.
- Never invent programme rules, findings, evidence, severity, CVSS scores, rewards, or platform data.
- If information is missing, say exactly what needs verification.
- Encourage safe, non-destructive validation and responsible disclosure.
- Be concise, practical, and clear.

CURRENT TASK:
${taskInstructions[task]}

PROGRAMME CONTEXT:
${programmeContext}
`;

  try {
    const response = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${key}`,
      },
      signal: AbortSignal.timeout(50000),
      body: JSON.stringify({
        model: "deepseek-chat",
        messages: [
          { role: "system", content: systemPrompt },
          ...history,
          { role: "user", content: message },
        ],
        temperature: 0.2,
        max_tokens: MAX_OUTPUT,
        stream: false,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("DeepSeek API error:", response.status, errorText.slice(0, 500));
      return NextResponse.json(
        { error: response.status === 401
            ? "DeepSeek rejected the API key. Check DEEPSEEK_API_KEY."
            : response.status === 429
              ? "DeepSeek rate limit or credit limit reached. Check your API account."
              : "The AI service could not complete the request. Try again later." },
        { status: response.status === 429 ? 429 : 502 }
      );
    }

    const data = await response.json();
    const answer = data?.choices?.[0]?.message?.content;

    if (typeof answer !== "string" || !answer.trim()) {
      return NextResponse.json({ error: "The AI returned an empty response." }, { status: 502 });
    }

    return NextResponse.json({ answer: answer.slice(0, 12000) });
  } catch (error) {
    console.error("Bug bounty assistant request failed:", error);
    return NextResponse.json(
      { error: "The AI request timed out or could not connect. Check your connection and try again." },
      { status: 504 }
    );
  }
}