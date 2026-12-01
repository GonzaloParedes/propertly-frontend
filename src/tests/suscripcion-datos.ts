import type { Cobro, Plan, Suscripcion } from "@/lib/suscripcion";

/** Un propietario en Gratis con 1 de 2 contratos y la prueba disponible. */
export const GRATIS: Suscripcion = {
  plan: "FREE",
  status: "ACTIVE",
  billingPeriod: null,
  extraContracts: 0,
  limit: 2,
  activeContracts: 1,
  trialAvailable: true,
  trialEndsAt: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  pastDueSince: null,
  nextCharge: null,
  simulatedBilling: true,
  paymentMethodOnFile: false,
};

export const PROPIETARIO: Suscripcion = {
  ...GRATIS,
  plan: "OWNER",
  billingPeriod: "MONTHLY",
  limit: 10,
  activeContracts: 3,
  trialAvailable: false,
  currentPeriodEnd: "2026-12-23",
  nextCharge: { amount: 15000, date: "2026-12-23" },
};

export const PLANES: Plan[] = [
  { code: "FREE", available: true, includedContracts: 2, maxContracts: 2, monthly: { baseAmount: 0, extraContractAmount: 0 }, yearly: { baseAmount: 0, extraContractAmount: 0 } },
  { code: "OWNER", available: true, includedContracts: 10, maxContracts: 25, monthly: { baseAmount: 15000, extraContractAmount: 2000 }, yearly: { baseAmount: 150000, extraContractAmount: 20000 } },
  { code: "AGENCY", available: false, includedContracts: 25, maxContracts: null, monthly: { baseAmount: 70000, extraContractAmount: 2000 }, yearly: { baseAmount: 700000, extraContractAmount: 20000 } },
];

export const COBROS: Cobro[] = [
  { id: 2, amount: 15000, periodStart: "2026-11-23", periodEnd: "2026-12-23", status: "APPROVED", simulated: true, createdAt: "2026-11-23T15:00:00Z" },
  { id: 1, amount: 15000, periodStart: "2026-10-23", periodEnd: "2026-11-23", status: "DECLINED", simulated: true, createdAt: "2026-10-23T15:00:00Z" },
];
