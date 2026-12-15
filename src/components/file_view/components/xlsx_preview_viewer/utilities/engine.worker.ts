import type {
  SpreadsheetEngineReply,
  SpreadsheetEngineRequest,
} from "../types/engine";
import { SpreadsheetWorkerSession } from "../worker/session";
import { spreadsheetFeatureFailure } from "../engine/capabilities/types.js";

const session = new SpreadsheetWorkerSession();
let queue = Promise.resolve();
self.onmessage = (event: MessageEvent<SpreadsheetEngineRequest>) => {
  queue = queue.then(async () => {
    let reply: SpreadsheetEngineReply;
    try {
      reply = {
        id: event.data.id,
        result: await session.execute(event.data.command),
      };
    } catch (cause) {
      reply = {
        id: event.data.id,
        error:
          cause instanceof Error ? cause.message : "SPREADSHEET_ENGINE_FAILED",
        capabilities: spreadsheetFeatureFailure(cause),
      };
    }
    self.postMessage(reply);
  });
};
