# Security policy

Scrollback processes sensitive personal data entirely in the browser. We treat any of the following as a security issue:

- A way for export contents to execute script or inject HTML (XSS).
- Any path by which data could leave the device (network requests, CSP bypasses, third-party resources).
- Parser behavior that a crafted file could abuse to hang or crash the tab in a way beyond normal size limits.

Please report vulnerabilities privately through GitHub's **Security → Report a vulnerability** on this repository,
not in a public issue. Include a minimal synthetic file that reproduces the problem; never send real export data.

Private vulnerability reporting is enabled for this repository. See [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md)
for the threat model, past findings and the controls in place.
