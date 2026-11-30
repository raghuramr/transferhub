'use strict';
// Serverless entry for Vercel — bootstraps the compiled NestJS dist on cold
// start, then reuses the cached handler for subsequent invocations in the same
// Lambda execution environment. Each new Lambda instance cold-starts once.
process.env.VERCEL_SERVERLESS = '1';

const express = require('express');
let cachedHandler = null;

async function getHandler() {
  if (cachedHandler) return cachedHandler;

  const { NestFactory } = require('@nestjs/core');
  const { ExpressAdapter } = require('@nestjs/platform-express');
  const { ValidationPipe } = require('@nestjs/common');
  const serverlessExpress = require('@codegenie/serverless-express');
  const { AppModule } = require('../dist/app.module');

  const expressApp = express();
  const app = await NestFactory.create(AppModule, new ExpressAdapter(expressApp), {
    logger: ['error', 'warn'],
  });

  const rawOrigins = process.env.CORS_ORIGIN ?? '*';
  const corsOrigins = rawOrigins
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  app.enableCors({
    origin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
    credentials: true,
  });

  app.useBodyParser('json', { limit: '6mb' });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.setGlobalPrefix('api');

  await app.init();

  cachedHandler = serverlessExpress({ app: expressApp });
  return cachedHandler;
}

module.exports = async function handler(req, res) {
  const h = await getHandler();
  return h(req, res);
};
