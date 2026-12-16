const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

const PHONE_PATTERN =
  /(?<!\w)(?:\+?\d{1,3}[\s.-]?)?(?:\d[\s().-]?){8,12}\d(?!\w)/g;

const NAME_PATTERN =
  /\b(customer name|my name is|name is|full name)\s*[:=]?\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3}\b/gi;

const INTRODUCED_NAME_PATTERN =
  /\b(?:i am|i'm|this is)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3}\b/gi;

const ADDRESS_PATTERN =
  /\b(address|delivery address|home address|location)\s*[:=]?\s*[^,;\n]+(?:,\s*[^,;\n]+){0,3}/gi;

const DELIVERY_DESTINATION_PATTERN =
  /\b(?:deliver(?:y)? to|send (?:it )?to|bring (?:it )?to)\s+[^,.;\n]+(?:,\s*[^,.;\n]+){0,2}/gi;

export function redactPersonalInformation(text: string): string {
  return text
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(PHONE_PATTERN, '[REDACTED_PHONE]')
    .replace(NAME_PATTERN, '[REDACTED_NAME]')
    .replace(INTRODUCED_NAME_PATTERN, '[REDACTED_NAME]')
    .replace(ADDRESS_PATTERN, '[REDACTED_ADDRESS]')
    .replace(DELIVERY_DESTINATION_PATTERN, '[REDACTED_ADDRESS]');
}
