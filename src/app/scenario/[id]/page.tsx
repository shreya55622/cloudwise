import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Database } from "lucide-react";
import { EstimatorDashboard } from "@/components/EstimatorDashboard";
import { DatabaseNotConfiguredError, getScenarioById } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function SharedScenarioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let scenario = null;
  let dbMissing = false;

  try {
    scenario = await getScenarioById(id);
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      dbMissing = true;
    } else {
      throw err;
    }
  }

  if (dbMissing) {
    return (
      <div className="cw-card p-8 max-w-2xl mx-auto text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
          <Database className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">
          Cloud Database Not Configured
        </h1>
        <p className="text-sm text-slate-600">
          Shared scenario URLs (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">/scenario/{id}</code>)
          are fetched from Postgres so the app stays completely stateless. Set{" "}
          <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">DATABASE_URL</code>{" "}
          (Neon or Supabase free tier) in your environment variables to load saved scenarios.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Estimator
        </Link>
      </div>
    );
  }

  if (!scenario) {
    notFound();
  }

  return (
    <div className="space-y-4">
      <Link
        href="/scenarios"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-700"
      >
        <ArrowLeft className="w-4 h-4" />
        All Saved Scenarios
      </Link>

      <EstimatorDashboard
        initialWorkload={scenario.workload}
        scenarioId={scenario.id}
        createdAt={scenario.createdAt}
        readOnlyBanner
      />
    </div>
  );
}
