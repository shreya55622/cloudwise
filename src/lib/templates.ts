import type { WorkloadInput } from "./types";

export interface WorkloadTemplate {
  id: string;
  name: string;
  tagline: string;
  badge: string;
  workload: WorkloadInput;
}

export const WORKLOAD_TEMPLATES: WorkloadTemplate[] = [
  {
    id: "college-erp",
    name: "College ERP",
    tagline: "Campus portal spiking during 9 AM–4 PM lectures & exam results",
    badge: "Hybrid / Private",
    workload: {
      name: "ABES College ERP Portal",
      description:
        "Attendance, grades, fees, and notice board for 4,200 students and faculty with strict campus data residency.",
      users: 4200,
      trafficCurve: [
        18, 12, 8, 6, 8, 15, 35, 95, 220, 380, 440, 410, 290, 360, 420, 390,
        260, 170, 130, 160, 190, 140, 80, 35,
      ],
      storageGb: 450,
      dataOutGb: 220,
      needsOsControl: false,
      dataOnCampus: true,
      sharedCommunityWorkload: false,
      preferredVmSize: "auto",
    },
  },
  {
    id: "food-delivery",
    name: "Food Delivery Startup",
    tagline: "Sharp lunch (12–2 PM) and dinner (7–10 PM) order spikes",
    badge: "PaaS · Public",
    workload: {
      name: "CampusBites Food Delivery",
      description:
        "Hyper-local food ordering startup incubated at ABES serving students with strong mealtime bursts.",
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
  },
  {
    id: "flash-sale",
    name: "E-Commerce Flash Sale",
    tagline: "Extreme sudden spike testing elasticity & scale-up SLA breaches",
    badge: "IaaS · Public",
    workload: {
      name: "Festival Flash Sale Storefront",
      description:
        "Custom Nginx/Redis checkout stack handling sudden 10× traffic surges during evening flash deals.",
      users: 12000,
      trafficCurve: [
        80, 60, 45, 40, 45, 60, 95, 140, 190, 260, 320, 390, 350, 300, 340,
        420, 560, 980, 1420, 1380, 1120, 780, 410, 180,
      ],
      storageGb: 1200,
      dataOutGb: 1800,
      needsOsControl: true,
      dataOnCampus: false,
      sharedCommunityWorkload: false,
      preferredVmSize: "auto",
    },
  },
  {
    id: "startup-saas",
    name: "Internal Startup CRM",
    tagline: "Small team with steady office-hours load — SaaS wins on cost",
    badge: "SaaS · Public",
    workload: {
      name: "Incubation Cell CRM",
      description:
        "Small 10-member startup team needing lead tracking and messaging with zero ops overhead.",
      users: 10,
      trafficCurve: [
        5, 4, 4, 4, 4, 5, 10, 18, 32, 48, 55, 52, 42, 50, 54, 46, 38, 25, 15,
        10, 8, 6, 5, 5,
      ],
      storageGb: 60,
      dataOutGb: 40,
      needsOsControl: false,
      dataOnCampus: false,
      sharedCommunityWorkload: false,
      preferredVmSize: "auto",
    },
  },
  {
    id: "aktu-consortium",
    name: "Multi-College Research Grid",
    tagline: "Shared workload across AKTU partner colleges with steady traffic",
    badge: "Community",
    workload: {
      name: "AKTU Shared Lab Portal",
      description:
        "Joint examination and research archive operated across five affiliated engineering colleges.",
      users: 650,
      trafficCurve: [
        90, 85, 80, 80, 85, 95, 110, 130, 160, 185, 195, 190, 175, 185, 190,
        180, 165, 145, 130, 125, 120, 115, 105, 95,
      ],
      storageGb: 900,
      dataOutGb: 420,
      needsOsControl: true,
      dataOnCampus: false,
      sharedCommunityWorkload: true,
      preferredVmSize: "auto",
    },
  },
];

export const DEFAULT_WORKLOAD: WorkloadInput = WORKLOAD_TEMPLATES[1].workload;
