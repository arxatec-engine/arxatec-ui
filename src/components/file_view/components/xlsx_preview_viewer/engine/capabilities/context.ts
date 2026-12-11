import type { EngineState } from "../domain/state.js";
import type { WorkbookOperation } from "../domain/operations.js";
import { readXml } from "../package/xml.js";
import { partText, type WorkbookParts } from "../package/zip.js";
import type { WorkbookFeature } from "./types.js";

export type WorkbookXml = ReturnType<typeof readXml>;
export type WorkbookXmlElement = ReturnType<WorkbookXml["createElement"]>;

export class WorkbookPackageContext {
  private readonly documents = new Map<string, WorkbookXml>();
  readonly parts: WorkbookParts;

  constructor(parts: WorkbookParts) {
    this.parts = parts;
  }

  document(name: string): WorkbookXml {
    let document = this.documents.get(name);
    if (!document) {
      document = readXml(partText(this.parts, name));
      this.documents.set(name, document);
    }
    return document;
  }

  get workbook(): WorkbookXml {
    return this.document("xl/workbook.xml");
  }
}

export interface WorkbookFeatureProfile {
  inspect(context: WorkbookPackageContext): WorkbookFeature[];
  initialize?(context: WorkbookPackageContext, state: EngineState): void;
  finalize?(
    context: WorkbookPackageContext,
    state: EngineState,
    output: WorkbookParts,
  ): void;
  preserve?(
    context: WorkbookPackageContext,
    state: EngineState,
    output: WorkbookParts,
  ): void;
  assertOperations?(
    context: WorkbookPackageContext,
    state: EngineState,
    operations: WorkbookOperation[],
  ): void;
}
