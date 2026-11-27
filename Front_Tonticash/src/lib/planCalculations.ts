import { differenceInDays, differenceInWeeks, differenceInMonths } from "date-fns";

export type Frequency = "daily" | "weekly" | "monthly";

export interface PlanCalculation {
  totalAmount: number;
  periods: number;
  isValid: boolean;
  errorMessage?: string;
}

export function calculatePlanTotal(
  depositAmount: number,
  frequency: Frequency,
  withdrawalDate: Date,
  membersCount: number = 1,
  options: { includeSaturdays?: boolean; includeSundays?: boolean } = { includeSaturdays: true, includeSundays: true }
): PlanCalculation {
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  let periods = 0;
  let current = new Date(now);
  const end = new Date(withdrawalDate);
  end.setHours(23, 59, 59, 999);

  while (current <= end) {
    let shouldInclude = true;

    if (frequency === "daily") {
      const dayOfWeek = current.getDay(); // 0=Sunday, 6=Saturday
      if (dayOfWeek === 6 && options.includeSaturdays === false) shouldInclude = false;
      if (dayOfWeek === 0 && options.includeSundays === false) shouldInclude = false;
    }

    if (shouldInclude) periods++;

    // Increment according to frequency
    if (frequency === "daily") {
      current.setDate(current.getDate() + 1);
    } else if (frequency === "weekly") {
      current.setDate(current.getDate() + 7);
    } else if (frequency === "monthly") {
      current.setMonth(current.getMonth() + 1);
    }

    // Safety break to prevent infinite loops (5 years max)
    if (current.getTime() > new Date().getTime() + 5 * 365 * 24 * 60 * 60 * 1000) break;
  }

  // Ensure at least 1 period if dates are very close
  periods = Math.max(1, periods);

  const totalAmount = depositAmount * periods * membersCount;

  return {
    totalAmount,
    periods,
    isValid: true,
  };
}

export function getFrequencyLabel(frequency: Frequency): string {
  switch (frequency) {
    case "daily":
      return "jours";
    case "weekly":
      return "semaines";
    case "monthly":
      return "mois";
    default:
      return "";
  }
}
