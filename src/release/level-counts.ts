   
                                         
  
                                                                                      
                                                                                     
                                                                                      
   

import { planLevels } from './project-counts';

export interface LevelCount {
  readonly level: number;
  readonly increments: number;
                                                                                                
  readonly days?: number;
}

                                                                
export interface LevelCounts {
                                                               
  readonly levels: readonly LevelCount[];
                                                         
  readonly mismatches: readonly string[];
}

   
                                                      
  
                                                                                               
                                             
   
export function ledgerLevels(ledger: string): LevelCount[] {
  const counts = new Map<number, number>();

  for (const match of ledger.matchAll(/^\|\s*CAP-\d{3}\s*\|[^|]*\|\s*(\d+)\s*\|/gm)) {
    const level = Number(match[1]);
    counts.set(level, (counts.get(level) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([level, increments]) => ({ level, increments }))
    .sort((left, right) => left.level - right.level);
}

   
                                                                                        
  
                                                   
                                                                     
   
export function levelCounts(facts: {
  readonly ledger: string;
  readonly plan: string;
  readonly readme: string;
  readonly validation: string;
}): LevelCounts {
  const derived = ledgerLevels(facts.ledger);
  const planned = planLevels(facts.plan);
  const summary = summaryLevels(facts.ledger);

  const copies: readonly {
    readonly name: string;
    readonly levels: readonly LevelCount[];
    readonly total: number | undefined;
  }[] = [
    {
      name: "the delivery plan's level rows",
      levels: planned.map((level) => ({
        level: level.level,
        increments: level.increments,
        days: level.days,
      })),
      total: undefined,
    },
    {
      name: "the delivery ledger's summary table",
      levels: summary.levels,
      total: summary.total,
    },
    {
      name: "the readme's delivery table",
      levels: readmeLevels(facts.readme),
      total: undefined,
    },
    {
      name: "the validation document's ladder table",
      levels: validationLevels(facts.validation),
      total: undefined,
    },
  ];

  const mismatches: string[] = [];

  for (const copy of copies) {
    for (const level of derived) {
      const stated = copy.levels.find((candidate) => candidate.level === level.level);

      if (stated === undefined) {
        mismatches.push(`${copy.name} states no count for level ${level.level}.`);
        continue;
      }

      if (stated.increments !== level.increments) {
        mismatches.push(
          `${copy.name} says ${stated.increments} increments for level ${level.level} and the ledger's rows say ${level.increments}.`,
        );
      }

      const plannedLevel = planned.find((candidate) => candidate.level === level.level);

      if (
        stated.days !== undefined &&
        plannedLevel !== undefined &&
        stated.days !== plannedLevel.days
      ) {
        mismatches.push(
          `${copy.name} says ${stated.days} ideal engineering days for level ${level.level} and the delivery plan's level rows say ${plannedLevel.days}.`,
        );
      }
    }

    for (const stated of copy.levels) {
      if (!derived.some((level) => level.level === stated.level)) {
        mismatches.push(
          `${copy.name} says ${stated.increments} increments for level ${stated.level}, which the ledger's rows do not name.`,
        );
      }
    }

    if (copy.total !== undefined) {
      const sum = copy.levels.reduce((total, level) => total + level.increments, 0);

      if (copy.total !== sum) {
        mismatches.push(`${copy.name} totals ${copy.total} and its own rows sum to ${sum}.`);
      }
    }
  }

  return { levels: derived, mismatches };
}

                                                                                          
function summaryLevels(ledger: string): {
  readonly levels: readonly LevelCount[];
  readonly total: number | undefined;
} {
  const levels: LevelCount[] = [];
  let total: number | undefined;

  for (const line of ledger.split(/\r?\n/)) {
    const row = line.match(/^\|\s*(\d+)\s*\|\s*[^|]*\|\s*(\d+)\s*\|/);

    if (row !== null) {
      levels.push({ level: Number(row[1]), increments: Number(row[2]) });
      continue;
    }

    const stated = line.match(/^\|\s*\|\s*\*\*Total\*\*\s*\|\s*\*\*(\d+)\*\*/);
    if (stated !== null) {
      total = Number(stated[1]);
    }
  }

  return { levels, total };
}

                                                     
function readmeLevels(readme: string): LevelCount[] {
  return [...readme.matchAll(/^\|\s*(\d+)\s*\|\s*(\d+)\s*\|[^|]*\|\s*(\d+)\s*\|/gm)].map(
    (match) => ({
      level: Number(match[1]),
      increments: Number(match[3]),
    }),
  );
}

                                                                                
function validationLevels(validation: string): LevelCount[] {
  return [...validation.matchAll(/^\s{2}(\d+)\s+([A-Za-z].*?)\s+(\d+)\s+([\d.]+)\s+/gm)].map(
    (match) => ({
      level: Number(match[1]),
      increments: Number(match[3]),
      days: Number(match[4]),
    }),
  );
}
