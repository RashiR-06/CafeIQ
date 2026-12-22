# CaféIQ ☕🤎

**An AI-powered Sales Intelligence Agent**

CaféIQ is a full-stack AI agent designed to automate sales data analysis and generate actionable business insights for a multi-outlet café business.

### What it aims to do

- Analyse monthly sales data.
- Clean and validate datasets.
- Compare business performance across months.
- Identify sales trends and anomalies.
- Generate AI-powered business insights.
- Present findings through an interactive analytics dashboard.

### Tech Stack

- Python
- React
- FastAPI
- Pandas
- Google Gemini API
- Ollama (planned alternative model)
- Recharts

### Architecture

Frontend → Backend → AI Agent → Python Tools → Sales Data

### Local Setup (Fresh Environment)

**1. Backend (run from the project root)**

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Create a `.env` file at the project root (already ignored by `.gitignore`):

```env
GEMINI_API_KEY=your_gemini_api_key_here
# Optional: comma-separated allowed origins for production
# CORS_ORIGINS=https://your-frontend.example.com
```

Start the FastAPI backend:

```bash
.venv/bin/uvicorn backend.main:app --reload
```

**2. Frontend**

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

**3. Running Tests**

```bash
# Backend (install pytest and httpx in .venv if needed)
.venv/bin/python -m pytest -v backend/tests

# Frontend
npm --prefix frontend test
npm --prefix frontend run lint
npm --prefix frontend run build
```

### Project Status

🚧 Under development.

### Author

Built as a hands-on learning project exploring full-stack development and agentic AI.
