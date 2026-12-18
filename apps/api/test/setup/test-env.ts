export const TEST_ENV = {
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ??
    'postgresql://helio:helio_dev_password@localhost:5432/helio_test',
  JWT_SECRET: 'integration-test-jwt-secret-0123456789abcdef',
  JWT_ISSUER: 'helio-auth-test',
  JWT_AUDIENCE: 'helio-api',
  CURSOR_SECRET: 'integration-test-cursor-secret-0123456789ab',
} as const;
