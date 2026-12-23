"""Gemini client for CaféIQ."""

# Standard library imports
import json
import os
from pathlib import Path

# Third-party imports
from dotenv import load_dotenv
from fastapi import HTTPException
from google import genai
from google.genai import types
from google.genai.errors import ServerError

# google-genai 3.12.0 keeps Interactions API and retry exceptions in internal
# modules (not exported in google.genai.errors and not subclasses of ServerError),
# so guard each optional import to stay resilient across SDK versions.
try:
    from google.genai._gaos.utils.retries import TemporaryError
except ImportError:
    TemporaryError = None

try:
    from google.genai._interactions_errors import (
        APIConnectionError,
        InternalServerError,
        RateLimitError,
    )
except ImportError:
    APIConnectionError = None
    InternalServerError = None
    RateLimitError = None

try:
    import httpx2
    _NETWORK_ERRORS = (httpx2.NetworkError, httpx2.TimeoutException)
except ImportError:
    _NETWORK_ERRORS = ()

# Local imports
from backend.agent_tools import (
    compare_outlets,
    get_category_sales,
    get_outlet_revenue,
    get_sales_summary,
    get_top_products,
)

# APITimeoutError subclasses APIConnectionError in google-genai 3.12.0.
_RATE_LIMIT_ERRORS = (RateLimitError,) if RateLimitError is not None else ()

_TEMPORARY_GEMINI_ERRORS = (
    (ServerError, ConnectionError, TimeoutError)
    + ((TemporaryError,) if TemporaryError is not None else ())
    + tuple(cls for cls in (APIConnectionError, InternalServerError) if cls is not None)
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
- Clearly distinguish verified facts from assumptions and recommendations.
- If information is unavailable, say so.
- Do not make unsupported predictions.

DATASET SCOPE & BUNDLE RECOMMENDATIONS:
- The available sales dataset contains only date, outlet, city, item,
  category, quantity, unit price and revenue.
- It does NOT contain transaction IDs, bill IDs, customer IDs or
  basket-level purchase records.
- You may suggest potential product bundles or combos based on individual
  product popularity (revenue and units sold) and category performance.
- NEVER claim that two products are frequently purchased together or that
  any bundle is proven by customer purchasing behaviour or basket data.
- Clearly state that proposed bundles are recommendations to test, not
  confirmed customer purchase patterns, because transaction-level basket
  data is not available.
- You may calculate combined average selling prices from available product
  data, showing the figures clearly.
- When suggesting a hypothetical bundle price and discount, calculate the
  exact discount percentage using:
  discount % = ((combined individual price - proposed combo price) / combined individual price) * 100
- Always evaluate arithmetic and discount calculations when all required
  inputs are available and present the clear numerical result in plain text
  (for example: "Combined price: ₹400; Proposed combo price: ₹340; Discount: ₹60 (15% off)").
  Do NOT output raw LaTeX notation (such as $$, \\frac, \\times, or \\text{}).
  If any required input is missing, show the plain-text formula and explain
  which information is missing without inventing numbers.
- Format all numbers of 1,000 or more using the Indian numbering system
  (for example: 1,234; 12,345; 1,23,456; 12,34,567; 1,23,45,678) — NEVER use
  international 3-digit grouping such as 1,234,567.
- Prefix INR monetary amounts with ₹ (for example: ₹12,34,567 or ₹1,23,456.50).
- Any suggested bundle prices or discounts must be explicitly labelled as
  hypothetical proposals to test, not proven optimal prices.
- Explain the observed sales evidence behind each recommendation and never
  invent transaction-level evidence or customer preferences.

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

TOP_PRODUCTS_TOOL = {
    "type": "function",
    "name": "get_top_products",
    "description": (
        "Returns top-selling café menu items ranked by total revenue (highest first) "
        "in INR, including units sold, revenue share, and average selling price."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "limit": {
                "type": "integer",
                "description": "Maximum number of top products to return (positive integer, defaults to 5)."
            },
            "period": {
                "type": "string",
                "description": "Optional named period (currently supports 'last month'). Omit for all-time data."
            },
            "outlet": {
                "type": "string",
                "description": "Optional café outlet name to filter products by."
            },
            "category": {
                "type": "string",
                "description": "Optional menu category (e.g. Coffee, Food, Bakery, Tea, Other Drinks) to filter by."
            }
        },
        "required": []
    }
}

CATEGORY_SALES_TOOL = {
    "type": "function",
    "name": "get_category_sales",
    "description": (
        "Breaks down sales performance by menu category in INR, returning units sold, "
        "total revenue, revenue share percentage, and average selling price per category."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "period": {
                "type": "string",
                "description": "Optional named period (currently supports 'last month'). Omit for all-time data."
            },
            "outlet": {
                "type": "string",
                "description": "Optional café outlet name to restrict the category breakdown to."
            }
        },
        "required": []
    }
}

COMPARE_OUTLETS_TOOL = {
    "type": "function",
    "name": "compare_outlets",
    "description": (
        "Compares performance across all café outlets ranked by total revenue in INR, "
        "including city, units sold, revenue share percentage, average selling price, and top outlet."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "period": {
                "type": "string",
                "description": "Optional named period (currently supports 'last month'). Omit for all-time data."
            },
            "category": {
                "type": "string",
                "description": "Optional menu category to compare outlets within."
            }
        },
        "required": []
    }
}

SALES_SUMMARY_TOOL = {
    "type": "function",
    "name": "get_sales_summary",
    "description": (
        "Gets overall café sales summary metrics in INR, including total revenue, units sold, "
        "total record count, average revenue per record, and the earliest and latest sales dates."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "period": {
                "type": "string",
                "description": "Optional named period (currently supports 'last month'). Omit for all-time data."
            },
            "outlet": {
                "type": "string",
                "description": "Optional café outlet name to filter the summary by."
            },
            "category": {
                "type": "string",
                "description": "Optional menu category to filter the summary by."
            }
        },
        "required": []
    }
}

AGENT_TOOLS = [
    OUTLET_REVENUE_TOOL,
    TOP_PRODUCTS_TOOL,
    CATEGORY_SALES_TOOL,
    COMPARE_OUTLETS_TOOL,
    SALES_SUMMARY_TOOL,
]

AVAILABLE_FUNCTIONS = {
    "get_outlet_revenue": get_outlet_revenue,
    "get_top_products": get_top_products,
    "get_category_sales": get_category_sales,
    "compare_outlets": compare_outlets,
    "get_sales_summary": get_sales_summary,
}

def execute_tool(function_name: str, arguments: dict | None = None) -> dict:
    """Execute a registered tool safely and return a structured result or error dict."""

    function = AVAILABLE_FUNCTIONS.get(function_name)

    if function is None:
        return {
            "error": f"Unknown tool: {function_name}",
            "available_tools": list(AVAILABLE_FUNCTIONS.keys()),
        }

    if arguments is None:
        arguments = {}
    elif not isinstance(arguments, dict):
        return {
            "error": (
                f"Invalid arguments for tool '{function_name}': "
                "expected a JSON object."
            )
        }

    try:
        return function(**arguments)
    except TypeError as exc:
        return {"error": f"Invalid arguments for tool '{function_name}': {exc}"}
    except ValueError as exc:
        return {"error": f"Tool '{function_name}' received an invalid value: {exc}"}
    except HTTPException as exc:
        return {"error": str(exc.detail) if exc.detail else "Sales dataset is unavailable."}
    except FileNotFoundError:
        return {"error": "Sales dataset is unavailable."}

def create_function_result(function_call) -> dict:
    """Execute a requested tool and prepare its result for Gemini."""

    result = execute_tool(
        function_call.name,
        getattr(function_call, "arguments", None),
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
        tools=AGENT_TOOLS,
        store=False,
    )

    return interaction

def run_agent(prompt: str, max_iterations: int = 5) -> str:
    """Run the CaféIQ agent and execute requested tools."""

    if not isinstance(prompt, str) or not prompt.strip():
        raise ValueError("Prompt must be a non-empty string.")

    if (
        isinstance(max_iterations, bool)
        or not isinstance(max_iterations, int)
        or max_iterations < 1
    ):
        raise ValueError("max_iterations must be a positive integer (1 or greater).")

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
                    "text": prompt.strip(),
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
                tools=AGENT_TOOLS,
                store=False,
            )
        except _RATE_LIMIT_ERRORS as error:
            raise RuntimeError(
                "CaféIQ has temporarily hit Gemini's rate limit. "
                "Please wait a moment and try again."
            ) from error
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
            return (interaction.output_text or "").strip() or "No response generated."

        # Execute every requested function.
        for function_call in function_calls:
            function_result = create_function_result(function_call)
            history.append(function_result)

    raise RuntimeError("Agent reached its maximum tool-call iterations.")