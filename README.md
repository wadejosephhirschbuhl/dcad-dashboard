# DCAD Athletics Dashboard

Interactive dashboard for the Dartmouth College Athletics Department to view Catapult and ForceDecks athlete monitoring data.

## Features

- 26 Dartmouth teams supported
- Catapult data visualization (dot plots, lookback charts, period breakdowns)
- ForceDecks data (CMJ fatigue analysis, bodyweight tracking, test history)
- Auto-detects available data range per team
- Sport-specific metrics (hockey, soccer, football, rugby, field sports)
- PDF export
- Password-protected access

## Tech Stack

- Next.js 16 (App Router) with TypeScript
- Tailwind CSS
- PostgreSQL via pg
- React for interactive visualizations
- html2canvas + jsPDF for PDF export

## Setup

1. Clone the repo
2. Install dependencies with npm install
3. Copy .env.example to .env and fill in your values
4. Run the development server with npm run dev
5. Open http://localhost:3000

## Data Source

This dashboard reads from the Dartmouth PostgreSQL database that is populated by R scripts pulling from the Catapult and VALD (ForceDecks) APIs.

## Project Status

Prototype running locally only. Authentication is currently a single shared password. SSO integration with Dartmouth CAS is planned.
