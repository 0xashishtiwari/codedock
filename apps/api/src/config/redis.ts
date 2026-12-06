import "dotenv/config";
import { Redis } from "ioredis";

const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
  throw new Error("REDIS_URL environment variable is not set.");
}

export const redis = new Redis(redisUrl, {
  // BullMQ needs commands to wait while Redis is (re)connecting.
  maxRetriesPerRequest: null,
});

redis.on("error", (error) => {
  console.error("[api] Redis connection error:", error);
});
