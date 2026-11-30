import type { GQLContext } from "../../../types/core.ts";

interface SaveAccessArgs {
  taskId?: string | null;
  entries: Array<{ repos: string[]; role: string; login: string; password: string }>;
}

export const mutationConfigSaveAccessResolver = {
  Mutation: {
    saveAccess: (_parent: unknown, args: SaveAccessArgs, ctx: GQLContext) =>
      ctx.dataSources.flowApi.saveAccess({ taskId: args.taskId, entries: args.entries }),
  },
};
