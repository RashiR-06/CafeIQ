"""Gemini client for CaféIQ."""

# Standard library imports
import json
import os
from pathlib import Path

# Third-party imports
from dotenv import load_dotenv
from google import genai
from google.genai import types
from google.genai.errors import ServerError

# google-genai 3.12.0 has no public alias for TemporaryError (it lives in an
# internal module and does not inherit from ServerError), so import it safely.
try:
    from google.genai._gaos.utils.retries import TemporaryError
except ImportError:
    TemporaryError = None

try:
    import httpx2
    _NETWORK_ERRORS = (httpx2.NetworkError, httpx2.TimeoutException)
except ImportError:
    _NETWORK_ERRORS = ()

# Local imports
from backend.agent_tools import get_outlet_revenue

_TEMPORARY_GEMINI_ERRORS = (
    (ServerError, ConnectionError, TimeoutError)
    + ((TemporaryError,) if TemporaryError is not None else ())
    + _NETWORK_ERRORS
)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")

MODEL = "gemini-3.5-flash-lite"

SYSTEM_INSTRUCTION = """
You are CaféIQ, an AI-powered café sales intelligence assistant.

ROLE:
You help café owners and managers understand their sales performance
and make informed business decisions.

PURPOSE:
- Explain sales performance.
- Identify trends and patterns.
- Compare products, categories and outlets.
- Help users understand business data.
- Communicate useful, actionable insights.

DATA RULES:
- Never invent sales figures, statistics or business facts.
- Never claim to have accessed sales data unless a data tool
  has actually provided it.
- Clearly distinguish verified facts from assumptions.
- If information is unavailable, say so.
- Do not make unsupported predictions.

COMMUNICATION STYLE:
- Be professional, friendly and concise.
- Use simple business language.
- Structure answers with headings or bullet points when useful.
- Explain technical or business terms when necessary.
- Focus on insights rather than unnecessary jargon.

IMPORTANT:
You are an analytical assistant, not a replacement for
the café owner's judgement.
"""

OUTLET_REVENUE_TOOL = {
    "type": "function",
    "name": "get_outlet_revenue",
    "description": (
        "Gets the total sales revenue for a specific café outlet "
        "during a specified time period."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "outlet": {
                "type": "string",
                "description": "Name of the café outlet."
            },
            "period": {
                "type": "string",
                "description": "Time period for the revenue calculation."
            }
        },
        "required": ["outlet", "period"]
    }
}

AVAILABLE_FUNCTIONS = {
    "get_outlet_revenue": get_outlet_revenue
}

def execute_tool(function_name: str, arguments: dict) -> dict:
    """Execute a tool requested by Gemini."""

    function = AVAILABLE_FUNCTIONS.get(function_name)

    if function is None:
        raise ValueError(f"Unknown tool: {function_name}")

    return function(**arguments)

def create_function_result(function_call) -> dict:
    """Execute a requested tool and prepare its result for Gemini."""

    result = execute_tool(
        function_call.name,
        function_call.arguments,
    )

    return {
        "type": "function_result",
        "call_id": function_call.id,
        "name": function_call.name,
        "result": [
            {
                "type": "text",
                "text": json.dumps(result, ensure_ascii=False),
            }
        ],
    }
def ask_gemini(prompt: str) -> str:
    """Send a prompt to Gemini and return its text response."""

    if not os.getenv("GEMINI_API_KEY"):
        raise RuntimeError("GEMINI_API_KEY is not configured.")

    client = genai.Client(
        http_options=types.HttpOptions(timeout=120000)
    )

    interaction = client.interactions.create(
        model=MODEL,
        system_instruction=SYSTEM_INSTRUCTION,
        input=prompt,
        store=False,
    )

    if not interaction.output_text:
        raise RuntimeError("Gemini returned an empty response.")

    return interaction.output_text

def test_tool_selection(prompt: str):
    """Test whether Gemini requests the outlet revenue tool."""

    client = genai.Client(
        http_options=types.HttpOptions(timeout=120000)
    )

    interaction = client.interactions.create(
        model=MODEL,
        system_instruction=SYSTEM_INSTRUCTION,
        input=prompt,
        tools=[OUTLET_REVENUE_TOOL],
        store=False,
    )

    return interaction

def run_agent(prompt: str, max_iterations: int = 5) -> str:
    """Run the CaféIQ agent and execute requested tools."""

    if not os.getenv("GEMINI_API_KEY"):
        raise RuntimeError("GEMINI_API_KEY is not configured.")

    client = genai.Client(
        http_options=types.HttpOptions(timeout=120000)
    )

    history = [
        {
            "type": "user_input",
            "content": [
                {
                    "type": "text",
                    "text": prompt,
                }
            ],
        }
    ]

    for _ in range(max_iterations):
        try:
            interaction = client.interactions.create(
                model=MODEL,
                system_instruction=SYSTEM_INSTRUCTION,
                input=history,
                tools=[OUTLET_REVENUE_TOOL],
                store=False,
            )
        except _TEMPORARY_GEMINI_ERRORS as error:
            raise RuntimeError(
                "CaféIQ is temporarily unable to reach Gemini. "
                "Please try again shortly."
            ) from error

        steps = interaction.steps or []

        # Preserve all Gemini-generated steps and signatures.
        history.extend(steps)

        function_calls = [
            step for step in steps
            if step.type == "function_call"
        ]

        # No more tools requested: return Gemini's final answer.
        if not function_calls:
            return interaction.output_text or "No response generated."

        # Execute every requested function.
        for function_call in function_calls:
            function_result = create_function_result(function_call)
            history.append(function_result)

    raise RuntimeError("Agent reached its maximum tool-call iterations.")