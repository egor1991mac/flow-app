import type { GQLContext } from "../../../types/core.ts";

export const queryConfigAccessResolver = {
  Query: {
    access: (_parent: unknown, _args: unknown, ctx: GQLContext) => ctx.dataSources.flowApi.getAccess(),
  },
};
