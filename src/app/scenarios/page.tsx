"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookmarkCheck,
  Database,
  ExternalLink,
  GitCompareArrows,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import type { SavedScenarioRecord } from "@/lib/types";
import { formatInr, formatPercent } from "@/lib/format";

export default function ScenariosPage() {
  const [scenarios, setScenarios] = useState<SavedScenarioRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/scenarios", { cache: "no-store" });
      const data = await res.json();
      if (res.status === 503) {
        setConfigured(false);
        setError(data.error || "Database not configured.");
        setScenarios([]);
        return;
      }
      if (!res.ok) {
        setError(data.error || "Failed to load saved scenarios.");
        return;
      }
      setConfigured(true);
      setScenarios(data.scenarios || []);
    } catch {
      setError("Unable to reach /api/scenarios.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete saved scenario "${name}"?`)) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/scenarios/${id}`, { method: "DELETE" });
      if (res.ok) {
        setScenarios((prev) => prev.filter((s) => s.id !== id));
      } else {
        const data = await res.json();
        alert(data.error || "Failed to delete scenario.");
      }
    } catch {
      alert("Network error deleting scenario.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1 rounded-full mb-2">
            <Database className="w-3.5 h-3.5" />
            Cloud Postgres · Stateless Persistence
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Saved Scenarios
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Every scenario gets its own shareable URL (<code className="font-mono text-xs">/scenario/&#123;id&#125;</code>)
            stored in Neon or Supabase Postgres.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/compare"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold"
          >
            <GitCompareArrows className="w-4 h-4" />
            Compare Two
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            New Estimate
          </Link>
        </div>
      </div>

      {loading && (
        <div className="cw-card p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
          <p className="text-sm">Loading saved scenarios from cloud database...</p>
        </div>
      )}

      {!loading && !configured && (
        <div className="cw-card p-6 border-amber-200 bg-amber-50/70 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-bold text-amber-950">
                Database Connection Required for Saved Scenarios
              </h2>
              <p className="text-sm text-amber-900 mt-1">{error}</p>
              <div className="mt-3 text-xs text-amber-900 space-y-1 bg-white/80 rounded-xl p-3 border border-amber-200">
                <p className="font-semibold">Quick free-tier setup (no credit card):</p>
                <p>1. Create a free Postgres project on Neon (neon.tech) or Supabase (supabase.com).</p>
                <p>
                  2. Copy the connection string into{" "}
                  <code className="font-mono bg-amber-100 px-1 rounded">DATABASE_URL</code> in{" "}
                  <code className="font-mono bg-amber-100 px-1 rounded">.env.local</code> (or Vercel Environment Variables).
                </p>
                <p>3. Table <code className="font-mono bg-amber-100 px-1 rounded">scenarios</code> is created automatically on the first request.</p>
              </div>
              <div className="mt-4">
                <Link
                  href="/compare"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-900 text-white text-xs font-semibold hover:bg-amber-950"
                >
                  <GitCompareArrows className="w-3.5 h-3.5" />
                  Try Side-by-Side Template Comparison Instead
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {!loading && configured && error && (
        <div className="cw-card p-6 border-rose-200 bg-rose-50 text-rose-900 text-sm">
          {error}
        </div>
      )}

      {!loading && configured && !error && scenarios.length === 0 && (
        <div className="cw-card p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <BookmarkCheck className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">No saved scenarios yet</h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Create a workload on the Estimator and click &ldquo;Save &amp; Share&rdquo; to persist it in the cloud database.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800"
          >
            Go to Estimator
          </Link>
        </div>
      )}

      {!loading && configured && scenarios.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {scenarios.map((s) => (
            <div
              key={s.id}
              className="cw-card p-5 flex flex-col justify-between gap-4 hover:border-blue-300 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-slate-900 leading-snug">{s.name}</h2>
                    <span className="font-mono text-[11px] text-slate-400">{s.id}</span>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                    {s.estimateSummary.serviceModel} · {s.estimateSummary.deploymentModel}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 p-2 border border-slate-100">
                    <span className="text-slate-500 block">Lowest / Month</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatInr(s.estimateSummary.cheapestMonthlyInr)}
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      {s.estimateSummary.cheapestLabel}
                    </span>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2 border border-slate-100">
                    <span className="text-slate-500 block">Peak / Waste</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {s.estimateSummary.peakRps} req/s
                    </span>
                    <span className="text-[10px] text-amber-700 block">
                      {formatPercent(s.estimateSummary.wastePct)} waste ·{" "}
                      {s.estimateSummary.slaBreachCount} breaches
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                <span className="text-slate-400">
                  {new Date(s.createdAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
                <div className="flex items-center gap-1.5">
                  <Link
                    href={`/scenario/${s.id}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100"
                  >
                    Open
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDelete(s.id, s.name)}
                    disabled={deletingId === s.id}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    aria-label={`Delete ${s.name}`}
                  >
                    {deletingId === s.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
