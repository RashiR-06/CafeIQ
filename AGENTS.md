# CaféIQ — Project Instructions

## Project Overview
CaféIQ is a full-stack AI-powered sales intelligence agent for a multi-outlet café business.

It analyses sales data, identifies trends, compares performance and generates evidence-based business insights.

## 1. Git Rules — CRITICAL
- The ONLY development branch is `cafe`.
- NEVER develop, edit or commit directly to `main`.
- Verify the current branch before every task.
- If the current branch is not `cafe`, STOP and inform the user.
- All commits must be made on `cafe`.
- Push development changes to `origin/cafe`.
- Never merge into main without explicit user approval.
- The final merge into main happens only after complete testing and approval.

## 2. Teaching Requirements
- The user is learning full-stack development and agentic AI.
- Explain new concepts before implementing them.
- Explain important code, commands and architectural decisions.
- Work in small, verifiable steps.
- Never generate the entire application in one go.
- Include testing and concise revision notes at every milestone.

## 3. Technology Stack
- Frontend: React
- Styling: CSS
- Charts: Recharts
- Backend: Python and FastAPI
- Data processing: Pandas
- Primary LLM: Google Gemini API
- Optional alternative: Ollama
- Agent orchestration: Custom Python agent loop

## 4. Architecture
- Keep frontend and backend separate.
- Keep agent logic modular.
- Keep model-provider integration interchangeable.
- Separate tools, prompts, memory and agent orchestration.
- Keep API credentials in environment variables.

## 5. Security
- Never expose API keys in frontend code.
- Never commit .env files or credentials.
- Maintain an appropriate .gitignore.
- Do not expose sensitive information in public repositories.

## 6. Code Quality
- Write clean, modular and readable code.
- Avoid unnecessary dependencies.
- Explain new dependencies.
- Handle errors explicitly.
- Test functionality before marking tasks complete.
- Do not silently remove existing functionality.

## 7. Design
- Warm beige, cream and coffee-brown visual identity.
- Elegant, clean and modern interface.
- Consistent spacing and typography.
- Reusable components.
- Responsive web design.

## 8. Development Workflow
Before implementing a task:
1. Explain the concept and objective.
2. Inspect relevant existing files.
3. Propose the implementation.
4. Make focused changes.
5. Run appropriate tests.
6. Explain what changed.
7. Summarise Git changes.

Never claim something works without verifying it.