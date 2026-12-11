import { FakeAiService } from './fake-ai.service';

describe('FakeAiService', () => {
  let service: FakeAiService;

  beforeEach(() => {
    service = new FakeAiService();
  });

  it('should classify a late order as high-urgency delivery failure', async () => {
    const result = await service.complete({
      system: 'Classify the support message.',
      user: 'My order is late.',
      maxTokens: 40,
    });

    expect(JSON.parse(result.text)).toEqual({
      category: 'DELIVERY_FAILURE',
      urgency: 'HIGH',
    });
  });

  it('should classify a food quality complaint', async () => {
    const result = await service.complete({
      system: 'Classify the support message.',
      user: 'My food is cold.',
      maxTokens: 40,
    });

    expect(JSON.parse(result.text)).toEqual({
      category: 'FOOD_QUALITY',
      urgency: 'LOW',
    });
  });

  it('should classify a payment complaint', async () => {
    const result = await service.complete({
      system: 'Classify the support message.',
      user: 'I was charged twice.',
      maxTokens: 40,
    });

    expect(JSON.parse(result.text)).toEqual({
      category: 'PAYMENT',
      urgency: 'LOW',
    });
  });

  it('should classify an account complaint', async () => {
    const result = await service.complete({
      system: 'Classify the support message.',
      user: 'I cannot reset my password.',
      maxTokens: 40,
    });

    expect(JSON.parse(result.text)).toEqual({
      category: 'ACCOUNT',
      urgency: 'LOW',
    });
  });

  it('should classify an unrelated message as OTHER', async () => {
    const result = await service.complete({
      system: 'Classify the support message.',
      user: 'Thank you for the excellent service.',
      maxTokens: 40,
    });

    expect(JSON.parse(result.text)).toEqual({
      category: 'OTHER',
      urgency: 'LOW',
    });
  });

  it('should return zero token usage for the fake service', async () => {
    const result = await service.complete({
      system: 'Classify the support message.',
      user: 'My order is late.',
      maxTokens: 40,
    });

    expect(result.promptTokens).toBe(0);
    expect(result.completionTokens).toBe(0);
  });

  it('should return the same result for repeated input', async () => {
    const input = {
      system: 'Classify the support message.',
      user: 'My order is late.',
      maxTokens: 40,
    };

    const firstResult = await service.complete(input);
    const secondResult = await service.complete(input);

    expect(firstResult).toEqual(secondResult);
  });
});
