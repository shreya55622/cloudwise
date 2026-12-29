import { WorkloadInputSchema, type WorkloadInput } from "@/lib/types";

export interface AiParseResult {
  workload: WorkloadInput;
  provider: "huggingface" | "local-heuristic";
  modelUsed: string;
  explanation: string;
}

/**
 * Deterministic rule-based natural language parser used as a zero-key fallback
 * when HF_TOKEN is not configured or if the external Hugging Face API times out.
 */
export function parseWorkloadLocally(prompt: string): WorkloadInput {
  const text = prompt.toLowerCase();

  // Users extraction (e.g., "5000 users", "2k students", "150 employees")
  let users = 500;
  const userMatch = text.match(
    /(\d+(?:[.,]\d+)?)\s*(k|thousand|lakh|m)?\s*(?:users|students|customers|employees|members|people|staff|subscribers|learners)/i
  );
  if (userMatch) {
    const raw = parseFloat(userMatch[1].replace(",", ""));
    const unit = (userMatch[2] || "").toLowerCase();
    const mult =
      unit === "k" || unit === "thousand"
        ? 1000
        : unit === "lakh"
          ? 100000
          : unit === "m"
            ? 1000000
            : 1;
    users = Math.max(1, Math.min(1_000_000, Math.round(raw * mult)));
  }

  // Storage extraction
  let storageGb = 200;
  const storageMatch = text.match(
    /(\d+(?:[.,]\d+)?)\s*(tb|gb)\s*(?:of\s*)?(?:storage|disk|database|db|files|data\s+stored|space)/i
  );
  if (storageMatch) {
    const raw = parseFloat(storageMatch[1].replace(",", ""));
    storageGb =
      storageMatch[2].toLowerCase() === "tb" ? Math.round(raw * 1024) : Math.round(raw);
  }

  // Egress / data transfer out extraction
  let dataOutGb = Math.max(50, Math.round(storageGb * 0.8));
  const egressMatch = text.match(
    /(\d+(?:[.,]\d+)?)\s*(tb|gb)\s*(?:of\s*)?(?:egress|bandwidth|transfer|data[- ]?out|traffic|outbound)/i
  );
  if (egressMatch) {
    const raw = parseFloat(egressMatch[1].replace(",", ""));
    dataOutGb =
      egressMatch[2].toLowerCase() === "tb" ? Math.round(raw * 1024) : Math.round(raw);
  }

  // Peak RPS extraction
  let peakRps = 400;
  const rpsMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:req\/s|rps|requests?\s*(?:per|\/)\s*s(?:ec(?:ond)?)?)/i);
  if (rpsMatch) {
    peakRps = Math.max(10, Math.min(50_000, Math.round(parseFloat(rpsMatch[1].replace(",", "")))));
  } else if (users >= 10000) {
    peakRps = 1200;
  } else if (users >= 3000) {
    peakRps = 600;
  } else if (users <= 50) {
    peakRps = 60;
  }

  // Flags
  const needsOsControl =
    /\b(os[- ]?level|root access|custom kernel|linux vm|docker daemon|nginx|custom os|full control|gpu|bare metal|kernel|ssh)\b/i.test(
      text
    );
  const dataOnCampus =
    /\b(on[- ]?campus|stay on campus|campus only|on[- ]?prem|private|sovereignty|local compliance|resident|never leave campus|internal college)\b/i.test(
      text
    );
  const sharedCommunityWorkload =
    /\b(community|multi[- ]?college|consortium|aktu|partner colleges|shared across|university network)\b/i.test(
      text
    );

  // Pick realistic 24h shape based on workload domain
  let shape: number[];
  let name = "Custom Startup Workload";

  if (/\b(food|delivery|swiggy|zomato|restaurant|canteen|meal)\b/i.test(text)) {
    name = "Food Delivery App";
    shape = [
      0.05, 0.03, 0.02, 0.01, 0.01, 0.02, 0.04, 0.1, 0.15, 0.2, 0.28, 0.65,
      0.85, 0.7, 0.3, 0.22, 0.32, 0.48, 0.8, 1.0, 0.92, 0.65, 0.32, 0.12,
    ];
  } else if (/\b(college|erp|university|school|exam|attendance|lms|campus)\b/i.test(text)) {
    name = "College ERP Workload";
    shape = [
      0.04, 0.03, 0.02, 0.02, 0.02, 0.04, 0.08, 0.22, 0.52, 0.88, 1.0, 0.92,
      0.66, 0.82, 0.95, 0.88, 0.6, 0.38, 0.28, 0.35, 0.42, 0.3, 0.18, 0.08,
    ];
  } else if (/\b(flash|sale|ecommerce|e-commerce|shop|store|checkout|festival)\b/i.test(text)) {
    name = "E-Commerce Spike Workload";
    shape = [
      0.06, 0.05, 0.04, 0.03, 0.03, 0.05, 0.08, 0.12, 0.16, 0.22, 0.28, 0.34,
      0.3, 0.26, 0.3, 0.38, 0.5, 0.78, 1.0, 0.95, 0.8, 0.55, 0.3, 0.14,
    ];
  } else if (/\b(crm|dashboard|steady|internal|office|hr|payroll|saas)\b/i.test(text)) {
    name = "Internal Office App";
    shape = [
      0.12, 0.1, 0.1, 0.1, 0.1, 0.15, 0.25, 0.45, 0.72, 0.92, 1.0, 0.95,
      0.78, 0.9, 0.98, 0.88, 0.72, 0.5, 0.3, 0.22, 0.18, 0.15, 0.14, 0.12,
    ];
  } else {
    shape = [
      0.08, 0.06, 0.05, 0.04, 0.04, 0.08, 0.15, 0.28, 0.48, 0.65, 0.78, 0.85,
      0.72, 0.68, 0.75, 0.82, 0.9, 1.0, 0.95, 0.85, 0.65, 0.45, 0.25, 0.12,
    ];
  }

  const trafficCurve = shape.map((f) => Math.max(1, Math.round(f * peakRps)));

  return {
    name,
    description: prompt.trim().slice(0, 380),
    users,
    trafficCurve,
    storageGb,
    dataOutGb,
    needsOsControl,
    dataOnCampus,
    sharedCommunityWorkload,
    preferredVmSize: "auto",
  };
}

/**
 * Calls free Hugging Face Router chat completions if HF_TOKEN is configured.
 * Gracefully falls back to deterministic local parsing if unavailable.
 */
export async function parseWorkloadFromEnglish(
  prompt: string
): Promise<AiParseResult> {
  const token = process.env.HF_TOKEN?.trim();
  const model =
    process.env.HF_MODEL?.trim() || "Qwen/Qwen2.5-7B-Instruct";

  if (!token) {
    return {
      workload: parseWorkloadLocally(prompt),
      provider: "local-heuristic",
      modelUsed: "built-in-nlp-parser",
      explanation:
        "Parsed instantly using CloudWise's built-in rule parser (set HF_TOKEN for free Hugging Face LLM parsing).",
    };
  }

  const systemInstruction = `You convert a plain-English cloud workload description into STRICT JSON matching this exact schema (no markdown, no explanation):
{
  "name": "short descriptive name (2-6 words)",
  "description": "1 sentence summary",
  "users": integer >= 1,
  "trafficCurve": array of EXACTLY 24 integers (requests per second for hour 0 to hour 23),
  "storageGb": number >= 0,
  "dataOutGb": number >= 0,
  "needsOsControl": boolean,
  "dataOnCampus": boolean,
  "sharedCommunityWorkload": boolean
}`;

  try {
    const response = await fetch(
      "https://router.huggingface.co/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: prompt },
          ],
          temperature: 0.2,
          max_tokens: 500,
        }),
        signal: AbortSignal.timeout(12_000),
      }
    );

    if (!response.ok) {
      throw new Error(`Hugging Face API responded with HTTP ${response.status}`);
    }

    const data = await response.json();
    const rawContent: string = data?.choices?.[0]?.message?.content ?? "";
    const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error("Model did not return valid JSON.");
    }

    const parsedJson = JSON.parse(jsonMatch[0]);
    const validated = WorkloadInputSchema.safeParse({
      ...parsedJson,
      preferredVmSize: "auto",
    });

    if (!validated.success) {
      throw new Error("Model JSON failed schema validation.");
    }

    return {
      workload: validated.data,
      provider: "huggingface",
      modelUsed: model,
      explanation: `Extracted workload parameters using Hugging Face (${model}). Review values before saving.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown error";
    return {
      workload: parseWorkloadLocally(prompt),
      provider: "local-heuristic",
      modelUsed: "built-in-nlp-parser",
      explanation: `Hugging Face fallback triggered (${msg}); parsed with built-in NLP rules instead.`,
    };
  }
}
