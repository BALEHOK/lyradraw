## Releasing LyraDraw

When asked to release the app, review and commit the changes intended for the release before running `pnpm release`. Leave unrelated work out of the commit.

Run `pnpm release` from the project root on macOS. The script bumps the patch version, builds and signs the app, and installs it at `/Applications/LyraDraw.app`.

