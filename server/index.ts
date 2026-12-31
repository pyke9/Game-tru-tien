import path from 'node:path';
import { DEFAULT_PORT } from '../shared/constants';
import { DEFAULT_DAY_MINUTES } from '../shared/gameClock';
import { createLogger } from './logger';
import { startServer } from './server';

const dev = process.argv.includes('--dev');
// Dùng biến riêng: nhiều công cụ đặt sẵn PORT cho web server, dễ trùng cổng với Vite.
const port = Number(process.env.GAME_PORT ?? DEFAULT_PORT);
const envDayMinutes = Number(process.env.VTL_DAY_MINUTES ?? DEFAULT_DAY_MINUTES);
const dayMinutes = Number.isFinite(envDayMinutes) && envDayMinutes > 0 ? envDayMinutes : DEFAULT_DAY_MINUTES;
const root = process.cwd();

const log = createLogger({
  level: (process.env.LOG_LEVEL as 'debug' | 'info' | 'warn' | 'error' | undefined) ?? (dev ? 'debug' : 'info'),
  file: path.join(root, 'logs', process.env.GAME_DATA_DIR ? 'server-test.log' : 'server.log'),
});

// GAME_DATA_DIR: thư mục dữ liệu khác (ví dụ chạy server thử nghiệm song song mà không đụng dữ liệu thật).
const dataDir = process.env.GAME_DATA_DIR ? path.resolve(process.env.GAME_DATA_DIR) : path.join(root, 'server-data');
// Hình loài mới nằm ngoài kho mã, chỉ bản dev mới tìm tới.
const newBeasts = dev ? Object.keys((await import('../tools/monsterV2')).monsterV2().list) : [];
const server = await startServer({ port, dev, newBeasts, dataDir, log, dayMinutes, tz: process.env.VTL_TZ });

let shuttingDown = false;
const shutdown = async (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info(`Nhận ${signal}, đang lưu và tắt server...`);
  await server.close();
  log.close();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('uncaughtException', (e) => log.error('Lỗi không bắt được', e));
