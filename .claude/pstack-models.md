# pstack model configuration

This project's sheet. In this repository it replaces the user's pstack-models.md; ignore that sheet's lines.

Per-role model overrides for pstack skills. Each pstack SKILL.md names its defaults in a Models section; the values here override those defaults. Delete a line to fall back to the skill default. A value of `inherit-parent` or `auto` runs that role on the parent session's model (the `Agent` call omits `model`). A model may carry a reasoning effort, as in `opus @xhigh` (levels: low, medium, high, xhigh, max). `default effort` sets the level for a value without one; `session` keeps the parent session's effort.

Oleh Wallpapers policy: implementation threads run on Sonnet. Review, judgment and debugging stay on Opus.

feature, refactoring: sonnet
bug-fix: opus
perf-issue: opus
hillclimb: opus
judgment and prose: opus
strongest judgment: fable
arena runners: opus, sonnet
arena cross-judge pool: opus, sonnet
swarm workers: sonnet
interrogate reviewers: opus, sonnet
thermos reviewers: opus
no-comments reviewer: opus
default effort: session
session hook: on
