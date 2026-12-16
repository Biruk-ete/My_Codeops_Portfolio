type Environment = Record<string, unknown>;

const NODE_ENV_VALUES = ['development', 'production', 'test'] as const;
const LOG_LEVEL_VALUES = [
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'trace',
  'silent',
] as const;
const AI_PROVIDER_VALUES = ['fake', 'openai', 'gemini'] as const;

function readString(
  config: Environment,
  key: string,
  fallback?: string,
): string {
  const value = config[key];

  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }

  return fallback ?? '';
}

function readPort(
  config: Environment,
  key: string,
  fallback: number,
  errors: string[],
): number {
  const rawValue = readString(config, key, String(fallback));
  const value = Number(rawValue);

  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    errors.push(`${key} must be an integer between 1 and 65535.`);
    return fallback;
  }

  return value;
}

function requireSecret(
  config: Environment,
  key: string,
  errors: string[],
): string {
  const value = readString(config, key);

  if (value.length < 32) {
    errors.push(`${key} must contain at least 32 characters.`);
  }

  return value;
}

export function validateEnvironment(
  config: Environment,
): Environment {
  const errors: string[] = [];

  const nodeEnv = readString(config, 'NODE_ENV', 'development');
  if (!NODE_ENV_VALUES.includes(nodeEnv as (typeof NODE_ENV_VALUES)[number])) {
    errors.push('NODE_ENV must be development, production, or test.');
  }

  const logLevel = readString(config, 'LOG_LEVEL', 'info');
  if (!LOG_LEVEL_VALUES.includes(logLevel as (typeof LOG_LEVEL_VALUES)[number])) {
    errors.push(
      'LOG_LEVEL must be fatal, error, warn, info, debug, trace, or silent.',
    );
  }

  const aiProvider = readString(config, 'AI_PROVIDER', 'fake');
  if (
    !AI_PROVIDER_VALUES.includes(
      aiProvider as (typeof AI_PROVIDER_VALUES)[number],
    )
  ) {
    errors.push('AI_PROVIDER must be fake, openai, or gemini.');
  }

  const port = readPort(config, 'PORT', 3000, errors);
  const redisPort = readPort(config, 'REDIS_PORT', 6379, errors);

  const accessSecret = requireSecret(
    config,
    'JWT_ACCESS_SECRET',
    errors,
  );
  const refreshSecret = requireSecret(
    config,
    'JWT_REFRESH_SECRET',
    errors,
  );

  const appBaseUrl = readString(
    config,
    'APP_BASE_URL',
    'http://localhost:3000',
  );

  try {
    const url = new URL(appBaseUrl);

    if (!['http:', 'https:'].includes(url.protocol)) {
      errors.push('APP_BASE_URL must use HTTP or HTTPS.');
    }
  } catch {
    errors.push('APP_BASE_URL must be a valid URL.');
  }

  const uploadDir = readString(config, 'UPLOAD_DIR', 'uploads');
  const redisHost = readString(config, 'REDIS_HOST', 'localhost');

  const openAiApiKey = readString(config, 'OPENAI_API_KEY');
  const openAiModel = readString(config, 'OPENAI_MODEL');
  const geminiApiKey = readString(config, 'GEMINI_API_KEY');
  const geminiModel = readString(config, 'GEMINI_MODEL', 'gemini-3.5-flash-lite');

  if (aiProvider === 'openai') {
    if (!openAiApiKey) {
      errors.push('OPENAI_API_KEY is required when AI_PROVIDER=openai.');
    }

    if (!openAiModel) {
      errors.push('OPENAI_MODEL is required when AI_PROVIDER=openai.');
    }
  }

  if (aiProvider === 'gemini') {
    if (!geminiApiKey) {
      errors.push('GEMINI_API_KEY is required when AI_PROVIDER=gemini.');
    }

    if (!geminiModel) {
      errors.push('GEMINI_MODEL is required when AI_PROVIDER=gemini.');
    }
  }

  const orphanCleanupEnabled = readString(
    config,
    'ORPHAN_CLEANUP_ENABLED',
    'false',
  ).toLowerCase();

  if (!['true', 'false'].includes(orphanCleanupEnabled)) {
    errors.push('ORPHAN_CLEANUP_ENABLED must be true or false.');
  }

  if (errors.length > 0) {
    throw new Error(
      `Environment validation failed:\n${errors.map((error) => `- ${error}`).join('\n')}`,
    );
  }

  return {
    ...config,
    NODE_ENV: nodeEnv,
    PORT: String(port),
    LOG_LEVEL: logLevel,
    APP_BASE_URL: appBaseUrl,
    UPLOAD_DIR: uploadDir,
    REDIS_HOST: redisHost,
    REDIS_PORT: String(redisPort),
    JWT_ACCESS_SECRET: accessSecret,
    JWT_REFRESH_SECRET: refreshSecret,
    AI_PROVIDER: aiProvider,
    OPENAI_API_KEY: openAiApiKey,
    OPENAI_MODEL: openAiModel,
    GEMINI_API_KEY: geminiApiKey,
    GEMINI_MODEL: geminiModel,
    ORPHAN_CLEANUP_ENABLED: orphanCleanupEnabled,
  };
}
