import {
  GATES,
  LIVE_CHECK,
  REPOSITORY_CHECKS,
  observedGate,
  outcomeOf,
  runCommand,
  testsReported,
  verdict,
} from '../release/release-gate';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { checks } from './gate-checks';
import { checks as deliveryChecks } from './gate-checks-delivery';
import { facts } from './gate-facts';

import { applicationDirectory } from './gate-paths';
import type { GateResult } from '../release/release-gate';

function main(): number {
  const results: GateResult[] = [];
  const suiteOutputs: string[] = [];

  const record = (result: GateResult): void => {
    results.push(result);
    process.stdout.write(
      result.outcome === 'passed'
        ? `--- ${result.gate.name}: passed\n`
        : `--- ${result.gate.name}: ${result.outcome}${result.reason === undefined ? '' : ` (${result.reason})`}\n`,
    );
  };

  for (const gate of GATES) {
    process.stdout.write(`\n=== ${gate.name} ===\n${gate.command}\n`);

    const run = runCommand(gate.command, applicationDirectory);
    const result = outcomeOf(gate, run);
    record(result);

    if (gate.name.endsWith('suite')) {
      suiteOutputs.push(run.output);
    }

    if (result.outcome !== 'passed') {
      process.stdout.write(`${run.output.slice(-4_000)}\n`);
    }
  }

  const gathered = facts();

  const { coverage, secrets, hygiene, evidenceTable, tasks, evidenceFile, suites } = gathered;

  const outcomes = { ...checks(gathered), ...deliveryChecks(gathered) };

  const observed: GateResult[] = REPOSITORY_CHECKS.map((check) =>
    observedGate(
      check.name,
      check.command,
      outcomes[check.name]?.passed ?? false,
      outcomes[check.name]?.reason,
    ),
  );

  process.stdout.write('\n=== The repository checks ===\n');
  for (const check of observed) {
    record(check);
  }

  const release = verdict(results);

  const tests = suiteOutputs
    .map((output) => testsReported(output) ?? 0)
    .reduce((total, count) => total + count, 0);

  const report = [
    '# The release report',
    '',
    `**Verdict: ${release.releasable ? 'releasable' : 'not releasable'}.**`,
    ...(release.releasable ? [] : ['', `**Withheld by:** ${release.withheld.join(', ')}.`]),
    '',
    '| Gate | Command | Outcome |',
    '|---|---|---|',
    ...results.map(
      (result) => `| ${result.gate.name} | \`${result.gate.command}\` | ${result.outcome} |`,
    ),
    '',
    `**Requirement coverage.** ${coverage.covered} of ${coverage.uncovered.length + coverage.covered} requirements name an identifier that is in the suite.`,
    ...(coverage.uncovered.length === 0
      ? []
      : ['', `**Uncovered requirements:** ${coverage.uncovered.join(', ')}.`]),
    '',
    '**The secret scan.** The categories searched and the findings:',
    ...secrets.map((secret) => `- ${secret.name}: ${secret.findings}`),
    '',
    `**Delivery hygiene.** ${hygiene.withoutCommit.length} increments carry no commit, ${hygiene.withTwoIncrements.length} commits name two increments and ${hygiene.unknownCommit.length} name a commit that is in no history.`,
    '',
    `**The evidence capture.** ${evidenceTable.verified} of ${evidenceTable.requirements} requirements are verified and ${evidenceTable.pending} are pending.`,
    '',
    `**The evidence blocks.** The file holds ${evidenceFile.blocks} blocks, one for each requirement.`,
    '',
    `**The specification.** ${tasks} OpenSpec task(s) are unchecked.`,
    '',
    `**The suite.** ${suites} suites, and the run reported ${tests} tests.`,
    '',
    `**${LIVE_CHECK.name}.** Not observed in this run. Run \`${LIVE_CHECK.command}\` separately and deliberately; it depends on an external service and spends the operator's quota, so its outcome does not decide the verdict.`,
    '',
  ].join('\n');

  writeFileSync(join(applicationDirectory, 'RELEASE-REPORT.md'), report, 'utf8');
  process.stdout.write(`\n${report}\n`);
  process.stdout.write('The report is at RELEASE-REPORT.md.\n');

  return release.releasable ? 0 : 1;
}
process.exitCode = main();
