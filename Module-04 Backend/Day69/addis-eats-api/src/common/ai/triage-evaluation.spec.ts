import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FakeAiService } from './fake-ai.service';

interface TriageCase {
  input: string;
  expectedCategory: string;
  expectedUrgency: string;
}

const cases = JSON.parse(
  readFileSync(join(process.cwd(), 'prompts', 'triage.cases.json'), 'utf8'),
) as TriageCase[];

describe('FakeAiService evaluation', () => {
  const service = new FakeAiService();

  it.each(cases)(
    'should correctly classify: $input',
    async ({ input, expectedCategory, expectedUrgency }) => {
      const result = await service.complete({
        system: 'Classify the support message.',
        user: input,
        maxTokens: 40,
      });

      expect(JSON.parse(result.text)).toEqual({
        category: expectedCategory,
        urgency: expectedUrgency,
      });
    },
  );

  it('should achieve an accuracy above 80%', async () => {
    let correct = 0;

    for (const testCase of cases) {
      const result = await service.complete({
        system: 'Classify the support message.',
        user: testCase.input,
        maxTokens: 40,
      });

      const actual = JSON.parse(result.text);

      if (
        actual.category === testCase.expectedCategory &&
        actual.urgency === testCase.expectedUrgency
      ) {
        correct++;
      }
    }

    const accuracy = (correct / cases.length) * 100;

    console.log(
      `Triage evaluation accuracy: ${accuracy.toFixed(2)}% (${correct}/${cases.length})`,
    );

    expect(accuracy).toBeGreaterThan(80);
  });
});
