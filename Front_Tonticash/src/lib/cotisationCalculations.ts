import type { Frequency, WeekendMode } from "./cotisationValidations";

export interface CotisationScheduleDate {
  date: Date;
  isWeekend: boolean;
}

export interface CotisationSummary {
  contributionCount: number;
  totalAmount: number;
  startDate: Date;
  endDate: Date;
  unlockDate: Date;
  releaseTime: string;
  isValid: boolean;
  errors: string[];
}

/**
 * Check if a given date is a contribution day based on weekend mode.
 */
function isContributionDay(date: Date, weekendMode: WeekendMode): boolean {
  const day = date.getDay(); // 0=Sunday, 6=Saturday
  if (weekendMode === "lun_ven" && (day === 0 || day === 6)) return false;
  if (weekendMode === "lun_sam" && day === 0) return false;
  return true;
}

/**
 * Calculate contribution dates for preview (mirrors backend CotisationService.calculateSchedule).
 * End date is INCLUSIVE (last contribution day).
 */
export function calculateCotisationSchedule(
  frequency: Frequency,
  startDate: Date,
  endDate: Date,
  weekendMode: WeekendMode = "7j7",
  dayOfWeek?: number,
  dayOfMonth?: number
): CotisationScheduleDate[] {
  const dates: CotisationScheduleDate[] = [];
  const current = new Date(startDate);
  current.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(0, 0, 0, 0);

  // For weekly: advance to first occurrence of chosen day
  if (frequency === "weekly" && dayOfWeek !== undefined) {
    // dayOfWeek: 1=Monday...7=Sunday → JS: 0=Sunday...6=Saturday
    const jsDay = dayOfWeek === 7 ? 0 : dayOfWeek;
    while (current.getDay() !== jsDay && current.getTime() <= end.getTime()) {
      current.setDate(current.getDate() + 1);
    }
  }

  // For monthly: set to the chosen day
  if (frequency === "monthly" && dayOfMonth !== undefined) {
    adjustMonthlyDate(current, dayOfMonth);
    if (current < startDate) {
      current.setMonth(current.getMonth() + 1);
      adjustMonthlyDate(current, dayOfMonth);
    }
  }

  // Safety limit: 1000 iterations max
  let iterations = 0;
  const maxIterations = 1000;

  while (current.getTime() <= end.getTime() && iterations < maxIterations) {
    let shouldInclude = true;
    const jsDayOfWeek = current.getDay(); // 0=Sunday, 6=Saturday
    const isWeekend = jsDayOfWeek === 0 || jsDayOfWeek === 6;

    // Weekend filtering (daily plans only)
    if (frequency === "daily") {
      if (!isContributionDay(current, weekendMode)) {
        shouldInclude = false;
      }
    }

    if (shouldInclude) {
      dates.push({
        date: new Date(current),
        isWeekend,
      });
    }

    // Advance to next date
    switch (frequency) {
      case "daily":
        current.setDate(current.getDate() + 1);
        break;
      case "weekly":
        current.setDate(current.getDate() + 7);
        break;
      case "monthly":
        current.setMonth(current.getMonth() + 1);
        if (dayOfMonth !== undefined) {
          adjustMonthlyDate(current, dayOfMonth);
        }
        break;
    }

    iterations++;
  }

  return dates;
}

// calculateEndDateFromPreset removed — users now pick dates manually.

/**
 * Calculate the full summary for display in the form.
 */
export function calculateCotisationSummary(
  amount: number,
  frequency: Frequency,
  startDate: Date,
  endDate: Date,
  weekendMode: WeekendMode = "7j7",
  dayOfWeek?: number,
  dayOfMonth?: number,
  releaseTime: string = "08:00"
): CotisationSummary {
  const errors: string[] = [];

  const schedule = calculateCotisationSchedule(
    frequency,
    startDate,
    endDate,
    weekendMode,
    dayOfWeek,
    dayOfMonth
  );

  const contributionCount = schedule.length;
  const totalAmount = amount * contributionCount;

  // Unlock date = end date + 1 day
  const unlockDate = new Date(endDate);
  unlockDate.setDate(unlockDate.getDate() + 1);

  if (contributionCount < 2) {
    errors.push("La duree choisie ne genere pas assez de cotisations (minimum 2).");
  }

  return {
    contributionCount,
    totalAmount,
    startDate,
    endDate,
    unlockDate,
    releaseTime,
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Format a number as FCFA currency.
 */
export function formatFCFA(amount: number): string {
  return amount.toLocaleString("fr-FR") + " FCFA";
}

/**
 * Format a date as DD/MM/YYYY.
 */
export function formatDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Adjust a date to a specific day of month, handling overflow.
 * If dayOfMonth is 31 and month has 30 days, uses the 30th.
 */
function adjustMonthlyDate(date: Date, dayOfMonth: number): void {
  const year = date.getFullYear();
  const month = date.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const actualDay = Math.min(dayOfMonth, daysInMonth);
  date.setDate(actualDay);
}
