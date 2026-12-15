# RunYourTable — Owner Dashboard

The dashboard restaurant owners use to run RunYourTable: orders, menu, storefront, promos, loyalty, newsletters, reservations and team.

**Start with [courier-api](https://github.com/VinKurup/courier-api)**. Its README explains the product, how the AI assistant works, and which files to read first.

## The command bar

Most of the dashboard is driven by one bottom command bar. The owner types what they want, the assistant proposes changes, the owner reviews them as pending rows, and Confirm applies them.

Three engines sit behind it:

- **Menu** (agentic): a streaming multi-step agent conversation. Its tool calls stage ops in a server-side change-set; Confirm applies them.
- **Storefront** (agentic): the same agent chat, but Confirm publishes the unpublished storefront draft and Discard drops it.
- **One-shot** (promos, loyalty, newsletters): one request in, one draft out.

All three implement the same [`EngineAdapter`](src/hooks/engine-adapter.ts) interface, so [`CommandBar.tsx`](src/components/dashboard/CommandBar.tsx) renders every assistant without knowing which kind it's talking to.

| File | What it does |
| --- | --- |
| [`src/hooks/engine-adapter.ts`](src/hooks/engine-adapter.ts) · [test](src/hooks/engine-adapter.test.ts) | The shared interface |
| [`src/hooks/use-agentic-engine.ts`](src/hooks/use-agentic-engine.ts) | Agentic engine: streaming chat + the staged menu change-set |
| [`src/hooks/use-storefront-engine.ts`](src/hooks/use-storefront-engine.ts) · [test](src/hooks/use-storefront-engine.test.tsx) | Storefront engine: Confirm = publish the draft |
| [`src/hooks/use-one-shot-engine.ts`](src/hooks/use-one-shot-engine.ts) · [test](src/hooks/use-one-shot-engine.test.tsx) | One-shot engine for draft composers |
| [`src/components/dashboard/CommandBar.tsx`](src/components/dashboard/CommandBar.tsx) · [test](src/components/dashboard/CommandBar.test.tsx) | The bar itself |

## Running locally

```bash
yarn install
# .env needs VITE_API_URL (default API is http://localhost:4000) and VITE_CLERK_PUBLISHABLE_KEY
yarn dev          # http://localhost:3000
```

## Testing

```bash
yarn test         # Vitest + Testing Library
yarn typecheck    # tsc --noEmit
```

## Stack

React 19 · Vite · TanStack Router (file-based routes in `src/routes`) · TanStack Query · Clerk · Tailwind · Vitest
