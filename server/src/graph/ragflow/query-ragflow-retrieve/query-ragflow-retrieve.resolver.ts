import type { GQLContext } from "../../../types/core.ts";

interface RagflowRetrieveArgs {
  question: string;
}

export const queryRagflowRetrieveResolver = {
  Query: {
    ragflowRetrieve: (_parent: unknown, args: RagflowRetrieveArgs, ctx: GQLContext) =>
      ctx.dataSources.flowApi.retrieveRagflow(args.question),
  },
};
