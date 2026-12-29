import { NextRequest, NextResponse } from "next/server";
import { calculateEstimate } from "@/lib/calculator";
import { WorkloadInputSchema } from "@/lib/types";
import { SYSTEM_PARAMETERS, ABES_RATE_CARD } from "@/config/cloudwise.config";

export async function GET() {
  return NextResponse.json({
    endpoint: "POST /api/estimate",
    description:
      "Accepts a workload JSON payload and returns the complete ABES Cloud cost breakdown, recommendation, elasticity simulation, mixed plan, and break-even analysis.",
    systemParameters: SYSTEM_PARAMETERS,
    rateCardCurrency: ABES_RATE_CARD.currency,
    sampleRequest: {
      name: "CampusBites Food Delivery",
      users: 1800,
      trafficCurve: [
        30, 18, 10, 8, 8, 12, 25, 65, 110, 140, 190, 460, 620, 510, 210, 160,
        240, 350, 580, 740, 690, 480, 240, 90,
      ],
      storageGb: 180,
      dataOutGb: 340,
      needsOsControl: false,
      dataOnCampus: false,
      sharedCommunityWorkload: false,
      preferredVmSize: "auto",
    },
  });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: "Invalid JSON payload. Send a valid JSON body with Content-Type: application/json.",
      },
      { status: 400 }
    );
  }

  const parsed = WorkloadInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Workload validation failed.",
        issues: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  const estimate = calculateEstimate(parsed.data);
  return NextResponse.json(estimate, { status: 200 });
}
