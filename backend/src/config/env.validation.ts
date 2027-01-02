import * as Joi from 'joi';
import { SUPPORTED_DB_TYPES } from '../database/database.constants';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  APP_NAME: Joi.string().default('Procurement Strategy API'),
  APP_VERSION: Joi.string().default('0.1.0'),
  API_PREFIX: Joi.string().default('api/v1'),
  CORS_ORIGIN: Joi.string().default('http://localhost:5173'),

  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgres', 'postgresql', 'mysql'] })
    .optional()
    .allow(''),
  DB_TYPE: Joi.string()
    .valid(...SUPPORTED_DB_TYPES)
    .default('mysql'),
  DB_HOST: Joi.when('DATABASE_URL', {
    is: Joi.string().min(1),
    then: Joi.string().hostname().optional().allow(''),
    otherwise: Joi.string().hostname().required(),
  }),
  DB_PORT: Joi.when('DATABASE_URL', {
    is: Joi.string().min(1),
    then: Joi.number().port().optional(),
    otherwise: Joi.number().port().required(),
  }),
  DB_USERNAME: Joi.when('DATABASE_URL', {
    is: Joi.string().min(1),
    then: Joi.string().min(1).optional().allow(''),
    otherwise: Joi.string().min(1).required(),
  }),
  DB_PASSWORD: Joi.when('DATABASE_URL', {
    is: Joi.string().min(1),
    then: Joi.string().min(1).optional().allow(''),
    otherwise: Joi.string().min(1).required(),
  }),
  DB_DATABASE: Joi.when('DATABASE_URL', {
    is: Joi.string().min(1),
    then: Joi.string().min(1).optional().allow(''),
    otherwise: Joi.string().min(1).required(),
  }),
  DB_LOGGING: Joi.boolean().truthy('true').falsy('false').default(false),
  DB_SSL: Joi.boolean().truthy('true').falsy('false').default(false),
  DB_SSL_REJECT_UNAUTHORIZED: Joi.boolean()
    .truthy('true')
    .falsy('false')
    .default(true),
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: Joi.boolean()
    .truthy('true')
    .falsy('false')
    .default(false),

  JWT_SECRET: Joi.when('NODE_ENV', {
    is: 'production',
    then: Joi.string().min(32).required(),
    otherwise: Joi.string().min(8).required(),
  }),
  JWT_EXPIRES_IN: Joi.string().default('1d'),
  ENABLE_SWAGGER: Joi.boolean().truthy('true').falsy('false').default(false),
  TRUST_PROXY: Joi.boolean().truthy('true').falsy('false').default(false),

  BCRYPT_SALT_ROUNDS: Joi.number().integer().min(10).max(14).default(10),
  ENABLE_ADMIN_BOOTSTRAP: Joi.boolean()
    .truthy('true')
    .falsy('false')
    .default(false),
  BOOTSTRAP_ADMIN_USERNAME: Joi.string().min(3).max(100).optional().allow(''),
  BOOTSTRAP_ADMIN_EMAIL: Joi.string().email().max(255).optional().allow(''),
  BOOTSTRAP_ADMIN_PASSWORD: Joi.string().min(10).max(128).optional().allow(''),
  BOOTSTRAP_ADMIN_FULL_NAME: Joi.string().min(2).max(150).optional().allow(''),

  TAVILY_API_KEY: Joi.string().max(512).optional().allow(''),
  TAVILY_BASE_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .max(512)
    .default('https://api.tavily.com/search'),
  TAVILY_TIMEOUT_MS: Joi.number().integer().min(1000).max(60000).default(12000),
  GEMINI_API_KEY: Joi.string().max(512).optional().allow(''),
  GEMINI_MODEL: Joi.string().trim().min(1).max(100).default('gemini-3.8-flash'),
});
