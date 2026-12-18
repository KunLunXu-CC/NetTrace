# Project conventions

## Function style

- Prefer arrow functions for JavaScript and TypeScript functions, including React components, helpers, callbacks, and methods.
- Avoid `function` declarations, `function` expressions, and method shorthand when an arrow function preserves the behavior. Keep required syntax such as constructors and API wrappers that rely on dynamic `this` when conversion would change behavior.
