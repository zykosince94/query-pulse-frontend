Query Pulse is an open-source database performance intelligence tool for PostgreSQL and
MongoDB, created by **Rishabh Pandey**.

This guide describes **version {{VERSION}}**. The API schema in `openapi.json` is authoritative
for the running build; this page is the task-oriented guide.

## Source

| Repository                                                                  | What it contains                                                               |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [query-pulse-backend](https://github.com/zykosince94/query-pulse-backend)   | FastAPI API, collector, adapters, rules, AI, demo stack and the demo checklist |
| [query-pulse-frontend](https://github.com/zykosince94/query-pulse-frontend) | This React app, including this documentation page                              |

The two repositories are independent. The backend's committed `openapi.json` is the only
contract between them. The frontend generates its TypeScript types from it and talks to the API
on the same origin.

## Documentation

| Where                                                                                            | What                                                                                                        |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| This guide                                                                                       | Getting started, user guide, concepts, API summary, configuration, deployment, security and troubleshooting |
| [Demo checklist](https://github.com/zykosince94/query-pulse-backend/blob/main/DEMO_CHECKLIST.md) | A step-by-step script that walks through every screen with the demo stack                                   |
| [Backend README](https://github.com/zykosince94/query-pulse-backend#readme)                      | Setup, commands and what works today                                                                        |
| [Frontend README](https://github.com/zykosince94/query-pulse-frontend#readme)                    | The UI, commands and API type generation                                                                    |

## License

Query Pulse is licensed under the **Apache License 2.0**. Copyright 2026 Rishabh Pandey.

If you redistribute the project or a derivative of it, keep the `NOTICE` file with it, as
section 4(d) of the license requires.

The source repositories contain the full license and notice files:

- [Backend license](https://github.com/zykosince94/query-pulse-backend/blob/main/LICENSE)
- [Backend notice](https://github.com/zykosince94/query-pulse-backend/blob/main/NOTICE)
- [Frontend license](https://github.com/zykosince94/query-pulse-frontend/blob/main/LICENSE)
- [Frontend notice](https://github.com/zykosince94/query-pulse-frontend/blob/main/NOTICE)

## Author

Rishabh Pandey

- <https://github.com/zykosince94>
- <https://zykosince94.github.io>

## A note on the docs

The documentation is part of the frontend, served at `/documentation`, and is public. It makes
no API calls. The API's own Swagger UI lives at `/docs` and is linked from **API reference**.
