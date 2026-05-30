import { isDeepStrictEqual } from 'node:util';
import { ConsoleTickMetricsReporter, TickSimulation } from './TickSimulation.js';
import { SCENARIOS } from './scenarios.js';
import type { SimulationEvent } from './types.js';

function compareEvents(actual: SimulationEvent[], expected: SimulationEvent[]): string | null {
  if (actual.length !== expected.length) {
    return `Expected ${expected.length} events but received ${actual.length}`;
  }
  for (let index = 0; index < expected.length; index += 1) {
    if (!isDeepStrictEqual(actual[index], expected[index])) {
      return `Mismatch at event ${index}: expected ${JSON.stringify(expected[index])} but received ${JSON.stringify(actual[index])}`;
    }
  }
  return null;
}

async function runHarness(): Promise<number> {
  let failures = 0;
  for (const scenario of SCENARIOS) {
    const reporter = new ConsoleTickMetricsReporter();
    const simulation = new TickSimulation(scenario, reporter);
    const result = simulation.run();
    const mismatch = compareEvents(result.events, scenario.expectedEvents);
    if (mismatch) {
      failures += 1;
      // eslint-disable-next-line no-console
      console.error(`[FAIL] ${scenario.id}: ${mismatch}`);
    } else {
      // eslint-disable-next-line no-console
      console.log(`[PASS] ${scenario.id}: ${result.events.length} events match expectations`);
    }
  }
  return failures;
}

runHarness()
  .then((failures) => {
    if (failures > 0) {
      process.exitCode = 1;
    }
  })
  .catch((error) => {
    // eslint-disable-next-line no-console
    console.error('Simulation harness failed', error);
    process.exitCode = 1;
  });
