---
name: deploy
description: Deploy this GPA-MN repository's web or admin app to production by creating and pushing a date-versioned Git tag. Use when the user requests a production deployment for this repository.
---

# Deploy App to Production

Run Git commands from this repository's root. Creating and pushing a `web-v*` or
`admin-v*` tag triggers the GitHub Actions production deployment workflow in
`.github/workflows/deploy.yml`.

## Tag Format

`{app}-v{yyyy}.{mm}.{dd}.{nn}`

- `{app}` is either `admin` or `web`.
- `{yyyy}.{mm}.{dd}` is today's local date from `date +%Y.%m.%d`.
- `{nn}` is a sequential number starting at `01`, padded to at least two digits.

## Steps

### 1. Determine which app to deploy

Use the app the user specified, including invocations such as `$deploy web` or
`$deploy admin`. If the app is clear from the conversation, use it. Otherwise ask
the user to choose `admin` or `web` using an available user-input tool or a plain
question.

Creating or installing this skill does not authorize a deployment. Proceed with
tag creation and push when the user has requested deployment of the selected app.

### 2. Verify preconditions

Run these checks and stop with a clear error if any fail:

**Must be on main branch:**

```bash
git rev-parse --abbrev-ref HEAD
```

If not `main`, stop: "You must be on the main branch to deploy."

**Working tree must be clean:**

```bash
git status --porcelain
```

If non-empty, stop: "Working tree is not clean. Commit or stash changes first."

**Fetch tags and update main:**

```bash
git fetch origin --tags
git pull --ff-only origin main
```

Stop if either command fails. Do not merge or reset to resolve divergence.

### 3. Calculate the next tag

```bash
date +%Y.%m.%d
```

List tags for the selected app and date, replacing the placeholders:

```bash
git tag -l "{app}-v{yyyy}.{mm}.{dd}.*"
```

Find the highest numeric sequence suffix and increment it. If no tags exist for
today, use `01`. For example, after `admin-v2026.02.22.03`, use
`admin-v2026.02.22.04`.

### 4. Create and push the tag

```bash
git tag {tag}
git push origin {tag}
```

Use a lightweight tag on the updated `main` commit, and push only that tag. Stop
if either command fails. Do not force push, replace an existing tag, or create
additional deployment tags automatically after a push failure.

### 5. Report

Tell the user the tag created and pushed, and link to
[GitHub Actions](https://github.com/finleysg/gpa-mn/actions) to monitor deployment.
If only tag creation succeeded, report that the tag remains local. A successful
tag push means the deployment was triggered; report production success only after
confirming the deployment workflow succeeded.
