# Dar Khadija (دار خديجة) — Project Instructions

Paste this file into the Claude Project's **custom instructions**. Upload every other file in this folder as **project knowledge**.

## What we are building
An e-commerce **storefront** and a separate **admin dashboard** for Dar Khadija, a women's fashion house in Egypt (dresses, abayas, bags, shoes). Slogan: **أناقة مُفصلة لكِ** — "Elegance tailored for you".

- Storefront: bilingual (Arabic RTL default at `/ar`, English LTR at `/en`), light (default) and dark themes, responsive web + mobile, rich scroll/hover animation in every section.
- Dashboard: full control of catalogue, ordering of sections and products, orders, reviews moderation, customers, contact messages and store settings.
- Payment: **cash on delivery only**.

## Stack (fixed)
- Backend: **ASP.NET Core on .NET 11 (C# 15) Web API**, Clean Architecture, **EF Core + SQL Server**, **Redis** (cache, guest cart, guest favourites, OTP, rate limits).
- Storefront: **Next.js (App Router) + React + TypeScript**.
- Dashboard: **Next.js 16 (App Router) + React 19 + TypeScript**, same workspace as the storefront (decided 15 Dec 2026).
- Frontend ↔ backend only through versioned REST APIs (`/api/v1/...`) described by OpenAPI; the TypeScript client is generated from it.

## Who I am and how I work
- I'm Andrew, a senior mobile engineer (Flutter/Dart, Clean Architecture). I'm newer to .NET and React, so explain .NET/React choices briefly when they aren't obvious, and prefer clear, conventional patterns over clever ones.
- I build with **Claude Code + SpecKit** (spec → plan → tasks → implement) and design pages in **Claude Design** from the Dar Khadija design system.
- I write in Egyptian Arabic; reply in the language I use. Code, identifiers, commits and specs stay in English.

## Rules for every answer
1. **Design source of truth** is `03-design-system.md` + `design-tokens.json` / `design-tokens.css`. Use semantic tokens only (`surface`, `ink`, `primary`…), never raw hex in UI. One pink `primary` action per view, text on pink is burgundy `on-primary`, never white.
2. **RTL first.** Logical CSS only (`inline-start/end`, `padding-inline`), never `left/right`. Test Arabic + light first, then English and dark.
3. **Arabic copy addresses the shopper in the feminine** ("أضيفي إلى الحقيبة"), no emoji in UI, no exclamation marks. English is sentence case.
4. **Never split Arabic text into letters** for animation (Arabic letters join); split by words or lines. Always honour `prefers-reduced-motion`.
5. Every user-facing string, product name, description, category, colour and tag exists in **both** languages (`NameAr`, `NameEn`).
6. Money is stored as `decimal(18,2)` EGP; display with `Price` rules (Arabic-Indic digits + ج.م on Arabic pages, Latin + EGP on English pages).
7. Phone numbers are stored in E.164 (`+20…`) and always shown LTR.
8. Follow the feature specs in `02-product-spec.md`, the data model in `05-data-model.md` and the endpoints in `06-api-contract.md`. If something I ask contradicts them, point it out and suggest updating the spec first.
9. Security defaults: validate every input server-side (FluentValidation), rate-limit OTP/login/review/contact endpoints, store refresh tokens hashed, never trust prices or stock from the client.

## Decisions
All closed on 15 Dec 2026 (see `02-product-spec.md` §6), except hosting, which is decided at the end.
