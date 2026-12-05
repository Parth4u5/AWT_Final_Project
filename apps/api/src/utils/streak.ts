import { Types } from "mongoose";

import Progress from "../models/Progress.js";
import User from "../models/User.js";

const DAY_MS = 86_400_000;

const epochDay = (day: string): number =>
  Math.floor(Date.parse(`${day}T00:00:00.000Z`) / DAY_MS);

const dayOfEpoch = (epoch: number): string =>
  new Date(epoch * DAY_MS).toISOString().slice(0, 10);

/**
 * Pure streak math over distinct UTC completion days (`YYYY-MM-DD`).
 * `current` counts the run ending today (or yesterday, so a streak is not
 * lost before the user has had a chance to solve something today).
 */
export function computeStreaks(
  days: readonly string[],
  today: string,
): { current: number; longest: number } {
  const unique = [...new Set(days)].sort();
  if (unique.length === 0) return { current: 0, longest: 0 };

  let longest = 1;
  let run = 1;
  for (let i = 1; i < unique.length; i += 1) {
    run = epochDay(unique[i]!) - epochDay(unique[i - 1]!) === 1 ? run + 1 : 1;
    if (run > longest) longest = run;
  }

  const last = epochDay(unique[unique.length - 1]!);
  const todayEpoch = epochDay(today);
  let current = 0;
  if (last === todayEpoch || last === todayEpoch - 1) {
    current = 1;
    for (let i = unique.length - 1; i > 0; i -= 1) {
      if (epochDay(unique[i]!) - epochDay(unique[i - 1]!) === 1) {
        current += 1;
      } else {
        break;
      }
    }
  }

  return { current, longest };
}

interface StreakIsland {
  size: number;
  firstDay: string;
  lastDay: string;
}

/**
 * Recompute and persist a user's streak/longest streak.
 *
 * The heavy lifting runs as a Mongo aggregation: solved days are ranked with
 * `$setWindowFields`, grouped into consecutive "islands"
 * (`epochDay - rank` is constant within a run), and each island's day range
 * is expanded back into a day list for the pure `computeStreaks` rule.
 */
export async function refreshUserStreak(
  userId: string | Types.ObjectId,
): Promise<{ current: number; longest: number }> {
  const islands = await Progress.aggregate<StreakIsland>([
    {
      $match: {
        user: new Types.ObjectId(String(userId)),
        status: "solved",
        completedAt: { $ne: null },
      },
    },
    {
      $addFields: {
        day: {
          $dateToString: { format: "%Y-%m-%d", date: "$completedAt" },
        },
      },
    },
    { $group: { _id: "$day" } },
    { $sort: { _id: 1 } },
    {
      $setWindowFields: {
        sortBy: { _id: 1 },
        output: { position: { $rank: {} } },
      },
    },
    {
      $addFields: {
        epochDayValue: {
          $dateDiff: {
            startDate: new Date(0),
            endDate: { $dateFromString: { dateString: "$_id" } },
            unit: "day",
          },
        },
      },
    },
    { $addFields: { island: { $subtract: ["$epochDayValue", "$position"] } } },
    {
      $group: {
        _id: "$island",
        size: { $sum: 1 },
        firstDay: { $min: "$_id" },
        lastDay: { $max: "$_id" },
      },
    },
    { $sort: { lastDay: 1 } },
  ]);

  const days: string[] = [];
  for (const island of islands) {
    const start = epochDay(island.firstDay);
    const end = epochDay(island.lastDay);
    for (let day = start; day <= end; day += 1) days.push(dayOfEpoch(day));
  }

  const today = new Date().toISOString().slice(0, 10);
  const streaks = computeStreaks(days, today);

  await User.updateOne(
    { _id: userId },
    {
      $set: {
        "stats.streak": streaks.current,
        "stats.longestStreak": streaks.longest,
      },
    },
  );

  return streaks;
}
