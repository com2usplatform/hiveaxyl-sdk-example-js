# Changelog

Changes to the recipes and the examples that call them are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

An entry earns its place here by its effect on games that copied a recipe or an example. A change with no effect on them or on the behavior they ship does not belong here.

## [1.1.0] - 2026-12-07

Verified against `@com2usplatform/hiveaxyl` 1.0.1 and the reference UI kit 1.0.0. The recipes, the usage examples and the callback page are unchanged. A game on 1.0.1 has nothing to update.

### Added

- [`ui-kit-example/`](ui-kit-example/): the reference UI kit's sign-in, username sign-in, password change and account screens, connected to the login recipe. [`ui-kit-example/connect.ts`](ui-kit-example/connect.ts) answers the kit's events with `connectUiKit()`. When another sign-in replaces the player, it closes the open account or password change screen, so a delete, unlink or password change started there does not run for the new player. [`ui-kit-example/ui-kit/`](ui-kit-example/ui-kit/) holds a copy of the kit. Open the page with `?mock=1` to try the screens without an App ID. See [Connect the UI kit](README.md#connect-the-ui-kit).
- [`INTEGRATION.md`](INTEGRATION.md): a section on using the reference UI kit.

## [1.0.1] - 2026-11-26

First release. There is no earlier version to compare against, so this entry says what the release contains. Each recipe's behavior is documented next to it, in [`recipes/README.md`](recipes/README.md) and in the usage example that calls it.

Verified against `@com2usplatform/hiveaxyl` 1.0.1.

### Added

- The login recipe `recipes/login.ts`, created with `createLogin()`: guest sign-in and restore, username, custom sign-in with a grant key from your game server, provider sign-in with Google, X, Steam and Apple, provider linking, and logout.
- The payment recipe `recipes/payment.ts`, created with `createPayment()`: product list, PG purchase through the payment window, recovery of purchases that were not closed, and closing a purchase after your game server granted the items.
- [`recipe-examples/`](recipe-examples/README.md): one short, UI-free usage example per scenario. Each place where your game supplies code, UI or a decision is marked `// APP:`.
- [`callback/`](callback/): the callback page for popup sign-in. Host it on your game origin and use its URL as `redirectUri`.
- [`INTEGRATION.md`](INTEGRATION.md): the integration guide, from an empty page to sign-in, one API call, sign-out and a PG purchase, with a review checklist for code an AI agent wrote.

Recipes are reference code to copy and adapt, not a library to depend on. There is no API compatibility promise: a recipe is correct for the SDK release it was verified against and may change with the next one.
