import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseWorkloadFromEnglish } from "@/lib/ai-parser";

const AiPromptSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(10, "Please describe your workload in at least 10 characters.")
    .max(800, "Description must be 800 characters or fewer."),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = AiPromptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Invalid workload description.",
      },
      { status: 400 }
    );
  }

  const result = await parseWorkloadFromEnglish(parsed.data.prompt);
  return NextResponse.json(result, { status: 200 });
}
