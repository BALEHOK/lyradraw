# Contributing to LyraDraw

For a bug report, include your operating system, LyraDraw version, steps to reproduce, and what you expected to happen. Remove private project contents, local paths, and MCP credentials from examples and screenshots.

## Before submitting a contribution

Read the [Individual Contributor License Agreement](CLA.md) (CLA). You keep the copyright in your contribution. The agreement lets the project owner use it in commercial offerings, including a paid hosted version of LyraDraw. Under section 2.3, if the owner exercises that licensing option, the contribution must also be licensed under the project terms in effect when you submitted it.

### Signing the agreement

1. Ask the maintainer for private submission instructions in a GitHub issue or pull request. Include only your GitHub username and the request.
2. Agree on the governing jurisdiction with the maintainer and fill it in under section 6.1 before signing. Both parties should use their legal names on the signed copy.
3. Complete and sign the [CLA](CLA.md) and send it privately as instructed. Keep personal contact details and signed agreements out of public issues, pull requests, and commits.
4. The maintainer will return a countersigned copy and confirm acceptance before merging your contribution. A pull request alone does not sign the CLA.

### Employer and third-party rights

If you are employed, follow section 3(c) of the CLA. If an employer or another organization owns the work, contact the maintainer before submitting it to arrange the [Harmony Entity Contributor License Agreement](https://www.harmonyagreements.org/agreements) with an authorized representative.

Identify any third-party material separately. Provide the source, copyright holder, license, and required notices. Wait for the maintainer to confirm that the material can be included before submitting it. Do not sign for rights you do not hold.

## Preparing a pull request

Follow the [setup instructions](README.md#build-from-source) and check the [architecture notes](docs/development.md). Keep changes focused and include tests for behavior changes.

- Run `pnpm check` for type checks, dependency rules, and integration tests.
- Run `pnpm test:ui` for editor and desktop changes.
- Describe what changed and how you tested it. Leave generated release archives out of routine pull requests.
