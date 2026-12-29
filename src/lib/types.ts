import { z } from "zod";
import { SYSTEM_PARAMETERS, type IaasVmSizeId } from "../config/cloudwise.config";

export const IaasVmSizeSchema = z.enum([
  "iaas-small",
  "iaas-medium",
  "iaas-large",
]);

export const PreferredVmSizeSchema = z.union([
  z.literal("auto"),
  IaasVmSizeSchema,
]);

export type PreferredVmSize = z.infer<typeof PreferredVmSizeSchema>;

export const WorkloadInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Scenario name must be at least 2 characters.")
    .max(80, "Scenario name must be 80 characters or fewer."),
  description: z
    .string()
    .trim()
    .max(400, "Description must be 400 characters or fewer.")
    .optional()
    .default(""),
  users: z.coerce
    .number()
    .int("Users must be a whole number.")
    .min(1, "Users must be at least 1.")
    .max(10_000_000, "Users cannot exceed 10,000,000."),
  trafficCurve: z
    .array(
      z.coerce
        .number()
        .finite("Each hourly traffic value must be a valid number.")
        .min(0, "Requests per second cannot be negative.")
        .max(100_000, "Requests per second cannot exceed 100,000 per hour.")
    )
    .length(
      SYSTEM_PARAMETERS.curveHours,
      `Traffic curve must contain exactly ${SYSTEM_PARAMETERS.curveHours} hourly values (hour 0 to hour 23).`
    ),
  storageGb: z.coerce
    .number()
    .finite("Storage must be a valid number.")
    .min(0, "Storage cannot be negative.")
    .max(1_000_000, "Storage cannot exceed 1,000,000 GB."),
  dataOutGb: z.coerce
    .number()
    .finite("Data transfer out must be a valid number.")
    .min(0, "Data transfer out cannot be negative.")
    .max(1_000_000, "Data transfer out cannot exceed 1,000,000 GB."),
  needsOsControl: z.boolean().default(false),
  dataOnCampus: z.boolean().default(false),
  /** Optional input supporting the Community deployment model (multi-college / partner consortium) */
  sharedCommunityWorkload: z.boolean().optional().default(false),
  /** Optional manual override for IaaS VM size comparison */
  preferredVmSize: PreferredVmSizeSchema.optional().default("auto"),
});

export type WorkloadInput = z.infer<typeof WorkloadInputSchema>;

export type ServiceModel = "IaaS" | "PaaS" | "SaaS";
export type DeploymentModel = "Public" | "Private" | "Hybrid" | "Community";

export interface CostOptionBreakdown {
  id:
    | "on-demand-iaas"
    | "reserved-iaas"
    | "mixed-iaas"
    | "paas"
    | "saas"
    | "on-prem";
  label: string;
  shortLabel: string;
  serviceModel: ServiceModel | "On-Premise";
  vmSizeId?: IaasVmSizeId;
  vmSizeLabel?: string;
  computeCostInr: number;
  storageCostInr: number;
  transferCostInr: number;
  totalMonthlyInr: number;
  billingNote: string;
  details: {
    peakInstances?: number;
    avgInstances?: number;
    reservedInstances?: number;
    onDemandBurstInstanceHoursPerMonth?: number;
    onPremServers?: number;
    upfrontCapexInr?: number;
    amortizedCapexMonthlyInr?: number;
    powerAndUpkeepMonthlyInr?: number;
    effectiveHourlyRateInr?: number;
  };
}

export interface IaasSizeOptionSummary {
  vmSizeId: IaasVmSizeId;
  label: string;
  shortLabel: string;
  capacityRps: number;
  hourlyRateInr: number;
  peakInstances: number;
  dailyInstanceHours: number;
  onDemandMonthlyComputeInr: number;
  reservedMonthlyComputeInr: number;
  bestMixedReservedCount: number;
  bestMixedMonthlyComputeInr: number;
}

export interface ElasticityHourPoint {
  hour: number;
  hourLabel: string;
  rps: number;
  /** Instances required mathematically for 70% target utilisation (min 1) */
  neededInstances: number;
  /** Instances running if fixed for the daily peak */
  fixedPeakInstances: number;
  /** Actual instances serving traffic accounting for 1-hour scale-up delay */
  activeInstances: number;
  /** Additional instances still booting during this hour */
  pendingInstances: number;
  /** True when activeInstances < neededInstances due to scale-up delay */
  isSlaBreach: boolean;
  /** True when traffic exceeds 100% raw capacity of active instances */
  isHardOverload: boolean;
  /** Effective utilisation percentage against active capacity */
  activeUtilisationPct: number;
  /** Effective utilisation percentage against needed capacity */
  idealUtilisationPct: number;
}

export interface SlaBreachDetail {
  hour: number;
  hourLabel: string;
  rps: number;
  neededInstances: number;
  activeInstances: number;
  shortfallInstances: number;
  activeUtilisationPct: number;
  severity: "overload" | "utilisation-breach";
}

export interface ElasticitySimulation {
  targetId: IaasVmSizeId | "paas";
  targetLabel: string;
  capacityRps: number;
  hourlyRateInr: number;
  peakInstances: number;
  minInstancesUsed: number;
  avgInstancesUsed: number;
  totalDailyElasticInstanceHours: number;
  totalDailyFixedInstanceHours: number;
  /** Over-provisioning waste percentage when fixed for peak vs elastic */
  overProvisioningWastePct: number;
  /** Monthly INR saved by elastic scaling vs fixed peak provisioning */
  monthlySavedByScalingInr: number;
  fixedPeakMonthlyComputeInr: number;
  elasticMonthlyComputeInr: number;
  slaBreachCount: number;
  hardOverloadCount: number;
  slaBreaches: SlaBreachDetail[];
  hourly: ElasticityHourPoint[];
}

export interface MixedPlanResult {
  vmSizeId: IaasVmSizeId;
  vmSizeLabel: string;
  hourlyOnDemandRateInr: number;
  hourlyReservedRateInr: number;
  reservedCount: number;
  maxInstancesNeeded: number;
  reservedMonthlyCostInr: number;
  onDemandBurstMonthlyCostInr: number;
  totalComputeMonthlyInr: number;
  savingsVsOnDemandInr: number;
  savingsVsReservedInr: number;
  savingsVsOnDemandPct: number;
  savingsVsReservedPct: number;
  /** Every candidate reserved count 0..peak for the winning VM size */
  curve: Array<{
    reservedCount: number;
    reservedCostInr: number;
    onDemandBurstCostInr: number;
    totalComputeInr: number;
  }>;
}

export interface BreakEvenPoint {
  month: number;
  onPremCumulativeCashInr: number;
  onPremCumulativeAmortizedInr: number;
  onDemandIaasCumulativeInr: number;
  reservedIaasCumulativeInr: number;
  mixedIaasCumulativeInr: number;
  paasCumulativeInr: number;
  saasCumulativeInr: number;
}

export interface BreakEvenAnalysis {
  onPremServers: number;
  onPremUpfrontCapexInr: number;
  onPremMonthlyOngoingInr: number;
  horizonMonths: number;
  bestCloudOptionId: CostOptionBreakdown["id"];
  bestCloudOptionLabel: string;
  bestCloudMonthlyInr: number;
  /** Month (1-indexed) where cumulative on-prem cash cost drops strictly below the option */
  breakEvenVsBestCloudMonth: number | null;
  breakEvenByOption: Record<
    Exclude<CostOptionBreakdown["id"], "on-prem">,
    number | null
  >;
  points: BreakEvenPoint[];
}

export interface RuleTrace {
  id: string;
  category: "service" | "deployment";
  title: string;
  condition: string;
  outcome: ServiceModel | DeploymentModel;
  matched: boolean;
  selected: boolean;
  explanation: string;
}

export interface Recommendation {
  serviceModel: ServiceModel;
  deploymentModel: DeploymentModel;
  serviceReasons: string[];
  deploymentReasons: string[];
  headline: string;
  ruleTrace: RuleTrace[];
}

export interface TrafficStats {
  peakRps: number;
  peakHour: number;
  minRps: number;
  avgRps: number;
  totalDailyRequests: number;
  peakToAvgRatio: number;
}

export interface EstimateResponse {
  workload: WorkloadInput;
  parameters: {
    targetUtilisation: number;
    minInstances: number;
    scaleUpDelayHours: number;
    monthDays: number;
    monthHours: number;
    currency: "INR";
    currencySymbol: string;
  };
  trafficStats: TrafficStats;
  selectedIaasVmSizeId: IaasVmSizeId;
  iaasSizes: IaasSizeOptionSummary[];
  costs: {
    onDemandIaas: CostOptionBreakdown;
    reservedIaas: CostOptionBreakdown;
    mixedIaas: CostOptionBreakdown;
    paas: CostOptionBreakdown;
    saas: CostOptionBreakdown;
    onPrem: CostOptionBreakdown;
    ordered: CostOptionBreakdown[];
    cheapestOverallId: CostOptionBreakdown["id"];
    cheapestCloudId: Exclude<CostOptionBreakdown["id"], "on-prem">;
  };
  mixedPlan: MixedPlanResult;
  recommendation: Recommendation;
  elasticity: ElasticitySimulation;
  elasticityByTarget: Record<IaasVmSizeId | "paas", ElasticitySimulation>;
  breakEven: BreakEvenAnalysis;
  generatedAt: string;
}

export interface SavedScenarioRecord {
  id: string;
  name: string;
  workload: WorkloadInput;
  estimateSummary: {
    serviceModel: ServiceModel;
    deploymentModel: DeploymentModel;
    cheapestLabel: string;
    cheapestMonthlyInr: number;
    peakRps: number;
    wastePct: number;
    slaBreachCount: number;
  };
  createdAt: string;
}
