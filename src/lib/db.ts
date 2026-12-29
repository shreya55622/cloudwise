import { Pool } from "pg";
import crypto from "node:crypto";
import { calculateEstimate } from "@/lib/calculator";
import type { SavedScenarioRecord, WorkloadInput } from "@/lib/types";

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super(
      "Cloud database is not configured. Set DATABASE_URL (Neon or Supabase Postgres) in your environment variables to enable saved scenarios."
    );
    this.name = "DatabaseNotConfiguredError";
  }
}

declare global {
  // Reuse connection pool across warm serverless invocations / hot reloads
  var __cloudwisePgPool: Pool | undefined;
  var __cloudwiseSchemaReady: boolean | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new DatabaseNotConfiguredError();
  }

  if (!global.__cloudwisePgPool) {
    const isLocal =
      connectionString.includes("localhost") ||
      connectionString.includes("127.0.0.1");
    global.__cloudwisePgPool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
  }

  return global.__cloudwisePgPool;
}

async function ensureSchema(pool: Pool): Promise<void> {
  if (global.__cloudwiseSchemaReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS scenarios (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      workload JSONB NOT NULL,
      estimate_summary JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_scenarios_created_at
      ON scenarios (created_at DESC);
  `);
  global.__cloudwiseSchemaReady = true;
}

function generateShortId(): string {
  // Clean 10-character URL-safe slug for shareable links like /scenario/cw-a1b2c3d4
  return `cw-${crypto.randomBytes(5).toString("hex")}`;
}

function rowToRecord(row: {
  id: string;
  name: string;
  workload: WorkloadInput;
  estimate_summary: SavedScenarioRecord["estimateSummary"];
  created_at: Date | string;
}): SavedScenarioRecord {
  return {
    id: row.id,
    name: row.name,
    workload: row.workload,
    estimateSummary: row.estimate_summary,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  };
}

export async function listScenarios(limit = 50): Promise<SavedScenarioRecord[]> {
  const pool = getPool();
  await ensureSchema(pool);
  const { rows } = await pool.query(
    `SELECT id, name, workload, estimate_summary, created_at
     FROM scenarios
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit]
  );
  return rows.map(rowToRecord);
}

export async function getScenarioById(
  id: string
): Promise<SavedScenarioRecord | null> {
  const pool = getPool();
  await ensureSchema(pool);
  const { rows } = await pool.query(
    `SELECT id, name, workload, estimate_summary, created_at
     FROM scenarios
     WHERE id = $1
     LIMIT 1`,
    [id]
  );
  if (rows.length === 0) return null;
  return rowToRecord(rows[0]);
}

export async function createScenario(
  workload: WorkloadInput
): Promise<SavedScenarioRecord> {
  const pool = getPool();
  await ensureSchema(pool);
  const estimate = calculateEstimate(workload);
  const cheapest = estimate.costs.ordered[0];

  const estimateSummary: SavedScenarioRecord["estimateSummary"] = {
    serviceModel: estimate.recommendation.serviceModel,
    deploymentModel: estimate.recommendation.deploymentModel,
    cheapestLabel: cheapest.shortLabel,
    cheapestMonthlyInr: cheapest.totalMonthlyInr,
    peakRps: estimate.trafficStats.peakRps,
    wastePct: estimate.elasticity.overProvisioningWastePct,
    slaBreachCount: estimate.elasticity.slaBreachCount,
  };

  const id = generateShortId();
  const { rows } = await pool.query(
    `INSERT INTO scenarios (id, name, workload, estimate_summary)
     VALUES ($1, $2, $3::jsonb, $4::jsonb)
     RETURNING id, name, workload, estimate_summary, created_at`,
    [id, workload.name, JSON.stringify(workload), JSON.stringify(estimateSummary)]
  );
  return rowToRecord(rows[0]);
}

export async function deleteScenario(id: string): Promise<boolean> {
  const pool = getPool();
  await ensureSchema(pool);
  const result = await pool.query(`DELETE FROM scenarios WHERE id = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
}
