import type { GQLContext } from "../../../types/core.ts";

interface SaveRagflowSettingsArgs {
  url: string;
  apiKey?: string | null;
  datasetIds: string[];
}

export const mutationSaveRagflowSettingsResolver = {
  Mutation: {
    saveRagflowSettings: (_parent: unknown, args: SaveRagflowSettingsArgs, ctx: GQLContext) =>
      ctx.dataSources.flowApi.saveRagflowSettings({
        url: args.url,
        apiKey: args.apiKey ?? null,
        datasetIds: args.datasetIds,
      }),
  },
};
