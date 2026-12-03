# Tech
Node 20, Express, ES modules. Frontend is one static page (canvas map, no build step).
Git data via blobless bare clone and `git log --name-only`. Always use execFile, never a shell string.
LLM: Groq (llama-3.3-70b-versatile), key in GROQ_API_KEY. Map must work with no LLM.
Tests: node:test plus fast-check for properties.
