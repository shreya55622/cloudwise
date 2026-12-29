import { NextResponse } from "next/server";
import { HACKATHON_META } from "@/config/cloudwise.config";

export const dynamic = "force-dynamic";

export async function GET() {
  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
    process.env.COMMIT_SHA?.slice(0, 7) ||
    process.env.NEXT_PUBLIC_BUILD_COMMIT ||
    "dev";

  const rollNo = process.env.STUDENT_ROLL_NO?.trim() || HACKATHON_META.defaultRollNo;

  return NextResponse.json(
    {
      roll_no: rollNo,
      problem: HACKATHON_META.problemNumber,
      commit,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
