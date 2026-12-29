# True only for a successful push run of ci.yml on main of this repository for commit $sha.
any(.workflow_runs[]?;
  .repository.id == 1124303283 and .head_repository.id == 1124303283 and
  .workflow_id == 352556046 and .event == "push" and .head_branch == "main" and
  .head_sha == $sha and .status == "completed" and .conclusion == "success")
