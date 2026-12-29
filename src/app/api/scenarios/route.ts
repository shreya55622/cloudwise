import { NextRequest, NextResponse } from "next/server";
import {
  createScenario,
  DatabaseNotConfiguredError,
  isDatabaseConfigured,
  listScenarios,
} from "@/lib/db";
import { WorkloadInputSchema } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        error:
          "Cloud database not configured. Set DATABASE_URL in environment variables (Neon or Supabase Postgres) to load saved scenarios.",
        scenarios: [],
      },
      { status: 503 }
    );
  }

  try {
    const scenarios = await listScenarios();
    return NextResponse.json({
      configured: true,
      scenarios,
    });
  } catch (err) {
    console.error("Failed to list scenarios:", err);
    return NextResponse.json(
      {
        configured: true,
        error: "Unable to query the cloud database. Please verify DATABASE_URL and try again.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const parsed = WorkloadInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Scenario validation failed.",
        issues: parsed.error.issues.map((i) => ({
          field: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400 }
    );
  }

  try {
    const scenario = await createScenario(parsed.data);
    return NextResponse.json(
      {
        scenario,
        shareUrl: `/scenario/${scenario.id}`,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("Failed to save scenario:", err);
    return NextResponse.json(
      { error: "Failed to save scenario to cloud database." },
      { status: 500 }
    );
  }
}
