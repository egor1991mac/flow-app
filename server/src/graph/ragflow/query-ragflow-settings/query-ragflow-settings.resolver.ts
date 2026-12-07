import type { GQLContext } from "../../../types/core.ts";

export const queryRagflowSettingsResolver = {
  Query: {
    ragflowSettings: (_parent: unknown, _args: unknown, ctx: GQLContext) =>
      ctx.dataSources.flowApi.getRagflowSettings(),
  },
};
