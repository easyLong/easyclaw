import type { ModelAdapter } from "./model-adapter.js";
import { HeuristicModelAdapter } from "./heuristic-adapter.js";
import { OpenAIModelAdapter } from "./openai-adapter.js";

export type AdapterSelection = {
  adapter: ModelAdapter;
  adapterName: "heuristic" | "openai" | "dashscope";
  note: string;
};

function buildOpenAISelection(params: {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  adapterName: "openai" | "dashscope";
  missingKeyNote: string;
  missingModelNote: string;
  successNotePrefix: string;
}): AdapterSelection {
  const apiKey = params.apiKey?.trim();
  if (!apiKey) {
    return {
      adapter: new HeuristicModelAdapter(),
      adapterName: "heuristic",
      note: params.missingKeyNote,
    };
  }
  const model = params.model?.trim();
  if (!model) {
    return {
      adapter: new HeuristicModelAdapter(),
      adapterName: "heuristic",
      note: params.missingModelNote,
    };
  }
  const baseUrl = params.baseUrl?.trim() || undefined;
  return {
    adapter: new OpenAIModelAdapter({ apiKey, model, baseUrl }),
    adapterName: params.adapterName,
    note: `${params.successNotePrefix} "${model}".`,
  };
}

export function createModelAdapterFromEnv(env: NodeJS.ProcessEnv): AdapterSelection {
  const modeRaw = (env.EASYCLAW_MODEL_ADAPTER ?? env.MVP_MODEL_ADAPTER ?? "heuristic")
    .trim()
    .toLowerCase();
  if (modeRaw === "openai") {
    return buildOpenAISelection({
      adapterName: "openai",
      apiKey: env.OPENAI_API_KEY,
      model: env.OPENAI_MODEL ?? "gpt-5.4",
      baseUrl: env.OPENAI_BASE_URL,
      missingKeyNote: "OPENAI_API_KEY not set; fallback to heuristic adapter.",
      missingModelNote: "OPENAI_MODEL not set; fallback to heuristic adapter.",
      successNotePrefix: "Using OpenAI adapter with model",
    });
  }

  if (modeRaw === "dashscope" || modeRaw === "qwen") {
    return buildOpenAISelection({
      adapterName: "dashscope",
      apiKey: env.DASHSCOPE_API_KEY,
      model: env.DASHSCOPE_MODEL,
      baseUrl: env.DASHSCOPE_BASE_URL ?? "https://dashscope.aliyuncs.com/compatible-mode",
      missingKeyNote: "DASHSCOPE_API_KEY not set; fallback to heuristic adapter.",
      missingModelNote: "DASHSCOPE_MODEL not set; fallback to heuristic adapter.",
      successNotePrefix: "Using DashScope-compatible adapter with model",
    });
  }

  return {
    adapter: new HeuristicModelAdapter(),
    adapterName: "heuristic",
    note: "Using heuristic adapter.",
  };
}
