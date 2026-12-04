# Advisory Service (Member 3)

FastAPI service for agronomic advice. Port **8001**. Contract: `docs/API_SPECIFICATION.md` section 3.2 and `docs/api-spec.yaml`.

## Status

All endpoints return the contract shapes. Planting readiness is deliberately evidence-gated: until crop-specific agronomic rules have been reviewed, it does not infer a planting verdict from a seven-day forecast.

| Endpoint | Stub today | Member 3 replaces with |
|---|---|---|
| `POST /ai/v1/advisory/query` | keyword FAQ (`llm_service.py`) | LLM using `prompts/agronomy_prompt.txt` |
| `POST /ai/v1/advisory/treatment` | small knowledge base (`treatment_service.py`) | reviewed Malawi treatment data |
| `POST /ai/v1/advisory/planting-readiness` | evidence-gated `wait`; soil moisture `unknown`; confidence `0.2` | reviewed, traceable crop-specific rules after agronomist review |
| `POST /ai/v1/advisory/recommend-crops` | scoring table (`crop_recommender.py`) | model trained on Malawi data |

For planting readiness, forecast rain is general weather information, not a field soil-moisture measurement or a crop-specific recommendation. The optional `rain_onset_date` is the first forecast date with daily rainfall of at least 10 mm; this is descriptive weather metadata only, not a planting threshold. Known and unsupported crops both receive a conservative `wait` until reviewed evidence is available; unsupported crops receive an explanation that no reviewed profile exists.

Chichewa (`ny`) requests currently return English text. Every generated-text endpoint reports the actual `language` (`en` or `ny`) and a `language_fallback` boolean; the web app uses this metadata to show the fallback notice. Do not claim a response is in Chichewa unless it actually is.

## Run

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8001
```
Docs UI: http://localhost:8001/docs. Every `/ai/v1/*` call needs the header `X-Internal-Key`.

## Test and lint

```bash
pytest
black . && ruff check .
```

## Rules

- Keep request and response shapes identical to the contract. Change shapes only through a contract-change PR.
- Labels come from `docs/label-taxonomy.json` (run `scripts/sync-taxonomy.sh` after editing it).
- Never add pesticide product names or doses without a verified source.
- Never commit datasets or model files (`models/`, `data/` are git-ignored).
