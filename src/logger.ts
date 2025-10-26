import pino from "pino";
import pinoHttp from "pino-http";
import { cfg } from "./config.js";
import { randomUUID } from "crypto";

export const baseLogger = pino({
  level: cfg.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization",
      "res.headers.authorization",
      "client_secret",
      "access_token"
    ],
    remove: true
  },
  transport: cfg.LOG_PRETTY ? {
    target: "pino-pretty",
    options: {
      colorize: true,
      translateTime: "SYS:standard",
      singleLine: false
    }
  } : undefined
});

export const httpLogger = pinoHttp({
  logger: baseLogger,
  autoLogging: true,
  customLogLevel: (res, err) => err ? "error" : (res.statusCode && res.statusCode >= 500 ? "error" : "info"),
  serializers: {
    req(req) {
      return {
        id: (req as any).id,
        method: req.method,
        url: req.url,
        remoteAddress: req.socket?.remoteAddress,
        headers: {
          "user-agent": req.headers["user-agent"],
          "x-request-id": req.headers["x-request-id"]
        }
      };
    },
    res(res) {
      return { statusCode: res.statusCode };
    }
  },
  genReqId: (req, res) => {
    const id = req.headers["x-request-id"]?.toString() || randomUUID();
    res.setHeader("x-request-id", id);
    return id;
  }
});

export function moduleLogger(moduleName: string) {
  return baseLogger.child({ module: moduleName });
}
