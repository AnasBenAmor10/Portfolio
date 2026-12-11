# Anas Ben Amor | Data & GenAI Engineer

Personal portfolio highlighting data engineering, generative AI, projects, experience, credentials, and community work.

## Run locally

Open `index.html` in a browser. The site uses plain HTML, CSS, and JavaScript and does not require a build step.

## Sections

- About and data/GenAI workflow
- Project archive with project dossiers and GitHub links
- Skills and technologies
- Professional experience, internships, and education
- Certificates and volunteering
- Contact and résumé links

## Recruiter chatbot (Gemini)

The chat widget calls `/api/chat` (Vercel serverless function in `api/chat.js`). API keys are never in the repo or the browser.

1. In Vercel > Project > Settings > Environment Variables add `GEMINI_API_KEYS` = `key1,key2,key3` (and optionally `GEMINI_MODELS` = `gemini-3.1-flash-lite,gemini-3.5-flash-lite`). Redeploy.
2. Requests are spread round-robin over every key x model pair; a pair that returns 429 is skipped for 60 s.
3. After changing `knowledge/profile.md` or the projects in `app.js`, run `node scripts/build-knowledge.js` and commit `api/_knowledge.js`.
