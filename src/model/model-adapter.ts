import type { ModelTurnInput, ModelTurnOutput } from "../types.js";

export interface ModelAdapter {
  generate(input: ModelTurnInput): Promise<ModelTurnOutput>;
}
