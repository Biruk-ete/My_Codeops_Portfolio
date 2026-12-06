import { redactPersonalInformation } from './ai-privacy';

describe('redactPersonalInformation', () => {
  it('should redact email addresses', () => {
    expect(redactPersonalInformation('Contact me at biruk@example.com')).toBe(
      'Contact me at [REDACTED_EMAIL]',
    );
  });

  it('should redact phone numbers', () => {
    expect(redactPersonalInformation('Call me at +251 911 234 567')).toBe(
      'Call me at [REDACTED_PHONE]',
    );
  });

  it('should redact explicitly labelled customer names', () => {
    expect(redactPersonalInformation('My name is Biruk Abera')).toBe(
      '[REDACTED_NAME]',
    );
  });

  it('should redact names introduced naturally', () => {
    expect(
      redactPersonalInformation(
        'Hello, I am Biruk Abera. My food never arrived.',
      ),
    ).toBe('Hello, [REDACTED_NAME]. My food never arrived.');
  });

  it('should redact explicitly labelled addresses', () => {
    expect(
      redactPersonalInformation('Delivery address: Bole, Addis Ababa'),
    ).toBe('[REDACTED_ADDRESS]');
  });

  it('should redact natural delivery destinations', () => {
    expect(
      redactPersonalInformation('Please deliver to Bole, Addis Ababa.'),
    ).toBe('Please [REDACTED_ADDRESS].');
  });

  it('should redact multiple types of personal information', () => {
    const input =
      'Customer name: Biruk Abera, phone: +251 911 234 567, email: biruk@example.com';

    const result = redactPersonalInformation(input);

    expect(result).toContain('[REDACTED_NAME]');
    expect(result).toContain('[REDACTED_PHONE]');
    expect(result).toContain('[REDACTED_EMAIL]');
    expect(result).not.toContain('Biruk Abera');
    expect(result).not.toContain('biruk@example.com');
  });

  it('should preserve ordinary complaint text', () => {
    const input = 'My food arrived cold and my order was late.';

    expect(redactPersonalInformation(input)).toBe(input);
  });
});
