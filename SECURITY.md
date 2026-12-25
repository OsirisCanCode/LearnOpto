# Security Policy

## Supported versions

Security fixes are applied to the `main` branch and deployed to [learnopto.site](https://learnopto.site).

| Branch / Version | Supported |
| :--- | :--- |
| `main` (live production) | Yes |
| Older commits / forks | No |

## Reporting a vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

Instead, email **support@learnopto.site** with the subject `LearnOpto Security Report` and include:

- A clear description of the vulnerability and potential impact
- Step-by-step reproduction instructions or a minimal proof of concept
- Affected URLs, API routes, or source files (if known)

You should receive an acknowledgment within 3 business days, along with follow-up once the issue is reproduced and addressed. Please allow reasonable time to deploy a fix before any public disclosure.

## Scope notes

- Never test vulnerabilities against real user accounts or cause service disruption on `learnopto.site`; prefer testing against a local development instance whenever possible.
- Do not include production secrets or user data in issues or pull requests.
