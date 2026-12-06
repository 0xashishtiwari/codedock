import "dotenv/config";
import { Redis } from "ioredis";

const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
  throw new Error("REDIS_URL environment variable is not set.");
}

export const redis = new Redis(redisUrl, {
  // BullMQ workers need commands to wait while Redis is (re)connecting.
  maxRetriesPerRequest: null,
});

export const redisTarget = (() => {
  const url = new URL(redisUrl);
  return `${url.hostname}:${url.port || "6379"}`;
})();

redis.on("error", (error) => {
  console.error("[worker] Redis connection error:", error);
});
