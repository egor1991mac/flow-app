import type { GQLContext } from "../../../types/core.ts";

export const queryRagflowDatasetsResolver = {
  Query: {
    ragflowDatasets: (_parent: unknown, _args: unknown, ctx: GQLContext) =>
      ctx.dataSources.flowApi.listRagflowDatasets(),
  },
};
