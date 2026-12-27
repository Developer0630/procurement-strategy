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

  DB_TYPE: Joi.string()
    .valid(...SUPPORTED_DB_TYPES)
    .default('mysql'),
  DB_HOST: Joi.string().hostname().required(),
  DB_PORT: Joi.number().port().required(),
  DB_USERNAME: Joi.string().min(1).required(),
  DB_PASSWORD: Joi.string().min(1).required(),
  DB_DATABASE: Joi.string().min(1).required(),
  DB_LOGGING: Joi.boolean().truthy('true').falsy('false').default(false),
  DB_SSL: Joi.boolean().truthy('true').falsy('false').default(false),
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: Joi.boolean()
    .truthy('true')
    .falsy('false')
    .default(false),
});
