import {
  ABES_RATE_CARD,
  RECOMMENDATION_RULES,
  SYSTEM_PARAMETERS,
  type IaasVmSizeId,
  type IaasVmSpec,
} from "../config/cloudwise.config";
import { formatHour, formatInr } from "./format";
import type {
  BreakEvenAnalysis,
  BreakEvenPoint,
  CostOptionBreakdown,
  ElasticityHourPoint,
  ElasticitySimulation,
  EstimateResponse,
  IaasSizeOptionSummary,
  MixedPlanResult,
  Recommendation,
  RuleTrace,
  SlaBreachDetail,
  TrafficStats,
  WorkloadInput,
} from "./types";

/**
 * Core formula from Page 1:
 * Instances needed in an hour = ceiling(requests per second / (instance capacity * target utilisation)),
 * never below the minimum.
 */
export function calculateInstancesNeeded(
  rps: number,
  capacityRps: number,
  targetUtilisation: number = SYSTEM_PARAMETERS.targetUtilisation,
  minInstances: number = SYSTEM_PARAMETERS.minInstances
): number {
  if (rps <= 0) return minInstances;
  const effectiveCapacity = capacityRps * targetUtilisation;
  const raw = Math.ceil(rps / effectiveCapacity);
  return Math.max(minInstances, raw);
}

export function computeTrafficStats(trafficCurve: number[]): TrafficStats {
  let peakRps = trafficCurve[0] ?? 0;
  let peakHour = 0;
  let minRps = trafficCurve[0] ?? 0;
  let sum = 0;

  for (let h = 0; h < trafficCurve.length; h++) {
    const val = trafficCurve[h] ?? 0;
    if (val > peakRps) {
      peakRps = val;
      peakHour = h;
    }
    if (val < minRps) minRps = val;
    sum += val;
  }

  const avgRps = sum / Math.max(1, trafficCurve.length);
  const peakToAvgRatio = avgRps > 0 ? peakRps / avgRps : 1;

  return {
    peakRps,
    peakHour,
    minRps,
    avgRps: round2(avgRps),
    totalDailyRequests: Math.round(sum * 3600),
    peakToAvgRatio: round2(peakToAvgRatio),
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Simulates 24-hour elastic scaling vs fixed peak provisioning, including
 * the mandatory 1-hour scale-up delay (new instances serve traffic from the next hour).
 *
 * Uses a steady-state repeating 24-hour cycle: hour 0 checks the capacity requested at hour 23.
 * Scale-up requests take `scaleUpDelayHours` (1 hour) to come online.
 * Scale-down happens immediately when demand drops below currently running instances.
 */
export function simulateElasticity(
  trafficCurve: number[],
  targetId: IaasVmSizeId | "paas",
  targetLabel: string,
  capacityRps: number,
  hourlyRateInr: number
): ElasticitySimulation {
  const { targetUtilisation, minInstances, scaleUpDelayHours, monthDays } =
    SYSTEM_PARAMETERS;

  const neededByHour = trafficCurve.map((rps) =>
    calculateInstancesNeeded(rps, capacityRps, targetUtilisation, minInstances)
  );

  const peakInstances = Math.max(...neededByHour);
  const minInstancesUsed = Math.min(...neededByHour);
  const totalDailyElasticInstanceHours = neededByHour.reduce((a, b) => a + b, 0);
  const totalDailyFixedInstanceHours = peakInstances * neededByHour.length;
  const avgInstancesUsed = round2(
    totalDailyElasticInstanceHours / Math.max(1, neededByHour.length)
  );

  // Track active instances with a scale-up pipeline queue over a 24h cycle
  // Warm up for 2 full cycles so hour 0 reflects steady-state wrap-around from hour 23.
  const n = neededByHour.length;
  const delay = Math.max(0, Math.round(scaleUpDelayHours));
  const activeHistory: number[] = new Array(n).fill(neededByHour[0] ?? minInstances);
  const pendingHistory: number[] = new Array(n).fill(0);

  let running = neededByHour[n - 1] ?? minInstances;
  // Scheduled arrivals indexed by tick
  const arrivals = new Map<number, number>();

  for (let tick = 0; tick < n * 2; tick++) {
    const h = tick % n;
    const arriving = arrivals.get(tick) ?? 0;
    if (arriving > 0) {
      running += arriving;
      arrivals.delete(tick);
    }

    const needed = neededByHour[h] ?? minInstances;

    if (running > needed) {
      // Scale down immediately to avoid idle cost; cancel excess pending scale-ups
      running = needed;
      for (const [futureTick] of arrivals.entries()) {
        if (futureTick > tick) arrivals.delete(futureTick);
      }
    }

    // Calculate how many instances are already queued to arrive
    let alreadyQueued = 0;
    for (const [futureTick, qty] of arrivals.entries()) {
      if (futureTick > tick) alreadyQueued += qty;
    }

    // If still below needed after accounting for queued scale-ups, issue a new scale-up
    const deficit = needed - (running + alreadyQueued);
    if (deficit > 0) {
      const arrivalTick = tick + delay;
      if (delay === 0) {
        running += deficit;
      } else {
        arrivals.set(arrivalTick, (arrivals.get(arrivalTick) ?? 0) + deficit);
      }
    }

    let pendingNow = 0;
    for (const [futureTick, qty] of arrivals.entries()) {
      if (futureTick > tick) pendingNow += qty;
    }

    if (tick >= n) {
      activeHistory[h] = running;
      pendingHistory[h] = pendingNow;
    }
  }

  const hourly: ElasticityHourPoint[] = [];
  const slaBreaches: SlaBreachDetail[] = [];

  for (let h = 0; h < n; h++) {
    const rps = trafficCurve[h] ?? 0;
    const neededInstances = neededByHour[h] ?? minInstances;
    const activeInstances = Math.max(minInstances, activeHistory[h] ?? minInstances);
    const pendingInstances = pendingHistory[h] ?? 0;

    const activeCapacity = activeInstances * capacityRps;
    const idealCapacity = neededInstances * capacityRps;
    const activeUtilisationPct =
      activeCapacity > 0 ? round2((rps / activeCapacity) * 100) : 0;
    const idealUtilisationPct =
      idealCapacity > 0 ? round2((rps / idealCapacity) * 100) : 0;

    const isSlaBreach = activeInstances < neededInstances;
    const isHardOverload = activeCapacity < rps;

    hourly.push({
      hour: h,
      hourLabel: formatHour(h),
      rps,
      neededInstances,
      fixedPeakInstances: peakInstances,
      activeInstances,
      pendingInstances,
      isSlaBreach,
      isHardOverload,
      activeUtilisationPct,
      idealUtilisationPct,
    });

    if (isSlaBreach) {
      slaBreaches.push({
        hour: h,
        hourLabel: formatHour(h),
        rps,
        neededInstances,
        activeInstances,
        shortfallInstances: neededInstances - activeInstances,
        activeUtilisationPct,
        severity: isHardOverload ? "overload" : "utilisation-breach",
      });
    }
  }

  const wastedInstanceHoursPerDay =
    totalDailyFixedInstanceHours - totalDailyElasticInstanceHours;
  const overProvisioningWastePct =
    totalDailyFixedInstanceHours > 0
      ? round2((wastedInstanceHoursPerDay / totalDailyFixedInstanceHours) * 100)
      : 0;

  const fixedPeakMonthlyComputeInr = round2(
    totalDailyFixedInstanceHours * monthDays * hourlyRateInr
  );
  const elasticMonthlyComputeInr = round2(
    totalDailyElasticInstanceHours * monthDays * hourlyRateInr
  );
  const monthlySavedByScalingInr = round2(
    fixedPeakMonthlyComputeInr - elasticMonthlyComputeInr
  );

  return {
    targetId,
    targetLabel,
    capacityRps,
    hourlyRateInr,
    peakInstances,
    minInstancesUsed,
    avgInstancesUsed,
    totalDailyElasticInstanceHours,
    totalDailyFixedInstanceHours,
    overProvisioningWastePct,
    monthlySavedByScalingInr,
    fixedPeakMonthlyComputeInr,
    elasticMonthlyComputeInr,
    slaBreachCount: slaBreaches.length,
    hardOverloadCount: slaBreaches.filter((b) => b.severity === "overload").length,
    slaBreaches,
    hourly,
  };
}

/**
 * Evaluates every integer number of reserved instances r in [0..peak]
 * for a given VM spec to find the globally cheapest reserved+on-demand mix.
 */
function findBestMixForVm(
  trafficCurve: number[],
  vm: IaasVmSpec
): MixedPlanResult {
  const { targetUtilisation, minInstances, monthDays, monthHours } =
    SYSTEM_PARAMETERS;
  const discount = ABES_RATE_CARD.reservedIaas.discountFraction;
  const reservedHourlyRate = vm.hourlyRateInr * (1 - discount);

  const neededByHour = trafficCurve.map((rps) =>
    calculateInstancesNeeded(rps, vm.capacityRps, targetUtilisation, minInstances)
  );
  const maxInstancesNeeded = Math.max(...neededByHour);

  const pureOnDemandCompute =
    neededByHour.reduce((a, b) => a + b, 0) * monthDays * vm.hourlyRateInr;
  const pureReservedCompute =
    maxInstancesNeeded * monthHours * reservedHourlyRate;

  const curve: MixedPlanResult["curve"] = [];
  let bestReserved = 0;
  let bestTotal = Number.POSITIVE_INFINITY;
  let bestReservedCost = 0;
  let bestBurstCost = 0;

  for (let r = 0; r <= maxInstancesNeeded; r++) {
    const reservedCost = r * monthHours * reservedHourlyRate;
    const burstDailyInstanceHours = neededByHour.reduce(
      (sum, needed) => sum + Math.max(0, needed - r),
      0
    );
    const burstCost = burstDailyInstanceHours * monthDays * vm.hourlyRateInr;
    const total = reservedCost + burstCost;

    curve.push({
      reservedCount: r,
      reservedCostInr: round2(reservedCost),
      onDemandBurstCostInr: round2(burstCost),
      totalComputeInr: round2(total),
    });

    if (total < bestTotal) {
      bestTotal = total;
      bestReserved = r;
      bestReservedCost = reservedCost;
      bestBurstCost = burstCost;
    }
  }

  const savingsVsOnDemand = pureOnDemandCompute - bestTotal;
  const savingsVsReserved = pureReservedCompute - bestTotal;

  return {
    vmSizeId: vm.id,
    vmSizeLabel: vm.label,
    hourlyOnDemandRateInr: vm.hourlyRateInr,
    hourlyReservedRateInr: round2(reservedHourlyRate),
    reservedCount: bestReserved,
    maxInstancesNeeded,
    reservedMonthlyCostInr: round2(bestReservedCost),
    onDemandBurstMonthlyCostInr: round2(bestBurstCost),
    totalComputeMonthlyInr: round2(bestTotal),
    savingsVsOnDemandInr: round2(savingsVsOnDemand),
    savingsVsReservedInr: round2(savingsVsReserved),
    savingsVsOnDemandPct:
      pureOnDemandCompute > 0
        ? round2((savingsVsOnDemand / pureOnDemandCompute) * 100)
        : 0,
    savingsVsReservedPct:
      pureReservedCompute > 0
        ? round2((savingsVsReserved / pureReservedCompute) * 100)
        : 0,
    curve,
  };
}

/**
 * Computes monthly break-even curves comparing on-premise against every cloud option.
 * Uses cash-flow cumulative cost: upfront CapEx at Month 0 + monthly recurring costs.
 * Also reports amortized cumulative cost over 36 months.
 */
function computeBreakEven(
  onPremServers: number,
  upfrontCapexInr: number,
  monthlyPowerAndUpkeepInr: number,
  storageCostInr: number,
  transferCostInr: number,
  cloudOptions: {
    onDemandIaas: CostOptionBreakdown;
    reservedIaas: CostOptionBreakdown;
    mixedIaas: CostOptionBreakdown;
    paas: CostOptionBreakdown;
    saas: CostOptionBreakdown;
  }
): BreakEvenAnalysis {
  const horizonMonths = SYSTEM_PARAMETERS.breakEvenHorizonMonths;
  const monthlyOngoing = monthlyPowerAndUpkeepInr + storageCostInr + transferCostInr;
  const amortizedMonthlyTotal =
    upfrontCapexInr / ABES_RATE_CARD.onPremise.amortizationMonths + monthlyOngoing;

  const findBreakEvenMonth = (cloudMonthly: number): number | null => {
    // upfrontCapex + m * monthlyOngoing < m * cloudMonthly
    // upfrontCapex < m * (cloudMonthly - monthlyOngoing)
    if (cloudMonthly <= monthlyOngoing) return null;
    const exactMonth = upfrontCapexInr / (cloudMonthly - monthlyOngoing);
    const roundedUp = Math.ceil(exactMonth);
    return roundedUp >= 1 ? roundedUp : 1;
  };

  const breakEvenByOption: BreakEvenAnalysis["breakEvenByOption"] = {
    "on-demand-iaas": findBreakEvenMonth(cloudOptions.onDemandIaas.totalMonthlyInr),
    "reserved-iaas": findBreakEvenMonth(cloudOptions.reservedIaas.totalMonthlyInr),
    "mixed-iaas": findBreakEvenMonth(cloudOptions.mixedIaas.totalMonthlyInr),
    paas: findBreakEvenMonth(cloudOptions.paas.totalMonthlyInr),
    saas: findBreakEvenMonth(cloudOptions.saas.totalMonthlyInr),
  };

  const cloudList = [
    cloudOptions.onDemandIaas,
    cloudOptions.reservedIaas,
    cloudOptions.mixedIaas,
    cloudOptions.paas,
    cloudOptions.saas,
  ];
  const bestCloud = cloudList.reduce((min, item) =>
    item.totalMonthlyInr < min.totalMonthlyInr ? item : min
  );

  const points: BreakEvenPoint[] = [];
  for (let m = 0; m <= horizonMonths; m++) {
    points.push({
      month: m,
      onPremCumulativeCashInr: round2(upfrontCapexInr + m * monthlyOngoing),
      onPremCumulativeAmortizedInr: round2(m * amortizedMonthlyTotal),
      onDemandIaasCumulativeInr: round2(
        m * cloudOptions.onDemandIaas.totalMonthlyInr
      ),
      reservedIaasCumulativeInr: round2(
        m * cloudOptions.reservedIaas.totalMonthlyInr
      ),
      mixedIaasCumulativeInr: round2(m * cloudOptions.mixedIaas.totalMonthlyInr),
      paasCumulativeInr: round2(m * cloudOptions.paas.totalMonthlyInr),
      saasCumulativeInr: round2(m * cloudOptions.saas.totalMonthlyInr),
    });
  }

  return {
    onPremServers,
    onPremUpfrontCapexInr: round2(upfrontCapexInr),
    onPremMonthlyOngoingInr: round2(monthlyOngoing),
    horizonMonths,
    bestCloudOptionId: bestCloud.id,
    bestCloudOptionLabel: bestCloud.label,
    bestCloudMonthlyInr: bestCloud.totalMonthlyInr,
    breakEvenVsBestCloudMonth: findBreakEvenMonth(bestCloud.totalMonthlyInr),
    breakEvenByOption,
    points,
  };
}

/**
 * Deterministic rule-based recommendation engine.
 * Every rule below is documented verbatim on the /how-we-decide page.
 */
function buildRecommendation(
  workload: WorkloadInput,
  trafficStats: TrafficStats,
  costs: {
    onDemandIaas: CostOptionBreakdown;
    reservedIaas: CostOptionBreakdown;
    mixedIaas: CostOptionBreakdown;
    paas: CostOptionBreakdown;
    saas: CostOptionBreakdown;
  }
): Recommendation {
  const bestIaasCost = Math.min(
    costs.onDemandIaas.totalMonthlyInr,
    costs.reservedIaas.totalMonthlyInr,
    costs.mixedIaas.totalMonthlyInr
  );

  // ---------------- Service model rules (priority order) ----------------
  const ruleS1Matched = workload.needsOsControl;
  const ruleS2Matched =
    !workload.needsOsControl &&
    costs.saas.totalMonthlyInr <= Math.min(costs.paas.totalMonthlyInr, bestIaasCost) &&
    trafficStats.peakRps <= RECOMMENDATION_RULES.saasMaxPeakRps;
  const ruleS3Matched = !ruleS1Matched && !ruleS2Matched;

  let serviceModel: Recommendation["serviceModel"];
  let serviceReasons: string[];

  if (ruleS1Matched) {
    serviceModel = "IaaS";
    serviceReasons = [
      "OS-level control is required, so you need full virtual machine access (kernel, firewall, custom runtime).",
      `Peak traffic reaches ${trafficStats.peakRps} req/s with ${workload.users.toLocaleString("en-IN")} users; IaaS lets you tune VM size and auto-scaling policies directly.`,
      `Best IaaS plan costs ${formatInr(bestIaasCost)}/month compared to ${formatInr(costs.paas.totalMonthlyInr)}/month on PaaS.`,
    ];
  } else if (ruleS2Matched) {
    serviceModel = "SaaS";
    serviceReasons = [
      `No OS-level control is required, and SaaS (${formatInr(costs.saas.totalMonthlyInr)}/month for ${workload.users.toLocaleString("en-IN")} users) is cheaper than both PaaS (${formatInr(costs.paas.totalMonthlyInr)}/month) and IaaS (${formatInr(bestIaasCost)}/month).`,
      `Peak traffic (${trafficStats.peakRps} req/s) stays within the ${RECOMMENDATION_RULES.saasMaxPeakRps} req/s threshold for turnkey SaaS adoption.`,
      "Eliminates server provisioning, OS patching, and scaling operations for a small startup team.",
    ];
  } else {
    serviceModel = "PaaS";
    serviceReasons = [
      "OS-level control is not required, so a managed PaaS platform removes VM administration and patching overhead.",
      costs.paas.totalMonthlyInr <= bestIaasCost
        ? `PaaS (${formatInr(costs.paas.totalMonthlyInr)}/month) beats the best IaaS option (${formatInr(bestIaasCost)}/month) on monthly cost.`
        : `Even though mixed/reserved IaaS is slightly cheaper (${formatInr(bestIaasCost)} vs ${formatInr(costs.paas.totalMonthlyInr)}/month), PaaS simplifies deployment, built-in scaling, and zero OS maintenance for a lean startup.`,
      `Elasticity handles your ${trafficStats.peakToAvgRatio.toFixed(2)}× peak-to-average traffic swing (${trafficStats.minRps}–${trafficStats.peakRps} req/s).`,
    ];
  }

  // ---------------- Deployment model rules (priority order) ----------------
  const isBursty =
    trafficStats.peakToAvgRatio >= RECOMMENDATION_RULES.hybridBurstRatioThreshold;
  const ruleD1Matched = workload.dataOnCampus && isBursty;
  const ruleD2Matched = workload.dataOnCampus && !isBursty;
  const ruleD3Matched =
    !workload.dataOnCampus && Boolean(workload.sharedCommunityWorkload);
  const ruleD4Matched =
    !workload.dataOnCampus && !Boolean(workload.sharedCommunityWorkload);

  let deploymentModel: Recommendation["deploymentModel"];
  let deploymentReasons: string[];

  if (ruleD1Matched) {
    deploymentModel = "Hybrid";
    deploymentReasons = [
      "Data must stay on campus, requiring private on-campus infrastructure for sensitive records and compliance.",
      `Traffic is bursty with a ${trafficStats.peakToAvgRatio.toFixed(2)}× peak-to-average ratio (threshold: ${RECOMMENDATION_RULES.hybridBurstRatioThreshold.toFixed(1)}×), peaking at ${trafficStats.peakRps} req/s at ${formatHour(trafficStats.peakHour)}.`,
      "Hybrid keeps core data on campus while bursting stateless web/API spikes to the public cloud instead of buying idle servers.",
    ];
  } else if (ruleD2Matched) {
    deploymentModel = "Private";
    deploymentReasons = [
      "Data must stay on campus for sovereignty, institutional policy, or regulatory compliance.",
      `Traffic is relatively steady (${trafficStats.peakToAvgRatio.toFixed(2)}× peak-to-average, below the ${RECOMMENDATION_RULES.hybridBurstRatioThreshold.toFixed(1)}× Hybrid burst threshold).`,
      "A dedicated campus Private cloud avoids external data egress risk while keeping capacity utilisation predictable.",
    ];
  } else if (ruleD3Matched) {
    deploymentModel = "Community";
    deploymentReasons = [
      "This workload is flagged as a shared multi-college / partner consortium platform with common governance requirements.",
      "Data is not restricted to a single campus, making shared Community cloud infrastructure ideal to split costs across member institutions.",
      `Peak demand (${trafficStats.peakRps} req/s) and ${workload.storageGb} GB storage can be pooled efficiently across partners.`,
    ];
  } else {
    deploymentModel = "Public";
    deploymentReasons = [
      "Data does not need to stay on campus and the workload is not restricted to a shared consortium.",
      "Public cloud offers zero upfront CapEx, pay-as-you-go measured billing, and instant access to elastic scaling.",
      `Well suited for your ${trafficStats.peakToAvgRatio.toFixed(2)}× traffic variability (${trafficStats.avgRps} avg → ${trafficStats.peakRps} peak req/s).`,
    ];
  }

  const ruleTrace: RuleTrace[] = [
    {
      id: "S1",
      category: "service",
      title: "OS-Level Control Mandate",
      condition: "needsOsControl === true",
      outcome: "IaaS",
      matched: ruleS1Matched,
      selected: ruleS1Matched,
      explanation:
        "Custom kernels, networking drivers, or system daemons require full VM root access provided only by IaaS.",
    },
    {
      id: "S2",
      category: "service",
      title: "Turnkey Low-Scale Cost Winner",
      condition: `needsOsControl === false AND SaaS ≤ min(PaaS, IaaS) AND peak ≤ ${RECOMMENDATION_RULES.saasMaxPeakRps} req/s`,
      outcome: "SaaS",
      matched: ruleS2Matched,
      selected: ruleS2Matched,
      explanation:
        "When OS control isn't needed and per-user SaaS pricing beats running servers for modest traffic, SaaS eliminates ops work.",
    },
    {
      id: "S3",
      category: "service",
      title: "Managed Application Default",
      condition: "needsOsControl === false AND not SaaS winner",
      outcome: "PaaS",
      matched: ruleS3Matched,
      selected: ruleS3Matched,
      explanation:
        "Startups deploy code faster on PaaS with built-in scaling, managed runtime, and zero OS patching.",
    },
    {
      id: "D1",
      category: "deployment",
      title: "Campus Data + Bursty Traffic",
      condition: `dataOnCampus === true AND peak/avg ≥ ${RECOMMENDATION_RULES.hybridBurstRatioThreshold.toFixed(1)}×`,
      outcome: "Hybrid",
      matched: ruleD1Matched,
      selected: ruleD1Matched,
      explanation:
        "Sensitive records stay on campus while temporary peaks burst onto the public cloud.",
    },
    {
      id: "D2",
      category: "deployment",
      title: "Campus Data + Steady Traffic",
      condition: `dataOnCampus === true AND peak/avg < ${RECOMMENDATION_RULES.hybridBurstRatioThreshold.toFixed(1)}×`,
      outcome: "Private",
      matched: ruleD2Matched,
      selected: ruleD2Matched,
      explanation:
        "Steady campus workloads maximize data sovereignty without over-paying for idle burst capacity.",
    },
    {
      id: "D3",
      category: "deployment",
      title: "Shared Partner Consortium",
      condition: "dataOnCampus === false AND sharedCommunityWorkload === true",
      outcome: "Community",
      matched: ruleD3Matched,
      selected: ruleD3Matched,
      explanation:
        "Organizations sharing compliance goals (such as AKTU colleges) pool infrastructure cost and governance.",
    },
    {
      id: "D4",
      category: "deployment",
      title: "Elastic Startup Default",
      condition: "dataOnCampus === false AND sharedCommunityWorkload === false",
      outcome: "Public",
      matched: ruleD4Matched,
      selected: ruleD4Matched,
      explanation:
        "Pay-as-you-go public cloud maximizes agility with zero upfront capital expenditure.",
    },
  ];

  return {
    serviceModel,
    deploymentModel,
    serviceReasons,
    deploymentReasons,
    headline: `Recommended: ${serviceModel} on ${deploymentModel} Cloud`,
    ruleTrace,
  };
}

/**
 * Main entry point used by both UI (instant client-side preview) and POST /api/estimate.
 */
export function calculateEstimate(workload: WorkloadInput): EstimateResponse {
  const { monthDays, monthHours, targetUtilisation, minInstances, scaleUpDelayHours } =
    SYSTEM_PARAMETERS;

  const trafficStats = computeTrafficStats(workload.trafficCurve);
  const storageCostInr = round2(
    workload.storageGb * ABES_RATE_CARD.storage.monthlyPerGbInr
  );
  const transferCostInr = round2(
    workload.dataOutGb * ABES_RATE_CARD.dataTransferOut.perGbInr
  );

  // Evaluate all 3 IaaS VM sizes
  const iaasSizes: IaasSizeOptionSummary[] = ABES_RATE_CARD.iaasVms.map((vm) => {
    const needed = workload.trafficCurve.map((rps) =>
      calculateInstancesNeeded(rps, vm.capacityRps, targetUtilisation, minInstances)
    );
    const dailyInstanceHours = needed.reduce((a, b) => a + b, 0);
    const peakInstances = Math.max(...needed);
    const onDemandMonthlyComputeInr = round2(
      dailyInstanceHours * monthDays * vm.hourlyRateInr
    );
    const reservedMonthlyComputeInr = round2(
      peakInstances *
        monthHours *
        vm.hourlyRateInr *
        (1 - ABES_RATE_CARD.reservedIaas.discountFraction)
    );
    const mix = findBestMixForVm(workload.trafficCurve, vm);

    return {
      vmSizeId: vm.id,
      label: vm.label,
      shortLabel: vm.shortLabel,
      capacityRps: vm.capacityRps,
      hourlyRateInr: vm.hourlyRateInr,
      peakInstances,
      dailyInstanceHours,
      onDemandMonthlyComputeInr,
      reservedMonthlyComputeInr,
      bestMixedReservedCount: mix.reservedCount,
      bestMixedMonthlyComputeInr: mix.totalComputeMonthlyInr,
    };
  });

  // Choose VM size: manual override or cheapest on-demand IaaS VM size
  const selectedVmSpec: IaasVmSpec =
    workload.preferredVmSize && workload.preferredVmSize !== "auto"
      ? ABES_RATE_CARD.iaasVms.find((v) => v.id === workload.preferredVmSize) ??
        ABES_RATE_CARD.iaasVms[0]
      : ABES_RATE_CARD.iaasVms.reduce((best, candidate) => {
          const bestSummary = iaasSizes.find((s) => s.vmSizeId === best.id)!;
          const candSummary = iaasSizes.find((s) => s.vmSizeId === candidate.id)!;
          return candSummary.onDemandMonthlyComputeInr <
            bestSummary.onDemandMonthlyComputeInr
            ? candidate
            : best;
        });

  const selectedVmSummary = iaasSizes.find(
    (s) => s.vmSizeId === selectedVmSpec.id
  )!;

  // Elasticity simulations for every compute target
  const elasticityByTarget = {} as Record<IaasVmSizeId | "paas", ElasticitySimulation>;
  for (const vm of ABES_RATE_CARD.iaasVms) {
    elasticityByTarget[vm.id] = simulateElasticity(
      workload.trafficCurve,
      vm.id,
      vm.label,
      vm.capacityRps,
      vm.hourlyRateInr
    );
  }
  elasticityByTarget.paas = simulateElasticity(
    workload.trafficCurve,
    "paas",
    ABES_RATE_CARD.paas.label,
    ABES_RATE_CARD.paas.capacityRps,
    ABES_RATE_CARD.paas.hourlyRateInr
  );

  // Mixed plan optimizer: across all VM sizes when auto, or the selected VM size
  const candidateMixes =
    workload.preferredVmSize && workload.preferredVmSize !== "auto"
      ? [findBestMixForVm(workload.trafficCurve, selectedVmSpec)]
      : ABES_RATE_CARD.iaasVms.map((vm) =>
          findBestMixForVm(workload.trafficCurve, vm)
        );
  const mixedPlan = candidateMixes.reduce((best, cand) =>
    cand.totalComputeMonthlyInr < best.totalComputeMonthlyInr ? cand : best
  );

  // Build cost option breakdowns (compute, storage, transfer kept separate)
  const onDemandSim = elasticityByTarget[selectedVmSpec.id];
  const onDemandIaas: CostOptionBreakdown = {
    id: "on-demand-iaas",
    label: `On-Demand IaaS (${selectedVmSpec.shortLabel})`,
    shortLabel: "On-Demand IaaS",
    serviceModel: "IaaS",
    vmSizeId: selectedVmSpec.id,
    vmSizeLabel: selectedVmSpec.label,
    computeCostInr: selectedVmSummary.onDemandMonthlyComputeInr,
    storageCostInr,
    transferCostInr,
    totalMonthlyInr: round2(
      selectedVmSummary.onDemandMonthlyComputeInr + storageCostInr + transferCostInr
    ),
    billingNote: `Elastic hourly billing at ₹${selectedVmSpec.hourlyRateInr}/hr × ${selectedVmSummary.dailyInstanceHours} inst-hrs/day × 30 days.`,
    details: {
      peakInstances: selectedVmSummary.peakInstances,
      avgInstances: onDemandSim.avgInstancesUsed,
      effectiveHourlyRateInr: selectedVmSpec.hourlyRateInr,
    },
  };

  const reservedHourlyRate = round2(
    selectedVmSpec.hourlyRateInr *
      (1 - ABES_RATE_CARD.reservedIaas.discountFraction)
  );
  const reservedIaas: CostOptionBreakdown = {
    id: "reserved-iaas",
    label: `Reserved IaaS (${selectedVmSpec.shortLabel})`,
    shortLabel: "Reserved IaaS",
    serviceModel: "IaaS",
    vmSizeId: selectedVmSpec.id,
    vmSizeLabel: selectedVmSpec.label,
    computeCostInr: selectedVmSummary.reservedMonthlyComputeInr,
    storageCostInr,
    transferCostInr,
    totalMonthlyInr: round2(
      selectedVmSummary.reservedMonthlyComputeInr + storageCostInr + transferCostInr
    ),
    billingNote: `40% discount (₹${reservedHourlyRate}/hr) × ${selectedVmSummary.peakInstances} peak instances × 720 hrs/month.`,
    details: {
      peakInstances: selectedVmSummary.peakInstances,
      reservedInstances: selectedVmSummary.peakInstances,
      effectiveHourlyRateInr: reservedHourlyRate,
    },
  };

  const mixedVmShort =
    ABES_RATE_CARD.iaasVms.find((v) => v.id === mixedPlan.vmSizeId)?.shortLabel ??
    "VM";
  const mixedIaas: CostOptionBreakdown = {
    id: "mixed-iaas",
    label: `Mixed IaaS (${mixedPlan.reservedCount}R + Burst · ${mixedVmShort})`,
    shortLabel: "Mixed Plan",
    serviceModel: "IaaS",
    vmSizeId: mixedPlan.vmSizeId,
    vmSizeLabel: mixedPlan.vmSizeLabel,
    computeCostInr: mixedPlan.totalComputeMonthlyInr,
    storageCostInr,
    transferCostInr,
    totalMonthlyInr: round2(
      mixedPlan.totalComputeMonthlyInr + storageCostInr + transferCostInr
    ),
    billingNote: `${mixedPlan.reservedCount} reserved base (${formatInr(mixedPlan.reservedMonthlyCostInr)}) + on-demand peaks (${formatInr(mixedPlan.onDemandBurstMonthlyCostInr)}).`,
    details: {
      reservedInstances: mixedPlan.reservedCount,
      peakInstances: mixedPlan.maxInstancesNeeded,
      onDemandBurstInstanceHoursPerMonth: round2(
        mixedPlan.onDemandBurstMonthlyCostInr / mixedPlan.hourlyOnDemandRateInr
      ),
      effectiveHourlyRateInr: mixedPlan.hourlyReservedRateInr,
    },
  };

  const paasSim = elasticityByTarget.paas;
  const paas: CostOptionBreakdown = {
    id: "paas",
    label: "PaaS App Instances",
    shortLabel: "PaaS",
    serviceModel: "PaaS",
    computeCostInr: paasSim.elasticMonthlyComputeInr,
    storageCostInr,
    transferCostInr,
    totalMonthlyInr: round2(
      paasSim.elasticMonthlyComputeInr + storageCostInr + transferCostInr
    ),
    billingNote: `Managed instances (150 req/s each) at ₹${ABES_RATE_CARD.paas.hourlyRateInr}/hr × ${paasSim.totalDailyElasticInstanceHours} inst-hrs/day × 30 days.`,
    details: {
      peakInstances: paasSim.peakInstances,
      avgInstances: paasSim.avgInstancesUsed,
      effectiveHourlyRateInr: ABES_RATE_CARD.paas.hourlyRateInr,
    },
  };

  const saasCompute = round2(
    workload.users * ABES_RATE_CARD.saas.monthlyPerUserInr
  );
  const saas: CostOptionBreakdown = {
    id: "saas",
    label: "SaaS Subscription",
    shortLabel: "SaaS",
    serviceModel: "SaaS",
    computeCostInr: saasCompute,
    storageCostInr,
    transferCostInr,
    totalMonthlyInr: round2(saasCompute + storageCostInr + transferCostInr),
    billingNote: `${workload.users.toLocaleString("en-IN")} users × ₹${ABES_RATE_CARD.saas.monthlyPerUserInr}/user/month (unlimited request capacity).`,
    details: {},
  };

  const onPremServers = calculateInstancesNeeded(
    trafficStats.peakRps,
    ABES_RATE_CARD.onPremise.capacityRps,
    targetUtilisation,
    minInstances
  );
  const upfrontCapexInr =
    onPremServers * ABES_RATE_CARD.onPremise.oneTimeCapexInr;
  const amortizedCapexMonthlyInr = round2(
    upfrontCapexInr / ABES_RATE_CARD.onPremise.amortizationMonths
  );
  const powerAndUpkeepMonthlyInr =
    onPremServers * ABES_RATE_CARD.onPremise.monthlyPowerAndUpkeepInr;
  const onPremComputeMonthly = round2(
    amortizedCapexMonthlyInr + powerAndUpkeepMonthlyInr
  );

  const onPrem: CostOptionBreakdown = {
    id: "on-prem",
    label: `On-Premise (${onPremServers} ${onPremServers === 1 ? "Server" : "Servers"})`,
    shortLabel: "On-Premise",
    serviceModel: "On-Premise",
    computeCostInr: onPremComputeMonthly,
    storageCostInr,
    transferCostInr,
    totalMonthlyInr: round2(onPremComputeMonthly + storageCostInr + transferCostInr),
    billingNote: `${onPremServers} × ₹2,40,000 / 36 mo (${formatInr(amortizedCapexMonthlyInr)}/mo) + ₹3,000/mo power & upkeep each (${formatInr(powerAndUpkeepMonthlyInr)}/mo).`,
    details: {
      onPremServers,
      upfrontCapexInr,
      amortizedCapexMonthlyInr,
      powerAndUpkeepMonthlyInr,
    },
  };

  const ordered = [onDemandIaas, reservedIaas, mixedIaas, paas, saas, onPrem].sort(
    (a, b) => a.totalMonthlyInr - b.totalMonthlyInr
  );

  const cloudOnlyOrdered = ordered.filter(
    (o): o is CostOptionBreakdown & { id: Exclude<CostOptionBreakdown["id"], "on-prem"> } =>
      o.id !== "on-prem"
  );

  const recommendation = buildRecommendation(workload, trafficStats, {
    onDemandIaas,
    reservedIaas,
    mixedIaas,
    paas,
    saas,
  });

  // Default elasticity simulator matches recommended service model (PaaS if PaaS, else selected IaaS VM)
  const defaultElasticityTarget: IaasVmSizeId | "paas" =
    recommendation.serviceModel === "PaaS" ? "paas" : selectedVmSpec.id;
  const elasticity = elasticityByTarget[defaultElasticityTarget];

  const breakEven = computeBreakEven(
    onPremServers,
    upfrontCapexInr,
    powerAndUpkeepMonthlyInr,
    storageCostInr,
    transferCostInr,
    {
      onDemandIaas,
      reservedIaas,
      mixedIaas,
      paas,
      saas,
    }
  );

  return {
    workload,
    parameters: {
      targetUtilisation,
      minInstances,
      scaleUpDelayHours,
      monthDays,
      monthHours,
      currency: ABES_RATE_CARD.currency,
      currencySymbol: ABES_RATE_CARD.currencySymbol,
    },
    trafficStats,
    selectedIaasVmSizeId: selectedVmSpec.id,
    iaasSizes,
    costs: {
      onDemandIaas,
      reservedIaas,
      mixedIaas,
      paas,
      saas,
      onPrem,
      ordered,
      cheapestOverallId: ordered[0].id,
      cheapestCloudId: cloudOnlyOrdered[0].id,
    },
    mixedPlan,
    recommendation,
    elasticity,
    elasticityByTarget,
    breakEven,
    generatedAt: new Date().toISOString(),
  };
}
