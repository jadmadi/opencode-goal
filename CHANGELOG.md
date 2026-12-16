# Changelog

Notable changes to opencode-goal. Versions use CalVer (YYYY.MM.MICRO).

## 2026.12.0

- Guard goal state updates per session and discard stale judge outcomes so a
  new `/goal` is not overwritten by an in-flight evaluation.
- Use `ctx.experimental.generate.text` for the judge call.
- Add a Tear model test for the goal set versus judge race.
- Verified against OpenCode 2.5.1.

## 2026.10.1

- Verified against OpenCode 2.1.4. No behavior change.

## 2026.10.0

- Use `Plugin.define` from the host `@opencode/plugin` module.
- Test against OpenCode 2.1.3.

## 2026.9.0

- Adopted CalVer. Supersedes the 0.1.2 release.

