import type { GQLContext } from "../../../types/core.ts";

interface SaveRagflowSettingsArgs {
  url: string;
  apiKey?: string | null;
  datasetIds: string[];
  defaultPrompt?: string | null;
}

export const mutationSaveRagflowSettingsResolver = {
  Mutation: {
    saveRagflowSettings: (_parent: unknown, args: SaveRagflowSettingsArgs, ctx: GQLContext) =>
      ctx.dataSources.flowApi.saveRagflowSettings({
        url: args.url,
        apiKey: args.apiKey ?? null,
        datasetIds: args.datasetIds,
        defaultPrompt: args.defaultPrompt ?? null,
      }),
  },
};
