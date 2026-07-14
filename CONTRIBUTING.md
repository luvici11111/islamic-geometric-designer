# Contributing to Islamic Geometric Designer

Thanks for your interest in contributing! This is a solo-maintained project, so please be patient with review times.

## Reporting bugs

When filing an issue, please include:

- Your OS (Windows/macOS/Linux) and version
- Steps to reproduce the issue
- What you expected to happen vs. what actually happened
- Screenshots or a sample `.igd` file, if relevant (please strip any personal data first)

## Proposing a new tool

New tools live in `tools/` as individual files and must:

1. Extend the base tool class in `tools/_tool-base.js`
2. Be registered with the tool loader and added to the appropriate toolbar group

> **Note:** the exact registration function/file (likely in `renderer/app.js`) should be confirmed against the current codebase before submitting — naming may evolve as the project grows.

## Proposing a new algorithm

New algorithms live in `algorithms/` and must be **pure functions**:

- No UI imports
- No references to app state
- Should be usable independently of the Electron renderer (e.g. from a standalone script)

## Code style

Please match the formatting conventions already used in the file you're editing (indentation, naming, comment style) rather than introducing a new style within an existing module.

## Pull requests

- Keep PRs focused on a single change where possible
- Describe what you changed and how you tested it
- Reference any related issue
