/**
 * =============================================================================
 * CLOUDWISE SYSTEM PARAMETERS & ABES CLOUD RATE CARD (SINGLE SOURCE OF TRUTH)
 * =============================================================================
 * Every calculation across the UI, REST API, recommendation engine, elasticity
 * simulator, and PDF export reads directly from this single file.
 *
 * Cloud Hackathon 2026 · Fundamental Cloud Computing (25VA302) · Problem 2
 * All prices are simulated (ABES Cloud fictional rate card). Nothing is charged.
 *
 * Viva tip: Changing any value here immediately updates every cost comparison,
 * elasticity chart, SLA breach detection, and API estimate response.
 */

export const SYSTEM_PARAMETERS = {
  /** Target utilisation per instance (70%) */
  targetUtilisation: 0.7,
  /** Minimum running instances at every hour of the day */
  minInstances: 1,
  /** Scale-up delay in hours: a new instance serves traffic from the next hour */
  scaleUpDelayHours: 1,
  /** Billing month length in days */
  monthDays: 30,
  /** Billing month length in hours (30 * 24) */
  monthHours: 720,
  /** Hours in the workload traffic curve */
  curveHours: 24,
  /** Horizon for the break-even chart (months) */
  breakEvenHorizonMonths: 48,
} as const;

export const HACKATHON_META = {
  problemNumber: 2,
  problemName: "CloudWise",
  event: "Cloud Hackathon 2026",
  course: "Fundamental Cloud Computing (25VA302)",
  institution: "ABES Engineering College, Ghaziabad · Department of CSE",
  defaultRollNo: process.env.STUDENT_ROLL_NO || "2500320101116",
  defaultName: process.env.STUDENT_NAME || "Shreya Bhardwaj",
  defaultSection: process.env.STUDENT_SECTION || "CSE 33 · B.Tech (CSE)",
} as const;

export type IaasVmSizeId = "iaas-small" | "iaas-medium" | "iaas-large";

export interface IaasVmSpec {
  id: IaasVmSizeId;
  label: string;
  shortLabel: string;
  vcpu: number;
  ramGb: number;
  hourlyRateInr: number;
  capacityRps: number;
}

/**
 * ABES Cloud Rate Card (fictional provider, INR)
 */
export const ABES_RATE_CARD = {
  currency: "INR" as const,
  currencySymbol: "₹",
  iaasVms: [
    {
      id: "iaas-small",
      label: "IaaS VM Small (2 vCPU, 4 GB)",
      shortLabel: "VM Small",
      vcpu: 2,
      ramGb: 4,
      hourlyRateInr: 4,
      capacityRps: 100,
    },
    {
      id: "iaas-medium",
      label: "IaaS VM Medium (4 vCPU, 8 GB)",
      shortLabel: "VM Medium",
      vcpu: 4,
      ramGb: 8,
      hourlyRateInr: 8,
      capacityRps: 200,
    },
    {
      id: "iaas-large",
      label: "IaaS VM Large (8 vCPU, 16 GB)",
      shortLabel: "VM Large",
      vcpu: 8,
      ramGb: 16,
      hourlyRateInr: 16,
      capacityRps: 400,
    },
  ] satisfies readonly IaasVmSpec[],
  reservedIaas: {
    label: "Reserved IaaS",
    /** 40% discount off on-demand price */
    discountFraction: 0.4,
    /** Charged for all 720 hours of the month regardless of traffic */
    billedHoursPerMonth: 720,
  },
  paas: {
    id: "paas" as const,
    label: "PaaS App Instance",
    hourlyRateInr: 6,
    capacityRps: 150,
    note: "Scales one instance at a time",
  },
  saas: {
    id: "saas" as const,
    label: "SaaS Subscription",
    monthlyPerUserInr: 150,
    capacityLabel: "Unlimited",
  },
  onPremise: {
    id: "on-prem" as const,
    label: "On-Premise Server (= VM Large)",
    oneTimeCapexInr: 240000,
    amortizationMonths: 36,
    monthlyPowerAndUpkeepInr: 3000,
    capacityRps: 400,
  },
  storage: {
    monthlyPerGbInr: 2,
  },
  dataTransferOut: {
    perGbInr: 5,
  },
} as const;

/**
 * Rule thresholds used by the recommendation engine.
 * Every rule is documented verbatim on the /how-we-decide page.
 */
export const RECOMMENDATION_RULES = {
  /** Peak-to-average traffic ratio above which on-campus workloads burst to cloud (Hybrid) */
  hybridBurstRatioThreshold: 2.0,
  /** Maximum peak req/s where SaaS is recommended automatically when cheaper and no OS control is needed */
  saasMaxPeakRps: 250,
} as const;
