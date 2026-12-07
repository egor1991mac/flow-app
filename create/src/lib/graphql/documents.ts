import { gql } from "@apollo/client";

const TASK_FIELDS = gql`
  fragment TaskFields on Task {
    id
    type
    parentId
    parentExternal
    titleRu
    description
    branch
    workspacePath
    repos
    activeRepos
    slot
    dockerProject
    ports
    endpoints
    status
    mode
    bases
    createdAt
    children
  }
`;

const INVOKE_FIELDS = gql`
  fragment InvokeFields on InvokeOutcome {
    ok
    output
    error
    err
  }
`;

export const QUERY_TASK = gql`
  ${TASK_FIELDS}
  query Task($id: String!) {
    task(id: $id) {
      ...TaskFields
    }
  }
`;

export const QUERY_CONFIG = gql`
  query Config {
    config {
      version
      workspacesRoot
      donorsRoot
      mainRoot
      toolkitDir
      offsetStep
      maxSlots
      repos
    }
  }
`;

export const QUERY_BRANCH_NAMES = gql`
  query BranchNames($parentId: String, $part: String) {
    branchNames(parentId: $parentId, part: $part)
  }
`;

export const QUERY_INTAKE = gql`
  query Intake($input: String!) {
    intake(input: $input) {
      ok
      id
      type
      ytType
      state
      summary
      description
      parentId
      parentError
      parentSource
      branchName
      titleRu
      error
    }
  }
`;

export const MUTATION_CREATE_TASK = gql`
  ${INVOKE_FIELDS}
  mutation CreateTask($input: CreateTaskInput!) {
    createTask(input: $input) {
      ...InvokeFields
      autoFeature
    }
  }
`;

export const MUTATION_SWITCH_TASK = gql`
  ${INVOKE_FIELDS}
  mutation SwitchTask($input: SwitchTaskInput!) {
    switchTask(input: $input) {
      ...InvokeFields
    }
  }
`;

export const QUERY_YT_GRILL = gql`
  query YtGrill($slug: String!) {
    ytGrill(slug: $slug) {
      path
      content
    }
  }
`;

export const MUTATION_LAUNCH_GRILL = gql`
  mutation LaunchGrill($slug: String!, $prompt: String!) {
    launchGrill(slug: $slug, prompt: $prompt) {
      ok
      error
      path
    }
  }
`;