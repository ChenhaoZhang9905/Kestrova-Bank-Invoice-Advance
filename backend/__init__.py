"""FastAPI backend for the Kestrova Invoice Advance Desk.

This package is intentionally separate from the Jinja UI in ``app/`` so the
API can later be deployed as its own service (ECS / FC / ACK) without changing
the prototype front end.
"""

__version__ = "0.1.0"
