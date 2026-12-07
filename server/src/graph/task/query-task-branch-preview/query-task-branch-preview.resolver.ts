import type { GQLContext } from "../../../types/core.ts";

export const queryTaskBranchPreviewResolver = {
  Query: {
    branchPreview: (
      _parent: unknown,
      args: { id: string; type: string; summary?: string | null; parentId?: string | null },
      ctx: GQLContext
    ) =>
      ctx.dataSources.flowApi.getBranchPreview(
        args.id,
        args.type,
        args.summary ?? null,
        args.parentId ?? null
      ),
  },
};
