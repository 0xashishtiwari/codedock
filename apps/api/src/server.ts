import 'dotenv/config';
import app from './app.js';
import { sandboxQueue, sandboxQueueEvents } from './queues/sandbox.queue.js';

const PORT = Number(process.env.PORT) || 4000;

const server = app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

const shutdown = async (signal: NodeJS.Signals) => {
  console.log(`${signal} received, shutting down API...`);

  try {
    await sandboxQueueEvents.close();
    await sandboxQueue.close();
  } catch (error) {
    console.error("Failed to close sandbox queue:", error);
  }

  server.close(() => {
    process.exit(0);
  });
};

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
