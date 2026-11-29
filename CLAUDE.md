# ORA Pads: project notes

## "by Nino" credit
- The credit "Pad Distribution Chain by Nino" (sign-in page `components/auth/login-screen.tsx` and public site footer `components/site/site-footer.tsx`) links to Nino's portfolio, https://www.casynino.com, in a new tab (`rel="noopener noreferrer"`).
- The address lives in one place: `lib/creator.mjs` (`NINO_PORTFOLIO_URL`). Change it there only.
- The old portfolio page inside this app (`/nino`, with its pictures in `public/nino`) is gone. `next.config.mjs` redirects `/nino` and `/nino/*` permanently (308) to https://www.casynino.com. Do not bring the page back.
