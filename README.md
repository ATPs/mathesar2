# Mathesar (Node.js + React)

Mathesar provides an intuitive spreadsheet-like interface for viewing, editing, relating, exploring, and collecting data across relational databases.

## Architecture

This repository has been migrated to run natively in the Node.js 22 runtime:

- **Backend**: Express server (`server.ts`) exposing Mathesar's JSON-RPC 2.0 endpoint (`POST /api/rpc/v0/`) plus CSV import/export routes (`/api/import/csv`, `/api/export/table/:databaseId/:tableOid`), backed by an in-memory relational engine (`server/engine.ts`) pre-seeded with the **Mathesar Showcase** database (**Library Management**, **Ice Cream Employee Management**, and **Bike Shop** schemas).
- **Frontend**: Vite + React + TypeScript (`src/`) with Tailwind CSS, including:
  - Database & Schema management
  - Interactive Spreadsheet Table View with inline editing, Filter, Sort, Group, Hide, CSV import/export, linked-record pills, Record Selector, and 4-tab Inspector (`Table`, `Column`, `Record`, `Cell`)
  - Record Detail Page with live Related Records tables
  - Data Explorer with cross-table foreign-key joins, sorting, summarization, and CSV export
  - Form Builder & shareable Public Form submission

## Scripts

- `npm run dev` — Starts the Express + Vite development server on `0.0.0.0:3000`
- `npm run build` — Builds the production frontend bundle into `dist/`
- `npm run start` — Serves the built app in production mode on port 3000
- `npm test` — Runs unit tests for the relational query engine (`server/engine.test.ts`)
- `npm run lint` — Runs ESLint across frontend and backend TypeScript files
