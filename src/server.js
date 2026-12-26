import dns from 'node:dns';
import mongoose from 'mongoose';
import app from './app.js';
import { connectDb } from './config/db.js';
import { env } from './config/env.js';

dns.setServers(['1.1.1.1', '8.8.8.8']);

async function start() {
  try {
    await connectDb();
    // 0.0.0.0 so the phone on the same Wi-Fi can reach this server
    const server = app.listen(env.port, '0.0.0.0', () => console.log(`API running on port ${env.port}`));

    // Stop cleanly: finish the running requests, close the database, then exit
    const shutdown = (signal) => {
      console.log(`${signal} received, shutting down`);
      server.close(async () => {
        await mongoose.disconnect();
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 10000).unref(); // do not hang forever
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('Failed to start:', err.message);
    process.exit(1);
  }
}

// A forgotten error inside a background task must be visible, not silent
process.on('unhandledRejection', (reason) => console.error('Unhandled rejection:', reason));

start();