import { loadEnv } from './config/load-env';
const envFile = loadEnv(); // phải chạy trước khi nạp các module đọc process.env

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  const port = Number(process.env.API_PORT || 3000);
  await app.listen(port);
  Logger.log(`API chạy tại http://localhost:${port} (env: ${envFile}, TZ: ${process.env.TZ})`, 'Bootstrap');
}
void bootstrap();
